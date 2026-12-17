const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

// Read the rendered grid once, including the different placements on small screens.
function snapshot(symbols) {
  const stars = [], lines = [];
  for (const symbol of symbols) {
    const size = symbol.offsetWidth;
    const left = symbol.offsetLeft - size / 2;
    const top = symbol.offsetTop - size / 2;
    const color = getComputedStyle(symbol).color;
    for (const { style, classList } of symbol.children) {
      const x = left + size * parseFloat(style.left) / 100;
      const y = top + size * parseFloat(style.top) / 100;
      if (classList.contains("constellation-star")) {
        stars.push({ x, y, color, alpha: 1 });
      } else {
        const length = size * parseFloat(style.width) / 100;
        const angle = parseFloat(style.rotate);
        const delay = parseFloat(style.getPropertyValue("--draw-delay")) * .25;
        lines.push({ x, y, color, delay, dx: Math.cos(angle) * length, dy: Math.sin(angle) * length });
      }
    }
  }
  return { stars, lines };
}

// Sample across the whole Mixed sky. Extra stars rise from, or sink into,
// the nearby background instead of sending a hundred trails over the cards.
function routes(from, to, width, height) {
  function spread(points, count) {
    const slots = [];
    points.forEach((point, i) => { slots[Math.floor((i + .5) * count / points.length)] = point; });
    return slots;
  }
  const count = Math.max(from.length, to.length);
  const starts = spread(from, count);
  const ends = spread(to, count);
  return Array.from({ length: count }, (_, index) => {
    const a = starts[index], b = ends[index];
    const stagger = (index * 17) % 65;
    if (!a || !b) {
      const star = a ?? b;
      const sign = index % 2 ? 1 : -1;
      return { start: (a ? 90 : 315) + stagger, duration: 175, at(t) {
        const depth = b ? 1 - t : t;
        return { x: mix(star.x, width / 2, depth * .15) + sign * Math.sin(depth * Math.PI) * 6,
          y: mix(star.y, height / 2, depth * .2), color: star.color, alpha: star.alpha * (1 - depth) };
      } };
    }

    // Interpolate in elliptical coordinates to go around the deck, even when
    // the chosen symbols are directly across from one another.
    const ax = a.x / width - .5, ay = a.y / height - .5;
    const bx = b.x / width - .5, by = b.y / height - .5;
    const angle = Math.atan2(ay, ax);
    const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    const inner = Math.hypot(ax, ay), outer = Math.hypot(bx, by);
    const orbit = .4 + (index % 5) * .017;
    return { start: 105 + stagger, duration: 365, trail: true, at(t) {
      const radius = mix(mix(inner, outer, t), orbit, Math.sin(Math.PI * t));
      const theta = angle + turn * t;
      return { x: width * (.5 + radius * Math.cos(theta)), y: height * (.5 + radius * Math.sin(theta)),
        color: t < .5 ? a.color : b.color, alpha: mix(a.alpha, 1, t) };
    } };
  });
}

function animate(sky, from, to, finish) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = sky.clientWidth, height = sky.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.className = "morph-trails";
  ctx.scale(ratio, ratio);
  ctx.lineCap = "round";
  const paths = routes(from.stars, to.stars, width, height);
  const radius = Math.min(2, Math.max(1.5, width * .00325));
  sky.dataset.morphing = "";
  sky.append(canvas);
  const start = performance.now();
  let frame, current;

  function stroke(x, y, endX, endY, color, alpha) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.stroke();
  }

  function draw(now) {
    const ms = now - start;
    if (ms >= 780 || width !== sky.clientWidth || height !== sky.clientHeight) return finish();
    current = { stars: [], lines: [] };
    ctx.clearRect(0, 0, width, height);
    const retracting = ms < 150;
    for (const line of retracting ? from.lines : to.lines) {
      const t = ease(clamp(retracting ? 1 - (ms - line.delay * .27) / 115 : (ms - 515 - line.delay) / 150));
      if (!t) continue;
      const { x, y, dx, dy, color } = line;
      stroke(x, y, x + dx * t, y + dy * t, color, .56);
      current.lines.push({ ...line, dx: dx * t, dy: dy * t });
    }
    for (const path of paths) {
      const t = clamp((ms - path.start) / path.duration);
      const point = path.at(ease(t));
      const { x, y, color, alpha } = point;
      if (alpha < .01) continue;
      current.stars.push(point);
      const light = path.trail ? Math.sin(t * Math.PI) : 0;
      if (light > .01) {
        let last = point;
        for (let i = 1; i <= 6; i++) {
          const tail = path.at(ease(Math.max(0, t - .012 * i)));
          stroke(last.x, last.y, tail.x, tail.y, color, (7 - i) * .095 * light * alpha);
          last = tail;
        }
      }
      ctx.globalAlpha = alpha;
      ctx.shadowColor = color;
      ctx.shadowBlur = ratio * 7;
      ctx.fillStyle = light > .78 ? "#fff" : color;
      ctx.beginPath();
      ctx.arc(x, y, radius * (1 + light * .4), 0, 2 * Math.PI);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    frame = requestAnimationFrame(draw);
  }
  draw(start);
  return () => {
    cancelAnimationFrame(frame);
    canvas.remove();
    delete sky.dataset.morphing;
    return current;
  };
}

function bind(sky) {
  const welcome = sky.closest("#welcome-screen");
  const hand = document.getElementById("category-hand");
  const visible = () => [...sky.querySelectorAll(".category-constellation:not([hidden])")];
  let previous = visible();
  let scene = snapshot(previous);
  let stop;
  function finish() {
    const frame = stop?.();
    stop = null;
    return frame;
  }
  function refresh() {
    const next = visible();
    const enabled = document.documentElement.dataset.motion === "full" && !document.hidden &&
      !welcome.hidden && !welcome.hasAttribute("data-shifting-sky") && sky.clientWidth;
    if (!enabled || hand?.open) finish();
    // The selected card lands before the dialog closes. Wait until the sky is visible.
    if (hand?.open && enabled) return;
    if (previous.length === next.length && previous.every((symbol, i) => symbol === next[i])) return;
    const from = finish() ?? scene;
    const isShuffle = previous.length === 1 || next.length === 1;
    previous = next;
    scene = snapshot(next);
    if (enabled && isShuffle && from.stars.length && scene.stars.length) {
      stop = animate(sky, from, scene, finish);
    }
  }
  const observer = new MutationObserver(refresh);
  observer.observe(sky, { subtree: true, attributeFilter: ["hidden"] });
  observer.observe(welcome, { attributeFilter: ["hidden", "data-shifting-sky"] });
  observer.observe(document.documentElement, { attributeFilter: ["data-motion"] });
  if (hand) observer.observe(hand, { attributeFilter: ["open"] });
  document.addEventListener("visibilitychange", finish);
  new ResizeObserver(() => {
    if (!hand?.open && sky.clientWidth) scene = snapshot(previous);
  }).observe(sky);
}

const sky = document.getElementById("category-sky");
if (sky?.closest("#welcome-screen")) bind(sky);
