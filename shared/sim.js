// SEFAED — 권위 시뮬레이션 (서버·싱글 공용). 입력 → 이동·사격·스킬·라운드·봇
import { HERO, HEROES, DIFFS } from './data.js';
import { getMap } from './maps.js';

export const GRAV = 24, JUMPV = 8.6, STEP = 0.55;
export const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const eyeY = (p) => p.y + p.h * 0.88;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const r2 = (v) => Math.round(v * 100) / 100;

/* ---------- 충돌 ---------- */
export function hitBox(cols, x, y, z, r, h, team) {
  for (let i = 0; i < cols.length; i++) {
    const b = cols[i];
    if (b.team && b.team === team) continue;
    if (x + r > b.x0 && x - r < b.x1 && y + h > b.y0 && y < b.y1 && z + r > b.z0 && z - r < b.z1) return b;
  }
  return null;
}
export function moveBody(p, dx, dy, dz, cols) {
  const r = p.r, h = p.h, team = p.team, E = 0.001;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.3));
  dx /= n; dy /= n; dz /= n;
  const g0 = p.ground; p.ground = false; p.hitWall = false;
  for (let i = 0; i < n; i++) {
    if (dx) {
      const nx = p.x + dx, b = hitBox(cols, nx, p.y, p.z, r, h, team);
      if (!b) p.x = nx;
      else if (g0 && b.y1 - p.y <= STEP && b.y1 > p.y && !hitBox(cols, nx, b.y1 + E, p.z, r, h, team)) { p.y = b.y1 + E; p.x = nx; }
      else { const ox = p.x; p.x = dx > 0 ? b.x0 - r - E : b.x1 + r + E; if (hitBox(cols, p.x, p.y, p.z, r, h, team)) p.x = ox; p.vx = 0; p.hitWall = true; }
    }
    if (dz) {
      const nz = p.z + dz, b = hitBox(cols, p.x, p.y, nz, r, h, team);
      if (!b) p.z = nz;
      else if (g0 && b.y1 - p.y <= STEP && b.y1 > p.y && !hitBox(cols, p.x, b.y1 + E, nz, r, h, team)) { p.y = b.y1 + E; p.z = nz; }
      else { const oz = p.z; p.z = dz > 0 ? b.z0 - r - E : b.z1 + r + E; if (hitBox(cols, p.x, p.y, p.z, r, h, team)) p.z = oz; p.vz = 0; p.hitWall = true; }
    }
    if (dy) {
      const ny = p.y + dy, b = hitBox(cols, p.x, ny, p.z, r, h, team);
      if (!b) p.y = ny;
      else { const oy = p.y; if (dy < 0) { p.y = b.y1 + E; p.ground = true; } else p.y = b.y0 - h - E; if (hitBox(cols, p.x, p.y, p.z, r, h, team)) { p.y = oy; if (dy < 0) p.ground = true; } p.vy = 0; }
    }
  }
}
// 한 플레이어의 이동 물리 (클라 예측에서도 그대로 사용)
export function stepMove(p, inp, dt, world) {
  if (!p.alive) return;
  if (p.dashT > 0) {
    p.dashT -= dt; p.vx = p.dvx; p.vy = p.dvy; p.vz = p.dvz;
    moveBody(p, p.vx * dt, p.vy * dt, p.vz * dt, world.cols);
    if (p.hitWall && p.dashT > 0.05) p.dashT = 0.05;
    if (p.dashT <= 0) { p.vx *= 0.3; p.vz *= 0.3; p.vy = Math.min(p.vy, 3) * 0.4; }
    return;
  }
  let wx = 0, wz = 0;
  if (!p.frz) {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), mx = inp.mx || 0, mz = inp.mz || 0;
    wx = -s * mz + c * mx; wz = -c * mz - s * mx;
    const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  }
  const sp = p.spd;
  if (p.ground) {
    const tx = wx * sp, tz = wz * sp, ddx = tx - p.vx, ddz = tz - p.vz, d = Math.hypot(ddx, ddz), a = 70 * dt;
    if (d <= a) { p.vx = tx; p.vz = tz; } else { p.vx += ddx / d * a; p.vz += ddz / d * a; }
    if (inp.jump && !p.frz) { p.vy = JUMPV; p.ground = false; }
  } else if (wx || wz) {
    const a = 16 * dt, cur = p.vx * wx + p.vz * wz;
    if (cur < sp) { const add = Math.min(a, sp - cur); p.vx += wx * add; p.vz += wz * add; }
  }
  if (p.fly) { if (inp.jump) p.vy += (7 - p.vy) * Math.min(1, 8 * dt); else p.vy += (-1.5 - p.vy) * Math.min(1, 4 * dt); }
  else {
    p.vy -= GRAV * dt;
    if (p.glide && inp.jump && p.vy < -2.2) p.vy = -2.2;
    if (p.vy < -40) p.vy = -40;
  }
  const wasG = p.ground;
  moveBody(p, p.vx * dt, p.vy * dt, p.vz * dt, world.cols);
  if (p.ground && world.pads) for (const pd of world.pads) {
    if (Math.abs(p.y - pd.y) < 0.4 && Math.hypot(p.x - pd.x, p.z - pd.z) < pd.r) { p.vx = pd.v[0]; p.vy = pd.v[1]; p.vz = pd.v[2]; p.ground = false; p.padEv = true; break; }
  }
  p.landed = !wasG && p.ground;
}

/* ---------- 광선 ---------- */
function rayAABB(ox, oy, oz, dx, dy, dz, b) {
  let t0 = 0, t1 = Infinity, ta, tb, s;
  if (Math.abs(dx) < 1e-9) { if (ox < b.x0 || ox > b.x1) return Infinity; } else { ta = (b.x0 - ox) / dx; tb = (b.x1 - ox) / dx; if (ta > tb) { s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return Infinity; }
  if (Math.abs(dy) < 1e-9) { if (oy < b.y0 || oy > b.y1) return Infinity; } else { ta = (b.y0 - oy) / dy; tb = (b.y1 - oy) / dy; if (ta > tb) { s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return Infinity; }
  if (Math.abs(dz) < 1e-9) { if (oz < b.z0 || oz > b.z1) return Infinity; } else { ta = (b.z0 - oz) / dz; tb = (b.z1 - oz) / dz; if (ta > tb) { s = ta; ta = tb; tb = s; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return Infinity; }
  return t0;
}
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz, tc = lx * dx + ly * dy + lz * dz;
  if (tc < 0) return Infinity;
  const d2 = lx * lx + ly * ly + lz * lz - tc * tc; if (d2 > r * r) return Infinity;
  return Math.max(0, tc - Math.sqrt(r * r - d2));
}
export function rayWorld(cols, o, d, max, team) {
  let best = max, bb = null;
  for (let i = 0; i < cols.length; i++) { const b = cols[i]; if (b.team && b.team === team) continue; const t = rayAABB(o[0], o[1], o[2], d[0], d[1], d[2], b); if (t < best) { best = t; bb = b; } }
  return { t: best, b: bb };
}
function rayPlayer(o, d, p, pad) {
  pad = pad || 0;
  const tb = rayAABB(o[0], o[1], o[2], d[0], d[1], d[2], { x0: p.x - p.r - pad, x1: p.x + p.r + pad, y0: p.y - pad, y1: p.y + p.h * 0.72, z0: p.z - p.r - pad, z1: p.z + p.r + pad });
  const th = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], p.x, p.y + p.h * 0.84, p.z, p.h * 0.17 + pad);
  return th <= tb ? { t: th, head: th < Infinity } : { t: tb, head: false };
}

