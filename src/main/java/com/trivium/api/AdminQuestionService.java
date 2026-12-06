package com.trivium.api;

import com.trivium.api.AdminQuestionController.AdminQuestion;
import com.trivium.api.AdminQuestionController.CreateQuestion;
import com.trivium.api.AdminQuestionController.CreatedQuestion;
import com.trivium.api.AdminQuestionController.ImportedQuestions;
import com.trivium.api.AdminQuestionController.NewChoice;
import com.trivium.api.AdminQuestionController.QuestionPage;
import com.trivium.api.domain.Question;
import com.trivium.api.domain.QuestionCategory;
import com.trivium.api.domain.QuestionRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
class AdminQuestionService {
    private final QuestionRepository questions;

    AdminQuestionService(QuestionRepository questions) {
        this.questions = questions;
    }

    @Transactional(readOnly = true)
    QuestionPage list(int page, int size, QuestionCategory category, Boolean archived) {
        var revisions = questions.findCurrentRevisions(category, archived,
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id")));
        var items = revisions.stream().map(AdminQuestionService::toAdminQuestion).toList();
        return new QuestionPage(items, page, size, revisions.getTotalPages(), revisions.getTotalElements());
    }

    @Transactional
    CreatedQuestion create(CreateQuestion request) {
        Question created = questions.save(toQuestion(request, QuestionCategory.GENERAL_KNOWLEDGE));
        return new CreatedQuestion(created.getId());
    }

    @Transactional
    CreatedQuestion edit(long id, CreateQuestion request) {
        Question current = requireCurrent(id);
        Question replacement = toQuestion(request, current.getCategory());
        if (current.isArchived()) {
            replacement.archive();
        }
        questions.save(replacement);
        current.supersedeWith(replacement);
        return new CreatedQuestion(replacement.getId());
    }

    @Transactional
    void archive(long id) {
        requireCurrent(id).archive();
    }

    @Transactional
    ImportedQuestions importBatch(List<CreateQuestion> requests) {
        var batch = requests.stream()
                .map(request -> toQuestion(request, QuestionCategory.GENERAL_KNOWLEDGE))
                .toList();
        return new ImportedQuestions(questions.saveAll(batch).stream().map(Question::getId).toList());
    }

    private Question requireCurrent(long id) {
        Question question = questions.findForRevision(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Question not found."));
        if (question.isSuperseded()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This question has been edited. Refresh the question bank to see its latest revision.");
        }
        return question;
    }

    private static Question toQuestion(CreateQuestion request, QuestionCategory defaultCategory) {
        long correctCount = request.choices().stream().filter(NewChoice::correct).count();
        if (Boolean.TRUE.equals(request.multiple())) {
            if (correctCount < 2) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mark at least two choices as correct.");
            }
        } else if (correctCount != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mark exactly one choice as correct.");
        }

        String explanation = StringUtils.hasText(request.explanation()) ? request.explanation().strip() : null;
        QuestionCategory category = request.category() == null ? defaultCategory : request.category();
        Question question = new Question(request.text().strip(), explanation, category);
        for (NewChoice choice : request.choices()) {
            question.addChoice(choice.text().strip(), choice.correct());
        }
        return question;
    }

    private static AdminQuestion toAdminQuestion(Question question) {
        var choices = question.getChoices().stream()
                .map(choice -> new NewChoice(choice.getText(), choice.isCorrect()))
                .toList();
        return new AdminQuestion(question.getId(), question.getText(), question.getExplanation(),
                question.getCategory(), question.isArchived(), choices, question.isMultiple());
    }
}
