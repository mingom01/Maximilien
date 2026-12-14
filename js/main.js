// SEFAED — 메뉴·입력·게임 루프·HUD·온라인
import * as GFX from './gfx.js';
import * as SFX from './audio.js';
import { HEROES, HERO } from '../shared/data.js';
import { MAP_INFO, MAP_IDS, getMap } from '../shared/maps.js';
import { Sim, stepMove, rayWorld, dirOf } from '../shared/sim.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpAng = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const TOUCH = GFX.MOBILE;
const ICON = {
  dash: 'M3 12h10M9 7l5 5-5 5M15 7l5 5-5 5', leap: 'M4 20c2-10 8-14 14-14M13 4l5 2-2 5', bolt: 'M13 2L5 14h6l-1 8 8-12h-6z', rush: 'M3 8h8v8H3zM11 12h9M17 9l3 3-3 3',
  wall: 'M4 4h16v16H4zM4 12h16M12 4v16', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', smoke: 'M8 14a4 4 0 110-8 5 5 0 019 1 3.5 3.5 0 110 7zM6 18h12', swap: 'M4 8h13l-3-3M20 16H7l3 3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6', heal: 'M12 5v14M5 12h14', dome: 'M3 18a9 9 0 0118 0zM3 18h18', leaf: 'M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l8-8',
  turret: 'M8 20h8M12 20v-6M6 8h9v6H6zM15 11h6', wrench: 'M14 6a4 4 0 005 5l-9 9-3-3 9-9a4 4 0 01-2-2z', gear: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  slow: 'M12 3v8M12 11a5 5 0 100 10 5 5 0 000-10z', rewind: 'M11 6L4 12l7 6zM20 6l-7 6 7 6z', clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 3', scan: 'M3 12a9 9 0 0118 0M7 12a5 5 0 0110 0M12 12v8',
  hook: 'M4 20L16 8M16 8V4h4M12 8h4v4', star: 'M12 3l2.6 5.8 6.4.7-4.8 4.3 1.4 6.2L12 16.8 6.4 20l1.4-6.2L3 9.5l6.4-.7z', up: 'M12 20V5M6 11l6-6 6 6', wind: 'M3 9h11a3 3 0 10-3-3M3 14h15a3 3 0 11-3 3',
  wing: 'M3 16c6 0 10-3 18-11-2 9-6 14-12 14M3 16l6 3', pulse: 'M12 9a3 3 0 100 6 3 3 0 000-6zM5 5a10 10 0 000 14M19 5a10 10 0 010 14', steam: 'M7 20c-3-4 3-6 0-10M12 20c-3-4 3-6 0-10M17 20c-3-4 3-6 0-10',
  bell: 'M6 17v-6a6 6 0 0112 0v6l2 2H4zM10 21h4', note: 'M9 18V5l10-2v13M9 18a3 3 0 11-3-3M19 16a3 3 0 11-3-3', orb: 'M12 5a7 7 0 100 14 7 7 0 000-14zM9 10a4 4 0 014-2', sun: 'M12 7a5 5 0 100 10 5 5 0 000-10zM12 1v3M12 20v3M1 12h3M20 12h3',
};
const icon = (k) => `<svg class="i" viewBox="0 0 24 24"><path d="${ICON[k] || ICON.star}"/></svg>`;
const BF_NAME = { slow: ['둔화', 1], frozen: ['시간 둔화', 1], shake: ['교란', 1], rev: ['위치 노출', 1], od: ['오버드라이브'], iron: ['철벽'], invis: ['은신'], astral: ['천문 관측'], storm: ['폭풍 항로'], tempo: ['박자 증폭'], sym: ['교향곡'], veil: ['보호 장막'] };

/* ---------- 저장 ---------- */
let store = {}; try { store = JSON.parse(localStorage.getItem('sefaed') || '{}'); } catch (e) { /* */ }
const save = () => { try { localStorage.setItem('sefaed', JSON.stringify(store)); } catch (e) { /* */ } };
const S = { screen: 'menu', hero: HERO[store.hero] ? store.hero : 'veyla', opt: { mode: '1v1', map: 'hall', diff: 'normal', win: '5' }, room: null, ws: null };
let G = null;
if (store.sens == null) store.sens = 1; if (store.vol == null) store.vol = 0.6; SFX.setVolume(store.vol);

