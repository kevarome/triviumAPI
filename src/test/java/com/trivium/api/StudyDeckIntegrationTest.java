package com.trivium.api;

import com.trivium.api.FlashcardService.Deck;
import com.trivium.api.FlashcardService.Source;
import com.trivium.api.domain.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest(properties = {"trivium.starter-questions=false", "spring.datasource.url=jdbc:h2:mem:study-tools-test"})
class StudyDeckIntegrationTest {
    @Autowired PlayerAuth auth;
    @Autowired StudyDeckController study;
    @Autowired BookmarkController bookmarks;
    @Autowired QuizSessionRepository sessions;
    @Autowired QuestionRepository questions;
    @Autowired SmartReviewService review;
    @Autowired ReviewCardRepository cards;
    @Autowired Clock clock;

    private Question save(Question q) {
        q.addChoice("One", true);
        q.addChoice("Two", true);
        q.addChoice("Three", false);
        return questions.saveAndFlush(q);
    }

    private QuizSession miss(String key, Question question, LocalDate date) {
        var round = new QuizSession(auth.requirePlayer(key), UUID.randomUUID().toString(), List.of(question), date);
        round.recordSubmission(0, Map.of(question.getId(), List.of(question.getChoices().getFirst().getId())), clock.instant());
        return sessions.saveAndFlush(round);
    }

    private List<Flashcard> deck(String key, Source source) {
        return study.deck(key, new Deck(source, null, null, null, null, null)).getBody();
    }

    @Test
    void notebookGroupsPartialMissesAndKeepsNotesPrivate() {
        var key = auth.register("Nova");
        var other = auth.register("Luna");
        var q = save(new Question("Pick two", "Why"));
        miss(key, q, null);
        miss(key, q, null);
        var note = new StudyDeckController.Annotation(MistakeNote.Reason.MISREAD, " Read carefully ");
        study.update(key, q.getId(), note);
        assertThat(study.mistakes(key).getBody()).singleElement().satisfies(entry -> {
            assertThat(entry.count()).isEqualTo(2);
            assertThat(entry.card().answers()).containsExactlyInAnyOrder("One", "Two");
            assertThat(entry.card().explanation()).isEqualTo("Why");
            assertThat(entry.note()).isEqualTo("Read carefully");
            assertThat(entry.reason()).isEqualTo(MistakeNote.Reason.MISREAD);
        });
        assertThat(study.mistakes(other).getBody()).isEmpty();
        assertThatThrownBy(() -> study.update(other, q.getId(), note)).isInstanceOf(ResponseStatusException.class);
        assertThat(deck(key, Source.MISTAKES)).hasSize(1);
        study.update(key, q.getId(), new StudyDeckController.Annotation(null, ""));
        assertThat(study.mistakes(key).getBody().getFirst().note()).isEmpty();
    }

    @Test
    void unreleasedAnswersStayHiddenAndClosedDailyCardsCanBeRated() {
        var key = auth.register("Lyra");
        var now = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        var q = save(Question.daily("Private", "Wait", QuestionCategory.HISTORY));
        var round = miss(key, q, now);
        bookmarks.save(key, round.getToken(), q.getId());
        assertThat(deck(key, Source.BOOKMARKS)).isEmpty();
        assertThat(deck(key, Source.MISTAKES)).isEmpty();
        assertThat(study.mistakes(key).getBody()).isEmpty();
        var again = new StudyDeckController.Rating(ReviewCard.Recall.AGAIN);
        assertThatThrownBy(() -> study.rate(key, q.getId(), again)).isInstanceOf(ResponseStatusException.class);
        var old = save(Question.daily("Closed", "Released", QuestionCategory.HISTORY));
        miss(key, old, now.minusDays(1));
        study.rate(key, old.getId(), again);
        assertThat(deck(key, Source.REVIEW)).extracting(Flashcard::id).containsExactly(old.getId());
        assertThat(deck(key, Source.PRACTICE)).extracting(Flashcard::id).doesNotContain(q.getId(), old.getId());
    }

