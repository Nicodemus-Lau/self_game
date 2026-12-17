/* 静态地形只在建图时读取一次。所有指令、阵型落点和移动使用同一张 16 像素通行表。 */
window.createNavigator = function createNavigator(world) {
  'use strict';
  const size = 16, half = size / 2;
  const cols = Math.ceil(world.width / size), rows = Math.ceil(world.height / size);
  const total = cols * rows;
  const index = (x, y) => Math.floor(y / size) * cols + Math.floor(x / size);
  const center = i => ({ x: i % cols * size + half, y: Math.floor(i / cols) * size + half });
  const cells = Array.from({ length: total }, (_, i) => center(i));
  const open = Uint8Array.from(cells, ({ x, y }) => !world.blocked(x, y));
  const can = (x, y) => x >= 0 && x < world.width && y >= 0 && y < world.height && open[index(x, y)] === 1;
  // 每走一像素需要花费的相对时间。通行由地图负责，缺少地形信息的旧地图按平原处理。
  const pace = Float64Array.from(cells, ({ x, y }, i) => open[i]
    ? 1 / (window.RealmTerrain?.get(world, x, y).speed || 1) : Infinity);
  let fastest = Infinity, maxWeight = 0;
  const edges = new Int32Array(total * 8), weights = new Uint16Array(total * 8);
  const degree = new Uint8Array(total);
  // 两个格心之间各有一半路程处于自己的地形内。搜索时将平原一格设为 128 个时间单位，
  // 以便使用整数优先队列。画路线和计算预计用时仍用精确浮点长度。
  for (let i = 0; i < total; i++) {
    if (!open[i]) continue;
    const { x, y } = cells[i];
    fastest = Math.min(fastest, pace[i]);
    for (let dx = -size; dx <= size; dx += size) {
      for (let dy = -size; dy <= size; dy += size) {
        if (!(dx || dy) || !can(x + dx, y + dy)) continue;
        if (dx && dy && (!can(x + dx, y) || !can(x, y + dy))) continue;
        const j = index(x + dx, y + dy), edge = 8 * i + degree[i]++;
        edges[edge] = j;
        weights[edge] = Math.round(128 * (dx && dy ? Math.SQRT2 : 1) * (pace[i] + pace[j]) / 2);
        maxWeight = Math.max(maxWeight, weights[edge]);
      }
    }
  }

  /* 预先标记连通区，点到隔绝的岛屿时改走本岸最近的可达点。 */
  const area = new Int32Array(total), queue = new Int32Array(total);
  let largestArea = 0, largestSize = 0;
  for (let i = 0; i < total; ++i) {
    if (!open[i] || area[i]) continue;
    area[i] = i + 1;
    queue[0] = i;
    let tail = 1;
    for (let head = 0; head < tail; ++head) {
      const at = queue[head];
      for (let e = 8 * at; e < 8 * at + degree[at]; e++) {
        const next = edges[e];
        if (area[next]) continue;
        area[next] = area[i];
        queue[tail++] = next;
      }
    }
    if (tail > largestSize) {
      largestSize = tail;
      largestArea = area[i];
    }
  }

  function snap(x, y, region = 0, taken = []) {
    // 24 像素的阵型吸附到格心后，允许相邻对角格心之间约 22.6 像素的间距。
    const fits = (a, b) => taken.every(p => (p.x - a) ** 2 + (p.y - b) ** 2 >= 22 ** 2);
    if (can(x, y) && (!region || area[index(x, y)] === region) && fits(x, y)) return { x, y };
    // 分队落点通常只被旁边的树木或另一位队员挡住，先搜周围九格。
    // 半径 r 以外的格心到点选处至少有 r+0.5 格，找到更近的位置即可结束。
    const cx = Math.max(0, Math.min(cols - 1, Math.floor(x / size)));
    const cy = Math.max(0, Math.min(rows - 1, Math.floor(y / size)));
    let best = Infinity, chosen = -1;
    for (let r = 1; ; r *= 2) {
      const left = Math.max(0, cx - r), right = Math.min(cols - 1, cx + r);
      const top = Math.max(0, cy - r), bottom = Math.min(rows - 1, cy + r);
      for (let row = top; row <= bottom; row++) for (let col = left; col <= right; col++) {
        const i = row * cols + col;
        if (!area[i] || (region && area[i] !== region)) continue;
        const p = cells[i], d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if ((d < best || d === best && i < chosen) && fits(p.x, p.y)) { best = d; chosen = i; }
      }
      if (best < ((r + .5) * size) ** 2 || (!left && !top && right === cols - 1 && bottom === rows - 1)) break;
    }
    // 极小封闭区放不下全队时允许缩距，仍不分配到不可达的另一岸。
    if (chosen < 0 && taken.length) return snap(x, y, region);
    if (chosen < 0) throw new Error('地图没有可通行的地块');
    return { ...cells[chosen] };
  }

  /* 将线段按每次穿过格线的时刻切分，累加每块地形上的真实路程除以移速倍率。
     同时越过两条格线时必须检查两侧，防止从斜接的山体间穿过。 */
  function weightedLength(a, b) {
    if (!can(a.x, a.y) || !can(b.x, b.y)) return Infinity;
    let x = Math.floor(a.x / size), y = Math.floor(a.y / size);
    const endX = Math.floor(b.x / size), endY = Math.floor(b.y / size);
    const dx = b.x - a.x, dy = b.y - a.y, sx = Math.sign(dx), sy = Math.sign(dy);
    let tx = dx ? ((x + (sx > 0)) * size - a.x) / dx : Infinity;
    let ty = dy ? ((y + (sy > 0)) * size - a.y) / dy : Infinity;
    let last = 0, weight = 0;
    while (x !== endX || y !== endY) {
      const crossX = x !== endX && (y === endY || tx <= ty + 1e-9);
      const crossY = y !== endY && (x === endX || ty <= tx + 1e-9);
      const t = Math.min(1, crossX ? tx : ty);
      weight += (t - last) * pace[y * cols + x];
      last = t;
      if (crossX && crossY && (!open[y * cols + x + sx] || !open[(y + sy) * cols + x])) return Infinity;
      if (crossX) { x += sx; tx += size / Math.abs(dx); }
      if (crossY) { y += sy; ty += size / Math.abs(dy); }
      if (!open[y * cols + x]) return Infinity;
    }
    return Math.hypot(dx, dy) * (weight + (1 - last) * pace[y * cols + x]);
  }

  function travelTime(x, y, path, speed) {
    if (!(speed > 0)) return Infinity;
    let prev = { x, y }, cost = 0;
    for (const p of path) {
      cost += weightedLength(prev, p);
      prev = p;
    }
    return cost / speed;
  }

  /* 多名士兵需要走到不同阵型落点。预先从几个固定地标求全图最短时间，
     其到任意两点的时间差不会超过这两点间的最短时间，故能作 A* 启发值。
     这样每名士兵只需展开候选路径附近的格子，无须为每个落点遍历整个地图。 */
  const fields = [], costs = new Int32Array(total), step = new Int32Array(total);
  const closed = new Uint8Array(total);
  function estimate(from, goal) {
    if (goal < 0) return 0;
    let bound = 0;
    for (let i = 0; i < fields.length; i++) {
      const table = fields[i];
      bound = Math.max(bound, Math.abs(table[from] - table[goal]));
    }
    return bound;
  }
  // 相邻格的实际代价和启发值差均不超过最大边权，优先级最多增加两倍边权。
  const buckets = Array.from({ length: maxWeight * 2 + 1 }, () => []);
  function search(start, goal) {
    costs.fill(0x7fffffff);
    closed.fill(0);
    for (const b of buckets) if (b.length) b.length = 0;
    const first = estimate(start, goal);
    buckets[first % buckets.length].push(start);
    costs[start] = 0;
    let waiting = 1;
    for (let priority = first; waiting; ++priority) {
      const bucket = buckets[priority % buckets.length];
      while (bucket.length) {
        const at = bucket.pop();
        --waiting;
        if (at === goal) return;
        if (closed[at]) continue;
        closed[at] = 1;
        for (let e = 8 * at; e < 8 * at + degree[at]; e++) {
          const next = edges[e], candidate = costs[at] + weights[e];
          if (candidate >= costs[next]) continue;
          costs[next] = candidate;
          step[next] = at;
          buckets[(candidate + estimate(next, goal)) % buckets.length].push(next);
          ++waiting;
        }
      }
    }
  }
  if (largestSize) {
    // 取四角、四边中点和中央附近的地标，确保它们在主战区内，避免落在孤岛。
    for (const u of [0, .5, 1]) for (const v of [0, .5, 1]) {
      const p = snap(u * world.width, v * world.height, largestArea);
      const k = index(p.x, p.y);
      if (fields.some(table => table[k] === 0)) continue;
      search(k, -1);
      fields.push(costs.slice());
    }
  }

  function route(x, y, tx, ty) {
    const start = snap(x, y), at = index(start.x, start.y);
    const end = snap(tx, ty, area[at]), goal = index(end.x, end.y);
    const result = can(x, y) ? [] : [start];
    const direct = weightedLength(start, end);
    if (at === goal || direct <= Math.hypot(end.x - start.x, end.y - start.y) * fastest + 1e-7) {
      if (start.x !== end.x || start.y !== end.y) result.push(end);
      return result;
    }
    // 从终点反向搜索，沿前驱表即可按行进顺序读出各个格心。
    search(goal, at);
    const path = [];
    for (let i = at; i !== goal; i = step[i]) path.push(cells[i]);
    path.push(cells[goal], end);
    // 只有捷径能通行且不增加时间时才去掉拐点，避免将绕沼泽或借道加速的路线拉直。
    let anchor = start, prev = start, partial = 0, committed = 0;
    for (const p of path) {
      const edge = weightedLength(prev, p), shortcut = weightedLength(anchor, p);
      if (shortcut <= partial + edge + 1e-7) partial = shortcut;
      else {
        result.push({ ...prev });
        anchor = prev;
        committed += partial;
        partial = edge;
      }
      prev = p;
    }
    // 非格心起点可能离格边更近，实测直线更快时优先直达。
    if (direct <= committed + partial + 1e-7) result.length = can(x, y) ? 0 : 1;
    result.push(end);
    return result;
  }

  function formation(tx, ty, n, fromX = tx, fromY = ty) {
    if (!n) return [];
    const origin = snap(fromX, fromY), region = area[index(origin.x, origin.y)];
    const target = snap(tx, ty, region);
    // 横轴垂直于来路，按排均分人数，避免少量单位排成长列。
    const angle = Math.atan2(target.y - fromY, target.x - fromX);
    const ux = Math.cos(angle), uy = Math.sin(angle), points = [];
    const depth = Math.ceil(n / Math.ceil(Math.sqrt(1.6 * n)));
    for (let row = 0; row < depth; ++row) {
      const count = Math.ceil((n - points.length) / (depth - row));
      const forward = ((depth - 1) / 2 - row) * 24;
      for (let j = 0; j < count; ++j) {
        const side = (j - (count - 1) / 2) * 24;
        points.push(snap(target.x + forward * ux - side * uy,
          target.y + forward * uy + side * ux, region, points));
      }
    }
    return points;
  }
  return { route, can, nearest: (x, y) => snap(x, y), formation, travelTime };
};
