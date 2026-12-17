import { requestJson } from "./quiz-session.js?v=round-controls";

const byId = id => document.getElementById(id);
let dialog, form, rows, actions, categories, available;
let requestNumber = 0;
let generating = false;

const template = `
  <dialog id="exam-builder" class="exam-dialog" aria-labelledby="exam-heading">
    <form id="exam-form">
      <div class="exam-header">
        <div><p class="eyebrow">Exam builder</p><h2 id="exam-heading">Build your exam<span>.</span></h2></div>
        <button type="button" class="exam-x" aria-label="Close exam builder">×</button>
      </div>
      <div class="exam-content">
        <div class="exam-settings">
          <label class="field"><span class="field-caption">Exam name</span>
            <input name="examTitle" placeholder="Custom exam" maxlength="80" autocomplete="off">
          </label>
        </div>
        <div class="exam-sources">
          <div class="exam-line">
            <h3>Question mix</h3>
            <button type="button" class="text-button" id="exam-add">+ Add source</button>
          </div>
          <div id="exam-rows"></div>
          <p class="exam-note">Set a count for each source. Every attempt draws a fresh mix without duplicates.</p>
        </div>
      </div>
      <div class="exam-footer">
        <p id="exam-status" role="status"></p>
        <div class="exam-line">
          <button id="exam-generate" type="submit" class="action primary">Generate exam <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </form>
  </dialog>`;

function status(message = "", error = false) {
  byId("exam-status").textContent = message;
  byId("exam-status").toggleAttribute("data-error", error);
}

function readConfig() {
  const draws = [...rows.children].map(row => ({
    category: row.querySelector(".exam-category").value,
    source: Number(row.querySelector(".exam-source").value) || null,
    count: Number(row.querySelector("input").value),
  }));
  return {
    title: form.elements.examTitle.value.trim(), draws,
    minutes: 60, passMark: 70, shuffleAnswers: true, instantFeedback: false, missedOnly: false, excludeRecent: false,
  };
}

function sourceLabel(category, number) {
  if (category === "OS" && number === 4) return "Midterm";
  if (category === "OS" && number === 5) return "Final";
  return (category === "OS_LECTURES" ? "Lecture " : "Quiz ") + number;
}

function setSource(row, source) {
  const id = row.querySelector(".exam-category").value;
  const topic = categories.find(item => item.id === id);
  const select = row.querySelector(".exam-source");
  const numbers = Object.keys(topic.sourceCounts ?? {}).map(Number);
  if (source && !numbers.includes(source)) numbers.push(source);
  select.replaceChildren(new Option("Any source", ""),
    ...numbers.map(n => new Option(sourceLabel(id, n), String(n))));
  select.value = source || "";
  select.disabled = !numbers.length;
}

function addRow(draw) {
  const row = document.createElement("div");
  row.className = "exam-row";
  row.innerHTML = `
    <label class="field"><span class="field-caption">Category</span><select class="exam-category"></select></label>
    <label class="field"><span class="field-caption">Source</span><select class="exam-source"></select></label>
    <label class="field"><span class="field-caption">Count</span>
      <input type="number" inputmode="numeric" min="1" required>
    </label>
    <button type="button" class="exam-x" aria-label="Remove source">×</button>
    <span class="exam-limit"></span>`;
  const category = row.querySelector(".exam-category");
  for (const topic of categories) category.add(new Option(topic.label, topic.id));
  const selected = new Set([...rows.querySelectorAll(".exam-category")].map(select => select.value));
  const fallback = available.find(topic => topic.questionCount && !selected.has(topic.id))
      ?? available.find(topic => topic.questionCount) ?? categories[0];
  category.value = draw?.category ?? fallback.id;
  if (!category.value) throw new Error("A category in this exam is no longer available.");
  setSource(row, draw?.source);
  const count = row.querySelector("input");
  count.value = draw?.count ?? Math.min(10, fallback.questionCount || 1);
  category.addEventListener("change", () => {
    setSource(row, null);
  });
  row.querySelector("button").addEventListener("click", () => {
    row.remove();
    status();
    updateTotals();
    byId("exam-add").focus();
  });
  rows.append(row);
  return category;
}

function updateTotals() {
  for (const row of rows.children) row.querySelector("button").disabled = rows.children.length === 1;
  byId("exam-add").disabled = rows.children.length >= 100;
}

function busy(value) {
  form.querySelector(".exam-content").inert = value;
  byId("exam-generate").disabled = value;
  dialog.querySelector(".exam-x").disabled = generating;
  form.setAttribute("aria-busy", String(value));
}

function loadSetup(config, message) {
  form.reset();
  rows.replaceChildren();
  available = categories;
  if (config) {
    form.elements.examTitle.value = config.title;
    for (const draw of config.draws) addRow(draw);
  } else {
    const current = categories.find(c => c.id === byId("category").value && c.questionCount)
        ?? categories.find(c => c.id === "OS" && c.questionCount);
    addRow(current && { category: current.id, count: Math.min(10, current.questionCount) });
  }
  status(message);
  busy(false);
  updateTotals();
}

export async function openExam(config = null, message = "") {
  const ticket = ++requestNumber;
  if (!dialog.open) dialog.showModal();
  form.querySelector(".exam-content").scrollTop = 0;
  busy(true);
  status("Loading sources…");
  try {
    const data = await requestJson("/api/exams/sources");
    if (ticket !== requestNumber) return;
    categories = data;
    if (!categories.length) throw new Error("The question bank is empty.");
    await loadSetup(config, message);
  } catch (error) {
    if (ticket !== requestNumber) return;
    if (config && categories?.length) await loadSetup(null);
    status(error.message, true);
  }
}

async function generate(event) {
  event.preventDefault();
  if (generating || !rows.children.length || form.getAttribute("aria-busy") === "true") return;
  const examConfig = readConfig();
  generating = true;
  busy(true);
  status("Preparing your exam…");
  try {
    const player = await actions.ensurePlayer();
    if (!player) return status("Choose a player to start your exam.");
    const quiz = await requestJson("/api/exams/start", { apiKey: player.apiKey, body: examConfig });
    dialog.close();
    actions.start({ ...quiz, examConfig });
  } catch (error) {
    status(error.message || "Choose a player to start your exam.", true);
  } finally {
    generating = false;
    busy(false);
  }
}

export function bindBuilder(callbacks) {
  actions = callbacks;
  byId("game").insertAdjacentHTML("beforeend", template);
  dialog = byId("exam-builder");
  form = byId("exam-form");
  rows = byId("exam-rows");
  byId("build-exam").addEventListener("click", () => openExam());
  dialog.querySelector(".exam-x").addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => { if (generating) event.preventDefault(); });
  dialog.addEventListener("close", () => requestNumber++);
  form.addEventListener("submit", generate);
  byId("exam-add").addEventListener("click", () => {
    status();
    addRow().focus();
    updateTotals();
  });
}
