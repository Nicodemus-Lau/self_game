/* node mu-campaign/check-scars.cjs
   使用实际地图、国家模拟、存档入口与联机快照。全程不指定战线、兵力或战果。 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {once} = require('node:events');
const http = require('node:http');
const {gunzipSync} = require('node:zlib');
const {createAuthority, makeServer} = require('./server.cjs');
require('./atlas.js');
require('./heritage.js');
require('./nation.js');
const seed = 41873, parts = ['wall', 'granary', 'forge', 'homes', 'hall'];
const copy = value => JSON.parse(JSON.stringify(value));
const sum = values => values.reduce((a, b) => a + b, 0);
const script = new vm.Script(fs.readFileSync(path.join(__dirname, 'session.js'), 'utf8'));

/* 每个实例各用一份临时存储，保留原版的读档、迁移、暂停及接收快照逻辑。
   测试自行推进主机时钟，记录真实轮询间隔来换算六席同时在线的传输量。 */
function client(files = new Map(), origin = '') {
  const storage = {getItem: k => files.get(k) ?? null, setItem: (k, v) => files.set(k, v)};
  const window = {};
  let period;
  script.runInNewContext({
    window, document: {hidden: false, addEventListener() {}}, location: {protocol: 'http:'},
    localStorage: storage, sessionStorage: storage, MuNation, MuAtlas, performance,
    addEventListener() {}, setInterval(fn, ms) { period = ms; },
    AbortController, setTimeout, clearTimeout, fetch: (route, options) => fetch(origin + route, options)
  });
  const game = window.MuSession.create(() => {}, text => assert.fail(text));
  return {game, period};
}

/* 用即将结算的实际伤员队列隔离验证归队数量，避开同一秒的征兵与新交火。
   此处只推进测试副本，实际战局仍完整交给 MuNation.tick 执行。 */
function verifyReturn(s) {
  const back = s.nations.map(() => 0);
  for (const r of Object.values(s.scars)) for (const q of r.casualties) {
    if (q.at + q.duration !== s.time + 1) continue;
    for (const [id, count] of Object.entries(q.saved)) {
      const side = s.nations[id];
      back[side.merged >= 0 ? side.merged : side.id] += count;
    }
  }
  if (!back.some(Boolean)) return false;
  const probe = copy(s);
  probe.time++;
  MuScars.tick(probe);
  let returned = 0;
  for (const n of s.nations) {
    const count = n.land ? Math.max(0, Math.min(back[n.id], n.capacity - n.army)) : 0;
    assert.equal(probe.nations[n.id].army, n.army + count, '归队人数应按原政体和空缺军额计算');
    returned += count;
  }
  return returned > 0;
}

function inspect(s, previous, rates, evidence) {
  for (const [key, r] of Object.entries(s.scars)) {
    assert.equal(r.id, Number(key));
    assert.ok(r.id >= 0 && r.id < s.owners.length && r.clashes >= 1);
    assert.ok(r.first <= r.last && r.last <= s.time);
    assert.notEqual(r.attack, r.defense);
    const old = previous[key];
    if (!old) {
      assert.equal(r.first, s.time);
      assert.ok(s.fronts.some(f => f.to === r.id && f.attacker === r.attack && f.defender === r.defense),
        '首次战损应登记在实际交火目标地块');
    }
    for (const k of parts) {
      const value = r.damage[k];
      assert.ok(Number.isInteger(value) && value >= 0 && value <= 100, k + ' 受损值越界');
      assert.equal(r.peak[k], Math.max(old?.peak[k] ?? 0, value), k + ' 历史峰值不应随修复消失');
      if (value) evidence.add(k);
      if (!old || r.last === s.time) continue;
      const elapsed = s.time - r.last;
      const repaired = elapsed < 8 ? 0 : rates[key];
      assert.equal(value, Math.max(0, old.damage[k] - repaired), k + ' 停战后第八秒开始修复');
      if (elapsed === 8 && value < old.damage[k]) evidence.add('repair');
    }
    if (old && MuScars.severity(old) && !MuScars.severity(r)) evidence.add('rebuilt');
    if (r.memorial) {
      assert.ok(r.dead > 0);
      if (!old?.memorial) assert.ok(s.time - r.last >= 30);
      evidence.add('memorial');
    }
    /* 伤亡总数必须等于历史结算加尚在救治的人数。每组按首名受伤者
       的时间独立结算，既不能随下一轮攻击推迟，也不能二次计入。 */
    const due = (old?.casualties ?? []).filter(q => q.at + q.duration === s.time);
    assert.equal(r.dead, (old?.dead ?? 0) + sum(due.map(q => q.lost)));
    assert.equal(r.rescued, (old?.rescued ?? 0) + sum(due.map(q => sum(Object.values(q.saved)))));
    assert.equal(r.wounded, r.dead + r.rescued + sum(r.casualties.map(q => q.lost + sum(Object.values(q.saved)))));
    assert.equal(new Set(r.casualties.map(q => q.slot)).size, r.casualties.length);
    for (const q of r.casualties) {
      assert.equal(q.duration, 30);
      assert.ok(q.at <= s.time && s.time < q.at + q.duration);
      assert.ok(s.nations[q.side] && q.slot >= 0 && q.slot < 6);
      assert.equal(typeof q.fatal, 'boolean');
      assert.equal(typeof q.magic, 'boolean');
    }
    if (r.dead && r.rescued) evidence.add('settled');
  }
}

