/* 局域网主机。浏览器只提交国家决策，同一房间的地图、时钟与模拟状态只在这里推进。
   直接运行 node mu-campaign/server.cjs [端口]，仅需 Node.js 18 或更新版本。 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {promisify} = require('node:util');
const {gzip, constants} = require('node:zlib');
const compress = promisify(gzip);

const SECOND = 1000, OFFLINE = 12 * SECOND, RELEASE = 120 * SECOND;
const ROOM_LIMIT = 24, MAX_BODY = 4096;
const GZIP_MIN = 8 * 1024;
const CHAT_LENGTH = 160, CHAT_HISTORY = 60;
const IDS = [0, 1, 2, 3, 4, 5];
const ENTRY = path.join(__dirname, '..', '穆大陆三大战役-RTS.html');
const record = obj => obj !== null && typeof obj === 'object' && !Array.isArray(obj);
class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(condition, status, message) {
  if (!condition) throw new RequestError(status, message);
}

/* 分别验证指令格式和当前局面。研究计划允许用 -1 撤销，考古解读
   将遗址下标与三个选项合成一个编号，均按本局实际列表限制边界。 */
function checkCommand(cmd, s, nation) {
  check(record(cmd) && typeof cmd.type === 'string', 400, '决策格式无效。');
  const {type, value} = cmd;
  if (type === 'planCraft' || type === 'planTech') {
    const list = type === 'planCraft' ? nation.craft : nation.tech;
    check(Array.isArray(list) && Number.isInteger(value) && value >= -1 && value < list.length, 400, '研究计划编号无效。');
  } else if (type === 'dig' || type === 'interpret') {
    const limit = (s.sites?.length ?? 0) * (type === 'dig' ? 1 : 3);
    check(Number.isInteger(value) && value >= 0 && value < limit, 400, '考古项目编号无效。');
  }
}

