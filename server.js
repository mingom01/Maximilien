// SEFAED — 정적 파일 + 온라인 방 서버 (의존성 없음, Node 18+)
// 실행: node server.js  →  http://localhost:8290
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Sim } from './shared/sim.js';
import { HEROES, HERO } from './shared/data.js';
import { MAP_IDS } from './shared/maps.js';

const PORT = Number(process.env.PORT) || 8290;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const TICK = 1000 / 30;
// 테스트용: LAG_MS=120 이면 받는 쪽·보내는 쪽에 각각 절반씩 지연을 넣는다
const LAG = Number(process.env.LAG_MS) || 0, later = (f) => (LAG ? setTimeout(f, LAG / 2 + Math.random() * LAG * 0.15) : f());
const lanIPs = () => Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || p.includes('..') || p.split('/').some((x) => x.startsWith('.')) || ['/server.js', '/package.json', '/render.yaml', '/README.md', '/start.bat'].includes(p)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

/* ---------- 최소 WebSocket ---------- */
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function encodeFrame(str) {
  const payload = Buffer.from(str, 'utf8'), len = payload.length; let head;
  if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
  else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  head[0] = 0x81; return Buffer.concat([head, payload]);
}
class Client {
  constructor(socket) {
    this.socket = socket; this.buf = Buffer.alloc(0); this.alive = true; this.room = null; this.pid = 0; this.name = '플레이어'; this.hero = 'veyla'; this.team = 'A'; this.frag = null;
    socket.on('data', (d) => this.onData(d)); socket.on('close', () => this.onClose()); socket.on('error', () => this.onClose());
  }
  send(obj) { if (LAG) { const o = obj; later(() => this.send0(o)); return; } this.send0(obj); }
  send0(obj) { if (!this.alive) return; try { this.socket.write(typeof obj === 'string' ? encodeFrame(obj) : encodeFrame(JSON.stringify(obj))); } catch (e) { /* */ } }
  onData(d) {
    this.buf = Buffer.concat([this.buf, d]);
    if (this.buf.length > 1 << 18) { this.close(); return; }
    for (;;) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0], b1 = this.buf[1], opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      const maskLen = masked ? 4 : 0;
      if (this.buf.length < off + maskLen + len) return;
      const mask = masked ? this.buf.slice(off, off + 4) : null;
      let payload = this.buf.slice(off + maskLen, off + maskLen + len);
      if (masked) { payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]; }
      this.buf = this.buf.slice(off + maskLen + len);
      if (opcode === 8) { this.close(); return; }
      if (opcode === 9) { const h = Buffer.alloc(2); h[0] = 0x8a; h[1] = payload.length; this.socket.write(Buffer.concat([h, payload])); continue; }
      const fin = (b0 & 0x80) !== 0;
      if (opcode === 1 || opcode === 0) {
        if (opcode === 1) this.frag = []; else if (!this.frag) continue;
        this.frag.push(payload); if (!fin) continue;
        const whole = Buffer.concat(this.frag); this.frag = null;
        let msg; try { msg = JSON.parse(whole.toString('utf8')); } catch (e) { continue; }
        later(() => { try { handle(this, msg); } catch (e) { console.error(e); } });
      }
    }
  }
  close() { if (!this.alive) return; try { this.socket.end(Buffer.from([0x88, 0x00])); } catch (e) { /* */ } this.onClose(); }
  onClose() { if (!this.alive) return; this.alive = false; leaveRoom(this); try { this.socket.destroy(); } catch (e) { /* */ } }
}
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true); new Client(socket);
});

