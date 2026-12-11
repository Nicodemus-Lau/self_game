@echo off
chcp 65001 >nul
setlocal
echo 正在关闭本机所有局域网擂台服务（python server.py）……
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$list = Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | Where-Object { $_.CommandLine -like '*server.py*' }; if (-not $list) { Write-Host '没有发现正在运行的擂台服务。'; exit 0 }; foreach ($p in $list) { Write-Host ('结束进程 ' + $p.ProcessId); Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }; Write-Host '已全部关闭，可以重新双击 启动擂台.bat。'"
pause
