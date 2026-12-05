package com.trivium.api;

import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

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
        if (questions.countByDailyOnlyFalse() == 0) {
            questions.saveAll(StarterQuestionBank.ALL.stream().map(StarterQuestion::create).toList());
            return;
        }

        var byPrompt = StarterQuestionBank.ALL.stream()
                .collect(Collectors.toMap(StarterQuestion::prompt, starter -> starter));
        var existingQuestions = questions.findByTextInAndDailyOnlyFalse(List.copyOf(byPrompt.keySet()));
        Set<String> presentPrompts = new HashSet<>();
        Set<String> matchingPrompts = new HashSet<>();
        for (Question question : existingQuestions) {
            presentPrompts.add(question.getText());
            var starter = byPrompt.get(question.getText());
            if (starter.matchesChoices(question.getChoices())) {
                matchingPrompts.add(starter.prompt());
                if (question.addCategoryIfMissing(starter.category())) {
                    question.addExplanationIfMissing(starter.explanation());
                }
            }
        }

        // Historical revisions count as present so archived or replaced starters stay out of play.
        if (StarterQuestionBank.ORIGINAL.stream().map(StarterQuestion::prompt).allMatch(matchingPrompts::contains)) {
            questions.saveAll(StarterQuestionBank.EXPANSION.stream()
                    .filter(starter -> !presentPrompts.contains(starter.prompt()))
                    .map(StarterQuestion::create).toList());
        }
    }
}
