"""Persistent SQLite cache for light media metadata.

One row per file path, keyed on (path, mtime_ns, size). A row is valid only
when both mtime_ns and size match what is currently on disk, so any edit,
replacement, or move invalidates it automatically.
"""
from __future__ import annotations

import sqlite3
import threading
import time
from dataclasses import dataclass
from pathlib import Path

SCHEMA_VERSION = 2

_SCHEMA = """
CREATE TABLE IF NOT EXISTS media_metadata (
    path           TEXT PRIMARY KEY,
    mtime_ns       INTEGER NOT NULL,
    size           INTEGER NOT NULL,
    resolution     TEXT,
    codec          TEXT,
    dynamic_range  TEXT,
    probed_at      REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_metadata_mtime ON media_metadata (mtime_ns, size);
"""


@dataclass(frozen=True)
class CachedMetadata:
    path: str
    size: int
    resolution: str | None
    codec: str | None
    dynamic_range: str | None


class MetadataCache:
    """Thread-safe SQLite cache with one connection per thread."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = Path(db_path)
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._local = threading.local()
        self._init_lock = threading.Lock()
        self._initialized = False
        self._ensure_schema()

    # -- connection handling -------------------------------------------

    def _conn(self) -> sqlite3.Connection:
        conn = getattr(self._local, "conn", None)
        if conn is None:
            conn = sqlite3.connect(str(self._db_path), timeout=30)
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            self._local.conn = conn
        return conn

    def _ensure_schema(self) -> None:
        with self._init_lock:
            if self._initialized:
                return
            conn = self._conn()
            conn.executescript(_SCHEMA)
            with conn:
                conn.execute("BEGIN IMMEDIATE")
                version = conn.execute("PRAGMA user_version").fetchone()[0]
                if version < SCHEMA_VERSION:
                    # Previously cached labels predate frame-level HDR detection.
                    conn.execute("DELETE FROM media_metadata")
                    conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
            self._initialized = True

    # -- read -------------------------------------------------------------

    def get(self, path: str) -> CachedMetadata | None:
        """Return cached metadata only if mtime and size match disk."""
        try:
            disk = Path(path).stat()
        except OSError:
            return None
        row = self._conn().execute(
            "SELECT size, resolution, codec, dynamic_range FROM media_metadata "
            "WHERE path = ? AND mtime_ns = ? AND size = ?",
            (str(path), disk.st_mtime_ns, disk.st_size),
        ).fetchone()
        if row is None:
            return None
        return CachedMetadata(
            path=str(path),
            size=row[0],
            resolution=row[1],
            codec=row[2],
            dynamic_range=row[3],
        )

    def get_many(self, paths: list[str]) -> dict[str, CachedMetadata]:
        """Batch lookup; returns only paths with a valid cache hit."""
        if not paths:
            return {}
        out: dict[str, CachedMetadata] = {}
        conn = self._conn()
        for p in paths:
            hit = self.get(p)
            if hit is not None:
                out[p] = hit
        return out

    # -- write -------------------------------------------------------------

    def put(
        self,
        path: str,
        *,
        mtime_ns: int,
        size: int,
        resolution: str | None,
        codec: str | None,
        dynamic_range: str | None,
    ) -> None:
        conn = self._conn()
        conn.execute(
            "INSERT INTO media_metadata "
            "(path, mtime_ns, size, resolution, codec, dynamic_range, probed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(path) DO UPDATE SET "
            "mtime_ns = excluded.mtime_ns, "
            "size = excluded.size, "
            "resolution = excluded.resolution, "
            "codec = excluded.codec, "
            "dynamic_range = excluded.dynamic_range, "
            "probed_at = excluded.probed_at",
            (
                str(path),
                int(mtime_ns),
                int(size),
                resolution,
                codec,
                dynamic_range,
                time.time(),
            ),
        )
        conn.commit()

    def close(self) -> None:
        conn = getattr(self._local, "conn", None)
        if conn is not None:
            conn.close()
            self._local.conn = None
