package com.trivium.api;

import com.trivium.api.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

@Service
class SmartReviewService {
    private final Clock clock;
    private final ReviewCardRepository cards;
    private final QuizSessionRepository sessions;

    SmartReviewService(Clock clock, ReviewCardRepository cards, QuizSessionRepository sessions) {
        this.clock = clock;
        this.cards = cards;
        this.sessions = sessions;
    }

    void record(User player, List<Question> assigned, List<QuizController.AnswerReview> review, Set<Long> guessed) {
        var active = new HashMap<Long, ReviewCard>();
        for (var card : cards.forQuestions(player.getId(), assigned)) active.put(card.getQuestion().getId(), card);
        Instant now = clock.instant();
        for (int i = 0; i < assigned.size(); i++) {
            var question = assigned.get(i);
            if (question.isArchived() || question.isSuperseded()) continue;
            var card = active.get(question.getId());
            boolean correct = review.get(i).correct();
            boolean uncertain = guessed.contains(question.getId());
            if (card == null && correct && !uncertain) continue;
            if (card == null) card = new ReviewCard(player, question);
            card.schedule(correct, uncertain, now);
            // Existing cards are already managed by the submission transaction.
            if (!active.containsKey(question.getId())) cards.save(card);
        }
    }

    @Transactional(readOnly = true)
    Summary summary(User player) {
        var stages = new HashMap<String, Integer>();
        int due = 0;
        Instant next = null;
        for (var stage : cards.summary(player.getId(), clock.instant())) {
            stages.put(stage.getStage(), Math.toIntExact(stage.getTotal()));
            due += Math.toIntExact(stage.getDue());
            var future = stage.getNextDue();
            if (future != null && (next == null || future.isBefore(next))) next = future;
        }
        return new Summary(due, next, stages);
    }

    List<Question> due(User player, Instant now) {
        return cards.due(player.getId(), now);
    }

    @Transactional
    QuizController.StartedQuiz start(User player) {
        Instant now = clock.instant();
        var questions = due(player, now);
        if (questions.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT, "No reviews are due yet.");
        var session = new QuizSession(player, UUID.randomUUID().toString(), questions);
        session.setMode("review");
        session.setStartedAt(now);
        sessions.save(session);
        return new QuizController.StartedQuiz(session.getToken(), questions.stream()
                .map(question -> QuizService.toQuizQuestion(question, true)).toList());
    }

    record Summary(int due, Instant next, Map<String, Integer> stages) {}
}
