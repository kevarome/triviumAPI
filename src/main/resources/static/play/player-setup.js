import { startLabel } from "./daily-round.js";
import { currentPlayer, rememberPlayer, requestJson, saveRound } from "./quiz-session.js";

const byId = id => document.getElementById(id);
const usernameInput = byId("username");
const keyInput = byId("player-key");
const categorySelect = byId("category");
let busy = false;

export async function refreshCategories() {
  const status = byId("category-status");
  try {
    const categories = await requestJson("/api/quiz/categories");
    const selected = categorySelect.value;
    const available = categories
      .filter(category => category.questionCount > 0)
      .map(category => new Option(category.label, category.id));
    categorySelect.replaceChildren(new Option("Mixed", ""), ...available);
    if (available.some(option => option.value === selected)) {
      categorySelect.value = selected;
    }
    status.textContent = "";
  } catch {
    categorySelect.replaceChildren(new Option("Mixed", ""));
    status.textContent = "Couldn’t load categories. Mixed is selected.";
  }
}

export function renderPlayerSetup(message = "") {
  const player = currentPlayer();
  byId("username-field").hidden = Boolean(player);
  usernameInput.disabled = Boolean(player);
  byId("returning-player").hidden = !player;
  byId("returning-name").textContent = player?.username || "";
  byId("switch-player").hidden = !player;
  byId("key-login").hidden = Boolean(player);
  byId("key-login").open = false;
  byId("saved-key-output").hidden = true;
  byId("saved-key-output").value = "";
  byId("start-error").textContent = message;
  byId("key-error").textContent = "";
  keyInput.value = "";
}

function setBusy(value) {
  busy = value;
  for (const id of ["start-button", "use-key", "switch-player", "count-field", "category", "play-mode"]) {
    byId(id).disabled = value;
  }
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
  byId("copy-key").addEventListener("click", copyPlayerKey);
  byId("switch-player").addEventListener("click", () => {
    rememberPlayer(null);
    saveRound(null, "practice");
    saveRound(null, "daily");
    usernameInput.value = "";
    byId("copy-key").textContent = "Copy key";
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
    const length = byId("count-field").querySelector(":checked").value;
    const category = categorySelect.value || null;
    const mode = byId("play-mode").querySelector("input:checked").value;
    const label = byId("start-button").querySelector("[data-label]");
    label.textContent = "Starting quiz…";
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
      const settings = length === "all" ? { all: true } : { count: Number(length) };
      const body = mode === "daily" ? {} : { ...settings, category };
      const quiz = await requestJson(endpoint, { apiKey: player.apiKey, body });
      onStarted(player, quiz);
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
      label.textContent = startLabel(mode);
      setBusy(false);
    }
  });
}
