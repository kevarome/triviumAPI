import { adminRequest } from "./admin-api.js";
import { openQuestionEditor } from "./question-editor.js";

const byId = id => document.getElementById(id);
const inbox = byId("reports-inbox");
const count = byId("report-count");
const list = byId("report-list");
const status = byId("report-status");
const errorLine = byId("report-error");
const refresh = byId("refresh-reports");
const previous = byId("reports-prev");
const next = byId("reports-next");
const reasons = { incorrect: "Incorrect answer", unclear: "Unclear wording", image: "Broken image", other: "Other" };
const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
let generation = 0;
let page = 0;
let totalPages = 0;

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function questionText(tag, text) {
  // A source image can be broken. Keep its fallback text available for review.
  const match = text.match(/ \[\[isa:(\d{2}-\d{2}-\d{2})\]\]$/);
  const el = element(tag, match ? text.slice(0, match.index) : text);
  if (match) {
    const link = element("a", "Open image ↗");
    link.href = "/isa/" + match[1] + ".png";
    link.target = "_blank";
    link.rel = "noopener";
    el.append(" ", link);
  }
  return el;
}

function reportRow(report) {
  const { question, reason, note, reportedAt, daily, superseded } = report;
  const row = element("li", "", "question-row");
  const copy = element("div");
  const tags = element("div", "", "question-tags");
  const state = daily ? "Daily" : superseded ? "Earlier revision" : question.archived ? "Archived" : "Active";
  tags.append(element("span", reasons[reason], "question-status"),
    element("span", state + " · #" + question.id + " · " + timestamp.format(new Date(reportedAt)), "admin-muted"));
  const heading = questionText("h3", question.text);
  heading.id = "report-question-" + report.id;
  copy.append(tags, heading);
  if (note) copy.append(element("p", note, "report-note"));
  const details = element("details");
  const choices = element("ol");
  for (const choice of question.choices) {
    const item = questionText("li", choice.text);
    if (choice.correct) item.append(element("strong", "  ✓ Correct"));
    choices.append(item);
  }
  details.append(element("summary", "Answer key and explanation"), choices);
  if (question.explanation) details.append(element("p", question.explanation, "admin-muted"));
  copy.append(details);
  const actions = element("div", "", "admin-actions");
  function action(label, className, handler) {
    const button = element("button", label, "admin-button " + className);
    button.type = "button";
    button.setAttribute("aria-describedby", heading.id);
    button.addEventListener("click", handler);
    actions.append(button);
  }
  if (!daily && !superseded) action("Edit question", "edit-report", () => openQuestionEditor(question));
  action("Resolve", "resolve-report", () => loadReports(page, report.id));
  row.append(copy, actions);
  return row;
}

function busy(value) {
  list.setAttribute("aria-busy", value);
  for (const button of list.querySelectorAll("button")) button.disabled = value;
  refresh.disabled = value;
  previous.disabled = value || !page;
  next.disabled = value || page + 1 >= totalPages;
}

// Discard late responses after an administrator locks the page or changes keys.
export function clearReports() {
  generation++;
  inbox.open = false;
  list.replaceChildren();
  byId("report-pages").hidden = true;
  status.textContent = errorLine.textContent = count.textContent = "";
  count.removeAttribute("data-open");
}

export async function loadReports(target = page, resolveId = null) {
  const request = ++generation;
  busy(true);
  errorLine.textContent = "";
  status.textContent = "Loading reports…";
  try {
    if (resolveId !== null) {
      await adminRequest("/reports/" + resolveId + "/resolve", { method: "POST" });
      if (request !== generation) return;
    }
    let data = await adminRequest("/reports?page=" + target);
    if (request !== generation) return;
    if (target > 0 && target >= data.totalPages) {
      data = await adminRequest("/reports?page=" + Math.max(0, data.totalPages - 1));
      if (request !== generation) return;
    }
    page = data.page;
    totalPages = data.totalPages;
    list.replaceChildren(...data.reports.map(reportRow));
    count.textContent = data.totalElements + " open";
    count.toggleAttribute("data-open", data.totalElements > 0);
    byId("report-pages").hidden = totalPages <= 1;
    byId("reports-page").textContent = "Page " + (page + 1) + " of " + totalPages;
    status.textContent = (resolveId === null ? "" : "Report resolved. ") +
      (data.totalElements ? "Newest first. Resolve each report after reviewing it." : "No open reports.");
  } catch (error) {
    if (request !== generation) return;
    count.textContent = "Unavailable";
    status.textContent = "";
    errorLine.textContent = error.message;
    list.replaceChildren();
    byId("report-pages").hidden = true;
  } finally {
    if (request === generation) {
      busy(false);
      if (resolveId !== null || target !== 0) refresh.focus();
    }
  }
}

refresh.addEventListener("click", () => loadReports(0));
previous.addEventListener("click", () => loadReports(page - 1));
next.addEventListener("click", () => loadReports(page + 1));
