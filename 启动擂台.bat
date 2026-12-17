@echo off
setlocal
cd /d "%~dp0"
set "PY="
if exist "runtime\python.exe" (
  "runtime\python.exe" -c "import select" >nul 2>nul
  if not errorlevel 1 set "PY=runtime\python.exe"
)
if not defined PY (
  where py >nul 2>nul
  if not errorlevel 1 (
    py -3 -c "import select" >nul 2>nul
    if not errorlevel 1 set "PY=py -3"
  )
)
if not defined PY (
  where python >nul 2>nul
  if not errorlevel 1 (
    python -c "import select" >nul 2>nul
    if not errorlevel 1 set "PY=python"
  )
)
if not defined PY goto missing
%PY% -X utf8 -u server.py --open %*
if errorlevel 1 pause
exit /b
:missing
echo.
echo The bundled Python could not load select.pyd (Windows Application Control may block it).
echo Run "fix-launcher.bat" first. If it still fails, install Python 3.12+ and run this file again.
echo.
pause
exit /b 1
