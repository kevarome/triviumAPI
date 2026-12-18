import { currentPlayer, requestJson } from "./quiz-session.js?v=round-controls";
import { paintPattern } from "./daily-sky.js?v=glint";
import { getDailyChallenge } from "./daily-round.js?v=glint";
import { motionLevel, onMotionChange } from "./motion-preference.js";

const byId = id => document.getElementById(id);
const dialog = byId("collection");
const grid = byId("calendar-grid");
const details = byId("calendar-day");
const answers = byId("calendar-review");
const error = byId("calendar-error");
const slot = byId("collection-slot");
const format = (date, options) => new Date(date).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
const iso = date => date.toISOString().slice(0, 10);
let today, month, selected, actions;
let requestId = 0;
let badgeTimer, badgeFlight;

function settleBadge() {
  clearTimeout(badgeTimer);
  badgeFlight?.cancel();
  const badge = slot.querySelector(".sky-foil");
  if (badge) badge.style.visibility = "";
}

onMotionChange(settleBadge);

function node(tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}

function foil(date) {
  const badge = node("span");
  badge.className = "sky-foil";
  badge.setAttribute("aria-hidden", "true");
  paintPattern(badge, date);
  return badge;
}

// A completed server-side Daily entry is the permanent record. Rebuild
// the postmark and its original sky even on a different device.
function stampedEnvelope(date, score) {
  const mail = node("span");
  mail.className = "stamped-envelope";
  const ink = node("strong", score + "/5");
  ink.className = "score-stamp";
  mail.append(foil(date), ink);
  return mail;
}

function showAnswers(result) {
  answers.replaceChildren();
  for (const item of result.review) {
    const row = node("article");
    row.append(node("b", item.questionText), node("p", "Your answer · " + item.selectedChoiceText));
    if (!item.correct) row.append(node("strong", "Correct · " + item.correctChoiceText));
    if (item.explanation) row.append(node("p", item.explanation));
    answers.append(row);
  }
}

function selectDate(date, stamp) {
  selected = date;
  for (const cell of grid.querySelectorAll("button")) cell.setAttribute("aria-pressed", String(cell.value === date));
  answers.replaceChildren();
  error.textContent = "";
  const label = node("div");
  label.append(node("strong", format(date, { weekday: "short", day: "numeric", month: "short" })));
  label.append(node("p", stamp ? stamp.score + "/5  ·  #" + stamp.rank + " of " + stamp.players
    : date === today ? "Open until 00:00 UTC" : "Missed day · Unranked practice"));
  const button = node("button", stamp ? "Review answers" : date === today ? "Play Daily" : "Practice this day");
  button.className = "action primary";
  if (date === today && stamp) {
    button.disabled = true;
    button.textContent = "Review at 00:00 UTC";
  }
  details.replaceChildren(stamp ? stampedEnvelope(date, stamp.score) : node("span", "✧"), label, button);
  button.onclick = async () => {
    button.disabled = true;
    const apiKey = currentPlayer().apiKey;
    try {
      if (stamp) {
        const result = await requestJson("/api/quiz/" + encodeURIComponent(stamp.token) + "/result", { apiKey });
        if (selected !== date || !dialog.open) return;
        showAnswers(result);
        if (answers.childElementCount) answers.firstElementChild.scrollIntoView({ block: "nearest" });
        else error.textContent = "No answer review is available for this day.";
      } else if (date === today) {
        dialog.close();
        actions.daily();
      } else {
        const quiz = await requestJson("/api/daily/archive?date=" + date, { method: "POST", apiKey });
        if (!dialog.open || selected !== date) return;
        dialog.close();
        actions.start({ ...quiz, mode: "archive", archiveDate: date });
      }
    } catch (err) { error.textContent = err.message; }
    finally { button.disabled = false; }
  };
}

