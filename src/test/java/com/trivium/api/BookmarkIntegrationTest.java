package com.trivium.api;

import com.trivium.api.BookmarkController.StudyRequest;
import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.domain.BookmarkRepository;
import com.trivium.api.domain.Question;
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
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"trivium.starter-questions=false", "spring.datasource.url=jdbc:h2:mem:bookmarks-test"})
class BookmarkIntegrationTest {
    @Autowired BookmarkController bookmarks;
    @Autowired BookmarkRepository repository;
    @Autowired PlayerAuth auth;
    @Autowired QuestionRepository questions;
    @Autowired QuizSessionRepository sessions;
    @Autowired DailyService daily;
    @Autowired QuizService quizzes;
    @Autowired LeaderboardRepository standings;

    private Question add(String text) {
        var question = new Question(text, "Explanation");
        question.addChoice("Correct", true);
        question.addChoice("Incorrect", false);
        return questions.saveAndFlush(question);
    }

    private QuizSession attempt(String key, String mode, Question... assigned) {
        var session = new QuizSession(auth.requirePlayer(key), UUID.randomUUID().toString(), List.of(assigned));
        session.setMode(mode);
        return sessions.saveAndFlush(session);
    }

    private static void fails(HttpStatus status, Runnable action) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode()).isEqualTo(status));
    }

    @Test
    void onlyTheOwnerCanStudyAssignedCardsAndRemovingThemDoesNotBreakAnActiveRound() {
        String key = auth.register("Lea");
        String other = auth.register("Lou");
        var player = auth.requirePlayer(key);
        var first = add("First");
        var second = add("Second");
        var token = attempt(key, "practice", first, second).getToken();
        fails(HttpStatus.UNAUTHORIZED, () -> bookmarks.list(null));
        fails(HttpStatus.NOT_FOUND, () -> bookmarks.save(other, token, first.getId()));
        fails(HttpStatus.NOT_FOUND, () -> bookmarks.save(key, token, add("Other card").getId()));
        var saved = bookmarks.save(key, token, first.getId());
        assertThat(bookmarks.save(key, token, first.getId())).isEqualTo(saved);
        bookmarks.save(key, token, second.getId());
        bookmarks.remove(other, first.getId());
        assertThat(bookmarks.list(other).getBody()).isEmpty();
        assertThat(bookmarks.list(key).getBody()).extracting(BookmarkService.Card::id)
                .containsExactly(second.getId(), first.getId());
        var subset = new StudyRequest(List.of(first.getId()));
        fails(HttpStatus.CONFLICT, () -> bookmarks.start(other, subset));
        quizzes.discard(player, token);
        var study = bookmarks.start(key, subset);
        assertThat(study.questions()).extracting(QuizQuestion::id).containsExactly(first.getId());
        bookmarks.remove(key, first.getId());
        bookmarks.remove(key, first.getId());
        assertThat(bookmarks.start(key, null).questions()).extracting(QuizQuestion::id).containsExactly(second.getId());
        var answer = new Answer(first.getId(), first.getChoices().getFirst().getId(), null);
        assertThat(quizzes.submit(player, study.sessionToken(), List.of(answer), List.of(), 10).score()).isOne();
        assertThat(standings.findPlacement(player.getId(), null, null)).isEmpty();
    }

    @Test
    @Transactional
    void dailyUnlocksAtUtcCloseEvenIfTheAttemptWasDiscarded() {
        String key = auth.register("Cass");
        var player = auth.requirePlayer(key);
        var day = daily.start(player);
        long id = day.questions().getFirst().id();
        var saved = bookmarks.save(key, day.sessionToken(), id);
        assertThat(saved.lockedBy()).isEqualTo("daily");
        assertThat(saved.lockedUntil()).isEqualTo(day.closesAt());
        quizzes.discard(player, day.sessionToken());
        fails(HttpStatus.CONFLICT, () -> bookmarks.start(key, new StudyRequest(List.of(id))));
        var unlocked = new BookmarkService(repository, questions, sessions, Clock.fixed(day.closesAt(), ZoneOffset.UTC));
        assertThat(unlocked.list(player).getFirst().lockedBy()).isNull();
        assertThat(unlocked.start(player, null).questions()).extracting(QuizQuestion::id).containsExactly(id);
    }

    @Test
    void examAndChallengeCardsBecomeAvailableWhenTheirAttemptsEnd() {
        String key = auth.register("Juno");
        var player = auth.requirePlayer(key);
        for (String mode : List.of("exam", "challenge")) {
            var item = add(mode);
            var token = attempt(key, mode, item).getToken();
            assertThat(bookmarks.save(key, token, item.getId()).lockedBy()).isEqualTo(mode);
            fails(HttpStatus.CONFLICT, () -> bookmarks.start(key, new StudyRequest(List.of(item.getId()))));
            var answer = new Answer(item.getId(), item.getChoices().getFirst().getId(), null);
            quizzes.submit(player, token, List.of(answer), List.of(), 10);
            assertThat(bookmarks.list(key).getBody().getFirst().lockedBy()).isNull();
        }
        assertThat(bookmarks.start(key, null).questions()).hasSize(2);
    }

    @Test
    @Transactional
    void theSavedRevisionKeepsItsOriginalChoices() {
        String key = auth.register("Vega");
        var original = add("Original prompt");
        var token = attempt(key, "practice", original).getToken();
        bookmarks.save(key, token, original.getId());
        original.supersedeWith(add("Replacement"));
        questions.flush();
        var card = bookmarks.start(key, null).questions().getFirst();
        assertThat(card.id()).isEqualTo(original.getId());
        assertThat(card.text()).isEqualTo("Original prompt");
        assertThat(card.choices()).extracting(QuizController.QuizChoice::id)
                .containsExactlyInAnyOrder(original.getChoices().getFirst().getId(),
                        original.getChoices().getLast().getId());
    }
}
