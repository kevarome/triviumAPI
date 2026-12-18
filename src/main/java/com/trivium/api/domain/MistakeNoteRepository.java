package com.trivium.api.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface MistakeNoteRepository extends JpaRepository<MistakeNote, Long> {
    List<MistakeNote> findByPlayerId(long player);
    Optional<MistakeNote> findByPlayerIdAndQuestionId(long player, long question);
}
