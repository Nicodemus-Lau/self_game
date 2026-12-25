@echo off
setlocal
chcp 65001 >nul
title 穆大陆 - 局域网主机
node -e "process.exit(parseInt(process.versions.node) >= 18 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
    echo 运行主机需要 Node.js 18 或更新版本。加入者只需浏览器。
    pause
    exit /b 1
)
rem 由当前源码生成离线入口，保证主机发给浏览器的版本与本地规则一致。
node "%~dp0mu-campaign\pack.cjs"
if errorlevel 1 (
    pause
    exit /b 1
)
node "%~dp0mu-campaign\server.cjs"
if errorlevel 1 pause
endlocal
