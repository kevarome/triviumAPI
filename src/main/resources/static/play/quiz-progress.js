const meter = document.getElementById("progress");
const rail = document.getElementById("progress-segments");
const MAX_VISIBLE_SEGMENTS = 20;
let displayedToken;

export function renderQuizProgress({ sessionToken, questions, answers, index }) {
  const total = questions.length;
  const answered = answers.filter(answer => answer !== null).length;
  meter.max = total;
  meter.value = answered;
  meter.setAttribute("aria-valuetext", `${answered} of ${total} questions answered`);

  const segmented = total <= MAX_VISIBLE_SEGMENTS;
  rail.hidden = !segmented;
  meter.parentElement.toggleAttribute("data-segmented", segmented);
  if (!segmented) {
    rail.replaceChildren();
    return;
  }

  if (displayedToken !== sessionToken || rail.children.length !== total) {
    displayedToken = sessionToken;
    rail.style.setProperty("--segment-count", total);
    rail.replaceChildren(...questions.map(() => document.createElement("span")));
  }

  Array.from(rail.children).forEach((segment, questionIndex) => {
    segment.toggleAttribute("data-answered", answers[questionIndex] !== null);
    segment.toggleAttribute("data-current", questionIndex === index);
  });
}
