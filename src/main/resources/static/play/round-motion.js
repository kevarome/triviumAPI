import { finishDeckShuffle } from "./category-deck.js?v=riffle";
import { motionLevel, onMotionChange } from "./motion-preference.js";

const easing = "cubic-bezier(.2, .75, .26, 1)";
const animations = new Set();

function canAnimate() {
  return motionLevel() === "full" && typeof Element.prototype.animate === "function";
}

function animate(element, frames, options, onEnd = () => {}) {
  const animation = element.animate(frames, options);
  animations.add(animation);
  const settle = () => {
    animations.delete(animation);
    onEnd();
  };
  animation.finished.then(settle, settle);
  return animation;
}

export function clearRoundMotion() {
  for (const animation of animations) animation.cancel();
}

onMotionChange(clearRoundMotion);
window.addEventListener("resize", clearRoundMotion);

export function captureFrontCard() {
  finishDeckShuffle();
  const deck = document.querySelector(".deck-art");
  const front = deck.querySelector(".deck-stack .front");
  if (deck.hasAttribute("data-daily")) return null;
  if (!canAnimate() || !front.offsetWidth) return null;
  const bounds = front.getBoundingClientRect();
  const position = {
    x: bounds.left + bounds.width / 2,
    y: Math.min(innerHeight - 48, Math.max(48, bounds.top + bounds.height / 2)),
    width: front.offsetWidth,
    height: front.offsetHeight,
  };
  const face = front.cloneNode(true);
  face.style.width = `${position.width}px`;
  face.style.height = `${position.height}px`;
  face.style.padding = getComputedStyle(front).padding;
  face.querySelector("strong").style.fontSize = getComputedStyle(front.querySelector("strong")).fontSize;
  const deckBounds = deck.getBoundingClientRect();
  const backdrop = deckBounds.bottom > 0 && deckBounds.top < innerHeight ? deck.cloneNode(true) : null;
  if (backdrop) {
    backdrop.inert = true;
    backdrop.removeAttribute("data-particles-active");
    backdrop.querySelector(".deck-particles").remove();
    backdrop.querySelector(".art-card.front").remove();
    backdrop.querySelector(".deck-comet").remove();
    backdrop.querySelector("#category-sky").removeAttribute("id");
  }
  return { position, face, backdrop, deckBounds };
}

function makeOverlay(className) {
  const overlay = document.createElement("div");
  overlay.className = `round-motion-overlay ${className}`;
  overlay.setAttribute("aria-hidden", "true");
  document.body.append(overlay);
  return overlay;
}

