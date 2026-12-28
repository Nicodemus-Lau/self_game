// 角色接地层：让角色"站在这片地貌里"，而不是贴在一张平面图上。
//
// 原理是让画面与地图原画发生三处联动，全部由地图自身决定、不写死在角色上：
//   1) 地面光照采样：从原画离线算出一张低分辨率亮度/色温图，角色走到哪就受哪的光；
//   2) 接触阴影 + 地面反光 + 倒影：按该图光源方向、地面亮度和干湿程度调整虚实与强度；
//   3) 大气遮罩与脚步微粒：暗处角色自然沉入场景雾，移动时按地貌扬起对应的碎屑。
//
// 性能约束（沿用本项目既有约定）：
//   - 所有渐变、染色、掩膜都在换图或首次使用时预渲染成小贴图，每帧只做 drawImage；
//   - 禁止每帧 shadowBlur / getImageData / createRadialGradient；
//   - 低配设备自动降级为「阴影 + 环境染色」两档，关闭倒影、轮廓光、微粒与大气遮罩。
//
// 只影响本机画面，不参与服务端判定，不改碰撞、边界、出生点与赛制。
const W = 1600, H = 806, TAU = Math.PI * 2;
const GW = 160, GH = 81;              // 地面光照图分辨率：10px 一格，够用且极廉价
const LEVELS = 4;                     // 角色受光档位，用缓存变体代替逐帧染色

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function A(hex, a) {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function mixHex(a, b, t) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const r = Math.round(((x >> 16) & 255) * (1 - t) + ((y >> 16) & 255) * t);
  const g = Math.round(((x >> 8) & 255) * (1 - t) + ((y >> 8) & 255) * t);
  const c = Math.round((x & 255) * (1 - t) + (y & 255) * t);
  return '#' + ((r << 16) | (g << 8) | c).toString(16).padStart(6, '0');
}
// ---- 六张战场的地貌参数 ----
// light: 指向主光源的单位向量（俯视角里通常偏画面上方）；阴影朝反方向偏移。
// ink: 接触阴影墨色；key: 受光/轮廓光；ambient: 背光面环境色；bounce: 地面反光色。
// fog: 大气雾色；wet: 地面反光/倒影强度；mote: 脚步碎屑色；kind: 碎屑形态。
export const TERRAIN = {
  ember: {
    ink: '#03120e', key: '#9dffe2', ambient: '#0b2b28', bounce: '#3fd6ad', fog: '#07231e',
    light: [-.40, -.92], wet: .62, mote: '#8dffdc', kind: 'spore', soft: .52, haze: .26
  },
  dusk: {
    ink: '#050a1a', key: '#c3d4ff', ambient: '#101a36', bounce: '#5f7fd6', fog: '#0a1530',
    light: [-.22, -.98], wet: .88, mote: '#a9c6ff', kind: 'splash', soft: .38, haze: .30
  },
  frost: {
    ink: '#160b04', key: '#ffd8a0', ambient: '#2a1708', bounce: '#e08a3c', fog: '#1a0f06',
    light: [.30, -.95], wet: .34, mote: '#ffd08a', kind: 'shard', soft: .66, haze: .22
  },
  gold: {
    ink: '#120908', key: '#ffdfba', ambient: '#2a1410', bounce: '#c0553a', fog: '#1c0e0a',
    light: [-.18, -.98], wet: .22, mote: '#ff9e70', kind: 'ash', soft: .76, haze: .24
  },
  blood: {
    ink: '#0c0408', key: '#ffb8ca', ambient: '#1d0a12', bounce: '#a03250', fog: '#12060b',
    light: [.36, -.93], wet: .28, mote: '#ef6a86', kind: 'silk', soft: .72, haze: .28
  },
  duel_arena: {
    // 白宫梦境是冷白大理石，接触阴影要走冷灰蓝，暖棕会在白地面上像一块脏斑。
    ink: '#0b1020', key: '#f2f6ff', ambient: '#1a1e2e', bounce: '#c9d4ee', fog: '#121826',
    light: [-.28, -.96], wet: .50, mote: '#eaf2ff', kind: 'dust', soft: .48, haze: .20
  }
};
const DEFAULT_TERRAIN = TERRAIN.ember;
export const terrainOf = id => TERRAIN[id] || DEFAULT_TERRAIN;

