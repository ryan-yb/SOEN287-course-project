"use strict";

// Depends on validate.js (loaded first) for showError() and attachValidation().

const STAGES = ["applied", "interview", "offer", "rejected"];

// Temporary in-memory storage. The server and JSON files replace this later.
let applications = [];
let nextId = 1;

// ---------- Data ----------

function createApplication(values) {
  return {
    id: "a" + nextId++,
    company: values.company,
    role: values.role,
    stage: "applied",
    appliedOn: values.appliedOn,
    resumeVersion: values.resumeVersion,
    notes: values.notes,
    history: [{ from: null, to: "applied", at: new Date().toISOString() }],
  };
}

function moveApplication(id, newStage) {
  // id and stage can come from a drop event, so never trust them blindly.
  if (!STAGES.includes(newStage)) return;
  const app = applications.find((a) => a.id === id);
  if (!app || app.stage === newStage) return;
  app.history.push({ from: app.stage, to: newStage, at: new Date().toISOString() });
  app.stage = newStage;
  render();
}

function deleteApplication(id) {
  applications = applications.filter((a) => a.id !== id);
  render();
}

// ---------- Rendering ----------

function addLine(parent, tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text; // textContent: user text is never treated as HTML
  parent.appendChild(el);
}

function buildCard(app) {
  const li = document.createElement("li");
  li.className = "card";
  li.draggable = true;

  addLine(li, "strong", "company", app.company);
  addLine(li, "div", "role", app.role);
  addLine(li, "div", "meta", "Applied: " + app.appliedOn);
  if (app.resumeVersion) addLine(li, "div", "meta", "Resume: " + app.resumeVersion);
  if (app.notes) addLine(li, "p", "notes", app.notes);

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "delete";
  deleteBtn.textContent = "Delete";
  deleteBtn.setAttribute("aria-label", "Delete application: " + app.company);
  deleteBtn.addEventListener("click", () => deleteApplication(app.id));
  li.appendChild(deleteBtn);

  li.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("text/plain", app.id);
    event.dataTransfer.effectAllowed = "move";
    li.classList.add("dragging");
  });
  li.addEventListener("dragend", () => li.classList.remove("dragging"));

  return li;
}

function render() {
  STAGES.forEach((stage) => {
    const list = document.getElementById("list-" + stage);
    const items = applications.filter((a) => a.stage === stage);
    list.replaceChildren(...items.map(buildCard));
    document.getElementById("count-" + stage).textContent = items.length;
  });
}

// ---------- Add-form validation ----------

function checkText(input, label, maxLength, required) {
  const value = input.value.trim();
  if (required && value === "") return label + " is required.";
  if (value.length > maxLength) {
    return label + " must be " + maxLength + " characters or fewer.";
  }
  return "";
}

// Local date as YYYY-MM-DD (toISOString would give the UTC date instead).
function todayString() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

function checkDate(input) {
  if (input.value === "") return "Date applied is required.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.value)) return "Enter a valid date.";
  if (input.value > todayString()) return "Date applied cannot be in the future.";
  return "";
}

const addForm = document.getElementById("add-form");
if (addForm) {
  const company = document.getElementById("company");
  const role = document.getElementById("role");
  const appliedOn = document.getElementById("applied-on");
  const resumeVersion = document.getElementById("resume-version");
  const notes = document.getElementById("notes");

  appliedOn.max = todayString();

  const fields = [
    { input: company, run: attachValidation(company, () => checkText(company, "Company", 100, true)) },
    { input: role, run: attachValidation(role, () => checkText(role, "Role", 100, true)) },
    { input: appliedOn, run: attachValidation(appliedOn, () => checkDate(appliedOn)) },
    { input: resumeVersion, run: attachValidation(resumeVersion, () => checkText(resumeVersion, "Resume version", 50, false)) },
    { input: notes, run: attachValidation(notes, () => checkText(notes, "Notes", 500, false)) },
  ];

  addForm.addEventListener("submit", (event) => {
    event.preventDefault(); // no server yet: handle the submit here

    let firstInvalid = null;
    fields.forEach(({ input, run }) => {
      if (!run() && firstInvalid === null) firstInvalid = input;
    });
    if (firstInvalid !== null) {
      firstInvalid.focus();
      return;
    }

    applications.push(createApplication({
      company: company.value.trim(),
      role: role.value.trim(),
      appliedOn: appliedOn.value,
      resumeVersion: resumeVersion.value.trim(),
      notes: notes.value.trim(),
    }));

    addForm.reset();
    fields.forEach(({ input }) => showError(input, ""));
    render();
    company.focus();
  });
}

// ---------- Drag and drop ----------

document.querySelectorAll(".column").forEach((column) => {
  const stage = column.querySelector(".card-list").dataset.stage;

  column.addEventListener("dragover", (event) => {
    event.preventDefault(); // required, otherwise the browser forbids dropping here
    column.classList.add("drag-over");
  });

  column.addEventListener("dragleave", (event) => {
    // Ignore moves between the column's own children (prevents flicker).
    if (!column.contains(event.relatedTarget)) column.classList.remove("drag-over");
  });

  column.addEventListener("drop", (event) => {
    event.preventDefault();
    column.classList.remove("drag-over");
    moveApplication(event.dataTransfer.getData("text/plain"), stage);
  });
});

render();