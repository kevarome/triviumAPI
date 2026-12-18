import { currentPlayer, requestJson, restoreRound } from "./quiz-session.js?v=round-controls";
import { cue } from "./play-cues.js";
import { flyBookmark } from "./bookmark-flight.js";

const byId = id => document.getElementById(id);
const deck = byId("bookmarks-dialog");
const list = byId("bookmark-list");
const study = byId("study-bookmarks");
const report = byId("report-dialog");
const form = byId("question-report");
const pending = new Set();
let owner;
let cards = new Map();
let version = 0;
let loading;
let noticeTimer;
let reportTarget;

function announce(message) {
  const output = byId("play-notice");
  clearTimeout(noticeTimer);
  output.textContent = message;
  noticeTimer = setTimeout(() => { output.textContent = ""; }, 2600);
}

function sourceToken(round) {
  return round.retry ? round.retry.sourceToken || restoreRound(round.retry.sourceMode)?.sessionToken : round.sessionToken;
}

function paintButton(group) {
  const id = Number(group.dataset.questionId);
  const button = group.querySelector(".bookmark-question");
  const saved = cards.has(id);
  button.disabled = pending.has(id);
  button.setAttribute("aria-pressed", String(saved));
  button.title = saved ? "Remove bookmark" : "Bookmark question";
  button.setAttribute("aria-label", button.title);
  button.querySelector("span").textContent = saved ? "Saved" : "Bookmark";
}

function refreshButtons(changedId) {
  byId("bookmark-count").textContent = cards.size
    ? cards.size + (cards.size === 1 ? " saved question" : " saved questions") : "";
  const match = changedId === undefined ? "[data-question-id]" : `[data-question-id="${changedId}"]`;
  for (const group of document.querySelectorAll(".question-tools" + match)) paintButton(group);
}

export function attachQuestionTools(group, id) {
  if (!group.querySelector(".bookmark-question")) group.prepend(byId("question-actions").content.cloneNode(true));
  group.classList.add("question-tools");
  group.dataset.questionId = id;
  paintButton(group);
}

async function loadDeck() {
  const player = currentPlayer();
  if (owner !== player) {
    owner = player;
    pending.clear();
    cards.clear();
    refreshButtons();
  }
  const ticket = ++version;
  if (!player) return;
  const items = await requestJson("/api/quiz/bookmarks", { apiKey: player.apiKey });
  if (ticket !== version || player !== currentPlayer()) return;
  cards = new Map(items.map(item => [item.id, item]));
  refreshButtons();
}

export function refreshBookmarks() {
  loading = loadDeck().catch(() => {
    // A player can still save a new card if the initial counter is unavailable.
    if (deck.open) byId("bookmark-error").textContent = "Couldn't load bookmarks. Reopen to try again.";
  });
  return loading;
}

function updateStudyCount() {
  const selected = list.querySelectorAll("input:checked").length;
  study.textContent = selected ? "Study " + selected + (selected === 1 ? " question" : " questions") : "Study bookmarks";
  study.disabled = byId("flash-bookmarks").disabled = selected === 0;
}

function excerpt(text) {
  return text.replace(/ \[\[isa:\d{2}-\d{2}-\d{2}\]\]$/, "").trim();
}

function showLibrary() {
  const fragment = document.createDocumentFragment();
  for (const card of cards.values()) {
    const row = document.createElement("li");
    const label = document.createElement("label");
    const check = document.createElement("input");
    const details = document.createElement("span");
    const category = document.createElement("strong");
    check.type = "checkbox";
    check.value = card.id;
    check.checked = !card.lockedBy;
    check.disabled = !!card.lockedBy;
    category.textContent = card.categoryLabel;
    details.append(category, excerpt(card.text));
    if (card.lockedBy) {
      const lock = document.createElement("small");
      lock.textContent = card.lockedBy === "daily" ? "Available after the Daily closes at 00:00 UTC"
        : "Finish the " + card.lockedBy + " to study this question";
      details.append(lock);
    }
    label.append(check, details);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "text-button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove bookmark for " + excerpt(card.text));
    remove.onclick = async () => {
      remove.disabled = true;
      try {
        await changeBookmark(card.id, null);
        row.remove();
        updateStudyCount();
        if (!cards.size) showLibrary();
      } catch (error) {
        remove.disabled = false;
        byId("bookmark-error").textContent = error.message;
      }
    };
    row.append(label, remove);
    fragment.append(row);
  }
  list.replaceChildren(fragment);
  byId("bookmark-message").textContent = cards.size
    ? "Choose the questions to study. You’ll see feedback after each answer."
    : "Use the bookmark icon on a question or in answer review to save it here.";
  updateStudyCount();
}

