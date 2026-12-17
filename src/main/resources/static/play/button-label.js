const startButton = document.getElementById("start-button");
const replayButton = document.getElementById("play-again");

function setRollingLabel(button, text) {
  const label = button.querySelector("[data-label]");
  const rollingLabel = button.querySelector(".button-label-roll");
  if (label.textContent === text && !rollingLabel.hidden) return;
  label.textContent = text;
  const characters = [...text].map((character, index) => {
    const clip = document.createElement("span");
    clip.className = "button-label-character";
    clip.style.setProperty("--character-delay", `${index * 16}ms`);
    const stack = document.createElement("span");
    const glyph = document.createElement("span");
    glyph.textContent = character === " " ? "\u00a0" : character;
    stack.append(glyph, glyph.cloneNode(true));
    clip.append(stack);
    return clip;
  });
  rollingLabel.replaceChildren(...characters);
  label.classList.add("sr-only");
  rollingLabel.hidden = false;
}

export function setStartLabel(text) {
  setRollingLabel(startButton, text);
}

export function setReplayLabel(text) {
  setRollingLabel(replayButton, text);
}
