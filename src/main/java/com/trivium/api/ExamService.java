package com.trivium.api;

import com.trivium.api.ExamController.Draw;
import com.trivium.api.ExamController.ExamRequest;
import com.trivium.api.ExamController.StartedExam;
import com.trivium.api.QuizController.QuizCategory;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
class ExamService {
    private static final String AVAILABLE = """
            select q.id, q.category, q.isa_quiz_number
              from questions q
             where not q.archived and not q.daily_only and q.superseded_by_id is null
            """;

    private static final String EXCLUDE_RECENT = """
             and not exists (
               select 1 from quiz_sessions s
                where s.player_id = :player and s.completed_at >= :since and s.score is not null
                  and (exists (select 1 from quiz_session_answers a where a.session_id = s.id and a.question_id = q.id)
                    or exists (select 1 from quiz_session_multiple_choices m where m.session_id = s.id and m.question_id = q.id))
             )
            """;

    private final NamedParameterJdbcTemplate database;
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final Clock clock;

    ExamService(NamedParameterJdbcTemplate database, QuestionRepository questions,
                QuizSessionRepository sessions, Clock clock) {
        this.database = database;
        this.questions = questions;
        this.sessions = sessions;
        this.clock = clock;
    }

    private record Candidate(long id, Integer source) {}

    private Map<QuestionCategory, List<Candidate>> available(User player, boolean missedOnly, boolean excludeRecent) {
        var parameters = new MapSqlParameterSource();
        String sql = AVAILABLE;
        if (player != null) parameters.addValue("player", player.getId());
        if (missedOnly) sql += " and q.id in (" + ProfileRepository.MISSED_QUESTIONS + ")";
        if (excludeRecent) {
            sql += EXCLUDE_RECENT;
            parameters.addValue("since", clock.instant().minus(7, ChronoUnit.DAYS).atOffset(ZoneOffset.UTC));
        }
        var categories = new EnumMap<QuestionCategory, List<Candidate>>(QuestionCategory.class);
        database.query(sql, parameters, row -> {
            String name = row.getString("category");
            var category = name == null ? QuestionCategory.GENERAL_KNOWLEDGE : QuestionCategory.valueOf(name);
            categories.computeIfAbsent(category, ignored -> new ArrayList<>())
                    .add(new Candidate(row.getLong("id"), row.getObject("isa_quiz_number", Integer.class)));
        });
        return categories;
    }

    @Transactional(readOnly = true)
    List<QuizCategory> sources(User player, boolean missedOnly, boolean excludeRecent) {
        var pool = available(player, missedOnly, excludeRecent);
        return Arrays.stream(QuestionCategory.values()).map(category -> {
            var candidates = pool.getOrDefault(category, List.of());
            var counts = new HashMap<Integer, Long>();
            for (var candidate : candidates) {
                if (candidate.source != null) counts.merge(candidate.source, 1L, Long::sum);
            }
            return new QuizCategory(category, category.getLabel(), candidates.size(), counts);
        }).toList();
    }

    @Transactional
    StartedExam start(User player, ExamRequest request) {
        var pool = available(player, request.missedOnly(), request.excludeRecent());
        var ids = new HashSet<Long>();
        // Reserve the specific sources before filling flexible counts, whatever the order of the form.
        var draws = request.draws().stream().sorted(Comparator.comparing(draw -> draw.source() == null)).toList();
        for (Draw draw : draws) {
            var candidates = new ArrayList<>(pool.getOrDefault(draw.category(), List.of()));
            candidates.removeIf(q -> ids.contains(q.id) || (draw.source() != null && !draw.source().equals(q.source)));
            if (draw.count() > candidates.size()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Only " + candidates.size() + " questions remain for this " + draw.category().getLabel()
                                + " selection. Adjust the counts or filters.");
            }
            Collections.shuffle(candidates);
            candidates.stream().limit(draw.count()).forEach(q -> ids.add(q.id));
        }

        List<Question> selected = new ArrayList<>(questions.findAllById(ids));
        if (selected.size() != ids.size() || selected.stream().anyMatch(q -> q.isArchived() || q.isSuperseded())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The question bank changed. Refresh the exam builder.");
        }
        Collections.shuffle(selected);
        var session = new QuizSession(player, UUID.randomUUID().toString(), selected);
        session.setMode("exam");
        session.setStartedAt(clock.instant());
        session.setInstantFeedback(request.instantFeedback());
        session.setPassMark(request.passMark());
        if (request.minutes() > 0) session.setDeadline(session.getStartedAt().plus(request.minutes(), ChronoUnit.MINUTES));
        sessions.save(session);
        String title = request.title() == null || request.title().isBlank() ? "Custom exam" : request.title().strip();
        var items = selected.stream().map(q -> QuizService.toQuizQuestion(q, request.shuffleAnswers())).toList();
        return new StartedExam(session.getToken(), items, "exam", title, session.getPassMark(),
                session.getDeadline(), request.instantFeedback());
    }
}
