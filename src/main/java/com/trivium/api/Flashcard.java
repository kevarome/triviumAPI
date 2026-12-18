package com.trivium.api;

import com.trivium.api.domain.Choice;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import java.util.List;

record Flashcard(long id, String text, QuestionCategory category, String categoryLabel,
                 List<String> answers, String explanation, List<String> choices) {
    static Flashcard from(Question question) {
        return new Flashcard(question.getId(), QuizService.quizText(question),
                question.getCategory(), question.getCategory().getLabel(),
                question.getChoices().stream().filter(Choice::isCorrect).map(Choice::getText).toList(),
                question.getExplanation(), question.getChoices().stream().map(Choice::getText).toList());
    }
}
