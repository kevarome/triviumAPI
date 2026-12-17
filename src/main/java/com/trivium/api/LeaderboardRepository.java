package com.trivium.api;

import com.trivium.api.Leaderboard.LeaderboardEntry;
import com.trivium.api.domain.QuestionCategory;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Repository
class LeaderboardRepository {
    // Count questions per completed quiz first so each quiz contributes its score exactly once.
    private static final String COMPLETED = """
            with completed_quizzes as (
                select quiz.player_id, quiz.score, count(assigned.question_id) as question_count
                from quiz_sessions quiz
                left join quiz_session_questions assigned on assigned.session_id = quiz.id
                where quiz.score is not null and quiz.daily_date is null
                    and coalesce(quiz.round_mode, 'practice') = 'practice' %s
                group by quiz.id, quiz.player_id, quiz.score
            ),
            """;

    // A mixed quiz contributes just its matching questions. Match every correct
    // choice and reject extra choices, including single selections on multi-selects.
    private static final String BY_CATEGORY = """
            with selections as (
                select session_id, question_id, choice_id from quiz_session_answers
                union all
                select session_id, question_id, choice_id from quiz_session_multiple_choices
            ),
            answers as (
                select quiz.player_id, quiz.id as session_id, q.id as question_id,
                       case when count(*) = sum(case when c.correct then 1 else 0 end)
                                  and count(*) = (select count(*) from choices k where k.question_id = q.id and k.correct)
                            then 1 else 0 end as points
                from quiz_sessions quiz
                join selections s on quiz.id = s.session_id
                join questions q on q.id = s.question_id
                join choices c on c.id = s.choice_id
                where quiz.score is not null and quiz.daily_date is null
                    and coalesce(quiz.round_mode, 'practice') = 'practice' %s
                  and coalesce(q.category, 'GENERAL_KNOWLEDGE') = :category
                group by quiz.player_id, quiz.id, q.id
            ),
            completed_quizzes as (
                select player_id, sum(points) as score, count(*) as question_count
                from answers group by player_id, session_id
            ),
            """;

    private static final String RANKINGS = """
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

    private final NamedParameterJdbcTemplate database;

    LeaderboardRepository(NamedParameterJdbcTemplate database) {
        this.database = database;
    }

    private String standings(Instant since, QuestionCategory category, MapSqlParameterSource parameters) {
        if (category != null) parameters.addValue("category", category.name());
        if (since != null) parameters.addValue("since", since.atOffset(java.time.ZoneOffset.UTC));
        return (category == null ? COMPLETED : BY_CATEGORY)
                .formatted(since == null ? "" : "and quiz.completed_at >= :since") + RANKINGS;
    }

    Leaderboard findStandings(Instant since, QuestionCategory category) {
        var parameters = new MapSqlParameterSource();
        String topPlayers = standings(since, category, parameters) + """
                select * from ranked
                order by player_rank, username, player_id
                fetch first 50 rows only
                """;
        return database.query(topPlayers, parameters, rows -> {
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

    Optional<Placement> findPlacement(long playerId, Instant since, QuestionCategory category) {
        var parameters = new MapSqlParameterSource("player", playerId);
        String personalRank = standings(since, category, parameters) + "select * from ranked where player_id = :player";
        return database.query(personalRank, parameters,
                (row, index) -> new Placement(row.getLong("player_rank"), row.getLong("ranked_players"),
                        row.getLong("correct_answers"), row.getLong("questions_answered"),
                        row.getLong("quizzes_played"))).stream().findFirst();
    }

    record Placement(long rank, long rankedPlayers, long correctAnswers, long questionsAnswered, long quizzesPlayed) {
    }
}
