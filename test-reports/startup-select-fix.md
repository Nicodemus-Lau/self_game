# 启动修复记录｜select.pyd 被应用程序控制策略阻止

## 现象

双击 `启动擂台.bat` 后窗口报错并停在「请按任意键继续」：

```
File "D:\对战游戏\self_game\web.py", line 2, in <module>
  from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
...
ImportError: DLL load failed while importing select: 应用程序控制策略已阻止此文件。
```

`http.server` → `selectors` → `select` 需要 `runtime\select.pyd`，Windows 应用控制策略把压缩包自带的那个 DLL 拦截了；游戏代码本身没有出错。

## 处理

1. 备份/替换 `runtime\select.pyd`：用本机 Python 3.12（`C:\Users\...\AppData\Local\Programs\Python\Python312\DLLs\select.pyd`）复制到 `runtime\select.pyd`，两者同为 3.12 ABI。
2. 新增 `fix-launcher.bat`：自动用 `py -3.12` 或本机 Python 3.12 的 `select.pyd` 替换并自检；服务运行中替换会提示先关窗口。
3. 改写 `启动擂台.bat`：
   - 先检测自带 Python 能否 `import select`；
   - 失败则回退 `py -3` / `python`；
   - 再失败提示运行 `fix-launcher.bat`。
4. README、开课指南补「启动不了？先看这里」与报错处理。

## 验证

- `runtime\python.exe -c "import select"` → ok。
- `runtime\python.exe -X utf8 verify.py` → **16 个用例全部通过**。
- `启动擂台.bat` 启动 → `http://127.0.0.1:8770/api/state` 200，`core=True, flow=True`。
- `fix-launcher.bat` 在服务关闭时 → 替换 + 自检通过。
- 回退 `py -3`（Python 3.14）启动测试端口 8799 → `/api/state` 200。
- 注：`runtime` 自带的 `ssl` 模块本来就不存在，本项目不需要 HTTPS，不受影响。
