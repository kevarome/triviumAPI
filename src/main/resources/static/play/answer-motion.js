import { motionLevel, onMotionChange } from "./motion-preference.js";

const choices = document.getElementById("choices");
const normalColors = matchMedia("(forced-colors: none)");
const hover = matchMedia("(hover: hover) and (pointer: fine)");
const active = new Set();

function stopMotion() {
  for (const animation of active) animation.cancel();
}

onMotionChange(stopMotion);
normalColors.addEventListener("change", stopMotion);
window.addEventListener("resize", stopMotion);

function animate(element, frames, options) {
  const animation = element.animate(frames, options);
  active.add(animation);
  const clear = () => active.delete(animation);
  animation.finished.then(clear, clear);
  return animation;
}

// Move the real selection mark so keyboard changes, reflow and question changes
// never leave a detached copy floating over the next question.
function travel(marker, previous, label) {
  const start = previous.getBoundingClientRect();
  const end = marker.getBoundingClientRect();
  const dx = start.left - end.left;
  const dy = start.top - end.top;
  const sameColumn = Math.abs(dx) < 10;
  const gap = (dy > 1 ? 1 : -1) * (label.offsetHeight / 2 + 6);

  // Across columns, curve into the row gap before passing over the answer text.
  // Down a column the right edge of each card provides a clear path.
  const frames = Array.from({ length: 13 }, (_, step) => {
    const t = step / 12;
    const arc = Math.sin(Math.PI * t);
    const x = sameColumn ? dx * (1 - t) + 24 * arc : dx * (1 - t * t * (3 - 2 * t));
    const y = sameColumn ? dy * (1 - t) : t < .5
      ? gap + (dy - gap) * (1 - 2 * t) ** 3 : gap * (1 - (2 * t - 1) ** 3);
    return {
      transform: `translate(${x}px, ${y}px) scale(${1 - .4 * arc})`,
      boxShadow: `0 0 ${12 * arc}px #d7f85ab0`,
    };
  });
  animate(marker, frames, { duration: 200, easing: "cubic-bezier(.32,0,.36,1)" });
}

function illuminate(label, marker) {
  const edge = document.createElement("span");
  edge.className = "answer-landing";
  edge.setAttribute("aria-hidden", "true");
  edge.setAttribute("data-html2canvas-ignore", "");
  label.append(edge);
  const origin = `at ${marker.offsetLeft + marker.offsetWidth / 2}px 50%`;
  const flash = animate(edge, [
    { clipPath: `circle(0% ${origin})`, opacity: 1 },
    { clipPath: `circle(150% ${origin})`, opacity: 0 },
  ], { delay: 165, duration: 230, easing: "ease-out", fill: "both" });
  const remove = () => edge.remove();
  flash.finished.then(remove, remove);
}

export function playSelection(label, previous) {
  if (motionLevel() !== "full" || !normalColors.matches || typeof label.animate !== "function") return;
  const marker = label.querySelector(".answer-check");
  const multiple = label.querySelector("input").type === "checkbox";
  if (!multiple) {
    stopMotion();
    const prior = Array.from(choices.elements).find(input => input.value === String(previous));
    if (prior) {
      travel(marker, prior.closest(".answer").querySelector(".answer-check"), label);
      illuminate(label, marker);
      return;
    }
  }
  const pop = [{ transform: "scale(.55)" }, { transform: "scale(1.14)", offset: .7 }, { transform: "scale(1)" }];
  if (multiple) {
    pop[0].clipPath = "inset(0 100% 0 0)";
    pop[1].clipPath = pop[2].clipPath = "inset(0)";
  }
  animate(marker, pop, { duration: 210, easing: "ease-out", ...(multiple && { pseudoElement: "::after" }) });
}

choices.addEventListener("pointermove", event => {
  if (motionLevel() !== "full" || !normalColors.matches || !hover.matches
      || choices.disabled || event.pointerType === "touch") return;
  const label = event.target.closest(".answer");
  if (!label) return;
  const rect = label.getBoundingClientRect();
  label.style.setProperty("--answer-x", `${event.clientX - rect.left}px`);
  label.style.setProperty("--answer-y", `${event.clientY - rect.top}px`);
});
