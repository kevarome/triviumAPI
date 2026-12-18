import { renderCategoryConstellation, replayCategoryConstellation } from "./category-sky.js?v=category-hand";
import { motionLevel, onMotionChange } from "./motion-preference.js";
import { cue } from "./play-cues.js";
import { evolveCard } from "../profile/atlas-cards.js";

const trigger = document.querySelector(".deck-view-all");
const hand = document.getElementById("category-hand");
const grid = hand.querySelector(".category-hand-grid");
const closeButton = hand.querySelector(".category-hand-close");

let front;
let animations = [];
let folding = false;

function makeCard(category, selected) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "category-hand-card";
  card.value = category.id;
  card.setAttribute("aria-pressed", String(selected));

  const constellation = document.createElement("span");
  constellation.className = "category-hand-constellation";
  constellation.setAttribute("aria-hidden", "true");
  renderCategoryConstellation(constellation, category.id);

  const label = document.createElement("strong");
  label.textContent = category.label;
  const count = document.createElement("span");
  count.className = "category-hand-count";
  count.textContent = `${category.questionCount.toLocaleString()} ${category.questionCount === 1 ? "question" : "questions"}`;

  const face = document.createElement("span");
  face.className = "category-hand-face";
  face.append(constellation, label, count);
  card.append(face);
  evolveCard(face, category.id);
  return card;
}

function clearMotion() {
  for (const animation of animations) animation.cancel();
  animations = [];
}

function liftAndLand(card, rect, dx, dy) {
  // Keep the original grid slot while the face travels outside the scrollable dialog.
  const face = card.firstElementChild;
  Object.assign(face.style, {
    position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`,
    width: `${rect.width}px`, height: `${rect.height}px`, zIndex: 2,
  });
  const scale = front.offsetWidth / rect.width;
  return face.animate([
    { transform: "none", easing: "ease-out" },
    { transform: "translateY(-13px) rotate(2deg) scale(1.08)", offset: .26,
      boxShadow: "0 14px 24px #0b102e99", easing: "cubic-bezier(.48,0,.22,1)" },
    { transform: `translate(${dx}px, ${dy}px) rotate(-12deg) scale(${scale})` },
  ], { duration: 510, fill: "both" });
}

function animateHand(fold = false, picked) {
  clearMotion();
  if (motionLevel() !== "full" || typeof hand.animate !== "function") return animations;
  const origin = front.getBoundingClientRect();
  const bounds = hand.getBoundingClientRect();
  const x = origin.left + origin.width / 2;
  const y = origin.top + origin.height / 2;

  animations = Array.from(grid.children, (card, index) => {
    const rect = card.getBoundingClientRect();
    const dx = x - rect.left - rect.width / 2;
    const dy = y - rect.top - rect.height / 2;
    if (card.value === picked) return liftAndLand(card, rect, dx, dy);
    const stacked = { transform: `translate(${dx}px, ${dy}px) rotate(-12deg) scale(.55)`, opacity: .12 };
    const tilt = Math.max(-12, Math.min(12, dx / 16));
    const fanned = { transform: `translate(${dx * .45}px, ${dy * .45 - 15}px) rotate(${tilt}deg) scale(.85)`, opacity: .85 };
    const spread = { transform: "none", opacity: 1 };
    const order = fold ? grid.childElementCount - 1 - index : index;
    return card.animate(fold ? [spread, fanned, { ...stacked, opacity: 0 }] : [stacked, fanned, spread], {
      duration: fold ? 240 : 350,
      delay: rect.bottom > bounds.top && rect.top < bounds.bottom ? Math.min(order, 9) * 14 : 0,
      easing: fold ? "cubic-bezier(.55, .02, .7, .4)" : "cubic-bezier(.2, .7, .25, 1)",
      fill: "both",
    });
  });
  if (fold) {
    hand.dataset.folding = picked ? "select" : "dismiss";
    animations.push(hand.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 165, delay: picked ? 345 : 210, easing: "ease-in-out", fill: "forwards",
    }));
  }
  return animations;
}

export function setCategoryHandEnabled(enabled) {
  trigger.disabled = !enabled;
  if (!enabled && hand.open) hand.close();
}

export function bindCategoryHand(getDeck, onSelect) {
  function fold(category) {
    if (folding) return;
    folding = true;
    if (category) {
      for (const card of grid.children) card.setAttribute("aria-pressed", String(card.value === category));
      onSelect(category);
      cue("shuffle");
    }
    const flight = animateHand(true, category);
    if (!flight.length) {
      hand.close();
      if (category) cue("snap");
      return;
    }
    Promise.allSettled(flight.map(animation => animation.finished)).then(() => {
      if (flight !== animations || !hand.open) return;
      hand.close();
      if (category) cue("snap");
      if (category && motionLevel() === "full") replayCategoryConstellation(category);
    });
  }

  trigger.addEventListener("click", () => {
    const deck = getDeck();
    if (!deck.categories.length || hand.open) return;
    front = deck.front;
    hand.removeAttribute("data-folding");
    grid.replaceChildren(...deck.categories.map(category => makeCard(category, category.id === deck.selected)));
    folding = false;
    hand.showModal();
    cue("shuffle");
    hand.scrollTop = 0;
    const flight = animateHand();
    Promise.allSettled(flight.map(animation => animation.finished)).then(() => {
      if (flight === animations) clearMotion();
    });
  });
  grid.addEventListener("click", event => {
    const card = event.target.closest(".category-hand-card");
    if (card) fold(card.value);
  });
  closeButton.addEventListener("click", () => fold());
  hand.addEventListener("cancel", event => {
    event.preventDefault();
    fold();
  });
  hand.addEventListener("click", event => {
    if (event.target !== hand) return;
    const bounds = hand.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom) fold();
  });
  hand.addEventListener("close", () => {
    if (hand.open) return;
    clearMotion();
    grid.replaceChildren();
    if (!trigger.disabled) trigger.focus({ preventScroll: true });
  });
  onMotionChange(() => {
    if (motionLevel() === "full" || !hand.open) return;
    if (folding) hand.close();
    else clearMotion();
  });
}
