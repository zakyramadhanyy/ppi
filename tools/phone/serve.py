"""Serve the built site to a phone on the same Wi-Fi and collect its measurements.

    python3 tools/phone/serve.py [port]      then open  https://<this computer>:4324/uji  on the phone

The secure address comes with a certificate made here, so the phone warns once; phones hand out their
motion sensor on secure pages only. The plain address, http on 4323, tests everything but the tilt.

Only dist/ is served. The meter is added to the page here, so the site itself never contains it.
"""
import gzip, json, mimetypes, re, socket, ssl, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
DIST = (ROOT / "dist").resolve()
REPORTS = ROOT / "build" / "phone-reports"
CERTIFICATES = ROOT / "build" / "phone-certificate"
METER = Path(__file__).with_name("meter.js")
TEXT = {".html", ".js", ".css", ".svg", ".json"}
TYPES = {".glb": "model/gltf-binary", ".hdr": "application/octet-stream", ".js": "text/javascript", ".webp": "image/webp", ".woff2": "font/woff2"}
LIMIT = 200_000


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def reply(self, status, body=b"", kind="text/plain; charset=utf-8", **headers):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        for name, value in headers.items():
            self.send_header(name.replace("_", "-"), value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path.rstrip("/") == "/uji":
            self.note("opened")
            return self.reply(302, Location="/?inspect")
        if url.path == "/__meter.js":
            file = METER
        else:
            file = (DIST / unquote(url.path).lstrip("/")).resolve()
            if file.is_dir():
                file = file / "index.html"
            if not file.is_relative_to(DIST) or not file.is_file():
                return self.reply(404, b"not found")
        body = file.read_bytes()
        if file.name == "index.html" and url.query == "inspect":
            body = body.replace(b"</head>", b'<script src="/__meter.js"></script></head>', 1)
        extra = {}
        if file.suffix in TEXT and "gzip" in self.headers.get("Accept-Encoding", ""):
            body, extra = gzip.compress(body, 6), {"Content_Encoding": "gzip"}
        kind = TYPES.get(file.suffix) or mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        self.reply(200, body, kind + ("; charset=utf-8" if file.suffix in TEXT else ""), **extra)

    do_HEAD = do_GET

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        if self.path != "/__report" or not 0 < size <= LIMIT:
            self.close_connection = True
            return self.reply(400, b"bad request")
        try:
            report = json.loads(self.rfile.read(size))
        except ValueError:
            return self.reply(400, b"bad request")
        REPORTS.mkdir(parents=True, exist_ok=True)
        name = re.sub(r"[^a-z0-9]", "", str(report.get("id", "") if isinstance(report, dict) else ""))[:24]
        file = REPORTS / f"{name or time.strftime('%Y%m%d-%H%M%S')}.json"
        if name and file.is_file() and not report.get("complete") and json.loads(file.read_text()).get("complete"):
            return self.reply(200, b"ok")  # a late copy of the first half
        file.write_text(json.dumps(report, indent=1, ensure_ascii=False))
        self.note(f"report {file.name}")
        self.reply(200, b"ok")

    def note(self, what):
        """Visits and arrivals, to tell a phone that never came from a report that got lost."""
        REPORTS.mkdir(parents=True, exist_ok=True)
        line = f"{time.strftime('%F %T')} {self.client_address[0]} {what} | {self.headers.get('User-Agent', '')[:160]}"
        with open(REPORTS / "visits.log", "a") as log:
            log.write(line + "\n")
        print(line, flush=True)

    def log_message(self, *args):
        pass


def address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("192.0.2.1", 9))  # sends nothing; only asks which interface would be used
        return s.getsockname()[0]


def certificate(ip):
    """A certificate for this address only. The key never leaves build/, which is not committed."""
    CERTIFICATES.mkdir(parents=True, exist_ok=True)
    key, cert = CERTIFICATES / f"{ip}.key", CERTIFICATES / f"{ip}.crt"
    if not cert.is_file() or time.time() - cert.stat().st_mtime > 25 * 86400:
        config = CERTIFICATES / "request.cnf"
        config.write_text(f"[req]\ndistinguished_name=n\nx509_extensions=e\nprompt=no\n[n]\nCN=Phone test\n[e]\nsubjectAltName=IP:{ip}\nextendedKeyUsage=serverAuth\n")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "30", "-config", config, "-keyout", key, "-out", cert],
                       check=True, capture_output=True)
        key.chmod(0o600)
    return cert, key


class SecureServer(ThreadingHTTPServer):
    """Shakes hands in the thread of the request, so one slow phone does not hold up the others."""

    def __init__(self, port, files):
        super().__init__(("0.0.0.0", port), Handler)
        self.context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        self.context.load_cert_chain(*files)

    def finish_request(self, request, client):
        request.settimeout(20)
        try:
            with self.context.wrap_socket(request, server_side=True) as secure:
                super().finish_request(secure, client)
        except (ssl.SSLError, OSError):
            pass  # a phone that turned the certificate down, or left


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4323
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    ip = address()
    threading.Thread(target=SecureServer(port + 1, certificate(ip)).serve_forever, daemon=True).start()
    print(f"phone:  https://{ip}:{port + 1}/uji   (without tilt: http://{ip}:{port}/uji)", flush=True)
    server.serve_forever()
