import { renderCategoryConstellation } from "./category-sky.js?v=category-hand";

// Use the same geometry as the selected card. Daily has its own dated foil.
export function renderCategoryEmblem(category) {
  const emblem = document.querySelector(".result-emblem");
  emblem.querySelector(".category-emblem-pattern")?.remove();
  if (!category || emblem.hasAttribute("data-daily")) return;
  const symbol = document.createElement("span");
  symbol.className = "category-emblem-pattern";
  renderCategoryConstellation(symbol, category);
  if (symbol.childElementCount) emblem.append(symbol);
}
