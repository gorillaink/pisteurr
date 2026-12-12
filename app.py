"""Local HTTP application and single-worker job lifecycle."""

import errno
import json
import os
import re
import threading
import uuid
from contextlib import ExitStack, contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import parse_qs, urlsplit

from media import (
    DIR_FLAGS, OUTPUT_FORMATS, MediaError, audio_excerpt, detect_audio_language,
    list_directory, open_source, probe, remux, source_parts,
)

WEB_ROOT = Path(__file__).resolve().parent / "web"
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/i18n.js": ("i18n.js", "text/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
}
MAX_BODY = 128 * 1024
LOCAL_HOST = re.compile(r"(localhost|127\.0\.0\.1|\[::1\])(?::([0-9]{1,5}))?", re.IGNORECASE)
JOB_ROUTE = re.compile(r"/api/jobs/([a-f0-9]{32})")


def validate_request(payload):
    if not isinstance(payload, dict):
        raise MediaError(400, "invalid_request", "Le corps doit être un objet JSON.")
    path = payload.get("path")
    source_parts(path)
    container = payload.get("container")
    output = payload.get("output")
    audio = payload.get("audio")
    subtitles = payload.get("subtitles")
    if not isinstance(container, str) or container not in OUTPUT_FORMATS:
        raise MediaError(400, "invalid_container", "Choisissez le format MKV ou MP4.")
    if (
        not isinstance(output, str)
        or output != output.strip()
        or any(ord(char) < 32 or char in "/\\" for char in output)
        or PurePosixPath(output).suffix.lower() != f".{container}"
    ):
        raise MediaError(400, "invalid_output", f"Indiquez un nom de fichier simple avec l’extension .{container}.")
    try:
        if len(output.encode("utf-8")) > 255:
            raise ValueError
    except (ValueError, UnicodeError):
        raise MediaError(400, "invalid_output", "Indiquez un nom de sortie plus court et lisible.") from None
    if not isinstance(audio, list) or not isinstance(subtitles, list):
        raise MediaError(400, "invalid_selection", "Indiquez les listes de pistes audio et de sous-titres.")

    selections = []
    seen = set()
    for entry in audio:
        if (
            not isinstance(entry, dict)
            or type(entry.get("index")) is not int
            or entry["index"] < 0
            or not isinstance(entry.get("mode"), str)
            or entry.get("language") is not None
            and (not isinstance(entry.get("language"), str) or not re.fullmatch(r"[a-z]{3}", entry["language"]))
        ):
            raise MediaError(400, "invalid_selection", "Chaque piste audio doit avoir un index et un mode.")
        index = entry["index"]
        mode = entry["mode"]
        if (index, "audio", mode) in seen:
            raise MediaError(400, "invalid_selection", f"La piste audio n° {index} en mode {mode} est sélectionnée plusieurs fois.")
        seen.add((index, "audio", mode))
        selections.append((index, "audio", mode, entry.get("language")))
    for index in subtitles:
        if type(index) is not int or index < 0:
            raise MediaError(400, "invalid_selection", "Chaque sous-titre doit avoir un index entier.")
        if any(selected_index == index for selected_index, _, _, _ in selections):
            raise MediaError(400, "invalid_selection", f"La piste n° {index} est sélectionnée plusieurs fois.")
        selections.append((index, "subtitle", "copy", None))
    return path, container, output, selections


