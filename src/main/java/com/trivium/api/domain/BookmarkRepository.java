package com.trivium.api.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface BookmarkRepository extends JpaRepository<QuestionBookmark, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from User p where p.id = :player")
    User lockPlayer(long player);

    @Query("""
            select s from QuizSession s join s.questions q
            where s.token = :token and s.player.id = :player and q.id = :question
            """)
    Optional<QuizSession> assigned(long player, String token, long question);

    interface Entry {
        Question getQuestion();
        Instant getSavedAt();
        Instant getReleaseAt();
        String getActiveMode();
    }

    @Query("""
            select b.question as question, b.savedAt as savedAt, b.releaseAt as releaseAt, s.mode as activeMode
            from QuestionBookmark b
            left join QuizSession s on s.id = b.sourceSessionId and s.score is null and s.mode in ('exam', 'challenge')
            where b.player.id = :player and (:question is null or b.question.id = :question)
            order by b.savedAt desc, b.id desc
            """)
    List<Entry> entries(long player, Long question);

    @Modifying
    @Query("delete from QuestionBookmark b where b.player.id = :player and b.question.id = :question")
    void remove(long player, long question);
}
