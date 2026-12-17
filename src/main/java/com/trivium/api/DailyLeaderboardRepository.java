package com.trivium.api;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Repository
class DailyLeaderboardRepository {
    private static final String RANKED_PLAYERS = """
            with ranked as (
                select players.id as player_id, players.username, quiz.score,
                       rank() over (order by quiz.score desc) as player_rank,
                       count(*) over () as ranked_players
                from quiz_sessions quiz
                join players on players.id = quiz.player_id
                where quiz.daily_date = ? and quiz.score is not null
            )
            """;

    private final JdbcTemplate database;

    DailyLeaderboardRepository(JdbcTemplate database) {
        this.database = database;
    }

    DailyLeaderboard findLeaderboard(LocalDate date, int total) {
        String topPlayers = RANKED_PLAYERS + """
                select player_rank, username, score, ranked_players
                from ranked
                order by player_rank, username, player_id
                fetch first 50 rows only
                """;
        return database.query(topPlayers, rows -> {
            List<DailyEntry> entries = new ArrayList<>();
            long rankedPlayers = 0;
            while (rows.next()) {
                rankedPlayers = rows.getLong("ranked_players");
                entries.add(new DailyEntry(rows.getLong("player_rank"), rows.getString("username"),
                        rows.getInt("score")));
            }
            return new DailyLeaderboard(date, total, entries, rankedPlayers);
        }, date);
    }

    Optional<DailyPlacement> findPlacement(LocalDate date, long playerId) {
        String personalRank = RANKED_PLAYERS + """
                select player_rank, ranked_players, score
                from ranked
                where player_id = ?
                """;
        return database.query(personalRank,
                (row, index) -> new DailyPlacement(row.getLong("player_rank"), row.getLong("ranked_players"),
                        row.getInt("score")),
                date, playerId).stream().findFirst();
    }

    record DailyEntry(long rank, String username, int score) {
    }

    record Stamp(LocalDate date, String token, int score, long rank, long players) {}

    List<Stamp> collection(LocalDate month, long playerId) {
        return database.query("""
                select * from (
                    select daily_date, token, player_id, score,
                        rank() over (partition by daily_date order by score desc) as placement,
                        count(*) over (partition by daily_date) as population
                    from quiz_sessions
                    where daily_date >= ? and daily_date < ? and score is not null
                ) where player_id = ? order by daily_date
                """, (row, index) -> new Stamp(row.getObject("daily_date", LocalDate.class), row.getString("token"),
                row.getInt("score"), row.getLong("placement"), row.getLong("population")),
                month, month.plusMonths(1), playerId);
    }

    record DailyLeaderboard(LocalDate date, int total, List<DailyEntry> entries, long rankedPlayers) {
    }

    record DailyPlacement(long rank, long rankedPlayers, int score) {
    }
}
