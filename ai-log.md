# AI collaboration log

I used Claude (Anthropic) as an assistant throughout this project. These are four cases where its output was wrong, incomplete or unsafe to run as given, and what I did about it. Prompts are summarised from the conversation. The same examples appear in the PDF report.

## 1. Two files that disagreed (register page)

- **Prompt:** I asked for the full copy-pasteable code for the register and dashboard HTML so I would not have to replace code line by line.
- **What it produced:** A `register.html` whose error paragraph had the id `confirm-error`, while the shared `showError()` in `validate.js` looks for the input's id plus `-error`, which is `confirm-password-error`. Each file looked correct on its own.
- **What I changed and why:** Testing the confirm-password field showed the error message never appeared. I renamed the id so both files agree. Lesson: AI output can be consistent inside one file and wrong across files, so I check every id and name that two files must share.

## 2. Password hashing that failed on my machine

- **Prompt:** I asked for the Flask server with registration, login and sessions.
- **What it produced:** A server using Werkzeug's default `generate_password_hash`. The default method, scrypt, passed the assistant's own tests.
- **What I changed and why:** On my Mac, registration crashed because the system Python 3.9 is built on LibreSSL and has no `hashlib.scrypt`. The assistant's tests had run on an OpenSSL-based Python, so they could not show it. I switched to `method="pbkdf2:sha256"` (still salted and slow by design). Checking passwords needs no change because Werkzeug reads the method from the stored hash. The failure was reproduced in an environment without scrypt and the fix was confirmed there.

## 3. Wrong stack for the course

- **Prompt:** After the first plan used Node and Express, I wrote that I had looked at the course content, had not seen any Node.js, only Python and Flask, and asked whether that changed anything.
- **What it produced:** The assistant had followed my proposal (Express, express-session, bcrypt, JSON storage) without checking the course material.
- **What I changed and why:** I raised the mismatch myself. The back end was redone in Flask, which the course teaches (Chapter 9), and I asked for each concept to be explained before we used it. The security properties were rebuilt with Flask equivalents (signed-cookie sessions, hashed passwords, per-user checks). Lesson: the assistant optimises for the prompt, not for my course.

## 4. A one-paste script that broke on my files

- **Prompt:** I asked for one copy-pasteable block for the terminal that would also update my Eclipse files, to avoid separate copy-pastes.
- **What it produced:** A shell script, pasted into the terminal, that rewrote four files. It used `set -e` and an exact text match on the last line of `board.js`.
- **What I changed and why:** Pasted into my interactive shell, `set -e` closed the terminal when a step failed, and the match failed because my file ended without a trailing newline. The fix was a tolerant pattern, a check that skips steps already applied (safe to re-run), no `set -e`, and running it as `bash script.sh`. It was re-tested against files with no final newline, extra blank lines, trailing spaces and a missing semicolon. Lesson: never assume what is in my files.
