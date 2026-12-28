// 1V1 专属 Three.js 角色层 —— 按 assets/heroes/hero-0..5.jpg 六张设定图重做的"剪影挤出"立体建模版。
// 造型思路：把参考图里最有辨识度的平面剪影（面具、头冠、披风、武器刃身）直接挤出成有厚度的 3D 件，
// 再叠分段盔甲、肢体与布褶；每个角色外圈带自己的彩色轮廓光（红/紫/金/青/蓝/冰白），还原参考图描边。
const THREE = window.THREE;

// 身体骨架的关键尺寸（本地单位，脚底 y=0，正面朝镜头 +z）
const HIP_Y = 30;
const SHO_Y = 52;
const HEAD_Y = 54;
// 整体缩放：面具顶约 115px，和 2D 层头顶血条（高 114）对得上
const BIG = 1.5;

// 六个角色的配色与轮廓光
const ROLE_CFG = [
  { armor: 0x161923, lite: 0x303648, dark: 0x090b12, trim: 0xc01c28, cape: 0xbe1822, capeDark: 0x5e0d14, rim: 0xff4a52, eye: 0x000000, weapon: 'greatsword', fx: 'fire' },
  { armor: 0x130e1c, lite: 0x2a1e3a, dark: 0x07050c, trim: 0x8f3ed0, cape: 0x4b1e66, capeDark: 0x240b36, rim: 0xb055ff, eye: 0xb651ff, weapon: 'falchions', fx: 'void' },
  { armor: 0x0c1016, lite: 0x232a36, dark: 0x04060a, trim: 0xd8ae4e, cape: 0x1f8f4a, capeDark: 0x0c3d22, rim: 0xe8c061, eye: 0x4dff70, weapon: 'great_bow', fx: 'wind' },
  { armor: 0x19164a, lite: 0x2b2670, dark: 0x07061c, trim: 0x6f62e0, cape: 0x1a1650, capeDark: 0x0b0924, rim: 0x62c8ff, eye: 0x7fe9ff, weapon: 'star_staff', fx: 'stars' },
  { armor: 0x1c2534, lite: 0x33445c, dark: 0x0a0f17, trim: 0x8fd0f5, cape: 0xb7c1cf, capeDark: 0x4b5768, rim: 0x7fc8ff, eye: 0x62e2ff, weapon: 'hammers', fx: 'thunder' },
  { armor: 0xbcd2e8, lite: 0xe2eefb, dark: 0x6d86a8, trim: 0x7fe6f0, cape: 0xd7e8f8, capeDark: 0x8fb4da, rim: 0xa9d8ff, eye: 0x2ee2f7, weapon: 'spear', fx: 'feathers' },
];

// ---------- 基础材质（按颜色缓存复用）----------
const _matCache = new Map();
function solid(c) {
  const k = 's' + c; let m = _matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: .82, metalness: .1, flatShading: true }); _matCache.set(k, m); }
  return m;
}
function soft(c) {
  const k = 'f' + c; let m = _matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .04 }); _matCache.set(k, m); }
  return m;
}
function glow(c, i = 1.8) {
  const k = 'g' + c + '_' + i; let m = _matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .4, flatShading: true }); _matCache.set(k, m); }
  return m;
}
// 眼睛发光：比 glow 更"实"，不会被灯吃掉
function eyeGlow(c) {
  const k = 'e' + c; let m = _matCache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.25, roughness: .4 }); _matCache.set(k, m); }
  return m;
}
// 纯色墨线材质：眼窝、纹路用，永远纯黑/纯色，不参与光照
const _inkCache = new Map();
function ink(c = 0x06060c) {
  let m = _inkCache.get(c);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); _inkCache.set(c, m); }
  return m;
}
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x04050a, side: THREE.BackSide });
const _rimCache = new Map();
function rimMat(c) {
  let m = _rimCache.get(c);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }); _rimCache.set(c, m); }
  return m;
}
// 黑色描边（fat）+ 彩色轮廓光（rim，可选，在更外层）
function edge(m, fat = 1.06, rim = 0, rimFat = 1.12) {
  const e = new THREE.Mesh(m.geometry, OUTLINE);
  e.scale.setScalar(fat); m.add(e);
  if (rim) {
    const r = new THREE.Mesh(m.geometry, rimMat(rim));
    r.scale.setScalar(rimFat); m.add(r);
  }
  return m;
}
function put(m, x, y, z) { m.position.set(x, y, z); return m; }

// ---------- 常用几何件（都自带描边）----------
function box(w, h, d, c, x, y, z, fat = 1.09, rim = 0) {
  return put(edge(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), solid(c)), fat, rim), x, y, z);
}
function ball(r, c, x, y, z, fat = 1.1, seg = 14, rim = 0) {
  return put(edge(new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), solid(c)), fat, rim), x, y, z);
}
function rod(rt, rb, h, c, x, y, z, seg = 10, fat = 1.1, rim = 0) {
  return put(edge(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), solid(c)), fat, rim), x, y, z);
}
function cone(r, h, c, x, y, z, seg = 8) {
  return put(edge(new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), solid(c)), 1.12), x, y, z);
}
function ring(r, t, c, x, y, z, rx = 0, rz = 0, rim = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, seg), solid(c));
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz;
  return edge(m, 1.08, rim);
}
function spark(r, c, x, y, z, i = 2.0) {
  return put(new THREE.Mesh(new THREE.OctahedronGeometry(r), glow(c, i)), x, y, z);
}
// 弯曲的肢体/角/刀：沿折线放一串由粗到细的圆柱段，关节补小球
function limb(pts, radii, c, seg = 8, rim = 0) {
  const g = new THREE.Group();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]);
    const b = new THREE.Vector3(...pts[i + 1]);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radii[i + 1], radii[i], len, seg), solid(c));
    m.position.copy(a).addScaledVector(dir, .5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    edge(m, 1.09, rim, 1.13);
    g.add(m);
    if (i > 0) g.add(put(edge(new THREE.Mesh(new THREE.SphereGeometry(radii[i] * 1.02, 8, 6), solid(c)), 1.04, rim, 1.08), pts[i][0], pts[i][1], pts[i][2]));
  }
  g.add(put(edge(new THREE.Mesh(new THREE.SphereGeometry(radii[0], Math.max(8, seg + 2), 8), solid(c)), 1.04, rim, 1.08), pts[0][0], pts[0][1], pts[0][2]));
  return g;
}

// 闭合 Catmull-Rom 平滑：把少量控制点变成一圈光滑轮廓
function cr(pts, seg = 6) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < seg; j++) {
      const t = j / seg, t2 = t * t, t3 = t2 * t;
      out.push([
        .5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        .5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return out;
}
// 把一组 [x,y] 轮廓点沿 z 挤出成有厚度的 3D 件（自带描边+轮廓光）
function extrude(pts, depth, c, o = {}) {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  const bevel = o.bevel === undefined ? Math.min(depth * .32, .75) : o.bevel;
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8, steps: 1 });
  geo.translate(0, 0, -depth / 2);
  const mat = o.mat || (o.soft ? soft(c) : solid(c));
  const m = new THREE.Mesh(geo, mat);
  if (o.edge === false) return m;
  return edge(m, o.fat || 1.045, o.rim || 0, o.rimFat || 1.1);
}
// 沿 x/y 把平面件往 z 方向掰弯（披风往后兜、贴合身体）
function bendZ(m, fn) {
  const p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + fn(p.getX(i), p.getY(i)));
  p.needsUpdate = true;
  m.geometry.computeVertexNormals();
  return m;
}
// 四角星轮廓点
function star4(R, r) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? r : R;
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return pts;
}

function shadowBlob() {
  const cnv = document.createElement('canvas');
  cnv.width = cnv.height = 128;
  const c = cnv.getContext('2d');
  const gr = c.createRadialGradient(64, 64, 6, 64, 64, 60);
  gr.addColorStop(0, 'rgba(0,0,0,.6)');
  gr.addColorStop(.55, 'rgba(0,0,0,.3)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr;
  c.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(56, 24),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cnv), transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = .4;
  return m;
}

// ---------- 通用：双腿 ----------
function buildLegs(body, o) {
  const legs = [];
  const t = o.thick || 1, rim = o.rim || 0, gap = o.gap || 5.2;
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * gap, o.hip || HIP_Y, 0);
    leg.add(rod(3.2 * t, 2.6 * t, 12, o.armor, 0, -6, 0, 8, 1.07, rim));           // 大腿
    const knee = new THREE.Mesh(new THREE.OctahedronGeometry(2.9 * t), solid(o.lite));
    knee.scale.set(1, 1.2, 1); knee.position.set(0, -12.3, 1.7);
    leg.add(edge(knee, 1.08, rim));
    leg.add(rod(2.6 * t, 2.1 * t, 12.5, o.armor, 0, -18.6, .3, 8, 1.07, rim));    // 小腿
    leg.add(box(2.2 * t, 8.5, 1.3, o.lite, 0, -18.6, 2.1 * t, 1.08, rim));        // 胫甲条
    leg.add(rod(2.6 * t, 3.0 * t, 5, o.boot, 0, -26.8, .7, 8, 1.08, rim));        // 靴筒
    leg.add(box(4.2 * t, 2.6, 7.4, o.boot, 0, -28.4, 2.4, 1.08, rim));            // 靴底
    const toe = cone(1.6 * t, 4.4, o.lite, 0, -28.7, 6.6, 4);
    toe.rotation.x = Math.PI / 2; leg.add(toe);
    body.add(leg); legs.push(leg);
  }
  return legs;
}

// ---------- 通用：一条手臂（肩→肘→手，整组可镜像）----------
function buildArm(sx, sh, hand, t, dark, armor, rim, wrapped = 0) {
  const gg = new THREE.Group();
  const mid = [(sh[0] * .55 + hand[0] * .45), (sh[1] * .5 + hand[1] * .5) - 2.4, (sh[2] * .5 + hand[2] * .5) - 1.6];
  gg.add(limb([sh, mid, hand], [2.7 * t, 2.2 * t, 1.8 * t], dark, 8, rim));
  const a = new THREE.Vector3(mid[0], mid[1], mid[2]);
  const b = new THREE.Vector3(hand[0], hand[1], hand[2]);
  const dir = b.clone().sub(a); const len = dir.length();
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(2.6 * t, 1.9 * t, len * .7, 8), solid(wrapped || armor));
  guard.position.copy(a).lerp(b, .52);
  guard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  gg.add(edge(guard, 1.1, rim, 1.14));
  gg.add(ball(2.0 * t, wrapped || dark, hand[0], hand[1], hand[2], 1.05, 10, rim));  // 拳头
  return gg;
}

// =====================================================================
// 角色 0 · 赤刃骑士 / 大剑将军： 白焰冠 + 黑铁重甲 + 拄地巨剑 + 猩红大氅
// =====================================================================
function buildKnight(body) {
  const RIM = 0xff4a52, A = 0x161923, L = 0x333a4c, D = 0x090b12, RED = 0xc01c28, RED_D = 0x7e1119, BONE = 0xefe6d2;
  const legs = buildLegs(body, { hip: 30, gap: 6.6, thick: 1.4, armor: 0x222937, lite: 0x4b566b, boot: 0x151a24, rim: RIM });
  // 胯 / 裙甲
  body.add(rod(6.6, 5.6, 5.5, A, 0, 31, 0, 10, 1.06, RIM));
  body.add(extrude([[-3.2, 33],[3.2, 33],[2.6, 23.5],[0, 19.5],[-2.6, 23.5]], 2.0, L, { rim: RIM, fat: 1.06 }));
  for (const sx of [-1, 1]) {
    const t = extrude([[-2.5, 32],[2.5, 32],[2.1, 24],[0, 21],[-2.1, 24]], 1.6, A, { rim: RIM, fat: 1.06 });
    t.position.set(sx * 5.0, 0, 3.4); t.rotation.y = sx * .38; t.rotation.z = sx * -.08; body.add(t);
  }
  // 腰腹
  body.add(rod(4.9, 5.8, 8, D, 0, 38, 0, 10, 1.06, RIM));
  body.add(rod(5.6, 5.6, 2.6, L, 0, 34.8, 0, 10, 1.06, RIM));
  body.add(ball(1.7, RED, 0, 34.8, 5.4, 1.05, 10));
  // 胸甲
  body.add(rod(8.4, 6.4, 10, A, 0, 45.6, 0, 12, 1.06, RIM));
  body.add(rod(9.8, 8.6, 8.8, L, 0, 54.6, 0, 12, 1.06, RIM));
  body.add(extrude([[-2.0, 57.6],[2.0, 57.6],[2.6, 49.4],[0, 44.4],[-2.6, 49.4]], 1.8, A, { rim: RIM, fat: 1.08 }));
  body.add(box(.9, 9, .5, RED, 0, 51.6, 6.1));
  body.add(rod(5.0, 6.3, 4.4, D, 0, 59.6, -.4, 10, 1.06));
  // 层叠大肩甲 + 外翘尖甲
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = 6.4 - i * .5, h = 4.2 - i * .35;
      const p = extrude([[-w, h],[w, h],[w + 1.2, h * .15],[w * .55, -h],[-w * .55, -h],[-w - 1.2, h * .15]], 8.4 - i * 1.3, i === 1 ? L : A, { rim: RIM, fat: 1.05 });
      p.position.set(sx * (10.8 + i * 3.4), 57.6 - i * 3.5, 0);
      p.rotation.z = sx * (-.1 - i * .16);
      body.add(p);
    }
    const fin = extrude([[0, 0],[3.4, 0],[2.8, 7],[-.2, 10.5],[-1.6, 4]], 3.2, L, { rim: RIM, fat: 1.06 });
    fin.position.set(sx * 13.8, 59.6, -1); fin.rotation.z = sx * (-.46);
    body.add(fin);
    body.add(ball(1.1, RED, sx * 14.2, 56.2, 4.6, 1.05, 8));
  }
  // ---- 披风 ----
  const cape = new THREE.Group(); cape.position.set(0, 57, -5);
  const c1 = extrude([[-4, 1],[-12, -1],[-26, -8],[-42, -20],[-53, -35],[-43, -32],[-47, -47],[-34, -40],[-30, -52],[-20, -42],[-12, -48],[-8, -30],[-3, -24]], 1.8, RED, { soft: true, rim: RIM, fat: 1.03, bevel: .55 });
  bendZ(c1, (x, y) => -Math.pow(Math.abs(x + 8) / 54, 2) * 18 - y * .16);
  cape.add(c1);
  const c2 = extrude([[4, 1],[12, -1],[22, -8],[30, -20],[33, -36],[25, -30],[23, -44],[14, -36],[10, -46],[6, -28],[3, -20]], 1.8, RED_D, { soft: true, rim: RIM, fat: 1.03, bevel: .55 });
  bendZ(c2, (x, y) => -Math.pow(x / 34, 2) * 12 - y * .16);
  cape.add(c2);
  body.add(cape);
  // ---- 头 ----
  const head = new THREE.Group(); head.position.set(0, HEAD_Y, 0);
  const W = 0xf3eddd;
  const mask = extrude(cr([[0, 23.4],[7.3, 21.4],[8.9, 14.6],[8.3, 7.6],[5.2, 2.6],[0, 1.0],[-5.2, 2.6],[-8.3, 7.6],[-8.9, 14.6],[-7.3, 21.4]], 6), 5.8, W, { soft: true, fat: 1.045, rim: RIM, rimFat: 1.085, bevel: 1.0 });
  mask.position.set(0, 0, 2.2); head.add(mask);
  // 黑色吊眼窝（外高内低的斜水滴）
  for (const sx of [-1, 1]) {
    const e = extrude(cr([[.6, 17.4],[2.6, 18.8],[5.2, 18.4],[6.0, 15.0],[5.0, 11.0],[3.0, 8.2],[1.4, 8.8],[1.6, 12.6]], 5), 1.0, 0, { mat: ink(0x050509), edge: false, bevel: .25 });
    e.scale.x = sx; e.position.set(sx * .5, 0, 5.6); head.add(e);
  }
  // 白焰冠（锯齿火焰剪影，一体挤出）
  const crown = extrude([[-7.8, 20.8],[-9.6, 29.6],[-5.8, 24.6],[-5.6, 36.0],[-2.0, 28.2],[-.4, 42.6],[2.2, 29.6],[4.8, 37.2],[6.2, 25.6],[9.6, 31.0],[8.0, 21.0],[2.6, 22.2],[0, 21.4],[-2.6, 22.2]], 3.8, W, { soft: true, fat: 1.05, rim: RIM, rimFat: 1.09, bevel: .55 });
  crown.position.set(0, 0, 1.8); head.add(crown);
  body.add(head);
  // ---- 手臂 ----
  const hsr = [3.0, 57.8, 9.8], hsl = [-3.0, 54.8, 9.8];
  const arms = new THREE.Group();
  arms.add(buildArm(1, [8.6, 52.4, 0], hsr, 1.35, 0x1b202d, 0x2c3345, RIM));
  arms.add(buildArm(-1, [-8.6, 52.4, 0], hsl, 1.35, 0x1b202d, 0x2c3345, RIM));
  body.add(arms);
  // 手甲护腕
  body.add(ring(2.7, .9, L, 4.9, 56.4, 9.4, .5, .5, RIM));
  // ---- 武器：拄地巨剑（原点=握把，剑身沿 -y）----
  const weapon = new THREE.Group();
  const sw = new THREE.Group();
  sw.add(rod(1.75, 1.75, 12, 0x241c18, 0, 2.8, 0, 8, 1.08, RIM));
  for (const y of [-1.2, 3.0, 7.2]) sw.add(ring(1.95, .42, 0x9d7f52, 0, y, 0, Math.PI / 2, 0, 0, 12));
  sw.add(ball(2.4, 0xc8a86a, 0, 9.4, 0, 1.06, 10, RIM));                          // 柄头
  // 十字护手（骨白，宽厚，两端上翘成翼）
  sw.add(extrude([[-12.6, -5.2],[-16.0, -6.0],[-17.4, -10.4],[-14.2, -8.9],[-12.6, -8.9],[12.6, -8.9],[14.2, -8.9],[17.4, -10.4],[16.0, -6.0],[12.6, -5.2]], 4.2, BONE, { soft: true, rim: RIM, fat: 1.05, bevel: .75 }));
  sw.add(ball(1.8, RED, 0, -7.0, 2.4, 1.05, 10));
  // 剑身（宽刃，末端收尖）
  const blade = extrude([[-5.5, -8.4],[5.5, -8.4],[4.8, -27],[4.5, -40],[2.8, -48],[0, -53.4],[-2.8, -48],[-4.5, -40],[-4.8, -27]], 2.6, BONE, { soft: true, rim: RIM, rimFat: 1.07, fat: 1.04, bevel: .6 });
  sw.add(blade);
  // 血槽 + 中线红纹
  sw.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.4, 36, .8), solid(0xcfc2a8)), 0, -28.4, 1.4));
  sw.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 33, .6), glow(0xb4242c, .9)), 0, -28.4, 1.9));
  weapon.add(sw);
  weapon.userData = { sw };
  body.add(weapon);
  const fx = buildFx(ROLE_CFG[0]); body.add(fx);
  return { legs, head, cape, arms, weapon, fx, halo: null, home: [0, 56.2, 9.8], idle: [-.03, -.04] };
}

// =====================================================================
// 角色 1 · 紫影刺客 / 双刃舞者： 双长角白面具 + 紫翼破披风 + 交叠白骨双弯刀
// =====================================================================
function buildAssassin(body) {
  const RIM = 0xb055ff, A = 0x130e1c, L = 0x2a1e3a, D = 0x07050c, PUR = 0x4b1e66, PUR_D = 0x2c0f44, WH = 0xf3efe6;
  const legs = buildLegs(body, { hip: 30, gap: 4.8, thick: .95, armor: A, lite: L, boot: D, rim: RIM });
  // 细腰瘦身
  body.add(rod(4.6, 4.2, 4.5, A, 0, 31, 0, 10, 1.06, RIM));
  body.add(rod(3.3, 4.0, 9, D, 0, 38.5, 0, 10, 1.06));
  body.add(rod(6.0, 4.6, 10, A, 0, 48, 0, 10, 1.06, RIM));
  body.add(rod(3.9, 3.9, 2.2, L, 0, 35.4, 0, 10, 1.06, RIM));
  body.add(ball(1.2, RIM, 0, 35.4, 3.9, 1.05, 8));
  // 肩部披肩围脖（紫）
  body.add(ring(5.2, 2.3, PUR, 0, 53.4, .2, .32, 0, RIM, 16));
  // 胸前的暗紫护甲片
  body.add(extrude([[-3.2, 52.4],[3.2, 52.4],[2.4, 44],[0, 41],[-2.4, 44]], 1.8, PUR_D, { rim: RIM, fat: 1.07 }));
  // ---- 紫翼披风 ----
  const cape = new THREE.Group(); cape.position.set(0, 54, -4);
  const capeBack = extrude(cr([[-26, 6],[-40, -8],[-44, -30],[-34, -44],[-16, -52],[0, -46],[16, -52],[34, -44],[44, -30],[40, -8],[26, 6],[0, 12]], 4), 1.7, 0x150b24, { soft: true, rim: RIM, fat: 1.03, bevel: .5 });
  capeBack.scale.set(.82, .9, 1);
  bendZ(capeBack, (x, y) => -Math.pow(Math.abs(x) / 44, 2) * 16);
  cape.add(capeBack);
  // 两侧像翅膀一样甩开的破布飘带（末端带钩，右大左小）
  const strips = [
    [ 1, [[8, 2],[24, 10],[42, 12],[56, 4],[63, -10],[59, -19],[53, -11],[46, -5],[36, 0],[22, -1],[8, -2]]],
    [ 1, [[10, -4],[28, -4],[44, -14],[55, -30],[60, -47],[51, -41],[45, -47],[40, -34],[30, -22],[16, -12],[6, -8]]],
    [ 1, [[4, -8],[16, -20],[30, -40],[37, -58],[27, -53],[21, -61],[16, -44],[8, -26],[2, -14]]],
    [-1, [[-8, 2],[-24, 8],[-40, 8],[-54, -2],[-59, -14],[-51, -10],[-42, -4],[-30, -2],[-16, -3],[-6, -2]]],
    [-1, [[-6, -6],[-22, -8],[-38, -22],[-47, -40],[-51, -53],[-43, -45],[-37, -53],[-30, -38],[-20, -24],[-8, -12]]],
  ];
  strips.forEach(([dir, pts], i) => {
    const s = extrude(pts, 1.5, i % 2 ? PUR_D : PUR, { soft: true, rim: RIM, fat: 1.035, bevel: .45 });
    bendZ(s, (x, y) => -Math.abs(x) * .26);
    s.rotation.y = dir * .12;
    cape.add(s);
  });
  // 肩头往上翘的两条领巾尖角
  for (const sx of [-1, 1]) {
    const c = extrude([[sx * 1, 0],[sx * 8, 3],[sx * 14, 10],[sx * 9, 9],[sx * 3, 5]], 1.4, PUR_D, { soft: true, rim: RIM, fat: 1.04, bevel: .4 });
    c.position.set(0, 52, -2); cape.add(c);
  }
  body.add(cape);
  // ---- 头 ----
  const head = new THREE.Group(); head.position.set(0, HEAD_Y, 0);
  const mask = extrude(cr([[0, 23.2],[6.6, 21.2],[8.4, 14.4],[7.8, 7.2],[4.4, 2.0],[0, .4],[-4.4, 2.0],[-7.8, 7.2],[-8.4, 14.4],[-6.6, 21.2]], 5), 5.4, WH, { soft: true, fat: 1.045, rim: RIM, rimFat: 1.085, bevel: .95 });
  mask.position.set(0, 0, 2); head.add(mask);
  // 黑色眼窝 + 紫色斜杏仁发光眼（外眼角上挑）
  for (const sx of [-1, 1]) {
    const sock = extrude(cr([[0, 11.8],[.8, 14.6],[2.8, 16.8],[5.4, 17.8],[6.2, 14.8],[4.8, 11.8],[2.2, 10.0],[.6, 10.4]], 4), 1.0, 0, { mat: ink(0x07050f), edge: false, bevel: .25 });
    sock.scale.x = sx; sock.position.set(0, 0, 5.4); head.add(sock);
    const e = extrude([[.6, 12.0],[1.2, 14.2],[2.8, 16.2],[5.2, 17.4],[5.6, 15.0],[4.6, 12.6],[2.6, 11.0]], 1.0, 0x9a2cff, { mat: eyeGlow(0x9a2cff), edge: true, fat: 1.15, bevel: .25 });
    e.scale.x = sx; e.position.set(0, 0, 5.8); head.add(e);
  }
  // 一对细长白角（从面具顶部往上，先外展再微微内收）
  for (const sx of [-1, 1]) {
    head.add(limb([[sx * 3.4, 22.4, 1.2],[sx * 5.6, 29.4, .9],[sx * 8.6, 36.2, .4],[sx * 11.4, 42.4, -.3],[sx * 12.6, 48.4, -1.0],[sx * 11.6, 53.0, -1.4]], [2.7, 2.3, 1.8, 1.25, .72, .28], WH, 8, RIM));
  }
  body.add(head);
  // ---- 手臂（前臂缠着灰白绷带）----
  const hsr = [9.4, 36.4, 9.2], hsl = [-9.4, 36.4, 9.2];
  const arms = new THREE.Group();
  arms.add(buildArm(1, [6.4, 52.2, 0], hsr, .95, D, A, RIM, 0xb9b1a3));
  arms.add(buildArm(-1, [-6.4, 52.2, 0], hsl, .95, D, A, RIM, 0xb9b1a3));
  body.add(arms);
  // ---- 武器：两把交叉白骨弯刀（X 形）----
  const weapon = new THREE.Group();
  const dagger = (flip) => {
    const g = new THREE.Group();
    // 握把朝下、刃朝上（长弯刀：刀身更长、刃背微弧）
    g.add(rod(1.25, 1.15, 10, 0x1a1420, 0, -4.2, 0, 8, 1.08, RIM));
    g.add(box(5.6, 1.7, 2.2, PUR, 0, 1.6, 0, 1.08, RIM));
    g.add(ball(1.3, RIM, 0, -9.4, 0, 1.05, 8));
    const blade = extrude(cr([[0, 2.8],[3.0, 4.8],[5.2, 11],[5.8, 19],[5.0, 27],[3.0, 34],[.2, 39.6],[-2.4, 35],[-2.8, 26.5],[-2.3, 17],[-1.2, 8]], 5), 1.8, WH, { soft: true, rim: RIM, rimFat: 1.09, fat: 1.05, bevel: .5 });
    g.add(blade);
    // 刃脊暗线
    g.add(put(new THREE.Mesh(new THREE.BoxGeometry(.55, 24, .34), ink(0xbdb4a4)), 2.0, 19.5, 1.0));
    return g;
  };
  const dr = dagger(); dr.position.set(8.6, -4.2, .2); dr.rotation.z = .72;   // 右手刀：斜向画面左上
  const dl = dagger(); dl.position.set(-8.6, -4.2, -.5); dl.rotation.z = -.72; dl.scale.z = .85;  // 左手刀：斜向画面右上
  weapon.add(dr, dl);
  weapon.userData = { dr, dl };
  body.add(weapon);
  const fx = buildFx(ROLE_CFG[1]); body.add(fx);
  return { legs, head, cape, arms, weapon, fx, halo: null, home: [0, 42.6, 9.2], idle: [-.12, 0] };
}

