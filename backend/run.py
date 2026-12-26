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
    try:
        sys.exit(subprocess.call(
            [str(python), "-m", "uvicorn", "app.main:app", "--reload", *sys.argv[1:]],
            cwd=root,
        ))
    except KeyboardInterrupt:
        pass
