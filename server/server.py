#!/usr/bin/env python3
"""Household server for the expense tracker. Uses only Python's standard library.

Phones keep a full copy and work without this server. When they can reach it they send their
changes and collect everyone else's. If two people change the same expense, the latest edit wins.
"""

import argparse
import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DB_PATH = Path(os.environ.get("EXPENSES_DB", "/var/lib/expense-tracker/expenses.db"))
BACKUP_DIR = Path(os.environ.get("EXPENSES_BACKUP_DIR", "/var/lib/expense-tracker/backups"))
PORT = int(os.environ.get("EXPENSES_PORT", "8787"))
BACKUPS_KEPT = 30
MAX_BODY = 20 * 1024 * 1024
MAX_FAILURES, FAILURE_WINDOW = 10, 600  # wrong household codes allowed per 10 minutes

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS members (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES members (id),
  token_hash TEXT NOT NULL UNIQUE,
  paired_at INTEGER NOT NULL,
  last_sync_at INTEGER
);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  amount_cents INTEGER NOT NULL,
  category TEXT NOT NULL,
  note TEXT NOT NULL,
  date TEXT NOT NULL,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL,
  rev INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS expenses_by_rev ON expenses (rev);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);
"""


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


# --- Database ---------------------------------------------------------------------------------


@contextlib.contextmanager
def database(path=None):
    """One connection holding one write transaction, so two phones can't interleave."""
    conn = sqlite3.connect(path or DB_PATH, timeout=15, isolation_level=None)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.execute("COMMIT")
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    finally:
        conn.close()


def initialise():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=15)
    conn.execute("PRAGMA journal_mode = WAL")
    conn.executescript(SCHEMA)
    conn.close()
    with database() as db:
        defaults = {
            # Identifies this copy of the data. Phones upload everything again when it changes.
            "epoch": secrets.token_hex(8),
            "rev": "0",
            "code": f"{secrets.randbelow(10**8):08d}",
        }
        for item in defaults.items():
            db.execute("INSERT OR IGNORE INTO meta VALUES (?, ?)", item)


def get_meta(db, key):
    return db.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()["value"]


# --- Checking what phones send ------------------------------------------------------------------


def is_int(value, low, high):
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def is_text(value, pattern):
    return isinstance(value, str) and re.fullmatch(pattern, value, re.DOTALL) is not None


def is_day(value):
    if not is_text(value, r"\d{4}-\d{2}-\d{2}"):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


MAX_TIME = 10**14
MAX_CENTS = 99_999_999_999

EXPENSE_RULES = {
    "id": lambda v: is_text(v, r"[0-9a-f-]{36}"),
    "amountCents": lambda v: is_int(v, 1, MAX_CENTS),
    "category": lambda v: is_text(v, r"[a-z_]{1,32}"),
    "note": lambda v: is_text(v, r".{0,200}"),
    "date": is_day,
    "addedBy": lambda v: is_text(v, r".{1,40}"),
    "createdAt": lambda v: is_int(v, 0, MAX_TIME),
    "updatedAt": lambda v: is_int(v, 1, MAX_TIME),
    "deleted": lambda v: isinstance(v, bool),
}
SETTING_RULES = {
    "currency": lambda v: is_text(v, r"[A-Z]{3}"),
    "monthlyBudgetCents": lambda v: v is None or is_int(v, 1, MAX_CENTS),
}


def check_expense(row):
    if not isinstance(row, dict):
        raise ApiError(400, "Expense is not an object")
    for field, valid in EXPENSE_RULES.items():
        if field not in row or not valid(row[field]):
            raise ApiError(400, f"Expense has an invalid {field}")


def check_setting(row):
    if (
        not isinstance(row, dict)
        or not isinstance(row.get("key"), str)
        or row["key"] not in SETTING_RULES
        or "value" not in row
        or not SETTING_RULES[row["key"]](row["value"])
        or not is_int(row.get("updatedAt"), 1, MAX_TIME)
    ):
        raise ApiError(400, "Invalid setting")


# --- Pairing ------------------------------------------------------------------------------------

_failures = []
_failures_lock = threading.Lock()


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def pair(body):
    name = " ".join(str(body.get("name", "")).split())
    code = re.sub(r"\D", "", str(body.get("code", "")))
    if not 1 <= len(name) <= 40:
        raise ApiError(400, "Enter your name")
    with _failures_lock:
        now = time.monotonic()
        _failures[:] = [t for t in _failures if now - t < FAILURE_WINDOW]
        if len(_failures) >= MAX_FAILURES:
            raise ApiError(429, "Too many wrong codes. Try again in 10 minutes.")
        with database() as db:
            if not hmac.compare_digest(code, get_meta(db, "code")):
                _failures.append(now)
                raise ApiError(403, "That code is not right")
            # The same name on a second phone is the same person.
            members = db.execute("SELECT id, name FROM members").fetchall()
            member = next((m for m in members if m["name"].casefold() == name.casefold()), None)
            if member:
                member_id, name = member["id"], member["name"]
            else:
                member_id = db.execute("INSERT INTO members (name) VALUES (?)", (name,)).lastrowid
            token = secrets.token_urlsafe(32)
            db.execute(
                "INSERT INTO devices (member_id, token_hash, paired_at) VALUES (?, ?, ?)",
                (member_id, hash_token(token), int(time.time())),
            )
    return {"token": token, "name": name}


