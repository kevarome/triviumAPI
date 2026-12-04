package com.trivium.api;

import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Component
@ConditionalOnProperty(name = "trivium.starter-questions", havingValue = "true", matchIfMissing = true)
class StarterQuestions implements ApplicationRunner {
    private static final List<StarterQuestion> SET = List.of(
            new StarterQuestion("Which instrument gives an orchestra its tuning A?", "Oboe",
                    "The oboe's clear, penetrating tone gives the ensemble an easy pitch to hear and match.",
                    "Viola", "Flute", "French horn"),
            new StarterQuestion("Which sea lies between Greece and Turkey?", "Aegean",
                    "The Aegean is the part of the Mediterranean between mainland Greece and western Turkey.",
                    "Baltic", "Adriatic", "Caspian"),
            new StarterQuestion("A knight starts on an empty chessboard. How does it move?", "In an L shape",
                    "A knight moves two squares along one axis and one square along the other.",
                    "Along a diagonal", "One square forward", "In a straight line"),
            new StarterQuestion("Which planet has the shortest day?", "Jupiter",
                    "Jupiter spins on its axis in about 9.9 hours, faster than any other planet.",
                    "Mercury", "Earth", "Mars"),
            new StarterQuestion("Which artist painted The Starry Night?", "Vincent van Gogh",
                    "Van Gogh painted it in 1889, inspired by the view from his room in Saint-Rémy, France.",
                    "Claude Monet", "Georgia O'Keeffe", "Henri Matisse"),
            new StarterQuestion("In photography, which opening controls how much light passes through a lens?",
                    "Aperture", "A wider aperture lets more light reach the sensor during an exposure.",
                    "Viewfinder", "Sensor", "Tripod socket"),
            new StarterQuestion("What is the smallest prime number?", "2",
                    "Two has exactly two positive divisors, 1 and 2. The number 1 has only one.",
                    "0", "1", "3"),
            new StarterQuestion("Which metal gives the Statue of Liberty its green patina?", "Copper",
                    "The statue's outer copper skin reacted with the air over time and developed a green patina.",
                    "Iron", "Gold", "Nickel"),
            new StarterQuestion("Who wrote the novel Frankenstein?", "Mary Shelley",
                    "Mary Shelley first published Frankenstein anonymously in 1818.",
                    "Jane Austen", "Emily Brontë", "Bram Stoker"),
            new StarterQuestion("What is the largest ocean on Earth?", "Pacific",
                    "The Pacific stretches from Asia and Australia to the Americas and covers about a third of Earth's surface.",
                    "Atlantic", "Indian", "Arctic"),
            new StarterQuestion("Which language gives us the musical instruction crescendo?", "Italian",
                    "Crescendo comes from the Italian verb crescere, meaning to grow. In music it means to get gradually louder.",
                    "French", "Latin", "Greek"),
            new StarterQuestion("A regular hexagon has how many lines of symmetry?", "6",
                    "Three lines join opposite vertices. Three more pass through the midpoints of opposite sides.",
                    "3", "8", "12"));

    private final QuestionRepository questions;

    StarterQuestions(QuestionRepository questions) {
        this.questions = questions;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments arguments) {
        if (questions.count() == 0) {
            questions.saveAll(SET.stream().map(StarterQuestion::create).toList());
            return;
        }
        addExplanationsToExistingStarterQuestions();
    }

    private void addExplanationsToExistingStarterQuestions() {
        var byPrompt = SET.stream().collect(Collectors.toMap(StarterQuestion::prompt, starter -> starter));
        for (Question question : questions.findByTextInAndExplanationIsNull(List.copyOf(byPrompt.keySet()))) {
            var starter = byPrompt.get(question.getText());
            if (starter.matchesChoices(question.getChoices())) {
                question.addExplanationIfMissing(starter.explanation());
            }
        }
    }

    private record StarterQuestion(String prompt, String correct, String explanation, String... distractors) {
        Question create() {
            Question question = new Question(prompt, explanation);
            question.addChoice(correct, true);
            for (String distractor : distractors) {
                question.addChoice(distractor, false);
            }
            return question;
        }

        boolean matchesChoices(List<Choice> choices) {
            var actualCorrect = choices.stream().filter(Choice::isCorrect).map(Choice::getText).toList();
            var actualDistractors = choices.stream().filter(choice -> !choice.isCorrect())
                    .map(Choice::getText).toList();
            return actualCorrect.equals(List.of(correct))
                    && actualDistractors.size() == distractors.length
                    && actualDistractors.containsAll(List.of(distractors));
        }
    }
}
