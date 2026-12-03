"""JobTrack: Flask server (accounts, sessions, per-user JSON storage, API)."""
import json
import os
import re
import tempfile
import threading
import uuid
from datetime import date, datetime, timedelta, timezone
from functools import wraps

from dotenv import load_dotenv
from flask import Flask, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

# Files in static/ are served from the site root, so /css/style.css and
# /js/board.js work. Nothing outside static/ (app.py, .env, data/) is served.
app = Flask(__name__, static_folder="static", static_url_path="")

# The secret signs the session cookie. It comes from the environment, never from code.
app.secret_key = os.environ["SECRET_KEY"]
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,    # JavaScript cannot read the session cookie
    SESSION_COOKIE_SAMESITE="Lax",   # not sent on cross-site POST requests
    MAX_CONTENT_LENGTH=16 * 1024,    # reject oversized request bodies
)

# ---------------------------------------------------------------------------
# Storage: two JSON files, written atomically, guarded by a lock
# ---------------------------------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
USERS_FILE = os.path.join(DATA_DIR, "users.json")
APPS_FILE = os.path.join(DATA_DIR, "applications.json")
_lock = threading.Lock()


def read_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return []


def write_json(path, data):
    """Write to a temp file, then rename, so a crash cannot leave half a file."""
    os.makedirs(DATA_DIR, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(dir=DATA_DIR, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    os.replace(tmp_path, path)


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


# ---------------------------------------------------------------------------
# Validation (the server repeats every check the browser makes)
# ---------------------------------------------------------------------------
STAGES = ("applied", "interview", "offer", "rejected")
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MIN_PASSWORD = 8
MAX_PASSWORD = 128


# pbkdf2 works on every Python build. The default (scrypt) is missing on macOS's
# system Python, which is built against LibreSSL. Verification reads the method
# from the stored hash, so check_password_hash needs no change.
HASH_METHOD = "pbkdf2:sha256"

def clean_text(value, label, max_len, required):
    """Return (cleaned_text, error_message)."""
    if value is None:
        value = ""
    if not isinstance(value, str):
        return None, f"{label} must be text."
    value = value.strip()
    if required and not value:
        return None, f"{label} is required."
    if len(value) > max_len:
        return None, f"{label} must be {max_len} characters or fewer."
    return value, None


def check_date(value):
    """Return an error message, or None if the date is acceptable."""
    if not isinstance(value, str) or not DATE_PATTERN.match(value):
        return "Date applied must look like YYYY-MM-DD."
    try:
        applied = date.fromisoformat(value)
    except ValueError:
        return "Date applied is not a real date."
    # One day of slack so users ahead of the server's time zone are not rejected.
    if applied > date.today() + timedelta(days=1):
        return "Date applied cannot be in the future."
    return None


def validate_application_fields(data, partial=False):
    """Return (clean_values, error_message).

    Only the whitelisted keys below are ever copied, so a request cannot set
    id, userId or history. With partial=True only the keys present are checked.
    """
    clean = {}
    text_fields = [
        ("company", "Company", 100, True),
        ("role", "Role", 100, True),
        ("resumeVersion", "Resume version", 50, False),
        ("notes", "Notes", 500, False),
    ]
    for key, label, max_len, required in text_fields:
        if partial and key not in data:
            continue
        value, error = clean_text(data.get(key), label, max_len, required)
        if error:
            return None, error
        clean[key] = value

    if not partial or "appliedOn" in data:
        error = check_date(data.get("appliedOn"))
        if error:
            return None, error
        clean["appliedOn"] = data["appliedOn"]

    if partial and "stage" in data:
        if data["stage"] not in STAGES:
            return None, "Stage must be one of: " + ", ".join(STAGES) + "."
        clean["stage"] = data["stage"]

    return clean, None


def check_credentials(email, password, confirm):
    """Return an error message for registration input, or None."""
    if not email or len(email) > 254 or not EMAIL_PATTERN.match(email):
        return "Enter a valid email address."
    if len(password) < MIN_PASSWORD:
        return f"Password must be at least {MIN_PASSWORD} characters."
    if len(password) > MAX_PASSWORD:
        return f"Password must be {MAX_PASSWORD} characters or fewer."
    if password != confirm:
        return "Passwords do not match."
    return None


# ---------------------------------------------------------------------------
# Access control
# ---------------------------------------------------------------------------
def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            if request.path.startswith("/api/"):
                return jsonify(error="Not logged in."), 401
            return redirect(url_for("login"))
        return view(*args, **kwargs)

    return wrapper


def public(record):
    """The application as sent to the browser (without the owner's id)."""
    return {k: v for k, v in record.items() if k != "userId"}


def find_owned(apps, app_id):
    """Return the application only if it belongs to the logged-in user."""
    for record in apps:
        if record["id"] == app_id and record["userId"] == session["user_id"]:
            return record
    return None


def json_body():
    data = request.get_json(silent=True)  # None unless Content-Type is application/json
    return data if isinstance(data, dict) else None


@app.after_request
def set_headers(response):
    response.headers["Content-Security-Policy"] = "default-src 'self'; frame-ancestors 'none'"
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.path.startswith(("/api/", "/dashboard")):
        response.headers["Cache-Control"] = "no-store"
    return response


# ---------------------------------------------------------------------------
# Pages and accounts
# ---------------------------------------------------------------------------
# Checked when the email is unknown, so "no such user" takes as long as "wrong password".
DUMMY_HASH = generate_password_hash("not-a-real-password", method=HASH_METHOD)


@app.get("/")
def index():
    return render_template("index.html")


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "GET":
        return render_template("register.html")

    email = (request.form.get("email") or "").strip().lower()
    password = request.form.get("password") or ""
    confirm = request.form.get("confirm_password") or ""

    error = check_credentials(email, password, confirm)
    if error:
        return render_template("register.html", error=error, email=email), 400

    with _lock:
        users = read_json(USERS_FILE)
        if any(u["email"] == email for u in users):
            error = "An account with that email already exists."
        else:
            user = {
                "id": uuid.uuid4().hex,
                "email": email,
                "passwordHash": generate_password_hash(password, method=HASH_METHOD),
                "createdAt": utc_now(),
            }
            users.append(user)
            write_json(USERS_FILE, users)

    if error:
        return render_template("register.html", error=error, email=email), 400

    session.clear()
    session["user_id"] = user["id"]
    return redirect(url_for("dashboard"))


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        return render_template("login.html")

    email = (request.form.get("email") or "").strip().lower()
    password = request.form.get("password") or ""

    with _lock:
        users = read_json(USERS_FILE)
    user = next((u for u in users if u["email"] == email), None)

    password_ok = check_password_hash(user["passwordHash"] if user else DUMMY_HASH, password)
    if user is None or not password_ok:
        # One message for both cases, so attackers cannot tell which emails exist.
        return render_template("login.html", error="Invalid email or password.", email=email), 401

    session.clear()
    session["user_id"] = user["id"]
    return redirect(url_for("dashboard"))


@app.post("/logout")
def logout():
    session.clear()
    return redirect(url_for("index"))


@app.get("/dashboard")
@login_required
def dashboard():
    return render_template("dashboard.html")


# ---------------------------------------------------------------------------
# Applications API (every route is limited to the logged-in user's records)
# ---------------------------------------------------------------------------
@app.get("/api/applications")
@login_required
def list_applications():
    with _lock:
        apps = read_json(APPS_FILE)
    mine = [public(a) for a in apps if a["userId"] == session["user_id"]]
    return jsonify(mine)


@app.post("/api/applications")
@login_required
def create_application():
    data = json_body()
    if data is None:
        return jsonify(error="Request must be a JSON object."), 400
    clean, error = validate_application_fields(data)
    if error:
        return jsonify(error=error), 400

    record = {
        "id": uuid.uuid4().hex,
        "userId": session["user_id"],  # from the session, never from the request
        "stage": "applied",
        **clean,
        "history": [{"from": None, "to": "applied", "at": utc_now()}],
    }
    with _lock:
        apps = read_json(APPS_FILE)
        apps.append(record)
        write_json(APPS_FILE, apps)
    return jsonify(public(record)), 201


@app.patch("/api/applications/<app_id>")
@login_required
def update_application(app_id):
    data = json_body()
    if data is None:
        return jsonify(error="Request must be a JSON object."), 400
    clean, error = validate_application_fields(data, partial=True)
    if error:
        return jsonify(error=error), 400

    with _lock:
        apps = read_json(APPS_FILE)
        record = find_owned(apps, app_id)
        if record is None:
            return jsonify(error="Application not found."), 404  # 404, not 403: do not reveal it exists
        new_stage = clean.pop("stage", None)
        record.update(clean)
        if new_stage is not None and new_stage != record["stage"]:
            record["history"].append({"from": record["stage"], "to": new_stage, "at": utc_now()})
            record["stage"] = new_stage
        write_json(APPS_FILE, apps)
    return jsonify(public(record))


@app.delete("/api/applications/<app_id>")
@login_required
def delete_application(app_id):
    with _lock:
        apps = read_json(APPS_FILE)
        record = find_owned(apps, app_id)
        if record is None:
            return jsonify(error="Application not found."), 404
        apps.remove(record)
        write_json(APPS_FILE, apps)
    return "", 204


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1")