// 2D 武器分层与挥刀动作：身体用无武器底图，武器单独做成一到两个透明图层，
// 出招时围绕握把旋转/前刺/拉弓，六职业各自一套起手 → 挥击 → 收招轨迹。
// 只负责画面表现，不改任何服务端规则。
const load = src => { const im = new Image(); im.src = src; return im; };

export const bodySprites = Array.from({length:6}, (_, i) => load('/assets/fighter-body-' + i + '.png?v=4'));
const PARTS = {
  sword0: load('/assets/weapon-0.png?v=4'),
  bladeA: load('/assets/blade-a-1.png?v=4'),
  bladeB: load('/assets/blade-b-1.png?v=4'),
  bow2: load('/assets/weapon-2.png?v=4'),
  staff3: load('/assets/weapon-3.png?v=4'),
  hammerL: load('/assets/hammer-l-4.png?v=4'),
  hammerR: load('/assets/hammer-r-4.png?v=4'),
  spear5: load('/assets/weapon-5.png?v=4'),
};
const RIGS = {
  0: {w:83, h:72, parts:[{img:'sword0', pivot:[52, 33], base:Math.PI/2, r:42}]},
  1: {w:104, h:72, parts:[
    {img:'bladeA', pivot:[44, 49], base:Math.atan2(-17, -20), r:26},
    {img:'bladeB', pivot:[54, 49], base:Math.atan2(-17, 20), r:26},
  ]},
  2: {w:87, h:72, bow:true, parts:[{img:'bow2', pivot:[76, 33]}]},
  3: {w:69, h:72, staff:true, parts:[{img:'staff3', pivot:[35, 41], base:Math.atan2(-34, 16), r:38}]},
  4: {w:106, h:72, parts:[
    {img:'hammerL', pivot:[35, 50], base:Math.atan2(-9, -22), r:27},
    {img:'hammerR', pivot:[74, 47], base:Math.atan2(-9, 22), r:27},
  ]},
  5: {w:134, h:72, thrust:true, parts:[{img:'spear5', pivot:[71, 39], base:Math.atan2(-36, 51), r:62}]},
};
const PAL = {
  0: {main:'#ff5d6c', bright:'#ffd08a'},
  1: {main:'#b78cff', bright:'#f0dcff'},
  2: {main:'#6ee0ae', bright:'#e2fff2'},
  3: {main:'#62baff', bright:'#e6f7ff'},
  4: {main:'#43dce8', bright:'#f0ffff'},
  5: {main:'#a8d8ff', bright:'#ffffff'},
};
const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const ss = k => k * k * (3 - 2 * k);
const eo = k => 1 - (1 - k) * (1 - k) * (1 - k);
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + Math.max(0, Math.min(1, a)) + ')';
}

export function hasWeaponLayers(role) {
  const rig = RIGS[role | 0];
  if (!rig) return false;
  const b = bodySprites[role | 0];
  if (!(b && b.complete && b.naturalWidth)) return false;
  return rig.parts.every(p => {
    const im = PARTS[p.img];
    return im && im.complete && im.naturalWidth > 0;
  });
}