# --- Sync ---------------------------------------------------------------------------------------


def expense_json(r):
    return {
        "id": r["id"],
        "amountCents": r["amount_cents"],
        "category": r["category"],
        "note": r["note"],
        "date": r["date"],
        "addedBy": r["added_by"],
        "createdAt": r["created_at"],
        "updatedAt": r["updated_at"],
        "deleted": bool(r["deleted"]),
    }


def setting_json(r):
    return {"key": r["key"], "value": json.loads(r["value"]), "updatedAt": r["updated_at"]}


def sync(token, body):
    expenses, settings = body.get("expenses"), body.get("settings")
    since, epoch = body.get("since"), body.get("epoch")
    if not isinstance(expenses, list) or not isinstance(settings, list):
        raise ApiError(400, "Missing changes")
    if not is_int(since, 0, 2**53) or not (epoch is None or isinstance(epoch, str)):
        raise ApiError(400, "Invalid position")
    for row in expenses:
        check_expense(row)
    for row in settings:
        check_setting(row)

    with database() as db:
        device = db.execute(
            "SELECT id FROM devices WHERE token_hash = ?", (hash_token(token),)
        ).fetchone()
        if not device:
            raise ApiError(401, "This device is not paired")
        db.execute(
            "UPDATE devices SET last_sync_at = ? WHERE id = ?", (int(time.time()), device["id"])
        )

        current_epoch, rev = get_meta(db, "epoch"), int(get_meta(db, "rev"))
        if (epoch is not None and epoch != current_epoch) or since > rev:
            # The database was restored or replaced: ask for a full copy so nothing is lost.
            return {"reset": True, "epoch": current_epoch}

        changed_expenses, changed_settings = {}, {}
        for e in expenses:
            old = db.execute("SELECT updated_at FROM expenses WHERE id = ?", (e["id"],)).fetchone()
            if old is None or old["updated_at"] < e["updatedAt"]:
                rev += 1
                db.execute(
                    """INSERT INTO expenses VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                       ON CONFLICT (id) DO UPDATE SET
                         amount_cents = excluded.amount_cents, category = excluded.category,
                         note = excluded.note, date = excluded.date,
                         updated_at = excluded.updated_at, deleted = excluded.deleted,
                         rev = excluded.rev""",
                    (
                        e["id"], e["amountCents"], e["category"], e["note"], e["date"],
                        e["addedBy"], e["createdAt"], e["updatedAt"], int(e["deleted"]), rev,
                    ),
                )  # fmt: skip
            # Always answer with the winning version, even if this phone's change lost.
            changed_expenses[e["id"]] = db.execute(
                "SELECT * FROM expenses WHERE id = ?", (e["id"],)
            ).fetchone()
        for s in settings:
            old = db.execute("SELECT updated_at FROM settings WHERE key = ?", (s["key"],)).fetchone()
            if old is None or old["updated_at"] < s["updatedAt"]:
                rev += 1
                db.execute(
                    "INSERT OR REPLACE INTO settings VALUES (?, ?, ?, ?)",
                    (s["key"], json.dumps(s["value"]), s["updatedAt"], rev),
                )
            changed_settings[s["key"]] = db.execute(
                "SELECT * FROM settings WHERE key = ?", (s["key"],)
            ).fetchone()
        db.execute("UPDATE meta SET value = ? WHERE key = 'rev'", (str(rev),))

        for r in db.execute("SELECT * FROM expenses WHERE rev > ?", (since,)):
            changed_expenses[r["id"]] = r
        for r in db.execute("SELECT * FROM settings WHERE rev > ?", (since,)):
            changed_settings[r["key"]] = r

    return {
        "epoch": current_epoch,
        "cursor": rev,
        "expenses": [expense_json(r) for r in changed_expenses.values()],
        "settings": [setting_json(r) for r in changed_settings.values()],
    }


