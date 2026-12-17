const storageKey = "trivium.motion.v1";
const system = matchMedia("(prefers-reduced-motion: reduce)");
const levels = ["full", "subtle", "reduced"];
const changes = new EventTarget();
let choice;
let level;

function apply(value) {
  choice = levels.includes(value) ? value : null;
  const next = choice ?? (system.matches ? "reduced" : "full");
  if (level === next) return;
  level = next;
  document.documentElement.dataset.motion = level;
  changes.dispatchEvent(new Event("change"));
}

export function motionLevel() {
  return level;
}

export function setMotionLevel(value) {
  if (!levels.includes(value)) return;
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    // Private browsing may only allow the preference for this tab.
  }
  apply(value);
}

export function onMotionChange(listener) {
  changes.addEventListener("change", listener);
}

// A stationary fade replaces the card flights in Subtle mode. Updating the
// same face twice in quick succession should never stack opacity effects.
const fades = new Map();
export function subtleFade(element) {
  if (level !== "subtle" || !element?.animate) return;
  fades.get(element)?.cancel();
  const fade = element.animate([{ opacity: .72 }, { opacity: 1 }], { duration: 130, easing: "ease-out" });
  fades.set(element, fade);
  const clear = () => { if (fades.get(element) === fade) fades.delete(element); };
  fade.onfinish = fade.oncancel = clear;
}

onMotionChange(() => {
  for (const fade of fades.values()) fade.cancel();
  fades.clear();
});

// An explicit choice overrides the system setting, including after reload.
try {
  choice = localStorage.getItem(storageKey);
} catch {
  // Leave the preference unset and follow the OS.
}
apply(choice);
system.addEventListener("change", () => apply(choice));
window.addEventListener("storage", event => {
  if (event.key === storageKey || event.key === null) apply(event.newValue);
});
