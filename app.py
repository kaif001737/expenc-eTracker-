import math
import os
import re
import threading
import time
import uuid
from contextlib import contextmanager
from datetime import date

import psycopg2
from psycopg2.extras import RealDictCursor
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql://neondb_owner:npg_iIW8dEOh3lzM@ep-square-night-bo5xy0kh-pooler.c-11.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
).strip()
VALID_COLORS = {"yellow", "mint", "blush", "sky", "lavender", "peach"}
_init_lock = threading.Lock()
_db_ready = False

TRAILING_AMOUNT_RE = re.compile(
    r"^(.*?)(?:[\s:=\-–—]+)?(?:₹|\$|€|£|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*$",
    re.IGNORECASE,
)
LEADING_AMOUNT_RE = re.compile(
    r"^(?:₹|\$|€|£|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s+(.*\S)\s*$",
    re.IGNORECASE,
)
ONLY_AMOUNT_RE = re.compile(
    r"^(?:₹|\$|€|£|rs\.?|inr)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*$",
    re.IGNORECASE,
)
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@contextmanager
def get_conn():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is not configured.")
    conn = psycopg2.connect(DATABASE_URL, connect_timeout=10)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def ensure_db():
    global _db_ready
    if _db_ready:
        return
    with _init_lock:
        if _db_ready:
            return
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ummu_notes (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        note_date TEXT NOT NULL,
                        lines TEXT NOT NULL DEFAULT '',
                        total DOUBLE PRECISION NOT NULL DEFAULT 0,
                        color TEXT NOT NULL DEFAULT 'yellow',
                        created_at BIGINT NOT NULL,
                        updated_at BIGINT NOT NULL
                    );
                    """
                )
        _db_ready = True


def now_ms():
    return int(time.time() * 1000)


def parse_timestamp(value, fallback=None):
    if fallback is None:
        fallback = now_ms()
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return fallback


def sanitize_color(color):
    value = str(color or "yellow").strip().lower()
    return value if value in VALID_COLORS else "yellow"


def sanitize_date(value):
    text = str(value or "").strip()
    if DATE_RE.match(text):
        return text
    return date.today().isoformat()


def clean_number(whole_str, frac_str=None):
    num_str = whole_str.replace(",", "")
    if frac_str is not None:
        num_str = f"{num_str}.{frac_str}"
    try:
        val = float(num_str)
    except ValueError:
        return None
    if not math.isfinite(val) or val < 0:
        return None
    rounded = round(val, 2)
    return int(rounded) if rounded.is_integer() else rounded


def parse_expense_lines(raw_lines):
    items = []
    total = 0.0
    for raw in str(raw_lines or "").splitlines():
        line = raw.strip()
        if not line:
            continue

        m_only = ONLY_AMOUNT_RE.match(line)
        if m_only:
            amount = clean_number(m_only.group(1), m_only.group(2))
            if amount is not None:
                total += amount
            items.append({"label": "", "amount": amount})
            continue

        m_trail = TRAILING_AMOUNT_RE.match(line)
        if m_trail:
            label = m_trail.group(1).strip().rstrip(":=-–— ").strip()
            amount = clean_number(m_trail.group(2), m_trail.group(3))
            if amount is not None:
                total += amount
            items.append({"label": label, "amount": amount})
            continue

        m_lead = LEADING_AMOUNT_RE.match(line)
        if m_lead:
            amount = clean_number(m_lead.group(1), m_lead.group(2))
            label = m_lead.group(3).strip()
            if amount is not None:
                total += amount
            items.append({"label": label, "amount": amount})
            continue

        items.append({"label": line, "amount": None})

    rounded_total = round(total, 2)
    final_total = int(rounded_total) if rounded_total.is_integer() else rounded_total
    return items, final_total


def row_to_note(row):
    lines = str(row.get("lines") or "")
    items, total = parse_expense_lines(lines)
    return {
        "id": str(row["id"]),
        "date": sanitize_date(row.get("note_date")),
        "lines": lines,
        "items": items,
        "total": total,
        "color": sanitize_color(row.get("color")),
        "createdAt": int(row["created_at"]),
        "updatedAt": int(row["updated_at"]),
    }


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/favicon.ico")
def favicon():
    return ("", 204)


@app.route("/api/notes", methods=["GET"])
def get_notes():
    try:
        ensure_db()
        with get_conn() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    SELECT id, title, note_date, lines, total, color, created_at, updated_at
                    FROM ummu_notes
                    ORDER BY note_date DESC, updated_at DESC
                    """
                )
                rows = cur.fetchall()
        return jsonify([row_to_note(r) for r in rows])
    except Exception as exc:
        app.logger.exception("Failed to fetch notes: %s", exc)
        return jsonify({"error": "Database error. Please try again."}), 503