// =====================================================================
// 角色 2 · 翠羽游侠 / 弓后： 象牙小冠 + 双触角 + 发光绿眼 + 金边绿披风 + 白骨长弓
// =====================================================================
function buildRanger(body) {
  const RIM = 0xe8c061, A = 0x0c1016, L = 0x262d3a, D = 0x04060a, GRN = 0x1f8f4a, GOLD = 0xd8ae4e, WH = 0xf2ecdf, BONE = 0xe9dfc8;
  const legs = buildLegs(body, { hip: 30, gap: 5.0, thick: .98, armor: A, lite: L, boot: D, rim: RIM });
  // 细腰 + 长裙（绿，金边）
  body.add(rod(4.4, 4.0, 4, A, 0, 31, 0, 10, 1.06));
  body.add(rod(3.4, 4.2, 8, D, 0, 37.5, 0, 10, 1.06, RIM));
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x1d8746, roughness: .8, metalness: .04, side: THREE.DoubleSide });
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 11.2, 17, 10, 1, true), skirtMat);
  skirt.position.set(0, 25.5, 0);
  body.add(edge(skirt, 1.03, RIM));
  body.add(ring(11.1, .85, GOLD, 0, 17.4, 0, Math.PI / 2, 0, 0, 22));
  // 裙前金边长片
  body.add(extrude(cr([[-3.2, 33],[3.2, 33],[2.8, 20],[0, 15],[-2.8, 20]], 4), 1.2, 0x24964f, { soft: true, rim: RIM, fat: 1.04, bevel: .35 }));
  // 胸甲：白银两片 + 黑束腰
  body.add(rod(5.8, 4.6, 11, A, 0, 47.5, 0, 10, 1.06, RIM));
  body.add(rod(3.9, 3.9, 2.4, L, 0, 41.6, 0, 10, 1.06, RIM));
  for (const sx of [-1, 1]) {
    const ch = ball(3.1, 0xece6d8, sx * 2.7, 48.6, 4.4, 1.05, 12, RIM); ch.scale.set(1, 1.05, .85); body.add(ch);
  }
  body.add(box(1.9, 7.5, 1.2, 0xece6d8, 0, 46.4, 5.6, 1.08, RIM));
  body.add(ball(1.15, GOLD, 0, 50.4, 6.0, 1.05, 8));
  body.add(rod(4.6, 5.6, 3.4, D, 0, 54.4, -.2, 10, 1.06));
  // 小肩甲
  for (const sx of [-1, 1]) {
    const p = extrude([[-3.6, 2.2],[3.6, 2.2],[4.4, -.6],[2.4, -2.6],[-2.4, -2.6],[-4.4, -.6]], 5.4, A, { rim: RIM, fat: 1.06 });
    p.position.set(sx * 8.6, 53.4, 0); p.rotation.z = sx * -.3; body.add(p);
  }
  // ---- 披风（左大右小，金边即轮廓色）----
  const cape = new THREE.Group(); cape.position.set(0, 55, -4.5);
  const c1 = extrude([[-3, 1],[-13, -1],[-29, -9],[-45, -23],[-53, -41],[-44, -37],[-47, -51],[-36, -44],[-33, -56],[-23, -46],[-14, -50],[-9, -32],[-3, -24]], 1.7, GRN, { soft: true, rim: RIM, fat: 1.03, bevel: .5 });
  bendZ(c1, (x, y) => -Math.pow(Math.abs(x + 8) / 54, 2) * 17 - y * .16);
  cape.add(c1);
  const c2 = extrude([[3, 1],[12, -2],[23, -10],[29, -24],[31, -40],[23, -33],[21, -46],[13, -37],[9, -46],[6, -28],[3, -20]], 1.7, 0x1a7d40, { soft: true, rim: RIM, fat: 1.03, bevel: .5 });
  bendZ(c2, (x, y) => -Math.pow(x / 32, 2) * 11 - y * .16);
  cape.add(c2);
  body.add(cape);
  // ---- 头 ----
  const head = new THREE.Group(); head.position.set(0, HEAD_Y, 0);
  const mask = extrude(cr([[0, 23],[6.2, 21.2],[8.2, 14.6],[7.7, 7.4],[4.4, 2.2],[0, .6],[-4.4, 2.2],[-7.7, 7.4],[-8.2, 14.6],[-6.2, 21.2]], 5), 5.2, WH, { soft: true, fat: 1.045, rim: RIM, rimFat: 1.085, bevel: .95 });
  mask.position.set(0, 0, 2); head.add(mask);
  // 黑眼窝 + 绿光瞳
  for (const sx of [-1, 1]) {
    const hole = extrude(cr([[.6, 16.0],[2.6, 17.0],[4.8, 16.2],[5.2, 13.8],[4.2, 11.4],[2.2, 11.2],[.9, 12.6]], 4), .9, 0, { mat: ink(0x05060a), edge: false, bevel: .2 });
    hole.scale.x = sx; hole.position.set(0, 0, 5.3); head.add(hole);
    const eye = extrude([[1.4, 15.6],[2.8, 16.2],[4.4, 15.5],[4.4, 13.9],[3.5, 12.4],[2.1, 12.6],[1.5, 13.8]], 1.0, 0x22d94c, { mat: eyeGlow(0x22e050), edge: false, bevel: .15 });
    eye.scale.x = sx; eye.position.set(0, 0, 5.75); head.add(eye);
  }
  // 象牙小冠
  const crown = extrude([[-6.6, 21.4],[-6.2, 25.4],[-4.2, 23.0],[-2.6, 28.0],[0, 24.2],[2.6, 28.0],[4.2, 23.0],[6.2, 25.4],[6.6, 21.4]], 2.8, 0xece5d2, { soft: true, rim: RIM, fat: 1.06, bevel: .4 });
  crown.position.set(0, 0, 2.2); head.add(crown);
  // 两根细触角：先往外再往上翘，末端有小簇
  for (const sx of [-1, 1]) {
    head.add(limb([[sx * 5.6, 22.6, .8],[sx * 11.4, 25.6, .2],[sx * 16.2, 25.2, -.3],[sx * 19.4, 28.6, -.8],[sx * 19.2, 33.4, -1.3]], [1.25, 1.05, .85, .6, .35], WH, 6, RIM));
    const tuft = cone(1.1, 3.6, 0x4dff70, sx * 19.3, 35.2, -1.4, 4); tuft.rotation.z = sx * -.3;
    tuft.material = glow(0x4dff70, 1.4); head.add(tuft);
  }
  body.add(head);
  // ---- 手臂 ----
  const hsr = [13.5, 39.2, 9.2], hsl = [1.5, 42.5, 10.4];
  const arms = new THREE.Group();
  arms.add(buildArm(1, [7.2, 52.2, 0], hsr, .95, D, A, RIM));
  arms.add(buildArm(-1, [-7.2, 52.2, 0], hsl, .95, D, A, RIM));
  body.add(arms);
  // ---- 武器：白骨大弓 + 搭箭（绿光箭头）· 弓把在原点，弓臂朝 +x 鼓出、上下对称 ----
  const weapon = new THREE.Group();
  const bow = new THREE.Group();
  bow.add(limb([[0, 37],[4.2, 32],[7.8, 24],[10.0, 13.5],[11.0, 0],[10.0, -13.5],[7.8, -24],[4.2, -32],[0, -37]], [.75, 1.0, 1.4, 1.9, 2.5, 1.9, 1.4, 1.0, .75], BONE, 8, RIM));
  // 弓臂上的骨质装饰：中段外翘鳍 + 圆环 + 梢头卷钩
  const strs = [];
  for (const sy of [-1, 1]) {
    const fin = extrude([[7.4, sy * 17.5],[14.6, sy * 21.0],[16.0, sy * 26.4],[11.2, sy * 23.8],[8.8, sy * 22.0]], 1.5, BONE, { soft: true, rim: RIM, fat: 1.06, bevel: .35 });
    bow.add(fin);
    bow.add(ring(2.5, .55, 0xd8cfb8, 10.6, sy * 25.8, 0, 0, 0, RIM, 12));
    const hook = extrude([[0, 0],[4.4, sy * 1.0],[5.2, sy * 5.0],[2.4, sy * 2.8]], 1.3, BONE, { soft: true, rim: RIM, fat: 1.06, bevel: .3 });
    hook.position.set(0, sy * 37, 0); bow.add(hook);
    // 弓弦：单位长度圆柱，每帧按拉弦点重新定位（见 poseBow）
    const str = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, 1, 4), ink(0xe9e2d0));
    bow.add(str); strs.push(str);
  }
  // 搭在弦上的绿光长箭（水平指向 +x）
  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, 56, 6), solid(0xd6e8c8));
  shaft.rotation.z = Math.PI / 2; shaft.position.set(15, 0, 1.4); arrow.add(shaft);
  const tipArrow = extrude([[0, 4.2],[9.0, 0],[0, -4.2],[-2.8, 0]], 1.6, 0x22e050, { mat: eyeGlow(0x22e050), edge: true, fat: 1.25, bevel: .3 });
  tipArrow.position.set(43, 0, 1.4); arrow.add(tipArrow);
  const glowCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.2), glow(0x1fd94a, 2.0)); glowCore.scale.set(2.0, .62, .4); glowCore.position.set(46.4, 0, 1.4); arrow.add(glowCore);
  for (const sy of [-1, 1]) {
    const f = extrude([[0, 0],[5.2, sy * 2.0],[6.4, sy * 3.4],[2.6, sy * 1.6]], 1.0, 0x22e050, { mat: glow(0x1fd94a, 1.1), edge: false, bevel: .15 });
    f.position.set(-10, 0, 1.4); arrow.add(f);
  }
  bow.add(arrow);
  weapon.add(bow);
  weapon.userData = { bow, strs, arrow };
  body.add(weapon);
  const fx = buildFx(ROLE_CFG[2]); body.add(fx);
  return { legs, head, cape, arms, weapon, fx, halo: null, home: [13.5, 39.2, 9.2], idle: [-.02, -.03] };
}
function sxFix(v) { return v; }

// =====================================================================
// 角色 3 · 星辉法师 / 星界法师： 圆面具星瞳 + 星座长袍 + 高领 + 悬浮光环 + 星杖
// =====================================================================
function buildMage(body) {
  const RIM = 0x62c8ff, IND = 0x1a1650, IND_L = 0x2b2670, IND_D = 0x0b0924, VIO = 0x4a2f8c, WH = 0xf3f0e8, CY = 0x7fe9ff, SILV = 0xdfe3ea;
  // 长袍：从肩到地的宽摆钟形（LatheGeometry 旋转体）
  const prof = [[24.5, 1.2],[23.4, 6],[20.0, 14],[15.8, 24],[12.0, 34],[9.4, 44],[8.4, 51.5],[9.0, 56],[6.8, 60.4]];
  const robe = new THREE.Mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 16), soft(IND));
  body.add(edge(robe, 1.022, RIM, 1.04));
  // 袍摆青蓝饰边
  body.add(put(new THREE.Mesh(new THREE.TorusGeometry(24.4, .95, 6, 30), glow(0x3d6cf0, 1.1)), 0, 1.5, 0).rotateX(Math.PI / 2));
  // 袍子正面的开襟饰带（沿袍面凸起一条窄片）
  const fprof = prof.map(p => new THREE.Vector2(p[0] * 1.025 + .3, p[1]));
  const front = new THREE.Mesh(new THREE.LatheGeometry(fprof, 6, -.3, .6), new THREE.MeshStandardMaterial({ color: 0x272064, roughness: .85, side: THREE.DoubleSide }));
  body.add(front);
  // 袍面上的星座纹：星点自动贴合袍面，再用细线连成星座
  const robeR = (y) => { for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1]; if (y >= a[1] && y <= b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return prof[prof.length - 1][0]; };
  const onRobe = (x, y, lift = 0) => { const r = robeR(y); return [x, y, Math.sqrt(Math.max(0, r * r - x * x)) * 1.02 + lift]; };
  const starXY = [[-6.5, 46],[-10.5, 36],[-15.0, 24],[-17.5, 12],[6.5, 45],[11.0, 34],[15.0, 22],[3.2, 31],[8.0, 11],[-8.5, 9],[0, 39],[-3.5, 27],[1.0, 16],[-4.5, 51],[-12.0, 46],[-13.5, 33],[13.5, 12],[-2.5, 9]];
  const stars = starXY.map(([x, y]) => onRobe(x, y, .6));
  for (const [x, y, z] of stars) { const st = put(new THREE.Mesh(new THREE.OctahedronGeometry(.85), glow(0xdff3ff, 1.5)), x, y, z); st.scale.set(1, 1, .5); body.add(st); }
  const links = [[0,1],[1,2],[2,3],[0,13],[13,14],[14,15],[15,2],[4,5],[5,6],[6,16],[4,10],[10,11],[11,9],[9,3],[7,11],[7,8],[8,6],[11,12],[12,17],[17,9]];
  for (const [a, b] of links) {
    const A = stars[a], B = stars[b];
    const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, d.length(), 4), ink(0xbcd8ff));
    line.position.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2 + .35);
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    body.add(line);
  }
  // 高立领：像斗篷领一样往两侧高高翻起（正面敞开，内衬紫）
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(15.2, 9.6, 15.5, 18, 1, true, 1.05, Math.PI * 2 - 2.1), soft(IND_L));
  outer.position.set(0, 62.8, -2.0); body.add(edge(outer, 1.035, RIM, 1.06));
  const innerCol = new THREE.Mesh(new THREE.CylinderGeometry(14.4, 9.0, 15.0, 18, 1, true, 1.05, Math.PI * 2 - 2.1), new THREE.MeshStandardMaterial({ color: VIO, roughness: .85, side: THREE.BackSide }));
  innerCol.position.set(0, 62.8, -2.0); body.add(innerCol);
  body.add(ring(15.1, .65, CY, 0, 70.3, -2.0, Math.PI / 2, 0, 0, 30));
  // 肩部披肩
  body.add(ring(6.6, 2.1, IND_L, 0, 55.6, .1, .42, 0, RIM, 18));
  // ---- 腿（藏在袍子里，只作姿态支点）----
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(side * 4.2, HIP_Y, 0);
    leg.add(rod(2.4, 2.0, 16, IND_D, 0, -8, 0, 6));
    leg.add(box(3.6, 2.2, 5.4, 0x0d0c2c, 0, -28.6, 1.4, 1.06, RIM));
    body.add(leg); legs.push(leg);
  }
  // ---- 头 ----
  const head = new THREE.Group(); head.position.set(0, HEAD_Y, 0);
  const maskMat = new THREE.MeshStandardMaterial({ color: WH, roughness: .82, metalness: .02 });
  const mask = new THREE.Mesh(new THREE.SphereGeometry(10.2, 22, 18), maskMat);
  mask.scale.set(.96, 1.02, .8); mask.position.set(0, 12, 2.4);
  head.add(edge(mask, 1.045, RIM, 1.085));
  // 大眼窝 + 四角星瞳
  for (const sx of [-1, 1]) {
    const hole = extrude(cr([[-2.6, 3.4],[-1.4, 4.4],[1.2, 4.6],[2.8, 3.8],[2.9, 1.2],[1.6, -2.2],[0, -3.8],[-1.8, -2.6],[-2.8, -.2]], 5), 1.0, 0, { mat: ink(0x05060c), edge: false, bevel: .25 });
    hole.position.set(sx * 3.9, 12.4, 9.6); hole.rotation.y = sx * -.22; head.add(hole);
    const st = extrude(star4(2.7, .82), .8, CY, { mat: eyeGlow(0x8ff0ff), edge: false, bevel: .15 });
    st.position.set(sx * 3.9, 12.5, 10.3); st.rotation.y = sx * -.22; head.add(st);
    const dot = spark(.5, 0xffffff, sx * 3.9, 12.5, 10.8, 2.2); head.add(dot);
  }
  // 光环
  const halo = new THREE.Mesh(new THREE.TorusGeometry(12.6, 1.2, 8, 32), glow(CY, 2.4));
  halo.position.set(0, 37.5, -1); halo.rotation.x = Math.PI / 2 - .14;
  halo.userData.y0 = 37.5;
  head.add(halo);
  body.add(head);
  // ---- 手臂 ----
  const hsr = [10.2, 40.4, 9.0], hsl = [-8.2, 34.4, 7.0];
  const arms = new THREE.Group();
  arms.add(buildArm(1, [6.2, 53.6, 0], hsr, .92, IND_D, IND, RIM));
  arms.add(buildArm(-1, [-6.2, 53.6, 0], hsl, .92, IND_D, IND, RIM));
  body.add(arms);
  // 宽袖口
  body.add(rod(3.5, 2.6, 5, IND_L, 9.2, 42.6, 8.2, 8, 1.07, RIM));
  body.add(rod(3.5, 2.6, 5, IND_L, -7.6, 36.4, 6.6, 8, 1.07, RIM));
  // ---- 武器：星辉法杖（握点在原点，杖头沿 +y）----
  const weapon = new THREE.Group();
  const staff = new THREE.Group();
  staff.add(rod(1.45, 1.9, 96, SILV, 0, -12, 0, 8, 1.08, RIM));
  for (const y of [-46, -30, -10, 10, 28]) staff.add(ring(2.05, .45, 0xc8ccd8, 0, y, 0, Math.PI / 2, 0, RIM, 14));
  staff.add(ball(2.3, SILV, 0, 36.6, 0, 1.06, 10, RIM));
  // 杖头：大四角星 + 两侧卷曲银角
  const starHead = extrude(star4(10.8, 2.9), 2.4, SILV, { soft: true, rim: 0x9fe8ff, rimFat: 1.1, fat: 1.05, bevel: .55 });
  starHead.position.set(0, 48.6, 0); staff.add(starHead);
  const gem = put(new THREE.Mesh(new THREE.OctahedronGeometry(3.0), glow(CY, 2.6)), 0, 48.6, 2.0); gem.scale.set(.7, 1.5, .5); staff.add(gem);
  for (const sx of [-1, 1]) {
    staff.add(limb([[sx * 1.8, 37.4, 0],[sx * 7.2, 39.6, 0],[sx * 10.6, 45.4, 0],[sx * 9.4, 51.6, 0]], [1.1, .95, .75, .42], SILV, 6, RIM));
  }
  // 三块浮空青水晶
  const crystals = [];
  for (const [x, y, sc, rz] of [[8.6, 59.4, 1.2, -.35], [14.6, 52.6, 1.0, .25], [5.4, 66.6, .82, -.15]]) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(2.7 * sc), glow(0x4ae0f0, 2.0));
    c.scale.set(.6, 1.6, .45); c.position.set(x, y, 0); c.rotation.z = rz;
    staff.add(c); crystals.push(c);
  }
  staff.rotation.set(0, 0, 0);
  weapon.add(staff);
  weapon.userData = { staff, starHead, gem, crystals };
  body.add(weapon);
  const fx = buildFx(ROLE_CFG[3]); body.add(fx);
  return { legs, head, cape: new THREE.Group(), arms, weapon, fx, halo, home: [10.2, 40.4, 9.0], idle: [-.05, -.42] };
}

