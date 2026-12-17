// 扩展机制的画面注册表。每个绘制函数只读取该机制的快照。
const seconds = () => performance.now() / 1000;

// g00 三档武器贴图：键与 rules/loot.py 写入快照的 kind 一致。
// 图片未加载完时退回矢量短线，保证任何时候都有东西可画。
const weaponTint = {sword: '#bfe6ff', spear: '#ffe08a', hammer: '#ffb08a'};
const weaponSprites = {};
for (const tier of ['sword', 'spear', 'hammer']) {
  const img = new Image();
  img.src = `/assets/g00-weapon-${tier}.png`;
  weaponSprites[tier] = img;
}

function drawCrates(ctx, items, glow) {
  const t = seconds();
  for (const {type, x, y, hp, life, kind} of items) {
    if (type === 'crate') {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#00000066';
      ctx.fillRect(-11, -9, 28, 28);
      ctx.fillStyle = '#7d481f';
      ctx.fillRect(-14, -14, 28, 28);
      ctx.fillStyle = '#b67436';
      ctx.fillRect(-12, -12, 24, 24);
      ctx.strokeStyle = '#553013';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.beginPath();
      ctx.moveTo(-12, -12); ctx.lineTo(12, 12);
      ctx.moveTo(12, -12); ctx.lineTo(-12, 12);
      ctx.stroke();
      ctx.fillStyle = '#e3aa63';
      ctx.fillRect(-14, -8, 28, 3);
      ctx.fillRect(-14, 5, 28, 3);
      ctx.fillStyle = '#ffd89a';
      for (const nx of [-11, 11]) for (const ny of [-11, 11]) {
        ctx.beginPath(); ctx.arc(nx, ny, 1.6, 0, Math.PI*2); ctx.fill();
      }
      if (hp === 1) {
        ctx.strokeStyle = '#3b1d0b'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6, -12); ctx.lineTo(-1, -4); ctx.lineTo(-5, 2);
        ctx.lineTo(3, 9); ctx.lineTo(0, 12);
        ctx.stroke();
      }
      ctx.restore();
    } else if (type === 'weapon') {
      // g00 武器分档：三档各自的贴图（assets/g00-weapon-*.png，来自教师素材包 v3，32×32 RGBA 透明 PNG）
      const tier = kind || 'sword';
      const tint = weaponTint[tier] || weaponTint.sword;
      const pulse = .5 + .5 * Math.sin(t * 4);
      const blink = life !== undefined && life < .25 && Math.sin(t * 14) < 0 ? .35 : 1;
      ctx.save();
      ctx.globalAlpha = blink;
      glow(x, y, 15 + pulse * 3, tint, .35 + pulse * .2);
      // 深色底座 + 档位色圆环：把武器从火光地砖上"抠"出来
      ctx.fillStyle = '#0a111dc9';
      ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = tint; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI*2); ctx.stroke();
      // 拾取范围提示：半径与服务端 loot.py 的 38 一致，虚线就是"站进来才会捡"
      ctx.save();
      ctx.setLineDash([6, 6]); ctx.globalAlpha *= .32; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 38, 0, Math.PI*2); ctx.stroke();
      ctx.restore();
      const sprite = weaponSprites[tier];
      if (sprite && sprite.complete && sprite.naturalWidth) {
        const side = 30;
        ctx.imageSmoothingEnabled = false;   // 像素图放大不糊
        ctx.drawImage(sprite, Math.round(x - side/2), Math.round(y - side/2 - 3), side, side);
        ctx.imageSmoothingEnabled = true;
      } else {
        ctx.translate(x, y);
        ctx.strokeStyle = tint; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-9, 9); ctx.lineTo(10, -10); ctx.stroke();
        ctx.lineCap = 'butt';
      }
      ctx.restore();
    }
  }
}

