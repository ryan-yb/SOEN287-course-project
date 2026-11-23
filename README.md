# JobTrack
A job-application tracker where each user manages their own applications by stage.

## Team
- Ryan Yaacoub

## Tech stack
- **Python + Flask**: server and routing
- **Flask sessions**: signed-cookie login sessions
- **Werkzeug security**: password hashing
- **JSON files**: persistence (no SQL, per course requirements)
- **HTML5 / CSS3 / vanilla JavaScript**: front end

## Features
- [ ] Public landing page
- [ ] Registration and login (hashed passwords)
- [ ] Dashboard: create/read/update/delete applications
- [ ] Drag-and-drop board by stage
- [ ] Per-user data isolation
- [ ] Server-side validation

## Setup and run
1. `git clone <url> && cd <repo>`
2. `python3 -m venv venv && source venv/bin/activate`
3. `pip install -r requirements.txt`
4. `cp .env.example .env` and set `SECRET_KEY`
5. `flask --app app run`
6. Open http://127.0.0.1:5000
