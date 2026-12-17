const gridPercent = value => `${value / 40 * 100}%`;

function point(className, x, y) {
  const element = document.createElement("i");
  element.className = className;
  element.style.left = gridPercent(x);
  element.style.top = gridPercent(y);
  return element;
}

export function renderConstellation(symbol, strokes) {
  const stars = new Map();
  const lines = [];
  let segmentIndex = 0;
  for (const stroke of strokes) {
    for (const [index, [x, y]] of stroke.entries()) {
      const key = `${x},${y}`;
      if (!stars.has(key)) {
        const star = point("constellation-star", x, y);
        star.style.setProperty("--draw-delay", `${segmentIndex * 28}ms`);
        stars.set(key, star);
      }
      if (index === stroke.length - 1) continue;
      const [nextX, nextY] = stroke[index + 1];
      const line = point("constellation-line", x, y);
      line.style.width = gridPercent(Math.hypot(nextX - x, nextY - y));
      line.style.rotate = `${Math.atan2(nextY - y, nextX - x)}rad`;
      line.style.setProperty("--draw-delay", `${segmentIndex * 28}ms`);
      lines.push(line);
      segmentIndex++;
    }
  }
  symbol.replaceChildren(...lines, ...stars.values());
}
