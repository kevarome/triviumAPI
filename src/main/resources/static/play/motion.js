const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const easeOut = [0.16, 0.8, 0.28, 1];

// The locally bundled browser distribution installs Motion on globalThis.
// All screens already have usable resting states if the optional download fails.
const library = import("/vendor/motion.js")
  .then(() => globalThis.Motion)
  .catch(() => null);

let screenVersion = 0;
let entrance;
let selection;
let scoreCounter;

function finishAnimations() {
  screenVersion++;
  entrance?.complete();
  selection?.complete();
  scoreCounter?.complete();
  entrance = selection = scoreCounter = undefined;
}

reduceMotion.addEventListener("change", () => {
  if (reduceMotion.matches) finishAnimations();
});

function welcomeSequence(screen) {
  const heading = screen.querySelector(".screen-heading");
  const art = screen.querySelector(".deck-art");
  return [
    [heading, { opacity: [0.6, 1], y: [12, 0] }, { at: 0, duration: 0.42, ease: easeOut }],
    [art, { opacity: [0.3, 1], clipPath: ["inset(0% 0% 14% 0%)", "inset(0% 0% 0% 0%)"] },
      { at: 0, duration: 0.65, ease: easeOut }],
  ];
}

function questionSequence(screen, stagger) {
  return [
    [screen.querySelector("#question-text"), { opacity: [0.5, 1], x: [12, 0] },
      { at: 0, duration: 0.3, ease: easeOut }],
    [screen.querySelectorAll(".answer"), { opacity: [0.5, 1], y: [8, 0] },
      { at: 0.025, duration: 0.25, delay: stagger(0.022), ease: easeOut }],
  ];
}

function resultSequence(screen) {
  return [
    [screen.querySelector(".result-emblem"), { opacity: [0.25, 1], scale: [0.82, 1] },
      { at: 0, type: "spring", duration: 0.6, bounce: 0.15 }],
    [screen.querySelector("#result-title"), { opacity: [0.4, 1], y: [12, 0] },
      { at: 0.08, duration: 0.46, ease: easeOut }],
    [screen.querySelector("#rank-line"), { opacity: [0.35, 1], y: [6, 0] },
      { at: 0.24, duration: 0.42, ease: easeOut }],
  ];
}

function countScore(node, animate) {
  const text = node.textContent.trim();
  if (!/^\d+$/.test(text) || Number(text) === 0) return;

  // Keep the final number available to screen readers throughout the reveal.
  const accessible = document.createElement("span");
  accessible.className = "motion-final-score";
  accessible.textContent = text;
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  visual.className = "motion-count";
  visual.dataset.digits = "0";
  node.replaceChildren(accessible, visual);

  scoreCounter = animate(0, Number(text), {
    duration: 0.75,
    ease: [0.15, 0.5, 0.25, 1],
    onUpdate(value) { visual.dataset.digits = String(Math.round(value)); },
    onComplete() {
      if (visual.parentElement === node) node.replaceChildren(text);
    },
  });
}

export async function playEntrance(screen) {
  finishAnimations();
  if (reduceMotion.matches) return;
  const version = screenVersion;
  const requested = performance.now();
  const motion = await library;
  // Don't replay an entrance after the reader has moved on or the screen has settled.
  if (!motion || version !== screenVersion || screen.hidden || performance.now() - requested > 350) return;

  switch (screen.id) {
    case "welcome-screen":
      entrance = motion.animate(welcomeSequence(screen));
      break;
    case "question-screen":
      entrance = motion.animate(questionSequence(screen, motion.stagger));
      break;
    case "results-screen":
      entrance = motion.animate(resultSequence(screen));
      countScore(screen.querySelector("#result-score"), motion.animate);
      break;
  }
}

export async function playSelection(label) {
  const version = screenVersion;
  const motion = await library;
  if (!motion || reduceMotion.matches || version !== screenVersion || !label.matches(":has(:checked)")) return;

  selection?.complete();
  selection = motion.animate(label.querySelector(".answer-check"), { scale: [0.55, 1] }, {
    type: "spring", stiffness: 460, damping: 21, mass: 0.55,
  });
}

export function advanceProgress(fill, fraction) {
  fill.parentElement.dataset.enhanced = "";
  fill.style.transform = `scaleX(${Math.max(0, Math.min(fraction, 1))})`;
}
