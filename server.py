"""启动局域网擂台，Python 3.11+，仅标准库。"""
import argparse, errno, threading, time, webbrowser
from lan import LanAddresses
from hub import MultiArena
from web import ArenaServer, handler_class
from rules.features import make_features

def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--port", type=int, default=8770)
    cli.add_argument("--lan-ip", help="指定开房电脑已分配的 IPv4，留空自动选择")
    cli.add_argument("--loopback", action="store_true", help="单机双窗口预演")
    cli.add_argument("--open", action="store_true", help="打开教师台")
    cli.add_argument("--no-crates", action="store_true", help="关闭箱子示例，留给学生实现")
    args = cli.parse_args()
    if not 1 <= args.port <= 65535:
        cli.error("端口须在 1 到 65535 之间。")
    try:
        addresses = LanAddresses(args.lan_ip, loopback=args.loopback)
    except ValueError as exc:
        cli.error(str(exc))
    hub, stopping = MultiArena(make_features(args.no_crates)), threading.Event()

    def simulate():
        last = time.monotonic()
        next_tick = last + .045
        while not stopping.wait(max(0, next_tick - time.monotonic())):
            now = time.monotonic()
            with hub.lock:
                hub.step(now, min(.12, now-last))
            server.publish_frame()
            last = now
            next_tick = now + .045

    listen = "127.0.0.1" if args.loopback else "0.0.0.0"
    try:
        handler = handler_class(hub, addresses)
        try:
            server = ArenaServer((listen,args.port),handler)
        except OSError as exc:
            if exc.errno not in {errno.EADDRINUSE, 10048, 10013}:
                raise
            server = ArenaServer((listen,0),handler)
            print("指定端口不可用，已自动选择可用端口。",flush=True)
        with server:
            url = f"http://127.0.0.1:{server.server_port}/teacher"
            print(f"教师台 {url}", flush=True)
            print(f"单机玩家 http://127.0.0.1:{server.server_port}/", flush=True)
            available = list(addresses)
            for index, ip in enumerate(available):
                label = "备用学生地址" if index else "学生联机地址"
                print(f"{label} http://{ip}:{server.server_port}/", flush=True)
            if args.loopback:
                print("已启用本机预演。需要学生联机时，请用普通开房方式启动。", flush=True)
            elif not available:
                print("当前无可用网卡地址。连接课堂网络后，在教师台重新检测。", flush=True)
            print("按 Ctrl+C 结束。",flush=True)
            threading.Thread(target=simulate,daemon=True).start()
            if args.open:
                threading.Thread(target=webbrowser.open,args=(url,),daemon=True).start()
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
            finally:
                stopping.set()
    except OSError as exc:
        cli.exit(1, f"开房失败：{exc}。如果端口已被使用，请用 --port 8770 再开一次。\n")


if __name__ == "__main__":
    main()
