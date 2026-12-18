package com.trivium.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.trivium.api.domain.QuestionCategory;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.HttpStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/quiz")
class QuizController {
    private static final int DEFAULT_QUESTION_COUNT = 10;
    private static final int MAX_QUESTION_COUNT = 100;

    private final PlayerAuth auth;
    private final QuizService quizzes;

    QuizController(PlayerAuth auth, QuizService quizzes) {
        this.auth = auth;
        this.quizzes = quizzes;
    }

    @GetMapping("/categories")
    @Operation(summary = "List quiz categories and their active question counts, including counts by source")
    List<QuizCategory> categories() {
        return quizzes.categories();
    }

    @PostMapping("/start")
    @Operation(summary = "Start a quiz in random order",
            description = "Send count for a limited round or all: true for every active question. "
                    + "An optional category limits either round to that category. "
                    + "For Mixed, categories can limit the pool to several categories. "
                    + "With all: true, isaQuizzes selects ISA quizzes 1 to 13 and osExams selects "
                    + "OS Quiz 1–3 (1–3), Midterm (4), and Final (5). "
                    + "osLectures selects lectures 1 to 11 in OS_LECTURES.")
    @SecurityRequirement(name = "playerKey")
    StartedQuiz start(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @Valid @RequestBody(required = false) StartRequest request) {
        boolean all = request != null && Boolean.TRUE.equals(request.all());
        if (all && request.count() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose either all or a question count.");
        }
        int count = request == null || request.count() == null ? DEFAULT_QUESTION_COUNT : request.count();
        QuestionCategory category = request == null ? null : request.category();
        var isaQuizzes = request == null || request.isaQuizzes() == null ? List.<Integer>of() : request.isaQuizzes();
        if (!isaQuizzes.isEmpty() && (!all || category != QuestionCategory.ISA)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select source quizzes with ISA and All questions.");
        }
        var osExams = request == null || request.osExams() == null ? List.<Integer>of() : request.osExams();
        if (!osExams.isEmpty() && (!all || category != QuestionCategory.OS)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select source exams with OS and All questions.");
        }
        var osLectures = request == null || request.osLectures() == null ? List.<Integer>of() : request.osLectures();
        if (!osLectures.isEmpty() && (!all || category != QuestionCategory.OS_LECTURES)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Select lectures with OS Lectures and All questions.");
        }
        var categories = request == null ? null : request.categories();
        if (categories != null && category != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose either a category or Mixed categories.");
        }
        var sourceQuizzes = !isaQuizzes.isEmpty() ? isaQuizzes : !osExams.isEmpty() ? osExams : osLectures;
        return quizzes.start(auth.requirePlayer(apiKey), count, category, all, sourceQuizzes, categories);
    }

    @PostMapping("/atlas/{id}")
    @Operation(summary = "Practice one active Star Atlas question in an unranked round")
    @SecurityRequirement(name = "playerKey")
    StartedQuiz atlas(@RequestHeader(name = "X-API-KEY", required = false) String apiKey, @PathVariable long id) {
        return quizzes.practiceStar(auth.requirePlayer(apiKey), id);
    }

    @PostMapping("/submit")
    @Operation(summary = "Submit selections and receive a score with answer review",
            description = "Send one answer entry per question. Use choiceId for a single answer "
                    + "or choiceIds for questions marked multiple. Each question is worth one point.")
    @SecurityRequirement(name = "playerKey")
    QuizResult submit(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @Valid @RequestBody SubmitRequest request) {
        return quizzes.submit(auth.requirePlayer(apiKey), request.sessionToken(), request.answers(),
                request.guesses() == null ? List.of() : request.guesses(), request.durationSeconds());
    }

    @PostMapping("/{token}/check")
    @Operation(summary = "Lock a practice answer and reveal its feedback")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<AnswerReview> check(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @PathVariable String token, @Valid @RequestBody Answer answer) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(quizzes.check(auth.requirePlayer(apiKey), token, answer));
    }

    @GetMapping("/{token}/result")
    @Operation(summary = "Recover a completed quiz score and answer review")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<QuizResult> result(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @PathVariable String token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(quizzes.result(auth.requirePlayer(apiKey), token));
    }

    @DeleteMapping("/{token}")
    @Operation(summary = "Delete an unfinished quiz attempt")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<Void> discard(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @PathVariable String token) {
        quizzes.discard(auth.requirePlayer(apiKey), token);
        return ResponseEntity.noContent().build();
    }

    record StartRequest(@Positive @Max(MAX_QUESTION_COUNT) Integer count, QuestionCategory category, Boolean all,
                        @Size(max = 13) List<@NotNull @Min(1) @Max(13) Integer> isaQuizzes,
                        @Size(max = 5) List<@NotNull @Min(1) @Max(5) Integer> osExams,
                        @Size(max = 11) List<@NotNull @Min(1) @Max(11) Integer> osLectures,
                        @Size(min = 1) List<@NotNull QuestionCategory> categories) {
    }

    record QuizCategory(QuestionCategory id, String label, long questionCount,
                        @JsonInclude(JsonInclude.Include.NON_EMPTY) Map<Integer, Long> sourceCounts) {
    }

    record SubmitRequest(@NotBlank @Size(max = 36) String sessionToken,
                         @NotNull @Size(min = 1) List<@NotNull @Valid Answer> answers,
                         List<@NotNull @Positive Long> guesses, @Positive Integer durationSeconds) {
    }

    record Answer(@NotNull @Positive Long questionId, @Positive Long choiceId,
                  @Size(min = 1, max = 10) List<@NotNull @Positive Long> choiceIds) {
    }

    record StartedQuiz(String sessionToken, List<QuizQuestion> questions) {
    }

    record QuizQuestion(long id, String text, List<QuizChoice> choices, boolean multiple,
                        QuestionCategory category, String categoryLabel) {
    }

    record QuizChoice(long id, String text) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record QuizResult(int score, int total, List<AnswerReview> review, LocalDate dailyDate, Instant reviewAvailableAt) {
    }

    record AnswerReview(long questionId, String questionText,
                        @JsonInclude(JsonInclude.Include.NON_NULL) Long selectedChoiceId,
                        @JsonInclude(JsonInclude.Include.NON_NULL) String selectedChoiceText,
                        @JsonInclude(JsonInclude.Include.NON_NULL) Long correctChoiceId,
                        @JsonInclude(JsonInclude.Include.NON_NULL) String correctChoiceText,
                        boolean correct, String explanation,
                        @JsonInclude(JsonInclude.Include.NON_NULL) List<QuizChoice> selectedChoices,
                        @JsonInclude(JsonInclude.Include.NON_NULL) List<QuizChoice> correctChoices) {
    }
}
