import { requestJson } from "../play/quiz-session.js?v=round-controls";

const finishes = document.createElement("style");
document.head.append(finishes);
let generation = 0;

// Match both faces of the moving stack and the hand, including newly dealt
// cards. A late response for a previous player must never decorate this deck.
export async function applyAtlasCards(player) {
  const requested = ++generation;
  finishes.textContent = "";
  if (!player) return;
  try {
    const ids = await requestJson("/api/profile/unlocks", { apiKey: player.apiKey });
    if (requested !== generation) return;
    finishes.textContent = ids.map(id => {
      const category = CSS.escape(id);
      const hand = `#category-hand .category-hand-card[value="${category}"]`;
      return `
        #welcome-screen .art-card.front[data-category="${category}"], ${hand} .category-hand-face {
          background: var(--atlas-foil);
          border-color: #fff6bd;
          color: var(--category-ink);
        }
        ${hand} .category-hand-count { color: inherit; }
        ${hand} .category-hand-face::before { background: var(--category-ink); }`;
    }).join("\n");
  } catch {
    // An unavailable profile should never prevent a round from starting.
  }
}
