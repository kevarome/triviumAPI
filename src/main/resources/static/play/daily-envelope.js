import { renderDailySky } from "./daily-sky.js?v=glint";
import { cue } from "./play-cues.js";
import { motionLevel, subtleFade } from "./motion-preference.js";

const envelope = document.getElementById("daily-envelope");
const art = envelope.closest(".deck-art");
const hint = envelope.querySelector(".mail-hint");
const dateLabel = envelope.querySelector(".mail-date");
const closedHint = hint.textContent;
const closedLabel = envelope.getAttribute("aria-label");
const day = new Intl.DateTimeFormat(undefined, {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
let edition;
let opening;
let drag;
let dragged = false;

function release() {
  if (drag && envelope.hasPointerCapture(drag.id)) envelope.releasePointerCapture(drag.id);
  drag = null;
  envelope.style.removeProperty("--split");
}

export function prepareEnvelope(date) {
  // If opened while the metadata request was in flight, keep it open.
  if (!date || (edition && date !== edition)) {
    release();
    opening = null;
    art.removeAttribute("data-unsealed");
    envelope.setAttribute("aria-label", closedLabel);
    hint.textContent = closedHint;
  }
  edition = date;
  dateLabel.textContent = date ? day.format(new Date(date)) : "";
}

export function openEnvelope(date) {
  if (date) {
    prepareEnvelope(date);
    renderDailySky(date);
  }
  if (opening) return opening;
  release();
  art.setAttribute("data-unsealed", "");
  hint.textContent = "Play Daily Challenge →";
  envelope.setAttribute("aria-label", hint.textContent);
  cue("snap");
  cue("shuffle");
  subtleFade(envelope);
  // The main Play button and the seal share the same reveal. Wait only for
  // actual card flights, including when the user starts midway through one.
  const flights = motionLevel() === "full" && envelope.getAnimations ? envelope.getAnimations({ subtree: true })
    .filter(animation => animation.animationName === "mail-deal") : [];
  opening = Promise.allSettled(flights.map(animation => animation.finished));
  return opening;
}

envelope.addEventListener("pointerdown", event => {
  dragged = false;
  if (opening || !event.isPrimary || event.button !== 0) return;
  const width = envelope.querySelector(".mail-seal").getBoundingClientRect().width;
  drag = { id: event.pointerId, x: event.clientX, distance: Math.max(28, width * .58) };
  envelope.setPointerCapture(event.pointerId);
});
envelope.addEventListener("pointermove", event => {
  if (drag?.id !== event.pointerId) return;
  const progress = Math.abs(event.clientX - drag.x) / drag.distance;
  if (progress >= 1) {
    dragged = true;
    openEnvelope();
  } else envelope.style.setProperty("--split", progress * 9 + "%");
});
envelope.addEventListener("lostpointercapture", event => {
  if (event.pointerId === drag?.id) release();
});
envelope.addEventListener("click", event => {
  // A release after a drag must not immediately submit the form.
  if (!opening) openEnvelope();
  else if (event.detail === 0 || !dragged) {
    document.getElementById("start-form").requestSubmit();
  }
});