// =====================================================================
// 角色 4 · 雷铸战将 / 雷神： 牛角黑盔 + 蓝光眼缝 + 灰白披巾 + 双雷巨锤
// =====================================================================
function buildThunder(body) {
  const RIM = 0x7fc8ff, A = 0x1b2434, L = 0x36485f, D = 0x0a0f17, ST = 0xb9c3d1, ST_D = 0x7e8b9e, COWL = 0xaab5c4, COWL_D = 0x525e70, CY = 0x62e2ff;
  const legs = buildLegs(body, { hip: 30, gap: 8.0, thick: 1.4, armor: A, lite: L, boot: D, rim: RIM });
  // 胯 / 腰甲垂片（前中一片 + 两侧）
  body.add(rod(8.6, 7.2, 6, A, 0, 31.5, 0, 12, 1.06, RIM));
  body.add(extrude([[-3.6, 35.5],[3.6, 35.5],[3.0, 24],[0, 19],[-3.0, 24]], 2.2, 0x222f44, { rim: RIM, fat: 1.06 }));
  for (const sx of [-1, 1]) {
    const t = extrude([[-3.0, 34],[3.0, 34],[2.4, 25],[0, 21.5],[-2.4, 25]], 1.8, A, { rim: RIM, fat: 1.06 });
    t.position.set(sx * 5.8, 0, 3.4); t.rotation.y = sx * .4; t.rotation.z = sx * -.1; body.add(t);
  }
  // 腰腹
  body.add(rod(7.0, 8.6, 9, 0x243145, 0, 39.4, 0, 12, 1.06, RIM));
  body.add(rod(9.0, 9.0, 2.8, 0x101722, 0, 36.2, 0, 12, 1.06, RIM));
  body.add(extrude([[-2.2, 38.4],[2.2, 38.4],[2.8, 35.4],[0, 32.6],[-2.8, 35.4]], 2.0, L, { rim: RIM, fat: 1.07 }));
  const beltGem = put(new THREE.Mesh(new THREE.OctahedronGeometry(1.2), eyeGlow(CY)), 0, 35.8, 5.2); beltGem.scale.set(1, 1.4, .6); body.add(beltGem);
  // 胸甲：厚实桶胸 + 三层横甲带
  body.add(rod(11.8, 9.2, 13, A, 0, 49.6, 0, 12, 1.06, RIM));
  for (let i = 0; i < 3; i++) body.add(ring(11.9 - i * .55, 1.15, i % 2 ? L : 0x2a3a52, 0, 53.6 - i * 3.3, 0, Math.PI / 2, 0, RIM, 22));
  // 胸口中线甲片
  body.add(extrude([[0, 57.2],[3.2, 52.4],[2.2, 45.4],[0, 42.6],[-2.2, 45.4],[-3.2, 52.4]], 2.4, L, { rim: RIM, fat: 1.07 }));
  const chestGem = put(new THREE.Mesh(new THREE.OctahedronGeometry(1.15), eyeGlow(CY)), 0, 51.2, 9.4); chestGem.scale.set(.8, 1.5, .5); body.add(chestGem);
  // 肩甲：两层大厚甲
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const w = 7.2 - i * .8, h = 4.8 - i * .5;
      const p = extrude([[-w, h],[w, h],[w + 1.4, h * .1],[w * .55, -h],[-w * .55, -h],[-w - 1.4, h * .1]], 9.6 - i * 2.2, i ? L : 0x273750, { rim: RIM, fat: 1.05 });
      p.position.set(sx * (13.2 + i * 2.6), 57.4 - i * 4.4, 0);
      p.rotation.z = sx * (-.12 - i * .2);
      body.add(p);
    }
  }
  // ---- 灰白披巾：脖圈 + 后高领 + 两侧垂布 ----
  body.add(ring(8.0, 3.0, COWL, 0, 57.6, .4, .34, 0, RIM, 18));
  const colOut = new THREE.Mesh(new THREE.CylinderGeometry(11.8, 9.0, 11.5, 16, 1, true, 1.0, Math.PI * 2 - 2.0), soft(COWL));
  colOut.position.set(0, 64.2, -2.8);
  body.add(edge(colOut, 1.035, RIM, 1.06));
  const colIn = new THREE.Mesh(new THREE.CylinderGeometry(11.1, 8.4, 11.0, 16, 1, true, 1.0, Math.PI * 2 - 2.0), new THREE.MeshStandardMaterial({ color: 0x27324a, roughness: .9, side: THREE.BackSide }));
  colIn.position.set(0, 64.2, -2.8); body.add(colIn);
  // 灰白披巾：搭在双肩、垂到胸口的两层大翻领 + 胸前垂褶
  const cowl = new THREE.Group();
  const lapPts = (sx) => cr([[sx * .8, 7.0],[sx * 9.5, 7.4],[sx * 18.0, 4.6],[sx * 23.0, -3.5],[sx * 22.0, -15.0],[sx * 18.6, -24.0],[sx * 14.4, -18.6],[sx * 11.0, -26.6],[sx * 6.8, -18.0],[sx * 3.0, -22.0],[sx * 1.0, -8.0]]).map(([x, y]) => [x * .76, y * .74]);
  for (const sx of [-1, 1]) {
    const lap = extrude(lapPts(sx), 2.0, sx < 0 ? 0x9ba7b9 : 0x8e9bae, { soft: true, rim: RIM, fat: 1.035, bevel: .55 });
    bendZ(lap, (x, y) => -Math.pow(Math.abs(x) / 18, 1.7) * 6 + y * .09 + y * y * .02);
    lap.position.set(0, 58.6, 10.6);
    cowl.add(lap);
  }
  for (const sx of [-1, 1]) {
    const fold = extrude(cr([[sx * 1.6, 6.4],[sx * 6.0, 5.4],[sx * 10.4, .6],[sx * 12.6, -8.0],[sx * 10.0, -6.4],[sx * 8.8, -13.6],[sx * 5.4, -8.4],[sx * 2.2, -9.6],[sx * 1.2, -2.0]]), 1.6, COWL, { soft: true, rim: RIM, fat: 1.035, bevel: .5 });
    fold.position.set(0, 58.8, 11.4); bendZ(fold, (x, y) => -Math.pow(Math.abs(x) / 13, 1.8) * 4.4);
    cowl.add(fold);
  }
  body.add(cowl);
  // ---- 头：黑铁牛角盔 ----
  const head = new THREE.Group(); head.position.set(0, HEAD_Y, 0);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(9.8, 16, 12), solid(0x26334a));
  dome.scale.set(1, 1.04, .94); dome.position.set(0, 16.6, 0); head.add(edge(dome, 1.045, RIM, 1.08));
  const jaw = rod(8.6, 7.2, 10.5, 0x1e2a40, 0, 8.6, .4, 12, 1.055, RIM); head.add(jaw);
  // 面甲板
  const face = extrude([[-5.8, 18.6],[5.8, 18.6],[6.4, 13.2],[4.8, 8.4],[-4.8, 8.4],[-6.4, 13.2]], 3.4, 0x2c3d58, { rim: RIM, fat: 1.05 });
  face.position.set(0, 0, 8.6); head.add(face);
  // 蓝光眼缝（外高内低的斜眼）
  for (const sx of [-1, 1]) {
    const e = extrude([[1.1, 1.4],[4.9, 2.5],[5.1, .5],[3.6, -.9],[1.2, -1.4]], 1.2, CY, { mat: eyeGlow(CY), edge: true, fat: 1.2, bevel: .25 });
    e.scale.x = sx; e.position.set(0, 14.6, 10.7); head.add(e);
  }
  // 竖条面甲格栅
  for (const x of [-3.0, -1.0, 1.0, 3.0]) head.add(box(.72, 6.4, .9, 0x0b1220, x, 9.6, 10.6, 1.04));
  head.add(box(14.4, 1.7, 2.4, 0x364a64, 0, 18.6, 8.8, 1.06, RIM));             // 眉甲
  // 一对大牛角
  for (const sx of [-1, 1]) {
    head.add(limb([[sx * 7.4, 16.4, .2],[sx * 11.8, 19.8, -.4],[sx * 15.2, 26.2, -1.0],[sx * 16.0, 33.6, -1.6],[sx * 14.2, 40.0, -2.3]], [3.4, 3.1, 2.4, 1.5, .34], 0xa9b3c1, 8, RIM));
    const hr = ring(3.4, .85, 0x3a4a62, sx * 8.4, 17.4, .1, Math.PI / 2, sx * -.55, RIM, 12);
    head.add(hr);
  }
  body.add(head);
  // ---- 手臂 ----
  const hsr = [12.4, 42.0, 8.2], hsl = [-12.4, 42.0, 8.2];
  const arms = new THREE.Group();
  arms.add(buildArm(1, [10.4, 51.6, 0], hsr, 1.4, D, A, RIM));
  arms.add(buildArm(-1, [-10.4, 51.6, 0], hsl, 1.4, D, A, RIM));
  body.add(arms);
  // ---- 武器：双雷巨锤（握点在原点组，各自在 ±x）----
  const weapon = new THREE.Group();
  const hammer = (dir) => {
    const h = new THREE.Group();
    h.add(rod(1.95, 1.7, 35, 0x2b3140, 0, 2, 0, 8, 1.08, RIM));                 // 锤柄
    for (const y of [-8, -1, 6]) h.add(ring(2.15, .5, 0x7f8ea3, 0, y, 0, Math.PI / 2, 0, 0, 12));
    h.add(ball(2.5, 0x8d9bb0, 0, -15.4, 0, 1.06, 10, RIM));                    // 柄尾
    const head = new THREE.Group(); head.position.set(0, 19.6, 0);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(10.6, 10.6, 15, 14), solid(ST));
    drum.rotation.z = Math.PI / 2;                                             // 鼓形锤头横置
    head.add(edge(drum, 1.045, RIM, 1.08));
    for (const off of [-7.4, 0, 7.4]) {                                         // 三道箍环
      const band = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.2, 1.9, 14), solid(off ? ST_D : 0x5d6a7e));
      band.rotation.z = Math.PI / 2; band.position.x = off;
      head.add(edge(band, 1.04, off ? RIM : 0, 1.07));
    }
    for (const sx of [-1, 1]) {                                                 // 锤面纹
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, .9, 8), solid(0x9fabbc));
      plate.rotation.z = Math.PI / 2; plate.position.x = sx * 8.3; head.add(plate);
    }
    // 锤面上的蓝色雷纹
    for (const sx of [-1, 1]) {
      head.add(put(new THREE.Mesh(new THREE.BoxGeometry(.5, 8.5, 1.0), glow(CY, 1.9)), sx * 8.9, 1.2, 0).rotateX(.5));
      head.add(put(new THREE.Mesh(new THREE.BoxGeometry(.5, 5.5, 1.0), glow(CY, 1.9)), sx * 8.9, -3.2, 2.0).rotateX(-.6));
    }
    // 锤头周围缠绕的雷弧
    for (const k of [-1, 1]) {
      const bolt = limb([[k * 9.4, 4.2, 3.0],[k * 13.2, 8.6, 1.2],[k * 11.6, 12.2, -1],[k * 15.8, 16.0, -3]], [.55, .45, .4, .28], CY, 4);
      bolt.children.forEach(m => { if (m.material && m.material.color) m.material = glow(CY, 2.2); });
      head.add(bolt);
    }
    h.add(head);
    h.rotation.z = dir * -1.22;                                                 // 锤头朝外上方抡开
    h.position.set(dir * 12.4, 3.4, 1.6);
    return h;
  };
  const hR = hammer(1), hL = hammer(-1);
  weapon.add(hR, hL);
  weapon.userData = { hL, hR };
  body.add(weapon);
  const fx = buildFx(ROLE_CFG[4]); body.add(fx);
  return { legs, head, cape: cowl, arms, weapon, fx, halo: null, home: [0, 42.0, 8.2], idle: [0, 0] };
}

// =====================================================================
// 角色 5 · 苍空枪骑 / 天空精灵： 冰白面具 + 双长弯角 + 羽翼披风 + 晶刃长枪
// =====================================================================
function buildLancer(body) {
  const RIM = 0xa9d8ff, A = 0xbcd2e8, L = 0xe6f1fc, D = 0x6d86a8, SH = 0x8fb4da, WH = 0xeaf3fc, CY = 0x2ee2f7, SILV = 0xdbe8f6;
  const legs = buildLegs(body, { hip: 30, gap: 4.6, thick: .86, armor: A, lite: L, boot: 0x9db9d8, rim: RIM });
  // 胯 / 细腰 / 胸甲（冰白）
  body.add(rod(5.0, 4.5, 4.4, A, 0, 31, 0, 10, 1.06, RIM));
  body.add(rod(3.6, 4.3, 8, D, 0, 37.6, 0, 10, 1.06, RIM));
  body.add(rod(6.4, 4.9, 11, A, 0, 47.6, 0, 10, 1.06, RIM));
  body.add(rod(2.9, 2.9, 2, SILV, 0, 41.4, 0, 10, 1.06, RIM));
  // 胸前冰白护甲片 + 青蓝宝石
  body.add(extrude([[-3.4, 55.4],[3.4, 55.4],[3.8, 49.6],[2.0, 44.2],[0, 42.6],[-2.0, 44.2],[-3.8, 49.6]], 2.4, L, { soft: true, rim: RIM, fat: 1.06, bevel: .6 }));
  const lGem = put(new THREE.Mesh(new THREE.OctahedronGeometry(1.35), eyeGlow(CY)), 0, 50.6, 6.4); lGem.scale.set(.8, 1.65, .5); body.add(lGem);
  body.add(rod(4.8, 5.8, 3.6, D, 0, 55.4, -.2, 10, 1.06));
  // 细肩甲（冰蓝弧片）
  for (const sx of [-1, 1]) {
    const p = extrude([[-3.4, 2.2],[3.4, 2.2],[4.6, -.4],[2.6, -2.6],[-2.6, -2.6],[-4.6, -.4]], 6.2, A, { rim: RIM, fat: 1.06 });
    p.position.set(sx * 8.6, 53.2, 0); p.rotation.z = sx * -.34; body.add(p);
    body.add(ball(2.6, L, sx * 7.4, 53.6, 1.2, 1.06, 10, RIM));
  }
  // 短裙甲 + 青蓝腰饰
  body.add(ring(5.2, 1.05, CY, 0, 41.6, .2, .28, 0, 0, 18));
  for (const [sx, h] of [[0, 13], [-1, 11], [1, 11]]) {
    const t = extrude([[-2.6, 39.6],[2.6, 39.6],[2.2, 39.6 - h + 3],[0, 39.6 - h],[-2.2, 39.6 - h + 3]], 1.6, sx ? 0xa9c6e2 : L, { soft: true, rim: RIM, fat: 1.05, bevel: .4 });
    if (sx) { t.position.set(sx * 4.8, 0, 3.0); t.rotation.y = sx * .42; }
    body.add(t);
  }
  // ---- 羽翼披风：三层羽片往两侧铺开 ----
  const cape = new THREE.Group(); cape.position.set(0, 55.5, -4.2);
  const backCape = extrude([[-10, 0],[-16, -12],[-19, -30],[-12, -26],[-8, -42],[0, -34],[8, -42],[12, -26],[19, -30],[16, -12],[10, 0]], 1.6, SH, { soft: true, rim: RIM, fat: 1.03, bevel: .5 });
  bendZ(backCape, (x, y) => -Math.abs(x) * .3 - y * .05);
  cape.add(backCape);
  // 左右各 5 条独立羽片：从肩根向外扇形甩开，上层最长最平，越往下越垂
  const feats = [
    [-1, 184, 68, 0xdfeefc],[-1, 198, 62, 0xbcd7ef],[-1, 214, 54, 0xa4c4e8],[-1, 232, 44, 0xbcd7ef],[-1, 252, 34, 0x9dbfe4],
    [1, -4, 70, 0xe6f2fd],[1, 12, 62, 0xc4dcf2],[1, 28, 54, 0xa9c9ec],[1, 46, 44, 0xc4dcf2],[1, 66, 34, 0x9dbfe4],
  ];
  feats.forEach(([dir, deg, L, col], i) => {
    const k = i % 5;
    const pts = [[0, 2.6],[L * .28, 6.2],[L * .72, 5.4],[L, 0],[L * .72, -5.4],[L * .28, -6.2],[0, -2.6]];
    const w = extrude(pts, 1.3, col, { soft: true, rim: RIM, fat: 1.035, bevel: .35 });
    bendZ(w, (x) => -Math.pow(x / L, 2) * 9);
    w.position.set(dir * 6.2, 51.2 - k * 1.6, 1.8 - k * .7);
    w.rotation.z = deg * Math.PI / 180;
    cape.add(w);
  });
  body.add(cape);
  // ---- 头 ----
  const head = new THREE.Group(); head.position.set(0, HEAD_Y, 0);
  const mask = extrude(cr([[0, 23],[6.4, 21.2],[8.4, 14.4],[7.9, 7.2],[4.5, 2.0],[0, .4],[-4.5, 2.0],[-7.9, 7.2],[-8.4, 14.4],[-6.4, 21.2]], 5), 5.4, WH, { soft: true, fat: 1.045, rim: RIM, rimFat: 1.085, bevel: .95 });
  mask.position.set(0, 0, 2); head.add(mask);
  // 青色发光斜眼（带黑眼窝）
  for (const sx of [-1, 1]) {
    const hole = extrude(cr([[.4, 15.0],[2.4, 16.0],[4.3, 15.4],[4.7, 13.2],[3.8, 11.4],[2.0, 11.9],[.7, 13.0]], 5), .9, 0, { mat: ink(0x060a12), edge: false, bevel: .2 });
    hole.scale.x = sx; hole.position.set(0, 0, 5.3); head.add(hole);
    const eye = extrude([[1.3, 14.6],[2.6, 15.2],[3.9, 14.6],[3.8, 13.4],[2.9, 12.7],[1.7, 13.4]], 1.0, CY, { mat: eyeGlow(0x3ce8fb), edge: false, bevel: .15 });
    eye.scale.x = sx; eye.position.set(0, 0, 5.7); head.add(eye);
  }
  // 双长弯角
  for (const sx of [-1, 1]) {
    head.add(limb([[sx * 3.0, 22.4, 1.1],[sx * 5.2, 29.4,.8],[sx * 8.2, 36.4,.3],[sx * 11.6, 42.4,-.4],[sx * 13.2, 48.6,-1.2]], [2.35, 2.05, 1.6, 1.05, .32], WH, 8, RIM));
  }
  body.add(head);
  // ---- 手臂 ----
  const hsr = [10.6, 40.4, 8.8], hsl = [-7.4, 34.0, 6.6];
  const arms = new THREE.Group();
  arms.add(buildArm(1, [7.6, 52.0, 0], hsr, .92, D, A, RIM));
  arms.add(buildArm(-1, [-7.6, 52.0, 0], hsl, .92, D, A, RIM));
  body.add(arms);
  // ---- 武器：晶刃长枪（握点在原点，枪头沿 +y）----
  const weapon = new THREE.Group();
  const spear = new THREE.Group();
  spear.add(rod(1.05, 1.3, 100, SILV, 0, -2, 0, 8, 1.08, RIM));
  for (const y of [-42, -24, 0, 22, 38]) spear.add(ring(1.6, .42, CY, 0, y, 0, Math.PI / 2, 0, 0, 12));
  // 枪头：晶刃（中脊 + 两侧羽刃）
  const tip = extrude(cr([[0, 24],[3.2, 14],[4.4, 6],[3.0, -1],[0, -5],[-3.0, -1],[-4.4, 6],[-3.2, 14]], 5), 1.9, 0xf2f8ff, { soft: true, rim: 0x9fe8ff, rimFat: 1.1, fat: 1.05, bevel: .5 });
  tip.position.set(0, 50.5, 0); spear.add(tip);
  for (const sx of [-1, 1]) {
    const barb = extrude([[0, 0],[sx * 6.2, -3.4],[sx * 4.0, -8.6],[sx * 1.2, -5.6]], 1.3, 0xcfe6fa, { soft: true, rim: RIM, fat: 1.05, bevel: .3 });
    barb.position.set(sx * 1.6, 45.6, 0); spear.add(barb);
  }
  spear.add(put(new THREE.Mesh(new THREE.TorusGeometry(3.6, .6, 6, 18), glow(CY, 2.2)), 0, 44.2, 0).rotateX(Math.PI / 2));
  // 尾刃 + 飘带
  const tail = extrude([[0, 0],[2.4, -4],[1.8, -10],[0, -14],[-1.8, -10],[-2.4, -4]], 1.6, 0xe4effa, { soft: true, rim: RIM, fat: 1.05, bevel: .4 });
  tail.position.set(0, -50, 0); spear.add(tail);
  for (const sx of [-1, 1]) {
    const rib = extrude([[0, 0],[sx * 3.4, -5],[sx * 5.6, -12],[sx * 2.6, -9],[sx * .6, -4]], .9, 0x8fc4ee, { soft: true, rim: RIM, fat: 1.05, bevel: .25 });
    rib.position.set(sx * 1.4, 40.6, .4); spear.add(rib);
  }
  weapon.add(spear);
  weapon.userData = { spear, tip };
  body.add(weapon);
  const fx = buildFx(ROLE_CFG[5]); body.add(fx);
  return { legs, head, cape, arms, weapon, fx, halo: null, home: [2.0, 40.4, 8.8], idle: [-.04, -.52] };
}

// ---------- 特效（沿用原有环绕物）----------
function buildFx(cfg) {
  const g = new THREE.Group();
  const items = [];
  if (cfg.fx === 'fire') {
    for (let i = 0; i < 5; i++) {
      const e = spark(1.5 + (i % 3) * .35, 0xff7038, (i % 2 ? 1 : -1) * (13 + i * 3), 14 + i * 6, 6, 1.8);
      g.add(e);
      items.push({ m: e, y0: e.position.y, rise: true, sp: 2.2 + i * .4, off: i * 1.3 });
    }
  } else if (cfg.fx === 'void') {
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      const t = limb(
        [[sx * 12, 30 - i * 6, -4], [sx * (16 + i * 3), 22 - i * 7, -8], [sx * (19 + i * 4), 14 - i * 8, -12]],
        [3.2 - i * .6, 2.4 - i * .5, 1.5 - i * .4], 0x2a1244
      );
      g.add(t);
      items.push({ m: t, wig: sx, off: i * 2.1 });
    }
  } else if (cfg.fx === 'stars') {
    for (let i = 0; i < 4; i++) {
      const s = spark(1.7, 0xaeeaff, 0, 26 + (i % 2) * 22, 8, 2.0);
      g.add(s);
      items.push({ m: s, orbit: true, a: i * 1.7, r: 16 + (i % 2) * 6, y0: s.position.y });
    }
    for (const [x, y] of [[-11, 58], [12, 52], [3, 66]]) {
      const c = spark(2.0, 0x8ce8ff, x, y, 5, 2.2);
      g.add(c);
      items.push({ m: c, bob: 1.6, off: x });
    }
  } else if (cfg.fx === 'thunder') {
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      const b = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        b.add(put(new THREE.Mesh(new THREE.BoxGeometry(2.4, 9, 2.4), glow(0x66d4ff, 2.0)), sx * (k % 2 ? 3.5 : -3.5), -k * 8.5, 0));
      }
      b.position.set(sx * (23 + i * 5), 40 - i * 9, 8);
      g.add(b);
      items.push({ m: b, flash: true, off: i * 1.3 + sx });
    }
  } else if (cfg.fx === 'feathers') {
    for (let i = 0; i < 5; i++) {
      const f = cone(1.5, 5.5, 0xeaf2fa, (i % 2 ? 1 : -1) * (8 + i * 3), 22 + i * 5, 8, 6);
      f.scale.z = .4;
      g.add(f);
      items.push({ m: f, y0: f.position.y, rise: false, sp: .8 + i * .18, off: i * 1.1 });
    }
  } else if (cfg.fx === 'wind') {
    for (let i = 0; i < 3; i++) {
      const s = put(new THREE.Mesh(new THREE.BoxGeometry(9, .7, .7), glow(0x66ff99, 1.6)), 0, 20 + i * 12, 8);
      g.add(s);
      items.push({ m: s, sway: true, y0: s.position.y, off: i * 2.7 });
    }
  }
  g.userData.items = items;
  return g;
}
function animFx(fx, t) {
  if (!fx) return;
  for (const it of fx.userData.items) {
    if (it.rise !== undefined) {
      const span = 7;
      it.m.position.y = it.rise ? it.y0 + ((t * it.sp + it.off) % span) : it.y0 + span - ((t * it.sp + it.off) % span);
      it.m.rotation.y = t * 1.4 + it.off;
    } else if (it.bob !== undefined) {
      it.m.position.y = it.y0 + Math.sin(t * 2.1 + it.off) * it.bob;
    } else if (it.orbit) {
      it.m.position.x = Math.cos(t * 1.1 + it.a) * it.r;
      it.m.position.y = it.y0 + Math.sin(t * 1.4 + it.a) * 3;
    } else if (it.wig) {
      it.m.rotation.z = it.wig * (.25 + Math.sin(t * 2.2 + it.off) * .15);
    } else if (it.flash) {
      it.m.visible = Math.sin(t * 16 + it.off * 3) > -.3;
    } else if (it.sway) {
      it.m.position.x = Math.sin(t * 1.3 + it.off) * 10;
    }
  }
}

