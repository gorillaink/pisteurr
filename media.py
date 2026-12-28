"""Media discovery, inspection and stream mapping for PISTEURR."""

import errno
import json
import logging
import math
import os
import selectors
import stat
import subprocess
import sys
import tempfile
import threading
import time
from collections import deque
from contextlib import contextmanager
from pathlib import PurePosixPath

INPUT_FORMATS = {".mkv": "matroska", ".mp4": "mov", ".mov": "mov"}
OUTPUT_FORMATS = {"mkv": "matroska", "mp4": "mp4"}
COPY_CODECS = {
    "mkv": {
        "video": {"h264", "hevc", "mpeg4", "mpeg2video", "vp8", "vp9", "av1"},
        "audio": {"aac", "ac3", "eac3", "mp3", "opus", "flac", "vorbis", "dts", "truehd"},
        "subtitle": {"subrip", "ass", "ssa", "hdmv_pgs_subtitle", "dvd_subtitle"},
    },
    "mp4": {
        "video": {"h264", "hevc", "mpeg4", "av1"},
        "audio": {"aac", "ac3", "eac3", "mp3"},
        "subtitle": {"mov_text"},
    },
}
AUDIO_MODES = {"mkv": ("aac", "ac3", "opus"), "mp4": ("aac", "ac3")}
AUDIO_ENCODERS = {"aac": "aac", "ac3": "ac3", "opus": "libopus"}
OPUS_LAYOUTS = ("mono", "stereo", "3.0", "quad", "5.0", "5.1", "6.1", "7.1")
OPUS_SIDE_LAYOUTS = {"5.0(side)", "5.1(side)"}
AUDIO_LIMITS = {
    "aac": "l’encodage AAC prend en charge au plus 16 canaux",
    "ac3": "l’encodage AC-3 est limité à 6 canaux pour préserver le nombre de canaux",
    "opus": "l’encodage Opus en MKV ne prend pas en charge cette disposition des canaux",
}
AUXILIARY_LABELS = {
    "cover": "l’image de couverture",
    "attachment": "la pièce jointe",
    "data": "le flux de données",
}
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
PROBE_TIMEOUT = 30
PROBE_MAX_BYTES = 16 * 1024 * 1024
AUDIO_EXCERPT_SECONDS = 20
LIGHT_PROBE_TIMEOUT = 15
LIGHT_PROBE_MAX_BYTES = 8 * 1024 * 1024
WHISPER_BINARY = os.environ.get("PISTEUR_WHISPER_BIN", "/usr/local/bin/pisteurr-whisper-language-probe")
WHISPER_MODEL = os.environ.get("PISTEUR_WHISPER_MODEL", "/opt/whisper/ggml-base.bin")
WHISPER_TO_ISO639_2 = {
    "en": "eng", "fr": "fra", "de": "deu", "es": "spa", "pt": "por", "it": "ita", "nl": "nld",
    "ca": "cat", "zh": "zho", "ru": "rus", "ko": "kor", "ja": "jpn", "ar": "ara", "tr": "tur", "pl": "pol",
    "sv": "swe", "id": "ind", "hi": "hin", "fi": "fin", "vi": "vie", "he": "heb", "uk": "ukr",
    "el": "ell", "ms": "msa", "cs": "ces", "ro": "ron", "da": "dan", "hu": "hun", "ta": "tam",
    "no": "nor", "th": "tha", "ur": "urd", "hr": "hrv", "bg": "bul", "lt": "lit", "la": "lat",
    "mi": "mri", "ml": "mal", "cy": "cym", "sk": "slk", "te": "tel", "fa": "fas", "lv": "lav",
    "bn": "ben", "sr": "srp", "az": "aze", "sl": "slv", "kn": "kan", "et": "est", "mk": "mkd",
    "br": "bre", "eu": "eus", "is": "isl", "hy": "hye", "ne": "nep", "mn": "mon", "bs": "bos",
    "kk": "kaz", "sq": "sqi", "sw": "swa", "gl": "glg", "mr": "mar", "pa": "pan", "si": "sin",
    "km": "khm", "sn": "sna", "yo": "yor", "so": "som", "af": "afr", "oc": "oci", "ka": "kat",
    "be": "bel", "tg": "tgk", "sd": "snd", "gu": "guj", "am": "amh", "yi": "yid", "lo": "lao",
    "uz": "uzb", "fo": "fao", "ht": "hat", "ps": "pus", "tk": "tuk", "nn": "nno", "mt": "mlt",
    "sa": "san", "lb": "ltz", "my": "mya", "bo": "bod", "tl": "tgl", "mg": "mlg", "as": "asm",
    "tt": "tat", "haw": "haw", "ln": "lin", "ha": "hau", "ba": "bak", "jw": "jav", "jv": "jav", "su": "sun",
    "yue": "yue",
}


