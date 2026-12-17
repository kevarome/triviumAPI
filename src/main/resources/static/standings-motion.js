import { motionLevel, subtleFade } from "./play/motion-preference.js";
const settle = "cubic-bezier(.2, .75, .22, 1)";

// Follow the same player across refreshes, including when two players share a rank.
function measureRows(rows) {
  const players = new Map();
  for (const row of rows) {
    players.set(row.dataset.player, {
      top: row.getBoundingClientRect().top,
      score: row.dataset.score,
    });
  }
  return players;
}

export function replaceStandingsRows(tableBody, newRows) {
  if (motionLevel() !== "full" || typeof Element.prototype.animate !== "function") {
    tableBody.replaceChildren(...newRows);
    subtleFade(tableBody);
    return;
  }

  const previousPlayers = measureRows(tableBody.rows);
  tableBody.replaceChildren(...newRows);
  const currentPlayers = measureRows(newRows);

  for (const [index, row] of newRows.entries()) {
    const player = row.dataset.player;
    const previous = previousPlayers.get(player);
    const current = currentPlayers.get(player);
    if (!previous) {
      row.animate([
        { opacity: 0, transform: "translateY(12px)" },
        { opacity: 1, transform: "translateY(0)" },
      ], { duration: 360, delay: Math.min(index, 6) * 32, fill: "backwards", easing: settle });
      continue;
    }

    // Start the row where the player last saw it, then ease it into its new position.
    const distance = previous.top - current.top;
    if (Math.abs(distance) > 1) {
      row.animate([
        { transform: `translateY(${distance}px)` },
        { transform: "translateY(0)" },
      ], { duration: 620, easing: settle });
    }
    if (current.score !== previous.score) {
      row.querySelector(".points").animate([
        { backgroundColor: "rgba(215, 248, 90, .28)" },
        { backgroundColor: "transparent" },
      ], { duration: 850, easing: "ease-out" });
    }
  }
}
