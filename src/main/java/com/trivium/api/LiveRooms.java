package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import jakarta.annotation.PreDestroy;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledThreadPoolExecutor;

@Service
class LiveRooms {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final SecureRandom random = new SecureRandom();
    private final Map<String, LiveRoom> rooms = new ConcurrentHashMap<>();
    private final ScheduledThreadPoolExecutor scheduler = new ScheduledThreadPoolExecutor(1,
            Thread.ofPlatform().daemon().name("room-clock").factory());
    private final QuestionRepository questions;
    private final Clock clock;

    LiveRooms(QuestionRepository questions, Clock clock) {
        this.questions = questions;
        this.clock = clock;
        scheduler.setRemoveOnCancelPolicy(true);
    }

    @Transactional(readOnly = true)
    LiveRoom.State create(String name, QuestionCategory category, int count, int seconds) {
        var deck = questions.findRandomActive(category, PageRequest.of(0, count))
                .stream().map(LiveRoom.Card::from).toList();
        if (deck.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT, "No questions in this category.");
        String label = category == null ? "Mixed" : category.getLabel();
        return register(name, label, deck, seconds);
    }

    private synchronized LiveRoom.State register(String name, String label, List<LiveRoom.Card> deck, int seconds) {
        if (rooms.size() >= 256) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "All rooms are busy. Try again later.");
        }
        while (true) {
            var code = new StringBuilder(6);
            for (int i = 0; i < 6; i++) code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
            String id = code.toString();
            var room = new LiveRoom(id, name, label, deck, seconds, clock, scheduler);
            if (rooms.putIfAbsent(id, room) != null) continue;
            room.expireWith(() -> rooms.remove(id, room));
            return room.join(name);
        }
    }

    LiveRoom get(String code) {
        var room = rooms.get(code.toUpperCase(Locale.ROOT));
        if (room == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Room not found. Check the code or ask the host.");
        return room;
    }

    void leave(String code, String name) {
        var room = get(code);
        if (room.leave(name)) rooms.remove(code.toUpperCase(Locale.ROOT), room);
    }

    @PreDestroy
    void shutdown() {
        scheduler.shutdownNow();
    }
}