def validate_streams(media, container, selections):
    streams = media["streams"]
    by_index = {stream["index"]: stream for stream in streams}
    requested = {}
    for index, kind, mode, language in selections:
        requested.setdefault(index, []).append((kind, mode, language))
        if index not in by_index or by_index[index]["type"] != kind:
            label = "audio" if kind == "audio" else "de sous-titres"
            raise MediaError(422, "invalid_stream", f"La piste n° {index} n’est pas une piste {label} de cette source.")
    if not any(stream["type"] == "video" for stream in streams):
        raise MediaError(422, "video_required", f"« {media['path']} » ne contient aucune piste vidéo à conserver.")

    mapped = []
    for stream in streams:
        index = stream["index"]
        kind = stream["type"]
        if kind == "video":
            mode = "copy"
        elif index not in requested:
            continue
        modes = [("video", "copy", None)] if kind == "video" else requested[index]
        for selected_kind, mode, language in modes:
            choices = stream["choices"][container]
            if mode not in choices:
                alternatives = []
                if choices:
                    alternatives.append("modes disponibles : " + ", ".join(choices))
                other = "mkv" if container == "mp4" else "mp4"
                if stream["choices"][other]:
                    alternatives.append(f"choisir {other.upper()}")
                if kind != "video":
                    alternatives.append("désélectionner la piste")
                label = {"video": "vidéo", "audio": "audio", "subtitle": "de sous-titres"}[kind]
                message = (
                    f"La piste {label} n° {index} ({stream['codec']}) "
                    f"est incompatible avec {container.upper()} en mode {mode}."
                )
                if alternatives:
                    message += " Options : " + " ou ".join(alternatives) + "."
                raise MediaError(422, "incompatible_stream", message)
            mapped.append((stream, mode, language))
    return mapped


def collision(name):
    return MediaError(409, "output_exists", f"« {name} » existe déjà. Choisissez un autre nom.")


def output_error(error):
    reasons = {
        errno.ENOSPC: "Le volume de sortie est plein.",
        errno.EDQUOT: "Le quota du volume de sortie est atteint.",
        errno.EACCES: "Le dossier de sortie est inaccessible en écriture.",
        errno.EROFS: "Le volume de sortie est en lecture seule.",
        errno.ENOENT: "Le dossier de sortie est introuvable.",
        errno.EOPNOTSUPP: "Le volume de sortie refuse les liens physiques.",
        errno.EPERM: "Le volume de sortie refuse l’écriture ou les liens physiques.",
        errno.EXDEV: "Le volume de sortie refuse le lien physique entre ces emplacements.",
    }
    message = reasons.get(error.errno, "Impossible d’écrire dans le dossier de sortie.")
    return MediaError(422, "output_unavailable", message)


@contextmanager
def temporary_output(output_fd):
    directory_name = f".pisteurr-{uuid.uuid4().hex}"
    os.mkdir(directory_name, 0o700, dir_fd=output_fd)
    try:
        directory_fd = os.open(directory_name, DIR_FLAGS, dir_fd=output_fd)
        try:
            fd = os.open(
                "result", os.O_RDWR | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600,
                dir_fd=directory_fd,
            )
            try:
                yield directory_fd, fd
            finally:
                os.close(fd)
                os.unlink("result", dir_fd=directory_fd)
        finally:
            os.close(directory_fd)
    finally:
        os.rmdir(directory_name, dir_fd=output_fd)


