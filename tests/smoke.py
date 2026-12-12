#!/usr/bin/env python3
"""Verify BLI-001 against a running service and its isolated host mounts."""

import argparse
import hashlib
import json
import os
import stat
import subprocess
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen


FIXTURES = {
    "multitrack.mkv",
    "Dossier test/Niveau/Encore.mkv",
    "cover.mp4",
    "Dossier test/Exemple.MOV",
    "duree-indeterminee.mkv",
    "vp8.mkv",
    "multicanal.mkv",
    "illisible.mkv",
}


def require(condition, detail):
    if not condition:
        raise AssertionError(detail)


def expected_output(name, container):
    stem = Path(name).stem
    import re
    stem = re.sub(r"(?:-ACCRA)+$", "", stem, flags=re.IGNORECASE)
    return f"{stem}-ACCRA.{container}"


def tree_entries(root):
    return set(root.rglob("*"))


def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def command_json(*arguments):
    return json.loads(subprocess.check_output(arguments, timeout=30))


def inspect_media(path):
    return command_json(
        "ffprobe", "-v", "error", "-show_streams", "-show_chapters", "-of", "json", str(path)
    )


def packet_hashes(path, stream):
    packets = command_json(
        "ffprobe", "-v", "error", "-select_streams", stream, "-show_packets",
        "-show_entries", "packet=data_hash", "-show_data_hash", "sha256", "-of", "json", str(path),
    )
    return [packet["data_hash"] for packet in packets["packets"]]


def video_hashes(path, ordinal):
    stream = f"v:{ordinal}"
    frames = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-map", f"0:{stream}",
         "-an", "-sn", "-threads", "1", "-f", "framehash", "-"],
        text=True,
        timeout=30,
    )
    frame_hashes = [
        line.rsplit(",", 1)[-1].strip()
        for line in frames.splitlines()
        if line and not line.startswith("#")
    ]
    packets = packet_hashes(path, stream)
    require(packets and frame_hashes, f"Flux vidéo vide dans {path}, {stream}")
    return packets, frame_hashes


def stream_types(inspection):
    return [stream["codec_type"] for stream in inspection["streams"]]


def codec_names(inspection, stream_type):
    return [
        stream["codec_name"] for stream in inspection["streams"]
        if stream["codec_type"] == stream_type
    ]


def track_languages(inspection, stream_type):
    return [
        stream.get("tags", {}).get("language")
        for stream in inspection["streams"] if stream["codec_type"] == stream_type
    ]


def track_titles(inspection, stream_type):
    return [stream.get("tags", {}).get("title") for stream in inspection["streams"]
            if stream["codec_type"] == stream_type]


def make_job(path, output, audio=(), subtitles=()):
    return {
        "path": path,
        "container": output.rsplit(".", 1)[-1],
        "output": output,
        "audio": [{"index": index, "mode": mode} for index, mode in audio],
        "subtitles": list(subtitles),
    }


def http_error(body):
    return body.get("error", body)


