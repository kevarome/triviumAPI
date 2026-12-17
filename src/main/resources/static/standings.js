import { replaceStandingsRows } from "./standings-motion.js";
import { configureCategories, playerCell, renderPodium } from "./podium.js";

const select = (selector) => document.querySelector(selector);
const rows = select("#rows");
const state = select("#board-state");
const status = select("#status");
const refresh = select("#refresh");
const formatter = new Intl.NumberFormat();
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const params = new URLSearchParams(location.search);
const category = params.get("category") || "";
const weekly = !category && params.get("period") === "weekly";
const filter = category ? "?" + new URLSearchParams({ category }) : weekly ? "?period=weekly" : "";

if (category) {
  select(".eyebrow").textContent = "Category rankings";
  select(".intro").textContent = "Earn one point for each correct practice answer in this category.";
  select("table").setAttribute("aria-label", "Category standings");
} else {
  select(weekly ? "#weekly" : "#all-time").setAttribute("aria-current", "page");
  if (weekly) {
    select(".eyebrow").textContent = "Weekly rankings";
    select(".intro").textContent = "Practice points earned since Monday at midnight UTC.";
    select("table").setAttribute("aria-label", "Weekly standings");
  }
}
configureCategories(category);

let hasLoaded = false;
let loading = false;

function showState(title, description, canPlay = false) {
  state.hidden = false;
  select("#state-title").textContent = title;
  select("#state-description").textContent = description;
  select("#play-link").hidden = !canPlay;
}

function createRow(entry) {
  const row = select("#entry-template").content.firstElementChild.cloneNode(true);
  const accuracyPercent = entry.questionsAnswered
    ? Math.round(100 * entry.correctAnswers / entry.questionsAnswered)
    : 0;
  const accuracy = entry.questionsAnswered ? `${accuracyPercent}%` : "—";

  row.dataset.player = entry.username;
  row.dataset.rank = entry.rank;
  row.dataset.score = entry.correctAnswers;
  row.querySelector(".rank-label").textContent = String(entry.rank).padStart(2, "0");
  const person = playerCell(entry.username);
  const details = document.createElement("small");
  details.className = "mobile-stats";
  person.querySelector(".identity").append(details);
  row.querySelector("th").append(person);
  row.querySelector(".quizzes").textContent = formatter.format(entry.quizzesPlayed);
  row.querySelector(".accuracy").textContent = accuracy;
  row.querySelector(".accuracy-meter i").style.width = `${accuracyPercent}%`;
  details.textContent =
    `${formatter.format(entry.quizzesPlayed)} ${entry.quizzesPlayed === 1 ? "quiz" : "quizzes"} · ${accuracy} accuracy`;
  row.querySelector(".points").textContent = formatter.format(entry.correctAnswers);
  return row;
}

function renderBoard(board) {
  const { entries, rankedPlayers } = board;
  select("#player-count").textContent = formatter.format(rankedPlayers);
  select("#leading-score").textContent = entries.length ? formatter.format(entries[0].correctAnswers) : "—";
  replaceStandingsRows(rows, entries.map(createRow));
  renderPodium(board, rows.rows, "/api/leaderboard/me" + filter);
  if (entries.length) {
    state.hidden = true;
  } else {
    showState("The first spot is open", "Complete a quiz to put your name on the board.", true);
  }
}

async function loadStandings() {
  if (loading) return;
  loading = true;
  refresh.setAttribute("aria-disabled", "true");
  rows.setAttribute("aria-busy", "true");
  status.parentElement.dataset.state = "loading";
  status.textContent = hasLoaded ? "Refreshing rankings…" : "Loading rankings…";
  try {
    const response = await fetch("/api/leaderboard" + filter, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Leaderboard returned HTTP ${response.status}`);
    renderBoard(await response.json());
    hasLoaded = true;
    status.parentElement.dataset.state = "ready";
    status.textContent = `Updated ${timeFormat.format(new Date())}`;
  } catch {
    if (!hasLoaded) {
      showState("Standings unavailable", "Use Refresh to try loading the leaderboard again.");
    }
    status.parentElement.dataset.state = "error";
    status.textContent = hasLoaded ? "Refresh failed. Showing the last update." : "Couldn’t load rankings";
  } finally {
    loading = false;
    refresh.removeAttribute("aria-disabled");
    rows.removeAttribute("aria-busy");
  }
}

refresh.addEventListener("click", loadStandings);
loadStandings();