function drawSupply(ctx, items) {
  const t = seconds();
  for (const {x, y} of items) {
    const bob = Math.sin(t*3 + x) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.globalAlpha = .22 + .12 * Math.sin(t*4);
    ctx.fillStyle = '#3ddc84';
    ctx.beginPath(); ctx.ellipse(0, 6, 19, 8, 0, 0, Math.PI*2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0c5b38';
    ctx.fillRect(-11, -11, 22, 22);
    ctx.fillStyle = '#3ddc84';
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeStyle = '#d8fff0'; ctx.lineWidth = 1.5;
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.shadowColor = '#7dffc0'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#f2fff8';
    ctx.fillRect(-2, -6, 4, 12); ctx.fillRect(-6, -2, 12, 4);
    ctx.restore();
  }
}

function drawBoost(ctx, items) {
  const t = seconds();
  for (const {x, y, r = 42, life = 1} of items) {
    const alpha = life < .25 ? .35 + .4 * (.5 + .5*Math.sin(t*10)) : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#1c6a7a55';
    ctx.beginPath(); ctx.ellipse(0, 4, r, r*.45, 0, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#78e8f1'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t*18;
    ctx.beginPath(); ctx.ellipse(0, 4, r, r*.45, 0, 0, Math.PI*2); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      const phase = (t*.65 + i/3) % 1, px = -r*.7 + phase*r*1.4;
      ctx.globalAlpha = alpha * Math.sin(phase*Math.PI) * .9;
      ctx.strokeStyle = '#d6ffff'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px-7, -6); ctx.lineTo(px+1, 0); ctx.lineTo(px-7, 6);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// M28 争夺空投：预告 → 落地争夺 → 唯一归属。
// 三类空投用不同主色区分：补给金、军械蓝、战术青。位置、剩余秒数、类型
// 与得主全部来自服务端快照，前端不另起本地时钟。
const airdropTint = {supply: '#ffd54a', arsenal: '#a8d8ff', surge: '#6ff0e0'};

// 落点上方的类型标签：给一个深色底衬，浅色地图上也读得清。
function drawAirdropLabel(ctx, text, tint, y) {
  if (!text) return;
  ctx.save();
  ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
  const width = ctx.measureText(text).width;
  ctx.globalAlpha = .72;
  ctx.fillStyle = '#0c131b';
  ctx.fillRect(-width / 2 - 7, y - 12, width + 14, 17);
  ctx.globalAlpha = 1;
  ctx.fillStyle = tint;
  ctx.fillText(text, 0, y);
  ctx.restore();
}

function drawAirdrop(ctx, items) {
  const t = seconds();
  for (const {x, y, r = 46, left = 0, total = 1, phase = 'warn',
              kind = 'supply', name = '空投', team} of items) {
    const tint = airdropTint[kind] || airdropTint.supply;
    ctx.save();
    ctx.translate(x, y);
    ctx.textAlign = 'center';
    if (phase === 'warn') {
      const progress = total > 0 ? Math.max(0, Math.min(1, 1 - left / total)) : 1;
      // 高空光柱：隔半张地图也能看见落点，不用贴到跟前才发现。
      const beam = ctx.createLinearGradient(0, -210, 0, 10);
      beam.addColorStop(0, 'rgba(255,255,255,0)');
      beam.addColorStop(1, tint);
      ctx.globalAlpha = .34 + .18 * Math.sin(t * 5);
      ctx.fillStyle = beam;
      ctx.fillRect(-5, -250, 10, 256);
      // 地面光晕：先把落点"点亮"，远看是一团光而不是一个小点。
      ctx.globalAlpha = .16 + .10 * Math.sin(t * 4);
      ctx.beginPath(); ctx.ellipse(0, 6, r * 1.35, r * 1.35 * .45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = .55 + .35 * Math.sin(t * 6);
      ctx.strokeStyle = tint;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath(); ctx.ellipse(0, 6, r, r * .45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // 外圈雷达：缓慢旋转的虚线，隔着半张地图也能看出"这里有东西"。
      ctx.globalAlpha = .38;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 11]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.ellipse(0, 6, r * 1.9, r * 1.9 * .45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = .75;
      ctx.beginPath();
      ctx.moveTo(-r, 6); ctx.lineTo(r, 6);
      ctx.moveTo(0, 6 - r * .45); ctx.lineTo(0, 6 + r * .45);
      ctx.stroke();
      // 箱体从上方落到落点，让"还有几秒"变成看得见的下降过程。
      const dropY = 6 - 150 * (1 - progress);
      ctx.globalAlpha = .95;
      ctx.fillStyle = '#7a4d1c';
      ctx.fillRect(-11, dropY - 24, 22, 22);
      ctx.fillStyle = '#c98a3c';
      ctx.fillRect(-9, dropY - 22, 18, 18);
      ctx.fillStyle = '#fff3c4';
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      ctx.fillText(Math.ceil(left) + 's', 0, -26);
    } else if (phase === 'open') {
      const pulse = .5 + .5 * Math.sin(t * 5);
      ctx.globalAlpha = .30 + .30 * pulse;
      ctx.fillStyle = tint;
      ctx.beginPath(); ctx.ellipse(0, 6, r, r * .45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      // 落地冲击波：争夺开始的头半秒扩散一圈，告诉玩家"就是现在"。
      const age = total - left;
      if (age >= 0 && age < .55) {
        const k = age / .55;
        ctx.globalAlpha = (1 - k) * .85;
        ctx.strokeStyle = tint;
        ctx.lineWidth = 1 + 3 * (1 - k);
        ctx.beginPath();
        ctx.ellipse(0, 6, r * (1 + k * 1.8), r * (1 + k * 1.8) * .45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 争夺期留一道淡光柱：落地后仍然一眼能找到，不用盯地面。
      const beam2 = ctx.createLinearGradient(0, -170, 0, 10);
      beam2.addColorStop(0, 'rgba(255,255,255,0)');
      beam2.addColorStop(1, tint);
      ctx.globalAlpha = .26 + .10 * Math.sin(t * 4);
      ctx.fillStyle = beam2;
      ctx.fillRect(-5, -200, 10, 206);
      ctx.globalAlpha = 1;
      // 外发光：先铺一圈粗的暗色描边，再叠亮线，远看是一团光而不是细线圈。
      ctx.globalAlpha = .22;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.ellipse(0, 6, r, r * .45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 6, r, r * .45, 0, 0, Math.PI * 2); ctx.stroke();
      // 内圈与争夺阈值同尺寸：站进来才知道自己够得着。
      ctx.globalAlpha = .5;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, 6, r, r * .45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#7a4d1c'; ctx.fillRect(-13, -20, 26, 26);
      ctx.fillStyle = '#c98a3c'; ctx.fillRect(-11, -18, 22, 22);
      // 箱面按类型画符号：十字=补给，斜刃=军械，箭头=战术。
      ctx.strokeStyle = '#fff9e0'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (kind === 'arsenal') {
        ctx.moveTo(-5, 1); ctx.lineTo(5, -13);
      } else if (kind === 'surge') {
        ctx.moveTo(0, -14); ctx.lineTo(4, -5); ctx.lineTo(-4, -5); ctx.closePath();
      } else {
        ctx.moveTo(-4, -7); ctx.lineTo(4, -7);
        ctx.moveTo(0, -11); ctx.lineTo(0, -3);
      }
      ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.fillText(Math.ceil(left) + 's', 0, -30);
    } else {
      // claimed / expired：短暂展示结果，随后由服务端回收。
      const claimed = phase === 'claimed';
      const color = claimed ? tint : '#9aa4b2';
      ctx.globalAlpha = .85;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 6, r + 6, (r + 6) * .45, 0, 0, Math.PI * 2);
      ctx.stroke();
      const label = claimed ? (team ? '第 ' + team + ' 组夺得' : '已夺得') : '空投已回收';
      drawAirdropLabel(ctx, label, color, -26);
    }
    ctx.restore();
  }
}

const views = {crates: drawCrates, supply: drawSupply, boost: drawBoost, airdrop: drawAirdrop};

export function drawFeatures(ctx, snapshots, glow) {
  for (const [key, view] of Object.entries(views)) {
    if (!snapshots?.[key]) continue;
    ctx.save();
    view(ctx, snapshots[key], glow);
    ctx.restore();
  }
}

