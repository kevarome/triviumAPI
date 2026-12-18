import "./card-tilt.js";
import { bindElimination, clearElimination } from "./answer-elimination.js";
import { bindPlayControls, renderControls, renderClearAnswer, setAnswerShortcut } from "./play-controls.js";
import { attachQuestionTools, bindQuestionTools, refreshBookmarks } from "./question-tools.js";
import { cue } from "./play-cues.js";
import "./deck-particles.js";
import { bindStudy, ensurePlayer, answersFor, saveProgress, saveSelection } from "./study.js";
import { showCollectionSlot, openCollection } from "./collection.js";
import { bindExam, renderExam, clearExam, examNext, openExam } from "./exam.js";
import { renderChallenge } from "./challenge.js";
import { renderAnswerReview, resetAnswerReview } from "./answer-review.js?v=marked";
import { showCategory } from "./category-label.js";
import { recordPerformance, showPerformance } from "./performance.js";
import { setReplayLabel } from "./button-label.js";
import { finishDeckShuffle } from "./category-deck.js?v=riffle";
import { applyMode, copyDailyResult, formatReset, getDailyChallenge, modeFromLocation, placementUrl,
  refreshDailyInfo, renderResultMode, resultUrl } from "./daily-round.js?v=glint";
import { finishDailyProgress, renderDailyProgress, renderDailySky } from "./daily-sky.js?v=glint";
import { playEntrance, prepareScorecard } from "./motion.js?v=supernova";
import { playSelection } from "./answer-motion.js";
import { cancelSkyTransition, transitionSky } from "./sky-transition.js";
import { bindPlayerSetup, refreshCategories, renderPlayerSetup } from "./player-setup.js?v=layout";
import { bindProgressNavigation, clearQuizProgress, renderQuizProgress } from "./quiz-progress.js";
import { renderQuestionContent, prepareQuestionLayout } from "./question-content.js?v=focus";
import { clearQuestionCopyStatus } from "./question-copy.js?v=proof";
import { currentPlayer, newRound, recordFeedback, rememberPlayer, requestJson, restoreRound, saveRound } from "./quiz-session.js?v=round-controls";
import { resetRankReveal, showRankReveal } from "./rank-reveal.js?v=digits";
import { checkRetryAnswer, createRetryRound, hasRetryMisses, scoreRetry } from "./retry-round.js";
import { animateCardDeal, animateNextQuestion, captureFrontCard, clearRoundMotion, gatherMisses,
  revealResultStrip } from "./round-motion.js?v=redeal";

const byId = id => document.getElementById(id);
const choices = byId("choices");
const nextButton = byId("next-button");
const nextLabel = nextButton.querySelector("[data-label]");
const reviewRefresh = byId("daily-review-refresh");
const retryButton = byId("retry-misses");
const exitButton = byId("exit-quiz");
const exitDialog = byId("exit-dialog");
const questionFrame = byId("question-capture");
const flag = byId("flag-question");
const guess = byId("guess-question");
const specialModes = { exam: "Exam", challenge: "Friend challenge", review: "Smart Review",
  archive: "Daily archive", bookmarks: "Bookmarks", atlas: "Star Atlas" };
const screens = ["welcome-screen", "question-screen", "results-screen"].map(byId);
let mode = modeFromLocation();
let round;
let nextDailyAvailable = false;
let submitting = false;
let checking = false;
let exiting = false;

function showScreen(screenId, moveFocus) {
  if (screenId !== "question-screen") {
    clearExam();
    clearQuizProgress();
    clearQuestionCopyStatus();
    clearElimination();
    // Each choice's pencil-mark handlers close over the full round.
    choices.replaceChildren();
    byId("question-text").replaceChildren();
  }
  if (screenId !== "results-screen" && !byId("results-screen").hidden) resetAnswerReview();
  clearRoundMotion();
  if (screenId !== "welcome-screen") finishDeckShuffle();
  const active = byId(screenId);
  for (const screen of screens) screen.hidden = screen !== active;
  renderControls(round, screenId === "question-screen");
  if (moveFocus) active.querySelector("h1").focus();
  if (!active.hasAttribute("data-shifting-sky")) playEntrance(active);
}

