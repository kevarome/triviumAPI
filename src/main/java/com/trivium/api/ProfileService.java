package com.trivium.api;

import com.trivium.api.ProfileRepository.Answer;
import com.trivium.api.ProfileRepository.Round;
import com.trivium.api.QuizController.QuizCategory;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import com.trivium.api.domain.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

import static java.util.stream.Collectors.counting;
import static java.util.stream.Collectors.groupingBy;

@Service
@Transactional(readOnly = true)
class ProfileService {
    private final ProfileRepository history;
    private final QuizService quizzes;
    private final QuestionRepository questions;
    private final Clock clock;

    ProfileService(ProfileRepository history, QuizService quizzes, QuestionRepository questions, Clock clock) {
        this.history = history;
        this.quizzes = quizzes;
        this.questions = questions;
        this.clock = clock;
    }

    Profile dashboard(User player) {
        var rounds = history.rounds(player.getId());
        var answers = history.answers(player.getId());
        var measured = rounds.stream().filter(r -> r.durationSeconds() != null).toList();
        long seconds = measured.stream().mapToLong(Round::durationSeconds).sum();
        long timedQuestions = measured.stream().mapToLong(Round::total).sum();
        return new Profile(player.getUsername(), rounds.size(), rounds.stream().mapToLong(Round::score).sum(),
                rounds.stream().mapToLong(Round::total).sum(), seconds, timedQuestions,
                streaks(rounds, LocalDate.now(clock)), categories(answers),
                weakTopics(answers), mostMissed(answers), rounds.stream().limit(20).toList());
    }

    List<Category> cards(User player) {
        return categories(history.answers(player.getId()));
    }

    List<QuestionCategory> unlocks(User player) {
        return cards(player).stream().filter(Category::unlocked).map(Category::id).toList();
    }

    record QuestionStar(long id, QuestionCategory category, Integer source, String text,
                        long correct, long misses) {}

    List<QuestionStar> universe(User player) {
        // Use the same scored selections as the dashboard, including multi-select
        // questions. No answer keys or live Daily results enter the atlas.
        var attempts = history.answers(player.getId()).stream().collect(groupingBy(Answer::question));
        return questions.atlasQuestions().stream().map(question -> {
            var answers = attempts.getOrDefault(question.getId(), List.of());
            long correct = answers.stream().filter(Answer::correct).count();
            return new QuestionStar(question.getId(), question.getCategory(), question.getSourceQuizNumber(),
                    QuizService.quizText(question), correct, answers.size() - correct);
        }).toList();
    }

    private List<Category> categories(List<Answer> answers) {
        var grouped = answers.stream().collect(groupingBy(Answer::category));
        return quizzes.categories().stream().filter(c -> c.questionCount() > 0)
                .map(c -> category(c, grouped.getOrDefault(c.id(), List.of()))).toList();
    }

    private Category category(QuizCategory bank, List<Answer> answers) {
        long available = bank.questionCount();
        long correct = answers.stream().filter(Answer::correct).count();
        long seen = answers.stream().map(Answer::question).distinct().count();
        long mastered = answers.stream().filter(Answer::correct).map(Answer::question).distinct().count();
        // Evaluate accuracy within one round. A later miss doesn't extinguish a star.
        var rounds = answers.stream().collect(groupingBy(Answer::session)).values();
        long accuracyTarget = Math.min(5, available);
        long perfectTarget = Math.min(10, available);
        boolean accurate = rounds.stream().anyMatch(round -> round.size() >= accuracyTarget
                && round.stream().filter(Answer::correct).count() * 5 >= round.size() * 4L);
        boolean perfect = rounds.stream().anyMatch(round -> round.size() >= perfectTarget
                && round.stream().allMatch(Answer::correct));
        long uniqueTarget = Math.min(25, available);
        var stars = List.of(
                new Star("Finish a round", !answers.isEmpty()),
                new Star("Score 80% or higher on " + accuracyTarget + "+", accurate),
                new Star("Get " + uniqueTarget + " different questions right", mastered >= uniqueTarget),
                new Star("Perfect round of " + perfectTarget + "+", perfect),
                coverage(bank, answers, seen),
                new Star("Master all " + available + " questions", mastered == available));
        return new Category(bank.id(), bank.label(), available, correct, answers.size(), mastered, stars,
                stars.stream().allMatch(Star::earned));
    }

