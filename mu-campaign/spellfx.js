/* 穆大陆 · 地脉术。战场底层画范围与剩余时间，上层画离地的晶壁、闪电和风纹。
   所有变化都从模拟秒推导，不使用系统时钟和随机数，暂停时连电弧也会停在原处。 */
(() => {
  'use strict';
  const tau = Math.PI * 2;
  const colors = [
    ['#073e48', '#00af95', '#43ffda', '#d3fff1'],
    ['#292155', '#7048ee', '#ac9aff', '#faf6ff'],
    ['#793710', '#ed8e10', '#ffcf35', '#fff8c0']
  ];

  /* 图标和施法光标共用一组轮廓。图案按 36 格绘制，缩小后仍保留亮面和深色切边。 */
  const shapes = [
    [
      [2, 'M18 1L33 8L31 22L26 29L18 35L10 29L5 22L3 8Z'],
      [0, 'M18 4L30 10L28 21L24 27L18 31L12 27L8 21L6 10Z'],
      [1, 'M18 6L28 11L25 22L18 29L11 22L8 11Z'],
      [2, 'M18 6L18 29L11 22L8 11Z'],
      [0, 'M18 6L24 16L18 29L12 16Z'],
      [3, 'M18 8L22 16L18 24L14 16Z'],
      [2, 'M18 8L22 16L18 24Z'],
      [3, 'M3 8L18 1L11 7L5 10L5 19Z']
    ],
    [
      [1, 'M1 20L6 9L13 5L7 15L8 18L2 27Z M31 9L35 17L31 27L22 32L28 23L27 19Z'],
      [2, 'M16 2L31 2L21 13L30 13L7 35L13 21L5 21Z'],
      [0, 'M17 4L26 4L17 15L25 15L11 29L16 19L9 19Z'],
      [3, 'M19 3L25 3L16 16L23 16L10 31L17 18L11 18Z'],
      [3, 'M3 5L5 7L3 10L1 7Z M31 27L33 30L31 33L29 30Z']
    ],
    [
      [1, 'M2 16L9 8L25 3L32 5L35 12L32 18L24 20L29 14L27 10L21 10Z'],
      [3, 'M2 16L9 8L25 3L32 5L35 12L30 8L23 7L10 12Z'],
      [2, 'M1 21L17 13L26 12L23 17L9 22Z'],
      [1, 'M3 25L15 21L28 21L33 26L31 32L24 34L19 30L26 30L27 27L20 25L9 28Z'],
      [3, 'M3 25L15 21L28 21L33 26L26 24L17 24L9 27Z'],
      [2, 'M8 4L10 7L8 10L6 7Z M11 27L14 31L11 35L8 31Z']
    ]
  ];
  const icons = shapes.map((list, i) => '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 36 36" aria-hidden="true">' +
    list.map(([k, d]) => '<path fill="' + colors[i][k] + '" d="' + d + '"/>').join('') + '</svg>');
  const markers = [];
  function icon(i) { return icons[i] || ''; }
  function stroke(c, shade, width) {
    c.strokeStyle = shade;
    c.lineWidth = width;
    c.stroke();
  }
  function arc(c, r, a, b, shade, width) {
    c.beginPath();
    c.arc(0, 0, r, a, b);
    stroke(c, shade, width);
  }
  function poly(c, xy, fill, line, width = 1.5) {
    c.beginPath();
    c.moveTo(xy[0], xy[1]);
    for (let n = 2; n < xy.length; n += 2) c.lineTo(xy[n], xy[n + 1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) stroke(c, line, width);
  }
  function halo(c, x, y, r, shade) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, shade + 'b0');
    g.addColorStop(1, shade + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function sparkle(c, x, y, size, hue) {
    c.fillStyle = hue;
    c.fillRect(x - 1, y - size, 2, size * 2);
    c.fillRect(x - size * .7, y - 1, size * 1.4, 2);
  }

  /* 范围以地图坐标里的半径为准，倒计时亮边贴着圆内侧从十二点方向退去。 */
  function seal(c, i, r, t, fraction, preview) {
    const [dark, mid, light, white] = colors[i];
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, dark + '19');
    g.addColorStop(.74, mid + (preview ? '2c' : '36'));
    g.addColorStop(.95, mid + '61');
    g.addColorStop(1, light + '87');
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.fillStyle = g;
    c.fill();
    stroke(c, dark + 'ce', 5);
    if (preview) { c.setLineDash([12, 7]); c.lineDashOffset = -t * 25; }
    stroke(c, light, 2.8);
    c.setLineDash([]);
    arc(c, r - 9, 0, tau, dark + 'ae', 3.5);
    arc(c, r - 9, -tau / 4, (fraction - .25) * tau, white, 1.8);
    const spin = t * (i === 0 ? .14 : i === 1 ? -.7 : .45);
    c.save();
    c.rotate(spin);
    /* 沿外环刻度交替绘制短线与菱形印记。 */
    for (let k = 0; k < 48; k++) {
      if (k % 6 === 0) {
        poly(c, [r + 3, 0, r - 4, -5, r - 12, 0, r - 4, 5], dark, light);
        c.fillStyle = white;
        c.fillRect(r - 6, -2, 4, 4);
      } else {
        c.fillStyle = white + 'c0';
        c.fillRect(r - 7, -1, k % 3 ? 3 : 5, 2);
      }
      c.rotate(tau / 48);
    }
    c.restore();
    if (preview) return;
    /* 扩散的水纹在接近边界时渐隐，保证阵内的队伍和道路清楚可见。 */
    const pulse = i === 1 ? 1 - fraction : (t * .51) % 1;
    c.save();
    c.globalAlpha *= (1 - pulse) * .65;
    arc(c, r * (.08 + .9 * pulse), 0, tau, light, 5);
    arc(c, r * (.08 + .9 * pulse), 0, tau, white, 1.4);
    c.restore();
  }

  function aimMark(c, i, r, t) {
    const [dark, , light, white] = colors[i];
    const d = r + 7 + 3 * Math.sin(t * 5);
    for (let k = 0; k < 4; k++) {
      poly(c, [d - 5, 0, d + 8, -7, d + 5, 0, d + 8, 7], white, dark, 2);
      c.rotate(tau / 4);
    }
    halo(c, 0, 0, 39, light);
    c.beginPath();
    c.arc(0, 0, 18, 0, tau);
    c.fillStyle = '#091723ec';
    c.fill();
    stroke(c, light, 2);
    c.scale(.75, .75);
    c.translate(-18, -18);
    if (!markers[i]) markers[i] = shapes[i].map(([k, d]) => [colors[i][k], new Path2D(d)]);
    for (const [fill, path] of markers[i]) { c.fillStyle = fill; c.fill(path); }
  }

  /* 十二边围壁的地脚贴住有效范围。六枚立晶交错升起，背面透出地形。 */
  function wall(c, r, t) {
    const rise = Math.min(1, t * 3.6);
    for (let j = 0; j < 12; j++) {
      const a = j * tau / 12;
      const x = r * Math.cos(a), y = r * Math.sin(a);
      const u = r * Math.cos(a + tau / 12), v = r * Math.sin(a + tau / 12);
      const h = (18 + 3 * Math.sin(t * 2 + a * 3)) * rise;
      const k = (18 + 3 * Math.sin(t * 2 + (a + tau / 12) * 3)) * rise;
      poly(c, [x,y, u,v, u,v-k, x,y-h], j % 2 ? '#16e8b237' : '#13a8a542', '#8fffe7a6');
      poly(c, [x,y-h, u,v-k, u,v-k+3], '#c1fff9df');
      if (j % 2) continue;
      const lift = h + 11 + 4 * Math.sin(t * 2.8 + j);
      c.save();
      c.translate(x, y - lift + 12);
      halo(c, 0, 0, 28, '#27ffc6');
      poly(c, [0,-20, 10,-5, 6,11, 0,18, -7,10, -10,-5], '#087779', '#042d3f', 2.2);
      poly(c, [0,-19, 0,16, -7,9, -9,-4], '#35ffcd');
      poly(c, [0,-19, 9,-5, 0,-2], '#81ffe0');
      poly(c, [0,-18, -2,-4, -9,-4], '#f2fff3');
      poly(c, [0,-2, 9,-5, 6,10], '#15d8b7');
      sparkle(c, -1, -5, 3.5 + 2 * Math.sin(j + t * 4), '#edffff');
      c.restore();
    }
  }

  /* 用固定折点控制雷击位置，用连续扰动改变电弧，避免每帧随机闪烁。 */
  function bolt(c, t, x, y, dx, dy, size, aerial = false) {
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 1; j < 11; j++) {
      const p = j / 11;
      const jag = size * (Math.sin(j * 8.2 + t * 13) * .85 + (j % 2 ? 1 : -1) * 1.15);
      c.lineTo(x + dx * p + jag, y + dy * p + jag * .48);
    }
    c.lineTo(x + dx, y + dy);
    /* 最下段电光降低不透明度，阵心军旗与生命条在命中时仍能辨认。 */
    function arcColor(color, alpha) {
      if (!aerial) return color + alpha;
      const g = c.createLinearGradient(0, -43, 0, -19);
      g.addColorStop(0, color + alpha);
      g.addColorStop(1, color + (alpha === 'ff' ? '96' : '25'));
      return g;
    }
    stroke(c, arcColor('#32138f', '5e'), size * 4);
    stroke(c, arcColor('#724aff', 'bd'), size * 2.5);
    stroke(c, arcColor('#c6ccff', 'c9'), size * 1.35);
    stroke(c, arcColor('#ffffff', 'ff'), size * .75);
  }
  function discharge(c, r, t) {
    halo(c, 0, 0, r * .87, '#5130ff');
    c.save();
    c.globalAlpha *= Math.max(.16, 1 - t * .8);
    for (let j = 0; j < 5; j++) {
      const a = j * tau / 5 + .15;
      const x = Math.cos(a) * r * .76, y = Math.sin(a) * r * .76;
      bolt(c, t + j, x, y, -x, -y, 2.8);
      sparkle(c, x, y, 7, '#e9eaff');
    }
    c.restore();
    halo(c, 0, 0, 38, '#acaaff');
  }
  function storm(c, r, t) {
    const start = Math.min(1, t * 8);
    const rise = -r * 1.55;
    bolt(c, t, 24, rise, -24 * start, -rise * start, 8.4, true);
    bolt(c, t + 2, -37, rise * .72, 37 * start, -rise * .72 * start, 3.7, true);
    sparkle(c, 0, 0, 14 + 4 * Math.sin(t * 13), '#ffffff');
  }

  /* 黄金融入三股同向的风纹。内外两层相差半个扇区，靠近中心留出读数空间。 */
  function wind(c, r, t) {
    for (let j = 0; j < 6; j++) {
      const a = t * (j % 2 ? 1.4 : 1.65) + j * tau / 6;
      const d = r * (j % 2 ? .57 : .83);
      arc(c, d, a - 1.02, a, '#9751078a', 6);
      arc(c, d, a - 1.02, a, '#ffbc27e0', 4.5);
      arc(c, d, a - .69, a, '#fffac1', 2);
      arc(c, d - 7, a - .66, a - .17, '#fff1a7dc', 2);
      c.save();
      c.rotate(a);
      c.translate(d, 0);
      halo(c, 0, 0, 18, '#ffcb27');
      poly(c, [-8,-6, 0,-1, 8,-6, 0,11], '#fffaca', '#a85212');
      c.restore();
    }
  }

  function draw(ctx, s, aim, layer) {
    const air = layer === 'air';
    const list = s.magic?.fields || [];
    if (!list.length && !aim) return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    for (const field of list) {
      const { i, x, y, left, duration, radius } = field;
      if (left <= 0 || !colors[i]) continue;
      const t = Math.max(0, duration - left);
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha *= Math.min(1, left / (i === 1 ? .36 : .6));
      if (!air) {
        seal(ctx, i, radius, t, left / duration, false);
        if (i === 1) discharge(ctx, radius, t);
      } else {
        if (i === 0) wall(ctx, radius, t);
        if (i === 1) storm(ctx, radius, t);
        if (i === 2) wind(ctx, radius, t);
        /* 浮尘只在阵心与边缘之间飘动，各自按不同相位循环升起。 */
        for (let k = 0; k < 18; k++) {
          const p = (k * .618 + t * (i === 1 ? 1.6 : .61)) % 1;
          const a = k * 2.4 + t * .17, d = radius * (.32 + k % 5 * .125);
          const px = d * Math.cos(a), py = d * Math.sin(a) - p * 25;
          sparkle(ctx, px, py, 1 + 3 * Math.sin(p * Math.PI), colors[i][k % 2 + 2]);
        }
      }
      ctx.restore();
    }
    if (aim && colors[aim.i]) {
      ctx.save();
      ctx.translate(aim.x, aim.y);
      if (air) aimMark(ctx, aim.i, aim.radius, s.elapsed);
      else seal(ctx, aim.i, aim.radius, s.elapsed, 1, true);
      ctx.restore();
    }
    ctx.restore();
  }
  window.MuSpellFX = { draw, icon };
})();
