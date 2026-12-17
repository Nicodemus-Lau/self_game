@echo off
setlocal
cd /d "%~dp0"
echo.
echo Pushing team/hu-hengjia-yang-yufeng-game to your fork...
git remote get-url fork >nul 2>nul
if errorlevel 1 git remote add fork https://github.com/heyhujiao1/self_game.git
git push -u fork team/hu-hengjia-yang-yufeng-game
if errorlevel 1 (
  echo.
  echo Push failed. Sign in to GitHub when the browser / Connect to GitHub window appears,
  echo or run this file from a normal terminal so the login prompt is visible.
  pause
  exit /b 1
)
echo.
echo Branch pushed. Opening the PR page for teacher review...
start "" "https://github.com/Nicodemus-Lau/self_game/compare/develop...heyhujiao1:team/hu-hengjia-yang-yufeng-game?expand=1"
echo.
echo Click "Create pull request" on the page, then wait for the teacher.
pause