/* ---------- 메뉴 ---------- */
const PORT = {};
function portrait(id, px) { const src = PORT[id] || (PORT[id] = GFX.portrait(id)); const c = document.createElement('canvas'); c.width = c.height = px || 96; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
function buildMenu() {
  const grid = $('heroGrid');
  for (const H of HEROES) {
    const b = document.createElement('div'); b.className = 'hc'; b.dataset.h = H.id; b.appendChild(portrait(H.id, 136));
    const d = document.createElement('span'); d.textContent = H.name; b.appendChild(d);
    b.onclick = () => { SFX.unlock(); SFX.play('click'); pickHero(H.id); }; grid.appendChild(b);
  }
  const maps = MAP_INFO.map((m) => `<button data-v="${m.id}">${m.name}</button>`).join('') + '<button data-v="random">무작위</button>';
  $('mapSeg').innerHTML = maps; $('omapSeg').innerHTML = maps; $('mapSeg').firstChild.classList.add('on'); $('omapSeg').firstChild.classList.add('on');
  document.querySelectorAll('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; SFX.play('click');
    const k = seg.dataset.k;
    if (k[0] === 'o' && k !== 'omode' && k !== 'omap' && k !== 'owin') return;
    if (k === 'omode' || k === 'omap' || k === 'owin') { send({ t: 'cfg', [k.slice(1)]: b.dataset.v }); return; }
    seg.querySelectorAll('button').forEach((q) => q.classList.toggle('on', q === b)); S.opt[k] = b.dataset.v;
    if (k === 'q') { store.q = b.dataset.v; save(); GFX.setQuality(store.q); }
  }));
  document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { SFX.unlock(); SFX.play('click'); document.querySelectorAll('.tabs button').forEach((q) => q.classList.toggle('on', q === b)); for (const t of ['sp', 'on', 'opt']) $('tab-' + t).hidden = t !== b.dataset.tab; });
  $('btnPlay').onclick = () => { SFX.unlock(); startSP(); };
  $('inName').value = store.name || ''; $('inName').onchange = () => { store.name = $('inName').value; save(); };
  $('btnCreate').onclick = () => { SFX.unlock(); connect(() => send({ t: 'create', name: $('inName').value, hero: S.hero })); };
  $('btnJoin').onclick = () => { SFX.unlock(); connect(() => send({ t: 'join', code: $('inCode').value, name: $('inName').value, hero: S.hero })); };
  $('btnTeam').onclick = () => send({ t: 'team' }); $('btnStart').onclick = () => send({ t: 'start' });
  $('btnLeave').onclick = () => { send({ t: 'leave' }); S.room = null; renderLobby(); };
  $('optSens').value = store.sens; $('optSens').oninput = () => { store.sens = +$('optSens').value; save(); };
  $('optVol').value = store.vol; $('optVol').oninput = () => { store.vol = +$('optVol').value; SFX.setVolume(store.vol); save(); };
  $('btnResume').onclick = () => resume(); $('btnQuit').onclick = () => quit();
  $('btnAgain').onclick = () => { $('result').hidden = true; if (G && !G.online) startSP(); }; $('btnBack').onclick = () => quit();
  document.querySelectorAll('#qSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === (store.q || 'auto')));
  pickHero(S.hero);
}
function pickHero(id) {
  S.hero = id; store.hero = id; save(); const H = HERO[id], W = H.weapon;
  document.querySelectorAll('.hc').forEach((b) => b.classList.toggle('on', b.dataset.h === id));
  const sk = (s, key, u) => `<div class="sk${u ? ' u' : ''}"><div class="ic">${icon(s.icon)}</div><div class="tx"><b>${s.name}</b><kbd>${key}</kbd><p>${s.desc}</p></div></div>`;
  $('heroInfo').innerHTML = `<div class="role">${H.role}</div><h2>${H.en}</h2><div class="kr">${H.name}<span>체력 ${H.hp} · 이동 ${H.speed}</span></div>`
    + `<div class="wp"><b>${W.name}</b>피해 ${W.dmg}${W.pellets ? '×' + W.pellets : ''} · 초당 ${W.rate}발 · 탄창 ${W.mag}</div>` + sk(H.s1, 'SHIFT', 0) + sk(H.s2, 'E', 0) + sk(H.ult, 'Q', 1);
  $('bgName').textContent = H.en;
  GFX.showHero(id); if (S.room) send({ t: 'hero', hero: id });
}
function showMenu() { S.screen = 'menu'; $('menu').hidden = false; $('hud').hidden = true; $('touch').hidden = true; $('pause').hidden = true; $('result').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); }

/* ---------- 온라인 ---------- */
const GAME_SERVER = 'maximilien-e5w2.onrender.com';
const REMOTE = !/^(localhost|127\.|192\.168\.|10\.|\[::1\])/.test(location.hostname) && location.hostname !== GAME_SERVER;
const WS_URL = REMOTE ? 'wss://' + GAME_SERVER : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
// 무료 서버는 잠들어 있을 수 있으니 페이지를 열자마자 깨워 둔다
if (REMOTE) { try { fetch('https://' + GAME_SERVER + '/healthz', { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch (e) { /* */ } }
function send(m) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(m)); }
function connect(then) {
  if (S.ws && S.ws.readyState === 1) return then();
  const t0 = performance.now(), tryOnce = () => {
    const ws = new WebSocket(WS_URL); S.ws = ws; let opened = false;
    ws.onopen = () => { opened = true; $('onMsg').textContent = ''; then(); };
    ws.onerror = () => {
      if (opened) return;
      const sec = (performance.now() - t0) / 1000;
      if (sec < 75) { $('onMsg').textContent = '서버를 깨우는 중… 처음 접속은 최대 1분 걸릴 수 있어요 (' + Math.floor(sec) + '초)'; ws.onclose = null; setTimeout(tryOnce, 3000); }
      else $('onMsg').textContent = REMOTE ? '서버에 연결할 수 없습니다. 잠시 후 다시 시도하세요.' : '서버에 연결할 수 없습니다. (node server.js 로 실행했는지 확인)';
    };
    wireWs(ws);
  };
  $('onMsg').textContent = '서버에 연결하는 중…'; tryOnce();
}
function wireWs(ws) {
  ws.onclose = () => { S.ws = null; S.room = null; renderLobby(); if (G && G.online) { quit(); $('onMsg').textContent = '서버와 연결이 끊어졌습니다.'; } };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (er) { return; } onNet(m); };
}
function onNet(m) {
  if (m.t === 'room') { S.room = m; renderLobby(); if (G && G.online && !m.playing) { G = null; showMenu(); } }
  else if (m.t === 'err') $('onMsg').textContent = m.m;
  else if (m.t === 'start') beginGame({ online: true, cfg: m.cfg, roster: m.roster, you: m.you, spect: m.spect });
  else if (m.t === 's' && G && G.online) { G.prev = G.snap; G.snap = m.s; const now = performance.now(); G.tickMs = clamp(lerp(G.tickMs, now - G.snapAt, 0.1), 20, 120); G.snapAt = now; pushSnap(m.s, now); for (const e of m.e) G.evq.push(e); if (m.r) setRoster(m.r); syncPred(); }
}
function renderLobby() {
  const r = S.room; $('lobby').hidden = !r; $('onEntry').hidden = !!r; if (!r) return;
  $('lbCode').textContent = r.code;
  for (const t of ['A', 'B']) $('lb' + t).innerHTML = r.members.filter((m) => m.team === t).map((m) => `<li>${m.name}${m.id === r.you ? ' (나)' : ''} <small>${HERO[m.hero].name}</small></li>`).join('');
  $('lbHost').hidden = !r.host; $('lbWait').hidden = r.host;
  const set = (k, v) => document.querySelectorAll(`[data-k="${k}"] button`).forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
  set('omode', r.cfg.mode); set('omap', r.cfg.map); set('owin', r.cfg.win);
}

