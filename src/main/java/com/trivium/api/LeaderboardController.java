package com.trivium.api;

import io.swagger.v3.oas.annotations.Operation;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class LeaderboardController {
    private final LeaderboardRepository leaderboard;

    LeaderboardController(LeaderboardRepository leaderboard) {
        this.leaderboard = leaderboard;
    }

    @GetMapping("/api/leaderboard")
    @Operation(summary = "View the all-time leaderboard",
            description = "Returns up to 50 players ranked by total correct answers across completed quizzes. "
                    + "Equal scores share a rank and appear in username order.")
    Leaderboard standings() {
        return leaderboard.findStandings();
    }
}
