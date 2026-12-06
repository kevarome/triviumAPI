const playerKey = "trivium.player.v1";
const roundKey = "trivium.round.v1";
const dailyRoundKey = "trivium.daily-round.v1";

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

export function saveRound(round, mode = round?.dailyDate ? "daily" : "practice") {
  save("sessionStorage", mode === "daily" ? dailyRoundKey : roundKey, round);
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
  const round = readSaved("sessionStorage", daily ? dailyRoundKey : roundKey);
  if (!player || round?.username !== player.username || typeof round.sessionToken !== "string") return null;
  if (daily && (!/^\d{4}-\d{2}-\d{2}$/.test(round.dailyDate) || !Number.isFinite(Date.parse(round.closesAt)))) return null;

  const { questions, answers, index, result } = round;
  if (!Array.isArray(questions) || !questions.length || questions.length > 100) return null;
  if (!questions.every(validQuestion)) return null;
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) return null;
  if (!Array.isArray(answers) || answers.length !== questions.length) return null;
  const validAnswers = answers.every((answer, n) => {
    if (answer === null) return n >= index;
    const question = questions[n];
    const belongsToQuestion = id => question.choices.some(choice => choice.id === id);
    if (!question.multiple) return belongsToQuestion(answer);
    return Array.isArray(answer) && answer.length > 0
      && new Set(answer).size === answer.length && answer.every(belongsToQuestion);
  });
  if (!validAnswers) return null;
  if (round.sent && (index !== questions.length - 1 || answers.includes(null))) return null;
  // A completed daily round can be recovered from the API on another device without local selections.
  if (result !== null && (!validResult(result, questions.length) || (!daily && answers.includes(null)))) return null;
  return round;
}

export function newRound(username, quiz) {
  const round = {
    username,
    sessionToken: quiz.sessionToken,
    questions: quiz.questions,
    answers: Array(quiz.questions.length).fill(null),
    index: 0,
    result: quiz.result ?? null,
  };
  if (quiz.date) {
    round.dailyDate = quiz.date;
    round.closesAt = quiz.closesAt;
  }
  return round;
}

export async function requestJson(path, { apiKey, body } = {}) {
  const headers = { Accept: "application/json" };
  if (apiKey) headers["X-API-KEY"] = apiKey;
  if (body) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(path, {
      method: body ? "POST" : "GET",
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
  return response.json();
}
