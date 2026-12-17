package com.trivium.api;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.trivium.api.QuizController.AnswerReview;
import com.trivium.api.QuizController.QuizChoice;
import com.trivium.api.QuizController.StartedQuiz;
import com.trivium.api.domain.FriendChallenge;
import com.trivium.api.domain.FriendChallengeRepository;
import com.trivium.api.domain.QuizSession;
import com.trivium.api.domain.QuizSessionRepository;
import com.trivium.api.domain.User;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.UUID;

@Service
class ChallengeService {
    private final FriendChallengeRepository challenges;
    private final QuizSessionRepository sessions;
    private final QuizService quizzes;
    private final Clock clock;

    ChallengeService(FriendChallengeRepository challenges, QuizSessionRepository sessions,
                     QuizService quizzes, Clock clock) {
        this.challenges = challenges;
        this.sessions = sessions;
        this.quizzes = quizzes;
        this.clock = clock;
    }

    @Transactional
    Invitation invite(User player, String token) {
        QuizSession source = sessions.findForSubmission(token, player.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Practice round not found."));
        if (source.getDailyDate() != null || !"practice".equals(source.getMode()) || source.getScore() == null
                || source.getSubmittedChoices().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Finish a practice round to send a challenge.");
        }
        FriendChallenge challenge = challenges.findBySourceAndRematchFalse(source)
                .orElseGet(() -> challenges.save(new FriendChallenge(player, source)));
        return new Invitation(challenge.getCode());
    }

    @Transactional(readOnly = true)
    ChallengeInfo info(String code, User player) {
        FriendChallenge challenge = challenges.findById(code).orElseThrow(ChallengeService::missing);
        boolean participant = challenge.isHost(player) || challenge.isGuest(player);
        if (!participant && challenge.getGuest() != null) {
            return new ChallengeInfo("claimed", null, null, 0, null, null, null);
        }
        var questions = challenge.getSource().getQuestions();
        var category = questions.getFirst().getCategory();
        String label = questions.stream().allMatch(q -> q.getCategory() == category) ? category.getLabel() : "Mixed";
        User opponent = challenge.isHost(player) ? challenge.getGuest() : challenge.getHost();
        String name = opponent == null ? null : opponent.getUsername();
        String state = "play";
        Comparison comparison = null;
        if (participant) {
            QuizSession own = attempt(challenge, player);
            if (own != null && own.getScore() == null) {
                state = "resume";
            } else if (own != null) {
                QuizSession other = attempt(challenge, opponent);
                if (other == null || other.getScore() == null) {
                    state = "waiting";
                } else {
                    state = "complete";
                    comparison = compare(player, own, opponent, other);
                }
            }
        }
        return new ChallengeInfo(state, name, label, questions.size(), challenge.isRematch(),
                challenge.getNextCode(), comparison);
    }

    @Transactional
    StartedQuiz start(String code, User player) {
        FriendChallenge challenge = challenges.findByCode(code).orElseThrow(ChallengeService::missing);
        if (!challenge.isHost(player) && !challenge.isGuest(player) && challenge.getGuest() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This challenge has already been accepted.");
        }
        QuizSession attempt = attempt(challenge, player);
        if (attempt == null) {
            var questions = new ArrayList<>(challenge.getSource().getQuestions());
            // A replay changes the order, identically for both players, while
            // preserving the original question revisions and category mix.
            if (challenge.isRematch()) Collections.shuffle(questions, new Random(code.hashCode()));
            attempt = new QuizSession(player, UUID.randomUUID().toString(), questions);
            attempt.setMode("challenge");
            attempt.setStartedAt(clock.instant());
            sessions.save(attempt);
            challenge.assign(player, attempt.getToken());
        } else if (attempt.getScore() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You’ve already finished this challenge.");
        }
        return new StartedQuiz(attempt.getToken(), attempt.getQuestions().stream()
                .map(question -> QuizService.toQuizQuestion(question, true)).toList());
    }

    @Transactional
    Invitation rematch(String code, User player) {
        FriendChallenge challenge = challenges.findByCode(code).orElseThrow(ChallengeService::missing);
        if (!challenge.isHost(player) && !challenge.isGuest(player)) throw missing();
        QuizSession host = attempt(challenge, challenge.getHost());
        QuizSession guest = attempt(challenge, challenge.getGuest());
        if (host == null || host.getScore() == null || guest == null || guest.getScore() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Both players need to finish before a rematch.");
        }
        if (challenge.getNextCode() == null) challenges.save(challenge.rematch());
        return new Invitation(challenge.getNextCode());
    }

    private QuizSession attempt(FriendChallenge challenge, User player) {
        String token = challenge.tokenFor(player);
        return token == null ? null : sessions.findByTokenAndPlayerId(token, player.getId()).orElse(null);
    }

    private Comparison compare(User player, QuizSession own, User opponent, QuizSession other) {
        var mine = quizzes.result(player, own.getToken()).review();
        var theirs = quizzes.result(opponent, other.getToken()).review();
        List<Card> cards = new ArrayList<>(mine.size());
        for (int i = 0; i < mine.size(); i++) {
            var question = mine.get(i);
            var correct = question.correctChoices() == null ? List.of(question.correctChoiceText())
                    : question.correctChoices().stream().map(QuizChoice::text).toList();
            cards.add(new Card(question.questionText(), correct, pick(question), pick(theirs.get(i))));
        }
        return new Comparison(new Score(player.getUsername(), own.getScore(), own.getDurationSeconds()),
                new Score(opponent.getUsername(), other.getScore(), other.getDurationSeconds()), cards);
    }

    private static Pick pick(AnswerReview answer) {
        var selections = answer.selectedChoices() == null ? List.of(answer.selectedChoiceText())
                : answer.selectedChoices().stream().map(QuizChoice::text).toList();
        return new Pick(answer.correct(), selections);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Challenge not found. Check the invitation link.");
    }

    record Invitation(String code) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record ChallengeInfo(String state, String opponent, String category, int total, Boolean rematch,
                         String nextCode, Comparison comparison) {}

    record Comparison(Score you, Score friend, List<Card> cards) {}
    record Score(String name, int score, Integer seconds) {}
    record Card(String question, List<String> correct, Pick you, Pick friend) {}
    record Pick(boolean correct, List<String> selections) {}
}
