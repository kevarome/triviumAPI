import { requestJson } from "../play/quiz-session.js?v=round-controls";
import { renderCategoryConstellation } from "../play/category-sky.js?v=category-hand";

const finishes = document.createElement("style");
document.head.append(finishes);
let generation = 0;
let progress = new Map();
const stages = ["Printed", "Embossed", "Illuminated", "Animated", "Holographic", "Legendary"];

export function evolveCard(face, id) {
  const category = progress.get(id);
  const percent = category ? Math.floor(100 * category.mastered / category.available) : 0;
  const tier = Math.floor(percent / 20);
  if (tier) face.dataset.tier = tier;
  else delete face.dataset.tier;
  face.querySelector(".mastery-sheen")?.remove();
  if (tier >= 3) {
    const sheen = document.createElement("i");
    sheen.className = "mastery-sheen";
    face.append(sheen);
  }
  const label = stages[tier] + " · " + percent + "% mastery";
  if (face.classList.contains("category-hand-face")) {
    face.parentNode.title = label;
    face.parentNode.setAttribute("aria-description", label);
  } else if (face.classList.contains("front")) {
    face.querySelector(".mastery-sigil")?.remove();
    if (tier >= 2) {
      const sigil = document.createElement("span");
      sigil.className = "mastery-sigil";
      renderCategoryConstellation(sigil, id);
      face.querySelector(".art-core").append(sigil);
    }
  }
  return label + (tier < 5 ? " · " + stages[tier + 1] + " at " + (tier + 1) * 20 + "%" : "");
}

function refreshCards(categories) {
  progress = new Map(categories.map(category => [category.id, category]));
  for (const face of document.querySelectorAll(".deck-stack .front, .category-hand-face")) {
    evolveCard(face, face.dataset.category || face.parentNode.value);
  }
}

const rewards = [
  ["color", "Constellation", 2, { original: "Original", aquamarine: "Aquamarine", rose: "Rose", ice: "Ice blue" }],
  ["back", "Card back", 4, { original: "Classic", orbit: "Orbit", lattice: "Lattice" }],
  ["foil", "Finish", 6, { matte: "Matte", prism: "Prismatic", gold: "Sunrise gold" }],
];
const colors = { aquamarine: "#56f6cf", rose: "#ff99bc", ice: "#91ceff" };
const dawnInks = { aquamarine: "#00695e", rose: "#ab2454", ice: "#235b98" };
const key = (player, category) => "trivium.atlas." + player.username + "." + category.id;

function equipped(player, category) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key(player, category))); } catch { /* Use defaults. */ }
  const count = category.stars.filter(star => star.earned).length;
  const options = {};
  for (const [slot, , required, choices] of rewards) {
    const choice = saved?.[slot];
    options[slot] = count >= required && Object.hasOwn(choices, choice) ? choice
      : slot === "foil" && category.unlocked ? "prism" : Object.keys(choices)[0];
  }
  return options;
}

function rules(player, category) {
  const { color, back, foil } = equipped(player, category);
  const id = CSS.escape(category.id);
  const match = '[data-category="' + id + '"]';
  const hand = '#category-hand .category-hand-card[value="' + id + '"]';
  let css = "";
  if (colors[color]) css += match + ", " + hand + " { --category-accent:" + colors[color]
    + "; --equipped-ink:" + dawnInks[color] + " }";
  if (back !== "original") css += "#welcome-screen" + match + " .deck-stack :is(.back,.middle,.deck-sheets i),"
    + "#details" + match + " .back-preview { background:var(--back-" + back + ") }";
  if (category.unlocked) {
    // Once the final milestone is earned, an equipped finish overrides
    // the automatic hologram without losing the legendary frame.
    css += ".front" + match + ", " + hand + " .category-hand-face, #details" + match
      + " .foil-preview { --earned-finish:" + (foil === "matte"
      ? "var(--category-accent)" : "var(--atlas-" + foil + ")") + " }";
  }
  return css;
}

export function decorate(player, categories) {
  refreshCards(categories);
  finishes.textContent = categories.map(category => rules(player, category)).join("\n");
}

export function showRewards(player, categories, category) {
  const fields = document.getElementById("equipment");
  const status = document.getElementById("reward");
  document.getElementById("evolution").textContent =
    evolveCard(document.querySelector("#details .foil-preview"), category.id);
  const selected = equipped(player, category);
  const stars = category.stars.filter(star => star.earned).length;
  fields.replaceChildren();
  status.textContent = stars === 6 ? "All styles unlocked" : "Earn stars in this category to unlock styles.";
  for (const [slot, label, required, choices] of rewards) {
    const field = document.createElement("label");
    const menu = document.createElement("select");
    menu.id = "equip-" + slot;
    menu.disabled = stars < required;
    for (const [value, name] of Object.entries(choices)) menu.add(new Option(name, value));
    menu.value = selected[slot];
    menu.onchange = () => {
      selected[slot] = menu.value;
      try {
        localStorage.setItem(key(player, category), JSON.stringify(selected));
        decorate(player, categories);
        status.textContent = "Equipped for " + category.label + " on this device.";
      } catch {
        status.textContent = "Enable browser storage to equip card styles.";
        menu.value = equipped(player, category)[slot];
      }
    };
    field.append(label + (menu.disabled ? " · " + required + " ★" : ""), menu);
    fields.append(field);
  }
}

// Ignore late responses after a player switch.
export async function applyAtlasCards(player) {
  const requested = ++generation;
  finishes.textContent = "";
  refreshCards([]);
  if (!player) return;
  try {
    const categories = await requestJson("/api/profile/cards", { apiKey: player.apiKey });
    if (requested !== generation) return;
    decorate(player, categories);
  } catch {
    // An unavailable profile should never prevent a round from starting.
  }
}