/* ---------- 게임 시작·종료 ---------- */
function startSP() {
  const o = S.opt, map = o.map === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : o.map, auto = /[?&]auto=1/.test(location.search);
  const sim = new Sim({ map, mode: o.mode, win: +o.win, diff: o.diff }), n = o.mode === '2v2' ? 2 : 1;
  sim.addPlayer({ id: 1, name: store.name || '나', hero: S.hero, team: 'A', bot: auto });
  const pool = HEROES.filter((h) => h.id !== S.hero).sort(() => Math.random() - 0.5); let id = 2;
  for (let i = 1; i < n; i++) { const h = pool.pop(); sim.addPlayer({ id: id++, name: h.name, hero: h.id, team: 'A', bot: true }); }
  for (let i = 0; i < n; i++) { const h = pool.pop(); sim.addPlayer({ id: id++, name: h.name, hero: h.id, team: 'B', bot: true }); }
  sim.start(); beginGame({ online: false, sim, cfg: sim.cfg, roster: sim.roster(), you: 1, auto });
}
function setRoster(r) { G.roster = new Map(r.map((p) => [p.id, p])); }
function beginGame(o) {
  const map = getMap(o.cfg.map); GFX.loadMap(map);
  G = { online: o.online, sim: o.sim || null, cfg: o.cfg, map, me: o.you, spect: !!o.spect, auto: !!o.auto, roster: null, snap: null, prev: null, snapAt: performance.now(), tickMs: 33, evq: [], yaw: 0, pitch: 0, lyaw: 0, lpitch: 0,
    pred: { init: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: false, alive: true, dashT: 0, dvx: 0, dvy: 0, dvz: 0 }, world: { cols: map.boxes, pads: map.pads }, vp: new Map(), fireT: new Map(), trg: new Map(), buf: [], off: null, seq: 0, hist: [], lAm: null, lRel: false, lFireT: 0, rec: 0, camLand: 0, wasGr: true, camY: 0, fov: 78, netT: 0, killer: 0, over: false, paused: false, hurt: 0, hitm: 0, lastPh: '', lastCount: 0, bannerT: 0, zoomOn: false, rn: 0, started: false };
  setRoster(o.roster);
  const meR = G.roster.get(G.me); G.myTeam = meR ? meR.team : 'A'; G.H = HERO[meR ? meR.hero : S.hero];
  Object.assign(G.pred, { r: G.H.r, h: G.H.h, team: G.myTeam, glide: G.H.id === 'kestrel' });
  GFX.setViewGun(G.H.id); G.yaw = G.myTeam === 'A' ? -Math.PI / 2 : Math.PI / 2;
  S.screen = 'game'; $('menu').hidden = true; $('hud').hidden = false; $('result').hidden = true; $('pause').hidden = true; $('touch').hidden = !TOUCH; document.body.classList.toggle('touch', TOUCH);
  buildHud(); if (!TOUCH && !G.auto) lock();
}
function quit() { if (G && G.online) { send({ t: 'leave' }); S.room = null; renderLobby(); } G = null; showMenu(); }
function lock() { const c = $('c'); try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ } }
function resume() { $('pause').hidden = true; if (G) G.paused = false; if (!TOUCH) lock(); }
function pause() { if (!G || G.over) return; G.paused = true; $('pause').hidden = false; }
document.addEventListener('pointerlockchange', () => { if (S.screen === 'game' && G && !G.auto && !TOUCH && !document.pointerLockElement && !G.over) pause(); });

/* ---------- 입력 ---------- */
const keys = {}; let mouseL = false, mouseR = false;
addEventListener('keydown', (e) => { if (S.screen !== 'game') return; keys[e.code] = true; if (['Tab', 'Space', 'KeyQ', 'KeyE'].includes(e.code)) e.preventDefault(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseL = mouseR = false; });
addEventListener('mousedown', (e) => { if (S.screen !== 'game' || !G) return; SFX.unlock(); if (!TOUCH && !document.pointerLockElement) { if (!G.paused && !G.over && !G.auto) lock(); return; } if (e.button === 0) mouseL = true; if (e.button === 2) mouseR = true; });
addEventListener('mouseup', (e) => { if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { if (!G || !document.pointerLockElement) return; look(e.movementX, e.movementY, 0.0022); });
function look(dx, dy, k) { const z = G.zoomOn ? G.H.weapon.zoom : 1, s = k * store.sens * (0.35 + 0.65 * z); G.yaw -= dx * s; G.pitch = clamp(G.pitch - dy * s, -1.5, 1.5); }
// 터치
const T = { mx: 0, mz: 0, fire: false, jump: false, s1: false, s2: false, ult: false, rel: false, zoom: false, stick: -1, look: -1, sx: 0, sy: 0, lx: 0, ly: 0 };
function initTouch() {
  const c = $('c'), st = $('stick'), knob = st.firstElementChild;
  c.addEventListener('touchstart', (e) => { if (S.screen !== 'game') return; e.preventDefault(); SFX.unlock(); for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.42 && T.stick < 0) { T.stick = t.identifier; T.sx = t.clientX; T.sy = t.clientY; st.style.left = (t.clientX - 60) + 'px'; st.style.top = (t.clientY - 60) + 'px'; st.style.bottom = 'auto'; } else if (T.look < 0) { T.look = t.identifier; T.lx = t.clientX; T.ly = t.clientY; } } }, { passive: false });
  c.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) { if (t.identifier === T.stick) { let dx = (t.clientX - T.sx) / 50, dy = (t.clientY - T.sy) / 50; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } T.mx = dx; T.mz = -dy; knob.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; } else if (t.identifier === T.look && G) { look(t.clientX - T.lx, t.clientY - T.ly, 0.0055); T.lx = t.clientX; T.ly = t.clientY; } } }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === T.stick) { T.stick = -1; T.mx = T.mz = 0; knob.style.transform = ''; } else if (t.identifier === T.look) T.look = -1; } };
  c.addEventListener('touchend', end); c.addEventListener('touchcancel', end);
  const bind = (id, key, lookToo) => { const el = $(id); let px = 0, py = 0;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); SFX.unlock(); el.setPointerCapture(e.pointerId); T[key] = true; el.classList.add('dn'); px = e.clientX; py = e.clientY; });
    el.addEventListener('pointermove', (e) => { if (lookToo && T[key] && G) { look(e.clientX - px, e.clientY - py, 0.0055); px = e.clientX; py = e.clientY; } });
    const up = () => { T[key] = false; el.classList.remove('dn'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); };
  bind('tFire', 'fire', true); bind('tJump', 'jump'); bind('tS1', 's1'); bind('tS2', 's2'); bind('tUlt', 'ult'); bind('tRel', 'rel');
  $('tZoom').addEventListener('pointerdown', (e) => { e.preventDefault(); T.zoom = !T.zoom; $('tZoom').classList.toggle('dn', T.zoom); });
  $('tMenu').addEventListener('pointerdown', (e) => { e.preventDefault(); pause(); });
}
function readInput() {
  const ok = !G.paused && !G.over && (TOUCH || document.pointerLockElement);
  const i = { mx: 0, mz: 0, jump: false, fire: false, zoom: false, s1: false, s2: false, ult: false, reload: false, yaw: G.yaw, pitch: G.pitch };
  if (!ok) return i;
  if (TOUCH) { i.mx = T.mx; i.mz = T.mz; i.jump = T.jump; i.fire = T.fire; i.zoom = T.zoom; i.s1 = T.s1; i.s2 = T.s2; i.ult = T.ult; i.reload = T.rel; }
  else {
    i.mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); i.mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    i.jump = !!keys.Space; i.fire = mouseL; i.zoom = mouseR; i.s1 = !!(keys.ShiftLeft || keys.ShiftRight); i.s2 = !!keys.KeyE; i.ult = !!keys.KeyQ; i.reload = !!keys.KeyR;
  }
  return i;
}

