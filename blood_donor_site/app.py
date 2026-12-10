import hmac
import os
import re
import secrets
import sqlite3
from pathlib import Path

from flask import Flask, flash, redirect, render_template, request, session, url_for


BASE_DIR = Path(__file__).resolve().parent
app = Flask(__name__)
app.config.update(
    SECRET_KEY=os.environ.get("BLOOD_DONOR_SECRET_KEY") or secrets.token_hex(32),
    DATABASE_PATH=Path(
        os.environ.get(
            "BLOOD_DONOR_DATABASE",
            BASE_DIR / "instance" / "donors.sqlite3",
        )
    ),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)

BLOOD_GROUPS = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")
PHONE_PATTERN = re.compile(r"^[0-9+().\-\s]{7,24}$")


def connect_database():
    database_path = Path(app.config["DATABASE_PATH"])
    database_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(str(database_path), timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    with connect_database() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS donor_registrations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                city TEXT NOT NULL,
                blood_group TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
            )
            """
        )


initialize_database()


@app.get("/")
def home():
    session.setdefault("csrf_token", secrets.token_urlsafe(32))
    return render_template("index.html", blood_groups=BLOOD_GROUPS)


@app.post("/register")
def register_donor():
    submitted_token = request.form.get("csrf_token", "")
    expected_token = session.get("csrf_token", "")
    if not expected_token or not hmac.compare_digest(submitted_token, expected_token):
        flash("Your form expired. Please reload the page and try again.", "error")
        return redirect(url_for("home"))

    name = request.form.get("name", "").strip()
    phone = request.form.get("phone", "").strip()
    city = request.form.get("city", "").strip()
    blood_group = request.form.get("blood_group", "").strip()
    consent = request.form.get("consent") == "yes"

    if not 2 <= len(name) <= 80:
        flash("Enter a name between 2 and 80 characters.", "error")
    elif not PHONE_PATTERN.fullmatch(phone):
        flash("Enter a valid phone number (7–24 characters).", "error")
    elif not 2 <= len(city) <= 100:
        flash("Enter a city between 2 and 100 characters.", "error")
    elif blood_group not in BLOOD_GROUPS:
        flash("Choose a valid blood group.", "error")
    elif not consent:
        flash("Please confirm that you agree to be contacted about donating.", "error")
    else:
        with connect_database() as connection:
            connection.execute(
                """
                INSERT INTO donor_registrations (name, phone, city, blood_group)
                VALUES (?, ?, ?, ?)
                """,
                (name, phone, city, blood_group),
            )
        session.pop("csrf_token", None)
        flash("Thank you for registering. Your details were saved on this device.", "success")

    return redirect(url_for("home") + "#register")


@app.get("/health")
def health():
    return {"ok": True, "service": "LifeDrop", "status": "running"}


if __name__ == "__main__":
    host = os.environ.get("BLOOD_DONOR_HOST", "127.0.0.1")
    port = int(os.environ.get("BLOOD_DONOR_PORT", "5001"))
    app.run(host=host, port=port, debug=False, threaded=True)
