const meter = document.getElementById("progress");
const rail = document.getElementById("progress-segments");
const MAX_VISIBLE_SEGMENTS = 20;
let displayedToken;

// Keep one tab stop for a whole round, even for an exam with hundreds of questions.
const strip = meter.parentElement;
const browse = document.createElement("div");
browse.className = "progress-browser";
browse.hidden = true;
browse.tabIndex = 0;
browse.setAttribute("role", "slider");
browse.setAttribute("aria-label", "Preview answered questions");
browse.setAttribute("aria-valuemin", "1");
const preview = document.createElement("div");
preview.className = "progress-preview";
preview.hidden = true;
preview.setAttribute("aria-hidden", "true");
const caption = document.createElement("strong");
const prompt = document.createElement("p");
const picked = document.createElement("small");
preview.append(caption, prompt, picked);
strip.append(browse, preview);
let completed = [];
let selected;

function dismiss() {
  preview.hidden = true;
  delete browse.dataset.preview;
}

function show(position, display = true) {
  const entry = completed[position];
  if (!entry) return dismiss();
  if (position !== selected) {
    selected = position;
    const { question, answer, index } = entry;
    const letters = question.choices.flatMap((choice, i) => answer.includes(choice.id) ? String.fromCharCode(65 + i) : []);
    caption.textContent = `Question ${index + 1} of ${meter.max}`;
    // Only the prompt and the player's own selections belong here, including on locked Dailies.
    prompt.textContent = question.text.replace(/ \[\[isa:\d{2}-\d{2}-\d{2}\]\]$/, "");
    picked.textContent = "You chose " + letters.join(", ");
    browse.setAttribute("aria-valuenow", position + 1);
    browse.setAttribute("aria-valuetext", [caption.textContent, prompt.textContent, picked.textContent].join(". "));
  }
  if (!display || !preview.hidden && browse.dataset.preview === String(position)) return;
  preview.hidden = false;
  browse.dataset.preview = position;
  const segment = rail.children[entry.index];
  const center = segment ? segment.offsetLeft + segment.offsetWidth / 2
    : (position + .5) / meter.max * strip.clientWidth;
  const panel = strip.closest(".round-panel").getBoundingClientRect();
  const start = panel.left + 14 - strip.getBoundingClientRect().left;
  const x = Math.max(start, Math.min(center - preview.offsetWidth / 2, start + panel.width - 28 - preview.offsetWidth));
  preview.style.left = x + "px";
  preview.style.setProperty("--anchor", center - x + "px");
}

function point(event) {
  const bounds = browse.getBoundingClientRect();
  const fraction = (event.clientX - bounds.left) / bounds.width;
  const slot = Math.floor(fraction * meter.max);
  // The continuous meter packs completed answers together. Segments keep their question numbers.
  show(rail.hidden ? slot : completed.findIndex(item => item.index === slot));
}

browse.onpointermove = browse.onpointerdown = point;
browse.onpointercancel = dismiss;
strip.onpointerleave = event => { if (event.pointerType !== "touch") dismiss(); };
browse.onfocus = () => { if (browse.matches(":focus-visible")) show(selected); };
browse.onblur = dismiss;
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !preview.hidden && strip.offsetWidth) {
    event.preventDefault();
    dismiss();
  }
});
browse.onkeydown = event => {
  const last = completed.length - 1;
  const keys = { ArrowLeft: selected - 1, ArrowDown: selected - 1, ArrowRight: selected + 1,
    ArrowUp: selected + 1, Home: 0, End: last, Enter: selected, " ": selected };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  show(Math.min(last, Math.max(0, keys[event.key])));
};
document.addEventListener("pointerdown", event => {
  if (event.target !== browse) dismiss();
});
window.addEventListener("resize", dismiss);
window.addEventListener("scroll", dismiss, { passive: true });

export function renderQuizProgress({ sessionToken, questions, answers, index }) {
  const total = questions.length;
  dismiss();
  selected = undefined;
  completed = [];
  answers.forEach((answer, index) => {
    if (answer !== null) completed.push({ question: questions[index], answer: [answer].flat(), index });
  });
  const answered = completed.length;
  meter.max = total;
  meter.value = answered;
  meter.setAttribute("aria-valuetext", `${answered} of ${total} questions answered`);
  browse.hidden = !answered;
  if (answered) {
    browse.setAttribute("aria-valuemax", answered);
    show(answered - 1, false);
  }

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
