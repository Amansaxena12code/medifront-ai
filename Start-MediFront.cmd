@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "backend\.venv\Scripts\python.exe" (
    echo Missing backend virtual environment. Install backend requirements in backend\.venv first.
    goto failed
)
"backend\.venv\Scripts\python.exe" "backend\launch_local.py" %*
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
