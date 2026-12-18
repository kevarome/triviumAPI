package com.trivium.api;

import com.trivium.api.LiveRoom.Phase;
import com.trivium.api.LiveRoomController.Advance;
import com.trivium.api.LiveRoomController.Answer;
import com.trivium.api.LiveRoomController.Setup;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.List;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = {"trivium.starter-questions=false", "spring.datasource.url=jdbc:h2:mem:rooms-test"})
class LiveRoomIntegrationTest {
    @Autowired LiveRoomController rooms;
    @Autowired QuestionRepository questions;
    @Autowired PlayerAuth auth;

    private Question question(QuestionCategory category) {
        var q = new Question("Pick both", "Two correct choices", category);
        q.addChoice("One", true);
        q.addChoice("Two", true);
        q.addChoice("Three", false);
        return questions.saveAndFlush(q);
    }

    @Test
    void classmatesShareAQuestionButNeverSeeOtherAnswersOrScoresBeforeReveal() {
        var q = question(QuestionCategory.GEOGRAPHY);
        var host = auth.register("Vega");
        var peer = auth.register("Mira");
        var late = auth.register("Deneb");
        var lobby = rooms.create(host, new Setup(q.getCategory(), 3, 30));
        String code = lobby.code();
        assertThat(code).matches("[A-Z0-9]{6}");
        assertThat(lobby.question()).isNull();
        assertThat(lobby.total()).isEqualTo(1);
        var start = new Advance(Phase.LOBBY, 0);
        assertThatThrownBy(() -> rooms.advance(host, code, start)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> rooms.watch(peer, code, 0)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> rooms.join(null, code)).isInstanceOf(ResponseStatusException.class);
        var watch = rooms.watch(host, code, lobby.version());
        assertThat(watch.hasResult()).isFalse();
        var joined = rooms.join(peer, code.toLowerCase(java.util.Locale.ROOT));
        assertThat(((LiveRoom.State) ((ResponseEntity<?>) watch.getResult()).getBody()).players()).isEqualTo(joined.players());
        assertThat(rooms.join(peer, code).players()).hasSize(2);
        assertThatThrownBy(() -> rooms.advance(peer, code, start)).isInstanceOf(ResponseStatusException.class);
        var asking = rooms.advance(host, code, start);
        assertThatThrownBy(() -> rooms.advance(host, code, start)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> rooms.join(late, code)).isInstanceOf(ResponseStatusException.class);
        var ids = q.getChoices().stream().map(c -> c.getId()).toList();
        var right = new Answer(1, List.of(ids.get(1), ids.get(0)));
        assertThatThrownBy(() -> rooms.answer(peer, code, new Answer(1, List.of(-1L))))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> rooms.answer(peer, code, new Answer(1, List.of(ids.get(0), ids.get(0)))))
                .isInstanceOf(ResponseStatusException.class);
        var locked = rooms.answer(peer, code, right);
        assertThat(locked.mine()).isEqualTo(right.choices());
        assertThatThrownBy(() -> rooms.answer(peer, code, right)).isInstanceOf(ResponseStatusException.class);
        var waiting = rooms.join(host, code);
        assertThat(waiting.question()).isEqualTo(asking.question());
        assertThat(waiting.closesAt()).isEqualTo(asking.closesAt());
        assertThat(waiting.mine()).isNull();
        assertThat(waiting.correct()).isNull();
        assertThat(waiting.explanation()).isNull();
        assertThat(waiting.players()).allMatch(p -> p.points() == 0 && p.choices() == null);
        var reveal = rooms.answer(host, code, new Answer(1, List.of(ids.get(0))));
        assertThat(reveal.phase()).isEqualTo(Phase.REVEAL);
        assertThat(reveal.correct()).containsExactlyInAnyOrderElementsOf(right.choices());
        assertThat(reveal.explanation()).isEqualTo(q.getExplanation());
        assertThat(reveal.players().getFirst()).isEqualTo(new LiveRoom.Player("Mira", 1, 1, right.choices()));
        assertThat(reveal.players().getLast().points()).isZero();
        var podium = rooms.advance(host, code, new Advance(Phase.REVEAL, 1));
        assertThat(podium.phase()).isEqualTo(Phase.FINISHED);
        assertThat(podium.players()).extracting(LiveRoom.Player::points).containsExactly(1, 0);
    }

    @Test
    void deadlineAndHostClosureScoreOnceAndRejectStaleAnswers() {
        var card = LiveRoom.Card.from(question(QuestionCategory.HISTORY));
        var clock = mock(Clock.class);
        try (var scheduler = Executors.newSingleThreadScheduledExecutor()) {
            var room = new LiveRoom("ABCDEF", "Sun", "History", List.of(card, card), 20, clock, scheduler);
            room.join("Moon");
            room.advance("Sun", Phase.LOBBY, 0);
            room.answer("Moon", 1, List.copyOf(card.key()));
            when(clock.millis()).thenReturn(20000L);
            assertThatThrownBy(() -> room.answer("Sun", 1, List.copyOf(card.key())))
                    .isInstanceOf(ResponseStatusException.class);
            var expired = room.join("Sun");
            assertThat(expired.phase()).isEqualTo(Phase.REVEAL);
            assertThat(expired.players().getLast().choices()).isEmpty();
            room.advance("Sun", Phase.REVEAL, 1);
            assertThatThrownBy(() -> room.answer("Moon", 1, List.copyOf(card.key())))
                    .isInstanceOf(ResponseStatusException.class);
            room.answer("Sun", 2, List.copyOf(card.key()));
            var tie = room.advance("Sun", Phase.QUESTION, 2);
            assertThat(tie.players()).allMatch(p -> p.points() == 1 && p.rank() == 1);
            assertThatThrownBy(() -> room.advance("Sun", Phase.QUESTION, 2)).isInstanceOf(ResponseStatusException.class);
        }
    }

    @Test
    void leavingRemovesTheSeatAndHostCancellationNotifiesTheLobby() {
        question(QuestionCategory.GENERAL_KNOWLEDGE);
        var host = auth.register("Polaris");
        var guest = auth.register("Altair");
        var lobby = rooms.create(host, new Setup(null, 5, 45));
        rooms.join(guest, lobby.code());
        rooms.leave(guest, lobby.code());
        assertThat(rooms.join(host, lobby.code()).players()).hasSize(1);
        var back = rooms.join(guest, lobby.code());
        var wait = rooms.watch(guest, lobby.code(), back.version());
        rooms.leave(host, lobby.code());
        assertThat(((LiveRoom.State) ((ResponseEntity<?>) wait.getResult()).getBody()).phase()).isEqualTo(Phase.CLOSED);
        assertThatThrownBy(() -> rooms.join(guest, lobby.code())).isInstanceOf(ResponseStatusException.class);
    }
}
