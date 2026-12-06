const list = document.getElementById("review-list");
const unavailable = document.getElementById("review-unavailable");
const toggle = document.getElementById("review-link");
const toggleLabel = toggle.querySelector("[data-review-label]");
const panel = document.getElementById("answer-review-panel");
const title = document.getElementById("review-title");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const unfoldEase = "cubic-bezier(.35, 0, .25, 1)";
const unfoldDuration = 400;
const reviewScrollLead = 40;

let expanded = false;
let panelAnimation;
let cardAnimations = [];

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
  return !motionPreference.matches && typeof panel.animate === "function";
}

function revealCards(delay) {
  // Give the heading time to scroll into view before the first card arrives.
  cardAnimations = Array.from(list.children).slice(0, 6).map((card, index) => card.animate([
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

function setExpanded(open, moveFocus) {
  const from = panel.hidden ? 0 : panel.getBoundingClientRect().height;
  expanded = open;
  toggle.setAttribute("aria-expanded", String(open));
  toggleLabel.textContent = open ? "Hide review" : "Review answers";

  if (open) {
    panel.hidden = panel.inert = false;
    if (moveFocus) title.focus({ preventScroll: true });
  } else {
    if (panel.contains(document.activeElement)) toggle.focus();
    panel.inert = true;
  }
  animatePanel(from, open && moveFocus, open && !list.hidden);
}

export function resetAnswerReview() {
  cancelAnimations();
  expanded = false;
  toggle.setAttribute("aria-expanded", "false");
  toggleLabel.textContent = "Review answers";
  settlePanel();
}

toggle.addEventListener("click", () => setExpanded(!expanded, true));
panel.addEventListener("keydown", event => {
  if (event.key === "Escape" && expanded) {
    event.preventDefault();
    setExpanded(false, false);
  }
});
motionPreference.addEventListener("change", () => {
  if (!motionPreference.matches) return;
  cancelAnimations();
  settlePanel();
});

function addAnswer(details, label, texts) {
  const term = document.createElement("dt");
  term.textContent = label;
  const answer = document.createElement("dd");
  if (texts.length === 1) {
    answer.textContent = texts[0];
  } else {
    const options = document.createElement("ul");
    for (const text of texts) {
      const option = document.createElement("li");
      option.textContent = text;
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
  number.textContent = `Question ${index + 1}`;
  const status = document.createElement("span");
  status.className = "review-status";
  status.textContent = answer.correct ? "Correct" : "Incorrect";
  heading.append(number, status);

  const question = document.createElement("h3");
  question.textContent = answer.questionText;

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
  return item;
}

function isReviewItem(answer) {
  const validChoices = choices => Array.isArray(choices) && choices.length > 0
    && choices.every(choice => typeof choice?.text === "string");
  return typeof answer?.questionText === "string"
    && ((typeof answer.selectedChoiceText === "string" && typeof answer.correctChoiceText === "string")
      || (validChoices(answer.selectedChoices) && validChoices(answer.correctChoices)))
    && typeof answer.correct === "boolean"
    && (answer.explanation == null || typeof answer.explanation === "string");
}

export function renderAnswerReview(review, unavailableMessage = "Only the score was saved for this round.") {
  // Old saved results only contain the score. Keep that result usable.
  const hasReview = Array.isArray(review) && review.length > 0 && review.every(isReviewItem);
  const newlyAvailable = list.hidden && hasReview;
  const from = expanded ? panel.getBoundingClientRect().height : 0;
  list.replaceChildren(...(hasReview ? review.map(createReviewItem) : []));
  list.hidden = !hasReview;
  unavailable.textContent = unavailableMessage;
  unavailable.hidden = hasReview;
  toggle.hidden = false;
  if (expanded && newlyAvailable) animatePanel(from, false, true);
}
