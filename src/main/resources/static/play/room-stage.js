import { renderQuestionContent } from "./question-content.js?v=focus";
import { motionLevel, subtleFade } from "./motion-preference.js";
import { cue } from "./play-cues.js";
import { renderStandings, showPodium } from "./room-standings.js";

const el = id => document.getElementById(id);
const answers = el("answers");
let deadline = 0;
let tick;

export function selectedChoices() {
  return Array.from(answers.querySelectorAll("input:checked"), input => Number(input.value));
}

function updateClock() {
  clearTimeout(tick);
  if (!deadline || document.hidden) return;
  const ms = Math.max(0, deadline - performance.now());
  const seconds = Math.ceil(ms / 1000);
  el("time-left").textContent = seconds + "s";
  el("time-left").toggleAttribute("data-urgent", seconds <= 5);
  el("time-track").firstElementChild.style.transform = "scaleX(" + seconds / Number(el("time-track").dataset.seconds) + ")";
  if (ms > 0) tick = setTimeout(updateClock, ms - (seconds - 1) * 1000 + 10);
  else {
    answers.disabled = el("lock").disabled = true;
    el("status").textContent = "Time’s up";
  }
}
document.addEventListener("visibilitychange", updateClock);

function deal(question) {
  renderQuestionContent(el("prompt"), question.text);
  answers.replaceChildren();
  for (const [i, choice] of question.choices.entries()) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = question.multiple ? "checkbox" : "radio";
    input.name = "answer";
    input.value = choice.id;
    const key = document.createElement("b");
    key.textContent = String.fromCharCode(65 + i);
    const text = document.createElement("span");
    renderQuestionContent(text, choice.text);
    label.append(input, key, text);
    answers.append(label);
  }
  answers.toggleAttribute("data-wide", question.choices.some(c => c.text.length > 46 || c.text.includes("\n")));
  if (motionLevel() === "full") {
    answers.animate([{ opacity: .35, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
      { duration: 340, easing: "ease-out" });
  } else subtleFade(answers);
}

function displayQuestion(state, fresh) {
  const { question, mine, correct, number, total, players } = state;
  const reveal = state.phase === "REVEAL";
  if (fresh) deal(question);
  el("round-label").textContent = question.categoryLabel + " · " + number + " of " + total;
  el("instructions").textContent = reveal ? "✓ marks the correct choices. Player counts include all selections."
    : question.multiple ? "Select all that apply, then lock your answer." : "Choose one, then lock your answer.";
  answers.disabled = Boolean(mine) || reveal || deadline <= performance.now();
  el("time-track").hidden = el("time-left").hidden = reveal;
  el("explanation").hidden = !reveal || !state.explanation;
  el("explanation").textContent = state.explanation || "";
  for (const label of answers.children) {
    const input = label.querySelector("input");
    const id = Number(input.value);
    if (mine || reveal) input.checked = mine?.includes(id) ?? false;
    if (!reveal) continue;
    const votes = players.filter(p => p.choices.includes(id)).length;
    const result = document.createElement("small");
    const right = correct.includes(id);
    label.dataset.outcome = right ? "right" : input.checked ? "missed" : "other";
    result.textContent = [right ? "✓ Correct" : input.checked ? "× Incorrect" : "",
      input.checked ? "Your pick" : "", votes + (votes === 1 ? " player" : " players")].filter(Boolean).join(" · ");
    label.append(result);
  }
}

el("see-board").onclick = () => {
  el("board-title").focus({ preventScroll: true });
  el("board-title").scrollIntoView({ block: "start", behavior: motionLevel() === "full" ? "smooth" : "instant" });
};

export function updateButtons(state, busy) {
  el("advance").disabled = busy || (state.phase === "LOBBY" && state.players.length < 2);
  el("lock").disabled = busy || answers.disabled || !selectedChoices().length;
  el("leave").disabled = busy;
}

export function drawRoom(state, previous, me) {
  const { code, category, seconds, number, total, phase, mine, answered, players } = state;
  const lobby = phase === "LOBBY";
  const asking = phase === "QUESTION";
  const reveal = phase === "REVEAL";
  const final = phase === "FINISHED";
  const host = state.host === me;
  const fresh = number !== previous?.number;
  const changed = fresh || phase !== previous?.phase;
  const remaining = total - number;

  el("entry").hidden = true;
  el("room").hidden = false;
  el("lobby").hidden = !lobby;
  el("round").hidden = !asking && !reveal;
  el("finish").hidden = !final;
  el("actions").hidden = final;
  el("leave").textContent = final ? "Back to play" : lobby && host ? "Close room" : "Leave room";
  el("room-label").textContent = asking || reveal ? "Room " + code + (reveal ? " · Answer reveal" : " · Live")
    : (lobby ? "Lobby" : "Room " + code) + " · " + category + " · "
      + total + (total === 1 ? " question" : " questions") + " · " + seconds + "s";
  el("lock").hidden = !asking || Boolean(mine);
  el("see-board").hidden = !reveal;
  el("advance").hidden = !host || final;
  el("advance").className = "action " + (asking ? "secondary" : "primary");
  el("advance").textContent = lobby ? "Start game →" : asking ? "Close question" : remaining ? "Next question →" : "Show podium →";
  el("progress-note").textContent = lobby ? (host ? "Invite up to 63 others" : "Waiting for the host")
    : reveal && !host ? "Waiting for the host"
    : answered + " of " + players.length + " answered";
  el("status").textContent = lobby ? players.length + (players.length === 1 ? " player here" : " players here")
    : asking ? (mine ? "Answer locked" : "Your turn")
    : !mine ? "No answer" : mine.length === state.correct?.length && mine.every(id => state.correct.includes(id))
      ? "Correct · +1 point" : "Incorrect · 0 points";

  if (changed) {
    deadline = asking ? performance.now() + Math.max(0, state.closesAt - state.serverTime) : 0;
    el("time-track").dataset.seconds = seconds;
    updateClock();
    if (asking) cue("deal");
    if (reveal) cue("snap");
    if (final) cue("finish");
  }
  if (asking || reveal) displayQuestion(state, fresh);
  if (final) showPodium(state, me);
  if (changed || lobby) renderStandings(state, me);
  if ((changed && !reveal) || !previous) {
    const title = lobby ? el("invite-code") : final ? el("finish").querySelector("h1") : el("prompt");
    if (!document.querySelector("dialog[open]")) title.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
}

answers.onchange = () => {
  cue("select");
  el("lock").disabled = !selectedChoices().length;
};
document.addEventListener("keydown", event => {
  if (el("round").hidden || answers.disabled || event.repeat || event.altKey || event.ctrlKey || event.metaKey
      || !document.body.hasAttribute("data-play-keys") || document.querySelector("dialog[open]")) return;
  if (/^[1-9]$/.test(event.key)) answers.children[Number(event.key) - 1]?.querySelector("input").click();
  if (event.key === "Enter" && !event.target.closest("button, a, summary, [role=button]")) {
    event.preventDefault();
    el("lock").click();
  }
});
