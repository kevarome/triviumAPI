import { replaceStandingsRows } from "./standings-motion.js";

const select = (selector) => document.querySelector(selector);
const rows = select("#rows");
const state = select("#board-state");
const status = select("#status");
const refresh = select("#refresh");
const formatter = new Intl.NumberFormat();
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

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
  row.querySelector(".username").textContent = entry.username;
  row.querySelector(".avatar").textContent = Array.from(entry.username)[0]?.toLocaleUpperCase();
  row.querySelector(".quizzes").textContent = formatter.format(entry.quizzesPlayed);
  row.querySelector(".accuracy").textContent = accuracy;
  row.querySelector(".accuracy-meter i").style.width = `${accuracyPercent}%`;
  row.querySelector(".mobile-stats").textContent =
    `${formatter.format(entry.quizzesPlayed)} ${entry.quizzesPlayed === 1 ? "quiz" : "quizzes"} · ${accuracy} accuracy`;
  row.querySelector(".points").textContent = formatter.format(entry.correctAnswers);
  return row;
}

function renderBoard({ entries, rankedPlayers }) {
  select("#player-count").textContent = formatter.format(rankedPlayers);
  select("#leading-score").textContent = entries.length ? formatter.format(entries[0].correctAnswers) : "—";
  replaceStandingsRows(rows, entries.map(createRow));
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
    const response = await fetch("/api/leaderboard", {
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
