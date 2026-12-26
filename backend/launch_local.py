"""Windows launcher for the local MediFront development servers."""
import shutil
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path
from urllib.error import URLError
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
URL = f"http://{HOST}:3000"
HTTP = build_opener(ProxyHandler({}))


def listening(port):
    try:
        with socket.create_connection((HOST, port), timeout=0.5):
            return True
    except OSError:
        return False


def ready(url, marker):
    try:
        with HTTP.open(url, timeout=4) as response:
            return response.status == 200 and marker in response.read()
    except (OSError, URLError):
        return False


def main():
    node = shutil.which("node")
    next_cli = ROOT / "frontend/node_modules/next/dist/bin/next"
    if not node or not next_cli.is_file():
        sys.exit("Install Node.js and run pnpm install inside frontend.")
    if not listening(3000):
        subprocess.run([node, "prepare-camera.mjs"], cwd=ROOT / "frontend", check=True)
    servers = [
        (8010, "ai-service", [sys.executable, "-m", "uvicorn", "main:app",
                               "--host", HOST, "--port", "8010"],
         f"http://{HOST}:8010/health", b"medifront-search"),
        (8000, "backend", [sys.executable, "-m", "uvicorn", "app.main:app",
                           "--host", HOST, "--port", "8000"],
         f"http://{HOST}:8000/openapi.json", b"/api/v1/vision/status"),
        (3000, "frontend", [node, str(next_cli), "dev", "--webpack",
                            "-H", HOST, "-p", "3000"],
         URL + "/login", b"Welcome back"),
    ]
    pending = {}
    for port, folder, command, url, marker in servers:
        process = None
        if listening(port):
            print(f"Checking existing service on port {port}...")
        else:
            print(f"Starting {folder} on port {port}...")
            process = subprocess.Popen(command, cwd=ROOT / folder,
                                       creationflags=subprocess.CREATE_NEW_CONSOLE)
        pending[port] = (process, url, marker)

    deadline = time.monotonic() + 150
    while pending and time.monotonic() < deadline:
        for port, (process, url, marker) in list(pending.items()):
            if process and process.poll() is not None:
                sys.exit(f"Server on port {port} stopped. Check the server output.")
            if ready(url, marker):
                del pending[port]
                print(f"Ready on port {port}.")
        if pending:
            time.sleep(1)
    if pending:
        sys.exit(f"MediFront did not respond on ports {list(pending)}. Check for port conflicts or startup errors.")
    print(f"Open {URL}. Close the server windows to stop newly started services.")
    if "--no-browser" not in sys.argv:
        webbrowser.open(URL)


if __name__ == "__main__":
    main()
