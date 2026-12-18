const svg = "http://www.w3.org/2000/svg";

// Measure each wrapped line, so the pen never crosses the empty gap between lines.
// Images and code blocks get one stroke across the whole object.
function drawInk(text) {
  const content = text.firstElementChild;
  const box = text.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const range = document.createRange();
  range.selectNodeContents(content);
  const lines = content.childElementCount ? [content.getBoundingClientRect()]
    : [...range.getClientRects()].filter(line => line.width);
  const ink = text.querySelector(".answer-strike");
  ink.replaceChildren(...lines.map((line, index) => {
    const stroke = document.createElementNS(svg, "path");
    const x = (line.left - box.left) / box.width * 100;
    const y = (line.top - box.top + line.height / 2) / box.height * 100;
    const width = line.width / box.width * 100;
    const bend = (index % 2 ? -1 : 1) * 130 / box.height;
    stroke.setAttribute("d", `M${x} ${y + bend} c${width * .28} ${-4 * bend} ${width * .65} ${bend} ${width} ${-2 * bend}`);
    stroke.setAttribute("vector-effect", "non-scaling-stroke");
    return stroke;
  }));
}

const sizes = new ResizeObserver(entries => {
  for (const { target } of entries) drawInk(target);
});

function addInk(text) {
  const content = document.createElement("span");
  content.append(...text.childNodes);
  const ink = document.createElementNS(svg, "svg");
  ink.classList.add("answer-strike");
  ink.setAttribute("viewBox", "0 0 100 100");
  ink.setAttribute("preserveAspectRatio", "none");
  ink.setAttribute("aria-hidden", "true");
  ink.setAttribute("data-html2canvas-ignore", "");
  text.append(content, ink);
}

export function clearElimination() {
  sizes.disconnect();
}

export function bindElimination(choices, round, saveRound) {
  clearElimination();
  const questionId = round.questions[round.index].id;
  const prior = round.eliminated?.[questionId];
  const eliminated = new Set(Array.isArray(prior) ? prior : []);
  for (const label of choices.querySelectorAll(".answer")) {
    const input = label.querySelector("input");
    const id = Number(input.value);
    const letter = label.querySelector(".answer-key").textContent;
    const text = label.querySelector(".answer-text");
    text.id = "choice-text-" + letter;
    input.setAttribute("aria-labelledby", text.id);
    addInk(text);

    // Keep the fieldset's numbered form controls exclusively for answer shortcuts.
    const toggle = document.createElement("span");
    toggle.className = "eliminate-choice";
    toggle.tabIndex = 0;
    toggle.setAttribute("role", "button");
    toggle.setAttribute("aria-label", "Eliminate answer " + letter);
    toggle.setAttribute("data-html2canvas-ignore", "");
    toggle.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17 7c-1-2-3-3-6-3C5 4 4 9 10 11m4 2c7 2 4 7-2 7-3 0-5-1-6-3M3 12h18"/>
      <path d="M4 5v6h6M4 11a8 8 0 1 1 2 7"/>
    </svg>`;
    label.append(toggle);

    function paint() {
      const active = eliminated.has(id);
      toggle.setAttribute("aria-pressed", String(active));
      toggle.title = (active ? "Restore answer " : "Eliminate answer ") + letter;
      if (active) {
        input.setAttribute("aria-description", "Eliminated. Select to restore.");
        sizes.observe(text);
      } else {
        input.removeAttribute("aria-description");
        sizes.unobserve(text);
      }
    }
    function update() {
      (round.eliminated ??= {})[questionId] = [...eliminated];
      paint();
    }
    function toggleChoice(event) {
      event.preventDefault(); // Don't trigger the label's input.
      if (choices.disabled || input.checked || event.repeat) return;
      if (!eliminated.delete(id)) eliminated.add(id);
      update();
      saveRound(round);
    }
    toggle.addEventListener("click", toggleChoice);
    toggle.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") toggleChoice(event);
    });
    // Selecting by mouse, touch or number key takes precedence over a pencil mark.
    input.addEventListener("change", () => {
      if (input.checked && eliminated.delete(id)) update();
    });
    paint();
  }
}