function solo() {
  const files = new Map(), {game} = client(files), evidence = new Set();
  game.open(seed, 0);
  const s = game.s;
  assert.deepEqual(s.scars, {});
  let replay;
  const step = g => { if (g.eraEvent) g.ackEra(); g.frame(1); };
  while (s.time < 480 && !s.end) {
    const previous = copy(s.scars);
    const rates = Object.fromEntries(Object.keys(previous).map(id =>
      [id, s.nations[s.owners[id]]?.skills.includes(8) ? 3 : 2]));
    if (!evidence.has('return') && verifyReturn(s)) evidence.add('return');
    step(game);
    inspect(s, previous, rates, evidence);
    if (replay) {
      step(replay);
      assert.deepEqual(copy(replay.s), copy(s), '续档后第 ' + s.time + ' 秒的完整状态出现偏差');
    } else if (Object.values(s.scars).some(r => r.casualties.length >= 2)) {
      game.save();
      replay = client(new Map(files)).game;
      const {seed: savedSeed, me, s: data} = replay.load();
      replay.open(savedSeed, me, false, data);
      assert.deepEqual(copy(replay.s), copy(s));
      /* 模拟尚无战损字段的旧战斗存档。迁移时不能追溯扣兵，也不能丢失前线。 */
      const {scars, ...legacy} = copy(s);
      const migrated = MuNation.migrate(legacy, game.world);
      assert.deepEqual(migrated.scars, {});
      assert.deepEqual(migrated.fronts, copy(s.fronts));
      assert.deepEqual(migrated.nations.map(n => n.army), s.nations.map(n => n.army));
      MuNation.tick(migrated, game.world, [0]);
      assert.ok(Object.keys(migrated.scars).length, '旧战局继续交火应生成新的战损记录');
    }
  }
  assert.ok(replay, '缺少实战中多组伤员并存的存档');
  for (const key of [...parts, 'repair', 'rebuilt', 'memorial', 'settled', 'return']) {
    assert.ok(evidence.has(key), '实战未覆盖 ' + key);
  }
  console.log('通过　五类实战损毁、自动重建、分批救援归队、纪念地、旧档迁移及战中读档逐秒一致性');
}

/* fetch 会自动解压。直接读取 HTTP 帧的响应体，才能检查真实传输字节和
   未声明编码的旧客户端，而不会把浏览器解压后的大小算成传输量。 */
async function raw(origin, seat, encoding, route = 'state') {
  const headers = {'Content-Type': 'application/json'};
  if (encoding !== undefined) headers['Accept-Encoding'] = encoding;
  const req = http.request(origin + '/api/' + route, {method: 'POST', headers});
  const reply = once(req, 'response');
  req.end(JSON.stringify(seat));
  const [res] = await reply, chunks = [];
  for await (const chunk of res) chunks.push(chunk);
  assert.equal(res.statusCode, 200);
  if (route === 'state') assert.equal(res.headers.vary, 'Accept-Encoding');
  return {coding: res.headers['content-encoding'], body: Buffer.concat(chunks)};
}

