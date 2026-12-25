/* node mu-campaign/check-lan.cjs 采用真实地图和国家模拟。
   传入 --mock 时使用固定小局面，独立验证网络、托管和房间权限。 */
'use strict';
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {createAuthority, makeServer} = require('./server.cjs');
const mock = process.argv.includes('--mock');
if (!mock) {
  require('./atlas.js');
  require('./heritage.js');
  require('./nation.js');
}
const atlas = mock ? {generate: seed => ({seed, cells: Array.from({length: 7}, (_, id) => ({id}))})} : globalThis.MuAtlas;
const nation = mock ? {
  create() {
    const owners = [0, 1, 2, 3, 4, 5];
    return {time: 0, owners: [...owners, -1], nations: owners.map(id => ({id, focus: 0}))};
  },
  ceasefire() {},
  tick(s, world, humans) {
    for (const n of s.nations) n.cpu = !humans.includes(n.id);
    s.time++;
  },
  act(s, world, id, cmd) {
    s.nations[id].focus = cmd.value;
    return cmd.type === 'focus' ? '' : '拒绝非法决策';
  }
} : globalThis.MuNation;

/* 用符合自动联合门槛的局面复现掉线，验证同一条提案在保留期间必须由本人接受。
   对照局主动离席后不再有该限制，避免测试因认同度不足而误判通过。 */
function checkConsent() {
  const prepared = {...nation, create(w) {
    const s = nation.create(w);
    /* 先真实发展到缔约双方建国，保留新手阶段累积的技艺和聚落。
       只为比较断线与离席，固定自动联合所需的支持度和冲突现场。 */
    const ids = s.nations.map(n => n.id);
    while ((s.nations[0].stage < 2 || s.nations[1].stage < 2) && !s.end && s.time < 900) {
      nation.tick(s, w, ids);
    }
    assert.ok(s.nations.slice(0, 2).every(n => n.stage === 2 && n.land), '缔约双方未能自主建国');
    Object.assign(s.nations[0], {support: 100, industry: 100, regime: 4, stories: [0, 2, 0]});
    s.nations[0].target = 1;
    s.nations[1].target = 0;
    s.fronts = [{attacker: 0, defender: 1, from: w.capitals[0], to: w.capitals[1]}];
    return s;
  }};
  for (const leave of [false, true]) {
    let time = 0;
    const authority = createAuthority(atlas, prepared, () => time);
    const send = authority.dispatch;
    const {code, token} = send('create', {seed: 9076, me: 0});
    const a = {code, token};
    const b = {code, token: send('join', {code, me: 1}).token};
    const c = {code, token: send('join', {code, me: 2}).token};
    send('start', a);
    send('ally', {...a, value: 1, mode: 'invite'});
    const truce = send('ally', {...b, value: 0, mode: 'accept'});
    assert.equal(truce.s.fronts.length, 0);
    assert.equal(truce.s.nations[0].target, -1);
    assert.equal(truce.s.nations[1].target, -1);
    assert.throws(() => send('act', {...a, cmd: {type: 'target', value: 1}}), /同盟/);
    send('ally', {...c, value: 1, mode: 'invite'});
    send('chat', {...a, text: '商谈联合'});
    send('act', {...a, cmd: {type: 'offer', value: 1}});
    assert.throws(() => send('act', {...b, cmd: {type: 'offer', value: 0}}), /审核/);
    if (leave) send('leave', b);
    for (let sec = 1; sec <= 15; sec++) {
      time = sec * 1000;
      authority.pulse();
      send('state', a);
    }
    const n = send('state', a).s.nations[1];
    assert.equal(n.cpu, true);
    assert.equal(n.reserved, !leave);
    if (leave) assert.equal(n.merged, 0);
    else {
      assert.ok(n.land > 0);
      assert.equal(n.merged, -1);
      const restored = send('state', b);
      assert.equal(restored.s.nations[1].cpu, false);
      const accepted = send('act', {...b, cmd: {type: 'offer', value: 0, accept: true}});
      assert.equal(accepted.s.nations[1].merged, 0);
      assert.equal(accepted.s.alliances[0][1], false);
      assert.deepEqual(accepted.messages, []);
    }
    assert.deepEqual(send('state', c).invitations, []);
  }
}

/* 两国探查同一遗址，各自承担路费并决定解读方式。重发命令不应
   重复收取粮食、追加图纸或把科研奖励叠加到同一件文物上。 */
