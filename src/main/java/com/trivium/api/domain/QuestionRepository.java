package com.trivium.api.domain;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface QuestionRepository extends JpaRepository<Question, Long> {
    List<Question> findByTextInAndExplanationIsNull(List<String> prompts);

    @Query("select question from Question question order by function('random')")
    List<Question> findRandom(Pageable pageable);
}
