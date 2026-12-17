import { challengeScore, challengeUrl } from "./challenge.js";
import { currentPlayer, newRound, rememberPlayer, requestJson, restoreRound, saveRound } from "./quiz-session.js?v=round-controls";

const byId = id => document.getElementById(id);
const code = new URLSearchParams(location.search).get("code");
const endpoint = "/api/challenges/" + encodeURIComponent(code);
const error = byId("duel-error");
const copyStatus = byId("copy-status");
const controls = byId("duel-controls");
const message = byId("duel-message");
let refreshTimer;
let info;

function render(data) {
  info = data;
  const { state, opponent, total, category, comparison, rematch } = info;
  const player = currentPlayer();
  const playable = state === "play" || state === "resume";
  const waiting = state === "waiting";
  const claimed = state === "claimed";
  byId("duel-meta").textContent = claimed ? "Private challenge" :
    [rematch ? "Rematch" : "Unranked", category, total + (total === 1 ? " question" : " questions")].join(" · ");
  byId("duel-start").hidden = !playable;
  byId("duel-name").disabled = byId("duel-register").hidden = Boolean(player);
  byId("duel-identity").hidden = Boolean(comparison);
  byId("duel-player").textContent = player ? "Playing as " + player.username : "";
  byId("duel-invite").hidden = !waiting && !(rematch && playable);
  byId("duel-url").value = challengeUrl(code);
  controls.hidden = byId("duel-scores").hidden = !comparison;
  byId("duel-deck").hidden = Boolean(comparison);
  const heading = byId("duel-heading");
  if (claimed) {
    heading.textContent = "Seats taken";
    message.textContent = "This link belongs to two players. Sign in with your player key to reopen your challenge.";
  } else if (waiting) {
    heading.textContent = opponent ? "Round saved" : "Your invite";
    message.textContent = opponent ? "Waiting for " + opponent + " to finish. This page updates automatically."
      : "Send this link to one friend. They’ll play the same questions. Keep this page to see both scores when they finish.";
    scheduleRefresh();
  } else if (playable) {
    heading.textContent = rematch ? "Rematch" : "Head to head";
    message.textContent = rematch ? "The same deck, reshuffled for you and " + opponent + ". Share the link so you can both play."
      : opponent + " challenged you. Play the same questions, then compare your answers and times.";
    byId("accept-challenge").textContent = state === "resume" ? "Resume challenge" : rematch ? "Play rematch" : "Accept challenge";
  } else if (comparison) {
    const { you, friend, cards } = comparison;
    const diff = you.score - friend.score;
    heading.textContent = diff === 0 ? "It’s a tie" : diff > 0 ? "You won" : "You lost";
    const split = cards.filter(card => card.you.correct !== card.friend.correct).length;
    message.textContent = split ? "Only one of you got " + split + (split === 1 ? " question" : " questions") + " right."
      : "You matched on every question.";
    byId("duel-scores").replaceChildren(challengeScore(you, total), challengeScore(friend, total));
    byId("duel-again").textContent = data.nextCode ? "Open rematch" : "Rematch";
    if (restoreRound("challenge")?.challengeCode !== code) {
      byId("duel-back").href = "/play/index.html";
      byId("duel-back").textContent = "Back to play";
    }
  }
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => document.hidden ? scheduleRefresh() : load(), 7000);
}

async function load() {
  clearTimeout(refreshTimer);
  error.textContent = "";
  try {
    const data = await requestJson(endpoint, { apiKey: currentPlayer()?.apiKey });
    if (data.state !== "waiting" || data.opponent !== info?.opponent || info?.state !== "waiting") render(data);
    else scheduleRefresh();
  } catch (problem) {
    if (problem.status === 401 && currentPlayer()) {
      rememberPlayer(null);
      return load();
    }
    if (info?.state === "waiting") scheduleRefresh();
    else message.textContent = "Couldn’t open this challenge.";
    error.textContent = problem.message;
  }
}

byId("duel-sign-in").addEventListener("submit", async event => {
  event.preventDefault();
  const apiKey = byId("duel-key").value.trim();
  if (!apiKey) return;
  try {
    const { username } = await requestJson("/api/auth/me", { apiKey });
    rememberPlayer({ username, apiKey });
    byId("duel-key").value = "";
    byId("duel-sign-in").parentElement.open = false;
    await load();
  } catch (problem) {
    error.textContent = problem.status === 401 ? "That player key wasn’t recognized." : problem.message;
  }
});

byId("duel-start").addEventListener("submit", async event => {
  event.preventDefault();
  const button = byId("accept-challenge");
  if (button.disabled) return;
  button.disabled = true;
  error.textContent = "";
  try {
    if (!currentPlayer()) {
      const username = byId("duel-name").value.trim();
      if (!username) throw new Error("Enter a player name.");
      rememberPlayer(await requestJson("/api/auth/register", { body: { username } }));
      render(info);
    }
    const player = currentPlayer();
    const quiz = await requestJson(endpoint + "/start", { apiKey: player.apiKey, method: "POST" });
    const saved = restoreRound("challenge");
    if (saved?.sessionToken !== quiz.sessionToken) {
      const round = newRound(player.username, quiz);
      round.mode = "challenge";
      round.challengeCode = code;
      round.startedAt = Date.now();
      const category = quiz.questions[0].category;
      round.settings = { count: quiz.questions.length,
        category: quiz.questions.every(question => question.category === category) ? category : null };
      saveRound(round, "challenge");
      if (restoreRound("challenge")?.sessionToken !== quiz.sessionToken) {
        throw new Error("Enable browser storage to open your challenge.");
      }
    }
    location.assign("/play/index.html?mode=challenge");
  } catch (problem) {
    if (problem.status === 409 && currentPlayer()) await load();
    else error.textContent = problem.message;
  } finally {
    button.disabled = false;
  }
});

byId("copy-invite").addEventListener("click", async () => {
  const link = byId("duel-url");
  try {
    await navigator.clipboard.writeText(link.value);
    copyStatus.textContent = "Link copied.";
  } catch {
    link.select();
    copyStatus.textContent = "Copy the selected link.";
  }
});

byId("duel-again").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const next = info.nextCode || (await requestJson(endpoint + "/rematch", {
      apiKey: currentPlayer().apiKey, method: "POST",
    })).code;
    location.assign(challengeUrl(next));
  } catch (problem) {
    error.textContent = problem.message;
  } finally {
    button.disabled = false;
  }
});

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
if (code) load();
else message.textContent = "Open the full invitation link to see your challenge.";
