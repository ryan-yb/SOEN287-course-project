"use strict";

// Deliberately loose pattern: the server is the real authority on emails.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Show (or clear) an error message under an input.
function showError(input, message) {
  const errorEl = document.getElementById(input.id + "-error");
  errorEl.textContent = message;
  input.setAttribute("aria-invalid", message ? "true" : "false");
}

// Each check returns an error message, or "" when the value is fine.
function checkEmail(input) {
  const value = input.value.trim();
  if (value === "") return "Email is required.";
  if (!EMAIL_PATTERN.test(value)) return "Enter a valid email address.";
  return "";
}

function checkPassword(input, enforceLength) {
  if (input.value === "") return "Password is required.";
  if (enforceLength && input.value.length < input.minLength) {
    return "Password must be at least " + input.minLength + " characters.";
  }
  return "";
}

function checkConfirm(confirmInput, passwordInput) {
  if (confirmInput.value === "") return "Please confirm your password.";
  if (confirmInput.value !== passwordInput.value) return "Passwords do not match.";
  return "";
}

// Wire one input to its check. Returns a function that runs the check.
function attachValidation(input, check) {
  const run = () => {
    const message = check();
    showError(input, message);
    return message === "";
  };
  // Validate when the user leaves the field...
  input.addEventListener("blur", run);
  // ...and re-check while typing, but only once an error is showing.
  input.addEventListener("input", () => {
    if (input.getAttribute("aria-invalid") === "true") run();
  });
  return run;
}

// On submit, run every check; block the submit if any fail.
function setupForm(form, fields) {
  form.addEventListener("submit", (event) => {
    let firstInvalid = null;
    fields.forEach(({ input, run }) => {
      if (!run() && firstInvalid === null) firstInvalid = input;
    });
    if (firstInvalid !== null) {
      event.preventDefault();
      firstInvalid.focus();
    }
  });
}

// ---- Register page ----
const registerForm = document.getElementById("register-form");
if (registerForm) {
  const email = document.getElementById("email");
  const password = document.getElementById("password");
  const confirm = document.getElementById("confirm-password");

  const runEmail = attachValidation(email, () => checkEmail(email));
  const runPassword = attachValidation(password, () => checkPassword(password, true));
  const runConfirm = attachValidation(confirm, () => checkConfirm(confirm, password));

  // If the password changes after confirming, re-check the match.
  password.addEventListener("input", () => {
    if (confirm.value !== "") runConfirm();
  });

  setupForm(registerForm, [
    { input: email, run: runEmail },
    { input: password, run: runPassword },
    { input: confirm, run: runConfirm },
  ]);
}

// ---- Login page ----
const loginForm = document.getElementById("login-form");
if (loginForm) {
  const email = document.getElementById("email");
  const password = document.getElementById("password");

  const runEmail = attachValidation(email, () => checkEmail(email));
  const runPassword = attachValidation(password, () => checkPassword(password, false));

  setupForm(loginForm, [
    { input: email, run: runEmail },
    { input: password, run: runPassword },
  ]);
}