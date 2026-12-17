package com.trivium.api;

import com.trivium.api.AdminQuestionController.AdminQuestion;
import com.trivium.api.AdminQuestionController.NewChoice;
import com.trivium.api.domain.QuestionReport;
import com.trivium.api.domain.QuestionReportRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

@RestController
class QuestionReportController {
    private final PlayerAuth auth;
    private final QuestionReportRepository reports;
    private final Clock clock;

    QuestionReportController(PlayerAuth auth, QuestionReportRepository reports, Clock clock) {
        this.auth = auth;
        this.reports = reports;
        this.clock = clock;
    }

    @PostMapping("/api/quiz/{token}/report")
    @Operation(summary = "Report a question assigned to this player for admin review")
    @SecurityRequirement(name = "playerKey")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void report(@Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String key,
                @PathVariable String token, @Valid @RequestBody ReportRequest request) {
        var player = auth.requirePlayer(key);
        var question = reports.assigned(token, player.getId(), request.questionId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Question not found in this round."));
        var issue = reports.findByPlayerIdAndQuestionId(player.getId(), question.getId())
                .orElseGet(() -> new QuestionReport(player, question));
        issue.file(request.reason(), request.note(), clock.instant());
        reports.save(issue);
    }

    @GetMapping("/api/admin/questions/reports")
    @Operation(summary = "Review open reports for exact question revisions")
    @SecurityRequirement(name = "adminKey")
    @Transactional(readOnly = true)
    ResponseEntity<Inbox> inbox(
            @Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
            @RequestParam(defaultValue = "0") @Min(0) int page) {
        auth.requireAdmin(adminKey);
        var issues = reports.inbox(PageRequest.of(page, 10));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Inbox(
                issues.stream().map(QuestionReportController::adminItem).toList(),
                issues.getNumber(), issues.getTotalPages(), issues.getTotalElements()));
    }

    @PostMapping("/api/admin/questions/reports/{id}/resolve")
    @Operation(summary = "Resolve a question report")
    @SecurityRequirement(name = "adminKey")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void resolve(@Parameter(hidden = true) @RequestHeader(name = "X-ADMIN-KEY", required = false) String adminKey,
                 @PathVariable long id) {
        auth.requireAdmin(adminKey);
        var issue = reports.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Report not found."));
        issue.resolve(clock.instant());
    }

    private static AdminReport adminItem(QuestionReportRepository.Item item) {
        var issue = item.getReport();
        var question = issue.getQuestion();
        var choices = question.getChoices().stream().map(c -> new NewChoice(c.getText(), c.isCorrect())).toList();
        var revision = new AdminQuestion(question.getId(), question.getText(), question.getExplanation(),
                question.getCategory(), question.isArchived(), choices, question.isMultiple());
        return new AdminReport(issue.getId(), issue.getReason(), issue.getNote(), issue.getReportedAt(),
                revision, item.getDaily(), question.isSuperseded());
    }

    record ReportRequest(@Positive long questionId, @NotNull @Pattern(regexp = "incorrect|unclear|image|other") String reason,
                         @Size(max = 500) String note) {}

    record AdminReport(long id, String reason, String note, Instant reportedAt,
                       AdminQuestion question, boolean daily, boolean superseded) {}

    record Inbox(List<AdminReport> reports, int page, int totalPages, long totalElements) {}
}
