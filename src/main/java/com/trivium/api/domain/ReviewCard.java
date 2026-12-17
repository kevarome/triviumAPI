package com.trivium.api.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Entity
@Table(name = "review_cards", uniqueConstraints = @UniqueConstraint(columnNames = {"player_id", "question_id"}))
public class ReviewCard {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User player;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Question question;
    @Column(nullable = false)
    private Instant dueAt;
    @Column(nullable = false)
    private String stage;

    protected ReviewCard() {}

    public ReviewCard(User player, Question question) {
        this.player = player;
        this.question = question;
    }

    public Question getQuestion() { return question; }
    public Instant getDueAt() { return dueAt; }
    public String getStage() { return stage; }

    public void schedule(boolean correct, boolean guessed, Instant now) {
        if (!correct) {
            stage = "missed";
            dueAt = now;
        } else if (guessed) {
            stage = "guessed";
            dueAt = now.plus(1, ChronoUnit.DAYS);
        } else if (!dueAt.isAfter(now)) {
            boolean mastered = "confident".equals(stage) || "mastered".equals(stage);
            stage = mastered ? "mastered" : "confident";
            dueAt = now.plus(mastered ? 7 : 3, ChronoUnit.DAYS);
        }
    }
}
