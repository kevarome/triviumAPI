package com.trivium.api;

import com.trivium.api.QuizController.Answer;
import com.trivium.api.QuizController.AnswerReview;
import com.trivium.api.QuizController.QuizCategory;
import com.trivium.api.QuizController.QuizChoice;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.QuizController.QuizResult;
import com.trivium.api.QuizController.StartedQuiz;
import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
class QuizService {
    private static final Pattern OS_SOURCE_TAG = Pattern.compile(
            " \\[\\d{6} (?:Quiz [123]|Midterm|Final) [QA]\\d+\\]$");
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final Clock clock;
    private final SmartReviewService smartReview;
    private final RoundProgressService progress;

    QuizService(QuestionRepository questions, QuizSessionRepository sessions, Clock clock,
                SmartReviewService smartReview, RoundProgressService progress) {
        this.questions = questions;
        this.sessions = sessions;
        this.clock = clock;
        this.smartReview = smartReview;
        this.progress = progress;
    }

    @Transactional(readOnly = true)
    List<QuizCategory> categories() {
        var counts = new EnumMap<QuestionCategory, Long>(QuestionCategory.class);
        var sources = new EnumMap<QuestionCategory, Map<Integer, Long>>(QuestionCategory.class);
        for (var count : questions.countActiveByCategoryAndSource()) {
            var category = count.getCategory() == null ? QuestionCategory.GENERAL_KNOWLEDGE : count.getCategory();
            counts.merge(category, count.getQuestionCount(), Long::sum);
            if (count.getSourceNumber() != null) {
                sources.computeIfAbsent(category, ignored -> new HashMap<>())
                        .merge(count.getSourceNumber(), count.getQuestionCount(), Long::sum);
            }
        }
        return Arrays.stream(QuestionCategory.values())
                .map(category -> new QuizCategory(category, category.getLabel(), counts.getOrDefault(category, 0L),
                        sources.getOrDefault(category, Map.of())))
                .toList();
    }

    @Transactional
    StartedQuiz start(User player, int count, QuestionCategory category, boolean all, List<Integer> sourceQuizzes,
                      List<QuestionCategory> categories) {
        Pageable limit = all ? Pageable.unpaged() : PageRequest.of(0, count);
        List<Question> selected;
        if (categories != null) {
            selected = questions.findRandomActiveInCategories(categories, limit);
        } else if (!sourceQuizzes.isEmpty()) {
            selected = questions.findRandomActiveSourceQuizzes(category, sourceQuizzes);
        } else {
            selected = questions.findRandomActive(category, limit);
        }
        if (selected.isEmpty()) {
            String message = categories != null ? "No questions are available in the selected categories."
                    : !sourceQuizzes.isEmpty() ? "No questions are available in the selected " + category.getLabel() + " sources."
                    : category == null
                    ? "The question bank is empty."
                    : "No questions are available in " + category.getLabel() + ". Choose another category or Mixed.";
            throw new ResponseStatusException(HttpStatus.CONFLICT, message);
        }

        String token = UUID.randomUUID().toString();
        var session = new QuizSession(player, token, selected);
        session.setStartedAt(clock.instant());
        sessions.save(session);
        return new StartedQuiz(token, selected.stream().map(question -> toQuizQuestion(question, true)).toList());
    }

    @Transactional
    StartedQuiz practiceStar(User player, long id) {
        var question = questions.findById(id)
                .filter(q -> !q.isArchived() && !q.isSuperseded() && !q.isDailyOnly())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This star is no longer available."));
        var session = new QuizSession(player, UUID.randomUUID().toString(), List.of(question));
        session.setMode("atlas");
        session.setStartedAt(clock.instant());
        sessions.save(session);
        return new StartedQuiz(session.getToken(), List.of(toQuizQuestion(question, true)));
    }

