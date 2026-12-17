// 扩展机制的画面注册表。每个绘制函数只读取该机制的快照。
// 武器统一朝 +X 方向建模：手柄在 -0.5*size，尖端在 +0.7*size。
// 手持、掉落、飞行三处共用同一份形状，避免三套画法对不上。

function shade(hex, alpha) {
  // 把 #rrggbb 转成 rgba，用来画握把、弦和阴影，不再显式维护第二份颜色。
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function weaponArt(ctx, art, tint, size) {
  const s = size, t = tint || '#e8f2ff';
  ctx.save();
  ctx.strokeStyle = t;
  ctx.fillStyle = t;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const line = (x1, y1, x2, y2, w, color) => {
    ctx.beginPath(); ctx.lineWidth = w; ctx.strokeStyle = color || t;
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  if (art === 'sword') {
    line(-s * .55, 0, -s * .22, 0, s * .16, '#7a5b34');        // 握把
    ctx.fillStyle = '#b8863f';
    ctx.fillRect(-s * .24, -s * .3, s * .06, s * .6);           // 护手
    ctx.fillStyle = t;
    ctx.beginPath();                                            // 剑身
    ctx.moveTo(-s * .18, -s * .1);
    ctx.lineTo(s * .5, -s * .07);
    ctx.lineTo(s * .78, 0);
    ctx.lineTo(s * .5, s * .07);
    ctx.lineTo(-s * .18, s * .1);
    ctx.closePath(); ctx.fill();
    line(-s * .1, 0, s * .62, 0, Math.max(1, s * .04), '#ffffff');
  } else if (art === 'dagger') {
    line(-s * .5, 0, -s * .2, 0, s * .14, '#6b4d2e');          // 短柄
    ctx.fillStyle = '#c9a15a';
    ctx.fillRect(-s * .22, -s * .16, s * .05, s * .32);
    ctx.fillStyle = t;
    ctx.beginPath();
    ctx.moveTo(-s * .16, -s * .12);
    ctx.lineTo(s * .42, -s * .04);
    ctx.lineTo(s * .62, 0);
    ctx.lineTo(s * .42, s * .04);
    ctx.lineTo(-s * .16, s * .12);
    ctx.closePath(); ctx.fill();
    line(-s * .2, s * .16, s * .05, s * .3, Math.max(1, s * .06), shade(t, .8));
  } else if (art === 'staff') {
    ctx.strokeStyle = t; ctx.lineWidth = s * .16;
    ctx.beginPath(); ctx.moveTo(-s * .6, s * .05); ctx.lineTo(s * .65, -s * .05); ctx.stroke();
    ctx.strokeStyle = '#6b5334'; ctx.lineWidth = s * .2;       // 缠绳握把
    ctx.beginPath(); ctx.moveTo(-s * .52, s * .04); ctx.lineTo(-s * .3, s * .02); ctx.stroke();
    ctx.strokeStyle = shade(t, .55); ctx.lineWidth = s * .07;
    ctx.beginPath(); ctx.moveTo(-s * .6, -s * .02); ctx.lineTo(s * .62, -s * .12); ctx.stroke();
  } else if (art === 'spear') {
    line(-s * .62, s * .04, s * .34, -s * .01, s * .08, '#8a6a3f');   // 枪杆
    line(-s * .5, s * .03, -s * .42, s * .03, s * .14, '#b8863f');
    ctx.fillStyle = t;
    ctx.beginPath();                                                  // 枪头
    ctx.moveTo(s * .3, -s * .14);
    ctx.quadraticCurveTo(s * .6, -s * .06, s * .82, 0);
    ctx.quadraticCurveTo(s * .6, s * .06, s * .3, s * .14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff5c5c';                                        // 红缨
    ctx.beginPath();
    ctx.moveTo(s * .28, -s * .04); ctx.lineTo(s * .08, s * .16);
    ctx.lineTo(s * .12, -s * .02); ctx.lineTo(s * .04, s * .1);
    ctx.closePath(); ctx.fill();
  } else if (art === 'hammer') {
    line(-s * .55, s * .05, s * .2, -s * .04, s * .12, '#7a5b34');    // 锤柄
    ctx.fillStyle = t;                                                // 锤头
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(s * .12, -s * .4, s * .46, s * .66, s * .1)
                  : ctx.rect(s * .12, -s * .4, s * .46, s * .66);
    ctx.fill();
    ctx.fillStyle = shade(t, .5);
    ctx.fillRect(s * .16, -s * .3, s * .12, s * .46);                  // 锤头高光
    ctx.strokeStyle = '#3a475c'; ctx.lineWidth = Math.max(1, s * .06);
    ctx.beginPath(); ctx.moveTo(s * .12, -s * .12); ctx.lineTo(s * .58, -s * .12); ctx.stroke();
  } else if (art === 'axe') {
    line(-s * .58, s * .06, s * .28, -s * .06, s * .1, '#7a5b34');     // 斧柄
    ctx.fillStyle = t;
    ctx.beginPath();                                                  // 斧刃
    ctx.moveTo(s * .18, -s * .06);
    ctx.quadraticCurveTo(s * .55, -s * .5, s * .8, -s * .18);
    ctx.quadraticCurveTo(s * .62, 0, s * .8, s * .2);
    ctx.quadraticCurveTo(s * .5, s * .42, s * .18, s * .06);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(t, .45); ctx.lineWidth = Math.max(1, s * .05);
    ctx.beginPath(); ctx.moveTo(s * .3, -s * .16); ctx.quadraticCurveTo(s * .6, -s * .2, s * .7, -s * .16); ctx.stroke();
  } else if (art === 'dart') {
    ctx.fillStyle = t;
    ctx.beginPath();                                                  // 飞镖主体
    ctx.moveTo(s * .7, 0); ctx.lineTo(s * .05, -s * .26); ctx.lineTo(-s * .12, 0);
    ctx.lineTo(s * .05, s * .26); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(t, .55);
    ctx.beginPath(); ctx.moveTo(-s * .1, 0); ctx.lineTo(-s * .42, -s * .2); ctx.lineTo(-s * .3, 0);
    ctx.lineTo(-s * .42, s * .2); ctx.closePath(); ctx.fill();        // 尾羽
    line(s * .02, 0, s * .5, 0, Math.max(1, s * .05), '#ffffff');
  } else if (art === 'shuriken') {
    ctx.fillStyle = t;
    ctx.beginPath();                                                  // 四角手里剑
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = i % 2 ? s * .22 : s * .66;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#101a2a';                                        // 中心孔
    ctx.beginPath(); ctx.arc(0, 0, s * .14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shade(t, .7); ctx.lineWidth = Math.max(1, s * .06);
    ctx.beginPath(); ctx.arc(0, 0, s * .3, 0, Math.PI * 2); ctx.stroke();
  } else if (art === 'crossbow') {
    line(-s * .55, s * .02, s * .45, s * .02, s * .1, '#7a5b34');      // 弩身
    ctx.strokeStyle = t; ctx.lineWidth = Math.max(1.4, s * .1);       // 弩臂
    ctx.beginPath(); ctx.moveTo(s * .3, -s * .42); ctx.quadraticCurveTo(s * .5, 0, s * .3, s * .42); ctx.stroke();
    ctx.strokeStyle = shade(t, .85); ctx.lineWidth = Math.max(1, s * .05);
    ctx.beginPath(); ctx.moveTo(s * .3, -s * .42); ctx.lineTo(-s * .1, 0); ctx.lineTo(s * .3, s * .42); ctx.stroke();
    ctx.fillStyle = t;                                                 // 弩箭
    ctx.beginPath(); ctx.moveTo(s * .8, 0); ctx.lineTo(s * .6, -s * .07); ctx.lineTo(s * .6, s * .07); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(t, .5); ctx.fillRect(-s * .1, -s * .08, s * .12, s * .16);
  } else if (art === 'bow') {
    ctx.strokeStyle = t; ctx.lineWidth = Math.max(1.6, s * .11);       // 弓身
    ctx.beginPath(); ctx.moveTo(s * .05, -s * .62);
    ctx.quadraticCurveTo(s * .62, 0, s * .05, s * .62); ctx.stroke();
    ctx.strokeStyle = '#e9f4ff'; ctx.lineWidth = Math.max(1, s * .04); // 弓弦
    ctx.beginPath(); ctx.moveTo(s * .05, -s * .6); ctx.lineTo(s * .05, s * .6); ctx.stroke();
    ctx.strokeStyle = '#ffd275'; ctx.lineWidth = Math.max(1, s * .05); // 搭箭
    ctx.beginPath(); ctx.moveTo(-s * .05, 0); ctx.lineTo(s * .55, 0); ctx.stroke();
    ctx.fillStyle = '#ffd275';
    ctx.beginPath(); ctx.moveTo(s * .62, 0); ctx.lineTo(s * .5, -s * .06); ctx.lineTo(s * .5, s * .06); ctx.closePath(); ctx.fill();
  } else if (art === 'sling') {
    ctx.strokeStyle = t; ctx.lineWidth = Math.max(1.2, s * .06);
    ctx.beginPath(); ctx.moveTo(-s * .55, -s * .4);                     // 两根皮筋
    ctx.quadraticCurveTo(s * .1, s * .2, s * .2, s * .12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * .55, s * .4);
    ctx.quadraticCurveTo(s * .1, -s * .2, s * .2, -s * .12); ctx.stroke();
    ctx.fillStyle = '#7a5b34';                                          // 皮兜
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(s * .16, -s * .2, s * .3, s * .4, s * .08)
                                   : ctx.rect(s * .16, -s * .2, s * .3, s * .4);
    ctx.fill();
    ctx.fillStyle = t;                                                  // 石弹
    ctx.beginPath(); ctx.arc(s * .05, 0, s * .16, 0, Math.PI * 2); ctx.fill();
  } else if (art === 'javelin') {
    line(-s * .6, s * .05, s * .4, -s * .02, s * .07, '#8a6a3f');       // 标枪杆
    ctx.fillStyle = t;                                                  // 枪尖
    ctx.beginPath(); ctx.moveTo(s * .4, -s * .1); ctx.lineTo(s * .82, 0);
    ctx.lineTo(s * .4, s * .1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff5c5c';                                          // 尾羽
    ctx.beginPath(); ctx.moveTo(-s * .6, s * .05); ctx.lineTo(-s * .78, s * .22);
    ctx.lineTo(-s * .5, s * .1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(t, .6); ctx.lineWidth = Math.max(1, s * .05);
    ctx.beginPath(); ctx.moveTo(-s * .2, s * .02); ctx.lineTo(-s * .14, s * .02); ctx.stroke();
  } else if (art === 'arrow') {
    // 弩/弓发射的是箭，不是把弩本身扔出去。
    line(-s * .55, 0, s * .55, 0, Math.max(1, s * .055), '#d9e6f2');
    ctx.fillStyle = t;
    ctx.beginPath(); ctx.moveTo(s * .68, 0); ctx.lineTo(s * .46, -s * .11);
    ctx.lineTo(s * .46, s * .11); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(t, .85);
    ctx.beginPath(); ctx.moveTo(-s * .5, 0); ctx.lineTo(-s * .72, -s * .13);
    ctx.lineTo(-s * .56, 0); ctx.lineTo(-s * .72, s * .13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(t, .7); ctx.lineWidth = Math.max(1, s * .04);
    ctx.beginPath(); ctx.moveTo(-s * .42, -s * .06); ctx.lineTo(-s * .55, -s * .14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * .42, s * .06); ctx.lineTo(-s * .55, s * .14); ctx.stroke();
  } else if (art === 'stone') {
    ctx.fillStyle = t;
    ctx.beginPath(); ctx.arc(0, 0, s * .34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = shade('#ffffff', .35);
    ctx.beginPath(); ctx.arc(-s * .1, -s * .1, s * .1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = shade(t, .65); ctx.lineWidth = Math.max(1, s * .04);
    ctx.beginPath(); ctx.arc(0, 0, s * .34, 0, Math.PI * 2); ctx.stroke();
  } else {                                                              // 未知 art 兜底：短棒
    line(-s * .5, 0, s * .5, 0, s * .14);
  }
  ctx.restore();
}

// 武器矢量图缓存成小位图：30 人同场时每帧只 drawImage，不再重复跑几十条路径。
const spriteCache = new Map();
function weaponSprite(art, tint, size) {
  const key = (art || '') + '|' + (tint || '');
  let img = spriteCache.get(key);
  if (!img) {
    img = document.createElement('canvas');
    img.width = 128; img.height = 128;
    const c = img.getContext('2d');
    c.translate(64, 64); c.scale(4, 4);
    weaponArt(c, art || 'dart', tint || '#fff5cf', 16);
    spriteCache.set(key, img);
  }
  return { img, k: size / 16 };
}
function drawWeaponSprite(ctx, art, tint, size) {
  const { img, k } = weaponSprite(art, tint, size);
  ctx.drawImage(img, -64 * k, -64 * k, 128 * k, 128 * k);
}

function drawHealKit(ctx, x, y, pulse) {
  // 回血包：绿色光柱 + 白绿色医疗箱 + 红十字，和武器一眼分得开。
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#8fe3c0'; ctx.fillStyle = '#8fe3c0';
  ctx.globalAlpha = .16 + pulse * .12;
  ctx.fillRect(-10, -46, 20, 46);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#e9fff6';
  ctx.strokeStyle = '#4fd3a0';
  ctx.lineWidth = 1.6;
  if (ctx.roundRect) {
    ctx.beginPath(); ctx.roundRect(-11, -9, 22, 17, 4); ctx.fill(); ctx.stroke();
  } else { ctx.fillRect(-11, -9, 22, 17); ctx.strokeRect(-11, -9, 22, 17); }
  ctx.fillStyle = '#ff6b6b';
  ctx.fillRect(-2, -6, 4, 11);
  ctx.fillRect(-5.5, -2.5, 11, 4);
  ctx.globalAlpha = .45;
  ctx.strokeStyle = '#8fe3c0'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 17 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawLoot(ctx, snapshot, glow, low) {
  const next = Number(snapshot?.next ?? 0);
  // 补给倒计时圈：每 10 秒一把，地面先亮起一个倒计时圆环再落武器。
  for (const item of snapshot?.items || []) {
    const isHeal = item.type === 'heal';
    const tint = isHeal ? '#8fe3c0' : (item.tint || '#ffcf77');
    const pulse = .5 + .5 * Math.sin(performance.now() / 220 + item.x * .01);
    ctx.save();
    ctx.strokeStyle = shade(tint, .55);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(item.x, item.y + 6, 20 + pulse * 3, (20 + pulse * 3) * .38, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = shade(tint, .32);
    ctx.beginPath(); ctx.ellipse(item.x, item.y + 6, 28, 28 * .38, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    glow(item.x, item.y - 2, isHeal ? 16 : 19, tint, .75);
    const bob = Math.sin(performance.now() / 260 + item.y) * 3;
    if (isHeal) {
      drawHealKit(ctx, item.x, item.y - 12 + bob, pulse);
    } else {
      // 掉落物上下浮动 + 缓慢旋转；最后 2 秒闪烁提示「要消失了」。
      const expiring = Number(item.remain) <= 2;
      if (expiring) ctx.globalAlpha = .48 + .38 * (0.5 + 0.5 * Math.sin(performance.now() / 80));
      ctx.translate(item.x, item.y - 10 + bob);
      ctx.rotate(-.5 + Math.sin(performance.now() / 700 + item.x) * .15);
      drawWeaponSprite(ctx, item.art || 'dart', tint, 8);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // 名称与被动：低特效/流畅模式下不画字，减少每帧文字排版。
    if (low) continue;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.font = '700 11px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#0b1220cc';
    const remain = Number(item.remain);
    const countdown = !isHeal && remain <= 3 ? (' · ' + Math.max(1, Math.ceil(remain)) + 's') : '';
    const label = isHeal ? ('回血 +' + (item.amount || 25))
      : ((item.name || '') + '·' + (item.passive || '') + countdown);
    const wide = ctx.measureText(label).width + 8;
    ctx.fillRect(item.x - wide / 2, item.y + 12, wide, 15);
    ctx.fillStyle = tint;
    ctx.fillText(label, item.x, item.y + 26);
    ctx.restore();
  }
  if (next >= 0 && snapshot?.items?.length !== undefined) {
    // 下一次补给秒数画在场地右上角，让「每 10 秒掉一把」有明确节奏感。
    ctx.save();
    ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.font = '700 13px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#ffd275';
    ctx.fillText('下一次补给 ' + (next < 10 ? '0' : '') + next.toFixed(1) + 's', 1540, 62);
    ctx.restore();
  }
}

function drawWeapons(ctx, snapshot, glow, staticTables) {
  const skins = snapshot?.skins || staticTables?.weapons?.skins || {};
  // 锁定准星：远程发射瞬间锁定最近敌人，飞行期间画在目标脚下。
  for (const [x, y] of snapshot?.locks || []) {
    const spin = performance.now() / 500;
    ctx.save();
    ctx.translate(x, y + 4);
    ctx.strokeStyle = '#ff8c79'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = '#ffd275';
    ctx.beginPath(); ctx.arc(0, 0, 23, spin, spin + Math.PI * 1.4); ctx.stroke();
    ctx.setLineDash([]);
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 18);
      ctx.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); ctx.stroke();
    }
    ctx.fillStyle = '#ffb0a3';
    ctx.font = '700 10px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText('锁定', 0, -26);
    ctx.restore();
  }
  for (const [x, y, angle, weapon, pierce, slow, knock] of snapshot?.shots || []) {
    const skin = skins[weapon] || {}, tint = skin.tint || '#fff5cf';
    const shot = skin.shot || {};
    ctx.save();
    // 拖尾：越靠近发射点越淡，看得到子弹是「飞过去」而不是瞬移。
    ctx.globalAlpha = .35;
    ctx.strokeStyle = tint; ctx.lineWidth = pierce ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(angle) * (shot.art === 'arrow' ? 30 : 24),
               y - Math.sin(angle) * (shot.art === 'arrow' ? 30 : 24));
    ctx.lineTo(x, y); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    ctx.rotate(angle);
    glow(0, 0, shot.art === 'stone' ? 5 : 7, tint, .9);
    if (shot.spin) ctx.rotate(performance.now() / 55);
    drawWeaponSprite(ctx, shot.art || skin.art || 'dart', tint, shot.size || 5.5);
    ctx.restore();
    if (slow || knock) {
      // 穿透/减速/击退的子弹加一圈状态色，便于区分普通飞镖。
      ctx.save();
      ctx.strokeStyle = slow ? '#8fe3c0' : '#ff8c79';
      ctx.lineWidth = 1.4; ctx.globalAlpha = .8;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
}

// 能量核心：中央金色据点，站进去回能量；不造成伤害。
function drawCore(ctx, snapshot, glow, staticTables, low) {
  if (!snapshot?.active) return;
  const [x, y, radius] = [snapshot.x, snapshot.y, snapshot.radius || 92];
  const now = performance.now();
  ctx.save();
  ctx.translate(x, y);
  glow(0, 0, radius * 1.12, '#ffd275', .5);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, radius);
  g.addColorStop(0, 'rgba(255,245,190,.34)');
  g.addColorStop(.55, 'rgba(255,190,80,.16)');
  g.addColorStop(1, 'rgba(255,150,40,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * .46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd275';
  ctx.globalAlpha = .9;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 0, radius, radius * .46, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = .5;
  ctx.setLineDash([8, 8]);
  ctx.lineDashOffset = -now / 90;
  ctx.beginPath(); ctx.ellipse(0, 0, radius * .72, radius * .33, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // 八方向符文 + 上升光点
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + now / 1700;
    const px = Math.cos(a) * radius * .78, py = Math.sin(a) * radius * .36;
    ctx.globalAlpha = .55;
    ctx.fillStyle = i % 2 ? '#fff3c4' : '#ffd275';
    ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  if (!low) {
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 2 / 10 + now / 900;
      const rr = radius * (.2 + (i % 4) * .16);
      ctx.globalAlpha = .35;
      ctx.fillStyle = i % 2 ? '#fff3c4' : '#ffbe4d';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, -12 - (i % 5) * 9 + Math.sin(now / 220 + i) * 3, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = .9;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 13px "Microsoft YaHei",sans-serif';
  ctx.lineWidth = 3; ctx.strokeStyle = '#0b1220';
  ctx.strokeText('能量核心', 0, -radius * .58);
  ctx.fillStyle = '#ffe9a9'; ctx.fillText('能量核心', 0, -radius * .58);
  ctx.restore();
}

// crates 是历史 key（现在只掉武器），保留注册名以免旧快照报错。
const views = {loot: drawLoot, crates: drawLoot, weapons: drawWeapons, core: drawCore};

export function drawFeatures(ctx, snapshots, glow, staticTables, low) {
  for (const [key, view] of Object.entries(views)) {
    if (!snapshots?.[key]) continue;
    ctx.save();
    view(ctx, snapshots[key], glow, staticTables, low);
    ctx.restore();
  }
}

export { weaponArt, shade, weaponSprite, drawWeaponSprite };
