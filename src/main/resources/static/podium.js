import { currentPlayer, requestJson } from "/play/quiz-session.js?v=round-controls";

const podium = document.getElementById("podium");
const personalRank = document.getElementById("personal-rank");
const categories = document.getElementById("board-category");
const player = currentPlayer();
const number = new Intl.NumberFormat();
let visibility;
let revision = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export async function configureCategories(selected = "") {
  try {
    const catalog = await requestJson("/api/quiz/categories");
    const current = catalog.find(category => category.id === selected);
    for (const category of catalog) {
      categories.add(new Option(category.label, category.id, false, category === current));
    }
    categories.disabled = !catalog.length;
    if (current) {
      categories.dataset.active = "";
      document.querySelector(".eyebrow").textContent = current.label + " · All-time";
      document.querySelector("table").setAttribute("aria-label", current.label + " standings");
    }
    categories.addEventListener("change", () => {
      location.assign("/?" + new URLSearchParams({ category: categories.value }));
    });
    // Restoring this page from the browser's back cache also restores the
    // option that triggered navigation. Keep the picker in sync with its URL.
    window.addEventListener("pageshow", () => { categories.value = current?.id ?? ""; });
  } catch {
    categories.options[0].textContent = "Categories unavailable";
  }
}

export function playerCell(username) {
  const person = element("div", "player", "");
  const avatar = element("span", "avatar", Array.from(username)[0]?.toLocaleUpperCase());
  avatar.setAttribute("aria-hidden", "true");
  const identity = element("div", "identity", "");
  identity.append(element("bdi", "username", username));
  person.append(avatar, identity);
  return person;
}

function points(entry, total) {
  if (total) return entry.score == null ? "" : `${entry.score}/${total}`;
  return entry.correctAnswers == null ? "" : number.format(entry.correctAnswers) + " pts";
}

function makeCard(entry, total) {
  const card = element("li", "podium-card", "");
  // A tie shares the same metal and height, independently of display order.
  card.dataset.medal = entry.rank;
  card.dataset.player = entry.username;
  const name = element("bdi", "podium-name", entry.username);
  name.title = entry.username;
  card.append(element("span", "medallion", "#" + entry.rank), name,
    element("span", "podium-score", points(entry, total)));
  return card;
}

function pinPlacement(entry, total, row, card) {
  const rank = element("strong", "personal-place", "#" + number.format(entry.rank));
  const name = element("bdi", "personal-name", player.username);
  name.title = player.username;
  personalRank.replaceChildren(rank, name, element("span", "you", "You"));
  if (entry.questionsAnswered) {
    const percent = Math.round(100 * entry.correctAnswers / entry.questionsAnswered);
    personalRank.append(element("span", "personal-accuracy", percent + "% accuracy"));
  }
  personalRank.append(element("strong", "personal-score", points(entry, total)));
  personalRank.hidden = false;
  if (!row) return;
  row.dataset.you = "";
  row.querySelector(".username").after(element("span", "you", "You"));
  if (card) card.dataset.you = "";
  const visible = new Set();
  visibility = new IntersectionObserver((changes, observer) => {
    if (observer !== visibility) return;
    for (const change of changes) {
      if (change.isIntersecting && change.intersectionRatio >= .5) visible.add(change.target);
      else visible.delete(change.target);
    }
    personalRank.toggleAttribute("data-in-view", !!visible.size);
  }, { threshold: .5 });
  personalRank.setAttribute("data-in-view", "");
  visibility.observe(row);
  if (card) visibility.observe(card);
}

export async function renderPodium({ entries, total }, rows, placementUrl) {
  const request = ++revision;
  visibility?.disconnect();
  personalRank.hidden = true;
  personalRank.removeAttribute("data-in-view");
  podium.hidden = !entries.length;
  podium.replaceChildren(...entries.slice(0, 3).map(entry => makeCard(entry, total)));
  if (!entries.length || !player) return;
  const index = entries.findIndex(entry => entry.username === player.username);
  if (index >= 0) {
    pinPlacement(entries[index], total, rows[index], podium.children[index]);
    return;
  }
  if (entries.length < 50) return;
  // A player outside the public top 50 can still see their private placement.
  const own = await requestJson(placementUrl, { apiKey: player.apiKey }).catch(() => null);
  if (own && request === revision) pinPlacement(own, total);
}
