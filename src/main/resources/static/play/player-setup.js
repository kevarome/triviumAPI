import { startLabel } from "./daily-round.js?v=glint";
import { setDeckDepth } from "./deck-depth.js";
import { rollNumber } from "./rolling-count.js";
import { paintIcon } from "./category-label.js";
import { replayCategoryConstellation, showCategoryConstellation } from "./category-sky.js?v=category-hand";
import { bindCategoryDeck, deckCategory, setDeckCategories, setDeckEnabled,
  syncDeckCategory } from "./category-deck.js?v=riffle";
import { setStartLabel } from "./button-label.js";
import { currentPlayer, rememberPlayer, requestJson, saveRound } from "./quiz-session.js?v=round-controls";

const byId = id => document.getElementById(id);
const usernameInput = byId("username");
const keyInput = byId("player-key");
const categorySelect = byId("category");
const countField = byId("count-field");
const roundLength = () => countField.querySelector(":checked").value;
const advanced = byId("advanced-settings");
const profile = byId("key-settings");
const modeSelect = byId("play-mode");
const sourceFilters = [
  { category: "ISA", field: byId("isa-quizzes"), container: byId("isa-quiz-options"), key: "isaQuizzes",
    labels: Array.from({ length: 13 }, (_, index) => `Quiz ${index + 1}`) },
  { category: "OS", field: byId("os-exams"), container: byId("os-exam-options"), key: "osExams",
    labels: ["Quiz 1", "Quiz 2", "Quiz 3", "Midterm", "Final"] },
  { category: "OS_LECTURES", field: byId("os-lectures"), container: byId("os-lecture-options"), key: "osLectures",
    labels: Array.from({ length: 11 }, (_, index) => `Lecture ${index + 1}`) },
];
const mixedCategories = byId("mixed-categories");
const mixedOptions = byId("mixed-category-options");
const questionCount = byId("round-question-count");
let catalog = null;
let busy = false;
let setupPlayer;
let pendingSetup = null;
const setupKey = username => username ? "trivium.practice.v1." + username : "trivium.guest-setup.v1";

function rememberPractice() {
  if (selectedMode() !== "practice" || !catalog) return;
  // Keep each category's source choices, even when a shorter round hides its controls.
  const setup = {
    category: categorySelect.value, count: roundLength(), instantFeedback: byId("instant-feedback").checked,
  };
  const mixed = selectedMixedCategories();
  if (mixed.length && mixed.length !== catalog.size) setup.categories = mixed;
  for (const { field, key } of sourceFilters) setup[key] = selectedSources(field);
  try {
    localStorage.setItem(setupKey(currentPlayer()?.username), JSON.stringify(setup));
  } catch {
    // The live controls still work when browser storage is unavailable.
  }
}

function applyPendingSetup() {
  if (!pendingSetup || !catalog) return;
  const setup = pendingSetup;
  pendingSetup = null;
  categorySelect.value = catalog.has(setup.category) ? setup.category : "";
  const included = Array.isArray(setup.categories) ? setup.categories.filter(id => catalog.has(id)) : [];
  for (const input of mixedOptions.querySelectorAll("input")) {
    input.checked = !included.length || included.includes(input.value);
  }
  for (const { category, container, key } of sourceFilters) {
    const available = catalog.get(category)?.sourceCounts;
    for (const input of container.querySelectorAll("input")) {
      input.checked = available?.[input.value] > 0
        && Array.isArray(setup[key]) && setup[key].includes(Number(input.value));
    }
  }
}

function restorePractice(username) {
  // Re-entering the welcome screen (including a Daily toggle) keeps unsent edits.
  if (setupPlayer === username) return;
  setupPlayer = username;
  let setup;
  try {
    setup = JSON.parse(localStorage.getItem(setupKey(username)));
  } catch {
    // Treat missing or invalid preferences as a first visit.
  }
  if (username && !setup) return;
  const size = String(setup?.count);
  const lengths = [...countField.querySelectorAll("input")];
  (lengths.find(input => input.value === size) ?? lengths.find(input => input.defaultChecked)).checked = true;
  byId("instant-feedback").checked = setup?.instantFeedback === true;
  advanced.open = false;
  pendingSetup = setup ?? {};
  applyPendingSetup();
}

function selectedMode() {
  return modeSelect.querySelector("input:checked").value;
}

export function flashSettings() {
  const category = categorySelect.value || null;
  const count = roundLength() === "all" ? null : Number(roundLength());
  const filter = sourceFilters.find(item => item.category === category);
  const numbers = !count && filter ? selectedSources(filter.field) : [];
  const categories = category ? null : selectedMixedCategories();
  return { category, categories, count, sourceNumbers: numbers.length ? numbers : null };
}

function selectedMixedCategories() {
  return Array.from(mixedOptions.querySelectorAll("input:checked"), input => input.value);
}

function selectedSources(field) {
  return Array.from(field.querySelectorAll("input:checked"), input => Number(input.value));
}

