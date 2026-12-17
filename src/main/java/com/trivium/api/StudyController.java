package com.trivium.api;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/quiz")
@SecurityRequirement(name = "playerKey")
class StudyController {
    private final PlayerAuth auth;
    private final RoundProgressService progress;
    private final SmartReviewService reviews;

    StudyController(PlayerAuth auth, RoundProgressService progress, SmartReviewService reviews) {
        this.auth = auth;
        this.progress = progress;
        this.reviews = reviews;
    }

    @GetMapping("/review")
    ResponseEntity<SmartReviewService.Summary> review(@RequestHeader(name="X-API-KEY", required=false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(reviews.summary(auth.requirePlayer(key)));
    }

    @PostMapping("/review/start")
    QuizController.StartedQuiz start(@RequestHeader(name="X-API-KEY", required=false) String key) {
        return reviews.start(auth.requirePlayer(key));
    }

    @PutMapping("/{token}/save")
    ResponseEntity<Void> save(@RequestHeader(name="X-API-KEY", required=false) String key, @PathVariable String token,
                              @RequestBody @Valid RoundProgressService.Progress state) {
        progress.save(auth.requirePlayer(key), token, state);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/saved")
    ResponseEntity<List<RoundProgressService.Summary>> saved(
            @RequestHeader(name="X-API-KEY", required=false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(progress.saved(auth.requirePlayer(key)));
    }

    @GetMapping("/{token}/resume")
    ResponseEntity<RoundProgressService.Resume> resume(
            @RequestHeader(name="X-API-KEY", required=false) String key, @PathVariable String token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(progress.resume(auth.requirePlayer(key), token));
    }
}
