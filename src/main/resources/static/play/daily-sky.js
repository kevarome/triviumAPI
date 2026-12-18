import { renderConstellation } from "./constellation.js";
import { motionLevel, onMotionChange } from "./motion-preference.js";

const sky = document.querySelector(".daily-sky");
const progress = document.querySelector(".daily-star-progress");
const emblem = document.querySelector(".result-emblem");
const emblemPattern = emblem.querySelector(".daily-emblem-pattern");
const practiceMark = emblem.querySelector("i");
let pulse;
onMotionChange(() => pulse?.cancel());

const rotations = [
  ([x, y]) => [x, y],
  ([x, y]) => [40 - y, x],
  ([x, y]) => [40 - x, 40 - y],
  ([x, y]) => [y, 40 - x],
];

function dailyStrokes(date) {
  // Keep the seed and sequence stable so past scorecards keep their design.
  let seed = Number(date.replaceAll("-", ""));
  function pick(limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  }

  const path = [5, 12, 20, 28, 35].map(x => [x, 8 + pick(25)]);
  const joint = 1 + pick(3);
  const [x, y] = path[joint];
  const tip = [x + pick(5) - 2, y < 20 ? 36 - pick(4) : 4 + pick(4)];
  const rotate = rotations[pick(rotations.length)];
  const main = path.map(rotate);
  return [main, [main[joint], rotate(tip)]];
}

function timeGlint(element, [path, branch]) {
  const lines = element.querySelectorAll(".constellation-line");
  const arrival = new Map();
  let segment = 0;
  for (const stroke of [path, branch]) {
    // The branch shares its first point with the main path.
    let elapsed = arrival.get(stroke[0]) ?? 0;
    for (let index = 1; index < stroke.length; index++) {
      const [x, y] = stroke[index - 1];
      const [nextX, nextY] = stroke[index];
      const duration = Math.hypot(nextX - x, nextY - y) * 14;
      const line = lines[segment++];
      line.style.setProperty("--glint-start", `${elapsed}ms`);
      line.style.setProperty("--glint-duration", `${duration}ms`);
      elapsed += duration;
      arrival.set(stroke[index], elapsed);
    }
  }
}

export function paintPattern(element, date) {
  const visible = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date);
  element.hidden = !visible;
  if (visible && element.dataset.date !== date) {
    element.dataset.date = date;
    element.style.setProperty("--foil-hue", String((Number(date.replaceAll("-", "")) * 137) % 360));
    const strokes = dailyStrokes(date);
    renderConstellation(element, strokes);
    timeGlint(element, strokes);
  }
  return visible;
}

export function renderDailySky(date) {
  paintPattern(sky, date);
}

export function renderDailyProgress(round, complete = false) {
  if (!paintPattern(progress, round.dailyDate)) return;
  const confirmed = round.answers.filter(answer => answer !== null).length;
  progress.querySelectorAll(".constellation-star").forEach((star, index, stars) => {
    star.toggleAttribute("data-lit", complete || index < Math.min(confirmed, stars.length - 1));
  });
}

export async function finishDailyProgress(round) {
  renderDailyProgress(round, true);
  if (!progress.offsetWidth || motionLevel() !== "full"
      || typeof progress.animate !== "function") return;
  pulse = progress.animate([{ scale: 1 }, { scale: 1.13 }, { scale: 1 }], {
    duration: 220, easing: "ease-out",
  });
  await pulse.finished.catch(() => {});
  pulse = null;
}

export function renderDailyEmblem(date) {
  const visible = paintPattern(emblemPattern, date);
  emblem.toggleAttribute("data-daily", visible);
  if (visible) emblem.style.setProperty("--foil-hue", emblemPattern.style.getPropertyValue("--foil-hue"));
  practiceMark.hidden = visible;
}
