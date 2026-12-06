import { adminRequest } from "./admin-api.js";

const byId = id => document.getElementById(id);
const archiveDialog = byId("archive-dialog");
const confirmArchive = byId("confirm-archive");
const cancelArchive = byId("cancel-archive");
const importDialog = byId("import-dialog");
const submitImport = byId("submit-import");
const cancelImport = byId("cancel-import");
let archiveId = null;

export function openArchive(question) {
  archiveId = question.id;
  byId("archive-prompt").textContent = question.text;
  byId("archive-error").textContent = "";
  archiveDialog.showModal();
}

function readImport() {
  let input;
  try {
    input = JSON.parse(byId("import-json").value);
  } catch {
    throw new Error("Enter valid JSON. Check for missing quotes, commas, or brackets.");
  }
  const questions = Array.isArray(input) ? input : input?.questions;
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 100) {
    throw new Error("Include a questions array with 1–100 questions.");
  }
  for (const [index, item] of questions.entries()) {
    const questionLabel = `Question ${index + 1}`;
    if (typeof item?.text !== "string" || !item.text.trim()) {
      throw new Error(`${questionLabel} must include question text.`);
    }
    const choices = item.choices;
    if (!Array.isArray(choices) || choices.length < 2 || choices.length > 10
        || !choices.every(choice => typeof choice?.text === "string" && choice.text.trim()
          && typeof choice.correct === "boolean")) {
      throw new Error(`${questionLabel} needs 2–10 choices with text and a true or false correct flag.`);
    }
    const correctCount = choices.filter(choice => choice.correct).length;
    if (item.multiple === true && correctCount < 2) {
      throw new Error(`${questionLabel} must have at least two correct choices.`);
    }
    if (item.multiple !== true && correctCount !== 1) {
      throw new Error(`${questionLabel} must have exactly one correct choice.`);
    }
  }
  return { questions };
}

export function bindLibraryActions(onArchive, onImport) {
  cancelArchive.addEventListener("click", () => archiveDialog.close());
  archiveDialog.addEventListener("cancel", event => {
    if (confirmArchive.disabled) event.preventDefault();
  });
  byId("archive-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (confirmArchive.disabled) return;
    const errorLine = byId("archive-error");
    errorLine.textContent = "";
    confirmArchive.disabled = cancelArchive.disabled = true;
    confirmArchive.textContent = "Archiving…";
    try {
      await adminRequest(`/${archiveId}`, { method: "DELETE" });
      archiveDialog.close();
      onArchive("Question archived.");
    } catch (error) {
      errorLine.textContent = error.status === 409
        ? "This question changed. Close and refresh the list to find its latest version."
        : error.message;
    } finally {
      confirmArchive.disabled = cancelArchive.disabled = false;
      confirmArchive.textContent = "Archive question";
    }
  });

  byId("open-import").addEventListener("click", () => {
    byId("import-error").textContent = "";
    importDialog.showModal();
    byId("import-json").focus();
  });
  cancelImport.addEventListener("click", () => importDialog.close());
  importDialog.addEventListener("cancel", event => {
    if (submitImport.disabled) event.preventDefault();
  });
  byId("import-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (submitImport.disabled) return;
    const errorLine = byId("import-error");
    errorLine.textContent = "";
    let data;
    try {
      data = readImport();
    } catch (error) {
      errorLine.textContent = error.message;
      return;
    }
    submitImport.disabled = cancelImport.disabled = byId("import-json").disabled = true;
    submitImport.textContent = "Importing…";
    try {
      const result = await adminRequest("/import", { method: "POST", data });
      byId("import-form").reset();
      importDialog.close();
      const count = result.ids.length;
      onImport(`${count} ${count === 1 ? "question" : "questions"} imported.`);
    } catch (error) {
      errorLine.textContent = error.message;
    } finally {
      submitImport.disabled = cancelImport.disabled = byId("import-json").disabled = false;
      submitImport.textContent = "Import";
    }
  });
}
