import { currentPlayer, requestJson } from "../play/quiz-session.js?v=round-controls";
import { renderCategoryConstellation } from "../play/category-sky.js?v=category-hand";
import { decorate, showRewards } from "./atlas-cards.js";
import { showUniverse } from "./universe.js";

let atlasCategories;

const byId = id => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const number = value => value.toLocaleString();
const percent = (correct, total) => total ? `${Math.round(100 * correct / total)}%` : "—";
const count = (total, unit) => `${number(total)} ${unit}${total === 1 ? "" : "s"}`;
const earned = category => category.stars.filter(star => star.earned).length;
const dateTime = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
const date = round => round.completedAt ? dateTime.format(new Date(round.completedAt)) : "Earlier round";
const mode = round => ({
  practice: "Practice", daily: "Daily Challenge", exam: "Exam", review: "Smart Review",
  challenge: "Challenge", archive: "Archive", bookmarks: "Bookmarks", atlas: "Star Atlas",
})[round.mode] ?? "Practice";
const subject = round => round.dailyDate ?? round.category ?? "Mixed";

function duration(seconds) {
  if (seconds == null) return "—";
  if (seconds < 60) return `${Math.round(seconds * 10) / 10}s`;
  return `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
}

function node(name, text, className) {
  const item = document.createElement(name);
  if (text != null) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function practiceUrl(category, source) {
  const params = new URLSearchParams({ category });
  if (source) params.set("source", source);
  return "/play/index.html?" + params;
}

function renderChart(recent) {
  if (!recent.length) return;
  const plot = byId("plot");
  const rounds = recent.toReversed();
  set("window", "Last " + count(rounds.length, "round"));
  byId("chart").hidden = false;
  const points = rounds.map((round, index) => {
    const x = rounds.length > 1 ? 100 * index / (rounds.length - 1) : 50;
    const y = 100 - round.score / round.total * 100;
    const info = [date(round), mode(round), subject(round),
      `${round.score}/${round.total} (${percent(round.score, round.total)})`].join(" · ");
    const marker = node("button");
    marker.style.left = x + "%";
    marker.style.top = y + "%";
    marker.setAttribute("aria-label", info);
    function inspect() {
      plot.querySelector(".current")?.classList.remove("current");
      marker.classList.add("current");
      set("round-detail", info);
    }
    marker.addEventListener("pointerenter", inspect);
    marker.addEventListener("focus", inspect);
    marker.addEventListener("click", inspect);
    plot.append(marker);
    if (index === rounds.length - 1) inspect();
    return x + "," + y;
  }).join(" ");
  if (rounds.length > 1) {
    plot.querySelector("polyline").setAttribute("points", points);
    plot.querySelector("polygon").setAttribute("points", "0,100 " + points + " 100,100");
  }
}

function topicName(topic, categories) {
  const label = categories.find(c => c.id === topic.category).label;
  if (!topic.source) return label;
  const source = topic.category === "OS_LECTURES" ? "Lecture " + topic.source
    : topic.category === "OS" && topic.source === 4 ? "Midterm"
    : topic.category === "OS" && topic.source === 5 ? "Final" : "Quiz " + topic.source;
  return label + " · " + source;
}

function renderRecommendation({ categories, weakTopics }) {
  const [weakest, ...others] = weakTopics;
  if (weakest) {
    set("recommend-title", "Practice next");
    set("recommend-name", topicName(weakest, categories));
    set("recommend-reason", `${weakest.correct} of ${weakest.total} correct · Your lowest accuracy`);
    byId("recommend-link").href = practiceUrl(weakest.category, weakest.source);
    for (const topic of others) {
      const link = node("a", topicName(topic, categories));
      link.href = practiceUrl(topic.category, topic.source);
      link.append(node("span", percent(topic.correct, topic.total) + " ↗"));
      byId("other-topics").append(link);
    }
    return;
  }
  const next = categories.find(category => !category.unlocked);
  set("recommend-name", next?.label ?? "Daily Challenge");
  set("recommend-reason", next ? "Light the next star in this constellation." : "Try today’s five shared questions.");
  byId("recommend-link").href = next ? practiceUrl(next.id) : "/play/index.html?mode=daily";
}

function renderStats(data) {
  set("accuracy", percent(data.score, data.total));
  set("correct-count", number(data.score) + " correct");
  set("rounds", number(data.rounds));
  set("answers", count(data.total, "question"));
  set("mastered", number(data.categories.reduce((total, c) => total + c.mastered, 0)));
  set("available", "Of " + number(data.categories.reduce((total, c) => total + c.available, 0)) + " available");
  set("pace", duration(data.timedQuestions ? data.seconds / data.timedQuestions : null));
  set("streak", count(data.streaks.current, "day"));
  set("longest", "Best · " + count(data.streaks.longest, "day"));
  renderChart(data.recent);
  renderRecommendation(data);
  for (const c of data.categories) {
    const row = node("a", null, "category-row");
    row.href = "#atlas/" + c.id;
    row.dataset.category = c.id;
    const label = node("span", c.label);
    const bar = node("span", null, "accuracy-bar");
    bar.style.setProperty("--accuracy", c.attempts ? c.correct / c.attempts * 100 + "%" : "0%");
    label.append(bar);
    row.append(label, node("span", percent(c.correct, c.attempts)),
      node("span", number(c.mastered) + " / " + number(c.available)));
    byId("categories").append(row);
  }
  for (const miss of data.mostMissed) {
    const item = node("div", null, "miss");
    item.dataset.category = miss.category;
    const label = data.categories.find(c => c.id === miss.category).label;
    item.append(node("small", label + " · Missed " + count(miss.misses, "time")), node("p", miss.text));
    byId("misses").append(item);
  }
  if (data.mostMissed.length) document.querySelector(".review-link").hidden = false;
  else set("misses", "Questions you miss in practice will appear here.");

  const history = data.recent.slice(0, 8);
  if (!history.length) set("history", "No rounds yet.");
  else set("history-count", "Last " + count(history.length, "round"));
  for (const round of history) {
    const row = node("div", null, "round");
    row.append(node("span", date(round)), node("strong", mode(round)), node("span", subject(round)),
      node("span", duration(round.durationSeconds)), node("span", round.score + " / " + round.total),
      node("strong", percent(round.score, round.total)));
    byId("history").append(row);
  }
}

function selectCategory(category) {
  for (const button of byId("map").children) {
    button.setAttribute("aria-pressed", String(button.dataset.category === category.id));
  }
  const panel = byId("details");
  panel.dataset.category = category.id;
  panel.toggleAttribute("data-unlocked", category.unlocked);
  set("earned", `${earned(category)} of ${category.stars.length} stars`);
  set("category-title", category.label);
  set("mastery", `${number(category.mastered)} / ${number(category.available)} mastered`);
  renderCategoryConstellation(panel.querySelector(".foil-preview span"), category.id);
  byId("milestones").replaceChildren(...category.stars.map(star => {
    const row = node("li", star.label);
    row.toggleAttribute("data-earned", star.earned);
    row.prepend(node("span", star.earned ? "★" : "☆"));
    return row;
  }));
  showRewards(currentPlayer(), atlasCategories, category);
  byId("practice").href = practiceUrl(category.id);
}

function renderMap(categories) {
  let lit = 0;
  let available = 0;
  for (const c of categories) {
    const button = node("button");
    button.dataset.category = c.id;
    const stars = earned(c);
    lit += stars;
    available += c.stars.length;
    const symbol = node("span", null, "symbol");
    symbol.setAttribute("aria-hidden", "true");
    renderCategoryConstellation(symbol, c.id);
    // Each milestone lights the next portion of the original card's strokes.
    for (const selector of [".constellation-star", ".constellation-line"]) {
      const parts = symbol.querySelectorAll(selector);
      const active = Math.floor(parts.length * stars / c.stars.length);
      parts.forEach((part, index) => part.classList.toggle("lit", index < active));
    }
    button.append(symbol, node("strong", c.label), node("small", stars + " / " + c.stars.length + " ★"));
    button.addEventListener("click", () => {
      history.replaceState(null, "", "#atlas/" + c.id);
      selectCategory(c);
      showUniverse(categories, c.id, null, selectCategory, topicName);
      if (matchMedia("(max-width: 820px)").matches) byId("details").scrollIntoView({ block: "nearest" });
    });
    byId("map").append(button);
  }
  set("stars", `${lit} of ${available} stars`);
}

function changeView(categories) {
  const [view, category, question] = location.hash.split("/");
  const atlas = view === "#atlas" || view === "#achievements";
  byId("stats-panel").hidden = atlas;
  byId("atlas-panel").hidden = !atlas;
  byId("stats-link").removeAttribute("aria-current");
  byId("atlas-link").removeAttribute("aria-current");
  byId(atlas ? "atlas-link" : "stats-link").setAttribute("aria-current", "page");
  set("title", atlas ? "Star Atlas" : "My progress");
  document.title = byId("title").textContent + " · TriviumAPI";
  if (atlas && categories.length) {
    // The statistics view doesn't need the hundreds of constellation strokes.
    if (!byId("map").childElementCount) renderMap(categories);
    const selected = categories.find(c => c.id === category)
      ?? categories.toSorted((a, b) => earned(b) - earned(a))[0];
    selectCategory(selected);
    showUniverse(categories, category, Number(question), selectCategory, topicName);
  }
  if (view === "#history") byId("history").parentNode.scrollIntoView();
  else if (view === "#achievements") byId("milestones").scrollIntoView({ block: "center" });
  else window.scrollTo(0, 0);
}

function showStatus(message) {
  byId("status").querySelector("p").textContent = message;
  byId("status").querySelector("a").hidden = false;
}

async function load() {
  const player = currentPlayer();
  if (!player) return showStatus("Choose a player name or use your player key on the Play screen to see your private statistics and Star Atlas.");
  try {
    const data = await requestJson("/api/profile", { apiKey: player.apiKey });
    atlasCategories = data.categories;
    decorate(player, atlasCategories);
    set("username", data.username);
    renderStats(data);
    byId("status").hidden = true;
    document.querySelector(".views").hidden = false;
    byId("atlas-link").hidden = !data.categories.length;
    document.querySelector(".categories").hidden = !data.categories.length;
    window.addEventListener("hashchange", () => changeView(data.categories));
    changeView(data.categories);
  } catch (error) {
    showStatus(error.status === 401 ? "Use a valid player key on the Play screen to view your progress."
      : "Couldn’t load your progress. Reload this page to try again.");
  }
}

window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
load();
