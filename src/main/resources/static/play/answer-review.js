import { renderQuestionContent } from "./question-content.js?v=focus";
import { attachQuestionTools } from "./question-tools.js";
import { motionLevel, onMotionChange } from "./motion-preference.js";

const list = document.getElementById("review-list");
const unavailable = document.getElementById("review-unavailable");
const toggle = document.getElementById("review-link");
const toggleLabel = toggle.querySelector("[data-review-label]");
const panel = document.getElementById("answer-review-panel");
const title = document.getElementById("review-title");
const strip = document.getElementById("result-strip");
const stripItems = document.getElementById("result-strip-items");
const filterBar = document.getElementById("review-filter-bar");
const filters = document.getElementById("review-filters");
const filterCount = document.getElementById("review-filter-count");
const filterEmpty = document.getElementById("review-filter-empty");
const unfoldEase = "cubic-bezier(.35, 0, .25, 1)";
const unfoldDuration = 400;
const reviewScrollLead = 40;

let expanded = false;
let panelAnimation;
let cardAnimations = [];
let activeFilter = "all";
let pendingReview;
let traceObserver;
let tracedItem;

function clearTrace() {
  traceObserver?.disconnect();
  traceObserver = undefined;
  tracedItem?.removeAttribute("data-traced");
  tracedItem = undefined;
}

function traceReviewItem(item) {
  tracedItem = item;
  if (!canAnimateReview() || !window.IntersectionObserver) {
    item.setAttribute("data-traced", "");
    return;
  }
  // A long review can take several frames to scroll to the requested question.
  traceObserver = new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting || observer !== traceObserver || tracedItem !== item) return;
    observer.disconnect();
    item.setAttribute("data-traced", "");
  }, { rootMargin: "0px 0px -32px 0px" });
  traceObserver.observe(item.querySelector(".review-item-heading"));
}

function cancelAnimations() {
  panelAnimation?.cancel();
  panelAnimation = undefined;
  for (const animation of cardAnimations) animation.cancel();
  cardAnimations = [];
}

function settlePanel() {
  panel.hidden = panel.inert = !expanded;
  panel.classList.remove("review-unfolding");
}

function scrollToTitle(behavior) {
  title.scrollIntoView({ block: "start", behavior });
}

function canAnimateReview() {
  return motionLevel() === "full" && typeof panel.animate === "function";
}

function revealCards(delay) {
  // Give the heading time to scroll into view before the first card arrives.
  cardAnimations = Array.from(list.children).filter(card => !card.hidden).slice(0, 6).map((card, index) => card.animate([
    { opacity: 0, transform: "translateY(16px) scale(.985)" },
    { opacity: 1, transform: "translateY(0) scale(1)" },
  ], { duration: 460, delay: delay + index * 85, fill: "backwards", easing: unfoldEase }));
}

function animatePanel(from, scrollOnOpen, reveal) {
  cancelAnimations();
  if (!canAnimateReview()) {
    settlePanel();
    if (scrollOnOpen) scrollToTitle("auto");
    return;
  }

  panel.classList.add("review-unfolding");
  const to = expanded ? panel.scrollHeight : 0;
  const animation = panel.animate([
    { height: `${from}px` },
    { height: `${to}px` },
  ], { duration: expanded ? unfoldDuration : 260, easing: unfoldEase });
  panelAnimation = animation;
  animation.onfinish = () => {
    if (panelAnimation !== animation) return;
    panelAnimation = undefined;
    settlePanel();
    if (scrollOnOpen && document.activeElement === title) scrollToTitle("smooth");
  };
  if (reveal) revealCards(scrollOnOpen ? unfoldDuration + reviewScrollLead : 120);
}

function setExpanded(open, moveFocus, unfold = true) {
  clearTrace();
  const from = panel.hidden ? 0 : panel.getBoundingClientRect().height;
  expanded = open;
  toggle.setAttribute("aria-expanded", String(open));
  toggleLabel.textContent = open ? "Hide review" : "Review answers";

  if (open) {
    buildReviewCards();
    panel.hidden = panel.inert = false;
    if (moveFocus) title.focus({ preventScroll: true });
  } else {
    if (panel.contains(document.activeElement)) toggle.focus();
    panel.inert = true;
  }
  if (unfold) animatePanel(from, open && moveFocus, open && !list.hidden);
  else {
    cancelAnimations();
    settlePanel();
  }
}

export function resetAnswerReview() {
  clearTrace();
  cancelAnimations();
  expanded = false;
  activeFilter = "all";
  pendingReview = undefined;
  list.replaceChildren();
  stripItems.replaceChildren();
  toggle.setAttribute("aria-expanded", "false");
  toggleLabel.textContent = "Review answers";
  settlePanel();
}

function applyReviewFilter(filter) {
  clearTrace();
  activeFilter = filter;
  for (const button of filters.children) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
  }
  let shown = 0;
  for (const item of list.children) {
    item.hidden = filter === "marked" ? !item.hasAttribute("data-marked")
      : filter !== "all" && item.dataset.outcome !== filter;
    if (!item.hidden) shown++;
  }
  const total = list.children.length;
  filterCount.textContent = total ? `${shown} of ${total} questions` : "";
  filterEmpty.hidden = !total || shown > 0;
  filterEmpty.textContent = filterEmpty.hidden ? "" : `No ${filter} answers in this round.`;
}

