import { currentPlayer, rememberPlayer, requestJson, newRound, saveRound, recordFeedback } from "./quiz-session.js?v=round-controls";
import { renderPlayerSetup } from "./player-setup.js?v=layout";
import { applyAtlasCards } from "../profile/atlas-cards.js";
import { bindCollection } from "./collection.js";
import { bindStudyDecks } from "./flashcards.js";

const byId = id => document.getElementById(id);
const playerDialog = byId("study-player");
const reviewDialog = byId("study-review");
const begin = byId("begin-review");
const resumeList = byId("resume-rounds");
let actions;
let login;

export function ensurePlayer() {
  if (currentPlayer()) return Promise.resolve(currentPlayer());
  if (!login) {
    byId("study-name").value = byId("username").value.trim();
    byId("study-key").value = byId("study-login-error").textContent = "";
    login = new Promise(resolve => {
      playerDialog.addEventListener("close", () => {
        login = null;
        resolve(currentPlayer());
      }, { once: true });
    });
    playerDialog.showModal();
  }
  return login;
}

async function signIn(event) {
  event.preventDefault();
  const username = byId("study-name").value.trim();
  const apiKey = byId("study-key").value.trim();
  const submit = event.submitter;
  submit.disabled = true;
  try {
    if (!username && !apiKey) throw new Error("Enter a name or key.");
    const player = apiKey ? { ...await requestJson("/api/auth/me", { apiKey }), apiKey }
      : await requestJson("/api/auth/register", { body: { username } });
    rememberPlayer(player);
    renderPlayerSetup();
    playerDialog.close();
  } catch (error) {
    byId("study-login-error").textContent = error.status === 401 ? "Check your player key." : error.message;
  } finally {
    submit.disabled = false;
  }
}

export function answersFor(round) {
  return round.questions.map(({ id, multiple }, index) => ({
    questionId: id, [multiple ? "choiceIds" : "choiceId"]: round.answers[index],
  }));
}

export function saveProgress(round) {
  const practice = round.mode === "practice";
  round.revision = (round.revision || 0) + 1;
  saveRound(round);
  return requestJson("/api/quiz/" + encodeURIComponent(round.sessionToken) + "/save", {
    apiKey: currentPlayer().apiKey, method: "PUT",
    body: {
      revision: round.revision, index: round.index, answers: answersFor(round),
      skipped: round.skipped ?? [],
      guesses: round.guesses || [], marked: round.marked || [],
      elapsedMs: Math.max(0, Date.now() - round.startedAt), instantFeedback: !!round.instantFeedback,
      settings: practice ? round.settings : null,
      choiceOrder: practice ? round.questions.map(q => q.choices.map(choice => choice.id)) : null,
    },
  });
}

export function saveSelection(round) {
  // Timed checkpoints already persist the round together with its new revision.
  if (!round.deadline || round.mode !== "exam" || round.sent) return saveRound(round);
  const message = byId("quiz-error");
  const warning = "Couldn't sync your exam. Check your connection before time runs out.";
  const pending = saveProgress(round);
  const revision = round.revision;
  pending.then(() => {
    if (message.textContent === warning && round.revision === revision) message.textContent = "";
  }).catch(error => {
    if (!round.sent && round.revision === revision && error.status !== 410) message.textContent = warning;
  });
}

async function resume(token, player) {
  const quiz = await requestJson("/api/quiz/" + encodeURIComponent(token) + "/resume", { apiKey: player.apiKey });
  if (currentPlayer() !== player) return;
  const { progress, feedback } = quiz;
  const round = newRound(player.username, quiz);
  for (const key of ["index", "guesses", "marked", "skipped", "settings", "instantFeedback", "revision"]) {
    round[key] = progress[key];
  }
  round.startedAt = Date.now() - progress.elapsedMs;
  round.answers = progress.answers.map(answer => answer.choiceIds ?? answer.choiceId ?? null);
  const checked = quiz.checkedAnswers ?? (feedback ? { [round.index]: feedback } : {});
  for (const [index, review] of Object.entries(checked)) recordFeedback(round, Number(index), review);
  actions.resume(round);
}

