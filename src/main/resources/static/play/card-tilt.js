import { motionLevel, onMotionChange } from "./motion-preference.js";

const deck = document.querySelector(".deck-art");
const front = deck.querySelector(".art-card.front");
const hand = document.getElementById("category-hand");
const canTilt = matchMedia("(hover: hover) and (pointer: fine)");

let frame = 0;
let pointerX = 0;
let pointerY = 0;

// Keep the bright part of the rim on the pointer's side of the rotated card.
function lightEdge(face, x, y) {
  const box = face.getBoundingClientRect();
  const dx = x - box.left - box.width / 2;
  const dy = y - box.top - box.height / 2;
  if (Math.hypot(dx, dy) < 6) return;
  const transform = getComputedStyle(face).transform;
  const matrix = transform !== "none" && new DOMMatrixReadOnly(transform);
  const turn = Math.atan2(dy, dx) - (matrix ? Math.atan2(matrix.b, matrix.a) : 0);
  face.style.setProperty("--edge-light", turn + Math.PI / 2 + "rad");
}

function paintTilt() {
  frame = 0;
  const bounds = deck.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  const x = (pointerX - bounds.left) / bounds.width;
  const y = (pointerY - bounds.top) / bounds.height;
  lightEdge(front, pointerX, pointerY);
  deck.style.setProperty("--turn-x", (0.5 - y) * 18 + "deg");
  deck.style.setProperty("--turn-y", (x - 0.5) * 24 + "deg");
  deck.style.setProperty("--light-x", x * 100 + "%");
  deck.style.setProperty("--light-y", y * 100 + "%");
  deck.dataset.tracking = "";
}

function settleDeck() {
  cancelAnimationFrame(frame);
  frame = 0;
  delete deck.dataset.tracking;
  deck.style.removeProperty("--turn-x");
  deck.style.removeProperty("--turn-y");
}

deck.addEventListener("pointermove", event => {
  if (motionLevel() !== "full" || !canTilt.matches || event.pointerType === "touch") return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (!frame) frame = requestAnimationFrame(paintTilt);
}, { passive: true });

deck.addEventListener("pointerleave", settleDeck);
hand.addEventListener("pointermove", event => {
  if (motionLevel() !== "full" || !canTilt.matches || event.pointerType === "touch") return;
  const face = event.target.closest(".category-hand-card")?.querySelector(".category-hand-face");
  if (face) lightEdge(face, event.clientX, event.clientY);
}, { passive: true });
deck.addEventListener("pointercancel", settleDeck);
canTilt.addEventListener("change", settleDeck);
onMotionChange(settleDeck);
