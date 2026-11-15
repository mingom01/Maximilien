// SEFAED — 렌더링: 맵·조명·이펙트·동적 오브젝트·1인칭 총·캐릭터 진열
import * as THREE from '../lib/three.module.min.js';
import { CharModel, buildGun, toon, glow, GRAD, fuse, mergeGeos, VC } from './chars.js';
import { HERO } from '../shared/data.js';

export const MOBILE = matchMedia('(pointer: coarse)').matches || /[?&]touch=1/.test(location.search);
export const ALLY = 0x38e0c8, ENEMY = 0xff7a3a;
export let renderer, scene, camera, vmScene, vmCam, showScene, showCam;
let mapGroup = null, dyn = null, mapRef = null, time = 0;
const chars = new Map(), projM = new Map(), zoneM = new Map(), entM = new Map();
let pickM = [], padM = [], dust = null, lampGlows = [], anim = [];
const matC = new Map(), cm = (k, f) => { if (!matC.has(k)) matC.set(k, f()); return matC.get(k); };
// 그래픽 품질: post 후처리, samples 계단 현상 제거, shadow 그림자 해상도(0=끔), lights 점광원 수, dpr 최대 배율, scale 자동 해상도 비율
export const Q = { name: 'high', post: true, samples: 4, shadow: 2048, lights: 8, dpr: 2, scale: 1, auto: true };
const QSET = { high: { post: true, samples: 4, shadow: 2048, lights: 6, dpr: 2 }, mid: { post: true, samples: 2, shadow: 2048, lights: 3, dpr: 1 }, low: { post: false, samples: 0, shadow: 1024, lights: 0, dpr: 1 } };
let glowQ = [], glowPts = null, glowMat = null;
function applyDpr() { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : Q.dpr) * Q.scale); }
export function setQuality(q) { Q.auto = q === 'auto' || !QSET[q]; Object.assign(Q, QSET[Q.auto ? 'high' : q]); Q.name = Q.auto ? 'high' : q; Q.scale = 1; Q.slow = 0; Q.fast = 0; if (renderer) { applyDpr(); resize(); } }
// 자동 품질: 평균 프레임 시간(ms)을 받아 해상도 → 품질 단계 순으로 낮춘다
export function adapt(ms) {
  if (!Q.auto || MOBILE) return;
  if (ms > 21) { Q.fast = 0; if (++Q.slow < 2) return; Q.slow = 0;
    if (Q.scale > 0.72) Q.scale = Math.max(0.7, Q.scale - 0.12);
    else if (Q.name === 'high') { Object.assign(Q, QSET.mid); Q.name = 'mid'; Q.scale = 0.9; Q.reload = true; }
    else if (Q.name === 'mid') { Object.assign(Q, QSET.low); Q.name = 'low'; Q.scale = 1; Q.reload = true; }
    else return;
    applyDpr(); resize();
  } else if (ms < 17.4) { Q.slow = 0; if (++Q.fast >= 6 && Q.scale < 1) { Q.fast = 0; Q.scale = Math.min(1, Q.scale + 0.06); applyDpr(); resize(); } }
  else { Q.slow = 0; Q.fast = 0; }
}

/* ---------- 공용 텍스처 ---------- */
function canvasTex(w, h, fn, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
const glowTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, false);
const smokeTex = canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(225,225,235,0.95)'); g.addColorStop(0.6, 'rgba(190,190,205,0.7)'); g.addColorStop(1, 'rgba(170,170,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, false);
const fadeTex = canvasTex(4, 64, (x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.7)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64); }, false);