/* ---------- 예측(온라인 내 캐릭터) ---------- */
// 다른 플레이어는 서버 시각 기준 100ms 뒤를 보간해서 그린다 (도착 간격이 흔들려도 부드럽게)
const INTERP_MS = 100;
function pushSnap(s, now) {
  const d = now - s.tm; G.off = G.off == null || Math.abs(d - G.off) > 400 ? d : G.off + (d - G.off) * 0.05; // 평균 도착 지연(서버 시각과 내 시계 차이)
  G.buf.push(s); if (G.buf.length > 24) G.buf.shift();
}
function interpOf(id) {
  const B = G.buf; if (B.length < 2) return null;
  const rt = performance.now() - G.off - INTERP_MS;
  let i = B.length - 1; while (i > 0 && B[i - 1].tm > rt) i--;
  if (i === 0) return null;
  const a = B[i - 1], b = B[i], t = clamp((rt - a.tm) / Math.max(1, b.tm - a.tm), 0, 1);
  const pa = a.P.find((q) => q.id === id), pb = b.P.find((q) => q.id === id); if (!pa || !pb) return null;
  if (Math.hypot(pa.x - pb.x, pa.z - pb.z) > 4) return pb;
  return { x: lerp(pa.x, pb.x, t), y: lerp(pa.y, pb.y, t), z: lerp(pa.z, pb.z, t), yaw: lerpAng(pa.yaw, pb.yaw, t), pitch: lerp(pa.pitch, pb.pitch, t), vx: pb.vx, vz: pb.vz, vy: pb.vy };
}
// 내 사격을 서버 답을 기다리지 않고 바로 보여 준다 (맞았는지는 서버가 판정)
function localFire(me, inp, dt) {
  G.lFireT = Math.max(0, (G.lFireT || 0) - dt);
  const W = G.H.weapon;
  if (!inp.fire || G.lFireT > 0 || !me.al || me.frz || me.cast || G.snap.ph !== 'live' || me.rel > 0 || (G.lAm != null && G.lAm <= 0)) return;
  G.lFireT = 1 / (W.rate * (me.bf.includes('od') ? 1.25 : 1) * (me.bf.includes('tempo') ? 1.15 : 1) * (me.bf.includes('frozen') ? 0.5 : 1));
  if (G.lAm != null) G.lAm--;
  SFX.play(G.H.look.gun, 1); GFX.kickVM(); G.rec = Math.min(0.09, G.rec + (W.scope ? 0.05 : W.pellets ? 0.04 : W.auto ? 0.009 : 0.025));
  if (W.type !== 'hit') return;
  const o = [G.pred.x, G.camY, G.pred.z], mz = GFX.muzzleWorld(), sc = W.scope ? (inp.zoom ? 0 : W.spread) : W.spread * (inp.zoom ? 0.6 : 1);
  for (let n = 0; n < (W.pellets || 1); n++) {
    const an = Math.random() * Math.PI * 2, m = Math.sqrt(Math.random()) * sc, d = dirOf(G.yaw + Math.cos(an) * m, G.pitch + Math.sin(an) * m);
    const t = rayWorld(G.world.cols, o, d, W.range, G.myTeam).t, b = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    GFX.tracer(mz, b, G.H.look.accent, W.scope ? 0.07 : 0.035); if (t < W.range) GFX.burst(b[0], b[1], b[2], 0xffd080, 3, 3, 0.25);
  }
}
function syncPred() {
  const p = G.snap.P.find((q) => q.id === G.me), pr = G.pred; if (!p) return;
  if (!pr.init || !p.al || !pr.alive) { pr.x = p.x; pr.y = p.y; pr.z = p.z; pr.vx = p.vx; pr.vy = p.vy; pr.vz = p.vz; pr.init = true; if (p.frz) { /* 라운드 시작: 서버 시선으로 */ } }
  else {
    // 서버 위치는 왕복 시간만큼 과거다. 그 입력 번호를 보낼 때의 내 예측 위치와 비교한 오차만 고친다.
    const H = G.hist; while (H.length && H[0].sq < p.sq) H.shift();
    const h = H.length && H[0].sq === p.sq ? H[0] : null, bx = h ? h.x : pr.x, by = h ? h.y : pr.y, bz = h ? h.z : pr.z;
    const ex = p.x - bx, ey = p.y - by, ez = p.z - bz, e = Math.hypot(ex, ey, ez);
    if (e > 2.5 || !h) { if (e > 2.5) { pr.x = p.x; pr.y = p.y; pr.z = p.z; pr.vx = p.vx; pr.vy = p.vy; pr.vz = p.vz; H.length = 0; } }
    else if (e > 0.08) { const k = p.dT > 0 ? 0.6 : e > 0.6 ? 0.35 : 0.18; pr.x += ex * k; pr.y += ey * k; pr.z += ez * k; for (const q of H) { q.x += ex * k; q.y += ey * k; q.z += ez * k; } }
    if (p.dT > 0 || Math.abs(p.vy - pr.vy) > 8 || Math.hypot(p.vx - pr.vx, p.vz - pr.vz) > 9) { pr.vx = p.vx; pr.vy = p.vy; pr.vz = p.vz; }
  }
  // 탄약은 내가 쏜 만큼 먼저 줄여 보여 준다
  const W = G.H.weapon;
  if (p.rel > 0) G.lAm = 0; else if (G.lAm == null || G.lRel) G.lAm = p.am; else G.lAm = Math.max(Math.min(G.lAm, p.am), p.am - Math.ceil(W.rate * 0.35));
  G.lRel = p.rel > 0;
  pr.spd = p.spd; pr.dashT = p.dT; if (p.dv) { pr.dvx = p.dv[0]; pr.dvy = p.dv[1]; pr.dvz = p.dv[2]; } pr.fly = !!p.fly; pr.frz = !!p.frz; pr.alive = !!p.al;
}

