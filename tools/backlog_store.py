"""Read and update the versioned Pisteurr backlog."""

from collections import Counter
from dataclasses import dataclass
from datetime import date
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tempfile
from threading import RLock
import uuid


QUEUES = ("next", "later", "icebox")
STATUSES = ("in_progress", "ready", "shaping", "blocked", "parked", "done")
PRIORITIES = ("P1", "P2", "P3")
DOMAINS = ("nettoyage", "audio", "exploitation", "evolutions")
RELEASES = (
    {"id": "mvp", "name": "MVP", "color": "teal"},
    {"id": "v11", "name": "1.1 · ACCRA", "color": "indigo"},
    {"id": "v12", "name": "1.2", "color": "blue"},
    {"id": "v13", "name": "1.3", "color": "violet"},
    {"id": "non-planifie", "name": "Non planifié", "color": "gray"},
)
INITIAL_PLACEMENTS = {
    "BLI-001": ("mvp", "nettoyage"),
    "BLI-002": ("mvp", "exploitation"),
    "BLI-003": ("mvp", "audio"),
    "BLI-004": ("v11", "nettoyage"),
    "BLI-005": ("v11", "exploitation"),
    "BLI-006": ("v11", "audio"),
    "BLI-007": ("v11", "exploitation"),
    "BLI-008": ("v12", "audio"),
    "BLI-009": ("v11", "exploitation"),
    "BLI-010": ("non-planifie", "evolutions"),
    "BLI-011": ("non-planifie", "evolutions"),
}
ITEM_ID = r"BLI-[0-9]{3}"
ARCHIVE_MONTH = r"[0-9]{4}-(?:0[1-9]|1[0-2])"
RELEASE_ID = r"[a-z0-9][a-z0-9-]{0,63}"
ITEM_PATH = rf"(?:items/(?:next|later|icebox)|archive/done/{ARCHIVE_MONTH})/{ITEM_ID}\.json"
INDEX_NAMES = ("active", *QUEUES, "done", "stats")
INDEX_FIELDS = ("id", "title", "queue", "priority", "status", "rank", "areas", "summary", "dependencies")
PLAN_FILE = "releases.json"
JOURNAL_FILE = ".pisteurr-backlog-pending.json"
CONFLICT = "Le backlog a changé depuis son chargement. Actualise la carte avant de reprendre."


class BacklogError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


@dataclass
class Snapshot:
    items: dict
    releases: list
    revision: str


