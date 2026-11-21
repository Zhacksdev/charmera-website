@echo off
rem Development: kiosk (3000), booth-api (4000), download (3001), admin (3002), cloud-api (4001)
cd /d "%~dp0"

rem install dependency (cepat bila sudah terpasang; wajib sekali setelah qrcode ditambah ke admin)
call pnpm install
if errorlevel 1 (
  echo.
  echo pnpm install gagal. Pastikan Node 20+ dan pnpm terpasang: npm i -g pnpm
  pause
  exit /b 1
)

call pnpm dev
pause
