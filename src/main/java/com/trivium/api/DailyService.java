package com.trivium.api;

import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.QuizController.QuizResult;
import com.trivium.api.domain.DailyChallenge;
import com.trivium.api.domain.DailyChallengeRepository;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@Service
class DailyService {
    static final int QUESTION_COUNT = 5;

    private final Clock clock;
    private final TransactionTemplate transactions;
    private final DailyChallengeRepository challenges;
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final QuizService quizzes;

    DailyService(Clock clock, TransactionTemplate transactions, DailyChallengeRepository challenges,
                 QuestionRepository questions, QuizSessionRepository sessions, QuizService quizzes) {
        this.clock = clock;
        this.transactions = transactions;
        this.challenges = challenges;
        this.questions = questions;
        this.sessions = sessions;
        this.quizzes = quizzes;
    }

    DailyInfo info() {
        LocalDate date = today();
        return new DailyInfo(date, QuizService.dailyClosesAt(date), QUESTION_COUNT);
    }

    LocalDate leaderboardDate(LocalDate date) {
        LocalDate today = today();
        if (date != null && date.isAfter(today)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose today or an earlier challenge date.");
        }
        return date == null ? today : date;
    }

    // Keep concurrent starts serialized through commit in the local H2 app.
    synchronized StartedDaily start(User player) {
        return transactions.execute(status -> {
            LocalDate date = today();
            QuizSession session = sessions.findByPlayerIdAndDailyDate(player.getId(), date)
                    .orElseGet(() -> createAttempt(player, date));
            var quiz = quizzes.toDailyQuiz(session);
            QuizResult result = session.getScore() == null ? null : quizzes.result(player, session.getToken());
            return new StartedDaily(date, QuizService.dailyClosesAt(date), quiz.sessionToken(),
                    quiz.questions(), result);
        });
    }

    synchronized QuizController.StartedQuiz archive(User player, LocalDate date) {
        if (!date.isBefore(today())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only closed challenges are available.");
        }
        return transactions.execute(status -> {
            var session = new QuizSession(player, UUID.randomUUID().toString(), challenge(date).getQuestions());
            session.setMode("archive");
            session.setStartedAt(clock.instant());
            return quizzes.toDailyQuiz(sessions.save(session));
        });
    }

    private DailyChallenge challenge(LocalDate date) {
        return challenges.findById(date).orElseGet(() -> {
            var selected = questions.saveAll(DailyQuestionDeck.forDate(date));
            return challenges.save(new DailyChallenge(date, selected));
        });
    }

    private QuizSession createAttempt(User player, LocalDate date) {
        var session = new QuizSession(player, UUID.randomUUID().toString(), challenge(date).getQuestions(), date);
        session.setStartedAt(clock.instant());
        return sessions.save(session);
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    record DailyInfo(LocalDate date, Instant closesAt, int questionCount) {
    }

    record StartedDaily(LocalDate date, Instant closesAt, String sessionToken, List<QuizQuestion> questions,
                        QuizResult result) {
    }
}