function welcome(message = "", moveFocus = true) {
  renderPlayerSetup(message);
  if (mode === "daily") refreshDailyInfo();
  refreshCategories();
  showScreen("welcome-screen", moveFocus);
}

function clearCurrentRound(message) {
  saveRound(null, mode);
  round = null;
  if (specialModes[mode]) {
    mode = "practice";
    applyMode(mode);
  }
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
  setAnswerShortcut(input, position);
  input.value = choice.id;
  input.checked = multiple ? Boolean(selection?.includes(choice.id)) : selection === choice.id;
  const letter = textSpan("answer-key", String.fromCharCode(65 + position));
  const check = textSpan("answer-check", "");
  letter.setAttribute("aria-hidden", "true");
  check.setAttribute("aria-hidden", "true");
  const text = textSpan("answer-text", "");
  renderQuestionContent(text, choice.text);
  label.append(input, letter, text, check);
  return label;
}

function showFlag() {
  guess.hidden = !["practice", "exam", "review", "atlas"].includes(mode);
  guess.setAttribute("aria-pressed", String(!!round.guesses?.includes(round.questions[round.index].id)));
  guess.disabled = Boolean(round.sent);
  const marked = !!round.marked?.includes(round.index);
  flag.setAttribute("aria-pressed", String(marked));
  flag.firstElementChild.textContent = marked ? "Marked" : "Mark";
}

guess.addEventListener("click", () => {
  if (!round || round.result || round.sent || exiting) return;
  const guesses = new Set(round.guesses);
  const id = round.questions[round.index].id;
  if (!guesses.delete(id)) guesses.add(id);
  round.guesses = [...guesses];
  showFlag();
  saveSelection(round);
});

flag.addEventListener("click", () => {
  if (!round || round.result || round.sent || exiting) return;
  const marked = new Set(round.marked);
  if (!marked.delete(round.index)) marked.add(round.index);
  round.marked = [...marked];
  cue("flag");
  showFlag();
  saveRound(round);
  renderExam(round);
});

function showQuestion(moveFocus = true, { card, dealtIndex } = {}) {
  clearQuestionCopyStatus();
  const question = round.questions[round.index];
  const position = round.index + 1;
  const total = round.questions.length;
  showFlag();
  showCategory(byId("question-screen"), byId("question-category"), question.category,
    question.categoryLabel || (round.dailyDate ? "Daily Challenge" : "Mixed"));
  renderQuestionContent(byId("question-text"), question.text);
  const modeLabel = round.dailyDate ? "Daily · " : round.retry ? "Retry · "
    : specialModes[mode] ? specialModes[mode] + " · " : "";
  byId("question-position").replaceChildren(modeLabel,
    textSpan("position-word", "Question "), `${position} of ${total}`);
  byId("selection-hint").hidden = !question.multiple;
  if (question.multiple) choices.setAttribute("aria-describedby", "selection-hint");
  else choices.removeAttribute("aria-describedby");
  const selection = round.answers[round.index];
  choices.replaceChildren(...question.choices.map((choice, index) =>
    answerOption(choice, index, question.multiple, selection)));
  bindElimination(choices, round, saveRound);
  prepareQuestionLayout(question);
  attachQuestionTools(byId("question-tools"), question.id);
  byId("quiz-error").textContent = "";
  renderAnswerState();
  renderSelectionCount();
  renderDailyProgress(round);
  showScreen("question-screen", moveFocus);
  renderQuizProgress(round);
  renderExam(round);
  if (card || dealtIndex !== undefined) cue("deal");
  if (card) animateCardDeal(card, questionFrame);
  else if (dealtIndex !== undefined) {
    byId("question-screen").scrollIntoView({ block: "start", behavior: "instant" });
    const segment = byId("progress-segments").children[dealtIndex];
    animateNextQuestion(questionFrame, segment ?? byId("progress"));
  }
}