# --- HTTP ---------------------------------------------------------------------------------------


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 30

    def do_GET(self):
        if self.path == "/api/health":
            self.reply(200, {"ok": True})
        else:
            self.reply(404, {"error": "Not found"})

    def do_POST(self):
        try:
            body = self.read_json()
            if self.path == "/api/pair":
                self.reply(200, pair(body))
            elif self.path == "/api/sync":
                scheme, _, token = self.headers.get("Authorization", "").partition(" ")
                self.reply(200, sync(token if scheme == "Bearer" else "", body))
            else:
                self.reply(404, {"error": "Not found"})
        except ApiError as error:
            self.reply(error.status, {"error": str(error)})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True  # The phone left the network; it will send it again.
        except Exception as error:  # Keep serving, and leave a trace in the system log.
            print(f"{self.path}: {type(error).__name__}: {error}", file=sys.stderr, flush=True)
            self.reply(500, {"error": "The server had a problem"})

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            length = -1
        if not 0 <= length <= MAX_BODY:
            self.close_connection = True  # The body was not read, so the connection can't be reused.
            raise ApiError(413 if length > MAX_BODY else 411, "Unexpected request size")
        try:
            body = json.loads(self.rfile.read(length))
        except (ValueError, RecursionError):
            raise ApiError(400, "Not valid JSON") from None
        if not isinstance(body, dict):
            raise ApiError(400, "Not an object")
        return body

    def reply(self, status, data):
        payload = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass  # Caddy and systemd log what matters; amounts and tokens stay out of the logs.


# --- Commands -----------------------------------------------------------------------------------


def copy_database(source, target):
    """SQLite's own backup, which is safe while the server is running."""
    with (
        contextlib.closing(sqlite3.connect(source)) as src,
        contextlib.closing(sqlite3.connect(target)) as dst,
    ):
        src.backup(dst)


def command_serve(_args):
    initialise()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    print(f"Listening on 127.0.0.1:{PORT}", flush=True)
    server.serve_forever()


def command_code(_args):
    initialise()
    with database() as db:
        code = get_meta(db, "code")
    print(f"{code[:4]} {code[4:]}")


def command_devices(_args):
    with database() as db:
        rows = db.execute(
            """SELECT devices.id, name, paired_at, last_sync_at FROM devices
               JOIN members ON members.id = member_id ORDER BY devices.id"""
        ).fetchall()
    for r in rows:
        paired = datetime.fromtimestamp(r["paired_at"]).strftime("%Y-%m-%d")
        last = r["last_sync_at"]
        last = datetime.fromtimestamp(last).strftime("%Y-%m-%d %H:%M") if last else "never"
        print(f"{r['id']}  {r['name']}  paired {paired}, last sync {last}")
    if not rows:
        print("No phones are paired yet.")


def command_remove_device(args):
    with database() as db:
        removed = db.execute("DELETE FROM devices WHERE id = ?", (args.id,)).rowcount
    if not removed:
        sys.exit(f"There is no device {args.id}. Run 'expense-tracker devices' to see the list.")
    print("Removed. That phone can no longer sync, but keeps the copy it already has.")


def command_backup(args):
    folder = Path(args.folder) if args.folder else BACKUP_DIR
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"expenses-{datetime.now():%Y-%m-%d}.db"
    partial = target.with_suffix(".partial")
    partial.unlink(missing_ok=True)
    copy_database(DB_PATH, partial)
    partial.replace(target)
    for old in sorted(folder.glob("expenses-????-??-??.db"))[:-BACKUPS_KEPT]:
        old.unlink()
    print(f"Saved {target}")


def command_restore(args):
    source = Path(args.file)
    try:
        with contextlib.closing(sqlite3.connect(f"{source.resolve().as_uri()}?mode=ro", uri=True)) as c:
            count = c.execute("SELECT count(*) FROM expenses WHERE deleted = 0").fetchone()[0]
            c.execute("SELECT value FROM meta WHERE key = 'epoch'").fetchone()[0]
    except (sqlite3.Error, TypeError) as error:
        sys.exit(f"{source} is not an expense tracker backup ({error}).")
    initialise()
    before = DB_PATH.with_name(f"before-restore-{datetime.now():%Y%m%d-%H%M%S}.db")
    copy_database(DB_PATH, before)
    copy_database(source, DB_PATH)
    with database() as db:
        # A new epoch makes every phone send its full copy, which fills in anything newer.
        db.execute("UPDATE meta SET value = ? WHERE key = 'epoch'", (secrets.token_hex(8),))
    print(f"Restored {count} expenses. The previous data was kept as {before}")


def main():
    parser = argparse.ArgumentParser(prog="expense-tracker")
    commands = parser.add_subparsers(required=True, metavar="command")
    commands.add_parser("code", help="show the household code for pairing a phone").set_defaults(
        run=command_code
    )
    commands.add_parser("devices", help="list paired phones").set_defaults(run=command_devices)
    remove = commands.add_parser("remove-device", help="stop a phone from syncing")
    remove.add_argument("id", type=int)
    remove.set_defaults(run=command_remove_device)
    backup = commands.add_parser("backup", help="save a copy of the database")
    backup.add_argument("folder", nargs="?")
    backup.set_defaults(run=command_backup)
    restore = commands.add_parser("restore", help="go back to a saved copy")
    restore.add_argument("file")
    restore.set_defaults(run=command_restore)
    commands.add_parser("serve", help="run the server (systemd does this)").set_defaults(
        run=command_serve
    )
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
