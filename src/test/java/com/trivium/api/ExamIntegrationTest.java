package com.trivium.api;

import com.trivium.api.ExamController.Draw;
import com.trivium.api.ExamController.ExamRequest;
import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;

import static com.trivium.api.domain.QuestionCategory.ISA;
import static com.trivium.api.domain.QuestionCategory.OS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"trivium.starter-questions=false", "spring.datasource.url=jdbc:h2:mem:exam-test"})
@Transactional
class ExamIntegrationTest {
    @Autowired ExamController exams;
    @Autowired QuizService quizzes;
    @Autowired RoundProgressService progress;
    @Autowired PlayerAuth auth;
    @Autowired Clock clock;
    @Autowired QuestionRepository questions;
    @Autowired QuizSessionRepository sessions;

    @Test
    void reservesSpecificSourcesAndScoresSkipsEvenWhenSourceOrderIsMixed() {
        var key = auth.register("Learner");
        var player = auth.requirePlayer(key);
        var first = add(OS, 4, "Midterm");
        var second = add(OS, 5, "Final");
        var third = add(ISA, 3, "Quiz 3");
        var config = new ExamRequest("Practice final",
                List.of(new Draw(OS, null, 1), new Draw(ISA, 3, 1), new Draw(OS, 4, 1)),
                0, 70, false, false, false, false);
        var exam = exams.start(key, config);
        assertThat(exam.deadline()).isNull();
        assertThat(exam.questions()).extracting(QuizQuestion::id)
                .containsExactlyInAnyOrder(first.getId(), second.getId(), third.getId());
        assertThat(exam.questions()).allMatch(q -> q.choices().getFirst().text().equals("Yes"));
        var correct = new Answer(first.getId(), first.getChoices().getFirst().getId(), null);
        assertThatThrownBy(() -> quizzes.check(player, exam.sessionToken(), correct))
                .isInstanceOf(ResponseStatusException.class);
        var result = quizzes.submit(player, exam.sessionToken(), List.of(correct,
                new Answer(second.getId(), null, null), new Answer(third.getId(), null, null)), List.of(), null);
        assertThat(result.score()).isOne();
        assertThat(result.review()).hasSize(3);
        assertThat(quizzes.result(player, exam.sessionToken())).isEqualTo(result);
        var impossible = new ExamRequest("Too many", List.of(new Draw(OS, 4, 2)),
                0, 70, false, false, false, false);
        assertThatThrownBy(() -> exams.start(key, impossible)).isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    void appliesHistoryFiltersToBothCountsAndDrawsForOnlyThisPlayer() {
        var key = auth.register("Reviewer");
        var other = auth.register("Classmate");
        var player = auth.requirePlayer(key);
        var old = add(OS, 4, "Early");
        var recent = add(OS, 5, "Recent");
        add(OS, 4, "Unseen");
        for (var item : List.of(old, recent)) {
            var attempt = new QuizSession(player, item.getText(), List.of(item));
            var completed = clock.instant().minus(Duration.ofDays(item == old ? 8 : 1));
            attempt.setStartedAt(completed.minusSeconds(10));
            attempt.recordSubmission(0, Map.of(item.getId(), List.of(item.getChoices().getLast().getId())), completed);
            sessions.saveAndFlush(attempt);
        }
        assertThat(exams.sources(other, true, false).getBody()).allMatch(c -> c.questionCount() == 0);
        assertThat(exams.sources(key, true, true).getBody()).filteredOn(c -> c.id() == OS)
                .singleElement().satisfies(c -> assertThat(c.sourceCounts()).containsExactly(Map.entry(4, 1L)));
        var config = new ExamRequest("Misses", List.of(new Draw(OS, null, 1)), 0, 90, true, true, true, true);
        var exam = exams.start(key, config);
        assertThat(exam.questions()).extracting(QuizQuestion::id).containsExactly(old.getId());
        var answer = new Answer(old.getId(), old.getChoices().getFirst().getId(), null);
        assertThat(quizzes.check(player, exam.sessionToken(), answer).correct()).isTrue();
    }

    @Test
    void timerUsesOnlyAnswersSavedBeforeTheDeadline() {
        var key = auth.register("Test taker");
        var player = auth.requirePlayer(key);
        var question = add(ISA, 8, "Timed");
        var config = new ExamRequest("Timed exam", List.of(new Draw(ISA, 8, 1)), 60, 85, false, false, false, false);
        var exam = exams.start(key, config);
        var session = sessions.findByTokenAndPlayerId(exam.sessionToken(), player.getId()).orElseThrow();
        assertThat(session.getMode()).isEqualTo("exam");
        assertThat(session.getPassMark()).isEqualTo(85);
        assertThat(exam.deadline()).isEqualTo(session.getStartedAt().plus(Duration.ofHours(1)));
        var correct = new Answer(question.getId(), question.getChoices().getFirst().getId(), null);
        var saved = new RoundProgressService.Progress(0, List.of(correct), List.of(), List.of(),
                null, null, false, 1000, 1, null);
        progress.save(player, exam.sessionToken(), saved);
        session.setDeadline(clock.instant().minusSeconds(1));
        assertThatThrownBy(() -> progress.save(player, exam.sessionToken(), saved))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.GONE));
        var blank = new Answer(question.getId(), null, null);
        var result = quizzes.submit(player, exam.sessionToken(), List.of(blank), List.of(), null);
        assertThat(result.score()).isOne();
    }

    private Question add(QuestionCategory category, int source, String text) {
        var question = new Question(text, null, category);
        question.assignSourceQuiz(category, source);
        question.addChoice("Yes", true);
        question.addChoice("No", false);
        return questions.saveAndFlush(question);
    }
}
