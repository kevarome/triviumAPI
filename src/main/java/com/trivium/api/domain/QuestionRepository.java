package com.trivium.api.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuestionRepository extends JpaRepository<Question, Long> {
    List<Question> findByTextInAndDailyOnlyFalse(List<String> prompts);

    long countByDailyOnlyFalse();

    @Query("select distinct q from Question q join fetch q.choices where q.id in :ids")
    List<Question> withAnswers(List<Long> ids);

    String IN_CATEGORY = """
            (:category is null or question.category = :category
                or (question.category is null
                    and :category = com.trivium.api.domain.QuestionCategory.GENERAL_KNOWLEDGE))
            """;

    @Query("""
            select question
            from Question question
            where question.supersededBy is null and question.archived = false and question.dailyOnly = false and
            """ + IN_CATEGORY + """
            order by function('random')
            """)
    List<Question> findRandomActive(@Param("category") QuestionCategory category, Pageable pageable);

    @Query("""
            select question
            from Question question
            where question.supersededBy is null and question.archived = false and question.dailyOnly = false
                and coalesce(question.category, com.trivium.api.domain.QuestionCategory.GENERAL_KNOWLEDGE) in :categories
            order by function('random')
            """)
    List<Question> findRandomActiveInCategories(@Param("categories") List<QuestionCategory> categories, Pageable pageable);

    @Query("""
            select question
            from Question question
            where question.supersededBy is null and question.archived = false and question.dailyOnly = false
                and question.category = :category and question.sourceQuizNumber in :quizNumbers
            order by function('random')
            """)
    List<Question> findRandomActiveSourceQuizzes(@Param("category") QuestionCategory category,
                                                @Param("quizNumbers") List<Integer> quizNumbers);

    @Query("""
            select question.category as category, question.sourceQuizNumber as sourceNumber, count(question) as questionCount
            from Question question
            where question.archived = false and question.supersededBy is null and question.dailyOnly = false
            group by question.category, question.sourceQuizNumber
            """)
    List<CategorySourceCount> countActiveByCategoryAndSource();

    @Query("""
            select q from Question q
            where not q.archived and q.supersededBy is null and not q.dailyOnly
            order by q.sourceQuizNumber, q.id
            """)
    List<Question> atlasQuestions();

    @Query("""
            select question
            from Question question
            where question.supersededBy is null and question.dailyOnly = false
                and (:archived is null or question.archived = :archived) and
            """ + IN_CATEGORY)
    Page<Question> findCurrentRevisions(@Param("category") QuestionCategory category,
                                        @Param("archived") Boolean archived, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select question from Question question where question.id = :id and question.dailyOnly = false")
    Optional<Question> findForRevision(@Param("id") long id);

    interface CategorySourceCount {
        QuestionCategory getCategory();

        Integer getSourceNumber();

        long getQuestionCount();
    }
}