function updateRoundCount(event) {
  const practice = selectedMode() === "practice";
  const category = categorySelect.value;
  const source = sourceFilters.find(filter => filter.category === category && !filter.field.hidden);
  const selected = source ? selectedSources(source.field) : [];
  advanced.hidden = !practice || (!source && mixedCategories.hidden);
  if (!advanced.hidden) {
    const total = source ? source.labels.length : mixedOptions.childElementCount;
    const active = source ? selected.length || total : selectedMixedCategories().length;
    rollNumber(byId("source-summary"), active, active === total ? "" : " of " + total, active === total ? "All " : "");
  }
  questionCount.hidden = !catalog || !practice;
  if (questionCount.hidden) {
    setDeckDepth(practice ? Number(roundLength()) || 3 : 5);
    return;
  }
  let available;
  if (category) {
    const entry = catalog.get(category);
    available = selected.length
      ? selected.reduce((total, number) => total + (entry.sourceCounts?.[number] ?? 0), 0)
      : entry.questionCount;
  } else {
    const categories = mixedCategories.hidden ? [...catalog.keys()] : selectedMixedCategories();
    available = categories.reduce((total, id) => total + catalog.get(id).questionCount, 0);
  }
  const count = roundLength() === "all" ? available : Math.min(available, Number(roundLength()));
  setDeckDepth(count, available, event?.currentTarget === countField);
  rollNumber(questionCount, count, count === 1 ? " question" : " questions");
}

function updateCategorySelectors(event) {
  const practice = selectedMode() === "practice";
  if (practice) syncDeckCategory(categorySelect.value);
  byId("welcome-screen").dataset.category = practice ? categorySelect.value : "";
  paintIcon(byId("category-field"), categorySelect.value);
  setDeckEnabled(!busy && Boolean(catalog?.size));
  for (const { category, field } of sourceFilters) {
    field.hidden = !practice || categorySelect.value !== category || roundLength() !== "all";
    field.disabled = busy || field.hidden;
  }
  mixedCategories.hidden = !practice || categorySelect.value !== "" || !mixedOptions.childElementCount;
  mixedCategories.disabled = busy || mixedCategories.hidden;
  showCategoryConstellation(practice ? categorySelect.value : deckCategory());
  updateRoundCount(event);
}

function updateCategorySelection() {
  updateCategorySelectors();
  replayCategoryConstellation(deckCategory());
}

function categoryCheckbox(value, text, checked = false) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = value;
  input.checked = checked;
  label.append(input, text);
  return label;
}

export async function refreshCategories() {
  const status = byId("category-status");
  try {
    const categories = await requestJson("/api/quiz/categories");
    const selected = categorySelect.value;
    const active = categories.filter(category => category.questionCount > 0);
    catalog = new Map(active.map(category => [category.id, category]));
    const available = active.map(category => new Option(category.label, category.id));
    const previous = new Map(Array.from(mixedOptions.querySelectorAll("input"), input => [input.value, input.checked]));
    mixedOptions.replaceChildren(...available.map(option =>
      categoryCheckbox(option.value, option.text, previous.get(option.value) ?? true)));
    categorySelect.replaceChildren(new Option("Mixed", ""), ...available);
    if (available.some(option => option.value === selected)) {
      categorySelect.value = selected;
    }
    setDeckCategories(active);
    applyPendingSetup();
    const url = new URL(location.href);
    const target = url.searchParams.get("category");
    if (target && catalog.has(target)) {
      categorySelect.value = target;
      const source = Number(url.searchParams.get("source"));
      const group = sourceFilters.find(item => item.category === target);
      const box = catalog.get(target).sourceCounts?.[source] > 0
        ? group?.container.querySelector(`input[value="${source}"]`) : null;
      group?.container.querySelectorAll("input").forEach(input => input.checked = input === box);
      if (box) {
        countField.querySelector('input[value="all"]').checked = true;
        advanced.open = true;
      }
      url.searchParams.delete("category");
      url.searchParams.delete("source");
      history.replaceState(null, "", url);
    }
    status.textContent = "";
  } catch {
    catalog = null;
    categorySelect.replaceChildren(new Option("Mixed", ""));
    setDeckCategories([]);
    status.textContent = "Couldn’t load categories. Mixed is selected.";
  }
  updateCategorySelectors();
  document.dispatchEvent(new Event("categories-ready"));
}

export function renderPlayerSetup(message = "") {
  const player = currentPlayer();
  restorePractice(player?.username ?? null);
  byId("username-field").hidden = Boolean(player);
  usernameInput.disabled = Boolean(player);
  byId("returning-player").hidden = !player;
  byId("returning-name").textContent = player?.username || "";
  byId("profile-name").textContent = player?.username || "";
  byId("player-initial").textContent = Array.from(player?.username || "")[0]?.toUpperCase() || "";
  profile.querySelector("summary").setAttribute("aria-label", `Player settings for ${player?.username || ""}`);
  byId("key-settings").open = false;
  byId("key-login").hidden = Boolean(player);
  byId("key-login").open = false;
  byId("saved-key-output").hidden = true;
  byId("saved-key-output").value = "";
  byId("copy-key").textContent = "Copy key";
  byId("start-error").textContent = message;
  byId("key-error").textContent = "";
  keyInput.value = "";
  updateCategorySelectors();
  document.dispatchEvent(new Event("player-ready"));
}

