"""Serve tools/ over HTTPS on your Wi-Fi so a phone can open the camera test pages (Phase 0, throwaway).

Phones only allow camera access on HTTPS. This makes a fresh self-signed certificate each run, so the
phone shows a warning once: Android Chrome "Advanced > Proceed", iPhone Safari "Show Details > visit
this website". Read-only static files; anyone on the same network can reach it while it runs.

    python tools/serve_lan.py          # then open the printed https://<ip>:8443/... URL on the phone
"""
import datetime
import ipaddress
import socket
import ssl
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID

TOOLS = Path(__file__).resolve().parent
PORT = 8443


def lan_ip():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("10.255.255.255", 1))  # UDP connect sends nothing; it only picks the outgoing interface
        return s.getsockname()[0]


def self_signed(ips, folder):
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "FrameAR local dev")])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1)).not_valid_after(now + datetime.timedelta(days=7))
            .add_extension(x509.SubjectAlternativeName([x509.DNSName("localhost")] + [x509.IPAddress(ipaddress.ip_address(i)) for i in ips]), critical=False)
            .sign(key, hashes.SHA256()))
    cert_path, key_path = Path(folder, "cert.pem"), Path(folder, "key.pem")
    cert_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    key_path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    return cert_path, key_path


class StaticHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".json": "application/json"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        self.send_error(405)


if __name__ == "__main__":
    ip = lan_ip()
    with tempfile.TemporaryDirectory() as tmp:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(*self_signed([ip, "127.0.0.1"], tmp))
        httpd = ThreadingHTTPServer(("0.0.0.0", PORT), partial(StaticHandler, directory=str(TOOLS)))
        httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
        print(f"Live engine comparison: https://{ip}:{PORT}/bench-web/live.html")
        print(f"Device probe:           https://{ip}:{PORT}/device-probe/")
        print("Phone and computer must be on the same Wi-Fi. Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
