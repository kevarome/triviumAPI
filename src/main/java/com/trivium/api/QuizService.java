package com.trivium.api;

import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.AnswerReview;
import com.trivium.api.QuizController.QuizCategory;
import com.trivium.api.QuizController.QuizChoice;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.QuizController.QuizResult;
import com.trivium.api.QuizController.StartedQuiz;
import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
class QuizService {
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final Clock clock;

    QuizService(QuestionRepository questions, QuizSessionRepository sessions, Clock clock) {
        this.questions = questions;
        this.sessions = sessions;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    List<QuizCategory> categories() {
        var counts = new EnumMap<QuestionCategory, Long>(QuestionCategory.class);
        for (var count : questions.countActiveByCategory()) {
            var category = count.getCategory() == null ? QuestionCategory.GENERAL_KNOWLEDGE : count.getCategory();
            counts.merge(category, count.getQuestionCount(), Long::sum);
        }
        return Arrays.stream(QuestionCategory.values())
                .map(category -> new QuizCategory(category, category.getLabel(), counts.getOrDefault(category, 0L)))
                .toList();
    }

    @Transactional
    StartedQuiz start(User player, int count, QuestionCategory category) {
        List<Question> selected = questions.findRandomActive(category, PageRequest.of(0, count));
        if (selected.isEmpty()) {
            String message = category == null
                    ? "The question bank is empty."
                    : "No questions are available in " + category.getLabel() + ". Choose another category or Mixed.";
            throw new ResponseStatusException(HttpStatus.CONFLICT, message);
        }

        String token = UUID.randomUUID().toString();
        sessions.save(new QuizSession(player, token, selected));
        return new StartedQuiz(token, selected.stream().map(question -> toQuizQuestion(question, true)).toList());
    }

    @Transactional
    QuizResult submit(User player, String token, List<Answer> answers) {
        QuizSession session = sessions.findForSubmission(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz session not found."));
        if (session.getScore() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This quiz has already been submitted.");
        }
        if (session.getDailyDate() != null && !clock.instant().isBefore(dailyClosesAt(session.getDailyDate()))) {
            throw new ResponseStatusException(HttpStatus.GONE, "This daily challenge has closed.");
        }

        List<Question> assigned = session.getQuestions();
        if (answers.size() != assigned.size()) {
            throw oneAnswerPerQuestion();
        }

        Map<Long, Long> choiceByQuestion = new HashMap<>();
        for (Answer answer : answers) {
            if (choiceByQuestion.putIfAbsent(answer.questionId(), answer.choiceId()) != null) {
                throw oneAnswerPerQuestion();
            }
        }

        int score = 0;
        List<AnswerReview> review = new ArrayList<>(assigned.size());
        for (Question question : assigned) {
            Long choiceId = choiceByQuestion.get(question.getId());
            if (choiceId == null) {
                throw oneAnswerPerQuestion();
            }

            AnswerReview answerReview = reviewAnswer(question, choiceId);
            review.add(answerReview);
            if (answerReview.correct()) {
                score++;
            }
        }

        session.recordSubmission(score, choiceByQuestion);
        return completedResult(session, assigned.size(), review);
    }

    @Transactional(readOnly = true)
    QuizResult result(User player, String token) {
        QuizSession session = sessions.findByTokenAndPlayerId(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz session not found."));
        if (session.getScore() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Finish the quiz to see its score.");
        }
        List<Question> assigned = session.getQuestions();
        Map<Long, Long> submittedChoices = session.getSubmittedChoices();
        // Rounds scored before answer review was introduced have no saved choices.
        List<AnswerReview> review = submittedChoices.isEmpty() ? List.of() : assigned.stream()
                .map(question -> reviewAnswer(question, submittedChoices.get(question.getId())))
                .toList();
        return completedResult(session, assigned.size(), review);
    }

    StartedQuiz toDailyQuiz(QuizSession session) {
        return new StartedQuiz(session.getToken(), session.getQuestions().stream()
                .map(question -> toQuizQuestion(question, false))
                .toList());
    }

    static Instant dailyClosesAt(LocalDate date) {
        return date.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
    }

    private QuizResult completedResult(QuizSession session, int total, List<AnswerReview> review) {
        LocalDate date = session.getDailyDate();
        Instant revealAt = date == null ? null : dailyClosesAt(date);
        List<AnswerReview> visibleReview = revealAt != null && clock.instant().isBefore(revealAt) ? List.of() : review;
        return new QuizResult(session.getScore(), total, visibleReview, date, revealAt);
    }

    private static AnswerReview reviewAnswer(Question question, Long choiceId) {
        List<Choice> choices = question.getChoices();
        Choice selected = choices.stream()
                .filter(choice -> choice.getId().equals(choiceId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "A selected choice does not belong to its question."));
        Choice correct = choices.stream()
                .filter(Choice::isCorrect)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("A quiz question has no correct choice."));
        return new AnswerReview(question.getId(), question.getText(), selected.getId(), selected.getText(),
                correct.getId(), correct.getText(), selected.isCorrect(), question.getExplanation());
    }

    private static QuizQuestion toQuizQuestion(Question question, boolean shuffleChoices) {
        List<QuizChoice> choices = new ArrayList<>();
        for (Choice choice : question.getChoices()) {
            choices.add(new QuizChoice(choice.getId(), choice.getText()));
        }
        if (shuffleChoices) {
            Collections.shuffle(choices);
        }
        return new QuizQuestion(question.getId(), question.getText(), choices);
    }

    private static ResponseStatusException oneAnswerPerQuestion() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide one answer for each quiz question.");
    }
}
