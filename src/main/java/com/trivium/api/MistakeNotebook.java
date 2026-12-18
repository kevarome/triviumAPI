package com.trivium.api;

import com.trivium.api.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
class MistakeNotebook {
    private final ProfileRepository history;
    private final MistakeNoteRepository notes;
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final BookmarkRepository players;
    private final Clock clock;

    MistakeNotebook(ProfileRepository history, MistakeNoteRepository notes, QuestionRepository questions,
                    QuizSessionRepository sessions, BookmarkRepository players, Clock clock) {
        this.history = history;
        this.notes = notes;
        this.questions = questions;
        this.sessions = sessions;
        this.players = players;
        this.clock = clock;
    }

    record Entry(Flashcard card, int count, Instant lastMiss, MistakeNote.Reason reason, String note) {}

    List<ProfileRepository.Missed> released(User player) {
        var hidden = new HashSet<>(sessions.hiddenAnswers(player.getId()));
        return history.notebook(player.getId(), LocalDate.now(clock.withZone(ZoneOffset.UTC)))
                .stream().filter(row -> !hidden.contains(row.id())).toList();
    }

    @Transactional(readOnly = true)
    List<Entry> entries(User player) {
        var misses = released(player);
        if (misses.isEmpty()) return List.of();
        var annotations = notes.findByPlayerId(player.getId()).stream()
                .collect(Collectors.toMap(MistakeNote::questionId, Function.identity()));
        var cards = questions.withAnswers(misses.stream().map(ProfileRepository.Missed::id).toList())
                .stream().collect(Collectors.toMap(Question::getId, Flashcard::from));
        return misses.stream().filter(m -> cards.containsKey(m.id())).map(m -> {
            var note = annotations.get(m.id());
            return new Entry(cards.get(m.id()), m.count(), m.lastMiss(),
                    note == null ? null : note.reason(), note == null ? "" : note.note());
        }).toList();
    }

    @Transactional
    void update(User player, long id, MistakeNote.Reason reason, String text) {
        players.lockPlayer(player.getId());
        if (released(player).stream().noneMatch(m -> m.id() == id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "This question is not in your notebook.");
        }
        var existing = notes.findByPlayerIdAndQuestionId(player.getId(), id);
        if (reason == null && text.isBlank()) {
            existing.ifPresent(notes::delete);
            return;
        }
        var entry = existing.orElseGet(() -> new MistakeNote(player, questions.getReferenceById(id)));
        entry.update(reason, text.strip());
        notes.save(entry);
    }
}