function renderSelectionCount() {
  const indicator = byId("selection-count");
  const selection = round.answers[round.index];
  indicator.hidden = !round.questions[round.index].multiple;
  indicator.textContent = indicator.hidden ? "" :
    `${selection?.length ?? 0} of ${round.questions[round.index].choices.length} selected`;
}

function needsCheck() {
  return round.retry || (round.instantFeedback && !round.dailyDate);
}

// A selection left via the preview may still need an explicit check.
function nextPending() {
  const total = round.questions.length;
  for (let step = 1; step < total; step++) {
    const i = (round.index + step) % total;
    if (round.answers[i] === null || (needsCheck() && !round.checkedAnswers?.[i])) return i;
  }
  return -1;
}

function renderNextAction() {
  if (mode === "exam") return; // The exam overview manages skips and submission.
  const blank = round.answers[round.index] === null;
  const next = nextPending();
  nextButton.disabled = blank && next < 0;
  nextLabel.textContent = round.sent ? "Try again"
    : blank && next >= 0 ? "Skip question"
    : needsCheck() && !round.feedback && (mode !== "practice" || next < 0) ? "Check answer"
    : next < 0 ? (round.feedback ? "See results" : "Finish quiz")
    : next < round.index ? "Return to question " + (next + 1)
    : "Next question";
}

function renderAnswerState(reveal = false) {
  const feedback = round.feedback;
  const feedbackStatus = byId("answer-feedback");
  const explanation = byId("retry-explanation");
  explanation.hidden = !feedback?.explanation;
  explanation.textContent = feedback?.explanation ?? "";
  feedbackStatus.textContent = feedback ? (feedback.correct ? "Correct!" : "Incorrect. Correct answers are highlighted.") : "";
  if (feedback?.locked) {
    feedbackStatus.textContent = "Answer locked.";
  } else if (feedback) {
    for (const label of choices.querySelectorAll(".answer")) {
      const input = label.querySelector("input");
      const correct = feedback.correctIds.includes(Number(input.value));
      if (correct || input.checked) {
        label.dataset.feedback = correct ? "correct" : "incorrect";
        if (correct && reveal) label.setAttribute("data-reveal-correct", "");
        label.querySelector(".answer-text").append(
          textSpan("answer-feedback-tag", correct ? "Correct answer" : "Incorrect selection"));
      }
    }
  }
  choices.disabled = Boolean(round.sent || feedback);
  renderClearAnswer(round);
  renderNextAction();
  if (round.sent) {
    nextButton.disabled = false;
    nextLabel.textContent = "Check result";
    byId("quiz-error").textContent = "Your answers are saved in this tab. Check the result to finish.";
  }
}

function showReview(result) {
  const locked = round.dailyDate && !result.review?.length;
  const notice = locked ? `Answers unlock ${formatReset(result.reviewAvailableAt ?? round.closesAt)}.` : undefined;
  reviewRefresh.hidden = !locked;
  retryButton.hidden = !hasRetryMisses(round);
  const misses = result.total - result.score;
  retryButton.textContent = `Retry ${misses} ${misses === 1 ? "miss" : "misses"}`;
  renderAnswerReview(result.review, notice, round.marked);
  showPerformance(round);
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
      setReplayLabel("Play today’s challenge");
    }
    if (announce) {
      byId("notice").textContent = result.review?.length ? "Answer review is ready." : "Answer review is still locked.";
    }
  } catch (error) {
    if (announce && round === saved) renderAnswerReview(saved.result.review, error.message, saved.marked);
  } finally {
    reviewRefresh.disabled = false;
    if (announce && round === saved) (reviewRefresh.hidden ? byId("review-title") : reviewRefresh).focus();
  }
}

