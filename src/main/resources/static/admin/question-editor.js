import { adminRequest } from "./admin-api.js";

const byId = id => document.getElementById(id);
const dialog = byId("question-editor");
const form = byId("question-form");
const choices = byId("choice-list");
const addButton = byId("add-choice");
const cancelButton = byId("cancel-editor");
const saveButton = byId("save-question");
let editingId = null;

function refreshChoiceControls() {
  const rows = [...choices.children];
  addButton.disabled = rows.length >= 10;
  rows.forEach((row, index) => {
    const number = index + 1;
    row.querySelector(".choice-text").setAttribute("aria-label", `Choice ${number}`);
    row.querySelector('input[type="radio"]').setAttribute("aria-label", `Mark choice ${number} correct`);
    const remove = row.querySelector("button");
    remove.disabled = rows.length <= 2;
    remove.setAttribute("aria-label", `Remove choice ${number}`);
  });
}

function addChoice(choice = { text: "", correct: false }) {
  const row = document.createElement("div");
  row.className = "choice-row";
  const correct = document.createElement("input");
  correct.type = "radio";
  correct.name = "correct-choice";
  correct.required = true;
  correct.checked = choice.correct;
  const text = document.createElement("input");
  text.className = "choice-text";
  text.required = true;
  text.maxLength = 250;
  text.placeholder = "Answer choice";
  text.value = choice.text;
  const remove = document.createElement("button");
  remove.className = "admin-button";
  remove.type = "button";
  remove.textContent = "Remove";
  remove.addEventListener("click", () => {
    const nextRow = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    refreshChoiceControls();
    nextRow?.querySelector(".choice-text").focus();
  });
  row.append(correct, text, remove);
  choices.append(row);
  refreshChoiceControls();
  return text;
}

function questionPayload() {
  const text = byId("question-text").value.trim();
  const answerChoices = [...choices.children].map(row => ({
    text: row.querySelector(".choice-text").value.trim(),
    correct: row.querySelector('input[type="radio"]').checked,
  }));
  if (!text || answerChoices.some(choice => !choice.text)) {
    throw new Error("Enter a question and text for each answer choice.");
  }
  return {
    text,
    category: byId("question-category").value,
    explanation: byId("question-explanation").value.trim() || null,
    choices: answerChoices,
  };
}

export function openQuestionEditor(question = null) {
  editingId = question?.id ?? null;
  form.reset();
  byId("editor-heading").textContent = question ? "Edit question" : "New question";
  byId("editor-error").textContent = "";
  byId("question-text").value = question?.text || "";
  byId("question-category").value = question?.category || "GENERAL_KNOWLEDGE";
  byId("question-explanation").value = question?.explanation || "";
  choices.replaceChildren();
  for (const choice of question?.choices ?? [undefined, undefined]) {
    addChoice(choice);
  }
  dialog.showModal();
  byId("question-text").focus();
}

export function bindQuestionEditor(onSaved) {
  addButton.addEventListener("click", () => addChoice().focus());
  cancelButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (saveButton.disabled) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    form.reset();
    choices.replaceChildren();
    editingId = null;
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const errorLine = byId("editor-error");
    errorLine.textContent = "";
    let data;
    try {
      data = questionPayload();
    } catch (error) {
      errorLine.textContent = error.message;
      return;
    }

    const isEditing = editingId !== null;
    saveButton.disabled = cancelButton.disabled = byId("editor-fields").disabled = true;
    saveButton.textContent = "Saving…";
    try {
      await adminRequest(isEditing ? `/${editingId}` : "", {
        method: isEditing ? "PUT" : "POST",
        data,
      });
      dialog.close();
      onSaved(isEditing ? "Question updated." : "Question added.");
    } catch (error) {
      errorLine.textContent = error.status === 409
        ? "This question changed. Copy any edits, then reopen the latest version after refreshing the list."
        : error.message;
    } finally {
      saveButton.disabled = cancelButton.disabled = byId("editor-fields").disabled = false;
      saveButton.textContent = "Save question";
    }
  });
}