class API:
    def __init__(self, base_url):
        self.base_url = base_url.rstrip("/")

    def request(self, route, expected, payload=None, timeout=10):
        request = Request(self.base_url + route)
        if payload is not None:
            request.data = json.dumps(payload).encode()
            request.add_header("Content-Type", "application/json")
            request.add_header("Origin", self.base_url)
        try:
            response = urlopen(request, timeout=timeout)
        except HTTPError as error:
            response = error
        with response:
            body = json.load(response)
            allowed = (expected,) if isinstance(expected, int) else expected
            require(response.code in allowed,
                    f"{request.get_method()} {route}: attendu {allowed}, reçu {response.code} {body}")
            if response.code >= 400:
                details = http_error(body)
                require(isinstance(details.get("code"), str) and details["code"]
                        and isinstance(details.get("message"), str) and details["message"],
                        f"Erreur JSON sans code ou message: {body}")
            return body

    def probe(self, path, expected=200):
        result = self.request("/api/probe?" + urlencode({"path": "movies/publishable/movies/" + path}), expected)
        if expected == 200:
            result["path"] = result["path"][len("movies/publishable/movies/"):]
        return result

    def files(self, path="", expected=200):
        remote_path = "movies/publishable/movies" + ("/" + path if path else "")
        result = self.request("/api/files?" + urlencode({"path": remote_path}), expected)
        if expected == 200:
            result["path"] = path
        return result

    def submit(self, job, expected=202):
        payload = dict(job)
        payload["path"] = "movies/publishable/movies/" + payload["path"]
        return self.request("/api/jobs", expected, payload)

    def audio_preview(self, path, index):
        url = self.base_url + "/api/audio-preview?" + urlencode({"path": "movies/publishable/movies/" + path, "index": index})
        request = Request(url, headers={"Origin": self.base_url})
        with urlopen(request, timeout=15) as response:
            data = response.read()
            require(response.status == 200 and response.headers.get_content_type() == "audio/mpeg"
                    and 0 < len(data) <= 2 * 1024 * 1024, "Extrait audio invalide")
            return data

    def finish(self, job, expected="succeeded", indeterminate=False):
        require(job.get("state") in {"queued", "running", "succeeded", "failed"},
                f"État de traitement inconnu: {job}")
        route = f"/api/jobs/{quote(job['id'], safe='')}"
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            job = self.request(route, 200)
            progress = job["progress"]
            require(progress is None or 0 <= progress <= 100, f"Progression invalide: {job}")
            if job["state"] in {"succeeded", "failed"}:
                require(job["state"] == expected, f"Attendu {expected}, reçu {job}")
                if expected == "failed":
                    error = job.get("error")
                    require(error and error.get("code") and error.get("message") and not job.get("output"),
                            f"Échec sans cause exploitable ou avec une sortie: {job}")
                return job
            require(job["state"] in {"queued", "running"}, f"État de traitement inconnu: {job}")
            if indeterminate:
                require(progress is None, f"Progression chiffrée avec une durée inconnue: {job}")
            time.sleep(0.025)
        raise AssertionError(f"Traitement toujours actif après 30 s: {job}")


def check_chapters(media):
    chapters = media["chapters"]
    require([chapter["tags"]["title"] for chapter in chapters] == ["Premier", "Second"], chapters)
    for chapter, start, end in zip(chapters, (0.0, 1.0), (1.0, 2.0)):
        require(abs(float(chapter["start_time"]) - start) < 0.05, chapter)
        require(abs(float(chapter["end_time"]) - end) < 0.05, chapter)


def check_write_failure(api, output_root, prefix):
    target = make_job("multitrack.mkv", f"{prefix}-echec.mkv")
    expected_name = expected_output(target["output"], target["container"])
    existing = output_root / expected_name
    initial_contents = set(output_root.iterdir())
    old_mode = stat.S_IMODE(output_root.stat().st_mode)
    try:
        output_root.chmod(old_mode & ~0o222)
        job = api.submit(target)
        failed = api.finish(job, expected="failed")
        require(failed["error"]["code"] == "output_unavailable", failed)
        require(set(output_root.iterdir()) == initial_contents, "Fichier partiel après l’échec d’écriture")
    finally:
        output_root.chmod(old_mode)

    with existing.open("xb") as file:
        file.write(b"Sortie intacte apres echec de remplacement\n")
    protected_hash = checksum(existing)
    target["replacement_token"] = http_error(api.submit(target, 409))["replacement_token"]
    try:
        output_root.chmod(old_mode & ~0o222)
        failed = api.finish(api.submit(target), expected="failed")
        require(failed["error"]["code"] == "output_unavailable", failed)
        require(checksum(existing) == protected_hash, "Le remplacement échoué a modifié la sortie")
        require(set(output_root.iterdir()) == initial_contents | {existing}, "Résidu après l’échec d’écriture")
    finally:
        output_root.chmod(old_mode)

    succeeded = api.finish(api.submit(target))
    require(succeeded.get("output") == expected_name, succeeded)
    require(checksum(existing) != protected_hash, "La sortie a été conservée après la relance réussie")
    return existing


