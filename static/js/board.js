"use strict";

// Depends on validate.js (showError, attachValidation) and filters.js (applyFilters,
// updateSummary, resetFilters, onFiltersChange), both loaded before this file.

const STAGES = ["applied", "interview", "offer", "rejected"];

// The browser's copy of the user's applications. The server holds the real data.
let applications = [];

// ---------- Talking to the server ----------

// Send a request to the server and return its JSON reply.
async function api(method, url, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);

  if (response.status === 401) {          // session expired or not logged in
    window.location.href = "/login";
    throw new Error("Please log in again.");
  }
  if (response.status === 204) return null; // success with no body (delete)

  let data = {};
  try {
    data = await response.json();
  } catch (err) {
    // The reply was not JSON; fall through to the generic message below.
  }
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

function showBoardError(message) {
  document.getElementById("board-error").textContent = message;
}

// ---------- Data actions (each changes the server, then the page) ----------

async function loadApplications() {
  try {
    applications = await api("GET", "/api/applications");
    render();
  } catch (err) {
    showBoardError(err.message);
  }
}

async function createApplication(values) {
  const created = await api("POST", "/api/applications", values);
  applications.push(created);
  resetFilters(); // so the new card is not hidden by an active search or filter
  render();
}

async function moveApplication(id, newStage) {
  // id and stage can come from a drop event, so never trust them blindly.
  if (!STAGES.includes(newStage)) return;
  const app = applications.find((a) => a.id === id);
  if (!app || app.stage === newStage) return;

  showBoardError("");
  try {
    const updated = await api("PATCH", "/api/applications/" + encodeURIComponent(id), {
      stage: newStage,
    });
    Object.assign(app, updated); // take the server's version, including the new history
    render();
  } catch (err) {
    showBoardError(err.message);
  }
}

async function deleteApplication(id) {
  showBoardError("");
  try {
    await api("DELETE", "/api/applications/" + encodeURIComponent(id));
    applications = applications.filter((a) => a.id !== id);
    render();
  } catch (err) {
    showBoardError(err.message);
  }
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
  const visible = applyFilters(applications); // search + stage filter + sort (filters.js)
  STAGES.forEach((stage) => {
    const list = document.getElementById("list-" + stage);
    const items = visible.filter((a) => a.stage === stage);
    list.replaceChildren(...items.map(buildCard));
    document.getElementById("count-" + stage).textContent = items.length;
  });
  updateSummary(visible.length, applications.length);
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

  addForm.addEventListener("submit", async (event) => {
    event.preventDefault(); // we send the data with fetch, not a normal form post

    let firstInvalid = null;
    fields.forEach(({ input, run }) => {
      if (!run() && firstInvalid === null) firstInvalid = input;
    });
    if (firstInvalid !== null) {
      firstInvalid.focus();
      return;
    }

    showBoardError("");
    try {
      await createApplication({
        company: company.value.trim(),
        role: role.value.trim(),
        appliedOn: appliedOn.value,
        resumeVersion: resumeVersion.value.trim(),
        notes: notes.value.trim(),
      });
    } catch (err) {
      showBoardError(err.message); // the server rejected it: keep what the user typed
      return;
    }

    addForm.reset();
    fields.forEach(({ input }) => showError(input, ""));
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

onFiltersChange(render); // redraw whenever a search, filter or sort control changes
loadApplications();
