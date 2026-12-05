package com.trivium.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "daily_challenges")
public class DailyChallenge {
    @Id
    @Column(name = "challenge_date")
    private LocalDate date;

    @ManyToMany
    @JoinTable(name = "daily_challenge_questions",
            joinColumns = @JoinColumn(name = "challenge_date"),
            inverseJoinColumns = @JoinColumn(name = "question_id"))
    @OrderColumn(name = "question_position", nullable = false)
    private List<Question> questions = new ArrayList<>();

    protected DailyChallenge() {
    }

    public DailyChallenge(LocalDate date, List<Question> questions) {
        this.date = date;
        this.questions.addAll(questions);
    }

    public List<Question> getQuestions() {
        return List.copyOf(questions);
    }
}
