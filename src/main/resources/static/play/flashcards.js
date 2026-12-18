import { requestJson } from "./quiz-session.js?v=round-controls";
import { renderQuestionContent } from "./question-content.js?v=focus";
import { motionLevel } from "./motion-preference.js";
import { flashSettings } from "./player-setup.js?v=layout";
import { bindNotebook, answerContent } from "./notebook.js";

const byId = id => document.getElementById(id);
const dialog = byId("flashcards");
const setup = byId("flash-setup");
const source = byId("flash-source");
const sheet = byId("flash-sheet");
const flip = byId("flip-card");
const recall = byId("flash-recall");
const progress = byId("flash-progress");
const meter = byId("flash-meter");
const error = byId("flash-error");
let session;

function display(panel) {
  for (const id of ["flash-setup", "flash-session", "flash-done"]) byId(id).hidden = id !== panel;
  byId("flash-title").hidden = panel === "flash-session";
  error.textContent = "";
}

function hint() {
  const settings = flashSettings();
  const label = byId("category").selectedOptions[0]?.textContent || "Mixed";
  const detail = settings.sourceNumbers ? " · " + settings.sourceNumbers.length + " sources"
    : settings.categories ? " · " + settings.categories.length + " categories" : "";
  byId("flash-hint").textContent = source.value === "PRACTICE"
    ? label + detail + " · " + (settings.count ? "Up to " + settings.count + " cards" : "All available cards")
    : "Uses all available cards in this deck.";
}

function animate(frames) {
  if (motionLevel() === "reduced") return;
  return sheet.animate(motionLevel() === "full" ? frames : [{ opacity: .5 }, { opacity: 1 }],
    { duration: 210, easing: "cubic-bezier(.2,.8,.25,1)" });
}

function deal() {
  const { cards, index, repeat } = session;
  meter.max = cards.length;
  meter.value = index;
  if (index === cards.length) {
    display("flash-done");
    progress.textContent = "Deck complete";
    byId("flash-summary").textContent = cards.length + (cards.length === 1 ? " card studied. " : " cards studied. ")
      + (repeat.length ? repeat.length + " ready to revisit now." : "All scheduled for later in Smart Review.");
    byId("flash-again").hidden = !repeat.length;
    (repeat.length ? byId("flash-again") : byId("flash-done").querySelector("[data-close]")).focus();
    return;
  }
  display("flash-session");
  const card = cards[index];
  progress.textContent = (index + 1) + " / " + cards.length + " · " + card.categoryLabel;
  flip.hidden = false;
  recall.hidden = true;
  renderQuestionContent(sheet, card.text);
  sheet.scrollTop = 0;
  sheet.focus({ preventScroll: true });
  dialog.scrollTop = 0;
  animate([{ transform: "translateY(8px) scale(.98)", opacity: .4 }, { transform: "none", opacity: 1 }]);
}

async function start(body) {
  const active = session;
  const submit = setup.querySelector("button");
  submit.disabled = true;
  error.textContent = "";
  progress.textContent = "Preparing cards…";
  try {
    if (body.categories?.length === 0) throw new Error("Choose at least one practice category first.");
    const cards = await requestJson("/api/quiz/flashcards", { apiKey: active.player.apiKey, body });
    if (active !== session) return;
    if (!cards.length) throw new Error({
      REVIEW: "All caught up. Try another deck while you wait.",
      BOOKMARKS: "No unlocked bookmarks yet. Save a question during practice.",
      MISTAKES: "No available mistakes. Missed questions appear after a round closes.",
      PRACTICE: "No available cards. Check your filters or finish any open exams and challenges.",
    }[body.source]);
    Object.assign(active, { cards, index: 0, repeat: [] });
    deal();
  } catch (err) {
    if (active !== session) return;
    progress.textContent = "Self-study · Unranked";
    error.textContent = err.message;
  } finally {
    if (active === session) submit.disabled = false;
  }
}

