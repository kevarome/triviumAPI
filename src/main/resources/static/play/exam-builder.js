import { currentPlayer, requestJson } from "./quiz-session.js?v=round-controls";
import { rollNumber } from "./rolling-count.js";

const byId = id => document.getElementById(id);
const share = new URLSearchParams(location.search).get("exam");
const controls = ["shuffleAnswers", "instantFeedback", "missedOnly", "excludeRecent"];
let dialog, form, rows, actions, categories, presets, available;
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
          <label class="field"><span class="field-caption">Saved presets</span>
            <select id="exam-presets"></select>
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
        <div class="exam-settings">
          <label class="field"><span class="field-caption">Time limit (min)</span>
            <input name="minutes" type="number" inputmode="numeric" min="0" max="1440" value="60" required>
            <span class="exam-note" id="exam-timing"></span>
          </label>
          <label class="field"><span class="field-caption">Pass mark (%)</span>
            <input name="passMark" type="number" inputmode="numeric" min="1" max="100" value="70" required>
            <span class="exam-note" id="exam-target"></span>
          </label>
        </div>
        <div class="exam-settings exam-switches">
          <label><input name="shuffleAnswers" type="checkbox" checked>Shuffle answer choices</label>
          <label><input name="instantFeedback" type="checkbox">Instant feedback</label>
          <label><input name="excludeRecent" type="checkbox">Skip questions answered in the last 7 days</label>
          <label><input name="missedOnly" type="checkbox">Previously missed only</label>
        </div>
        <p class="exam-note" id="exam-feedback-hint" hidden>Checking an answer locks it for the rest of this exam.</p>
        <div class="exam-links">
          <button id="exam-save" type="button" class="text-button">Save preset</button>
          <button id="exam-share" type="button" class="text-button">Copy setup link</button>
          <button id="exam-delete" type="button" class="text-button" hidden>Delete preset</button>
        </div>
        <input id="exam-link" aria-label="Share this exam setup" readonly hidden>
      </div>
      <div class="exam-footer">
        <p id="exam-status" role="status"></p>
        <div class="exam-line">
          <span id="exam-count" aria-live="polite"></span>
          <button id="exam-generate" type="submit" class="action primary">Generate exam <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </form>
  </dialog>`;

function status(message = "", error = false) {
  byId("exam-status").textContent = message;
  byId("exam-status").toggleAttribute("data-error", error);
}

// Shared links carry only settings. Each player gets their own random draw and history filters.
function parseConfig(value) {
  const validNumber = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  if (!Array.isArray(value?.draws) || !validNumber(value.draws.length, 1, 100)
      || typeof value.title !== "string" || value.title.length > 80
      || !validNumber(value.minutes, 0, 1440) || !validNumber(value.passMark, 1, 100)
      || !controls.every(key => typeof value[key] === "boolean")
      || !value.draws.every(d => typeof d?.category === "string" && /^[A-Z_]{1,30}$/.test(d.category)
        && (d.source === null || validNumber(d.source, 1, 1000)) && validNumber(d.count, 1, 1000))) {
    throw new Error("This exam setup is invalid. Choose a new mix.");
  }
  return value;
}

const presetKey = "trivium.exam-presets.v1";

function loadPresets() {
  try {
    const list = JSON.parse(localStorage.getItem(presetKey) || "[]");
    return list.map(parseConfig);
  } catch {
    return [];
  }
}

function displayPresets(list, title = "") {
  presets = list;
  const select = byId("exam-presets");
  select.replaceChildren(new Option("New exam", ""), ...list.map(p => new Option(p.title, p.title)));
  select.value = list.some(p => p.title === title) ? title : "";
  byId("exam-delete").hidden = !select.value;
}

function savePresets(list, title) {
  try {
    localStorage.setItem(presetKey, JSON.stringify(list));
    displayPresets(list, title);
    status(title ? "Preset saved on this device." : "Preset removed.");
  } catch {
    status("This browser couldn’t save your presets. You can still copy the setup link.", true);
  }
}

function readConfig() {
  const draws = [...rows.children].map(row => ({
    category: row.querySelector(".exam-category").value,
    source: Number(row.querySelector(".exam-source").value) || null,
    count: Number(row.querySelector("input").value),
  }));
  return {
    title: form.elements.examTitle.value.trim(), draws,
    minutes: Number(form.elements.minutes.value),
    passMark: Number(form.elements.passMark.value),
    ...Object.fromEntries(controls.map(key => [key, form.elements[key].checked])),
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
    updateTotals();
  });
  row.querySelector("button").addEventListener("click", () => {
    row.remove();
    clearStatus();
    updateTotals();
    byId("exam-add").focus();
  });
  rows.append(row);
  return category;
}

function clearStatus() {
  byId("exam-link").hidden = true;
  status();
}

function updateTotals() {
  const { draws, passMark, instantFeedback, minutes } = readConfig();
  const total = draws.reduce((sum, d) => sum + d.count, 0);
  rollNumber(byId("exam-count"), total, total === 1 ? " question" : " questions");
  rollNumber(byId("exam-target"), Math.ceil(total * passMark / 100), " correct to pass");
  byId("exam-timing").textContent = minutes ? "Auto-submits at zero. Set 0 for untimed." : "Untimed";
  byId("exam-feedback-hint").hidden = !instantFeedback;
  byId("exam-add").disabled = draws.length >= 100 || !categories.length;
  for (const [i, row] of [...rows.children].entries()) {
    const d = draws[i];
    const category = available.find(c => c.id === d.category);
    const reserved = draws.reduce((sum, other, j) =>
      j !== i && other.category === d.category && (!d.source || other.source === d.source) ? sum + other.count : sum, 0);
    const capacity = d.source ? category?.sourceCounts?.[d.source] : category?.questionCount;
    const limit = Math.max(0, Math.min(1000, (capacity ?? 0) - reserved));
    row.querySelector("button").disabled = draws.length === 1;
    const input = row.querySelector("input");
    input.max = limit;
    input.setCustomValidity(limit ? "" : "No questions available. Adjust your filters or sources.");
    row.toggleAttribute("data-invalid", !input.validity.valid);
    rollNumber(row.querySelector(".exam-limit"), limit, " available");
  }
}

function busy(value) {
  form.querySelector(".exam-content").inert = value;
  byId("exam-generate").disabled = value;
  dialog.querySelector(".exam-x").disabled = generating;
  form.setAttribute("aria-busy", String(value));
}

async function filterSources(message = "") {
  const ticket = ++requestNumber;
  const { missedOnly, excludeRecent } = readConfig();
  busy(true);
  status("Counting questions…");
  try {
    if (missedOnly || excludeRecent) {
      const player = currentPlayer() ?? await actions.ensurePlayer();
      if (!player) throw new Error("Sign in to filter by your previous answers.");
      const data = await requestJson("/api/exams/sources?" + new URLSearchParams({ missedOnly, excludeRecent }),
        { apiKey: player.apiKey });
      if (ticket !== requestNumber) return;
      available = data;
    } else {
      available = categories;
    }
    status(available.some(c => c.questionCount) ? message : "No matching questions. Try adjusting your filters.");
  } catch (error) {
    if (ticket !== requestNumber) return;
    form.elements.missedOnly.checked = form.elements.excludeRecent.checked = false;
    available = categories;
    status(error.message || "Couldn't load your previous answers.", true);
  } finally {
    if (ticket === requestNumber) {
      busy(false);
      updateTotals();
    }
  }
}

function loadSetup(config, message) {
  form.reset();
  rows.replaceChildren();
  available = categories;
  displayPresets(loadPresets(), config?.title);
  if (config) {
    form.elements.examTitle.value = config.title;
    form.elements.minutes.value = config.minutes;
    form.elements.passMark.value = config.passMark;
    for (const key of controls) form.elements[key].checked = config[key];
    for (const draw of config.draws) addRow(draw);
  } else {
    const current = categories.find(c => c.id === byId("category").value && c.questionCount)
        ?? categories.find(c => c.id === "OS" && c.questionCount);
    addRow(current && { category: current.id, count: Math.min(10, current.questionCount) });
  }
  byId("exam-link").hidden = true;
  return filterSources(message);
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
    if (error.status === 409) await filterSources();
    status(error.message || "Choose a player to start your exam.", true);
  } finally {
    generating = false;
    busy(false);
  }
}

async function copyLink() {
  if (!form.reportValidity()) return;
  const bytes = new TextEncoder().encode(JSON.stringify(readConfig()));
  const url = new URL("/play/index.html", location.origin);
  url.searchParams.set("exam", btoa(String.fromCharCode(...bytes)));
  try {
    await navigator.clipboard.writeText(url.href);
    status("Setup link copied. Each player draws their own questions.");
  } catch {
    const input = byId("exam-link");
    input.value = url.href;
    input.hidden = false;
    input.focus();
    input.select();
    status("Copy the selected setup link.");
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
  form.addEventListener("input", () => {
    clearStatus();
    updateTotals();
  });
  form.addEventListener("submit", generate);
  byId("exam-add").addEventListener("click", () => {
    clearStatus();
    addRow().focus();
    updateTotals();
  });
  byId("exam-presets").addEventListener("change", event => {
    loadSetup(presets.find(p => p.title === event.target.value));
  });
  for (const key of ["missedOnly", "excludeRecent"]) {
    form.elements[key].addEventListener("change", () => filterSources());
  }
  byId("exam-save").addEventListener("click", () => {
    if (!form.reportValidity()) return;
    const config = readConfig();
    if (!config.title) {
      status("Name this exam to save a preset.", true);
      return form.elements.examTitle.focus();
    }
    savePresets([config, ...presets.filter(p => p.title !== config.title)], config.title);
  });
  byId("exam-delete").addEventListener("click", () => {
    savePresets(presets.filter(p => p.title !== byId("exam-presets").value), "");
  });
  byId("exam-share").addEventListener("click", copyLink);
  if (share !== null) {
    const url = new URL(location.href);
    url.searchParams.delete("exam");
    history.replaceState(null, "", url);
    try {
      const json = new TextDecoder().decode(Uint8Array.from(atob(share), char => char.charCodeAt(0)));
      openExam(parseConfig(JSON.parse(json)), "Shared exam loaded. Adjust the setup or generate a fresh attempt.");
    } catch {
      openExam(null, "Invalid setup link. Choose a new mix.");
    }
  }
}