/* ---------- HUD ---------- */
const hc = {};
function put(id, v) { if (hc[id] !== v) { hc[id] = v; $(id).textContent = v; } }
function cls(id, c, on) { const k = id + '.' + c; if (hc[k] !== on) { hc[k] = on; const el = $(id); if (el) el.classList.toggle(c, on); } }
function sty(id, p, v) { const k = id + ':' + p; if (hc[k] !== v) { hc[k] = v; $(id).style.setProperty(p, v); } }
function buildHud() {
  for (const k in hc) delete hc[k];
  const H = G.H, ab = (s, key, i) => `<div class="ab" id="ab${i}"><div class="ic">${icon(s.icon)}</div><div class="fill"></div><b id="ab${i}n"></b><kbd>${key}</kbd></div>`;
  $('abil').innerHTML = ab(H.s1, 'SHIFT', 0) + `<div class="ult" id="abU"><svg viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="28"/><circle class="pr" cx="32" cy="32" r="28" pathLength="100"/></svg><div class="ic">${icon(H.ult.icon)}</div><b id="abUn"></b><kbd>Q</kbd></div>` + ab(H.s2, 'E', 1);
  for (const [el, mine] of [[$('pfL'), true], [$('pfR'), false]]) { el.innerHTML = ''; for (const r of G.roster.values()) if ((r.team === G.myTeam) === mine) { const c = portrait(r.hero, 80); c.id = 'pp' + r.id; el.appendChild(c); } }
  $('mePf').innerHTML = ''; $('mePf').appendChild(portrait(H.id, 108));
  $('wname').textContent = H.weapon.name; $('ammoMax').textContent = '/ ' + H.weapon.mag; $('hpMax').textContent = '/ ' + H.hp;
  const pips = Array.from({ length: G.cfg.win }, () => '<u></u>').join(''); $('pipsL').innerHTML = pips; $('pipsR').innerHTML = pips;
  $('feed').innerHTML = ''; $('nums').innerHTML = ''; $('tags').innerHTML = ''; $('banner').className = ''; $('spec').textContent = '';
  if (TOUCH) { $('tS1').innerHTML = icon(H.s1.icon); $('tS2').innerHTML = icon(H.s2.icon); $('tUlt').innerHTML = icon(H.ult.icon); }
}
function banner(html, t, c) { const b = $('banner'); b.innerHTML = html; b.className = 'on ' + (c || ''); G.bannerT = t || 1.5; }
function feedRow(html, c) { const d = document.createElement('div'); d.className = 'kf ' + (c || ''); d.innerHTML = html; $('feed').appendChild(d); setTimeout(() => d.remove(), 3700); while ($('feed').children.length > 5) $('feed').firstChild.remove(); }
function feed(html) { feedRow(html, 'info'); }
function feedKill(by, to) {
  const k = G.roster.get(by), v = G.roster.get(to); if (!v) return;
  const mk = (r) => `<span class="${r.team === G.myTeam ? 'al' : 'en'}">${r.name}</span>`;
  feedRow(k ? mk(k) + '<i class="kx"></i>' + mk(v) : mk(v) + ' 탈락', (by === G.me || to === G.me ? 'me ' : '') + ((k || v).team === G.myTeam ? 'ally' : 'enemy'));
}
function num(x, y, z, n, head) { const s = GFX.worldToScreen(x, y, z); if (!s) return; const d = document.createElement('div'); d.textContent = n; if (head) d.className = 'h'; d.style.left = (s[0] + (Math.random() * 30 - 15)) + 'px'; d.style.top = (s[1] - 10) + 'px'; $('nums').appendChild(d); setTimeout(() => d.remove(), 700); }
const nameOf = (id) => { const r = G.roster.get(id); return r ? `<b style="color:var(--${r.team === G.myTeam ? 'ally' : 'enemy'})">${r.name}</b>` : '?'; };
function updateHud(me, snap, dt) {
  const H = G.H;
  if (me) {
    put('hpNum', me.hp); cls('hpBox', 'low', me.hp <= H.hp * 0.3);
    sty('hpBar', '--hp', (me.hp / H.hp * 100).toFixed(1) + '%'); sty('hpBar', '--ar', Math.min(100 - me.hp / H.hp * 100, me.arm / H.hp * 100).toFixed(1) + '%');
    put('ammo', me.rel > 0 ? '--' : (G.online && G.lAm != null ? Math.max(0, G.lAm) : me.am)); cls('ammoBox', 'empty', me.rel <= 0 && me.am <= H.weapon.mag * 0.25);
    sty('relBar', '--p', (me.rel > 0 ? (1 - me.rel / H.weapon.reload) * 100 : 0).toFixed(0) + '%');
    for (let i = 0; i < 2; i++) { const id = 'ab' + i, cd = me.cd[i], full = (i ? H.s2 : H.s1).cd; cls(id, 'cd', cd > 0); put(id + 'n', cd > 0 ? Math.ceil(cd) : ''); sty(id, '--cd', (cd > 0 ? Math.min(1, cd / full) : 0).toFixed(2)); }
    cls('abU', 'rdy', me.ult >= 100); put('abUn', me.ult >= 100 ? '' : me.ult); sty('abU', '--u', (me.ult / 100).toFixed(2));
    if (TOUCH) { sty('tS1', 'opacity', me.cd[0] > 0 ? '0.35' : '1'); sty('tS2', 'opacity', me.cd[1] > 0 ? '0.35' : '1'); sty('tUlt', 'opacity', me.ult >= 100 ? '1' : '0.35'); }
    const fx = me.bf.filter((k) => BF_NAME[k]).map((k) => `<span class="${BF_NAME[k][1] ? 'bad' : ''}">${BF_NAME[k][0]}</span>`).join('');
    if (hc.fx !== fx) { hc.fx = fx; $('fx').innerHTML = fx; }
  }
  const tt = Math.max(0, Math.ceil(snap.pt));
  put('timer', snap.ph === 'live' ? Math.floor(tt / 60) + ':' + String(tt % 60).padStart(2, '0') : ''); put('rnd', 'ROUND ' + snap.rn);
  const mA = G.myTeam === 'A', sl = snap.sc[mA ? 0 : 1], sr = snap.sc[mA ? 1 : 0]; put('scL', sl); put('scR', sr);
  if (hc.pl !== sl) { hc.pl = sl; [...$('pipsL').children].forEach((c, i) => c.classList.toggle('on', i < sl)); }
  if (hc.pr !== sr) { hc.pr = sr; [...$('pipsR').children].forEach((c, i) => c.classList.toggle('on', i < sr)); }
  for (const p of snap.P) cls('pp' + p.id, 'dead', !p.al);
  G.hurt = Math.max(0, G.hurt - dt * 2.2); sty('hurt', 'opacity', G.hurt.toFixed(2)); G.hitm = Math.max(0, G.hitm - dt * 4); sty('hitm', 'opacity', G.hitm.toFixed(2));
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0) $('banner').className = ''; }
}

