import { saveRound } from "./quiz-session.js?v=round-controls";

const byId = id => document.getElementById(id);
const focusButton = byId("focus-mode");
const clearButton = byId("clear-answer");
const choices = byId("choices");

function applyShortcuts() {
  for (const [id, key] of [["flag-question", "F"], ["next-button", "Enter"],
    ["exam-overview", "G"], ["exam-previous", "P"]]) {
    if (document.body.hasAttribute("data-play-keys")) byId(id).setAttribute("aria-keyshortcuts", key);
    else byId(id).removeAttribute("aria-keyshortcuts");
  }
  for (const [index, input] of [...choices.elements].entries()) setAnswerShortcut(input, index);
}

export function setAnswerShortcut(input, index) {
  if (document.body.hasAttribute("data-play-keys") && index < 9) input.setAttribute("aria-keyshortcuts", String(index + 1));
  else input.removeAttribute("aria-keyshortcuts");
}

function renderFocus(enabled) {
  document.body.toggleAttribute("data-focus-mode", enabled);
  focusButton.setAttribute("aria-pressed", String(enabled));
  focusButton.title = enabled ? "Leave focus mode (Esc)" : "Focus mode";
  focusButton.querySelector("span").textContent = enabled ? "Leave focus" : "Focus";
}

export function renderControls(round, playing) {
  renderFocus(playing && !!round.focusMode);
  if (!playing) {
    for (const panel of document.querySelectorAll(".play-dialog[open]")) panel.close();
  } else {
    byId("shortcut-count").textContent = Math.min(9, round.questions[round.index].choices.length);
  }
}

export function renderClearAnswer(round) {
  clearButton.hidden = false;
  clearButton.disabled = choices.disabled || round.answers[round.index] === null;
}

export function bindPlayControls(getRound) {
  applyShortcuts();
  byId("keys-setting").addEventListener("change", applyShortcuts);

  focusButton.onclick = () => {
    const round = getRound();
    if (!round || round.result) return;
    round.focusMode = !round.focusMode;
    renderFocus(round.focusMode);
    saveRound(round);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  // Use the same change path for clearing, clicks and shortcuts. This also updates exam checkpoints.
  clearButton.onclick = () => {
    if (choices.disabled) return;
    const selected = choices.querySelector("input:checked");
    if (!selected) return;
    for (const input of choices.elements) input.checked = false;
    selected.dispatchEvent(new Event("change", { bubbles: true }));
    selected.focus({ preventScroll: true });
  };
  choices.addEventListener("click", event => {
    const round = getRound();
    const input = event.target;
    if (choices.disabled || !round || !input.matches('input[type="radio"]')) return;
    // A radio input is already checked by the time the click event fires.
    if (round.answers[round.index] !== Number(input.value)) return;
    input.checked = false;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey
        || document.querySelector("dialog[open]") || event.target.closest(
          'textarea, select, [contenteditable], input:not([name="answer"])')) return;
    if (event.key === "Escape" && document.body.hasAttribute("data-focus-mode")) {
      focusButton.click();
      return;
    }
    if (!document.body.hasAttribute("data-play-keys")) return;
    const round = getRound();
    if (!round || round.result || byId("question-screen").hidden || byId("exit-quiz").disabled) return;
    const pressed = event.key.toLowerCase();
    if (pressed === "enter" && event.target.closest("a, button:not(#next-button), summary, [role=button]")) return;
    let button;
    if (/^[1-9]$/.test(pressed) && !choices.disabled) {
      button = choices.elements[Number(pressed) - 1];
    } else if (pressed === "enter") button = byId("next-button");
    else if (pressed === "f" && !round.sent) button = byId("flag-question");
    else if (round.mode === "exam" && !round.sent) {
      button = { p: byId("exam-previous"), n: byId("next-button"), g: byId("exam-overview") }[pressed];
    }
    if (!button) return;
    event.preventDefault();
    if (event.repeat || button.disabled) return;
    if (button.name === "answer") {
      button.focus({ preventScroll: true });
      button.closest(".answer").scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    button.click();
  });
}
