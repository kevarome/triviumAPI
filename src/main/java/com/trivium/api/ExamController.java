package com.trivium.api;

import com.trivium.api.QuizController.QuizCategory;
import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.domain.QuestionCategory;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/exams")
class ExamController {
    private final PlayerAuth auth;
    private final ExamService exams;

    ExamController(PlayerAuth auth, ExamService exams) {
        this.auth = auth;
        this.exams = exams;
    }

    @GetMapping("/sources")
    @Operation(summary = "Count available questions per topic and source after applying exam filters")
    ResponseEntity<List<QuizCategory>> sources(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @RequestParam(defaultValue = "false") boolean missedOnly,
            @RequestParam(defaultValue = "false") boolean excludeRecent) {
        var player = missedOnly || excludeRecent ? auth.requirePlayer(apiKey) : null;
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(exams.sources(player, missedOnly, excludeRecent));
    }

    @PostMapping("/start")
    @Operation(summary = "Draw a fresh exam with exact counts per source",
            description = "Counts without a source number draw from the remaining questions in that topic. "
                    + "Exclude recent omits questions answered in the last seven days. Set minutes to 0 for no timer.")
    @SecurityRequirement(name = "playerKey")
    StartedExam start(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @Valid @RequestBody ExamRequest request) {
        return exams.start(auth.requirePlayer(apiKey), request);
    }

    record Draw(@NotNull QuestionCategory category, @Positive Integer source, @Positive @Max(1000) int count) {}

    record ExamRequest(@Size(max = 80) String title, @NotEmpty @Size(max = 100) List<@NotNull @Valid Draw> draws,
                       @Min(0) @Max(1440) int minutes, @Min(1) @Max(100) int passMark,
                       boolean shuffleAnswers, boolean instantFeedback, boolean missedOnly, boolean excludeRecent) {}

    record StartedExam(String sessionToken, List<QuizQuestion> questions, String mode, String title,
                       int passMark, Instant deadline, boolean instantFeedback) {}
}
