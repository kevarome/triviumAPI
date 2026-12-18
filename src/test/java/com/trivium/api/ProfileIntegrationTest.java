package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"trivium.starter-questions=false", "spring.datasource.url=jdbc:h2:mem:profile-test"})
@Transactional
class ProfileIntegrationTest {
    @Autowired private ProfileController profile;
    @Autowired private QuizController quizzes;
    @Autowired private PlayerAuth auth;
    @Autowired private Clock clock;
    @Autowired private QuestionRepository questions;
    @Autowired private QuizSessionRepository sessions;
    @Autowired private NamedParameterJdbcTemplate db;

    @Test
    void universeTracksOnlyPlayableQuestionsAndPracticesOneStarPrivately() {
        var key = auth.register("Stargazer");
        var other = auth.register("Observer");
        var star = new Question("Pick one");
        star.addChoice("Correct", true);
        star.addChoice("Wrong", false);
        var daily = Question.daily("Secret", null, QuestionCategory.HISTORY);
        var archived = new Question("Retired");
        archived.archive();
        var older = new Question("Replaced");
        older.supersedeWith(star);
        questions.saveAllAndFlush(List.of(star, older, daily, archived));
        for (var excluded : List.of(daily, archived, older)) {
            assertThatThrownBy(() -> quizzes.atlas(key, excluded.getId())).isInstanceOf(ResponseStatusException.class);
        }
        assertThatThrownBy(() -> profile.universe(null)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> quizzes.atlas(null, star.getId())).isInstanceOf(ResponseStatusException.class);
        var round = quizzes.atlas(key, star.getId());
        assertThat(round.questions()).singleElement().satisfies(q -> assertThat(q.id()).isEqualTo(star.getId()));
        var answer = new QuizController.Answer(star.getId(), star.getChoices().getFirst().getId(), null);
        quizzes.submit(key, new QuizController.SubmitRequest(round.sessionToken(), List.of(answer), null, 3));
        sessions.flush();
        assertThat(profile.dashboard(key).recent().getFirst().mode()).isEqualTo("atlas");
        assertThat(profile.universe(key).getBody()).containsExactly(new ProfileService.QuestionStar(
                star.getId(), QuestionCategory.GENERAL_KNOWLEDGE, null, "Pick one", 1, 0));
        assertThat(profile.universe(other).getBody()).singleElement().satisfies(q -> assertThat(q.correct()).isZero());
    }

