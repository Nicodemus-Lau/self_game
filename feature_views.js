// 扩展机制的画面注册表。每个绘制函数只读取该机制的快照。
function drawCrates(ctx, items, glow) {
  for (const {type, x, y} of items) {
    if (type === 'crate') {
      ctx.fillStyle = '#965626';
      ctx.fillRect(x-14, y-14, 28, 28);
      ctx.strokeStyle = '#f8bd6a';
      ctx.lineWidth = 3;
      ctx.strokeRect(x-14, y-14, 28, 28);
      ctx.fillStyle = '#ffca8a';
      ctx.fillRect(x-8, y-3, 16, 3);
    } else if (type === 'weapon') {
      glow(x, y, 17, '#ffcf77', .8);
      ctx.strokeStyle = '#fff1ba';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x-9, y+9);
      ctx.lineTo(x+9, y-9);
      ctx.stroke();
    } else if (type === 'energy') {
      glow(x, y, 15, '#c9b8ff', .9);
      ctx.fillStyle = '#d9ccff';
      ctx.beginPath();
      ctx.moveTo(x, y-11);
      ctx.lineTo(x+9, y);
      ctx.lineTo(x, y+11);
      ctx.lineTo(x-9, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();ctx.arc(x, y, 3, 0, Math.PI*2);ctx.fill();
    }
  }
}

function drawZones(ctx, snapshot) {
  // 快照含 team_points；绘制只需要 zones 数组。
  const zones = Array.isArray(snapshot) ? snapshot : snapshot.zones || [];
  for (const {x, y, w, h, kind} of zones) {
    const boost = kind === 'boost';
    ctx.save();
    ctx.fillStyle = boost ? 'rgba(90,220,180,.13)' : 'rgba(180,140,255,.16)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = boost ? '#5cdcb4' : '#a98cff';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.strokeRect(x+1, y+1, w-2, h-2);
    ctx.setLineDash([]);
    // 斜纹方向：加速朝右，充能朝内，给投影时的方向提示。
    ctx.globalAlpha = .35;
    ctx.lineWidth = 3;
    for (let i = 12; i < w; i += 26) {
      ctx.beginPath();
      if (boost) { ctx.moveTo(x+i-8, y+h-12); ctx.lineTo(x+i+8, y+12); }
      else { ctx.moveTo(x+i-8, y+12); ctx.lineTo(x+i+8, y+h-12); }
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawShrink(ctx, zone) {
  if (!zone?.rect) return;
  const {rect, next, phase} = zone;
  // 圈外红色遮罩：even-odd 填充，只染矩形外的区域。
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1600, 806);
  ctx.rect(rect[0], rect[1], rect[2], rect[3]);
  ctx.fillStyle = 'rgba(168,28,38,.16)';
  ctx.fill('evenodd');
  // 当前圈实线；决赛圈更红更粗。
  ctx.strokeStyle = phase === 'final' ? '#ff6b6b' : '#ff9c6b';
  ctx.lineWidth = phase === 'final' ? 5 : 3;
  ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 12;
  ctx.strokeRect(rect[0], rect[1], rect[2], rect[3]);
  // 预告圈虚线。
  if (next) {
    ctx.shadowBlur = 0; ctx.setLineDash([12, 8]); ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff1ba';
    ctx.strokeRect(next[0], next[1], next[2], next[3]);
    ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawTrails(ctx, trails) {
  if (!Array.isArray(trails)) return;
  for (const s of trails) {
    ctx.save();
    ctx.strokeStyle = '#ff8c79';ctx.lineWidth = 18;ctx.lineCap = 'round';
    ctx.globalAlpha = .32;
    ctx.beginPath();ctx.moveTo(s.x1, s.y1);ctx.lineTo(s.x2, s.y2);ctx.stroke();
    ctx.globalAlpha = .75;ctx.lineWidth = 2;ctx.setLineDash([6, 5]);
    ctx.beginPath();ctx.moveTo(s.x1, s.y1);ctx.lineTo(s.x2, s.y2);ctx.stroke();
    ctx.restore();
  }
}

const views = {shrink: drawShrink, trails: drawTrails, zones: drawZones, crates: drawCrates};

export function drawFeatures(ctx, snapshots, glow) {
  for (const [key, view] of Object.entries(views)) {
    if (!snapshots?.[key]) continue;
    ctx.save();
    view(ctx, snapshots[key], glow);
    ctx.restore();
  }
}
