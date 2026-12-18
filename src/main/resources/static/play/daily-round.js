import { renderDailyEmblem, renderDailySky } from "./daily-sky.js?v=glint";
import { requestJson } from "./quiz-session.js?v=round-controls";
import { setStartLabel } from "./button-label.js";
import { prepareEnvelope } from "./daily-envelope.js";

const byId = id => document.getElementById(id);
const utcDay = new Intl.DateTimeFormat(undefined, { timeZone: "UTC", dateStyle: "medium" });
const welcomeScreen = byId("welcome-screen");
const dailyInfo = byId("daily-info");
let dailyInfoRequest = 0;
let dailyInfoRefresh;

export function modeFromLocation() {
  const mode = new URLSearchParams(location.search).get("mode");
  return ["daily", "retry", "review", "archive", "exam", "challenge", "bookmarks", "atlas"].includes(mode) ? mode : "practice";
}

export function applyMode(mode) {
  const daily = mode === "daily";
  clearTimeout(dailyInfoRefresh);
  document.querySelector(`#play-mode input[value="${daily ? "daily" : "practice"}"]`).checked = true;
  dailyInfo.hidden = !daily;
  welcomeScreen.querySelector(".deck-art").toggleAttribute("data-daily", daily);
  if (!daily) {
    prepareEnvelope();
    renderDailySky();
  }
  for (const field of ["category-field", "count-field", "category-status", "instant-feedback-field"]) {
    byId(field).hidden = daily;
  }
  setStartLabel(startLabel(mode));

  const url = new URL(location.href);
  if (mode !== "practice") {
    url.searchParams.set("mode", mode);
  } else {
    url.searchParams.delete("mode");
  }
  if (url.href !== location.href) history.replaceState(null, "", url);
}

export function startLabel(mode) {
  return mode === "daily" ? "Play Daily Challenge" : "Start quiz";
}

export function getDailyChallenge() {
  return requestJson("/api/daily");
}

function isDailyWelcome() {
  return !dailyInfo.hidden && !welcomeScreen.hidden;
}

export async function refreshDailyInfo() {
  const request = ++dailyInfoRequest;
  clearTimeout(dailyInfoRefresh);
  const close = byId("daily-close");
  close.textContent = "";
  try {
    const { date, closesAt } = await getDailyChallenge();
    if (request !== dailyInfoRequest || !isDailyWelcome()) return;
    close.textContent = `Closes ${formatReset(closesAt)}.`;
    prepareEnvelope(date);
    renderDailySky(date);
    const untilReset = Date.parse(closesAt) - Date.now();
    if (untilReset > 0) {
      dailyInfoRefresh = setTimeout(() => {
        if (isDailyWelcome()) refreshDailyInfo();
      }, untilReset + 1000);
    }
  } catch {
    // The challenge can still be started if this advisory request fails.
  }
}

export function formatReset(instant) {
  const date = new Date(instant);
  return Number.isFinite(date.valueOf()) ? `${utcDay.format(date)}, 00:00 UTC` : "at the UTC reset";
}

export function resultUrl(round) {
  return `/api/quiz/${encodeURIComponent(round.sessionToken)}/result`;
}

function boardUrl(date) {
  return `/daily/?date=${encodeURIComponent(date)}`;
}

export function placementUrl(round) {
  return round.dailyDate
    ? `/api/daily/leaderboard/me?date=${encodeURIComponent(round.dailyDate)}`
    : "/api/leaderboard/me";
}

export function renderResultMode(round) {
  const daily = Boolean(round.dailyDate);
  renderDailyEmblem(round.dailyDate);
  const board = byId("result-leaderboard");
  board.href = daily ? boardUrl(round.dailyDate) : "/";
  board.textContent = daily ? "Daily standings" : "Leaderboard";
  byId("result-kicker").textContent = daily ? `Daily Challenge · ${round.dailyDate}` : round.retry ? "Retry misses" : "Scorecard";
  byId("share-daily").hidden = !daily;
  byId("share-daily").textContent = "Copy result";
  byId("share-daily-label").hidden = true;
}

export async function copyDailyResult(round) {
  if (!round?.dailyDate || !round.result) return;
  const { score, total } = round.result;
  const link = new URL(boardUrl(round.dailyDate), location.origin);
  const message = `Trivium Daily Challenge · ${round.dailyDate}\nScore: ${score}/${total}\n${link.href}`;
  try {
    await navigator.clipboard.writeText(message);
    byId("share-daily").textContent = "Copied";
    byId("notice").textContent = "Daily result copied.";
  } catch {
    if (byId("results-screen").hidden) return;
    const output = byId("share-daily-text");
    byId("share-daily-label").hidden = false;
    output.value = message;
    output.focus();
    output.select();
    byId("notice").textContent = "The result is selected. Copy it to share.";
  }
}