// 返回每个武器图层的角度 / 位移 / 附加效果强度（坐标均为原 72px 精灵坐标系）。
export function weaponPose(role, atk, now) {
  role = role | 0;
  const rig = RIGS[role] || RIGS[0];
  const mk = (list, extra = {}) => Object.assign({parts: list.map((p, i) => Object.assign({
    img: rig.parts[i].img, pivot: rig.parts[i].pivot, base: rig.parts[i].base, r: rig.parts[i].r,
    angle: 0, dx: 0, dy: 0, trail: null, flash: 0,
  }, p))}, extra);

  // 六职业移动姿态：按步程相位 ph 让武器随步伐摆动/端平，不与攻击、蓄力、翻滚冲突。
  if (atk && atk.walk) {
    const ph = atk.phase || 0, sn = Math.sin(ph), a = Math.abs(sn), c2 = Math.cos(ph * 2);
    if (role === 0) return mk([{angle: 0.11 * sn, dx: 2.2 * sn, dy: -1.5 * a, flash: 0.05 * a}]);
    if (role === 1) return mk([
      {angle: -0.05 + 0.28 * sn, dx: -1.4 + 2.0 * sn, dy: -1.2 * a, flash: 0.05 * a},
      {angle: -0.05 - 0.28 * sn, dx: -1.4 + 2.0 * sn, dy: -1.2 * a, flash: 0.05 * a},
    ]);
    if (role === 2) return mk([{angle: -0.10 + 0.10 * sn, dx: 1.8 * sn, dy: -1.4 * a, flash: 0.04 * a}], {draw: 0});
    if (role === 3) return mk([{
      angle: -0.08 + 0.10 * sn, dx: 1.6 * Math.sin(ph * 0.5), dy: -1.6 - 1.2 * a, flash: 0.05 * a,
    }], {orb: 0.34 + 0.16 * Math.sin(ph + 1.3)});
    if (role === 4) return mk([
      {angle: 0.30 * sn, dx: 1.2 + 2.6 * sn, dy: -1.8 * a, flash: 0.05 * a},
      {angle: -0.30 * sn, dx: 1.2 + 2.6 * sn, dy: -1.8 * a, flash: 0.05 * a},
    ]);
    return mk([{
      angle: -0.12 + 0.07 * sn, dx: 3.5 + 3.2 * sn, dy: -1.2 * a, flash: 0.05 * a,
    }], {thrust: 0.10 + 0.12 * a});
  }

  // 六职业大招武器动作：起手蓄势 → 爆发挥出 → 收招，和 2D 大招姿态 / 专属特效同步。
  if (atk && atk.ult) {
    const ph = atk.phase || 'windup', k = clamp01(atk.k || 0), w = ss(k), ea = eo(k), er = ss(k);
    if (role === 0) { // 赤刃骑士：巨剑高举过顶 → 红莲大弧形重斩
      const Aw = 2.3, As = 5.95;
      let a, dx = 0, dy = 0, trail = null, flash = 0;
      if (ph === 'windup') { a = Aw * w; dx = -4 * w; dy = -2 * w; }
      else if (ph === 'active') { a = Aw + (As - Aw) * ea; dx = 10 * ea; dy = 3 * ea; flash = 0.5 * Math.sin(Math.PI * k); trail = { from: Aw, to: a, k: 1 - k * 0.55 }; }
      else { a = As * (1 - er); dx = 10 * (1 - er); dy = 2 * (1 - er); }
      return mk([{ angle: a, dx, dy, trail, flash }]);
    }
    if (role === 1) { // 紫影刺客：双刃收拢 → 交叉三连斩（双刃共同拉出紫影弧）
      const AwA = 0.62, AsA = 3.22, AwB = -1.35, AsB = 1.85;
      let aA, aB, dx, dy, trail = null, flash = 0;
      if (ph === 'windup') { aA = AwA * w; aB = AwB * w; dx = -5 * w; dy = -1 * w; }
      else if (ph === 'active') {
        aA = AwA + (AsA - AwA) * ea; aB = AwB + (AsB - AwB) * ea;
        dx = 12 * ea; dy = 2 * ea; flash = 0.45 * Math.sin(Math.PI * k);
        trail = { k: 1 - k * 0.7, a: [AwA, AwB], to: [aA, aB] };
      } else { aA = AsA * (1 - er); aB = AsB * (1 - er); dx = 12 * (1 - er); dy = 1 * (1 - er); }
      return mk([
        { angle: aA, dx, dy, trail: trail && { from: trail.a[0], to: trail.to[0], k: trail.k }, flash },
        { angle: aB, dx, dy, trail: trail && { from: trail.a[1], to: trail.to[1], k: trail.k }, flash },
      ]);
    }
    if (role === 2) { // 翠羽游侠：满弓拉到最大 → 松弦七连射
      const Aw = -0.34, As = 0.16;
      let a, dx, draw, flash = 0;
      if (ph === 'windup') { a = Aw * w; dx = -6 * w; draw = 1.12 * w; }
      else if (ph === 'active') {
        a = Aw + (As - Aw) * ea; dx = -6 + 12 * ea;
        draw = 1.12 * Math.max(0, 1 - k / 0.3); flash = 0.3 * (1 - k);
      } else { a = As * (1 - er); dx = 6 * (1 - er); draw = 0; }
      return mk([{ angle: a, dx, dy: 0, flash }], { draw });
    }
    if (role === 3) { // 星辉法师：法杖高举聚星 → 前执导引星陨
      const Aw = -1.55, As = 1.85;
      let a, dx = 0, dy = 0, orb = 0.3, trail = null, flash = 0;
      if (ph === 'windup') { a = Aw * w; dx = -3 * w; dy = -3 * w; orb = 0.35 + 0.65 * w; }
      else if (ph === 'active') {
        a = Aw + (As - Aw) * ea; dx = -3 + 8 * ea; dy = -3 + 3 * ea;
        orb = 0.95 + 0.3 * Math.sin(Math.PI * k); flash = 0.45 * Math.sin(Math.PI * k);
        trail = { from: Aw, to: a, k: 1 - k * 0.7 };
      } else { a = As * (1 - er); dx = 5 * (1 - er); orb = 0.5 * (1 - er); }
      return mk([{ angle: a, dx, dy, trail, flash }], { orb });
    }
    if (role === 4) { // 雷铸战将：双锤高举过头 → 同时砸落引雷
      const AwL = 1.45, AsL = 2.65, AwR = -1.4, AsR = -2.75;
      let aL, aR, dx, dy, trail = null, flash = 0;
      if (ph === 'windup') { aL = AwL * w; aR = AwR * w; dx = -2 * w; dy = -4 * w; }
      else if (ph === 'active') {
        aL = AwL + (AsL - AwL) * ea; aR = AwR + (AsR - AwR) * ea;
        dx = 5 * ea; dy = 3 * ea; flash = 0.5 * Math.sin(Math.PI * k);
        trail = { k: 1 - k * 0.75, a: [AwL, AwR], to: [aL, aR] };
      } else { aL = AsL * (1 - er); aR = AsR * (1 - er); dx = 5 * (1 - er); dy = 1 * (1 - er); }
      return mk([
        { angle: aL, dx, dy, trail: trail && { from: trail.a[0], to: trail.to[0], k: trail.k }, flash },
        { angle: aR, dx, dy, trail: trail && { from: trail.a[1], to: trail.to[1], k: trail.k }, flash },
      ]);
    }
    // 苍空枪骑：长枪后压 → 贯穿长刺
    const Aw = -0.46, As = 0.72, back = 12, push = 36;
    let a, dx, dy, thrust = 0, trail = null, flash = 0;
    if (ph === 'windup') { a = Aw * w; dx = -back * w; dy = 2 * w; }
    else if (ph === 'active') {
      a = Aw + (As - Aw) * eo(k); dx = -back + (back + push) * ea; dy = 2 - 2 * ea;
      thrust = 1 - k * 0.45; flash = 0.4 * Math.sin(Math.PI * k);
      trail = { from: Aw, to: a, k: (1 - k) * 0.7 };
    } else { a = As * (1 - er); dx = push * (1 - er); dy = 0; }
    return mk([{ angle: a, dx, dy, trail, flash }], { thrust });
  }

  // 翻滚闪避：身体整体翻转时武器各自做出收拢 / 张开 / 平举姿态，避免像一张平面图在转。
  if (atk && atk.dodge) {
    const k = clamp01(atk.k || 0), e = Math.sin(Math.PI * k), w = ss(k);
    if (role === 0) return mk([{angle: 0.9 * w + 0.18 * e, dx: -4 * e, dy: 2 * e, flash: 0.12 * e}]);
    if (role === 1) return mk([
      {angle: 0.92 * w, dx: -2 * e, dy: 1 * e, trail: {from: 0.15, to: 0.92 * w + 0.28, k: e}, flash: 0.18 * e},
      {angle: -0.92 * w, dx: -2 * e, dy: 1 * e, trail: {from: -0.15, to: -0.92 * w - 0.28, k: e}, flash: 0.18 * e},
    ]);
    if (role === 2) return mk([{angle: -0.52 * w, dx: -3 * e, flash: 0.08 * e}], {draw: 0});
    if (role === 3) return mk([{angle: -0.62 * w, dx: 2 * e, dy: -2 * e, flash: 0.2 * e}], {orb: 0.52 + 0.48 * e});
    if (role === 4) return mk([
      {angle: 0.74 * w, dx: -2 * e, dy: -1 * e, flash: 0.18 * e},
      {angle: -0.74 * w, dx: -2 * e, dy: -1 * e, flash: 0.18 * e},
    ]);
    return mk([{angle: 1.02 * w, dx: 5 * e, dy: 1 * e, flash: 0.18 * e}], {thrust: 0.68 * e});
  }

  // 按住 J 的蓄力架势：每个职业把武器提到对应起手位，蓄满时轻轻抖动。
  if (atk && atk.charge) {
    const r = clamp01(atk.ratio || 0), e = ss(r);
    const jit = r >= 1 ? Math.sin(now / 24) * 0.035 : 0;
    if (role === 0) return mk([{angle: 1.95 * e + jit, dx: -2 * e, dy: -1.5 * e}], {flash: 0.08 * e});
    if (role === 1) return mk([
      {angle: 0.55 * e + jit, dx: -3 * e, dy: -1 * e},
      {angle: -0.75 * e - jit, dx: -3 * e, dy: -1 * e},
    ], {flash: 0.06 * e});
    if (role === 2) return mk([{angle: -0.26 * e, dx: -3 * e}], {draw: 0.9 * e});
    if (role === 3) return mk([{angle: -0.75 * e + jit * 0.4, dx: -2 * e, dy: -2 * e}], {orb: 0.35 + 0.55 * e});
    if (role === 4) return mk([
      {angle: 0.85 * e + jit, dx: -1 * e, dy: -2 * e},
      {angle: -0.78 * e - jit, dx: -1 * e, dy: -2 * e},
    ], {flash: 0.06 * e});
    return mk([{angle: -0.22 * e + jit * 0.3, dx: -8 * e, dy: 1 * e}], {flash: 0.05 * e});
  }

  const heavy = !!(atk && atk.heavy);
  const ph = atk && atk.phase || 'windup';
  const k = clamp01(atk && atk.k || 0);
  const w = ss(k), ea = eo(k), er = ss(k);

  if (role === 0) { // 赤刃骑士 · 巨剑过顶劈砍
    const Aw = heavy ? 2.55 : 1.95, As = heavy ? 5.65 : 5.05;
    let a, dx = 0, dy = 0, trail = null, flash = 0;
    if (ph === 'windup') { a = Aw * w; dx = -2 * w; dy = -1.5 * w; }
    else if (ph === 'active') {
      a = Aw + (As - Aw) * ea; dx = 6 * ea; dy = 2 * ea; flash = 0.45 * Math.sin(Math.PI * k);
      trail = {from: Aw, to: a, k: 1 - k * 0.78};
    } else { a = As + (Math.PI * 2 - As) * er; dx = 6 * (1 - er); dy = 2 * (1 - er); }
    return mk([{angle: a, dx, dy, trail, flash}]);
  }

  if (role === 1) { // 紫影刺客 · 双刃交叉斩
    const AwA = heavy ? 0.58 : 0.42, AsA = heavy ? 2.95 : 2.4;
    const AwB = heavy ? -1.38 : -1.0, AsB = heavy ? 1.78 : 1.35;
    let aA, aB, dx, dy, trail = null, flash = 0;
    if (ph === 'windup') {
      aA = AwA * w; aB = AwB * w; dx = -4 * w; dy = -1 * w;
    } else if (ph === 'active') {
      aA = AwA + (AsA - AwA) * ea; aB = AwB + (AsB - AwB) * ea;
      dx = 11 * ea; dy = 2 * ea; flash = 0.4 * Math.sin(Math.PI * k);
      trail = {k: 1 - k * 0.8, a: [AwA, AwB], to: [aA, aB]};
    } else {
      aA = AsA * (1 - er); aB = AsB * (1 - er); dx = 11 * (1 - er); dy = 2 * (1 - er);
    }
    return mk([
      {angle: aA, dx, dy, trail: trail && {from: trail.a[0], to: trail.to[0], k: trail.k}, flash},
      {angle: aB, dx, dy, trail: trail && {from: trail.a[1], to: trail.to[1], k: trail.k}, flash},
    ]);
  }

  if (role === 2) { // 翠羽游侠 · 拉弓搭箭 → 松弦
    const Aw = heavy ? -0.3 : -0.24, As = heavy ? 0.16 : 0.12;
    let a, dx, draw, flash = 0;
    const maxDraw = heavy ? 1.05 : 0.82;
    if (ph === 'windup') { a = Aw * w; dx = -4 * w; draw = maxDraw * w; }
    else if (ph === 'active') {
      a = Aw + (As - Aw) * ea; dx = -4 + 8 * ea;
      draw = maxDraw * Math.max(0, 1 - k / 0.22);  // 松弦回弹
      flash = 0.25 * (1 - k);
    } else { a = As * (1 - er); dx = 4 * (1 - er); draw = 0; }
    return mk([{angle: a, dx, dy: 0, flash}], {draw});
  }

  if (role === 3) { // 星辉法师 · 法杖后引 → 前挥星爆
    const Aw = heavy ? -1.05 : -0.75, As = heavy ? 1.65 : 1.15;
    let a, dx = 0, dy = 0, orb = 0.25, trail = null, flash = 0;
    if (ph === 'windup') { a = Aw * w; dx = -2 * w; dy = -2 * w; orb = 0.25 + 0.55 * w; }
    else if (ph === 'active') {
      a = Aw + (As - Aw) * ea; dx = -2 + 8 * ea; dy = -2 + 2 * ea;
      orb = 0.9 + 0.25 * Math.sin(Math.PI * k); flash = 0.4 * Math.sin(Math.PI * k);
      trail = {from: Aw, to: a, k: 1 - k * 0.75};
    } else { a = As * (1 - er); dx = 6 * (1 - er); orb = 0.55 * (1 - er); }
    return mk([{angle: a, dx, dy, trail, flash}], {orb});
  }

  if (role === 4) { // 雷铸战将 · 双锤举起 → 砸落
    const AwL = heavy ? 1.0 : 0.6, AsL = heavy ? 3.1 : 2.35;
    const AwR = heavy ? -0.95 : -0.55, AsR = heavy ? 1.55 : 1.15;
    const jit = heavy ? Math.sin(now / 22) * 0.025 * k : 0;
    let aL, aR, dx, dy, trail = null, flash = 0;
    if (ph === 'windup') {
      aL = AwL * w + jit; aR = AwR * w - jit; dx = -1 * w; dy = -2 * w;
    } else if (ph === 'active') {
      aL = AwL + (AsL - AwL) * ea; aR = AwR + (AsR - AwR) * ea;
      dx = 5 * ea; dy = 2 * ea; flash = 0.45 * Math.sin(Math.PI * k);
      trail = {k: 1 - k * 0.8, a: [AwL, AwR], to: [aL, aR]};
    } else {
      aL = AsL * (1 - er); aR = AsR * (1 - er); dx = 5 * (1 - er); dy = 1 * (1 - er);
    }
    return mk([
      {angle: aL, dx, dy, trail: trail && {from: trail.a[0], to: trail.to[0], k: trail.k}, flash},
      {angle: aR, dx, dy, trail: trail && {from: trail.a[1], to: trail.to[1], k: trail.k}, flash},
    ]);
  }

  // 苍空枪骑 · 后撤压枪 → 破空突刺
  const Aw = heavy ? -0.42 : -0.28, As = heavy ? 0.58 : 0.46;
  const back = heavy ? 10 : 6, push = heavy ? 24 : 15;
  let a, dx, dy, thrust = 0, trail = null, flash = 0;
  if (ph === 'windup') { a = Aw * w; dx = -back * w; dy = 2 * w; }
  else if (ph === 'active') {
    a = Aw + (As - Aw) * eo(k); dx = -back + (back + push) * ea; dy = 2 - 2 * ea;
    thrust = 1 - k * 0.65; flash = 0.35 * Math.sin(Math.PI * k);
    trail = {from: Aw, to: a, k: (1 - k) * 0.75};
  } else { a = As * (1 - er); dx = push * (1 - er); dy = 0; }
  return mk([{angle: a, dx, dy, trail, flash}], {thrust});
}

