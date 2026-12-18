import { currentPlayer, newRound, requestJson, restoreRound, saveRound } from "../play/quiz-session.js?v=round-controls";
import { renderCategoryConstellation } from "../play/category-sky.js?v=category-hand";

const el = id => document.getElementById(id);
const overview = el("galaxies");
const chart = el("star-chart");
const practice = el("practice-star");
const labels = { unseen: "Unseen", missed: "Missed", frequent: "Often missed", correct: "Correct", mastered: "Mastered" };
let loading, generation = 0;

function light({ correct, misses }) {
  if (misses >= 2 && misses >= correct) return "frequent";
  if (correct >= 2) return "mastered";
  return correct ? "correct" : misses ? "missed" : "unseen";
}

// A golden-angle spiral keeps tap targets apart. Assign adjacent angular
// sectors to sources, then link each star to its nearest earlier sibling.
function layout(questions, miniature = false) {
  // Leave room for the category glyph only in the overview.
  const core = miniature ? Math.ceil(questions.length * .21) + 3 : 3;
  const size = Math.ceil(48 * Math.sqrt(questions.length + core) + 50);
  const points = questions.map((_, i) => {
    const angle = (i * 2.39996323) % (2 * Math.PI);
    const r = 24 * Math.sqrt(i + core);
    return { angle, x: Math.round(size / 2 + r * Math.cos(angle)), y: Math.round(size / 2 + r * Math.sin(angle)) };
  }).sort((a, b) => a.angle - b.angle);
  const paths = [];
  const groups = new Map();
  questions.forEach((q, i) => {
    const point = points[i];
    const group = groups.get(q.source) ?? [];
    const distance = p => Math.hypot(p.x - point.x, p.y - point.y);
    if (group.length) {
      const near = group.reduce((a, b) => distance(a) < distance(b) ? a : b);
      paths.push("M" + near.x + " " + near.y + "L" + point.x + " " + point.y);
    }
    group.push(point);
    groups.set(q.source, group);
  });
  return { size, points, path: paths.join(" ") };
}

function draw({ points, size, path }, questions, miniature) {
  const create = tag => document.createElementNS("http://www.w3.org/2000/svg", tag);
  const svg = create("svg");
  svg.setAttribute("viewBox", "0 0 " + size + " " + size);
  svg.setAttribute("aria-hidden", "true");
  const links = create("path");
  links.setAttribute("d", path);
  svg.append(links);
  if (miniature) points.forEach(({ x, y }, i) => {
    const dot = create("circle");
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
    dot.setAttribute("r", size / (light(questions[i]) === "unseen" ? 95 : 60));
    dot.dataset.light = light(questions[i]);
    svg.append(dot);
  });
  return svg;
}

async function startPractice(question) {
  const player = currentPlayer();
  practice.disabled = true;
  el("star-error").textContent = "";
  try {
    const quiz = await requestJson("/api/quiz/atlas/" + question.id, { apiKey: player.apiKey, method: "POST" });
    const round = newRound(player.username, { ...quiz, mode: "atlas" });
    round.startedAt = Date.now();
    saveRound(round);
    if (restoreRound("atlas")?.sessionToken !== quiz.sessionToken) {
      throw new Error("Enable session storage to practice from the atlas.");
    }
    location.href = "/play/index.html?mode=atlas";
  } catch (error) {
    el("star-error").textContent = error.message;
    practice.disabled = false;
  }
}

