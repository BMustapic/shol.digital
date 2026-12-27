import http.client
import io
import json
import tempfile
import threading
import unittest
import uuid
from argparse import Namespace
from contextlib import redirect_stdout
from http.server import ThreadingHTTPServer
from pathlib import Path

import server


def expense(updated=1000, **changes):
    return {
        "id": str(uuid.uuid4()), "amountCents": 1250, "category": "groceries", "note": "Kruh 🥖",
        "date": "2026-03-09", "addedBy": "Ana", "createdAt": 1000, "updatedAt": updated,
        "deleted": False, **changes,
    }  # fmt: skip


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

    def sync(self, token, expenses=(), settings=(), since=0, epoch=None):
        body = {"since": since, "epoch": epoch, "expenses": list(expenses), "settings": list(settings)}
        return self.post("/api/sync", body, token)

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

    def test_one_invalid_row_saves_nothing(self):
        token = self.pair()
        for bad in (
            {"amountCents": 0}, {"amountCents": True}, {"amountCents": 1.5}, {"date": "2026-02-30"},
            {"id": "x"}, {"category": "<b>"}, {"note": "x" * 201}, {"updatedAt": -1}, {"deleted": 1},
        ):  # fmt: skip
            self.assertEqual(self.sync(token, [expense(), expense(**bad)])[0], 400, bad)
        self.assertEqual(self.sync(token)[1]["expenses"], [])
        bad_setting = {"key": "theme", "value": "dark", "updatedAt": 1}
        self.assertEqual(self.sync(token, settings=[bad_setting])[0], 400)

    def test_bad_requests_do_not_crash(self):
        self.assertEqual(self.post("/api/sync", None, raw="{nope")[0], 400)
        self.assertEqual(self.post("/api/sync", [])[0], 400)
        self.assertEqual(self.post("/api/pair", None, raw="[" * 100_000)[0], 400)
        self.assertEqual(self.post("/api/other", {})[0], 404)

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
