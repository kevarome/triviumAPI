package com.trivium.api;

import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.context.request.async.DeferredResult;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

// One monitor per room serializes the host, answer submissions and the deadline.
// Only State crosses the wire. The deck and its answer keys stay on the server.
final class LiveRoom {
    enum Phase { LOBBY, QUESTION, REVEAL, FINISHED, CLOSED }

    record Card(QuizQuestion prompt, Set<Long> key, String explanation) {
        static Card from(Question q) {
            return new Card(QuizService.toQuizQuestion(q, true),
                    q.getChoices().stream().filter(Choice::isCorrect).map(Choice::getId).collect(Collectors.toSet()),
                    q.getExplanation());
        }
    }

    record Player(String name, int points, int rank, List<Long> choices) {}
    record State(String code, String host, String category, int total, int seconds, long version,
                 Phase phase, int number, long serverTime, long closesAt, int answered,
                 QuizQuestion question, List<Long> mine, Set<Long> correct, String explanation, List<Player> players) {}

    private final String code;
    private final String host;
    private final String category;
    private final List<Card> deck;
    private final int seconds;
    private final Clock clock;
    private final ScheduledExecutorService scheduler;
    private final Map<String, Integer> scores = new LinkedHashMap<>();
    private final Map<String, List<Long>> answers = new HashMap<>();
    private final Map<DeferredResult<ResponseEntity<State>>, String> listeners = new HashMap<>();
    private ScheduledFuture<?> timer;
    private ScheduledFuture<?> progress;
    private ScheduledFuture<?> expiry;
    private List<Player> standings;
    private Phase phase = Phase.LOBBY;
    private int number;
    private long closesAt;
    private long version = 1;

    LiveRoom(String code, String host, String category, List<Card> deck, int seconds,
             Clock clock, ScheduledExecutorService scheduler) {
        this.code = code;
        this.host = host;
        this.category = category;
        this.deck = deck;
        this.seconds = seconds;
        this.clock = clock;
        this.scheduler = scheduler;
        scores.put(host, 0);
    }

    synchronized State join(String name) {
        checkDeadline();
        if (!scores.containsKey(name)) {
            if (phase != Phase.LOBBY) throw conflict("This round has already started.");
            if (scores.size() >= 64) throw conflict("This room is full.");
            scores.put(name, 0);
            publish();
        }
        return state(name);
    }

    synchronized void expireWith(Runnable remove) {
        expiry = scheduler.schedule(() -> {
            remove.run();
            close();
        }, 2, TimeUnit.HOURS);
    }

    synchronized boolean leave(String name) {
        requireMember(name);
        if (phase != Phase.LOBBY) throw conflict("The game has already started.");
        if (name.equals(host)) close();
        else {
            scores.remove(name);
            publish();
        }
        return phase == Phase.CLOSED;
    }

    synchronized State advance(String name, Phase expected, int expectedNumber) {
        if (!host.equals(name)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the host controls the room.");
        checkDeadline();
        // A delayed double click must never close the following question.
        if (phase != expected || number != expectedNumber) throw conflict("The room has moved on.");
        switch (phase) {
            case LOBBY, REVEAL -> {
                if (scores.size() < 2) throw conflict("Wait for at least one more player.");
                answers.clear();
                if (number == deck.size()) phase = Phase.FINISHED;
                else {
                    phase = Phase.QUESTION;
                    number++;
                    closesAt = clock.millis() + seconds * 1000L;
                    timer = scheduler.schedule(this::checkDeadline, seconds, TimeUnit.SECONDS);
                }
                publish();
            }
            case QUESTION -> reveal();
            default -> throw conflict("The round is over.");
        }
        return state(name);
    }

    synchronized State answer(String name, int expectedNumber, List<Long> choices) {
        requireMember(name);
        checkDeadline();
        if (phase != Phase.QUESTION || number != expectedNumber) throw conflict("This question has closed.");
        if (answers.containsKey(name)) throw conflict("Your answer is already locked.");
        QuizQuestion question = deck.get(number - 1).prompt();
        if (choices.isEmpty() || (!question.multiple() && choices.size() != 1)
                || choices.stream().distinct().count() != choices.size()
                || !question.choices().stream().map(c -> c.id()).toList().containsAll(choices)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose valid answers for this question.");
        }
        answers.put(name, List.copyOf(choices));
        if (answers.size() == scores.size()) {
            reveal();
        } else {
            // A classroom may lock dozens of answers in one second. Acknowledge
            // each voter immediately, but batch the public count updates.
            version++;
            if (progress == null) progress = scheduler.schedule(this::notifyPlayers, 250, TimeUnit.MILLISECONDS);
        }
        return state(name);
    }

    private synchronized void checkDeadline() {
        if (phase == Phase.QUESTION && clock.millis() >= closesAt) reveal();
    }

    private void reveal() {
        timer.cancel(false);
        phase = Phase.REVEAL;
        var key = deck.get(number - 1).key();
        answers.forEach((name, selected) -> {
            if (key.equals(Set.copyOf(selected))) scores.merge(name, 1, Integer::sum);
        });
        publish();
    }

    synchronized void close() {
        if (expiry != null) expiry.cancel(false);
        if (timer != null) timer.cancel(false);
        phase = Phase.CLOSED;
        publish();
    }

    private List<Player> rankedPlayers() {
        var ranked = new ArrayList<Player>();
        int rank = 0;
        int previous = -1;
        // Stable seating order within a tie, shared rank and no speed bonus.
        for (var row : scores.entrySet().stream().sorted(Map.Entry.comparingByValue(Comparator.reverseOrder())).toList()) {
            if (row.getValue() != previous) rank = ranked.size() + 1;
            previous = row.getValue();
            ranked.add(new Player(row.getKey(), previous, rank,
                    phase == Phase.REVEAL ? answers.getOrDefault(row.getKey(), List.of()) : null));
        }
        return List.copyOf(ranked);
    }

    private State state(String name) {
        boolean reveal = phase == Phase.REVEAL;
        boolean asking = phase == Phase.QUESTION;
        Card card = asking || reveal ? deck.get(number - 1) : null;
        if (standings == null) standings = rankedPlayers();
        return new State(code, host, category, deck.size(), seconds, version, phase, number,
                clock.millis(), asking ? closesAt : 0, answers.size(), card == null ? null : card.prompt(),
                answers.get(name), reveal ? card.key() : null, reveal ? card.explanation() : null, standings);
    }

    // Long polling frees the servlet thread while the room is idle.
    synchronized DeferredResult<ResponseEntity<State>> watch(String name, long after) {
        requireMember(name);
        checkDeadline();
        var result = new DeferredResult<ResponseEntity<State>>(11000L, ResponseEntity.noContent().build());
        if (version != after || phase == Phase.FINISHED || phase == Phase.CLOSED) {
            result.setResult(ResponseEntity.ok(state(name)));
        } else {
            if (listeners.size() >= 192) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
            listeners.put(result, name);
            result.onCompletion(() -> {
                synchronized (LiveRoom.this) { listeners.remove(result); }
            });
        }
        return result;
    }

    private void publish() {
        version++;
        standings = null;
        if (progress != null) progress.cancel(false);
        notifyPlayers();
    }

    private synchronized void notifyPlayers() {
        progress = null;
        listeners.forEach((result, name) -> result.setResult(scores.containsKey(name)
                ? ResponseEntity.ok(state(name)) : ResponseEntity.status(HttpStatus.FORBIDDEN).build()));
        listeners.clear();
    }

    private void requireMember(String name) {
        if (!scores.containsKey(name)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Join the room first.");
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
