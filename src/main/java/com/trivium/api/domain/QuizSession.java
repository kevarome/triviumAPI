package com.trivium.api.domain;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Entity
@Table(name = "quiz_sessions", uniqueConstraints = @UniqueConstraint(
        name = "unique_player_daily_attempt", columnNames = {"player_id", "daily_date"}))
public class QuizSession {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private User player;

    @Column(nullable = false, unique = true, length = 36)
    private String token;

    @Column(name = "daily_date")
    private LocalDate dailyDate;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "quiz_session_questions",
            joinColumns = @JoinColumn(name = "session_id"),
            inverseJoinColumns = @JoinColumn(name = "question_id"))
    @OrderColumn(name = "question_position", nullable = false)
    private List<Question> questions = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "quiz_session_answers", joinColumns = @JoinColumn(name = "session_id"))
    @MapKeyColumn(name = "question_id", nullable = false)
    @Column(name = "choice_id", nullable = false)
    private Map<Long, Long> submittedChoices = new HashMap<>();

    @ElementCollection
    @CollectionTable(name = "quiz_session_multiple_choices", joinColumns = @JoinColumn(name = "session_id"))
    private List<SelectedChoice> multipleChoices = new ArrayList<>();

    @Embeddable
    public record SelectedChoice(@Column(name = "question_id", nullable = false) long questionId,
                                 @Column(name = "choice_id", nullable = false) long choiceId) {
    }

    private Integer score;

    protected QuizSession() {
    }

    public QuizSession(User player, String token, List<Question> questions) {
        this(player, token, questions, null);
    }

    public QuizSession(User player, String token, List<Question> questions, LocalDate dailyDate) {
        this.player = player;
        this.token = token;
        this.dailyDate = dailyDate;
        this.questions.addAll(questions);
    }

    public String getToken() {
        return token;
    }

    public LocalDate getDailyDate() {
        return dailyDate;
    }

    public List<Question> getQuestions() {
        return List.copyOf(questions);
    }

    public Integer getScore() {
        return score;
    }

    public Map<Long, List<Long>> getSubmittedChoices() {
        Map<Long, List<Long>> selections = new HashMap<>();
        submittedChoices.forEach((question, choice) -> selections.put(question, List.of(choice)));
        for (SelectedChoice selection : multipleChoices) {
            selections.computeIfAbsent(selection.questionId(), question -> new ArrayList<>())
                    .add(selection.choiceId());
        }
        return selections;
    }

    public void recordSubmission(int score, Map<Long, List<Long>> choicesByQuestion) {
        recordScore(score);
        choicesByQuestion.forEach((question, choices) -> {
            if (choices.size() == 1) {
                submittedChoices.put(question, choices.getFirst());
            } else {
                for (long choice : choices) {
                    multipleChoices.add(new SelectedChoice(question, choice));
                }
            }
        });
    }

    public void recordScore(int score) {
        this.score = score;
    }
}