// ---------- 3D 武器分件辅助：弓弦拉放 / 挥砍光弧 ----------
function aimCyl(mesh, x0, y0, z0, x1, y1, z1) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || .001;
  mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
}
// 拉弓：draw 0=弦绷直，1=拉满；箭跟着弦后移
function poseBow(u, draw) {
  const sub = u.sub;
  if (!sub || !sub.strs) return;
  draw = Math.max(0, Math.min(1.2, draw));
  const nx = -15 * draw;
  aimCyl(sub.strs[0], 0, 37, -.2, nx, 0, -.2);
  aimCyl(sub.strs[1], 0, -37, -.2, nx, 0, -.2);
  sub.arrow.position.set(nx * .7, 0, 0);
  sub.arrow.visible = true;
  if (sub.bow) sub.bow.scale.set(1 + .03 * draw, 1 - .025 * draw, 1);
}

const SLASH_COL = [0xff6a76, 0xc18cff, 0x7dffa8, 0x86dcff, 0x6fe8ff, 0xbfe4ff];
function buildSlash(role) {
  const g = new THREE.Group();
  g.visible = false;
  const col = SLASH_COL[role | 0] || 0xffffff;
  const arcs = [];
  if (role === 0 || role === 1 || role === 3 || role === 4) {
    const R = role === 0 ? 42 : role === 1 ? 33 : role === 3 ? 38 : 40;
    const ARC = role === 0 ? 2.0 : role === 1 ? 2.4 : role === 3 ? 2.0 : 2.2;
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(R - i * 4.5, i ? .8 : 1.7, 6, 28, ARC), lightMat(i ? 0xffffff : col, i ? .9 : .6));
      m.userData.baseOp = i ? .9 : .58;
      g.add(m); arcs.push(m);
    }
    // 弧线与武器同挂在一个武器组里：剑/刃/杖头朝上(+y)，剑朝下(-y)，弧面始终贴在挥动平面并跟着武器走。
    const up = role !== 0;
    const base = up ? Math.PI / 2 - ARC : -Math.PI / 2 - ARC;
    g.userData = { kind: 'arc', arcs, base, sweep: role === 1 ? .35 : .28, attached: true, posZ: 2.2 };
  } else if (role === 5) {
    const lines = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, i === 1 ? 1.6 : 1.0, 1.0), lightMat(i === 1 ? 0xffffff : col, .85));
      m.userData.baseOp = i === 1 ? .9 : .7;
      m.userData.len = 62 + i * 14;
      m.position.y = (i - 1) * 4.2;
      m.position.z = 1.5;
      g.add(m); lines.push(m);
    }
    g.userData = { kind: 'lines', lines };
  } else {
    // 游侠：松弦瞬间的一道绿色气流
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 1.4), lightMat(col, .8));
    m.userData.baseOp = .8;
    m.position.z = 1.5;
    g.add(m);
    g.userData = { kind: 'streak', lines: [m] };
    m.userData.len = 46;
  }
  return g;
}
function updateSlash(u, prog, alpha, s) {
  const sl = u.slash;
  if (!sl) return;
  if (alpha <= .02) { sl.visible = false; return; }
  sl.visible = true;
  const ud = sl.userData;
  if (ud.kind === 'arc') {
    sl.rotation.z = ud.base + ud.sweep * prog;
    for (const m of ud.arcs) m.material.opacity = m.userData.baseOp * alpha;
  } else {
    sl.rotation.z = s > 0 ? 0 : Math.PI;
    for (const m of ud.lines) {
      m.material.opacity = m.userData.baseOp * alpha;
      const len = m.userData.len * (0.55 + 0.75 * prog);
      m.scale.x = len;
      m.position.x = len * .55;
    }
  }
}
// 重置每个角色武器分件的待机姿态（避免上一帧动作残留）
function resetWeaponSub(u, t, now) {
  const sub = u.sub;
  if (!sub) return;
  if (sub.dr) {
    sub.dr.position.set(8.6, -4.2, .2); sub.dr.rotation.set(0, 0, .72);
    sub.dl.position.set(-8.6, -4.2, -.5); sub.dl.rotation.set(0, 0, -.72);
  }
  if (sub.hR) {
    sub.hR.position.set(12.4, 3.4, 1.6); sub.hR.rotation.set(0, 0, -1.22);
    sub.hL.position.set(-12.4, 3.4, 1.6); sub.hL.rotation.set(0, 0, 1.22);
  }
  if (sub.strs) poseBow(u, 0);
  if (sub.staff) {
    sub.staff.rotation.set(0, 0, 0);
    sub.staff.position.set(0, 0, 0);
    sub.starHead.rotation.z = t * 1.1;
    const pulse = 1 + .1 * Math.sin(t * 4.2);
    sub.gem.scale.set(.7 * pulse, 1.5, .5 * pulse);
    sub.crystals.forEach((c, i) => { c.rotation.y = t * 2 + i * 2.1; c.scale.set(.6, 1.6, .45); });
  }
  if (sub.spear) {
    sub.spear.rotation.set(0, 0, 0);
    sub.spear.position.set(0, 0, 0);
    sub.tip.scale.set(1, 1, 1);
  }
  if (sub.sw) { sub.sw.rotation.set(0, 0, 0); }
}

// ---------- 翻滚闪避专属痕迹（六职业各一套，挂角色脚下随位置移动）----------
function buildDodgeFx(role) {
  const g = new THREE.Group();
  g.visible = false;
  const col = SLASH_COL[role] || 0xffffff;
  const mkRing = (R, tube, c, op) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 6, 32), lightMat(c, op));
    m.rotation.x = Math.PI / 2;
    m.userData.baseOp = op;
    g.add(m);
    return m;
  };
  const ud = { role, col, ring: null, ring2: null, bars: [], dots: [], stars: [] };
  if (role === 0) {                              // 赤刃骑士：贴地红金尘环 + 飞溅火星
    ud.ring = mkRing(20, 2.3, 0xff6a76, .72);
    ud.ring2 = mkRing(12.5, 1.3, 0xffd08a, .55);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 1.9), lightMat(0xffd08a, .85));
      m.userData.baseOp = .85; g.add(m); ud.dots.push(m);
    }
  } else if (role === 1) {                       // 紫影刺客：三道紫色残影线 + 暗紫弧环
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lightMat(i === 1 ? 0xf0dcff : 0xb78cff, .8));
      m.userData.baseOp = .8; g.add(m); ud.bars.push(m);
    }
    ud.ring = mkRing(19, 1.5, 0xb78cff, .55);
  } else if (role === 2) {                       // 翠羽游侠：旋风环 + 向上飘卷的翠羽
    ud.ring = mkRing(19, 2.0, 0x6ee0ae, .65);
    ud.ring2 = mkRing(12, 1.2, 0xe2fff2, .5);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.4, 5.2, 5), lightMat(i % 2 ? 0xe2fff2 : 0x6ee0ae, .8));
      m.userData.baseOp = .8; g.add(m); ud.dots.push(m);
    }
  } else if (role === 3) {                       // 星辉法师：蓝色星环 + 环绕的六颗星晶
    ud.ring = mkRing(21, 1.6, 0x62baff, .6);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), lightMat(i % 2 ? 0xe6f7ff : 0x62baff, .9));
      m.userData.baseOp = .9; g.add(m); ud.stars.push(m);
    }
  } else if (role === 4) {                       // 雷铸战将：厚重青白地环 + 四散雷弧
    ud.ring = mkRing(22, 2.8, 0x43dce8, .78);
    ud.ring2 = mkRing(14, 1.5, 0xf0ffff, .6);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(5.5, .8, .8), lightMat(i % 2 ? 0x43dce8 : 0xf0ffff, .9));
      m.userData.baseOp = .9; g.add(m); ud.bars.push(m);
    }
  } else {                                       // 苍空枪骑：拉长白蓝速度线 + 风环
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, .9, .9), lightMat(i === 1 ? 0xffffff : 0xa8d8ff, .8));
      m.userData.baseOp = .8; g.add(m); ud.bars.push(m);
    }
    ud.ring = mkRing(20, 1.7, 0xa8d8ff, .6);
  }
  g.userData = ud;
  return g;
}
function updateDodgeFx(u, k, s, now) {
  const fx = u.dodgeFx;
  if (!fx) return;
  const e = Math.sin(Math.PI * k), role = u.role, ud = fx.userData;
  fx.visible = e > .02;
  if (!fx.visible) return;
  const ring = (r, sc, op) => {
    if (!r) return;
    r.scale.setScalar(sc);
    r.material.opacity = r.userData.baseOp * op * e;
  };
  if (role === 0) {
    ring(ud.ring, .55 + 1.15 * e, 1);
    ring(ud.ring2, .6 + .9 * e, .9);
    ud.dots.forEach((m, i) => {
      const a = i * 1.26 + now / 300;
      m.position.set(-s * (8 + 24 * e) + Math.cos(a) * 5, 3 + ((i * 9 + k * 42) % 22), Math.sin(a) * 5 + 2);
      m.scale.setScalar(.6 + 1.1 * e);
      m.material.opacity = .85 * e;
    });
  } else if (role === 1) {
    ring(ud.ring, .65 + .95 * e, .9);
    ud.bars.forEach((m, i) => {
      const len = 30 + 22 * e + i * 7;
      m.scale.set(len, i === 1 ? 2.2 : 1.4, 1.2);
      m.position.set(-s * (18 + len * .45), 14 + i * 13, 2.6 + i * .6);
      m.material.opacity = (.8 - i * .14) * e;
    });
  } else if (role === 2) {
    ring(ud.ring, .55 + 1.1 * e, 1);
    ring(ud.ring2, .7 + .8 * e, .9);
    ud.dots.forEach((m, i) => {
      const a = now / 210 + i * 1.26;
      const rr = 15 + 11 * e;
      m.position.set(Math.cos(a) * rr, 8 + Math.sin(a) * rr * .55 + k * 30 + i * 3, Math.sin(a) * 5 + 2);
      m.rotation.set(.5, a, Math.sin(a) * .8);
      m.scale.setScalar(.7 + .45 * e);
      m.material.opacity = .8 * e;
    });
  } else if (role === 3) {
    ring(ud.ring, .6 + 1.05 * e, .95);
    ud.stars.forEach((m, i) => {
      const a = now / 150 + i * Math.PI * 2 / 6;
      const rr = 18 + 9 * e;
      m.position.set(Math.cos(a) * rr * s, 34 + Math.sin(a) * rr * .62, 3 + Math.cos(a) * 4);
      m.rotation.set(now / 260, a * 1.4, now / 300);
      m.scale.setScalar(.65 + .55 * e);
      m.material.opacity = .9 * e;
    });
  } else if (role === 4) {
    ring(ud.ring, .55 + 1.2 * e, 1);
    ring(ud.ring2, .65 + 1.0 * e, .95);
    const fl = .55 + .45 * Math.abs(Math.sin(now / 40 + k * 7));
    ud.bars.forEach((m, i) => {
      const side = i % 2 ? 1 : -1, tier = (i >> 1) + 1;
      m.position.set(side * s * (13 + 7 * e + tier * 3), 17 + tier * 13, 3 + (i % 2) * 2);
      m.rotation.set(0, 0, side * (i < 2 ? .65 : -.85) + Math.sin(now / 45 + i) * .25);
      m.scale.set(.7 + .5 * e, 1, 1);
      m.material.opacity = .9 * e * fl;
    });
  } else {
    ring(ud.ring, .65 + 1.0 * e, .95);
    ud.bars.forEach((m, i) => {
      const len = 42 + 26 * e + i * 8;
      m.scale.set(len, i === 1 ? 1.9 : 1.2, 1.0);
      m.position.set(-s * (16 + len * .46), 12 + i * 10, 2.8 + i * .4);
      m.material.opacity = (.8 - i * .13) * e;
    });
  }
}

// ---------- 六职业专属移动动作（3D）----------
// 步程周期（本地世界像素）：重甲慢、刺客快；累计走过的距离驱动步相，停下收步。
const WALK_CYCLE = [132, 84, 104, 160, 146, 116];
// 大招时序（秒）：与服务端 config.py 的 ULT_TOTAL / ULT_WINDUP 保持一致。
const ULT_TOTAL = [.92, .66, .80, 1.04, .94, .86];
const ULT_WINDUP = [.44, .20, .30, .58, .46, .34];

// 移动时跟脚的轻量专属痕迹（与翻滚特效分开，不占用 dodgeFx）。
function buildWalkFx(role) {
  const g = new THREE.Group();
  g.visible = false;
  const mkRing = (R, tube, c, op) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 5, 26), lightMat(c, op));
    m.rotation.x = Math.PI / 2;
    m.userData.baseOp = op;
    g.add(m);
    return m;
  };
  const ud = { role, ring: null, ring2: null, bits: [] };
  if (role === 0) {                              // 赤刃骑士：贴地红金尘环 + 飞溅火星
    ud.ring = mkRing(13, 1.1, 0xff6a76, .26);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), lightMat(0xffd08a, .75));
      m.userData.baseOp = .75; g.add(m); ud.bits.push(m);
    }
  } else if (role === 1) {                       // 紫影刺客：三道拉长暗紫残影
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lightMat(i === 1 ? 0xf0dcff : 0xb78cff, .65));
      m.userData.baseOp = .65; g.add(m); ud.bits.push(m);
    }
    ud.ring = mkRing(12, .8, 0xb78cff, .26);
  } else if (role === 2) {                       // 翠羽游侠：落脚风环 + 往上飘的翠羽
    ud.ring = mkRing(11, .9, 0x6ee0ae, .30);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(1.0, 4.0, 5), lightMat(i % 2 ? 0xe2fff2 : 0x6ee0ae, .72));
      m.userData.baseOp = .72; g.add(m); ud.bits.push(m);
    }
  } else if (role === 3) {                       // 星辉法师：脚下双星环 + 低空环绕星晶
    ud.ring = mkRing(15, 1.0, 0x62baff, .42);
    ud.ring2 = mkRing(9.5, .7, 0xe6f7ff, .35);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 0), lightMat(i % 2 ? 0xe6f7ff : 0x62baff, .85));
      m.userData.baseOp = .85; g.add(m); ud.bits.push(m);
    }
  } else if (role === 4) {                       // 雷铸战将：双地环 + 四散青白雷弧
    ud.ring = mkRing(14, 1.5, 0x43dce8, .34);
    ud.ring2 = mkRing(9, .8, 0xf0ffff, .26);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(4.2, .7, .7), lightMat(i % 2 ? 0x43dce8 : 0xf0ffff, .80));
      m.userData.baseOp = .80; g.add(m); ud.bits.push(m);
    }
  } else {                                       // 苍空枪骑：白蓝速度线 + 风环
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, .8, .8), lightMat(i === 1 ? 0xffffff : 0xa8d8ff, .68));
      m.userData.baseOp = .68; g.add(m); ud.bits.push(m);
    }
    ud.ring = mkRing(13, 1.0, 0xa8d8ff, .26);
  }
  g.userData = ud;
  return g;
}

function updateWalkFx(u, s, now, ph, on) {
  const fx = u.walkFx;
  if (!fx) return;
  fx.visible = !!on;
  if (!on) return;
  const role = u.role | 0, ud = fx.userData;
  const a = Math.abs(Math.sin(ph)), step = Math.max(0, Math.cos(ph * 2));
  const back = -s;
  const setRing = (r, sc, op) => { if (!r) return; r.scale.setScalar(sc); r.material.opacity = r.userData.baseOp * op; };
  if (role === 0) {
    setRing(ud.ring, .75 + .25 * step, .5 + .6 * step);
    ud.bits.forEach((m, i) => {
      const q = ((ph / (Math.PI * 2) + i * .21) % 1 + 1) % 1;
      m.position.set(back * (10 + q * 20) * (i % 2 ? 1 : .8), 2 + Math.sin(q * Math.PI) * 6, 2 + (i % 3 - 1) * 4);
      m.rotation.set(now / 200 + i, i * 1.2, 0);
      m.scale.setScalar((1 - q) * (.8 + .4 * step));
      m.material.opacity = (1 - q) * .7 * (.5 + .5 * step);
    });
  } else if (role === 1) {
    setRing(ud.ring, .9 + .15 * a, .7 + .4 * a);
    ud.bits.forEach((m, i) => {
      const len = 20 + 14 * a + i * 6;
      m.scale.set(len, i === 1 ? 1.5 : 1.0, 1.0);
      m.position.set(back * (16 + len * .42), 11 + i * 10 + Math.sin(ph + i) * 1.5, 2.5 + i * .5);
      m.material.opacity = (.62 - i * .12) * (.65 + .35 * a);
    });
  } else if (role === 2) {
    setRing(ud.ring, .7 + .5 * (1 - step), .4 + .6 * step);
    ud.bits.forEach((m, i) => {
      const q = ((ph / (Math.PI * 2) + i * .2) % 1 + 1) % 1;
      const yy = 4 + Math.sin(q * Math.PI) * 26 + i * 1.5;
      m.position.set(back * (8 + q * 22) + Math.sin(now / 210 + i * 1.3) * 4, yy, 2 + Math.cos(now / 190 + i) * 4);
      m.rotation.set(.6, now / 230 + i, Math.sin(now / 240 + i) * .8 + q * 2.2);
      m.scale.setScalar((1 - q * .55) * .95);
      m.material.opacity = (1 - q) * .7;
    });
  } else if (role === 3) {
    const hov = .5 + .5 * Math.sin(now / 300);
    setRing(ud.ring, .88 + .10 * hov, .8 + .3 * hov);
    setRing(ud.ring2, .82 + .12 * (1 - hov), .65 + .25 * (1 - hov));
    ud.bits.forEach((m, i) => {
      const ang = now / 430 + i * Math.PI / 3;
      const rr = 12.5 + 3.0 * Math.sin(now / 360 + i * 1.4);
      m.position.set(Math.cos(ang) * rr, 2.4 + 2.2 * Math.sin(now / 310 + i * 2.1), Math.sin(ang) * rr * .55 + 2.5);
      m.rotation.set(now / 500 + i, ang * 1.3, now / 600);
      m.scale.setScalar(.72 + .22 * Math.sin(now / 250 + i * 1.8));
      m.material.opacity = .55 + .3 * Math.sin(now / 280 + i * 1.7);
    });
  } else if (role === 4) {
    const fl = .55 + .45 * Math.abs(Math.sin(now / 55 + ph));
    setRing(ud.ring, .85 + .25 * step, .45 + .55 * step);
    setRing(ud.ring2, .9 + .16 * a, .35 + .45 * step);
    ud.bits.forEach((m, i) => {
      const side = i % 2 ? 1 : -1, tier = i >> 1;
      m.position.set(side * (8 + 4 * tier + 5 * a), 3 + (i * 3.2 + (ph * 5 % 6)) % 9, 3 + side * 2.5);
      m.rotation.set(.2, now / 90 + i, side * (.35 + .25 * Math.sin(now / 40 + i * 2)));
      m.scale.set(2.2 + 2.0 * step, .7, .7);
      m.material.opacity = (.35 + .55 * fl) * (.55 + .45 * step);
    });
  } else {
    setRing(ud.ring, .85 + .15 * a, .55 + .35 * a);
    ud.bits.forEach((m, i) => {
      const len = 24 + 16 * a + i * 9;
      m.scale.set(len, i === 1 ? 1.5 : .9, .9);
      m.position.set(back * (15 + len * .44), 10 + i * 10.5 + Math.sin(ph + i * 1.2) * 1.2, 2.6 + (i % 2) * 1.2);
      m.material.opacity = (.64 - i * .10) * (.6 + .4 * a);
    });
  }
}

