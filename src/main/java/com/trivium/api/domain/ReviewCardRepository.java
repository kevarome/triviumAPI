package com.trivium.api.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;

public interface ReviewCardRepository extends JpaRepository<ReviewCard, Long> {
    @Query("select c from ReviewCard c where c.player.id = :player and c.question in :questions")
    List<ReviewCard> forQuestions(long player, List<Question> questions);

    String ACTIVE = """
            from ReviewCard c join c.question q
            where c.player.id = :player and q.archived = false and q.supersededBy is null
            """;

    @Query("select q " + ACTIVE + " and c.dueAt <= :now order by c.dueAt, c.id")
    List<Question> due(long player, Instant now);

    interface StageSummary {
        String getStage();
        long getTotal();
        long getDue();
        Instant getNextDue();
    }

    @Query("""
            select c.stage as stage, count(c) as total,
                   sum(case when c.dueAt <= :now then 1 else 0 end) as due,
                   min(case when c.dueAt > :now then c.dueAt end) as nextDue
            """ + ACTIVE + " group by c.stage")
    List<StageSummary> summary(long player, Instant now);

    java.util.Optional<ReviewCard> findByPlayerIdAndQuestionId(long player, long question);
}
