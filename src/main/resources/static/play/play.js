import "./card-tilt.js";
import { renderAnswerReview, resetAnswerReview } from "./answer-review.js";
import { applyMode, copyDailyResult, formatReset, getDailyChallenge, modeFromLocation, placementUrl,
  refreshDailyInfo, renderResultMode, resultUrl } from "./daily-round.js?v=glint";
import { playEntrance } from "./motion.js?v=supernova";
import { playSelection } from "./answer-motion.js";
import { bindPlayerSetup, refreshCategories, renderPlayerSetup } from "./player-setup.js";
import { renderQuizProgress } from "./quiz-progress.js";
import { currentPlayer, newRound, rememberPlayer, requestJson, restoreRound, saveRound } from "./quiz-session.js?v=round-controls";
import { resetRankReveal, showRankReveal } from "./rank-reveal.js";

const byId = id => document.getElementById(id);
const choices = byId("choices");
const nextButton = byId("next-button");
const nextLabel = nextButton.querySelector("[data-label]");
const replayLabel = byId("play-again").querySelector("[data-label]");
const reviewRefresh = byId("daily-review-refresh");
const screens = ["welcome-screen", "question-screen", "results-screen"].map(byId);
let mode = modeFromLocation();
let round;
let nextDailyAvailable = false;
let submitting = false;

function showScreen(screenId, moveFocus) {
  const active = byId(screenId);
  for (const screen of screens) screen.hidden = screen !== active;
  if (moveFocus) active.querySelector("h1").focus();
  playEntrance(active);
}

function welcome(message = "", moveFocus = true) {
  renderPlayerSetup(message);
  if (mode === "daily") refreshDailyInfo();
  else refreshCategories();
  showScreen("welcome-screen", moveFocus);
}

function clearCurrentRound(message) {
  saveRound(null, mode);
  round = null;
  welcome(message);
}

