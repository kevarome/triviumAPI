import "./card-tilt.js";
import { renderAnswerReview } from "./answer-review.js";
import { advanceProgress, playEntrance, playSelection } from "./motion.js";
import { bindPlayerSetup, refreshCategories, renderPlayerSetup } from "./player-setup.js";
import { currentPlayer, newRound, rememberPlayer, requestJson, restoreRound, saveRound } from "./quiz-session.js";

const byId = id => document.getElementById(id);
const choices = byId("choices");
const nextButton = byId("next-button");
const nextLabel = nextButton.querySelector("[data-label]");
const screens = ["welcome-screen", "question-screen", "results-screen"].map(byId);
let round = restoreRound();
let submitting = false;

function showScreen(screenId, moveFocus) {
  const active = byId(screenId);
  for (const screen of screens) screen.hidden = screen !== active;
  if (moveFocus) active.querySelector("h1").focus();
  playEntrance(active);
}

function welcome(message = "", moveFocus = true) {
  round = null;
  saveRound(null);
  renderPlayerSetup(message);
  refreshCategories();
  showScreen("welcome-screen", moveFocus);
}

function textSpan(className, text) {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

function answerOption(choice, position) {
  const label = document.createElement("label");
  label.className = "answer";
  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "answer";
  radio.value = choice.id;
  radio.checked = round.answers[round.index] === choice.id;
  const letter = textSpan("answer-key", String.fromCharCode(65 + position));
  const check = textSpan("answer-check", "");
  letter.setAttribute("aria-hidden", "true");
  check.setAttribute("aria-hidden", "true");
  label.append(radio, letter, textSpan("answer-text", choice.text), check);
  return label;
}

function showQuestion(moveFocus = true) {
  const question = round.questions[round.index];
  const position = round.index + 1;
  const total = round.questions.length;
  byId("question-text").textContent = question.text;
  byId("question-position").textContent = `Question ${position} of ${total}`;
  byId("progress").max = total;
  byId("progress").value = position;
  choices.replaceChildren(...question.choices.map(answerOption));
  choices.disabled = Boolean(round.sent);
  nextButton.disabled = round.answers[round.index] === null;
  nextLabel.textContent = position === total ? "Finish quiz" : "Next question";
  byId("quiz-error").textContent = "";
  if (round.sent) {
    nextLabel.textContent = "Check result";
    byId("quiz-error").textContent = "Your answers are saved in this tab. Check the result to finish.";
  }
  showScreen("question-screen", moveFocus);
  advanceProgress(byId("progress-fill"), position / total);
}

async function showResult(moveFocus = true) {
  const finished = round;
  const { score, total } = finished.result;
  byId("result-score").textContent = score;
  byId("result-total").textContent = total;
  byId("results-message").textContent = `${finished.username}, you earned ${score} ${score === 1 ? "point" : "points"} this round.`;
  const rankLine = byId("rank-line");
  rankLine.hidden = true;
  renderAnswerReview(finished.result.review);
  showScreen("results-screen", moveFocus);
  try {
    const placement = await requestJson("/api/leaderboard/me", { apiKey: currentPlayer().apiKey });
    if (round !== finished) return;
    rankLine.textContent = `All-time rank #${placement.rank} of ${placement.rankedPlayers}`;
  } catch {
    if (round !== finished) return;
    rankLine.textContent = "Score saved. Your rank is temporarily unavailable.";
  }
  rankLine.hidden = false;
}

async function submitAnswers() {
  submitting = true;
  round.sent = true;
  saveRound(round);
  choices.disabled = true;
  nextButton.disabled = true;
  nextLabel.textContent = "Scoring…";
  byId("notice").textContent = "Scoring your answers.";
  byId("quiz-error").textContent = "";
  const apiKey = currentPlayer().apiKey;
  const resultUrl = `/api/quiz/${encodeURIComponent(round.sessionToken)}/result`;
  try {
    const answers = round.questions.map((question, index) => ({
      questionId: question.id,
      choiceId: round.answers[index],
    }));
    let result;
    try {
      result = await requestJson("/api/quiz/submit", {
        apiKey, body: { sessionToken: round.sessionToken, answers },
      });
    } catch (error) {
      // The server might have committed the score before its response reached this tab.
      if (error.status === 409 || !error.status || error.status >= 500) {
        result = await requestJson(resultUrl, { apiKey });
      } else {
        throw error;
      }
    }
    round.result = result;
    saveRound(round);
    showResult();
  } catch (error) {
    if (error.status === 401) {
      rememberPlayer(null);
      welcome("Your player key wasn’t recognized. Use an existing key or enter a new player name.");
    } else if (error.status === 404) {
      welcome("This quiz session is no longer available. Start a new round.");
    } else {
      if (error.status === 400 || error.status === 409) {
        round.sent = false;
        saveRound(round);
      }
      choices.disabled = Boolean(round.sent);
      nextButton.disabled = false;
      nextLabel.textContent = "Try again";
      byId("quiz-error").textContent = `Couldn't confirm your score. ${error.message}`;
      nextButton.focus();
    }
  } finally {
    submitting = false;
    byId("notice").textContent = "";
  }
}

choices.addEventListener("change", event => {
  if (!round || round.sent || event.target.name !== "answer") return;
  round.answers[round.index] = Number(event.target.value);
  saveRound(round);
  nextButton.disabled = false;
  playSelection(event.target.closest("label"));
});

nextButton.addEventListener("click", () => {
  if (submitting || !round || round.result || round.answers[round.index] === null) return;
  if (round.index + 1 < round.questions.length) {
    round.index++;
    saveRound(round);
    showQuestion();
  } else {
    submitAnswers();
  }
});

byId("play-again").addEventListener("click", () => welcome());
bindPlayerSetup((player, quiz) => {
  round = newRound(player.username, quiz);
  saveRound(round);
  showQuestion();
});

if (round?.result) {
  showResult(false);
} else if (round) {
  showQuestion(false);
} else {
  welcome("", false);
}
