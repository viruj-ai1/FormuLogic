
#!/usr/bin/env python3
"""Launch both the FastAPI backend and Vite frontend, then open the UI."""

import os
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"

if sys.platform == "win32":
    PYTHON_BIN = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
    NPM_CMD = "npm.cmd"
else:
    PYTHON_BIN = BACKEND_DIR / ".venv" / "bin" / "python"
    NPM_CMD = "npm"

FRONTEND_URL = "http://localhost:5173"


def main() -> None:
    if not PYTHON_BIN.exists():
        print(f"Error: {PYTHON_BIN} not found. Run backend setup first.")
        sys.exit(1)

    print("Starting FastAPI backend on http://127.0.0.1:8000 ...")
    backend_env = os.environ.copy()
    existing_pp = backend_env.get("PYTHONPATH", "")
    pp_parts = [str(ROOT), str(BACKEND_DIR)]
    if existing_pp:
        pp_parts.append(existing_pp)
    backend_env["PYTHONPATH"] = os.pathsep.join(pp_parts)

    backend_proc = subprocess.Popen(
        [str(PYTHON_BIN), "-m", "uvicorn", "app.main:app", "--reload", "--port", "8000"],
        cwd=str(BACKEND_DIR),
        env=backend_env,
    )

    print("Starting Vite frontend on http://localhost:5173 ...")
    frontend_proc = subprocess.Popen(
        [NPM_CMD, "run", "dev", "--", "--port", "5173"],
        cwd=str(FRONTEND_DIR),
    )

    def shutdown(signum=None, frame=None):
        print("\nShutting down servers...")
        for proc in (frontend_proc, backend_proc):
            if proc.poll() is None:
                proc.terminate()
        for proc in (frontend_proc, backend_proc):
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    # Wait for the backend /health endpoint before opening the browser
    deadline = time.monotonic() + 20.0
    while time.monotonic() < deadline:
        if backend_proc.poll() is not None or frontend_proc.poll() is not None:
            shutdown()
        try:
            with urllib.request.urlopen("http://127.0.0.1:8000/health", timeout=1.0) as resp:
                if resp.status == 200:
                    break
        except (urllib.error.URLError, TimeoutError):
            time.sleep(0.5)

    print(f"Opening {FRONTEND_URL} in your browser...")
    webbrowser.open(FRONTEND_URL)

    # Keep running until one of the processes exits or Ctrl+C is pressed
    while True:
        if backend_proc.poll() is not None or frontend_proc.poll() is not None:
            shutdown()
        time.sleep(0.5)


if __name__ == "__main__":
    main()
