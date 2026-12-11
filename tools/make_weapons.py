"""生成三档武器的像素贴图（透明 PNG）。

不依赖第三方库：手写最小的 PNG 编码（zlib + struct）。
运行： .\\runtime\\python.exe -X utf8 tools\\make_weapons.py
输出： assets/g00-weapon-sword.png / spear.png / hammer.png（32x32）
       assets/g00-preview-weapons.png（三把横排，仅供文档预览）

设计要点：32×32 逻辑像素；深色外描边 + 基底 + 上缘高光 + 下缘暗部四层；
另加缠绳、铆钉、箍圈、刃口反光等细节，三档靠轮廓与配色区分。
"""

from pathlib import Path
import struct
import zlib

LOGICAL = 32     # 逻辑像素边长（与规范建议的 32×32 源图一致）
OUT = Path(__file__).resolve().parent.parent / "assets"

TRANSPARENT = (0, 0, 0, 0)

PALETTE = {
    "outline": (20, 17, 28, 255),

    "steel":   (196, 214, 234, 255),   # 剑身基底
    "steelHi": (244, 250, 255, 255),   # 剑身高光
    "steelSh": (116, 138, 168, 255),   # 剑身暗部

    "gold":    (224, 166, 58, 255),    # 护手 / 枪箍
    "goldHi":  (255, 216, 118, 255),
    "goldSh":  (126, 80, 22, 255),

    "leather": (118, 70, 40, 255),     # 缠绳握把
    "leatherHi": (164, 104, 60, 255),
    "leatherSh": (62, 34, 22, 255),

    "iron":    (132, 142, 156, 255),   # 锤头 / 尾镦
    "ironHi":  (196, 208, 220, 255),
    "ironSh":  (74, 84, 98, 255),

    "bronze":  (214, 178, 86, 255),    # 枪头
    "bronzeHi": (255, 238, 168, 255),
    "bronzeSh": (138, 104, 34, 255),

    "wood":    (138, 86, 48, 255),     # 枪杆 / 锤柄
    "woodHi":  (184, 120, 72, 255),
    "woodSh":  (74, 44, 24, 255),

    "glint":   (255, 255, 255, 255),
}


class Canvas:
    """32×32 逻辑像素画布。"""

    def __init__(self, size=LOGICAL):
        self.size = size
        self.px = [[TRANSPARENT for _ in range(size)] for _ in range(size)]

    def put(self, x, y, color):
        if 0 <= x < self.size and 0 <= y < self.size:
            self.px[y][x] = color

    def rect(self, x0, y0, x1, y1, color):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.put(x, y, color)

    def line(self, x0, y0, x1, y1, color, thick=1):
        """Bresenham + 方形笔刷。"""
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        err = dx + dy
        x, y = x0, y0
        half = (thick - 1) // 2
        while True:
            self.rect(x - half, y - half, x - half + thick - 1, y - half + thick - 1, color)
            if x == x1 and y == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x += sx
            if e2 <= dx:
                err += dx
                y += sy

    def strip(self, x0, y0, x1, y1, width, base, hi, sh):
        """带描边/高光/暗部的斜向条：先描边，再铺基底，再画两侧明暗。"""
        self.line(x0, y0, x1, y1, PALETTE["outline"], width + 2)
        self.line(x0, y0, x1, y1, base, width)
        self.line(x0 - 1, y0 - 1, x1 - 1, y1 - 1, hi, 1)
        self.line(x0 + 1, y0 + 1, x1 + 1, y1 + 1, sh, 1)

    def outline(self, color=PALETTE["outline"]):
        """给所有不透明像素补 1 像素外描边（8 邻域）。"""
        src = [row[:] for row in self.px]
        for y in range(self.size):
            for x in range(self.size):
                if src[y][x][3] != 0:
                    continue
                near = False
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        ny, nx = y + dy, x + dx
                        if 0 <= ny < self.size and 0 <= nx < self.size and src[ny][nx][3] != 0:
                            near = True
                            break
                    if near:
                        break
                if near:
                    self.px[y][x] = color

    def rgba_rows(self):
        return [row[:] for row in self.px]


def build_sword():
    """短剑：宽刃银剑，金色十字护手，皮缠握把，菱形剑首。"""
    c = Canvas()

    # 握把（皮缠绳）
    c.strip(8, 26, 12, 21, 3, PALETTE["leather"], PALETTE["leatherHi"], PALETTE["leatherSh"])
    # 缠绳纹路：两道深色斜纹
    c.line(8, 25, 10, 23, PALETTE["leatherSh"], 1)
    c.line(10, 24, 12, 22, PALETTE["leatherSh"], 1)

    # 剑首（菱形金头 + 铆钉）
    c.rect(5, 25, 9, 29, PALETTE["gold"])
    c.rect(6, 26, 7, 27, PALETTE["goldHi"])
    c.rect(5, 25, 5, 29, PALETTE["goldSh"])
    c.put(7, 27, PALETTE["outline"])

    # 十字护手（垂直于剑身）
    c.strip(9, 24, 15, 17, 3, PALETTE["gold"], PALETTE["goldHi"], PALETTE["goldSh"])
    c.rect(8, 23, 10, 25, PALETTE["gold"])
    c.rect(14, 16, 16, 18, PALETTE["gold"])

    # 宽剑身
    c.strip(12, 20, 26, 6, 5, PALETTE["steel"], PALETTE["steelHi"], PALETTE["steelSh"])
    # 剑脊（中央暗槽）
    c.line(13, 19, 25, 7, PALETTE["steelSh"], 1)
    # 剑尖收尖
    c.put(26, 6, PALETTE["steelHi"])
    c.put(27, 5, PALETTE["steelHi"])
    # 刃口反光
    c.put(22, 10, PALETTE["glint"])
    c.put(23, 9, PALETTE["glint"])

    c.outline()
    return c