// 六职业 3D 步态：腿、躯干重心、披风、武器分件一起动，各自节奏和姿态不同。
function applyWalk3D(u, role, s, now, ph) {
  const body = u.body, head = u.head, L = u.legs[0], R = u.legs[1], w = u.weapon, sub = u.sub || {};
  const lb = u.legBase;
  const s1 = Math.sin(ph), a = Math.abs(s1), step = Math.max(0, Math.cos(ph * 2));
  const lL = Math.max(0, s1), lR = Math.max(0, -s1);
  const t = now / 1000;
  if (role === 0) {              // 赤刃骑士：重甲沉步，肩膀左右压、巨剑像钟摆一样晃
    body.position.set(s * 2.2 * s1, 1.2 + 1.6 * a, 0);
    body.rotation.set(.015 * a, s * (.13 + .02 * s1), -s * (.06 + .035 * s1));
    head.rotation.set(.015 + .02 * a, s * .18, s * .025 * s1);
    L.position.set(lb[0].x - 1.5 * a, lb[0].y + 4.5 * lL, lb[0].z);
    R.position.set(lb[1].x + 1.5 * a, lb[1].y + 4.5 * lR, lb[1].z);
    L.rotation.set(-.10 - .52 * lL + .30 * lR, 0, -.18 - .12 * lL);
    R.rotation.set(-.10 - .52 * lR + .30 * lL, 0, .18 + .12 * lR);
    u.cape.rotation.set(-.06 - .09 * a, 0, s * (.04 + .11 * s1));
    w.rotation.set(u.idle[0] - .05 * a, 0, s * (u.idle[1] + .13 * s1 + .03 * a));
    if (sub.sw) sub.sw.rotation.x = .12 * s1;
  } else if (role === 1) {       // 紫影刺客：压低身子快步疾走，双刃反手交替甩动
    body.position.set(s * 3.8 * s1, -1.4 + 1.7 * a, 0);
    body.rotation.set(.02 * a, s * (.18 + .06 * s1), -s * (.115 + .05 * s1));
    head.rotation.set(.05 + .015 * a, s * .16, 0);
    L.position.set(lb[0].x - .8 * a, lb[0].y + 6.0 * lL, lb[0].z);
    R.position.set(lb[1].x + .8 * a, lb[1].y + 6.0 * lR, lb[1].z);
    L.rotation.set(-.22 - .58 * lL + .34 * lR, 0, -.12 - .10 * lL);
    R.rotation.set(-.22 - .58 * lR + .34 * lL, 0, .12 + .10 * lR);
    u.cape.rotation.set(-.14 - .10 * a, 0, s * (.08 + .13 * s1));
    w.rotation.set(u.idle[0] - .07 * a, 0, s * (u.idle[1] + .12 * s1));
    if (sub.dr) {
      sub.dr.rotation.z += .38 * s1; sub.dl.rotation.z += .38 * s1;
      sub.dr.position.y += 1.6 * lL; sub.dl.position.y += 1.6 * lR;
    }
  } else if (role === 2) {       // 翠羽游侠：轻盈弹跳步，整人起落、弓随身点
    body.position.set(s * 1.6 * s1, 4.2 * a, 0);
    body.rotation.set(.02 * a, s * .13, -s * (.055 + .025 * s1));
    const sq = .04 * step, st = .05 * a;
    body.scale.set(1 - st * .5 + sq, 1 + st - sq, 1);
    head.rotation.set(-.03 + .04 * a, s * .18, s * .02 * s1);
    L.position.set(lb[0].x - .8 * a, lb[0].y + 1.8 * a, lb[0].z);
    R.position.set(lb[1].x + .8 * a, lb[1].y + 1.8 * a, lb[1].z);
    L.rotation.set(-.18 - .40 * lL + .22 * lR, 0, -.24 - .08 * lL);
    R.rotation.set(-.18 - .40 * lR + .22 * lL, 0, .24 + .08 * lR);
    u.cape.rotation.set(-.08 - .18 * a, 0, s * (.05 + .11 * s1));
    w.rotation.set(u.idle[0] - .10 * a, 0, s * (u.idle[1] + .11 * s1 + .04 * a));
  } else if (role === 3) {       // 星辉法师：离地悬浮滑行，不迈腿，杖头星辉与光环一起飘
    const hover = Math.sin(now / 300 + ph * .15);
    body.position.set(s * 2.6 * Math.sin(ph * .5), 6.8 + hover * 1.7, 0);
    body.rotation.set(.025 * Math.cos(now / 340), s * (.13 + .04 * Math.sin(ph * .5)), -s * (.04 + .02 * Math.sin(ph * .5)));
    head.rotation.set(-.04, s * .2, 0);
    L.position.set(lb[0].x, lb[0].y + 1.4 + .7 * hover, lb[0].z);
    R.position.set(lb[1].x, lb[1].y + 1.0 - .7 * hover, lb[1].z);
    L.rotation.set(.28 + .08 * Math.sin(ph * .5), 0, -.12);
    R.rotation.set(.20 - .08 * Math.sin(ph * .5), 0, .12);
    w.rotation.set(u.idle[0] - .08 + .03 * hover, 0, s * (u.idle[1] + .10 * Math.sin(ph * .5)));
    if (sub.staff) {
      sub.staff.rotation.z = s * (-.12 + .10 * Math.sin(now / 300));
      sub.starHead.rotation.z = t * 2.4 + Math.sin(now / 160) * .3;
      sub.crystals.forEach((c, i) => {
        const sc = 1 + .10 * Math.sin(now / 190 + i * 1.7);
        c.scale.set(.6 * sc, 1.6 * sc, .45 * sc);
      });
    }
    if (u.halo) { u.halo.position.y += Math.sin(now / 220) * 1.2; u.halo.rotation.y += .03; }
  } else if (role === 4) {       // 雷铸战将：宽步重踏，晃肩甩双锤，左右交替抬起
    body.position.set(s * 2.6 * s1, 1.0 + 1.4 * a, 0);
    body.rotation.set(.015 * a, s * (.13 + .04 * s1), -s * (.045 + .08 * s1));
    head.rotation.set(.01 * a, s * .18, s * .035 * s1);
    L.position.set(lb[0].x - 1.8 * a, lb[0].y + 5.0 * lL, lb[0].z);
    R.position.set(lb[1].x + 1.8 * a, lb[1].y + 5.0 * lR, lb[1].z);
    L.rotation.set(-.08 - .46 * lL + .24 * lR, 0, -.30 - .12 * lL);
    R.rotation.set(-.08 - .46 * lR + .24 * lL, 0, .30 + .12 * lR);
    u.cape.rotation.set(-.05 - .08 * a, 0, s * (.06 + .12 * s1));
    w.rotation.set(u.idle[0] - .05 * a, 0, s * (u.idle[1] + .12 * s1));
    if (sub.hR) {
      sub.hR.rotation.z += .32 * s1; sub.hL.rotation.z += .32 * s1;
      sub.hR.position.y += 2.6 * lL; sub.hL.position.y += 2.6 * lR;
    }
  } else {                       // 苍空枪骑：重心压低前倾冲步，长枪端平指前、枪尖随步微亮
    body.position.set(s * (3.0 + 2.4 * s1), 1.2 + 2.0 * a, 0);
    body.rotation.set(-.015 * a, s * (.15 - .02 * s1), -s * (.095 + .045 * s1));
    head.rotation.set(.04, s * .2, 0);
    L.position.set(lb[0].x - .8 * a, lb[0].y + 5.6 * lL, lb[0].z);
    R.position.set(lb[1].x + .8 * a, lb[1].y + 5.6 * lR, lb[1].z);
    L.rotation.set(-.12 - .62 * lL + .34 * lR, 0, -.16 - .08 * lL);
    R.rotation.set(-.12 - .62 * lR + .34 * lL, 0, .16 + .08 * lR);
    u.cape.rotation.set(-.10 - .17 * a, 0, s * (.05 + .10 * s1));
    w.rotation.set(u.idle[0] - .04 + .03 * a, 0, s * (u.idle[1] - .18 + .09 * s1));
    if (sub.spear) {
      sub.spear.rotation.z = s * (.09 * s1);
      sub.tip.scale.setScalar(1 + .10 * a);
    }
  }
}

// ---------- 六职业大招（3D 角色自身起手气场 + 动作）----------
// 起手时挂在角色脚下的职业色大招法阵，与 2D 对应但不相同：3D 用环 + 立体星屑/刃影/雷弧。
function buildUltFx(role) {
  const g = new THREE.Group();
  g.visible = false;
  const mkRing = (R, tube, c, op, flat = true) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 5, 30), lightMat(c, op));
    if (flat) m.rotation.x = Math.PI / 2;
    m.userData.baseOp = op;
    g.add(m);
    return m;
  };
  const addBits = (n, make, col) => {
    const arr = [];
    for (let i = 0; i < n; i++) {
      const m = make(i);
      m.userData.baseOp = m.material.opacity || .8;
      m.material.color.setHex(Array.isArray(col) ? col[i % col.length] : col);
      g.add(m); arr.push(m);
    }
    return arr;
  };
  const ud = { role, ring: null, ring2: null, bits: [], bars: [] };
  if (role === 0) {                    // 赤刃骑士：红金法阵 + 升腾余烬
    ud.ring = mkRing(19, 1.5, 0xff5d6c, .55);
    ud.ring2 = mkRing(12, .9, 0xffd08a, .52);
    ud.bits = addBits(9, () => new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 0), lightMat(0xffd08a, .85)), [0xffd08a, 0xff6a76]);
  } else if (role === 1) {             // 紫影刺客：脚底暗紫环 + 身前交叉刃影
    ud.ring = mkRing(17, 1.1, 0xb78cff, .42);
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(30, 1.5, 1.2), lightMat(i ? 0xf0dcff : 0xb78cff, .8));
      m.position.set(0, 34, 4); m.userData.baseOp = .8; g.add(m); ud.bars.push(m);
    }
    ud.bits = addBits(8, () => new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 0), lightMat(0xb78cff, .8)), [0xb78cff, 0xf0dcff]);
  } else if (role === 2) {             // 翠羽游侠：青绿风环 + 聚拢翠羽
    ud.ring = mkRing(16, 1.0, 0x6ee0ae, .42);
    ud.ring2 = mkRing(9.5, .7, 0xe2fff2, .36);
    ud.bits = addBits(8, (i) => new THREE.Mesh(new THREE.ConeGeometry(.9, 4.2, 5), lightMat(0x6ee0ae, .78)), [0x6ee0ae, 0xe2fff2]);
  } else if (role === 3) {             // 星辉法师：双层星环 + 立体星晶
    ud.ring = mkRing(18, 1.2, 0x62baff, .5);
    ud.ring2 = mkRing(11, .8, 0xe6f7ff, .45);
    ud.bits = addBits(10, () => new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), lightMat(0x62baff, .88)), [0x62baff, 0xe6f7ff, 0xffffff]);
  } else if (role === 4) {             // 雷铸战将：双雷环 + 青白电弧
    ud.ring = mkRing(20, 1.8, 0x43dce8, .48);
    ud.ring2 = mkRing(12, 1.0, 0xf0ffff, .42);
    ud.bits = addBits(9, () => new THREE.Mesh(new THREE.BoxGeometry(5.2, .9, .9), lightMat(0x43dce8, .85)), [0x43dce8, 0xf0ffff]);
  } else {                             // 苍空枪骑：白蓝风环 + 冲刺风气
    ud.ring = mkRing(20, 1.2, 0xa8d8ff, .42);
    ud.bits = addBits(10, () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lightMat(0xa8d8ff, .8)), [0xa8d8ff, 0xffffff]);
  }
  g.userData = ud;
  return g;
}

function updateUltFx(u, s, now, raw, on) {
  const fx = u.ultFx;
  if (!fx) return;
  fx.visible = !!on;
  if (!on) return;
  const role = u.role | 0, ud = fx.userData;
  const wind = ULT_WINDUP[role], total = ULT_TOTAL[role];
  const w = Math.min(1, raw / wind);
  const after = raw >= wind ? Math.max(0, 1 - (raw - wind) / (total - wind)) : 1;
  const intensity = raw < wind ? .35 + .65 * w : after;
  const pulse = .85 + .15 * Math.sin(now / 65);
  const setRing = (r, sc, op) => { if (r) { r.scale.setScalar(sc); r.material.opacity = r.userData.baseOp * op; } };
  const grow = raw < wind ? .8 + .35 * w : 1.15 + .55 * (1 - after);
  setRing(ud.ring, grow, intensity * pulse);
  setRing(ud.ring2, grow * .92, intensity * pulse * .9);
  const n = ud.bits.length;
  ud.bits.forEach((m, i) => {
    const a = now / 260 + i * Math.PI * 2 / n;
    const rr = raw < wind ? 26 - 10 * w + Math.sin(now / 210 + i) * 2 : 16 + 26 * (1 - after);
    m.position.set(Math.cos(a) * rr, 6 + Math.sin(now / 190 + i * 1.7) * 4 + (raw >= wind ? 16 * (1 - after) : 0), Math.sin(a) * rr * .55 + 3);
    m.rotation.set(now / 300 + i, a * 1.5, now / 400);
    if (role === 2) m.rotation.set(.7, a, Math.PI / 2 + a);
    if (role === 5) { const len = 22 + 12 * w; m.scale.set(len, i % 2 ? 1.3 : .8, .8); m.rotation.set(0, 0, a + Math.PI / 2); }
    else m.scale.setScalar((role === 1 ? 1.0 : .75) + .25 * Math.sin(now / 170 + i));
    m.material.opacity = Math.min(1, m.userData.baseOp * intensity * (.7 + .3 * Math.sin(now / 170 + i * 1.3)));
  });
  if (role === 1) {
    ud.bars.forEach((m, i) => {
      const dir = i ? 1 : -1;
      m.rotation.z = dir * (.75 + .28 * w + .08 * Math.sin(now / 80));
      m.scale.set(.75 + .45 * w, 1, 1);
      m.material.opacity = Math.min(1, m.userData.baseOp * intensity * pulse);
    });
  }
}

// 六职业 3D 大招动作：起手/爆发/收招与 2D 姿态、服务端时序对齐；不改判定。
function applyUlt3D(u, role, s, now, raw, phase, k) {
  const body = u.body, head = u.head, L = u.legs[0], R = u.legs[1], w = u.weapon, sub = u.sub || {};
  const t = now / 1000;
  const wind = phase === 'windup' ? ease(k) : 0;
  const act = phase === 'active' ? 1 - (1 - k) * (1 - k) * (1 - k) : (phase === 'recover' ? 1 : 0);
  const rel = phase === 'recover' ? 1 - ease(k) : 1;
  const hit = act * rel;
  if (role === 0) {                    // 赤刃骑士 · 红莲·断罪斩：巨剑过顶 → 大跨步红莲重斩
    body.position.x = s * (-10 * wind + 34 * hit);
    body.position.y += 6 * wind + (phase === 'active' ? 8 * Math.sin(Math.PI * k) : 0);
    body.rotation.y = s * (.13 - .22 * wind + .28 * hit);
    head.rotation.y = s * (.2 - .08 * wind);
    L.rotation.x -= .35 * hit; R.rotation.x += .35 * hit;
    u.cape.rotation.z += s * (.1 * wind + .2 * hit);
    w.rotation.z = s * (u.idle[1] - 2.95 * wind + 4.15 * hit);
    w.rotation.x = -.3 * wind - .25 * hit;
    if (sub.sw) sub.sw.rotation.y = -.35 * wind + .95 * hit;
    if (act > 0) updateSlash(u, Math.min(1, hit * 1.15), Math.max(0, hit), s);
  } else if (role === 1) {             // 紫影刺客 · 万影·千刃葬：压低身法 → 瞬步交叉三连斩
    body.position.y += -5 * wind + 2 * hit;
    body.position.x = s * (38 * hit);
    body.rotation.x += .06 * wind;
    body.rotation.y = s * (.13 - .18 * wind + .42 * hit);
    head.rotation.x = .05 * wind;
    L.rotation.x -= .4 * wind + .3 * hit; R.rotation.x += .25 * hit;
    u.cape.rotation.z += s * (.09 * wind + .22 * hit);
    w.rotation.z = s * (u.idle[1] - 1.25 * wind + 2.8 * hit);
    w.rotation.x = -.2 * wind - .22 * hit;
    if (sub.dr) {
      sub.dr.rotation.z += -1.05 * wind + 1.95 * hit;
      sub.dl.rotation.z += 1.05 * wind - 1.95 * hit;
      sub.dr.position.x += -4 * wind + 8 * hit; sub.dl.position.x += -4 * wind + 8 * hit;
      sub.dr.position.y += 3 * wind; sub.dl.position.y += 3 * wind;
    }
    if (act > 0) updateSlash(u, Math.min(1, hit * 1.1), Math.max(0, hit), s);
  } else if (role === 2) {             // 翠羽游侠 · 千羽·流星雨：满弓极限后仰 → 松弦齐射
    body.position.x = s * (-8 * wind + 10 * hit);
    body.rotation.x -= .03 * wind;
    body.rotation.y = s * (.13 - .07 * wind + .15 * hit);
    head.rotation.x -= .04 * wind;
    L.rotation.x -= .18 * wind; R.rotation.x += .2 * wind;
    u.cape.rotation.z += s * (.1 * wind + .14 * hit);
    w.rotation.z = s * (u.idle[1] - .44 * wind + .28 * hit);
    w.rotation.x = -.12 * wind + .12 * hit;
    if (sub.strs) {
      if (phase === 'windup') poseBow(u, .98 * wind);
      else if (phase === 'active') {
        const keep = Math.max(0, 1 - k * 3.2);
        poseBow(u, .98 * keep);
        if (sub.arrow) { sub.arrow.position.x += 100 * act; if (act > .5) sub.arrow.visible = false; }
        if (sub.bow) sub.bow.scale.set(1 + .02, 1, 1);
      } else if (sub.arrow) sub.arrow.visible = false;
    }
    if (act > 0) updateSlash(u, Math.min(1, hit * 1.2), Math.max(0, hit) * .95, s);
  } else if (role === 3) {             // 星辉法师 · 星陨·天罚：升空聚星 → 法杖引导天罚
    const lift = phase === 'windup' ? 10 * wind : (phase === 'recover' ? 12 * rel : 12);
    body.position.y += lift + Math.sin(now / 140) * 1.1 * (raw / ULT_TOTAL[role]);
    body.rotation.y = s * (.13 - .09 * wind + .18 * hit);
    head.rotation.x = -.04 - .05 * wind;
    L.rotation.x += .32 * wind; R.rotation.x += .24 * wind;
    u.cape.rotation.z += s * (.06 * wind + .16 * hit);
    w.rotation.z = s * (u.idle[1] - 1.25 * wind + 3.05 * hit);
    w.rotation.x = -.28 * wind + .92 * hit;
    if (sub.staff) {
      sub.staff.rotation.z = s * (-.48 * wind + .62 * hit);
      sub.staff.rotation.x = .28 * hit;
      sub.starHead.rotation.z = t * 9 + wind * 4 + hit * 3.5;
      const gs = 1 + .45 * wind + .35 * hit + .12 * Math.sin(now / 70);
      if (sub.gem) sub.gem.scale.set(.7 * gs, 1.5, .5 * gs);
      if (sub.crystals) sub.crystals.forEach((c, i) => {
        const sc = 1 + .32 * wind + .25 * hit + .12 * Math.sin(now / 120 + i * 1.7);
        c.scale.set(.6 * sc, 1.6 * sc, .45 * sc);
        c.rotation.y = t * 3 + i * 2.1 + raw * 2.2;
      });
    }
    if (u.halo) {
      u.halo.scale.setScalar(1 + .32 * wind + .2 * hit);
      u.halo.rotation.z = t * 1.4 + raw * 2.4;
      u.halo.material.opacity = Math.min(1, .82 + .18 * Math.sin(now / 80));
    }
    if (act > 0) updateSlash(u, Math.min(1, hit * 1.1), Math.max(0, hit) * .8, s);
  } else if (role === 4) {             // 雷铸战将 · 雷霆·万钧：腾空举锤 → 双锤砸地引雷
    const lift = phase === 'windup' ? 16 * wind : (phase === 'active' ? 16 * (1 - act) : 0);
    body.position.y += lift;
    body.position.x = s * (12 * hit);
    body.rotation.y = s * (.13 - .2 * wind + .28 * hit);
    body.rotation.z = -s * (.04 * wind + .05 * hit);
    head.rotation.x = -.03 * wind;
    L.rotation.z -= .2 * wind; R.rotation.z += .2 * wind;
    L.rotation.x -= .28 * hit; R.rotation.x -= .28 * hit;
    u.cape.rotation.z += s * (.08 * wind + .2 * hit);
    w.rotation.z = s * (u.idle[1] - 2.75 * wind + 4.35 * hit);
    w.rotation.x = -.32 * wind - .22 * hit;
    if (sub.hR) {
      sub.hR.rotation.z += -1.0 * wind + 1.9 * hit;
      sub.hL.rotation.z += 1.0 * wind - 1.9 * hit;
      sub.hR.position.y += 6 * wind - 9 * hit; sub.hL.position.y += 6 * wind - 9 * hit;
      sub.hR.position.x += -2 * wind + 6 * hit; sub.hL.position.x += 2 * wind - 6 * hit;
    }
    if (act > 0) updateSlash(u, Math.min(1, hit * 1.15), Math.max(0, hit), s);
  } else {                             // 苍空枪骑 · 苍穹·贯日：压枪后撤 → 破空贯日长刺
    body.position.x = s * (-14 * wind + 42 * hit);
    body.rotation.y = s * (.13 - .16 * wind + .3 * hit);
    body.rotation.x = -.02 * hit;
    L.rotation.x -= .32 * hit; R.rotation.x += .32 * hit;
    u.cape.rotation.z += s * (.08 * wind + .24 * hit);
    w.rotation.z = s * (u.idle[1] - .45 * wind + .66 * hit);
    w.rotation.x = -.2 * wind + .76 * hit;
    if (sub.spear) {
      sub.spear.rotation.y = -0.5 * wind + 2.3 * hit;
      sub.spear.position.y = -7 * wind + 21 * hit;
      sub.tip.scale.setScalar(1 + .26 * wind + .68 * hit);
    }
    if (act > 0) updateSlash(u, Math.min(1, hit * 1.15), Math.max(0, hit), s);
  }
}

// ---------- 组装一个完整的 3D 角色 ----------
const ROLE_BUILDERS = [buildKnight, buildAssassin, buildRanger, buildMage, buildThunder, buildLancer];
function makeFighter(role) {
  const cfg = ROLE_CFG[role] || ROLE_CFG[0];
  const g = new THREE.Group();
  const body = new THREE.Group();          // 身体整体（不含影子），摔倒/翻滚时转它
  g.add(body);
  const shadow = shadowBlob();
  g.add(shadow);
  const parts = (ROLE_BUILDERS[role] || ROLE_BUILDERS[0])(body);
  const slash = buildSlash(role);
  if (slash.userData.attached) {
    slash.position.set(0, 0, slash.userData.posZ || 2);
    parts.weapon.add(slash);
  } else {
    body.add(slash);
  }
  const dodgeFx = buildDodgeFx(role);
  g.add(dodgeFx);
  const walkFx = buildWalkFx(role);
  g.add(walkFx);
  const ultFx = buildUltFx(role);
  g.add(ultFx);
  g.scale.setScalar(BIG);
  g.userData = {
    role, body, arms: parts.arms, head: parts.head, legs: parts.legs, cape: parts.cape,
    weapon: parts.weapon, shadow, fx: parts.fx, halo: parts.halo || null, weaponKind: cfg.weapon,
    sub: parts.weapon.userData || null, slash, dodgeFx, walkFx, ultFx,
    legBase: parts.legs.map(l => ({ x: l.position.x, y: l.position.y, z: l.position.z })),
    last: null, walkPhase: 0, walking: false, ultStart: 0, home: parts.home, idle: parts.idle,
  };
  return g;
}