// ---- 惰性资源池：换图时整体失效重建 ----
let doc = null;
function canvas(w, h) {
  if (!doc) doc = typeof document !== 'undefined' ? document : null;
  if (!doc) return null;
  const c = doc.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
let boundKey = '', terrain = DEFAULT_TERRAIN;
let lightMap = null, hazeCanvas = null, shadowSoft = null, shadowCore = null, contactGlow = null;
const tintCache = new Map(), rimCache = new Map(), reflectCache = new Map(), castCache = new Map();
const steps = new Map(), motes = [], ripples = [];

// ---------- 地面光照采样 ----------
// 把原画缩到 160×81 读一次像素，做一次 3×3 均值模糊，得到柔和的「地面亮度图」。
// 亮度再按 p10~p90 拉伸到 0..1，避免整张暗色调原画全部挤在低位区分不出来。
function buildLightMap(ground) {
  const c = canvas(GW, GH);
  if (!c || !ground || !ground.naturalWidth) return null;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(ground, 0, 0, GW, GH);
  let data;
  try { data = g.getImageData(0, 0, GW, GH).data; } catch (_) { return null; }
  const raw = new Float32Array(GW * GH);
  const rr = new Uint8Array(GW * GH), gg = new Uint8Array(GW * GH), bb = new Uint8Array(GW * GH);
  const hist = [];
  for (let i = 0, p = 0; i < raw.length; i++, p += 4) {
    const r = data[p], g0 = data[p + 1], b = data[p + 2];
    rr[i] = r; gg[i] = g0; bb[i] = b;
    raw[i] = (r * .299 + g0 * .587 + b * .114) / 255;
    hist.push(raw[i]);
  }
  hist.sort((a, b) => a - b);
  const lo = hist[Math.floor(hist.length * .10)] ?? 0;
  const hi = Math.max(lo + .06, hist[Math.floor(hist.length * .90)] ?? 1);
  const lum = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) lum[i] = clamp((raw[i] - lo) / (hi - lo), 0, 1);
  // 3×3 均值：让角色跨过砖缝/晶簇边缘时受光平滑过渡，不会一闪一闪。
  const smooth = new Float32Array(lum.length);
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= GH) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= GW) continue;
          s += lum[yy * GW + xx]; n++;
        }
      }
      smooth[y * GW + x] = s / n;
    }
  }
  return { lum: smooth, r: rr, g: gg, b: bb };
}

// 双线性采样逻辑坐标 (0..1600, 0..806)，返回 0..1 的地面亮度。
export function groundLight(x, y) {
  if (!lightMap) return .5;
  const fx = clamp(x / W, 0, 1) * (GW - 1), fy = clamp(y / H, 0, 1) * (GH - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const x1 = Math.min(GW - 1, x0 + 1), y1 = Math.min(GH - 1, y0 + 1);
  const tx = fx - x0, ty = fy - y0, m = lightMap.lum;
  const a = m[y0 * GW + x0] * (1 - tx) + m[y0 * GW + x1] * tx;
  const b = m[y1 * GW + x0] * (1 - tx) + m[y1 * GW + x1] * tx;
  return a * (1 - ty) + b * ty;
}

// ---------- 预渲染贴图 ----------
// 椭圆软阴影：径向渐隐 + 纵向压缩，比实心黑盘更像地面上的影。
function makeBlob(ink, softness, core) {
  const c = canvas(96, 96);
  if (!c) return null;
  const g = c.getContext('2d');
  g.translate(48, 48); g.scale(1, .44);
  const grad = g.createRadialGradient(0, 0, 2, 0, 0, 46);
  grad.addColorStop(0, A(ink, core ? .92 : .72));
  grad.addColorStop(core ? .34 : .52, A(ink, core ? .58 : .34 * (1 - softness * .4)));
  grad.addColorStop(1, A(ink, 0));
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.fill();
  return c;
}
function makeContactGlow(t) {
  const c = canvas(96, 96);
  if (!c) return null;
  const g = c.getContext('2d');
  g.translate(48, 48); g.scale(1, .40);
  const grad = g.createRadialGradient(0, 0, 2, 0, 0, 46);
  grad.addColorStop(0, A(t.bounce, .55));
  grad.addColorStop(.45, A(t.bounce, .18));
  grad.addColorStop(1, A(t.bounce, 0));
  g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 46, 0, TAU); g.fill();
  return c;
}

