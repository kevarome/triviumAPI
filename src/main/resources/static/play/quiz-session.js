const playerKey = "trivium.player.v1";
const roundKey = "trivium.round.v1";
const dailyRoundKey = "trivium.daily-round.v1";
const retryRoundKey = "trivium.retry-round.v1";
const roundKeys = { practice: roundKey, daily: dailyRoundKey, retry: retryRoundKey };
for (const mode of ["review", "archive", "exam", "challenge", "bookmarks", "atlas"]) roundKeys[mode] = `trivium.${mode}-round.v1`;

// A player survives browser restarts. Each tab owns its own unfinished round.
function readSaved(area, key) {
  try {
    return JSON.parse(window[area].getItem(key));
  } catch {
    return null;
  }
}

function save(area, key, value) {
  try {
    if (value === null) {
      window[area].removeItem(key);
    } else {
      window[area].setItem(key, JSON.stringify(value));
    }
  } catch {
    // Browser storage can be disabled. The current page still holds the live game.
  }
}

const savedPlayer = readSaved("localStorage", playerKey);
let player = typeof savedPlayer?.username === "string" && typeof savedPlayer.apiKey === "string"
  ? savedPlayer : null;

export function currentPlayer() {
  return player;
}

export function rememberPlayer(identity) {
  player = identity;
  save("localStorage", playerKey, identity);
}

export function saveRound(round, mode = round?.retry ? "retry" : round?.dailyDate ? "daily"
  : round?.challengeCode ? "challenge" : round?.mode || "practice") {
  save("sessionStorage", roundKeys[mode], round);
}

function validQuestion(question) {
  return Number.isSafeInteger(question?.id) && typeof question.text === "string"
    && (question.multiple === undefined || typeof question.multiple === "boolean")
    && Array.isArray(question.choices) && question.choices.length > 0
    && question.choices.every(choice => Number.isSafeInteger(choice?.id) && typeof choice.text === "string");
}

function validResult(result, total) {
  return result?.total === total && Number.isInteger(result.score)
    && result.score >= 0 && result.score <= total;
}

export function restoreRound(mode = "practice") {
  const daily = mode === "daily";
  const round = readSaved("sessionStorage", roundKeys[mode]);
  if (!player || round?.username !== player.username || typeof round.sessionToken !== "string") return null;
  if (daily && (!/^\d{4}-\d{2}-\d{2}$/.test(round.dailyDate) || !Number.isFinite(Date.parse(round.closesAt)))) return null;

  const { questions, answers, index, result } = round;
  if (!Array.isArray(questions) || !questions.length) return null;
  if (!questions.every(validQuestion)) return null;
  if (mode === "retry" && (round.retry?.sourceMode === "retry" || !Object.hasOwn(roundKeys, round.retry?.sourceMode)
      || !Array.isArray(round.retry.key) || round.retry.key.length !== questions.length)) return null;
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) return null;
  if (!Array.isArray(answers) || answers.length !== questions.length) return null;
  const validAnswers = answers.every((answer, n) => {
    if (answer === null) return true;
    const question = questions[n];
    const belongsToQuestion = id => question.choices.some(choice => choice.id === id);
    if (!question.multiple) return belongsToQuestion(answer);
    return Array.isArray(answer) && answer.length > 0
      && new Set(answer).size === answer.length && answer.every(belongsToQuestion);
  });
  if (!validAnswers) return null;
  if (mode !== "exam" && round.sent && answers.includes(null)) return null;
  // A completed daily round can be recovered from the API on another device without local selections.
  if (result !== null && (!validResult(result, questions.length)
      || (!daily && mode !== "exam" && answers.includes(null)))) return null;
  round.mode = mode;
  // Before free navigation, checked practice and retry answers only kept
  // feedback for the current page. Earlier answers are still committed.
  if (!round.checkedAnswers && (round.instantFeedback || round.retry) && mode !== "exam") {
    round.checkedAnswers = {};
    for (let i = 0; i < index; i++) {
      if (answers[i] !== null) round.checkedAnswers[i] = { locked: true };
    }
  }
  if (round.feedback) (round.checkedAnswers ??= {})[index] = round.feedback;
  round.feedback = round.checkedAnswers?.[index];
  return round;
}

export function recordFeedback(round, index, review) {
  const multiple = round.questions[index].multiple;
  round.answers[index] = multiple ? review.selectedChoices.map(choice => choice.id) : review.selectedChoiceId;
  (round.checkedAnswers ??= {})[index] = {
    correct: review.correct,
    correctIds: multiple ? review.correctChoices.map(choice => choice.id) : [review.correctChoiceId],
    explanation: ["review", "bookmarks"].includes(round.mode) ? review.explanation : undefined,
  };
  if (index === round.index) round.feedback = round.checkedAnswers[index];
}

export function newRound(username, quiz) {
  const round = {
    username,
    mode: quiz.mode ?? (quiz.date ? "daily" : "practice"),
    sessionToken: quiz.sessionToken,
    questions: quiz.questions,
    answers: Array(quiz.questions.length).fill(null),
    checkedAnswers: {},
    index: 0,
    result: quiz.result ?? null,
  };
  if (quiz.date) {
    round.dailyDate = quiz.date;
    round.closesAt = quiz.closesAt;
  }
  return round;
}

export async function requestJson(path, { apiKey, body, method = body ? "POST" : "GET" } = {}) {
  const headers = { Accept: "application/json" };
  if (apiKey) headers["X-API-KEY"] = apiKey;
  if (body) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error("Couldn’t reach the quiz server. Check your connection and try again.");
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    const error = new Error(problem.detail || "The quiz server couldn’t complete that request.");
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}