class Application:
    def __init__(self, source_root, output_root):
        self.source_root = source_root
        self.output_root = output_root
        self._lock = threading.Lock()
        self._jobs = {}
        self._active = False

    def files(self, path=""):
        return list_directory(self.source_root, path)

    def inspect(self, path):
        with open_source(self.source_root, path) as fd:
            return probe(path, fd)

    def inspect_audio(self, path, index, detect=False):
        with self._lock:
            if self._active:
                raise MediaError(409, "job_busy", "Un traitement est en cours. Réessayez ensuite.")
            self._active = True
        try:
            with open_source(self.source_root, path) as fd:
                media = probe(path, fd)
                stream = next(
                    (item for item in media["streams"] if item["index"] == index and item["type"] == "audio"),
                    None,
                )
                if stream is None:
                    raise MediaError(404, "audio_stream_not_found", "Cette piste audio n’est plus disponible.")
                excerpt = audio_excerpt(path, fd, index, media["duration"], "wav" if detect else "mp3")
                return detect_audio_language(excerpt) if detect else excerpt
        finally:
            with self._lock:
                self._active = False

    def start_job(self, payload):
        path, container, name, selections = validate_request(payload)
        with self._lock:
            if self._active:
                raise MediaError(409, "job_busy", "Un traitement est déjà en cours. Attendez sa fin puis relancez.")
            self._active = True

        resources = ExitStack()
        job_id = uuid.uuid4().hex
        try:
            source_fd = resources.enter_context(open_source(self.source_root, path))
            media = probe(path, source_fd)
            streams = validate_streams(media, container, selections)
            try:
                output_fd = os.open(self.output_root, DIR_FLAGS)
                resources.callback(os.close, output_fd)
                try:
                    os.stat(name, dir_fd=output_fd, follow_symlinks=False)
                except FileNotFoundError:
                    pass
                else:
                    raise collision(name)
            except OSError as error:
                raise output_error(error) from None

            job = {
                "id": job_id,
                "state": "queued",
                "progress": 0 if media["duration"] else None,
                "output": None,
                "error": None,
            }
            initial = job.copy()
            with self._lock:
                self._jobs[job_id] = job
            worker = threading.Thread(
                target=self._run_job,
                args=(job, resources, path, source_fd, output_fd, container, name, streams, media["duration"]),
                daemon=True,
            )
            worker.start()
        except BaseException:
            try:
                resources.close()
            finally:
                with self._lock:
                    self._jobs.pop(job_id, None)
                    self._active = False
            raise
        return initial

    def get_job(self, job_id):
        with self._lock:
            if job_id not in self._jobs:
                raise MediaError(404, "job_not_found", "Traitement introuvable. Il a pu être perdu après un redémarrage.")
            return self._jobs[job_id].copy()

    def _run_job(self, job, resources, path, source_fd, output_fd, container, name, streams, duration):
        def progress(value):
            with self._lock:
                job["progress"] = max(job["progress"], value)

        error = None
        published = False
        with self._lock:
            job["state"] = "running"
        try:
            with resources, temporary_output(output_fd) as (directory_fd, fd):
                remux(path, source_fd, fd, container, streams, duration, progress)
                # The staging directory remains private while the output gains group read access.
                os.fchmod(fd, 0o640)
                os.fsync(fd)
                try:
                    os.link("result", name, src_dir_fd=directory_fd, dst_dir_fd=output_fd, follow_symlinks=False)
                except FileExistsError:
                    raise collision(name) from None
                published = True
        except MediaError as failure:
            error = failure
        except OSError as failure:
            error = output_error(failure)
        except Exception:
            error = MediaError(500, "job_failed", "Une erreur inattendue a interrompu le traitement.")
        finally:
            with self._lock:
                if published:
                    job.update(state="succeeded", progress=100 if duration else None, output=name)
                else:
                    job.update(state="failed", error=error.as_dict() if error else {
                        "code": "job_failed",
                        "message": "Une erreur inattendue a interrompu le traitement.",
                    })
                self._active = False


