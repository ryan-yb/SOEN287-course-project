# JobTrack

A job-application tracker. Each user keeps a private board of applications and moves them through four stages: Applied, Interview, Offer and Rejected.

SOEN 287 (Web Programming) course project, Fall 2026, Concordia University. Originally proposed as "Pipeline"; renamed JobTrack.

## Team

- Ryan Yaacoub (individual project)

## Tech stack

- Front end: HTML5, CSS (Grid and flexbox, responsive down to phone width), JavaScript with the DOM and the Fetch API
- Back end: Python 3 with Flask (sessions, Jinja templates, JSON API)
- Storage: JSON files in `data/` (no SQL database)
- Passwords: hashed with Werkzeug (PBKDF2-SHA256, salted)
- Configuration: `python-dotenv` reads the secret key from `.env`

## Features

- [x] Public landing page
- [x] Registration and login, with hashed passwords and session cookies
- [x] Protected dashboard (redirects to login when signed out)
- [x] Add, view, move and delete applications (company, role, date applied, resume version, notes)
- [x] Drag and drop between stages, saved to the server
- [x] Search, filter by stage and sort, with live counts
- [x] Live form validation in the browser, repeated on the server
- [x] Per-user data isolation: users can only read or change their own applications
- [x] Responsive layout (works at phone width)
- [x] Stage changes are recorded with a timestamp in each application's history

## Setup and run

Requires Python 3.9 or newer.

```
git clone git@github.com:ryan-yb/SOEN287-course-project.git
cd SOEN287-course-project
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # Windows: copy .env.example .env
flask --app app run
```

Then open http://127.0.0.1:5000.

Edit `.env` and set `SECRET_KEY` to a long random value before real use. One way to make one:

```
python3 -c "import secrets; print(secrets.token_hex(32))"
```

Debug mode is off unless `FLASK_DEBUG=1` is set. The `data/` folder and its JSON files are created automatically on first use.

## Project structure

```
app.py              Flask server: pages, accounts, JSON API, validation
templates/          Jinja templates (index, login, register, dashboard)
static/css/         style.css (shared), dashboard.css, landing.css
static/js/          validate.js (forms), filters.js (search/sort), board.js (board and API calls)
data/               users.json and applications.json (created at runtime, not committed)
.env.example        Template for the environment file (the real .env is not committed)
ai-log.md           AI collaboration log
```

## Security notes

- Passwords are never stored in plain text.
- Every API route requires login, and every record lookup checks that it belongs to the signed-in user (404 for anyone else's).
- The server validates every field and copies only whitelisted keys, so requests cannot set `id`, `userId` or `history`.
- User text is shown with `textContent` and Jinja autoescaping, which blocks cross-site scripting.
- The session cookie is `HttpOnly` and `SameSite=Lax`. A Content-Security-Policy header is set.
- No secrets are committed: `.env` and `data/*.json` are git-ignored.

## Limitations and future work

- JSON files rewrite the whole file on each change. This is fine for one server process but would not scale. A database is the next step.
- Drag and drop uses the desktop HTML5 API, so it does not work on touch screens and has no keyboard alternative.
- The UI cannot yet edit an application's text fields after it is created (the API supports it).
- Stage history is stored but not yet shown in the interface.
