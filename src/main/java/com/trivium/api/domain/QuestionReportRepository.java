package com.trivium.api.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface QuestionReportRepository extends JpaRepository<QuestionReport, Long> {
    // Serializing on the question also covers duplicate reports from different rounds.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        select q from QuizSession s join s.questions q
        where s.token = :token and s.player.id = :playerId and q.id = :questionId
        """)
    Optional<Question> assigned(String token, long playerId, long questionId);

    Optional<QuestionReport> findByPlayerIdAndQuestionId(long playerId, long questionId);

    interface Item {
        QuestionReport getReport();
        boolean getDaily();
    }

    @Query(value = """
        select r as report, q.dailyOnly as daily from QuestionReport r join r.question q
        where r.resolvedAt is null order by r.reportedAt desc, r.id desc
        """, countQuery = "select count(r) from QuestionReport r where r.resolvedAt is null")
    Page<Item> inbox(Pageable pageable);
}
