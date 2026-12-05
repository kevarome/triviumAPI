package com.trivium.api.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;

public interface DailyChallengeRepository extends JpaRepository<DailyChallenge, LocalDate> {
}