async function checkProjects(post, advance) {
  const {code, token} = await post('create', {me: 0, seed: 772});
  const a = {code, token}, b = {code, token: (await post('join', {code, me: 1})).token};
  const before = (await post('start', a)).s;
  const issue = (player, type, value, status = 200) =>
    post('act', {...player, cmd: {type, value}}, status);
  const site = before.sites.length - 1;
  for (const [id, player] of [a, b].entries()) {
    const cost = MuHeritage.quote(before, before.nations[id], site);
    const result = await issue(player, 'dig', site);
    const n = result.s.nations[id];
    assert.equal(n.food, before.nations[id].food - cost.amount);
    assert.deepEqual(n.heritage.expedition, {site, until: cost.duration});
    await issue(player, 'dig', site, 409);
    await issue(player, 'interpret', site * 3, 409);
    assert.deepEqual((await post('state', player)).s, result.s);
  }
  for (let sec = 0; sec < 24; sec += 4) {
    advance(4000);
    await post('state', a);
    await post('state', b);
  }
  await issue(a, 'interpret', site * 3);
  const result = await issue(b, 'interpret', site * 3 + 1);
  const [own, other] = result.s.nations.map(n => n.heritage);
  assert.equal(own.finds[site].choice, 0);
  assert.equal(own.insight, 3);
  assert.equal(own.blueprint, false);
  assert.equal(other.finds[site].choice, 1);
  assert.equal(other.insight, 0);
  assert.equal(other.blueprint, true);
  await issue(a, 'interpret', site * 3, 409);
  await issue(b, 'dig', site, 409);
  assert.deepEqual((await post('state', a)).s, result.s);
  await post('leave', a);
  await post('leave', b);
  console.log('通过　联机考古出发、独立解读、奖励同步和重复提交检查');
}

/* A 与 B、B 与 C 分别结盟。C 看不到 A 发给 B 的信息，也不能获得自己
   入盟前的记录。通过 HTTP 核对整个响应，避免只在界面上隐藏消息。 */
async function checkAllies(post, advance) {
  const {code, token} = await post('create', {me: 0, seed: 772});
  const a = {code, token};
  const join = async me => ({code, token: (await post('join', {code, me})).token});
  const b = await join(1), c = await join(2);
  const act = (p, mode, value, http = 200) => post('ally', {...p, mode, value}, http);
  const send = (p, body, http = 200) => post('chat', {...p, ...body}, http);
  const read = p => post('state', p);
  await act(a, 'invite', 1, 409);
  await post('start', a);
  await act(a, 'invite', 0, 400);
  await act(a, 'invite', 7, 400);
  await act(a, 'invite', 5, 409);
  await send(a, {text: '无盟约'}, 409);
  await act(b, 'accept', 0, 409);
  const cRev = (await read(c)).rev;
  await act(a, 'invite', 1);
  await act(a, 'accept', 1, 409);
  await act(b, 'invite', 0, 409);
  assert.deepEqual((await read(b)).invitations, [{from: 0, to: 1}]);
  assert.deepEqual((await read(c)).invitations, []);
  assert.equal((await read(c)).rev, cRev);
  await act(b, 'reject', 0);
  await act(a, 'invite', 1);
  await act(a, 'cancel', 1);
  await act(b, 'accept', 0, 409);
  await act(a, 'invite', 1);
  const linked = await act(b, 'accept', 0);
  assert.equal(linked.s.alliances[0][1], true);
  assert.equal(linked.s.alliances[1][0], true);
  assert.deepEqual(linked.invitations, []);
  if (!mock) await post('act', {...a, cmd: {type: 'offer', value: 1}}, 409);

  for (const body of [{}, {text: '   '}, {text: 4}, {text: '字'.repeat(161)},
    {cell: -1}, {cell: 0.5}, {cell: '0'}, {cell: 99999}]) await send(a, body, 400);
  const secret = '东南会合 <b>先遣</b>';
  const msg = (await send(a, {text: secret, cell: 0, x: 44, y: 77, from: 2, name: '假地名'})).messages[0];
  assert.deepEqual(msg, {id: 1, time: 0, from: 0, text: secret, cell: 0});
  assert.deepEqual((await read(b)).messages, [msg]);
  await send(a, {text: '限流测试'}, 429);
  assert.ok(!JSON.stringify(await read(c)).includes(secret));
  assert.ok(!JSON.stringify(await post('peek', {code})).includes(secret));
  assert.ok(!JSON.stringify((await read(a)).s).includes(secret));
  const loc = (await send(b, {cell: 0})).messages.at(-1);
  assert.equal(loc.text, '');
  assert.equal(loc.cell, 0);
  await act(b, 'invite', 2);
  const later = await act(c, 'accept', 1);
  assert.deepEqual(later.messages, []);
  advance(1000);
  await send(a, {text: '只有直属盟友可见'});
  await send(b, {text: '分送两家'});
  assert.equal((await read(a)).messages.at(-1).text, '分送两家');
  assert.deepEqual((await read(c)).messages.map(m => m.text), ['分送两家']);
  await act(a, 'leave', 1);
  assert.deepEqual((await read(a)).messages, []);
  assert.ok(!(await read(b)).messages.some(m => m.from === 0));
  await act(a, 'invite', 1);
  await act(b, 'accept', 0);
  assert.deepEqual((await read(a)).messages, []);
  assert.ok(!(await read(b)).messages.some(m => m.from === 0));

  /* 托管席位仍可收件。主动离席、超时释放后，新玩家不继承邀请或消息。 */
  const d = await join(3);
  await act(b, 'invite', 3);
  advance(12000);
  await send(a, {text: '等你归队'});
  assert.equal((await read(b)).messages.at(-1).text, '等你归队');
  await post('leave', b);
  assert.deepEqual((await read(d)).invitations, []);
  assert.deepEqual((await read(a)).messages, []);
  const next = await join(1);
  assert.deepEqual((await read(next)).messages, []);
  assert.equal((await read(c)).s.alliances[1][2], false);
  await act(a, 'invite', 1);
  await act(next, 'accept', 0);
  assert.deepEqual((await read(next)).messages, []);
  for (let i = 0; i < 12; i++) {
    advance(10000);
    await read(a);
  }
  assert.equal((await read(a)).s.alliances[0][1], false);
  await post('leave', a);
}

