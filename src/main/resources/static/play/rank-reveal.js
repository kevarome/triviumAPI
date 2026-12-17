import { motionLevel } from "./motion-preference.js";

const byId = id => document.getElementById(id);
const panel = byId("rank-line");
const number = byId("rank-current");
const integer = new Intl.NumberFormat();

function asRank(placement) {
  return Number.isSafeInteger(placement?.rank) && placement.rank > 0
    ? placement.rank : null;
}

function rankNumber(rank) {
  return "#" + integer.format(rank);
}

function movement(previous, current) {
  if (previous === null) return { label: "First ranking", tone: "debut" };
  const before = asRank(previous);
  if (before === null) return { label: "", tone: "neutral" };
  const distance = before - current;
  if (distance === 0) return { label: "Rank held", tone: "neutral" };
  const count = Math.abs(distance);
  return {
    label: `${distance > 0 ? "Up" : "Down"} ${integer.format(count)} ${count === 1 ? "place" : "places"}`,
    tone: distance > 0 ? "up" : "down",
  };
}

function renderRank(before, current, animate) {
  const previous = before === null ? "" : integer.format(before);
  const target = integer.format(current);
  number.replaceChildren("#");
  let changed = 0;
  // Count from the units column so crossing a power of ten keeps the wheels aligned.
  const oldDigits = Array.from(previous).filter(character => /\p{Nd}/u.test(character));
  const cells = [];
  for (const character of Array.from(target).reverse()) {
    if (!/\p{Nd}/u.test(character)) {
      cells.push(character);
      continue;
    }
    const digit = document.createElement("span");
    digit.className = "rank-digit";
    digit.textContent = character;
    const prior = oldDigits.pop();
    if (animate && motionLevel() === "full" && prior !== character) {
      digit.dataset.before = prior ?? "";
      digit.style.setProperty("--roll-delay", `${changed++ * 36}ms`);
    }
    cells.push(digit);
  }
  number.append(...cells.reverse());
}

export function resetRankReveal() {
  byId("rank-summary").textContent = "";
  panel.hidden = true;
}

export function showRankReveal(kind, previous, placement, animate = true) {
  const current = asRank(placement);
  byId("rank-display").hidden = current === null;
  byId("rank-error").hidden = current !== null;
  panel.hidden = false;

  if (current === null) {
    byId("rank-summary").textContent = byId("rank-error").textContent;
    return;
  }

  const count = integer.format(placement.rankedPlayers);
  const before = asRank(previous);
  const change = movement(previous, current);
  panel.dataset.movement = change.tone;
  byId("rank-kind").textContent = `${kind} rank`;
  byId("rank-start").hidden = before === null;
  byId("rank-start-value").textContent = before === null ? "" : rankNumber(before);
  byId("rank-delta").textContent = change.label;
  byId("rank-delta").hidden = !change.label;
  renderRank(before, current, animate);
  byId("rank-population").textContent = `of ${count}`;
  const from = before === null ? "" : ` Started the round at ${rankNumber(before)}.`;
  const delta = change.label ? ` ${change.label}.` : "";
  byId("rank-summary").textContent = `${kind} rank ${rankNumber(current)} of ${count}.${from}${delta}`;
}
