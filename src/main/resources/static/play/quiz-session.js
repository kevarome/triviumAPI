const playerKey = "trivium.player.v1";
const roundKey = "trivium.round.v1";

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

export function saveRound(round) {
  save("sessionStorage", roundKey, round);
}

function validQuestion(question) {
  return Number.isSafeInteger(question?.id) && typeof question.text === "string"
    && Array.isArray(question.choices) && question.choices.length > 0
    && question.choices.every(choice => Number.isSafeInteger(choice?.id) && typeof choice.text === "string");
}

function validResult(result, total) {
  return result?.total === total && Number.isInteger(result.score)
    && result.score >= 0 && result.score <= total;
}

export function restoreRound() {
  const round = readSaved("sessionStorage", roundKey);
  if (!player || round?.username !== player.username || typeof round.sessionToken !== "string") return null;

  const { questions, answers, index, result } = round;
  if (!Array.isArray(questions) || !questions.length || questions.length > 100) return null;
  if (!questions.every(validQuestion)) return null;
  if (!Number.isInteger(index) || index < 0 || index >= questions.length) return null;
  if (!Array.isArray(answers) || answers.length !== questions.length) return null;
  const validAnswers = answers.every((id, n) => {
    if (id === null) return n >= index;
    return questions[n].choices.some(choice => choice.id === id);
  });
  if (!validAnswers) return null;
  if (round.sent && (index !== questions.length - 1 || answers.includes(null))) return null;
  if (result !== null && (!validResult(result, questions.length) || answers.includes(null))) return null;
  return round;
}

export function newRound(username, quiz) {
  return {
    username,
    sessionToken: quiz.sessionToken,
    questions: quiz.questions,
    answers: Array(quiz.questions.length).fill(null),
    index: 0,
    result: null,
  };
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