def encode_json(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def item_path(item):
    if item["status"] == "done":
        folder = "archive/done/" + item.get("archivedIn", "")
    else:
        folder = "items/" + item["queue"]
    return folder + "/" + item["id"] + ".json"


def format_criteria(criteria):
    return "\n\n".join(
        "\n".join([entry["scenario"], *(f"- {step['keyword']} {step['text']}" for step in entry["steps"])])
        for entry in criteria
    )


def parse_criteria(text):
    criteria = []
    for block in re.split(r"\n\s*\n", text.strip()):
        scenario, *lines = block.splitlines()
        steps = []
        for line in lines:
            match = re.fullmatch(r"(?:-\s*)?(Given|When|Then|And|But)\s+(.+)", line.strip())
            if not match:
                raise BacklogError("Chaque étape doit commencer par Given, When, Then, And ou But.")
            steps.append({"keyword": match[1], "text": match[2]})
        if [step["keyword"] for step in steps[:3]] != ["Given", "When", "Then"]:
            raise BacklogError("Chaque scénario doit contenir un titre suivi de Given, When et Then.")
        criteria.append({"scenario": scenario.strip(), "steps": steps})
    return criteria


def build_indexes(items, as_of):
    lines = [
        {**{field: item[field] for field in INDEX_FIELDS}, "path": item_path(item)}
        for item in sorted(items.values(), key=lambda row: (row["rank"], row["id"]))
    ]
    closed = [line for line in lines if line["status"] == "done"]
    active = [line for line in lines if line["status"] != "done"]
    queues = Counter(line["queue"] for line in active)
    priorities = Counter(line["priority"] for line in active)
    statuses = Counter(line["status"] for line in lines)
    return {
        "active": active,
        **{queue: [line for line in active if line["queue"] == queue] for queue in QUEUES},
        "done": closed,
        "stats": {
            "asOf": as_of,
            "active": len(active),
            "done": len(closed),
            "byQueue": {queue: queues[queue] for queue in QUEUES},
            "byPriority": {priority: priorities[priority] for priority in PRIORITIES},
            "byStatus": {status: statuses[status] for status in STATUSES},
        },
    }


def next_number(items):
    return max((int(key[4:]) for key in items), default=0) + 1


def board_state(snapshot):
    release_ids = {row["id"] for row in snapshot.releases}
    stories = []
    for item in sorted(snapshot.items.values(), key=lambda row: (row["rank"], row["id"])):
        release, domain = INITIAL_PLACEMENTS.get(item["id"], ("non-planifie", "evolutions"))
        planning = item.get("planning", {})
        release = planning.get("release", release)
        domain = planning.get("domain", domain)
        if release not in release_ids:
            release = "non-planifie"
        story = {field: item[field] for field in (
            "id", "title", "status", "priority", "rank", "dependencies", "inScope",
            "outOfScope", "sourceRefs", "definitionOfDone", "evidence",
        )}
        story.update(
            description=item["summary"], goal=item.get("goal", ""),
            criteria=format_criteria(item["acceptanceCriteria"]), release=release, domain=domain,
        )
        stories.append(story)
    return {
        "revision": snapshot.revision,
        "nextStory": next_number(snapshot.items),
        "releases": snapshot.releases,
        "stories": stories,
    }


def require_text(fields, key, label, limit, required=True):
    value = fields.get(key, "")
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise BacklogError(f"Vérifie le champ « {label} » ({limit} caractères maximum).")
    return value.strip()


def planning_for(fields, releases):
    release, domain = fields.get("release"), fields.get("domain")
    if release not in [row["id"] for row in releases] or domain not in DOMAINS:
        raise BacklogError("Choisis un domaine et une release de la carte.")
    return {"release": release, "domain": domain}


def edit_item(item, fields, releases, today):
    title = require_text(fields, "title", "Titre", 180)
    description = require_text(fields, "description", "User story", 12000)
    goal = require_text(fields, "goal", "Objectif", 12000, required=False)
    goal_present = "goal" in fields
    criteria = require_text(fields, "criteria", "Critères d’acceptation", 12000, required=False)
    criteria = criteria.replace("\r\n", "\n").replace("\r", "\n")
    status, priority = fields.get("status"), fields.get("priority")
    if status not in STATUSES or priority not in PRIORITIES:
        raise BacklogError("Choisis un état et une priorité définis dans le backlog.")
    evidence = item["evidence"]
    if "evidence" in fields:
        proof = require_text(fields, "evidence", "Preuves", 12000, required=False)
        evidence = list(dict.fromkeys(line.strip() for line in proof.splitlines() if line.strip()))
    if status == "done" and not evidence:
        raise BacklogError("Renseigne au moins une preuve de validation avant de clôturer la fiche.")
    item.update(
        title=title, summary=description, status=status, priority=priority,
        planning=planning_for(fields, releases), evidence=evidence,
    )
    if "criteria" in fields and criteria != format_criteria(item["acceptanceCriteria"]):
        item["acceptanceCriteria"] = parse_criteria(criteria) if criteria else []
    if goal:
        item["goal"] = goal
    elif goal_present:
        item.pop("goal", None)
    if status == "done":
        item.setdefault("archivedIn", today[:7])
    else:
        item.pop("archivedIn", None)


def new_item(items, fields, releases, today):
    number = next_number(items)
    if number > 999:
        raise BacklogError("Tous les identifiants BLI à trois chiffres sont utilisés.")
    item = {
        "id": f"BLI-{number:03}",
        "queue": "later",
        "rank": max((row["rank"] for row in items.values()), default=0) + 1,
        "source": "Carte du backlog Pisteurr",
        "sourceRefs": ["docs/backlog/README.md"],
        "outOfScope": [],
        "dependencies": [],
        "acceptanceCriteria": [],
        "definitionOfDone": ["Vérifier les critères d’acceptation et consigner les preuves de validation."],
        "evidence": [],
    }
    edit_item(item, fields, releases, today)
    item["areas"] = [item["planning"]["domain"]]
    item["inScope"] = [item["summary"]]
    return item


class BacklogStore:
    def __init__(self, root):
        self.root = Path(os.path.abspath(root))
        if not self.root.is_dir():
            raise FileNotFoundError(self.root)
        self.lock = RLock()

    def path(self, relative):
        child = Path(relative)
        if child.anchor or ".." in child.parts:
            raise BacklogError(f"Chemin de backlog invalide : {relative}", 503)
        path = self.root
        for part in child.parts:
            path = path / part
            try:
                info = path.lstat()
            except FileNotFoundError:
                continue
            if stat.S_ISLNK(info.st_mode) or (
                getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
            ):
                raise BacklogError(f"Lien symbolique interdit dans le backlog : {relative}", 503)
        return path

    def read(self, relative):
        try:
            return self.path(relative).read_bytes()
        except FileNotFoundError:
            return None

    def replace(self, relative, content):
        path = self.path(relative)
        if content is None:
            path.unlink(missing_ok=True)
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, scratch = tempfile.mkstemp(prefix=".backlog-", suffix=".tmp", dir=path.parent)
        try:
            with os.fdopen(fd, "wb") as file:
                file.write(content)
                file.flush()
                os.fsync(file.fileno())
            os.replace(scratch, path)
        finally:
            Path(scratch).unlink(missing_ok=True)

    def restore(self):
        journal = self.read(JOURNAL_FILE)
        if journal is None:
            return
        entries = json.loads(journal)
        for relative, old_text, new_text in entries:
            if not re.fullmatch(ITEM_PATH, relative) and relative not in {
                PLAN_FILE, *(f"indexes/{name}.json" for name in INDEX_NAMES),
            }:
                raise BacklogError("Le journal de sauvegarde du backlog est invalide.", 503)
            current = self.read(relative)
            before = old_text.encode("utf-8") if old_text is not None else None
            after = new_text.encode("utf-8") if new_text is not None else None
            if current not in (before, after):
                raise BacklogError("La récupération est interrompue car un fichier a été modifié ailleurs.", 409)
        self.rollback(entries)

    def rollback(self, entries):
        for relative, old_text, new_text in reversed(entries):
            before = old_text.encode("utf-8") if old_text is not None else None
            after = new_text.encode("utf-8") if new_text is not None else None
            if self.read(relative) == after:
                self.replace(relative, before)
        self.replace(JOURNAL_FILE, None)

    def snapshot(self):
        items = {}
        digest = hashlib.sha256()
        files = sorted([
            *self.path("items").glob("*/BLI-*.json"),
            *self.path("archive/done").glob("*/BLI-*.json"),
        ])
        for filename in files:
            relative = filename.relative_to(self.root).as_posix()
            raw = self.read(relative)
            if raw is None:
                raise BacklogError(CONFLICT, 409)
            item = json.loads(raw)
            if not re.fullmatch(ITEM_PATH, relative) or item_path(item) != relative or item["id"] in items:
                raise BacklogError(f"Classement ou identifiant invalide pour {relative}.", 503)
            items[item["id"]] = item
            digest.update(relative.encode("utf-8") + b"\0" + raw + b"\0")
        plan = self.read(PLAN_FILE)
        releases = json.loads(plan) if plan is not None else [dict(row) for row in RELEASES]
        self.check_releases(releases)
        digest.update(plan if plan is not None else b"-")
        return Snapshot(items, releases, digest.hexdigest())

    @staticmethod
    def check_releases(releases):
        if not isinstance(releases, list):
            raise BacklogError("Le fichier des releases doit contenir une liste.", 503)
        ids = set()
        names = set()
        for row in releases:
            if (
                not isinstance(row, dict)
                or not isinstance(row.get("id"), str)
                or not re.fullmatch(RELEASE_ID, row["id"])
                or not isinstance(row.get("name"), str)
                or not row["name"].strip()
                or row.get("color") not in ("teal", "indigo", "blue", "violet", "gray")
                or row["id"] in ids
                or row["name"].casefold() in names
            ):
                raise BacklogError("Une release est invalide ou en double.", 503)
            ids.add(row["id"])
            names.add(row["name"].casefold())
        if "non-planifie" not in ids:
            raise BacklogError("La bande « Non planifié » doit figurer dans les releases.", 503)

    def load(self):
        with self.lock:
            self.restore()
            return board_state(self.snapshot())

    def commit(self, revision, changes):
        pending = []
        for relative, after in changes.items():
            before = self.read(relative)
            if before != after:
                pending.append((
                    relative,
                    before.decode("utf-8") if before is not None else None,
                    after.decode("utf-8") if after is not None else None,
                ))
        if self.snapshot().revision != revision:
            raise BacklogError(CONFLICT, 409)
        if not pending:
            return
        self.replace(JOURNAL_FILE, encode_json(pending))
        attempted = []
        try:
            for relative, old_text, new_text in pending:
                before = old_text.encode("utf-8") if old_text is not None else None
                if self.read(relative) != before:
                    raise BacklogError(CONFLICT, 409)
                attempted.append((relative, old_text, new_text))
                self.replace(relative, new_text.encode("utf-8") if new_text is not None else None)
            self.replace(JOURNAL_FILE, None)
        except BaseException:
            self.rollback(attempted)
            raise

    def update(self, change):
        if not isinstance(change, dict) or not isinstance(change.get("fields"), dict):
            raise BacklogError("La modification est invalide.")
        with self.lock:
            self.restore()
            snapshot = self.snapshot()
            if change.get("revision") != snapshot.revision:
                raise BacklogError(CONFLICT, 409)
            items, releases, revision = snapshot.items, snapshot.releases, snapshot.revision
            today = date.today().isoformat()
            action, fields = change.get("action"), change["fields"]
            changes = {}
            if action == "release":
                name = require_text(fields, "name", "Nom de la release", 40)
                if any(row["name"].casefold() == name.casefold() for row in releases):
                    raise BacklogError("Une release porte déjà ce nom.")
                position = next(i for i, row in enumerate(releases) if row["id"] == "non-planifie")
                releases.insert(position, {"id": str(uuid.uuid4()), "name": name, "color": "indigo"})
                changes[PLAN_FILE] = encode_json(releases)
            elif action == "create":
                item = new_item(items, fields, releases, today)
                items[item["id"]] = item
                changes[item_path(item)] = encode_json(item)
            elif action in ("edit", "move"):
                item_id = change.get("id", "")
                if not isinstance(item_id, str) or item_id not in items:
                    raise BacklogError("Cette fiche est introuvable.", 404)
                item = items[item_id]
                previous = item_path(item)
                if action == "edit":
                    edit_item(item, fields, releases, today)
                else:
                    item["planning"] = planning_for(fields, releases)
                destination = item_path(item)
                if previous != destination:
                    if self.read(destination) is not None:
                        raise BacklogError("Une fiche existe déjà à la destination.", 409)
                    changes[previous] = None
                changes[destination] = encode_json(item)
            else:
                raise BacklogError("L’action demandée est invalide.")
            changes.update({
                f"indexes/{name}.json": encode_json(rows)
                for name, rows in build_indexes(items, today).items()
            })
            self.commit(revision, changes)
            return board_state(self.snapshot())
