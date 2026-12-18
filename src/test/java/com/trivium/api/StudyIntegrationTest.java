package com.trivium.api;

import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.QuizChoice;
import com.trivium.api.RoundProgressService.Progress;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.ReviewCard;
import com.trivium.api.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"trivium.starter-questions=false", "spring.datasource.url=jdbc:h2:mem:study-test"})
class StudyIntegrationTest {
    @Autowired QuizService quizzes;
    @Autowired SmartReviewService reviews;
    @Autowired RoundProgressService progress;
    @Autowired QuestionRepository questions;
    @Autowired LeaderboardRepository standings;
    @Autowired DailyLeaderboardRepository dailies;
    @Autowired DailyService daily;
    @Autowired PlayerAuth auth;
    @Autowired Clock clock;

    private User register(String name) {
        return auth.requirePlayer(auth.register(name));
    }

    private Question add(String text) {
        var question = new Question(text, "Explanation");
        question.addChoice("Yes", true);
        question.addChoice("No", false);
        return questions.saveAndFlush(question);
    }

    @Test
    void incorrectAndGuessedCardsFollowDifferentSchedules() {
        var card = new ReviewCard(new User("Reader", "unused"), new Question("A"));
        Instant start = clock.instant();
        card.schedule(true, true, start);
        assertThat(card.getDueAt()).isEqualTo(start.plus(Duration.ofDays(1)));
        card.schedule(true, false, card.getDueAt());
        assertThat(card.getStage()).isEqualTo("confident");
        assertThat(card.getDueAt()).isEqualTo(start.plus(Duration.ofDays(4)));
        card.schedule(true, false, card.getDueAt());
        assertThat(card.getStage()).isEqualTo("mastered");
        assertThat(card.getDueAt()).isEqualTo(start.plus(Duration.ofDays(11)));
        card.schedule(false, true, start);
        assertThat(card.getDueAt()).isEqualTo(start);
        assertThat(card.getStage()).isEqualTo("missed");
    }

    @Test
    void smartReviewPersistsGuessesAndOnlyDealsDueCardsWithoutRankingThem() {
        var player = register("Reviewer");
        add("First card");
        add("Second card");
        var quiz = quizzes.start(player, 2, null, false, List.of(), null);
        var first = quiz.questions().getFirst();
        var second = quiz.questions().getLast();
        var wrong = first.choices().stream().filter(c -> c.text().equals("No")).findFirst().orElseThrow();
        var right = second.choices().stream().filter(c -> c.text().equals("Yes")).findFirst().orElseThrow();
        quizzes.submit(player, quiz.sessionToken(), List.of(new Answer(first.id(), wrong.id(), null),
                new Answer(second.id(), right.id(), null)), List.of(second.id()), null);
        assertThat(reviews.summary(player).stages()).containsEntry("missed", 1).containsEntry("guessed", 1);
        assertThat(reviews.summary(register("Not reviewer")).due()).isZero();
        var review = reviews.start(player);
        assertThat(review.questions()).hasSize(1);
        assertThat(review.questions().getFirst().id()).isEqualTo(first.id());
        var correct = first.choices().stream().filter(c -> c.text().equals("Yes")).findFirst().orElseThrow();
        quizzes.submit(player, review.sessionToken(), List.of(new Answer(first.id(), correct.id(), null)), List.of(), null);
        assertThat(reviews.summary(player).due()).isZero();
        assertThat(reviews.summary(player).stages()).containsEntry("confident", 1);
        assertThat(standings.findStandings(null, null).entries()).filteredOn(e -> e.username().equals("Reviewer"))
                .singleElement().satisfies(entry -> assertThat(entry.quizzesPlayed()).isOne());
    }

