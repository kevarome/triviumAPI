package com.trivium.api;

import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.util.*;

@Service
class RoundProgressService {
    private final Clock clock;
    private final QuizSessionRepository sessions;
    private final ObjectMapper json;

    RoundProgressService(Clock clock, QuizSessionRepository sessions, ObjectMapper json) {
        this.clock = clock;
        this.sessions = sessions;
        this.json = json;
    }

    record Progress(@Min(0) int index, @NotNull List<@NotNull @Valid Answer> answers,
                    @NotNull List<@NotNull Long> guesses, @NotNull List<@NotNull Integer> marked,
                    List<List<Long>> choiceOrder, QuizController.StartRequest settings,
                    boolean instantFeedback, @Min(0) long elapsedMs, @Min(0) long revision,
                    List<@NotNull @Min(0) Integer> skipped) {}
    record Summary(String token, String category, int position, int total, long answered) {}
    record Resume(String sessionToken, List<QuizQuestion> questions, Progress progress,
                  QuizController.AnswerReview feedback, Map<Integer, QuizController.AnswerReview> checkedAnswers) {}

    Progress read(QuizSession session) {
        return session.getSavedState() == null ? null : json.readValue(session.getSavedState(), Progress.class);
    }

    @Transactional
    void save(User player, String token, Progress state) {
        var session = sessions.findForSubmission(token, player.getId()).orElseThrow(RoundProgressService::missing);
        boolean timed = session.getMode().equals("exam") && session.getDeadline() != null;
        if (session.getScore() != null || !(timed || session.getMode().equals("practice"))) throw missing();
        if (timed && !clock.instant().isBefore(session.getDeadline())) {
            throw new ResponseStatusException(HttpStatus.GONE, "Exam time has ended.");
        }
        var previous = read(session);
        if (previous != null && state.revision() <= previous.revision()) {
            if (timed || previous.equals(state)) return;
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A newer save exists on another device.");
        }
        var questions = session.getQuestions();
        if (questions.size() != state.answers().size() || state.index() >= questions.size()) throw invalid();
        if (state.skipped() != null) {
            for (int index : state.skipped()) {
                if (index < 0 || index >= questions.size()) throw invalid();
                var answer = state.answers().get(index);
                if (answer.choiceId() != null || answer.choiceIds() != null) throw invalid();
            }
        }
        if (!timed && (state.choiceOrder() == null || state.choiceOrder().size() != questions.size())) throw invalid();
        var locked = session.getSubmittedChoices();
        for (int i = 0; i < questions.size(); i++) {
            var question = questions.get(i);
            var answer = state.answers().get(i);
            if (!answer.questionId().equals(question.getId())) throw invalid();
            if (answer.choiceId() != null || answer.choiceIds() != null) {
                var selected = QuizService.selections(answer);
                QuizService.reviewAnswer(question, selected);
                if (locked.containsKey(question.getId())
                        && !new HashSet<>(locked.get(question.getId())).equals(new HashSet<>(selected))) throw invalid();
            } else if (!timed && locked.containsKey(question.getId())) throw invalid();
            if (!timed) {
                var ids = question.getChoices().stream().map(c -> c.getId()).toList();
                var order = state.choiceOrder().get(i);
                if (order == null || ids.size() != order.size() || !order.containsAll(ids)) throw invalid();
            }
        }
        session.saveProgress(json.writeValueAsString(state), timed ? null : clock.instant());
    }

    @Transactional(readOnly = true)
    List<Summary> saved(User player) {
        return sessions.findByPlayerIdAndSavedAtIsNotNullAndScoreIsNullOrderBySavedAtDesc(player.getId())
                .stream().map(session -> {
                    var state = read(session);
                    var category = state.settings() == null ? null : state.settings().category();
                    return new Summary(session.getToken(), category == null ? "Mixed" : category.getLabel(),
                            state.index() + 1, state.answers().size(), state.answers().stream()
                                .filter(a -> a.choiceId() != null || a.choiceIds() != null).count());
                }).toList();
    }

    @Transactional(readOnly = true)
    Resume resume(User player, String token) {
        var session = sessions.findByTokenAndPlayerId(token, player.getId())
                .filter(q -> q.getSavedAt() != null && q.getScore() == null && q.getMode().equals("practice"))
                .orElseThrow(RoundProgressService::missing);
        var state = read(session);
        var questions = session.getQuestions();
        var restored = new ArrayList<QuizQuestion>();
        var locked = session.getSubmittedChoices();
        var checked = new HashMap<Integer, QuizController.AnswerReview>();
        for (int i = 0; i < questions.size(); i++) {
            var question = questions.get(i);
            var selections = locked.get(question.getId());
            if (selections != null) checked.put(i, QuizService.reviewAnswer(question, selections));
            var item = QuizService.toQuizQuestion(question, false);
            var order = state.choiceOrder().get(i);
            item.choices().sort(Comparator.comparingInt(choice -> order.indexOf(choice.id())));
            restored.add(item);
        }
        return new Resume(token, restored, state, checked.get(state.index()), checked);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "No unfinished round is available.");
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Progress does not match this round.");
    }
}