function explore(group, questionId, topic) {
  const { geometry, questions, category } = group;
  const { size, points } = geometry;
  const field = document.createElement("div");
  field.className = "star-plane";
  field.append(draw(geometry, questions, false));
  chart.replaceChildren(field);
  let index = Math.max(0, questions.findIndex(q => q.id === questionId));
  let zoom = 1;
  const buttons = points.map(({ x, y }, i) => {
    const button = document.createElement("button");
    button.style.left = 100 * x / size + "%";
    button.style.top = 100 * y / size + "%";
    button.dataset.light = light(questions[i]);
    button.tabIndex = -1;
    button.setAttribute("aria-label", "Question " + (i + 1) + ", " + labels[button.dataset.light]);
    button.onclick = () => select(i);
    field.append(button);
    return button;
  });

  function center() {
    chart.scrollLeft = buttons[index].offsetLeft - chart.clientWidth / 2;
    chart.scrollTop = buttons[index].offsetTop - chart.clientHeight / 2;
  }

  function resize(delta) {
    zoom += delta;
    field.style.width = "max(" + size * zoom + "px, " + zoom * 100 + "%)";
    el("zoom-out").disabled = zoom <= 1;
    el("zoom-in").disabled = zoom >= 2;
    center();
  }

  function select(next, focus = false) {
    buttons[index].tabIndex = -1;
    buttons[index].removeAttribute("aria-current");
    index = (next + questions.length) % questions.length;
    const q = questions[index];
    const button = buttons[index];
    button.tabIndex = 0;
    button.setAttribute("aria-current", "true");
    if (focus) button.focus({ preventScroll: true });
    el("star-number").textContent = "Question " + (index + 1) + " / " + questions.length;
    el("star-state").textContent = topic(q) + " · " + labels[button.dataset.light];
    const prompt = el("star-text");
    const imageId = q.text.match(/ \[\[isa:(\d{2}-\d{2}-\d{2})\]\]$/);
    if (imageId) {
      const image = new Image();
      image.alt = q.text.slice(0, imageId.index);
      image.src = "/isa/" + imageId[1] + ".png";
      prompt.replaceChildren(image);
    } else prompt.textContent = q.text;
    el("star-record").textContent = q.correct + " correct · " + q.misses + " missed";
    el("star-error").textContent = "";
    practice.onclick = () => startPractice(q);
    history.replaceState(null, "", "#atlas/" + category.id + "/" + q.id);
  }
  el("zoom-in").onclick = () => resize(.5);
  el("zoom-out").onclick = () => resize(-.5);
  el("previous-star").onclick = () => { select(index - 1); center(); };
  el("next-star").onclick = () => { select(index + 1); center(); };
  chart.onkeydown = event => {
    const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: 1, ArrowUp: -1 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    select(index + keys[event.key], true);
    center();
  };
  select(index);
  resize(0);
}

export async function showUniverse(categories, categoryId, questionId, onSelect, topicName) {
  const request = ++generation;
  let stars;
  try {
    loading ??= requestJson("/api/profile/universe", { apiKey: currentPlayer().apiKey });
    stars = await loading;
  } catch {
    loading = null;
    el("universe-count").textContent = "Couldn’t load stars. Reload to retry.";
    return;
  }
  if (request !== generation || el("atlas-panel").hidden) return;
  const groups = categories.map(category => {
    const questions = stars.filter(q => q.category === category.id);
    return { category, questions, geometry: layout(questions, true) };
  }).filter(group => group.questions.length);
  const back = el("universe-back");
  const field = el("star-field");
  function open(group, id) {
    overview.hidden = true;
    field.hidden = back.hidden = false;
    field.dataset.category = group.category.id;
    el("universe-title").textContent = group.category.label;
    el("universe-count").hidden = true;
    el("universe-guide").textContent = "Drag or use the arrow keys to explore. Mastered stars have at least two correct answers and more correct answers than misses. Amber stars have at least two misses and no more correct answers than misses.";
    explore({ ...group, geometry: layout(group.questions) }, id, q => topicName(q, categories));
  }
  function all() {
    field.hidden = back.hidden = true;
    overview.hidden = false;
    el("universe-title").textContent = "Your universe";
    el("universe-count").hidden = false;
    el("universe-count").textContent = stars.length.toLocaleString() + " questions";
    el("universe-guide").textContent = "Choose a category to zoom in. Each star is a practice question. Lines connect questions from the same source or category.";
  }
  overview.replaceChildren(...groups.map(group => {
    const { category, questions, geometry } = group;
    const button = document.createElement("button");
    button.dataset.category = category.id;
    const icon = document.createElement("span");
    renderCategoryConstellation(icon, category.id);
    const count = document.createElement("small");
    count.textContent = category.mastered + " / " + questions.length;
    button.append(draw(geometry, questions, true), icon, category.label, count);
    button.onclick = () => {
      onSelect(category);
      open(group);
      back.focus({ preventScroll: true });
      field.scrollIntoView({ block: "nearest" });
    };
    return button;
  }));
  back.onclick = () => {
    all();
    history.replaceState(null, "", "#atlas");
    overview.querySelector('[data-category="' + field.dataset.category + '"]')?.focus();
  };
  const selected = groups.find(g => g.category.id === categoryId);
  if (selected) open(selected, questionId);
  else all();
}

// Touch uses native scrolling. Only capture the mouse once a drag begins,
// so a stationary click on a star still activates its button.
chart.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  const { pointerId, clientX, clientY } = event;
  const { scrollLeft, scrollTop } = chart;
  const controller = new AbortController();
  const signal = controller.signal;
  window.addEventListener("pointermove", move => {
    if (move.pointerId !== pointerId) return;
    const dx = clientX - move.clientX;
    const dy = clientY - move.clientY;
    if (!chart.hasPointerCapture(pointerId)) {
      if (Math.hypot(dx, dy) < 5) return;
      chart.setPointerCapture(pointerId);
    }
    chart.scrollTo(scrollLeft + dx, scrollTop + dy);
  }, { signal });
  for (const name of ["pointerup", "pointercancel", "blur"]) {
    window.addEventListener(name, () => controller.abort(), { signal });
  }
});
