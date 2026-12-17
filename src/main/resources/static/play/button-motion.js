import { motionLevel, onMotionChange } from "./motion-preference.js";

const primary = ".action.primary:enabled, .play-cta";
let active;
let frame;
let x, y;

function release() {
  cancelAnimationFrame(frame);
  frame = 0;
  if (!active) return;
  active.style.removeProperty("--attract");
  delete active.dataset.attracted;
  active = null;
}

function attract() {
  frame = 0;
  const scope = document.querySelector("dialog:modal") || document;
  let closest = 32;
  let target, offset;
  for (const button of scope.querySelectorAll(primary)) {
    const rect = button.getBoundingClientRect();
    if (!rect.width || !rect.height) continue;
    // Measure from the resting hit area, even during the spring back.
    const [tx, ty] = getComputedStyle(button).translate.split(" ").map(parseFloat);
    const dx = x - rect.left + (tx || 0) - rect.width / 2;
    const dy = y - rect.top + (ty || 0) - rect.height / 2;
    const distance = Math.hypot(Math.max(0, Math.abs(dx) - rect.width / 2),
      Math.max(0, Math.abs(dy) - rect.height / 2));
    if (distance >= closest) continue;
    closest = distance;
    target = button;
    const pull = 1 - distance / 32;
    offset = `${Math.tanh(dx / 85) * 6 * pull}px ${Math.tanh(dy / 24) * 4 * pull}px`;
  }
  if (active !== target) release();
  if (target) {
    active = target;
    active.dataset.attracted = "";
    active.style.setProperty("--attract", offset);
  }
}

document.addEventListener("pointermove", event => {
  if (motionLevel() !== "full" || event.pointerType !== "mouse" || event.buttons) return release();
  x = event.clientX;
  y = event.clientY;
  if (!frame) frame = requestAnimationFrame(attract);
}, { passive: true });
document.addEventListener("pointerleave", release);
document.addEventListener("click", release, true);
document.addEventListener("pointercancel", release, true);
document.addEventListener("keydown", release, true);
document.addEventListener("scroll", release, true);
window.addEventListener("blur", release);
window.addEventListener("resize", release);
onMotionChange(release);

// Use the closest edge at each crossing. A diagonal pass can enter through
// the leading edge and slide out through the bottom, even on a wide button.
const actions = ".action:not(:disabled), .play-cta, .deck-view-all:enabled";
let highlighted;

function edge(button, point) {
  const { left, top, bottom, right } = button.getBoundingClientRect();
  const distances = [point.clientX - left, right - point.clientX, point.clientY - top, bottom - point.clientY];
  return ["0 100% 0 0", "0 0 0 100%", "0 0 100% 0", "100% 0 0 0"][distances.indexOf(Math.min(...distances))];
}

function clearFill(button) {
  if (!button) return;
  if (button === highlighted) highlighted = null;
  delete button.dataset.fill;
  button.style.removeProperty("--fill-edge");
}

document.addEventListener("pointerover", event => {
  if (event.pointerType !== "mouse" || motionLevel() !== "full") return;
  const button = event.target.closest(actions);
  if (!button || button.contains(event.relatedTarget)) return;
  if (highlighted !== button) clearFill(highlighted);
  highlighted = button;
  button.style.setProperty("--fill-edge", edge(button, event));
  // Establish a fresh starting edge only after the previous wipe has ended.
  if (!button.dataset.fill) {
    button.dataset.fill = "start";
    getComputedStyle(button, "::before").clipPath;
  }
  button.dataset.fill = "in";
});

document.addEventListener("pointerout", event => {
  if (!highlighted?.contains(event.target) || highlighted.contains(event.relatedTarget)) return;
  highlighted.style.setProperty("--fill-edge", edge(highlighted, event));
  highlighted.dataset.fill = "out";
  highlighted = null;
});

document.addEventListener("transitionend", event => {
  if (event.pseudoElement === "::before" && event.propertyName === "clip-path"
      && event.target.dataset.fill === "out") clearFill(event.target);
});
onMotionChange(() => document.querySelectorAll("[data-fill]").forEach(clearFill));
window.addEventListener("blur", () => clearFill(highlighted));
