const byId = id => document.getElementById(id);
const rows = byId("daily-rows");
const refresh = byId("refresh");
const status = byId("daily-status");
const requestedDate = new URLSearchParams(window.location.search).get("date");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" });

byId("back-to-today").hidden = !requestedDate;

function cell(tag, className, content) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

function renderBoard({ date, total, entries, rankedPlayers }) {
  byId("daily-date").textContent = dateFormat.format(new Date(date + "T00:00:00Z"));
  rows.replaceChildren(...entries.map(entry => {
    const row = document.createElement("tr");
    row.dataset.rank = entry.rank;
    const name = cell("th", "", entry.username);
    name.scope = "row";
    row.append(cell("td", "rank", entry.rank), name, cell("td", "points", entry.score + "/" + total));
    return row;
  }));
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
