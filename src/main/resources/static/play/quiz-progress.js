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
browse.setAttribute("aria-label", "Browse questions. Use arrow keys to preview and Enter to open.");
browse.setAttribute("aria-valuemin", "1");
const preview = document.createElement("button");
preview.type = "button";
preview.tabIndex = -1;
preview.className = "progress-preview";
preview.hidden = true;
const caption = document.createElement("strong");
const prompt = document.createElement("span");
const picked = document.createElement("small");
const action = document.createElement("b");
preview.append(caption, prompt, picked, action);
strip.append(browse, preview);
let round;
let selected;
let navigate;

export function bindProgressNavigation(goTo) {
  navigate = goTo;
}

function openPreview() {
  if (preview.hidden || round.sent) return;
  dismiss();
  if (selected !== round.index) navigate(selected);
}

function dismiss() {
  preview.hidden = true;
  delete browse.dataset.preview;
}

export function clearQuizProgress() {
  dismiss();
  browse.hidden = true;
  round = selected = displayedToken = undefined;
}

function show(position, display = true) {
  const question = round?.questions[position];
  if (!question || round.sent) return dismiss();
  if (position !== selected) {
    selected = position;
    const answer = round.answers[position];
    const ids = Array.isArray(answer) ? answer : [answer];
    const letters = question.choices.flatMap((choice, i) => ids.includes(choice.id) ? String.fromCharCode(65 + i) : []);
    caption.textContent = `Question ${position + 1} of ${meter.max}`;
    // Only the prompt and the player's own selections belong here, including on locked Dailies.
    prompt.textContent = question.text.replace(/ \[\[isa:\d{2}-\d{2}-\d{2}\]\]$/, "");
    picked.textContent = answer === null ? (round.skipped?.includes(position) ? "Skipped" : "Unanswered")
      : "You chose " + letters.join(", ") + (round.checkedAnswers?.[position] ? " · Locked" : "");
    action.textContent = position === round.index ? "Current" : "Go to question →";
    browse.setAttribute("aria-valuenow", position + 1);
    browse.setAttribute("aria-valuetext", [caption.textContent, prompt.textContent, picked.textContent].join(". "));
  }
  if (!display || !preview.hidden && browse.dataset.preview === String(position)) return;
  preview.hidden = false;
  browse.dataset.preview = position;
  const segment = rail.children[position];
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
  show(Math.max(0, Math.min(meter.max - 1, Math.floor(fraction * meter.max))));
}

browse.onpointermove = browse.onpointerdown = point;
browse.onclick = event => {
  // A tap opens the preview first so small touch targets can be confirmed.
  if (event.pointerType !== "touch") openPreview();
};
preview.onclick = openPreview;
browse.onpointercancel = dismiss;
strip.onpointerleave = event => { if (event.pointerType !== "touch") dismiss(); };
browse.onfocus = () => { if (browse.matches(":focus-visible")) show(selected); };
strip.addEventListener("focusout", event => { if (!strip.contains(event.relatedTarget)) dismiss(); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !preview.hidden && strip.offsetWidth) {
    event.preventDefault();
    dismiss();
  }
});
browse.onkeydown = event => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    if (event.repeat) return;
    if (preview.hidden) show(selected);
    else openPreview();
    return;
  }
  const last = meter.max - 1;
  const keys = { ArrowLeft: selected - 1, ArrowDown: selected - 1, ArrowRight: selected + 1,
    ArrowUp: selected + 1, Home: 0, End: last };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  show(Math.min(last, Math.max(0, keys[event.key])));
};
document.addEventListener("pointerdown", event => {
  if (!strip.contains(event.target)) dismiss();
});
window.addEventListener("resize", dismiss);
window.addEventListener("scroll", dismiss, { passive: true });

export function renderQuizProgress(current) {
  round = current;
  const { sessionToken, questions, answers, index } = round;
  const total = questions.length;
  dismiss();
  selected = undefined;
  const answered = answers.filter(answer => answer !== null).length;
  meter.max = total;
  meter.value = answered;
  meter.setAttribute("aria-valuetext", `${answered} of ${total} questions answered`);
  browse.hidden = Boolean(round.sent);
  browse.setAttribute("aria-valuemax", total);
  show(index, false);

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

  const skipped = new Set(round.skipped);
  Array.from(rail.children).forEach((segment, questionIndex) => {
    segment.toggleAttribute("data-answered", answers[questionIndex] !== null);
    segment.toggleAttribute("data-skipped", skipped.has(questionIndex));
    segment.toggleAttribute("data-current", questionIndex === index);
  });
}
