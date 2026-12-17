@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\python.exe" (
  echo runtime\python.exe not found. Extract the whole ZIP first.
  pause
  exit /b 1
)
if exist "runtime\select.pyd" copy /y "runtime\select.pyd" "runtime\select.pyd.blocked.bak" >nul 2>nul
py -3.12 -c "import select, shutil; shutil.copyfile(select.__file__, r'runtime\select.pyd')" >nul 2>nul
if not errorlevel 1 goto verify
if exist "%LOCALAPPDATA%\Programs\Python\Python312\DLLs\select.pyd" (
  copy /y "%LOCALAPPDATA%\Programs\Python\Python312\DLLs\select.pyd" "runtime\select.pyd" >nul
  if not errorlevel 1 goto verify
)
goto fail
:verify
"runtime\python.exe" -c "import select" >nul 2>nul
if errorlevel 1 goto fail
echo Fixed. You can start the game with the normal launcher now.
pause
exit /b 0
:fail
echo Could not replace runtime\select.pyd.
echo Close the running game server first. If it still fails, install Python 3.12.
pause
exit /b 1
