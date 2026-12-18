package com.trivium.api.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import org.hibernate.annotations.BatchSize;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "questions")
public class Question {
    public static final int MAX_EXPLANATION_LENGTH = 1000;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 500)
    private String text;

    @Column(length = MAX_EXPLANATION_LENGTH)
    private String explanation;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private QuestionCategory category;

    @Column(name = "isa_quiz_number")
    private Integer sourceQuizNumber;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean archived;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean dailyOnly;

    // An edit links this revision to its replacement. Existing rounds still reference this row.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "superseded_by_id")
    private Question supersededBy;

    @OneToMany(mappedBy = "question", cascade = CascadeType.PERSIST)
    @OrderBy("id ASC")
    @BatchSize(size = 32)
    private List<Choice> choices = new ArrayList<>();

    protected Question() {
    }

    public Question(String text) {
        this(text, null);
    }

    public Question(String text, String explanation) {
        this(text, explanation, null);
    }

    public Question(String text, String explanation, QuestionCategory category) {
        this.text = text;
        this.explanation = explanation;
        this.category = category;
    }

    public static Question daily(String text, String explanation, QuestionCategory category) {
        Question question = new Question(text, explanation, category);
        question.dailyOnly = true;
        return question;
    }

    public void addChoice(String text, boolean correct) {
        choices.add(new Choice(this, text, correct));
    }

    public Long getId() {
        return id;
    }

    public String getText() {
        return text;
    }

    public String getExplanation() {
        return explanation;
    }

    public QuestionCategory getCategory() {
        return category == null ? QuestionCategory.GENERAL_KNOWLEDGE : category;
    }

    public boolean addCategoryIfMissing(QuestionCategory category) {
        if (this.category != null) {
            return false;
        }
        this.category = category;
        return true;
    }

    public boolean isDailyOnly() { return dailyOnly; }

    public Integer getSourceQuizNumber() { return sourceQuizNumber; }

    public boolean isArchived() {
        return archived;
    }

    public void archive() {
        archived = true;
    }

    public boolean isSuperseded() {
        return supersededBy != null;
    }

    public void supersedeWith(Question replacement) {
        supersededBy = replacement;
        if (sourceQuizNumber != null && category == replacement.category) {
            replacement.assignSourceQuiz(category, sourceQuizNumber);
        }
    }

    public void assignSourceQuiz(QuestionCategory sourceCategory, int quizNumber) {
        if (category == sourceCategory && sourceQuizNumber == null) {
            sourceQuizNumber = quizNumber;
            if (supersededBy != null) {
                supersededBy.assignSourceQuiz(sourceCategory, quizNumber);
            }
        }
    }

    public void addExplanationIfMissing(String explanation) {
        if (this.explanation == null) {
            this.explanation = explanation;
        }
    }

    public void replaceExplanationIfMatching(String expected, String replacement) {
        if (expected.equals(explanation)) {
            explanation = replacement;
        }
    }

    public List<Choice> getChoices() {
        return List.copyOf(choices);
    }

    public boolean isMultiple() {
        return choices.stream().filter(Choice::isCorrect).limit(2).count() == 2;
    }
}
