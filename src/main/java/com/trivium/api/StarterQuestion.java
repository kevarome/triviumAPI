package com.trivium.api;

import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;

import java.util.List;

record StarterQuestion(QuestionCategory category, String prompt, List<String> correct, String explanation,
                       List<String> distractors, Integer sourceQuizNumber, String previousExplanation) {
    StarterQuestion(QuestionCategory category, String prompt, String correct, String explanation,
                    String... distractors) {
        this(category, prompt, List.of(correct), explanation, List.of(distractors), null, null);
    }

    Question create() {
        Question question = new Question(prompt, explanation, category);
        assignSource(question);
        for (String answer : correct) {
            question.addChoice(answer, true);
        }
        for (String distractor : distractors) {
            question.addChoice(distractor, false);
        }
        return question;
    }

    void assignSource(Question question) {
        if (sourceQuizNumber != null) {
            question.assignSourceQuiz(category, sourceQuizNumber);
        }
    }

    void refreshExplanation(Question question) {
        if (previousExplanation != null && question.getCategory() == category) {
            question.replaceExplanationIfMatching(previousExplanation, explanation);
        }
    }

    boolean matchesChoices(List<Choice> choices) {
        var actualCorrect = choices.stream().filter(Choice::isCorrect).map(Choice::getText).toList();
        var actualDistractors = choices.stream().filter(choice -> !choice.isCorrect()).map(Choice::getText).toList();
        return actualCorrect.equals(correct)
                && actualDistractors.size() == distractors.size()
                && actualDistractors.containsAll(distractors);
    }
}
