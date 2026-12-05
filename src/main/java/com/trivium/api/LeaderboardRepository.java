package com.trivium.api;

import com.trivium.api.Leaderboard.LeaderboardEntry;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Repository
class LeaderboardRepository {
    // Count questions per completed quiz first so each quiz contributes its score exactly once.
    private static final String STANDINGS = """
            with completed_quizzes as (
                select quiz.player_id, quiz.score, count(assigned.question_id) as question_count
                from quiz_sessions quiz
                left join quiz_session_questions assigned on assigned.session_id = quiz.id
                where quiz.score is not null and quiz.daily_date is null
                group by quiz.id, quiz.player_id, quiz.score
            ),
            player_totals as (
                select player_id,
                       sum(score) as correct_answers,
                       sum(question_count) as questions_answered,
                       count(*) as quizzes_played
                from completed_quizzes
                group by player_id
            ),
            ranked as (
                select players.id as player_id, rank() over (order by correct_answers desc) as player_rank,
                       players.username, correct_answers, questions_answered, quizzes_played,
                       count(*) over () as ranked_players
                from player_totals
                join players on players.id = player_totals.player_id
            )
            """;

    private final JdbcTemplate database;

    LeaderboardRepository(JdbcTemplate database) {
        this.database = database;
    }

    Leaderboard findStandings() {
        String topPlayers = STANDINGS + """
                select * from ranked
                order by player_rank, username, player_id
                fetch first 50 rows only
                """;
        return database.query(topPlayers, rows -> {
            List<LeaderboardEntry> entries = new ArrayList<>();
            long rankedPlayers = 0;
            while (rows.next()) {
                rankedPlayers = rows.getLong("ranked_players");
                entries.add(new LeaderboardEntry(
                        rows.getLong("player_rank"),
                        rows.getString("username"),
                        rows.getLong("correct_answers"),
                        rows.getLong("questions_answered"),
                        rows.getLong("quizzes_played")));
            }
            return new Leaderboard(entries, rankedPlayers);
        });
    }

    Optional<Placement> findPlacement(long playerId) {
        String personalRank = STANDINGS + "select player_rank, ranked_players from ranked where player_id = ?";
        return database.query(personalRank,
                (row, index) -> new Placement(row.getLong("player_rank"), row.getLong("ranked_players")),
                playerId).stream().findFirst();
    }

    record Placement(long rank, long rankedPlayers) {
    }
}