    private Star coverage(QuizCategory bank, List<Answer> answers, long seen) {
        if (bank.sourceCounts().isEmpty()) {
            return new Star("Try every question", seen == bank.questionCount());
        }
        var attempted = answers.stream().filter(a -> a.source() != null)
                .collect(groupingBy(Answer::source));
        long completed = bank.sourceCounts().entrySet().stream().filter(source ->
                attempted.getOrDefault(source.getKey(), List.of()).stream()
                        .map(Answer::question).distinct().count() == source.getValue()).count();
        String unit = switch (bank.id()) {
            case ISA -> "quiz";
            case OS_LECTURES -> "lecture";
            default -> "source";
        };
        return new Star("Finish every " + unit + " (" + completed + "/" + bank.sourceCounts().size() + ")",
                completed == bank.sourceCounts().size());
    }

    private List<Topic> weakTopics(List<Answer> answers) {
        return answers.stream().collect(groupingBy(a -> new TopicKey(a.category(), a.source())))
                .entrySet().stream().map(e -> new Topic(e.getKey().category(), e.getKey().source(),
                        e.getValue().stream().filter(Answer::correct).count(), e.getValue().size()))
                .filter(t -> t.correct() < t.total())
                .sorted(Comparator.comparingDouble((Topic t) -> (double) t.correct() / t.total())
                        .thenComparing(Comparator.comparingLong(Topic::total).reversed())
                        .thenComparing(Topic::category).thenComparing(Topic::source, Comparator.nullsFirst(Integer::compare)))
                .limit(3).toList();
    }

    private List<Miss> mostMissed(List<Answer> answers) {
        var counts = answers.stream().filter(a -> !a.correct()).collect(groupingBy(Answer::question, counting()));
        var topIds = counts.entrySet().stream().sorted(Map.Entry.<Long, Long>comparingByValue().reversed()
                .thenComparing(Map.Entry.comparingByKey())).limit(5).map(Map.Entry::getKey).toList();
        if (topIds.isEmpty()) return List.of();
        return questions.findAllById(topIds).stream().map(q -> new Miss(q.getId(), q.getCategory(),
                        QuizService.quizText(q), counts.get(q.getId())))
                .sorted(Comparator.comparingLong(Miss::misses).reversed().thenComparing(Miss::id)).toList();
    }

    static Streaks streaks(List<Round> rounds, LocalDate today) {
        var days = new TreeSet<LocalDate>();
        for (Round round : rounds) {
            if (round.dailyDate() != null) days.add(round.dailyDate());
        }
        LocalDate last = null;
        int current = 0;
        int longest = 0;
        for (var day : days) {
            current = last != null && last.plusDays(1).equals(day) ? current + 1 : 1;
            longest = Math.max(longest, current);
            last = day;
        }
        if (last != null && last.isBefore(today.minusDays(1))) current = 0;
        return new Streaks(current, longest);
    }

    record Profile(String username, int rounds, long score, long total, long seconds, long timedQuestions,
                   Streaks streaks, List<Category> categories, List<Topic> weakTopics, List<Miss> mostMissed,
                   List<Round> recent) {}
    record Streaks(int current, int longest) {}
    record Category(QuestionCategory id, String label, long available, long correct, long attempts,
                    long mastered, List<Star> stars, boolean unlocked) {}
    record Star(String label, boolean earned) {}
    private record TopicKey(QuestionCategory category, Integer source) {}
    record Topic(QuestionCategory category, Integer source, long correct, long total) {}
    record Miss(long id, QuestionCategory category, String text, long misses) {}
}