// 大气遮罩：只在原画本来就暗的区域补雾，越靠画面上方（越远）雾越厚。
// 亮区几乎不受影响，因此不会像盖了一层黑条，也不会遮住机关判定。
function makeHaze(t) {
  const small = canvas(GW, GH);
  if (!small || !lightMap) return null;
  const g = small.getContext('2d');
  const img = g.createImageData(GW, GH);
  const n = parseInt(t.fog.slice(1), 16);
  const fr = (n >> 16) & 255, fg = (n >> 8) & 255, fb = n & 255;
  for (let y = 0; y < GH; y++) {
    const far = 1 - y / (GH - 1);
    for (let x = 0; x < GW; x++) {
      const i = y * GW + x, p = i * 4;
      const dark = clamp((.52 - lightMap.lum[i]) / .52, 0, 1);
      const a = clamp(dark * t.haze + far * far * .055, 0, .42);
      img.data[p] = fr; img.data[p + 1] = fg; img.data[p + 2] = fb;
      img.data[p + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  // 换图时一次性放大到场地尺寸；逐帧只做 1:1 贴一次，避免每帧高质量缩放 130 万像素。
  const big = canvas(W, H);
  if (!big) return small;
  const bg = big.getContext('2d');
  bg.imageSmoothingEnabled = true;
  bg.imageSmoothingQuality = 'low';
  bg.drawImage(small, 0, 0, GW, GH, 0, 0, W, H);
  return big;
}

// 角色环境染色：把地图主光/背光/地面反光烘进精灵缓存，保留原精灵的像素与 alpha。
// level 0..3 由「地面亮度 + 大气透视」共同决定，是让角色走进暗处自然沉下去的关键。
function makeTint(img, t, level) {
  if (!img || !img.naturalWidth) return null;
  const c = canvas(img.naturalWidth, img.naturalHeight);
  if (!c) return null;
  const g = c.getContext('2d'), w = c.width, h = c.height;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  // 顺着光源方向的明暗：朝光面提亮，背光面沉入环境色。
  const lx = t.light[0] * .5 + .5, ly = t.light[1] * .5 + .5;
  const grad = g.createLinearGradient(w * lx, h * ly, w * (1 - lx), h * (1 - ly));
  grad.addColorStop(0, A(t.key, .08 + .05 * level));
  grad.addColorStop(.55, A(t.key, .02));
  grad.addColorStop(1, A(t.ambient, .30 - .06 * level));
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // 下缘地面反光：脚与地面接触的一小截被地面色轻轻回照。
  const bounce = g.createLinearGradient(0, h * .58, 0, h);
  bounce.addColorStop(0, A(t.bounce, 0));
  bounce.addColorStop(1, A(t.bounce, .09 + .05 * level));
  g.fillStyle = bounce; g.fillRect(0, 0, w, h);
  // 远处/暗处偏雾色，形成大气透视，不再需要逐帧叠雾层。
  if (level < 2) {
    g.globalAlpha = (2 - level) * .07;
    g.fillStyle = t.fog; g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
  // 脚底溶入地面：最下缘渐隐，去掉贴片式的硬切边，配合接触阴影像"陷进"地面。
  g.globalCompositeOperation = 'destination-out';
  const sink = g.createLinearGradient(0, h * .87, 0, h);
  sink.addColorStop(0, 'rgba(0,0,0,0)');
  sink.addColorStop(1, 'rgba(0,0,0,.5)');
  g.fillStyle = sink; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return c;
}

// 角色形状投影：把精灵做成带环境色的墨色剪影，并在换图时就压扁、斜切、朝背光侧倒下。
// 斜切变换若逐帧做会走软件渲染慢路径，所以烘焙成一张普通贴图，逐帧只需一次轴对齐 drawImage。
function makeCast(img, t) {
  if (!img || !img.naturalWidth) return null;
  const nw = img.naturalWidth, nh = img.naturalHeight;
  const silhouette = canvas(nw, nh);
  if (!silhouette) return null;
  const sg = silhouette.getContext('2d');
  sg.drawImage(img, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = mixHex(t.ink, t.ambient, .38);
  sg.fillRect(0, 0, nw, nh);
  const skew = t.light[0] * .5;
  const pad = Math.ceil(Math.abs(skew) * nh * .38) + 5;
  const out = canvas(nw + pad * 2, Math.ceil(nh * .38) + 6);
  if (!out) return null;
  const g = out.getContext('2d');
  g.translate(pad, 2);
  g.transform(1, 0, skew, -.38, 0, 0);
  g.drawImage(silhouette, 0, -nh, nw, nh);
  return { img: out, pad, baseW: nw };
}

// 轮廓光：把精灵朝光源方向偏移 2~3px 求差集，得到一圈柔和的外缘光。
// 只在精灵非透明区域外沿出现，画在本体之前，不盖住角色细节。
function makeRim(img, t) {
  if (!img || !img.naturalWidth) return null;
  const pad = 5, w = img.naturalWidth + pad * 2, h = img.naturalHeight + pad * 2;
  const c = canvas(w, h);
  if (!c) return null;
  const g = c.getContext('2d');
  const ox = t.light[0] * 2.6, oy = t.light[1] * 2.6;
  g.drawImage(img, pad + ox, pad + oy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = t.key; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(img, pad, pad);
  g.globalCompositeOperation = 'source-over';
  return { img: c, w, h, pad };
}

// 湿地面倒影：整只角色上下翻转、纵向压缩、向下渐隐，只在脚下延伸一小截。
function makeReflect(tint, t) {
  if (!tint) return null;
  const w = tint.width, h = Math.max(6, Math.round(tint.height * .56));
  const c = canvas(w, h);
  if (!c) return null;
  const g = c.getContext('2d');
  g.save(); g.translate(0, h); g.scale(1, -.56);
  g.drawImage(tint, 0, 0, w, tint.height);
  g.restore();
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(.22, 'rgba(0,0,0,.72)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return c;
}

// ---------- 换图绑定 ----------
// 由主渲染循环每帧调用一次；key 未变化时只做一次字符串比较。
export function bindGround(mapId, ground) {
  const id = mapId && TERRAIN[mapId] ? mapId : 'ember';
  const key = id + ':' + (ground?.naturalWidth || 0) + 'x' + (ground?.naturalHeight || 0);
  if (key === boundKey && lightMap) return;
  const lm = buildLightMap(ground);
  if (!lm) return;
  boundKey = key; terrain = TERRAIN[id]; lightMap = lm;
  tintCache.clear(); rimCache.clear(); reflectCache.clear(); castCache.clear();
  steps.clear(); motes.length = 0; ripples.length = 0;
  shadowSoft = makeBlob(terrain.ink, terrain.soft, false);
  shadowCore = makeBlob(terrain.ink, terrain.soft, true);
  contactGlow = makeContactGlow(terrain);
  hazeCanvas = makeHaze(terrain);
}
export const groundReady = () => !!lightMap;

// 受光档位：地面越亮、位置越靠前（y 越大），角色越"在光里"；
// 暗处与画面远处自动降档，染色缓存里预混了更多环境色与雾色。
function levelAt(x, y) {
  const lit = groundLight(x, y);
  const depth = y / H;
  return clamp(Math.round(lit * 2.4 + depth * 1.5 - .6), 0, LEVELS - 1);
}

// ---------- 每帧：角色接地层（画在角色本体之前，世界坐标） ----------
// lift 表示角色离地程度（翻滚/冲刺/倒地），阴影随之变淡变大，模拟"浮起来"。
export function drawContact(ctx, p, v, x, y, now, lowPower) {
  if (!lightMap) return;
  const t = terrain, lit = groundLight(x, y);
  const persp = .80 + .38 * (y / H);                       // 近大远小的贴地透视
  const lift = p.action === 'dodge' ? .62 : (p.action === 'attack' ? .18 : 0);
  const dx = -t.light[0] * (9 + lift * 15), dy = -t.light[1] * (5 + lift * 9);
  const rx = (23 + lift * 9) * persp, ry = rx * .44;
  const cx = x + dx, cy = y + 2 + dy;

  // 接触阴影 = 大片软外晕 + 脚下小而实的核；核越实越像"压在地面上"。
  ctx.save();
  ctx.globalAlpha = clamp((.30 + .42 * lit) * (1 - lift * .38), .12, .78);
  if (shadowSoft) ctx.drawImage(shadowSoft, cx - rx * 1.45, cy - ry * 1.45, rx * 2.9, ry * 2.9);
  ctx.globalAlpha = clamp((.34 + .46 * lit) * (1 - lift * .5), .10, .82);
  if (shadowCore) ctx.drawImage(shadowCore, cx - rx * .78, cy - ry * .78, rx * 1.56, ry * 1.56);
  ctx.restore();

  if (lowPower) return;

  // 地面反光斑：湿/亮地面在脚下回照一小圈环境色，把角色与地面"焊"在一起。
  const wet = t.wet * (.35 + .65 * lit);
  if (contactGlow && wet > .05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(.14 + wet * .30, 0, .44) * (1 - lift * .6);
    ctx.drawImage(contactGlow, x - rx * .9, y - ry * .9, rx * 1.8, ry * 1.8);
    ctx.restore();
  }

  // 落地/冲刺涟漪：贴地椭圆环，按该图地貌色向外扩。
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i], k = (now - r.at) / r.life;
    if (k >= 1) { ripples.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = (1 - k) * .42 * (.4 + lit * .6);
    ctx.strokeStyle = A(t.bounce, .9); ctx.lineWidth = 1.6 * (1 - k) + .4;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, (10 + k * r.spread) * persp, (4 + k * r.spread * .4) * persp, 0, 0, TAU);
    ctx.stroke(); ctx.restore();
  }

  // 脚步碎屑：移动时按材质扬起孢子/水花/晶尘/灰烬/丝屑/石尘。
  const moving = Math.abs(v?.xv || 0) > 2 || Math.abs((p.y ?? y) - y) > 2;
  const st = steps.get(p.id);
  if (moving && (!st || now - st.at > 105)) {
    steps.set(p.id, { at: now });
    if (motes.length < 64) {
      const n = t.kind === 'splash' ? 3 : 2;
      for (let i = 0; i < n; i++) {
        motes.push({
          x: x + (Math.random() - .5) * 16, y: y + 1 + Math.random() * 4,
          vx: (Math.random() - .5) * (t.kind === 'splash' ? 58 : 34) - (v?.xv || 0) * .06,
          vy: t.kind === 'spore' || t.kind === 'ash' ? -12 - Math.random() * 22 : -Math.random() * 18,
          at: now, life: 320 + Math.random() * 280, size: 1.1 + Math.random() * 1.9,
          kind: t.kind
        });
      }
    }
  }
  // 同一批碎屑共用一次 save/restore，只有需要旋转的碎片才单独保存变换。
  ctx.save(); ctx.fillStyle = t.mote; ctx.strokeStyle = t.mote; ctx.lineWidth = 1;
  for (let i = motes.length - 1; i >= 0; i--) {
    const q = motes[i], k = (now - q.at) / q.life;
    if (k >= 1) { motes.splice(i, 1); continue; }
    const px = q.x + q.vx * k * .34, py = q.y + q.vy * k * .34 + 12 * k * k;
    ctx.globalAlpha = (1 - k) * (.4 + lit * .45);
    if (q.kind === 'shard' || q.kind === 'silk') {
      ctx.save(); ctx.translate(px, py); ctx.rotate(k * 2 + q.x * .1);
      if (q.kind === 'silk') ctx.fillRect(-q.size * 2, -.5, q.size * 4, 1);
      else { ctx.beginPath(); ctx.moveTo(0, -q.size * 1.6); ctx.lineTo(q.size, 0); ctx.lineTo(0, q.size * 1.6); ctx.lineTo(-q.size, 0); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    } else if (q.kind === 'splash') {
      ctx.beginPath(); ctx.arc(px, py, q.size * (1 + k * 2.4), Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(px, py, q.size, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// 动作落地/冲刺时由主渲染器调用，产生一次贴地冲击环。
export function footImpact(x, y, now, spread = 30) {
  if (!lightMap || ripples.length > 14) return;
  ripples.push({ x, y, at: now, life: 420, spread });
}

// ---------- 每帧：角色本体资源（画在 translate/scale 之后） ----------
// 返回该角色当前应使用的染色精灵、轮廓光与倒影，全部来自缓存，不逐帧生成。
export function actorAssets(role, img, x, y, lowPower) {
  if (!lightMap) return { tint: img, rim: null, reflect: null, cast: null, wet: 0, level: 0 };
  const level = levelAt(x, y), key = role + ':' + level;
  let tint = tintCache.get(key);
  if (tint === undefined) { tint = makeTint(img, terrain, level); tintCache.set(key, tint); }
  let cast = castCache.get(role);
  if (cast === undefined) { cast = makeCast(img, terrain); castCache.set(role, cast); }
  let rim = rimCache.get(role);
  if (rim === undefined) { rim = makeRim(img, terrain); rimCache.set(role, rim); }
  if (lowPower) return { tint: tint || img, cast, rim: null, reflect: null, wet: 0, level };
  let reflect = reflectCache.get(key);
  if (reflect === undefined) { reflect = makeReflect(tint, terrain); reflectCache.set(key, reflect); }
  const wet = terrain.wet * (.3 + .7 * groundLight(x, y));
  return { tint: tint || img, cast, rim, reflect, wet, level };
}

// 形状投影：与角色同朝向，压扁成贴地的一片，沿背光方向斜切倒下。
// 在角色 translate/scale 之后调用，使用以脚底为原点的相对坐标。
export function drawCast(ctx, a, w, h, x, y) {
  if (!a?.cast) return;
  const t = terrain, lit = groundLight(x, y), cast = a.cast, s = w / cast.baseW;
  ctx.save();
  ctx.globalAlpha = clamp(.24 + .28 * lit, .20, .52);
  ctx.translate(-t.light[0] * 11, -t.light[1] * 5 + 2);
  ctx.scale(s, s);
  ctx.drawImage(cast.img, -cast.pad, -2);
  ctx.restore();
}

// 倒影画在本体之前、脚下向下延伸；颜色由该图地貌决定，强度随地面亮度变化。
export function drawReflection(ctx, a, w, h) {
  if (!a?.reflect || a.wet < .08) return;
  ctx.save();
  ctx.globalAlpha = clamp(a.wet * .34, 0, .30);
  ctx.drawImage(a.reflect, -w / 2, 0, w, h * .56);
  ctx.restore();
}
export function drawRim(ctx, a, w, h) {
  if (!a?.rim) return;
  const { img, pad } = a.rim, s = w / (a.rim.w - pad * 2);
  ctx.save(); ctx.globalAlpha = .58 + a.level * .06;
  ctx.drawImage(img, -w / 2 - pad * s, -h - pad * s, a.rim.w * s, a.rim.h * s);
  ctx.restore();
}

// ---------- 每帧：场景大气遮罩（底图之后、机关与角色之前） ----------
// 只用一张预渲染的低分辨率贴图拉伸全屏，一次 drawImage。
export function drawAtmosphere(ctx, size, lowPower) {
  if (lowPower || !hazeCanvas || !size) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(hazeCanvas, 0, 0, W, H, 0, 0, size.w, size.h);
  ctx.restore();
}

// 供验收脚本/调试读取：当前地图与采样规模，不参与绘制。
export function groundingInfo() {
  return { key: boundKey, ready: !!lightMap, levels: LEVELS, samples: GW * GH, terrain: !!terrain };
}