async function showResult(moveFocus = true) {
  const finished = round;
  const fromQuestion = !byId("question-screen").hidden;
  const { score, total } = finished.result;
  if (fromQuestion) cue(score === total ? "perfect" : "finish");
  byId("result-score").textContent = score;
  byId("result-total").textContent = total;
  byId("results-message").textContent = finished.retry
    ? `You cleared ${score} of ${total} missed ${total === 1 ? "question" : "questions"}.`
    : `${finished.username}, you earned ${score} ${score === 1 ? "point" : "points"} this round.`;
  resetRankReveal();
  renderResultMode(finished);
  if (specialModes[mode]) {
    byId("result-kicker").textContent = specialModes[mode] + (finished.archiveDate ? " · " + finished.archiveDate : "") + " · Unranked";
    byId("result-leaderboard").href = "/profile/";
    byId("result-leaderboard").textContent = "My statistics";
    if (mode === "review") {
      const missed = total - score;
      byId("results-message").textContent = missed
        ? `${score} of ${total} correct. ${missed} ${missed === 1 ? "card is" : "cards are"} ready to review again.`
        : "Every answer was correct. Your cards are scheduled for later.";
    } else if (mode === "exam") {
      const passed = score * 100 >= finished.passMark * total;
      byId("results-message").textContent = (finished.title || "Custom exam") + " · "
        + (passed ? "Passed" : "Below pass mark") + " · " + score + " of " + total + " correct";
    }
  }
  renderChallenge(finished);
  prepareScorecard(finished, fromQuestion);
  resetAnswerReview();
  showReview(finished.result);
  nextDailyAvailable = false;
  setReplayLabel(finished.retry ? "Back to scorecard" : finished.dailyDate ? "Play practice"
    : mode === "atlas" ? "Back to Star Atlas" : mode === "exam" ? "New variant" : mode === "archive" ? "Daily collection"
    : mode === "review" ? "Review schedule" : mode === "bookmarks" ? "Back to bookmarks" : "Play again");
  if (finished.dailyDate) renderDailyProgress(finished, true);
  showScreen("results-screen", moveFocus);
  showCollectionSlot(finished, fromQuestion);
  if (fromQuestion) revealResultStrip(byId("result-strip-items"));
  if (finished.dailyDate) checkDailyDate(finished);
  if (mode === "daily" || mode === "practice") showRoundRank(finished, fromQuestion);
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
  if (!date || round !== saved || submitting || exiting || saved.dailyDate >= date) return;
  if (saved.result) {
    nextDailyAvailable = true;
    setReplayLabel("Play today’s challenge");
    if (!saved.result.review?.length) refreshSavedReview();
  } else if (saved.sent) {
    try {
      const result = await requestJson(resultUrl(saved), { apiKey: currentPlayer().apiKey });
      if (round !== saved || submitting || exiting) return;
      saved.result = result;
      saveRound(saved);
      showResult();
    } catch (error) {
      if (error.status === 409 && round === saved && !submitting && !exiting) {
        clearCurrentRound("That Daily Challenge has closed. Today’s challenge is ready.");
      }
    }
  } else {
    clearCurrentRound("That Daily Challenge has closed. Today’s challenge is ready.");
  }
}

