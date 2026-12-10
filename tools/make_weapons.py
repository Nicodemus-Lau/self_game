"""生成三档武器的像素贴图（透明 PNG）。

不依赖第三方库：手写最小的 PNG 编码（zlib + struct）。
运行： .\\runtime\\python.exe -X utf8 tools\\make_weapons.py
输出： assets/weapon-sword.png / weapon-spear.png / weapon-hammer.png（96x96）
       assets/g00-preview-weapons.png（三把横排，384x96，仅供文档预览）
"""

from pathlib import Path
import struct
import zlib

LOGICAL = 24      # 逻辑像素边长
SCALE = 4         # 放大倍数 → 96x96
OUT = Path(__file__).resolve().parent.parent / "assets"

TRANSPARENT = (0, 0, 0, 0)

PALETTE = {
    "outline": (10, 14, 24, 255),
    "steel":   (198, 214, 232, 255),   # 剑身
    "steelHi": (240, 248, 255, 255),   # 剑身高光
    "steelSh": (128, 150, 176, 255),   # 剑身暗部
    "gold":    (232, 196, 106, 255),   # 护手 / 枪尖
    "goldHi":  (255, 236, 168, 255),
    "wood":    (122, 74, 36, 255),     # 枪杆 / 柄
    "woodHi":  (168, 108, 56, 255),
    "woodSh":  (74, 42, 20, 255),
    "iron":    (120, 132, 148, 255),   # 锤头
    "ironHi":  (176, 190, 206, 255),
    "ironSh":  (74, 84, 98, 255),
}


class Canvas:
    """逻辑像素画布，最后按 SCALE 放大并补一圈描边。"""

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

    def rgba_bytes(self):
        """放大成 SCALE 倍，返回 96x96 的 RGBA 行数据。"""
        rows = []
        for y in range(self.size):
            row = []
            for x in range(self.size):
                row.extend([self.px[y][x]] * SCALE)
            for _ in range(SCALE):
                rows.append(row)
        return rows


def build_sword():
    """短剑：剑身 45° 斜置，金色护手 + 木质柄 + 圆头。"""
    c = Canvas()
    c.line(5, 19, 9, 15, PALETTE["wood"], 3)          # 柄
    c.line(5, 19, 7, 17, PALETTE["woodHi"], 1)
    c.rect(3, 20, 5, 22, PALETTE["gold"])             # 圆头
    c.rect(3, 20, 4, 21, PALETTE["goldHi"])
    c.line(5, 14, 12, 21, PALETTE["gold"], 2)         # 护手（垂直于剑身）
    c.line(5, 14, 7, 16, PALETTE["goldHi"], 1)
    c.line(9, 14, 20, 3, PALETTE["steel"], 3)         # 剑身
    c.line(9, 14, 19, 4, PALETTE["steelHi"], 1)       # 沿刃口的高光
    c.line(11, 14, 20, 5, PALETTE["steelSh"], 1)      # 背侧暗部
    c.put(20, 3, PALETTE["steelHi"])                  # 剑尖
    c.put(21, 2, PALETTE["steelHi"])
    c.outline()
    return c


def build_spear():
    """长枪：细长木杆 + 金色叶形枪头 + 尾部配重，整体最长。"""
    c = Canvas()
    c.line(2, 22, 19, 11, PALETTE["wood"], 2)         # 枪杆
    c.line(2, 22, 18, 12, PALETTE["woodHi"], 1)
    c.rect(1, 21, 3, 23, PALETTE["gold"])             # 尾镦
    c.rect(15, 12, 19, 14, PALETTE["gold"])           # 枪箍
    c.line(16, 12, 21, 7, PALETTE["gold"], 4)         # 枪头主体（沿 45° 收尖）
    c.line(17, 12, 21, 8, PALETTE["goldHi"], 1)       # 受光面
    c.line(15, 10, 16, 9, PALETTE["gold"], 2)         # 左侧倒刺
    c.line(19, 12, 20, 11, PALETTE["gold"], 2)        # 右侧倒刺
    c.put(21, 6, PALETTE["goldHi"])                   # 枪尖
    c.put(22, 6, PALETTE["goldHi"])
    c.outline()
    return c


def build_hammer():
    """重锤：粗短木柄 + 方铁锤头，锤头带高光、暗部与两道鎏金箍。"""
    c = Canvas()
    c.line(4, 20, 16, 9, PALETTE["wood"], 3)          # 柄
    c.line(6, 18, 15, 10, PALETTE["woodHi"], 1)       # 柄身一条高光
    c.rect(2, 20, 4, 22, PALETTE["ironSh"])           # 柄尾
    c.rect(13, 4, 21, 12, PALETTE["iron"])            # 锤头主体
    c.rect(14, 5, 20, 5, PALETTE["ironHi"])           # 顶面高光
    c.rect(21, 4, 21, 12, PALETTE["ironSh"])          # 右侧暗部
    c.rect(13, 12, 21, 12, PALETTE["ironSh"])         # 底面暗部
    c.rect(16, 6, 17, 11, PALETTE["ironHi"])          # 中央加强筋
    c.rect(13, 4, 21, 4, PALETTE["gold"])             # 上鎏金箍
    c.rect(13, 12, 21, 12, PALETTE["gold"])           # 下鎏金箍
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
    side = LOGICAL * SCALE
    for name, fn in builders.items():
        canvas = fn()
        rows = canvas.rgba_bytes()
        size = write_png(OUT / f"g00-weapon-{name}.png", rows, side, side)
        sheets[name] = rows
        print(f"g00-weapon-{name}.png  {side}x{side}  {size} bytes")

    # 横向拼接预览图（文档用，方便一眼对比三档），整个像素再放大 2 倍
    order = ["sword", "spear", "hammer"]
    up = 2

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
