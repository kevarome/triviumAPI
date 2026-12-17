import { rollNumber } from "./rolling-count.js";
import { motionLevel, onMotionChange } from "./motion-preference.js";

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

const flights = new Map();
function stopFlight(edge) {
  const flight = flights.get(edge);
  if (!flight) return;
  // A reversed animation can keep filling backwards past its start delay.
  // Release that effect so the stack depth always owns the resting pose.
  flight.cancel();
  flights.delete(edge);
  delete edge.dataset.flying;
}
onMotionChange(() => flights.forEach((_, edge) => stopFlight(edge)));

function deal(edge, adding, order) {
  const active = flights.get(edge);
  if (active && active.playState === "running") {
    // Immediately reverse the moving sheet if the player changes their mind.
    active.reverse();
    return;
  }
  stopFlight(edge);
  edge.dataset.flying = "";
  const poses = [
    { translate: "88% -88%", rotate: "23deg", opacity: 0 },
    { translate: "51% -37%", rotate: "13deg", opacity: 1, offset: .32 },
    { translate: "-1.8% 1%", rotate: "-1.6deg", opacity: 1, offset: .8 },
    { translate: "0 0", rotate: "0deg", opacity: 1 },
  ];
  const flight = edge.animate(poses, {
    duration: adding ? 440 : 335, delay: order * 32, fill: "backwards",
    direction: adding ? "normal" : "reverse", easing: "cubic-bezier(.33,.16,.18,1)",
  });
  flights.set(edge, flight);
  flight.onfinish = () => {
    if (flights.get(edge) === flight) stopFlight(edge);
  };
}

export function setDeckDepth(count, available, changedLength = false) {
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
    if (changedLength && motionLevel() === "full" && edge.animate) deal(edge, index < depth, order);
    else stopFlight(edge);
    edge.toggleAttribute("data-spread", index < depth);
  }
}
