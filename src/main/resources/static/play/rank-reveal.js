const byId = id => document.getElementById(id);
const panel = byId("rank-line");
const number = byId("rank-current");
const reel = byId("rank-reel");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const integer = new Intl.NumberFormat();
let roll;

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

function clearRoll() {
  for (const animation of roll?.animations ?? []) animation.cancel();
  roll?.ghost?.remove();
  roll = undefined;
}

reducedMotion.addEventListener("change", clearRoll);

function animateRank(before, after) {
  if (reducedMotion.matches || typeof number.animate !== "function") return;
  const easing = "cubic-bezier(.18,.8,.24,1)";
  const direction = before !== null && after > before ? -1 : 1;
  const noMovement = before === after;
  const animations = [number.animate([
    { transform: noMovement ? "none" : `translateY(${direction * 90}%)`, opacity: .22 },
    { transform: "none", opacity: 1 },
  ], { duration: noMovement ? 280 : 520, easing })];

  let ghost;
  if (before !== null && !noMovement) {
    ghost = document.createElement("span");
    ghost.className = "rank-reel-ghost";
    ghost.textContent = rankNumber(before);
    reel.append(ghost);
    animations.push(ghost.animate([
      { transform: "none", opacity: .85 },
      { transform: `translateY(${direction * -100}%)`, opacity: 0 },
    ], { duration: 480, easing }));
  }

  const activeRoll = { animations, ghost };
  roll = activeRoll;
  Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
    if (roll === activeRoll) clearRoll();
  });
}

export function resetRankReveal() {
  clearRoll();
  byId("rank-summary").textContent = "";
  panel.hidden = true;
}

export function showRankReveal(kind, previous, placement, animate = true) {
  clearRoll();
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
  number.textContent = rankNumber(current);
  byId("rank-population").textContent = `of ${count}`;
  const from = before === null ? "" : ` Started the round at ${rankNumber(before)}.`;
  const delta = change.label ? ` ${change.label}.` : "";
  byId("rank-summary").textContent = `${kind} rank ${rankNumber(current)} of ${count}.${from}${delta}`;
  if (animate) animateRank(before, current);
}