function setBusy(value) {
  busy = value;
  for (const id of ["start-button", "use-key", "switch-player", "count-field", "category", "play-mode", "instant-feedback"]) {
    byId(id).disabled = value;
  }
  updateCategorySelectors();
}

async function copyPlayerKey() {
  const key = currentPlayer()?.apiKey;
  if (!key) return;
  try {
    await navigator.clipboard.writeText(key);
    byId("notice").textContent = "Player key copied.";
    byId("copy-key").textContent = "Copied";
  } catch {
    const output = byId("saved-key-output");
    output.value = key;
    output.hidden = false;
    output.select();
    byId("notice").textContent = "Your player key is selected. Copy it to keep it.";
  }
}

export function bindPlayerSetup(onStarted) {
  document.addEventListener("click", event => {
    if (!profile.contains(event.target)) profile.open = false;
  });
  profile.addEventListener("keydown", event => {
    if (event.key === "Escape" && profile.open) {
      profile.open = false;
      profile.querySelector("summary").focus();
    }
  });
  for (const { container, labels } of sourceFilters) {
    container.replaceChildren(...labels.map((label, index) => categoryCheckbox(index + 1, label)));
    container.addEventListener("change", updateRoundCount);
  }
  for (const control of [countField, modeSelect]) {
    control.addEventListener("change", updateCategorySelectors);
  }
  categorySelect.addEventListener("change", updateCategorySelection);
  byId("start-form").addEventListener("change", event => {
    if (event.target.closest("#category, #count-field, #advanced-settings, #instant-feedback")) rememberPractice();
  });
  bindCategoryDeck(category => {
    if (selectedMode() === "practice") categorySelect.value = category;
    updateCategorySelection();
    rememberPractice();
  });
  mixedOptions.addEventListener("change", updateRoundCount);
  byId("copy-key").addEventListener("click", copyPlayerKey);
  byId("switch-player").addEventListener("click", () => {
    rememberPlayer(null);
    for (const mode of ["practice", "daily", "challenge", "retry", "archive", "review", "exam", "bookmarks"]) saveRound(null, mode);
    usernameInput.value = "";
    renderPlayerSetup();
    usernameInput.focus();
  });

  byId("key-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    const apiKey = keyInput.value.trim();
    if (!apiKey) {
      byId("key-error").textContent = "Enter your player key.";
      keyInput.focus();
      return;
    }
    setBusy(true);
    byId("key-error").textContent = "";
    try {
      const { username } = await requestJson("/api/auth/me", { apiKey });
      rememberPlayer({ username, apiKey });
      renderPlayerSetup();
      byId("notice").textContent = `Signed in as ${username}.`;
    } catch (error) {
      byId("key-error").textContent = error.status === 401 ? "That player key wasn’t recognized." : error.message;
    } finally {
      setBusy(false);
    }
    if (currentPlayer()) byId("start-button").focus();
  });

  byId("start-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    const username = usernameInput.value.trim();
    if (!currentPlayer() && !username) {
      byId("start-error").textContent = "Enter a player name.";
      usernameInput.focus();
      return;
    }
    const size = roundLength();
    const category = categorySelect.value || null;
    const mode = selectedMode();
    const instantFeedback = mode === "practice" && byId("instant-feedback").checked;
    const settings = size === "all" ? { all: true } : { count: Number(size) };
    for (const { field, key } of sourceFilters) {
      const selected = field.hidden ? [] : selectedSources(field);
      if (selected.length) settings[key] = selected;
    }
    const categories = mixedCategories.hidden ? null : selectedMixedCategories();
    if (categories?.length === 0) {
      advanced.open = true;
      byId("start-error").textContent = "Choose at least one category.";
      mixedOptions.querySelector("input").focus();
      return;
    }
    setStartLabel("Starting quiz…");
    setBusy(true);
    byId("start-error").textContent = "";
    try {
      if (!currentPlayer()) {
        const player = await requestJson("/api/auth/register", { body: { username } });
        rememberPlayer(player);
        renderPlayerSetup();
      }
      const player = currentPlayer();
      const endpoint = mode === "daily" ? "/api/daily/start" : "/api/quiz/start";
      if (categories) settings.categories = categories;
      const body = mode === "daily" ? {} : { ...settings, category };
      const quiz = await requestJson(endpoint, { apiKey: player.apiKey, body });
      if (mode === "practice") rememberPractice();
      onStarted(player, quiz, instantFeedback, body);
    } catch (error) {
      if (error.status === 401) {
        rememberPlayer(null);
        renderPlayerSetup("Your saved key wasn’t recognized. Enter an existing player key or choose a new name.");
      } else if (error.status === 409 && !currentPlayer()) {
        byId("start-error").textContent = "That name is already registered. Use your player key below or choose another name.";
      } else if (error.status === 409) {
        byId("start-error").textContent = error.message;
        if (mode === "practice") refreshCategories();
      } else {
        byId("start-error").textContent = error.message;
      }
    } finally {
      setStartLabel(startLabel(mode));
      setBusy(false);
    }
  });
}