// 4 芒星：法师杖头法球用
function star4(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + i * Math.PI / 4, rr = i % 2 ? r * 0.34 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

function drawTrail(ctx, w, h, role, part) {
  const tr = part.trail;
  if (!tr || tr.k <= 0.02) return;
  const a0 = part.base + tr.from, a1 = part.base + tr.to;
  if (Math.abs(a1 - a0) < 0.12) return;
  const x = part.pivot[0] - w / 2, y = part.pivot[1] - h;
  const pal = PAL[role] || PAL[0];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const ccw = a1 < a0;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x, y, part.r - i * 3.5, a0, a1, ccw);
    ctx.strokeStyle = rgba(i === 1 ? pal.bright : pal.main, Math.min(1, tr.k * (0.52 + i * 0.05)));
    ctx.lineWidth = 6.2 - i * 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBowExtras(ctx, pos) {
  const draw = pos.draw || 0;
  const nockX = 64 - 13 * draw, y = 33;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (draw > 0.02) {
    ctx.strokeStyle = 'rgba(230,238,224,.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, 2); ctx.lineTo(nockX, y); ctx.lineTo(64, 66);
    ctx.stroke();
    // 箭杆 + 箭头 + 尾羽（只在搭箭时显示，松手即消失，由服务端箭矢接棒）
    ctx.strokeStyle = '#31452f';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(nockX, y); ctx.lineTo(86, y); ctx.stroke();
    ctx.fillStyle = '#5fe06a';
    ctx.beginPath(); ctx.moveTo(91, y); ctx.lineTo(83, y - 4); ctx.lineTo(83, y + 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d5ffd0';
    ctx.fillRect(84, y - 1, 4, 2);
    ctx.fillStyle = '#5fe06a';
    ctx.fillRect(nockX + 1, y - 4, 2, 3); ctx.fillRect(nockX + 1, y + 1, 2, 3);
    ctx.fillRect(nockX + 4, y - 3, 2, 2); ctx.fillRect(nockX + 4, y + 1, 2, 2);
  } else {
    ctx.strokeStyle = 'rgba(230,238,224,.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(64, 2); ctx.lineTo(64, 66); ctx.stroke();
  }
  ctx.restore();
}

function drawMageOrb(ctx, x, y, radius, alpha, now, role) {
  if (alpha <= 0.02) return;
  const pal = PAL[role] || PAL[2];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, rgba(pal.bright, alpha));
  g.addColorStop(0.32, rgba(pal.main, alpha * 0.65));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgba(pal.bright, Math.min(1, alpha * 1.25));
  star4(ctx, x, y, radius * 0.52, now / 260);
  ctx.fill();
  ctx.restore();
}

// 在“已按面朝方向缩放”的 ctx 里调用；局部坐标原点在角色脚底，和原精灵绘制完全一致。
export function drawWeaponRig(ctx, role, atk, now) {
  role = role | 0;
  const rig = RIGS[role];
  if (!rig || !atk) return;
  const pose = weaponPose(role, atk, now);
  const w = rig.w, h = rig.h;
  const parts = pose.parts;

  // 先画挥砍残影弧，再画武器本体压在上面
  for (const p of parts) drawTrail(ctx, w, h, role, p);

  // 枪骑突刺的速度线
  if (rig.thrust && pose.thrust > 0.04) {
    const p0 = parts[0];
    const cx = p0.pivot[0] - w / 2 + (p0.dx || 0) + 8;
    const cy = p0.pivot[1] - h + 4;
    const pal = PAL[role] || PAL[0];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yy = cy - 8 + i * 7;
      ctx.strokeStyle = rgba(i === 1 ? pal.bright : pal.main, Math.min(1, pose.thrust * 0.8));
      ctx.lineWidth = i === 1 ? 2.2 : 1.6;
      ctx.beginPath(); ctx.moveTo(cx, yy); ctx.lineTo(cx + 34 + i * 8, yy); ctx.stroke();
    }
    ctx.restore();
  }

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const img = PARTS[p.img];
    if (!(img && img.complete && img.naturalWidth)) continue;
    const plx = p.pivot[0] - w / 2, ply = p.pivot[1] - h;
    ctx.save();
    ctx.translate(plx + (p.dx || 0), ply + (p.dy || 0));
    ctx.rotate(p.angle || 0);
    ctx.translate(-plx, -ply);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -w / 2, -h);
    if (p.flash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = p.flash * 0.55;
      ctx.drawImage(img, -w / 2, -h);
      ctx.restore();
    }
    if (rig.bow) {
      ctx.save();
      ctx.translate(-w / 2, -h);   // 回到精灵像素坐标系（与弓图层同一锚点）
      drawBowExtras(ctx, pose);
      ctx.restore();
    }
    ctx.restore();
  }

  // 法师杖头星辉：按杖头局部坐标 (51,7) 变换到当前屏幕局部坐标
  if (rig.staff && pose.orb > 0.02) {
    const p = parts[0];
    const vx = 51 - p.pivot[0], vy = 7 - p.pivot[1];
    const c = Math.cos(p.angle || 0), s = Math.sin(p.angle || 0);
    const x = p.pivot[0] - w / 2 + (p.dx || 0) + vx * c - vy * s;
    const y = p.pivot[1] - h + (p.dy || 0) + vx * s + vy * c;
    drawMageOrb(ctx, x, y, 11 + pose.orb * 10, Math.min(1, pose.orb), now, role);
  }
}