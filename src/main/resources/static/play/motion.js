import { motionLevel, onMotionChange, subtleFade } from "./motion-preference.js";

const easeOut = [0.16, 0.8, 0.28, 1];

// The locally bundled browser distribution installs Motion on globalThis.
// All screens already have usable resting states if the optional download fails.
const library = import("/vendor/motion.js")
  .then(() => globalThis.Motion)
  .catch(() => null);

let screenVersion = 0;
let entrance;
let scoreCounter;

const welcomeTitle = document.getElementById("welcome-title");
welcomeTitle.addEventListener("animationend", event => {
  if (event.animationName === "title-fill-in") welcomeTitle.parentElement.removeAttribute("data-draw-title");
});

function finishAnimations() {
  screenVersion++;
  document.getElementById("results-screen").removeAttribute("data-score-print");
  entrance?.complete();
  scoreCounter?.complete();
  entrance = scoreCounter = undefined;
}

function settleMotion() {
  finishAnimations();
  // Switching back to Full should not replay the title or a past celebration.
  welcomeTitle.parentElement.removeAttribute("data-draw-title");
  document.getElementById("results-screen").removeAttribute("data-burst");
}
if (motionLevel() !== "full") settleMotion();
onMotionChange(settleMotion);

function welcomeSequence(screen) {
  const art = screen.querySelector(".deck-art");
  return [
    [art, { opacity: [0.3, 1], clipPath: ["inset(0% 0% 14% 0%)", "inset(0% 0% 0% 0%)"] },
      { at: 0, duration: 0.65, ease: easeOut }],
  ];
}

function resultSequence(screen) {
  return [
    [screen.querySelector(".result-emblem"), { opacity: [0.25, 1], scale: [0.82, 1] },
      { at: 0, type: "spring", duration: 0.6, bounce: 0.15 }],
    [screen.querySelector("#result-title"), { opacity: [0.4, 1], y: [12, 0] },
      { at: 0.08, duration: 0.46, ease: easeOut }],
  ];
}

export function prepareScorecard(perfect, fresh) {
  const screen = document.getElementById("results-screen");
  screen.toggleAttribute("data-perfect", perfect);
  screen.toggleAttribute("data-celebrate", perfect && fresh && motionLevel() === "full");
  screen.removeAttribute("data-burst");
  screen.querySelector("#result-title").firstChild.data = perfect ? "Perfect round" : "Round complete";
  const nova = screen.querySelector(".nova");
  if (!perfect || nova.childElementCount) return;
  for (let index = 0; index < 24; index++) {
    const star = document.createElement("i");
    const angle = (index * 15 + 7) * Math.PI / 180;
    const distance = .6 + (index * 7 % 13) / 30;
    star.style.setProperty("--x", Math.cos(angle) * distance);
    star.style.setProperty("--y", Math.sin(angle) * distance);
    star.style.setProperty("--delay", `${index % 5 * 16}ms`);
    nova.append(star);
  }
}

function countScore(node, animate, onFinish) {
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
    onUpdate(value) { visual.dataset.digits = String(Math.floor(value)); },
    onComplete() {
      if (visual.parentElement === node) {
        node.replaceChildren(text);
        onFinish();
      }
    },
  });
}

export async function playEntrance(screen) {
  finishAnimations();
  if (motionLevel() !== "full") {
    subtleFade(screen.id === "question-screen" ? screen.querySelector("#question-capture") : screen);
    return;
  }
  const version = screenVersion;
  if (screen.id === "results-screen") {
    const score = screen.querySelector("#result-score").textContent;
    screen.dataset.scorePrint = score === screen.querySelector("#result-total").textContent ? "gold" : "foil";
  }
  const requested = performance.now();
  const motion = await library;
  // Don't replay an entrance after the reader has moved on or the screen has settled.
  if (!motion || version !== screenVersion || screen.hidden || performance.now() - requested > 350) return;

  switch (screen.id) {
    case "welcome-screen":
      entrance = motion.animate(welcomeSequence(screen));
      break;
    case "results-screen":
      entrance = motion.animate(resultSequence(screen));
      countScore(screen.querySelector("#result-score"), motion.animate, () => {
        if (version === screenVersion && screen.hasAttribute("data-celebrate") && motionLevel() === "full") {
          screen.setAttribute("data-burst", "");
        }
      });
      break;
  }
}
