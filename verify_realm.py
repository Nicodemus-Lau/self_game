"""通过真实擂台服务验证两个版本的入口与静态资源边界。"""
import json
import re
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin
from urllib.request import ProxyHandler, Request, build_opener

from config import TEACHER_PASSWORD, TEACHER_USER
from hub import MultiArena
from web import ArenaServer, handler_class

ROOT = Path(__file__).resolve().parent


class RealmRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # 端口 0 由系统分配，禁用代理，避免依赖教室网络或占用正在开房的端口。
        server = ArenaServer(("127.0.0.1", 0), handler_class(MultiArena(), []))
        cls.addClassCleanup(server.server_close)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        cls.addClassCleanup(thread.join)
        cls.addClassCleanup(server.shutdown)
        cls.base = f"http://127.0.0.1:{server.server_port}"
        cls.opener = build_opener(ProxyHandler({}))

    def check_file(self, route, filename, cookie=None):
        # 逐字节比对，防止同名脚本或样式命中另一个版本却仍返回 200。
        source = ROOT / filename
        media = {".html": "text/html", ".css": "text/css", ".js": "text/javascript"}
        req = Request(self.base + route, headers={"Cookie": cookie} if cookie else {})
        with self.opener.open(req, timeout=8) as response:
            self.assertEqual(response.status, 200, route)
            self.assertEqual(response.headers.get_content_type(), media[source.suffix], route)
            body = response.read()
            self.assertEqual(body, source.read_bytes(), route)
            return body.decode("utf-8")

    def test_classic_and_versions(self):
        for route in ("/", "/home"):
            self.assertIn("/assets/versions.js", self.check_file(route, "home.html"))
        self.check_file("/assets/versions.js", "assets/versions.js")
        self.check_file("/play", "game.html")
        self.check_file("/game.js", "game.js")
        self.check_file("/style.css", "style.css")

    def test_teacher_still_requires_login(self):
        self.check_file("/teacher", "login.html")
        data = json.dumps({"username": TEACHER_USER, "password": TEACHER_PASSWORD})
        req = Request(self.base + "/api/login", data.encode(), {"Content-Type": "application/json"})
        with self.opener.open(req, timeout=8) as response:
            cookie = response.headers["Set-Cookie"].split(";", 1)[0]
        self.check_file("/teacher", "game.html", cookie)

    def test_realm_pages_and_dependencies(self):
        # 按浏览器的相对路径规则解析入口，避免只测静态表、遗漏网页中写错的地址。
        self.check_file("/realm/", "realm/index.html")
        urls = set()
        for page in ("index.html", "atlas.html"):
            route = "/realm/" + page
            html = self.check_file(route + "?seed=42", "realm/" + page)
            for src in re.findall(r'<(?:script|link)\b[^>]*?(?:src|href)=["\']([^"\']+\.(?:js|css))["\']', html):
                urls.add(urljoin(route, src))
        self.assertTrue({"/realm/game.js", "/realm/style.css", "/realm/atlas.js"} <= urls)
        for url in sorted(urls):
            with self.subTest(url=url):
                self.assertTrue(url.startswith("/realm/"))
                self.check_file(url, url.lstrip("/"))

    def test_private_files_not_served(self):
        for route in ("/realm/pack.js", "/realm/verify.js", "/realm/verify-loot.js",
                      "/realm/../web.py", "/realm/%2e%2e/config.py", "/assets/../verify.py"):
            with self.subTest(route=route):
                with self.assertRaises(HTTPError) as error:
                    self.opener.open(self.base + route, timeout=8).close()
                with error.exception as response:
                    self.assertEqual(response.code, 404)


if __name__ == "__main__":
    unittest.main(verbosity=2)