// ---------- 每帧姿态 ----------
function poseFighter(m, p, now, chargeRatio = 0) {
  const t = now / 1000;
  const u = m.userData;
  const s = p.facing > 0 ? 1 : -1;
  const ph = (p.id % 7) * .9;
  // 走路：服务端约 22Hz 更新位置，这里把位移换算成平滑速度并持续累计步相，
  // 避免“有更新的帧动一下、没更新的帧停住”造成一顿一顿和步相重置。
  const old = u.last;
  const dtS = u.lastNow ? Math.max(0, Math.min(.06, (now - u.lastNow) / 1000)) : 0;
  u.lastNow = now;
  const moved = old ? Math.hypot(p.x - old.x, p.y - old.y) : 0;
  if (moved > .05) {
    const gap = Math.max(.016, (now - (u.lastMoveAt ?? now - 45)) / 1000);
    const inst = Math.min(520, moved / gap);
    u.walkSpeed = (u.walkSpeed || 0) * .45 + inst * .55;
    u.lastMoveAt = now;
    u.moveAt = now;
  }
  u.last = { x: p.x, y: p.y };
  const activeMove = now - (u.moveAt ?? -1e9) < 130;
  if (!activeMove) u.walkSpeed = (u.walkSpeed || 0) * Math.max(0, 1 - 12 * dtS);
  else if (now - (u.lastMoveAt ?? -1e9) > 65) u.walkSpeed = (u.walkSpeed || 0) * Math.max(0, 1 - 7 * dtS);
  const walking = activeMove && (u.walkSpeed || 0) > 12;
  const breath = Math.sin(t * 2.3 + ph);
  const role = u.role | 0;

  const body = u.body, head = u.head, L = u.legs[0], R = u.legs[1], w = u.weapon;
  const lb = u.legBase;
  // 先把上一帧的姿势全部复位，避免行走姿态残留到出招、蓄力或翻滚里。
  body.position.set(0, breath * 1.1, 0);
  body.rotation.set(0, s * .13 + Math.sin(t * .8 + ph) * .03, 0);
  body.scale.set(1, 1, 1);
  head.rotation.set(breath * .02, s * .2, 0);
  L.position.set(lb[0].x, lb[0].y, lb[0].z);
  R.position.set(lb[1].x, lb[1].y, lb[1].z);
  L.rotation.set(-.14 + breath * .01, 0, 0);
  R.rotation.set(.08, 0, 0);
  u.cape.rotation.set(Math.sin(t * 1.6 + ph) * .04, 0, Math.sin(t * 1.2 + ph) * .05);
  w.position.set(s * u.home[0], u.home[1], u.home[2]);
  w.scale.x = s;
  w.rotation.set(u.idle[0], 0, s * u.idle[1] + Math.sin(t * 1.6 + ph) * .04);
  u.arms.scale.x = s;
  resetWeaponSub(u, t, now);
  if (u.dodgeFx) u.dodgeFx.visible = false;
  const slash = u.slash;
  if (slash) {
    slash.visible = false;
    if (!slash.userData.attached) {
      slash.position.set(s * u.home[0], u.home[1], u.home[2] + 5);
      slash.scale.set(1, 1, 1);
    }
  }
  const sub = u.sub || {};

  // 光环 / 特效 / 影子
  if (u.halo) {
    u.halo.position.y = (u.halo.userData.y0 || 17) + Math.sin(t * 1.8 + ph) * 1.2;
    u.halo.rotation.y += .02;
    u.halo.scale.setScalar(1);
  }
  animFx(u.fx, t);
  u.fx.visible = true;
  u.shadow.material.opacity = 1;
  u.shadow.scale.setScalar(1);

  // 六职业专属移动动作：只在待机移动（未蓄力、未出招、未翻滚、未倒地）时覆盖基础姿态。
  const canWalk = walking && (!p.action || p.action === 'idle') && chargeRatio <= 0 && !p.downed && !u.fin;
  if (canWalk && !u.walking) u.walkPhase = 0;
  if (canWalk) u.walkPhase = (u.walkPhase || 0) + (u.walkSpeed || 0) * dtS / (WALK_CYCLE[role] || 110) * Math.PI * 2;
  u.walking = canWalk;
  if (canWalk) applyWalk3D(u, role, s, now, u.walkPhase || 0);
  updateWalkFx(u, s, now, u.walkPhase || 0, canWalk);

  // 大招：起手前摇 → 爆发帧 → 收招；角色脚下法阵与六套动作同步。
  const ulting = p.action === 'ult' && !p.downed && !u.fin;
  if (ulting) {
    const total = ULT_TOTAL[role] || .86, wind = ULT_WINDUP[role] || .4;
    if (!u.ultStart) {
      const elapsedServer = Math.max(0, Math.min(total, total - (p.actionLeft || total)));
      u.ultStart = now - elapsedServer * 1000;
    }
    const raw = Math.max(0, Math.min(total, (now - u.ultStart) / 1000));
    let uPhase = 'windup', uK = Math.max(0, Math.min(1, raw / wind));
    if (raw >= wind + .14) { uPhase = 'recover'; uK = Math.max(0, Math.min(1, (raw - wind - .14) / Math.max(.01, total - wind - .14))); }
    else if (raw >= wind) { uPhase = 'active'; uK = Math.max(0, Math.min(1, (raw - wind) / .14)); }
    u.ultFxState = { raw, phase: uPhase, k: uK };
    applyUlt3D(u, role, s, now, raw, uPhase, uK);
    updateUltFx(u, s, now, raw, true);
  } else {
    u.ultStart = 0;
    u.ultFxState = null;
    updateUltFx(u, s, now, 0, false);
  }

  // ---- 处决动画：优先级最高，播完才回到普通动作 ----
  if (u.fin) {
    const k = (now - u.fin.t0) / (FIN_TIME * 1000);
    if (k >= 1) {
      u.fin = null;
    } else {
      if (u.fin.hurt) hurtPose(u, k, s, body, w);
      else finishPose(u, k, s, body, w);
      return;
    }
  }

  // ---- 本机玩家按住 J 的 3D 蓄力架势（六职业各不相同）----
  if (chargeRatio > 0 && p.action === 'idle') {
    const r = Math.min(1, chargeRatio), ce = r * r * (3 - 2 * r), role = p.role | 0;
    const jit = r >= 1 ? Math.sin(now / 28) * .04 : 0;
    if (role === 0) {            // 赤刃骑士：沉身压剑，剑举过肩蓄势
      body.position.x = -s * 5 * ce; body.position.y -= 2.5 * ce;
      body.rotation.y = s * (.13 - .1 * ce);
      w.rotation.z += s * (.82 * ce + jit); w.rotation.x -= .18 * ce;
      if (sub.sw) sub.sw.rotation.y = .45 * ce + jit;
    } else if (role === 1) {     // 紫影刺客：压低身子、双刃交错张开
      body.position.y -= 4 * ce; body.position.x = -s * 4 * ce;
      body.rotation.y = s * (.13 + .14 * ce);
      w.rotation.z += s * (-.45 * ce + jit); w.rotation.x -= .18 * ce;
      if (sub.dr) {
        sub.dr.rotation.z += .7 * ce + jit; sub.dl.rotation.z -= .7 * ce - jit;
        sub.dr.position.x -= 4 * ce; sub.dl.position.x -= 4 * ce;
        sub.dr.position.y += 2 * ce; sub.dl.position.y += 2 * ce;
      }
    } else if (role === 2) {     // 翠羽游侠：后仰抬弓、拉满弓弦
      body.position.x = -s * 7 * ce; body.rotation.y = s * (.13 - .12 * ce);
      w.rotation.x -= .34 * ce; w.rotation.z += s * .1 * ce;
      poseBow(u, .98 * ce);
    } else if (role === 3) {     // 星辉法师：悬浮聚星、法杖后引
      body.position.y += 6 * ce + Math.sin(now / 260) * 1.2 * ce;
      body.rotation.y = s * (.13 - .08 * ce);
      w.rotation.z += s * (-.68 * ce); w.rotation.x -= .26 * ce;
      if (sub.staff) {
        sub.staff.rotation.z = s * -.42 * ce;
        sub.starHead.rotation.z = t * 5 + Math.sin(now / 90) * .3;
        sub.crystals.forEach((c, i) => {
          const sc = 1 + .22 * ce * (0.6 + 0.4 * Math.sin(now / 130 + i));
          c.scale.set(.6 * sc, 1.6 * sc, .45 * sc);
        });
      }
    } else if (role === 4) {     // 雷铸战将：双锤高举过头蓄雷
      body.position.y += 3 * ce; body.position.x = -s * 4 * ce;
      body.rotation.y = s * (.13 - .12 * ce);
      w.rotation.z += s * (-.85 * ce + jit); w.rotation.x -= .2 * ce;
      if (sub.hR) {
        sub.hR.rotation.z -= .7 * ce + jit; sub.hL.rotation.z += .7 * ce - jit;
        sub.hR.position.y += 5 * ce; sub.hL.position.y += 5 * ce;
        sub.hR.position.x -= 2 * ce; sub.hL.position.x += 2 * ce;
      }
    } else {                     // 苍空枪骑：压枪后撤、枪尖前指
      body.position.x = -s * 8 * ce; body.rotation.y = s * (.13 - .15 * ce);
      w.rotation.z += s * .28 * ce; w.rotation.x -= .22 * ce;
      if (sub.spear) {
        sub.spear.position.y = -8 * ce;
        sub.tip.scale.setScalar(1 + .26 * ce);
      }
    }
  }

  // ---- 动作覆盖 ----
  if (p.action === 'attack') {
    const heavy = !!p.heavy, role = p.role | 0;
    const dur = heavy ? .64 : .46;
    const k = 1 - Math.min(1, (p.actionLeft || 0) / dur);
    if (heavy) {
      // 六职业蓄力重击（与 2D 动作一一对应）：骑士跃劈 / 刺客瞬步 / 游侠满弓 /
      // 法师悬浮星爆 / 战将腾空落锤 / 枪骑超长突刺。
      const wind = Math.min(1, k / .531);
      const act = Math.max(0, Math.min(1, (k - .531) / .188));
      const rec = Math.max(0, (k - .719) / .281);
      const eA = 1 - (1 - act) * (1 - act) * (1 - act);
      const eR = rec * rec * (3 - 2 * rec);
      const backW = act > 0 ? 0 : wind * wind * (3 - 2 * wind);
      const hitW = act > 0 ? eA * (1 - eR) : 0;
      const rise = (from) => { const q = Math.max(0, (wind - from) / (1 - from)); return q * q * (3 - 2 * q); };
      body.rotation.y = s * .13;
      if (role === 0) {            // 赤刃骑士 · 跃起重劈
        body.position.y += act > 0 ? 16 * (1 - eA) : 16 * rise(.55);
        body.position.x = s * 24 * hitW;
        body.rotation.y = s * (.13 - .16 * backW + .24 * hitW);
        w.rotation.z = s * (-2.9 * backW + 3.9 * hitW);
        w.rotation.x = -.55 * hitW;
      } else if (role === 1) {     // 紫影刺客 · 压低瞬步交叉斩
        body.position.y += 3 * backW - 3 * hitW + (act > 0 ? 5 * Math.sin(Math.PI * act) * (1 - eR) : 0);
        body.position.x = s * 34 * hitW;
        body.rotation.y = s * (.13 - .2 * backW + .4 * hitW);
        w.rotation.z = s * (-1.2 * backW + 2.5 * hitW);
        w.rotation.x = -.25 * hitW;
      } else if (role === 2) {     // 翠羽游侠 · 满弓贯风
        body.position.x = s * (10 * hitW - 7 * backW);
        body.rotation.y = s * (.13 - .08 * backW + .15 * hitW);
        w.rotation.z = s * (.08 + .1 * backW - .5 * hitW);
        w.rotation.x = -.12 * backW - .55 * hitW;
      } else if (role === 3) {     // 星辉法师 · 悬浮星爆
        body.position.y += act > 0 ? 9 * (1 - eR) : 9 * backW;
        body.position.x = s * 8 * hitW;
        body.rotation.y = s * (.13 - .06 * backW + .18 * hitW);
        w.rotation.z = s * (-1.0 * backW + 1.7 * hitW);
        w.rotation.x = -.2 * backW + .95 * hitW;
      } else if (role === 4) {     // 雷铸战将 · 腾空落雷
        body.position.y += act > 0 ? 28 * (1 - eA) : 28 * rise(.3);
        body.position.x = s * 18 * hitW;
        body.rotation.y = s * (.13 - .18 * backW + .26 * hitW);
        w.rotation.z = s * (-2.6 * backW + 3.7 * hitW);
        w.rotation.x = -.35 * hitW;
      } else {                     // 苍空枪骑 · 破空长刺
        body.position.x = s * 40 * hitW;
        body.position.y += act > 0 ? 3 * Math.sin(Math.PI * act) * (1 - eR) : 0;
        body.rotation.y = s * (.13 - .16 * backW + .32 * hitW);
        w.rotation.z = s * (.08 - .15 * backW - .56 * hitW);
        w.rotation.x = -.12 * backW + 1.32 * hitW;
      }
      // ---- 3D 武器分件独立动作（双刃/双锤/拉弓/杖头/长枪滑移）----
      if (role === 0 && sub.sw) {
        sub.sw.rotation.y = hitW * .8 - backW * .2;
      } else if (role === 1 && sub.dr) {
        sub.dr.rotation.z += 1.0 * backW - 1.55 * hitW;
        sub.dl.rotation.z -= 1.0 * backW - 1.5 * hitW;
        const px = -3 * backW + 7 * hitW;
        sub.dr.position.x += px; sub.dl.position.x += px;
        sub.dr.position.y += 2 * backW; sub.dl.position.y += 2 * backW;
      } else if (role === 2 && sub.strs) {
        if (act > 0) {
          poseBow(u, Math.max(0, 1 - eA) * .8);
          sub.arrow.position.x += 92 * eA;
          if (eA > .55) sub.arrow.visible = false;
        } else {
          poseBow(u, .98 * backW);
        }
      } else if (role === 3 && sub.staff) {
        sub.staff.rotation.z += -0.5 * backW + 1.0 * hitW;
        sub.staff.rotation.x = .3 * hitW;
        sub.starHead.rotation.z = t * 9 + hitW * 5;
        const gs = 1 + .45 * hitW + .2 * backW * (0.5 + 0.5 * Math.sin(now / 60));
        sub.gem.scale.set(.7 * gs, 1.5, .5 * gs);
        sub.crystals.forEach((c, i) => {
          const sc = 1 + .3 * hitW + .12 * backW * Math.sin(now / 90 + i * 2);
          c.scale.set(.6 * sc, 1.6 * sc, .45 * sc);
        });
      } else if (role === 4 && sub.hR) {
        sub.hR.rotation.z += -.45 * backW + 1.85 * hitW;
        sub.hL.rotation.z += .45 * backW - 1.85 * hitW;
        sub.hR.position.y += 4 * backW - 7 * hitW;
        sub.hL.position.y += 4 * backW - 7 * hitW;
        sub.hR.position.x += 5 * hitW; sub.hL.position.x -= 5 * hitW;
      } else if (role === 5 && sub.spear) {
        sub.spear.rotation.y = hitW * 2.4;
        sub.spear.position.y = -6 * backW + 12 * hitW;
        sub.tip.scale.setScalar(1 + .28 * backW + .4 * hitW);
      }
      if (act > 0) {
        const sa = role === 2 ? Math.max(0, 1 - eA * 1.4) : Math.sin(Math.PI * Math.min(1, (k - .531) / .469));
        updateSlash(u, eA, sa, s);
      }
      return;
    }
    const wind = Math.min(1, k / .38);            // 起手
    const sw = Math.max(0, (k - .38) / .62);      // 挥出
    const e = sw * sw * (3 - 2 * sw);
    const active = sw > 0;
    if (role === 2) {
      // 翠羽游侠：拉弓 → 松弦射箭，弓身不抡
      w.rotation.z = s * (.08 - .32 * wind + .25 * e);
      w.rotation.x = -.35 * e + .2 * wind;
      if (sub.strs) {
        if (!active) poseBow(u, .95 * wind);
        else {
          poseBow(u, Math.max(0, 1 - sw * 4) * .9);
          sub.arrow.position.x += 95 * e;
          if (e > .5) sub.arrow.visible = false;
        }
      }
    } else if (role === 3) {
      // 星辉法师：法杖后引前挥 + 杖头星辉
      w.rotation.z = s * (.08 - .6 * wind + 1.25 * e);
      w.rotation.x = -.25 * wind + .85 * e;
      if (sub.staff) {
        sub.staff.rotation.z += -0.4 * wind + .6 * e;
        sub.staff.rotation.x = -.15 * wind + .35 * e;
        sub.starHead.rotation.z = t * 8 + e * 4;
        const gs = 1 + .35 * e + .15 * wind * Math.sin(now / 70);
        sub.gem.scale.set(.7 * gs, 1.5, .5 * gs);
        sub.crystals.forEach((c, i) => { c.rotation.y = t * 3 + i + e * 2; });
      }
    } else if (role === 5) {
      // 苍空枪骑：后撤压枪 → 长枪沿杆滑出突刺
      w.rotation.z = s * (.08 - .45 * wind + 1.05 * e);
      w.rotation.x = -.15 * wind + 1.15 * e;
      w.position.x += -s * 6 * wind + s * 16 * e;
      if (sub.spear) {
        sub.spear.rotation.y = e * 2.2;
        sub.spear.position.y = -5 * wind + 14 * e;
        sub.tip.scale.setScalar(1 + .2 * wind + .45 * e);
      }
    } else {
      // 骑士 / 刺客 / 战将：近战挥砍 + 武器分件独立运动
      if (role === 0) {
        w.rotation.z = s * (.1 - 2.5 * wind + 3.3 * e);
        w.rotation.x = -.42 * e;
        if (sub.sw) sub.sw.rotation.y = e * .8 - wind * .25;
      } else if (role === 1) {
        w.rotation.z = s * (.08 - 2.2 * wind + 3.0 * e);
        w.rotation.x = -.35 * e;
        if (sub.dr) {
          sub.dr.rotation.z += .85 * wind - 1.35 * e;
          sub.dl.rotation.z -= .85 * wind - 1.3 * e;
          const px = -3 * wind + 7 * e;
          sub.dr.position.x += px; sub.dl.position.x += px;
          sub.dr.position.y += 2 * wind; sub.dl.position.y += 2 * wind;
        }
      } else {
        w.rotation.z = s * (.08 - 2.4 * wind + 3.2 * e);
        w.rotation.x = -.38 * e;
        if (sub.hR) {
          sub.hR.rotation.z += -.5 * wind + 1.7 * e;
          sub.hL.rotation.z += .5 * wind - 1.7 * e;
          sub.hR.position.y += 3 * wind - 5 * e;
          sub.hL.position.y += 3 * wind - 5 * e;
          sub.hR.position.x += 4 * e; sub.hL.position.x -= 4 * e;
        }
      }
    }
    if (active) {
      const sa = Math.sin(Math.PI * Math.min(1, sw * 1.15));
      updateSlash(u, e, sa, s);
    }
    body.rotation.y = s * (.13 - .12 * wind + .2 * e);
  } else if (p.action === 'parry') {
    w.rotation.z = s * 1.5;
    w.rotation.x = -.25;
    body.position.y -= 2.5;
  } else if (p.action === 'dodge') {
    const k = 1 - Math.min(1, (p.actionLeft || 0) / .34);
    const e = Math.sin(Math.PI * k), es = ease(k), role = u.role | 0;
    const cy = 34;                       // 以躯干中心为翻转支点，避免绕脚底“甩出去”
    // 水平位移由服务端冲刺负责（DASH_DISTANCE=105），这里只做翻转/腾空，不额外偏移以免和判定脱节。
    let ang = 0, jump = 0, sx = 1, sy = 1;
    if (role === 0) {                    // 赤刃骑士：沉肩贴地前滚一周
      ang = -Math.PI * 2 * es; jump = 4 * e; sy = 1 - .15 * e;
    } else if (role === 1) {             // 紫影刺客：压低身体反向侧滚，残影拉长
      ang = Math.PI * 2 * es; jump = 2.5 * e; sx = 1 + .06 * e; sy = 1 - .3 * e;
    } else if (role === 2) {             // 翠羽游侠：轻盈高跃后空翻
      ang = Math.PI * 2 * es; jump = 20 * e;
    } else if (role === 3) {             // 星辉法师：悬浮收身回旋，星晶环身
      ang = -Math.PI * 2 * es; jump = 11 * e; sx = sy = 1 - .16 * e;
    } else if (role === 4) {             // 雷铸战将：重装压重心连环前滚，雷弧四散
      ang = -Math.PI * 2 * es; jump = 3 * e; sx = 1 + .1 * e; sy = 1 - .25 * e;
    } else {                             // 苍空枪骑：撑枪高翻越，速度线拖尾
      ang = -Math.PI * 2 * es; jump = 18 * e; sx = 1 + .08 * e; sy = 1 - .04 * e;
    }
    const a = ang * s;
    body.rotation.set(0, 0, a);
    body.position.set(cy * Math.sin(a), cy - cy * Math.cos(a) + jump, 0);
    body.scale.set(sx, sy, sx);
    // 各职业收腿 / 摆臂 / 武器随翻滚收放
    if (role === 0) {
      L.rotation.set(-.9, 0, -.25); R.rotation.set(-.75, 0, .25);
      w.position.y -= 3 * e; w.rotation.z = s * (u.idle[1] + .75 * e);
      if (sub.sw) sub.sw.rotation.x = -.35 * e;
    } else if (role === 1) {
      L.rotation.set(-1.1, 0, -.35); R.rotation.set(-.9, 0, .35);
      w.rotation.z = s * (u.idle[1] + .35 * e);
      if (sub.dr) { sub.dr.rotation.z += .85 * e; sub.dl.rotation.z -= .85 * e; }
    } else if (role === 2) {
      L.rotation.set(-.7, 0, -.2); R.rotation.set(-.5, 0, .2);
      w.position.y += 7 * e; w.rotation.z = s * (u.idle[1] - .8 * e);
      poseBow(u, .35 * e);
    } else if (role === 3) {
      L.rotation.set(-.4, 0, -.18); R.rotation.set(-.3, 0, .18);
      w.position.y += 5 * e; w.rotation.z = s * (u.idle[1] - .55 * e);
      if (sub.staff) sub.staff.rotation.z = s * (-.45 * e);
      if (sub.starHead) sub.starHead.rotation.z += 2.2 * e;
      if (u.halo) { u.halo.rotation.z += 1.8 * e; u.halo.scale.setScalar(1 + .22 * e); }
    } else if (role === 4) {
      L.rotation.set(-.8, 0, -.3); R.rotation.set(-.8, 0, .3);
      w.position.y -= 2 * e; w.rotation.z = s * (u.idle[1] + .45 * e);
      if (sub.hR) { sub.hR.rotation.z += .6 * e; sub.hL.rotation.z -= .6 * e; }
    } else {
      L.rotation.set(-1.0, 0, -.25); R.rotation.set(-.35, 0, .25);
      w.position.y += 5 * e; w.rotation.z = s * (u.idle[1] - .95 * e);
      if (sub.spear) { sub.spear.rotation.z = s * (-.25 * e); sub.spear.position.y = 3 * e; }
    }
    u.cape.rotation.z += s * .35 * e;
    u.shadow.material.opacity = .55 - .2 * e;
    u.shadow.scale.setScalar(.78 + .12 * e);
    updateDodgeFx(u, k, s, now);
  } else if (p.action === 'stagger') {
    body.rotation.x = -.2;
    body.position.x = Math.sin(t * 42) * .9;
  }

  // 倒地：侧躺，武器垂在一边
  if (p.downed && !p.hp) {
    body.rotation.set(-1.25, s * .13, s * .55);
    body.position.y = 5;
    w.rotation.z = s * 2.7;
    u.shadow.scale.setScalar(.62);
    u.fx.visible = false;
  }
}

// ---------- 处决动画（六套，对应 建模/ 文件夹的处决设定图）----------
// 单挑里把对手打倒的那一下，赢的一方播处决，输的一方被击退抛飞摔地。
const FIN_TIME = 1.2;      // 处决时长（秒）；服务端单挑倒地窗口是 1.5 秒
const fxList = [];         // 正在播放的处决特效
let fxRoot = null;         // 特效统一挂在场景里这个组上，由 startDuel3D 创建

