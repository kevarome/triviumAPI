import { currentPlayer, rememberPlayer, requestJson, saveRound } from "./play/quiz-session.js?v=round-controls";
import { motionLevel, onMotionChange, setMotionLevel } from "./play/motion-preference.js";
import { configureCues, cue } from "./play/play-cues.js";

const byId = id => document.getElementById(id);

// Shared account menu and settings dialog.
document.querySelector(".site-header .nav-links").insertAdjacentHTML("beforeend", `
  <button id="play-preferences" type="button" aria-label="Play settings and shortcuts" title="Play settings and shortcuts (?)"
          aria-haspopup="dialog" aria-controls="preferences-dialog">
    <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
    </svg>
    <span>Settings</span>
  </button>
  <div id="returning-player" hidden>
    <details id="key-settings">
      <summary><span id="player-initial" aria-hidden="true"></span><bdi id="returning-name"></bdi></summary>
      <div class="profile-menu">
        <span class="field-caption">Playing as</span>
        <bdi id="profile-name"></bdi>
        <a href="/profile/">My statistics ↗</a>
        <a href="/profile/#atlas">Star Atlas ↗</a>
        <button id="profile-preferences" type="button" aria-haspopup="dialog" aria-controls="preferences-dialog">Preferences</button>
        <p>Copy your key before switching players.</p>
        <div class="profile-actions">
          <button id="copy-key" class="text-button" type="button">Copy key</button>
          <button id="switch-player" class="text-button" type="button">Switch player</button>
        </div>
        <span id="key-notice" class="sr-only" role="status"></span>
        <input id="saved-key-output" aria-label="Your player key" readonly hidden>
      </div>
    </details>
  </div>
`);
document.querySelector("main").insertAdjacentHTML("beforeend", `
  <dialog id="preferences-dialog" class="study-dialog play-dialog" aria-labelledby="preferences-title">
    <button type="button" class="study-close" data-close aria-label="Close play settings">×</button>
    <p class="eyebrow">On this device</p>
    <h2 id="preferences-title">Play settings<span>.</span></h2>
    <fieldset id="appearance">
      <legend>Appearance</legend>
      <div class="theme-options"></div>
      <a href="/profile/#atlas">Equip unlocked category styles in Star Atlas ↗</a>
    </fieldset>
    <fieldset id="motion-controls">
      <legend>Motion</legend>
      <div>
        <label><input type="radio" name="motion" value="full">Full</label>
        <label><input type="radio" name="motion" value="subtle">Subtle</label>
        <label><input type="radio" name="motion" value="reduced">Reduced</label>
      </div>
      <p id="motion-description"></p>
    </fieldset>
    <label class="play-toggle">
      <span>Sounds<small>Paper shuffles, clicks and a finish chime</small></span>
      <input id="sound-setting" type="checkbox" role="switch">
    </label>
    <label class="play-toggle">
      <span>Haptics<small id="haptics-note">A light tap when a card lands</small></span>
      <input id="haptics-setting" type="checkbox" role="switch">
    </label>
    <label class="play-toggle">
      <span>Keyboard shortcuts<small>Press ? to open these settings</small></span>
      <input id="keys-setting" type="checkbox" role="switch">
    </label>
    <dl class="play-keys">
      <div><dt>Select or deselect</dt><dd><kbd>1</kbd> – <kbd>4</kbd></dd></div>
      <div><dt>Continue</dt><dd><kbd>Enter</kbd></dd></div>
      <div><dt>Flag for review</dt><dd><kbd>F</kbd></dd></div>
      <div><dt>Flip flashcard</dt><dd><kbd>Space</kbd></dd></div>
      <div><dt>Rate recall</dt><dd><kbd>1</kbd> – <kbd>4</kbd></dd></div>
      <div><dt>Exam back / next</dt><dd><kbd>P</kbd> <kbd>N</kbd></dd></div>
      <div><dt>Exam overview</dt><dd><kbd>G</kbd></dd></div>
    </dl>
    <p class="settings-tip">Select a choice again to undo it. Checked answers stay locked.</p>
    <button class="action primary" type="button" data-close>Done</button>
  </dialog>
`);

const profile = byId("key-settings");
const dialog = byId("preferences-dialog");
const notice = byId("key-notice");

function renderPlayerMenu() {
  const player = currentPlayer();
  byId("returning-player").hidden = !player;
  byId("returning-name").textContent = player?.username || "";
  byId("profile-name").textContent = player?.username || "";
  byId("player-initial").textContent = Array.from(player?.username || "")[0]?.toUpperCase() || "";
  profile.querySelector("summary").setAttribute("aria-label", `Player settings for ${player?.username || ""}`);
  byId("key-settings").open = false;
  byId("saved-key-output").hidden = true;
  byId("saved-key-output").value = "";
  byId("copy-key").textContent = "Copy key";
  notice.textContent = "";
}