/* ---------- 이벤트 ---------- */
function gunPos(id) { const v = G.vp.get(id); if (!v) return null; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); return [v.x - s * 0.6 - c * 0.2, v.y + v.h * 0.72, v.z - c * 0.6 + s * 0.2]; }
function distVol(x, y, z) { const d = Math.hypot(x - GFX.camera.position.x, y - GFX.camera.position.y, z - GFX.camera.position.z); return clamp(1.1 - d / 45, 0.12, 1); }
function onEvent(e) {
  const fp = G.fp, mine = e.id === G.me;
  switch (e.t) {
    case 'shot': {
      if (mine && G.online) { if (e.h) GFX.burst(e.b[0], e.b[1], e.b[2], e.h === 2 ? 0xff6080 : 0xffd080, e.h === 2 ? 7 : 4, 3.5, 0.3); break; }
      const r = e.ent ? null : G.roster.get(e.id), H = r ? HERO[r.hero] : null, a = e.ent ? e.a : (mine && fp ? GFX.muzzleWorld() : gunPos(e.id)); if (!a) break;
      GFX.tracer(a, e.b, H ? H.look.accent : '#ffd080', H && H.weapon.scope ? 0.07 : 0.035);
      if (e.h) GFX.burst(e.b[0], e.b[1], e.b[2], e.h === 2 ? 0xff6080 : 0xffd080, e.h === 2 ? 7 : 4, 3.5, 0.3);
      if (e.n === 0) { SFX.play(e.ent ? 'turret' : H.look.gun, mine ? 1 : distVol(a[0], a[1], a[2]) * 0.8); if (mine) { GFX.kickVM(); G.rec = Math.min(0.09, G.rec + (H.weapon.scope ? 0.05 : H.weapon.pellets ? 0.04 : H.weapon.auto ? 0.009 : 0.025)); } else if (!e.ent) G.fireT.set(e.id, 1); }
      break;
    }
    case 'fire': { const r = G.roster.get(e.id); if (!r || (mine && G.online)) break; const a = gunPos(e.id); SFX.play(HERO[r.hero].look.gun, mine ? 1 : a ? distVol(a[0], a[1], a[2]) * 0.8 : 0.4); if (mine) { GFX.kickVM(); G.rec = Math.min(0.09, G.rec + 0.022); } else G.fireT.set(e.id, 1); break; }
    case 'hit':
      if (e.to) { const t = G.trg.get(e.to) || {}; t.hurt = 1; G.trg.set(e.to, t); }
      if (e.by === G.me && e.to !== G.me) { G.hitm = 1; $('hitm').className = e.head ? 'head' : ''; num(e.x, e.y, e.z, e.dmg, e.head); SFX.play(e.kill ? 'kill' : e.head ? 'head' : 'hit'); }
      if (e.to === G.me) { G.hurt = Math.min(1, G.hurt + 0.25 + e.dmg / 60); SFX.play('hurt'); }
      if (e.to) GFX.burst(e.x, e.y - 0.3, e.z, 0xff5a70, 5, 3, 0.35);
      break;
    case 'kill': { feedKill(e.by, e.to); if (e.to === G.me) G.killer = e.by; const v = G.vp.get(e.to); if (v) { GFX.burst(v.x, v.y + 1, v.z, 0xffffff, 26, 6, 0.7); GFX.ringFx(v.x, v.y + 0.1, v.z, 2, 0xffffff, 0.5); } break; }
    case 'sk': { const v = G.vp.get(e.id), r = G.roster.get(e.id); if (!v || !r) break; { const t = G.trg.get(e.id) || {}; t.cast = 1; G.trg.set(e.id, t); } if (mine) GFX.castVM(); const col = HERO[r.hero].look.accent; SFX.play(e.s === 2 ? 'ult' : 'skill', mine ? 1 : distVol(v.x, v.y, v.z)); GFX.burst(v.x, v.y + 1, v.z, col, e.s === 2 ? 40 : 14, e.s === 2 ? 7 : 4, 0.6, 2); GFX.ringFx(v.x, v.y + 0.1, v.z, e.s === 2 ? 4 : 1.6, col, 0.5); if (e.s === 2) feed(`${nameOf(e.id)} 궁극기 — ${HERO[r.hero].ult.name}`); break; }
    case 'boom': {
      const v = distVol(e.x, e.y, e.z), K = { exp: [0xff9040, 'boom'], pulse: [0x58e0d0, 'skill'], bell: [0xffd36a, 'bell'], steam: [0xe8e8f0, 'skill'], gust: [0xe8fff8, 'boom'], note: [0xffe08a, 'horn'], time: [0xb08cff, 'tp'], rush: [0xff7a3a, 'boom'], spark: [0xe8dcff, null], ent: [0xffb060, 'boom'] }[e.k] || [0xffffff, null];
      GFX.burst(e.x, e.y, e.z, K[0], e.k === 'spark' ? 6 : 22, 2 + e.r * 1.6, 0.5, e.k === 'steam' ? -1 : 5); GFX.shellFx(e.x, e.y, e.z, e.r, K[0], e.k === 'bell' ? 0.7 : 0.3);
      if (e.k === 'pulse' || e.k === 'bell' || e.k === 'gust') GFX.ringFx(e.x, e.y - 0.8, e.z, e.r, K[0], 0.6);
      if (K[1]) SFX.play(K[1], v * (e.k === 'note' ? 0.4 : 1)); if (e.k === 'exp' || e.k === 'bell') G.shakeT = Math.max(G.shakeT || 0, v * 0.35);
      break;
    }
    case 'heal': { const v = G.vp.get(e.id); if (v) { GFX.burst(v.x, v.y + 1, v.z, 0x7cff9a, 16, 2.5, 0.7, -2); SFX.play('heal', distVol(v.x, v.y, v.z)); } break; }
    case 'pick': { const p = G.map.pickups[e.i]; GFX.burst(p.x, p.y + 0.8, p.z, 0xff7ab0, 18, 3, 0.6, -1); SFX.play('heal', mine ? 1 : 0.4); break; }
    case 'pad': { const v = G.vp.get(e.id); if (v) { GFX.ringFx(v.x, v.y + 0.1, v.z, 2, 0xffe08a, 0.4); SFX.play('pad', mine ? 1 : distVol(v.x, v.y, v.z)); } break; }
    case 'tp': GFX.burst(e.a[0], e.a[1] + 1, e.a[2], 0xb9a6ff, 20, 3, 0.5, 0); GFX.burst(e.b[0], e.b[1] + 1, e.b[2], 0xb9a6ff, 20, 3, 0.5, 0); GFX.tracer([e.a[0], e.a[1] + 1, e.a[2]], [e.b[0], e.b[1] + 1, e.b[2]], 0xb9a6ff, 0.08); SFX.play('tp', mine ? 1 : 0.6); if (mine) G.pred.init = false; break;
    case 'wire': { const a = gunPos(e.id); if (a) GFX.tracer(a, e.b, 0xd8dee6, 0.03); break; }
    case 'rel': if (mine) SFX.play('reload'); break;
    case 'round': onRound(e); break;
  }
}
function onRound(e) {
  if (e.ph === 'pre') { G.killer = 0; G.pred.init = false; G.yaw = G.myTeam === 'A' ? -Math.PI / 2 : Math.PI / 2; G.pitch = 0; banner(`ROUND ${e.rn}<small>준비</small>`, 3.4); }
  else if (e.ph === 'live') { banner('FIGHT!', 0.9); SFX.play('go'); }
  else if (e.ph === 'post') { G.winTeam = e.win; const w = e.win === G.myTeam; banner((e.win === '' ? '무승부' : w ? '라운드 승리' : '라운드 패배') + `<small>${e.sc[G.myTeam === 'A' ? 0 : 1]} : ${e.sc[G.myTeam === 'A' ? 1 : 0]}</small>`, 3.6, e.win === '' ? '' : w ? 'win' : 'lose'); SFX.play(e.win === '' ? 'count' : w ? 'win' : 'lose'); }
  else if (e.ph === 'over') {
    G.over = true; const w = e.win === G.myTeam; if (document.pointerLockElement) document.exitPointerLock();
    $('resTitle').textContent = w ? '승리' : '패배'; $('resTitle').style.color = w ? 'var(--ally)' : 'var(--enemy)'; $('resScore').textContent = `${e.sc[G.myTeam === 'A' ? 0 : 1]} : ${e.sc[G.myTeam === 'A' ? 1 : 0]}`;
    $('resTable').innerHTML = '<tr><td>플레이어</td><td>영웅</td><td>처치</td><td>사망</td></tr>' + G.snap.P.map((p) => { const r = G.roster.get(p.id); return `<tr class="${r.team === G.myTeam ? 'al' : 'en'}"><td>${r.name}</td><td>${HERO[r.hero].name}</td><td>${p.k}</td><td>${p.d}</td></tr>`; }).join('');
    $('btnAgain').hidden = G.online; $('result').hidden = false;
  }
}