const medalTex = canvasTex(512, 512, (x) => {
  x.translate(256, 256);
  const rg = (r, col, lw) => { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); };
  x.fillStyle = 'rgba(40,22,30,0.85)'; x.beginPath(); x.arc(0, 0, 250, 0, 7); x.fill();
  for (let i = 0; i < 16; i++) { x.save(); x.rotate(i / 16 * Math.PI * 2); x.fillStyle = i % 2 ? '#8a2a2c' : '#236a6c'; x.beginPath(); x.moveTo(0, -238); x.lineTo(26, -120); x.lineTo(0, -96); x.lineTo(-26, -120); x.closePath(); x.fill(); x.fillStyle = '#d9a84a'; x.beginPath(); x.moveTo(0, -238); x.lineTo(7, -150); x.lineTo(0, -130); x.lineTo(-7, -150); x.closePath(); x.fill(); x.restore(); }
  rg(246, '#d9a84a', 8); rg(228, '#3a1f24', 4); rg(96, '#d9a84a', 6); rg(82, '#c4a273', 10);
}, false);
/* ---------- 맵 재질 그리기 ---------- */
const PAL = {
  hall: [{ a: '#d9a84a', b: '#8a2a2c', c: '#c4a273', d: '#33191f', e: '#9a5a34' }, { a: '#cfa348', b: '#236a6c', c: '#7d909c', d: '#1a1f33', e: '#43356e' }],
  boiler: [{ a: '#d08a45', b: '#7a3320', c: '#c9a57a', d: '#2a1c18', e: '#8a5a3a' }, { a: '#58c8b8', b: '#1f5a5a', c: '#7f9a98', d: '#14262a', e: '#2f4f6a' }],
  library: [{ a: '#d9a84a', b: '#3f5a3a', c: '#b89a6a', d: '#2a1d14', e: '#7a4a26' }, { a: '#c9b070', b: '#27406e', c: '#8a94a8', d: '#141a2c', e: '#3a3a5e' }],
  dock: [{ a: '#d08a45', b: '#a3482c', c: '#b7a68c', d: '#2a211e', e: '#7a5a40' }, { a: '#7fd0d8', b: '#2c5f7a', c: '#93a4ad', d: '#16242c', e: '#4a6068' }],
  theatre: [{ a: '#e0b050', b: '#9a1f2e', c: '#d8b88a', d: '#2e1218', e: '#a8552e' }, { a: '#cfd6e6', b: '#2a3f9a', c: '#96a2c4', d: '#141a3a', e: '#4a4a8a' }],
  garden: [{ a: '#d9a84a', b: '#7a4a6a', c: '#d8cdb8', d: '#2a2438', e: '#9a7a5a' }, { a: '#9fd0e8', b: '#2f5f8a', c: '#b8c4d8', d: '#1a2440', e: '#3f6f7a' }],
};
const mute = (h) => { const c = new THREE.Color(h), o = {}; c.getHSL(o); c.setHSL(o.h, o.s * 0.66, o.l * 0.9 + 0.035); return '#' + c.getHexString(); };
for (const k in PAL) for (const p of PAL[k]) for (const c in p) p[c] = mute(p[c]);
// 붓 자국·얼룩·가장자리 그늘을 덧칠해 손으로 칠한 느낌을 낸다
function paint(x, W, H, m) {
  const wrap = (fn) => { for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
  for (let i = 0; i < 30; i++) {
    const px = Math.random() * W, py = Math.random() * H, r = 18 + Math.random() * Math.min(W, H) * 0.3, lite = Math.random() < 0.5;
    wrap(() => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, lite ? 'rgba(255,236,200,0.07)' : 'rgba(30,14,40,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); });
  }
  x.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const px = Math.random() * W, py = Math.random() * H, a = (Math.random() - 0.5) * 0.9, l = 10 + Math.random() * 26;
    x.strokeStyle = Math.random() < 0.5 ? 'rgba(255,240,215,0.045)' : 'rgba(20,10,30,0.05)'; x.lineWidth = 3 + Math.random() * 6;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  const edge = (x0, y0, x1, y1, a) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(18,8,22,' + a + ')'); g.addColorStop(1, 'rgba(18,8,22,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); };
  if (m === 'wall') { edge(0, H, 0, H - H * 0.09, 0.5); edge(0, 0, 0, H * 0.4, 0.38); }
  else if (MATS[m] && MATS[m][5]) { const e = Math.min(W, H) * 0.16; edge(0, 0, e, 0, 0.3); edge(W, 0, W - e, 0, 0.3); edge(0, 0, 0, e, 0.22); edge(0, H, 0, H - e, 0.36); }
}
const poolTex = canvasTex(128, 128, (x) => {
  x.filter = 'blur(3px)';
  for (const [r, a] of [[58, 0.3], [43, 0.34], [27, 0.36]]) { x.fillStyle = 'rgba(255,255,255,' + a + ')'; x.beginPath(); for (let i = 0; i <= 16; i++) { const t = i / 16 * Math.PI * 2, rr = r * (0.84 + 0.2 * Math.sin(t * 3 + r) + 0.1 * Math.sin(t * 5 + r * 2)), px = 64 + Math.cos(t) * rr * 0.86, py = 66 + Math.sin(t) * rr; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.closePath(); x.fill(); }
}, false);
const poolGeo = new THREE.PlaneGeometry(1, 1);
const ring = (x, cx, cy, r, col, lw) => { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); };
const fan = (x, cx, cy, r, col) => { x.fillStyle = col; for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) / 5 * Math.PI; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, r, a - 0.22, a + 0.22); x.closePath(); x.fill(); } x.beginPath(); x.arc(cx, cy, r * 0.25, Math.PI, 0); x.fill(); };
const speck = (x, W, H, col, n, s) => { x.fillStyle = col; for (let i = 0; i < n; i++) x.fillRect(Math.random() * W, Math.random() * H, s * (0.5 + Math.random()), s * (0.5 + Math.random())); };
// 재질 정의: [가로m, 세로m, 캔버스w, 캔버스h, 그리기, fit(상자에 맞춤), emissive]
const MATS = {
  floor: [4, 4, 256, 256, (x, W, H, p) => {
    x.fillStyle = p.c; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = ['rgba(0,0,0,0.07)', 'rgba(255,240,210,0.06)', 'rgba(0,0,0,0.02)', 'rgba(255,240,210,0.02)'][(i * 2 + j)]; x.fillRect(i * 128, j * 128, 128, 128); }
    x.strokeStyle = 'rgba(30,16,26,0.42)'; x.lineWidth = 3; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, H); x.moveTo(0, i * 128); x.lineTo(W, i * 128); x.stroke(); }
    x.strokeStyle = 'rgba(255,240,215,0.1)'; x.lineWidth = 1.5; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) x.strokeRect(i * 128 + 9, j * 128 + 9, 110, 110);
    x.fillStyle = p.e; for (const [a, b] of [[0, 0], [128, 128], [0, 128], [128, 0], [256, 0], [0, 256], [256, 256], [256, 128], [128, 256]]) { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.fillRect(-13, -13, 26, 26); x.restore(); }
    x.fillStyle = p.a; for (const [a, b] of [[0, 0], [128, 128], [0, 128], [128, 0], [256, 0], [0, 256], [256, 256], [256, 128], [128, 256]]) { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.fillRect(-5, -5, 10, 10); x.restore(); }
    speck(x, W, H, 'rgba(0,0,0,0.05)', 160, 3);
  }],
  wall: [4, 11, 256, 704, (x, W, H, p) => {
    const Y = (m) => H - m / 11 * H;
    x.fillStyle = p.c; x.fillRect(0, 0, W, H); speck(x, W, H, 'rgba(255,255,255,0.07)', 300, 5); speck(x, W, H, 'rgba(0,0,0,0.05)', 300, 5);
    x.fillStyle = p.b; x.fillRect(0, Y(1.3), W, H); x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 3; for (let i = 0; i < 4; i++) x.strokeRect(i * 64 + 8, Y(1.2), 48, Y(0.15) - Y(1.2));
    x.fillStyle = p.a; x.fillRect(0, Y(1.45), W, Y(1.3) - Y(1.45)); for (let i = 0; i < 4; i++) { x.save(); x.translate(i * 64 + 32, Y(0.7)); x.rotate(Math.PI / 4); x.fillRect(-6, -6, 12, 12); x.restore(); }
    x.fillStyle = p.d; x.fillRect(0, Y(4.9), W, Y(4.1) - Y(4.9)); for (let i = 0; i < 4; i++) { ring(x, i * 64 + 32, Y(4.5), 17, p.a, 6); ring(x, i * 64 + 32, Y(4.5), 5, p.a, 4); }
    x.fillStyle = p.a; x.fillRect(0, Y(4.95), W, 4); x.fillRect(0, Y(4.1), W, 4);
    x.globalAlpha = 0.4; for (let i = 0; i < 2; i++) fan(x, i * 128 + 64, Y(2.3), 24, p.b); x.globalAlpha = 1;
    x.fillStyle = p.d; x.fillRect(0, 0, W, Y(8.6)); x.fillStyle = p.a; x.fillRect(0, Y(8.6), W, 5); for (let i = 0; i < 2; i++) fan(x, i * 128 + 64, Y(8.9), 34, p.e);
    x.globalAlpha = 0.3; for (let i = 0; i < 2; i++) fan(x, i * 128 + 64, Y(6.6), 22, p.b); x.globalAlpha = 1;
  }],
  deck: [2, 2, 128, 128, (x, W, H, p) => { x.fillStyle = p.e; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(W, i * 32); x.stroke(); } speck(x, W, H, 'rgba(0,0,0,0.1)', 80, 6); x.fillStyle = p.a; for (let i = 0; i < 4; i++) { x.fillRect(6, i * 32 + 14, 4, 4); x.fillRect(W - 10, i * 32 + 14, 4, 4); } }],
  rail: [1, 0.9, 128, 128, (x, W, H, p) => { x.fillStyle = p.d; x.fillRect(0, 0, W, H); x.fillStyle = p.a; x.fillRect(0, 0, W, 16); x.fillRect(0, H - 12, W, 12); x.fillRect(0, 0, 8, H); ring(x, 68, 68, 30, p.a, 9); ring(x, 68, 68, 9, p.a, 6); }, 1],
  pillar: [1, 2.9, 96, 256, (x, W, H, p) => { x.fillStyle = p.b; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 4; i++) x.fillRect(i * 24 + 16, 0, 5, H); x.fillStyle = p.a; x.fillRect(0, 0, W, 30); x.fillRect(0, H - 34, W, 34); x.fillRect(0, 60, W, 6); x.fillStyle = p.d; x.fillRect(0, H - 14, W, 14); ring(x, 48, 130, 20, p.a, 7); ring(x, 48, 130, 5, p.a, 4); }, 1],
  tower: [2.6, 5.5, 192, 384, (x, W, H, p) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffcf70'); g.addColorStop(1, '#b0621f'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(40,20,10,0.75)'; x.lineWidth = 3; for (let i = -8; i < 16; i++) { x.beginPath(); x.moveTo(i * 24, 0); x.lineTo(i * 24 + H * 0.5, H); x.moveTo(i * 24, 0); x.lineTo(i * 24 - H * 0.5, H); x.stroke(); } x.strokeStyle = p.a; x.lineWidth = 12; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 96, 0); x.lineTo(i * 96, H); x.stroke(); } for (let j = 0; j <= 3; j++) { x.beginPath(); x.moveTo(0, j * 128); x.lineTo(W, j * 128); x.stroke(); } x.fillStyle = p.d; x.fillRect(0, H - 40, W, 40); x.fillStyle = p.a; for (let i = 0; i < 8; i++) x.fillRect(i * 24 + 9, H - 24, 6, 6); }, 1, 0.28],
  kiosk: [3, 3, 256, 256, (x, W, H, p) => { x.fillStyle = p.d; x.fillRect(0, 0, W, H); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? p.c : p.b; x.fillRect(i * 32, 0, 32, 52); } x.fillStyle = p.a; x.fillRect(0, 52, W, 8); x.fillStyle = '#6a5a3a'; x.fillRect(30, 76, W - 60, 90); x.strokeStyle = 'rgba(0,0,0,0.4)'; x.lineWidth = 3; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(30, 82 + i * 11); x.lineTo(W - 30, 82 + i * 11); x.stroke(); } x.fillStyle = p.b; x.fillRect(16, 180, W - 32, 62); fan(x, 128, 236, 40, p.a); x.strokeStyle = p.a; x.lineWidth = 6; x.strokeRect(10, 66, W - 20, H - 76); }, 1],
  wall2: [2, 3.4, 128, 256, (x, W, H, p) => { x.fillStyle = p.d; x.fillRect(0, 0, W, H); x.fillStyle = p.b; x.fillRect(14, 20, W - 28, H - 40); x.strokeStyle = p.a; x.lineWidth = 6; x.strokeRect(10, 14, W - 20, H - 28); ring(x, 64, 90, 26, p.a, 7); fan(x, 64, 210, 34, p.a); }, 1],
  crate: [1.2, 1.1, 128, 128, (x, W, H, p) => { x.fillStyle = p.b; x.fillRect(0, 0, W, H); fan(x, 64, 104, 44, p.e); x.strokeStyle = p.a; x.lineWidth = 12; x.strokeRect(6, 6, W - 12, H - 12); x.fillStyle = p.d; for (const [a, b] of [[10, 10], [W - 18, 10], [10, H - 18], [W - 18, H - 18]]) x.fillRect(a, b, 8, 8); }, 1],
  step: [1, 0.4, 128, 64, (x, W, H, p) => { x.fillStyle = p.c; x.fillRect(0, 0, W, H); x.fillStyle = p.a; x.fillRect(0, 0, W, 9); x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(0, 9, W, 5); speck(x, W, H, 'rgba(0,0,0,0.06)', 60, 4); }, 1],
  roof: [4, 4, 256, 256, (x, W, H, p) => { x.fillStyle = '#0d0f18'; x.fillRect(0, 0, W, H); const cs = ['#16264f', '#1c3566', '#8a5a22', '#121d3e', '#16264f', '#0d1530', '#1a4a4c']; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = cs[(i * 3 + j * 5 + ((i * j) % 3)) % cs.length]; x.fillRect(i * 64 + 9, j * 64 + 9, 46, 46); } x.strokeStyle = '#1a1c26'; x.lineWidth = 10; x.strokeRect(0, 0, W, H); x.beginPath(); x.moveTo(0, 128); x.lineTo(W, 128); x.moveTo(128, 0); x.lineTo(128, H); x.stroke(); }, 0, 0.2],
  pipe: [1, 2.4, 128, 256, (x, W, H, p) => { const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, p.e); g.addColorStop(0.5, p.a); g.addColorStop(1, p.e); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = p.d; for (let j = 0; j < 4; j++) { x.fillRect(0, j * 64 + 26, W, 12); } x.fillStyle = p.c; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 13, j * 64 + 29, 6, 6); }],
  tank: [3, 3, 256, 256, (x, W, H, p) => { x.fillStyle = p.b; x.fillRect(0, 0, W, H); x.fillStyle = p.a; for (let j = 0; j < 4; j++) x.fillRect(0, j * 80 + 4, W, 14); x.fillStyle = p.d; x.beginPath(); x.arc(128, 128, 40, 0, 7); x.fill(); x.fillStyle = '#f2e8c8'; x.beginPath(); x.arc(128, 128, 30, 0, 7); x.fill(); x.strokeStyle = '#a02020'; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 128); x.lineTo(148, 110); x.stroke(); ring(x, 128, 128, 38, p.a, 6); }, 1],
  grass: [4, 4, 256, 256, (x, W, H) => { x.fillStyle = '#2f5a3f'; x.fillRect(0, 0, W, H); speck(x, W, H, '#3d7a4c', 700, 5); speck(x, W, H, '#254a36', 500, 5); speck(x, W, H, '#e8d890', 22, 4); speck(x, W, H, '#c890d8', 16, 4); }],
  stone: [3, 2.3, 256, 192, (x, W, H, p) => { x.fillStyle = p.c; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 3; for (let j = 0; j < 4; j++) { x.beginPath(); x.moveTo(0, j * 48); x.lineTo(W, j * 48); x.stroke(); for (let i = 0; i < 4; i++) { const o = (j % 2) * 32 + i * 64; x.beginPath(); x.moveTo(o, j * 48); x.lineTo(o, j * 48 + 48); x.stroke(); } } speck(x, W, H, 'rgba(60,120,70,0.5)', 60, 7); x.fillStyle = p.a; x.fillRect(0, 0, W, 6); }],
  glass: [2, 3.4, 128, 256, (x, W, H, p) => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#9fe8e0'); g.addColorStop(1, '#4f9fc0'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.moveTo(10, 120); x.lineTo(60, 20); x.lineTo(80, 20); x.lineTo(30, 120); x.fill(); x.strokeStyle = '#f4efe3'; x.lineWidth = 9; x.strokeRect(0, 0, W, H); x.beginPath(); x.moveTo(64, 0); x.lineTo(64, H); x.moveTo(0, 128); x.lineTo(W, 128); x.stroke(); x.fillStyle = p.d; x.fillRect(0, H - 22, W, 22); }, 1, 0.35],
  hedge: [2, 2, 128, 128, (x, W, H) => { x.fillStyle = '#1f4a34'; x.fillRect(0, 0, W, H); for (let i = 0; i < 160; i++) { x.fillStyle = ['#2f6a44', '#3f8a54', '#183a2a'][i % 3]; x.beginPath(); x.ellipse(Math.random() * W, Math.random() * H, 7, 4, Math.random() * 3, 0, 7); x.fill(); } speck(x, W, H, '#f0a0c0', 10, 4); }],
  'library:wall2': [2, 3, 256, 256, drawBooks, 1],
  'dock:wall2': [3, 2.6, 256, 256, drawContainer, 1],
  'theatre:wall2': [2, 3, 256, 256, drawCurtain, 1],
};
function drawBooks(x, W, H, p) {
  x.fillStyle = p.d; x.fillRect(0, 0, W, H);
  const cols = [p.b, p.e, p.a, '#7a3636', '#34507a', '#b8a888', '#4a6a4a'], rows = 4, rh = H / rows;
  for (let r = 0; r < rows; r++) {
    let bx = 10; const base = (r + 1) * rh - 8;
    while (bx < W - 18) { const bw = 9 + Math.random() * 11, bh = rh * (0.55 + Math.random() * 0.25); x.fillStyle = cols[Math.floor(Math.random() * cols.length)]; x.fillRect(bx, base - bh, bw, bh); x.fillStyle = 'rgba(255,230,170,0.5)'; x.fillRect(bx + 2, base - bh * 0.75, bw - 4, 2.5); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(bx + bw - 1.5, base - bh, 1.5, bh); bx += bw + 1; }
    x.fillStyle = p.e; x.fillRect(0, base, W, 8); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, base + 8, W, 4);
  }
  x.strokeStyle = p.a; x.lineWidth = 9; x.strokeRect(4, 4, W - 8, H - 8);
}
function drawContainer(x, W, H, p) {
  x.fillStyle = p.b; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,240,220,0.07)'; x.fillRect(i * 16, 14, 8, H - 28); }
  x.fillStyle = p.d; x.fillRect(0, 0, W, 14); x.fillRect(0, H - 14, W, 14); x.fillRect(0, 0, 10, H); x.fillRect(W - 10, 0, 10, H);
  x.fillStyle = 'rgba(255,245,225,0.8)'; x.font = '900 54px sans-serif'; x.textAlign = 'center'; x.fillText('S-' + (10 + Math.floor(Math.random() * 80)), W / 2, H * 0.48);
  x.fillStyle = p.a; x.fillRect(W / 2 - 60, H * 0.58, 120, 9);
  for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(90,40,20,0.3)'; x.beginPath(); x.ellipse(Math.random() * W, Math.random() * H, 3 + Math.random() * 7, 2 + Math.random() * 3, 0, 0, 7); x.fill(); }
}
function drawCurtain(x, W, H, p) {
  for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(i * 32, 0, i * 32 + 32, 0); g.addColorStop(0, p.d); g.addColorStop(0.5, p.b); g.addColorStop(1, p.d); x.fillStyle = g; x.fillRect(i * 32, 0, 32, H); }
  x.fillStyle = p.b; x.fillRect(0, 0, W, 34); x.fillStyle = p.a; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(i * 64 + 32, 34, 32, 0, Math.PI); x.fill(); } x.fillStyle = p.b; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(i * 64 + 32, 30, 28, 0, Math.PI); x.fill(); }
  x.fillStyle = p.a; x.fillRect(0, H - 16, W, 6); for (let i = 0; i < 32; i++) x.fillRect(i * 8 + 2, H - 10, 3, 10);
}
const texCache = new Map();
function mapMat(theme, m, side) {
  const k = theme + m + side; if (texCache.has(k)) return texCache.get(k);
  const d = MATS[theme + ':' + m] || MATS[m] || MATS.wall2, pal = PAL[theme][side > 0 ? 1 : 0];
  const t = canvasTex(d[2] * 2, d[3] * 2, (x) => { x.scale(2, 2); d[4](x, d[2], d[3], pal); if (m !== 'glass' && m !== 'roof') paint(x, d[2], d[3], m); });
  const mat = new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD });
  if (d[6]) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = t; mat.emissiveIntensity = d[6]; }
  const r = { mat, su: d[0], sv: d[1], fit: !!d[5] }; texCache.set(k, r); return r;
}

