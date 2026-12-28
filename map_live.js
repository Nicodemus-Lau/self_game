// 动态战场层：不在图上叠光效，而是让原画里的环境本身动起来。
// 五张地图参考《空洞骑士》区域美术：
// 1) 绿径·苔原：荧光池水涟漪 + 苔藓蕨叶摆动 + 漂浮孢子与萤火虫；
// 2) 泪城·雨庭：永恒雨幕 + 水洼涟漪 + 远处窗光微弱呼吸；
// 3) 水晶峰·矿洞：晶体脉冲发光 + 矿尘飘浮 + 偶尔落下的碎晶；
// 4) 王国边境·血海：灰烬飘落 + 枯枝摆动 + 感染之海边缘的橙色余烬；
// 5) 深巢·蛛窟：蛛网帘幕摆动 + 暗处红色眼睛闪烁 + 感染脉动；
// 6) 梦境擂台·白宫：柔和圣光脉冲 + 灵尘飘浮 + 金色装饰偶尔闪过。
// 只画在画布上，不参与服务端判定，也不改碰撞、边界与赛制。
const TAU = Math.PI * 2;

// 形变用离屏层：与原图同分辨率，绝不再把动态区域半分辨率放大。
// 原图若升级为 2K，动态区域也同步以 2K 采样，清晰度与静止底图一致。
const scratch = document.createElement('canvas');
const sctx = scratch.getContext('2d');

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 轻度锐化原画：只做一次 3×3 反锐化卷积并缓存，不逐帧处理，也不改变构图。
// 这样地图的砖缝、符文、枝干与熔岩边缘更清楚，动态区域仍使用同一张清晰源图。
let sharpKey = '', sharpSource = null;
function prepareSource(ground, mapId) {
  const iw = ground.naturalWidth, ih = ground.naturalHeight;
  if (!iw || !ih) return ground;
  const key = mapId + ':' + iw + 'x' + ih;
  if (sharpKey === key && sharpSource) return sharpSource;
  const c = document.createElement('canvas');
  c.width = iw; c.height = ih;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(ground, 0, 0);
  try {
    const frame = g.getImageData(0, 0, iw, ih);
    const src = frame.data;
    const out = new Uint8ClampedArray(src);
    const amount = .16, center = 1 + amount * 4;
    for (let y = 1; y < ih - 1; y++) {
      let p = (y * iw + 1) * 4;
      for (let x = 1; x < iw - 1; x++, p += 4) {
        for (let ch = 0; ch < 3; ch++) {
          const i = p + ch;
          out[i] = src[i] * center - amount * (src[i - 4] + src[i + 4] + src[i - iw * 4] + src[i + iw * 4]);
        }
      }
    }
    g.putImageData(new ImageData(out, iw, ih), 0, 0);
  } catch (_) {
    return ground;
  }
  // 让后续函数可以像读取图片一样读取处理后的画布尺寸。
  c.naturalWidth = iw; c.naturalHeight = ih;
  sharpKey = key; sharpSource = c;
  return c;
}