// 투사체는 판정을 조금 넉넉하게 준다
const PROJ_PAD = { blade: 0.16, note: 0.18, shell: 0.22, pend: 0.25, gust: 0.3 };

/* ---------- 길찾기 그래프 ---------- */
function buildNav(map) {
  const cols = map.boxes, R = 0.36, H = 1.75, X = map.bounds.x, Z = map.bounds.z, top = map.bounds.top;
  const nodes = [], grid = new Map(), key = (ix, iz) => ix * 1000 + iz;
  for (let ix = -X; ix < X; ix++) for (let iz = -Z; iz < Z; iz++) {
    const x = ix + 0.5, z = iz + 0.5, ys = [];
    for (const b of cols) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 < top - 2.2 && !ys.includes(b.y1)) ys.push(b.y1);
    for (const y of ys) if (!hitBox(cols, x, y + 0.02, z, R, H)) {
      const n = { i: nodes.length, x, y, z, e: [] }; nodes.push(n);
      const k = key(ix, iz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n);
    }
  }
  for (const n of nodes) {
    const ix = Math.floor(n.x), iz = Math.floor(n.z);
    for (let ax = -1; ax <= 1; ax++) for (let az = -1; az <= 1; az++) {
      if (!ax && !az) continue;
      const l = grid.get(key(ix + ax, iz + az)); if (!l) continue;
      for (const m of l) {
        const dy = m.y - n.y; if (dy > STEP || dy < -7) continue;
        const hy = Math.max(n.y, m.y) + 0.03;
        if (hitBox(cols, (n.x + m.x) / 2, hy, (n.z + m.z) / 2, R, H)) continue;
        if (dy < -0.05 && hitBox(cols, m.x, m.y + 0.03, m.z, R, n.y - m.y + H)) continue;
        if (ax && az && (hitBox(cols, n.x + ax, hy, n.z, R, H) || hitBox(cols, n.x, hy, n.z + az, R, H))) continue;
        n.e.push([m.i, Math.hypot(ax, az) + (dy < -0.6 ? 0.6 : 0)]);
      }
    }
  }
  const near = (x, y, z) => {
    let best = null, bd = 1e9; const ix = Math.floor(x), iz = Math.floor(z);
    for (let ax = -2; ax <= 2; ax++) for (let az = -2; az <= 2; az++) {
      const l = grid.get(key(ix + ax, iz + az)); if (!l) continue;
      for (const m of l) { const d = Math.hypot(m.x - x, m.z - z) + Math.abs(m.y - y) * 2 + (m.y > y + 0.7 ? 6 : 0); if (d < bd) { bd = d; best = m; } }
    }
    return best;
  };
  for (const pd of map.pads) { const a = near(pd.x, pd.y, pd.z), b = near(pd.to[0], pd.to[1], pd.to[2]); if (a && b) a.e.push([b.i, 2.5]); }
  const find = (a, b) => {
    if (!a || !b) return null; if (a === b) return [b];
    const g = new Float32Array(nodes.length).fill(1e9), from = new Int32Array(nodes.length).fill(-1), closed = new Uint8Array(nodes.length), open = [a.i];
    g[a.i] = 0; let bestN = a.i, bestH = 1e9, it = 0;
    const hh = (i) => { const n = nodes[i]; return Math.hypot(n.x - b.x, n.y - b.y, n.z - b.z); };
    while (open.length && it++ < 4000) {
      let oi = 0, of = 1e9; for (let i = 0; i < open.length; i++) { const f = g[open[i]] + hh(open[i]); if (f < of) { of = f; oi = i; } }
      const c = open[oi]; open[oi] = open[open.length - 1]; open.pop();
      if (closed[c]) continue; closed[c] = 1;
      const h = hh(c); if (h < bestH) { bestH = h; bestN = c; }
      if (c === b.i) break;
      for (const [m, w] of nodes[c].e) { if (closed[m]) continue; const ng = g[c] + w; if (ng < g[m]) { g[m] = ng; from[m] = c; open.push(m); } }
    }
    const path = []; let c = closed[b.i] ? b.i : bestN;
    while (c !== -1 && c !== a.i) { path.push(nodes[c]); c = from[c]; }
    return path.reverse();
  };
  return { nodes, near, find };
}

