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
  document.getElementById("results-screen").removeAttribute("data-award-motion");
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

// Draw on the sides of the existing medal, keeping the category or Daily
// constellation in the centre. Retry ticks read left-to-right on both sides.
function frameMedal(emblem, award) {
  emblem.querySelector(".award-flourish")?.remove();
  if (!award) return;
  const ns = "http://www.w3.org/2000/svg";
  const frame = document.createElementNS(ns, "svg");
  frame.classList.add("award-flourish", award);
  frame.setAttribute("viewBox", "0 0 224 100");
  frame.setAttribute("aria-hidden", "true");
  function stroke(d, transform, delay) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    path.setAttribute("transform", transform);
    path.setAttribute("pathLength", "1");
    path.style.setProperty("--ink-delay", delay + "ms");
    frame.append(path);
  }
  for (const side of [0, 1]) {
    if (award === "recovery") {
      stroke("M0 51l13 13 24-29", `translate(${8 + side * 171} 0)`, 660 + side * 145);
      continue;
    }
    const flip = side ? "translate(224 0) scale(-1 1)" : "";
    if (award === "sparkles") {
      stroke("M31 27Q30 48 14 50Q30 52 31 73Q32 52 48 50Q32 48 31 27Z", flip, 660);
      stroke("M11 14v12M5 20h12M49 75v12M43 81h12", flip, 890);
    } else {
      stroke("M58 91Q16 69 37 15", flip, 650);
      stroke("M51 86Q28 78 15 81M49 84Q43 73 50 61M36 68Q17 65 8 53M34 64Q33 52 45 41M30 46Q16 40 15 22M32 36Q35 24 49 19", flip, 810);
    }
  }
  emblem.append(frame);
}

export function prepareScorecard(round, fresh) {
  const screen = document.getElementById("results-screen");
  const { score, total } = round.result;
  const perfect = score === total && total > 0;
  const recovered = round.retry && score > 0;
  const best = round.personalBest;
  const nova = screen.querySelector(".nova");
  const burst = perfect && !recovered && total >= 5;
  const award = recovered ? "recovery" : perfect ? (burst ? null : "sparkles") : best ? "laurels" : null;
  screen.toggleAttribute("data-award-motion", fresh && motionLevel() === "full");
  frameMedal(screen.querySelector(".result-emblem"), award);
  screen.toggleAttribute("data-perfect", burst);
  screen.toggleAttribute("data-celebrate", burst && fresh && motionLevel() === "full");
  screen.removeAttribute("data-burst");
  screen.querySelector("#result-title").firstChild.data = recovered ? (perfect ? "All cleared" : "Back on track")
    : perfect ? "Perfect round" : best ? "Personal best" : "Round complete";
  if (best && perfect) screen.querySelector("#results-message").append(" New personal best.");
  if (!burst || nova.childElementCount) return;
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
