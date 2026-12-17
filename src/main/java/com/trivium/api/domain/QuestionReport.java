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

// Keep the exact revision even if the sender later discards the attempt.
@Entity
@Table(name = "question_reports", uniqueConstraints = @UniqueConstraint(columnNames = {"player_id", "question_id"}))
public class QuestionReport {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User player;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Question question;

    @Column(nullable = false, length = 16)
    private String reason;

    @Column(length = 500)
    private String note;

    @Column(nullable = false)
    private Instant reportedAt;
    private Instant resolvedAt;

    protected QuestionReport() {}

    public QuestionReport(User player, Question question) {
        this.player = player;
        this.question = question;
    }

    public void file(String reason, String note, Instant now) {
        this.reason = reason;
        this.note = note == null || note.isBlank() ? null : note.strip();
        this.reportedAt = now;
        this.resolvedAt = null;
    }

    public void resolve(Instant now) { this.resolvedAt = now; }

    public Long getId() { return id; }
    public Question getQuestion() { return question; }
    public String getReason() { return reason; }
    public String getNote() { return note; }
    public Instant getReportedAt() { return reportedAt; }
}
