package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/admin/questions")
@SecurityRequirement(name = "adminKey")
class AdminQuestionController {
    private final PlayerAuth auth;
    private final QuestionRepository questions;

    AdminQuestionController(PlayerAuth auth, QuestionRepository questions) {
        this.auth = auth;
        this.questions = questions;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a question with one correct choice")
    CreatedQuestion addQuestion(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @Valid @RequestBody CreateQuestion request) {
        auth.requireAdmin(adminKey);
        long correctCount = request.choices().stream().filter(NewChoice::correct).count();
        if (correctCount != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mark exactly one choice as correct.");
        }

        String explanation = StringUtils.hasText(request.explanation()) ? request.explanation().strip() : null;
        Question question = new Question(request.text().strip(), explanation);
        for (NewChoice choice : request.choices()) {
            question.addChoice(choice.text().strip(), choice.correct());
        }
        return new CreatedQuestion(questions.save(question).getId());
    }

    record CreateQuestion(@NotBlank @Size(max = 500) String text,
                          @NotNull @Size(min = 2, max = 10) List<@NotNull @Valid NewChoice> choices,
                          @Size(max = Question.MAX_EXPLANATION_LENGTH) String explanation) {
    }

    record NewChoice(@NotBlank @Size(max = 250) String text, @NotNull Boolean correct) {
    }

    record CreatedQuestion(long id) {
    }
}
