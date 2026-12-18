import { motionLevel, onMotionChange } from "./motion-preference.js";

const button = document.getElementById("copy-question");
const section = document.getElementById("question-capture");
const status = document.getElementById("question-copy-status");
let questionVersion = 0;
let proofTimer;

function hideProof() {
  clearTimeout(proofTimer);
  button.querySelector("canvas")?.remove();
  button.removeAttribute("data-copied");
}

function showProof(canvas) {
  button.setAttribute("data-copied", "");
  if (motionLevel() === "full") {
    canvas.className = "copy-proof";
    // Let the preview fit both limits at the PNG's natural aspect ratio.
    canvas.style.removeProperty("width");
    canvas.style.removeProperty("height");
    canvas.setAttribute("aria-hidden", "true");
    canvas.classList.toggle("copy-proof-below", button.getBoundingClientRect().top < 106);
    button.append(canvas);
    canvas.addEventListener("animationend", () => canvas.remove(), { once: true });
  }
  proofTimer = setTimeout(hideProof, 1900);
}

onMotionChange(hideProof);

export function clearQuestionCopyStatus() {
  questionVersion++;
  hideProof();
  status.textContent = "";
}

async function captureQuestion() {
  const version = questionVersion;
  await import("/vendor/html2canvas.js");
  if (version !== questionVersion) throw new Error("The question changed before capture.");
  const { width, height } = section.getBoundingClientRect();
  // Keep tall questions with code images within a 4096 × 4096 canvas.
  const scale = Math.min(2, 4096 / Math.ceil(width), 4096 / Math.ceil(height));
  const images = Array.from(section.querySelectorAll("img"), image => image.decode());
  const [canvas] = await Promise.all([
    globalThis.html2canvas(section, {
      scale,
      logging: false,
      onclone(_document, capture) {
        // The clone can have a different scrollbar width. Keep the card's live wrapping.
        capture.style.width = `${width}px`;
        capture.style.opacity = "1";
        // html2canvas can't parse the color-mix() gradients in the pointer
        // glow and selection wipe. Keep the theme's border, letter and tick.
        capture.style.setProperty("--highlight", "var(--panel)");
        for (const glow of capture.querySelectorAll(".answer > html2canvaspseudoelement")) glow.remove();
        for (const element of capture.querySelectorAll(".prompt, .answer, .answer-check")) {
          element.style.opacity = "1";
          element.style.transform = "none";
          element.removeAttribute("data-reveal-correct");
        }
      },
    }),
    ...images,
  ]);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve({ blob, canvas });
      else reject(new Error("The question image could not be encoded."));
    }, "image/png");
  });
}

button.addEventListener("click", async () => {
  if (button.hasAttribute("aria-disabled")) return;
  hideProof();
  if (!navigator.clipboard?.write || typeof ClipboardItem !== "function") {
    status.textContent = "This browser does not support copying images from this page.";
    return;
  }

  const version = questionVersion;
  button.setAttribute("aria-disabled", "true");
  status.textContent = "Copying image…";
  try {
    const capture = captureQuestion();
    const png = capture.then(({ blob }) => blob);
    // Queue the clipboard write during the click, before the async image is ready.
    const [{ canvas }] = await Promise.all([
      capture,
      png,
      Promise.resolve().then(() => navigator.clipboard.write([new ClipboardItem({ "image/png": png })])),
    ]);
    if (version === questionVersion && section.offsetWidth) {
      status.textContent = "Image copied. Paste it into your chat.";
      showProof(canvas);
    }
  } catch {
    if (version === questionVersion) {
      status.textContent = "Couldn’t copy the image. Try again or check your browser’s clipboard permissions.";
    }
  } finally {
    button.removeAttribute("aria-disabled");
  }
});
