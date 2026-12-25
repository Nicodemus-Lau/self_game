/* 穆大陆实时战场。所有时间均取自战役时钟，暂停或调速时旗帜、行军和交火一起变化。 */
(() => {
  'use strict';

  const ink = '#151926';
  const factions = [
    { dark: '#083f49', mid: '#027f80', light: '#22d5bb', rim: '#a4ffe4', shot: '#78ffe4' },
    { dark: '#682335', mid: '#c43235', light: '#ff6450', rim: '#ffcab0', shot: '#ff914d' },
    { dark: '#3e245a', mid: '#8045a8', light: '#c67af7', rim: '#f7c5ff', shot: '#e5a3ff' }
  ];
  const atlas = [];
  const tau = Math.PI * 2;
  const solid = (c, x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };

  /* 一队为一名执剑队长、两名长矛手。点号透明，帽盔、肩铠、披风与靴子按层叠放。
     每阵营仅绘一次四个步态和一个攻击姿态，后续帧共用离屏精灵。 */
  function trooper(owner, captain, frame) {
    const canvas = typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(25, 32)
      : Object.assign(document.createElement('canvas'), { width: 25, height: 32 });
    const c = canvas.getContext('2d'), f = factions[owner];
    const palette = {
      '#': ink, a: f.dark, b: f.mid, c: f.light, d: f.rim,
      S: '#485064', M: '#8e9da7', L: '#d4e4d5', W: '#fff7d5',
      A: '#773e27', B: '#cf8132', G: '#ffcc61', F: '#ffb576'
    };
    function pixels(x, y, ...rows) {
      rows.forEach((row, j) => {
        for (let k = 0; k < row.length; k++) {
          if (row[k] !== '.') solid(c, x + k, y + j, 1, 1, palette[row[k]]);
        }
      });
    }
    const attack = frame === 4;
    const step = frame === 1 || frame === 3;
    const raise = step ? -1 : 0;
    /* 后摆的披风与双足错相，向左行军时整体镜像。 */
    pixels(step ? 0 : 1, 18 + raise, '......#######', '.....#ccbbbba#', '....#ccbbbbaa#',
      '...#ccbbbaaaa#', '..#ccbbbaaa##', '.#cbbbaa###', '#cbbaa##', '######');
    if (frame === 1 || frame === 4) {
      pixels(4, 26, '...####..#####', '..#SS#....#SS#', '.#AA#.....#AA#', '#AA#......#ABB##', '###.......######');
    } else if (frame === 3) {
      pixels(8, 26, '#####.#####', '.#SS##SS#', '..#AA#A#', '..#AAA##', '..######');
    } else {
      pixels(6, 26, '.#####..#####', '.#SS#...#SS#', '.#AA#...#AA#', '#AABB#..#AABB#', '######..######');
    }
    if (captain) {
      pixels(2, 2 + raise, '...#########', '..#dccccbbba#', '.#dccbb###cb#', '#ccb###..#ba#',
        '#bb#.....####', '###');
    } else if (owner === 2) {
      pixels(6, 7 + raise, '#...........#', '#M#.......#M#', '#SM#######MS#');
    }
    pixels(4, 9 + raise, '.....#######', '....#LLMMMS##', '...#WLMGMMMSS#', '..#LMMSGSSSSS#',
      '..#MSSSGSSSSS#', '.#WLLMMGMMMSSS#', '.##############', '..#MS#WW##WF##',
      '..#SS#FF##AA##', '..#SSS#MMMMM#', '...#acbBBBBa#', '..#WLcbbaabbb##',
      '.#LMSbccbbbaaMS#', '.#MS#bbbbbaaaSS#', '..##ABBBGBAA###', '...#cbbbaabb#', '...##########');
    if (captain) {
      pixels(9, 9 + raise, '..#G#', '.#WGB#', '..#G#', '...B');
      pixels(5, 14 + raise, '#WGGGGGGGBBBBB#', '.#############');
      if (attack) {
        pixels(16, 15, '.......##', '......#W#', '.....#WM#', '....#WM#', '.B.#WM#',
          '..BWM#', '.#BG#', '#FS#B', '.##');
      } else {
        pixels(19, 9 + raise, '...#', '..#W#', '..#WM#', '..#WM#', '..#WM#', '..#WM#', '..#WM#',
          '..#WM#', '..#WM#', '..#WM#', '.#WGG#', '..#B#', '.#FF#', '.###');
      }
      pixels(2, 18 + raise, '...#####', '.##WGGGG##', '#WGccccbbB#', '#Gcbddbbba#', '#Gcbbdbbba#',
        '#GcbdWdbba#', '#Bbbbdbbaa#', '.#Bbaabaa#', '..#BbaaA#', '...#GBA#', '....###');
    } else {
      pixels(5, 20 + raise, '.######', '#Mcbbba#', '#Lcbbba#', '#Mbdcba#', '#Sbbbaa#', '.#aaab#', '..####');
      const dx = attack ? 2 : 0;
      pixels(18 + dx, 1 + raise, '..#', '.#W#', '#WLM#', '#WLM#', '.#M#', '.#G#',
        '.#B#', '.#B#', '.#B#', '.#B#', '.#B#', '.#B#', '.#B#', '.#B#', '.#B#',
        '.#B#', '.#B#', '.#B#', '.#B#', '.#B#', '#FF#', '.#B#', '.#B#', '.#B#',
        '.#B#', '.#A#', '.#A#', '..#');
      if (attack) pixels(18, 21, '#MFF#', '#SS##');
    }
    return canvas;
  }

  function sprite(owner, captain, frame) {
    const key = owner * 10 + (captain ? 5 : 0) + frame;
    return atlas[key] || (atlas[key] = trooper(owner, captain, frame));
  }

  function oval(c, x, y, w, h, fill, edge, thickness) {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, tau);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (edge) { c.lineWidth = thickness; c.strokeStyle = edge; c.stroke(); }
  }

  /* 上层标签只占旗杆右侧。旗布按竖条错位，数字仍保持水平，避免高速时难读。 */
  function standard(c, u, f, t) {
    const mark = String(u.tag ?? '');
    const width = mark.length > 2 ? 27 : 22;
    const first = -8 - width;
    const wind = t * (u.moving ? 9 : 5.5);
    const lift = u.moving ? Math.round(Math.sin(t * 12)) : 0;
    solid(c, -10, -30 + lift, 4, 32, ink);
    solid(c, -9, -29 + lift, 1.8, 32, '#ffcf64');
    solid(c, -11, -30 + lift, 6, 5, ink);
    solid(c, -10, -29 + lift, 4, 3, '#ffe088');
    /* 分层绘制轮廓、旗边、旗布。相邻色条搭接一格，避免非整数缩放时在旗面露出边框。 */
    for (let layer = 0; layer < 3; layer++) {
      for (let k = 0; k < width; k += 2) {
        const w = Math.sin(wind + k * .25);
        const y = -29 + lift + Math.round(w * (u.moving ? 2 : 1.1));
        const color = layer === 0 ? ink : layer === 1 ? (u.selected ? '#ffd778' : f.light) : (w < -.5 ? f.dark : f.mid);
        solid(c, first + k, y + layer, 3, 19 - layer * 2, color);
      }
    }
    c.font = 'bold 15px Arial, "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 2.5;
    c.strokeStyle = f.dark;
    c.strokeText(mark, first + width * .5, -19 + lift, width - 3);
    c.fillStyle = '#fffce2';
    c.fillText(mark, first + width * .5, -19 + lift, width - 3);

    const ratio = Math.min(1, u.hp / Math.max(1, u.max));
    solid(c, -6, -27, 28, 9, ink);
    solid(c, -5, -26, 26, 7, f.dark);
    solid(c, -4, -25, 24, 5, '#2d1c23');
    const full = Math.max(1, Math.round(24 * ratio));
    solid(c, -4, -25, full, 5, ratio < .25 ? '#ffaf39' : f.light);
    solid(c, -4, -25, full, 1.5, ratio < .25 ? '#fff2a5' : f.rim);
    /* 货物图标取封箱的铜角和双绑带，独立于兵力和阵营颜色。 */
    if (u.cargo) {
      solid(c, 20, -29, 14, 13, ink);
      solid(c, 21, -28, 12, 11, '#975326');
      solid(c, 21, -28, 12, 4, '#f8b44d');
      solid(c, 21, -24, 12, 1.5, '#50252b');
      solid(c, 23, -28, 2, 11, '#ffdc8d');
      solid(c, 29, -28, 2, 11, '#ffdc8d');
      solid(c, 26, -25, 2, 3, '#fff3af');
    }
  }

  /* 选中圈留在士兵脚下，向外扩张的亮边标明当前听令对象。 */
  function ground(c, u, f, t, face) {
    const pulse = Math.sin(t * 5);
    oval(c, 1, 12, 30, 10, '#10162985');
    if (u.selected) {
      oval(c, 0, 10, 32, 12, '#ffea723d', '#432621', 4);
      oval(c, 0, 10, 32, 12, null, '#ffed88', 2.5);
      oval(c, 0, 10, 34 + pulse, 14 + pulse, null, '#fff0a59c', 1.4);
      for (const side of [-1, 1]) {
        solid(c, side * 32 - 3, 8, 6, 5, '#704020');
        solid(c, side * 32 - 2, 8, 4, 4, '#fff4ac');
      }
    } else {
      oval(c, 0, 10, 30, 11, null, f.dark, 2.8);
      oval(c, 0, 10, 30, 11, null, f.light, 1.3);
    }
    if (!u.moving) return;
    for (let j = 0; j < 6; j++) {
      const p = (t * 2.1 + j * .39) % 1;
      const x = -face * (16 + p * 19 + j % 3 * 2);
      const y = 12 - p * 7 + j % 4 * 2;
      solid(c, Math.round(x), Math.round(y), 4 - p * 2, 3 - p, p < .6 ? '#ffda90cc' : '#ffdaa355');
    }
  }

  function formation(c, u, index, time) {
    const f = factions[u.owner], t = time + index * .173;
    const face = Math.sign((u.target && u.target.x - u.x) || u.dx) || (u.owner ? -1 : 1);
    c.save();
    c.translate(Math.round(u.x), Math.round(u.y));
    ground(c, u, f, t, face);
    standard(c, u, f, t);
    c.save();
    c.scale(face, 1);
    if (u.boost) {
      for (let k = 0; k < 3; k++) {
        const drift = ((6 * t + k * .7) % 1) * 7;
        solid(c, -30 - drift, -6 + k * 6, 10 + drift, 2, f.rim);
        solid(c, -25 - drift, -4 + k * 6, 8, 1, f.light);
      }
    }
    /* 两侧矛手稍后，队长居中靠前，错开步频以免像一张静止的纸片。 */
    for (let j = 0; j < 3; j++) {
      const leader = j === 2;
      const stride = Math.floor(t * (u.boost ? 18 : 13) + j * 1.55) % 4;
      const lunge = !!u.target && (t * 1.48 + j * .065) % 1 < .22;
      const phase = lunge ? 4 : u.moving ? stride : 0;
      const x = (leader ? 0 : j === 0 ? -17 : 16) + (lunge ? 2 : 0);
      const y = (leader ? 20 : 12) + (!u.moving && Math.sin(t * 3.3 + j) > .55 ? -1 : 0);
      oval(c, x, y - 1, leader ? 10 : 8, 2.8, '#101427aa');
      const size = leader ? 25 : 20;
      const height = leader ? 32 : 26;
      c.drawImage(sprite(u.owner, leader, phase), x - Math.floor(size / 2), y - height, size, height);
    }
    c.restore();
    c.restore();
  }

  /* 箭矢走一条抛物线。用曲线的切线角使箭身在升空和下落时分别朝向前上方和前下方。
     地图会将重合队伍的标记分开至 64 格，近战也须涵盖这段显示间距。 */
  function shot(c, u, index, time) {
    const f = factions[u.owner];
    const phase = ((time + index * .173) * 1.48) % 1;
    const tx = u.target.x, ty = u.target.y + 2;
    const dx = tx - u.x, dy = ty - u.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const melee = distance < 73;
    const reach = melee ? distance * .5 : Math.min(19, distance * .26);
    const sx = u.x + Math.cos(angle) * reach, sy = u.y + Math.sin(angle) * reach;
    const endX = tx - Math.cos(angle) * reach, endY = ty - Math.sin(angle) * reach;
    const arc = Math.min(44, distance * .18);
    const impact = melee ? .23 : .64;
    if (phase < impact) {
      const p = phase / impact;
      if (melee) {
        c.beginPath();
        c.arc(u.x, u.y, Math.max(14, reach), angle - 1.45 + p * 1.9, angle - .05 + p * 1.6);
        c.lineWidth = 5;
        c.strokeStyle = f.shot;
        c.stroke();
        c.lineWidth = 2;
        c.strokeStyle = '#fffcd8';
        c.stroke();
        return;
      }
      const x = sx + (endX - sx) * p;
      const y = sy + (endY - sy) * p - 4 * arc * p * (1 - p);
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(endY - sy - 4 * arc * (1 - 2 * p), endX - sx));
      solid(c, -23, -1.5, 23, 3, f.dark);
      solid(c, -21, -1, 20, 2, f.shot);
      solid(c, -8, -2, 9, 4, '#ffcb64');
      solid(c, -6, -1, 9, 2, '#fffee6');
      solid(c, -16, -3, 3, 6, f.light);
      c.restore();
    } else if (phase < impact + .3) {
      const p = (phase - impact) / .3;
      for (let i = 0; i < 9; i++) {
        const a = tau * i / 9 + angle;
        const r = (7 + (i % 3) * 6) * p;
        const s = 4 - 2.5 * p;
        solid(c, endX + r * Math.cos(a), endY + r * Math.sin(a) + p * p * 4,
          s, s, i % 2 ? '#fff3af' : f.shot);
      }
      if (p < .5) {
        solid(c, endX - 9, endY - 1, 19, 3, '#fffacf');
        solid(c, endX - 1, endY - 9, 3, 19, '#fffacf');
      }
    }
  }

  /* 不清屏、不改战役数据。以脚下纵坐标排序，用原下标保留每队的动画相位。 */
  function draw(ctx, units, time) {
    const order = [];
    for (let i = 0; i < units.length; i++) if (units[i].hp > 0) order.push(i);
    order.sort((i, j) => units[i].y - units[j].y);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.lineJoin = 'round';
    for (const i of order) formation(ctx, units[i], i, time);
    for (const i of order) if (units[i].target) shot(ctx, units[i], i, time);
    ctx.restore();
  }

  /* 个体视角用新色板索引，以免改变旧战役三方的制服和缓存。 */
  function soldier(country, captain, frame) {
    if (!factions[country + 3]) {
      const color=window.MuAtlas.colors[country];
      const shade=k=>'#'+color.slice(1).match(/../g).map(pair=>
        Math.min(255,Math.floor(parseInt(pair,16)*k)).toString(16).padStart(2,'0')).join('');
      factions[country+3]={dark:shade(.38),mid:shade(.72),light:color,rim:shade(1.3)};
    }
    return sprite(country + 3,captain,frame);
  }
  window.MuUnits = { draw, soldier };
})();