/* ---------- 초기화 ---------- */
export function init(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
  if (Q.auto) { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; if (/Intel|UHD|Iris|Mali|Adreno|PowerVR|SwiftShader|Microsoft Basic/i.test(n) && !/Arc\b/i.test(n)) { Object.assign(Q, QSET.mid); Q.name = 'mid'; } }
  applyDpr();
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !MOBILE; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false;
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(78, 1, 0.08, 200); camera.rotation.order = 'YXZ';
  vmScene = new THREE.Scene(); vmCam = new THREE.PerspectiveCamera(58, 1, 0.02, 10);
  vmScene.add(new THREE.HemisphereLight(0xfff0d8, 0x40364a, 1.5)); const vl = new THREE.DirectionalLight(0xffffff, 1.6); vl.position.set(1, 2, 1.5); vmScene.add(vl);
  // 진열장
  showScene = new THREE.Scene(); showScene.background = null; showCam = new THREE.PerspectiveCamera(32, 1, 0.1, 50); showCam.position.set(0, 1.3, 5.3); showCam.lookAt(0, 0.62, 0); showScene.background = new THREE.Color(0x14171d);
  showScene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a2f48, 1.5)); const sl = new THREE.DirectionalLight(0xffe2b0, 2); sl.position.set(2, 3, 3); showScene.add(sl); const s2 = new THREE.DirectionalLight(0x58e0d0, 1.2); s2.position.set(-3, 1, -2); showScene.add(s2);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.12, 40), toon('#1c2028')); ped.position.y = -0.06; showScene.add(ped);
  const pr = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.03, 8, 48), toon('#d9a84a')); pr.rotation.x = Math.PI / 2; showScene.add(pr);
  initFx(); initPost(); resize();
  addEventListener('resize', resize);
}
export function resize() {
  const w = innerWidth || 1, h = innerHeight || 1; renderer.setSize(w, h, false); sizePost();
  for (const c of [camera, vmCam, showCam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
}

/* ---------- 맵 ---------- */
export function loadMap(map) {
  if (mapGroup) { scene.remove(mapGroup); mapGroup.traverse((o) => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); }
  if (dyn) scene.remove(dyn);
  for (const m of [chars, projM, zoneM, entM]) m.clear();
  glowQ = []; glowPts = null;
  mapRef = map; mapGroup = new THREE.Group(); dyn = new THREE.Group(); scene.add(mapGroup); scene.add(dyn);
  scene.background = new THREE.Color(map.sky); scene.fog = new THREE.Fog(map.fog[0], map.fog[1], map.fog[2]);
  // 상자 → 재질별 병합 메시
  const groups = new Map();
  const add = (b, side) => {
    const k = b.m + '|' + side; if (!groups.has(k)) groups.set(k, { pos: [], nor: [], uv: [], idx: [], m: b.m, side });
    const g = groups.get(k), info = mapMat(map.theme, b.m, side), su = info.su, sv = info.sv, fit = info.fit;
    const X = [b.x0, b.x1], Y = [b.y0, b.y1], Z = [b.z0, b.z1], lx = b.x1 - b.x0, ly = b.y1 - b.y0, lz = b.z1 - b.z0;
    const tile = (l, s) => Math.max(1, Math.round(l / s));
    const face = (n, vs) => {
      const base = g.pos.length / 3;
      for (const v of vs) {
        g.pos.push(v[0], v[1], v[2]); g.nor.push(n[0], n[1], n[2]);
        let u, w;
        if (n[1]) { if (fit) { u = (v[0] - b.x0) / lx * tile(lx, su); w = (v[2] - b.z0) / lz * tile(lz, su); } else { u = v[0] / su; w = v[2] / su; } }
        else { const c = n[0] ? v[2] : v[0], c0 = n[0] ? b.z0 : b.x0, l = n[0] ? lz : lx; if (fit) { u = (c - c0) / l * tile(l, su); w = (v[1] - b.y0) / ly * (b.m === 'tower' ? tile(ly, sv) : 1); } else { u = c / su; w = v[1] / sv; } }
        g.uv.push(u, w);
      }
      g.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    face([1, 0, 0], [[X[1], Y[0], Z[1]], [X[1], Y[0], Z[0]], [X[1], Y[1], Z[0]], [X[1], Y[1], Z[1]]]);
    face([-1, 0, 0], [[X[0], Y[0], Z[0]], [X[0], Y[0], Z[1]], [X[0], Y[1], Z[1]], [X[0], Y[1], Z[0]]]);
    face([0, 0, 1], [[X[0], Y[0], Z[1]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]]]);
    face([0, 0, -1], [[X[1], Y[0], Z[0]], [X[0], Y[0], Z[0]], [X[0], Y[1], Z[0]], [X[1], Y[1], Z[0]]]);
    face([0, 1, 0], [[X[0], Y[1], Z[1]], [X[1], Y[1], Z[1]], [X[1], Y[1], Z[0]], [X[0], Y[1], Z[0]]]);
    face([0, -1, 0], [[X[0], Y[0], Z[0]], [X[1], Y[0], Z[0]], [X[1], Y[0], Z[1]], [X[0], Y[0], Z[1]]]);
  };
  for (const b of map.boxes) {
    if (b.m === 'none' || b.m === 'pillar' || b.m === 'tower') continue;
    if (b.s === 0 && b.x1 - b.x0 > 8) { add(Object.assign({}, b, { x1: 0 }), -1); add(Object.assign({}, b, { x0: 0 }), 1); }
    else if (b.x0 < -0.5 && b.x1 > 0.5 && b.x1 - b.x0 > 8) { add(Object.assign({}, b, { x1: 0 }), -1); add(Object.assign({}, b, { x0: 0 }), 1); }
    else add(b, b.s || -1);
  }
  for (const g of groups.values()) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2)); geo.setIndex(g.idx);
    const mesh = new THREE.Mesh(geo, mapMat(map.theme, g.m, g.side).mat); mesh.receiveShadow = true; mesh.castShadow = !['floor', 'wall', 'roof', 'grass'].includes(g.m); mesh.userData.big = 1; mapGroup.add(mesh);
  }
  // 조명: 위에서 내려오는 주광 + 진영별 양쪽 보조광
  const P = PAL[map.theme];
  mapGroup.add(new THREE.HemisphereLight(map.open ? 0x8fa8ff : 0xffdcb0, 0x2a2238, map.open ? 1.0 : 0.75));
  const sun = new THREE.DirectionalLight(map.open ? 0xbfd0ff : 0xffe6c0, map.open ? 1.3 : 1.15); sun.position.set(6, 22, 9); sun.castShadow = !MOBILE && Q.shadow > 0;
  const sc = sun.shadow.camera, B = Math.max(map.bounds.x, map.bounds.z) + 2; sc.left = -B; sc.right = B; sc.top = B; sc.bottom = -B; sc.near = 1; sc.far = 60; sun.shadow.mapSize.set(Q.shadow || 512, Q.shadow || 512); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5;
  mapGroup.add(sun);
  const wl = new THREE.DirectionalLight(0xffa850, 0.9); wl.position.set(-10, 4, 2); mapGroup.add(wl);
  const cl = new THREE.DirectionalLight(0x40d8d0, 0.8); cl.position.set(10, 4, -2); mapGroup.add(cl);
  // 등불
  lampGlows = [];
  for (const l of map.lamps) {
    const col = l.s < 0 ? 0xffb45a : 0x5fe8d8;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glow(l.s < 0 ? '#ffe0a0' : '#b0fff0')); bulb.position.set(l.x, l.y, l.z); mapGroup.add(bulb);
    const cup = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 10), toon('#c9963c')); cup.position.set(l.x, l.y + 0.2, l.z); mapGroup.add(cup);
    const cx = Math.abs(l.x) > map.bounds.x - 0.5 ? -Math.sign(l.x) * 0.25 : 0, cz = cx ? 0 : -Math.sign(l.z) * 0.25;
    { const hh = map.open ? Math.max(0.9, 4.4 - (l.y - 0.2)) : 2.9, pool = new THREE.Mesh(poolGeo, cm('pool' + (l.s < 0), () => new THREE.MeshBasicMaterial({ map: poolTex, color: l.s < 0 ? 0xffb268 : 0x62d8cc, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })));
      pool.scale.set(hh * 1.75, hh * 2, 1); pool.position.set(l.x - cx * 0.26, l.y - 0.2, l.z - cz * 0.26); pool.rotation.y = cz ? (cz > 0 ? 0 : Math.PI) : (cx > 0 ? Math.PI / 2 : -Math.PI / 2); pool.renderOrder = 1; mapGroup.add(pool); }
    glowQ.push([l.x + cx, l.y, l.z + cz, col, 1.5, 0.8]);
  }
  // 난간 깃발, 기둥 머리, 시계탑 장식
  const flagG = new THREE.PlaneGeometry(0.62, 1.05);
  for (const b of map.boxes) {
    const side = b.s > 0 ? 1 : 0, pal = P[side];
    if (b.m === 'rail') {
      const alongX = b.x1 - b.x0 > b.z1 - b.z0, len = alongX ? b.x1 - b.x0 : b.z1 - b.z0, n = Math.floor(len / 2.2);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, fc0 = [pal.b, pal.e, pal.a][i % 3], f = new THREE.Mesh(flagG, cm('flag' + fc0, () => new THREE.MeshToonMaterial({ color: fc0, gradientMap: GRAD, side: THREE.DoubleSide })));
        f.position.set(alongX ? b.x0 + len * t : (b.x0 + b.x1) / 2, b.y0 - 0.85, alongX ? (b.z0 + b.z1) / 2 : b.z0 + len * t); if (!alongX) f.rotation.y = Math.PI / 2; mapGroup.add(f);
        const dsc = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.16, 16), cm('fd' + pal.a, () => new THREE.MeshBasicMaterial({ color: pal.a, side: THREE.DoubleSide }))); dsc.position.z = 0.01; f.add(dsc); const d2 = dsc.clone(); d2.position.z = -0.01; f.add(d2);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0 + 0.08, 0.1, b.z1 - b.z0 + 0.08), toon(pal.a)); top.position.set((b.x0 + b.x1) / 2, b.y1 + 0.03, (b.z0 + b.z1) / 2); mapGroup.add(top);
    } else if (b.m === 'crate' || b.m === 'kiosk' || b.m === 'wall2') {
      const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.07, d + 0.14), toon(pal.a)); cap.position.set(cx, b.y1 - 0.02, cz); cap.castShadow = true; mapGroup.add(cap);
      const pl = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12), toon(pal.d)); pl.position.set(cx, b.y0 + 0.08, cz); mapGroup.add(pl);
      if (b.m === 'kiosk') { const aw = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.1, d + 0.7), toon(pal.b)); aw.position.set(cx, b.y1 - 0.55, cz); aw.castShadow = true; mapGroup.add(aw); const tr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.74, 0.05, d + 0.74), toon(pal.a)); tr.position.set(cx, b.y1 - 0.62, cz); mapGroup.add(tr); }
    } else if (b.m === 'pillar') {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = Math.min(b.x1 - b.x0, b.z1 - b.z0) / 2, h = b.y1 - b.y0;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.92, h, 18), mapMat(map.theme, 'pillar', b.s || -1).mat); col.position.set(cx, b.y0 + h / 2, cz); col.castShadow = col.receiveShadow = true; mapGroup.add(col);
      for (const [y, r0, r1, hh] of [[b.y0 + 0.14, r * 1.2, r * 1.38, 0.28], [b.y1 - 0.22, r * 1.42, r * 0.95, 0.3], [b.y1 - 0.04, r * 1.48, r * 1.48, 0.08]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, hh, 18), toon(pal.a)); c.position.set(cx, y, cz); c.castShadow = true; mapGroup.add(c); }
    } else if (b.m === 'tower') {
      const w = b.x1 - b.x0, R = w / 2 * 1.06, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, tm = mapMat(map.theme, 'tower', -1);
      const tg = new THREE.CylinderGeometry(R, R, h, 32, 1, true), uv = tg.attributes.uv, nu = Math.max(2, Math.round(Math.PI * 2 * R / tm.su)), nv = Math.max(1, Math.round(h / tm.sv));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nu, uv.getY(i) * nv);
      const body = new THREE.Mesh(tg, tm.mat); body.position.set(cx, b.y0 + h / 2, cz); body.castShadow = true; mapGroup.add(body);
      const nr = Math.max(1, Math.round(h / 2.75));
      for (let i = 0; i <= nr; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.13, 8, 36), toon('#d9a84a')); t.rotation.x = Math.PI / 2; t.position.set(cx, b.y0 + h * i / nr, cz); t.castShadow = true; mapGroup.add(t); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, rib = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h, 6), toon('#d9a84a')); rib.position.set(cx + Math.sin(a) * (R + 0.02), b.y0 + h / 2, cz + Math.cos(a) * (R + 0.02)); mapGroup.add(rib); }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.45, 0.5, 32), toon(P[0].d)); base.position.set(cx, b.y0 + 0.25, cz); base.castShadow = true; mapGroup.add(base);
      if (b.y1 < map.bounds.top - 0.5) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(R * 1.03, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d9a84a')); dome.scale.y = 0.75; dome.position.set(cx, b.y1, cz); dome.castShadow = true; mapGroup.add(dome);
        const fin = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), glow('#ffe0a0')); fin.position.set(cx, b.y1 + R * 0.78 + 0.15, cz); mapGroup.add(fin);
        glowQ.push([fin.position.x, fin.position.y, fin.position.z, 0xffc060, 2.2, 0.8]);
      }
      if (w > 2) {
        const cy = Math.min(b.y1 - 1.6, b.y0 + 5.2), r = Math.min(1.5, w * 0.3);
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2, g = new THREE.Group(); g.position.set(cx + Math.sin(a) * (R + 0.22), cy, cz + Math.cos(a) * (R + 0.22)); g.rotation.y = a; mapGroup.add(g);
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.1, r * 1.1, 0.8, 32), toon('#c9963c')); drum.rotation.x = Math.PI / 2; drum.position.z = -0.41; drum.castShadow = true; g.add(drum);
          g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 36), glow('#fff0c8')));
          g.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.1, 8, 36), toon('#d9a84a')));
          for (let k = 0; k < 12; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(k % 3 ? 0.04 : 0.08, r * 0.16, 0.02), glow('#3a1f24')); const ka = k / 12 * Math.PI * 2; t.position.set(Math.sin(ka) * r * 0.82, Math.cos(ka) * r * 0.82, 0.01); t.rotation.z = -ka; g.add(t); }
          const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, r * 0.7, 0.03), glow('#8e2a2a')); h1.geometry.translate(0, r * 0.3, 0); h1.position.z = 0.03; h1.userData.hand = 0.4; g.add(h1);
          const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, r * 0.45, 0.03), glow('#3a1f24')); h2.geometry.translate(0, r * 0.2, 0); h2.position.z = 0.04; h2.userData.hand = 0.033; g.add(h2);
          const hub = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), toon('#d9a84a')); hub.position.z = 0.05; g.add(hub);
        }
      }
    }
  }
  // 바닥 중앙 문양
  const twr = map.boxes.find((q) => q.m === 'tower');
  if (twr) { const md = new THREE.Mesh(new THREE.CircleGeometry(Math.max(4.6, (twr.x1 - twr.x0) * 1.35), 64), new THREE.MeshToonMaterial({ map: medalTex, transparent: true, gradientMap: GRAD, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); md.rotation.x = -Math.PI / 2; md.position.y = 0.012; md.receiveShadow = true; mapGroup.add(md); }
  // 천장 들보와 샹들리에 (실내 맵) / 야외는 벽등에 조명
  let nl = 0;
  const addLight = (x, y, z, warm) => { if (MOBILE || nl >= Q.lights) return; nl++; const pl = new THREE.PointLight(warm ? 0xffb060 : 0x48e0d0, 15, 17, 1.7); pl.position.set(x, y, z); mapGroup.add(pl); };
  if (!map.open) {
    const top = map.bounds.top; let ci = 0;
    for (let x = -map.bounds.x + 4; x < map.bounds.x; x += 6) {
      const bm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, map.bounds.z * 2), toon('#1c1a24')); bm.position.set(x, top - 0.3, 0); mapGroup.add(bm);
      for (const z of [-map.bounds.z * 0.5, map.bounds.z * 0.5]) {
        if (twr && x > twr.x0 - 1.5 && x < twr.x1 + 1.5 && z > twr.z0 - 1.5 && z < twr.z1 + 1.5) continue;
        const warm = x < 0, y = top - 2.7, g = new THREE.Group(); g.position.set(x, y, z); mapGroup.add(g);
        const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), toon('#2a2d36')); ch.position.y = 1.2; g.add(ch);
        const rg = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 28), toon('#d9a84a')); rg.rotation.x = Math.PI / 2; g.add(rg);
        const cup = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.35, 12), toon('#c9963c')); cup.position.y = 0.2; g.add(cup);
        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, bl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), glow(warm ? '#ffe2a8' : '#b8fff2')); bl.position.set(Math.cos(a) * 0.62, -0.12, Math.sin(a) * 0.62); g.add(bl); }
        glowQ.push([x, y, z, warm ? 0xffb45a : 0x5fe8d8, 3.4, 0.55]);
        if (ci++ % 2 === 0) addLight(x, y - 0.4, z, warm);
      }
    }
  } else map.lamps.forEach((l, i) => { if (i % 2 === 0) addLight(l.x * 0.94, l.y, l.z * 0.94, l.s < 0); });
  // 점프대
  padM = map.pads.map((pd, i) => {
    const g = new THREE.Group(); g.position.set(pd.x, pd.y + 0.03, pd.z); mapGroup.add(g);
    const col = pd.x < 0 ? '#ffc060' : '#50f0e0';
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.06, 28), toon('#2a2430')); g.add(disc);
    const rg = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.02, 32), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.04; g.add(rg);
    const ar = []; for (let k = 0; k < 3; k++) { const a = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 3), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 })); a.scale.z = 0.2; a.position.y = 0.3 + k * 0.4; g.add(a); ar.push(a); }
    g.userData.ar = ar; ar.forEach((a) => { a.userData.dynamic = 1; }); return g;
  });
  // 회복 물약
  pickM = map.pickups.map((pk) => {
    const g = new THREE.Group(); g.position.set(pk.x, pk.y + 0.7, pk.z); mapGroup.add(g);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), new THREE.MeshToonMaterial({ color: 0xff7ab0, emissive: 0xff4a90, emissiveIntensity: 0.6, gradientMap: GRAD })); g.add(b);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.2, 10), toon('#ffd0e0')); n.position.y = 0.3; g.add(n);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), toon('#8a5a3a')); c.position.y = 0.43; g.add(c);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff6aa8, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 })); sp.scale.setScalar(1.6); g.add(sp);
    fuse(g).forEach((q) => { q.castShadow = false; }); g.userData.dynamic = 1; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.12, 14), toon('#c9963c')); st.position.set(pk.x, pk.y + 0.06, pk.z); mapGroup.add(st);
    return g;
  });
  decorate(map, P);
  mergeStatic(); buildGlows();
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; // 그림자는 맵이 고정이라 한 번만 굽는다
  // 떠다니는 먼지 / 별
  const N = 260, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { dp[i * 3] = (Math.random() * 2 - 1) * map.bounds.x; dp[i * 3 + 1] = Math.random() * map.bounds.top * 0.8; dp[i * 3 + 2] = (Math.random() * 2 - 1) * map.bounds.z; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex, color: map.open ? 0xbfd8ff : 0xffd890, size: 0.11, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })); mapGroup.add(dust);
  if (map.open) {
    const sp = new Float32Array(900); for (let i = 0; i < 300; i++) { const a = Math.random() * 6.28, e = 0.15 + Math.random() * 1.3; sp[i * 3] = Math.cos(a) * Math.cos(e) * 150; sp[i * 3 + 1] = Math.sin(e) * 150; sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 150; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); mapGroup.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, fog: false })));
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff4d0, fog: false })); moon.position.set(40, 90, -80); moon.scale.setScalar(34); mapGroup.add(moon);
    const mc = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff8e0, fog: false })); mc.position.copy(moon.position); mapGroup.add(mc);
  }
}