@app.route("/api/notes", methods=["POST"])
def create_note():
    data = request.get_json(silent=True) or {}
    lines = str(data.get("lines") or "").replace("\r\n", "\n").strip()[:4000]
    items, total = parse_expense_lines(lines)
    ts = now_ms()
    note_id = str(data.get("id") or "").strip() or f"n_{uuid.uuid4().hex[:12]}"
    note_date = sanitize_date(data.get("date"))
    title = str(data.get("title") or "").strip()[:80]
    color = sanitize_color(data.get("color"))
    created_at = parse_timestamp(data.get("createdAt"), ts)
    updated_at = parse_timestamp(data.get("updatedAt"), created_at)

    try:
        ensure_db()
        with get_conn() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    INSERT INTO ummu_notes (id, title, note_date, lines, total, color, created_at, updated_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (id) DO UPDATE SET
                        title = EXCLUDED.title,
                        note_date = EXCLUDED.note_date,
                        lines = EXCLUDED.lines,
                        total = EXCLUDED.total,
                        color = EXCLUDED.color,
                        updated_at = EXCLUDED.updated_at
                    RETURNING id, title, note_date, lines, total, color, created_at, updated_at
                    """,
                    (note_id, title, note_date, lines, float(total), color, created_at, updated_at),
                )
                row = cur.fetchone()
        return jsonify(row_to_note(row)), 201
    except Exception as exc:
        app.logger.exception("Failed to create note: %s", exc)
        return jsonify({"error": "Database error. Could not save note."}), 503


@app.route("/api/notes/<note_id>", methods=["PUT"])
def update_note(note_id):
    data = request.get_json(silent=True) or {}
    lines = str(data.get("lines") or "").replace("\r\n", "\n").strip()[:4000]
    items, total = parse_expense_lines(lines)
    title = str(data.get("title") or "").strip()[:80]
    note_date = sanitize_date(data.get("date"))
    color = sanitize_color(data.get("color"))
    updated_at = parse_timestamp(data.get("updatedAt"), now_ms())

    try:
        ensure_db()
        with get_conn() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(
                    """
                    UPDATE ummu_notes
                    SET title = %s,
                        note_date = %s,
                        lines = %s,
                        total = %s,
                        color = %s,
                        updated_at = %s
                    WHERE id = %s
                    RETURNING id, title, note_date, lines, total, color, created_at, updated_at
                    """,
                    (title, note_date, lines, float(total), color, updated_at, note_id),
                )
                row = cur.fetchone()
        if row is None:
            return jsonify({"error": "Note not found."}), 404
        return jsonify(row_to_note(row))
    except Exception as exc:
        app.logger.exception("Failed to update note: %s", exc)
        return jsonify({"error": "Database error. Could not update note."}), 503


@app.route("/api/notes/<note_id>", methods=["DELETE"])
def delete_note(note_id):
    try:
        ensure_db()
        with get_conn() as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM ummu_notes WHERE id = %s RETURNING id", (note_id,))
                deleted = cur.fetchone()
        if deleted is None:
            return jsonify({"error": "Note not found."}), 404
        return jsonify({"ok": True, "id": note_id})
    except Exception as exc:
        app.logger.exception("Failed to delete note: %s", exc)
        return jsonify({"error": "Database error. Could not delete note."}), 503


if __name__ == "__main__":
    try:
        ensure_db()
    except Exception as exc:
        app.logger.warning("Database initialization deferred: %s", exc)
    host = os.environ.get("FLASK_HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "true").strip().lower() in {"1", "true", "yes"}
    app.run(debug=debug, host=host, port=port)