class MediaError(Exception):
    def __init__(self, status, code, message, **details):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = details

    def as_dict(self):
        return {"code": self.code, "message": self.message, **self.details}


def source_parts(path):
    if not isinstance(path, str) or "\\" in path or "\x00" in path:
        raise MediaError(400, "invalid_path", "Choisissez un chemin relatif dans la bibliothèque.")
    parts = path.split("/")
    if any(part in {"", ".", ".."} for part in parts):
        raise MediaError(400, "invalid_path", "Choisissez un chemin relatif dans la bibliothèque.")
    if PurePosixPath(parts[-1]).suffix.lower() not in INPUT_FORMATS:
        raise MediaError(400, "invalid_path", "La source doit être un fichier MKV, MP4 ou MOV.")
    try:
        path.encode("utf-8")
    except UnicodeError:
        raise MediaError(400, "invalid_path", "Le chemin de la source est illisible.") from None
    return parts


def directory_parts(path):
    if not isinstance(path, str) or "\\" in path or "\x00" in path or path.startswith("/"):
        raise MediaError(400, "invalid_path", "Choisissez un dossier relatif dans la bibliothèque.")
    if path == "":
        return []
    parts = path.split("/")
    if any(part in {"", ".", ".."} for part in parts):
        raise MediaError(400, "invalid_path", "Choisissez un dossier relatif dans la bibliothèque.")
    try:
        path.encode("utf-8")
    except UnicodeError:
        raise MediaError(400, "invalid_path", "Le chemin du dossier est illisible.") from None
    return parts


def open_publish_directory(publish_root, relative_parent):
    """Open a configured publication directory without following symlinks."""
    parts = directory_parts(relative_parent)
    root_fd = os.open(publish_root, DIR_FLAGS)
    current_fd = root_fd
    try:
        for part in parts:
            next_fd = os.open(part, DIR_FLAGS, dir_fd=current_fd)
            if current_fd != root_fd:
                os.close(current_fd)
            current_fd = next_fd
        if current_fd == root_fd:
            return os.dup(root_fd)
        result_fd = current_fd
        current_fd = -1
        return result_fd
    finally:
        if current_fd not in (-1, root_fd):
            os.close(current_fd)
        os.close(root_fd)


@contextmanager
def temporary_output(temp_root):
    """Create and clean an isolated FFmpeg output under the configured work root."""
    root_fd = os.open(temp_root, DIR_FLAGS)
    directory_name = f".pisteurr-{os.urandom(16).hex()}"
    directory_fd = None
    result_fd = None
    created = False
    try:
        os.mkdir(directory_name, 0o700, dir_fd=root_fd)
        created = True
        directory_fd = os.open(directory_name, DIR_FLAGS, dir_fd=root_fd)
        result_fd = os.open(
            "result", os.O_RDWR | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
            0o600, dir_fd=directory_fd,
        )
        yield directory_fd, result_fd
    finally:
        if result_fd is not None:
            os.close(result_fd)
            try:
                os.unlink("result", dir_fd=directory_fd)
            except FileNotFoundError:
                pass
        if directory_fd is not None:
            os.close(directory_fd)
        if created:
            try:
                os.rmdir(directory_name, dir_fd=root_fd)
            except FileNotFoundError:
                pass
        os.close(root_fd)


