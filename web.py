"""HTTP 路由、参数校验与课堂访问规则。"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import gzip, hashlib, json, socket, time, unicodedata
from pathlib import Path
from urllib.parse import urlsplit
from config import (ROLES, MAX_PLAYERS, MATCH_SECONDS, MODE_LABELS, TEAMS,
                    TEAM_CAPACITY, PASSIVES, PASSIVE_COLORS, ROLE_ATTACKS,
                    ROLE_LINKS, ENERGY_REGEN)
from rules.buffs import BUFFS
from rules.flow import ROLE_FLOW
from rules.skills import SKILLS, SKILL_COLORS, FX_COLORS, SKILL_INFO, ULTIMATES, ULT_INFO, ULT_COLORS
from rules.weapons import WEAPONS, SKINS, PASSIVES as WEAPON_PASSIVES
from rules.upgrades import COLORS, GLYPHS
from room import json_bytes
ROOT = Path(__file__).resolve().parent

class ArenaServer(ThreadingHTTPServer):
    request_queue_size = 128

    def server_bind(self):
        # Windows 的地址复用可能让两个进程同时监听一个端口。
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def detect_ipv4():
    try:
        candidates = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
    except socket.gaierror:
        return []
    return sorted({item[4][0] for item in candidates
                   if not item[4][0].startswith(("127.", "169.254."))})


def handler_class(arena, addresses):
    files = {
        "/": ("game.html", "text/html; charset=utf-8"),
        "/teacher": ("game.html", "text/html; charset=utf-8"),
        "/screen": ("game.html", "text/html; charset=utf-8"),
        "/feature_views.js": ("feature_views.js", "text/javascript; charset=utf-8"),
        "/net.js": ("net.js", "text/javascript; charset=utf-8"),
        "/audio.js": ("audio.js", "text/javascript; charset=utf-8"),
        "/render.js": ("render.js", "text/javascript; charset=utf-8"),
        "/style.css": ("style.css", "text/css; charset=utf-8"),
        "/game.js": ("game.js", "text/javascript; charset=utf-8"),
        "/assets/arena.jpg": ("assets/arena.jpg","image/jpeg"),
        **{f"/assets/fighter-{i}.png": (f"assets/fighter-{i}.png","image/png") for i in range(6)}
    }
    static = {url: ((ROOT / relative).read_bytes(), mime)
              for url, (relative, mime) in files.items()}
    # 不变的查表只在开房时算一次，经 /api/info 下发；状态包不再重复携带。
    static_tables = {
        "weapons": {"skins": SKINS,
                    "names": {key: w["name"] for key, w in WEAPONS.items()},
                    "mag": {key: w.get("ammo", 0) for key, w in WEAPONS.items()},
                    "passives": WEAPON_PASSIVES},
        "skills": {"names": {i: [s["q"]["name"], s["e"]["name"]]
                             for i, s in enumerate(SKILLS)},
                   "fx_colors": {**FX_COLORS, **ULT_COLORS},
                   "skill_colors": {**SKILL_COLORS,
                                    **{s["name"]: ULT_COLORS[s["fx"]] for s in ULTIMATES}},
                   "info": SKILL_INFO},
        "ults": [{"name": s["name"], "damage": s["damage"], "fx": s["fx"],
                  "hint": s["hint"], "color": ULT_COLORS[s["fx"]]} for s in ULTIMATES],
        "upgrades": {"colors": COLORS, "glyphs": GLYPHS},
    }
    # 图片允许浏览器缓存并用 304 复用；新电脑加入/页面刷新不再重复传 228KB 图片。
    etags = {url: hashlib.sha1(payload).hexdigest()[:16]
             for url, (payload, _) in static.items() if url.startswith("/assets/")}
    local_names = {"127.0.0.1", "localhost", *detect_ipv4(), *addresses}
    teachers_only = {"/teacher", "/api/log", "/api/mode", "/api/room", "/api/clear"}

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def setup(self):
            self.request.settimeout(9)
            self.request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            super().setup()

        def log_message(self, *_):
            pass

        @property
        def local(self):
            return self.client_address[0] == "127.0.0.1"

        def available(self, path):
            host = self.headers.get("Host", "").lower()
            port = self.server.server_port
            accepted = {f"{name}:{port}" for name in local_names}
            if port == 80:
                accepted |= local_names
            if host not in accepted:
                self.reply(400, {"error": "请使用电脑打印的房间地址。"})
                return False
            if path in teachers_only and not self.local:
                self.reply(403, {"error": "教师台只在开房电脑上使用。"})
                return False
            return True

        def reply(self, status, data, media="application/json; charset=utf-8",
                  cache="no-store", etag=None):
            payload = data if isinstance(data, bytes) else json_bytes(data)
            # 课堂 WiFi 上 30 个客户端会反复拉同一版状态：按 payload 对象缓存 gzip，每版只压一次。
            extra = []
            compressible = media.startswith("application/json") or media.startswith("text/")
            if compressible and len(payload) > 900 and "gzip" in self.headers.get("Accept-Encoding", "").lower():
                raw = payload
                cached = getattr(self.server, "_gzip_pair", None)
                if cached and cached[0] is raw:
                    payload = cached[1]
                else:
                    payload = gzip.compress(raw, 1)
                    self.server._gzip_pair = (raw, payload)
                extra.append(("Content-Encoding", "gzip"))
                extra.append(("Vary", "Accept-Encoding"))
            try:
                self.send_response(status)
                self.send_header("Content-Type", media)
                self.send_header("Content-Length", str(len(payload)))
                self.send_header("Cache-Control", cache)
                if etag:
                    self.send_header("ETag", '"'+etag+'"')
                for name, value in extra:
                    self.send_header(name, value)
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                if status != 304:
                    self.wfile.write(payload)
            except (ConnectionError, TimeoutError):
                self.close_connection = True

        def do_GET(self):
            path = urlsplit(self.path).path
            if not self.available(path):
                return
            if path in static:
                payload, mime = static[path]
                tag = etags.get(path)
                cache = "public, max-age=600" if tag else "no-store"
                if tag and self.headers.get("If-None-Match") == '"'+tag+'"':
                    self.reply(304, b"", media=mime, cache=cache, etag=tag)
                else:
                    self.reply(200, payload, media=mime, cache=cache, etag=tag)
            elif path == "/api/state":
                self.reply(200, arena._payload)
            elif path == "/api/log":
                with arena.lock:
                    payload = list(arena.log)
                self.reply(200, {"events": payload})
            elif path == "/api/info":
                # 选角页要显示的被动与技能，字段由服务端裁剪，前端只负责展示。
                passives = [[{k: item[k] for k in ("key", "name", "desc", "hint")}
                             for item in row] for row in PASSIVES]
                fields = ("name", "cd", "hint", "fx", "damage", "buff")
                skills = [{"q": {k: entry["q"][k] for k in fields},
                           "e": {k: entry["e"][k] for k in fields}}
                          for entry in SKILLS]
                self.reply(200, {"roles": ROLES, "limit": MAX_PLAYERS, "round": MATCH_SECONDS,
                                 "teams": TEAMS, "teamCapacity": TEAM_CAPACITY,
                                 "passives": passives, "passiveColors": PASSIVE_COLORS,
                                 "skills": skills, "buffs": BUFFS,
                                 "skillColors": SKILL_COLORS, "weaponCount": len(WEAPONS),
                                 "roleAttacks": ROLE_ATTACKS, "roleLinks": ROLE_LINKS,
                                 "roleFlow": ROLE_FLOW,
                                 "energyRegen": ENERGY_REGEN,
                                 "static": static_tables})
            elif path == "/api/room":
                self.reply(200, {"urls":[f"http://{ip}:{self.server.server_port}/" for ip in addresses]})
            else:
                self.reply(404, {"error": "服务器已响应，路径不存在。"})

        def read_request(self):
            n = int(self.headers.get("Content-Length", 0))
            if not 1 <= n <= 768 or self.headers.get_content_type() != "application/json":
                self.close_connection = True
                raise ValueError("请发送大小不超过 768 字节的 JSON。")
            decoded = json.loads(self.rfile.read(n))
            if not isinstance(decoded, dict):
                raise ValueError("请求必须是 JSON 对象。")
            return decoded

        def do_POST(self):
            path = self.path
            if not self.available(path):
                self.close_connection = True
                return
            origin = self.headers.get("Origin")
            if origin and origin != "http://" + self.headers.get("Host", "").lower():
                self.close_connection = True
                self.reply(403, {"error": "请从擂台页面打开。"})
                return
            known = {"/api/join","/api/input","/api/leave","/api/mode","/api/clear","/api/choice"}
            if path not in known:
                self.close_connection = True
                self.reply(404, {"error": "找不到这个接口。"})
                return
            try:
                body = self.read_request()
                now = time.monotonic()
                with arena.lock:
                    if path == "/api/join":
                        name = body.get("name")
                        name = unicodedata.normalize("NFKC", name.strip()) if isinstance(name, str) else ""
                        role = body.get("role")
                        if not 1 <= len(name) <= 9 or not all(c.isalnum() or c in "-_" for c in name):
                            raise ValueError("昵称限 1–9 个中英文字符、数字或短横线、下划线。")
                        if type(role) is not int or not 0 <= role < len(ROLES):
                            raise ValueError("请先选择角色。")
                        team = body.get("team")
                        if type(team) is not int or team not in TEAMS:
                            raise ValueError("请选择小组。")
                        token, player_id = arena.join(name, role, now, team)
                        status, payload = 200, {"token": token, "id": player_id,
                                                "name": name, "role": role}
                    elif path == "/api/mode":
                        mode = body.get("mode")
                        if not isinstance(mode,str) or mode not in MODE_LABELS:
                            raise ValueError("未知的教学阶段。")
                        seconds = body.get("seconds")
                        if seconds is not None and (type(seconds) is not int
                                                    or not 30 <= seconds <= 900):
                            raise ValueError("对战时长为 30–900 秒。")
                        arena.set_mode(mode, now, seconds)
                        status, payload = 200, arena._payload
                    elif path == "/api/clear":
                        arena.log.clear()
                        status, payload = 200, {"cleared": True}
                    else:
                        token = body.get("token")
                        if not isinstance(token,str) or token not in arena.players:
                            status, payload = 401, {"error": "席位已释放，请重新加入。"}
                        elif path == "/api/leave":
                            arena.leave(token, now, "主动退出")
                            status, payload = 200, {"left": True}
                        elif path == "/api/choice":
                            index = body.get("index")
                            if type(index) is not int or not 0 <= index < 3:
                                raise ValueError("请选择第 1 到第 3 张强化卡。")
                            rule = next((item for item in arena.features
                                         if getattr(item, "key", None) == "upgrades"), None)
                            if rule is not None:
                                # 无 offer、过期或重复提交都由规则按幂等处理。
                                rule.choose(arena, arena.players[token], index, now)
                            arena.publish(now)
                            status, payload = 200, arena._payload
                        else:
                            seq, dx, dy, attack = (body.get(k) for k in ("seq","dx","dy","attack"))
                            dash = body.get("dash", False)
                            skill = body.get("skill", None)
                            ult = body.get("ult", False)
                            if (type(seq) is not int or not 1 <= seq < 2**53
                                or any(type(v) is not int or abs(v)>1 for v in (dx,dy))
                                or type(attack) is not bool or type(dash) is not bool
                                or type(ult) is not bool
                                or (skill is not None and (type(skill) is not int or skill not in (0,1)))):
                                raise ValueError("输入编号、方向或技能无效。")
                            arena.submit(token,seq,dx,dy,attack,now,dash=dash,skill=skill,
                                         ult=ult)
                            status,payload=200,arena._payload
                self.reply(status,payload)
            except (json.JSONDecodeError, UnicodeError):
                self.reply(400, {"error": "请求不是有效的 UTF-8 JSON。"})
            except ValueError as exc:
                self.reply(400, {"error": str(exc)})
            except TimeoutError:
                self.close_connection = True

    return Handler