/* ---------- 프레임 ---------- */
function frame(dt) {
  if (S.screen !== 'game' || !G) { GFX.render('show', dt); return; }
  const PR = window.__prof, mk = (k) => { if (PR) { const n = performance.now(); PR[k] = (PR[k] || 0) + n - PR.t; PR.t = n; } }; if (PR) PR.t = performance.now();
  const inp = readInput(); G.zoomOn = inp.zoom;
  if (!G.online) {
    if (!G.paused) { if (!G.auto) G.sim.setInput(G.me, inp); let left = Math.min(dt, 0.1); while (left > 0.0001) { const st = Math.min(left, 1 / 45); G.sim.step(st); left -= st; } for (const e of G.sim.drain()) G.evq.push(e); }
    G.prev = G.snap; G.snap = G.sim.snapshot();
  } else { G.netT += dt; if (G.netT >= 1 / 30) { G.netT = Math.min(G.netT - 1 / 30, 1 / 30); if (!G.spect) { const sq = ++G.seq; send(Object.assign({ t: 'in', sq }, inp)); if (G.pred.init) { const L = G.hist[G.hist.length - 1]; if (L) { L.x = G.pred.x; L.y = G.pred.y; L.z = G.pred.z; } G.hist.push({ sq, x: G.pred.x, y: G.pred.y, z: G.pred.z }); if (G.hist.length > 90) G.hist.shift(); } } } }
  const snap = G.snap; if (!snap) { GFX.render('game', dt, false); return; }
  const me = snap.P.find((p) => p.id === G.me), pr = G.pred;
  if (G.auto && me) { G.yaw = me.yaw; G.pitch = me.pitch; }
  if (me && G.online && pr.init && me.al && !G.paused) { pr.yaw = G.yaw; if (!Number.isFinite(pr.vx + pr.vy + pr.vz)) { pr.vx = me.vx; pr.vy = me.vy; pr.vz = me.vz; } stepMove(pr, inp, Math.min(dt, 0.05), G.world); }
  if (me && G.online && !G.spect && !G.paused) localFire(me, inp, dt);
  if (me && !G.online) { pr.x = me.x; pr.y = me.y; pr.z = me.z; pr.ground = !!me.gr; pr.init = true; }
  mk('sim');
  // 보이는 상태 계산
  const views = [];
  for (const p of snap.P) {
    const r = G.roster.get(p.id); if (!r) continue; const H = HERO[r.hero]; let x = p.x, y = p.y, z = p.z, yaw = p.yaw, pitch = p.pitch;
    if (p.id === G.me && me) { x = pr.x; y = pr.y; z = pr.z; if (!G.auto) { yaw = G.yaw; pitch = G.pitch; } }
    else if (G.online) { const q = interpOf(p.id); if (q) { x = q.x; y = q.y; z = q.z; yaw = q.yaw; pitch = q.pitch; } }
    const ft = G.fireT.get(p.id) || 0; if (ft) G.fireT.set(p.id, 0); const tg = G.trg.get(p.id); if (tg) G.trg.delete(p.id);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const v = { id: p.id, hero: r.hero, team: r.team, x, y, z, yaw, pitch, h: H.h, speed: Math.hypot(p.vx, p.vz), fwd: -sy * p.vx - cy * p.vz, side: cy * p.vx - sy * p.vz, vy: p.vy, ground: !!p.gr, alive: !!p.al, bf: p.bf, fire: !!ft,
      hurt: !!(tg && tg.hurt), cast: !!(tg && tg.cast), reload: p.rel > 0, zoom: !!p.zm, dash: p.dT > 0, cheer: snap.ph === 'post' && G.winTeam === r.team && !!p.al };
    views.push(v); G.vp.set(p.id, v);
  }
  mk('views');
  // 카메라
  const cam = GFX.camera, alive = me && me.al && !G.spect; G.fp = !!alive;
  const zoomF = alive && inp.zoom && me.rel <= 0 ? G.H.weapon.zoom : 1; G.fov = lerp(G.fov, (TOUCH ? 72 : 80) * zoomF + (alive && me.dT > 0 ? 9 : 0), Math.min(1, dt * 14)); cam.fov = G.fov; cam.updateProjectionMatrix();
  if (alive) {
    const ty = pr.y + G.H.h * 0.88; G.camY = Math.abs(ty - G.camY) > 1.5 ? ty : lerp(G.camY, ty, Math.min(1, dt * 22));
    let sy = 0, sp = 0; if (me.bf.includes('shake')) { const t = performance.now() / 1000; sy = Math.sin(t * 7.3) * 0.035 + Math.sin(t * 13.1) * 0.02; sp = Math.cos(t * 9.1) * 0.03; }
    if (G.shakeT > 0) { G.shakeT -= dt; sy += (Math.random() - 0.5) * G.shakeT * 0.12; sp += (Math.random() - 0.5) * G.shakeT * 0.12; }
    if (me.gr && !G.wasGr && G.lastVy < -5) G.camLand = Math.min(1, -G.lastVy / 14); G.wasGr = !!me.gr; G.lastVy = me.vy; G.camLand = Math.max(0, G.camLand - dt * 5); G.rec = Math.max(0, G.rec - dt * (0.25 + G.rec * 9));
    cam.position.set(pr.x, G.camY - Math.sin(G.camLand * Math.PI) * 0.09, pr.z); cam.rotation.set(G.pitch + sp + G.rec * 0.45, G.yaw + sy, 0);
    $('spec').textContent = '';
  } else {
    let t = views.find((v) => v.alive && v.team === G.myTeam && v.id !== G.me) || views.find((v) => v.id === G.killer && v.alive) || views.find((v) => v.id === G.me) || views[0];
    if (t) { const yaw = t.id === G.me ? G.yaw : t.yaw, s = Math.sin(yaw), c = Math.cos(yaw); cam.position.set(t.x + s * 3.6, t.y + 2.4, t.z + c * 3.6); cam.lookAt(t.x, t.y + 1.2, t.z); const r = G.roster.get(t.id); $('spec').innerHTML = t.id === G.me ? '쓰러졌습니다' : `관전 중 — ${nameOf(t.id)} (${HERO[r.hero].name})`; }
  }
  cam.updateMatrixWorld();
  mk('cam');
  for (const e of G.evq) onEvent(e); G.evq.length = 0;
  if (!G) return;
  // 준비 단계 초읽기
  if (snap.ph === 'pre') { const n = Math.ceil(snap.pt); if (n !== G.lastCount && n <= 3 && n > 0) { G.lastCount = n; SFX.play('count'); banner(`ROUND ${snap.rn}<small>${n}</small>`, 1.2); } } else G.lastCount = 0;
  mk('events');
  updateHud(me, snap, dt);
  // 조준선·스코프·이름표
  const scoped = alive && inp.zoom && G.H.weapon.scope && me.rel <= 0; $('scope').style.opacity = scoped ? 1 : 0; $('cross').style.display = alive && !scoped ? '' : 'none';
  if (alive) $('cross').style.setProperty('--g', (5 + (G.H.weapon.scope ? 14 : G.H.weapon.spread * 220) * (inp.zoom ? 0.6 : 1) + Math.hypot(me.vx, me.vz) * 0.5 + (me.gr ? 0 : 5)) + 'px');
  let tags = '';
  for (const v of views) { if (v.id === G.me || !v.alive) continue; const ally = v.team === G.myTeam, rev = v.bf.includes('rev'); if (!ally && !rev) continue; const s = GFX.worldToScreen(v.x, v.y + v.h + 0.35, v.z); if (s) tags += `<div class="${ally ? '' : 'en'}" style="left:${s[0]}px;top:${s[1]}px">${G.roster.get(v.id).name}</div>`; }
  if (G.lastTags !== tags) { $('tags').innerHTML = tags; G.lastTags = tags; }
  mk('hud');
  GFX.update(dt, snap, views, G.me, G.myTeam, G.fp); mk('gfxUpdate');
  GFX.updateVM(dt, { visible: G.fp && !scoped, speed: me ? Math.hypot(me.vx, me.vz) : 0, ground: me ? !!me.gr : true, rel: me && me.rel > 0 ? 1 - me.rel / G.H.weapon.reload : 0, dyaw: G.yaw - G.lyaw, dpitch: G.pitch - G.lpitch, zoom: inp.zoom && !!me && me.rel <= 0, vy: me ? me.vy : 0, dash: !!me && me.dT > 0 });
  G.lyaw = G.yaw; G.lpitch = G.pitch;
  mk('vm');
  GFX.render('game', dt, G.fp && !scoped); mk('render');
}

/* ---------- 시작 ---------- */
GFX.setQuality(store.q || 'auto'); GFX.init($('c')); buildMenu(); initTouch(); showMenu();
let last = performance.now();
let fAcc = 0, fN = 0;
function loop(now) { const dt = Math.min(0.1, (now - last) / 1000); if (S.screen === 'game' && G && !G.paused && !document.hidden && now - last < 250) { fAcc += now - last; if (++fN >= 75) { GFX.adapt(fAcc / fN); fAcc = 0; fN = 0; } } last = now; try { frame(dt); } catch (e) { console.error(e); } requestAnimationFrame(loop); }
requestAnimationFrame(loop);
// 테스트 훅: 창이 가려져 rAF가 멈춰도 프레임을 직접 진행
window.__sf = { S, get G() { return G; }, step(n, dt) { for (let i = 0; i < (n || 1); i++) frame(dt || 1 / 60); }, startSP, quit, GFX, keys, T, setOpt(o) { Object.assign(S.opt, o); }, pickHero };
