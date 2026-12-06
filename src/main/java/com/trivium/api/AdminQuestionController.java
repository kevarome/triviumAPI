package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/questions")
@SecurityRequirement(name = "adminKey")
class AdminQuestionController {
    private final PlayerAuth auth;
    private final AdminQuestionService questions;

    AdminQuestionController(PlayerAuth auth, AdminQuestionService questions) {
        this.auth = auth;
        this.questions = questions;
    }

    @GetMapping
    @Operation(summary = "List current question revisions, including archived questions")
    ResponseEntity<QuestionPage> listQuestions(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "30") @Min(1) @Max(100) int size,
            @RequestParam(required = false) QuestionCategory category,
            @RequestParam(required = false) Boolean archived) {
        auth.requireAdmin(adminKey);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(questions.list(page, size, category, archived));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a single-answer or multi-select question")
    CreatedQuestion addQuestion(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @Valid @RequestBody CreateQuestion request) {
        auth.requireAdmin(adminKey);
        return questions.create(request);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Publish an edited revision of a question",
            description = "Returns a new question ID. Existing rounds retain the version they were assigned.")
    CreatedQuestion editQuestion(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @PathVariable long id, @Valid @RequestBody CreateQuestion request) {
        auth.requireAdmin(adminKey);
        return questions.edit(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Archive a question",
            description = "Removes the question from future quizzes. Existing rounds retain their assigned version.")
    void archiveQuestion(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @PathVariable long id) {
        auth.requireAdmin(adminKey);
        questions.archive(id);
    }

    @PostMapping("/import")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Import up to 100 questions as one batch")
    ImportedQuestions importQuestions(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @Valid @RequestBody ImportQuestions request) {
        auth.requireAdmin(adminKey);
        return questions.importBatch(request.questions());
    }

    record CreateQuestion(@NotBlank @Size(max = 500) String text,
                          @NotNull @Size(min = 2, max = 10) List<@NotNull @Valid NewChoice> choices,
                          @Size(max = Question.MAX_EXPLANATION_LENGTH) String explanation,
                          QuestionCategory category, Boolean multiple) {
    }

    record NewChoice(@NotBlank @Size(max = 250) String text, @NotNull Boolean correct) {
    }

    record CreatedQuestion(long id) {
    }

    record ImportQuestions(@NotNull @Size(min = 1, max = 100)
                           List<@NotNull @Valid CreateQuestion> questions) {
    }

    record ImportedQuestions(List<Long> ids) {
    }

    record AdminQuestion(long id, String text, String explanation, QuestionCategory category, boolean archived,
                         List<NewChoice> choices, boolean multiple) {
    }

    record QuestionPage(List<AdminQuestion> questions, int page, int size, int totalPages, long totalElements) {
    }
}