// 把地面的某块椭圆区域按行切片：每行按行号做正弦横向位移并缓慢漂移。
// 切片像素全部来自原画本身，用软椭圆蒙版盖回原位，只产生形变，不产生亮度叠加。
function warpRegion(ctx, ground, now, r, low) {
  const iw = ground.naturalWidth, ih = ground.naturalHeight;
  if (!iw || !ih) return;
  if (scratch.width !== iw || scratch.height !== ih) {
    scratch.width = iw; scratch.height = ih;
  }
  const kx = iw / 1600, ky = ih / 806;
  const cx = r.cx, cy = r.cy, rx = r.rx, ry = r.ry;
  const x1 = clamp(cx - rx, 0, 1600), x2 = clamp(cx + rx, 0, 1600);
  const y1 = clamp(cy - ry, 0, 806), y2 = clamp(cy + ry, 0, 806);
  if (x2 - x1 < 12 || y2 - y1 < 8) return;
  const p1x = Math.floor(x1 * kx), p2x = Math.ceil(x2 * kx);
  const p1y = Math.floor(y1 * ky), p2y = Math.ceil(y2 * ky);
  const pw = p2x - p1x, ph = p2y - p1y;
  if (pw < 4 || ph < 4) return;

  const g = sctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.clearRect(p1x - 2, p1y - 2, pw + 4, ph + 4);

  const t = now / 1000;
  const phase = r.phase || 0;
  const amp = r.amp || 0, speed = r.speed || 2;
  const ampY = r.ampY || 0;

  g.save();
  g.beginPath();
  g.rect(p1x, p1y, pw, ph);
  g.clip();
  // 整块区域只做一次极轻微的整体呼吸位移，不再按行切片。
  // 逐行正弦位移会把原画里细长的竖直元素切成一条条错位的曲线（画面里那些线），
  // 每帧还要做数百次 drawImage，是掉帧的主要来源。
  const dx = amp * .2 * Math.sin(t * speed * .55 + phase);
  const dy = ampY * .12 * Math.sin(t * speed * .4 + phase + 1.35);
  g.drawImage(ground, p1x, p1y, pw, ph,
    p1x + dx * kx, p1y + dy * ky, pw, ph);
  g.restore();

  // 软椭圆蒙版：中央大部分保持全强度，只在最外缘渐隐，避免整片发虚。
  g.globalCompositeOperation = 'destination-in';
  g.save();
  g.translate(cx * kx, cy * ky);
  g.scale(Math.max(1, rx * kx), Math.max(1, ry * ky));
  const inner = r.inner ?? .72;
  const mask = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(inner, 'rgba(0,0,0,.98)');
  mask.addColorStop((inner + 1) * .5, 'rgba(0,0,0,.52)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(-1, -1, 2, 2);
  g.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // 只回贴这一块区域，避免每个动态物体都重复绘制整张 1600×806 画布。
  ctx.drawImage(scratch, p1x, p1y, pw, ph, p1x / kx, p1y / ky, pw / kx, ph / ky);
  ctx.restore();
}

// ---- 原画贴片：火苗 / 圆盘，首次使用时从当前原画裁下并缓存 ----
let patchKey = '', patchItems = [];
function buildPatches(mapId, ground, defs) {
  if (patchKey === mapId && patchItems.length === defs.length) return patchItems;
  const kx = ground.naturalWidth / 1600, ky = ground.naturalHeight / 806;
  patchItems = defs.map(d => {
    const cw = Math.max(6, Math.round(d.w * kx)), ch = Math.max(6, Math.round(d.h * ky));
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const g = c.getContext('2d');
    g.drawImage(ground, (d.ax - d.w / 2) * kx, (d.ay - d.h) * ky, d.w * kx, d.h * ky, 0, 0, cw, ch);
    g.globalCompositeOperation = 'destination-in';
    g.save();
    g.translate(cw / 2, ch * .58);
    g.scale(cw * .55, ch * .58);
    const m = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    m.addColorStop(0, 'rgba(0,0,0,1)');
    m.addColorStop(.6, 'rgba(0,0,0,.95)');
    m.addColorStop(.85, 'rgba(0,0,0,.4)');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = m;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    return { ...d, canvas: c };
  });
  patchKey = mapId;
  return patchItems;
}

// 火苗贴片：以底部为锚点做上下呼吸、左右微摆与斜切，原画火焰自己跳动。
function drawFlamePatch(ctx, patch, now, i) {
  const t = now / 1000;
  const sy = 1.03 + .18 * (.5 + .5 * Math.sin(t * (5.2 + i * .63) + i * 1.9));
  const sx = 1.03 + .08 * Math.sin(t * (4.1 + i * .47) + i * 2.7);
  const skew = .09 * Math.sin(t * (4.8 + i * .71) + i * 1.3);
  ctx.save();
  ctx.translate(patch.ax, patch.ay);
  ctx.transform(sx, 0, skew, sy, 0, 0);
  ctx.drawImage(patch.canvas, -patch.w / 2, -patch.h, patch.w, patch.h);
  ctx.restore();
}

// 圆盘贴片：裁下圆形原画（如某些地图中央的圆台），缓慢自转。
let discKey = '', discItem = null;
function buildDisc(mapId, ground, cx, cy, r) {
  if (discKey === mapId && discItem) return discItem;
  const kx = ground.naturalWidth / 1600, ky = ground.naturalHeight / 806;
  const cw = Math.max(8, Math.round(r * 2 * kx)), ch = Math.max(8, Math.round(r * 2 * ky));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d');
  g.drawImage(ground, (cx - r) * kx, (cy - r) * ky, r * 2 * kx, r * 2 * ky, 0, 0, cw, ch);
  g.globalCompositeOperation = 'destination-in';
  g.save();
  g.translate(cw / 2, ch / 2);
  g.scale(cw * .5, ch * .5);
  const m = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  m.addColorStop(0, 'rgba(0,0,0,1)');
  m.addColorStop(.62, 'rgba(0,0,0,.95)');
  m.addColorStop(.86, 'rgba(0,0,0,.4)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  discItem = { canvas: c, cx, cy, r };
  discKey = mapId;
  return discItem;
}

function drawDisc(ctx, disc, now, spin) {
  ctx.save();
  ctx.translate(disc.cx, disc.cy);
  ctx.rotate(now / 1000 * spin);
  ctx.drawImage(disc.canvas, -disc.r, -disc.r, disc.r * 2, disc.r * 2);
  ctx.restore();
}

// 半透明烟团贴片：火盆与烛火升起的烟是实体烟雾，不用叠加发光。
let smokeSprite = null;
function getSmokeSprite() {
  if (smokeSprite) return smokeSprite;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 4, 48, 48, 48);
  grad.addColorStop(0, 'rgba(72, 60, 55, .52)');
  grad.addColorStop(.55, 'rgba(56, 48, 45, .26)');
  grad.addColorStop(1, 'rgba(44, 40, 39, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  return (smokeSprite = c);
}
function drawSmoke(ctx, sources, now, low) {
  const sprite = getSmokeSprite();
  const per = low ? 2 : 4;
  for (let s = 0; s < sources.length; s++) {
    const [bx, by] = sources[s];
    for (let j = 0; j < per; j++) {
      const seed = s * 13.7 + j * 5.3;
      const life = ((now / 1000) * (.15 + hash(seed) * .06) + j / per + hash(seed * 1.7)) % 1;
      const rise = life * (low ? 150 : 195);
      const spread = 9 + life * 55;
      const x = bx + Math.sin(life * 4.6 + seed) * 26 + (hash(seed * 2.3) - .5) * 18;
      const y = by - rise;
      const a = Math.sin(Math.min(1, life * 1.15) * Math.PI) * (.15 + .1 * hash(seed * 3.1));
      if (a <= .012) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(sprite, x - spread, y - spread * .72, spread * 2, spread * 1.44);
    }
  }
  ctx.globalAlpha = 1;
}

// 液体表面的气泡：鼓起、变色、破裂成圈，都是实体形状，不使用发光混合。
function drawBubbles(ctx, now, spots, low, colors) {
  const t = now / 1000;
  for (let i = 0; i < spots.length; i++) {
    const [bx, by] = spots[i];
    const count = low ? 1 : 2;
    for (let j = 0; j < count; j++) {
      const seed = i * 9.7 + j * 4.3;
      const cycle = (t * (.38 + hash(seed) * .24) + hash(seed * 2.1) + j * .47) % 1;
      const x = bx + Math.sin(t * 2.4 + seed) * 3.5;
      const y = by - cycle * 4;
      const r = 2.5 + cycle * 9;
      const fade = Math.sin(cycle * Math.PI);
      ctx.globalAlpha = fade * .42;
      ctx.fillStyle = colors[0];
      ctx.beginPath(); ctx.ellipse(x, y, r, r * .48, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = fade * .72;
      ctx.strokeStyle = colors[1];
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * .48, 0, Math.PI * 1.08, Math.PI * 1.86); ctx.stroke();
      if (cycle > .76) {
        const burst = (cycle - .76) / .24;
        ctx.globalAlpha = (1 - burst) * .45;
        ctx.beginPath(); ctx.ellipse(x, y, r + burst * 13, (r + burst * 13) * .45, 0, 0, TAU); ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- 绿径·苔原：荧光池水涟漪、苔藓呼吸与漂浮孢子 ----------
function drawEmber(ctx, ground, now, low) {
  // 中心圆台四周的荧光池水：原画像素双向波动并缓慢流淌。
  warpRegion(ctx, ground, now, { cx: 170, cy: 420, rx: 205, ry: 345, amp: 6.4, ampY: 3.8, freq: .085, speed: 2.6, driftX: 22, driftY: 6, band: 5, phase: 0 }, low);
  warpRegion(ctx, ground, now, { cx: 1430, cy: 420, rx: 205, ry: 345, amp: 6.4, ampY: 3.8, freq: .085, speed: 2.6, driftX: 22, driftY: 6, band: 5, phase: 2.1 }, low);
  warpRegion(ctx, ground, now, { cx: 800, cy: 715, rx: 500, ry: 115, amp: 6.8, ampY: 4.0, freq: .095, speed: 2.8, driftX: 28, driftY: 4, band: 5, phase: 4.2 }, low);
  warpRegion(ctx, ground, now, { cx: 800, cy: 88, rx: 470, ry: 95, amp: 5.4, ampY: 3.2, freq: .1, speed: 2.4, driftX: 24, driftY: 4, band: 5, phase: 1.1 }, low);
  // 池水里的荧光鼓泡：小范围原画快速涌动。
  warpRegion(ctx, ground, now, { cx: 236, cy: 520, rx: 34, ry: 19, amp: 4.4, ampY: 3.2, freq: .24, speed: 4.0, band: 4, phase: .4 }, low);
  warpRegion(ctx, ground, now, { cx: 1288, cy: 356, rx: 32, ry: 18, amp: 4.2, ampY: 3.0, freq: .26, speed: 4.3, band: 4, phase: 1.7 }, low);
  warpRegion(ctx, ground, now, { cx: 620, cy: 706, rx: 38, ry: 17, amp: 4.0, ampY: 2.8, freq: .23, speed: 3.8, band: 4, phase: 3.0 }, low);
  // 边缘苔藓与蕨类随微风摆动。
  warpRegion(ctx, ground, now, { cx: 320, cy: 250, rx: 180, ry: 130, mode: 'sway', amp: 6.4, ampY: 1.8, freq: .028, speed: 1.3, band: 5, inner: .46, phase: .9 }, low);
  warpRegion(ctx, ground, now, { cx: 1280, cy: 250, rx: 180, ry: 130, mode: 'sway', amp: 6.4, ampY: 1.8, freq: .028, speed: 1.3, band: 5, inner: .46, phase: 3.1 }, low);

  drawBubbles(ctx, now, [[236,520],[1288,356],[620,706],[170,260],[1430,580],[440,716],[1160,96]], low, ['#0a4a44','#4affd8']);

  // 从池水中升起的荧光孢子（实体粒子，非光晕）。
  const n = low ? 12 : 30;
  for (let i = 0; i < n; i++) {
    const sp = 18 + (i % 5) * 12;
    const y = 832 - ((now * sp / 1000 + hash(i * 7.7) * 880) % 870);
    const life = (832 - y) / 870;
    const fade = Math.min(1, life / .16) * Math.min(1, (1 - life) / .3);
    let x = hash(i * 3.1) * 1600 + Math.sin(now / (900 + i * 40) + i) * 34 + (i % 3 ? (hash(i * 5.9) - .5) * 150 : 0);
    x = ((x % 1640) + 1640) % 1640 - 20;
    ctx.globalAlpha = fade * (.3 + .4 * hash(i * 1.3));
    ctx.fillStyle = i % 3 === 0 ? '#7afff0' : (i % 3 === 1 ? '#4ae8c4' : '#26d8a8');
    ctx.beginPath();
    ctx.arc(x, y, 1.2 + hash(i * 9.1) * 1.7, 0, TAU);
    ctx.fill();
  }
  // 萤火虫：少量明亮的游荡光点，缓慢飘行。
  const flies = low ? 4 : 9;
  for (let i = 0; i < flies; i++) {
    const t = now / 1000;
    const cx = 200 + hash(i * 2.3) * 1200 + Math.sin(t * .4 + i * 1.7) * 80;
    const cy = 120 + hash(i * 5.1) * 500 + Math.cos(t * .3 + i * 2.3) * 60;
    const pulse = .5 + .5 * Math.sin(t * 4 + i * 1.5);
    ctx.globalAlpha = .35 + .45 * pulse;
    ctx.fillStyle = '#9ffff0';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2 + pulse * 1.2, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// 雨丝：斜向雨幕实体线条，不是发光叠加。泪城的永恒雨。
function drawRain(ctx, now, low, angle, count, color) {
  const t = now / 1000;
  ctx.strokeStyle = color || 'rgba(150,180,230,.35)';
  ctx.lineWidth = 1.1;
  const n = low ? Math.round(count * .45) : count;
  for (let i = 0; i < n; i++) {
    const sp = 380 + hash(i * 3.7) * 260;
    const cycle = ((t * sp + hash(i * 5.1) * 900) % 900);
    const y = cycle - 40;
    const baseX = hash(i * 7.3) * 1700 - 50;
    const x = baseX + Math.sin(angle) * y * .6;
    const yy = y + Math.cos(angle) * (y * .02);
    const len = 12 + hash(i * 11.3) * 18;
    const fade = Math.min(1, y / 50) * Math.min(1, (840 - y) / 120);
    if (fade < .05) continue;
    ctx.globalAlpha = (.2 + .35 * hash(i * 4.1)) * fade;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + Math.sin(angle) * len, yy + Math.cos(angle) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- 泪城·雨庭：永恒雨幕、水洼涟漪与窗光闪烁 ----------
function drawDusk(ctx, ground, now, low) {
  // 两侧与底部的夜雾：原画云气缓慢平移并起伏。
  warpRegion(ctx, ground, now, { cx: 160, cy: 420, rx: 260, ry: 340, amp: 3.6, ampY: 2.0, freq: .06, speed: 1.2, driftX: 42, driftY: 12, band: 6, driftSpeed: .24 }, low);
  warpRegion(ctx, ground, now, { cx: 1440, cy: 420, rx: 260, ry: 340, amp: 3.6, ampY: 2.0, freq: .06, speed: 1.2, driftX: 42, driftY: 12, band: 6, driftSpeed: .24, phase: 2.4 }, low);
  warpRegion(ctx, ground, now, { cx: 800, cy: 730, rx: 560, ry: 95, amp: 3.4, ampY: 1.9, freq: .07, speed: 1.4, driftX: 48, driftY: 6, band: 6, driftSpeed: .22, phase: 4.0 }, low);
  // 石庭积水处的倒影被雨打皱：小范围原画涟漪。
  warpRegion(ctx, ground, now, { cx: 590, cy: 300, rx: 64, ry: 32, amp: 4.2, ampY: 2.8, freq: .13, speed: 2.2, band: 4, phase: .6 }, low);
  warpRegion(ctx, ground, now, { cx: 1032, cy: 468, rx: 58, ry: 28, amp: 4.0, ampY: 2.6, freq: .14, speed: 2.4, band: 4, phase: 2.2 }, low);
  warpRegion(ctx, ground, now, { cx: 692, cy: 612, rx: 66, ry: 30, amp: 4.0, ampY: 2.5, freq: .12, speed: 2.1, band: 4, phase: 3.7 }, low);
  warpRegion(ctx, ground, now, { cx: 1150, cy: 182, rx: 60, ry: 28, amp: 3.8, ampY: 2.5, freq: .13, speed: 2.3, band: 4, phase: 5.1 }, low);
  // 远处窗光位置的微弱呼吸。
  warpRegion(ctx, ground, now, { cx: 800, cy: 80, rx: 200, ry: 50, amp: 2.2, ampY: 1.0, freq: .04, speed: .6, driftX: 6, driftY: 2, band: 6, driftSpeed: .12, phase: .8 }, low);

  // 永恒雨幕：两层雨丝，远层细密慢、近层稀疏快。
  drawRain(ctx, now, low, .12, 90, 'rgba(130,160,220,.28)');
  drawRain(ctx, now, low, .12, 40, 'rgba(180,210,255,.4)');

  // 水洼溅起的涟漪环：在积水处周期性扩散。
  const t = now / 1000;
  const ripples = [[590,300],[1032,468],[692,612],[1150,182],[440,680],[900,250]];
  ctx.strokeStyle = 'rgba(160,200,255,.3)';
  for (let i = 0; i < ripples.length; i++) {
    const [rx, ry] = ripples[i];
    for (let j = 0; j < 2; j++) {
      const cycle = (t * .6 + hash(i * 3.7 + j * 5.3)) % 1;
      const r = cycle * 22;
      const fade = (1 - cycle) * .5;
      if (fade < .02) continue;
      ctx.globalAlpha = fade;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(rx, ry, r, r * .4, 0, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 远处偶尔飘落的残叶。
  const n = low ? 4 : 10;
  for (let i = 0; i < n; i++) {
    const sp = 22 + hash(i * 2.7) * 28;
    const y = ((now * sp / 1000 + hash(i * 5.1) * 860) % 860) - 24;
    const x = ((hash(i * 8.3) * 1680 + (now / 1000) * 30 + Math.sin(now / (1200 + i * 55) + i) * 72) % 1680) - 40;
    ctx.globalAlpha = (.18 + .18 * hash(i * 3.3)) * Math.min(1, (y + 24) / 60) * Math.min(1, (840 - y) / 140);
    ctx.fillStyle = i % 3 ? '#5a6a9a' : '#7888b8';
    ctx.beginPath();
    ctx.ellipse(x, y, 3.0 + hash(i * 4.7) * 1.5, 1.3, now / (900 + i * 80) + i, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- 水晶峰·矿洞：晶体脉冲发光、矿尘飘浮与晶面闪烁 ----------
function drawFrost(ctx, ground, now, low) {
  // 中心矿洞地面：双向波动与轻微漂移，像地底深处的微震。
  warpRegion(ctx, ground, now, { cx: 800, cy: 355, rx: 330, ry: 215, amp: 3.8, ampY: 2.8, freq: .1, speed: 1.6, driftX: 14, driftY: 6, band: 5, driftSpeed: .26 }, low);
  // 四角与底部的岩尘云雾：像矿洞深处扬起的尘雾缓慢涌移。
  warpRegion(ctx, ground, now, { cx: 250, cy: 130, rx: 300, ry: 170, amp: 3.2, ampY: 1.8, freq: .05, speed: 1.0, driftX: 32, driftY: 9, band: 6, driftSpeed: .21 }, low);
  warpRegion(ctx, ground, now, { cx: 1350, cy: 130, rx: 300, ry: 170, amp: 3.2, ampY: 1.8, freq: .05, speed: 1.0, driftX: 36, driftY: 9, band: 6, driftSpeed: .19, phase: 2.6 }, low);
  warpRegion(ctx, ground, now, { cx: 800, cy: 720, rx: 620, ry: 105, amp: 3.8, ampY: 2.2, freq: .06, speed: 1.2, driftX: 44, driftY: 6, band: 6, driftSpeed: .22, phase: 4.4 }, low);
  // 晶簇位置的微弱呼吸形变：原画晶体随光脉冲微微胀缩。
  warpRegion(ctx, ground, now, { cx: 560, cy: 280, rx: 50, ry: 40, amp: 2.4, ampY: 1.6, freq: .15, speed: 1.8, band: 4, phase: .3 }, low);
  warpRegion(ctx, ground, now, { cx: 1040, cy: 440, rx: 48, ry: 38, amp: 2.2, ampY: 1.4, freq: .16, speed: 2.0, band: 4, phase: 1.9 }, low);
  warpRegion(ctx, ground, now, { cx: 720, cy: 580, rx: 52, ry: 36, amp: 2.6, ampY: 1.8, freq: .14, speed: 1.7, band: 4, phase: 3.5 }, low);
  warpRegion(ctx, ground, now, { cx: 1100, cy: 200, rx: 46, ry: 34, amp: 2.2, ampY: 1.4, freq: .17, speed: 1.9, band: 4, phase: 5.0 }, low);

  const t = now / 1000;

  // 晶体脉冲发光：在晶簇位置周期性亮起琥珀色光点，像晶脉跳动。
  const crystals = [[560,280],[1040,440],[720,580],[1100,200],[380,520],[1280,180],[880,640],[260,380]];
  for (let i = 0; i < crystals.length; i++) {
    const [cx, cy] = crystals[i];
    const pulse = .5 + .5 * Math.sin(t * (1.6 + i * .3) + i * 1.4);
    const fade = .15 + .4 * pulse;
    ctx.globalAlpha = fade;
    ctx.fillStyle = i % 2 ? '#ffb347' : '#ffd070';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5 + pulse * 3, 0, TAU);
    ctx.fill();
    // 晶面偶尔闪过一道亮线。
    if (pulse > .92) {
      ctx.globalAlpha = (pulse - .92) * 12 * .6;
      ctx.strokeStyle = '#fff5d0';
      ctx.lineWidth = 1.6;
      const ang = i * 1.3 + t * .5;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * 10, cy - Math.sin(ang) * 8);
      ctx.lineTo(cx + Math.cos(ang) * 14, cy + Math.sin(ang) * 11);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 漂浮的矿尘与晶体碎屑：琥珀色微粒在矿洞中缓慢飘浮。
  const n = low ? 18 : 50;
  for (let i = 0; i < n; i++) {
    const sp = 8 + hash(i * 2.2) * 16;
    const y = ((now * sp / 1000 + hash(i * 3.9) * 880) % 880) - 30;
    const drift = Math.sin(now / (1400 + i * 60) + i) * 30;
    const x = ((hash(i * 7.1) * 1660 + drift) % 1660) - 30;
    const twinkle = .5 + .5 * Math.sin(t * 3 + i * 2.1);
    ctx.globalAlpha = (.15 + .3 * twinkle) * (.5 + .5 * hash(i * 5.1));
    ctx.fillStyle = i % 4 === 0 ? '#ffd070' : (i % 4 === 1 ? '#ffb347' : '#a07840');
    ctx.beginPath();
    ctx.arc(x, y, 0.9 + hash(i * 5.1) * 1.2, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 偶尔落下的碎晶：从上方掉落的较大晶体碎片。
  const shards = low ? 3 : 8;
  for (let i = 0; i < shards; i++) {
    const sp = 50 + hash(i * 4.3) * 40;
    const y = ((now * sp / 1000 + hash(i * 6.7) * 860) % 860) - 20;
    const x = hash(i * 9.1) * 1600 + Math.sin(now / (1100 + i * 50) + i) * 20;
    const fade = Math.min(1, y / 40) * Math.min(1, (800 - y) / 100);
    if (fade < .05) continue;
    ctx.globalAlpha = .4 * fade;
    ctx.fillStyle = '#ffc870';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(now / (400 + i * 80) + i * 1.7);
    ctx.beginPath();
    ctx.moveTo(0, -3); ctx.lineTo(2, 0); ctx.lineTo(0, 3); ctx.lineTo(-2, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---------- 王国边境·血海：灰烬飘落、枯枝摆动与感染余烬 ----------
function drawGold(ctx, ground, now, low) {
  // 四周枯树与荒地边缘：按行缓慢摆动并轻微起伏，像被风带动。
  warpRegion(ctx, ground, now, { cx: 220, cy: 130, rx: 280, ry: 180, mode: 'sway', amp: 8.0, ampY: 2.4, freq: .022, speed: 1.4, band: 6, inner: .5 }, low);
  warpRegion(ctx, ground, now, { cx: 1380, cy: 130, rx: 280, ry: 180, mode: 'sway', amp: 8.0, ampY: 2.4, freq: .022, speed: 1.4, band: 6, inner: .5, phase: 1.8 }, low);
  warpRegion(ctx, ground, now, { cx: 220, cy: 640, rx: 280, ry: 190, mode: 'sway', amp: 8.2, ampY: 2.4, freq: .02, speed: 1.3, band: 6, inner: .5, phase: 3.3 }, low);
  warpRegion(ctx, ground, now, { cx: 1380, cy: 640, rx: 280, ry: 190, mode: 'sway', amp: 8.2, ampY: 2.4, freq: .02, speed: 1.3, band: 6, inner: .5, phase: 4.9 }, low);
  // 两侧感染之海的余烬云缓慢横移。
  warpRegion(ctx, ground, now, { cx: 120, cy: 420, rx: 180, ry: 320, amp: 3.4, ampY: 1.6, freq: .05, speed: 1.0, driftX: 18, driftY: 8, band: 6, driftSpeed: .18, phase: .7 }, low);
  warpRegion(ctx, ground, now, { cx: 1480, cy: 420, rx: 180, ry: 320, amp: 3.4, ampY: 1.6, freq: .05, speed: 1.0, driftX: 18, driftY: 8, band: 6, driftSpeed: .18, phase: 2.9 }, low);
  // 底部感染血海的微弱波动。
  warpRegion(ctx, ground, now, { cx: 800, cy: 730, rx: 560, ry: 90, amp: 4.2, ampY: 2.0, freq: .08, speed: 1.4, driftX: 24, driftY: 4, band: 6, driftSpeed: .2, phase: 4.1 }, low);
  // 顶部灰烬云层缓慢起伏。
  warpRegion(ctx, ground, now, { cx: 800, cy: 60, rx: 520, ry: 74, amp: 3.2, ampY: 1.4, freq: .07, speed: 1.0, driftX: 24, driftY: 3, band: 6, driftSpeed: .16, phase: 1.5 }, low);

  const t = now / 1000;

  // 感染之海边缘的橙色感染光点：周期性脉冲。
  const edges = [[80,300],[80,500],[1520,300],[1520,500],[300,730],[1300,730]];
  for (let i = 0; i < edges.length; i++) {
    const [ex, ey] = edges[i];
    const pulse = .5 + .5 * Math.sin(t * (1.2 + i * .25) + i * 1.8);
    ctx.globalAlpha = .2 + .35 * pulse;
    ctx.fillStyle = '#ff6a3c';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.5 + pulse * 4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 飘落的灰烬：大量小灰白粒子斜向飘落，带风向。
  const n = low ? 28 : 75;
  ctx.fillStyle = '#c0b8a8';
  for (let i = 0; i < n; i++) {
    const sp = 30 + hash(i * 2.2) * 36;
    const y = ((now * sp / 1000 + hash(i * 3.9) * 880) % 880) - 30;
    const wind = (now / 1000) * (i % 4 ? 18 : 32);
    const x = ((hash(i * 7.1) * 1660 + wind + Math.sin(now / (700 + i * 31) + i) * 26) % 1660) - 30;
    const fade = Math.min(1, (y + 30) / 60) * Math.min(1, (840 - y) / 120);
    ctx.globalAlpha = (.25 + .25 * hash(i * 5.1)) * fade;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + hash(i * 5.1) * 1.0, 0, TAU);
    ctx.fill();
  }
  // 少量较大的余烬：暗红/橙色发光粒子。
  const embers = low ? 5 : 14;
  for (let i = 0; i < embers; i++) {
    const sp = 16 + hash(i * 4.1) * 22;
    const y = 826 - ((now * sp / 1000 + hash(i * 5.7) * 860) % 860);
    const life = (826 - y) / 860;
    const fade = Math.min(1, life / .2) * Math.min(1, (1 - life) / .25);
    let x = hash(i * 6.3) * 1600 + Math.sin(now / (1300 + i * 80) + i * 1.3) * 60;
    x = ((x % 1640) + 1640) % 1640 - 20;
    ctx.globalAlpha = fade * (.3 + .4 * hash(i * 8.1));
    ctx.fillStyle = i % 3 ? '#ff6a3c' : '#ff8848';
    ctx.beginPath();
    ctx.arc(x, y, 1.2 + hash(i * 7.3) * 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- 深巢·蛛窟：蛛网摆动、暗处红眼闪烁与感染脉动 ----------
function drawBlood(ctx, ground, now, low) {
  // 中央巢穴地面：原画像素双向波动并缓慢回流。
  warpRegion(ctx, ground, now, { cx: 800, cy: 450, rx: 420, ry: 270, amp: 7.4, ampY: 4.4, freq: .09, speed: 2.4, driftX: 28, driftY: 10, band: 5 }, low);
  // 四周蛛网与暗影植被：缓慢涌移摆动。
  warpRegion(ctx, ground, now, { cx: 160, cy: 460, rx: 230, ry: 330, amp: 3.6, ampY: 1.8, freq: .06, speed: 1.0, driftX: 16, driftY: 8, band: 6, driftSpeed: .2 }, low);
  warpRegion(ctx, ground, now, { cx: 1440, cy: 460, rx: 230, ry: 330, amp: 3.6, ampY: 1.8, freq: .06, speed: 1.0, driftX: 16, driftY: 8, band: 6, driftSpeed: .2, phase: 2.4 }, low);
  warpRegion(ctx, ground, now, { cx: 800, cy: 730, rx: 590, ry: 100, amp: 4.0, ampY: 1.8, freq: .08, speed: 1.2, driftX: 20, driftY: 4, band: 6, driftSpeed: .18, phase: 4.1 }, low);
  // 顶部暗影洞顶缓慢起伏。
  warpRegion(ctx, ground, now, { cx: 800, cy: 60, rx: 520, ry: 74, amp: 3.2, ampY: 1.4, freq: .07, speed: .9, driftX: 20, driftY: 3, band: 6, driftSpeed: .16, phase: 1.5 }, low);
  // 两侧蛛网帘幕随气流轻摆。
  warpRegion(ctx, ground, now, { cx: 320, cy: 250, rx: 180, ry: 130, mode: 'sway', amp: 6.4, ampY: 1.8, freq: .028, speed: 1.3, band: 5, inner: .46, phase: .9 }, low);
  warpRegion(ctx, ground, now, { cx: 1280, cy: 250, rx: 180, ry: 130, mode: 'sway', amp: 6.4, ampY: 1.8, freq: .028, speed: 1.3, band: 5, inner: .46, phase: 3.1 }, low);
  // 巢穴里的感染鼓泡：小范围原画快速翻涌。
  warpRegion(ctx, ground, now, { cx: 640, cy: 420, rx: 46, ry: 22, amp: 4.2, ampY: 3.2, freq: .2, speed: 3.8, band: 4, phase: .3 }, low);
  warpRegion(ctx, ground, now, { cx: 944, cy: 468, rx: 42, ry: 20, amp: 4.0, ampY: 3.0, freq: .22, speed: 4.1, band: 4, phase: 1.9 }, low);
  warpRegion(ctx, ground, now, { cx: 780, cy: 558, rx: 48, ry: 21, amp: 3.8, ampY: 2.8, freq: .21, speed: 3.6, band: 4, phase: 3.5 }, low);

  drawBubbles(ctx, now, [[640,420],[944,468],[780,558],[540,490],[1100,520]], low, ['#2a0814','#c43c5a']);

  const t = now / 1000;

  // 暗处闪烁的红色眼睛：在边缘暗影中周期性亮起再熄灭。
  const eyeSpots = [
    [120,200],[120,380],[120,560],[1480,200],[1480,380],[1480,560],
    [260,100],[1340,100],[260,700],[1340,700],[80,420],[1520,420]
  ];
  for (let i = 0; i < eyeSpots.length; i++) {
    const [ex, ey] = eyeSpots[i];
    // 每只眼睛有自己的呼吸周期，大部分时间闭着。
    const cycle = (t * (.25 + hash(i * 3.7) * .2) + hash(i * 7.3)) % 1;
    const open = cycle > .7 && cycle < .95;
    if (!open) continue;
    const fade = Math.sin((cycle - .7) / .25 * Math.PI);
    // 一对眼睛：两个小红点。
    ctx.globalAlpha = fade * .85;
    ctx.fillStyle = '#ff3a3a';
    ctx.beginPath();
    ctx.arc(ex - 3, ey, 1.8, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 3, ey, 1.8, 0, TAU);
    ctx.fill();
    // 微弱的红色光晕。
    ctx.globalAlpha = fade * .2;
    ctx.beginPath();
    ctx.arc(ex, ey, 6, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 感染脉动：暗紫色光点在巢穴中周期性闪烁。
  const pulseSpots = [[640,420],[944,468],[780,558],[1016,356],[540,490],[1100,520]];
  for (let i = 0; i < pulseSpots.length; i++) {
    const [px, py] = pulseSpots[i];
    const pulse = .5 + .5 * Math.sin(t * (1.4 + i * .3) + i * 1.2);
    ctx.globalAlpha = .15 + .3 * pulse;
    ctx.fillStyle = '#8a2448';
    ctx.beginPath();
    ctx.arc(px, py, 3 + pulse * 4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 上升的感染孢子和灰尘（实体粒子）。
  const n = low ? 10 : 26;
  for (let i = 0; i < n; i++) {
    const sp = 14 + hash(i * 2.1) * 22;
    const y = 826 - ((now * sp / 1000 + hash(i * 4.9) * 860) % 860);
    const life = (826 - y) / 860;
    const fade = Math.min(1, life / .2) * Math.min(1, (1 - life) / .25);
    let x = hash(i * 6.3) * 1600 + Math.sin(now / (1400 + i * 80) + i * 1.3) * 60;
    x = ((x % 1640) + 1640) % 1640 - 20;
    ctx.globalAlpha = fade * (.25 + .35 * hash(i * 8.1));
    ctx.fillStyle = i % 4 === 0 ? '#c43c5a' : (i % 4 === 1 ? '#6a2030' : '#3a1820');
    ctx.beginPath();
    ctx.arc(x, y, 1.0 + hash(i * 7.3) * 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------- 梦境擂台·白宫：柔和微光、灵尘飘浮与圣洁雾气 ----------
function drawDuel(ctx, ground, now, low) {
  // 四周梦境雾气缓慢漂移。
  warpRegion(ctx, ground, now, { cx: 150, cy: 400, rx: 210, ry: 360, amp: 3.0, ampY: 1.4, freq: .05, speed: .8, driftX: 14, driftY: 6, band: 6, driftSpeed: .14 }, low);
  warpRegion(ctx, ground, now, { cx: 1450, cy: 400, rx: 210, ry: 360, amp: 3.0, ampY: 1.4, freq: .05, speed: .8, driftX: 14, driftY: 6, band: 6, driftSpeed: .14, phase: 2.3 }, low);
  // 头顶圣光穹顶极缓慢起伏。
  warpRegion(ctx, ground, now, { cx: 800, cy: 60, rx: 520, ry: 88, amp: 2.4, ampY: 1.2, freq: .06, speed: .7, driftX: 18, driftY: 3, band: 6, driftSpeed: .12, phase: 1.2 }, low);
  // 底部梦境云海缓慢涌动。
  warpRegion(ctx, ground, now, { cx: 800, cy: 730, rx: 560, ry: 95, amp: 3.2, ampY: 1.6, freq: .06, speed: .9, driftX: 22, driftY: 4, band: 6, driftSpeed: .14, phase: 4.0 }, low);
  // 中央圣殿地面的微弱呼吸。
  warpRegion(ctx, ground, now, { cx: 800, cy: 400, rx: 280, ry: 180, amp: 2.0, ampY: 1.2, freq: .08, speed: .6, driftX: 4, driftY: 2, band: 6, driftSpeed: .1, phase: .8 }, low);

  const t = now / 1000;

  // 柔和的圣光脉冲：中央位置周期性泛起微光。
  const pulse = .5 + .5 * Math.sin(t * .8);
  ctx.globalAlpha = .06 + .08 * pulse;
  const grad = ctx.createRadialGradient(800, 400, 50, 800, 400, 300);
  grad.addColorStop(0, 'rgba(255,250,230,.4)');
  grad.addColorStop(1, 'rgba(255,250,230,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(800, 400, 300, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 飘浮的灵尘：白色/淡金色微粒在梦境中缓慢飘浮。
  const n = low ? 14 : 38;
  for (let i = 0; i < n; i++) {
    const sp = 6 + hash(i * 2.2) * 14;
    const y = ((now * sp / 1000 + hash(i * 3.9) * 880) % 880) - 30;
    const drift = Math.sin(now / (1600 + i * 70) + i) * 40;
    const x = ((hash(i * 7.1) * 1660 + drift + (now / 1000) * 8) % 1660) - 30;
    const twinkle = .5 + .5 * Math.sin(t * 2 + i * 2.1);
    ctx.globalAlpha = (.2 + .35 * twinkle) * (.6 + .4 * hash(i * 5.1));
    ctx.fillStyle = i % 3 === 0 ? '#fff5d0' : (i % 3 === 1 ? '#f0e6c8' : '#ffffff');
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + hash(i * 5.1) * 1.3, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 偶尔闪过的金色装饰光芒：在边缘金饰位置一闪而过。
  const trims = [[400,100],[1200,100],[400,700],[1200,700],[800,50],[800,750]];
  for (let i = 0; i < trims.length; i++) {
    const [tx, ty] = trims[i];
    const cycle = (t * (.3 + hash(i * 4.1) * .2) + hash(i * 7.7)) % 1;
    if (cycle > .9) {
      const flash = (cycle - .9) * 10;
      ctx.globalAlpha = flash * .5;
      ctx.fillStyle = '#fff0c0';
      ctx.beginPath();
      ctx.arc(tx, ty, 2 + flash * 3, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

const LIVE = {
  ember: drawEmber,
  dusk: drawDusk,
  frost: drawFrost,
  gold: drawGold,
  blood: drawBlood,
  duel_arena: drawDuel
};

// 入口：环境背景按 30fps 缓存，战斗角色仍由主渲染器按屏幕刷新率绘制。
// 缓存画布与原图同分辨率，既保留清晰度，也避免每帧重复计算所有形变。
const liveFrame = document.createElement('canvas');
const liveCtx = liveFrame.getContext('2d');
let liveKey = '', liveAt = -Infinity;
export function drawLiveMap(ctx, ground, mapId, now, lowPower, size) {
  const W = size.w, H = size.h;
  const source = prepareSource(ground, mapId || 'map');
  const iw = source.naturalWidth, ih = source.naturalHeight;
  const key = mapId + ':' + iw + 'x' + ih;
  const interval = lowPower ? 66 : 33;
  if (liveFrame.width !== iw || liveFrame.height !== ih) {
    liveFrame.width = iw; liveFrame.height = ih;
    liveAt = -Infinity;
  }
  if (key !== liveKey || now < liveAt || now - liveAt >= interval) {
    liveCtx.setTransform(1, 0, 0, 1, 0, 0);
    liveCtx.globalAlpha = 1;
    liveCtx.globalCompositeOperation = 'source-over';
    liveCtx.imageSmoothingEnabled = true;
    liveCtx.imageSmoothingQuality = 'high';
    liveCtx.drawImage(source, 0, 0);
    const fn = mapId && LIVE[mapId];
    if (fn) {
      liveCtx.save();
      liveCtx.scale(iw / 1600, ih / 806);
      fn(liveCtx, source, now, lowPower);
      liveCtx.restore();
    }
    liveKey = key; liveAt = now;
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(liveFrame, 0, 0, iw, ih, 0, 0, W, H);
  ctx.restore();
}