async function checkEncoding(origin, seat, expected) {
  /* 声明中的通配符不能覆盖 gzip;q=0。旧客户端收到的 JSON 必须与
     主机快照逐字节一致，正权重和大小写混合的 gzip 同样可用。 */
  for (const value of [undefined, 'identity', 'deflate, br', 'gzip;q=0', 'gzip;q=0.000, *;q=1']) {
    const response = await raw(origin, seat, value);
    assert.equal(response.coding, undefined);
    assert.deepEqual(response.body, expected);
  }
  const weighted = await raw(origin, seat, 'deflate, GZip; q=0.8, br');
  assert.equal(weighted.coding, 'gzip');
  assert.deepEqual(gunzipSync(weighted.body), expected);
  const summary = await raw(origin, {code: seat.code}, 'gzip', 'peek');
  assert.equal(summary.coding, undefined, '小型房间摘要不应压缩');
  assert.equal(JSON.parse(summary.body).code, seat.code);
}

/* 六个真人席位均保持在线。每五秒轮询一次以匹配主机一次最多补五秒的上限。
   只统计响应体的 UTF-8 字节，不含 HTTP 头；用同一快照去掉 scars 计算净增量。 */
async function lan() {
  let now = 0;
  const {dispatch} = createAuthority(MuAtlas, MuNation, () => now);
  const {code, token} = dispatch('create', {seed, me: 0});
  const seats = MuNation.names.map((_, me) => ({code,
    token: me === 0 ? token : dispatch('join', {code, me}).token}));
  const server = makeServer({dispatch}, Buffer.from(''));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    const clients = seats.map(() => client(new Map(), origin));
    const {period} = clients[0];
    dispatch('start', seats[0]);
    await Promise.all(clients.map(({game}, i) => game.connect('state', seats[i])));
    let peak = 0, zippedPeak = 0, extra = 0, active = false, history = false;
    let bytesRead = 0, bytesSent = 0;
    for (let step = 0; step < 360; step++) {
      now += 5000;
      const [state] = seats.map(seat => dispatch('state', seat));
      assert.equal(state.players.length, seats.length);
      const {scars, ...rest} = state.s;
      const expected = Buffer.from(JSON.stringify(state)), bytes = expected.length;
      const zipped = await raw(origin, seats[0], 'gzip');
      assert.equal(zipped.coding, 'gzip');
      assert.deepEqual(gunzipSync(zipped.body), expected);
      assert.ok(zipped.body.length < bytes);
      peak = Math.max(peak, bytes);
      zippedPeak = Math.max(zippedPeak, zipped.body.length);
      bytesRead += bytes;
      bytesSent += zipped.body.length;
      extra = Math.max(extra, bytes - Buffer.byteLength(JSON.stringify({...state, s: rest})));
      const records = Object.values(scars);
      if ((!active && records.some(r => r.casualties.length)) ||
          (!history && records.some(r => r.memorial)) || state.ended) {
        if (!active) await checkEncoding(origin, seats[0], expected);
        await Promise.all(clients.map(async ({game}, i) => {
          await game.request('state');
          assert.equal(game.me, i);
          assert.deepEqual(game.s.scars, copy(scars), '联机浏览器收到的战损与主机不符');
        }));
        active ||= records.some(r => r.casualties.length);
        history ||= records.some(r => r.memorial);
      }
      if (state.ended) break;
    }
    assert.ok(active && history && period > 0);
    const rate = bytes => Math.ceil(bytes * seats.length * 1000 / period / 1024);
    console.log('通过　六席战损同步、gzip 逐字节还原、未声明或拒绝压缩的客户端兼容');
    console.log('五秒采样最大快照', peak, '字节，战损最大增量', extra, '字节，gzip 最大', zippedPeak,
      '字节，采样合计节省', (100 * (1 - bytesSent / bytesRead)).toFixed(1) + '%');
    console.log('按每席', period, '毫秒轮询，六席峰值估算', rate(peak), '→', rate(zippedPeak), 'KiB/s');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

solo();
lan().catch(error => {console.error(error); process.exitCode = 1;});
