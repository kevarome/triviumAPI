package com.trivium.api;

import com.trivium.api.domain.BookmarkRepository;
import com.trivium.api.domain.BookmarkRepository.Entry;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionBookmark;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
class BookmarkService {
    private final BookmarkRepository bookmarks;
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final Clock clock;

    BookmarkService(BookmarkRepository bookmarks, QuestionRepository questions, QuizSessionRepository sessions,
                    Clock clock) {
        this.bookmarks = bookmarks;
        this.questions = questions;
        this.sessions = sessions;
        this.clock = clock;
    }

    record Card(long id, String categoryLabel, String text, Instant savedAt, String lockedBy, Instant lockedUntil) {}

    private static String lock(Entry entry, Instant now) {
        if (entry.getReleaseAt() != null && now.isBefore(entry.getReleaseAt())) return "daily";
        return entry.getActiveMode();
    }

    private static Card card(Entry entry, Instant now) {
        Question question = entry.getQuestion();
        String reason = lock(entry, now);
        return new Card(question.getId(), question.getCategory().getLabel(), QuizService.quizText(question),
                entry.getSavedAt(), reason, "daily".equals(reason) ? entry.getReleaseAt() : null);
    }

    @Transactional
    Card save(User player, String token, long question) {
        // Serialize writes per player so simultaneous PUTs are idempotent across tabs.
        bookmarks.lockPlayer(player.getId());
        var source = bookmarks.assigned(player.getId(), token, question).orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This question is not in your round."));
        Instant now = clock.instant();
        var saved = bookmarks.entries(player.getId(), question);
        if (!saved.isEmpty()) return card(saved.getFirst(), now);
        Instant release = source.getDailyDate() == null ? null : QuizService.dailyClosesAt(source.getDailyDate());
        bookmarks.save(new QuestionBookmark(player, questions.getReferenceById(question), source.getId(), now, release));
        return card(bookmarks.entries(player.getId(), question).getFirst(), now);
    }

    @Transactional
    void remove(User player, long question) {
        bookmarks.lockPlayer(player.getId());
        bookmarks.remove(player.getId(), question);
    }

    @Transactional(readOnly = true)
    List<Card> list(User player) {
        Instant now = clock.instant();
        return bookmarks.entries(player.getId(), null).stream().map(entry -> card(entry, now)).toList();
    }

    @Transactional
    QuizController.StartedQuiz start(User player, List<Long> questionIds) {
        Instant now = clock.instant();
        var requested = questionIds == null ? null : Set.copyOf(questionIds);
        var selected = new ArrayList<Question>();
        for (var entry : bookmarks.entries(player.getId(), null)) {
            if (lock(entry, now) != null) continue;
            var question = entry.getQuestion();
            if (requested == null || requested.contains(question.getId())) selected.add(question);
        }
        if (selected.isEmpty() || requested != null && selected.size() != requested.size()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Choose available questions from your bookmarks.");
        }
        Collections.shuffle(selected);
        var session = new QuizSession(player, UUID.randomUUID().toString(), selected);
        session.setMode("bookmarks");
        session.setStartedAt(now);
        sessions.save(session);
        return new QuizController.StartedQuiz(session.getToken(), selected.stream()
                .map(question -> QuizService.toQuizQuestion(question, true)).toList());
    }
}
