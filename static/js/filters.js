"use strict";

// Search, filter and sort for the dashboard. Load this BEFORE board.js.
// board.js calls applyFilters() when it draws the board, updateSummary() with the
// counts, and registers a callback with onFiltersChange() so it redraws on change.

const filterControls = {
  search: document.getElementById("search"),
  stage: document.getElementById("filter-stage"),
  sort: document.getElementById("sort"),
  clear: document.getElementById("clear-filters"),
  summary: document.getElementById("result-summary"),
};

function currentQuery() {
  return filterControls.search.value.trim().toLowerCase();
}

function filtersActive() {
  return currentQuery() !== "" || filterControls.stage.value !== "all";
}

// True if the search text appears in the company, role, resume version or notes.
function matchesSearch(app, query) {
  if (query === "") return true;
  const text = [app.company, app.role, app.resumeVersion, app.notes].join(" ").toLowerCase();
  return text.includes(query);
}

function sortApplications(list, sortKey) {
  const sorted = list.slice(); // sort a copy: never reorder the real array
  if (sortKey === "company") {
    sorted.sort((a, b) => a.company.localeCompare(b.company, undefined, { sensitivity: "base" }));
  } else if (sortKey === "oldest") {
    sorted.sort((a, b) => a.appliedOn.localeCompare(b.appliedOn)); // YYYY-MM-DD sorts as text
  } else {
    sorted.sort((a, b) => b.appliedOn.localeCompare(a.appliedOn)); // "newest"
  }
  return sorted;
}

// Returns the applications to show: filtered by search text and stage, then sorted.
function applyFilters(list) {
  const query = currentQuery();
  const stage = filterControls.stage.value;
  const matching = list.filter(
    (app) => matchesSearch(app, query) && (stage === "all" || app.stage === stage)
  );
  return sortApplications(matching, filterControls.sort.value);
}

// Show "Showing X of Y applications" under the controls.
function updateSummary(shown, total) {
  let message;
  if (total === 0) {
    message = "No applications yet.";
  } else if (filtersActive() && shown === 0) {
    message = "No applications match your filters.";
  } else if (filtersActive()) {
    message = "Showing " + shown + " of " + total + " applications.";
  } else {
    message = total + (total === 1 ? " application." : " applications.");
  }
  filterControls.summary.textContent = message;
}

// Clear the search and stage filter (keeps the chosen sort order).
function resetFilters() {
  filterControls.search.value = "";
  filterControls.stage.value = "all";
}

// Run callback whenever the user changes a control.
function onFiltersChange(callback) {
  filterControls.search.addEventListener("input", callback);
  filterControls.stage.addEventListener("change", callback);
  filterControls.sort.addEventListener("change", callback);
  filterControls.clear.addEventListener("click", () => {
    resetFilters();
    filterControls.sort.value = "newest";
    callback();
  });
}
