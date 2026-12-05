const list = document.getElementById("review-list");
const unavailable = document.getElementById("review-unavailable");
const toggle = document.getElementById("review-link");
const toggleLabel = toggle.querySelector("[data-review-label]");
const panel = document.getElementById("answer-review-panel");
const title = document.getElementById("review-title");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const unfoldEase = "cubic-bezier(.35, 0, .25, 1)";
const unfoldDuration = 580;
const reviewScrollLead = 200;

let expanded = false;
let panelAnimation;
let cardObserver;
const cardAnimations = new Set();

function cancelAnimations() {
  panelAnimation?.cancel();
  panelAnimation = undefined;
  cardObserver?.disconnect();
  cardObserver = undefined;
  for (const animation of cardAnimations) animation.cancel();
  cardAnimations.clear();
  for (const card of list.querySelectorAll(".review-card.is-face-down")) {
    card.classList.remove("is-face-down");
  }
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
  if (typeof IntersectionObserver !== "function") return;

  const revealAfter = performance.now() + delay;
  const observer = new IntersectionObserver(entries => {
    if (cardObserver !== observer) return;
    const visible = entries.filter(entry => entry.isIntersecting);
    const lead = Math.max(0, revealAfter - performance.now());

    visible.forEach((entry, index) => {
      const card = entry.target.firstElementChild;
      observer.unobserve(entry.target);
      card.classList.remove("is-face-down");
      const animation = card.animate([
        { transform: "rotateY(180deg)" },
        { transform: "rotateY(0deg)" },
      ], {
        duration: 640,
        delay: lead + Math.min(index, 3) * 95,
        fill: "backwards",
        easing: unfoldEase,
      });
      cardAnimations.add(animation);
      animation.onfinish = () => cardAnimations.delete(animation);
    });
  }, { rootMargin: "0px 0px -10% 0px" });

  cardObserver = observer;
  for (const item of list.children) {
    item.firstElementChild.classList.add("is-face-down");
    observer.observe(item);
  }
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

function addAnswer(details, label, text) {
  const term = document.createElement("dt");
  term.textContent = label;
  const answer = document.createElement("dd");
  answer.textContent = text;
  details.append(term, answer);
}

function createReviewItem(answer, index) {
  const item = document.createElement("li");
  item.className = "review-item";
  item.dataset.outcome = answer.correct ? "correct" : "incorrect";

  const card = document.createElement("div");
  card.className = "review-card";
  const front = document.createElement("div");
  front.className = "review-card-face review-card-front";
  const back = document.createElement("div");
  back.className = "review-card-face review-card-back";
  back.setAttribute("aria-hidden", "true");
  back.textContent = "?";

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
  addAnswer(details, "Your answer", answer.selectedChoiceText);
  if (!answer.correct) {
    addAnswer(details, "Correct answer", answer.correctChoiceText);
  }

  front.append(heading, question, details);
  if (answer.explanation) {
    const explanation = document.createElement("p");
    explanation.className = "review-explanation";
    explanation.textContent = answer.explanation;
    front.append(explanation);
  }
  card.append(front, back);
  item.append(card);
  return item;
}

function isReviewItem(answer) {
  return typeof answer?.questionText === "string"
    && typeof answer.selectedChoiceText === "string"
    && typeof answer.correctChoiceText === "string"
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
