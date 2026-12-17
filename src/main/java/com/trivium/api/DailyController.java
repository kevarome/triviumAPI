package com.trivium.api;

import com.trivium.api.DailyLeaderboardRepository.DailyLeaderboard;
import com.trivium.api.DailyLeaderboardRepository.DailyPlacement;
import com.trivium.api.DailyService.DailyInfo;
import com.trivium.api.DailyService.StartedDaily;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/daily")
class DailyController {
    private final PlayerAuth auth;
    private final DailyService daily;
    private final DailyLeaderboardRepository standings;

    DailyController(PlayerAuth auth, DailyService daily, DailyLeaderboardRepository standings) {
        this.auth = auth;
        this.daily = daily;
        this.standings = standings;
    }

    @GetMapping
    @Operation(summary = "Get today's Daily Challenge and its UTC deadline")
    ResponseEntity<DailyInfo> info() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(daily.info());
    }

    @PostMapping("/start")
    @Operation(summary = "Start or resume the player's single Daily Challenge attempt")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<StartedDaily> start(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(daily.start(auth.requirePlayer(apiKey)));
    }

    @GetMapping("/leaderboard")
    @Operation(summary = "Get the top scores for a UTC challenge date")
    ResponseEntity<DailyLeaderboard> leaderboard(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(standings.findLeaderboard(daily.leaderboardDate(date), DailyService.QUESTION_COUNT));
    }

    @GetMapping("/collection")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<java.util.List<DailyLeaderboardRepository.Stamp>> collection(
            @RequestHeader(name = "X-API-KEY", required = false) String key, @RequestParam LocalDate month) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(standings.collection(month.withDayOfMonth(1), auth.requirePlayer(key).getId()));
    }

    @PostMapping("/archive")
    @SecurityRequirement(name = "playerKey")
    QuizController.StartedQuiz archive(@RequestHeader(name = "X-API-KEY", required = false) String key,
                                       @RequestParam LocalDate date) {
        return daily.archive(auth.requirePlayer(key), date);
    }

    @GetMapping("/leaderboard/me")
    @Operation(summary = "Get the player's placement for a UTC challenge date")
    @SecurityRequirement(name = "playerKey")
    ResponseEntity<DailyPlacement> placement(
            @Parameter(hidden = true) @RequestHeader(name = "X-API-KEY", required = false) String apiKey,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        long playerId = auth.requirePlayer(apiKey).getId();
        var placement = standings.findPlacement(daily.leaderboardDate(date), playerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Finish the Daily Challenge to earn a placement."));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(placement);
    }
}
