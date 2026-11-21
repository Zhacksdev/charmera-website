@echo off
rem Booth untuk tablet: Booth API + Kiosk (build produksi) + Caddy HTTPS.
rem Tambahan argumen diteruskan, contoh:  run-booth.bat -Dev   atau   run-booth.bat -BoothHost 192.168.1.50
cd /d "%~dp0"

call pnpm install
if errorlevel 1 (
  echo.
  echo pnpm install gagal. Pastikan Node 20+ dan pnpm terpasang: npm i -g pnpm
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "deploy\windows\start-booth.ps1" -CertPort 8090 %*
pause