def check_concurrent_collision(api, output_root, prefix, gate, replacement=False):
    job = make_job("duree-indeterminee.mkv", f"{prefix}-concurrent.mkv")
    other_job = make_job("multitrack.mkv", f"{prefix}-autre.mkv")
    target = output_root / expected_output(job["output"], job["container"])
    require(gate.is_dir(), f"Dossier de synchronisation absent: {gate}")
    for marker in ("armed", "paused", "release"):
        require(not (gate / marker).exists(), f"Marqueur de recette préexistant: {gate / marker}")
    if replacement:
        with target.open("xb") as file:
            file.write(b"Sortie initiale de recette\n")
        job["replacement_token"] = http_error(api.submit(job, 409))["replacement_token"]
    (gate / "armed").touch(exist_ok=False)
    try:
        started = api.submit(job)
        deadline = time.monotonic() + 5
        while not (gate / "paused").exists() and time.monotonic() < deadline:
            time.sleep(0.025)
        require((gate / "paused").exists(), "FFmpeg n’a pas atteint le point de pause de recette")
        status = api.request(f"/api/jobs/{quote(started['id'], safe='')}", 200)
        require(status["state"] == "running" and status["progress"] is None, status)
        for competing in (job, other_job):
            conflict = api.submit(competing, 409)
            require(http_error(conflict)["code"] == "job_busy", conflict)
        with target.open("wb" if replacement else "xb") as file:
            file.write(b"Sortie concurrente de recette\n")
        protected_hash = checksum(target)
    finally:
        (gate / "release").touch()
    try:
        failed = api.finish(started, expected="failed")
        require(failed["error"]["code"] == ("output_changed" if replacement else "output_exists"), failed)
        require(checksum(target) == protected_hash, "La sortie concurrente a été modifiée")
        retry = api.finish(api.submit(other_job))
        require(retry.get("output") == expected_output(other_job["output"], other_job["container"]), retry)
    finally:
        for marker in ("armed", "paused", "release"):
            (gate / marker).unlink(missing_ok=True)
    return {target, output_root / expected_output(other_job["output"], other_job["container"])}


