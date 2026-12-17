import { renderCategoryConstellation } from "./category-sky.js?v=category-hand";

export function paintIcon(container, category) {
  const icon = container.querySelector(".category-icon");
  if (icon.dataset.category === category) return;
  icon.dataset.category = category;
  icon.replaceChildren();
  if (category) renderCategoryConstellation(icon, category);
}

export function showCategory(screen, label, category, name) {
  screen.dataset.category = category || "";
  paintIcon(label, category || "");
  label.lastElementChild.textContent = name;
}