    @Transactional
    AnswerReview check(User player, String token, Answer answer) {
        QuizSession session = sessions.findForSubmission(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz session not found."));
        if (session.getScore() != null || !(session.getMode().equals("practice")
                || session.getMode().equals("review")
                || session.getMode().equals("bookmarks")
                || session.getMode().equals("exam") && session.isInstantFeedback() && !expired(session))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Immediate feedback is unavailable for this round.");
        }
        Question question = session.getQuestions().stream()
                .filter(assigned -> assigned.getId().equals(answer.questionId())).findFirst()
                .orElseThrow(QuizService::oneAnswerPerQuestion);
        var locked = session.getSubmittedChoices().get(question.getId());
        if (locked != null) {
            return reviewAnswer(question, locked);
        }
        var selections = selections(answer);
        AnswerReview review = reviewAnswer(question, selections);
        session.recordAnswer(question.getId(), selections);
        return review;
    }

    static List<Long> selections(Answer answer) {
        if ((answer.choiceId() == null) == (answer.choiceIds() == null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Send either choiceId or choiceIds.");
        }
        return answer.choiceIds() == null ? List.of(answer.choiceId()) : answer.choiceIds();
    }

    private boolean expired(QuizSession session) {
        return session.getDeadline() != null && !clock.instant().isBefore(session.getDeadline());
    }

    @Transactional
    QuizResult submit(User player, String token, List<Answer> answers, List<Long> guesses, Integer durationSeconds) {
        QuizSession session = sessions.findForSubmission(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz session not found."));
        if (session.getScore() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This quiz has already been submitted.");
        }
        if (session.getDailyDate() != null && !clock.instant().isBefore(dailyClosesAt(session.getDailyDate()))) {
            throw new ResponseStatusException(HttpStatus.GONE, "This daily challenge has closed.");
        }

        List<Question> assigned = session.getQuestions();
        if (answers.size() != assigned.size()) {
            throw oneAnswerPerQuestion();
        }

        boolean exam = "exam".equals(session.getMode());
        var locked = session.getSubmittedChoices();
        Map<Long, List<Long>> choiceByQuestion = new HashMap<>();
        if (expired(session)) {
            // A late client can only score answers received before time ran out.
            var checkpoint = progress.read(session);
            if (checkpoint != null) {
                answers = checkpoint.answers();
                guesses = checkpoint.guesses();
            } else {
                answers = List.of();
                guesses = List.of();
            }
            assigned.forEach(question -> choiceByQuestion.put(question.getId(), List.of()));
            answers.forEach(answer -> choiceByQuestion.put(answer.questionId(), examSelections(answer)));
            choiceByQuestion.putAll(locked);
        } else {
            for (Answer answer : answers) {
                var selected = exam ? examSelections(answer) : selections(answer);
                if (choiceByQuestion.putIfAbsent(answer.questionId(), selected) != null) {
                    throw oneAnswerPerQuestion();
                }
            }
        }

        int score = 0;
        List<AnswerReview> review = new ArrayList<>(assigned.size());
        for (Question question : assigned) {
            List<Long> selections = choiceByQuestion.get(question.getId());
            if (selections == null) {
                throw oneAnswerPerQuestion();
            }

            AnswerReview answerReview = selections.isEmpty() ? skipped(question) : reviewAnswer(question, selections);
            if (locked.containsKey(question.getId())
                    && !new HashSet<>(locked.get(question.getId())).equals(new HashSet<>(selections))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "An answer with feedback is already locked.");
            }
            review.add(answerReview);
            if (answerReview.correct()) {
                score++;
            }
        }

        if (List.of("practice", "exam", "review", "atlas").contains(session.getMode())) {
            smartReview.record(player, assigned, review, new HashSet<>(guesses));
        }
        if (durationSeconds != null && session.getStartedAt() != null) {
            long wallTime = java.time.Duration.between(session.getStartedAt(), clock.instant()).toSeconds();
            session.setDurationSeconds((int) Math.max(1, Math.min(wallTime, durationSeconds)));
        }
        choiceByQuestion.keySet().removeAll(locked.keySet());
        session.recordSubmission(score, choiceByQuestion, clock.instant());
        return completedResult(session, assigned.size(), review);
    }

    @Transactional(readOnly = true)
    QuizResult result(User player, String token) {
        QuizSession session = sessions.findByTokenAndPlayerId(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz session not found."));
        if (session.getScore() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Finish the quiz to see its score.");
        }
        List<Question> assigned = session.getQuestions();
        Map<Long, List<Long>> submittedChoices = session.getSubmittedChoices();
        // Rounds scored before answer review was introduced have no saved choices.
        List<AnswerReview> review = submittedChoices.isEmpty() && !"exam".equals(session.getMode())
                ? List.of() : assigned.stream()
                .map(question -> submittedChoices.containsKey(question.getId())
                        ? reviewAnswer(question, submittedChoices.get(question.getId())) : skipped(question))
                .toList();
        return completedResult(session, assigned.size(), review);
    }

    @Transactional
    void discard(User player, String token) {
        QuizSession session = sessions.findForSubmission(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz session not found."));
        if (session.getScore() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This quiz has already been scored.");
        }
        sessions.delete(session);
    }

    StartedQuiz toDailyQuiz(QuizSession session) {
        return new StartedQuiz(session.getToken(), session.getQuestions().stream()
                .map(question -> toQuizQuestion(question, false))
                .toList());
    }

    static Instant dailyClosesAt(LocalDate date) {
        return date.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
    }

    private QuizResult completedResult(QuizSession session, int total, List<AnswerReview> review) {
        LocalDate date = session.getDailyDate();
        Instant revealAt = date == null ? null : dailyClosesAt(date);
        List<AnswerReview> visibleReview = revealAt != null && clock.instant().isBefore(revealAt) ? List.of() : review;
        return new QuizResult(session.getScore(), total, visibleReview, date, revealAt);
    }

    private static List<Long> examSelections(Answer answer) {
        return answer.choiceId() == null && answer.choiceIds() == null ? List.of() : selections(answer);
    }

    private static AnswerReview skipped(Question question) {
        var correct = question.getChoices().stream().filter(Choice::isCorrect)
                .map(QuizService::toQuizChoice).toList();
        if (correct.size() == 1) {
            return new AnswerReview(question.getId(), quizText(question), null, "Unanswered",
                    correct.getFirst().id(), correct.getFirst().text(), false, question.getExplanation(), null, null);
        }
        return new AnswerReview(question.getId(), quizText(question), null, "Unanswered",
                null, null, false, question.getExplanation(), null, correct);
    }

    static AnswerReview reviewAnswer(Question question, List<Long> selections) {
        List<Choice> choices = question.getChoices();
        var selectedIds = new HashSet<>(selections);
        List<Choice> selected = choices.stream().filter(choice -> selectedIds.contains(choice.getId())).toList();
        if (selected.isEmpty() || selected.size() != selections.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select distinct choices from the question.");
        }
        List<Choice> correct = choices.stream().filter(Choice::isCorrect).toList();
        if (correct.isEmpty()) {
            throw new IllegalStateException("A quiz question has no correct choice.");
        }
        if (correct.size() > 1) {
            return new AnswerReview(question.getId(), quizText(question), null, null, null, null,
                    selected.equals(correct), question.getExplanation(),
                    selected.stream().map(QuizService::toQuizChoice).toList(),
                    correct.stream().map(QuizService::toQuizChoice).toList());
        }
        if (selected.size() != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This question accepts only one choice.");
        }
        Choice selectedChoice = selected.getFirst();
        Choice correctChoice = correct.getFirst();
        return new AnswerReview(question.getId(), quizText(question), selectedChoice.getId(), selectedChoice.getText(),
                correctChoice.getId(), correctChoice.getText(), selectedChoice.isCorrect(), question.getExplanation(),
                null, null);
    }

    private static QuizChoice toQuizChoice(Choice choice) {
        return new QuizChoice(choice.getId(), choice.getText());
    }

    static QuizQuestion toQuizQuestion(Question question, boolean shuffleChoices) {
        List<QuizChoice> choices = new ArrayList<>();
        for (Choice choice : question.getChoices()) {
            choices.add(toQuizChoice(choice));
        }
        if (shuffleChoices) {
            Collections.shuffle(choices);
        }
        return new QuizQuestion(question.getId(), quizText(question), choices, question.isMultiple(),
                question.getCategory(), question.getCategory().getLabel());
    }

    static String quizText(Question question) {
        String text = question.getText();
        return question.getCategory() == QuestionCategory.OS ? OS_SOURCE_TAG.matcher(text).replaceFirst("") : text;
    }

    private static ResponseStatusException oneAnswerPerQuestion() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Provide one answer entry for each quiz question.");
    }
}