/* 房间码可口述。它仅用于找到房间，实际操作权来自每席独立的随机凭证。 */
function roomCode(rooms) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({length: 6}, () => chars[crypto.randomInt(chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

/* 盟约对局内公开。邀约和消息属于席位，从未写入广播给所有人的模拟状态。
   收件箱在发送时分发，后入盟者不会得到历史副本。解约后清走旧盟友的副本，
   再次缔约或更换席位也不会重新显示过去收取的消息。 */
function revoke(room, a, b) {
  const links = room.s.alliances;
  links[a][b] = links[b][a] = false;
  for (const [id, other] of [[a, b], [b, a]]) {
    const p = room.seats.get(id);
    if (p) p.messages = links[id].some(Boolean) ? p.messages.filter(m => m.from !== other) : [];
  }
}
function pruneRelations(room) {
  const live = new Set(room.s.owners);
  const present = id => live.has(id) && room.seats.has(id);
  room.invitations = room.invitations.filter(inv => !room.s.end && present(inv.from) && present(inv.to));
  for (const id of IDS) {
    if (present(id)) continue;
    for (const other of IDS) if (room.s.alliances[id][other]) revoke(room, id, other);
  }
}

function ally(room, p, {value: id, mode}, nation) {
  const me = p.id, q = room.seats.get(id), links = room.s.alliances;
  check(IDS.includes(id) && id !== me, 400, '请选择另一个国家。');
  check(q && room.s.owners.includes(id), 409, '该国已离席或不再独立。');
  check(['invite', 'accept', 'reject', 'cancel', 'leave'].includes(mode), 400, '无效的盟约操作。');
  if (mode === 'leave') {
    check(links[me][id], 409, '双方没有盟约。');
    revoke(room, me, id);
    room.rev++;
    return;
  }
  check(!links[me][id], 409, '双方已有盟约。');
  if (mode === 'invite' || mode === 'accept') check(q.online, 409, '请等对方重新上线后再结盟。');
  const index = room.invitations.findIndex(inv =>
    (inv.from === me && inv.to === id) || (inv.from === id && inv.to === me));
  if (mode === 'invite') {
    check(index === -1, 409, '双方已有待答复的邀请。');
    room.invitations.push({from: me, to: id});
  } else {
    const inv = room.invitations[index];
    check(inv && inv.from === (mode === 'cancel' ? me : id), 409, '没有对应的待处理邀请。');
    room.invitations.splice(index, 1);
    if (mode === 'accept') {
      links[me][id] = links[id][me] = true;
      nation.ceasefire(room.s);
      room.rev++;
      return;
    }
  }
  /* 只有相关玩家的轮询需要刷新，旁观者收不到邀请或私聊的变动通知。 */
  p.privateRev++;
  q.privateRev++;
}

function chat(room, p, body, time) {
  const raw = body.text === undefined ? '' : body.text, cell = body.cell ?? null;
  check(typeof raw === 'string' && Array.from(raw).length <= CHAT_LENGTH,
    400, '盟友消息最多 ' + CHAT_LENGTH + ' 字。');
  /* 忽略客户端提供的署名、地名和经纬度。只传已生成地图的格号，
     客户端用同一粒种子查出坐标，并按纯文本显示自由输入的内容。 */
  const text = raw.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim();
  check(cell === null || (Number.isInteger(cell) && cell >= 0 && room.world.cells[cell]?.id === cell),
    400, '请在当前大陆选择有效地格。');
  check(text || cell !== null, 400, '请填写文字或附上地格。');
  const recipients = [...room.seats.values()].filter(q => room.s.alliances[p.id][q.id]);
  check(recipients.length, 409, '结盟后才能发送盟友消息。');
  check(time - p.lastChat >= SECOND, 429, '每秒最多发送一条消息。');
  p.lastChat = time;
  const packet = {id: ++room.chatId, from: p.id, time: room.s.time, text, cell};
  for (const q of [p, ...recipients]) {
    q.messages.push(packet);
    if (q.messages.length > CHAT_HISTORY) q.messages.shift();
    q.privateRev++;
  }
}

function createAuthority(atlas, nation, now = () => performance.now()) {
  const rooms = new Map();
  const online = room => [...room.seats.values()].filter(p => p.online).map(p => p.id);

  /* 房主离线也不能卡住开局。按入座顺序交接给在线玩家，旧房主重连不会抢回权限。 */
  function reconcile(room, time) {
    for (const p of room.seats.values()) {
      const age = time - p.seen;
      if (p.online && age >= OFFLINE) {
        p.online = false;
        room.s.nations[p.id].cpu = true;
        room.rev++;
      }
      if (age >= RELEASE) {
        room.seats.delete(p.id);
        room.rev++;
      }
    }
    /* 离线转电脑和释放席位是两件事。保留期间由模拟层保护国家主权，
       只有主动离开或超过重连时限，电脑才有权决定是否并入其他国家。 */
    for (const n of room.s.nations) n.reserved = room.seats.has(n.id);
    pruneRelations(room);
    if (!room.seats.get(room.host)?.online) room.host = online(room)[0];
    if (!room.seats.size) rooms.delete(room.code);
  }

  /* 只按主机单调时钟整秒推进，轮询频率不影响游戏速度。
     电脑从休眠唤醒最多补五秒，避免离线数小时后一帧补算整局。 */
  function advance(room, time) {
    if (room.started && !room.s.end) {
      room.tickAt = Math.max(room.tickAt, time - 5 * SECOND);
      while (room.tickAt + SECOND <= time && !room.s.end) {
        room.tickAt += SECOND;
        reconcile(room, room.tickAt);
        if (!room.seats.size) return;
        nation.tick(room.s, room.world, online(room));
        room.rev++;
      }
    }
    reconcile(room, time);
  }
  function pulse() {
    const time = now();
    for (const room of rooms.values()) advance(room, time);
  }
  function summary(room) {
    return {
      ok: true, code: room.code, rev: room.rev, seed: room.seed,
      started: room.started, ended: !!room.s.end, players: online(room),
      seats: [...room.seats.keys()], alive: IDS.filter(id => room.s.owners.includes(id))
    };
  }
  function snapshot(room, p) {
    const invitations = room.invitations.filter(inv => inv.from === p.id || inv.to === p.id);
    return {...summary(room), rev: room.rev + p.privateRev, me: p.id, token: p.token,
      host: room.host === p.id, invitations, messages: p.messages, s: room.s};
  }
  function claim(room, id, time) {
    check(IDS.includes(id), 400, '请选择一个政体。');
    check(!room.s.end, 409, '本局已结束，请另建房间。');
    check(!room.seats.has(id), 409, '该政体已由其他玩家接管或正在等待重连。');
    check(room.s.owners.includes(id), 409, '该政体已并入其他国家。');
    const p = {id, token: crypto.randomBytes(24).toString('hex'), seen: time, online: true,
      privateRev: 0, messages: [], lastChat: -Infinity};
    room.seats.set(id, p);
    room.s.nations[id].cpu = false;
    room.rev++;
    reconcile(room, time);
    return snapshot(room, p);
  }

  /* 所有改动在一次同步调用中完成，避免两个请求抢到同一个席位。
     登陆后仅使用主机保存的席位编号，拒绝由客户端指定实际执行者。 */
  function dispatch(action, body) {
    const time = now();
    check(record(body), 400, '请求需要 JSON 对象。');
    if (action === 'create') {
      check(IDS.includes(body.me), 400, '请选择一个政体。');
      check(rooms.size < ROOM_LIMIT, 429, '主机房间已满，请稍后再试。');
      const seed = body.seed ?? crypto.randomInt(1, 0x100000000);
      check(Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff, 400, '地图种子应为 1 至 4294967295 的整数。');
      const world = atlas.generate(seed);
      const room = {code: roomCode(rooms), seed, world, s: nation.create(world),
        started: false, seats: new Map(), rev: 0, tickAt: time, invitations: [], chatId: 0};
      room.s.alliances = IDS.map(() => IDS.map(() => false));
      for (const n of room.s.nations) n.cpu = true;
      const reply = claim(room, body.me, time);
      rooms.set(room.code, room);
      return reply;
    }
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const room = rooms.get(code);
    if (room) advance(room, time);
    check(rooms.has(code), 404, '房间不存在或已关闭，请检查房间码。');
    if (action === 'peek') return summary(room);
    if (action === 'join') return claim(room, body.me, time);
    const p = [...room.seats.values()].find(seat => seat.token === body.token);
    check(p, 403, '席位凭证已失效，请重新加入。');
    if (action === 'leave') {
      room.seats.delete(p.id);
      room.s.nations[p.id].cpu = true;
      room.rev++;
      reconcile(room, time);
      return {ok: true};
    }
    p.seen = time;
    if (!p.online) {
      p.online = true;
      room.s.nations[p.id].cpu = false;
      room.rev++;
      reconcile(room, time);
    }
    if (action === 'start') {
      check(room.host === p.id, 403, '只有房主可以开局。');
      if (!room.started) {
        room.started = true;
        room.tickAt = time;
        room.rev++;
      }
    } else if (['act', 'ally', 'chat'].includes(action)) {
      check(room.started && !room.s.end, 409, '对局尚未开始或已结束。');
      check(room.s.owners.includes(p.id), 409, '本国已并入其他政体，只可观战。');
      if (action !== 'act') {
        if (action === 'ally') ally(room, p, body, nation);
        else chat(room, p, body, time);
        return snapshot(room, p);
      }
      checkCommand(body.cmd, room.s, nation);
      /* 对副本执行，确保被模拟层拒绝的指令不会留下局部改变。 */
      const next = structuredClone(room.s);
      const reason = nation.act(next, room.world, p.id, body.cmd);
      check(reason === '', 409, typeof reason === 'string' ? reason : '该决策不可用。');
      room.s = next;
      pruneRelations(room);
      room.rev++;
    } else check(action === 'state', 404, '找不到该操作。');
    return snapshot(room, p);
  }
  return {pulse, dispatch};
}

/* 只接受本机和内网的 IPv4 请求。限定网页来源及 Host，避免其他网站代发同机决策。
   不提供通用文件目录，也不将凭证放入网址或请求日志。 */
function localIPv4(ip) {
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip);
}
function addresses() {
  return [...new Set(Object.values(os.networkInterfaces()).flat()
    .filter(n => n && !n.internal && n.family === 'IPv4' && localIPv4(n.address))
    .map(n => n.address))];
}
function readBody(req) {
  check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''), 415, '请使用 JSON 请求。');
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('error', reject);
    req.on('data', chunk => {
      size += chunk.length;
      if (size <= MAX_BODY) chunks.push(chunk);
      else reject(new RequestError(413, '请求内容过大。'));
    });
    req.on('end', () => {
      if (size > MAX_BODY) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new RequestError(400, 'JSON 内容无法读取。')); }
    });
  });
}
/* 只对明确支持 gzip 的客户端协商压缩。未声明、通配符、无效权重和
   显式拒绝一律保留原始 JSON，避免旧客户端读到无法识别的二进制流。 */
