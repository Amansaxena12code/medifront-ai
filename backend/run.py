"""Run the local API with python run.py from the backend directory."""

import os
from pathlib import Path
import subprocess
import sys


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    executable = "Scripts/python.exe" if os.name == "nt" else "bin/python"
    python = next(
        (root / folder / executable for folder in (".venv", "venv")
         if (root / folder / executable).is_file()),
        sys.executable,
    )
    from launch_local import listening
    search = None
    if not listening(8010):
        search = subprocess.Popen(
            [str(python), "-m", "uvicorn", "main:app", "--port", "8010"],
            cwd=root.parent / "ai-service",
        )
    try:
        sys.exit(subprocess.call(
            [str(python), "-m", "uvicorn", "app.main:app", "--reload", *sys.argv[1:]],
            cwd=root,
        ))
    except KeyboardInterrupt:
        pass
    finally:
        if search and search.poll() is None:
            search.terminate()
            search.wait()