function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function ease(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
// 取 k 落在 [a,b] 这一段里的缓动值，用来切分镜
function stage(k, a, b) { return ease((k - a) / (b - a)); }

// 半透明发光材质：光弧、光柱、碎片都用它
function lightMat(c, o = .9) {
  const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  m.userData.base = o;
  return m;
}
// 整体淡出：组里所有材质的透明度一起乘 a
function fade(obj, a) {
  obj.traverse(o => {
    if (o.material && o.material.userData.base !== undefined) o.material.opacity = o.material.userData.base * a;
  });
}
// 登记一个特效：delay 秒后出现，life 秒播完，tick 每帧改样子
function addFx(obj, now, delay, life, tick) {
  if (!fxRoot) return;
  obj.userData.t0 = now + delay * 1000;
  obj.userData.life = life * 1000;
  obj.userData.tick = tick;
  obj.visible = delay <= 0;
  fxRoot.add(obj);
  fxList.push(obj);
}

// 地面扩散光环（gy 是模型脚底所在的世界高度）
function fxRing(x, gy, color, r0, r1, delay, life, now) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r0, Math.max(2, r0 * .07), 6, 32), lightMat(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, gy + 6, 0);
  addFx(m, now, delay, life, (o, k) => {
    const sc = 1 + (r1 / r0 - 1) * k;
    o.scale.set(sc, sc, sc);
    fade(o, 1 - k * .7);
  });
}
// 立在对手身前的一道月牙光弧
function fxArc(x, y, color, radius, delay, life, now, turn = 2.4) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * .1, 6, 26, turn), lightMat(color));
  m.position.set(x, y, 12);
  addFx(m, now, delay, life, (o, k) => {
    o.rotation.z = -1.3 + k * turn;
    const sc = .75 + k * .45;
    o.scale.set(sc, sc, sc);
    fade(o, 1 - k * .55);
  });
}
// 从天而降的光柱
function fxBeam(x, gy, color, delay, life, now) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(10, 24, 380, 12, 1, true), lightMat(color, .7));
  m.position.set(x, gy + 190, 0);
  addFx(m, now, delay, life, (o, k) => {
    const sc = .5 + k * .6;
    o.scale.set(sc, 1, sc);
    fade(o, Math.sin(Math.PI * k));
  });
}
// 闪电：一串左右错开的竖条
function fxBolt(x, gy, color, delay, life, now) {
  const g = new THREE.Group();
  let y = 340;
  for (let i = 0; i < 10; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(4, 40, 4), lightMat(color, 1));
    seg.position.set((i % 2 ? 1 : -1) * (22 - i * 2), y, 0);
    seg.rotation.z = i % 2 ? .5 : -.5;
    g.add(seg);
    y -= 34;
  }
  g.position.set(x, gy, 0);
  addFx(g, now, delay, life, (o, k) => {
    o.visible = Math.sin(k * 50) > -.3;
    fade(o, 1 - k * .6);
  });
}
// 炸开的碎片
function fxBurst(x, y, color, delay, life, now, count = 12, dist = 110) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const p = new THREE.Mesh(new THREE.OctahedronGeometry(3 + (i % 3) * 2.5), lightMat(color, 1));
    const a = i / count * Math.PI * 2;
    p.userData.dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * .75 + .35, 0);
    g.add(p);
    parts.push(p);
  }
  addFx(g, now, delay, life, (o, k) => {
    for (const p of parts) {
      p.position.copy(p.userData.dir).multiplyScalar(dist * k);
      p.rotation.set(k * 7, k * 5, k * 3);
    }
    fade(o, (1 - k) * (1 - k));
  });
}
// 一支光的箭：从赢家身上飞向对手
function fxArrow(x0, y0, x1, y1, color, delay, life, now) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 70, 8), lightMat(color));
  shaft.rotation.z = Math.PI / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(6, 18, 8), lightMat(color, 1));
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = 44;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(5, 14, 6), lightMat(color, 1));
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -42;
  g.add(shaft, tip, tail);
  g.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  addFx(g, now, delay, life, (o, k) => {
    o.position.set(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 0);
    fade(o, k < .75 ? 1 : (1 - k) * 4);
  });
}
// 白色羽毛炸开（角色5用）
function fxFeather(x, gy, color, delay, life, now) {
  const g = new THREE.Group();
  g.position.set(x, gy + 90, 0);
  const parts = [];
  for (let i = 0; i < 12; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(3.5, 16, 5), lightMat(color, .95));
    const a = i / 12 * Math.PI * 2;
    f.userData.dir = new THREE.Vector3(Math.cos(a) * 1.2, Math.sin(a) * .8, (i % 2 ? .5 : -.5));
    g.add(f);
    parts.push(f);
  }
  addFx(g, now, delay, life, (o, k) => {
    for (const p of parts) {
      p.position.copy(p.userData.dir).multiplyScalar(150 * k);
      p.position.y -= k * k * 60;
      p.rotation.set(k * 4, k * 3, k * 2);
    }
    fade(o, 1 - k);
  });
}

// 每套处决的特效（fromX 是赢家的 x，toX 是倒下的对手的 x，gy 是脚底高度）
function finishFx(role, fromX, toX, gy, now) {
  const eye = (ROLE_CFG[role] || ROLE_CFG[0]).eye;
  const chest = gy + 92;    // 对手胸口在世界坐标里的高度
  if (role === 0) {
    // 大剑将军 · 猩红裁决：地面血环 + 大势斜斩 + 血色爆裂
    fxRing(toX, gy, eye, 46, 190, .42, .8, now);
    fxArc(toX, chest, eye, 96, .46, .34, now, 3.0);
    fxBurst(toX, chest, eye, .55, .6, now, 14, 130);
  } else if (role === 1) {
    // 双刃舞者 · 紫影乱舞：地面紫环 + 三道交错的紫月牙
    fxRing(toX, gy, eye, 36, 150, .3, .7, now);
    fxArc(toX, chest, eye, 74, .18, .32, now, 2.2);
    fxArc(toX, chest + 12, eye, 92, .34, .32, now, -2.4);
    fxArc(toX, chest - 10, 0xff9cf0, 66, .5, .34, now, 2.6);
    fxBurst(toX, chest, eye, .62, .55, now, 12, 120);
  } else if (role === 2) {
    // 弓后 · 翠翎贯日：绿光箭贯穿 + 穿透弧
    fxRing(toX, gy, eye, 30, 140, .3, .7, now);
    fxArrow(fromX, chest, toX, chest, eye, .34, .2, now);
    fxArc(toX, chest, eye, 88, .52, .3, now, 2.0);
    fxBurst(toX, chest, 0xbfffe0, .58, .6, now, 12, 130);
  } else if (role === 3) {
    // 星界法师 · 星陨天罚：天降光柱 + 星爆
    fxBeam(toX, gy, eye, .42, .66, now);
    fxRing(toX, gy, 0xbfe8ff, 30, 170, .46, .8, now);
    fxBurst(toX, chest, 0xbfe8ff, .56, .7, now, 16, 150);
  } else if (role === 4) {
    // 雷神 · 双锤落雷：雷柱劈下 + 地面雷环
    fxBolt(toX, gy, 0x9fe8ff, .4, .5, now);
    fxRing(toX, gy, 0x66d4ff, 40, 180, .42, .75, now);
    fxBurst(toX, chest, 0x9fe8ff, .54, .55, now, 14, 130);
  } else {
    // 天空精灵 · 天羽瞬穿：地面白环 + 突刺闪光 + 白羽炸开
    fxRing(toX, gy, 0xd8f4ff, 34, 150, .32, .7, now);
    fxArc(toX, chest, 0xd8f4ff, 80, .38, .3, now, 1.6);
    fxBurst(toX, chest, 0xffffff, .42, .5, now, 10, 90);
    fxFeather(toX, gy, 0xeaf2fa, .44, .8, now);
  }
}

// 赢家：按角色播不同的分镜
function finishPose(u, k, s, body, w) {
  const up = stage(k, 0, .38);       // 起手
  const hit = stage(k, .42, .6);     // 命中
  if (u.role === 0) {
    // 大剑：举剑过顶 → 斜劈到底
    w.rotation.z = s * (.08 + up * 3.0 - hit * 3.0);
    w.rotation.x = -.25 - up * .5 + hit * .5;
    body.rotation.y = s * (.13 + up * .35 - hit * .5);
    body.rotation.x = -up * .12 + hit * .3;
    body.position.y = -hit * 4;
  } else if (u.role === 1) {
    // 双刀：原地旋身连斩，最后收刀
    const spin = stage(k, .22, .68);
    body.rotation.y = s * .13 + spin * Math.PI * 4;
    body.position.y = Math.sin(spin * Math.PI * 2) * 3;
    w.rotation.z = s * (.08 - .9 * spin + .9 * stage(k, .68, .95));
    w.rotation.x = -.7 * spin;
  } else if (u.role === 2) {
    // 长弓：拉满 → 放箭
    const draw = stage(k, 0, .34);
    const shot = stage(k, .38, .52);
    w.rotation.z = s * (.08 - .95 * draw + .5 * shot);
    w.rotation.x = -.45 * draw + .55 * shot;
    body.rotation.y = s * (.13 - .55 * draw + .25 * shot);
    body.position.y = -draw * 2;
  } else if (u.role === 3) {
    // 法杖：举杖召唤 → 压下来
    const cast = stage(k, 0, .48);
    const press = stage(k, .5, .72);
    w.rotation.x = -cast * 1.3 + press * .8;
    w.rotation.z = s * (.08 + cast * .35 - press * .6);
    w.position.y = u.home[1] + cast * 8;
    body.rotation.x = -cast * .1 + press * .12;
  } else if (u.role === 4) {
    // 双锤：双锤举天 → 砸下
    w.rotation.z = s * (.08 + up * 2.6 - hit * 2.6);
    w.rotation.x = -.3 - up * .4 + hit * .6;
    body.rotation.x = -up * .15 + hit * .35;
    body.position.y = -hit * 5;
  } else {
    // 长枪：前冲突刺，再退回原位
    const dash = stage(k, .12, .55);
    const back = stage(k, .72, .95);
    body.position.x = s * (dash * 22 - back * 22);
    body.rotation.z = s * -dash * .12;
    w.rotation.z = s * (.08 - 1.5 * dash + 1.5 * back);
    w.rotation.x = .9 * dash - .9 * back;
  }
}

// 被处决的一方：击退 → 抛飞 → 摔倒在地（结尾和普通倒地姿势接上）
function hurtPose(u, k, s, body, w) {
  const back = stage(k, 0, .3);
  const fly = stage(k, .3, .64);
  const fall = stage(k, .66, 1);
  body.position.x = -s * (back * 5 + fly * 9) * (1 - fall);
  body.position.y = fly * 16 * (1 - fall) + fall * 5;
  body.rotation.x = (-.2 * back - .95 * fly) * (1 - fall) - 1.25 * fall;
  body.rotation.z = s * .7 * fly * (1 - fall) + s * .55 * fall;
  u.head.rotation.x = -.5 * back + .35 * fly;
  w.rotation.z = s * (2.2 + fly * .8);
  u.shadow.material.opacity = .95 - fall * .35;
  u.shadow.scale.setScalar(1 - fall * .38);
  u.fx.visible = false;
}

// 开一次处决：1V1 只要不是自己，站着的那个人就是下手的人
function startFinish(p, models, players, now) {
  const me = models.get(p.id);
  if (!me || me.userData.fin) return;
  let killer = null;
  for (const other of players) {
    if (other.id === p.id || other.spectating || !other.hp) continue;
    killer = other;
    break;
  }
  if (!killer) return;
  const km = models.get(killer.id);
  if (!km) return;
  const fromX = km.position.x, toX = me.position.x;
  me.userData.fin = { t0: now, hurt: true };
  km.userData.fin = { t0: now, hurt: false };
  finishFx(killer.role, fromX, toX, me.position.y, now);
  finishSound(killer.role);
}

// ---------- 处决音效（WebAudio 现场合成，和 render.js 一样不依赖音频文件）----------
let soundCtx = null;
function audio() {
  if (!soundCtx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      soundCtx = new AC({ latencyHint: 'interactive' });
    } catch (e) {
      return null;
    }
  }
  if (soundCtx.state === 'suspended') soundCtx.resume().catch(() => {});
  return soundCtx;
}
// 一个音：频率 / 时长 / 波形 / 音量 / 滑音 / 延迟
function tone(freq, dur, type, volume, slide = 0, delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(24, freq + slide), t + dur);
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), t + .014);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + .03);
}
// 噪声：破风、雷声、爆裂
function noiseHit(dur, volume, freq, delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const n = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(120, freq * .25), t + dur);
  const g = a.createGain();
  g.gain.value = volume;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}
// 六套处决各自的声音，时间点和特效对得上
function finishSound(role) {
  if (!audio()) return;
  if (role === 0) {          // 大剑：破风 → 重砸 → 低频余震
    noiseHit(.3, .18, 2600, 0);
    noiseHit(.5, .42, 900, .44);
    tone(120, .55, 'sine', .34, -70, .44);
    tone(58, .8, 'triangle', .3, -18, .46);
  } else if (role === 1) {   // 双刀：三声快斩 + 收刀
    noiseHit(.14, .2, 4600, .16);
    noiseHit(.14, .2, 4200, .32);
    noiseHit(.14, .2, 5000, .48);
    tone(980, .18, 'square', .08, -520, .5);
    tone(120, .24, 'sine', .16, -60, .62);
  } else if (role === 2) {   // 长弓：拉弦 → 放箭 → 贯穿
    tone(260, .34, 'triangle', .09, 240, 0);
    noiseHit(.12, .22, 5200, .36);
    tone(1500, .2, 'sine', .1, -1180, .38);
    noiseHit(.32, .3, 1300, .5);
    tone(150, .3, 'sine', .2, -80, .52);
  } else if (role === 3) {   // 法师：咏唱双音 → 天降光柱
    tone(420, .5, 'sine', .09, 380, 0);
    tone(628, .5, 'sine', .06, 300, .07);
    noiseHit(.6, .26, 3200, .42);
    tone(92, .8, 'sine', .34, -38, .44);
  } else if (role === 4) {   // 双锤：连环落雷
    noiseHit(.16, .4, 7200, .38);
    noiseHit(.2, .32, 5200, .47);
    tone(72, .6, 'square', .2, -28, .42);
    tone(190, .28, 'sawtooth', .09, -130, .5);
  } else {                   // 长枪：突刺破风 → 穿刺
    noiseHit(.2, .2, 6600, .12);
    tone(1250, .18, 'sine', .1, -980, .4);
    noiseHit(.3, .28, 1900, .44);
    tone(108, .42, 'sine', .3, -48, .46);
  }
}

// ---------- 处决命中的打击反馈：卡帧 + 抖动 + 闪一下 + 推镜 ----------
const FIN_IMPACT = [.46, .5, .5, .46, .44, .42];   // 各角色命中的时刻（占处决时长的比例）
let shakeUntil = 0;            // 抖动结束时间
let stopUntil = 0, stopAt = 0; // 卡帧：定住一下再走
let flashUntil = 0;            // 全屏闪光结束时间
let punchUntil = 0;            // 视场角推近结束时间
let flashMesh = null;          // 闪白层，由 startDuel3D 建在相机上

function boom(role, now) {
  shakeUntil = now + 260;
  stopUntil = now + 90;
  stopAt = now;
  flashUntil = now + 300;
  punchUntil = now + 380;
  if (flashMesh) flashMesh.material.color.setHex((ROLE_CFG[role] || ROLE_CFG[0]).eye);
}