/* ---------- 시뮬레이션 ---------- */
export class Sim {
  constructor(cfg) {
    this.cfg = Object.assign({ map: 'hall', mode: '1v1', win: 5, diff: 'normal' }, cfg);
    this.map = getMap(this.cfg.map);
    if (!this.map._nav) this.map._nav = buildNav(this.map);
    this.nav = this.map._nav; this.diff = DIFFS[this.cfg.diff] || DIFFS.normal;
    this.players = []; this.projs = []; this.zones = []; this.ents = []; this.ev = [];
    this.nid = 1; this.time = 0; this.phase = 'wait'; this.pt = 0; this.rn = 0; this.score = [0, 0]; this.lastWin = '';
    this.pk = this.map.pickups.map(() => 0);
    this.world = { cols: this.map.boxes, pads: this.map.pads };
  }
  emit(e) { this.ev.push(e); }
  drain() { const e = this.ev; this.ev = []; return e; }
  get(id) { return this.players.find((p) => p.id === id); }
  addPlayer(o) {
    const H = HERO[o.hero] || HEROES[0];
    const p = {
      id: o.id, name: o.name || H.name, team: o.team, hero: H.id, bot: !!o.bot, H, W: H.weapon,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, ground: false, r: H.r, h: H.h,
      hp: H.hp, maxhp: H.hp, arm: 0, alive: true, ammo: H.weapon.mag, rel: 0, fireT: 0, cd: [0, 0], ult: 0,
      dashT: 0, dvx: 0, dvy: 0, dvz: 0, bf: {}, spd: H.speed, glide: H.id === 'kestrel', fly: false, frz: true, zoom: false,
      inp: { mx: 0, mz: 0, jump: false, fire: false, zoom: false, s1: false, s2: false, ult: false, reload: false }, prev: {},
      k: 0, d: 0, hist: [], histT: 0, mark: 0, castT: 0, rush: false, ai: null,
    };
    if (p.bot) p.ai = { path: null, pi: 0, rep: 0, see: 0, st: 1, stT: 0, ex: 0, ey: 0, eT: 0, chk: 0, lx: 0, lz: 0, sk: 0 };
    this.players.push(p); return p;
  }
  removePlayer(id) { this.players = this.players.filter((p) => p.id !== id); }
  makeBot(id) { const p = this.get(id); if (p && !p.bot) { p.bot = true; p.ai = { path: null, pi: 0, rep: 0, see: 0, st: 1, stT: 0, ex: 0, ey: 0, eT: 0, chk: 0, lx: 0, lz: 0, sk: 0 }; } }
  setInput(id, inp) {
    const p = this.get(id); if (!p || p.bot) return;
    const i = p.inp;
    i.mx = clamp(+inp.mx || 0, -1, 1); i.mz = clamp(+inp.mz || 0, -1, 1);
    if (Number.isFinite(inp.sq)) p.sq = inp.sq; i.jump = !!inp.jump; i.fire = !!inp.fire; i.zoom = !!inp.zoom; i.s1 = !!inp.s1; i.s2 = !!inp.s2; i.ult = !!inp.ult; i.reload = !!inp.reload;
    if (Number.isFinite(inp.yaw)) p.yaw = inp.yaw; if (Number.isFinite(inp.pitch)) p.pitch = clamp(inp.pitch, -1.5, 1.5);
  }
  start() { this.score = [0, 0]; this.rn = 0; for (const p of this.players) { p.ult = 0; p.k = 0; p.d = 0; } this.startRound(); }
  rebuildCols() { const w = this.ents.filter((e) => e.k === 'wall').map((e) => e.box); this.world.cols = w.length ? this.map.boxes.concat(w) : this.map.boxes; }
  startRound() {
    this.rn++; this.phase = 'pre'; this.pt = 3.6; this.projs = []; this.zones = []; this.ents = []; this.rebuildCols();
    this.pk = this.map.pickups.map(() => 0);
    const cnt = { A: 0, B: 0 };
    for (const p of this.players) {
      const sp = this.map.spawns[p.team], s = sp[cnt[p.team]++ % sp.length];
      Object.assign(p, { x: s.x, y: s.y + 0.01, z: s.z, yaw: s.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, hp: p.maxhp, arm: 0, alive: true, ammo: p.W.mag, rel: 0, fireT: 0, dashT: 0, bf: {}, fly: false, frz: true, hist: [], mark: 0, castT: 0, rush: false, zoom: false, spawnYaw: s.yaw });
      p.cd = [0, 0]; if (p.ai) { p.ai.path = null; p.ai.see = 0; }
    }
    this.emit({ t: 'round', ph: 'pre', rn: this.rn, sc: this.score });
  }
  enemies(p) { return this.players.filter((q) => q.team !== p.team && q.alive); }
  allies(p, self) { return this.players.filter((q) => q.team === p.team && q.alive && (self || q !== p)); }
  los(a, b, team) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 0.01) return true;
    const d = [dx / l, dy / l, dz / l];
    if (rayWorld(this.world.cols, a, d, l, team).t < l - 0.05) return false;
    for (const z of this.zones) if (z.k === 'smoke') {
      const tc = clamp((z.x - a[0]) * d[0] + (z.y + 1.2 - a[1]) * d[1] + (z.z - a[2]) * d[2], 0, l);
      if (Math.hypot(a[0] + d[0] * tc - z.x, a[1] + d[1] * tc - z.y - 1.2, a[2] + d[2] * tc - z.z) < z.r * 0.85) return false;
    }
    return true;
  }
  /* ----- 피해·치유 ----- */
  damage(tp, amt, src, o) {
    if (!tp.alive || this.phase !== 'live' || amt <= 0) return 0;
    if (tp.bf.veil) amt *= 0.65; if (tp.bf.iron) amt *= 0.35;
    if (src && src.bf && src.bf.sym) amt *= 1.2;
    const total = amt;
    if (tp.arm > 0) { const a = Math.min(tp.arm, amt); tp.arm -= a; amt -= a; }
    tp.hp -= amt;
    if (src && src.bf && src !== tp) src.ult = Math.min(100, src.ult + total * 0.4);
    const kill = tp.hp <= 0;
    this.emit({ t: 'hit', by: src ? src.id : 0, to: tp.id, dmg: Math.round(total), head: !!(o && o.head), x: r2(tp.x), y: r2(tp.y + tp.h * 0.8), z: r2(tp.z), kill });
    if (kill) { tp.hp = 0; tp.alive = false; tp.d++; tp.dashT = 0; const kp = src && src.bf ? src : (src && this.get(src.owner)); if (kp) kp.k++; this.emit({ t: 'kill', by: kp ? kp.id : 0, to: tp.id }); }
    return total;
  }
  damageEnt(e, amt, src) {
    if (this.phase !== 'live') return;
    e.hp -= amt; this.emit({ t: 'hit', by: src ? src.id : 0, ent: e.id, dmg: Math.round(amt), x: r2(e.x), y: r2(e.y + 0.8), z: r2(e.z) });
    if (src && src.bf) src.ult = Math.min(100, src.ult + amt * 0.15);
    if (e.hp <= 0) this.killEnt(e);
  }
  killEnt(e) { e.dead = true; this.emit({ t: 'boom', k: 'ent', x: r2(e.x), y: r2(e.y + 0.6), z: r2(e.z), r: 1.2 }); }
  heal(tp, amt, src) {
    if (!tp.alive || tp.hp >= tp.maxhp) return;
    const n = Math.min(amt, tp.maxhp - tp.hp); tp.hp += n;
    if (src && src.bf) src.ult = Math.min(100, src.ult + n * 0.3);
  }
  knock(p, vx, vy, vz) { if (p.bf.iron) return; p.vx += vx; p.vz += vz; p.vy = Math.max(p.vy, vy); p.ground = false; p.dashT = 0; }
  explode(x, y, z, r, dmg, src, o) {
    o = o || {}; const team = src.team;
    this.emit({ t: 'boom', k: o.k || 'exp', x: r2(x), y: r2(y), z: r2(z), r });
    for (const q of this.players) {
      if (!q.alive) continue;
      const cx = q.x, cy = q.y + q.h * 0.5, cz = q.z, d = Math.hypot(cx - x, cy - y, cz - z); if (d > r + q.r) continue;
      const f = 1 - 0.6 * clamp(d / r, 0, 1), l = Math.max(0.3, Math.hypot(cx - x, cz - z));
      if (q.team !== team) {
        if (q !== o.skip) this.damage(q, dmg * f, src);
        if (o.kb) this.knock(q, (cx - x) / l * o.kb, o.kb * 0.5, (cz - z) / l * o.kb);
        if (o.shake) q.bf.shake = Math.max(q.bf.shake || 0, o.shake);
        if (o.slow) q.bf.slow = Math.max(q.bf.slow || 0, o.slow);
      } else if (o.selfKb && q.id === (src.id) && src.bf) { const l3 = Math.max(0.4, d); this.knock(q, (cx - x) / l3 * o.selfKb, Math.max(4, (cy - y) / l3 * o.selfKb), (cz - z) / l3 * o.selfKb); }
    }
    for (const e of this.ents) if (!e.dead && e.team !== team && e.k !== 'mark' && Math.hypot(e.x - x, e.y + 0.6 - y, e.z - z) < r + 0.6) this.damageEnt(e, dmg * 0.7, src);
  }
  zone(k, x, y, z, r, t, p, follow) { const zn = { id: this.nid++, k, x, y, z, r, t, team: p.team, owner: p.id, follow: !!follow }; this.zones.push(zn); return zn; }
  proj(p, k, speed, g, o) {
    const d = (o && o.dir) || this.aimDir(p, p.W.type === 'proj' && !(o && o.skill) ? p.W.spread : 0);
    const e = [p.x + d[0] * 0.5, eyeY(p) - 0.12 + d[1] * 0.5, p.z + d[2] * 0.5];
    this.projs.push({ id: this.nid++, k, owner: p.id, team: p.team, x: e[0], y: e[1], z: e[2], vx: d[0] * speed, vy: d[1] * speed + ((o && o.up) || 0), vz: d[2] * speed, g: g || 0, life: (o && o.life) || 4 });
  }
  aimDir(p, spread) {
    let yaw = p.yaw, pitch = p.pitch;
    const s = spread + (p.bf.shake ? 0.045 : 0);
    if (s) { const a = Math.random() * Math.PI * 2, m = Math.sqrt(Math.random()) * s; yaw += Math.cos(a) * m; pitch += Math.sin(a) * m; }
    return dirOf(yaw, pitch);
  }
  // 즉발 사격 한 줄. 반환: 맞은 지점까지 거리
  hitscan(shooter, o, d, range, dmg, headMul, src) {
    const team = shooter.team, w = rayWorld(this.world.cols, o, d, range, team);
    let best = w.t, tp = null, head = false, te = null;
    for (const q of this.players) { if (!q.alive || q.team === team) continue; const h = rayPlayer(o, d, q); if (h.t < best) { best = h.t; tp = q; head = h.head; te = null; } }
    for (const e of this.ents) { if (e.dead || e.team === team || e.k !== 'tur') continue; const t = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], e.x, e.y + 0.55, e.z, 0.5); if (t < best) { best = t; te = e; tp = null; } }
    if (tp) this.damage(tp, dmg * (head ? headMul : 1), src || shooter, { head });
    else if (te) this.damageEnt(te, dmg, src || shooter);
    else if (w.b && w.b.ent && best < range) this.damageEnt(w.b.ent, dmg, src || shooter);
    return { t: best, hit: tp ? 2 : (te || (w.b && best < range)) ? 1 : 0 };
  }
  shoot(p) {
    const w = p.W; p.ammo--; p.fireT = 1 / (w.rate * (p.bf.od ? 1.25 : 1) * (p.bf.tempo ? 1.15 : 1) * (p.bf.frozen ? 0.5 : 1));
    if (p.bf.invis) p.bf.flash = 0.6;
    if (w.type === 'proj') { this.proj(p, w.pk, w.speed, w.pk === 'shell' ? 9 : w.pk === 'blade' ? 3 : 0); this.emit({ t: 'fire', id: p.id }); return; }
    const o = [p.x, eyeY(p), p.z], n = w.pellets || 1;
    let spread = w.scope ? (p.zoom ? 0 : p.bf.astral ? 0.012 : w.spread) : w.spread * (p.zoom ? 0.6 : 1);
    if (!p.ground && !w.scope) spread *= 1.5;
    const dm = w.dmg * (p.bf.astral ? 1.5 : 1);
    for (let i = 0; i < n; i++) {
      const d = this.aimDir(p, spread), r = this.hitscan(p, o, d, w.range, dm, w.head);
      this.emit({ t: 'shot', id: p.id, n: i, b: [r2(o[0] + d[0] * r.t), r2(o[1] + d[1] * r.t), r2(o[2] + d[2] * r.t)], h: r.hit });
    }
  }
  /* ----- 스킬 ----- */
  dash(p, d, speed, time) { p.dashT = time; p.dvx = d[0] * speed; p.dvy = d[1] * speed; p.dvz = d[2] * speed; p.ground = false; }
  flat(p) { return [-Math.sin(p.yaw), 0, -Math.cos(p.yaw)]; }
  dropY(x, y, z) { let yy = y; for (let i = 0; i < 40 && !hitBox(this.world.cols, x, yy - 0.2, z, 0.3, 0.3); i++) yy -= 0.2; return yy; }
  turret(p, x, y, z, lvl) {
    if (hitBox(this.world.cols, x, y + 0.05, z, 0.4, 1)) { x = p.x; z = p.z; }
    y = this.dropY(x, y + 0.2, z);
    const hp = lvl > 1 ? 90 : 60;
    this.ents.push({ id: this.nid++, k: 'tur', x, y, z, yaw: p.yaw, hp, maxhp: hp, team: p.team, owner: p.id, life: lvl > 1 ? 14 : 22, ft: 0.6, lvl });
  }
  useSkill(p, slot) {
    const f = this.flat(p), d = dirOf(p.yaw, p.pitch), o = [p.x, eyeY(p), p.z];
    const k = p.hero + (slot === 2 ? 'U' : slot + 1);
    switch (k) {
      case 'veyla1': {
        const i = p.inp, s = Math.sin(p.yaw), c = Math.cos(p.yaw); let wx = -s * i.mz + c * i.mx, wz = -c * i.mz - s * i.mx; const l = Math.hypot(wx, wz);
        if (l < 0.1) { wx = f[0]; wz = f[2]; } else { wx /= l; wz /= l; }
        this.dash(p, [wx, 0, wz], 28, 0.24); break;
      }
      case 'veyla2': p.vx = d[0] * 13; p.vz = d[2] * 13; p.vy = Math.max(d[1] * 13, 0) + 10.5; p.ground = false; break;
      case 'veylaU': p.bf.od = 7; p.cd[0] = 0; break;
      case 'brick1': this.dash(p, f, 19, 0.52); p.rush = true; break;
      case 'brick2': {
        const cx = p.x + f[0] * 2, cz = p.z + f[2] * 2, ax = Math.abs(f[0]) > Math.abs(f[2]);
        const e = { id: this.nid++, k: 'wall', x: cx, y: p.y, z: cz, hp: 170, maxhp: 170, team: p.team, owner: p.id, life: 5, ax: ax ? 1 : 0 };
        e.box = { x0: cx - (ax ? 0.2 : 1.8), x1: cx + (ax ? 0.2 : 1.8), y0: p.y, y1: p.y + 2.5, z0: cz - (ax ? 1.8 : 0.2), z1: cz + (ax ? 1.8 : 0.2), team: p.team, ent: e, m: 'none' };
        this.ents.push(e); this.rebuildCols(); break;
      }
      case 'brickU': p.bf.iron = 6; break;
      case 'nox1': this.proj(p, 'smoke', 22, 16, { skill: 1, up: 3 }); break;
      case 'nox2': {
        const m = this.ents.find((e) => e.k === 'mark' && e.owner === p.id && !e.dead);
        if (!m) { this.ents.push({ id: this.nid++, k: 'mark', x: p.x, y: p.y, z: p.z, team: p.team, owner: p.id, life: 14, hp: 1 }); p.mark = 1; this.emit({ t: 'sk', id: p.id, s: slot, half: 1 }); return 'half'; }
        this.emit({ t: 'tp', id: p.id, a: [r2(p.x), r2(p.y), r2(p.z)], b: [r2(m.x), r2(m.y), r2(m.z)] });
        p.x = m.x; p.y = m.y + 0.02; p.z = m.z; p.vx = p.vy = p.vz = 0; m.dead = true; p.mark = 0; break;
      }
      case 'noxU': p.bf.invis = 6; break;
      case 'lumi1': {
        let best = null, bc = 0.975;
        for (const q of this.allies(p)) { const v = [q.x - o[0], q.y + q.h * 0.6 - o[1], q.z - o[2]], l = Math.hypot(v[0], v[1], v[2]); if (l > 26) continue; const c = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l; if (c > bc && q.hp < q.maxhp) { bc = c; best = q; } }
        if (best) this.heal(best, 45, p); else this.heal(p, 35, p);
        this.emit({ t: 'heal', id: (best || p).id }); break;
      }
      case 'lumi2': this.zone('veil', p.x, p.y, p.z, 3.2, 5, p); break;
      case 'lumiU': this.zone('green', p.x, p.y, p.z, 5, 8, p); break;
      case 'rivet1': { for (const e of this.ents) if (e.k === 'tur' && e.owner === p.id && e.lvl === 1) e.dead = true; this.turret(p, p.x + f[0] * 1.6, p.y, p.z + f[2] * 1.6, 1); break; }
      case 'rivet2': this.heal(p, 30, p); for (const e of this.ents) if (e.k === 'tur' && e.owner === p.id) e.hp = e.maxhp; this.emit({ t: 'heal', id: p.id }); break;
      case 'rivetU': { const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); this.turret(p, p.x + f[0] * 1.2 + rx * 1.5, p.y, p.z + f[2] * 1.2 + rz * 1.5, 2); this.turret(p, p.x + f[0] * 1.2 - rx * 1.5, p.y, p.z + f[2] * 1.2 - rz * 1.5, 2); p.arm = 50; break; }
      case 'sable1': this.proj(p, 'pend', 46, 0, { skill: 1 }); break;
      case 'sable2': {
        const h = p.hist[0]; if (!h) return false;
        this.emit({ t: 'tp', id: p.id, a: [r2(p.x), r2(p.y), r2(p.z)], b: [r2(h.x), r2(h.y), r2(h.z)] });
        p.x = h.x; p.y = h.y + 0.02; p.z = h.z; p.vx = p.vy = p.vz = 0; p.hp = Math.max(p.hp, h.hp); break;
      }
      case 'sableU': { const t = Math.min(18, rayWorld(this.world.cols, o, d, 18, p.team).t) - 0.3; const x = o[0] + d[0] * t, z = o[2] + d[2] * t; this.zone('frozen', x, this.dropY(x, o[1] + d[1] * t, z), z, 6, 5, p); break; }
      case 'vesper1': for (const q of this.enemies(p)) q.bf.rev = 5; break;
      case 'vesper2': { const r = rayWorld(this.world.cols, o, d, 28, p.team); if (r.t >= 28 || r.t < 2) return false; this.dash(p, d, 30, (r.t - 0.9) / 30); this.emit({ t: 'wire', id: p.id, b: [r2(o[0] + d[0] * r.t), r2(o[1] + d[1] * r.t), r2(o[2] + d[2] * r.t)] }); break; }
      case 'vesperU': p.bf.astral = 8; for (const q of this.enemies(p)) q.bf.rev = 8; break;
      case 'kestrel1': p.vy = 14; p.ground = false; break;
      case 'kestrel2': this.proj(p, 'gust', 42, 0, { skill: 1, life: 1.2 }); break;
      case 'kestrelU': p.bf.storm = 7; p.cd[1] = 0; break;
      case 'brass1': this.explode(p.x, p.y + 1, p.z, 6.5, 15, p, { k: 'pulse', shake: 2.5 }); break;
      case 'brass2': {
        this.zone('smoke', p.x + f[0] * 3, p.y, p.z + f[2] * 3, 3.6, 4.5, p);
        for (const q of this.enemies(p)) { const vx = q.x - p.x, vz = q.z - p.z, l = Math.hypot(vx, vz); if (l < 5.5 && Math.abs(q.y - p.y) < 3 && (vx * f[0] + vz * f[2]) / Math.max(l, 0.01) > 0.3) { this.damage(q, 10, p); this.knock(q, vx / l * 12, 5, vz / l * 12); } }
        this.emit({ t: 'boom', k: 'steam', x: r2(p.x + f[0] * 2), y: r2(p.y + 1), z: r2(p.z + f[2] * 2), r: 3 }); break;
      }
      case 'brassU': p.castT = 0.9; break;
      case 'chime1': for (const q of this.allies(p, true)) if (Math.hypot(q.x - p.x, q.z - p.z) < 10) q.bf.tempo = 4; break;
      case 'chime2': this.proj(p, 'orb', 24, 14, { skill: 1, up: 3 }); break;
      case 'chimeU': this.zone('sym', p.x, p.y, p.z, 8, 8, p, true); break;
      default: return false;
    }
    this.emit({ t: 'sk', id: p.id, s: slot, x: r2(p.x), y: r2(p.y), z: r2(p.z) });
    return true;
  }
  /* ----- 봇 ----- */
  botThink(p, dt) {
    const ai = p.ai, D = this.diff, inp = p.inp, H = p.H;
    inp.mx = 0; inp.mz = 0; inp.jump = false; inp.fire = false; inp.s1 = false; inp.s2 = false; inp.ult = false; inp.reload = false; inp.zoom = false;
    if (this.phase !== 'live') return;
    let en = null, ed = 1e9;
    for (const q of this.enemies(p)) { const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (q.bf.invis && !q.bf.flash && d > 6) continue; if (d < ed) { ed = d; en = q; } }
    const eye = [p.x, eyeY(p), p.z];
    let vis = false, tgt = null;
    if (en) { tgt = [en.x, en.y + en.h * (0.55 + 0.25 * D.skill), en.z]; vis = ed < 75 && this.los(eye, [en.x, en.y + en.h * 0.6, en.z], p.team); }
    ai.see = vis ? ai.see + dt : Math.max(0, ai.see - dt * 2);
    // 목표 지점
    let goal = en ? [en.x, en.y, en.z] : null;
    if (p.hp < p.maxhp * 0.45) { let bd = vis ? 12 : 40; this.map.pickups.forEach((pk, i) => { if (this.pk[i] > 0) return; const d = Math.hypot(pk.x - p.x, pk.z - p.z) + Math.abs(pk.y - p.y) * 2; if (d < bd) { bd = d; goal = [pk.x, pk.y, pk.z]; } }); }
    const pref = H.id === 'brick' ? 5 : H.id === 'vesper' ? 26 : H.id === 'brass' ? 11 : 12;
    const chasing = !vis || (goal && en && goal[0] !== en.x) || ed > pref + 10;
    let wx = 0, wz = 0, lookYaw = p.yaw, lookPitch = 0;
    if (goal && chasing) {
      ai.rep -= dt;
      if (ai.rep <= 0 || !ai.path) { ai.rep = 0.5 + Math.random() * 0.2; ai.path = this.nav.find(this.nav.near(p.x, p.y, p.z), this.nav.near(goal[0], goal[1], goal[2])) || []; ai.pi = 0; }
      while (ai.pi < ai.path.length && Math.hypot(ai.path[ai.pi].x - p.x, ai.path[ai.pi].z - p.z) < 0.55 && Math.abs(ai.path[ai.pi].y - p.y) < 1.2) ai.pi++;
      const n = ai.path[ai.pi], tx = n ? n.x : goal[0], tz = n ? n.z : goal[2], l = Math.hypot(tx - p.x, tz - p.z);
      if (l > 0.05) { wx = (tx - p.x) / l; wz = (tz - p.z) / l; lookYaw = Math.atan2(-wx, -wz); }
    }
    if (vis) {
      ai.eT -= dt; if (ai.eT <= 0) { ai.eT = 0.3 + Math.random() * 0.3; ai.ex = (Math.random() * 2 - 1) * D.err; ai.ey = (Math.random() * 2 - 1) * D.err * 0.7; }
      let ax = tgt[0], ay = tgt[1], az = tgt[2];
      if (p.W.type === 'proj') { const tt = ed / p.W.speed; ax += en.vx * tt; az += en.vz * tt; ay += (p.W.pk === 'shell' ? 4.5 * tt * tt - en.h * 0.4 : 1.5 * tt * tt * (p.W.pk === 'blade' ? 1 : 0)); }
      const dx = ax - eye[0], dy = ay - eye[1], dz = az - eye[2];
      lookYaw = Math.atan2(-dx, -dz) + ai.ex; lookPitch = Math.atan2(dy, Math.hypot(dx, dz)) + ai.ey;
      if (!chasing) {
        ai.stT -= dt; if (ai.stT <= 0) { ai.stT = 0.5 + Math.random() * 1.1; ai.st = Math.random() < 0.5 ? -1 : 1; }
        const fx = dx / (ed || 1), fz = dz / (ed || 1), adv = ed > pref + 3 ? 1 : ed < pref - 3 ? -0.8 : 0;
        wx = fx * adv - fz * ai.st * 0.9; wz = fz * adv + fx * ai.st * 0.9;
        if (D.skill > 0.5 && Math.random() < 0.012) inp.jump = true;
      }
    }
    const dyaw = angDiff(lookYaw, p.yaw), dp = lookPitch - p.pitch, rate = D.turn * (0.5 + Math.abs(dyaw) * 1.5) * dt;
    p.yaw += clamp(dyaw, -rate, rate); p.pitch += clamp(dp, -rate, rate);
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    inp.mz = clamp(-s * wx - c * wz, -1, 1); inp.mx = clamp(c * wx - s * wz, -1, 1);
    // 끼임 감지
    ai.chk -= dt; if (ai.chk <= 0) { if ((wx || wz) && Math.hypot(p.x - ai.lx, p.z - ai.lz) < 0.3) { inp.jump = true; ai.st = -ai.st; ai.rep = 0; ai.path = null; } ai.chk = 0.7; ai.lx = p.x; ai.lz = p.z; }
    if (vis && ai.see > D.react) {
      const aim = Math.abs(angDiff(lookYaw - ai.ex, p.yaw)) + Math.abs(lookPitch - ai.ey - p.pitch);
      if (p.W.scope) inp.zoom = true;
      if (aim < 0.07 + D.err * 1.5 && (p.W.range || 90) > ed - 2) inp.fire = true;
    }
    if (p.ammo <= 0 || (!vis && p.ammo < p.W.mag * 0.4)) inp.reload = true;
    // 스킬
    ai.sk -= dt;
    if (ai.sk <= 0) {
      ai.sk = 0.35;
      if (Math.random() < D.skill) {
        const low = p.hp < p.maxhp * 0.55, aimed = vis && Math.abs(dyaw) < 0.25;
        const want = (a, ult) => a === 'gap' ? aimed && ed > 9 && ed < 30 : a === 'fight' ? aimed && ed < 24 : a === 'near' ? vis && ed < (ult ? 8 : 5.5) : a === 'heal' ? low : a === 'flee' ? vis && ed < 6 : a === 'any' ? !!en && !vis : a === 'swap' ? (p.mark ? p.hp < p.maxhp * 0.45 : vis) : false;
        if (want(H.s1.ai)) inp.s1 = true; else if (want(H.s2.ai)) inp.s2 = true;
        if (p.ult >= 100 && want(H.ult.ai, true)) inp.ult = true;
      }
    }
  }
  /* ----- 한 틱 ----- */
  step(dt) {
    this.time += dt;
    if (this.phase === 'wait' || this.phase === 'over') return;
    this.pt -= dt;
    if (this.phase === 'pre' && this.pt <= 0) { this.phase = 'live'; this.pt = 100; for (const p of this.players) p.frz = false; this.emit({ t: 'round', ph: 'live', rn: this.rn, sc: this.score }); }
    else if (this.phase === 'post' && this.pt <= 0) {
      if (Math.max(this.score[0], this.score[1]) >= this.cfg.win) { this.phase = 'over'; this.emit({ t: 'round', ph: 'over', win: this.score[0] > this.score[1] ? 'A' : 'B', sc: this.score }); return; }
      this.startRound(); return;
    }
    const live = this.phase === 'live';
    for (const p of this.players) {
      if (p.bot) this.botThink(p, dt);
      if (!p.alive) continue;
      const bf = p.bf, inp = p.inp;
      for (const k in bf) { bf[k] -= dt; if (bf[k] <= 0) delete bf[k]; }
      p.cd[0] = Math.max(0, p.cd[0] - dt); p.cd[1] = Math.max(0, p.cd[1] - dt);
      p.zoom = inp.zoom && p.rel <= 0;
      p.fly = !!bf.storm;
      p.spd = p.H.speed * (bf.od ? 1.35 : 1) * (bf.iron ? 1.15 : 1) * (bf.invis ? 1.2 : 1) * (bf.tempo ? 1.3 : 1) * (bf.sym ? 1.15 : 1) * (bf.slow ? 0.55 : 1) * (bf.frozen ? 0.4 : 1) * (p.zoom && p.W.scope ? 0.55 : 1) * (p.castT > 0 ? 0.3 : 1);
      if (live) {
        p.ult = Math.min(100, p.ult + 1.5 * dt);
        if (p.castT > 0) { p.castT -= dt; if (p.castT <= 0) this.explode(p.x, p.y + 1, p.z, 10, 55, p, { k: 'bell', shake: 3.5, slow: 3 }); }
        else {
          const pr = p.prev;
          for (let s = 0; s < 2; s++) { const key = s ? 's2' : 's1'; if (inp[key] && !pr[key] && p.cd[s] <= 0) { const r = this.useSkill(p, s); if (r === true) p.cd[s] = p.H[key].cd * (s === 0 && bf.od ? 0.25 : 1) * (s === 1 && bf.storm ? 0.18 : 1); else if (r === 'half') p.cd[s] = 0.5; } }
          if (inp.ult && !pr.ult && p.ult >= 100) { if (this.useSkill(p, 2)) p.ult = 0; }
          pr.s1 = inp.s1; pr.s2 = inp.s2; pr.ult = inp.ult;
        }
      }
      stepMove(p, inp, dt, this.world);
      if (p.padEv) { p.padEv = false; this.emit({ t: 'pad', id: p.id }); }
      if (p.rush) {
        if (p.dashT <= 0) p.rush = false;
        else for (const q of this.enemies(p)) if (Math.hypot(q.x - p.x, q.z - p.z) < p.r + q.r + 0.7 && Math.abs(q.y - p.y) < 1.8) { const f = this.flat(p); this.damage(q, 35, p); this.knock(q, f[0] * 13, 6, f[2] * 13); p.rush = false; p.dashT = 0.01; this.emit({ t: 'boom', k: 'rush', x: r2(q.x), y: r2(q.y + 1), z: r2(q.z), r: 1.5 }); break; }
      }
      if (p.y < -20) { p.hp = 0; p.alive = false; p.d++; this.emit({ t: 'kill', by: 0, to: p.id }); continue; }
      if (p.hero === 'sable') { p.histT -= dt; if (p.histT <= 0) { p.histT = 0.1; p.hist.push({ x: p.x, y: p.y, z: p.z, hp: p.hp }); if (p.hist.length > 30) p.hist.shift(); } }
      // 무기
      p.fireT = Math.max(0, p.fireT - dt);
      const w = p.W;
      if (p.rel > 0) { p.rel -= dt; if (p.rel <= 0) { p.rel = 0; p.ammo = w.mag; } }
      else if (live && inp.reload && p.ammo < w.mag) { p.rel = w.reload; this.emit({ t: 'rel', id: p.id }); }
      else if (live && inp.fire && p.fireT <= 0 && p.castT <= 0) { if (p.ammo <= 0) { p.rel = w.reload; this.emit({ t: 'rel', id: p.id }); } else this.shoot(p); }
      // 회복 물약
      if (live && p.hp < p.maxhp) this.map.pickups.forEach((pk, i) => { if (this.pk[i] <= 0 && Math.hypot(pk.x - p.x, pk.z - p.z) < 1.1 && Math.abs(pk.y - p.y) < 1.5) { this.pk[i] = 14; this.heal(p, 40); this.emit({ t: 'pick', id: p.id, i }); } });
    }
    for (let i = 0; i < this.pk.length; i++) if (this.pk[i] > 0) this.pk[i] = Math.max(0, this.pk[i] - dt);
    this.stepProjs(dt); this.stepZones(dt); this.stepEnts(dt);
    if (live) this.checkRound();
  }
  stepProjs(dt) {
    for (const pr of this.projs) {
      pr.life -= dt; pr.vy -= pr.g * dt;
      const sx = pr.vx * dt, sy = pr.vy * dt, sz = pr.vz * dt, l = Math.hypot(sx, sy, sz); if (l < 1e-6) continue;
      const o = [pr.x, pr.y, pr.z], d = [sx / l, sy / l, sz / l], src = this.get(pr.owner) || { team: pr.team, id: pr.owner, owner: pr.owner };
      const w = rayWorld(this.world.cols, o, d, l, pr.team);
      let best = w.t, tp = null, head = false, te = null;
      for (const q of this.players) { if (!q.alive || q.team === pr.team) continue; const h = rayPlayer(o, d, q, PROJ_PAD[pr.k] || 0.14); if (h.t < best) { best = h.t; tp = q; head = h.head; } }
      for (const e of this.ents) { if (e.dead || e.team === pr.team || e.k !== 'tur') continue; const t = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], e.x, e.y + 0.55, e.z, 0.5); if (t < best) { best = t; te = e; tp = null; } }
      const hit = best < l;
      pr.x += d[0] * Math.min(best, l); pr.y += d[1] * Math.min(best, l); pr.z += d[2] * Math.min(best, l);
      if (!hit && pr.life > 0) continue;
      pr.dead = true;
      const x = pr.x - d[0] * 0.1, y = pr.y - d[1] * 0.1, z = pr.z - d[2] * 0.1, sp = src.W || {};
      if (hit && !tp && !te && w.b && w.b.ent && pr.k !== 'smoke' && pr.k !== 'orb') this.damageEnt(w.b.ent, 20, src);
      switch (pr.k) {
        case 'blade': if (tp) this.damage(tp, (sp.dmg || 36) * (head ? sp.head || 1.6 : 1), src, { head }); else if (te) this.damageEnt(te, sp.dmg || 36, src); this.emit({ t: 'boom', k: 'spark', x: r2(x), y: r2(y), z: r2(z), r: 0.5 }); break;
        case 'shell': if (tp) this.damage(tp, sp.dmg || 42, src); this.explode(x, y, z, sp.radius || 3.2, sp.splash || 30, src, { skip: tp, kb: 5 }); break;
        case 'note': if (tp) this.damage(tp, (sp.dmg || 19) * (head ? sp.head || 1.4 : 1), src, { head }); else if (te) this.damageEnt(te, sp.dmg || 19, src); this.explode(x, y, z, 1.8, sp.splash || 8, src, { skip: tp, k: 'note' }); break;
        case 'smoke': this.zone('smoke', x, this.dropY(x, y, z) , z, 4.5, 6, src); this.emit({ t: 'boom', k: 'steam', x: r2(x), y: r2(y), z: r2(z), r: 3 }); break;
        case 'pend': if (tp) { this.damage(tp, 15, src); tp.bf.slow = 3; } this.emit({ t: 'boom', k: 'time', x: r2(x), y: r2(y), z: r2(z), r: 1.6 }); break;
        case 'gust': this.explode(x, y, z, 3.6, 20, src, { kb: 13, selfKb: 12, k: 'gust' }); break;
        case 'orb': this.zone('disso', x, this.dropY(x, y, z), z, 4, 4.5, src); this.emit({ t: 'boom', k: 'note', x: r2(x), y: r2(y), z: r2(z), r: 3 }); break;
      }
      void sp;
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }
  stepZones(dt) {
    for (const z of this.zones) {
      z.t -= dt;
      const ow = this.get(z.owner);
      if (z.follow) { if (!ow || !ow.alive) { z.t = 0; continue; } z.x = ow.x; z.y = ow.y; z.z = ow.z; }
      if (z.k === 'smoke') continue;
      for (const q of this.players) {
        if (!q.alive || Math.hypot(q.x - z.x, q.z - z.z) > z.r || q.y - z.y < -2 || q.y - z.y > 4) continue;
        const ally = q.team === z.team;
        if (z.k === 'veil') { if (ally) q.bf.veil = 0.25; }
        else if (z.k === 'green') { if (ally) this.heal(q, 16 * dt, ow); }
        else if (z.k === 'frozen') { if (!ally) q.bf.frozen = 0.25; }
        else if (z.k === 'disso') { if (!ally) { q.bf.shake = Math.max(q.bf.shake || 0, 0.4); q.bf.slow = Math.max(q.bf.slow || 0, 0.3); z.acc = (z.acc || 0) + dt; if (z.acc >= 0.5) { this.damage(q, 4, ow || { team: z.team }); } } }
        else if (z.k === 'sym') { if (ally) { q.bf.sym = 0.25; this.heal(q, 7 * dt, ow); } else q.bf.shake = Math.max(q.bf.shake || 0, 0.3); }
      }
      if (z.acc >= 0.5) z.acc = 0;
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }
  stepEnts(dt) {
    let walls = false;
    for (const e of this.ents) {
      if (e.dead) { if (e.k === 'wall') walls = true; continue; }
      e.life -= dt;
      if (e.life <= 0) { e.dead = true; if (e.k === 'wall') walls = true; if (e.k === 'mark') { const o = this.get(e.owner); if (o) o.mark = 0; } continue; }
      if (e.k !== 'tur' || this.phase !== 'live') continue;
      const o = [e.x, e.y + 0.75, e.z]; let tg = null, td = 24;
      for (const q of this.players) { if (!q.alive || q.team === e.team || (q.bf.invis && !q.bf.flash)) continue; const d = Math.hypot(q.x - e.x, q.y - e.y, q.z - e.z); if (d < td && this.los(o, [q.x, q.y + q.h * 0.6, q.z], e.team)) { td = d; tg = q; } }
      e.ft -= dt;
      if (tg) {
        const dx = tg.x - o[0], dy = tg.y + tg.h * 0.55 - o[1], dz = tg.z - o[2];
        e.yaw = Math.atan2(-dx, -dz);
        if (e.ft <= 0) {
          e.ft = e.lvl > 1 ? 0.2 : 0.28;
          const a = (Math.random() - 0.5) * 0.06, b = (Math.random() - 0.5) * 0.06, d = dirOf(e.yaw + a, Math.atan2(dy, Math.hypot(dx, dz)) + b);
          const r = this.hitscan(e, o, d, 30, e.lvl > 1 ? 6 : 4, 1, this.get(e.owner) || e);
          this.emit({ t: 'shot', ent: e.id, a: [r2(o[0]), r2(o[1]), r2(o[2])], n: 0, b: [r2(o[0] + d[0] * r.t), r2(o[1] + d[1] * r.t), r2(o[2] + d[2] * r.t)], h: r.hit });
        }
      }
    }
    if (this.ents.some((e) => e.dead)) { this.ents = this.ents.filter((e) => !e.dead); if (walls) this.rebuildCols(); }
  }
  checkRound() {
    const a = this.players.filter((p) => p.team === 'A' && p.alive), b = this.players.filter((p) => p.team === 'B' && p.alive);
    let win = null;
    if (!a.length && !b.length) win = '';
    else if (!a.length) win = 'B'; else if (!b.length) win = 'A';
    else if (this.pt <= 0) { const ha = a.reduce((s, p) => s + p.hp / p.maxhp, 0), hb = b.reduce((s, p) => s + p.hp / p.maxhp, 0); win = ha > hb ? 'A' : hb > ha ? 'B' : ''; }
    if (win === null) return;
    if (win === 'A') this.score[0]++; else if (win === 'B') this.score[1]++;
    this.lastWin = win; this.phase = 'post'; this.pt = 4;
    for (const p of this.players) { p.inp.fire = false; }
    this.emit({ t: 'round', ph: 'post', win, rn: this.rn, sc: this.score });
  }
  roster() { return this.players.map((p) => ({ id: p.id, name: p.name, team: p.team, hero: p.hero, bot: p.bot })); }
  snapshot() {
    return {
      tm: Math.round(this.time * 1000), ph: this.phase, pt: r2(this.pt), rn: this.rn, sc: this.score, pk: this.pk.map((v) => (v > 0 ? 1 : 0)),
      P: this.players.map((p) => ({
        id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), vx: r2(p.vx), vy: r2(p.vy), vz: r2(p.vz), yaw: r2(p.yaw), pitch: r2(p.pitch),
        sq: p.sq || 0, hp: Math.ceil(p.hp), arm: Math.ceil(p.arm), al: p.alive ? 1 : 0, am: p.ammo, rel: r2(p.rel), cd: [r2(p.cd[0]), r2(p.cd[1])], ult: Math.floor(p.ult),
        gr: p.ground ? 1 : 0, dT: r2(p.dashT), dv: p.dashT > 0 ? [r2(p.dvx), r2(p.dvy), r2(p.dvz)] : 0, spd: r2(p.spd), fly: p.fly ? 1 : 0, frz: p.frz ? 1 : 0, zm: p.zoom ? 1 : 0,
        bf: Object.keys(p.bf), k: p.k, d: p.d, mk: p.mark, cast: p.castT > 0 ? 1 : 0, ft: r2(p.fireT),
      })),
      J: this.projs.map((j) => [j.id, j.k, r2(j.x), r2(j.y), r2(j.z), r2(j.vx), r2(j.vy), r2(j.vz), j.team]),
      Z: this.zones.map((z) => [z.id, z.k, r2(z.x), r2(z.y), r2(z.z), z.r, r2(z.t), z.team]),
      E: this.ents.map((e) => [e.id, e.k, r2(e.x), r2(e.y), r2(e.z), r2(e.yaw || 0), Math.ceil(e.hp), e.team, e.ax || 0, e.lvl || 0, e.owner]),
    };
  }
}
