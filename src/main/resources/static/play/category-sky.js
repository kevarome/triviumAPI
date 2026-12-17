import { renderConstellation } from "./constellation.js";

const sky = document.getElementById("category-sky");

// The strokes join points on a 40-by-40 grid. Each symbol has a fixed spot around the deck.
const constellations = [
  ["GENERAL_KNOWLEDGE", 18, 12, [
    [[4, 9], [13, 8], [20, 13], [27, 8], [36, 9], [36, 30], [27, 29], [20, 34], [13, 29], [4, 30], [4, 9]],
    [[20, 13], [20, 34]],
  ]],
  ["SCIENCE_NATURE", 49, 11, [
    [[21, 3], [12, 15], [13, 24], [20, 29], [29, 25], [33, 15], [33, 5], [21, 3], [22, 18], [20, 29], [13, 37]],
  ]],
  ["GEOGRAPHY", 79, 12, [
    [[20, 3], [25, 15], [37, 20], [25, 25], [20, 37], [15, 25], [3, 20], [15, 15], [20, 3]],
    [[15, 15], [25, 25]],
  ]],
  ["ARTS_CULTURE", 10, 42, [
    [[10, 25], [10, 9], [32, 4], [32, 24], [28, 29], [22, 27], [23, 23], [32, 20]],
    [[10, 25], [10, 30], [6, 35], [2, 32], [3, 27], [10, 25]],
    [[10, 15], [32, 10]],
  ]],
  ["HISTORY", 90, 46, [
    [[8, 5], [32, 5], [28, 13], [20, 20], [12, 27], [8, 35], [32, 35], [28, 27], [20, 20], [12, 13], [8, 5]],
  ]],
  ["DEVOPS", 9, 63, [
    [[3, 20], [8, 12], [15, 12], [25, 28], [32, 28], [37, 20], [32, 12], [25, 12], [15, 28], [8, 28], [3, 20]],
  ]],
  ["ISA", 89, 65, [
    [[13, 9], [3, 20], [13, 31]],
    [[27, 9], [37, 20], [27, 31]],
  ]],
  ["ISA_SECURITY", 19, 87, [
    [[5, 9], [20, 4], [35, 9], [32, 25], [20, 36], [8, 25], [5, 9]],
    [[13, 19], [18, 24], [27, 14]],
  ]],
  ["OS", 50, 89, [
    [[9, 9], [31, 9], [31, 31], [9, 31], [9, 9]],
    [[15, 17], [23, 15], [25, 23], [17, 25], [15, 17]],
    [[14, 3], [14, 9]], [[26, 3], [26, 9]], [[14, 31], [14, 37]], [[26, 31], [26, 37]],
    [[3, 14], [9, 14]], [[3, 26], [9, 26]], [[31, 14], [37, 14]], [[31, 26], [37, 26]],
  ]],
  ["OS_LECTURES", 79, 87, [
    [[3, 15], [20, 5], [37, 15], [20, 24], [3, 15]],
    [[10, 19], [10, 28], [20, 34], [30, 28], [30, 19]],
    [[37, 15], [37, 31]],
  ]],
];

function buildConstellation(category, left, top, strokes) {
  const symbol = document.createElement("div");
  symbol.className = "category-constellation";
  symbol.dataset.category = category;
  symbol.style.setProperty("--constellation-x", `${left}%`);
  symbol.style.top = `${top}%`;
  symbol.hidden = true;

  renderConstellation(symbol, strokes);
  return symbol;
}

const symbols = constellations.map(values => buildConstellation(...values));
sky?.append(...symbols);

export function showCategoryConstellations(categories) {
  const selected = new Set(categories);
  for (const symbol of symbols) {
    symbol.hidden = !selected.has(symbol.dataset.category);
  }
}

export function renderCategoryConstellation(element, category) {
  const definition = constellations.find(([id]) => id === category);
  if (definition) renderConstellation(element, definition[3]);
}

export function replayCategoryConstellation(category) {
  const symbol = symbols.find(element => element.dataset.category === category && !element.hidden);
  for (const animation of symbol?.getAnimations({ subtree: true }) ?? []) {
    animation.currentTime = 0;
    animation.play();
  }
}