def output_fingerprint(directory_fd, name):
    try:
        info = os.stat(name, dir_fd=directory_fd, follow_symlinks=False)
    except FileNotFoundError:
        return None
    return (info.st_dev, info.st_ino, info.st_mode, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def publish_result(work_fd, result_fd, destination_fd, name, *, replacement=None):
    """Stage a complete copy before linking it or replacing the confirmed file."""
    del work_fd  # The result descriptor is sufficient; it may be on another filesystem.
    staging_name = f".pisteurr-staging-{os.urandom(16).hex()}"
    staging_fd = os.open(
        staging_name,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW,
        0o600,
        dir_fd=destination_fd,
    )
    try:
        os.lseek(result_fd, 0, os.SEEK_SET)
        while True:
            try:
                chunk = os.read(result_fd, 1024 * 1024)
            except InterruptedError:
                continue
            if not chunk:
                break
            view = memoryview(chunk)
            while view:
                try:
                    written = os.write(staging_fd, view)
                except InterruptedError:
                    continue
                if written <= 0:
                    raise OSError(errno.EIO, "short write while publishing output")
                view = view[written:]
        os.fchmod(staging_fd, 0o640)
        os.fsync(staging_fd)
        if replacement is None:
            os.link(
                staging_name, name,
                src_dir_fd=destination_fd,
                dst_dir_fd=destination_fd,
                follow_symlinks=False,
            )
        else:
            os.fsync(destination_fd)
            if output_fingerprint(destination_fd, name) != replacement:
                raise MediaError(409, "output_changed", "Le fichier de destination a changé. Relancez la demande.")
            os.replace(staging_name, name, src_dir_fd=destination_fd, dst_dir_fd=destination_fd)
        try:
            os.fsync(destination_fd)
        except OSError:
            # The complete copy is already visible under the final name.
            logging.getLogger(__name__).exception("Could not sync the published directory")
    finally:
        os.close(staging_fd)
        try:
            os.unlink(staging_name, dir_fd=destination_fd)
        except FileNotFoundError:
            pass


def list_directory(root, path=""):
    parts = directory_parts(path)
    root_fd = None
    directory_fd = None
    try:
        root_fd = os.open(root, DIR_FLAGS)
        directory_fd = root_fd
        for part in parts:
            try:
                child_fd = os.open(part, DIR_FLAGS, dir_fd=directory_fd)
            except OSError as error:
                if error.errno in {errno.ENOENT, errno.ENOTDIR, errno.ELOOP}:
                    raise MediaError(404, "directory_not_found", f"Le dossier « {path} » n’est plus disponible.") from None
                raise
            if directory_fd != root_fd:
                os.close(directory_fd)
            directory_fd = child_fd

        directories = []
        files = []
        try:
            names = os.listdir(directory_fd)
        except OSError:
            raise MediaError(403, "directory_unreadable", f"Impossible de lire le dossier « {path or 'racine'} ». Vérifiez les droits.") from None
        for name in names:
            if name in {".", ".."}:
                continue
            try:
                directory_parts(name)
            except MediaError:
                continue
            try:
                info = os.stat(name, dir_fd=directory_fd, follow_symlinks=False)
            except OSError:
                continue
            if stat.S_ISDIR(info.st_mode):
                directories.append(name)
            elif stat.S_ISREG(info.st_mode) and PurePosixPath(name).suffix.lower() in INPUT_FORMATS:
                files.append(name)
        key = str.casefold
        return {
            "path": path,
            "directories": sorted(directories, key=key),
            "files": sorted(files, key=key),
        }
    except MediaError:
        raise
    except OSError as error:
        if error.errno in {errno.ENOENT, errno.ENOTDIR, errno.ELOOP} and parts:
            raise MediaError(404, "directory_not_found", f"Le dossier « {path} » n’est plus disponible.") from None
        if error.errno in {errno.EACCES, errno.EPERM} and parts:
            raise MediaError(403, "directory_unreadable", f"Impossible de lire le dossier « {path} ». Vérifiez les droits.") from None
        raise MediaError(
            503, "source_unavailable", "Le dossier source est inaccessible. Vérifiez le montage."
        ) from None
    finally:
        if directory_fd is not None and directory_fd != root_fd:
            os.close(directory_fd)
        if root_fd is not None:
            os.close(root_fd)


@contextmanager
def open_source(root, path):
    parts = source_parts(path)
    directory = None
    fd = None
    try:
        try:
            directory = os.open(root, DIR_FLAGS)
        except OSError:
            raise MediaError(
                503, "source_unavailable", f"Le dossier source de « {path} » est inaccessible."
            ) from None
        try:
            for part in parts[:-1]:
                child = os.open(part, DIR_FLAGS, dir_fd=directory)
                os.close(directory)
                directory = child
            # Inspect the inode without opening special files, such as FIFOs or devices.
            fd = os.open(parts[-1], os.O_PATH | os.O_NOFOLLOW, dir_fd=directory)
            if not stat.S_ISREG(os.fstat(fd).st_mode):
                raise MediaError(404, "source_not_found", f"Source introuvable : « {path} ».")
        except OSError as error:
            if error.errno in {errno.ENOENT, errno.ENOTDIR, errno.ELOOP}:
                raise MediaError(404, "source_not_found", f"Source introuvable : « {path} ».") from None
            raise MediaError(422, "source_unreadable", f"Source inaccessible : « {path} ».") from None
        yield fd
    finally:
        if fd is not None:
            os.close(fd)
        if directory is not None:
            os.close(directory)


def input_options(path, fd):
    input_format = INPUT_FORMATS[PurePosixPath(path).suffix.lower()]
    options = ["-protocol_whitelist", "file", "-f", input_format]
    if input_format == "mov":
        options.extend(["-enable_drefs", "0", "-use_absolute_path", "0"])
    return options + ["-i", f"/proc/self/fd/{fd}"]


def read_probe(path, fd):
    command = [
        "ffprobe", "-v", "error", *input_options(path, fd),
        "-show_format", "-show_streams", "-show_chapters", "-of", "json",
    ]
    content = bytearray()
    deadline = time.monotonic() + PROBE_TIMEOUT
    try:
        with subprocess.Popen(
            command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, pass_fds=(fd,),
        ) as process:
            try:
                with selectors.DefaultSelector() as selector:
                    stdout = process.stdout
                    assert stdout is not None
                    selector.register(stdout, selectors.EVENT_READ)
                    while True:
                        remaining = deadline - time.monotonic()
                        if remaining <= 0 or not selector.select(remaining):
                            raise TimeoutError
                        chunk = os.read(stdout.fileno(), 64 * 1024)
                        if not chunk:
                            break
                        content.extend(chunk)
                        if len(content) > PROBE_MAX_BYTES:
                            raise ValueError
                if process.wait(timeout=max(0, deadline - time.monotonic())) != 0:
                    raise ValueError
            finally:
                if process.poll() is None:
                    process.kill()
        return json.loads(content)
    except (TimeoutError, subprocess.TimeoutExpired):
        raise MediaError(
            422, "probe_timeout", f"L’inspection de « {path} » a dépassé le temps disponible."
        ) from None
    except (ValueError, UnicodeError):
        raise MediaError(
            422, "source_unreadable", f"Impossible de lire les pistes de « {path} »."
        ) from None
    except OSError:
        raise MediaError(503, "probe_unavailable", "Impossible de démarrer ffprobe.") from None


def numeric_seconds(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def stream_choices(kind, codec, unavailable_modes):
    choices = {}
    for container, profile in COPY_CODECS.items():
        modes = ["copy"] if codec in profile.get(kind, ()) else []
        if kind == "audio" and codec != "unknown":
            modes.extend(mode for mode in AUDIO_MODES[container] if mode not in unavailable_modes)
        choices[container] = modes
    return choices


def audio_limits(entry):
    channels = entry.get("channels") or 0
    layout = entry.get("channel_layout")
    unavailable = []
    if channels > 16:
        unavailable.append("aac")
    if channels > 6:
        unavailable.append("ac3")
    if layout not in OPUS_LAYOUTS and layout not in OPUS_SIDE_LAYOUTS and channels not in {1, 2}:
        unavailable.append("opus")
    return unavailable


def probe(path, fd):
    data = read_probe(path, fd)
    streams = []
    warnings = []
    video_track = None
    for entry in data.get("streams", []):
        kind = entry.get("codec_type", "unknown")
        disposition = entry.get("disposition", {})
        if disposition.get("attached_pic"):
            kind = "cover"
        if kind == "video" and video_track is None:
            video_track = entry
        index = entry["index"]
        codec = entry.get("codec_name", "unknown")
        tags = entry.get("tags", {})
        language = (tags.get("language") or "").strip()
        if kind not in {"video", "audio", "subtitle"}:
            label = AUXILIARY_LABELS.get(kind, "le flux auxiliaire")
            warnings.append(f"Le flux n° {index} ({codec}) correspond à {label} et sera écarté.")
        unavailable_modes = audio_limits(entry) if kind == "audio" and codec != "unknown" else []
        for mode in unavailable_modes:
            warnings.append(f"Piste audio n° {index} : {AUDIO_LIMITS[mode]}.")
        streams.append({
            "index": index,
            "type": kind,
            "codec": codec,
            "language": None if language.lower() in {"", "und", "unknown"} else language,
            "title": tags.get("title"),
            "disposition": disposition,
            "choices": stream_choices(kind, codec, unavailable_modes),
        })
    chapters = [
        {
            "id": chapter["id"],
            "start": numeric_seconds(chapter.get("start_time")),
            "end": numeric_seconds(chapter.get("end_time")),
            "title": chapter.get("tags", {}).get("title"),
        }
        for chapter in data.get("chapters", [])
    ]
    duration = numeric_seconds(data.get("format", {}).get("duration"))
    if video_track is None:
        warnings.append("Ce fichier ne contient aucune piste vidéo à conserver.")
    resolution = None
    video_codec = None
    dynamic_range = None
    if video_track is not None:
        def dimension(key):
            value = video_track.get(key)
            return value if isinstance(value, int) and value > 0 else None

        video_codec = video_track.get("codec_name")
        if not isinstance(video_codec, str) or not video_codec or video_codec == "unknown":
            video_codec = None
        resolution = resolution_label(dimension("width"), dimension("height"))
        dynamic_range = dynamic_range_label(video_track)
    return {
        "path": path,
        "duration": duration if duration and duration > 0 else None,
        "streams": streams,
        "chapters": chapters,
        "warnings": warnings,
        "resolution": resolution,
        "codec": video_codec,
        "dynamic_range": dynamic_range,
    }


def resolution_label(width, height):
    """Classify a video track the way a media library displays it."""
    if width is None and height is None:
        return None
    if height is not None:
        if height >= 2160:
            return "4K"
        return f"{height}p"
    if width >= 3840:
        return "4K"
    return f"{width}p"


def dynamic_range_label(stream, frames=()):
    """Detect Dolby Vision, HDR10+, HDR10, HLG or SDR from the first video track."""
    side_data_types = {
        entry["side_data_type"].casefold()
        for item in (stream, *frames)
        for entry in item.get("side_data_list", [])
        if isinstance(entry.get("side_data_type"), str)
    }
    if stream.get("codec_name") == "dvhe" or side_data_types & {
        "dovi configuration record", "dolby vision metadata", "dolby vision rpu data",
    }:
        return "Dolby Vision"
    if "hdr dynamic metadata smpte2094-40 (hdr10+)" in side_data_types:
        return "HDR10+"
    if stream.get("color_transfer") == "arib-std-b67":
        return "HLG"
    if (
        stream.get("color_transfer") == "smpte2084"
        or stream.get("color_primaries") == "bt2020"
        or "mastering display metadata" in side_data_types
    ):
        return "HDR10"
    if stream.get("color_transfer") or stream.get("color_primaries"):
        # Color metadata is present but not one of the recognized HDR signatures.
        return "SDR"
    return None


def light_probe(path, fd):
    """Extract display metadata from the first video track with a bounded ffprobe call.

    Returns {"resolution", "codec", "dynamic_range"}; values stay None when the
    first video track does not state them, except dynamic_range which defaults to
    "SDR" for any video track without an HDR signature. Never raises: a failure
    is reported as unknown metadata so the caller can retry later.
    """
    command = [
        "ffprobe", "-v", "error", "-threads", "1", *input_options(path, fd),
        # HDR10+ is typically carried on frames. Sample the opening packets.
        "-select_streams", "v:0", "-read_intervals", "%+#32",
        "-show_entries", "stream=codec_name,width,height,color_transfer,color_primaries:"
        "stream_side_data_list:frame_side_data_list",
        "-of", "json",
    ]
    content = bytearray()
    deadline = time.monotonic() + LIGHT_PROBE_TIMEOUT
    try:
        with subprocess.Popen(
            command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, pass_fds=(fd,),
        ) as process:
            try:
                with selectors.DefaultSelector() as selector:
                    selector.register(process.stdout, selectors.EVENT_READ)
                    while True:
                        remaining = deadline - time.monotonic()
                        if remaining <= 0 or not selector.select(remaining):
                            raise TimeoutError
                        chunk = os.read(process.stdout.fileno(), 16 * 1024)
                        if not chunk:
                            break
                        content.extend(chunk)
                        if len(content) > LIGHT_PROBE_MAX_BYTES:
                            raise ValueError
                if process.wait(timeout=max(0, deadline - time.monotonic())) != 0:
                    raise ValueError
            finally:
                if process.poll() is None:
                    process.kill()
        data = json.loads(content)
        streams = data.get("streams") or []
    except (OSError, TimeoutError, ValueError, UnicodeError):
        # A failed or truncated probe simply means the metadata is unknown.
        return {"resolution": None, "codec": None, "dynamic_range": None}
    if not streams or not isinstance(streams[0], dict):
        return {"resolution": None, "codec": None, "dynamic_range": None}
    stream = streams[0]

    def dimension(key):
        value = stream.get(key)
        return value if isinstance(value, int) and value > 0 else None

    codec = stream.get("codec_name")
    if not isinstance(codec, str) or not codec or codec == "unknown":
        codec = None
    return {
        "resolution": resolution_label(dimension("width"), dimension("height")),
        "codec": codec,
        # A video track without HDR signatures is standard dynamic range by default.
        "dynamic_range": dynamic_range_label(stream, data.get("frames") or []) or "SDR",
    }


def remux(path, source_fd, temporary_fd, container, streams, duration, on_progress):
    command = [
        "ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-nostats", "-y",
        "-xerror", "-abort_on", "empty_output",
        "-progress", "pipe:1", *input_options(path, source_fd), "-map_chapters", "0",
        "-c", "copy",
    ]
    audio_number = 0
    for stream, mode, language in streams:
        command.extend(["-map", f"0:{stream['index']}"])
        if stream["type"] == "audio":
            if mode != "copy":
                command.extend([f"-c:a:{audio_number}", AUDIO_ENCODERS[mode]])
                original_title = stream.get("title") or f"Audio {stream['index'] + 1}"
                command.extend([
                    f"-metadata:s:a:{audio_number}",
                    f"title={original_title} · PISTEURR {mode.upper()}",
                ])
            if language:
                command.extend([f"-metadata:s:a:{audio_number}", f"language={language}"])
            if mode == "opus":
                # Normalize side-surround variants to the corresponding Opus channel order.
                layouts = "|".join(OPUS_LAYOUTS)
                command.extend([f"-filter:a:{audio_number}", f"aformat=channel_layouts={layouts}"])
            audio_number += 1
    command.extend(["-f", OUTPUT_FORMATS[container], f"/proc/self/fd/{temporary_fd}"])

    errors = deque(maxlen=4)

    def collect_errors(pipe):
        while chunk := pipe.read(1024):
            errors.append(chunk)

    try:
        process = subprocess.Popen(
            command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            pass_fds=(source_fd, temporary_fd),
        )
    except OSError:
        raise MediaError(503, "ffmpeg_unavailable", "Impossible de démarrer FFmpeg.") from None

    with process:
        stderr_reader = threading.Thread(target=collect_errors, args=(process.stderr,))
        stderr_reader.start()
        try:
            stdout = process.stdout
            assert stdout is not None
            for line in stdout:
                if duration and line.startswith(b"out_time_us="):
                    try:
                        seconds = int(line.partition(b"=")[2]) / 1_000_000
                    except ValueError:
                        continue
                    on_progress(min(99, max(0, int(100 * (seconds / duration)))))
            result = process.wait()
        finally:
            if process.poll() is None:
                process.kill()
            stderr_reader.join()

    if result != 0:
        details = b"".join(errors).decode("utf-8", errors="replace").strip()
        message = "FFmpeg n’a pas pu créer la sortie."
        if details:
            message += f" {details[-1500:]}"
        raise MediaError(422, "remux_failed", message)


def audio_excerpt(path, source_fd, stream_index, duration, output="mp3"):
    """Decode one bounded middle excerpt for local playback or language suggestion."""
    if output not in {"mp3", "wav"}:
        raise ValueError("unsupported excerpt format")
    offset = max(0.0, min((duration or 0) * 0.35, max(0.0, (duration or 0) - AUDIO_EXCERPT_SECONDS)))
    codec = ["-ac", "1", "-ar", "16000"]
    if output == "mp3":
        codec += ["-c:a", "libmp3lame", "-b:a", "48k", "-f", "mp3"]
    else:
        codec += ["-c:a", "pcm_s16le", "-f", "wav"]
    command = [
        "ffmpeg", "-hide_banner", "-nostdin", "-v", "error", "-xerror",
        *input_options(path, source_fd), "-ss", f"{offset:.3f}", "-t", str(AUDIO_EXCERPT_SECONDS),
        "-map", f"0:{stream_index}", "-vn", *codec, "pipe:1",
    ]
    try:
        result = subprocess.run(
            command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, pass_fds=(source_fd,), timeout=35, check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        raise MediaError(422, "audio_excerpt_failed", "Impossible de préparer cet extrait audio.") from None
    if result.returncode or not result.stdout:
        raise MediaError(422, "audio_excerpt_failed", "Cet extrait audio ne peut pas être lu.")
    max_bytes = 2 * 1024 * 1024
    if len(result.stdout) > max_bytes:
        raise MediaError(422, "audio_excerpt_too_large", "L’extrait audio dépasse la limite autorisée.")
    return result.stdout


def detect_audio_language(wav_bytes):
    """Suggest a spoken language and its raw model probability; never treat it as truth."""
    if not os.path.isfile(WHISPER_BINARY) or not os.path.isfile(WHISPER_MODEL):
        raise MediaError(503, "language_detector_unavailable", "La détection locale de langue n’est pas installée.")
    with tempfile.TemporaryDirectory(prefix="pisteurr-language-", dir="/tmp") as work:
        wav_path = os.path.join(work, "excerpt.wav")
        with open(wav_path, "xb") as audio_file:
            audio_file.write(wav_bytes)
        try:
            result = subprocess.run(
                [WHISPER_BINARY, WHISPER_MODEL, wav_path],
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                stderr=subprocess.PIPE, timeout=90, check=False,
            )
            if result.returncode != 0:
                diagnostic = result.stderr.decode("utf-8", errors="replace").strip()[:240]
                if diagnostic:
                    print(f"PISTEURR language detector failed: {diagnostic}", file=sys.stderr, flush=True)
                raise MediaError(422, "language_detection_failed", "L’extrait n’a pas pu être analysé.")
            data = json.loads(result.stdout)
        except (OSError, subprocess.TimeoutExpired, ValueError, UnicodeError):
            raise MediaError(422, "language_detection_failed", "L’analyse locale de l’extrait a échoué.") from None

    if not isinstance(data, dict):
        raise MediaError(422, "language_uncertain", "Aucune parole suffisamment claire pour proposer une langue. Écoutez l’extrait et choisissez vous-même.")
    language = data.get("language")
    transcript = data.get("transcript", "").strip()
    probability = data.get("probability")
    # Whisper can hallucinate on music/silence. Require a minimally useful speech transcript.
    words = [word for word in transcript.split() if any(char.isalpha() for char in word)]
    if (not isinstance(language, str) or not language or len(words) < 4
            or isinstance(probability, bool) or not isinstance(probability, (int, float))
            or not math.isfinite(probability) or not 0.0 <= probability <= 1.0):
        raise MediaError(422, "language_uncertain", "Aucune parole suffisamment claire pour proposer une langue. Écoutez l’extrait et choisissez vous-même.")
    language_code = WHISPER_TO_ISO639_2.get(language)
    if language_code is None:
        raise MediaError(422, "language_uncertain", "La langue de l’extrait n’a pas pu être identifiée avec assez de fiabilité.")
    return {
        "language": language_code,
        "transcript": transcript[:240],
        "confidence": float(probability),
        "needsConfirmation": True,
    }
