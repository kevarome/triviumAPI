package com.trivium.api;

import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.QuizController.StartedQuiz;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "trivium.starter-questions=false",
        "spring.datasource.url=jdbc:h2:mem:friend-challenge;DB_CLOSE_DELAY=-1"
})
class FriendChallengeIntegrationTest {
    @Autowired PlayerAuth auth;
    @Autowired QuestionRepository questions;
    @Autowired QuizService quizzes;
    @Autowired ChallengeService challenges;
    @Autowired LeaderboardRepository board;
    @Autowired DailyService daily;

    @Test
    void invitationKeepsPrivateAnswersAndRematchesOffTheLeaderboard() {
        User host = auth.requirePlayer(auth.register("Nova"));
        User guest = auth.requirePlayer(auth.register("Lyra"));
        User other = auth.requirePlayer(auth.register("Cosmo"));
        Question one = new Question("One answer");
        one.addChoice("Right", true);
        one.addChoice("Wrong", false);
        Question many = new Question("Select both");
        many.addChoice("Alpha", true);
        many.addChoice("Beta", true);
        many.addChoice("Wrong", false);
        questions.saveAll(List.of(one, many));
        var source = quizzes.start(host, 2, null, false, List.of(), null);
        conflict(() -> challenges.invite(host, source.sessionToken()));
        conflict(() -> challenges.invite(host, daily.start(host).sessionToken()));
        finish(host, source, true);
        String code = challenges.invite(host, source.sessionToken()).code();
        assertThat(code).isNotEqualTo(source.sessionToken());
        assertThat(challenges.invite(host, source.sessionToken()).code()).isEqualTo(code);
        assertThat(challenges.info(code, null).comparison()).isNull();
        assertThat(challenges.info(code, guest).state()).isEqualTo("play");
        conflict(() -> challenges.start(code, host));
        var first = challenges.start(code, guest);
        assertThat(challenges.start(code, guest).sessionToken()).isEqualTo(first.sessionToken());
        conflict(() -> challenges.start(code, other));
        conflict(() -> challenges.rematch(code, host));
        conflict(() -> quizzes.check(guest, first.sessionToken(), answers(first, false).getFirst()));
        quizzes.discard(guest, first.sessionToken());
        var second = challenges.start(code, guest);
        assertThat(second.sessionToken()).isNotEqualTo(first.sessionToken());
        assertThat(ids(second)).isEqualTo(ids(source));
        assertThat(challenges.info(code, guest).comparison()).isNull();
        assertThat(challenges.info(code, host).state()).isEqualTo("waiting");
        finish(guest, second, false);
        conflict(() -> challenges.invite(guest, second.sessionToken()));
        assertThat(challenges.info(code, other).comparison()).isNull();
        assertThat(challenges.info(code, null).comparison()).isNull();
        var results = challenges.info(code, guest).comparison();
        assertThat(results.you().score()).isZero();
        assertThat(results.friend().score()).isEqualTo(2);
        assertThat(results.friend().seconds()).isPositive();
        assertThat(results.cards()).hasSize(2).allMatch(card -> !card.you().correct() && card.friend().correct());
        assertThat(results.cards()).anyMatch(card -> card.correct().equals(List.of("Alpha", "Beta")));
        String again = challenges.rematch(code, guest).code();
        assertThat(challenges.rematch(code, host).code()).isEqualTo(again);
        conflict(() -> challenges.start(again, other));
        var replay = challenges.start(again, host);
        var opponent = challenges.start(again, guest);
        assertThat(ids(replay)).isEqualTo(ids(opponent));
        finish(host, replay, false);
        assertThat(challenges.info(again, guest).comparison()).isNull();
        finish(guest, opponent, true);
        assertThat(challenges.info(again, guest).comparison().you().score()).isEqualTo(2);
        assertThat(challenges.info(code, guest).comparison().you().score()).isZero();
        assertThat(board.findStandings(null, null).rankedPlayers()).isOne();
        assertThat(board.findStandings(null, QuestionCategory.GENERAL_KNOWLEDGE)
                .entries().getFirst().quizzesPlayed()).isOne();
    }

    private void finish(User player, StartedQuiz quiz, boolean correct) {
        quizzes.submit(player, quiz.sessionToken(), answers(quiz, correct), List.of(), null);
    }

    private List<Answer> answers(StartedQuiz quiz, boolean correct) {
        return quiz.questions().stream().map(question -> new Answer(question.id(), null,
                question.choices().stream().filter(choice -> !choice.text().equals("Wrong") == correct)
                        .map(QuizController.QuizChoice::id).toList())).toList();
    }

    private List<Long> ids(StartedQuiz quiz) {
        return quiz.questions().stream().map(QuizQuestion::id).toList();
    }

    private void conflict(Runnable task) {
        assertThatThrownBy(task::run).isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
    }
}
