package com.trivium.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class LeaderboardController {
    private final LeaderboardRepository leaderboard;
    private final PlayerAuth auth;

    LeaderboardController(LeaderboardRepository leaderboard, PlayerAuth auth) {
        this.leaderboard = leaderboard;
        this.auth = auth;
    }

    @GetMapping("/api/leaderboard")
    @Operation(summary = "View the all-time leaderboard",
            description = "Returns up to 50 players ranked by total correct answers across completed quizzes. "
                    + "Equal scores share a rank and appear in username order.")
    Leaderboard standings() {
        return leaderboard.findStandings();
    }

    @GetMapping("/api/leaderboard/me")
    @Operation(summary = "View your rank among all players with a completed quiz")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<LeaderboardRepository.Placement> placement(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey) {
        long playerId = auth.requirePlayer(apiKey).getId();
        var placement = leaderboard.findPlacement(playerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Complete a quiz to earn a rank."));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(placement);
    }
}
