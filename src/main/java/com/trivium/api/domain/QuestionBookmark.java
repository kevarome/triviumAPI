package com.trivium.api.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

@Entity
@Table(name = "question_bookmarks", uniqueConstraints = @UniqueConstraint(
        name = "unique_player_bookmark", columnNames = {"player_id", "question_id"}))
public class QuestionBookmark {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User player;

    // Keep the revision the player saw, including its choices and any images.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Question question;

    @Column(nullable = false)
    private Instant savedAt;

    // A bookmark outlives a discarded attempt. The Daily lock must outlive it too.
    @Column(nullable = false)
    private Long sourceSessionId;
    private Instant releaseAt;

    protected QuestionBookmark() {}

    public QuestionBookmark(User player, Question question, Long sourceSessionId, Instant savedAt, Instant releaseAt) {
        this.player = player;
        this.question = question;
        this.sourceSessionId = sourceSessionId;
        this.savedAt = savedAt;
        this.releaseAt = releaseAt;
    }
}