/* 模拟主机时钟，验证 12 秒断线与 120 秒席位失效的边界，实际走本机 HTTP。 */
async function main() {
  if (!mock) checkConsent();
  let time = 0;
  const authority = createAuthority(atlas, nation, () => time);
  const advance = ms => { time += ms; authority.pulse(); };
  const server = makeServer(authority);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const headers = {'Content-Type': 'application/json', Origin: origin};
  async function post(action, body, status = 200) {
    const r = await fetch(origin + '/api/' + action, {method: 'POST', headers, body: JSON.stringify(body)});
    const reply = await r.json();
    assert.equal(r.status, status, action + ' ' + (reply.error || ''));
    assert.equal(reply.ok, status === 200);
    if (!reply.ok) assert.ok(reply.error);
    return reply;
  }
  const auth = ({code, token}) => ({code, token});
  const cmd = {type: 'focus', value: 1};
  try {
    if (!mock) await checkProjects(post, advance);
    await checkAllies(post, advance);
    const page = await fetch(origin);
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes('穆大陆'));
    assert.equal((await fetch(origin + '/mu-campaign/server.cjs')).status, 404);
    const cross = await fetch(origin + '/api/create', {method: 'POST',
      headers: {...headers, Origin: 'https://invalid.example'}, body: '{}'});
    assert.equal(cross.status, 403);
    await post('create', {me: 6}, 400);
    await post('create', {seed: 0, me: 0}, 400);
    await post('create', {junk: 'x'.repeat(4097)}, 413);
    const a = await post('create', {me: 0, seed: 92345});
    const {code} = a;
    assert.equal(a.host, true);
    assert.equal(a.seed, 92345);
    assert.match(code, /^[A-Z0-9]{6}$/);
    const peek = await post('peek', {code: code.toLowerCase()});
    assert.equal(peek.token, undefined);
    assert.equal(peek.s, undefined);
    assert.deepEqual(peek.players, [0]);
    assert.deepEqual(peek.alive, [0, 1, 2, 3, 4, 5]);
    await post('join', {code, me: 0}, 409);
    await post('state', {code, token: 'invalid'}, 403);
    await post('act', {...auth(a), cmd}, 409);

    /* 两个客户端同时申请一席，只有一个应成功。 */
    const race = await Promise.all([1, 2].map(async () => {
      const response = await fetch(origin + '/api/join', {
        method: 'POST', headers, body: JSON.stringify({code, me: 1})
      });
      return response.json();
    }));
    assert.equal(race.filter(x => x.ok).length, 1);
    const b = race.find(x => x.ok);
    assert.ok(!JSON.stringify(b).includes(a.token));
    assert.equal(b.host, false);
    await post('start', auth(b), 403);
    advance(1000);
    assert.equal((await post('state', auth(a))).s.time, 0);
    const start = await post('start', auth(a));
    assert.deepEqual(start.players, [0, 1]);
    assert.ok(start.started);
    assert.deepEqual(start.s.nations.map(n => n.reserved), [true, true, false, false, false, false]);
    assert.equal(start.s.nations[2].cpu, true);
    const before = await post('state', auth(a));
    await post('act', {...auth(b), cmd: {type: 'invalid', value: 3}}, 409);
    if (!mock) {
      /* 格式错误返回 400，格式正确但本局尚不允许的决定返回 409。
         两种拒绝都不得改变他人的状态、研究进度或遗址。 */
      for (const [type, limit, lower] of [
        ['planCraft', nation.craft.length, -1], ['planTech', nation.tech.length, -1],
        ['dig', before.s.sites.length, 0], ['interpret', before.s.sites.length * 3, 0]
      ]) {
        for (const value of [lower - 1, limit, '0', 0.25, null]) {
          await post('act', {...auth(b), cmd: {type, value}}, 400);
        }
      }
      await post('act', {...auth(b), cmd: {type: 'planTech', value: 11}}, 409);
      await post('act', {...auth(b), cmd: {type: 'interpret', value: 0}}, 409);
    }
    assert.deepEqual((await post('state', auth(a))).s, before.s);
    const after = await post('act', {...auth(b), me: 0, cmd});
    assert.equal(after.me, 1);
    assert.ok(after.rev > before.rev);
    assert.deepEqual((await post('state', auth(a))).s, after.s);
    assert.equal(after.s.nations[1].focus, 1);
    assert.equal(after.s.nations[0].focus, before.s.nations[0].focus);

    if (!mock) {
      /* 两名玩家读取同一份研究计划，确认主机按凭证确定实际执行国。 */
      const plan = value => post('act', {...auth(b), me: 0, cmd: {type: 'planCraft', value}});
      const route = await plan(6);
      assert.equal(route.s.nations[1].craftGoal, 6);
      assert.equal(route.s.nations[1].craft, 1, '纺织计划应先安排磨制石斧');
      assert.equal(route.s.nations[0].craftGoal, before.s.nations[0].craftGoal);
      assert.deepEqual((await post('state', auth(a))).s, route.s);
      assert.equal((await plan(-1)).s.nations[1].craftGoal, -1);
    }

    advance(999);
    assert.equal((await post('state', auth(b))).s.time, 0);
    advance(1);
    const running = await post('state', auth(b));
    assert.equal(running.s.time, 1);
    if (!mock) {
      assert.ok(running.s.nations.every(n => n.stage === 0 && n.land === 1),
        '开局第一秒应由六个原始部落各占一地');
      assert.equal(running.s.owners.filter(id => id === -1).length, running.s.owners.length - 6);
    }
    assert.equal(running.s.nations[1].cpu, false);
    assert.equal(running.s.nations[2].cpu, true);
    const c = await post('join', {code, me: 2});
    assert.equal(c.s.nations[2].cpu, false);
    await post('leave', auth(c));
    await post('state', auth(c), 403);
    assert.equal((await post('state', auth(b))).s.nations[2].cpu, true);
    advance(11000);
    const transferred = await post('state', auth(b));
    assert.ok(transferred.host);
    assert.deepEqual(transferred.players, [1]);
    assert.deepEqual(transferred.seats, [0, 1]);
    assert.equal(transferred.s.nations[0].cpu, true);
    assert.equal(transferred.s.nations[0].reserved, true);
    await post('join', {code, me: 0}, 409);
    const rejoined = await post('state', auth(a));
    assert.equal(rejoined.host, false);
    assert.equal(rejoined.s.nations[0].cpu, false);
    await post('leave', auth(a));
    await post('leave', auth(b));
    await post('peek', {code}, 404);

    /* 在大厅等待中断线，应能交棒、释放席位、再开局。 */
    const old = await post('create', {me: 2, seed: 73});
    advance(2000);
    const other = await post('join', {code: old.code, me: 4});
    for (let n = 0; n < 11; n++) {
      advance(10000);
      assert.equal((await post('state', auth(other))).host, true);
    }
    advance(7999);
    assert.deepEqual((await post('state', auth(other))).seats, [2, 4]);
    advance(1);
    await post('state', auth(old), 403);
    assert.equal((await post('state', auth(other))).s.nations[2].reserved, false);
    const fresh = await post('join', {code: old.code, me: 2});
    assert.notEqual(fresh.token, old.token);
    assert.equal((await post('start', auth(other))).started, true);
    advance(120000);
    await post('peek', {code: old.code}, 404);
    console.log((mock ? '固定局面' : '真实地图与国家模拟') + '通过局域网入座、授权、同步、盟约、私聊、坐标、断线接管、重连和释放测试。');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
