import { bindBuilder } from "./exam-builder.js";
export { openExam } from "./exam-builder.js";

const byId = id => document.getElementById(id);
let actions, bar, review, prev, timer;
let timeoutSentFor;

const navigation = `
  <div id="exam-bar" hidden>
    <div>
      <strong id="exam-title"></strong>
      <span id="exam-answered"></span>
    </div>
    <span id="exam-time" role="timer" aria-label="Time remaining"></span>
    <button id="exam-overview" type="button" class="action secondary" aria-haspopup="dialog" aria-keyshortcuts="g">
      <span class="exam-grid-icon" aria-hidden="true"></span> Review
    </button>
  </div>`;

const reviewSheet = `
  <dialog id="exam-review" class="exam-dialog" aria-labelledby="exam-review-title">
    <div class="exam-header">
      <div>
        <p class="eyebrow">Before you submit</p>
        <h2 id="exam-review-title">Review exam<span>.</span></h2>
      </div>
      <button type="button" class="exam-x" aria-label="Close review">×</button>
    </div>
    <div class="exam-content">
      <div id="exam-filters" role="group" aria-label="Show questions">
        <button type="button" data-filter="all">All</button>
        <button type="button" data-filter="answered">Answered</button>
        <button type="button" data-filter="blank">Unanswered</button>
        <button type="button" data-filter="flagged">Flagged</button>
      </div>
      <div id="exam-grid" role="group" aria-label="Jump to question"></div>
      <p class="exam-note">Choose a number to return to that question. Green means answered. A gold flag marks a question for review.</p>
      <p class="exam-note exam-shortcuts"><kbd>P</kbd> Previous <kbd>N</kbd> Next <kbd>F</kbd> Flag <kbd>G</kbd> Review</p>
    </div>
    <div class="exam-footer">
      <p id="exam-warning"></p>
      <div class="exam-line">
        <button id="exam-return" type="button" class="action secondary">Keep working</button>
        <button id="exam-submit" type="button" class="action primary">Submit exam</button>
      </div>
    </div>
  </dialog>`;

function active() {
  const round = actions.getRound();
  return round?.mode === "exam" && !round.result && !byId("question-screen").hidden
    && !byId("exit-quiz").disabled ? round : null;
}

function jump(index) {
  const round = active();
  if (!round || round.sent || index < 0 || index >= round.questions.length) return;
  review.close();
  actions.goTo(index);
}

function showGrid(filter) {
  const round = active();
  if (!round || round.sent) return;
  const marked = new Set(round.marked);
  const answered = round.answers.filter(a => a !== null).length;
  const total = round.answers.length;
  const blank = total - answered;
  const labels = { all: "All " + total, answered: "Answered " + answered,
    blank: "Unanswered " + blank, flagged: "Flagged " + marked.size };
  for (const button of byId("exam-filters").children) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    button.textContent = labels[button.dataset.filter];
  }
  const grid = byId("exam-grid");
  const fragment = document.createDocumentFragment();
  round.answers.forEach((answer, index) => {
    const flagged = marked.has(index);
    if ((filter === "answered" && answer === null) || (filter === "blank" && answer !== null)
      || (filter === "flagged" && !flagged)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.index = index;
    button.textContent = index + 1;
    const label = "Question " + (index + 1) + (answer === null ? ", unanswered" : ", answered")
        + (flagged ? ", flagged" : "");
    button.setAttribute("aria-label", label);
    button.title = label;
    if (index === round.index) button.setAttribute("aria-current", "step");
    button.toggleAttribute("data-answered", answer !== null);
    button.toggleAttribute("data-flagged", flagged);
    fragment.append(button);
  });
  if (!fragment.childNodes.length) fragment.append("No questions in this view.");
  grid.replaceChildren(fragment);
  byId("exam-warning").textContent = (blank
    ? blank + " unanswered " + (blank === 1 ? "question counts" : "questions count") + " as incorrect."
    : "Every question has an answer.") + (marked.size ? " " + marked.size + " flagged." : "")
    + " Submission is final.";
  if (!review.open) review.showModal();
  review.querySelector(".exam-content").scrollTop = 0;
}

function send() {
  const round = active();
  if (!round) return;
  review.close();
  prev.disabled = byId("exam-overview").disabled = true;
  actions.submit();
}

export function examNext() {
  const round = active();
  if (!round) return;
  if (round.sent) return send();
  if (round.index + 1 === round.questions.length) return showGrid("all");
  jump(round.index + 1);
}

function updateTimer() {
  const round = actions.getRound();
  if (!round?.deadline || round.result || round.mode !== "exam") return;
  const seconds = Math.max(0, Math.ceil((Date.parse(round.deadline) - Date.now()) / 1000));
  const clock = byId("exam-time");
  clock.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  clock.toggleAttribute("data-urgent", seconds <= 60);
  if (seconds > 0 || round.sent || timeoutSentFor === round.sessionToken || !active()) return;
  timeoutSentFor = round.sessionToken;
  byId("exit-dialog").close();
  byId("image-viewer")?.close();
  send();
}

export function clearExam() {
  clearInterval(timer);
  timer = null;
  if (review?.open) review.close();
  if (bar) bar.hidden = prev.hidden = true;
}

export function renderExam(round) {
  if (!bar || round?.mode !== "exam" || round.result) return clearExam();
  bar.hidden = prev.hidden = false;
  prev.disabled = round.index === 0 || !!round.sent;
  byId("exam-title").textContent = round.title || "Custom exam";
  const answered = round.answers.filter(a => a !== null).length;
  byId("exam-answered").textContent = answered + "/" + round.answers.length + " answered · "
      + (round.marked?.length || 0) + " flagged";
  byId("exam-overview").disabled = !!round.sent;
  const next = byId("next-button");
  const blank = round.answers[round.index] === null;
  if (!round.sent) {
    next.disabled = false;
    next.querySelector("[data-label]").textContent =
      round.instantFeedback && !round.feedback && !blank ? "Check answer"
      : round.index === round.answers.length - 1 ? "Review exam" : blank ? "Skip" : "Next question";
  }
  clearInterval(timer);
  byId("exam-time").hidden = !round.deadline;
  if (round.deadline) {
    timer = setInterval(updateTimer, 1000);
    updateTimer();
  }
}

export function bindExam(callbacks) {
  actions = callbacks;
  bindBuilder(callbacks);
  byId("question-capture").insertAdjacentHTML("beforebegin", navigation);
  byId("game").insertAdjacentHTML("beforeend", reviewSheet);
  byId("next-button").insertAdjacentHTML("beforebegin",
    '<button id="exam-previous" type="button" class="action secondary" aria-keyshortcuts="p" hidden>← Previous</button>');
  review = byId("exam-review");
  bar = byId("exam-bar");
  prev = byId("exam-previous");
  prev.addEventListener("click", () => jump(actions.getRound().index - 1));
  byId("exam-overview").addEventListener("click", () => showGrid("all"));
  byId("exam-filters").addEventListener("click", event => {
    if (event.target.dataset.filter) showGrid(event.target.dataset.filter);
  });
  byId("exam-grid").addEventListener("click", event => {
    if (event.target.dataset.index != null) jump(Number(event.target.dataset.index));
  });
  review.querySelector(".exam-x").addEventListener("click", () => review.close());
  byId("exam-return").addEventListener("click", () => review.close());
  byId("exam-submit").addEventListener("click", send);
  document.addEventListener("visibilitychange", () => {
    if (!bar.hidden) updateTimer();
  });
}