async function changeBookmark(id, token, button) {
  const player = currentPlayer();
  if (pending.has(id)) return;
  pending.add(id);
  refreshButtons(id);
  let added = false;
  try {
    await loading;
    const remove = !token || cards.has(id);
    const path = remove ? "/api/quiz/bookmarks/" + id
      : "/api/quiz/" + encodeURIComponent(token) + "/bookmarks/" + id;
    const item = await requestJson(path, { apiKey: player.apiKey, method: remove ? "DELETE" : "PUT" });
    if (player !== currentPlayer()) return;
    version++;
    if (remove) cards.delete(id);
    else cards.set(id, item);
    if (!deck.open) {
      announce(remove ? "Bookmark removed" : "Saved to Bookmarks");
      if (!remove) {
        added = true;
        cue("save");
      }
    }
  } finally {
    pending.delete(id);
    refreshButtons(id);
  }
  // Measure the saved icon after the label changes, and ignore a late
  // response if the same toolbar is already serving the next question.
  if (added && Number(button.closest(".question-tools")?.dataset.questionId) === id) {
    flyBookmark(button);
  }
}

function openReport(round, id) {
  const question = round.questions.find(item => item.id === id);
  if (!question) return;
  reportTarget = { token: sourceToken(round), id };
  byId("report-prompt").textContent = excerpt(question.text);
  byId("report-error").textContent = "";
  form.reset();
  report.showModal();
}

async function submitReport(event) {
  event.preventDefault();
  const target = reportTarget;
  const button = form.querySelector('[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  byId("report-error").textContent = "";
  try {
    const body = { questionId: target.id, reason: form.elements.reason.value, note: byId("report-note").value.trim() };
    await requestJson("/api/quiz/" + encodeURIComponent(target.token) + "/report", {
      apiKey: currentPlayer().apiKey, body,
    });
    if (reportTarget === target) {
      report.close();
      announce("Report sent to the administrator");
    }
  } catch (error) {
    if (reportTarget === target) byId("report-error").textContent = error.message;
  } finally { button.disabled = false; }
}

export function bindQuestionTools({ getRound, ensurePlayer, start }) {
  document.addEventListener("player-ready", refreshBookmarks);
  document.addEventListener("click", event => {
    const button = event.target.closest(".bookmark-question, .report-question");
    if (!button) return;
    const round = getRound();
    const id = Number(button.closest(".question-tools").dataset.questionId);
    if (!round || !sourceToken(round)) return announce("Open the original scorecard to use this action.");
    if (button.classList.contains("report-question")) openReport(round, id);
    else changeBookmark(id, sourceToken(round), button).catch(error => announce(error.message));
  });
  form.onsubmit = submitReport;
  async function openBookmarks() {
    if (!await ensurePlayer()) return;
    deck.showModal();
    deck.scrollTop = 0;
    list.replaceChildren();
    study.disabled = byId("flash-bookmarks").disabled = true;
    byId("bookmark-message").textContent = "Loading bookmarks…";
    byId("bookmark-error").textContent = "";
    await refreshBookmarks();
    if (deck.open) showLibrary();
  }
  list.onchange = updateStudyCount;
  study.onclick = async () => {
    const questionIds = Array.from(list.querySelectorAll("input:checked"), input => Number(input.value));
    if (!questionIds.length) return;
    study.disabled = list.inert = true;
    try {
      const quiz = await requestJson("/api/quiz/bookmarks/start", {
        apiKey: currentPlayer().apiKey, body: { questionIds },
      });
      if (!deck.open) return;
      deck.close();
      start({ ...quiz, mode: "bookmarks", instantFeedback: true });
    } catch (error) {
      byId("bookmark-error").textContent = error.message;
    } finally {
      list.inert = false;
      updateStudyCount();
    }
  };
  return openBookmarks;
}