def local_host(value):
    match = LOCAL_HOST.fullmatch(value)
    if not match:
        return None
    name, port = match.groups()
    port = int(port) if port else 80
    return (name.lower(), port) if 0 < port <= 65535 else None


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(120)
        super().setup()

    def log_message(self, _format, *_args):
        # Paths include library file names and do not belong in service logs.
        pass

    def send_content(self, status, content, mime):
        try:
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'",
            )
            self.end_headers()
            self.wfile.write(content)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            pass

    def send_json(self, status, data):
        self.send_content(status, json.dumps(data).encode(), "application/json; charset=utf-8")

    def check_request_url(self):
        headers = self.headers.get_all("Host", [])
        host = local_host(headers[0]) if len(headers) == 1 else None
        if host is None:
            raise MediaError(403, "host_forbidden", "Utilisez l’adresse locale du tunnel pour accéder à PISTEURR.")
        try:
            url = urlsplit(self.path)
        except ValueError:
            raise MediaError(400, "invalid_request", "L’adresse demandée est invalide.") from None
        if url.scheme or url.netloc or url.fragment:
            raise MediaError(400, "invalid_request", "L’adresse demandée est invalide.")
        return host, url

    def check_origin(self, host):
        origins = self.headers.get_all("Origin", [])
        if not origins:
            return
        if len(origins) == 1 and origins[0].startswith("http://") and local_host(origins[0][7:]) == host:
            return
        raise MediaError(403, "origin_forbidden", "La requête doit provenir de PISTEURR dans le tunnel local.")

    def json_body(self):
        content_types = self.headers.get_all("Content-Type", [])
        if len(content_types) != 1 or self.headers.get_content_type() != "application/json":
            raise MediaError(415, "json_required", "Envoyez la demande au format application/json.")
        lengths = self.headers.get_all("Content-Length", [])
        if self.headers.get_all("Transfer-Encoding") or len(lengths) != 1:
            raise MediaError(400, "invalid_request", "La taille de la demande doit être indiquée.")
        length = lengths[0]
        if not re.fullmatch(r"[0-9]{1,12}", length):
            raise MediaError(400, "invalid_request", "La taille de la demande est invalide.")
        if int(length) > MAX_BODY:
            raise MediaError(413, "request_too_large", "La demande est trop volumineuse.")
        try:
            body = self.rfile.read(int(length))
            return json.loads(body.decode("utf-8"))
        except (ValueError, UnicodeError, TimeoutError, RecursionError):
            raise MediaError(400, "invalid_json", "Le corps JSON de la demande est invalide.") from None

    def do_GET(self):
        try:
            host, url = self.check_request_url()
            app = self.server.application
            if url.path == "/healthz":
                self.send_json(200, {"status": "ok"})
            elif url.path == "/api/files":
                try:
                    params = parse_qs(
                        url.query, keep_blank_values=True, strict_parsing=True,
                        errors="strict", max_num_fields=10,
                    )
                except (ValueError, UnicodeError):
                    raise MediaError(400, "invalid_path", "Le chemin du dossier est invalide.") from None
                if set(params) - {"path"} or len(params.get("path", [])) > 1:
                    raise MediaError(400, "invalid_path", "Indiquez un seul dossier relatif.")
                self.send_json(200, app.files(params.get("path", [""])[0]))
            elif url.path == "/api/probe":
                try:
                    params = parse_qs(
                        url.query, keep_blank_values=True, strict_parsing=True,
                        errors="strict", max_num_fields=10,
                    )
                except (ValueError, UnicodeError):
                    params = {}
                if set(params) != {"path"} or len(params["path"]) != 1:
                    raise MediaError(400, "invalid_path", "Indiquez le chemin de la source.")
                self.send_json(200, app.inspect(params["path"][0]))
            elif url.path in {"/api/audio-preview", "/api/audio-language"}:
                self.check_origin(host)
                try:
                    params = parse_qs(
                        url.query, keep_blank_values=True, strict_parsing=True,
                        errors="strict", max_num_fields=10,
                    )
                except (ValueError, UnicodeError):
                    raise MediaError(400, "invalid_request", "La source audio est invalide.") from None
                if set(params) != {"path", "index"} or len(params["path"]) != 1 or len(params["index"]) != 1:
                    raise MediaError(400, "invalid_request", "Indiquez le fichier et l’index de piste audio.")
                if not re.fullmatch(r"0|[1-9][0-9]{0,8}", params["index"][0]):
                    raise MediaError(400, "invalid_stream", "L’index de piste audio est invalide.")
                result = app.inspect_audio(params["path"][0], int(params["index"][0]), url.path == "/api/audio-language")
                if url.path == "/api/audio-language":
                    self.send_json(200, result)
                else:
                    self.send_content(200, result, "audio/mpeg")
            elif match := JOB_ROUTE.fullmatch(url.path):
                self.send_json(200, app.get_job(match.group(1)))
            elif url.path in ASSETS:
                name, mime = ASSETS[url.path]
                try:
                    content = (WEB_ROOT / name).read_bytes()
                except OSError:
                    raise MediaError(404, "asset_not_found", "Ressource de l’interface introuvable.") from None
                self.send_content(200, content, mime)
            else:
                raise MediaError(404, "not_found", "Page introuvable.")
        except MediaError as error:
            self.send_json(error.status, error.as_dict())

    def do_POST(self):
        try:
            host, url = self.check_request_url()
            if url.path != "/api/jobs" or url.query:
                raise MediaError(404, "not_found", "Page introuvable.")
            self.check_origin(host)
            self.send_json(202, self.server.application.start_job(self.json_body()))
        except MediaError as error:
            self.send_json(error.status, error.as_dict())


def main():
    source = os.environ.get("PISTE_SOURCE", "/media/source")
    output = os.environ.get("PISTE_OUTPUT", "/media/output")
    address = os.environ.get("PISTE_BIND", "127.0.0.1")
    port = int(os.environ.get("PISTE_PORT", "8080"))
    with ThreadingHTTPServer((address, port), Handler) as server:
        server.application = Application(source, output)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
