import { configureCategories, playerCell, renderPodium } from "/podium.js";
import { replaceStandingsRows } from "/standings-motion.js";

const byId = id => document.getElementById(id);
const rows = byId("daily-rows");
const refresh = byId("refresh");
const status = byId("daily-status");
const requestedDate = new URLSearchParams(window.location.search).get("date");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" });

byId("back-to-today").hidden = !requestedDate;
configureCategories();

function cell(tag, className, content) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

function renderBoard(board) {
  const { date, total, entries, rankedPlayers } = board;
  byId("daily-date").textContent = dateFormat.format(new Date(date + "T00:00:00Z"));
  replaceStandingsRows(rows, entries.map(entry => {
    const row = document.createElement("tr");
    row.dataset.player = entry.username;
    row.dataset.rank = entry.rank;
    row.dataset.score = entry.score;
    const name = document.createElement("th");
    name.append(playerCell(entry.username));
    name.scope = "row";
    const rank = cell("td", "rank", "");
    rank.append(cell("span", "rank-label", String(entry.rank).padStart(2, "0")));
    row.append(rank, name, cell("td", "points", entry.score + "/" + total));
    return row;
  }));
  renderPodium(board, rows.rows, "/api/daily/leaderboard/me?" + new URLSearchParams({ date }));
  byId("daily-empty").hidden = entries.length > 0;
  status.textContent = rankedPlayers === 1 ? "1 ranked player" : rankedPlayers + " ranked players";
  byId("daily-board-status").dataset.state = "ready";
}

async function loadBoard() {
  status.textContent = "Loading rankings…";
  refresh.disabled = true;
  try {
    const query = requestedDate ? "?" + new URLSearchParams({ date: requestedDate }) : "";
    const response = await fetch("/api/daily/leaderboard" + query, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw new Error(problem.detail || "Couldn’t load the daily standings.");
    }
    renderBoard(await response.json());
  } catch (error) {
    status.textContent = error.message;
    byId("daily-board-status").dataset.state = "error";
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener("click", loadBoard);
loadBoard();