// ---------- 对外接口（和旧版完全一致）----------
export function startDuel3D(canvas, size) {
  if (!THREE) return { render() {}, resize() {} };
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
  } catch (e) {
    return { render() {}, resize() {} };
  }

  const scene = new THREE.Scene();
  const W = size.w, H = size.h;
  // 透视相机：微微俯视擂台，角色有近大远小的立体感
  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 6000);
  camera.position.set(W / 2, H / 2 + 230, 1406);
  camera.lookAt(W / 2, H / 2 - 60, 0);

  // 光照：几乎只留一束背后的冷光，正面很暗，人物沉成剪影（空洞骑士那种逆光）
  scene.add(new THREE.AmbientLight(0x8fa6cc, .26));
  const key = new THREE.DirectionalLight(0xffe8c8, .85);
  key.position.set(-500, 400, 900);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x6a90d0, .22);
  fill.position.set(600, -100, 700);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xbcd8ff, 1.55);
  rim.position.set(120, 420, -800);
  scene.add(rim);

  // 背后的光斑：一团冷白色的光晕衬在人物后面，让剪影"跳"出来
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 256;
  const gctx = glowCanvas.getContext('2d');
  const grd = gctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  grd.addColorStop(0, 'rgba(150,185,245,.95)');
  grd.addColorStop(.42, 'rgba(88,122,190,.42)');
  grd.addColorStop(1, 'rgba(10,16,34,0)');
  gctx.fillStyle = grd;
  gctx.fillRect(0, 0, 256, 256);
  const glowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 210),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
  );
  glowPlane.position.set(W / 2, 240, -700);   // 光晕压在人物身后，大小约一个半人高
  scene.add(glowPlane);

  // 空中的浮尘：慢慢往上飘的小白点，氛围全靠它
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xdce8ff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const motes = [];
  for (let i = 0; i < 30; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(1.4 + Math.random() * 1.8), moteMat);
    m.position.set(Math.random() * W, Math.random() * H, -350 + Math.random() * 700);
    m.userData.speed = 5 + Math.random() * 12;
    m.userData.wig = Math.random() * 6;
    m.userData.x0 = m.position.x;
    m.userData.y0 = m.position.y;
    scene.add(m);
    motes.push(m);
  }

  const models = new Map();

  // 处决特效都挂在这个组下
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);
  fxRoot = fxGroup;
  const ult3DList = [];   // 大招一次性 3D 命中/预警特效（由 state.fx 触发，独立于处决特效池）

  // 远程弹道（1V1 里的箭矢 / 星弹）：按 state.shots 每帧同步位置，不在场就隐藏。
  const shotPool = { arrow: [], star: [] };
  function arrowMesh() {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 36, 5), lightMat(0xeaf7ee, .95));
    shaft.rotation.z = -Math.PI / 2;
    g.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(3.6, 12, 6), lightMat(0xffffff, 1));
    head.rotation.z = -Math.PI / 2;
    head.position.x = 22;
    head.userData.tint = true;
    g.add(head);
    const trail = new THREE.Mesh(new THREE.CylinderGeometry(2.6, .3, 30, 5), lightMat(0xffffff, .35));
    trail.rotation.z = -Math.PI / 2;
    trail.position.x = -26;
    trail.userData.tint = true;
    g.add(trail);
    return g;
  }
  function starMesh() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(7.5, 0), lightMat(0xffffff, 1));
    core.userData.tint = true;
    g.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11.5, 1.5, 6, 22), lightMat(0xffffff, .8));
    ring.userData.tint = true;
    g.add(ring);
    const ring2 = ring.clone();
    ring2.rotation.x = Math.PI / 2;
    ring2.userData.tint = true;
    g.add(ring2);
    return g;
  }
  function syncShots(shots, now) {
    let ai = 0, si = 0;
    for (const [x, y, angle, role, heavy, kind] of shots || []) {
      const cfg = ROLE_CFG[role] || ROLE_CFG[0];
      const color = cfg.eye || cfg.trim;
      if (kind === 'arrow' || kind === 'ult_arrow') {
        const isUlt = kind === 'ult_arrow';
        let m = shotPool.arrow[ai];
        if (!m) { m = arrowMesh(); shotPool.arrow.push(m); fxRoot.add(m); }
        ai++;
        m.visible = true;
        m.position.set(x, H - y + 38, 24);
        m.rotation.set(0, 0, -angle);
        m.scale.setScalar(isUlt ? 1.85 : (heavy ? 1.4 : 1.05));
        m.traverse(o => { if (o.userData.tint) o.material.color.setHex(isUlt ? 0xe2fff2 : color); });
      } else {
        let m = shotPool.star[si];
        if (!m) { m = starMesh(); shotPool.star.push(m); fxRoot.add(m); }
        si++;
        m.visible = true;
        m.position.set(x, H - y + 42, 26);
        m.rotation.set(now * .003, now * .004, now * .002);
        m.scale.setScalar((heavy ? 1.55 : 1.2) * (1 + .1 * Math.sin(now / 90)));
        m.traverse(o => { if (o.userData.tint) o.material.color.setHex(color); });
      }
    }
    for (let i = ai; i < shotPool.arrow.length; i++) shotPool.arrow[i].visible = false;
    for (let i = si; i < shotPool.star.length; i++) shotPool.star[i].visible = false;
  }

  // ---- 大招 3D 演出：消费 state.fx 里的 ult_knight / ult_assassin / ult_ranger / ult_mark / ult_mage / ult_thunder / ult_lancer / ult_hit ----
  // 与 2D 的 drawUltFx 一一对应，但用有厚度的立体件（月牙弧、交叉刃影、扇形箭雨、天降光柱、雷域、贯穿光枪）。
  const ULT3D_COL = [[0xff5d6c, 0xffd08a], [0xb78cff, 0xf0dcff], [0x6ee0ae, 0xe2fff2], [0x62baff, 0xe6f7ff], [0x43dce8, 0xf0ffff], [0xa8d8ff, 0xffffff]];
  const ULT3D_KIND = { ult_knight: 0, ult_assassin: 1, ult_ranger: 2, ult_mage: 3, ult_thunder: 4, ult_lancer: 5 };
  function ultMesh(parent, geo, col, op) {
    const m = new THREE.Mesh(geo, lightMat(col, op));
    parent.add(m);
    return m;
  }
  function spawnUlt3D(kind, ex, ey, role, angle, now) {
    const ci = kind === 'ult_hit' ? ((role | 0) % 6) : ULT3D_KIND[kind];
    if (ci === undefined) return;
    const [main, bright] = ULT3D_COL[ci];
    const g = new THREE.Group();
    g.position.set(ex, H - ey, 26);
    fxGroup.add(g);
    if (kind === 'ult_knight') {
      const dir = new THREE.Group(); dir.rotation.z = -angle; g.add(dir);
      const arc1 = ultMesh(dir, new THREE.TorusGeometry(122, 13, 6, 40, 2.15), bright, .92);
      arc1.rotation.z = -1.075;
      const arc2 = ultMesh(dir, new THREE.TorusGeometry(140, 5, 6, 40, 2.25), main, .85);
      arc2.rotation.z = -1.125;
      const arc3 = ultMesh(dir, new THREE.TorusGeometry(154, 2.2, 6, 40, 2.1), 0xffffff, .65);
      arc3.rotation.z = -1.05;
      const ring = ultMesh(g, new THREE.TorusGeometry(90, 3.2, 6, 40), main, .7);
      ring.rotation.x = Math.PI / 2; ring.position.y = 2;
      const embers = [];
      for (let i = 0; i < 12; i++) {
        const m = ultMesh(dir, new THREE.OctahedronGeometry(3.6 + (i % 3) * 1.4, 0), i % 2 ? bright : main, .9);
        embers.push(m);
      }
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .72, tick(o, k, raw) {
        const e = 1 - Math.pow(1 - k, 3), fade = 1 - k;
        arc1.scale.setScalar(.5 + .62 * e); arc1.material.opacity = fade * .95;
        arc2.scale.setScalar(.55 + .66 * e); arc2.material.opacity = fade * .82;
        arc3.scale.setScalar(.6 + .7 * e); arc3.material.opacity = fade * .6;
        ring.scale.setScalar(.45 + 1.9 * e); ring.material.opacity = fade * .62;
        embers.forEach((m, i) => {
          const a = -1.08 + i * 2.16 / 11, d = 30 + 178 * e + (i % 3) * 9;
          m.position.set(Math.cos(a) * d, Math.sin(a) * d, (i % 4 - 1.5) * 7);
          m.rotation.set(raw * 4 + i, a * 2, 0);
          m.scale.setScalar((.35 + (1 - k) * 1.1));
          m.material.opacity = fade * .9;
        });
      } });
      return;
    }
    if (kind === 'ult_assassin') {
      const slashSpecs = [[-.85, 0], [.85, .04], [.05, .08], [-.35, .12]];
      const slashes = slashSpecs.map(([sa, delay]) => {
        const m = ultMesh(g, new THREE.BoxGeometry(1, 5.5, 2.4), delay === .04 ? 0xffffff : bright, .95);
        m.position.set(0, 42, 4); m.rotation.z = -sa;
        return { m, delay };
      });
      const ring = ultMesh(g, new THREE.TorusGeometry(42, 2.4, 6, 36), main, .7);
      ring.rotation.x = Math.PI / 2; ring.position.y = 3;
      const shards = [];
      for (let i = 0; i < 9; i++) shards.push(ultMesh(g, new THREE.OctahedronGeometry(3.2, 0), i % 2 ? bright : main, .85));
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .72, tick(o, k, raw) {
        const fade = 1 - k;
        slashes.forEach(({ m, delay }, i) => {
          const q = Math.max(0, Math.min(1, (raw - delay) / .13));
          const len = 20 + 138 * (1 - Math.pow(1 - q, 3));
          m.scale.set(len, i === 0 ? 1.4 : 1, 1);
          m.material.opacity = Math.max(0, 1 - Math.max(0, raw - delay - .08) / .52) * (q > 0 ? 1 : .01);
        });
        ring.scale.setScalar(.5 + 1.5 * k); ring.material.opacity = fade * .65;
        shards.forEach((m, i) => {
          const a = i * 2.1 + raw * 2.5, d = 24 + 86 * k + (i * 13) % 18;
          m.position.set(Math.cos(a) * d, 30 + Math.sin(a) * d * .68, 6 + Math.sin(a) * 8);
          m.rotation.set(raw * 6 + i, a, 0);
          m.scale.setScalar((1 - k) * 1.1 + .25);
          m.material.opacity = fade * .88;
        });
      } });
      return;
    }
    if (kind === 'ult_ranger') {
      const dir = new THREE.Group(); dir.rotation.z = -angle; g.add(dir);
      const streaks = [];
      for (let i = 0; i < 7; i++) {
        const off = (i - 3) / 3 * .44;
        const m = ultMesh(dir, new THREE.BoxGeometry(1, i === 3 ? 3.2 : 1.8, 1.8), i % 2 ? bright : main, .82);
        m.rotation.z = -off;
        streaks.push({ m, off });
      }
      const ring = ultMesh(dir, new THREE.TorusGeometry(22, 2.2, 6, 24, 1.04), bright, .8);
      ring.rotation.z = -.52;
      const feathers = [];
      for (let i = 0; i < 6; i++) feathers.push(ultMesh(g, new THREE.ConeGeometry(2.2, 8, 5), i % 2 ? bright : main, .8));
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .72, tick(o, k, raw) {
        const e = 1 - Math.pow(1 - k, 3), fade = 1 - k;
        streaks.forEach(({ m, off }) => {
          const len = (40 + 455 * e) * (1 - Math.abs(off) * .22);
          m.scale.x = len; m.position.set(Math.cos(-off) * len * .5, Math.sin(-off) * len * .5, 0);
          m.material.opacity = fade * .8;
        });
        ring.scale.setScalar(.7 + 1.6 * e); ring.material.opacity = fade * .75;
        feathers.forEach((m, i) => {
          const a = -.36 + i * .14 + Math.sin(raw * 5 + i) * .05, d = 40 + 140 * e + i * 8;
          m.position.set(Math.cos(a) * d, Math.sin(a) * d + 12 * Math.sin(raw * 6 + i), (i % 2 ? 1 : -1) * 8);
          m.rotation.set(raw * 2, a, Math.PI / 2 + a);
          m.material.opacity = fade * .78;
        });
      } });
      return;
    }
    if (kind === 'ult_mark') {
      const ring1 = ultMesh(g, new THREE.TorusGeometry(155, 3.4, 6, 48), bright, .85);
      ring1.rotation.x = Math.PI / 2; ring1.position.y = 2;
      const ring2 = ultMesh(g, new THREE.TorusGeometry(112, 2.4, 6, 40), main, .7);
      ring2.rotation.x = Math.PI / 2; ring2.position.y = 3;
      const beam = ultMesh(g, new THREE.BoxGeometry(48, 330, 2), 0x62baff, .16);
      beam.position.y = 165;
      const star = ultMesh(g, new THREE.OctahedronGeometry(14, 0), bright, .9);
      star.position.y = 76;
      const corners = [];
      for (let i = 0; i < 4; i++) { const m = ultMesh(g, new THREE.OctahedronGeometry(5.4, 0), bright, .9); corners.push(m); }
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .64, tick(o, k, raw) {
        const q = Math.min(1, raw / .58), fade = Math.min(1, q * 5) * (1 - Math.max(0, q - .86) * 5);
        const rr = 1 - .52 * q;
        ring1.scale.setScalar(rr); ring1.rotation.z = raw * 2.2; ring1.material.opacity = .85 * Math.max(0, fade);
        ring2.scale.setScalar(rr * .92); ring2.rotation.z = -raw * 2.8; ring2.material.opacity = .7 * Math.max(0, fade);
        const hs = 1 - .35 * q; beam.scale.set(hs, 1, 1); beam.material.opacity = .16 * Math.max(0, fade) * (1 + .4 * Math.sin(raw * 30));
        star.rotation.set(raw * 4, raw * 5, raw * 3); star.scale.setScalar(.9 + .25 * Math.sin(raw * 18)); star.material.opacity = Math.max(0, fade);
        corners.forEach((m, i) => {
          const a = raw * 2.4 + i * Math.PI / 2 + .5, d = 155 * rr * .86;
          m.position.set(Math.cos(a) * d, 4 + Math.sin(a) * d * .35, 4); m.rotation.y = raw * 4; m.material.opacity = Math.max(0, fade);
        });
      } });
      return;
    }
    if (kind === 'ult_mage') {
      const beam = ultMesh(g, new THREE.CylinderGeometry(14, 34, 420, 12, 1, true), bright, .32);
      beam.position.y = 210;
      const core = ultMesh(g, new THREE.SphereGeometry(32, 16, 10), 0xffffff, .82);
      core.position.y = 40;
      const star = ultMesh(g, new THREE.OctahedronGeometry(44, 0), bright, .92);
      star.position.y = 40;
      const ring1 = ultMesh(g, new THREE.TorusGeometry(46, 3.2, 6, 44), bright, .9);
      ring1.position.y = 40;
      const ring2 = ultMesh(g, new THREE.TorusGeometry(54, 2.4, 6, 44), main, .75);
      ring2.position.y = 40; ring2.rotation.x = Math.PI / 2;
      const ground = ultMesh(g, new THREE.TorusGeometry(64, 3.4, 6, 48), main, .75);
      ground.rotation.x = Math.PI / 2; ground.position.y = 2;
      const shards = [];
      for (let i = 0; i < 12; i++) shards.push(ultMesh(g, new THREE.OctahedronGeometry(4.2 + (i % 3) * 1.2, 0), i % 2 ? bright : main, .88));
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .74, tick(o, k, raw) {
        const e = 1 - Math.pow(1 - k, 3), fade = 1 - k;
        beam.scale.set(1 - k * .55, 1, 1 - k * .55); beam.material.opacity = fade * .34;
        core.scale.setScalar(.4 + 1.3 * e); core.material.opacity = fade * .85;
        star.scale.setScalar(.45 + 1.25 * e); star.rotation.set(k * 3, k * 4, raw * 2.4); star.material.opacity = fade * .95;
        ring1.scale.setScalar(.45 + 2.6 * e); ring1.rotation.z = raw * 3; ring1.material.opacity = fade * .9;
        ring2.scale.setScalar(.45 + 3.0 * e); ring2.material.opacity = fade * .7;
        ground.scale.setScalar(.45 + 2.7 * e); ground.material.opacity = fade * .72;
        shards.forEach((m, i) => {
          const a = i * Math.PI / 6 + .2, d = 28 + (120 + (i % 3) * 34) * e;
          m.position.set(Math.cos(a) * d, 40 + Math.sin(a) * d, Math.sin(i * 1.7) * 20);
          m.rotation.set(raw * 4 + i, a, raw * 2); m.scale.setScalar(.45 + (1 - k) * 1.15); m.material.opacity = fade * .9;
        });
      } });
      return;
    }
    if (kind === 'ult_thunder') {
      const ring1 = ultMesh(g, new THREE.TorusGeometry(68, 3.4, 6, 48), bright, .9);
      ring1.rotation.x = Math.PI / 2; ring1.position.y = 2;
      const ring2 = ultMesh(g, new THREE.TorusGeometry(52, 2.4, 6, 44), main, .7);
      ring2.rotation.x = Math.PI / 2; ring2.position.y = 3;
      const arcs = [], bolts = [], sparks = [];
      for (let i = 0; i < 8; i++) {
        const m = ultMesh(g, new THREE.BoxGeometry(1, 3.2, 1.4), i % 2 ? bright : main, .85);
        m.position.y = 38; arcs.push(m);
      }
      for (let i = 0; i < 4; i++) {
        const m = ultMesh(g, new THREE.BoxGeometry(3.2, 190, 2), i % 2 ? 0xffffff : bright, .55);
        m.position.set(-66 + i * 44, 175, 6 + i); bolts.push(m);
      }
      for (let i = 0; i < 10; i++) sparks.push(ultMesh(g, new THREE.OctahedronGeometry(3.2, 0), i % 2 ? bright : main, .9));
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .72, tick(o, k, raw) {
        const e = 1 - Math.pow(1 - k, 3), fade = 1 - k, fl = .55 + .45 * Math.abs(Math.sin(raw * 36));
        ring1.scale.setScalar(.55 + 2.85 * e); ring1.material.opacity = fade * .85;
        ring2.scale.setScalar(.6 + 2.3 * e); ring2.material.opacity = fade * .65 * fl;
        arcs.forEach((m, i) => {
          const a = i * Math.PI / 4, len = (60 + 150 * e) * (.78 + .22 * Math.sin(raw * 22 + i * 2));
          m.scale.set(len, 1, 1); m.position.set(Math.cos(a) * len * .52, 38 + Math.sin(a) * len * .4, 4);
          m.rotation.z = -a + Math.sin(raw * 18 + i) * .08;
          m.material.opacity = fade * (.5 + .5 * Math.abs(Math.sin(raw * 30 + i * 1.9)));
        });
        bolts.forEach((m, i) => {
          m.scale.y = .8 + .35 * Math.abs(Math.sin(raw * 26 + i * 1.4)); m.position.y = 95 + 190 * m.scale.y * .5;
          m.material.opacity = fade * (.25 + .55 * Math.abs(Math.sin(raw * 28 + i * 2.1)));
        });
        sparks.forEach((m, i) => {
          const a = i * 2.3 + raw * 2.2, d = 20 + 145 * e + (i * 11) % 20;
          m.position.set(Math.cos(a) * d, 36 + Math.sin(a) * d * .55, 8 + Math.sin(a) * 12);
          m.rotation.set(raw * 4 + i, a, 0); m.scale.setScalar((1 - k) * 1.1 + .25); m.material.opacity = fade * .85 * fl;
        });
      } });
      return;
    }
    if (kind === 'ult_lancer') {
      const dir = new THREE.Group(); dir.rotation.z = -angle; g.add(dir);
      const beam = ultMesh(dir, new THREE.CylinderGeometry(3.2, 3.2, 1, 8), bright, .95);
      beam.rotation.z = -Math.PI / 2;
      const glow = ultMesh(dir, new THREE.CylinderGeometry(12, 12, 1, 10, 1, true), main, .3);
      glow.rotation.z = -Math.PI / 2;
      const head = ultMesh(dir, new THREE.ConeGeometry(13, 46, 6), 0xffffff, .95);
      head.rotation.z = -Math.PI / 2;
      const lines = [];
      for (let i = 0; i < 3; i++) lines.push(ultMesh(dir, new THREE.BoxGeometry(1, i === 1 ? 2.4 : 1.5, 1.4), i === 1 ? 0xffffff : main, .75));
      const ring = ultMesh(g, new THREE.TorusGeometry(48, 3.2, 6, 40), main, .75);
      ring.rotation.x = Math.PI / 2; ring.position.y = 2;
      const flare = ultMesh(dir, new THREE.OctahedronGeometry(20, 0), bright, .9);
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .72, tick(o, k, raw) {
        const e = 1 - Math.pow(1 - k, 3), fade = 1 - k;
        const L = 90 + 445 * e;
        beam.scale.y = L; beam.position.set(L * .5, 15, 0); beam.material.opacity = fade * .95;
        glow.scale.y = L; glow.position.set(L * .5, 15, -1); glow.material.opacity = fade * .3;
        head.position.set(L + 24, 15, 0); head.scale.setScalar(.7 + .5 * e); head.material.opacity = fade * .95;
        lines.forEach((m, i) => {
          const off = (i - 1) * 16, len = L * (.72 + .09 * i);
          m.scale.x = len; m.position.set(len * .5, 15 + off, 2 + i); m.material.opacity = fade * .72;
        });
        flare.position.set(L + 48, 15, 2); flare.scale.setScalar(.6 + (1 - k) * 1.2); flare.rotation.set(raw * 5, raw * 4, raw * 3); flare.material.opacity = fade * .95;
        ring.scale.setScalar(.5 + 1.6 * e); ring.material.opacity = fade * .68;
      } });
      return;
    }
    if (kind === 'ult_hit') {
      const star = ultMesh(g, new THREE.OctahedronGeometry(16, 0), 0xffffff, .95);
      star.position.y = 36;
      const ring = ultMesh(g, new THREE.TorusGeometry(18, 2.6, 6, 28), bright, .9);
      ring.position.y = 36;
      const rays = [];
      for (let i = 0; i < 8; i++) rays.push(ultMesh(g, new THREE.BoxGeometry(1, 2.2, 1.6), i % 2 ? bright : main, .85));
      ult3DList.push({ kind, g, x: ex, y: ey, t0: now, life: .5, tick(o, k, raw) {
        const e = 1 - Math.pow(1 - k, 3), fade = 1 - k;
        star.scale.setScalar(.5 + 1.4 * e); star.rotation.set(raw * 4, raw * 5, raw * 3); star.material.opacity = fade * .95;
        ring.scale.setScalar(.4 + 2.3 * e); ring.material.opacity = fade * .85;
        rays.forEach((m, i) => {
          const a = i * Math.PI / 4, r0 = 14 + 34 * e, len = 12 + 22 * e;
          m.scale.x = len; m.position.set(Math.cos(a) * (r0 + len * .5), 36 + Math.sin(a) * (r0 + len * .5), 2);
          m.rotation.z = -a; m.material.opacity = fade * .8;
        });
      } });
    }
  }
  function syncUlt3D(fxEvents, now) {
    if (!fxEvents || !fxEvents.length) return;
    for (const ev of fxEvents) {
      const [kind, age, ex, ey, role, angle] = ev;
      if (age > .12) continue;
      if (kind !== 'ult_knight' && kind !== 'ult_assassin' && kind !== 'ult_ranger' && kind !== 'ult_mark' &&
          kind !== 'ult_mage' && kind !== 'ult_thunder' && kind !== 'ult_lancer' && kind !== 'ult_hit') continue;
      const dup = ult3DList.some(o => o.kind === kind && Math.hypot(o.x - ex, o.y - ey) < 70 && (now - o.t0) < 260);
      if (!dup) spawnUlt3D(kind, ex, ey, role, angle, now);
    }
  }
  function updateUlt3D(showNow) {
    for (let i = ult3DList.length - 1; i >= 0; i--) {
      const o = ult3DList[i];
      const raw = (showNow - o.t0) / 1000;
      const k = raw / o.life;
      if (k >= 1) {
        fxGroup.remove(o.g);
        o.g.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material && x.material.dispose) x.material.dispose(); });
        ult3DList.splice(i, 1);
        continue;
      }
      if (k < 0) { o.g.visible = false; continue; }
      o.g.visible = true;
      o.tick(o, Math.max(0, k), Math.max(0, raw));
    }
  }

  // ---- 攻击方位指示（3D 层）：脚下方向箭头 + 锁定的目标光环 + 按住 J 时的射程圈 ----
  const AIM_RANGE = { 2: [520, 620], 3: [460, 560] };
  const aimArrow = new THREE.Mesh((() => {
    const s = new THREE.Shape();
    s.moveTo(30, 0); s.lineTo(2, -11); s.lineTo(8, 0); s.lineTo(2, 11); s.closePath();
    return new THREE.ShapeGeometry(s);
  })(), lightMat(0xffffff, .55));
  const aimDot = new THREE.Mesh(new THREE.CircleGeometry(4, 12), lightMat(0xffffff, .5));
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(.995, 1, 64), lightMat(0xffffff, .22));
  const lockRing = new THREE.Mesh(new THREE.TorusGeometry(34, 2.2, 6, 32), lightMat(0xffffff, .7));
  for (const o of [aimArrow, lockRing, aimDot, aimRing]) { o.visible = false; scene.add(o); }
  function syncAim(selfId, chargeRatio, players, now) {
    aimArrow.visible = aimDot.visible = aimRing.visible = lockRing.visible = false;
    const self = players.find(p => p.id === selfId);
    if (!self || self.spectating || !self.hp) return;
    const cfg = ROLE_CFG[self.role] || ROLE_CFG[0];
    const color = cfg.eye || cfg.trim;
    const holding = chargeRatio > 0, heavy = chargeRatio >= 1;
    const range = AIM_RANGE[self.role];
    let ux, uy, target = null, reach = 0;
    if (range) {
      reach = heavy ? range[1] : range[0];
      let best = reach * reach;
      for (const q of players) {
        if (q.id === self.id || q.spectating || !q.hp) continue;
        const d2 = (q.x - self.x) ** 2 + (q.y - self.y) ** 2;
        if (d2 <= best) { best = d2; target = q; }
      }
    }
    if (target) {
      const dx = target.x - self.x, dy = target.y - self.y, len = Math.hypot(dx, dy) || 1;
      ux = dx / len; uy = dy / len;
    } else {
      let lx = Number(self.ldx) || 0, ly = Number(self.ldy) || 0;
      if (!lx && !ly) lx = self.facing >= 0 ? 1 : -1;
      const len = Math.hypot(lx, ly) || 1; ux = lx / len; uy = ly / len;
    }
    const gx = self.x, gy = H - self.y;
    aimArrow.visible = true;
    aimArrow.position.set(gx, gy + 2, 14);
    aimArrow.rotation.set(0, 0, Math.atan2(-uy, ux));
    aimArrow.material.color.setHex(color);
    aimArrow.material.opacity = holding ? .95 : .5;
    aimArrow.scale.setScalar(holding ? 1.25 : .9);
    aimDot.visible = true;
    aimDot.position.set(gx, gy + 2, 13);
    aimDot.material.color.setHex(color);
    aimDot.material.opacity = holding ? .9 : .45;
    if (holding && range) {
      aimRing.visible = true;
      aimRing.position.set(gx, gy + 1, 3);
      aimRing.scale.setScalar(reach);
      aimRing.material.color.setHex(color);
      aimRing.material.opacity = .22;
    }
    if (target) {
      lockRing.visible = true;
      lockRing.position.set(target.x, H - target.y + 36, 30);
      lockRing.rotation.z = now * .0012;
      lockRing.material.color.setHex(color);
      lockRing.material.opacity = holding ? .95 : .65;
      const sc = 1 + .05 * Math.sin(now / 140);
      lockRing.scale.set(sc, sc, 1);
    }
  }

  // 闪白层挂在相机前面，跟着镜头走，不用改页面 DOM
  scene.add(camera);
  flashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 900),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  flashMesh.position.set(0, 0, -800);
  flashMesh.renderOrder = 99;
  camera.add(flashMesh);

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (r.width && r.height) {
      renderer.setSize(r.width, r.height, false);
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
    }
  }
  resize();

  // 浏览器要求先有一次用户操作才能出声，这里提前建好音频上下文
  const unlock = () => { audio(); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  function render(players, now, active, shots, selfId, chargeRatio = 0, fxEvents = []) {
    canvas.hidden = !active;
    if (!active) return;
    if (canvas.width !== Math.round(canvas.clientWidth) || canvas.height !== Math.round(canvas.clientHeight)) resize();
    // 卡帧期间姿势和特效都冻在命中那一刻
    const showNow = now < stopUntil ? stopAt : now;
    const seen = new Set();
    for (const p of players) {
      if (p.spectating) continue;
      if (!p.hp && !p.downed) continue;
      seen.add(p.id);
      let m = models.get(p.id);
      if (!m || m.userData.role !== p.role) {
        if (m) scene.remove(m);
        m = makeFighter(p.role);
        models.set(p.id, m);
        scene.add(m);
      }
      m.visible = true;
      m.position.set(p.x, H - p.y, 0);   // 屏幕y向下 / three的y向上，翻一下
      // 刚被击倒的那一帧：开处决动画
      const down = !p.hp && !!p.downed;
      if (down && !m.userData.down) startFinish(p, models, players, now);
      m.userData.down = down;
      poseFighter(m, p, showNow, p.id === selfId ? chargeRatio : 0);
    }
    for (const [id, m] of models) if (!seen.has(id)) m.visible = false;
    syncShots(shots, showNow);
    syncUlt3D(fxEvents, showNow);
    updateUlt3D(showNow);
    syncAim(selfId, chargeRatio, players, now);

    // 处决进行到命中那一下：抖一下、闪一下、定一帧
    for (const [, m] of models) {
      const u = m.userData;
      if (!u.fin || u.fin.hurt || u.fin.boomed) continue;
      if ((now - u.fin.t0) / (FIN_TIME * 1000) >= (FIN_IMPACT[u.role] || .46)) {
        u.fin.boomed = true;
        boom(u.role, now);
      }
    }

    // 镜头：命中瞬间抖一下并推近一点点
    let sx = 0, sy = 0;
    if (now < shakeUntil) {
      const rem = (shakeUntil - now) / 260;
      sx = (Math.random() - .5) * 20 * rem;
      sy = (Math.random() - .5) * 14 * rem;
    }
    camera.position.set(W / 2 + sx, H / 2 + 230 + sy, 1406);
    const fov = now < punchUntil ? 32 - 2.6 * Math.pow((punchUntil - now) / 380, 2) : 32;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (flashMesh) {
      const fk = 1 - (flashUntil - now) / 300;
      flashMesh.material.opacity = fk >= 0 && fk < 1 ? .32 * (1 - fk) * (1 - fk) : 0;
    }

    // 浮尘：缓慢往上飘，飘出上边界就从下面回来
    for (const mo of motes) {
      const u = mo.userData;
      mo.position.y = ((u.y0 + now * .001 * u.speed) % (H + 140)) - 70;
      mo.position.x = u.x0 + Math.sin(now * .0007 + u.wig) * 45;
    }

    // 处决特效的播放和清理
    for (let i = fxList.length - 1; i >= 0; i--) {
      const o = fxList[i];
      const k = (showNow - o.userData.t0) / o.userData.life;
      if (k < 0) {
        o.visible = false;
        continue;
      }
      if (k >= 1) {
        fxRoot.remove(o);
        o.traverse(x => {
          if (x.geometry) x.geometry.dispose();
          if (x.material) x.material.dispose();
        });
        fxList.splice(i, 1);
        continue;
      }
      o.visible = true;
      o.userData.tick(o, k);
    }
    renderer.render(scene, camera);
  }

  return { render, resize };
}