async function copyPlayerKey() {
  const player = currentPlayer();
  const key = player?.apiKey;
  if (!key) return;
  try {
    await navigator.clipboard.writeText(key);
    if (player !== currentPlayer()) return;
    notice.textContent = "Player key copied.";
    byId("copy-key").textContent = "Copied";
  } catch {
    if (player !== currentPlayer()) return;
    const output = byId("saved-key-output");
    output.value = key;
    output.hidden = false;
    output.select();
    notice.textContent = "Your player key is selected. Copy it to keep it.";
  }
}

document.addEventListener("click", event => {
  if (!profile.contains(event.target) || event.target.closest(".profile-menu a")) profile.open = false;
});
profile.addEventListener("keydown", event => {
  if (event.key === "Escape" && profile.open) {
    profile.open = false;
    profile.querySelector("summary").focus();
  }
});
byId("copy-key").addEventListener("click", copyPlayerKey);
byId("switch-player").addEventListener("click", () => {
  rememberPlayer(null);
  for (const mode of ["practice", "daily", "challenge", "retry", "archive", "review", "exam", "bookmarks", "atlas"]) saveRound(null, mode);
  renderPlayerMenu();
  if (byId("welcome-screen")?.hidden === false) document.dispatchEvent(new Event("player-switched"));
  else location.assign("/play/");
});
document.addEventListener("player-ready", renderPlayerMenu);
renderPlayerMenu();

// Outside Play setup, request the latest counts only when Study opens.
document.querySelector('[aria-controls="nav-study"]').addEventListener("click", () => {
  const player = currentPlayer();
  if (!player || byId("nav-study").hidden || byId("welcome-screen")?.hidden === false) return;
  const load = (path, id, label) => {
    requestJson("/api/quiz/" + path, { apiKey: player.apiKey }).then(data => {
      if (currentPlayer() === player) byId(id).textContent = label(data);
    }).catch(() => {});
  };
  load("review", "review-count", ({ due }) => due ? due + " due now" : "All caught up");
  load("bookmarks", "bookmark-count", ({ length }) => length
    ? length + (length === 1 ? " saved question" : " saved questions") : "");
});

const key = "trivium.controls.v1";
let settings;
try { settings = JSON.parse(localStorage.getItem(key)); } catch { /* Storage is optional. */ }
const vibration = typeof navigator.vibrate === "function";
const options = {
  sound: settings?.sound === true,
  haptics: vibration && (settings?.haptics ?? matchMedia("(pointer: coarse)").matches),
  keys: settings?.keys !== false,
};

function renderMotion() {
  const value = motionLevel();
  dialog.querySelector('input[value="' + value + '"]').checked = true;
  byId("motion-description").textContent = {
    full: "Card flights, rolling numbers and star effects",
    subtle: "Short fades and small transitions",
    reduced: "Instant updates without decorative motion",
  }[value];
}

function applyOptions() {
  configureCues(options);
  document.body.toggleAttribute("data-play-keys", options.keys);
  for (const [name, value] of Object.entries(options)) byId(name + "-setting").checked = value;
}

if (!vibration) {
  byId("haptics-setting").disabled = true;
  byId("haptics-note").textContent = "Unavailable on this browser";
}
applyOptions();
renderMotion();
onMotionChange(renderMotion);
byId("play-preferences").onclick = () => dialog.showModal();
byId("profile-preferences").onclick = () => {
  const menu = byId("key-settings");
  menu.open = false;
  menu.querySelector("summary").focus({ preventScroll: true });
  dialog.showModal();
};
byId("motion-controls").onchange = event => setMotionLevel(event.target.value);
for (const name of Object.keys(options)) {
  byId(name + "-setting").onchange = event => {
    options[name] = event.target.checked;
    applyOptions();
    try { localStorage.setItem(key, JSON.stringify(options)); } catch { /* Keep session preferences. */ }
    if (name === "sound" && options.sound) cue("finish");
    if (name === "haptics" && options.haptics) cue("snap");
  };
}
for (const control of dialog.querySelectorAll("[data-close], a")) control.onclick = () => dialog.close();
document.addEventListener("keydown", event => {
  if (event.key !== "?" || event.repeat || !options.keys || event.defaultPrevented || event.isComposing
      || event.altKey || event.ctrlKey || event.metaKey || document.querySelector("dialog[open]")
      || event.target.closest('textarea, select, [contenteditable], input:not([name="answer"])')) return;
  event.preventDefault();
  dialog.showModal();
});
