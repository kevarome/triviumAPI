package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
@ConditionalOnProperty(name = "trivium.starter-questions", havingValue = "true", matchIfMissing = true)
class StarterQuestions implements ApplicationRunner {
    private final QuestionRepository questions;

    StarterQuestions(QuestionRepository questions) {
        this.questions = questions;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments arguments) {
        if (questions.count() > 0) {
            return;
        }
        questions.saveAll(List.of(
                question("Which instrument gives an orchestra its tuning A?", "Oboe", "Viola", "Flute", "French horn"),
                question("Which sea lies between Greece and Turkey?", "Aegean", "Baltic", "Adriatic", "Caspian"),
                question("A knight starts on an empty chessboard. How does it move?", "In an L shape",
                        "Along a diagonal", "One square forward", "In a straight line"),
                question("Which planet has the shortest day?", "Jupiter", "Mercury", "Earth", "Mars"),
                question("Which artist painted The Starry Night?", "Vincent van Gogh",
                        "Claude Monet", "Georgia O'Keeffe", "Henri Matisse"),
                question("In photography, which opening controls how much light passes through a lens?", "Aperture",
                        "Viewfinder", "Sensor", "Tripod socket"),
                question("What is the smallest prime number?", "2", "0", "1", "3"),
                question("Which metal gives the Statue of Liberty its green patina?", "Copper", "Iron", "Gold", "Nickel"),
                question("Who wrote the novel Frankenstein?", "Mary Shelley", "Jane Austen", "Emily Brontë", "Bram Stoker"),
                question("What is the largest ocean on Earth?", "Pacific", "Atlantic", "Indian", "Arctic"),
                question("Which language gives us the musical instruction crescendo?", "Italian", "French", "Latin", "Greek"),
                question("A regular hexagon has how many lines of symmetry?", "6", "3", "8", "12")));
    }

    private static Question question(String prompt, String correct, String... distractors) {
        Question question = new Question(prompt);
        question.addChoice(correct, true);
        for (String distractor : distractors) {
            question.addChoice(distractor, false);
        }
        return question;
    }
}
