package com.trivium.api;

import java.util.List;

record Leaderboard(List<LeaderboardEntry> entries, long rankedPlayers) {
    record LeaderboardEntry(long rank, String username, long correctAnswers,
                            long questionsAnswered, long quizzesPlayed) {
    }
}