toggle.addEventListener("click", () => setExpanded(!expanded, true));
filters.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.dataset.filter === activeFilter) return;
  cancelAnimations();
  settlePanel();
  applyReviewFilter(button.dataset.filter);
});
stripItems.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  buildReviewCards();
  const item = list.children[Number(button.value)];
  if (!item) return;
  if (item.hidden) applyReviewFilter("all");
  setExpanded(true, false, false);
  item.querySelector("h3").focus({ preventScroll: true });
  item.scrollIntoView({ block: "start", behavior: canAnimateReview() ? "smooth" : "auto" });
  traceReviewItem(item);
});
panel.addEventListener("keydown", event => {
  if (event.key === "Escape" && expanded) {
    event.preventDefault();
    setExpanded(false, false);
  }
});
onMotionChange(() => {
  if (motionLevel() === "full") return;
  cancelAnimations();
  settlePanel();
});

function addAnswer(details, label, texts) {
  const term = document.createElement("dt");
  term.textContent = label;
  const answer = document.createElement("dd");
  if (texts.length === 1) {
    renderQuestionContent(answer, texts[0]);
  } else {
    const options = document.createElement("ul");
    for (const text of texts) {
      const option = document.createElement("li");
      renderQuestionContent(option, text);
      options.append(option);
    }
    answer.append(options);
  }
  details.append(term, answer);
}

function createReviewItem(answer, index) {
  const item = document.createElement("li");
  item.className = "review-item";
  item.dataset.outcome = answer.correct ? "correct" : "incorrect";

  const heading = document.createElement("div");
  heading.className = "review-item-heading";

  const number = document.createElement("span");
  number.className = "field-caption";
  const marked = stripItems.children[index].hasAttribute("data-marked");
  item.toggleAttribute("data-marked", marked);
  number.textContent = `Question ${index + 1}` + (marked ? " · Marked" : "");
  const status = document.createElement("span");
  status.className = "review-status";
  status.textContent = answer.correct ? "Correct" : "Incorrect";
  heading.append(number, status);

  const question = document.createElement("h3");
  question.tabIndex = -1;
  renderQuestionContent(question, answer.questionText);

  const details = document.createElement("dl");
  const selected = answer.selectedChoices?.map(choice => choice.text) ?? [answer.selectedChoiceText];
  const correct = answer.correctChoices?.map(choice => choice.text) ?? [answer.correctChoiceText];
  addAnswer(details, answer.selectedChoices ? "Your selections" : "Your answer", selected);
  if (!answer.correct) {
    addAnswer(details, answer.correctChoices ? "Correct choices" : "Correct answer", correct);
  }

  item.append(heading, question, details);
  if (answer.explanation) {
    const explanation = document.createElement("p");
    explanation.className = "review-explanation";
    explanation.textContent = answer.explanation;
    item.append(explanation);
  }
  if (Number.isSafeInteger(answer.questionId)) {
    const tools = document.createElement("div");
    attachQuestionTools(tools, answer.questionId);
    if (!answer.correct) {
      const note = document.createElement("button");
      note.type = "button";
      note.textContent = "Study note";
      note.className = "text-button";
      note.onclick = () => document.dispatchEvent(new CustomEvent("study-note", { detail: answer.questionId }));
      tools.append(note);
    }
    item.append(tools);
  }
  return item;
}

// Large rounds can contain hundreds of images, toolbars and explanations.
// The scorecard and retry flow only need the numbered shortcuts.
function buildReviewCards() {
  if (!pendingReview) return;
  list.replaceChildren(...pendingReview.map(createReviewItem));
  pendingReview = undefined;
  applyReviewFilter(activeFilter);
}

function createReviewShortcut(answer, index) {
  const button = document.createElement("button");
  const number = index + 1;
  const outcome = answer.correct ? "correct" : "missed";
  button.type = "button";
  button.value = index;
  button.dataset.outcome = outcome;
  button.setAttribute("aria-label", `Question ${number}, ${outcome}`);
  button.textContent = number;
  const mark = document.createElement("span");
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = answer.correct ? "✓" : "×";
  button.append(mark);
  return button;
}

function isReviewItem(answer) {
  const validChoices = choices => Array.isArray(choices) && choices.length > 0
    && choices.every(choice => typeof choice?.text === "string");
  return typeof answer?.questionText === "string"
    && ((typeof answer.selectedChoiceText === "string" && typeof answer.correctChoiceText === "string")
      || ((validChoices(answer.selectedChoices) || answer.selectedChoiceText === "Unanswered")
        && validChoices(answer.correctChoices)))
    && typeof answer.correct === "boolean"
    && (answer.explanation == null || typeof answer.explanation === "string");
}

export function renderAnswerReview(review, unavailableMessage = "Only the score was saved for this round.", marked = []) {
  // Old saved results only contain the score. Keep that result usable.
  const hasReview = Array.isArray(review) && review.length > 0 && review.every(isReviewItem);
  const newlyAvailable = list.hidden && hasReview;
  const from = expanded ? panel.getBoundingClientRect().height : 0;
  pendingReview = hasReview ? review : undefined;
  list.replaceChildren();
  stripItems.replaceChildren(...(hasReview ? review.map(createReviewShortcut) : []));
  document.getElementById("flag-legend").hidden = !marked.length;
  filters.querySelector('[data-filter="marked"]').hidden = !marked.length;
  if (hasReview) for (const index of marked) {
    const shortcut = stripItems.children[index];
    if (!shortcut) continue;
    shortcut.setAttribute("data-marked", "");
    shortcut.setAttribute("aria-label", shortcut.getAttribute("aria-label") + ", marked for review");
  }
  strip.hidden = !hasReview;
  filterBar.hidden = !hasReview;
  list.hidden = !hasReview;
  if (!hasReview) applyReviewFilter(activeFilter);
  else if (expanded) buildReviewCards();
  unavailable.textContent = unavailableMessage;
  unavailable.hidden = hasReview;
  toggle.hidden = false;
  if (expanded && newlyAvailable) animatePanel(from, false, true);
}
