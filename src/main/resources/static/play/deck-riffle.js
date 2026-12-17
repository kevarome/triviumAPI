import { motionLevel, onMotionChange } from "./motion-preference.js";
import { cue } from "./play-cues.js";

// One card length of travel advances one category. Only the two faces either
// side of the current position need to exist, even during a long flick.
export function bindDeckRiffle(button, front, { tap, begin, select, preview }) {
  const stack = front.parentElement;
  let drag;
  let peer;
  let previewIndex;
  let frame;
  let recenter;
  let suppressClick = false;

  function stop() {
    cancelAnimationFrame(frame);
    drag = null;
    if (motionLevel() !== "full") recenter?.cancel();
    if (!peer) return;
    peer.remove();
    peer = null;
    previewIndex = undefined;
    for (const property of ["transform", "opacity", "z-index"]) front.style.removeProperty(property);
    const top = stack.style.top;
    stack.style.removeProperty("top");
    if (motionLevel() === "full" && stack.animate && parseFloat(top) !== stack.offsetTop) {
      recenter = stack.animate([{ top }, { top: `${stack.offsetTop}px` }], {
        duration: 210, easing: "cubic-bezier(.2,.75,.25,1)",
      });
    }
  }

  function render(origin, position) {
    const step = Math.trunc(position);
    const direction = Math.sign(position) || 1;
    const fraction = Math.abs(position - step);
    const passed = fraction >= .5;
    const from = origin + step;
    const to = from + direction;
    // Always keep the real front face, category picker and sky in agreement.
    select(passed ? to : from);
    if (!peer) return;
    const other = passed ? from : to;
    if (other !== previewIndex) {
      preview(peer, other);
      previewIndex = other;
    }

    // Slow the motion near each snap point without detaching it from the finger.
    const t = fraction - .045 * Math.sin(2 * Math.PI * fraction);
    const rise = 1 - (1 - t) ** 2;
    const outgoing = passed ? peer : front;
    const incoming = passed ? front : peer;
    outgoing.style.zIndex = 4;
    outgoing.style.opacity = Math.min(1, (1 - t) * 2);
    outgoing.style.transform = `translate(${-10 - direction * 90 * t}%, ${1 - 6 * Math.sin(t * Math.PI)}%) rotate(${-12 - direction * 16 * t}deg)`;
    incoming.style.zIndex = 3;
    incoming.style.opacity = Math.min(1, t * 2);
    incoming.style.transform = `translate(${3 - 13 * rise}%, ${-2 + 3 * rise}%) rotate(${7 - 19 * rise}deg)`;
  }

  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || button.disabled) return;
    stop();
    suppressClick = false;
    button.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      position: 0, speed: 0, stride: Math.max(56, front.offsetWidth * .82) };
  });

  button.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    const dx = drag.x - event.clientX;
    if (drag.origin === undefined) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(event.clientY - drag.y)) return;
      suppressClick = true;
      drag.origin = begin();
      if (motionLevel() === "full") {
        // Mixed and source filters resize the setup panel. Keep the deck under
        // the user's hand until the gesture and its momentum are complete.
        stack.style.top = `${stack.offsetTop}px`;
        recenter?.cancel();
        peer = front.cloneNode(true);
        peer.classList.add("deck-riffle-peer");
        front.after(peer);
      }
    }
    const next = dx / drag.stride;
    const elapsed = Math.max(12, event.timeStamp - drag.time);
    drag.speed = .3 * drag.speed + .7 * (next - drag.position) / elapsed;
    drag.time = event.timeStamp;
    drag.position = next;
    render(drag.origin, next);
  });

  button.addEventListener("pointerup", event => {
    if (event.pointerId !== drag?.id) return;
    const { origin, position, speed, time } = drag;
    drag = null;
    if (origin === undefined) return;
    if (!peer) return cue("snap");
    // A paused finger has no momentum. A quick swipe can carry at most two more cards.
    const momentum = event.timeStamp - time < 75 ? Math.max(-2, Math.min(2, speed * 95)) : 0;
    const target = Math.round(position + momentum);
    const start = performance.now();
    const duration = 145 + Math.abs(target - position) * 120;
    function coast(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      render(origin, target + (position - target) * (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(coast);
      else { stop(); cue("snap"); }
    }
    frame = requestAnimationFrame(coast);
  });

  button.addEventListener("lostpointercapture", event => {
    if (event.pointerId === drag?.id) stop();
  });
  button.addEventListener("click", event => {
    if (event.detail && suppressClick) return;
    stop();
    tap();
  });
  onMotionChange(stop);
  return stop;
}