async function drawMonth(date) {
  const request = ++requestId;
  month = date.slice(0, 7) + "-01";
  selected = null;
  grid.replaceChildren();
  answers.replaceChildren();
  details.replaceChildren();
  error.textContent = "";
  byId("calendar-title").textContent = format(month, { month: "long", year: "numeric" });
  byId("month-forward").disabled = month.slice(0, 7) >= today.slice(0, 7);
  try {
    const entries = await requestJson("/api/daily/collection?month=" + month, { apiKey: currentPlayer().apiKey });
    if (requestId !== request || !dialog.open) return;
    const stamps = new Map(entries.map(stamp => [stamp.date, stamp]));
    for (const day of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) grid.append(node("small", day));
    const cursor = new Date(month);
    for (let i = (cursor.getUTCDay() + 6) % 7; i > 0; i--) grid.append(node("span"));
    while (iso(cursor).startsWith(month.slice(0, 7))) {
      const key = iso(cursor);
      const stamp = stamps.get(key);
      const cell = node("button");
      cell.value = key;
      cell.disabled = key > today;
      if (key === today) cell.setAttribute("aria-current", "date");
      cell.setAttribute("aria-label", key + (stamp ? ", " + stamp.score + " out of 5" : ""));
      cell.append(node("span", cursor.getUTCDate()));
      if (stamp) cell.append(stampedEnvelope(key, stamp.score));
      cell.onclick = () => selectDate(key, stamp);
      grid.append(cell);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    selectDate(date, stamps.get(date));
  } catch (err) { error.textContent = err.message; }
}

function changeMonth(delta) {
  const target = new Date(month);
  target.setUTCMonth(target.getUTCMonth() + delta);
  drawMonth(iso(target).slice(0, 7) === today.slice(0, 7) ? today : iso(target));
}

export async function openCollection(date) {
  if (!await actions.ensurePlayer()) return;
  dialog.showModal();
  dialog.scrollTop = 0;
  error.textContent = "";
  try {
    today = (await getDailyChallenge()).date;
    await drawMonth(date || today);
  } catch (err) { error.textContent = err.message; }
}

export function bindCollection(callbacks) {
  actions = callbacks;
  byId("month-back").onclick = () => changeMonth(-1);
  byId("month-forward").onclick = () => changeMonth(1);
}

export function showCollectionSlot(round, animate) {
  settleBadge();
  const date = round.dailyDate;
  slot.hidden = !date;
  slot.replaceChildren();
  if (!date) return;
  slot.onclick = () => openCollection(date);
  const week = node("span");
  week.className = "slot-week";
  const day = new Date(date);
  const offset = (day.getUTCDay() + 6) % 7;
  const envelope = stampedEnvelope(date, round.result.score);
  const badge = envelope.querySelector(".sky-foil");
  for (let i = 0; i < 7; i++) {
    const cursor = new Date(date);
    cursor.setUTCDate(cursor.getUTCDate() - offset + i);
    week.append(i === offset ? envelope : node("span", cursor.getUTCDate()));
  }
  slot.append(week, node("span", "View daily collection →"));
  if (!animate || motionLevel() !== "full") return;
  envelope.dataset.stamping = "";
  badge.style.visibility = "hidden";
  badgeTimer = setTimeout(() => {
    badge.style.visibility = "";
    if (!badge.isConnected || !slot.offsetWidth || !badge.animate) return;
    const origin = document.querySelector(".result-emblem").getBoundingClientRect();
    const target = badge.getBoundingClientRect();
    const dx = origin.x + origin.width / 2 - target.x - target.width / 2;
    const dy = origin.y + origin.height / 2 - target.y - target.height / 2;
    badgeFlight = badge.animate([
      { transform: "translate(" + dx + "px," + dy + "px) scale(1.75) rotate(-155deg)", opacity: 0 },
      { opacity: 1, offset: .18 },
      { transform: "translate(0,0) scale(.84) rotate(6deg)", offset: .85 },
      { transform: "none" },
    ], { duration: 820, easing: "cubic-bezier(.22,.65,.25,1)" });
  }, 950);
}