/* ---------- 방 ---------- */
const rooms = new Map();
const cleanName = (s) => String(s || '').replace(/[<>&"'`]/g, '').trim().slice(0, 10) || '플레이어';
const cap = (room) => (room.cfg.mode === '2v2' ? 2 : 1);
function genCode() { let c; do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(c)); return c; }
function sendRoom(room) {
  const members = [...room.clients].map((c) => ({ id: c.pid, name: c.name, hero: c.hero, team: c.team }));
  for (const c of room.clients) c.send({ t: 'room', code: room.code, you: c.pid, host: room.host === c, cfg: room.cfg, members, playing: !!room.sim });
}
function pickTeam(room) { const a = [...room.clients].filter((c) => c.team === 'A').length, b = room.clients.size - a; return a <= b ? 'A' : 'B'; }
function joinRoom(c, room) {
  c.room = room; c.pid = room.nextPid++; c.team = pickTeam(room); room.clients.add(c); if (!room.host) room.host = c; sendRoom(room);
}
function leaveRoom(c) {
  const room = c.room; if (!room) return; c.room = null; room.clients.delete(c);
  if (room.sim) room.sim.makeBot(c.pid);
  if (!room.clients.size) { clearInterval(room.timer); rooms.delete(room.code); return; }
  if (room.host === c) room.host = [...room.clients][0];
  sendRoom(room);
}
function startGame(room) {
  const n = cap(room), sim = new Sim({ map: room.cfg.map === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : room.cfg.map, mode: room.cfg.mode, win: room.cfg.win, diff: 'normal' });
  const cnt = { A: 0, B: 0 };
  for (const c of room.clients) { if (cnt[c.team] >= n) c.team = c.team === 'A' ? 'B' : 'A'; if (cnt[c.team] >= n) { c.spect = true; continue; } c.spect = false; cnt[c.team]++; sim.addPlayer({ id: c.pid, name: c.name, hero: c.hero, team: c.team }); }
  let bid = 900;
  for (const team of ['A', 'B']) while (cnt[team] < n) { cnt[team]++; const h = HEROES[Math.floor(Math.random() * HEROES.length)]; sim.addPlayer({ id: bid++, name: h.name + ' 봇', hero: h.id, team, bot: true }); }
  room.sim = sim; room.overT = 0; sim.start();
  for (const c of room.clients) c.send({ t: 'start', cfg: sim.cfg, roster: sim.roster(), you: c.pid, spect: !!c.spect });
  room.last = Date.now();
  clearInterval(room.timer);
  room.timer = setInterval(() => tick(room), TICK);
}
function tick(room) {
  const sim = room.sim; if (!sim) return;
  const now = Date.now(); let dt = (now - room.last) / 1000; room.last = now; if (dt > 0.1) dt = 0.1;
  sim.step(dt);
  const msg = JSON.stringify({ t: 's', s: sim.snapshot(), e: sim.drain(), r: sim.roster().some((p) => p.bot) ? sim.roster() : undefined });
  for (const c of room.clients) c.send(msg);
  if (sim.phase === 'over') { room.overT += dt; if (room.overT > 9) { room.sim = null; clearInterval(room.timer); sendRoom(room); } }
}
function handle(c, m) {
  const room = c.room;
  switch (m.t) {
    case 'create': {
      if (room) leaveRoom(c);
      c.name = cleanName(m.name); if (HERO[m.hero]) c.hero = m.hero;
      if (rooms.size >= 300) return c.send({ t: 'err', m: '서버에 방이 너무 많습니다. 잠시 후 다시 시도하세요.' });
      const r = { code: genCode(), clients: new Set(), host: null, nextPid: 1, cfg: { mode: '1v1', map: 'hall', win: 5 }, sim: null, timer: null };
      rooms.set(r.code, r); joinRoom(c, r); break;
    }
    case 'join': {
      if (room) leaveRoom(c);
      const r = rooms.get(String(m.code || '').trim());
      if (!r) return c.send({ t: 'err', m: '방을 찾을 수 없습니다.' });
      if (r.clients.size >= 4) return c.send({ t: 'err', m: '방이 가득 찼습니다.' });
      if (r.sim) return c.send({ t: 'err', m: '게임이 진행 중입니다. 잠시 후 다시 시도하세요.' });
      c.name = cleanName(m.name); if (HERO[m.hero]) c.hero = m.hero; joinRoom(c, r); break;
    }
    case 'leave': leaveRoom(c); break;
    case 'hero': if (room && !room.sim && HERO[m.hero]) { c.hero = m.hero; sendRoom(room); } break;
    case 'team': if (room && !room.sim) { c.team = c.team === 'A' ? 'B' : 'A'; sendRoom(room); } break;
    case 'cfg': if (room && room.host === c && !room.sim) {
      if (m.mode === '1v1' || m.mode === '2v2') room.cfg.mode = m.mode;
      if (MAP_IDS.includes(m.map) || m.map === 'random') room.cfg.map = m.map;
      if ([3, 5, 7].includes(+m.win)) room.cfg.win = +m.win;
      sendRoom(room);
    } break;
    case 'start': if (room && room.host === c && !room.sim) startGame(room); break;
    case 'in': if (room && room.sim && !c.spect) room.sim.setInput(c.pid, m); break;
  }
}
server.listen(PORT, () => { console.log('SEFAED  http://localhost:' + PORT); for (const ip of lanIPs()) console.log('  같은 와이파이: http://' + ip + ':' + PORT); });
