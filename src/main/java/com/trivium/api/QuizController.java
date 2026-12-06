package com.trivium.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.trivium.api.domain.QuestionCategory;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.HttpStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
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
    @Operation(summary = "List quiz categories and their active question counts")
    List<QuizCategory> categories() {
        return quizzes.categories();
    }

    @PostMapping("/start")
    @Operation(summary = "Start a quiz in random order",
            description = "Send count for a limited round or all: true for every active question. "
                    + "An optional category limits either round to that category.")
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
        return quizzes.start(auth.requirePlayer(apiKey), count, category, all);
    }

    @PostMapping("/submit")
    @Operation(summary = "Submit selections and receive a score with answer review",
            description = "Send one answer entry per question. Use choiceId for a single answer "
                    + "or choiceIds for questions marked multiple. Each question is worth one point.")
    @SecurityRequirement(name = "playerKey")
    QuizResult submit(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @Valid @RequestBody SubmitRequest request) {
        return quizzes.submit(auth.requirePlayer(apiKey), request.sessionToken(), request.answers());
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

    record StartRequest(@Positive @Max(MAX_QUESTION_COUNT) Integer count, QuestionCategory category, Boolean all) {
    }

    record QuizCategory(QuestionCategory id, String label, long questionCount) {
    }

    record SubmitRequest(@NotBlank @Size(max = 36) String sessionToken,
                         @NotNull @Size(min = 1) List<@NotNull @Valid Answer> answers) {
    }

    record Answer(@NotNull @Positive Long questionId, @Positive Long choiceId,
                  @Size(min = 1, max = 10) List<@NotNull @Positive Long> choiceIds) {
    }

    record StartedQuiz(String sessionToken, List<QuizQuestion> questions) {
    }

    record QuizQuestion(long id, String text, List<QuizChoice> choices, boolean multiple) {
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
