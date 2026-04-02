from __future__ import annotations

import socket
import threading
import time
import webbrowser

import uvicorn

from backend.app import app


def find_open_port(host: str, start_port: int = 8000, max_tries: int = 50) -> int:
    for offset in range(max_tries):
        port = start_port + offset
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            sock.settimeout(0.2)
            result = sock.connect_ex((host, port))
            if result != 0:
                return port
    raise RuntimeError("Could not find an open port to start the game server")


def open_browser_later(url: str, delay_seconds: float = 1.0) -> None:
    def _open() -> None:
        time.sleep(delay_seconds)
        webbrowser.open(url)

    threading.Thread(target=_open, daemon=True).start()


def main() -> None:
    host = "127.0.0.1"
    port = find_open_port(host=host, start_port=8000)
    url = f"http://{host}:{port}/"

    open_browser_later(url)
    uvicorn.run(app, host=host, port=port, log_level="info")


if __name__ == "__main__":
    main()