function textSpan(className, text) {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

function answerOption(choice, position, multiple, selection) {
  const label = document.createElement("label");
  label.className = "answer";
  const input = document.createElement("input");
  input.type = multiple ? "checkbox" : "radio";
  input.name = "answer";
  input.value = choice.id;
  input.checked = multiple ? Boolean(selection?.includes(choice.id)) : selection === choice.id;
  const letter = textSpan("answer-key", String.fromCharCode(65 + position));
  const check = textSpan("answer-check", "");
  letter.setAttribute("aria-hidden", "true");
  check.setAttribute("aria-hidden", "true");
  label.append(input, letter, textSpan("answer-text", choice.text), check);
  return label;
}

function showQuestion(moveFocus = true) {
  const question = round.questions[round.index];
  const position = round.index + 1;
  const total = round.questions.length;
  byId("question-text").textContent = question.text;
  const progress = `Question ${position} of ${total}`;
  byId("question-position").textContent = round.dailyDate ? `Daily · ${progress}` : progress;
  byId("selection-hint").hidden = !question.multiple;
  if (question.multiple) choices.setAttribute("aria-describedby", "selection-hint");
  else choices.removeAttribute("aria-describedby");
  const selection = round.answers[round.index];
  choices.replaceChildren(...question.choices.map((choice, index) =>
    answerOption(choice, index, question.multiple, selection)));
  choices.disabled = Boolean(round.sent);
  nextButton.disabled = round.answers[round.index] === null;
  nextLabel.textContent = position === total ? "Finish quiz" : "Next question";
  byId("quiz-error").textContent = "";
  if (round.sent) {
    nextLabel.textContent = "Check result";
    byId("quiz-error").textContent = "Your answers are saved in this tab. Check the result to finish.";
  }
  showScreen("question-screen", moveFocus);
  renderQuizProgress(round);
}

function showReview(result) {
  const locked = round.dailyDate && !result.review?.length;
  const notice = locked ? `Answers unlock ${formatReset(result.reviewAvailableAt ?? round.closesAt)}.` : undefined;
  reviewRefresh.hidden = !locked;
  renderAnswerReview(result.review, notice);
}

async function refreshSavedReview(announce = false) {
  const saved = round;
  if (reviewRefresh.disabled || !saved?.result || !saved.dailyDate) return;
  reviewRefresh.disabled = true;
  try {
    const result = await requestJson(resultUrl(saved), { apiKey: currentPlayer().apiKey });
    if (round !== saved) return;
    saved.result = result;
    saveRound(saved);
    showReview(result);
    if (result.review?.length) {
      nextDailyAvailable = true;
      replayLabel.textContent = "Play today’s challenge";
    }
    if (announce) {
      byId("notice").textContent = result.review?.length ? "Answer review is ready." : "Answer review is still locked.";
    }
  } catch (error) {
    if (announce && round === saved) renderAnswerReview(saved.result.review, error.message);
  } finally {
    reviewRefresh.disabled = false;
    if (announce && round === saved) (reviewRefresh.hidden ? byId("review-title") : reviewRefresh).focus();
  }
}

async function showResult(moveFocus = true) {
  const finished = round;
  const { score, total } = finished.result;
  byId("result-score").textContent = score;
  byId("result-total").textContent = total;
  byId("results-message").textContent = `${finished.username}, you earned ${score} ${score === 1 ? "point" : "points"} this round.`;
  resetRankReveal();
  renderResultMode(finished);
  resetAnswerReview();
  showReview(finished.result);
  nextDailyAvailable = false;
  replayLabel.textContent = finished.dailyDate ? "Play practice" : "Play again";
  showScreen("results-screen", moveFocus);
  if (finished.dailyDate) checkDailyDate(finished);
  showRoundRank(finished, moveFocus);
}

async function showRoundRank(finished, animate) {
  const kind = finished.dailyDate ? "Daily" : "All-time";
  const previous = finished.dailyDate ? null : finished.rankAtStart;
  const current = finished.rankAfterRound ?? await requestJson(placementUrl(finished), {
    apiKey: currentPlayer().apiKey,
  }).catch(() => null);
  if (round !== finished) return;
  if (current) {
    finished.rankAfterRound = current;
    saveRound(finished);
  }
  showRankReveal(kind, previous, current, animate);
}

async function captureStartingRank(started, apiKey) {
  try {
    started.rankAtStart = await requestJson(placementUrl(started), { apiKey });
  } catch (error) {
    if (error.status !== 404) return;
    started.rankAtStart = null;
  }
  if (round === started && !started.sent) saveRound(started);
  else delete started.rankAtStart;
}

async function checkDailyDate(saved) {
  const { date } = await getDailyChallenge().catch(() => ({}));
  if (!date || round !== saved || submitting || saved.dailyDate >= date) return;
  if (saved.result) {
    nextDailyAvailable = true;
    replayLabel.textContent = "Play today’s challenge";
    if (!saved.result.review?.length) refreshSavedReview();
  } else if (saved.sent) {
    try {
      const result = await requestJson(resultUrl(saved), { apiKey: currentPlayer().apiKey });
      if (round !== saved || submitting) return;
      saved.result = result;
      saveRound(saved);
      showResult();
    } catch (error) {
      if (error.status === 409 && round === saved && !submitting) {
        clearCurrentRound("That Daily Challenge has closed. Today’s challenge is ready.");
      }
    }
  } else {
    clearCurrentRound("That Daily Challenge has closed. Today’s challenge is ready.");
  }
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
  try {
    const answers = round.questions.map((question, index) => ({
      questionId: question.id,
      ...(question.multiple ? { choiceIds: round.answers[index] } : { choiceId: round.answers[index] }),
    }));
    let result;
    try {
      result = await requestJson("/api/quiz/submit", {
        apiKey, body: { sessionToken: round.sessionToken, answers },
      });
    } catch (error) {
      // The server might have committed the score before its response reached this tab.
      if (error.status === 409 || !error.status || error.status >= 500) {
        result = await requestJson(resultUrl(round), { apiKey });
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
      clearCurrentRound("Your player key wasn’t recognized. Use an existing key or enter a new player name.");
    } else if (error.status === 404 || error.status === 410) {
      clearCurrentRound(error.status === 410 ? "That Daily Challenge has closed. Today’s challenge is ready."
        : "This quiz session is no longer available. Start a new round.");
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
  const selected = Array.from(choices.querySelectorAll("input:checked"), input => Number(input.value));
  const multiple = round.questions[round.index].multiple;
  round.answers[round.index] = selected.length ? (multiple ? selected : selected[0]) : null;
  saveRound(round);
  renderQuizProgress(round);
  nextButton.disabled = selected.length === 0;
  if (event.target.checked) playSelection(event.target.closest("label"));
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

byId("share-daily").addEventListener("click", () => copyDailyResult(round));
reviewRefresh.addEventListener("click", () => refreshSavedReview(true));
byId("play-again").addEventListener("click", () => {
  if (mode === "daily" && !nextDailyAvailable) {
    openMode("practice", true, true);
    return;
  }
  clearCurrentRound();
});

function openMode(selected, moveFocus = true, freshAfterResult = false) {
  mode = selected;
  applyMode(mode);
  round = restoreRound(mode);
  if (round?.result && freshAfterResult) {
    clearCurrentRound();
  } else if (round?.result) {
    showResult(moveFocus);
  } else if (round) {
    showQuestion(moveFocus);
    if (round.dailyDate) checkDailyDate(round);
  } else {
    welcome("", moveFocus && freshAfterResult);
  }
}

byId("play-mode").addEventListener("change", event => openMode(event.target.value));
bindPlayerSetup((player, quiz) => {
  round = newRound(player.username, quiz);
  saveRound(round);
  if (round.result) {
    showResult();
  } else {
    if (!round.dailyDate) captureStartingRank(round, player.apiKey);
    showQuestion();
  }
});
openMode(mode, false);
