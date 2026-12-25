/* node mu-campaign/check-eras.cjs
   逐秒走真实模拟。只替换浏览器存储、传输和时钟，不改写地图、进度或评分。 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {createAuthority} = require('./server.cjs');
require('./atlas.js');
require('./heritage.js');
require('./nation.js');
const script = new vm.Script(fs.readFileSync(path.join(__dirname, 'session.js'), 'utf8'));

function storage() {
  const map = new Map();
  return {getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v)};
}
function client(store = storage(), authority) {
  /* 每个实例模拟一个独立页面。只有重载原页面时才传入相同的存储。 */
  const window = {};
  script.runInNewContext({
    window, document: {hidden: false, addEventListener() {}}, location: {protocol: 'http:'},
    localStorage: store, sessionStorage: store, setInterval() {}, addEventListener() {},
    performance, AbortController, setTimeout, clearTimeout, MuAtlas, MuNation,
    async fetch(url, options) {
      const result = authority.dispatch(url.split('/').at(-1), JSON.parse(options.body));
      const snapshot = JSON.parse(JSON.stringify(result));
      return {status: 200, json: async () => snapshot};
    }
  });
  return window.MuSession.create(() => {}, text => assert.fail(text));
}

function solo() {
  const save = storage();
  let g = client(save);
  g.open(1, 0);
  g.speed = 4;
  g.paused = true;
  g.frame(20);
  assert.equal(g.time, 0);
  g.paused = false;
  for (const stage of [1, 2]) {
    /* 一次交给游戏足够跨过两个时代的时间，必须在本国突破的那一秒停住。 */
    g.frame(200);
    const report = g.eraEvent;
    assert.equal(report?.stage, stage);
    assert.equal(g.time, report.at);
    assert.equal(g.load().s.time, report.at);
    assert.equal(g.paused, true);
    assert.equal(g.eraNews, null);
    assert.equal(report.score, report.dimensions.reduce((sum, d) => sum + d.score, 0));
    assert.equal(report.dimensions.reduce((sum, d) => sum + d.max, 0), 10000);
    assert.ok(report.rate > 0 && report.bonus.includes(String(report.rate)));
    g.paused = false;
    g.frame(30);
    assert.equal(g.time, report.at);

    g = client(save);
    const loaded = g.load();
    g.open(loaded.seed, loaded.me, false, loaded.s);
    assert.equal(g.eraEvent.at, report.at);
    assert.equal(g.speed, 4);
    assert.ok(g.paused && !g.s.pendingEra);
    g.ackEra();
    assert.equal(g.eraEvent, null);
    assert.equal(g.paused, false);
    assert.ok(!g.load().s.pendingEra);
    g.frame(0.25);
    assert.equal(g.time, report.at + 1);
  }
  const read = g.load();
  g.open(read.seed, read.me, false, read.s);
  assert.equal(g.eraEvent, null, '已读档案不应再次弹出');
  console.log('通过　单机跨时代精确暂停、未读续档、双阶段评分、确认恢复和已读去重');
}

/* 掉线保留席位与真人在线分开判断。雾川在此局先由真人经营，再由
   电脑托管并定居，后完成定居的在线客人仍应成为本时代首位玩家。 */
function absentHost() {
  let now = 0;
  const {dispatch} = createAuthority(MuAtlas, MuNation, () => now);
  const {code, token} = dispatch('create', {seed: 1, me: 0});
  const owner = {code, token};
  const guest = {code, token: dispatch('join', {code, me: 4}).token};
  let state = dispatch('start', owner);
  while (!state.s.firsts.length && now < 160000) {
    now += 4000;
    if (now <= 48000) dispatch('state', owner);
    state = dispatch('state', guest);
  }
  const offline = state.s.nations[0];
  assert.ok(offline.reserved && offline.cpu);
  assert.ok(offline.reports[0].at < state.s.firsts[0].at);
  assert.equal(state.s.firsts[0].id, 4);
  assert.deepEqual(dispatch('state', owner).s.firsts.map(e => e.id), [4]);
  console.log('通过　断线保留席位的电脑托管不能抢占玩家首发公告');
}

async function lan() {
  let now = 0;
  const auth = createAuthority(MuAtlas, MuNation, () => now);
  const store = storage(), host = client(storage(), auth);
  let guest = client(store, auth);
  await host.connect('create', {seed: 1, me: 0});
  const code = host.net.code;
  await guest.connect('join', {code, me: 1});
  await host.request('start');
  await guest.request('state');
  /* 每四秒轮询一次，既不超过五秒补算上限，也不触发席位托管。 */
  async function advance() {
    now += 4000;
    await host.request('state');
    await guest.request('state');
    assert.ok(now < 900000, '联机双方未在预期时长内完成转折');
  }
  while (!guest.eraEvent || !host.eraEvent) await advance();
  const first = host.eraNews;
  assert.deepEqual(first, guest.eraNews);
  assert.equal(first.stage, 1);
  assert.ok([0, 1].includes(first.id), '电脑不得夺得首发公告');
  assert.equal(host.s.firsts.length, 1);
  assert.deepEqual(host.s.nations[1].reports, guest.n.reports);
  for (const g of [host, guest]) {
    g.paused = true;
    assert.equal(g.paused, false);
  }
  host.ackNews();
  host.ackEra();
  const time = guest.s.time;
  await advance();
  assert.equal(guest.s.time, time + 4, '联机未确认时仍须推进主机时钟');
  assert.equal(host.eraNews, null);
  assert.equal(host.eraEvent, null);
  guest = client(store, auth);
  await guest.connect('state', guest.seat());
  assert.deepEqual(guest.eraNews, first, '原席位需要保留未读记录');
  assert.equal(guest.eraEvent.stage, 1);
  while (host.n.stage < 2 || guest.n.stage < 2) await advance();
  assert.deepEqual(host.s.firsts.map(e => e.stage), [1, 2]);
  assert.equal(host.eraEvent.stage, 2);
  assert.equal(host.eraNews.stage, 2);
  /* 客人积压两份报告，逐个确认时不能错过后一份。只有该席位的游标会变。 */
  for (const stage of [1, 2]) {
    assert.equal(guest.eraEvent.stage, stage);
    assert.equal(guest.eraNews.stage, stage);
    guest.ackEra();
    guest.ackNews();
  }
  guest = client(store, auth);
  await guest.connect('state', guest.seat());
  assert.equal(guest.eraEvent, null);
  assert.equal(guest.eraNews, null);
  assert.equal(host.eraNews.stage, 2);
  /* 建国后研究计划仍由主机拆分为先修课题。一方切换方向不会
     影响另一方待确认的报告，也不应将后期研究视为已完成。 */
  assert.ok(await guest.act({type: 'planTech', value: 11}));
  await host.request('state');
  assert.equal(host.s.nations[1].techGoal, 11);
  assert.equal(host.s.nations[1].research, guest.n.research);
  assert.notEqual(guest.n.research, 11);
  assert.equal(host.eraEvent.stage, 2);
  assert.ok(await guest.act({type: 'planTech', value: -1}));
  assert.equal(guest.n.techGoal, -1);
  const late = client(storage(), auth);
  await late.connect('join', {code, me: 2});
  assert.ok(late.n.reports.length > 0);
  assert.equal(late.eraNews, null);
  assert.equal(late.eraEvent, null);
  console.log('通过　联机首位玩家公告、游戏持续推进、评分同步、积压逐条确认、重连和中途加入');
}
solo();
absentHost();
lan().catch(error => {console.error(error); process.exitCode = 1;});
