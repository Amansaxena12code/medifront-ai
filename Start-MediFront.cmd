@echo off
cd /d "%~dp0"
if not exist backend\.venv\Scripts\python.exe goto missing
if not exist frontend\node_modules\next\dist\bin\next goto missing
start "MediFront API" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
start "MediFront UI" /D "%~dp0frontend" cmd /k "node node_modules\next\dist\bin\next dev --webpack -H 127.0.0.1 -p 3000"
echo Open http://127.0.0.1:3000 when Next.js is ready. Close both server windows to stop.
exit /b 0
:missing
echo Install backend dependencies in backend\.venv and run pnpm install in frontend first.
pause
exit /b 1
