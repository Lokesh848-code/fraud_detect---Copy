@echo off
echo ============================================================
echo   India Fraud Detection System — Full Stack Launcher
echo ============================================================
echo.
echo Starting FastAPI backend on http://localhost:8001 ...
start "FraudDetect Backend" cmd /k "cd /d %~dp0\backend && python start_server.py"

echo Waiting 3 seconds for backend to initialise...
timeout /t 3 /nobreak >nul

echo Starting Next.js frontend on http://localhost:3000 ...
start "FraudDetect Frontend" cmd /k "cd /d %~dp0\frontend && npm run dev"

echo.
echo ============================================================
echo  Both services are starting in separate windows.
echo  Backend  : http://localhost:8001
echo  Frontend : http://localhost:3000
echo  API Docs : http://localhost:8001/docs
echo ============================================================
echo.
pause
