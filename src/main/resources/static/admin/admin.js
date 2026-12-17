import { adminRequest, quizCategories, setAdminKey } from "./admin-api.js";
import { bindLibraryActions, openArchive } from "./library-actions.js";
import { bindQuestionEditor, openQuestionEditor } from "./question-editor.js";
import { clearReports, loadReports } from "./reports.js";

const byId = id => document.getElementById(id);
const signIn = byId("admin-sign-in");
const keyInput = byId("admin-key");
const unlock = signIn.querySelector("button");
const categoryFilter = byId("filter-category");
const statusFilter = byId("filter-status");
const list = byId("question-list");
const previous = byId("previous-page");
const next = byId("next-page");
const categoryLabels = new Map();
const libraryControls = ["new-question", "open-import", "refresh-questions", "lock-admin"]
  .map(byId).concat(categoryFilter, statusFilter);
let page = 0;
let totalPages = 0;

function selectOptions(categories) {
  categoryLabels.clear();
  categoryFilter.replaceChildren(new Option("All categories", ""));
  const editorCategory = byId("question-category");
  editorCategory.replaceChildren();
  for (const { id, label } of categories) {
    categoryLabels.set(id, label);
    categoryFilter.add(new Option(label, id));
    editorCategory.add(new Option(label, id));
  }
  byId("import-categories").textContent = `Category codes: ${[...categoryLabels.keys()].join(", ")}`;
}

function listRequest(pageNumber) {
  const query = new URLSearchParams({ page: pageNumber, size: 30 });
  if (categoryFilter.value) query.set("category", categoryFilter.value);
  if (statusFilter.value) query.set("archived", statusFilter.value);
  return adminRequest(`?${query}`);
}

function rowButton(text, questionHeading, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "admin-button";
  button.textContent = text;
  button.setAttribute("aria-describedby", questionHeading);
  button.addEventListener("click", action);
  return button;
}

function questionRow(question) {
  const row = document.createElement("li");
  row.className = "question-row";
  const copy = document.createElement("div");
  const heading = document.createElement("h3");
  heading.id = `question-${question.id}`;
  heading.textContent = question.text;
  const tags = document.createElement("div");
  tags.className = "question-tags";
  const category = document.createElement("span");
  category.className = "admin-muted";
  category.textContent = categoryLabels.get(question.category) ?? question.category;
  const status = document.createElement("span");
  status.className = "question-status";
  status.dataset.archived = question.archived;
  status.textContent = question.archived ? "Archived" : "Active";
  tags.append(category, status);
  copy.append(tags, heading);
  const actions = document.createElement("div");
  actions.className = "admin-actions";
  actions.append(rowButton("Edit", heading.id, () => openQuestionEditor(question)));
  if (!question.archived) {
    actions.append(rowButton("Archive", heading.id, () => openArchive(question)));
  }
  row.append(copy, actions);
  return row;
}

function setLibraryBusy(busy) {
  for (const control of [...libraryControls, ...list.querySelectorAll("button")]) {
    control.disabled = busy;
  }
  previous.disabled = busy || page === 0;
  next.disabled = busy || page + 1 >= totalPages;
  byId("question-results").setAttribute("aria-busy", busy);
}

function renderLibrary(results) {
  page = results.page;
  totalPages = results.totalPages;
  const { totalElements, questions } = results;
  byId("question-count").textContent = `${totalElements} ${totalElements === 1 ? "question" : "questions"}`;
  list.replaceChildren(...questions.map(questionRow));
  byId("question-empty").hidden = questions.length > 0;
  byId("question-pagination").hidden = totalPages <= 1;
  byId("page-count").textContent = `Page ${page + 1} of ${totalPages}`;
}

async function loadQuestions(pageNumber = 0, notice = "") {
  if (notice) loadReports();
  const errorLine = byId("library-error");
  errorLine.textContent = "";
  byId("library-notice").textContent = notice || "Loading questions…";
  setLibraryBusy(true);
  try {
    let results = await listRequest(pageNumber);
    if (pageNumber > 0 && pageNumber >= results.totalPages) {
      results = await listRequest(Math.max(0, results.totalPages - 1));
    }
    renderLibrary(results);
  } catch (error) {
    list.replaceChildren();
    byId("question-count").textContent = "";
    byId("question-pagination").hidden = true;
    byId("question-empty").hidden = true;
    errorLine.textContent = error.message;
  } finally {
    setLibraryBusy(false);
    byId("library-notice").textContent = notice;
  }
}

signIn.addEventListener("submit", async event => {
  event.preventDefault();
  if (unlock.disabled) return;
  unlock.disabled = keyInput.readOnly = true;
  unlock.textContent = "Unlocking…";
  byId("sign-in-error").textContent = "";
  setAdminKey(keyInput.value);
  try {
    const [categories, results] = await Promise.all([quizCategories(), listRequest(0)]);
    selectOptions(categories);
    renderLibrary(results);
    setLibraryBusy(false);
    signIn.reset();
    byId("admin-access").hidden = true;
    byId("question-library").hidden = false;
    loadReports(0);
    byId("lock-admin").hidden = false;
    byId("library-heading").focus();
  } catch (error) {
    setAdminKey("");
    byId("sign-in-error").textContent = error.message;
    keyInput.focus();
  } finally {
    unlock.disabled = keyInput.readOnly = false;
    unlock.textContent = "Unlock";
  }
});

byId("lock-admin").addEventListener("click", () => {
  setAdminKey("");
  clearReports();
  list.replaceChildren();
  categoryFilter.value = statusFilter.value = "";
  byId("library-error").textContent = byId("library-notice").textContent = "";
  byId("import-form").reset();
  byId("question-library").hidden = byId("lock-admin").hidden = true;
  byId("admin-access").hidden = false;
  keyInput.focus();
});

for (const filter of [categoryFilter, statusFilter]) {
  filter.addEventListener("change", () => loadQuestions().then(() => filter.focus()));
}
previous.addEventListener("click", () => loadQuestions(page - 1).then(() => byId("library-heading").focus()));
next.addEventListener("click", () => loadQuestions(page + 1).then(() => byId("library-heading").focus()));
const refresh = byId("refresh-questions");
refresh.addEventListener("click", () => loadQuestions(page).then(() => refresh.focus()));
byId("new-question").addEventListener("click", () => openQuestionEditor());
bindQuestionEditor(notice => loadQuestions(0, notice).then(() => byId("library-heading").focus()));
bindLibraryActions(
  notice => loadQuestions(page, notice).then(() => byId("library-heading").focus()),
  notice => loadQuestions(0, notice).then(() => byId("library-heading").focus()),
);