def build_spear():
    """长枪：细长木杆 + 青铜叶形枪头 + 双倒刺，整体最长。"""
    c = Canvas()

    # 枪杆（木）
    c.strip(4, 27, 17, 14, 2, PALETTE["wood"], PALETTE["woodHi"], PALETTE["woodSh"])

    # 尾镦（铁）
    c.rect(3, 26, 5, 28, PALETTE["iron"])
    c.rect(3, 26, 3, 28, PALETTE["ironSh"])

    # 枪头下方皮缠 + 铁箍
    c.rect(14, 16, 16, 18, PALETTE["leather"])
    c.rect(15, 14, 18, 16, PALETTE["iron"])
    c.rect(15, 14, 15, 16, PALETTE["ironSh"])

    # 叶形枪头
    c.strip(17, 14, 28, 5, 5, PALETTE["bronze"], PALETTE["bronzeHi"], PALETTE["bronzeSh"])
    # 中脊
    c.line(18, 13, 27, 6, PALETTE["bronzeHi"], 1)
    # 倒刺（左右各一）
    c.line(17, 14, 14, 11, PALETTE["bronze"], 2)
    c.line(18, 15, 15, 13, PALETTE["bronzeSh"], 1)
    # 枪尖
    c.put(28, 5, PALETTE["bronzeHi"])
    c.put(29, 4, PALETTE["bronzeHi"])

    # 杆身两道金箍
    c.line(8, 23, 10, 21, PALETTE["gold"], 1)
    c.line(11, 20, 13, 18, PALETTE["gold"], 1)

    c.outline()
    return c


def build_hammer():
    """重锤：粗短木柄 + 方铁锤头，正面加强筋、双金箍、端侧钝面。"""
    c = Canvas()

    # 锤柄（木）+ 握把皮缠
    c.strip(6, 26, 15, 16, 3, PALETTE["wood"], PALETTE["woodHi"], PALETTE["woodSh"])
    c.rect(5, 24, 9, 27, PALETTE["leather"])
    c.line(6, 25, 8, 23, PALETTE["leatherSh"], 1)
    # 柄尾铁帽
    c.rect(4, 25, 7, 28, PALETTE["iron"])
    c.rect(4, 25, 4, 28, PALETTE["ironSh"])

    # 方锤头
    c.rect(15, 7, 27, 17, PALETTE["iron"])
    # 顶面高光 / 右侧暗部 / 底面暗部
    c.rect(16, 8, 26, 8, PALETTE["ironHi"])
    c.rect(27, 8, 27, 16, PALETTE["ironSh"])
    c.rect(16, 16, 27, 16, PALETTE["ironSh"])
    # 正面加强筋
    c.rect(20, 9, 21, 15, PALETTE["ironHi"])
    # 端侧钝面（锤的另一面）
    c.rect(26, 8, 28, 16, PALETTE["ironSh"])
    # 两道金箍
    c.rect(15, 7, 16, 17, PALETTE["gold"])
    c.rect(24, 7, 25, 17, PALETTE["gold"])
    # 铆钉
    c.put(18, 10, PALETTE["ironSh"])
    c.put(18, 14, PALETTE["ironSh"])
    c.put(23, 10, PALETTE["ironSh"])
    c.put(23, 14, PALETTE["ironSh"])

    c.outline()
    return c


def write_png(path, rows, width, height):
    raw = bytearray()
    for row in rows:
        raw.append(0)                     # filter type 0
        for (r, g, b, a) in row:
            raw.extend((r, g, b, a))

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
           + chunk(b"IEND", b""))
    path.write_bytes(png)
    return len(png)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    builders = {"sword": build_sword, "spear": build_spear, "hammer": build_hammer}
    sheets = {}
    side = LOGICAL
    for name, fn in builders.items():
        canvas = fn()
        rows = canvas.rgba_rows()
        size = write_png(OUT / f"g00-weapon-{name}.png", rows, side, side)
        sheets[name] = rows
        print(f"g00-weapon-{name}.png  {side}x{side}  {size} bytes")

    # 横向拼接预览图（文档用），像素再放大 4 倍便于看清细节
    order = ["sword", "spear", "hammer"]
    up = 4

    def dup(row):
        out = []
        for pixel in row:
            out.extend([pixel] * up)
        return out

    merged = []
    for y in range(side):
        row = []
        for name in order:
            row.extend(sheets[name][y])
        row = dup(row)
        for _ in range(up):
            merged.append(row)
    width, height = side * len(order) * up, side * up
    size = write_png(OUT / "g00-preview-weapons.png", merged, width, height)
    print(f"g00-preview-weapons.png  {width}x{height}  {size} bytes")


if __name__ == "__main__":
    main()
