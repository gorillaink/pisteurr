"""Isolated checks for ACCRA naming and safe publication."""

import errno
import os
from contextlib import ExitStack
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import app
import media
from media import MediaError


def request(name, container="mkv"):
    return {
        "path": "movies/subdir/Film.mkv",
        "container": container,
        "output": name,
        "audio": [],
        "subtitles": [],
    }


class PublicationTests(unittest.TestCase):
    def test_accra_suffix_is_normalized_once_and_extension_is_selected(self):
        for supplied in ("Film.mkv", "Film-ACCRA.mkv", "Film-ACCRA-ACCRA.mkv", "Film-accra.mkv"):
            self.assertEqual(app.validate_request(request(supplied))[2], "Film-ACCRA.mkv")
        self.assertEqual(app.validate_request(request("Film.mp4", "mp4"))[2], "Film-ACCRA.mp4")

    def test_suffix_length_is_checked_after_normalization(self):
        maximum_stem = "x" * (255 - len("-ACCRA.mkv"))
        self.assertEqual(len(app.validate_request(request(maximum_stem + ".mkv"))[2].encode()), 255)
        with self.assertRaises(MediaError):
            app.validate_request(request("x" * 250 + ".mkv"))

    def test_nested_publish_mapping_and_unconfigured_folder(self):
        self.assertEqual(
            app.publish_target("movies/subdir/Film.mkv", {"movies": "subdir"}),
            ("movies", ""),
        )
        self.assertEqual(
            app.publish_target("movies/subdir/Season 1/Film.mkv", {"movies": "subdir"}),
            ("movies", "Season 1"),
        )
        with self.assertRaises(MediaError) as error:
            app.publish_target("movies/other/Film.mkv", {"movies": "subdir"})
        self.assertEqual(error.exception.code, "publish_unavailable")
        with self.assertRaises(MediaError):
            app.publish_target("../movies/Film.mkv", {"movies": "subdir"})

    def test_movies_root_publication_requires_a_subdirectory(self):
        prefixes = {"movies": "."}
        for parent in ("en", "fr/Nested", "future"):
            with self.subTest(parent=parent):
                self.assertEqual(app.publish_target(f"movies/{parent}/Film.mkv", prefixes), ("movies", parent))
        for path in ("movies/Film.mkv", "tv/en/Film.mkv"):
            with self.subTest(path=path), self.assertRaises(MediaError) as error:
                app.publish_target(path, prefixes)
            self.assertEqual(error.exception.code, "publish_unavailable")

    def test_destination_walk_refuses_symlinks_and_traversal(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / "nested").mkdir()
            fd = media.open_publish_directory(root, "nested")
            try:
                self.assertEqual(os.fstat(fd).st_ino, (root / "nested").stat().st_ino)
            finally:
                os.close(fd)
            with self.assertRaises((MediaError, OSError)):
                media.open_publish_directory(root, "../")
            outside = root / "outside"
            outside.mkdir()
            (root / "link").symlink_to(outside, target_is_directory=True)
            with self.assertRaises(OSError):
                media.open_publish_directory(root, "link")

    def test_temporary_output_cleans_up_on_success_and_failure(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            with self.assertRaises(OSError):
                with media.temporary_output(root / "missing"):
                    pass
            with media.temporary_output(root) as (work_fd, result_fd):
                os.write(result_fd, b"complete")
                self.assertEqual(os.fstat(work_fd).st_mode & 0o777, 0o700)
            self.assertEqual(list(root.iterdir()), [])
            with self.assertRaises(RuntimeError):
                with media.temporary_output(root):
                    raise RuntimeError("synthetic failure")
            self.assertEqual(list(root.iterdir()), [])

    def test_atomic_publish_is_no_replace_and_removes_staging(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            work = root / "work"
            dest = root / "dest"
            work.mkdir()
            dest.mkdir()
            dest_fd = os.open(dest, media.DIR_FLAGS)
            try:
                with media.temporary_output(work) as (work_fd, result_fd):
                    os.write(result_fd, b"complete media")
                    media.publish_result(work_fd, result_fd, dest_fd, "Film-ACCRA.mkv")
                self.assertEqual((dest / "Film-ACCRA.mkv").read_bytes(), b"complete media")
                self.assertEqual(list(dest.iterdir()), [dest / "Film-ACCRA.mkv"])

                (dest / "existing.mkv").write_bytes(b"keep me")
                with media.temporary_output(work) as (work_fd, result_fd):
                    os.write(result_fd, b"new data")
                    with self.assertRaises(FileExistsError):
                        media.publish_result(work_fd, result_fd, dest_fd, "existing.mkv")
                self.assertEqual((dest / "existing.mkv").read_bytes(), b"keep me")
                self.assertEqual({p.name for p in dest.iterdir()}, {"Film-ACCRA.mkv", "existing.mkv"})
            finally:
                os.close(dest_fd)

    def test_copy_failure_preserves_existing_destination_and_cleans_staging(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            work = root / "work"
            dest = root / "dest"
            work.mkdir()
            dest.mkdir()
            dest_fd = os.open(dest, media.DIR_FLAGS)
            try:
                name = "Film-ACCRA.mkv"
                target = dest / name
                for existing in (False, True):
                    with self.subTest(existing=existing):
                        if existing:
                            target.write_bytes(b"keep me")
                        replacement = media.output_fingerprint(dest_fd, name)
                        with media.temporary_output(work) as (work_fd, result_fd):
                            os.write(result_fd, b"payload")
                            write = os.write

                            def write_until_full(fd, data):
                                if len(data) == 7:
                                    return write(fd, data[:3])
                                raise OSError(errno.ENOSPC, "full")

                            with patch("media.os.write", side_effect=write_until_full):
                                with self.assertRaises(OSError) as error:
                                    media.publish_result(work_fd, result_fd, dest_fd, name, replacement=replacement)
                            self.assertEqual(error.exception.errno, errno.ENOSPC)
                        self.assertEqual(list(dest.iterdir()), [target] if existing else [])
                        self.assertEqual(list(work.iterdir()), [])
                        if existing:
                            self.assertEqual(target.read_bytes(), b"keep me")
            finally:
                os.close(dest_fd)

    def test_publication_staging_handles_different_filesystems(self):
        shared = Path(tempfile.mkdtemp())
        work_root = None
        try:
            shm = Path("/dev/shm")
            if not shm.is_dir() or os.stat(shm).st_dev == os.stat(shared).st_dev:
                self.skipTest("No distinct temporary filesystem is available")
            work_root = Path(tempfile.mkdtemp(dir=shm))
            dest = shared / "destination"
            dest.mkdir()
            dest_fd = os.open(dest, media.DIR_FLAGS)
            try:
                with media.temporary_output(work_root) as (work_fd, result_fd):
                    os.write(result_fd, b"cross-device payload")
                    media.publish_result(work_fd, result_fd, dest_fd, "Film-ACCRA.mkv")
                self.assertEqual((dest / "Film-ACCRA.mkv").read_bytes(), b"cross-device payload")
                self.assertEqual(list(work_root.iterdir()), [])
                self.assertEqual({p.name for p in dest.iterdir()}, {"Film-ACCRA.mkv"})
            finally:
                os.close(dest_fd)
        finally:
            if work_root is not None:
                work_root.rmdir()
            import shutil
            shutil.rmtree(shared)

    def test_temporary_output_fails_on_unwritable_root(self):
        if os.geteuid() == 0:
            self.skipTest("root bypasses directory mode bits")
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            work = root / "work"
            work.mkdir()
            os.chmod(work, 0o500)
            try:
                with self.assertRaises(OSError):
                    with media.temporary_output(work):
                        pass
                self.assertEqual(list(work.iterdir()), [])
            finally:
                os.chmod(work, 0o700)

    def test_enospc_during_remux_fails_job_without_residue(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source_root = root / "source"
            publish_root = source_root / "movies" / "publishable"
            work_root = root / "work"
            for directory in (
                source_root / "movies" / "publishable" / "movies" / "subdir",
                work_root,
            ):
                directory.mkdir(parents=True)
            application = app.Application(
                source_root, publish_root, work_root, {"movies": "publishable/movies"},
            )
            job = {"state": "queued", "progress": 0, "output": None, "error": None}
            source_fd = os.open(source_root / "movies" / "publishable" / "movies" / "subdir", media.DIR_FLAGS)
            output_fd = os.open(publish_root / "movies" / "subdir", media.DIR_FLAGS)
            try:
                def fail_remux(path, source, destination, container, streams, duration, progress):
                    os.write(destination, b"partial")
                    raise OSError(errno.ENOSPC, "No space left on device")

                resources = ExitStack()
                try:
                    with patch("app.remux", side_effect=fail_remux):
                        application._run_job(
                            job, resources,
                            source_root / "movies" / "publishable" / "movies" / "subdir" / "Film.mkv",
                            source_fd, output_fd, "mkv", "Film-ACCRA.mkv", [], None,
                        )
                finally:
                    resources.close()
                self.assertEqual(job["state"], "failed")
                self.assertIsNone(job["output"])
                self.assertEqual(list((publish_root / "movies" / "subdir").iterdir()), [])
                self.assertEqual(list(work_root.iterdir()), [])
            finally:
                os.close(source_fd)
                os.close(output_fd)


if __name__ == "__main__":
    unittest.main()
