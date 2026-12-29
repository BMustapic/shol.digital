import contextlib
import http.client
import io
import json
import os
import sqlite3
import tempfile
import threading
import time
import unittest
import uuid
from argparse import Namespace
from contextlib import redirect_stdout
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import server


def expense(updated=1000, **changes):
    return {
        "id": str(uuid.uuid4()), "amountCents": 1250, "category": "groceries", "note": "Kruh 🥖",
        "date": "2026-03-09", "addedBy": "Ana", "createdAt": 1000, "updatedAt": updated,
        "deleted": False, "kind": "expense", "recurringId": None, **changes,
    }  # fmt: skip


def series(updated=1000, **changes):
    return {
        "id": str(uuid.uuid4()), "kind": "income", "amountCents": 200000, "category": "salary",
        "note": "", "frequency": "monthly", "startDate": "2026-01-31", "addedBy": "Ana",
        "createdAt": 1000, "updatedAt": updated, "deleted": False, **changes,
    }  # fmt: skip


def without(row, *fields):
    return {k: v for k, v in row.items() if k not in fields}


class ServerTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        server.DB_PATH = self.folder / "expenses.db"
        server.BACKUP_DIR = self.folder / "backups"
        server._failures.clear()
        server.initialise()
        self.http = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        threading.Thread(target=self.http.serve_forever, args=(0.02,), daemon=True).start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(self.http.shutdown)

    def post(self, path, body, token=None, raw=None):
        connection = http.client.HTTPConnection(*self.http.server_address, timeout=10)
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        connection.request("POST", path, raw if raw is not None else json.dumps(body), headers)
        response = connection.getresponse()
        data = json.loads(response.read())
        connection.close()
        return response.status, data

    def code(self):
        with server.database() as db:
            return server.get_meta(db, "code")

    def pair(self, name="Ana"):
        status, data = self.post("/api/pair", {"code": self.code(), "name": name})
        self.assertEqual(status, 200, data)
        return data["token"]

    def sync(self, token, expenses=(), settings=(), since=0, epoch=None, recurring=()):
        body = {
            "version": 2, "since": since, "epoch": epoch, "expenses": list(expenses),
            "settings": list(settings), "recurring": list(recurring),
        }  # fmt: skip
        return self.post("/api/sync", body, token)

    def old_sync(self, token, expenses=()):
        """What the first release of the app sends."""
        rows = [without(e, "kind", "recurringId") for e in expenses]
        body = {"since": 0, "epoch": None, "expenses": rows, "settings": []}
        return self.post("/api/sync", body, token)

    def downgrade(self):
        """Turns the database into one from the first release."""
        with server.database() as db:
            db.execute("ALTER TABLE expenses DROP COLUMN kind")
            db.execute("ALTER TABLE expenses DROP COLUMN recurring_id")
            db.execute("DROP TABLE recurring")

    def test_pairing(self):
        code = self.code()
        status, data = self.post("/api/pair", {"code": f"{code[:4]} {code[4:]}", "name": " Ana  M "})
        self.assertEqual((status, data["name"]), (200, "Ana M"))
        self.assertEqual(self.post("/api/pair", {"code": code, "name": "ana m"})[1]["name"], "Ana M")
        self.assertEqual(self.post("/api/pair", {"code": code, "name": " "})[0], 400)
        self.assertEqual(self.post("/api/pair", {"code": "", "name": "X"})[0], 403)

    def test_guessing_codes_is_blocked(self):
        for _ in range(server.MAX_FAILURES):
            self.assertEqual(self.post("/api/pair", {"code": "x", "name": "X"})[0], 403)
        self.assertEqual(self.post("/api/pair", {"code": self.code(), "name": "X"})[0], 429)

    def test_unpaired_devices_get_nothing(self):
        self.assertEqual(self.sync("wrong")[0], 401)
        self.assertEqual(self.sync(None)[0], 401)

    def test_changes_reach_the_other_phone_once(self):
        ana, ivo = self.pair("Ana"), self.pair("Ivo")
        e = expense()
        self.assertEqual(self.sync(ana, [e])[0], 200)
        _, first = self.sync(ivo)
        self.assertEqual(first["expenses"], [e])
        _, second = self.sync(ivo, since=first["cursor"], epoch=first["epoch"])
        self.assertEqual(second["expenses"], [])

    def test_latest_edit_wins_in_any_arrival_order(self):
        ana, ivo = self.pair("Ana"), self.pair("Ivo")
        e = expense()
        _, state = self.sync(ana, [e])
        newer = {**e, "amountCents": 2, "updatedAt": 3000}
        older = {**e, "amountCents": 1, "updatedAt": 2000}
        self.sync(ivo, [newer])
        # Ana's older edit arrives last, loses, and she is told the winning version.
        _, answer = self.sync(ana, [older], since=state["cursor"], epoch=state["epoch"])
        self.assertEqual(answer["expenses"], [newer])
        # A losing change is still answered when nothing else is new for this phone.
        _, again = self.sync(ana, [older], since=answer["cursor"], epoch=answer["epoch"])
        self.assertEqual(again["expenses"], [newer])
        self.assertEqual(again["cursor"], answer["cursor"])

    def test_deletes_spread_and_keep_who_added_it(self):
        ana, ivo = self.pair("Ana"), self.pair("Ivo")
        e = expense()
        self.sync(ana, [e])
        self.sync(ivo, [{**e, "deleted": True, "updatedAt": 5000, "addedBy": "Ivo"}])
        row = self.sync(ana)[1]["expenses"][0]
        self.assertEqual((row["deleted"], row["addedBy"]), (True, "Ana"))

    def test_settings_are_shared(self):
        ana, ivo = self.pair("Ana"), self.pair("Ivo")
        budget = {"key": "monthlyBudgetCents", "value": 150000, "updatedAt": 10}
        self.sync(ana, settings=[budget])
        self.assertEqual(self.sync(ivo)[1]["settings"], [budget])
        self.sync(ivo, settings=[{**budget, "value": None, "updatedAt": 11}])
        self.assertIsNone(self.sync(ana)[1]["settings"][0]["value"])

    def test_the_currency_stays_eur_when_an_older_app_changes_it(self):
        old, new = self.pair("Ana"), self.pair("Ivo")
        change = {"key": "currency", "value": "CHF", "updatedAt": 5000}
        status, answer = self.sync(old, settings=[change])
        # As new as the change that was sent, or the phone would keep sending it.
        self.assertEqual((status, answer["settings"]), (200, [{**change, "value": "EUR"}]))
        _, again = self.sync(old, since=answer["cursor"], epoch=answer["epoch"])
        self.assertEqual(again["settings"], [])
        self.assertEqual(self.sync(new)[1]["settings"], answer["settings"])

    def test_recurring_series_are_shared_and_latest_edit_wins(self):
        ana, ivo = self.pair("Ana"), self.pair("Ivo")
        rent = series()
        self.sync(ana, recurring=[rent])
        self.assertEqual(self.sync(ivo)[1]["recurring"], [rent])
        stopped = {**rent, "deleted": True, "updatedAt": 3000}
        self.sync(ivo, recurring=[stopped])
        _, answer = self.sync(ana, recurring=[{**rent, "amountCents": 1, "updatedAt": 2000}])
        self.assertEqual(answer["recurring"], [stopped])

    def test_the_same_due_entry_from_two_phones_is_kept_once(self):
        ana, ivo = self.pair("Ana"), self.pair("Ivo")
        due = expense(updated=1, recurringId=str(uuid.uuid4()))
        self.sync(ana, [due])
        self.sync(ana, [{**due, "note": "Edited", "updatedAt": 2000}])
        _, answer = self.sync(ivo, [due])
        self.assertEqual([(e["id"], e["note"]) for e in answer["expenses"]], [(due["id"], "Edited")])

    def test_old_apps_never_see_income_and_cannot_damage_new_fields(self):
        old, new = self.pair("Ana"), self.pair("Ivo")
        salary, rent = expense(kind="income"), expense(recurringId=str(uuid.uuid4()))
        self.sync(new, [salary, rent])
        _, seen = self.old_sync(old)
        self.assertEqual([e["id"] for e in seen["expenses"]], [rent["id"]])
        self.assertNotIn("recurring", seen)
        self.assertEqual(self.old_sync(old, [{**rent, "note": "x", "updatedAt": 5000}])[0], 200)
        added = expense()
        self.assertEqual(self.old_sync(old, [added])[0], 200)
        rows = {e["id"]: e for e in self.sync(new)[1]["expenses"]}
        self.assertEqual(rows[rent["id"]]["recurringId"], rent["recurringId"])
        self.assertEqual(rows[rent["id"]]["note"], "x")
        self.assertEqual(rows[added["id"]], added)

    def test_updating_keeps_data_from_the_first_release(self):
        token, e = self.pair(), expense()
        self.sync(token, [e])
        self.downgrade()
        server.initialise()
        self.assertEqual(self.sync(token)[1]["expenses"], [e])
        self.assertEqual(self.sync(token, [expense(kind="income")])[0], 200)

    def test_restoring_a_backup_from_the_first_release(self):
        token, e = self.pair(), expense()
        self.sync(token, [e])
        self.downgrade()
        with redirect_stdout(io.StringIO()):
            server.command_backup(Namespace(folder=None))
            server.initialise()
            server.command_restore(Namespace(file=str(next(server.BACKUP_DIR.iterdir()))))
        self.assertEqual(self.sync(token)[1]["expenses"], [e])

    def test_one_invalid_row_saves_nothing(self):
        token = self.pair()
        for bad in (
            {"amountCents": 0}, {"amountCents": True}, {"amountCents": 1.5}, {"date": "2026-02-30"},
            {"id": "x"}, {"category": "<b>"}, {"note": "x" * 201}, {"updatedAt": -1}, {"deleted": 1},
        ):  # fmt: skip
            self.assertEqual(self.sync(token, [expense(), expense(**bad)])[0], 400, bad)
        self.assertEqual(self.sync(token)[1]["expenses"], [])
        for bad in ({"frequency": "daily"}, {"startDate": "x"}, {"kind": "gift"}):
            self.assertEqual(self.sync(token, recurring=[series(**bad)])[0], 400, bad)
        self.assertEqual(self.sync(token, [expense(kind=None)])[0], 400)
        bad_setting = {"key": "theme", "value": "dark", "updatedAt": 1}
        self.assertEqual(self.sync(token, settings=[bad_setting])[0], 400)

    def test_bad_requests_do_not_crash(self):
        self.assertEqual(self.post("/api/sync", None, raw="{nope")[0], 400)
        self.assertEqual(self.post("/api/sync", [])[0], 400)
        self.assertEqual(self.post("/api/pair", None, raw="[" * 100_000)[0], 400)
        self.assertEqual(self.post("/api/other", {})[0], 404)
        self.assertEqual(
            self.sync("wrong")[1], {"error": "This device is not paired", "code": "not_paired"}
        )

    def test_both_phones_syncing_at_once_lose_nothing(self):
        tokens = [self.pair("Ana"), self.pair("Ivo")]

        def send(token):
            for _ in range(20):
                self.assertEqual(self.sync(token, [expense()])[0], 200)

        threads = [threading.Thread(target=send, args=(t,)) for t in tokens]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        _, state = self.sync(tokens[0])
        self.assertEqual((len(state["expenses"]), state["cursor"]), (40, 40))

    def test_backup_fails_when_its_drive_is_not_connected(self):
        usb = self.folder / "usb"
        server.BACKUP_DIR = usb / "expenses"
        mounted = set()

        def is_mount(path):
            return Path(path) in mounted or Path(path) == Path(path).parent

        with (
            mock.patch.dict(os.environ, EXPENSES_BACKUP_DIR=str(server.BACKUP_DIR)),
            mock.patch("os.path.ismount", is_mount),
            redirect_stdout(io.StringIO()),
        ):
            with self.assertRaisesRegex(SystemExit, "Nothing was saved"):
                server.command_backup(Namespace(folder=None))
            self.assertFalse(usb.exists())
            # The folder can also be there without the drive, left by an earlier version.
            server.BACKUP_DIR.mkdir(parents=True)
            with self.assertRaisesRegex(SystemExit, "Nothing was saved"):
                server.command_backup(Namespace(folder=None))
            self.assertEqual(list(server.BACKUP_DIR.iterdir()), [])
            # A folder given by hand may be anywhere.
            server.command_backup(Namespace(folder=str(self.folder / "copy")))
            self.assertEqual(len(list((self.folder / "copy").iterdir())), 1)
            mounted.add(usb.resolve())
            server.command_backup(Namespace(folder=None))
        self.assertEqual(len(list(server.BACKUP_DIR.glob("expenses-*.db"))), 1)

    def health(self, token):
        return self.sync(token)[1]["health"]

    def set_meta(self, **values):
        with server.database() as db:
            for item in values.items():
                db.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", item)

    def backup(self, folder=None):
        with redirect_stdout(io.StringIO()):
            server.command_backup(Namespace(folder=folder))

    def test_phones_learn_about_the_last_good_backup(self):
        token = self.pair()
        self.assertEqual(self.health(token), {"lastBackupAt": None, "warnings": []})
        before = int(time.time()) * 1000
        self.backup(str(self.folder / "copy"))  # Made by hand, so it does not count.
        self.assertIsNone(self.health(token)["lastBackupAt"])
        self.backup()
        health = self.health(token)
        self.assertGreaterEqual(health["lastBackupAt"], before)
        self.assertEqual(health["warnings"], [])

    def test_a_failed_backup_warns_until_the_next_good_one(self):
        token = self.pair()
        self.backup()
        good = self.health(token)["lastBackupAt"]
        # The last one is a backup that was stopped, such as by a shutdown.
        for problem in (OSError("No space left"), SystemExit("No drive"), KeyboardInterrupt()):
            with mock.patch("server.copy_database", side_effect=problem):
                with self.assertRaises(type(problem)):
                    self.backup()
            self.assertEqual(
                self.health(token), {"lastBackupAt": good, "warnings": ["backup_failed"]}
            )
        self.backup()
        self.assertEqual(self.health(token)["warnings"], [])

    def test_a_backup_that_was_killed_warns(self):
        token = self.pair()
        during = []
        with mock.patch(
            "server.copy_database", side_effect=lambda *_: during.append(self.health(token))
        ):
            with self.assertRaises(FileNotFoundError):  # Nothing was copied.
                self.backup()
        self.assertEqual(during[0]["warnings"], ["backup_failed"])

    def test_a_missing_drive_warns(self):
        token = self.pair()
        with (
            mock.patch.dict(os.environ, EXPENSES_BACKUP_DIR=str(server.BACKUP_DIR)),
            mock.patch("server.on_other_drive", return_value=False),
            self.assertRaisesRegex(SystemExit, "Nothing was saved"),
        ):
            self.backup()
        self.assertEqual(self.health(token)["warnings"], ["backup_failed"])

    def test_the_reason_a_backup_failed_is_kept_when_it_cannot_be_recorded(self):
        with (
            mock.patch("server.copy_database", side_effect=OSError("No space left")),
            mock.patch("server.database", side_effect=sqlite3.OperationalError("disk is full")),
            self.assertRaisesRegex(OSError, "No space left"),
        ):
            self.backup()

    def test_an_old_or_missing_backup_warns(self):
        token = self.pair()
        old = str(int(time.time()) - 3 * 86400)
        self.set_meta(installed_at=old)
        self.assertEqual(self.health(token), {"lastBackupAt": None, "warnings": ["backup_old"]})
        self.backup()
        self.assertEqual(self.health(token)["warnings"], [])
        self.set_meta(backup_at=old)
        self.assertEqual(self.health(token)["warnings"], ["backup_old"])

    def test_low_disk_space_warns(self):
        token = self.pair()
        for free, warnings in ((1.9e9, ["disk_low"]), (2.1e9, [])):
            with mock.patch("shutil.disk_usage", return_value=mock.Mock(free=free)):
                self.assertEqual(self.health(token)["warnings"], warnings)

    def test_a_restore_keeps_what_is_known_about_backups(self):
        token = self.pair()
        self.backup()
        self.backup()  # This copy holds the time of the first one.
        copy = next(server.BACKUP_DIR.glob("expenses-*.db"))
        old = str(int(time.time()) - 3 * 86400)
        with contextlib.closing(sqlite3.connect(copy)) as db, db:
            db.execute("UPDATE meta SET value = ? WHERE key IN ('backup_at', 'installed_at')", (old,))
        before = self.health(token)
        with redirect_stdout(io.StringIO()):
            server.command_restore(Namespace(file=str(copy)))
        self.assertEqual(self.health(token), before)

    def test_an_interrupted_restore_keeps_syncing_and_the_health(self):
        token = self.pair()
        self.backup()
        copy = next(server.BACKUP_DIR.glob("expenses-*.db"))
        with contextlib.closing(sqlite3.connect(copy)) as db, db:
            db.execute("DELETE FROM meta WHERE key = 'installed_at'")  # From an older version.
        before = self.health(token)
        copy_database = server.copy_database

        def stop_after_replacing(source, target):
            copy_database(source, target)
            if target == server.DB_PATH:
                raise KeyboardInterrupt

        with (
            mock.patch("server.copy_database", side_effect=stop_after_replacing),
            self.assertRaises(KeyboardInterrupt),
        ):
            server.command_restore(Namespace(file=str(copy)))
        self.assertEqual(self.health(token), before)

    def test_restoring_on_a_new_laptop_does_not_warn_about_the_old_one(self):
        self.backup()
        self.backup()
        copy = self.folder / "usb.db"
        next(server.BACKUP_DIR.glob("expenses-*.db")).rename(copy)
        with contextlib.closing(sqlite3.connect(copy)) as db, db:
            db.execute("UPDATE meta SET value = '1' WHERE key IN ('backup_at', 'installed_at')")
        server.DB_PATH = self.folder / "new" / "expenses.db"
        with redirect_stdout(io.StringIO()):
            server.command_restore(Namespace(file=str(copy)))
        self.assertEqual(self.health(self.pair()), {"lastBackupAt": None, "warnings": []})

    def test_backup_fails_without_a_database(self):
        server.DB_PATH = self.folder / "missing.db"
        with redirect_stdout(io.StringIO()):
            with self.assertRaisesRegex(SystemExit, "Nothing was saved.*missing.db"):
                server.command_backup(Namespace(folder=None))
            self.assertFalse(server.DB_PATH.exists())
            # Any command that opens a missing database leaves an empty file.
            server.DB_PATH.touch()
            with self.assertRaisesRegex(SystemExit, "Nothing was saved.*missing.db"):
                server.command_backup(Namespace(folder=None))
        self.assertFalse(server.BACKUP_DIR.exists())

    def test_restoring_a_backup_asks_phones_for_a_full_copy(self):
        token = self.pair()
        kept, later = expense(), expense()
        self.sync(token, [kept])
        with redirect_stdout(io.StringIO()):
            server.command_backup(Namespace(folder=None))
        _, state = self.sync(token, [later])
        backup = next(server.BACKUP_DIR.glob("expenses-*.db"))
        with redirect_stdout(io.StringIO()):
            server.command_restore(Namespace(file=str(backup)))
        _, answer = self.sync(token, since=state["cursor"], epoch=state["epoch"])
        self.assertTrue(answer["reset"])
        _, healed = self.sync(token, [kept, later], since=0, epoch=answer["epoch"])
        self.assertEqual({e["id"] for e in healed["expenses"]}, {kept["id"], later["id"]})

    def test_restore_refuses_other_files(self):
        for content in (b"not a database", b""):
            other = self.folder / "other.db"
            other.write_bytes(content)
            with self.assertRaises(SystemExit):
                server.command_restore(Namespace(file=str(other)))

    def test_backups_are_limited(self):
        server.BACKUP_DIR.mkdir()
        for day in range(1, 32):
            (server.BACKUP_DIR / f"expenses-2020-01-{day:02d}.db").touch()
        with redirect_stdout(io.StringIO()):
            server.command_backup(Namespace(folder=None))
        self.assertEqual(len(list(server.BACKUP_DIR.iterdir())), server.BACKUPS_KEPT)


if __name__ == "__main__":
    unittest.main()
