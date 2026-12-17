import { motionLevel, onMotionChange } from "./motion-preference.js";

const viewer = document.createElement("dialog");
viewer.id = "image-viewer";
viewer.setAttribute("aria-labelledby", "image-title");
viewer.innerHTML = `
  <header>
    <h2 id="image-title">Question image</h2>
    <button type="button" id="image-code-toggle" aria-controls="image-code" hidden>View code</button>
    <button type="button" data-zoom="close" aria-label="Close image" autofocus>×</button>
  </header>
  <div class="image-stage"><img alt="" draggable="false"></div>
  <div id="image-code" hidden></div>
  <div class="image-controls">
    <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
    <output id="image-zoom">100%</output>
    <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
    <button type="button" data-zoom="fit" title="Reset zoom">Fit</button>
  </div>`;
const stage = viewer.querySelector(".image-stage");
const codeView = viewer.querySelector("#image-code");
const toggleCode = viewer.querySelector("#image-code-toggle");
const controls = viewer.querySelector(".image-controls");
const photo = stage.querySelector("img");
const amount = viewer.querySelector("output");
const pointers = new Map();
const maxZoom = 8;
let source;
let flight;
onMotionChange(() => flight?.cancel());
let closing = false;
let zoom = 1, dx = 0, dy = 0;

function clamp(position, extent) {
  const limit = Math.max(0, extent / 2 + 12);
  return Math.max(-limit, Math.min(position, limit));
}

// Keep the point under the pointer (or the midpoint of the pinch) stationary
// as the image scales. Limit panning to the visible edges of the document.
function setView(scale, x = 0, y = 0, moveX = 0, moveY = 0) {
  const next = Math.min(maxZoom, Math.max(1, scale));
  dx = clamp(x + moveX - (x - dx) * next / zoom, photo.offsetWidth * next - stage.clientWidth);
  dy = clamp(y + moveY - (y - dy) * next / zoom, photo.offsetHeight * next - stage.clientHeight);
  zoom = next;
  photo.style.transform = `translate(${dx}px, ${dy}px) scale(${zoom})`;
  amount.value = `${Math.round(zoom * 100)}%`;
  viewer.querySelector('[data-zoom="out"]').disabled = zoom === 1;
  viewer.querySelector('[data-zoom="in"]').disabled = zoom === maxZoom;
  stage.toggleAttribute("data-zoomed", zoom > 1);
}

function fit() {
  const scale = Math.min(2, (stage.clientWidth - 32) / source.naturalWidth,
    (stage.clientHeight - 32) / source.naturalHeight);
  photo.style.width = `${source.naturalWidth * scale}px`;
  photo.style.height = `${source.naturalHeight * scale}px`;
  setView(1);
}

function transitionImage(reverse) {
  if (motionLevel() !== "full" || !photo.animate || !source.isConnected) return;
  const from = source.getBoundingClientRect();
  const to = stage.getBoundingClientRect();
  if (!from.width || !photo.offsetWidth) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  flight = photo.animate([
    { transform: `translate(${x}px, ${y}px) scale(${from.width / photo.offsetWidth})`, opacity: .7 },
    { transform: photo.style.transform, opacity: 1 },
  ], { duration: reverse ? 165 : 270, direction: reverse ? "reverse" : "normal",
    easing: "cubic-bezier(.25,.75,.27,1)" });
  return flight.finished;
}

function setCodeView(visible) {
  codeView.hidden = !visible;
  stage.hidden = controls.hidden = visible;
  toggleCode.textContent = visible ? "View image" : "View code";
}

toggleCode.addEventListener("click", () => {
  setCodeView(codeView.hidden);
  if (!stage.hidden) fit();
});

function openImage(image, code) {
  if (!image.naturalWidth || viewer.open) return;
  source = image;
  setCodeView(false);
  toggleCode.hidden = !code;
  codeView.replaceChildren();
  if (code) codeView.append(code);
  const letter = image.closest(".answer")?.querySelector(".answer-key")?.textContent;
  viewer.querySelector("h2").textContent = letter ? `Answer ${letter}` : "Source image";
  photo.alt = source.alt;
  photo.src = source.src;
  if (!viewer.isConnected) document.body.append(viewer);
  viewer.showModal();
  fit();
  transitionImage(false)?.catch(() => {});
}

async function closeImage() {
  if (closing) return;
  closing = true;
  flight?.cancel();
  await transitionImage(true)?.catch(() => {});
  viewer.close();
  pointers.clear();
  source = null;
  closing = false;
}

viewer.addEventListener("cancel", event => {
  event.preventDefault();
  closeImage();
});
viewer.addEventListener("click", event => {
  switch (event.target.dataset.zoom) {
    case "in": setView(zoom * 1.5); break;
    case "out": setView(zoom / 1.5); break;
    case "fit": fit(); break;
    case "close": closeImage(); break;
  }
});
viewer.addEventListener("keydown", event => {
  if (stage.hidden || event.metaKey || event.ctrlKey || event.altKey) return;
  switch (event.key) {
    case "+": case "=": setView(zoom * 1.5); break;
    case "-": setView(zoom / 1.5); break;
    case "0": fit(); break;
    case "ArrowLeft": setView(zoom, 0, 0, 48, 0); break;
    case "ArrowRight": setView(zoom, 0, 0, -48, 0); break;
    case "ArrowUp": setView(zoom, 0, 0, 0, 48); break;
    case "ArrowDown": setView(zoom, 0, 0, 0, -48); break;
    default: return;
  }
  event.preventDefault();
});
stage.addEventListener("dblclick", fit);
stage.addEventListener("wheel", event => {
  event.preventDefault();
  const rect = stage.getBoundingClientRect();
  setView(zoom * Math.exp(-event.deltaY * .002),
    event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2);
}, { passive: false });

function gesture() {
  const [a, b = a] = pointers.values();
  const rect = stage.getBoundingClientRect();
  return {
    x: (a.clientX + b.clientX - rect.width) / 2 - rect.left,
    y: (a.clientY + b.clientY - rect.height) / 2 - rect.top,
    span: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

stage.addEventListener("pointerdown", event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  stage.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, event);
});
stage.addEventListener("pointermove", event => {
  if (!pointers.has(event.pointerId)) return;
  const before = gesture();
  pointers.set(event.pointerId, event);
  const after = gesture();
  setView(zoom * after.span / before.span, before.x, before.y, after.x - before.x, after.y - before.y);
});
stage.addEventListener("lostpointercapture", event => pointers.delete(event.pointerId));
window.addEventListener("resize", () => {
  if (viewer.open && !stage.hidden) fit();
});
onMotionChange(() => flight?.cancel());

export function imageFrame(image, code) {
  const frame = document.createElement("span");
  frame.className = "source-frame";
  const expand = document.createElement("span");
  expand.className = "source-expand";
  expand.setAttribute("data-html2canvas-ignore", "");
  expand.setAttribute("role", "button");
  expand.setAttribute("aria-label", "Enlarge image");
  expand.setAttribute("aria-haspopup", "dialog");
  expand.tabIndex = 0;
  frame.append(image, expand);
  function open(event) {
    // The frame can live inside an answer label. Inspecting its source must
    // never change that answer or submit a multi-select response.
    event.preventDefault();
    expand.focus({ preventScroll: true });
    openImage(image, code);
  }
  frame.addEventListener("click", open);
  expand.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") open(event);
  });
  return frame;
}
