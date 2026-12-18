package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Repository
class ProfileRepository {
    // Only totals are public within an open daily round. Never break a daily
    // score down by category, question or source, even in a mixed deck.
    private static final String ROUNDS = """
            select quiz.completed_at, quiz.daily_date, quiz.duration_seconds, quiz.score,
                   case when quiz.daily_date is not null then 'daily'
                        else coalesce(quiz.round_mode, 'practice') end as mode,
                   count(*) as total,
                   case when quiz.daily_date is null and count(distinct coalesce(q.category, 'GENERAL_KNOWLEDGE')) = 1
                        then min(coalesce(q.category, 'GENERAL_KNOWLEDGE')) end as category
            from quiz_sessions quiz
            join quiz_session_questions assigned on assigned.session_id = quiz.id
            join questions q on q.id = assigned.question_id
            where quiz.player_id = :player and quiz.score is not null
            group by quiz.id, quiz.completed_at, quiz.daily_date, quiz.duration_seconds, quiz.score, quiz.round_mode
            order by quiz.completed_at desc nulls last, quiz.id desc
            """;

    // A partial selection in a multi-select question is a miss. Use the same
    // definition for the dashboard and the exam builder's missed-only filter.
    private static final String SCORED_ANSWERS = """
            select quiz.id as session_id, q.id as question_id, coalesce(q.category, 'GENERAL_KNOWLEDGE') as category,
                   q.isa_quiz_number as source_number, quiz.completed_at,
                   case when count(c.id) > 0 and count(c.id) = sum(case when c.correct then 1 else 0 end)
                              and count(c.id) = (select count(*) from choices k where k.question_id = q.id and k.correct)
                        then 1 else 0 end as points
            from quiz_sessions quiz
            join quiz_session_questions assigned on assigned.session_id = quiz.id
            join questions q on q.id = assigned.question_id
            left join (
                select session_id, question_id, choice_id from quiz_session_answers
                union all
                select session_id, question_id, choice_id from quiz_session_multiple_choices
            ) s on s.session_id = quiz.id and s.question_id = q.id
            left join choices c on c.id = s.choice_id and c.question_id = q.id
            where quiz.player_id = :player and quiz.score is not null and quiz.completed_at is not null
                  and not q.archived and q.superseded_by_id is null
            """;
    private static final String GROUP_ANSWERS = " group by quiz.id, q.id, q.category, q.isa_quiz_number, quiz.completed_at";
    private static final String ACTIVE_ANSWERS = SCORED_ANSWERS
            + " and quiz.daily_date is null and not q.daily_only" + GROUP_ANSWERS;

    static final String MISSED_QUESTIONS = "select distinct question_id from (" + ACTIVE_ANSWERS + ") a where points = 0";

    private final NamedParameterJdbcTemplate db;

    ProfileRepository(NamedParameterJdbcTemplate db) {
        this.db = db;
    }

    record Missed(long id, int count, Instant lastMiss) {}

    List<Missed> notebook(long player, LocalDate today) {
        String released = SCORED_ANSWERS
                + " and (quiz.daily_date is null or quiz.daily_date < :today)" + GROUP_ANSWERS;
        return db.query("select question_id, count(*) as misses, max(completed_at) as latest from ("
                        + released + ") a where points = 0 group by question_id order by latest desc, question_id",
                Map.of("player", player, "today", today), (row, n) -> new Missed(row.getLong("question_id"),
                        row.getInt("misses"), row.getTimestamp("latest").toInstant()));
    }

    List<Round> rounds(long player) {
        return db.query(ROUNDS, Map.of("player", player), (row, n) -> {
            var completed = row.getTimestamp("completed_at");
            String category = row.getString("category");
            return new Round(completed == null ? null : completed.toInstant(), row.getObject("daily_date", LocalDate.class),
                    row.getString("mode"), category == null ? null : QuestionCategory.valueOf(category).getLabel(),
                    row.getInt("score"), row.getInt("total"), row.getObject("duration_seconds", Integer.class));
        });
    }

    List<Answer> answers(long player) {
        return db.query(ACTIVE_ANSWERS, Map.of("player", player), (row, n) ->
                new Answer(row.getLong("session_id"), row.getLong("question_id"),
                        QuestionCategory.valueOf(row.getString("category")),
                        row.getObject("source_number", Integer.class), row.getInt("points") == 1));
    }

    record Round(Instant completedAt, LocalDate dailyDate, String mode, String category,
                 int score, int total, Integer durationSeconds) {}
    record Answer(long session, long question, QuestionCategory category, Integer source, boolean correct) {}
}
