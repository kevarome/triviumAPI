// The actual text always contains just the final value, including for live regions.
// The outgoing digit is painted with CSS and never enters the accessibility tree.
export function rollNumber(element, value, after = "", before = "") {
  const number = value.toLocaleString();
  const previous = element.dataset.count;
  const descending = value < Number(element.dataset.lastNumber);
  element.dataset.lastNumber = value;
  const label = before + number + after;
  if (label === element.textContent && previous === number) return;
  element.dataset.count = number;
  if (!previous || previous === number || document.documentElement.dataset.motion !== "full") {
    element.textContent = label;
    return;
  }

  const digits = document.createElement("span");
  digits.className = "rolling-count";
  for (const [index, digit] of [...number].entries()) {
    const prior = previous[previous.length - number.length + index] ?? " ";
    if (digit === prior) digits.append(digit);
    else {
      const column = document.createElement("span");
      const face = document.createElement("span");
      const old = document.createElement("i");
      old.setAttribute("aria-hidden", "true");
      old.dataset.prior = prior;
      face.style.setProperty("--direction", descending ? "-1" : "1");
      face.style.animationDelay = index * 32 + "ms";
      face.textContent = digit;
      face.append(old);
      column.append(face);
      digits.append(column);
    }
  }
  element.replaceChildren(before, digits, after);
}