    @Test
    void savesArePrivateKeepLockedAnswersAndDisappearOnSubmissionOrDiscard() {
        var player = register("Saved");
        var other = register("Other");
        add("Saved question");
        var quiz = quizzes.start(player, 1, null, false, List.of(), null);
        var token = quiz.sessionToken();
        var question = quiz.questions().getFirst();
        var selected = new Answer(question.id(), question.choices().getFirst().id(), null);
        var locked = quizzes.check(player, token, selected);
        var data = new Progress(0, List.of(selected), List.of(question.id()), List.of(0),
                List.of(question.choices().stream().map(QuizChoice::id).toList()), null, true, 5500, 1, null);
        progress.save(player, token, data);
        assertThat(progress.saved(other)).isEmpty();
        assertThatThrownBy(() -> progress.resume(other, token)).isInstanceOf(ResponseStatusException.class);
        assertThat(progress.saved(player)).hasSize(1);
        var restored = progress.resume(player, token);
        assertThat(restored.questions()).isEqualTo(quiz.questions());
        assertThat(restored.feedback()).isEqualTo(locked);
        assertThat(restored.progress()).isEqualTo(data);
        quizzes.submit(player, token, List.of(selected), data.guesses(), 6);
        assertThat(progress.saved(player)).isEmpty();
        assertThatThrownBy(() -> progress.resume(player, token)).isInstanceOf(ResponseStatusException.class);
        var discard = quizzes.start(player, 1, null, false, List.of(), null);
        var card = discard.questions().getFirst();
        progress.save(player, discard.sessionToken(), new Progress(0, List.of(new Answer(card.id(), null, null)),
                List.of(), List.of(), List.of(card.choices().stream().map(QuizChoice::id).toList()), null, false, 0, 1, null));
        quizzes.discard(player, discard.sessionToken());
        assertThat(progress.saved(player)).isEmpty();
    }

    @Test
    void skippedQuestionsStayOpenAndOnlyCheckedAnswersReturnFeedbackOnResume() {
        var player = register("Navigator");
        add("Skipped");
        add("Checked");
        add("Still open");
        var quiz = quizzes.start(player, 3, null, false, List.of(), null);
        var token = quiz.sessionToken();
        var cards = quiz.questions();
        var blank = new Answer(cards.get(0).id(), null, null);
        var second = new Answer(cards.get(1).id(), cards.get(1).choices().getFirst().id(), null);
        var third = new Answer(cards.get(2).id(), null, null);
        var feedback = quizzes.check(player, token, second);
        var order = cards.stream().map(q -> q.choices().stream().map(QuizChoice::id).toList()).toList();
        var state = new Progress(2, List.of(blank, second, third), List.of(), List.of(), order, null, true, 500, 1, List.of(0));
        progress.save(player, token, state);
        assertThat(progress.saved(player).getFirst().answered()).isOne();
        var resumed = progress.resume(player, token);
        assertThat(resumed.progress()).isEqualTo(state);
        assertThat(resumed.feedback()).isNull();
        assertThat(resumed.checkedAnswers()).containsOnlyKeys(1).containsEntry(1, feedback);
        var cleared = new Progress(0, List.of(blank, new Answer(second.questionId(), null, null), third),
                List.of(), List.of(), order, null, true, 600, 2, List.of(0));
        assertThatThrownBy(() -> progress.save(player, token, cleared)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> quizzes.submit(player, token, state.answers(), List.of(), 1))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void onlyRankedDaysEarnStampsAndTheOpenDayCannotBePracticed() {
        var player = register("Sky");
        var now = daily.start(player);
        var day = now.date();
        assertThatThrownBy(() -> daily.archive(player, day)).isInstanceOf(ResponseStatusException.class);
        var history = daily.archive(player, day.minusDays(1));
        var archive = quizzes.submit(player, history.sessionToken(), history.questions().stream()
                .map(q -> new Answer(q.id(), q.choices().getFirst().id(), null)).toList(), List.of(), null);
        assertThat(archive.review()).hasSize(5);
        assertThat(dailies.findPlacement(day.minusDays(1), player.getId())).isEmpty();
        assertThat(standings.findPlacement(player.getId(), null, null)).isEmpty();
        var result = quizzes.submit(player, now.sessionToken(), now.questions().stream()
                .map(q -> new Answer(q.id(), q.choices().getFirst().id(), null)).toList(), List.of(), null);
        assertThat(result.review()).isEmpty();
        assertThat(reviews.summary(player).due()).isZero();
        assertThat(dailies.collection(day.withDayOfMonth(1), player.getId())).singleElement().satisfies(stamp -> {
            assertThat(stamp.date()).isEqualTo(day);
            assertThat(stamp.score()).isEqualTo(result.score());
            assertThat(stamp.token()).isEqualTo(now.sessionToken());
            assertThat(stamp.rank()).isOne();
        });
    }
}
