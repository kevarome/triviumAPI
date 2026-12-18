import { requestJson } from "./quiz-session.js?v=round-controls";
import { renderQuestionContent } from "./question-content.js?v=focus";

const byId = id => document.getElementById(id);
const dialog = byId("notebook");
const category = byId("note-category");
const reason = byId("note-reason");
const search = byId("find-note");
const list = byId("mistake-list");
const reasons = {
  CONCEPT: ["I didn’t know the concept", "Explain the answer in your own words before moving on."],
  MISREAD: ["I misread the question", "Read the prompt twice and look for words like “except” or “only”."],
  CONFUSED: ["I confused two answers", "Write down the difference between the two answers."],
  TIME: ["I ran out of time", "Try a short set without a timer, then repeat it at exam pace."],
  OTHER: ["Other", "Use your notes to choose one thing to try differently."],
};

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

export function answerContent(card) {
  const block = node("div", "", "study-answer");
  block.append(node("small", card.answers.length > 1 ? "Correct answers" : "Correct answer", "eyebrow"));
  for (const text of card.answers) {
    const answer = node("div");
    renderQuestionContent(answer, text);
    block.append(answer);
  }
  if (card.explanation) {
    const explanation = node("p");
    renderQuestionContent(explanation, card.explanation);
    block.append(explanation);
  }
  return block;
}

function reasonOptions(empty) {
  return [new Option(empty, ""), ...Object.entries(reasons).map(([key, [label]]) => new Option(label, key))];
}

function renderEntry(entry, player, refresh) {
  const { card, count, lastMiss } = entry;
  const row = node("details");
  const summary = node("summary");
  const title = card.text.replace(/ \[\[isa:[\d-]+\]\]$/, "");
  summary.append(node("small", card.categoryLabel + " · " + count + " missed · "
    + new Date(lastMiss).toLocaleDateString()), node("strong", title || "Image question"));
  row.append(summary);
  row.ontoggle = () => {
    if (!row.open || row.childElementCount > 1) return;
    const prompt = node("div", "", "note-prompt");
    renderQuestionContent(prompt, card.text);
    const form = node("form");
    const label = node("label", "Why did I miss this?", "field");
    const select = node("select");
    select.append(...reasonOptions("Choose a reason"));
    select.value = entry.reason || "";
    label.append(select);
    const notes = node("label", "Personal note", "field");
    const input = node("textarea");
    input.rows = 3;
    input.maxLength = 1000;
    input.value = entry.note;
    input.placeholder = "What will help you remember next time?";
    notes.append(input);
    const submit = node("button", "Save note", "action secondary");
    const status = node("span");
    status.role = "status";
    form.append(label, notes, submit, status);
    form.oninput = () => { status.textContent = "Unsaved"; };
    form.onsubmit = async event => {
      event.preventDefault();
      const body = { reason: select.value || null, note: input.value.trim() };
      submit.disabled = select.disabled = input.disabled = true;
      status.textContent = "Saving…";
      try {
        await requestJson("/api/quiz/mistakes/" + card.id, { apiKey: player.apiKey, method: "PUT", body });
        Object.assign(entry, body);
        status.textContent = "Saved ✓";
        if (row.isConnected) refresh();
      } catch (err) { status.textContent = err.message; }
      finally { submit.disabled = select.disabled = input.disabled = false; }
    };
    // The expanded prompt preserves code, line breaks and zoomable images.
    row.append(prompt, answerContent(card), form);
  };
  return row;
}

function topGroup(entries, getKey) {
  const groups = new Map();
  for (const entry of entries) {
    const key = getKey(entry);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length)[0];
}

function pattern(entries, study) {
  const focus = topGroup(entries, entry => entry.card.category);
  const cause = topGroup(focus, entry => entry.reason);
  const subject = focus[0].card.categoryLabel;
  byId("pattern-title").textContent = subject + " · " + focus.length + " of " + entries.length + " questions";
  byId("pattern-tip").textContent = cause
    ? "“" + reasons[cause[0].reason][0] + "” · " + cause.length + " in this category. " + reasons[cause[0].reason][1]
    : "Start with " + subject + ". Record why you missed each question to spot patterns.";
  byId("practice-pattern").onclick = () => study(focus.map(entry => entry.card.id));
}

export function bindNotebook(ensurePlayer, study) {
  const workspace = byId("notebook-workspace");
  const status = byId("notebook-status");
  const all = byId("flash-mistakes");
  let load = 0;
  async function open(target) {
    const player = await ensurePlayer();
    if (!player || dialog.open) return;
    const current = ++load;
    workspace.hidden = true;
    status.textContent = "Finding missed questions…";
    dialog.showModal();
    try {
      const entries = await requestJson("/api/quiz/mistakes", { apiKey: player.apiKey });
      if (!dialog.open || load !== current) return;
      const selected = entries.find(entry => entry.card.id === target);
      status.textContent = !entries.length ? "Missed questions appear here after a completed round. Daily answers unlock at midnight UTC."
        : target && !selected ? "This question is unavailable or still locked."
        : "Open a question to review the answer and add a note. Daily answers unlock at midnight UTC.";
      if (!entries.length) return;
      const topics = new Map(entries.map(({ card }) => [card.category, card.categoryLabel]));
      category.replaceChildren(new Option("All categories", ""), ...Array.from(topics, ([key, name]) => new Option(name, key)));
      reason.replaceChildren(...reasonOptions("All reasons"), new Option("No reason yet", "none"));
      search.value = "";
      const rows = entries.map(entry => renderEntry(entry, player, () => { pattern(entries, study); filter(); }));
      function filter() {
        const query = search.value.trim().toLowerCase();
        const visible = entries.filter((entry, index) => {
          const match = (!category.value || category.value === entry.card.category)
            && (!reason.value || reason.value === (entry.reason || "none"))
            && (entry.card.text + " " + entry.note).toLowerCase().includes(query);
          rows[index].hidden = !match;
          return match;
        });
        all.disabled = !visible.length;
        all.onclick = () => study(visible.map(entry => entry.card.id));
        byId("match-count").textContent = visible.length + (visible.length === 1 ? " question" : " questions");
      }
      search.oninput = category.onchange = reason.onchange = filter;
      list.replaceChildren(...rows);
      workspace.hidden = false;
      pattern(entries, study);
      filter();
      if (selected) {
        const row = rows[entries.indexOf(selected)];
        row.open = true;
        row.querySelector("summary").focus();
        row.scrollIntoView({ block: "start" });
      }
    } catch (err) { status.textContent = err.message; }
  }
  dialog.onclose = () => {
    list.replaceChildren();
    search.oninput = category.onchange = reason.onchange = all.onclick = byId("practice-pattern").onclick = null;
  };
  document.addEventListener("study-note", event => open(event.detail));
  return open;
}
