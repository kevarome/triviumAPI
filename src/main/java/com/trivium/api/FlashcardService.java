package com.trivium.api;

import com.trivium.api.domain.*;
import jakarta.validation.constraints.*;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.*;
import java.util.stream.Collectors;

@Service
class FlashcardService {
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final BookmarkRepository players;
    private final BookmarkService bookmarks;
    private final MistakeNotebook notebook;
    private final SmartReviewService reviews;
    private final ReviewCardRepository cards;
    private final Clock clock;

    FlashcardService(QuestionRepository questions, QuizSessionRepository sessions, BookmarkRepository players,
                     BookmarkService bookmarks, MistakeNotebook notebook, SmartReviewService reviews,
                     ReviewCardRepository cards, Clock clock) {
        this.questions = questions;
        this.sessions = sessions;
        this.players = players;
        this.bookmarks = bookmarks;
        this.notebook = notebook;
        this.reviews = reviews;
        this.cards = cards;
        this.clock = clock;
    }

    enum Source { PRACTICE, REVIEW, BOOKMARKS, MISTAKES }
    record Deck(@NotNull Source source, QuestionCategory category, @Size(min = 1) List<@NotNull QuestionCategory> categories,
                @Size(min = 1) List<@NotNull @Positive Integer> sourceNumbers, @Positive Integer count,
                @Size(min = 1) List<@NotNull @Positive Long> questionIds) {}

    private List<Long> practice(Deck deck) {
        List<Question> pool;
        if (deck.sourceNumbers != null) {
            pool = questions.findRandomActiveSourceQuizzes(deck.category, deck.sourceNumbers);
        } else if (deck.categories != null) {
            pool = questions.findRandomActiveInCategories(deck.categories, Pageable.unpaged());
        } else {
            pool = questions.findRandomActive(deck.category, Pageable.unpaged());
        }
        return pool.stream().map(Question::getId).toList();
    }

    private List<Long> saved(User player) {
        return bookmarks.list(player).stream().filter(card -> card.lockedBy() == null)
                .map(BookmarkService.Card::id).toList();
    }

    @Transactional(readOnly = true)
    List<Flashcard> deck(User player, Deck deck) {
        List<Long> pool = switch (deck.source) {
            case PRACTICE -> practice(deck);
            case REVIEW -> reviews.due(player, clock.instant()).stream().map(Question::getId).toList();
            case BOOKMARKS -> saved(player);
            case MISTAKES -> notebook.released(player).stream().map(ProfileRepository.Missed::id).toList();
        };
        var ids = new ArrayList<>(pool);
        ids.removeAll(new HashSet<>(sessions.hiddenAnswers(player.getId())));
        if (deck.questionIds != null) {
            var requested = Set.copyOf(deck.questionIds);
            ids.retainAll(requested);
            if (ids.size() != requested.size() || deck.source == Source.PRACTICE) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Refresh your selection and try again.");
            }
        }
        if (ids.isEmpty()) return List.of();
        if (deck.source == Source.BOOKMARKS || deck.source == Source.MISTAKES) Collections.shuffle(ids);
        if (deck.count != null && deck.count < ids.size()) ids.subList(deck.count, ids.size()).clear();
        var byId = questions.withAnswers(ids).stream().collect(Collectors.toMap(Question::getId, Flashcard::from));
        return ids.stream().map(byId::get).filter(Objects::nonNull).toList();
    }

    @Transactional
    void rate(User player, long id, ReviewCard.Recall recall) {
        players.lockPlayer(player.getId());
        var unavailable = new ResponseStatusException(HttpStatus.NOT_FOUND, "This card is unavailable.");
        var question = questions.findById(id).orElseThrow(() -> unavailable);
        if (question.isArchived() || question.isSuperseded() || sessions.hiddenAnswers(player.getId()).contains(id)) {
            throw unavailable;
        }
        var existing = cards.findByPlayerIdAndQuestionId(player.getId(), id);
        // A rating must never be a way to import an unreleased Daily into Smart Review.
        if (question.isDailyOnly() && existing.isEmpty() && !saved(player).contains(id)
                && notebook.released(player).stream().noneMatch(m -> m.id() == id)) throw unavailable;
        var card = existing.orElseGet(() -> new ReviewCard(player, question));
        card.rate(recall, clock.instant());
        cards.save(card);
    }
}
