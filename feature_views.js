// 扩展机制的画面注册表。每个绘制函数只读取该机制的快照。
function drawDummies(ctx, snapshot, glow) {
  for (const {type, x, y, hp, weapon} of snapshot?.items || []) {
    if (type === 'dummy') {
      ctx.fillStyle = '#965626';
      ctx.fillRect(x-14, y-14, 28, 28);
      ctx.strokeStyle = '#f8bd6a';
      ctx.lineWidth = 3;
      ctx.strokeRect(x-14, y-14, 28, 28);
      ctx.fillStyle = '#ffca8a';
      ctx.fillRect(x-8, y-3, 16, 3);
      ctx.fillStyle = '#fff1ba';
      ctx.font = '700 11px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('桩 '+hp, x, y-20);
    } else if (type === 'weapon') {
      glow(x, y, 17, '#ffcf77', .8);
      ctx.strokeStyle = '#fff1ba';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x-9, y+9);
      ctx.lineTo(x+9, y-9);
      ctx.stroke();
    }
  }
}

function drawWeapons(ctx, snapshot, glow) {
  for (const [x, y, angle, weapon] of snapshot?.shots || []) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    glow(0, 0, 8, '#ffe9a9', .9);
    ctx.fillStyle = '#fff5cf';
    ctx.fillRect(-8, -1.5, 16, 3);
    ctx.restore();
  }
}

// crates 是历史 key，dummies 是数据契约别名，两者共用同一份只读快照。
const views = {crates: drawDummies, dummies: drawDummies, weapons: drawWeapons};

export function drawFeatures(ctx, snapshots, glow) {
  for (const [key, view] of Object.entries(views)) {
    if (!snapshots?.[key]) continue;
    ctx.save();
    view(ctx, snapshots[key], glow);
    ctx.restore();
  }
}
