package com.trivium.api;

import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;

import java.util.List;

record StarterQuestion(QuestionCategory category, String prompt, String correct, String explanation,
                       String... distractors) {
    Question create() {
        Question question = new Question(prompt, explanation, category);
        question.addChoice(correct, true);
        for (String distractor : distractors) {
            question.addChoice(distractor, false);
        }
        return question;
    }

    boolean matchesChoices(List<Choice> choices) {
        var actualCorrect = choices.stream().filter(Choice::isCorrect).map(Choice::getText).toList();
        var actualDistractors = choices.stream().filter(choice -> !choice.isCorrect()).map(Choice::getText).toList();
        return actualCorrect.equals(List.of(correct))
                && actualDistractors.size() == distractors.length
                && actualDistractors.containsAll(List.of(distractors));
    }
}
