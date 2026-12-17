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
