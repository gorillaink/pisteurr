"""Exercise the local backlog API on a disposable copy of the repository backlog."""

from collections import Counter
import http.client
import json
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
import unittest
from unittest.mock import patch


PROJECT_ROOT = Path(__file__).absolute().parents[1]
sys.path.insert(0, str(PROJECT_ROOT / "tools"))

from backlog_server import create_server
from backlog_store import BacklogStore, JOURNAL_FILE


QUEUES = ("next", "later", "icebox")
INDEX_FIELDS = ("id", "title", "queue", "priority", "status", "rank", "areas", "summary", "dependencies")
CRITERIA = (
    "Créer une copie de recette\n"
    "- Given une source temporaire\n"
    "- When le scénario est exécuté\n"
    "- Then le résultat attendu est disponible\n\n"
    "Vérifier la copie\n"
    "- Given une copie de recette\n"
    "- When la copie est inspectée\n"
    "- Then le format attendu est conservé"
)
DRAFT = {
    "title": "Nouvelle story de recette",
    "description": "Valider l’enregistrement d’une fiche sur disque.",
    "goal": "Retrouver la modification après rechargement.",
    "criteria": CRITERIA,
    "status": "shaping",
    "priority": "P2",
    "release": "v12",
    "domain": "audio",
}


class BacklogSmoke(unittest.TestCase):
    def setUp(self):
        temporary = self.enterContext(tempfile.TemporaryDirectory())
        self.backlog = Path(temporary) / "backlog"
        shutil.copytree(PROJECT_ROOT / "docs" / "backlog", self.backlog)
        self.server = self.enterContext(create_server(self.backlog, 0))
        self.port = self.server.server_address[1]
        self.origin = f"http://127.0.0.1:{self.port}"
        worker = Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02})
        worker.start()
        self.addCleanup(worker.join)
        self.addCleanup(self.server.shutdown)

    def request(self, route="/api/board", payload=None, headers=None):
        request_headers = {}
        body = None
        if payload is not None:
            request_headers = {"Content-Type": "application/json", "Origin": self.origin}
            body = json.dumps(payload).encode("utf-8")
        request_headers.update(headers or {})

        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            connection.request("POST" if body is not None else "GET", route, body, request_headers)
            response = connection.getresponse()
            content = response.read()
            if response.headers.get_content_type() == "application/json":
                content = json.loads(content)
            return response.status, content
        finally:
            connection.close()

    def board(self):
        status, board = self.request()
        self.assertEqual(status, 200, board)
        self.assertIsInstance(board["revision"], str)
        return board

    def change(self, board, action, fields, item_id=None, headers=None, status=200):
        response_status, response = self.request(payload={
            "revision": board["revision"], "action": action, "id": item_id, "fields": fields,
        }, headers=headers)
        self.assertEqual(response_status, status, response)
        return response

    def read_json(self, relative):
        return json.loads((self.backlog / relative).read_bytes())

    def item_files(self):
        return sorted([*self.backlog.glob("items/*/BLI-*.json"), *self.backlog.glob("archive/done/*/BLI-*.json")])

    def files_snapshot(self):
        return {
            file.relative_to(self.backlog).as_posix(): file.read_bytes()
            for file in self.backlog.rglob("*")
            if file.is_file()
        }

    def assert_indexes_match_disk(self):
        lines = []
        for path in self.item_files():
            relative = path.relative_to(self.backlog).as_posix()
            item = self.read_json(relative)
            lines.append({**{field: item[field] for field in INDEX_FIELDS}, "path": relative})
        lines.sort(key=lambda entry: (entry["rank"], entry["id"]))
        active = [entry for entry in lines if entry["status"] != "done"]
        closed = [entry for entry in lines if entry["status"] == "done"]
        self.assertEqual(self.read_json("indexes/active.json"), active)
        self.assertEqual(self.read_json("indexes/done.json"), closed)
        for queue in QUEUES:
            selected = [entry for entry in active if entry["queue"] == queue]
            self.assertEqual(self.read_json(f"indexes/{queue}.json"), selected)
        stats = self.read_json("indexes/stats.json")
        self.assertEqual(stats["active"], len(active))
        self.assertEqual(stats["done"], len(closed))
        self.assertEqual(stats["byQueue"], {queue: sum(row["queue"] == queue for row in active) for queue in QUEUES})
        for key, entries, field in (("byPriority", active, "priority"), ("byStatus", lines, "status")):
            counts = Counter(entry[field] for entry in entries)
            nonzero_stats = {name: count for name, count in stats[key].items() if count}
            self.assertEqual(nonzero_stats, counts)

    def test_assets_and_local_origin(self):
        status, html = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"Backlog Pisteurr", html)
        self.assertIn(b'/client.js', html)
        self.assertEqual(self.request("/styles.css")[0], 200)
        self.assertEqual(self.request("/client.js")[0], 200)

        board = self.board()
        before = self.files_snapshot()
        self.assertEqual(self.request(headers={"Host": "exemple.invalid"})[0], 403)
        failure = self.change(board, "create", DRAFT, headers={"Origin": "https://exemple.invalid"}, status=403)
        self.assertIn("message", failure)
        self.assertEqual(self.files_snapshot(), before)

    def test_create_update_move_and_archive_regenerate_indexes(self):
        initial = self.board()
        self.assertEqual(len(initial["stories"]), len(self.item_files()))
        known_release = self.change(initial, "release", {"name": "Version de recette"})
        release = next(row for row in known_release["releases"] if row["name"] == "Version de recette")
        self.assertIn(release, self.read_json("releases.json"))

        created = self.change(known_release, "create", {**DRAFT, "release": release["id"]})
        story_id = f"BLI-{initial['nextStory']:03}"
        self.assertEqual(created["nextStory"], initial["nextStory"] + 1)
        relative = f"items/later/{story_id}.json"
        new_item = self.read_json(relative)
        self.assertEqual(new_item["rank"], max(row["rank"] for row in initial["stories"]) + 1)
        self.assertEqual(new_item["summary"], DRAFT["description"])
        self.assertEqual(new_item["goal"], DRAFT["goal"])
        self.assertEqual(len(new_item["acceptanceCriteria"]), 2)
        self.assert_indexes_match_disk()

        moved = self.change(created, "move", {"release": "v13", "domain": "exploitation"}, story_id)
        moved_item = self.read_json(relative)
        self.assertEqual(moved_item, {**new_item, "planning": {"release": "v13", "domain": "exploitation"}})
        self.assertEqual(moved, self.board())
        self.assertEqual(moved, BacklogStore(self.backlog).load())

        edited_fields = {**DRAFT, "title": "Story de recette modifiée", "release": "v13", "domain": "exploitation"}
        edited_fields.pop("goal")
        edited_fields["criteria"] = CRITERIA.replace("\n", "\r\n")
        updated = self.change(moved, "edit", edited_fields, story_id)
        updated_item = self.read_json(relative)
        self.assertEqual(updated_item["title"], "Story de recette modifiée")
        self.assertEqual(updated_item["goal"], DRAFT["goal"])
        self.assertEqual(updated_item["acceptanceCriteria"], new_item["acceptanceCriteria"])
        for field in {"source", "sourceRefs", "inScope", "outOfScope", "dependencies", "definitionOfDone", "areas", "queue"}:
            self.assertEqual(updated_item[field], new_item[field], field)
        self.assert_indexes_match_disk()

        closed_fields = {**DRAFT, "status": "done", "release": "v13", "domain": "exploitation"}
        self.change(updated, "edit", closed_fields, story_id, status=400)
        archived = self.change(updated, "edit", {**closed_fields, "evidence": "Recette isolée vérifiée"}, story_id)
        path, = self.backlog.glob(f"archive/done/*/{story_id}.json")
        self.assertFalse((self.backlog / relative).exists())
        archived_item = json.loads(path.read_bytes())
        self.assertEqual(archived_item["archivedIn"], path.parent.name)
        self.assertEqual(archived_item["evidence"], ["Recette isolée vérifiée"])
        self.assert_indexes_match_disk()

        self.change(archived, "edit", closed_fields | {"status": "shaping"}, story_id)
        self.assertFalse(path.exists())
        self.assertEqual(self.read_json(relative)["status"], "shaping")
        self.assert_indexes_match_disk()

    def test_existing_item_and_other_files_survive_edit(self):
        board = self.board()
        path = self.item_files()[0]
        relative = path.relative_to(self.backlog).as_posix()
        before = self.read_json(relative)
        row = next(story for story in board["stories"] if story["id"] == before["id"])
        fields = {name: row[name] for name in ("title", "description", "goal", "criteria", "status", "priority", "release", "domain")}
        fields["title"] += " · recette"
        other_files = {file: file.read_bytes() for file in self.item_files() if file != path}
        self.change(board, "edit", fields, row["id"])
        after = self.read_json(relative)
        self.assertEqual(after["title"], fields["title"])
        for name, value in before.items():
            if name not in ("title", "planning", "goal"):
                self.assertEqual(after[name], value, name)
        self.assertEqual({file: file.read_bytes() for file in other_files}, other_files)
        self.assert_indexes_match_disk()

    def test_criteria_can_be_cleared_or_omitted(self):
        board = self.board()
        story_id = f"BLI-{board['nextStory']:03}"
        relative = f"items/later/{story_id}.json"
        created = self.change(board, "create", DRAFT)
        criteria = self.read_json(relative)["acceptanceCriteria"]
        self.assertEqual(len(criteria), 2)

        edit = {key: value for key, value in DRAFT.items() if key != "criteria"}
        kept = self.change(created, "edit", {**edit, "title": "Titre modifié"}, story_id)
        self.assertEqual(self.read_json(relative)["acceptanceCriteria"], criteria)

        invalid = {**edit, "criteria": "Scénario incomplet\n- Given un cas"}
        before = self.files_snapshot()
        self.change(kept, "edit", invalid, story_id, status=400)
        self.assertEqual(self.files_snapshot(), before)

        cleared = self.change(kept, "edit", {**edit, "criteria": ""}, story_id)
        self.assertEqual(self.read_json(relative)["acceptanceCriteria"], [])
        reopened = next(row for row in self.board()["stories"] if row["id"] == story_id)
        self.assertEqual(reopened["criteria"], "")

        new_story_id = f"BLI-{cleared['nextStory']:03}"
        created_empty = self.change(cleared, "create", {**edit, "criteria": ""})
        self.assertEqual(self.read_json(f"items/later/{new_story_id}.json")["acceptanceCriteria"], [])
        empty_story = next(row for row in created_empty["stories"] if row["id"] == new_story_id)
        self.assertEqual(empty_story["criteria"], "")
        self.assert_indexes_match_disk()

    def test_invalid_criteria_and_external_edit_leave_files_intact(self):
        board = self.board()
        original = self.files_snapshot()
        self.change(board, "create", {**DRAFT, "criteria": "Incomplete\n- Given un cas"}, status=400)
        self.assertEqual(self.files_snapshot(), original)

        path = self.item_files()[0]
        item = json.loads(path.read_bytes())
        item["title"] += " · édition extérieure"
        path.write_text(json.dumps(item, ensure_ascii=False), encoding="utf-8")
        changed = self.files_snapshot()
        self.change(board, "move", {"release": "v13", "domain": "audio"}, item["id"], status=409)
        self.assertEqual(self.files_snapshot(), changed)
        fresh = self.board()
        self.assertNotEqual(board["revision"], fresh["revision"])
        self.assertTrue(any(row["title"] == item["title"] for row in fresh["stories"]))

    def test_write_failure_rolls_back_item_and_indexes(self):
        board = self.board()
        before = self.files_snapshot()
        original_replace = BacklogStore.replace
        replaced = []

        def replace_then_fail(store, relative, content):
            if relative == "indexes/later.json" and "indexes/later.json" not in replaced:
                replaced.append(relative)
                raise OSError("test d’écriture interrompue")
            replaced.append(relative)
            original_replace(store, relative, content)

        with patch.object(BacklogStore, "replace", replace_then_fail):
            self.change(board, "create", DRAFT, status=503)

        self.assertIn("indexes/active.json", replaced)
        self.assertIn(f"items/later/BLI-{board['nextStory']:03}.json", replaced)
        self.assertFalse((self.backlog / JOURNAL_FILE).exists())
        self.assertEqual(self.files_snapshot(), before)
        self.assertEqual(self.board(), board)

    def test_external_change_during_write_is_preserved(self):
        board = self.board()
        before = self.files_snapshot()
        original_replace = BacklogStore.replace
        new_item = f"items/later/BLI-{board['nextStory']:03}.json"
        touched_index = "indexes/active.json"
        external_content = before[touched_index] + b"\n"
        edits = []

        def replace_and_edit_externally(store, relative, content):
            original_replace(store, relative, content)
            if relative == new_item and content is not None:
                (self.backlog / touched_index).write_bytes(external_content)
                edits.append(relative)

        with patch.object(BacklogStore, "replace", replace_and_edit_externally):
            self.change(board, "create", DRAFT, status=409)

        self.assertEqual(edits, [new_item])
        self.assertEqual(self.files_snapshot(), {**before, touched_index: external_content})
        self.assertEqual(self.board(), board)



    def test_interrupted_transaction_is_recovered_on_next_read(self):
        board = self.board()
        before = self.files_snapshot()
        relative = self.item_files()[0].relative_to(self.backlog).as_posix()
        item = self.read_json(relative)
        item["title"] += " · écriture interrompue"
        payload = json.dumps(item, ensure_ascii=False)
        (self.backlog / JOURNAL_FILE).write_text(
            json.dumps([[relative, before[relative].decode("utf-8"), payload]]),
            encoding="utf-8",
        )
        (self.backlog / relative).write_bytes(payload.encode("utf-8"))
        self.assertEqual(self.board(), board)
        self.assertEqual(self.files_snapshot(), before)


if __name__ == "__main__":
    unittest.main()
