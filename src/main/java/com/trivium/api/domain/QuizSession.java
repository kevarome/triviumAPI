package com.trivium.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "quiz_sessions")
public class QuizSession {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User player;

    @Column(nullable = false, unique = true, length = 36)
    private String token;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "quiz_session_questions",
            joinColumns = @JoinColumn(name = "session_id"),
            inverseJoinColumns = @JoinColumn(name = "question_id"))
    @OrderColumn(name = "question_position", nullable = false)
    private List<Question> questions = new ArrayList<>();

    private Integer score;

    protected QuizSession() {
    }

    public QuizSession(User player, String token, List<Question> questions) {
        this.player = player;
        this.token = token;
        this.questions.addAll(questions);
    }

    public String getToken() {
        return token;
    }

    public List<Question> getQuestions() {
        return List.copyOf(questions);
    }

    public Integer getScore() {
        return score;
    }

    public void recordScore(int score) {
        this.score = score;
    }
}
