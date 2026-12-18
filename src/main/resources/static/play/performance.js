import { showCategory } from "./category-label.js";
import { renderCategoryEmblem } from "./category-theme.js";

const stats = document.getElementById("performance");

// Compare only like-for-like rounds. Keep the prior score on this round too,
// so reopening its scorecard or returning from a retry never compares it to itself.
export function recordPerformance(round) {
  if (round.retry || !["practice", "daily"].includes(round.mode) || "previousScore" in round || !round.startedAt) return;
  const { total, score } = round.result;
  const group = round.dailyDate ? "daily" : round.settings;
  const key = "trivium.performance.v1." + JSON.stringify([round.username, group, total, !!round.instantFeedback]);
  round.previousScore = null;
  try {
    const last = JSON.parse(localStorage.getItem(key));
    if (round.dailyDate && last?.date >= round.dailyDate) return;
    if (Number.isInteger(last?.score)) round.previousScore = last.score;
    // Older records contain only the last score. A first result sets the
    // benchmark and a tie preserves it without awarding another record.
    const best = Number.isInteger(last?.best) ? last.best : round.previousScore;
    round.personalBest = best !== null && score > best;
    localStorage.setItem(key, JSON.stringify({ score, best: Math.max(score, best ?? 0), date: round.dailyDate }));
  } catch {
    // Optional. Playing and scoring still work with local storage disabled.
  }
}

function stat(label, value) {
  const cell = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = label;
  const detail = document.createElement("dd");
  detail.textContent = value;
  cell.append(term, detail);
  stats.append(cell);
}

function elapsed(ms) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const pad = value => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ":" : "") + pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
}

export function showPerformance(round) {
  const { score, total, review } = round.result;
  const first = round.questions[0].category;
  const singleTopic = ["exam", "review", "bookmarks", "atlas"].includes(round.mode) && round.questions.every(q => q.category === first);
  const category = round.dailyDate ? "" : singleTopic ? first : round.settings?.category;
  const name = round.dailyDate ? "Daily" : category ? round.questions[0].categoryLabel || category : "Mixed";
  const size = `${total} ${total === 1 ? "question" : "questions"}`;
  showCategory(document.getElementById("results-screen"), document.getElementById("result-category"),
    category, round.dailyDate ? size : `${name} · ${size}`);
  renderCategoryEmblem(category);
  document.querySelector(".score-number").toggleAttribute("data-wide", total >= 100);
  const percent = value => Math.round(value / total * 1000) / 10;
  document.getElementById("accuracy").textContent = `${percent(score)}% accuracy`;
  stats.replaceChildren();
  if (round.mode === "exam") stat("Pass mark", round.passMark + "%");
  if (round.startedAt && round.finishedAt) stat("Time", elapsed(round.finishedAt - round.startedAt));
  if (review?.length) {
    let best = 0, streak = 0;
    for (const answer of review) {
      streak = answer.correct ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    stat("Best streak", best);
  }
  if (Number.isInteger(round.previousScore)) {
    const change = score - round.previousScore;
    stat("vs. last", change === 0 ? "Even" : `${change > 0 ? "+" : "−"}${Math.abs(change)} ${Math.abs(change) === 1 ? "pt" : "pts"}`);
    stats.lastElementChild.title = `Previous score on this browser with the same settings: ${round.previousScore}/${total}`;
  }
  stats.hidden = !stats.childElementCount;
}
