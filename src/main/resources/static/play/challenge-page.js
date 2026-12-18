import { challengeScore, challengeUrl } from "./challenge.js";
import { renderQuestionContent } from "./question-content.js?v=focus";
import { currentPlayer, newRound, rememberPlayer, requestJson, restoreRound, saveRound } from "./quiz-session.js?v=round-controls";

const byId = id => document.getElementById(id);
const code = new URLSearchParams(location.search).get("code");
const endpoint = "/api/challenges/" + encodeURIComponent(code);
const error = byId("duel-error");
const copyStatus = byId("copy-status");
const controls = byId("duel-controls");
const message = byId("duel-message");
const replay = byId("duel-replay");
const autoplay = byId("duel-autoplay");
const timeline = byId("duel-timeline");
let refreshTimer;
let playTimer;
let info;
let position = 0;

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
  replay.hidden = controls.hidden = byId("duel-scores").hidden = !comparison;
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
    message.textContent = split ? "Only one of you got " + split + (split === 1 ? " question" : " questions") + " right. Replay the round below."
      : "You matched on every question. Replay the round below.";
    byId("duel-scores").replaceChildren(challengeScore(you, total), challengeScore(friend, total));
    byId("duel-again").textContent = data.nextCode ? "Open rematch" : "Rematch";
    if (restoreRound("challenge")?.challengeCode !== code) {
      byId("duel-back").href = "/play/index.html";
      byId("duel-back").textContent = "Back to play";
    }
    buildReplay(cards);
  }
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  if (!document.hidden) refreshTimer = setTimeout(load, 7000);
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

function buildReplay(cards) {
  timeline.replaceChildren(...cards.map((card, index) => {
    const button = document.createElement("button");
    const status = pick => pick.correct ? "correct" : "missed";
    button.setAttribute("aria-label", "Question " + (index + 1) + ", you " + status(card.you) + ", friend " + status(card.friend));
    for (const pick of [card.you, card.friend]) {
      const mark = document.createElement("span");
      mark.className = status(pick);
      mark.textContent = pick.correct ? "✓" : "×";
      button.append(mark);
    }
    button.addEventListener("click", () => selectCard(index));
    return button;
  }));
  autoplay.hidden = cards.length === 1;
  selectCard(0);
}

function choices(texts) {
  const group = document.createElement("div");
  for (const text of texts) {
    const item = document.createElement("p");
    renderQuestionContent(item, text);
    group.append(item);
  }
  return group;
}

function answerCard(name, pick) {
  const card = document.createElement("div");
  card.className = "duel-pick " + (pick.correct ? "correct" : "missed");
  const label = document.createElement("strong");
  label.textContent = name + (pick.correct ? " · ✓ Correct" : " · × Missed");
  card.append(label, choices(pick.selections));
  return card;
}

function selectCard(index, play = false) {
  clearTimeout(playTimer);
  const { cards, friend } = info.comparison;
  const card = cards[index];
  timeline.children[position]?.removeAttribute("aria-current");
  position = index;
  const marker = timeline.children[position];
  marker.setAttribute("aria-current", "step");
  timeline.scrollLeft = marker.offsetLeft - (timeline.clientWidth - marker.offsetWidth) / 2;
  byId("duel-position").textContent = "Question " + (index + 1) + " of " + cards.length;
  byId("duel-prev").disabled = index === 0;
  byId("duel-next").disabled = index + 1 === cards.length;
  const prompt = document.createElement("h3");
  renderQuestionContent(prompt, card.question);
  const pair = document.createElement("div");
  pair.className = "duel-pair";
  pair.append(answerCard("You", card.you), answerCard(friend.name, card.friend));
  const correct = document.createElement("div");
  if (!card.you.correct && !card.friend.correct) {
    correct.className = "duel-solution";
    correct.append("Correct answer", choices(card.correct));
  }
  byId("duel-round").replaceChildren(prompt, pair, correct);
  playTimer = play && index + 1 < cards.length ? setTimeout(() => selectCard(index + 1, true), 3500) : null;
  autoplay.textContent = playTimer ? "Pause replay" : "Play replay";
}

byId("duel-prev").addEventListener("click", () => selectCard(position - 1));
byId("duel-next").addEventListener("click", () => selectCard(position + 1));
autoplay.addEventListener("click", () => selectCard(position === info.total - 1 ? 0 : position, !playTimer));
document.addEventListener("visibilitychange", () => {
  if (document.hidden && playTimer) selectCard(position);
  if (info?.state !== "waiting") return;
  if (document.hidden) clearTimeout(refreshTimer);
  else scheduleRefresh();
});
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
if (code) load();
else message.textContent = "Open the full invitation link to see your challenge.";