function savedCard(saved, player) {
  const button = document.createElement("button");
  const count = document.createElement("span");
  count.textContent = saved.answered + " of " + saved.total + " answered →";
  button.type = "button";
  button.append("Continue " + saved.category, count);
  button.style.setProperty("--percent", 100 * saved.answered / saved.total + "%");
  button.onclick = async () => {
    button.disabled = true;
    try {
      await resume(saved.token, player);
    } catch (error) {
      byId("start-error").textContent = error.message;
      if (error.status === 404) button.remove();
    } finally { button.disabled = false; }
  };
  return button;
}

function dueLabel(summary) {
  return summary.due ? summary.due + " due now" : "All caught up";
}

let refreshNumber = 0;
async function refreshStudy() {
  const request = ++refreshNumber;
  const player = currentPlayer();
  applyAtlasCards(player);
  byId("review-count").textContent = "";
  resumeList.replaceChildren();
  resumeList.hidden = true;
  if (!player) return;
  const apiKey = player.apiKey;
  requestJson("/api/quiz/review", { apiKey }).then(summary => {
    if (request !== refreshNumber) return;
    byId("review-count").textContent = dueLabel(summary);
  }).catch(() => {});
  try {
    const saved = await requestJson("/api/quiz/saved", { apiKey });
    if (request !== refreshNumber) return;
    resumeList.hidden = !saved.length;
    resumeList.replaceChildren(...saved.map(item => savedCard(item, player)));
  } catch {
    // An expired player key is also handled at quiz start.
  }
}

async function openReview() {
  const player = await ensurePlayer();
  if (!player) return;
  reviewDialog.showModal();
  const schedule = byId("study-schedule");
  const status = byId("study-due");
  status.textContent = "Checking your deck…";
  schedule.replaceChildren();
  begin.disabled = byId("flash-review").disabled = true;
  try {
    const summary = await requestJson("/api/quiz/review", { apiKey: player.apiKey });
    const next = summary.next ? " · Next review " + new Date(summary.next).toLocaleString(undefined,
      { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
    status.textContent = dueLabel(summary) + next;
    for (const [name, interval] of [["Missed", "Next session"], ["Guessed", "1 day"],
      ["Confident", "3 days"], ["Mastered", "7 days"]]) {
      const cell = document.createElement("div");
      const label = document.createElement("dt");
      const value = document.createElement("dd");
      const detail = document.createElement("small");
      label.textContent = name;
      value.textContent = summary.stages[name.toLowerCase()] || 0;
      detail.textContent = interval;
      value.append(detail);
      cell.append(label, value);
      schedule.append(cell);
    }
    begin.disabled = byId("flash-review").disabled = !summary.due;
    begin.textContent = summary.due ? "Review " + summary.due + (summary.due === 1 ? " card" : " cards") : "No cards due";
  } catch (error) { status.textContent = error.message; }
}

async function startReview() {
  begin.disabled = true;
  try {
    const quiz = await requestJson("/api/quiz/review/start", { method: "POST", apiKey: currentPlayer().apiKey });
    reviewDialog.close();
    actions.start({ ...quiz, mode: "review", instantFeedback: true });
  } catch (error) {
    byId("study-due").textContent = error.message;
    begin.disabled = false;
  }
}

export function bindStudy(callbacks) {
  actions = callbacks;
  for (const close of document.querySelectorAll(".study-dialog [data-close]")) {
    close.onclick = () => close.closest("dialog").close();
  }
  byId("study-login").onsubmit = signIn;
  begin.onclick = startReview;
  bindCollection({ ...actions, ensurePlayer });
  document.addEventListener("player-ready", refreshStudy);
  return { openReview, ...bindStudyDecks(ensurePlayer, refreshStudy) };
}
