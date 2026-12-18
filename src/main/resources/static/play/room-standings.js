import { motionLevel, onMotionChange, subtleFade } from "./motion-preference.js";

const list = document.getElementById("standings");
const podium = document.getElementById("podium");
const rows = new Map();
const flights = new Set();

function stopFlights() {
  for (const animation of flights) animation.cancel();
  flights.clear();
}
onMotionChange(stopFlights);

function part(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function createRow(name) {
  const item = document.createElement("li");
  const place = part("strong");
  const identity = part("div");
  const label = part("bdi", name);
  const badge = part("small");
  const vote = part("span");
  const points = part("b");
  label.title = name;
  identity.append(label, badge);
  item.append(place, identity, vote, points);
  const row = { item, place, badge, vote, points };
  rows.set(name, row);
  return row;
}

export function renderStandings(state, me) {
  const { players, phase, host, question, correct } = state;
  const lobby = phase === "LOBBY";
  const reveal = phase === "REVEAL";
  const final = phase === "FINISHED";
  document.getElementById("board-title").textContent = lobby ? "Players" : final ? "Standings" : "Live leaderboard";
  document.getElementById("headcount").textContent = players.length;
  const summary = document.getElementById("my-rank");
  summary.hidden = lobby || players.length <= 6;
  if (!summary.hidden) {
    const player = players.find(p => p.name === me);
    summary.textContent = "Your rank · #" + player.rank + " of " + players.length + " · " + player.points + " correct";
  }
  document.getElementById("board-guide").textContent = lobby ? "The host starts when everyone is here."
    : reveal ? "Letters show each player’s choices. A dash means no answer."
    : final ? "Equal scores share a rank." : "Choices stay private until the reveal.";

  stopFlights();
  // Measure all positions before changing the DOM. Keep the same row for
  // each player so it can travel from its old place to its new one.
  const before = new Map();
  const names = new Set(players.map(p => p.name));
  for (const [name, row] of rows) {
    if (names.has(name)) before.set(name, row.item.offsetTop);
    else {
      row.item.remove();
      rows.delete(name);
    }
  }
  for (const [index, player] of players.entries()) {
    const row = rows.get(player.name) ?? createRow(player.name);
    const mine = me === player.name;
    row.item.toggleAttribute("data-you", mine);
    row.place.textContent = lobby ? Array.from(player.name)[0].toUpperCase() : player.rank;
    row.badge.textContent = [mine && "You", player.name === host && "Host"].filter(Boolean).join(" · ");
    row.points.textContent = lobby ? "" : String(player.points);
    row.points.title = player.points + " correct";
    row.vote.hidden = !reveal;
    if (reveal) {
      const selected = player.choices;
      const right = selected.length === correct.length && selected.every(id => correct.includes(id));
      const letters = question.choices.flatMap((c, i) => selected.includes(c.id) ? String.fromCharCode(65 + i) : []);
      row.vote.textContent = letters.length ? (right ? "✓ " : "× ") + letters.join(" ") : "—";
      row.vote.dataset.outcome = right ? "right" : "missed";
      row.vote.setAttribute("aria-label", letters.length
        ? (right ? "Correct, " : "Incorrect, ") + letters.join(", ") : "No answer");
    }
    if (list.children[index] !== row.item) list.insertBefore(row.item, list.children[index] ?? null);
  }

  if (!reveal) return;
  if (motionLevel() === "subtle") return subtleFade(list);
  if (motionLevel() !== "full") return;
  for (const [name, top] of before) {
    const { item } = rows.get(name);
    const offset = top - item.offsetTop;
    if (!offset) continue;
    const animation = item.animate([
      { transform: "translateY(" + offset + "px)", zIndex: offset > 0 ? 2 : 0 },
      { transform: "translateY(0)", zIndex: offset > 0 ? 2 : 0 },
    ], { duration: 650, easing: "cubic-bezier(.22,.85,.24,1)" });
    flights.add(animation);
    animation.onfinish = () => flights.delete(animation);
  }
}

export function showPodium({ players, total }, me) {
  podium.replaceChildren();
  const top = players.slice(0, 3);
  for (const player of top) {
    const step = document.createElement("div");
    step.dataset.place = player.rank;
    const medal = part("strong", player.rank);
    medal.setAttribute("aria-label", "Rank " + player.rank);
    const label = part("bdi", player.name);
    label.title = player.name;
    step.append(label, part("span", player.points + " / " + total), medal);
    podium.append(step);
  }
  const mine = players.find(p => p.name === me);
  const winners = players.filter(p => p.rank === 1).length;
  document.getElementById("result-line").textContent = (winners > 1 ? winners + " players tied for first. " : "")
    + "You placed #" + mine.rank + " of " + players.length + " with " + mine.points + " of " + total + " correct.";
  subtleFade(podium);
}
