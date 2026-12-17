import { motionLevel, onMotionChange } from "./motion-preference.js";
import { cue } from "./play-cues.js";

const clamp = (n, limit) => Math.max(-limit, Math.min(n, limit));

// A slow half-drag is a peek. Commit only once the top card clears the centre.
function nearestCard(position) {
  return Math.trunc(position) + (Math.abs(position % 1) >= .58 ? Math.sign(position) : 0);
}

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
    for (const property of ["--pull", "--lift"]) stack.style.removeProperty(property);
    delete stack.dataset.held;
    const top = stack.style.top;
    stack.style.removeProperty("top");
    const rest = stack.offsetTop;
    if (motionLevel() === "full" && stack.animate && parseFloat(top) !== rest) {
      recenter = stack.animate([{ top }, { top: rest + "px" }], {
        duration: 240, easing: "cubic-bezier(.2,.75,.25,1)",
      });
    }
  }

  // Keep two faces alive even on a long flick. Swap their roles at the
  // commitment point so the real card always reflects the selected category.
  function render(hand, position, bounce = 0) {
    const step = Math.trunc(position);
    const direction = Math.sign(position) || 1;
    const from = hand.origin + step;
    const to = from + direction;
    const passed = nearestCard(position) !== step;
    select(passed ? to : from);
    if (!peer) return;
    const other = passed ? from : to;
    if (other !== previewIndex) {
      preview(peer, other);
      previewIndex = other;
    }

    const t = Math.abs(position - step);
    const lift = Math.sin(t * Math.PI);
    const rise = 1 - (1 - t) ** 2;
    const outgoing = passed ? peer : front;
    const incoming = passed ? front : peer;
    // Pulling from the foot of the card produces the opposite torque to
    // holding its top edge. A diagonal drag also lifts or lowers that edge.
    const pull = direction * t + bounce;
    const turn = hand.gripY * 23 * pull + hand.gripX * hand.dy * lift * 16;
    const x = -10 - pull * 102;
    const y = 1 + (hand.dy * 42 - 5) * lift;
    outgoing.style.zIndex = 4;
    outgoing.style.opacity = Math.min(1, (1 - t) * 3.6);
    outgoing.style.transform = `translate(${x}%, ${y}%) rotate(${turn - 12}deg) scale(${1 + .042 * lift})`;
    incoming.style.zIndex = 3;
    incoming.style.opacity = Math.min(1, t * 4);
    incoming.style.transform = `translate(${3 - 13 * rise}%, ${-2 + 3 * rise}%) rotate(${7 - 19 * rise}deg)`;
    stack.style.setProperty("--pull", direction * lift + bounce * 3);
    stack.style.setProperty("--lift", lift);
  }

  button.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || button.disabled || drag) return;
    stop();
    suppressClick = false;
    button.setPointerCapture(event.pointerId);
    const rect = front.getBoundingClientRect();
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      gripX: clamp(2 * (event.clientX - rect.left) / rect.width - 1, 1),
      gripY: clamp(2 * (event.clientY - rect.top) / rect.height - 1, 1),
      stride: Math.max(64, front.offsetWidth), dy: 0, position: 0, speed: 0,
    };
  });

  button.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    const dx = drag.x - event.clientX;
    const dy = event.clientY - drag.y;
    if (drag.origin === undefined) {
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy)) return;
      suppressClick = true;
      drag.origin = begin();
      if (motionLevel() === "full") {
        // Source filters may resize the panel mid-drag. Pin the grip until release.
        stack.style.top = stack.offsetTop + "px";
        recenter?.cancel();
        stack.dataset.held = "";
        peer = front.cloneNode(true);
        peer.classList.add("deck-riffle-peer");
        front.after(peer);
      }
    }
    const next = dx / drag.stride;
    const elapsed = Math.max(10, event.timeStamp - drag.time);
    const speed = (next - drag.position) / elapsed;
    drag.speed = elapsed > 80 ? speed : .32 * drag.speed + .68 * speed;
    drag.dy = clamp(dy / drag.stride, .34);
    drag.time = event.timeStamp;
    drag.position = next;
    render(drag, next);
  });

  button.addEventListener("pointerup", event => {
    if (event.pointerId !== drag?.id) return;
    const hand = drag;
    drag = null;
    if (hand.origin === undefined) return;
    // Suppress inertia after a pause, and reserve multiple deals for a flick.
    const speed = hand.speed * Math.max(0, 1 - (event.timeStamp - hand.time) / 95);
    const momentum = Math.sign(speed) * Math.min(2.35, Math.max(0, Math.abs(speed) - .002) * 150);
    const target = nearestCard(hand.position + momentum);
    if (!peer) {
      select(hand.origin + target);
      cue("snap");
      return;
    }
    const distance = target - hand.position;
    const returning = target === Math.trunc(hand.position);
    const duration = returning ? 390 : 215 + Math.abs(distance) * 115;
    const start = performance.now();
    function settle(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      // Damped return with one overshoot. Keep the overshoot on the same
      // face so it never flashes a preview of the previous category.
      const remaining = returning
        ? Math.exp(-6 * t) * (Math.cos(9 * t) + 2 / 3 * Math.sin(9 * t))
        : (1 - t) ** 2.4;
      render(hand, target - distance * Math.max(0, remaining), -distance * Math.min(0, remaining));
      if (t < 1) frame = requestAnimationFrame(settle);
      else { stop(); cue("snap"); }
    }
    frame = requestAnimationFrame(settle);
  });

  function cancel(event) {
    if (event.pointerId === drag?.id) stop();
  }
  button.addEventListener("pointercancel", cancel);
  button.addEventListener("lostpointercapture", cancel);
  button.addEventListener("click", event => {
    if (event.detail && suppressClick) return;
    stop();
    tap();
  });
  onMotionChange(stop);
  return stop;
}
