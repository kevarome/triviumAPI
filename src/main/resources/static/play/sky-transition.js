import { motionLevel, onMotionChange } from "./motion-preference.js";

const welcome = document.getElementById("welcome-screen");
const deck = welcome.querySelector(".deck-art");
const stack = deck.querySelector(".deck-stack");
const daily = deck.querySelector(".daily-sky");
const categories = deck.querySelector(".category-sky");
let flight;

function visibleSymbols() {
  return Array.from(categories.querySelectorAll(".category-constellation:not([hidden])"));
}

export function cancelSkyTransition() {
  if (!flight) return;
  clearTimeout(flight.timeout);
  flight.observer?.disconnect();
  for (const animation of flight.animations) animation.cancel();
  for (const symbol of flight.origin) {
    delete symbol.dataset.skyOrigin;
    symbol.style.removeProperty("--start-x");
    symbol.style.removeProperty("--start-y");
  }
  for (const star of flight.stars) delete star.dataset.departed;
  delete welcome.dataset.shiftingSky;
  flight = undefined;
}

// The Daily stars themselves travel between the two skies. Give stars near
// the foot of the deck a wider arc so they orbit the stack on the way up.
function arc(from, to, bounds, index) {
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  const dx = x - to.left - to.width / 2;
  const dy = y - to.top - to.height / 2;
  const side = Math.abs(dx) > 16 ? Math.sign(dx) : index % 2 ? -1 : 1;
  const room = side > 0 ? bounds.right - x : x - bounds.left;
  const bend = Math.min(room * .82, bounds.width * .38, Math.max(12, dy * .52));
  const lift = Math.min(38, Math.max(8, Math.abs(dx) * .2), Math.min(y, to.top) - bounds.top - 6);
  const initialScale = to.width ? from.width / to.width : 1;
  return Array.from({ length: 17 }, (_, step) => {
    const t = step / 16;
    const curve = Math.sin(t * Math.PI);
    const offsetX = dx * (1 - t) + side * curve * bend;
    const offsetY = dy * (1 - t) - curve * lift;
    const scale = 1 + (initialScale - 1) * (1 - t) + curve * .45;
    return { transform: `translate(${offsetX}px, ${offsetY}px) scale(${scale})` };
  });
}

function launch(toDaily) {
  flight.observer?.disconnect();
  clearTimeout(flight.timeout);
  const symbols = toDaily ? flight.origin : visibleSymbols();
  const practiceStars = symbols.flatMap(symbol => Array.from(symbol.querySelectorAll(".constellation-star")));
  const dailyStars = Array.from(daily.querySelectorAll(".constellation-star"));
  if (welcome.hidden || !dailyStars.length || practiceStars.length < dailyStars.length) {
    cancelSkyTransition();
    return;
  }

  // Sample across the visible symbols, even if Practice is filtered down to one.
  const bounds = deck.getBoundingClientRect();
  const paths = dailyStars.map((star, index) => {
    const source = practiceStars[Math.floor((index + .5) * practiceStars.length / dailyStars.length)];
    flight.stars.push(source);
    return arc(source.getBoundingClientRect(), star.getBoundingClientRect(), bounds, index);
  });
  welcome.dataset.shiftingSky = toDaily ? "daily" : "practice";
  for (const star of flight.stars) star.dataset.departed = "";
  dailyStars.forEach((star, index) => {
    flight.animations.push(star.animate(paths[index], {
      duration: 540, delay: 140 + 16 * index, easing: "cubic-bezier(.42,0,.2,1)",
      direction: toDaily ? "normal" : "reverse", fill: "both",
    }));
  });
  flight.timeout = setTimeout(cancelSkyTransition, 1060);
}

export function transitionSky(changeMode) {
  cancelSkyTransition();
  if (motionLevel() !== "full" || typeof deck.animate !== "function") return changeMode();
  const toDaily = !deck.hasAttribute("data-daily");
  const origin = toDaily ? visibleSymbols() : daily.hidden || !deck.hasAttribute("data-unsealed") ? [] : [daily];
  if (!origin.length) return changeMode();

  const oldTop = stack.offsetTop;
  const positions = origin.map(symbol => ({ left: symbol.offsetLeft, top: symbol.offsetTop }));
  flight = { origin, animations: [], stars: [] };
  for (const symbol of origin) symbol.dataset.skyOrigin = "";
  welcome.dataset.shiftingSky = "pending";
  changeMode();
  if (!flight || welcome.hidden) return cancelSkyTransition();

  // Keep the outgoing symbols in place through the layout change. If the
  // panel shrinks, bring the lowest symbols just inside its clipped edge.
  const bottom = deck.clientHeight - 30;
  const offsets = origin.map((symbol, index) => ({
    x: positions[index].left - symbol.offsetLeft,
    y: Math.min(positions[index].top, bottom) - symbol.offsetTop,
  }));
  origin.forEach((symbol, index) => {
    symbol.style.setProperty("--start-x", `${offsets[index].x}px`);
    symbol.style.setProperty("--start-y", `${offsets[index].y}px`);
  });

  // The shorter Daily setup also changes the vertical center of the deck.
  const distance = oldTop - stack.offsetTop;
  if (distance) {
    flight.animations.push(stack.animate([{ translate: `0 ${distance}px` }, { translate: "0 0" }],
      { duration: 480, easing: "cubic-bezier(.22,.72,.25,1)" }));
  }
  if (!toDaily || !daily.hidden) return launch(toDaily);

  // Wait for the authoritative UTC pattern rendered by refreshDailyInfo.
  flight.observer = new MutationObserver(() => {
    if (flight && !daily.hidden) launch(true);
  });
  flight.observer.observe(daily, { attributes: true, attributeFilter: ["hidden"] });
  flight.timeout = setTimeout(cancelSkyTransition, 1200);
}

window.addEventListener("resize", cancelSkyTransition);
onMotionChange(cancelSkyTransition);
welcome.querySelector(".deck-display").addEventListener("pointerdown", cancelSkyTransition);
welcome.querySelector(".deck-display").addEventListener("click", cancelSkyTransition, true);
welcome.querySelector("#start-form").addEventListener("change", event => {
  if (event.target.name !== "mode") cancelSkyTransition();
});