function box(x, y, width, height) {
  return { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` };
}

export async function gatherMisses(strip, trigger) {
  if (!canAnimate()) return;
  // Keep the strip in place. A long round only needs a few cards to show the
  // stack forming, even when the actual retry includes hundreds of questions.
  const missed = Array.from(strip.querySelectorAll('[data-outcome="missed"]')).slice(0, 12);
  if (!missed.length) return;
  const button = trigger.getBoundingClientRect();
  const x = Math.max(60, Math.min(innerWidth - 60, button.left + button.width / 2));
  const y = Math.max(76, Math.min(innerHeight - 76, button.top - 75));
  const width = 66, height = 90;
  const pile = makeOverlay("retry-pile");
  Object.assign(pile.style, box(x - width / 2, y - height / 2, width, height));
  const sources = missed.map(item => item.getBoundingClientRect());
  strip.setAttribute("data-collecting", "");
  const flights = missed.map((item, index) => {
    const source = sources[index];
    const visible = source.width && source.bottom > 0 && source.top < innerHeight;
    const dx = visible ? source.left + source.width / 2 - x : 0;
    const dy = visible ? source.top + source.height / 2 - y : button.top + button.height / 2 - y;
    const card = document.createElement("div");
    card.className = "retry-card";
    card.textContent = Number(item.value) + 1;
    const layer = Math.min(index, 6);
    card.style.transform = `translate(${layer * 3}px, ${layer * 1.5}px) rotate(${layer * 4 - 12}deg)`;
    pile.prepend(card);
    const tilt = index % 2 ? 9 : -9;
    return animate(card, [
      { transform: `translate(${dx}px, ${dy}px) scale(.54)`, opacity: 0, easing: "ease-out" },
      { transform: `translate(${dx * .9}px, ${dy - 32}px) scale(.81) rotate(${tilt}deg)`,
        opacity: 1, offset: .29, easing: "cubic-bezier(.34,.1,.16,1)" },
      { transform: card.style.transform, opacity: 1 },
    ], { duration: 350, delay: Math.min(145, (missed.length - index - 1) * 32), fill: "backwards" }).finished;
  });
  try {
    await Promise.all(flights);
    const face = pile.lastElementChild;
    face.style.removeProperty("transform");
    face.remove();
    return { position: { x, y, width, height }, face, pile };
  } catch {
    // Resizing or enabling reduced motion skips straight to the next question.
    return null;
  } finally {
    strip.removeAttribute("data-collecting");
    pile.remove();
  }
}

export function animateCardDeal(card, frame) {
  if (!card || !canAnimate()) return;
  if (card.pile) {
    document.body.append(card.pile);
    animate(card.pile, [{ opacity: 1 }, { opacity: 0, transform: "translateY(12px) scale(.9)" }],
      { duration: 190, easing }, () => card.pile.remove());
  }
  if (card.backdrop) {
    const { left, top, width, height } = card.deckBounds;
    const deckFade = makeOverlay("round-deck-fade");
    Object.assign(deckFade.style, box(left, top, width, height));
    deckFade.append(card.backdrop);
    animate(deckFade, [{ opacity: 1 }, { opacity: .9, offset: .3 }, { opacity: 0 }],
      { duration: 235, easing }, () => deckFade.remove());
  }
  const { x, y, width, height } = card.position;
  const bounds = frame.getBoundingClientRect();
  const style = getComputedStyle(frame);
  const overlay = makeOverlay("round-card-flight");
  overlay.append(card.face);
  const duration = card.pile ? 375 : 510;
  const landing = box(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, bounds.width, bounds.height);
  animate(overlay, [
    { ...box(x, y, width, height), transform: "translate(-50%, -50%) rotate(-12deg)",
      borderRadius: "8% / 6%", easing: "ease-out" },
    { ...box(x - 12, y - 28, width * 1.04, height * 1.04), transform: "translate(-50%, -50%) rotate(-7deg)",
      borderRadius: "7% / 5%", offset: .24, easing: "cubic-bezier(.35, .12, .23, 1)" },
    { ...landing, transform: "translate(-50%, -50%) rotate(0deg)", borderRadius: style.borderRadius, offset: .82 },
    { ...landing, transform: "translate(-50%, -50%) rotate(0deg)", borderRadius: style.borderRadius, opacity: 0 },
  ], { duration }, () => overlay.remove());
  const paper = card.pile ? { backgroundColor: "#412b36", borderColor: "#ffbaad" }
    : { backgroundColor: getComputedStyle(card.face).getPropertyValue("--category-accent") || "#e1f975",
        borderColor: getComputedStyle(card.face).borderColor };
  animate(overlay, [
    paper,
    { ...paper, offset: .28 },
    { backgroundColor: style.backgroundColor, borderColor: style.borderColor },
  ], { duration: duration * .82, fill: "forwards" });
  animate(card.face, [{ opacity: 1 }, { opacity: 1, offset: .35 }, { opacity: 0 }],
    { duration: duration * .72, fill: "forwards" });
  animate(frame, [{ opacity: 0 }, { opacity: 0, offset: .67 }, { opacity: 1 }], { duration });
}

export function animateNextQuestion(frame, target) {
  if (!canAnimate()) return;
  animate(frame, [
    { opacity: .65, transform: "translateY(14px) rotate(.6deg)" },
    { opacity: 1, transform: "translateY(0) rotate(0)" },
  ], { duration: 245, easing });
  const end = target?.getBoundingClientRect();
  if (!end?.width || end.top < 0 || end.bottom > innerHeight) return;
  const start = frame.getBoundingClientRect();
  const overlay = makeOverlay("round-question-return");
  animate(overlay, [
    { ...box(start.right - 60, start.top + 13, 34, 46), transform: "rotate(-12deg)", opacity: 1 },
    { ...box(end.left + end.width / 2 - 7, end.top - 5, 14, 14), transform: "rotate(5deg)", opacity: .9, offset: .8 },
    { ...box(end.left + end.width / 2 - 7, end.top, 14, 8), transform: "rotate(0)", opacity: 0 },
  ], { duration: 290, easing, fill: "backwards" }, () => overlay.remove());
}

export function revealResultStrip(strip) {
  const count = strip.childElementCount;
  if (!count || !canAnimate()) return;
  const frames = [{ opacity: .55 }, { opacity: 1 }];
  const timing = { duration: 200, easing, fill: "backwards" };
  if (count > 12) {
    animate(strip, frames, timing);
    return;
  }
  Array.from(strip.children).forEach((button, index) => {
    animate(button, frames, { ...timing, delay: index * 10 });
  });
}