// 움직이지 않는 장식 메시를 하나로 합친다. 단색 재질은 정점 색으로 구워 종류별 한 덩어리가 된다.
function mergeStatic() {
  mapGroup.updateMatrixWorld(true);
  const bk = new Map(), kill = [];
  const dynOf = (o) => { for (let p = o; p && p !== mapGroup; p = p.parent) if (p.userData.dynamic || p.userData.hand) return true; return false; };
  mapGroup.traverse((o) => {
    if (!o.isMesh || o.userData.big || Array.isArray(o.material) || dynOf(o)) return;
    const g = o.geometry; if (!g.attributes.normal || !g.attributes.uv || g.attributes.color) return;
    const vc = o.material.userData.vc, k = (vc ? 'vc' + vc : o.material.uuid) + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + o.renderOrder;
    if (!bk.has(k)) bk.set(k, { mat: vc ? VC[vc] : o.material, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, items: [] });
    bk.get(k).items.push({ geo: g, m: o.matrixWorld.clone(), color: vc ? o.material.color : null }); kill.push(o);
  });
  for (const o of kill) if (o.parent) o.parent.remove(o);
  for (const b of bk.values()) { const m = new THREE.Mesh(mergeGeos(b.items), b.mat); m.castShadow = b.cast; m.receiveShadow = b.recv; m.renderOrder = b.ro; mapGroup.add(m); }
  for (const o of kill) o.geometry.dispose();
  anim = []; mapGroup.traverse((o) => { if (o.userData.hand || o.userData.steam) anim.push(o); });
}
// 등불·샹들리에의 빛 번짐을 점 구름 하나로 그린다
function buildGlows() {
  mapGroup.updateMatrixWorld(true);
  mapGroup.traverse((o) => { const g = o.userData.glow; if (g) { const p = o.getWorldPosition(new THREE.Vector3()); glowQ.push([p.x, p.y + g[0], p.z, g[1], g[2], g[3]]); } });
  if (!glowQ.length) return;
  const n = glowQ.length, P = new Float32Array(n * 3), Cc = new Float32Array(n * 3), S = new Float32Array(n), c = new THREE.Color();
  glowQ.forEach((q, i) => { P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2]; c.set(q[3]).multiplyScalar(q[5]); Cc[i * 3] = c.r; Cc[i * 3 + 1] = c.g; Cc[i * 3 + 2] = c.b; S[i] = q[4]; });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('gcol', new THREE.BufferAttribute(Cc, 3)); geo.setAttribute('size', new THREE.BufferAttribute(S, 1));
  if (!glowMat) glowMat = new THREE.ShaderMaterial({ uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 gcol; uniform float scale; varying vec3 vC; void main(){ vC = gcol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * scale / max(0.1, -mv.z); }',
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vC * a * a * 1.6, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  glowPts = new THREE.Points(geo, glowMat); glowPts.frustumCulled = false; mapGroup.add(glowPts);
}

/* ---------- 소품·장식 (충돌 없음) ---------- */
const artCache = {};
function artTex(kind, pal, v) {
  const k = kind + pal.b + pal.a + (v || 0); if (artCache[k]) return artCache[k];
  return artCache[k] = canvasTex(256, 256, (x) => {
    const W = 256, H = 256;
    if (kind === 'window') {
      x.beginPath(); x.moveTo(20, H); x.lineTo(20, 110); x.arc(128, 110, 108, Math.PI, 0); x.lineTo(236, H); x.closePath(); x.save(); x.clip();
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f6dc9a'); g.addColorStop(1, pal.b); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const cs = [pal.a, pal.b, pal.e, '#f0d898', '#e8a860', '#88c8c0'];
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { x.fillStyle = cs[(i * 5 + j * 3 + v) % cs.length]; x.globalAlpha = 0.75; x.save(); x.translate(i * 32 + (j % 2) * 16, j * 32); x.rotate(Math.PI / 4); x.fillRect(-10, -10, 20, 20); x.restore(); }
      x.globalAlpha = 1; x.strokeStyle = 'rgba(30,18,24,0.85)'; x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, H); x.moveTo(0, i * 32); x.lineTo(W, i * 32); x.stroke(); }
      x.fillStyle = '#fff2c0'; x.beginPath(); x.arc(128, 112, 30, 0, 7); x.fill(); x.strokeStyle = pal.a; x.lineWidth = 6; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(128 + Math.cos(a) * 34, 112 + Math.sin(a) * 34); x.lineTo(128 + Math.cos(a) * 96, 112 + Math.sin(a) * 96); x.stroke(); }
      x.restore(); x.strokeStyle = pal.a; x.lineWidth = 12; x.beginPath(); x.moveTo(20, H); x.lineTo(20, 110); x.arc(128, 110, 108, Math.PI, 0); x.lineTo(236, H); x.stroke();
    } else if (kind === 'poster') {
      x.fillStyle = '#d9c7a0'; x.fillRect(0, 0, W, H); x.fillStyle = v % 2 ? pal.b : pal.e; x.fillRect(16, 16, W - 32, 150);
      x.fillStyle = pal.a; x.beginPath(); x.arc(128, 150, 62, Math.PI, 0); x.fill(); x.strokeStyle = pal.a; x.lineWidth = 5; for (let i = 0; i < 9; i++) { const a = Math.PI + (i + 0.5) / 9 * Math.PI; x.beginPath(); x.moveTo(128 + Math.cos(a) * 70, 150 + Math.sin(a) * 70); x.lineTo(128 + Math.cos(a) * 118, 150 + Math.sin(a) * 118); x.stroke(); }
      x.fillStyle = pal.d; if (v % 3 === 0) { x.fillRect(60, 122, 136, 30); x.fillRect(80, 104, 40, 20); x.fillRect(150, 96, 14, 28); for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(78 + i * 34, 154, 11, 0, 7); x.fill(); } } else if (v % 3 === 1) { x.beginPath(); x.ellipse(128, 104, 74, 26, 0, 0, 7); x.fill(); x.fillRect(104, 128, 48, 14); } else { x.beginPath(); x.arc(128, 112, 40, 0, 7); x.fill(); x.fillStyle = '#f0e2c0'; x.beginPath(); x.arc(128, 112, 31, 0, 7); x.fill(); x.strokeStyle = pal.d; x.lineWidth = 5; x.beginPath(); x.moveTo(128, 112); x.lineTo(128, 88); x.moveTo(128, 112); x.lineTo(146, 120); x.stroke(); }
      x.fillStyle = pal.d; x.fillRect(40, 184, 176, 16); x.fillStyle = 'rgba(40,24,28,0.55)'; x.fillRect(60, 210, 136, 8); x.fillRect(80, 226, 96, 8);
      x.strokeStyle = pal.a; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, H - 10);
    } else if (kind === 'books') drawBooks(x, W, H, pal);
    else if (kind === 'curtain') drawCurtain(x, W, H, pal);
    else if (kind === 'ivy') {
      for (let i = 0; i < 260; i++) { const a = Math.random() * 6.283, d = Math.pow(Math.random(), 0.7) * 112, px = 128 + Math.cos(a) * d, py = 118 + Math.sin(a) * d * 1.05 + (Math.random() < 0.25 ? Math.random() * 40 : 0); x.fillStyle = ['#2f6a44', '#3f8a54', '#1f4a34', '#4f9a5c'][i % 4]; x.beginPath(); x.ellipse(px, py, 9, 5.5, Math.random() * 3, 0, 7); x.fill(); }
      for (let i = 0; i < 14; i++) { x.fillStyle = v % 2 ? '#f0a0c0' : '#f0e0a0'; x.beginPath(); x.arc(40 + Math.random() * 176, 40 + Math.random() * 170, 4, 0, 7); x.fill(); }
    } else if (kind === 'carpet') {
      x.fillStyle = pal.b; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(0,0,0,0.14)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.save(); x.translate(i * 64 + 32, j * 64 + 32); x.rotate(Math.PI / 4); x.fillRect(-15, -15, 30, 30); x.restore(); }
      x.fillStyle = pal.a; x.fillRect(0, 12, W, 8); x.fillRect(0, H - 20, W, 8); x.fillStyle = pal.d; x.fillRect(0, 0, W, 10); x.fillRect(0, H - 10, W, 10);
      for (let i = 0; i < 8; i++) { x.fillStyle = pal.a; x.beginPath(); x.arc(i * 32 + 16, 34, 4, 0, 7); x.arc(i * 32 + 16, H - 34, 4, 0, 7); x.fill(); }
    }
  }, kind === 'carpet');
}
function decorate(map, P) {
  let sd = 7; for (const ch of map.id) sd = (sd * 31 + ch.charCodeAt(0)) % 2147483647;
  const rnd = () => (sd = (sd * 16807 + 11) % 2147483647) / 2147483647;
  const X = map.bounds.x, Z = map.bounds.z, top = map.open ? 4.6 : map.bounds.top, th = map.theme, G0 = mapGroup;
  const add = (m, x, y, z, ry) => { m.position.set(x, y, z); if (ry) m.rotation.y = ry; G0.add(m); return m; };
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };
  // 벽면 좌표: t = 벽을 따라간 위치, off = 벽에서 떨어진 거리
  const walls = [{ ax: 'z', c: -Z, n: 1, L: X }, { ax: 'z', c: Z, n: -1, L: X }, { ax: 'x', c: -X, n: 1, L: Z }, { ax: 'x', c: X, n: -1, L: Z }];
  const at = (w, t, y, off) => (w.ax === 'z' ? [t, y, w.c + w.n * off, w.n > 0 ? 0 : Math.PI] : [w.c + w.n * off, y, t, w.n > 0 ? Math.PI / 2 : -Math.PI / 2]);
  const sideOf = (w, t) => ((w.ax === 'z' ? t : w.c) < 0 ? 0 : 1);
  const nearLamp = (w, t, y) => map.lamps.some((l) => (w.ax === 'z' ? Math.abs(l.z - w.c) < 0.5 && Math.abs(l.x - t) < 1.9 : Math.abs(l.x - w.c) < 0.5 && Math.abs(l.z - t) < 1.9) && Math.abs(l.y - y) < 2.2);
  const plane = (w, t, y, pw, ph, tex, o) => { const p = at(w, t, y, 0.04), m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), cm('pl' + tex.uuid + (o ? '' + (o.basic || 0) + (o.alpha || 0) : ''), () => o && o.basic ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, color: o.color || 0xffffff }) : new THREE.MeshToonMaterial({ map: tex, gradientMap: GRAD, transparent: !!(o && o.alpha), alphaTest: o && o.alpha ? 0.4 : 0 }))); add(m, p[0], p[1], p[2], p[3]); return m; };
  let vi = 0;
  for (const w of walls) {
    for (let t = -w.L + 3; t < w.L - 1.5; t += 6) {
      const pal = P[sideOf(w, t)];
      if (!map.open) plane(w, t, top - 2.7, 2.5, 3.3, artTex('window', pal, vi++ % 3), { basic: 1, color: 0xd8d0c8 });
      const ta = t + 3; if (ta > w.L - 2) continue; const pa = P[sideOf(w, ta)];
      if (th === 'hall') { if (!nearLamp(w, ta, 2.4)) plane(w, ta, 2.5, 1.5, 1.9, artTex('poster', pa, vi++)); }
      else if (th === 'library') plane(w, ta, 1.55, 3.2, 2.7, artTex('books', pa, vi++ % 3));
      else if (th === 'theatre') plane(w, ta, 2.5, 2.4, 4.6, artTex('curtain', pa, 0));
      else if (th === 'garden' || th === 'dock') {
        if (th === 'garden' || vi % 2) plane(w, ta, 2.3 + rnd() * 1.2, 3 + rnd() * 1.4, 3 + rnd(), artTex('ivy', pa, vi % 2), { alpha: 1 });
        if (th === 'dock' && !nearLamp(w, ta + 1.5, 2)) { const p = at(w, ta + 1.5, 2.1, 0.12), g = new THREE.Group(); g.add(mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 20), toon('#e8e2d4'))); for (let k = 0; k < 4; k++) { const b = mesh(new THREE.TorusGeometry(0.42, 0.125, 8, 5, 0.5), toon('#b8483a')); b.rotation.z = k * Math.PI / 2 + 0.5; g.add(b); } add(g, p[0], p[1], p[2], p[3]); }
        vi++;
      } else if (th === 'boiler') {
        if (!nearLamp(w, ta, 2.2)) { const p = at(w, ta, 2.3, 0.1), g = new THREE.Group(); const rim = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 20), toon(pa.a)); rim.rotation.x = Math.PI / 2; g.add(rim); const fc = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), glow('#efe6cc')); fc.position.z = 0.075; g.add(fc); const nd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.01), glow('#a02828')); nd.geometry.translate(0, 0.12, 0); nd.position.z = 0.085; nd.rotation.z = rnd() * 3 - 1.5; g.add(nd); add(g, p[0], p[1], p[2], p[3]); }
      }
    }
    if (th === 'boiler') for (const [y, r] of [[5.1, 0.16], [0.42, 0.13]]) {
      const p = at(w, 0, y, 0.3), pipe = mesh(new THREE.CylinderGeometry(r, r, w.L * 2, 10), toon(P[w.c < 0 ? 0 : 1].a)); pipe.rotation.z = Math.PI / 2; const h = new THREE.Group(); h.add(pipe);
      for (let t = -w.L + 1.5; t < w.L; t += 3) { const fl = mesh(new THREE.TorusGeometry(r + 0.03, 0.045, 6, 12), toon(P[0].d)); fl.rotation.y = Math.PI / 2; fl.position.x = t; h.add(fl); }
      add(h, p[0], p[1], p[2], w.ax === 'z' ? 0 : Math.PI / 2);
    }
  }
  // 줄에 매단 삼각 깃발
  const fp = [], fc = [], lp = [], col = new THREE.Color(), yE = map.open ? 4.4 : top - 3.3, sag = map.open ? 0.55 : 1.0, tw = map.boxes.find((q) => q.m === 'tower');
  for (const fx of [-0.64, -0.3, 0.3, 0.64]) {
    const x0 = X * fx; if (tw && tw.y1 > yE - sag && x0 > tw.x0 - 0.8 && x0 < tw.x1 + 0.8) continue;
    const pal = P[x0 < 0 ? 0 : 1], N = 18; let px = 0, py = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N, z = -Z + 0.3 + u * (Z * 2 - 0.6), y = yE - sag * (1 - (2 * u - 1) * (2 * u - 1));
      if (i) { lp.push(x0, py, px, x0, y, z); const zm = (px + z) / 2, ym = (py + y) / 2 - 0.03; fp.push(x0, ym, zm - 0.19, x0, ym, zm + 0.19, x0, ym - 0.46, zm); col.set([pal.b, pal.a, pal.e][i % 3]).multiplyScalar(0.9); for (let k = 0; k < 3; k++) fc.push(col.r, col.g, col.b); }
      px = z; py = y;
    }
  }
  if (fp.length) {
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); G0.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); G0.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1c1418 })));
  }
  // 상자 위 잡동사니
  const item = (kind, pal) => {
    const g = new THREE.Group();
    if (kind === 'lantern') { const b = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 10), toon('#c9963c')); b.position.y = 0.025; g.add(b); const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 10), glow('#ffe0a0')); gl.position.y = 0.14; g.add(gl); const c = mesh(new THREE.ConeGeometry(0.11, 0.09, 10), toon('#c9963c')); c.position.y = 0.275; g.add(c); g.userData.glow = [0.15, 0xffb45a, 0.9, 0.55]; }
    else if (kind === 'books') for (let i = 0; i < 3; i++) { const b = mesh(new THREE.BoxGeometry(0.34 - i * 0.03, 0.07, 0.24), toon([pal.b, pal.e, pal.a][i])); b.position.y = 0.035 + i * 0.07; b.rotation.y = (rnd() - 0.5) * 0.7; g.add(b); }
    else if (kind === 'gear') { const t = mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 12), toon('#c9963c')); t.rotation.x = Math.PI / 2; t.position.y = 0.06; g.add(t); const c = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 8), toon('#2a2d36')); c.position.y = 0.06; g.add(c); }
    else if (kind === 'pot') { const p = mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.2, 10), toon('#a85a3a')); p.position.y = 0.1; g.add(p); for (let i = 0; i < 4; i++) { const l = mesh(new THREE.SphereGeometry(0.13, 8, 6), toon(i % 2 ? '#3f8a54' : '#2f6a44')); l.position.set((rnd() - 0.5) * 0.16, 0.3 + rnd() * 0.12, (rnd() - 0.5) * 0.16); g.add(l); } const f = mesh(new THREE.SphereGeometry(0.05, 6, 5), toon('#f0a0c0')); f.position.set(0.05, 0.46, 0.04); g.add(f); }
    else if (kind === 'rope') for (let i = 0; i < 2; i++) { const t = mesh(new THREE.TorusGeometry(0.2 - i * 0.03, 0.05, 6, 14), toon('#b89a6a')); t.rotation.x = Math.PI / 2; t.position.y = 0.05 + i * 0.09; g.add(t); }
    else if (kind === 'hat') { const b = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 14), toon(pal.d)); b.position.y = 0.01; g.add(b); const c = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 14), toon(pal.d)); c.position.y = 0.11; g.add(c); const r = mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.04, 14), toon(pal.a)); r.position.y = 0.04; g.add(r); }
    else { const b = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 10), toon(pal.b)); b.position.y = 0.11; g.add(b); const n = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.1, 8), toon(pal.b)); n.position.y = 0.27; g.add(n); const k = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 8), toon('#8a5a3a')); k.position.y = 0.33; g.add(k); }
    return g;
  };
  const pool = { hall: ['lantern', 'bottle', 'books'], boiler: ['gear', 'lantern', 'bottle'], garden: ['pot', 'lantern', 'pot'], library: ['books', 'books', 'lantern'], dock: ['rope', 'lantern', 'bottle'], theatre: ['hat', 'lantern', 'bottle'] }[th] || ['lantern'];
  for (const b of map.boxes) {
    if (b.m === 'crate' && b.y1 - b.y0 < 1.6) { const n = 1 + (rnd() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) add(item(pool[Math.floor(rnd() * pool.length)], P[b.s > 0 ? 1 : 0]), b.x0 + 0.28 + rnd() * Math.max(0.05, b.x1 - b.x0 - 0.56), b.y1, b.z0 + 0.28 + rnd() * Math.max(0.05, b.z1 - b.z0 - 0.56), rnd() * 6); }
    else if (th === 'boiler' && (b.m === 'tank' || b.m === 'pipe')) for (let i = 0; i < 2; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, depthWrite: false, opacity: 0.3, color: 0xe8ecf0 })); sp.userData.steam = { y: b.y1 + 0.2, ph: i * 0.5 + rnd() * 0.3 }; add(sp, (b.x0 + b.x1) / 2, b.y1, (b.z0 + b.z1) / 2); }
  }
  // 긴 융단 (실내 일부)
  if (th === 'hall' || th === 'library' || th === 'theatre') for (const sg of [-1, 1]) {
    const sp = map.spawns[sg < 0 ? 'A' : 'B'][0], len = X - 6, t = artTex('carpet', P[sg < 0 ? 0 : 1], 0), geo = new THREE.PlaneGeometry(len, 2.8), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.round(len / 2.8));
    const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; add(m, sg * (X - 1 - len / 2), 0.011, sp.z);
  }
  // 극장 조명 기둥
  if (th === 'theatre') for (const [lx, lz] of [[-2.6, -1.2], [2.6, 1.2], [-2.6, 1.2], [2.6, -1.2]]) {
    const h = map.bounds.top - 2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1.7, h, 20, 1, true), new THREE.MeshBasicMaterial({ color: lx < 0 ? 0xffd9a0 : 0xa8e8ff, map: fadeTex, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); add(c, lx, 1.5 + h / 2, lz);
  }
}

