"""Serve the local backlog editor from the Pisteurr checkout."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import urlsplit

from backlog_store import BacklogError, BacklogStore, encode_json


PROJECT_ROOT = Path(__file__).resolve().parents[1]
UI_ROOT = Path(__file__).resolve().with_name("backlog_ui")
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/client.js": ("client.js", "text/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
}
MAX_BODY = 128 * 1024


def create_server(backlog_root, port=8791):
    store = BacklogStore(backlog_root)

    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, content, content_type="application/json; charset=utf-8"):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
            )
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(content)

        def problem(self, status, message):
            self.reply(status, encode_json({"message": message}))

        def local_host(self):
            port_number = self.server.server_address[1]
            return self.headers.get("Host", "").lower() in (
                f"127.0.0.1:{port_number}", f"localhost:{port_number}",
            )

        def do_GET(self):
            if not self.local_host():
                self.problem(403, "Le serveur de backlog est réservé à cet ordinateur.")
                return
            path = urlsplit(self.path).path
            if path in ASSETS:
                file, content_type = ASSETS[path]
                self.reply(200, (UI_ROOT / file).read_bytes(), content_type)
            elif path == "/api/board":
                self.board_operation(store.load)
            else:
                self.problem(404, "Cette ressource est introuvable.")

        do_HEAD = do_GET

        def do_POST(self):
            if urlsplit(self.path).path != "/api/board":
                self.problem(404, "Cette ressource est introuvable.")
                return
            if not self.local_host() or self.headers.get("Origin") != f"http://{self.headers.get('Host')}":
                self.problem(403, "Ouvre la grille depuis l’adresse de ce serveur local.")
                return
            if self.headers.get_content_type() != "application/json":
                self.problem(415, "La modification doit être envoyée en JSON.")
                return
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= MAX_BODY:
                    self.problem(413, "La modification est vide ou trop volumineuse.")
                    return
                change = json.loads(self.rfile.read(size))
            except (ValueError, UnicodeError):
                self.problem(400, "La modification est illisible.")
                return
            self.board_operation(lambda: store.update(change))

        def board_operation(self, operation):
            try:
                result = operation()
            except BacklogError as error:
                self.problem(error.status, str(error))
            except (OSError, ValueError, KeyError, TypeError) as error:
                self.log_error("Backlog: %s", error)
                self.problem(503, "Impossible de lire ou d’enregistrer le backlog. Consulte le terminal.")
            else:
                self.reply(200, encode_json(result))

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8791)
    parser.add_argument("--backlog", type=Path, default=PROJECT_ROOT / "docs" / "backlog")
    args = parser.parse_args()
    with create_server(args.backlog, args.port) as server:
        print(f"Backlog Pisteurr · http://127.0.0.1:{server.server_address[1]}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
