import { motionLevel, onMotionChange } from "./motion-preference.js";

let flight;
let impact;

function cancel() {
  flight?.cancel();
  impact?.cancel();
  flight = impact = undefined;
}
onMotionChange(cancel);
window.addEventListener("resize", cancel);
window.addEventListener("scroll", cancel, { passive: true });

export function flyBookmark(button) {
  cancel();
  if (motionLevel() !== "full" || !button.animate) return;
  const container = button.closest(".question-capture, .review-item");
  const prompt = container?.querySelector("h1, h3");
  const icon = button.querySelector("svg");
  if (!prompt || !icon?.getClientRects().length) return;
  const from = prompt.getBoundingClientRect();
  const to = icon.getBoundingClientRect();
  const x = to.x + to.width / 2, y = to.y + to.height / 2;
  if (y < 0 || y > innerHeight) return;

  // A small print of the actual prompt, without copying IDs, interactive
  // controls, image viewers or any marked answers into the floating card.
  const card = document.createElement("div");
  card.className = "bookmark-flight";
  card.setAttribute("aria-hidden", "true");
  const title = document.createElement("strong");
  title.textContent = prompt.textContent.trim() || prompt.querySelector("img")?.alt || "Question";
  card.append(title);
  card.style.setProperty("--ink", getComputedStyle(button).getPropertyValue("--category-accent"));
  const startX = Math.max(64, Math.min(innerWidth - 64, from.x + from.width * .5));
  const startY = Math.max(52, Math.min(innerHeight - 52, from.y + from.height / 2));
  card.style.left = startX + "px";
  card.style.top = startY + "px";
  document.body.append(card);

  const dx = x - startX, dy = y - startY;
  const turn = dx < 0 ? -1 : 1;
  const arc = Math.min(64, startY * .4, 24 + Math.abs(dx) * .15);
  const pose = (t, lift, angle, size) =>
    `translate(${dx * t}px, ${dy * t - arc * lift}px) rotate(${turn * angle}deg) scale(${size})`;
  const animation = card.animate([
    { transform: pose(0, 0, 0, .86), opacity: 0, easing: "ease-out" },
    { transform: pose(.05, .55, -6, 1.05), opacity: 1, offset: .28, easing: "ease-in" },
    { transform: pose(.42, 1, 4, .84), offset: .62 },
    { transform: pose(.85, .4, 13, .38), opacity: 1, offset: .91 },
    { transform: pose(1, 0, 9, .12), opacity: 0 },
  ], { duration: 490 });
  flight = animation;
  const id = button.closest(".question-tools").dataset.questionId;
  const changes = new MutationObserver(cancel);
  changes.observe(button.closest(".question-tools"), { attributeFilter: ["data-question-id"] });
  changes.observe(button, { attributeFilter: ["disabled"] });
  changes.observe(button.closest(".game-panel"), { attributeFilter: ["hidden"] });
  function clean() {
    changes.disconnect();
    card.remove();
    if (flight === animation) flight = undefined;
  }
  animation.oncancel = clean;
  animation.onfinish = () => {
    clean();
    if (!icon.getClientRects().length || button.closest(".question-tools").dataset.questionId !== id ||
        button.getAttribute("aria-pressed") !== "true" || motionLevel() !== "full") return;
    impact = icon.animate([
      { transform: "scale(.74, .83)" },
      { transform: "scale(1.32) rotate(-8deg)", offset: .42 },
      { transform: "none" },
    ], { duration: 310, easing: "ease-out" });
  };
}
