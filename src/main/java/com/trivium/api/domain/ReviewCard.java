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

    public enum Recall {
        AGAIN("missed", 0), HARD("guessed", 1), GOOD("confident", 3), EASY("mastered", 7);

        private final String stage;
        private final int days;
        Recall(String stage, int days) {
            this.stage = stage;
            this.days = days;
        }
    }

    public void rate(Recall recall, Instant now) {
        stage = recall.stage;
        dueAt = now.plus(recall.days, ChronoUnit.DAYS);
    }

    public void schedule(boolean correct, boolean guessed, Instant now) {
        if (!correct) {
            rate(Recall.AGAIN, now);
        } else if (guessed) {
            rate(Recall.HARD, now);
        } else if (dueAt == null || !dueAt.isAfter(now)) {
            boolean mastered = "confident".equals(stage) || "mastered".equals(stage);
            rate(mastered ? Recall.EASY : Recall.GOOD, now);
        }
    }
}