/* ---------- 이펙트 ---------- */
const PN = 700; let pGeo, pPos, pCol, pVel, pLife, pi = 0; const tracers = [], rings = [], shells = [];
function initFx() { /* 장면이 바뀌어도 유지되도록 scene에 직접 추가 */
  pPos = new Float32Array(PN * 3).fill(-999); pCol = new Float32Array(PN * 3); pVel = new Float32Array(PN * 4); pLife = new Float32Array(PN);
  pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ map: glowTex, size: 0.22, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
  const tg = new THREE.BoxGeometry(1, 1, 1); tg.translate(0, 0, 0.5);
  for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); tracers.push({ m, t: 0 }); }
  const rg = new THREE.RingGeometry(0.86, 1, 48); rg.rotateX(-Math.PI / 2);
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; scene.add(m); rings.push({ m, t: 0, d: 1, r: 1 }); }
  const sg = new THREE.SphereGeometry(1, 20, 14);
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); shells.push({ m, t: 0, d: 1, r: 1 }); }
}
const tc = new THREE.Color();
export function burst(x, y, z, color, n, speed, life, grav) {
  tc.set(color);
  for (let i = 0; i < n; i++) {
    const k = pi = (pi + 1) % PN, a = Math.random() * 6.28, e = Math.random() * 2 - 1, s = speed * (0.3 + Math.random() * 0.7), c = Math.sqrt(1 - e * e);
    pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z; pCol[k * 3] = tc.r; pCol[k * 3 + 1] = tc.g; pCol[k * 3 + 2] = tc.b;
    pVel[k * 4] = Math.cos(a) * c * s; pVel[k * 4 + 1] = e * s; pVel[k * 4 + 2] = Math.sin(a) * c * s; pVel[k * 4 + 3] = grav == null ? 6 : grav; pLife[k] = life * (0.5 + Math.random() * 0.5);
  }
}
const va = new THREE.Vector3(), vb = new THREE.Vector3();
export function tracer(a, b, color, w) {
  const t = tracers.find((q) => q.t <= 0) || tracers[0]; va.set(a[0], a[1], a[2]); vb.set(b[0], b[1], b[2]);
  t.m.position.copy(va); t.m.lookAt(vb); const l = va.distanceTo(vb); t.m.scale.set(w || 0.035, w || 0.035, l); t.m.material.color.set(color); t.m.material.opacity = 0.9; t.m.visible = true; t.t = 0.11;
}
export function ringFx(x, y, z, r, color, dur) { const q = rings.find((k) => k.t <= 0) || rings[0]; q.m.position.set(x, y, z); q.m.material.color.set(color); q.t = q.d = dur || 0.45; q.r = r; q.m.visible = true; }
export function shellFx(x, y, z, r, color, dur) { const q = shells.find((k) => k.t <= 0) || shells[0]; q.m.position.set(x, y, z); q.m.material.color.set(color); q.t = q.d = dur || 0.3; q.r = r; q.m.visible = true; }
function stepFx(dt) {
  for (let k = 0; k < PN; k++) {
    if (pLife[k] <= 0) continue;
    pLife[k] -= dt; if (pLife[k] <= 0) { pPos[k * 3 + 1] = -999; continue; }
    pVel[k * 4 + 1] -= pVel[k * 4 + 3] * dt; pPos[k * 3] += pVel[k * 4] * dt; pPos[k * 3 + 1] += pVel[k * 4 + 1] * dt; pPos[k * 3 + 2] += pVel[k * 4 + 2] * dt;
    if (pLife[k] < 0.15) { pCol[k * 3] *= 0.85; pCol[k * 3 + 1] *= 0.85; pCol[k * 3 + 2] *= 0.85; }
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
  for (const t of tracers) if (t.t > 0) { t.t -= dt; t.m.material.opacity = Math.max(0, t.t / 0.11) * 0.9; if (t.t <= 0) t.m.visible = false; }
  for (const q of rings) if (q.t > 0) { q.t -= dt; const f = 1 - q.t / q.d; q.m.scale.setScalar(q.r * (0.15 + f * 0.85)); q.m.material.opacity = (1 - f) * 0.9; if (q.t <= 0) q.m.visible = false; }
  for (const q of shells) if (q.t > 0) { q.t -= dt; const f = 1 - q.t / q.d; q.m.scale.setScalar(q.r * (0.2 + f * 0.8)); q.m.material.opacity = (1 - f) * 0.55; if (q.t <= 0) q.m.visible = false; }
}

/* ---------- 동적 오브젝트 ---------- */
const ZCOL = { veil: 0xffc8dc, green: 0x7cff9a, frozen: 0xb08cff, disso: 0xff5aa8, sym: 0xffd36a };
function sync(map, list, idOf, make, upd) {
  const seen = new Set();
  for (const it of list) { const id = idOf(it); seen.add(id); let m = map.get(id); if (!m) { m = make(it); map.set(id, m); dyn.add(m); } upd(m, it); }
  for (const [id, m] of map) if (!seen.has(id)) { dyn.remove(m); map.delete(id); }
}
const PGEO = { s: new THREE.SphereGeometry(1, 12, 8), t: new THREE.TorusGeometry(0.2, 0.05, 6, 12, Math.PI * 1.2), d: new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14) };
function makeProj(j) {
  const k = j[1], g = new THREE.Group(); let m;
  if (k === 'blade') { m = new THREE.Mesh(PGEO.t, glow('#e8dcff')); g.userData.spin = 22; }
  else if (k === 'shell') { m = new THREE.Mesh(PGEO.s, toon('#2a2d36')); m.scale.setScalar(0.17); }
  else if (k === 'note') { m = new THREE.Mesh(PGEO.s, glow('#ffe08a')); m.scale.setScalar(0.11); }
  else if (k === 'pend') { m = new THREE.Mesh(PGEO.d, glow('#ffd36a')); m.rotation.x = Math.PI / 2; g.userData.spin = 8; }
  else if (k === 'gust') { m = new THREE.Mesh(PGEO.s, new THREE.MeshBasicMaterial({ color: 0xe8fff8, transparent: true, opacity: 0.55 })); m.scale.setScalar(0.3); }
  else { m = new THREE.Mesh(PGEO.s, toon(k === 'orb' ? '#ff5aa8' : '#6a5a9a')); m.scale.setScalar(0.16); }
  g.add(m);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: k === 'shell' ? 0xff9040 : k === 'orb' ? 0xff5aa8 : k === 'blade' || k === 'smoke' ? 0xb9a6ff : 0xffe08a, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 })); sp.scale.setScalar(0.7); g.add(sp);
  g.userData.k = k; return g;
}
function makeZone(z) {
  const k = z[1], r = z[5], g = new THREE.Group();
  if (k === 'smoke') { for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, depthWrite: false, opacity: 0.92, color: 0xcfd0e0 })); const a = Math.random() * 6.28, d = Math.random() * r * 0.7; s.position.set(Math.cos(a) * d, 0.6 + Math.random() * 2.6, Math.sin(a) * d); s.scale.setScalar(r * (0.8 + Math.random() * 0.5)); s.userData.a = a; s.userData.d = d; g.add(s); } }
  else {
    const col = ZCOL[k] || 0xffffff;
    const rg = new THREE.Mesh(new THREE.RingGeometry(r - 0.14, r, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.06; g.add(rg);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.05; g.add(fl);
    const cy = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.6, 48, 1, true), new THREE.MeshBasicMaterial({ color: col, map: fadeTex, transparent: true, opacity: 0.5, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); cy.position.y = 1.3; g.add(cy); g.userData.cy = cy;
  }
  g.userData.k = k; return g;
}
function makeEnt(e, myTeam) {
  const k = e[1], g = new THREE.Group(), ally = e[7] === myTeam, col = ally ? ALLY : ENEMY;
  if (k === 'tur') {
    const big = e[9] > 1;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.4, 10), toon('#5a3b28')); b.position.y = 0.2; b.castShadow = true; g.add(b);
    const h = new THREE.Group(); h.position.y = 0.6; g.add(h); g.userData.head = h;
    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.44), toon(big ? '#d9a441' : '#c9963c')); hb.castShadow = true; h.add(hb);
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), toon('#2a2d36')); br.rotation.x = Math.PI / 2; br.position.z = -0.4; h.add(br);
    if (big) { const b2 = br.clone(); b2.position.x = 0.12; br.position.x = -0.12; h.add(b2); }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: col })); eye.position.set(0, 0.2, 0); h.add(eye);
  } else if (k === 'wall') {
    const ax = e[8], m = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.4 : 3.6, 2.5, ax ? 3.6 : 0.4), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.32, depthWrite: false })); m.position.y = 1.25; g.add(m);
    const ed = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: col })); ed.position.y = 1.25; g.add(ed);
  } else {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 24), new THREE.MeshBasicMaterial({ color: 0xb9a6ff, side: THREE.DoubleSide, transparent: true, opacity: ally ? 0.9 : 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.08; g.add(m);
  }
  return g;
}
// views: [{id, hero, team, x,y,z,yaw,pitch,speed,ground,alive,bf:[...], fire}], me: 내 id(1인칭이면 숨김), fp: 1인칭 여부
export function update(dt, snap, views, me, myTeam, fp) {
  time += dt; stepFx(dt);
  if (glowMat) glowMat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  sync(chars, views, (v) => v.id, (v) => { const c = new CharModel(HERO[v.hero], v.team === myTeam ? ALLY : ENEMY); c.group.userData.c = c; return c.group; }, (g, v) => {
    const c = g.userData.c, inv = v.bf.includes('invis') && !v.bf.includes('flash') && v.team !== myTeam;
    g.visible = !(fp && v.id === me) && !inv && !(v.gone);
    g.position.set(v.x, v.y, v.z); g.rotation.y = v.yaw + Math.PI;
    const rev = v.team !== myTeam && v.bf.includes('rev') && v.alive;
    if (c.rev !== rev) { c.rev = rev; c.setRim(v.team === myTeam ? ALLY : rev ? 0xff3060 : ENEMY, rev); }
    c.update(dt, v.alive ? v : Object.assign({}, v, { dead: true }));
  });
  if (!snap) return;
  sync(projM, snap.J, (j) => j[0], makeProj, (g, j) => { g.position.set(j[2], j[3], j[4]); if (g.userData.spin) g.rotation.y += dt * g.userData.spin; if (j[1] === 'shell' && Math.random() < 0.5) burst(j[2], j[3], j[4], 0xff9040, 1, 0.4, 0.3, 0); });
  sync(zoneM, snap.Z, (z) => z[0], makeZone, (g, z) => { g.position.set(z[2], z[3], z[4]); const f = Math.min(1, z[6] / 0.6); if (g.userData.k === 'smoke') { for (const s of g.children) { s.material.opacity = 0.92 * f; s.material.rotation += dt * 0.15; } } else { g.scale.setScalar(1); if (g.userData.cy) { g.userData.cy.material.opacity = 0.5 * f * (0.75 + 0.25 * Math.sin(time * 5)); g.userData.cy.rotation.y += dt * 0.5; } } });
  sync(entM, snap.E, (e) => e[0], (e) => makeEnt(e, myTeam), (g, e) => { g.position.set(e[2], e[3], e[4]); if (g.userData.head) g.userData.head.rotation.y = e[5]; });
  pickM.forEach((g, i) => { g.visible = !snap.pk[i]; g.rotation.y += dt * 1.6; g.position.y = mapRef.pickups[i].y + 0.75 + Math.sin(time * 2.2 + i) * 0.1; });
  for (const g of padM) g.userData.ar.forEach((a, k) => { const t = (time * 1.4 + k / 3) % 1; a.position.y = 0.2 + t * 1.4; a.material.opacity = (1 - t) * 0.85; a.rotation.y += dt * 2; });
  const dp = dust.geometry.attributes.position; for (let i = 0; i < dp.count; i++) { let y = dp.getY(i) + dt * 0.12; if (y > mapRef.bounds.top * 0.85) y = 0.2; dp.setY(i, y); } dp.needsUpdate = true;
  for (const o of anim) { if (o.userData.hand) o.rotation.z = -time * o.userData.hand; else if (o.userData.steam) { const u = o.userData.steam, t = (time * 0.32 + u.ph) % 1; o.position.y = u.y + t * 2.6; o.material.opacity = (1 - t) * 0.34; o.scale.setScalar(0.7 + t * 1.6); } }
}

