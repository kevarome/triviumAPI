package com.trivium.api.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface ReviewCardRepository extends JpaRepository<ReviewCard, Long> {
    @Query("""
        select c from ReviewCard c join fetch c.question q where c.player.id = :player
          and q.archived = false and q.supersededBy is null
        order by c.dueAt, c.id
        """)
    List<ReviewCard> active(long player);
    java.util.Optional<ReviewCard> findByPlayerIdAndQuestionId(long player, long question);
}
