import { bindCategoryHand, setCategoryHandEnabled } from "./category-hand.js";
import { bindDeckRiffle } from "./deck-riffle.js";
import { cue } from "./play-cues.js";
import { evolveCard } from "../profile/atlas-cards.js";
import { motionLevel, onMotionChange, subtleFade } from "./motion-preference.js";

const stack = document.querySelector(".deck-stack");
const front = stack.querySelector(".art-card.front");
const button = stack.querySelector(".deck-shuffle");
const status = document.querySelector(".deck-status");

let cards = [null];
let current = 0;
let queuedClicks = 0;
let settleShuffle;
let lastTap = -Infinity;
let pace = 0;
let accelerate;
let stopRiffle;

export function deckCategory() {
  return cards[current]?.id ?? "";
}

function paintFace(face, category) {
  if (category) face.dataset.category = category.id;
  else delete face.dataset.category;
  face.querySelector("strong").textContent = category?.label ?? "?";
  evolveCard(face, category?.id);
}

function showCard(announce = false) {
  paintFace(front, cards[current]);
  subtleFade(front);
  if (announce) status.textContent = cards[current]?.label ?? "Question mark";
}

function revealCard(onReveal) {
  showCard(true);
  onReveal(deckCategory());
}

export function setDeckCategories(categories) {
  const currentCategory = deckCategory();
  cards = [null, ...categories];
  current = Math.max(0, cards.findIndex(category => category?.id === currentCategory));
  showCard(currentCategory !== deckCategory());
}

export function syncDeckCategory(category) {
  if (category === deckCategory()) return;
  finishDeckShuffle();
  current = Math.max(0, cards.findIndex(card => card?.id === category));
  showCard();
  status.textContent = "";
}

export function setDeckEnabled(enabled) {
  button.disabled = !enabled;
  setCategoryHandEnabled(enabled);
  if (!enabled) finishDeckShuffle();
}

export function finishDeckShuffle() {
  stopRiffle?.();
  finishClick();
}

function finishClick() {
  queuedClicks = 0;
  lastTap = -Infinity;
  pace = 0;
  settleShuffle?.();
}

function shuffle(onReveal) {
  const now = performance.now();
  // A deliberate tap gets the full deal. Shorter intervals add momentum to
  // both the card in flight and the next cards in the queue.
  const interval = now - lastTap;
  lastTap = now;
  pace = interval > 500 ? 0 : Math.min(1, .32 * pace + (500 - interval) / 465);
  if (settleShuffle) {
    queuedClicks++;
    accelerate();
    return;
  }
  advance(onReveal);
}

function advance(onReveal) {
  if (button.disabled) return;

  current = (current + 1) % cards.length;
  cue("shuffle");
  stack.dataset.shuffled = "";
  if (motionLevel() !== "full" || typeof front.animate !== "function") {
    revealCard(onReveal);
    cue("snap");
    return;
  }

  const outgoing = front.cloneNode(true);
  outgoing.classList.add("deck-card-outgoing");
  front.after(outgoing);
  revealCard(onReveal);

  const speed = pace;
  const legendary = outgoing.dataset.tier === "5" || front.dataset.tier === "5";
  const duration = (legendary ? 680 : 460) - speed * 260;
  const arc = `translate(${-100 - speed * 25}%, ${-9 - speed * 12}%) rotate(${-28 - speed * 11}deg) scale(.94)`;
  const easeOut = "cubic-bezier(.18, .72, .25, 1)";
  const slideOut = outgoing.animate([
    { transform: "var(--deck-front-position)", zIndex: 4, opacity: 1, easing: easeOut },
    { transform: legendary ? "perspective(750px) translate(-82%, -21%) rotate(-32deg) rotateY(78deg)" : arc,
      zIndex: 4, opacity: 1, offset: .46 },
    { transform: "var(--deck-back-position)", zIndex: -1, opacity: 0 },
  ], { duration, fill: "both" });
  const reveal = front.animate([
    { transform: "var(--deck-middle-position)", opacity: 0 },
    { transform: "var(--deck-middle-position)", opacity: .15, offset: .14, easing: easeOut },
    ...(legendary ? [{ transform: "perspective(750px) translate(5%, -7%) rotate(4deg) rotateY(-52deg) scale(1.12)",
      opacity: 1, offset: .5, easing: easeOut }] : []),
    { transform: "var(--deck-front-position)", opacity: 1 },
  ], { duration, fill: "both" });

  accelerate = () => {
    // Change playback rate in place to preserve the current position.
    const rate = Math.max(1, duration / (460 - pace * 300));
    for (const animation of [slideOut, reveal]) animation.updatePlaybackRate?.(rate);
  };

  function settle() {
    if (settleShuffle !== settle) return;
    settleShuffle = undefined;
    accelerate = undefined;
    outgoing.remove();
    slideOut.cancel();
    reveal.cancel();
    if (queuedClicks > 0) {
      queuedClicks--;
      advance(onReveal);
    }
  }

  settleShuffle = settle;
  slideOut.finished.then(() => { cue("snap"); settle(); }, settle);
}

export function bindCategoryDeck(onReveal) {
  const wrap = index => (index % cards.length + cards.length) % cards.length;
  stopRiffle = bindDeckRiffle(button, front, {
    tap: () => shuffle(onReveal),
    begin() {
      finishClick();
      stack.dataset.shuffled = "";
      return current;
    },
    select(index) {
      if (current === wrap(index)) return;
      current = wrap(index);
      cue("deal");
      revealCard(onReveal);
    },
    preview: (face, index) => paintFace(face, cards[wrap(index)]),
  });
  bindCategoryHand(() => {
    finishDeckShuffle();
    return { categories: cards.slice(1), selected: deckCategory(), front };
  }, category => {
    const index = cards.findIndex(card => card?.id === category);
    if (index < 0) return;
    current = index;
    revealCard(onReveal);
  });
  onMotionChange(() => {
    if (motionLevel() === "full" || !settleShuffle) return;
    const remaining = queuedClicks;
    finishDeckShuffle();
    if (remaining) {
      current = (current + remaining) % cards.length;
      revealCard(onReveal);
    }
  });
}