/* ---------- 1인칭 총 ---------- */
const vmOl = new THREE.MeshBasicMaterial({ color: 0x1a1216, side: THREE.BackSide }); vmOl.userData.t = 0.008;
let vm = null, vmKick = 0, vmBob = 0, vmSwX = 0, vmSwY = 0, vmZ = 0, vmLand = 0, vmWasG = true, vmCast = 0, vmDash = 0, vmMv = 0, vmVy = 0;
export function castVM() { vmCast = 1; }
export function setViewGun(heroId) {
  if (vm) vmScene.remove(vm);
  const H = HERO[heroId], L = H.look; vm = new THREE.Group();
  const gun = buildGun(L.gun, L, vmOl); gun.scale.setScalar(1.0); vm.add(gun); vm.userData.gun = gun; vm.userData.mz = gun.userData.muzzle;
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), toon(L.robot ? '#C9963C' : '#2a2428')); hand.position.set(0, -0.07, 0.03); hand.scale.setScalar(0.8); vm.add(hand);
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), hand.material); f.scale.set(1.5, 1, 1); f.position.set(-0.03, -0.035 - i * 0.03, -0.005 + i * 0.006); vm.add(f); }
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.45, 10), toon(L.robot ? '#2A2D36' : L.main)); arm.rotation.x = Math.PI / 2 - 0.35; arm.scale.set(0.8, 1, 0.8); arm.position.set(0.02, -0.15, 0.25); vm.add(arm);
  const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd080, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); fl.position.set(0, 0.04, -vm.userData.mz - 0.05); fl.scale.setScalar(0.35); vm.add(fl); vm.userData.flash = fl;
  fuse(vm); vm.scale.setScalar(0.6); vmScene.add(vm);
}
export function kickVM() { vmKick = 1; if (vm) vm.userData.flash.material.opacity = 1; }
export function updateVM(dt, o) { // o: {visible, speed, ground, vy, rel(0..1 장전 진행), dyaw, dpitch, zoom, dash}
  if (!vm) return; vm.visible = o.visible;
  const k = (a, b, r) => a + (b - a) * Math.min(1, dt * r), cl = (v) => Math.max(-0.045, Math.min(0.045, v));
  vmKick = Math.max(0, vmKick - dt * 9); vmCast = Math.max(0, vmCast - dt * 3.5);
  vmZ = k(vmZ, o.zoom ? 1 : 0, 14); vmDash = k(vmDash, o.dash ? 1 : 0, 12); vmMv = k(vmMv, o.ground ? Math.min(1, o.speed / 5.5) : 0, 8); vmVy = k(vmVy, o.ground ? 0 : (o.vy || 0), 10);
  if (o.ground && !vmWasG) vmLand = 1; vmWasG = o.ground; vmLand = Math.max(0, vmLand - dt * 4.5);
  vmBob += dt * (o.ground ? 3 + o.speed * 1.35 : 0);
  vmSwX = k(vmSwX, cl(-o.dyaw * 0.6), 10); vmSwY = k(vmSwY, cl(o.dpitch * 0.6), 10);
  const z = vmZ, hip = 1 - z * 0.85, r = Math.min(1, Math.max(0, o.rel || 0));
  // 장전: 내렸다가(0~25%) 유지, 중간에 탄창을 치는 반동, 끝(75~100%)에 올림
  const ra = r <= 0 ? 0 : r < 0.25 ? r / 0.25 : r > 0.78 ? (1 - r) / 0.22 : 1, rel = ra * ra * (3 - 2 * ra), slap = r > 0 ? Math.exp(-Math.pow((r - 0.52) / 0.06, 2)) : 0;
  const bx = Math.sin(vmBob) * 0.011 * vmMv * hip, by = -Math.abs(Math.cos(vmBob)) * 0.012 * vmMv * hip, cs = Math.sin(Math.min(1, vmCast * 1.3) * Math.PI);
  vm.position.set(0.25 * hip + bx + vmSwX - cs * 0.07 - vmDash * 0.03,
    -0.165 + z * 0.04 + by + vmSwY + Math.sin(time * 1.6) * 0.0025 - rel * 0.2 + slap * 0.03 - Math.max(-0.03, Math.min(0.03, vmVy * 0.0035)) - Math.sin(vmLand * Math.PI) * 0.035 - cs * 0.06,
    -0.58 + vmKick * 0.06 + vmDash * 0.07 + cs * 0.04);
  vm.rotation.set(vmKick * 0.12 + rel * 0.95 - slap * 0.12 - Math.sin(vmLand * Math.PI) * 0.07 + cs * 0.35 + vmDash * 0.1,
    0.075 * hip + vmSwX * 1.4 + cs * 0.3,
    rel * 0.5 - 0.03 * hip - vmSwX * 2.2 + bx * 1.5 + vmDash * 0.18);
  vm.userData.flash.material.opacity *= Math.max(0, 1 - dt * 22);
}
const mv = new THREE.Vector3();
export function muzzleWorld() { mv.set(0.24, -0.2, -0.9).applyQuaternion(camera.quaternion).add(camera.position); return [mv.x, mv.y, mv.z]; }