    @Test
    void measuresUniqueMasteryAndMultiSelectAccuracyForJustTheSignedInPlayer() {
        var key = auth.register("Test player");
        var player = auth.requirePlayer(key);
        var other = auth.register("Another player");
        var multi = new Question("Select both", null, QuestionCategory.OS_LECTURES);
        multi.assignSourceQuiz(QuestionCategory.OS_LECTURES, 3);
        multi.addChoice("A", true);
        multi.addChoice("B", true);
        multi.addChoice("C", false);
        questions.saveAndFlush(multi);
        var a = multi.getChoices().getFirst().getId();
        var b = multi.getChoices().get(1).getId();
        var at = clock.instant();
        submit(player, multi, at.minusSeconds(90), 0, List.of(a));
        submit(player, multi, at.minusSeconds(60), 0, List.of(a));
        sessions.saveAndFlush(new QuizSession(player, "pending", List.of(multi)));

        var weak = profile.dashboard(key);
        assertThat(profile.cards(key).getBody()).isEqualTo(weak.categories());
        assertThat(profile.universe(key).getBody()).containsExactly(new ProfileService.QuestionStar(
                multi.getId(), QuestionCategory.OS_LECTURES, 3, "Select both", 0, 2));
        assertThat(weak.rounds()).isEqualTo(2);
        assertThat(weak.mostMissed()).containsExactly(
                new ProfileService.Miss(multi.getId(), QuestionCategory.OS_LECTURES, "Select both", 2));
        assertThat(weak.weakTopics()).containsExactly(new ProfileService.Topic(QuestionCategory.OS_LECTURES, 3, 0, 2));
        assertThat(profile.unlocks(key)).isEmpty();
        assertThat(db.queryForList("select q.id from questions q where q.id in (" +
                ProfileRepository.MISSED_QUESTIONS + ")", Map.of("player", player.getId()), Long.class))
                .containsExactly(multi.getId());

        submit(player, multi, at.minusSeconds(30), 1, List.of(b, a));
        submit(player, multi, at, 1, List.of(a, b));
        var progress = profile.dashboard(key);
        var cards = profile.cards(key);
        assertThat(cards.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(cards.getBody()).isEqualTo(progress.categories());
        assertThat(profile.cards(other).getBody()).singleElement().satisfies(c -> assertThat(c.mastered()).isZero());
        assertThatThrownBy(() -> profile.cards(null)).isInstanceOf(ResponseStatusException.class);
        assertThat(progress.seconds()).isEqualTo(48);
        assertThat(progress.timedQuestions()).isEqualTo(4);
        assertThat(progress.categories()).singleElement().satisfies(category -> {
            assertThat(category.mastered()).isEqualTo(1);
            assertThat(category.attempts()).isEqualTo(4);
            assertThat(category.correct()).isEqualTo(2);
            assertThat(category.stars()).hasSize(6).allMatch(ProfileService.Star::earned);
        });
        assertThat(profile.unlocks(key)).containsExactly(QuestionCategory.OS_LECTURES);
        assertThat(profile.dashboard(other).recent()).isEmpty();
        assertThat(profile.unlocks(other)).isEmpty();
        assertThatThrownBy(() -> profile.dashboard(null)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> profile.unlocks("invalid")).isInstanceOf(ResponseStatusException.class);

        multi.archive();
        questions.flush();
        var retired = profile.dashboard(key);
        assertThat(retired.rounds()).isEqualTo(4);
        assertThat(retired.mostMissed()).isEmpty();
        assertThat(retired.categories()).isEmpty();
        assertThat(profile.cards(key).getBody()).isEmpty();
    }

    @Test
    void countsDailyStreaksWithoutExposingAnswerDetails() {
        var key = auth.register("Daily player");
        var player = auth.requirePlayer(key);
        var today = LocalDate.now(clock);
        var question = new Question("Hidden daily prompt");
        question.addChoice("Correct", true);
        question.addChoice("Incorrect", false);
        questions.saveAndFlush(question);
        for (int daysAgo : List.of(8, 7, 6, 1, 0)) {
            var date = today.minusDays(daysAgo);
            var quiz = new QuizSession(player, "daily-" + date, List.of(question), date);
            quiz.recordSubmission(0, Map.of(question.getId(), List.of(question.getChoices().getLast().getId())),
                    date.atStartOfDay(clock.getZone()).toInstant());
            sessions.save(quiz);
        }
        sessions.flush();
        var result = profile.dashboard(key);
        assertThat(result.streaks()).isEqualTo(new ProfileService.Streaks(2, 3));
        assertThat(ProfileService.streaks(result.recent(), today.plusDays(1)).current()).isEqualTo(2);
        assertThat(ProfileService.streaks(result.recent(), today.plusDays(2)).current()).isZero();
        assertThat(result.rounds()).isEqualTo(5);
        assertThat(result.recent()).allMatch(round -> round.category() == null && round.mode().equals("daily"));
        assertThat(result.categories().getFirst().attempts()).isZero();
        assertThat(profile.universe(key).getBody().getFirst().misses()).isZero();
        assertThat(result.mostMissed()).isEmpty();
        assertThat(result.weakTopics()).isEmpty();
    }

    private void submit(User player, Question question, Instant at, int score, List<Long> selections) {
        var quiz = new QuizSession(player, UUID.randomUUID().toString(), List.of(question));
        quiz.setStartedAt(at.minusSeconds(12));
        quiz.recordSubmission(score, Map.of(question.getId(), selections), at);
        sessions.saveAndFlush(quiz);
    }
}