    @Test
    void practiceRespectsSourceFiltersAndCannotBeUsedToRequestSpecificAnswers() {
        String key = auth.register("Vega");
        var first = new Question("First lecture", null, QuestionCategory.OS_LECTURES);
        first.assignSourceQuiz(QuestionCategory.OS_LECTURES, 1);
        save(first);
        var second = new Question("Second lecture", null, QuestionCategory.OS_LECTURES);
        second.assignSourceQuiz(QuestionCategory.OS_LECTURES, 2);
        save(second);
        var filtered = new Deck(Source.PRACTICE, QuestionCategory.OS_LECTURES, null, List.of(1), null, null);
        assertThat(study.deck(key, filtered).getBody()).singleElement().satisfies(card -> {
            assertThat(card.id()).isEqualTo(first.getId());
            assertThat(card.choices()).containsExactlyInAnyOrder("One", "Two", "Three");
        });
        var mixed = new Deck(Source.PRACTICE, null, List.of(QuestionCategory.OS_LECTURES), null, 1, null);
        assertThat(study.deck(key, mixed).getBody()).hasSize(1);
        for (Source source : Source.values()) {
            var requested = new Deck(source, null, null, null, null, List.of(first.getId()));
            assertThatThrownBy(() -> study.deck(key, requested)).isInstanceOf(ResponseStatusException.class);
        }
    }

    @Test
    void unfinishedChallengesHidePriorMistakesUntilSubmission() {
        String key = auth.register("Mira");
        var question = save(new Question("Hidden"));
        miss(key, question, null);
        var challenge = new QuizSession(auth.requirePlayer(key), UUID.randomUUID().toString(), List.of(question));
        challenge.setMode("challenge");
        sessions.saveAndFlush(challenge);
        assertThat(study.mistakes(key).getBody()).isEmpty();
        assertThat(deck(key, Source.MISTAKES)).isEmpty();
        challenge.recordSubmission(0, Map.of(), clock.instant());
        sessions.saveAndFlush(challenge);
        assertThat(study.mistakes(key).getBody()).singleElement().satisfies(entry -> assertThat(entry.count()).isEqualTo(2));
    }

    @Test
    void smartReviewCountsActiveStagesAndDealsOnlyDueQuestionsInOrder() {
        var player = auth.requirePlayer(auth.register("Cassiopeia"));
        var now = clock.instant().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        var first = save(new Question("Due first"));
        var second = save(new Question("Due second"));
        var scheduled = save(new Question("Scheduled"));
        var later = save(new Question("Later"));
        var retired = save(new Question("Retired"));
        retired.archive();
        questions.saveAndFlush(retired);
        for (var question : List.of(second, first, scheduled, later, retired)) {
            var card = new ReviewCard(player, question);
            card.rate(ReviewCard.Recall.AGAIN, now);
            if (question == first) card.rate(ReviewCard.Recall.HARD, now.minus(Duration.ofDays(2)));
            if (question == scheduled) card.rate(ReviewCard.Recall.HARD, now);
            if (question == later) card.rate(ReviewCard.Recall.EASY, now);
            cards.save(card);
        }

        var summary = review.summary(player);
        assertThat(summary.stages()).isEqualTo(Map.of("guessed", 2, "missed", 1, "mastered", 1));
        assertThat(summary.due()).isEqualTo(2);
        assertThat(summary.next()).isEqualTo(now.plus(Duration.ofDays(1)));
        assertThat(review.due(player, now)).extracting(Question::getId)
                .containsExactly(first.getId(), second.getId());
    }

    @Test
    void ratingsChangeTheDueDateWithoutMakingScoredRounds() {
        var key = auth.register("Orion");
        var player = auth.requirePlayer(key);
        var q = save(new Question("Practice"));
        var exam = new QuizSession(player, UUID.randomUUID().toString(), List.of(q));
        exam.setMode("exam");
        sessions.saveAndFlush(exam);
        assertThat(deck(key, Source.PRACTICE)).extracting(Flashcard::id).doesNotContain(q.getId());
        sessions.delete(exam);
        var before = sessions.count();
        int[] days = {0, 1, 3, 7};
        for (var rating : ReviewCard.Recall.values()) {
            study.rate(key, q.getId(), new StudyDeckController.Rating(rating));
            var card = cards.findByPlayerIdAndQuestionId(player.getId(), q.getId()).orElseThrow();
            assertThat(card.getDueAt()).isCloseTo(clock.instant().plus(Duration.ofDays(days[rating.ordinal()])),
                    within(2, java.time.temporal.ChronoUnit.SECONDS));
            assertThat(review.summary(player).due()).isEqualTo(rating == ReviewCard.Recall.AGAIN ? 1 : 0);
        }
        assertThat(sessions.count()).isEqualTo(before);
    }
}
