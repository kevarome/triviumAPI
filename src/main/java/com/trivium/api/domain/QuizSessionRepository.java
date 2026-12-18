package com.trivium.api.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;
import java.util.List;

public interface QuizSessionRepository extends JpaRepository<QuizSession, Long> {
    @Query("""
            select distinct q.id from QuizSession s join s.questions q
            where s.player.id = :player and s.score is null and s.mode in ('exam', 'challenge')
            """)
    List<Long> hiddenAnswers(long player);

    Optional<QuizSession> findByTokenAndPlayerId(String token, Long playerId);

    List<QuizSession> findByPlayerIdAndSavedAtIsNotNullAndScoreIsNullOrderBySavedAtDesc(Long playerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<QuizSession> findByPlayerIdAndDailyDate(Long playerId, LocalDate date);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select quiz from QuizSession quiz where quiz.token = :token and quiz.player.id = :playerId")
    Optional<QuizSession> findForSubmission(@Param("token") String token, @Param("playerId") Long playerId);
}
