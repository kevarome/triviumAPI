import { motionLevel, onMotionChange } from "./motion-preference.js";

const deck = document.querySelector(".deck-art");
const canvas = deck.querySelector(".deck-particles");
const context = canvas.getContext("2d");
const spacing = 14;
const stiffness = 82;
const damping = 9;
const dots = [];
let frame = 0;
let lastFrame = 0;
let lastPointer;
let introTimer;
let width = 0;
let height = 0;

function stop() {
  cancelAnimationFrame(frame);
  frame = lastFrame = 0;
  deck.removeAttribute("data-particles-active");
  dots.length = 0;
}

function prepareGrid() {
  width = deck.clientWidth;
  height = deck.clientHeight;
  if (!width || !height) return false;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  for (let y = spacing / 2; y < height + 1; y += spacing) {
    for (let x = spacing / 2; x < width + 1; x += spacing) {
      dots.push({ x, y, dx: 0, dy: 0, vx: 0, vy: 0 });
    }
  }
  return true;
}

function draw(movingOnly) {
  const radius = movingOnly ? 1.25 : 1;
  context.beginPath();
  for (const { x, y, dx, dy } of dots) {
    if (movingOnly && Math.abs(dx) + Math.abs(dy) < 5) continue;
    context.moveTo(x + dx + radius, y + dy);
    context.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
  }
  context.fillStyle = movingOnly ? "#ced6ff73" : "#9fa9dc86";
  context.fill();
}

function tick(now) {
  if (!deck.clientWidth || motionLevel() !== "full" || document.hidden) {
    stop();
    return;
  }
  const elapsed = lastFrame ? Math.min((now - lastFrame) / 1000, 1 / 30) : 1 / 60;
  lastFrame = now;
  const steps = Math.max(1, Math.ceil(elapsed * 120));
  const step = elapsed / steps;
  let moving = false;

  for (const dot of dots) {
    for (let n = 0; n < steps; n++) {
      dot.vx -= (stiffness * dot.dx + damping * dot.vx) * step;
      dot.vy -= (stiffness * dot.dy + damping * dot.vy) * step;
      dot.dx += dot.vx * step;
      dot.dy += dot.vy * step;
    }
    if (Math.abs(dot.dx) + Math.abs(dot.dy) > .25 || Math.abs(dot.vx) + Math.abs(dot.vy) > 2) moving = true;
  }

  if (!moving) {
    stop();
    return;
  }
  context.clearRect(0, 0, width, height);
  draw(false);
  draw(true);
  deck.setAttribute("data-particles-active", "");
  frame = requestAnimationFrame(tick);
}

function scatter(x, y, radius, strength) {
  if (!context || motionLevel() !== "full" || document.hidden || (!frame && !prepareGrid())) return;
  for (const dot of dots) {
    const horizontal = dot.x - x;
    const vertical = dot.y - y;
    const distance = Math.hypot(horizontal, vertical);
    if (distance >= radius) continue;
    // Alternate the angle a little so nearby dots drift apart on their way back.
    const curl = Math.sin(dot.x * .19 + dot.y * .31) * .65;
    const direction = Math.atan2(vertical, horizontal) + curl;
    const speed = strength * (1 - distance / radius) ** 1.4;
    dot.vx = Math.max(-390, Math.min(390, dot.vx + Math.cos(direction) * speed));
    dot.vy = Math.max(-390, Math.min(390, dot.vy + Math.sin(direction) * speed));
  }
  if (!frame) frame = requestAnimationFrame(tick);
}

function scatterAtPointer(event, radius, strength) {
  clearTimeout(introTimer);
  const bounds = canvas.parentElement.getBoundingClientRect();
  scatter(event.clientX - bounds.left - deck.clientLeft, event.clientY - bounds.top - deck.clientTop, radius, strength);
}

deck.addEventListener("pointermove", event => {
  if (event.pointerType === "touch" || motionLevel() !== "full") return;
  const { clientX: x, clientY: y, timeStamp } = event;
  if (lastPointer && (timeStamp - lastPointer.timeStamp < 44 || Math.hypot(x - lastPointer.x, y - lastPointer.y) < 24)) return;
  lastPointer = { x, y, timeStamp };
  scatterAtPointer(event, 122, 290);
}, { passive: true });

deck.addEventListener("pointerleave", () => { lastPointer = undefined; });
deck.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch") scatterAtPointer(event, 112, 315);
}, { passive: true });

onMotionChange(stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
new ResizeObserver(() => {
  if (frame && (deck.clientWidth !== width || deck.clientHeight !== height)) stop();
}).observe(deck);

const intro = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  intro.disconnect();
  introTimer = setTimeout(() => {
    scatter(deck.clientWidth * .77, deck.clientHeight * .32, Math.max(180, deck.clientWidth * .62), 325);
  }, 850);
});
intro.observe(deck);