function acceptsGzip(header = '') {
  let supported = false;
  for (const entry of header.split(',')) {
    const [name, ...params] = entry.trim().split(';');
    if (name.trim().toLowerCase() !== 'gzip') continue;
    if (params.length) {
      const match = /^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/i.exec(params.join(';').trim());
      if (!match || Number(match[1]) === 0) return false;
    }
    supported = true;
  }
  return supported;
}

function makeServer(authority, html = fs.readFileSync(ENTRY)) {
  const hosts = new Set(['localhost', '127.0.0.1', ...addresses()]);
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    try {
      const {host = '', origin} = req.headers;
      check(localIPv4(req.socket.remoteAddress) && hosts.has(host.split(':')[0].toLowerCase()),
        403, '仅支持本机或局域网连接。');
      check(!origin || origin === 'http://' + host, 403, '请从主机提供的游戏地址进入。');
      const route = req.url.split('?')[0];
      if ((req.method === 'GET' || req.method === 'HEAD') && (route === '/' || route === '/index.html')) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(html);
      }
      if (req.method === 'GET' && route === '/favicon.ico') {
        res.statusCode = 204;
        return res.end();
      }
      check(req.method === 'POST' && /^\/api\/(create|peek|join|state|start|leave|act|ally|chat)$/.test(route),
        404, '未找到该资源。');
      const input = await readBody(req);
      const result = authority.dispatch(route.slice(5), input);
      /* 先序列化当前席位的完整快照，再交给后台压缩，避免主机继续推进时
         混入下一秒的数据。小于 8 KiB 的短回复直接发送，节约调度成本。 */
      const body = JSON.stringify(result);
      if (result.s && Buffer.byteLength(body) >= GZIP_MIN) {
        res.setHeader('Vary', 'Accept-Encoding');
        if (acceptsGzip(req.headers['accept-encoding'])) {
          const zipped = await compress(body, {level: constants.Z_BEST_SPEED});
          res.setHeader('Content-Encoding', 'gzip');
          return res.end(zipped);
        }
      }
      res.end(body);
    } catch (e) {
      const known = e instanceof RequestError;
      if (!known) console.error('处理请求时发生异常', e);
      res.statusCode = known ? e.status : 500;
      res.end(JSON.stringify({ok: false, error: known ? e.message : '主机处理失败，请稍后重试。'}));
    }
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  return server;
}

