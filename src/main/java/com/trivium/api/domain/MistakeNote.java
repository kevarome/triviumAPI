package com.trivium.api.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "mistake_notes", uniqueConstraints = @UniqueConstraint(columnNames = {"player_id", "question_id"}))
public class MistakeNote {
    public enum Reason { CONCEPT, MISREAD, CONFUSED, TIME, OTHER }

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User player;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Question question;
    @Enumerated(EnumType.STRING)
    private Reason reason;
    @Column(length = 1000)
    private String note;

    protected MistakeNote() {}
    public MistakeNote(User player, Question question) {
        this.player = player;
        this.question = question;
    }

    public void update(Reason reason, String note) {
        this.reason = reason;
        this.note = note;
    }

    public long questionId() { return question.getId(); }
    public Reason reason() { return reason; }
    public String note() { return note; }
}
