package com.trivium.api.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import java.util.Optional;

public interface FriendChallengeRepository extends JpaRepository<FriendChallenge, String> {
    Optional<FriendChallenge> findBySourceAndRematchFalse(QuizSession source);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<FriendChallenge> findByCode(String code);
}
