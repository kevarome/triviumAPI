package com.trivium.api;

import com.trivium.api.QuizController.QuizQuestion;
import com.trivium.api.domain.QuestionCategory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

class ExamController {
    record Draw(@NotNull QuestionCategory category, @Positive Integer source, @Positive @Max(1000) int count) {}

    record ExamRequest(@Size(max = 80) String title, @NotEmpty @Size(max = 100) List<@NotNull @Valid Draw> draws,
                       @Min(0) @Max(1440) int minutes, @Min(1) @Max(100) int passMark,
                       boolean shuffleAnswers, boolean instantFeedback, boolean missedOnly, boolean excludeRecent) {}

    record StartedExam(String sessionToken, List<QuizQuestion> questions, String mode, String title,
                       int passMark, Instant deadline, boolean instantFeedback) {}
}