def run(api, source_root, output_root, work_root, test_write_failure, gate):
    require(source_root.is_dir() and output_root.is_dir(), "Les deux dossiers de recette doivent exister")
    require(work_root.is_dir(), "Le dossier temporaire de transcodage doit exister")
    require(os.path.samefile(source_root, output_root),
            "La source et la racine de publication doivent viser le même dossier hôte")
    prefix = f"recette-{uuid.uuid4().hex[:8]}"
    fixtures = FIXTURES | ({"speech.mkv"} if (source_root / "speech.mkv").is_file() else set())
    sources = {path: checksum(source_root / path) for path in fixtures}
    initial_output = tree_entries(output_root)
    created = set()

    def render(job, indeterminate=False):
        result = api.finish(api.submit(job), indeterminate=indeterminate)
        name = expected_output(job["output"], job["container"])
        require(result.get("output") == name, result)
        output = output_root / Path(job["path"]).parent / name
        created.add(output)
        return output, inspect_media(output)

    root = api.files()
    expected_root_files = sorted(
        (Path(path).name for path in fixtures if "/" not in path), key=str.casefold
    )
    require(root["path"] == "" and root["directories"] == ["Dossier test"]
            and root["files"] == expected_root_files, f"Liste racine inattendue: {root}")
    nested = api.files("Dossier test")
    require(nested == {"path": "Dossier test", "directories": ["Niveau"], "files": ["Exemple.MOV"]}, nested)
    deep = api.files("Dossier test/Niveau")
    require(deep == {"path": "Dossier test/Niveau", "directories": [], "files": ["Encore.mkv"]}, deep)
    require(api.probe("Dossier test/Niveau/Encore.mkv")["path"] == "Dossier test/Niveau/Encore.mkv", deep)
    for path, status in (("../", 400), ("/", 400), ("Lien dossier", 404), ("absent", 404)):
        api.files(path, status)
    print("Navigation par niveau, dossier imbriqué, traversée, dossier absent et lien symbolique vérifiés.")
    for path, code, status in (
        ("illisible.mkv", "source_unreadable", 422),
        ("disparu.mkv", "source_not_found", 404),
    ):
        error = http_error(api.probe(path, status))
        require(error["code"] == code and path in error["message"], error)
    api.request("/api/jobs/inconnu", 404)
    for path in ("../multitrack.mkv", "/multitrack.mkv", "lien.mkv", "Lien dossier/Exemple.MOV"):
        api.probe(path, (400, 404))
        api.submit(make_job(path, f"{prefix}.mkv"), (400, 404))

    multitrack = api.probe("multitrack.mkv")
    streams = multitrack["streams"]
    require(multitrack["path"] == "multitrack.mkv" and multitrack["duration"] > 0, multitrack)
    require([stream["type"] for stream in streams]
            == ["video", "video", "audio", "audio", "subtitle", "attachment"], streams)
    require([stream["index"] for stream in streams] == list(range(6)), streams)
    require([stream["codec"] for stream in streams[:5]] == ["h264", "h264", "aac", "aac", "subrip"],
            streams)
    require([stream["language"] for stream in streams[2:5]] == ["fra", "eng", "fra"], streams)
    require([stream["title"] for stream in streams[2:5]] == ["Français", "English", "Français"],
            streams)
    require(set(streams[2]["choices"]["mkv"]) == {"copy", "aac", "ac3", "opus"}
            and set(streams[2]["choices"]["mp4"]) == {"copy", "aac", "ac3"}, streams[2])
    require("copy" in streams[4]["choices"]["mkv"] and not streams[4]["choices"]["mp4"], streams[4])
    require([chapter["title"] for chapter in multitrack["chapters"]] == ["Premier", "Second"]
            and multitrack["warnings"], multitrack)

    for job, index, available in (
        (make_job("multitrack.mkv", f"{prefix}.mp4", subtitles=[4]), 4, ("MKV", "désélectionner")),
        (make_job("multitrack.mkv", f"{prefix}.mp4", audio=[(2, "opus")]), 2, ("aac", "ac3", "MKV")),
        (make_job("vp8.mkv", f"{prefix}.mp4"), 0, ("MKV",)),
    ):
        error = http_error(api.submit(job, 422))
        require(error["code"] == "incompatible_stream" and f"n° {index}" in error["message"]
                and all(option in error["message"] for option in available), error)

    for job, status in (
        (make_job("multitrack.mkv", f"{prefix}.mkv", audio=[(99, "copy")]), (400, 422)),
        (make_job("multitrack.mkv", f"{prefix}.mkv", audio=[(0, "copy")]), (400, 422)),
        (make_job("multitrack.mkv", f"{prefix}.mkv", audio=[(2, "copy"), (2, "copy")]), 400),
        (make_job("multitrack.mkv", f"{prefix}.mkv", subtitles=[4, 4]), (400, 422)),
        (make_job("multitrack.mkv", f"{prefix}.mkv", subtitles=[2]), (400, 422)),
        (make_job("multitrack.mkv", f"../{prefix}.mkv"), 400),
        (make_job("multitrack.mkv", f"/{prefix}.mkv"), 400),
        (make_job("multitrack.mkv", f"{prefix}/sortie.mkv"), 400),
        (dict(make_job("multitrack.mkv", f"{prefix}.mkv"), container="mp4"), 400),
    ):
        api.submit(job, status)
    require(tree_entries(output_root) == initial_output, "Un refus avant traitement a écrit une sortie")
    print("Inventaire, sondes, index globaux, chemins et refus avant traitement vérifiés.")

    existing = output_root / expected_output(f"{prefix}-existant.mkv", "mkv")
    with existing.open("xb") as file:
        file.write(b"Sortie preexistante de recette\n")
    created.add(existing)
    existing_hash = checksum(existing)
    replacement = make_job("multitrack.mkv", existing.name, [(3, "copy")])
    challenge = http_error(api.submit(replacement, 409))
    require(challenge["code"] == "output_exists" and challenge["output"] == existing.name, challenge)
    stale = dict(replacement, replacement_token=challenge["replacement_token"])
    different_tracks = dict(stale, audio=[])
    require(http_error(api.submit(different_tracks, 409))["code"] == "output_exists", different_tracks)
    require(checksum(existing) == existing_hash, "La sortie préexistante a été modifiée")
    existing.write_bytes(b"Nouvelle version de la sortie de recette\n")
    existing_hash = checksum(existing)
    refreshed = http_error(api.submit(stale, 409))
    require(refreshed["code"] == "output_exists"
            and refreshed["replacement_token"] != stale["replacement_token"], refreshed)
    require(checksum(existing) == existing_hash, "Le jeton obsolète a modifié la sortie")
    replaced, replaced_media = render(dict(replacement, replacement_token=refreshed["replacement_token"]))
    require(replaced == existing and checksum(existing) != existing_hash
            and track_languages(replaced_media, "audio") == ["eng"], replaced)
    for protected in (existing, output_root / f"{prefix}-lien-ACCRA.mkv", output_root / f"{prefix}-alias-ACCRA.mkv"):
        if protected == existing:
            input_path = existing.name
        else:
            input_path = "multitrack.mkv"
            if protected.name.endswith("-lien-ACCRA.mkv"):
                protected.symlink_to(input_path)
            else:
                os.link(output_root / input_path, protected)
        try:
            error = http_error(api.submit(make_job(input_path, protected.name), 409))
            require(error["code"] == "output_protected" and "replacement_token" not in error, error)
        finally:
            if protected != existing:
                protected.unlink()

    select_job = make_job("multitrack.mkv", f"{prefix}-selection.mkv", [(3, "copy")], [4])
    selected, media = render(select_job)
    require(stream_types(media) == ["video", "video", "audio", "subtitle"], media["streams"])
    require(codec_names(media, "audio") == ["aac"] and track_languages(media, "audio") == ["eng"],
            media["streams"])
    require(codec_names(media, "subtitle") == ["subrip"] and track_languages(media, "subtitle") == ["fra"],
            media["streams"])
    check_chapters(media)
    input_video = [video_hashes(source_root / "multitrack.mkv", i) for i in range(2)]
    require(input_video[0] != input_video[1], "Les deux flux source doivent être distincts")
    require([video_hashes(selected, i) for i in range(2)] == input_video,
            "Les paquets ou les images décodées des deux flux vidéo diffèrent")
    require([video_hashes(replaced, i) for i in range(2)] == input_video,
            "Les flux vidéo après remplacement diffèrent de la source")
    selected_hash = checksum(selected)
    api.submit(select_job, 409)
    require(checksum(selected) == selected_hash, "La sortie précédente a été modifiée")

    _, transcoded = render(make_job("multitrack.mkv", f"{prefix}-opus-ac3.mkv", [(2, "opus"), (3, "ac3")]))
    require(codec_names(transcoded, "audio") == ["opus", "ac3"]
            and track_languages(transcoded, "audio") == ["fra", "eng"]
            and not codec_names(transcoded, "subtitle"), transcoded["streams"])
    duplicated_path, duplicated = render(make_job(
        "multitrack.mkv", f"{prefix}-audio-variants.mkv",
        [(2, "copy"), (2, "ac3"), (2, "aac")],
    ))
    require(codec_names(duplicated, "audio") == ["aac", "ac3", "aac"]
            and track_languages(duplicated, "audio") == ["fra", "fra", "fra"]
            and track_titles(duplicated, "audio") == ["Français", "Français · PISTEURR AC3", "Français · PISTEURR AAC"],
            duplicated["streams"])
    require(packet_hashes(duplicated_path, "a:0") == packet_hashes(source_root / "multitrack.mkv", "a:0"),
            "La variante en copie n’a pas préservé les paquets source")
    aac_output, mp4 = render(make_job("multitrack.mkv", f"{prefix}-aac.mp4", [(2, "aac")]))
    require(codec_names(mp4, "audio") == ["aac"] and track_languages(mp4, "audio") == ["fra"]
            and codec_names(mp4, "video") == ["h264", "h264"], mp4["streams"])
    require(packet_hashes(aac_output, "a:0") != packet_hashes(source_root / "multitrack.mkv", "a:0"),
            "Les paquets AAC correspondent à la piste source au lieu d’un nouvel encodage")
    check_chapters(mp4)
    print("Sélection, copies vidéo et audio, variantes audio multiples, AAC/AC-3/Opus et chapitres vérifiés.")

    multichannel = api.probe("multicanal.mkv")["streams"]
    require("opus" in multichannel[1]["choices"]["mkv"] and all(
        "ac3" not in multichannel[2]["choices"][container] for container in ("mkv", "mp4")
    ), multichannel)
    incompatible = make_job("multicanal.mkv", f"{prefix}-ac3-71.mkv", [(2, "ac3")])
    api.submit(incompatible, 422)
    require(not (output_root / expected_output(incompatible["output"], incompatible["container"])).exists(), incompatible)
    _, opus_surround = render(make_job("multicanal.mkv", f"{prefix}-opus-51.mkv", [(1, "opus")]))
    surround_audio = [stream for stream in opus_surround["streams"] if stream["codec_type"] == "audio"]
    require(len(surround_audio) == 1 and surround_audio[0]["codec_name"] == "opus"
            and surround_audio[0]["channels"] == 6, surround_audio)
    print("Conversion Opus 5.1 et refus d’AC-3 pour la source 7.1 vérifiés.")

    cover = api.probe("cover.mp4")
    cover_streams = cover["streams"]
    require([stream["type"] for stream in cover_streams] == ["video", "audio", "subtitle", "cover"]
            and cover_streams[3]["disposition"]["attached_pic"] and cover["warnings"], cover)
    require(cover_streams[1]["language"] in {None, "", "und"}, cover_streams[1])
    require(api.audio_preview("cover.mp4", 1), "Lecture de l’extrait audio vide")
    _, clean_mp4 = render(make_job("cover.mp4", f"{prefix}-cover.mp4", [(1, "copy")], [2]))
    require(stream_types(clean_mp4) == ["video", "audio", "subtitle"]
            and codec_names(clean_mp4, "subtitle") == ["mov_text"], clean_mp4["streams"])
    relabelled = make_job("cover.mp4", f"{prefix}-language.mkv", [(1, "copy")])
    relabelled["audio"][0]["language"] = "fra"
    _, relabelled_media = render(relabelled)
    require(track_languages(relabelled_media, "audio") == ["fra"], relabelled_media["streams"])
    api.probe("Dossier test/Exemple.MOV")
    _, clean_mov = render(make_job("Dossier test/Exemple.MOV", f"{prefix}-mov.mkv"))
    require(stream_types(clean_mov) == ["video"], clean_mov["streams"])
    require(api.probe("duree-indeterminee.mkv")["duration"] is None, "Durée source attendue inconnue")
    render(make_job("duree-indeterminee.mkv", f"{prefix}-duree.mkv"), indeterminate=True)
    print("Entrées MP4 et MOV, couverture écartée, langue et durée inconnues vérifiées.")

    if test_write_failure:
        created.add(check_write_failure(api, output_root, prefix))
        print("Échec d’écriture en création et en remplacement, destination préservée et relance réussie.")
    if gate is not None:
        created.update(check_concurrent_collision(api, output_root, prefix, gate))
        created.update(check_concurrent_collision(api, output_root, prefix + "-remplace", gate, replacement=True))
        print("Occupation, collisions concurrentes en création et remplacement, puis reprise vérifiées.")
    require(tree_entries(output_root) == initial_output | created, "Fichiers de sortie inattendus")
    require({path: checksum(source_root / path) for path in fixtures} == sources,
            "Une source a été modifiée")
    require(list(work_root.iterdir()) == [], "Fichiers temporaires de travail résiduels")
    require(not [path for path in output_root.rglob("*") if path.name.startswith(".pisteurr-")],
            "Fichier caché de publication résiduel")
    print("Collisions, empreintes des fichiers protégés et absence de temporaires résiduels vérifiées.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True, help="URL de base du service")
    parser.add_argument("--source", required=True, type=Path, help="Dossier source des fixtures côté hôte")
    parser.add_argument("--output", required=True, type=Path, help="Dossier de sortie temporaire côté hôte")
    parser.add_argument("--work", required=True, type=Path, help="Dossier temporaire de transcodage côté hôte")
    parser.add_argument("--test-write-failure", action="store_true",
                        help="Retirer temporairement les droits d’écriture du dossier de sortie isolé")
    parser.add_argument("--test-language-detector", action="store_true",
                        help="Appeler Whisper sur la fixture de parole speech.mkv et exiger une suggestion confirmable")
    parser.add_argument("--gate", type=Path, help="Dossier de pause pour l’enveloppe FFmpeg de recette")
    args = parser.parse_args()
    api = API(args.url)
    run(api, args.source.resolve(), args.output.resolve(), args.work.resolve(), args.test_write_failure, args.gate)
    if args.test_language_detector:
        require((args.source / "speech.mkv").is_file(),
                "Télécharger la fixture de parole de CI sous speech.mkv avant ce contrôle")
        response = api.request(
            "/api/audio-language?" + urlencode({"path": "movies/publishable/movies/speech.mkv", "index": 1}),
            200, timeout=120,
        )
        require(response.get("needsConfirmation") is True
                and response.get("language") == "eng"
                and len(response.get("transcript", "").split()) >= 4
                and isinstance(response.get("confidence"), (int, float))
                and not isinstance(response.get("confidence"), bool)
                and 0.0 <= response["confidence"] <= 1.0, response)
        print("Whisper local reconnaît l’anglais, fournit son score de probabilité et exige confirmation.")


if __name__ == "__main__":
    main()
