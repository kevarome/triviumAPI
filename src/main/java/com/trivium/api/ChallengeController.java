package com.trivium.api;

import com.trivium.api.ChallengeService.ChallengeInfo;
import com.trivium.api.ChallengeService.Invitation;
import com.trivium.api.QuizController.StartedQuiz;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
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

@RestController
@RequestMapping("/api/challenges")
class ChallengeController {
    private final PlayerAuth auth;
    private final ChallengeService challenges;

    ChallengeController(PlayerAuth auth, ChallengeService challenges) {
        this.auth = auth;
        this.challenges = challenges;
    }

    @PostMapping
    @Operation(summary = "Get a private invitation for one finished practice round")
    @SecurityRequirement(name = "playerKey")
    Invitation invite(@Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String key,
                      @Valid @RequestBody InviteRequest request) {
        return challenges.invite(auth.requirePlayer(key), request.sessionToken());
    }

    @GetMapping("/{code}")
    @Operation(summary = "Preview a challenge or sign in to compare two completed attempts")
    ResponseEntity<ChallengeInfo> info(@PathVariable String code,
            @RequestHeader(name = "X-API-KEY", required = false) String key) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(challenges.info(code, key == null ? null : auth.requirePlayer(key)));
    }

    @PostMapping("/{code}/start")
    @Operation(summary = "Accept an invitation or resume your unranked attempt")
    @SecurityRequirement(name = "playerKey")
    StartedQuiz start(@PathVariable String code,
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String key) {
        return challenges.start(code, auth.requirePlayer(key));
    }

    @PostMapping("/{code}/rematch")
    @Operation(summary = "Deal a rematch for the same two players")
    @SecurityRequirement(name = "playerKey")
    Invitation rematch(@PathVariable String code,
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String key) {
        return challenges.rematch(code, auth.requirePlayer(key));
    }

    record InviteRequest(@NotBlank @Size(max = 36) String sessionToken) {}
}