function launch() {
  const port = Number(process.argv[2] || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('端口需为 1 至 65535 的整数。');
  require('./atlas.js');
  require('./heritage.js');
  require('./nation.js');
  const authority = createAuthority(globalThis.MuAtlas, globalThis.MuNation);
  const server = makeServer(authority);
  server.on('error', e => {
    console.error(e.code === 'EADDRINUSE' ? '端口已占用。可在终端运行 node mu-campaign/server.cjs ' +
      (port === 65535 ? 8787 : port + 1) + ' 更换端口。' : '启动失败 ' + e.message);
    process.exitCode = 1;
  });
  server.listen(port, '0.0.0.0', () => {
    const timer = setInterval(authority.pulse, 200);
    server.on('close', () => clearInterval(timer));
    console.log('\n穆大陆  ·  局域网主机\n');
    console.log('本机打开    http://127.0.0.1:' + port + '/');
    const ips = addresses();
    for (const ip of ips) console.log('同网玩家    http://' + ip + ':' + port + '/');
    if (!ips.length) console.log('当前仅可本机游玩。接入局域网后重新启动。');
    console.log('\n在网页创建房间，将对应的同网地址及房间码发给队友。');
    console.log('仅用于可信局域网。对局保存在内存中，关闭本窗口或按 Ctrl+C 将结束所有房间。');
  });
}

module.exports = {createAuthority, makeServer};
if (require.main === module) launch();
