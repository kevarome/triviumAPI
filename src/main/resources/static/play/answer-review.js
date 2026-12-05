const list = document.getElementById("review-list");
const unavailable = document.getElementById("review-unavailable");
const reviewLink = document.getElementById("review-link");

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
  return typeof answer?.questionText === "string"
    && typeof answer.selectedChoiceText === "string"
    && typeof answer.correctChoiceText === "string"
    && typeof answer.correct === "boolean"
    && (answer.explanation == null || typeof answer.explanation === "string");
}

export function renderAnswerReview(review, unavailableMessage = "Only the score was saved for this round.") {
  // Old saved results only contain the score. Keep that result usable.
  const hasReview = Array.isArray(review) && review.length > 0 && review.every(isReviewItem);
  list.replaceChildren(...(hasReview ? review.map(createReviewItem) : []));
  list.hidden = !hasReview;
  unavailable.textContent = unavailableMessage;
  unavailable.hidden = hasReview;
  reviewLink.hidden = !hasReview;
}
