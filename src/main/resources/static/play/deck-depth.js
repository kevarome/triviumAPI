import { rollNumber } from "./rolling-count.js";

const sheets = document.querySelector(".deck-sheets");
const size = document.querySelector(".deck-size");
const stack = sheets.parentElement;

// The original face, middle and back account for the first three cards. Compress
// large banks into a short run of edges so a 100+ question round stays cheap.
const edges = Array.from({ length: 12 }, (_, index) => {
  const edge = document.createElement("i");
  edge.style.setProperty("--layer", index + 1);
  sheets.prepend(edge);
  return edge;
});

export function setDeckDepth(count, available) {
  size.hidden = available === undefined;
  if (!size.hidden) rollNumber(size, available, available === 1 ? " question available" : " questions available");
  const depth = Math.max(0, Math.min(edges.length, count - 3));
  stack.querySelector(".back").hidden = count < 3;
  stack.querySelector(".middle").hidden = count < 2;
  const previous = Number(sheets.dataset.depth ?? 0);
  if (previous === depth) return;
  sheets.dataset.depth = depth;
  for (const [index, edge] of edges.entries()) {
    if ((index < previous) === (index < depth)) continue;
    const order = depth > previous ? index - previous : previous - 1 - index;
    edge.style.setProperty("--lag", `${order * 21}ms`);
    edge.toggleAttribute("data-spread", index < depth);
  }
}
