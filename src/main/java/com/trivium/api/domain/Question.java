package com.trivium.api.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;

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

    @OneToMany(mappedBy = "question", cascade = CascadeType.PERSIST)
    @OrderBy("id ASC")
    private List<Choice> choices = new ArrayList<>();

    protected Question() {
    }

    public Question(String text) {
        this(text, null);
    }

    public Question(String text, String explanation) {
        this.text = text;
        this.explanation = explanation;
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

    public void addExplanationIfMissing(String explanation) {
        if (this.explanation == null) {
            this.explanation = explanation;
        }
    }

    public List<Choice> getChoices() {
        return List.copyOf(choices);
    }
}
