/* 运行 node verify-path.js。小地图精确校验每段的时间，大地图校验整队调动。 */
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
global.window = {};
require('./terrain.js');
require('./path.js');

/* 一字符对应 16 像素宽的实际通行格，可以独立指定水面、墙角和速度不同的路面。 */
function grid(...rows) {
  const names = { '.': 'grass', r: 'road', '~': 'marsh', '^': 'hill', f: 'forest', '#': 'rock', w: 'water' };
  const tile = (x, y) => rows[y >> 4]?.[x >> 4];
  return window.createNavigator({
    width: rows[0].length * 16, height: rows.length * 16,
    terrainAt: (x, y) => names[tile(x, y)],
    blocked: (x, y) => ['#', 'w'].includes(tile(x, y))
  });
}

test('分段计时按实际穿过的地形长度累计，正反方向一致', () => {
  const nav = grid('r.f~^');
  const seconds = (12 / 1.3 + 16 + 16 / .85 + 16 / .65 + 12 / .9) / 51;
  const forward = nav.travelTime(4, 8, [{ x: 76, y: 8 }], 51);
  const reverse = nav.travelTime(76, 8, [{ x: 48, y: 8 }, { x: 4, y: 8 }], 51);
  assert.ok(Math.abs(forward - seconds) < 1e-8);
  assert.ok(Math.abs(reverse - seconds) < 1e-8);
  assert.equal(nav.travelTime(4, 8, [], 51), 0);
});

test('长途主动借道，短途不为加速绕远', () => {
  const nav = grid('r'.repeat(17), '.'.repeat(17));
  const path = nav.route(8, 24, 264, 24);
  assert.ok(path.some(p => p.y < 16));
  assert.ok(nav.travelTime(8, 24, path, 51) < 256 / 51);
  assert.deepEqual(nav.route(8, 24, 56, 24), [{ x: 56, y: 24 }]);
});

test('绕开减速沼泽的路径不会被简化为直穿沼泽', () => {
  const nav = grid('.'.repeat(17), '.' + '~'.repeat(15) + '.');
  const path = nav.route(8, 24, 264, 24);
  const straight = nav.travelTime(8, 24, [{ x: 264, y: 24 }], 51);
  assert.ok(path.some(p => p.y < 16));
  assert.ok(nav.travelTime(8, 24, path, 51) < straight);
});

test('路径不能斜穿山角，也不能越过没有桥的河道', () => {
  const nav = grid('.#w.', '..w.', '..w.');
  const diagonal = [{ x: 24, y: 24 }];
  assert.equal(nav.travelTime(8, 8, diagonal, 16), Infinity);
  assert.equal(nav.travelTime(8, 8, nav.route(8, 8, 24, 24), 16), 2);
  const bank = nav.route(8, 8, 56, 24);
  assert.deepEqual(bank.at(-1), { x: 24, y: 24 });
  assert.ok(Number.isFinite(nav.travelTime(8, 8, bank, 16)));
});

test('缺省地形按平原处理，任意角度的直达路线无需多余拐点', () => {
  const nav = window.createNavigator({ width: 128, height: 64, blocked: () => false });
  assert.deepEqual(nav.route(5, 31, 118, 42), [{ x: 118, y: 42 }]);
  assert.equal(nav.travelTime(16, 16, [{ x: 64, y: 52 }], 20), 3);
});

test('种子 1507285629 中，40 人从西岸出发可抵达东岸的不同编队落点', () => {
  // 绘制地表并非本项测试的目标，仅搭建生成地图所需的空画布接口。
  global.document = { createElement: () => ({ getContext: () => ({
    fillRect() {}, drawImage() {}, putImageData() {},
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
  }) }) };
  require('./world.js');
  const world = window.createRealmWorld(1507285629);
  const nav = window.createNavigator(world);
  const [west, east] = world.starts;
  const units = nav.formation(west.x, west.y, 40, east.x, east.y);
  const goals = nav.formation(east.x, east.y, units.length, west.x, west.y);
  assert.equal(new Set(goals.map(p => p.x + ',' + p.y)).size, 40);
  for (const [i, { x, y }] of units.entries()) {
    const goal = goals[i], route = nav.route(x, y, goal.x, goal.y);
    assert.deepEqual(route.at(-1), goal);
    const seconds = nav.travelTime(x, y, route, 51);
    assert.ok(Number.isFinite(seconds) && seconds > 0);
    // 另用每像素采样复核，避免只用同一个判定函数自证路线正确。
    let a = { x, y };
    for (const b of route) {
      const length = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
      for (let j = 0; j < length; j++) {
        assert.ok(!world.blocked(a.x + (b.x - a.x) * j / length, a.y + (b.y - a.y) * j / length));
      }
      a = b;
    }
  }
});