async function reveal() {
  const active = session;
  if (!active?.cards || active.flipping || flip.hidden || byId("flash-session").hidden) return;
  const card = active.cards[active.index];
  if (motionLevel() === "full") {
    active.flipping = true;
    const turn = sheet.animate([{ transform: "none" }, { transform: "perspective(900px) rotateY(90deg)" }],
      { duration: 150, easing: "ease-in" });
    await turn.finished.catch(() => {});
    if (active !== session) return;
    active.flipping = false;
  }
  flip.hidden = true;
  recall.hidden = false;
  sheet.replaceChildren(answerContent(card));
  const prompt = document.createElement("details");
  const label = document.createElement("summary");
  label.textContent = "Question and choices";
  const text = document.createElement("div");
  renderQuestionContent(text, card.text);
  prompt.append(label, text);
  const choices = document.createElement("ol");
  choices.type = "A";
  for (const choice of card.choices) {
    const item = document.createElement("li");
    renderQuestionContent(item, choice);
    choices.append(item);
  }
  prompt.append(choices);
  sheet.append(prompt);
  sheet.scrollTop = 0;
  sheet.focus({ preventScroll: true });
  animate([{ transform: "perspective(900px) rotateY(-89deg)" }, { transform: "perspective(900px) rotateY(0)" }]);
}

async function rate(value) {
  const active = session;
  if (!active || active.saving || recall.hidden || byId("flash-session").hidden) return;
  const card = active.cards[active.index];
  active.saving = recall.inert = true;
  try {
    await requestJson("/api/quiz/flashcards/" + card.id, {
      apiKey: active.player.apiKey, method: "PUT", body: { recall: value },
    });
    active.changed = true;
    if (active !== session) return active.refresh();
    if (value === "AGAIN") active.repeat.push(card);
    active.index++;
    deal();
  } catch (err) {
    if (active === session) error.textContent = err.message;
  } finally {
    if (active === session) active.saving = recall.inert = false;
  }
}

export function bindStudyDecks(ensurePlayer, refresh) {
  async function open(type = "PRACTICE", questionIds) {
    const player = await ensurePlayer();
    if (!player || dialog.open) return;
    session = { player, refresh };
    display("flash-setup");
    progress.textContent = "Self-study · Unranked";
    source.value = type;
    setup.querySelector("button").disabled = recall.inert = false;
    hint();
    dialog.showModal();
    if (type !== "PRACTICE") start({ source: type, questionIds });
  }
  const openNotebook = bindNotebook(ensurePlayer, ids => open("MISTAKES", ids));
  byId("flash-review").onclick = () => { byId("study-review").close(); open("REVIEW"); };
  byId("flash-bookmarks").onclick = () => {
    const ids = Array.from(document.querySelectorAll("#bookmark-list input:checked"), box => Number(box.value));
    if (!ids.length) return;
    byId("bookmarks-dialog").close();
    open("BOOKMARKS", ids);
  };
  source.onchange = hint;
  document.addEventListener("categories-ready", () => { if (dialog.open) hint(); });
  setup.onsubmit = event => {
    event.preventDefault();
    start({ source: source.value, ...(source.value === "PRACTICE" ? flashSettings() : {}) });
  };
  flip.onclick = reveal;
  byId("flash-back").onclick = deal;
  recall.onclick = event => {
    const button = event.target.closest("button");
    if (button?.value) rate(button.value);
  };
  byId("flash-again").onclick = () => {
    Object.assign(session, { cards: session.repeat, index: 0, repeat: [] });
    deal();
  };
  dialog.onkeydown = event => {
    if (!document.body.hasAttribute("data-play-keys") || byId("flash-session").hidden ||
        event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Space" && event.target === sheet && !session.saving) {
      event.preventDefault();
      if (flip.hidden) deal();
      else reveal();
    } else if (/^[1-4]$/.test(event.key) && !recall.hidden) {
      rate(recall.querySelectorAll("button[value]")[Number(event.key) - 1].value);
    }
  };
  dialog.onclose = () => {
    if (session?.changed) refresh();
    session = null;
    sheet.replaceChildren();
  };
  return { openNotebook, openFlashcards: open };
}
