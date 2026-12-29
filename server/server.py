#!/usr/bin/env python3
"""Household server for the expense tracker. Uses only Python's standard library.

Phones keep a full copy and work without this server. When they can reach it they send their
changes and collect everyone else's. If two people change the same entry, the latest edit wins.

The "expenses" table and field also hold income; the name is kept because phones already use it.
"""

import argparse
import contextlib
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import sqlite3
import sys
import tempfile
import threading
import time
from datetime import date, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DB_PATH = Path(os.environ.get("EXPENSES_DB", "/var/lib/expense-tracker/expenses.db"))
BACKUP_DIR = Path(os.environ.get("EXPENSES_BACKUP_DIR", "/var/lib/expense-tracker/backups"))
PORT = int(os.environ.get("EXPENSES_PORT", "8787"))
BACKUPS_KEPT = 30
OLD_BACKUP = 2 * 86400  # seconds; the backup runs every night
LOW_DISK = 2 * 10**9  # bytes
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
  rev INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'expense',
  recurring_id TEXT
);
CREATE INDEX IF NOT EXISTS expenses_by_rev ON expenses (rev);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  rev INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS recurring (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  category TEXT NOT NULL,
  note TEXT NOT NULL,
  frequency TEXT NOT NULL,
  start_date TEXT NOT NULL,
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL,
  rev INTEGER NOT NULL
);
"""

# Columns added after the first release, for databases and backups made before then.
ADDED_COLUMNS = {
    "expenses": {"kind": "TEXT NOT NULL DEFAULT 'expense'", "recurring_id": "TEXT"},
}


class ApiError(Exception):
    """The app translates `code`. `message` is for older apps."""

    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code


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


def initialise(path=None):
    path = path or DB_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=15)
    conn.execute("PRAGMA journal_mode = WAL")
    conn.executescript(SCHEMA)
    conn.close()
    with database(path) as db:
        for table, columns in ADDED_COLUMNS.items():
            existing = {r["name"] for r in db.execute(f"PRAGMA table_info({table})")}
            for column, definition in columns.items():
                if column not in existing:
                    db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
        defaults = {
            # Identifies this copy of the data. Phones upload everything again when it changes.
            "epoch": secrets.token_hex(8),
            "rev": "0",
            "code": f"{secrets.randbelow(10**8):08d}",
            "installed_at": str(int(time.time())),
        }
        for item in defaults.items():
            db.execute("INSERT OR IGNORE INTO meta VALUES (?, ?)", item)


def get_meta(db, key):
    return db.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()["value"]


# About this laptop, not about the data, so a restore must not change them.
LAPTOP_RECORDS = ("installed_at", "backup_at", "backup_failed")


def read_laptop_records(db):
    marks = ", ".join("?" * len(LAPTOP_RECORDS))
    rows = db.execute(f"SELECT key, value FROM meta WHERE key IN ({marks})", LAPTOP_RECORDS)
    return dict(rows.fetchall())


def health(db):
    """What phones show about this laptop. They have texts for these warnings."""
    known = read_laptop_records(db)
    last_backup = int(known["backup_at"]) if "backup_at" in known else None
    warnings = []
    if "backup_failed" in known:
        warnings.append("backup_failed")
    elif time.time() - (last_backup or int(known["installed_at"])) > OLD_BACKUP:
        warnings.append("backup_old")
    if shutil.disk_usage(DB_PATH.parent).free < LOW_DISK:
        warnings.append("disk_low")
    return {"lastBackupAt": last_backup and last_backup * 1000, "warnings": warnings}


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



def is_id(value):
    return is_text(value, r"[0-9a-f-]{36}")


def is_kind(value):
    return value in ("expense", "income")


COMMON_RULES = {
    "id": is_id,
    "kind": is_kind,
    "amountCents": lambda v: is_int(v, 1, MAX_CENTS),
    "category": lambda v: is_text(v, r"[a-z_]{1,32}"),
    "note": lambda v: is_text(v, r".{0,200}"),
    "addedBy": lambda v: is_text(v, r".{1,40}"),
    "createdAt": lambda v: is_int(v, 0, MAX_TIME),
    "updatedAt": lambda v: is_int(v, 1, MAX_TIME),
    "deleted": lambda v: isinstance(v, bool),
}
EXPENSE_RULES = {
    **COMMON_RULES,
    "date": is_day,
    "recurringId": lambda v: v is None or is_id(v),
}
RECURRING_RULES = {
    **COMMON_RULES,
    "startDate": is_day,
    "frequency": lambda v: v in ("weekly", "biweekly", "monthly", "yearly"),
}
SETTING_RULES = {
    "currency": lambda v: is_text(v, r"[A-Z]{3}"),
    "monthlyBudgetCents": lambda v: v is None or is_int(v, 1, MAX_CENTS),
}


def check_row(row, rules, optional=()):
    if not isinstance(row, dict):
        raise ApiError(400, "invalid_entry", "Entry is not an object")
    for field, valid in rules.items():
        if field not in row and field in optional:
            continue
        if field not in row or not valid(row[field]):
            raise ApiError(400, "invalid_entry", f"Entry has an invalid {field}")


def check_setting(row):
    if (
        not isinstance(row, dict)
        or not isinstance(row.get("key"), str)
        or row["key"] not in SETTING_RULES
        or "value" not in row
        or not SETTING_RULES[row["key"]](row["value"])
        or not is_int(row.get("updatedAt"), 1, MAX_TIME)
    ):
        raise ApiError(400, "invalid_setting", "Invalid setting")


# --- Pairing ------------------------------------------------------------------------------------

_failures = []
_failures_lock = threading.Lock()


def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()


def pair(body):
    name = " ".join(str(body.get("name", "")).split())
    code = re.sub(r"\D", "", str(body.get("code", "")))
    if not 1 <= len(name) <= 40:
        raise ApiError(400, "missing_name", "Enter your name")
    with _failures_lock:
        now = time.monotonic()
        _failures[:] = [t for t in _failures if now - t < FAILURE_WINDOW]
        if len(_failures) >= MAX_FAILURES:
            raise ApiError(429, "too_many_codes", "Too many wrong codes. Try again in 10 minutes.")
        with database() as db:
            if not hmac.compare_digest(code, get_meta(db, "code")):
                _failures.append(now)
                raise ApiError(403, "wrong_code", "That code is not right")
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


# Phones say which version they speak. Version 1 apps know nothing about income and would count it as
# spending, so it is left out for them. They fetch everything again when they are updated.
FULL_VERSION = 2

# Each synced table: the column in the database and the field phones use.
EXPENSE_COLUMNS = {
    "id": "id",
    "amount_cents": "amountCents",
    "category": "category",
    "note": "note",
    "date": "date",
    "added_by": "addedBy",
    "created_at": "createdAt",
    "updated_at": "updatedAt",
    "deleted": "deleted",
    "kind": "kind",
    "recurring_id": "recurringId",
}
RECURRING_COLUMNS = {
    "id": "id",
    "kind": "kind",
    "amount_cents": "amountCents",
    "category": "category",
    "note": "note",
    "frequency": "frequency",
    "start_date": "startDate",
    "added_by": "addedBy",
    "created_at": "createdAt",
    "updated_at": "updatedAt",
    "deleted": "deleted",
}
SETTING_COLUMNS = {"key": "key", "value": "value", "updated_at": "updatedAt"}
KEPT_ON_UPDATE = {"id", "key", "added_by", "created_at", "recurring_id"}


def to_json(row, columns):
    data = {field: row[column] for column, field in columns.items()}
    if "deleted" in data:
        data["deleted"] = bool(data["deleted"])
    return data


def store(db, table, columns, rows, since, rev):
    """Saves the rows that are newer than ours. Returns the new revision and what to answer."""
    key = next(iter(columns))
    answer = {}
    for row in rows:
        old = db.execute(
            f"SELECT updated_at FROM {table} WHERE {key} = ?", (row[columns[key]],)
        ).fetchone()
        if old is None or old["updated_at"] < row["updatedAt"]:
            rev += 1
            # Fields an older app doesn't know about are left as they are.
            values = {c: row[f] for c, f in columns.items() if f in row} | {"rev": rev}
            updates = ", ".join(f"{c} = excluded.{c}" for c in values if c not in KEPT_ON_UPDATE)
            db.execute(
                f"""INSERT INTO {table} ({", ".join(values)})
                    VALUES ({", ".join("?" * len(values))})
                    ON CONFLICT ({key}) DO UPDATE SET {updates}""",
                list(values.values()),
            )
        # Always answer with the winning version, even if this phone's change lost.
        answer[row[columns[key]]] = db.execute(
            f"SELECT * FROM {table} WHERE {key} = ?", (row[columns[key]],)
        ).fetchone()
    for row in db.execute(f"SELECT * FROM {table} WHERE rev > ?", (since,)):
        answer[row[key]] = row
    return rev, [to_json(row, columns) for row in answer.values()]


def sync(token, body):
    version = body.get("version", 1)
    expenses, settings = body.get("expenses"), body.get("settings")
    recurring = body.get("recurring", [])
    since, epoch = body.get("since"), body.get("epoch")
    if not all(isinstance(rows, list) for rows in (expenses, settings, recurring)):
        raise ApiError(400, "invalid_request", "Missing changes")
    if not is_int(version, 1, 10**6) or not is_int(since, 0, 2**53):
        raise ApiError(400, "invalid_request", "Invalid position")
    if not (epoch is None or isinstance(epoch, str)):
        raise ApiError(400, "invalid_request", "Invalid position")
    for row in expenses:
        check_row(row, EXPENSE_RULES, optional=("kind", "recurringId"))
    for row in recurring:
        check_row(row, RECURRING_RULES)
    for row in settings:
        check_setting(row)

    with database() as db:
        device = db.execute(
            "SELECT id FROM devices WHERE token_hash = ?", (hash_token(token),)
        ).fetchone()
        if not device:
            raise ApiError(401, "not_paired", "This device is not paired")
        db.execute(
            "UPDATE devices SET last_sync_at = ? WHERE id = ?", (int(time.time()), device["id"])
        )

        current_epoch, rev = get_meta(db, "epoch"), int(get_meta(db, "rev"))
        if (epoch is not None and epoch != current_epoch) or since > rev:
            # The database was restored or replaced: ask for a full copy so nothing is lost.
            return {"reset": True, "epoch": current_epoch}

        # The currency is always EUR. Older apps can still send another one. They get EUR back with the
        # time of their own change, so they accept it and stop sending.
        settings = [{**s, "value": "EUR"} if s["key"] == "currency" else s for s in settings]
        settings = [{**s, "value": json.dumps(s["value"])} for s in settings]
        rev, expenses = store(db, "expenses", EXPENSE_COLUMNS, expenses, since, rev)
        rev, recurring = store(db, "recurring", RECURRING_COLUMNS, recurring, since, rev)
        rev, settings = store(db, "settings", SETTING_COLUMNS, settings, since, rev)
        db.execute("UPDATE meta SET value = ? WHERE key = 'rev'", (str(rev),))
        laptop = health(db)

    answer = {
        "health": laptop,
        "epoch": current_epoch,
        "cursor": rev,
        "expenses": expenses,
        "settings": [{**s, "value": json.loads(s["value"])} for s in settings],
    }
    if version < FULL_VERSION:
        answer["expenses"] = [e for e in expenses if e["kind"] == "expense"]
    else:
        answer["recurring"] = recurring
    return answer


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
                raise ApiError(404, "invalid_request", "Not found")
        except ApiError as error:
            self.reply(error.status, {"error": str(error), "code": error.code})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True  # The phone left the network; it will send it again.
        except Exception as error:  # Keep serving, and leave a trace in the system log.
            print(f"{self.path}: {type(error).__name__}: {error}", file=sys.stderr, flush=True)
            self.reply(500, {"error": "The server had a problem", "code": "server_problem"})

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            length = -1
        if not 0 <= length <= MAX_BODY:
            self.close_connection = True  # The body was not read, so the connection can't be reused.
            status = 413 if length > MAX_BODY else 411
            raise ApiError(status, "invalid_request", "Unexpected request size")
        try:
            body = json.loads(self.rfile.read(length))
        except (ValueError, RecursionError):
            raise ApiError(400, "invalid_request", "Not valid JSON") from None
        if not isinstance(body, dict):
            raise ApiError(400, "invalid_request", "Not an object")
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


def on_other_drive(folder):
    """False if the folder is part of the main file system, as when a USB drive is unplugged."""
    folder = folder.resolve()
    mount = next(path for path in (folder, *folder.parents) if os.path.ismount(path))
    return mount != mount.parent


def command_backup(args):
    # SQLite creates a missing database as an empty file, so a copy would have nothing in it.
    if not DB_PATH.is_file() or DB_PATH.stat().st_size == 0:
        sys.exit(f"Nothing was saved. The database {DB_PATH} is missing or empty.")
    # Phones show how the nightly backup went. A copy made to another folder says nothing about that.
    nightly = not args.folder
    if nightly:
        # Failed until it worked, so a backup that gets killed counts as failed too.
        with contextlib.suppress(sqlite3.Error), database() as db:
            db.execute("INSERT OR REPLACE INTO meta VALUES ('backup_failed', '1')")
    folder = Path(args.folder) if args.folder else BACKUP_DIR
    if nightly and os.environ.get("EXPENSES_BACKUP_DIR") and not on_other_drive(folder):
        sys.exit(f"Nothing was saved. {folder} is on the main disk. Is the USB drive connected?")
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"expenses-{datetime.now():%Y-%m-%d}.db"
    partial = target.with_suffix(".partial")
    partial.unlink(missing_ok=True)
    copy_database(DB_PATH, partial)
    partial.replace(target)
    for old in sorted(folder.glob("expenses-????-??-??.db"))[:-BACKUPS_KEPT]:
        old.unlink()
    print(f"Saved {target}")
    if nightly:
        now = str(int(time.time()))
        with database() as db:
            db.execute("INSERT OR REPLACE INTO meta VALUES ('backup_at', ?)", (now,))
            db.execute("DELETE FROM meta WHERE key = 'backup_failed'")


def command_restore(args):
    source = Path(args.file)
    try:
        with contextlib.closing(sqlite3.connect(f"{source.resolve().as_uri()}?mode=ro", uri=True)) as c:
            count = c.execute("SELECT count(*) FROM expenses WHERE deleted = 0").fetchone()[0]
            c.execute("SELECT value FROM meta WHERE key = 'epoch'").fetchone()[0]
    except (sqlite3.Error, TypeError) as error:
        sys.exit(f"{source} is not an expense tracker backup ({error}).")
    initialise()
    with database() as db:
        laptop = read_laptop_records(db)
    before = DB_PATH.with_name(f"before-restore-{datetime.now():%Y%m%d-%H%M%S}.db")
    copy_database(DB_PATH, before)
    # Everything is prepared in a copy, so stopping halfway can't leave the server with half of it.
    with tempfile.TemporaryDirectory(dir=DB_PATH.parent) as folder:
        prepared = Path(folder) / "prepared.db"
        copy_database(source, prepared)
        initialise(prepared)  # The backup may come from an older version.
        with database(prepared) as db:
            # A new epoch makes every phone send its full copy, which fills in anything newer.
            db.execute("UPDATE meta SET value = ? WHERE key = 'epoch'", (secrets.token_hex(8),))
            db.executemany("DELETE FROM meta WHERE key = ?", [(key,) for key in LAPTOP_RECORDS])
            db.executemany("INSERT INTO meta VALUES (?, ?)", laptop.items())
        copy_database(prepared, DB_PATH)
    print(f"Restored {count} entries. The previous data was kept as {before}")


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