/* ---------- 진열 ---------- */
let showChar = null, showT = 0;
export function showHero(heroId) {
  if (showChar) { showScene.remove(showChar.group); showChar.dispose(); }
  showChar = new CharModel(HERO[heroId], 0x2a1c16); showChar.group.rotation.y = 0.5; showScene.add(showChar.group);
  showChar.group.traverse((o) => { o.castShadow = false; });
}
let post = null;
function initPost() {
  if (MOBILE || !renderer.capabilities.isWebGL2) return;
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q);
  post = {
    q, sc, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), main: null, a: null, b: null,
    bright: mk('uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)); gl_FragColor = vec4(c * smoothstep(0.72, 1.4, l), 1.0); }', { t: { value: null } }),
    blur: mk('uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.07; gl_FragColor = vec4(c, 1.0); }', { t: { value: null }, d: { value: new THREE.Vector2() } }),
    fin: mk('uniform sampler2D t; uniform sampler2D b; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * 0.5; vec2 p = vUv - 0.5; c *= 1.0 - dot(p, p) * 0.7; float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, 0.96); c = pow(max(c, 0.0), vec3(1.02)) * 0.97 + vec3(0.016, 0.011, 0.02); gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', { t: { value: null }, b: { value: null } }),
  };
}
function sizePost() {
  if (!post) return;
  const v = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, v.x), h = Math.max(2, v.y);
  for (const k of ['main', 'a', 'b']) if (post[k]) post[k].dispose();
  post.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.samples });
  const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  post.a = new THREE.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), o); post.b = new THREE.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), o);
}
function pass(mat, target) { post.q.material = mat; renderer.setRenderTarget(target); renderer.render(post.sc, post.cam); }
export function render(mode, dt, fp) {
  const show = mode === 'show', sc = show ? showScene : scene, pp = post && Q.post;
  renderer.setRenderTarget(pp ? post.main : null); renderer.setClearColor(sc.background || 0x000000, 1); renderer.clear();
  if (show) { if (showChar) { showT += dt; showChar.group.rotation.y = window.__showRot != null ? window.__showRot : Math.sin(showT * 0.55) * 1.1; showChar.update(dt, { speed: 0, ground: true, pitch: 0, show: true, cheer: showT % 9 > 7.9 }); } renderer.render(showScene, showCam); }
  else { renderer.render(scene, camera); if (fp) { renderer.clearDepth(); renderer.render(vmScene, vmCam); } }
  if (!pp) return;
  post.bright.uniforms.t.value = post.main.texture; pass(post.bright, post.a);
  for (const sp of [1, 2.2]) {
    post.blur.uniforms.t.value = post.a.texture; post.blur.uniforms.d.value.set(sp / post.a.width, 0); pass(post.blur, post.b);
    post.blur.uniforms.t.value = post.b.texture; post.blur.uniforms.d.value.set(0, sp / post.a.height); pass(post.blur, post.a);
  }
  post.fin.uniforms.t.value = post.main.texture; post.fin.uniforms.b.value = post.a.texture; pass(post.fin, null);
}
// 영웅 초상화: 머리 쪽을 작은 그림으로 찍어 2D 캔버스로 돌려준다
let pScene = null, pCam = null;
export function portrait(heroId) {
  const S = 192, H = HERO[heroId];
  if (!pScene) { pScene = new THREE.Scene(); pScene.add(new THREE.HemisphereLight(0xfff4e4, 0x4a4058, 2.1)); const d = new THREE.DirectionalLight(0xffffff, 2.0); d.position.set(1.5, 2, 3); pScene.add(d); pCam = new THREE.PerspectiveCamera(21, 1, 0.1, 20); }
  const c = new CharModel(H, 0x15101a); c.update(0.016, { speed: 0, ground: true, pitch: 0 }); c.armR.rotation.x = -0.25; c.armL.rotation.x = -0.2; c.armL.rotation.z = -0.1; c.group.rotation.y = 0.42; pScene.add(c.group);
  const hy = 1.38 * H.h / 1.68; pCam.position.set(0.1, hy + 0.1, 2.5); pCam.lookAt(0, hy + 0.03, 0);
  const rt = new THREE.WebGLRenderTarget(S, S), bg = new THREE.Color(H.look.dark).lerp(new THREE.Color(H.look.main), 0.4).multiplyScalar(0.8), px = new Uint8Array(S * S * 4);
  renderer.setRenderTarget(rt); renderer.setClearColor(bg, 1); renderer.clear(); renderer.render(pScene, pCam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); renderer.setRenderTarget(null);
  pScene.remove(c.group); c.dispose(); rt.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), im = x.createImageData(S, S), lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.round(Math.pow(i / 255, 1 / 2.2) * 255);
  for (let y = 0; y < S; y++) for (let k = 0; k < S * 4; k += 4) { const a = (S - 1 - y) * S * 4 + k, b = y * S * 4 + k; im.data[b] = lut[px[a]]; im.data[b + 1] = lut[px[a + 1]]; im.data[b + 2] = lut[px[a + 2]]; im.data[b + 3] = 255; }
  x.putImageData(im, 0, 0); return cv;
}
export function worldToScreen(x, y, z) { mv.set(x, y, z).project(camera); return mv.z > 1 ? null : [(mv.x * 0.5 + 0.5) * innerWidth, (-mv.y * 0.5 + 0.5) * innerHeight]; }