async function submitAnswers() {
  if (submitting || exiting || !round || round.result) return;
  submitting = true;
  exitButton.disabled = true;
  round.sent = true;
  round.finishedAt ??= Date.now();
  saveRound(round);
  renderDailyProgress(round);
  choices.disabled = true;
  nextButton.disabled = true;
  nextLabel.textContent = "Scoring…";
  renderClearAnswer(round);
  byId("notice").textContent = "Scoring your answers.";
  byId("quiz-error").textContent = "";
  const apiKey = currentPlayer().apiKey;
  try {
    const answers = answersFor(round);
    const durationSeconds = round.startedAt ? Math.max(1, Math.round((round.finishedAt - round.startedAt) / 1000)) : null;
    let result;
    try {
      result = await requestJson("/api/quiz/submit", {
        apiKey, body: { sessionToken: round.sessionToken, answers, guesses: round.guesses, durationSeconds },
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
    recordPerformance(round);
    saveRound(round);
    if (round.dailyDate) await finishDailyProgress(round);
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
        delete round.finishedAt;
        saveRound(round);
      }
      choices.disabled = Boolean(round.sent || round.feedback);
      renderClearAnswer(round);
      nextButton.disabled = false;
      nextLabel.textContent = "Try again";
      byId("quiz-error").textContent = `Couldn't confirm your score. ${error.message}`;
      nextButton.focus();
    }
  } finally {
    submitting = false;
    exitButton.disabled = false;
    if (round && !round.result) renderDailyProgress(round);
    byId("notice").textContent = "";
  }
}

choices.addEventListener("change", event => {
  if (!round || round.sent || round.feedback || checking || exiting || event.target.name !== "answer") return;
  const selected = Array.from(choices.querySelectorAll("input:checked"), input => Number(input.value));
  const multiple = round.questions[round.index].multiple;
  const previous = round.answers[round.index];
  round.answers[round.index] = selected.length ? (multiple ? selected : selected[0]) : null;
  if (selected.length && round.skipped) round.skipped = round.skipped.filter(i => i !== round.index);
  saveSelection(round);
  renderQuizProgress(round);
  renderDailyProgress(round);
  renderSelectionCount();
  renderNextAction();
  renderClearAnswer(round);
  cue("select");
  renderExam(round);
  if (event.target.checked) playSelection(event.target.closest("label"), previous);
});

async function checkCurrentAnswer() {
  const current = round;
  const question = current.questions[current.index];
  const selection = current.answers[current.index];
  checking = choices.disabled = nextButton.disabled = true;
  renderClearAnswer(round);
  exitButton.disabled = true;
  nextLabel.textContent = "Checking…";
  byId("quiz-error").textContent = "";
  try {
    const feedback = await requestJson(`/api/quiz/${encodeURIComponent(current.sessionToken)}/check`, {
      apiKey: currentPlayer().apiKey,
      body: { questionId: question.id, ...(question.multiple ? { choiceIds: selection } : { choiceId: selection }) },
    });
    if (round !== current) return;
    recordFeedback(current, current.index, feedback);
    saveRound(current);
    if (feedback.correct && mode === "practice") {
      await advanceRound();
      return;
    }
    renderAnswerState(true);
    renderQuizProgress(current);
  } catch (error) {
    if (round !== current) return;
    if (error.status === 401) {
      rememberPlayer(null);
      clearCurrentRound("Your player key wasn’t recognized. Use an existing key or enter a new player name.");
    } else if (error.status === 404) {
      clearCurrentRound("This quiz session is no longer available. Start a new round.");
    } else {
      choices.disabled = nextButton.disabled = false;
      nextLabel.textContent = "Check answer again";
      byId("quiz-error").textContent = error.message;
    }
  } finally {
    checking = false;
    exitButton.disabled = false;
    if (round === current && !round.result) renderClearAnswer(current);
    if (round === current && !round.result) renderExam(current);
    if (round === current && current.feedback) nextButton.focus();
  }
}

function goToQuestion(index) {
  if (index === round.index || index < 0 || index >= round.questions.length) return;
  const dealtIndex = round.index;
  if (round.answers[dealtIndex] === null && !round.skipped?.includes(dealtIndex)) {
    (round.skipped ??= []).push(dealtIndex);
  }
  round.index = index;
  round.feedback = round.checkedAnswers?.[index];
  saveRound(round);
  showQuestion(true, { dealtIndex });
}

bindProgressNavigation(index => {
  if (!round || round.result || round.sent || checking || submitting || exiting || byId("question-screen").hidden) return;
  goToQuestion(index);
});

function advanceRound() {
  const next = nextPending();
  if (next >= 0) return goToQuestion(next);
  if (round.answers[round.index] === null) return;
  if (!round.retry) return submitAnswers();
  round.result = scoreRetry(round);
  round.finishedAt = Date.now();
  saveRound(round);
  return showResult();
}

nextButton.addEventListener("click", () => {
  if (submitting || checking || exiting || !round || round.result) return;
  if (mode === "exam") {
    if (round.instantFeedback && !round.sent && !round.feedback && round.answers[round.index] !== null) {
      return checkCurrentAnswer();
    }
    return examNext();
  }
  if (round.answers[round.index] === null) return advanceRound();
  if (round.retry && !round.feedback) {
    round.feedback = checkRetryAnswer(round);
    (round.checkedAnswers ??= {})[round.index] = round.feedback;
    saveRound(round);
    renderAnswerState(true);
    renderQuizProgress(round);
    nextButton.focus();
    return;
  }
  if (round.instantFeedback && !round.dailyDate && !round.sent && !round.feedback) {
    checkCurrentAnswer();
    return;
  }
  advanceRound();
});

exitButton.addEventListener("click", () => {
  if (!round || submitting || checking || exiting) return;
  exitDialog.returnValue = "";
  const savable = mode === "practice" && !round.sent;
  byId("save-exit").hidden = !savable;
  byId("exit-description").textContent = savable
    ? "Save to continue on any device with your player key. Discard permanently deletes this attempt."
    : "This attempt and its answers will be deleted.";
  exitDialog.showModal();
});

exitDialog.addEventListener("close", async () => {
  const saving = exitDialog.returnValue === "save" && mode === "practice";
  if ((!saving && exitDialog.returnValue !== "exit") || !round || submitting || checking || exiting) return;
  const nextWasDisabled = nextButton.disabled;
  const choicesWereDisabled = choices.disabled;
  exiting = exitButton.disabled = nextButton.disabled = choices.disabled = true;
  try {
    if (saving) {
      await saveProgress(round);
      exiting = exitButton.disabled = false;
      clearCurrentRound();
      return;
    }
    if (!round.retry) {
      await requestJson(`/api/quiz/${encodeURIComponent(round.sessionToken)}`, {
        apiKey: currentPlayer().apiKey, method: "DELETE",
      }).catch(error => {
        if (error.status !== 404) throw error;
      });
    }
    saveRound(null, mode);
    location.replace("/");
  } catch (error) {
    exiting = exitButton.disabled = false;
    nextButton.disabled = nextWasDisabled;
    choices.disabled = choicesWereDisabled;
    byId("quiz-error").textContent = error.message;
    exitButton.focus();
  }
});

retryButton.addEventListener("click", async () => {
  const screen = byId("results-screen");
  if (screen.inert || screen.hidden || !round || !hasRetryMisses(round)) return;
  screen.inert = true;
  let card;
  try {
    card = await gatherMisses(byId("result-strip-items"), retryButton);
  } finally {
    screen.inert = false;
  }
  const retry = createRetryRound(round, mode);
  retry.retry.sourceToken = round.retry?.sourceToken ?? round.sessionToken;
  retry.startedAt = Date.now();
  retry.settings = round.settings;
  round = retry;
  mode = "retry";
  applyMode(mode);
  saveRound(round);
  showQuestion(true, { card });
});

byId("share-daily").addEventListener("click", () => copyDailyResult(round));
reviewRefresh.addEventListener("click", () => refreshSavedReview(true));
byId("play-again").addEventListener("click", () => {
  if (round?.retry) {
    saveRound(null, "retry");
    openMode(round.retry.sourceMode);
    return;
  }
  if (mode === "atlas") {
    const star = round.questions[0];
    saveRound(null, mode);
    location.href = "/profile/#atlas/" + star.category + "/" + star.id;
    return;
  }
  if (mode === "daily" && !nextDailyAvailable) {
    openMode("practice", true, true);
    return;
  }
  if (["exam", "archive", "review", "bookmarks"].includes(mode)) {
    const finished = round;
    clearCurrentRound();
    if (finished.mode === "exam") openExam(finished.examConfig);
    else if (finished.mode === "review") openReview();
    else if (finished.mode === "bookmarks") openBookmarks();
    else openCollection(finished.archiveDate);
    return;
  }
  clearCurrentRound();
});

function openMode(selected, moveFocus = true, freshAfterResult = false) {
  finishDeckShuffle();
  mode = selected;
  applyMode(mode);
  round = restoreRound(mode);
  if (!round && (mode === "retry" || specialModes[mode])) {
    openMode("practice", moveFocus);
    return;
  }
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

function enterRound(started) {
  cancelSkyTransition();
  mode = started.mode;
  applyMode(mode);
  round = started;
  saveRound(round);
  showQuestion(true, { card: captureFrontCard() });
}

function startStudy(quiz) {
  const started = newRound(currentPlayer().username, quiz);
  started.startedAt = Date.now();
  for (const field of ["deadline", "title", "passMark", "examConfig", "instantFeedback", "archiveDate"]) {
    if (quiz[field] !== undefined) started[field] = quiz[field];
  }
  enterRound(started);
}

const { openReview, openNotebook, openFlashcards } = bindStudy({ start: startStudy, resume: enterRound, daily: () => {
  openMode("daily");
  if (!round) byId("start-form").requestSubmit();
} });
bindExam({ getRound: () => round, ensurePlayer, start: startStudy, submit: submitAnswers, goTo: goToQuestion });
byId("play-mode").addEventListener("change", event => transitionSky(() => openMode(event.target.value)));
bindPlayControls(() => round);
const openBookmarks = bindQuestionTools({ getRound: () => round, ensurePlayer, start: startStudy });
bindPlayerSetup((player, quiz, instantFeedback, settings) => {
  cancelSkyTransition();
  round = newRound(player.username, quiz);
  round.settings = settings;
  if (!round.result) round.startedAt = Date.now();
  if (instantFeedback) round.instantFeedback = true;
  saveRound(round);
  if (round.result) {
    showResult();
  } else {
    if (round.dailyDate) renderDailySky(round.dailyDate);
    else captureStartingRank(round, player.apiKey);
    showQuestion(true, { card: captureFrontCard() });
  }
});
const tools = new Map([
  ["build-exam", openExam],
  ["smart-review", openReview],
  ["open-bookmarks", openBookmarks],
  ["open-notebook", openNotebook],
  ["open-flashcards", openFlashcards],
  ["open-collection", openCollection],
  ["play-preferences", () => byId("play-preferences").click()],
  ["appearance", () => {
    byId("play-preferences").click();
    byId("appearance").querySelector("input:checked")?.focus();
  }],
  ["friend", () => byId("friend-start").showModal()],
]);
document.addEventListener("play-tool", event => tools.get(event.detail)?.());
const initialUrl = new URL(location.href);
const requested = initialUrl.searchParams.get("tool");
const tool = initialUrl.searchParams.has("review") ? "smart-review"
  : initialUrl.searchParams.has("collection") ? "open-collection"
  : requested === "practice" || tools.has(requested) ? requested : null;
if (tool || initialUrl.searchParams.has("category") || byId("exam-builder")?.open) {
  initialUrl.searchParams.delete("tool");
  initialUrl.searchParams.delete("review");
  initialUrl.searchParams.delete("collection");
  history.replaceState(null, "", initialUrl);
  if (tool === "practice" || (tool === "friend" && restoreRound("practice"))) {
    openMode("practice", false, tool === "practice");
    if (tool === "friend" && round?.result) {
      byId("friend-challenge").scrollIntoView({ block: "center" });
      byId("friend-challenge").querySelector("button")?.focus();
    }
  } else {
    mode = "practice";
    applyMode(mode);
    welcome("", false);
    tools.get(tool)?.();
  }
} else openMode(mode, false);
if (round) refreshBookmarks();
