package com.trivium.api;

import com.trivium.api.domain.QuestionCategory;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;

@RestController
class LeaderboardController {
    private final LeaderboardRepository leaderboard;
    private final PlayerAuth auth;
    private final Clock clock;

    LeaderboardController(LeaderboardRepository leaderboard, PlayerAuth auth, Clock clock) {
        this.leaderboard = leaderboard;
        this.auth = auth;
        this.clock = clock;
    }

    private Instant since(String period) {
        return switch (period) {
            case "all" -> null;
            case "weekly" -> LocalDate.now(clock.withZone(ZoneOffset.UTC))
                    .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                    .atStartOfDay().toInstant(ZoneOffset.UTC);
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use period=weekly or period=all.");
        };
    }

    @GetMapping("/api/leaderboard")
    @Operation(summary = "View practice standings",
            description = "Up to 50 players by correct answers. Weekly starts Monday UTC. "
                    + "Category rankings include that category's answers in mixed quizzes. "
                    + "Equal scores share a rank and appear in username order.")
    Leaderboard standings(@RequestParam(defaultValue = "all") String period,
                          @RequestParam(required = false) QuestionCategory category) {
        return leaderboard.findStandings(since(period), category);
    }

    @GetMapping("/api/leaderboard/me")
    @Operation(summary = "View your rank among all players with a completed quiz")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<LeaderboardRepository.Placement> placement(
            @RequestParam(defaultValue = "all") String period,
            @RequestParam(required = false) QuestionCategory category,
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey) {
        long playerId = auth.requirePlayer(apiKey).getId();
        var placement = leaderboard.findPlacement(playerId, since(period), category)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Complete a quiz to earn a rank."));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(placement);
    }
}
