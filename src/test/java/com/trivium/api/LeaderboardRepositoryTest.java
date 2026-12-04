package com.trivium.api;

import com.trivium.api.Leaderboard.LeaderboardEntry;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import com.trivium.api.domain.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:leaderboard-test")
@Transactional
class LeaderboardRepositoryTest {
    @Autowired private LeaderboardRepository leaderboard;
    @Autowired private UserRepository players;
    @Autowired private QuestionRepository questions;
    @Autowired private QuizSessionRepository sessions;

    @Test
    void ranksTiedPlayersAndCountsEachCompletedQuizOnce() {
        List<Question> pair = questions.saveAll(List.of(new Question("First"), new Question("Second")));
        User zoe = player("Zoe");
        User ada = player("Ada");
        User lin = player("Lin");
        player("No sessions");
        saveQuiz(player("In progress"), pair, null);
        sessions.flush();
        assertThat(leaderboard.findStandings()).isEqualTo(new Leaderboard(List.of(), 0));

        saveQuiz(zoe, pair, 2);
        saveQuiz(zoe, pair, null);
        saveQuiz(ada, pair, 1);
        saveQuiz(ada, pair, 1);
        saveQuiz(lin, pair, 0);
        sessions.flush();

        Leaderboard result = leaderboard.findStandings();
        assertThat(result.rankedPlayers()).isEqualTo(3);
        assertThat(result.entries()).containsExactly(
                new LeaderboardEntry(1, "Ada", 2, 4, 2),
                new LeaderboardEntry(1, "Zoe", 2, 2, 1),
                new LeaderboardEntry(3, "Lin", 0, 2, 1));
    }

    @Test
    void limitsDisplayedRowsAfterCountingAllRankedPlayers() {
        List<Question> single = List.of(questions.save(new Question("Only question")));
        for (int number = 1; number <= 51; number++) {
            saveQuiz(player("Player %02d".formatted(number)), single, 1);
        }
        sessions.flush();

        Leaderboard result = leaderboard.findStandings();
        assertThat(result.rankedPlayers()).isEqualTo(51);
        assertThat(result.entries()).hasSize(50);
        assertThat(result.entries().getFirst().username()).isEqualTo("Player 01");
        assertThat(result.entries().getLast().username()).isEqualTo("Player 50");
        assertThat(result.entries()).extracting(LeaderboardEntry::rank).containsOnly(1L);

        User lastPlayer = player("Late arrival");
        saveQuiz(lastPlayer, single, 0);
        sessions.flush();
        assertThat(leaderboard.findPlacement(lastPlayer.getId()))
                .contains(new LeaderboardRepository.Placement(52, 52));
    }

    private User player(String username) {
        return players.save(new User(username, UUID.randomUUID().toString()));
    }

    private void saveQuiz(User player, List<Question> assigned, Integer score) {
        QuizSession quiz = new QuizSession(player, UUID.randomUUID().toString(), assigned);
        if (score != null) {
            quiz.recordScore(score);
        }
        sessions.save(quiz);
    }
}
