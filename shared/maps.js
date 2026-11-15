// SEFAED — 맵 정의 (서버·클라 공용). 모든 맵은 중심 기준 180도 회전 대칭.
// 상자: {x0,y0,z0,x1,y1,z1,m(재질),s(진영 -1/0/1)}  y가 위쪽.
function builder() {
  const boxes = [], lamps = [], pads = [], pickups = [], spA = [], spB = [];
  const B = (x0, y0, z0, x1, y1, z1, m, o) => { boxes.push(Object.assign({ x0, y0, z0, x1, y1, z1, m }, o || {})); };
  const M = (x0, y0, z0, x1, y1, z1, m, o) => { B(x0, y0, z0, x1, y1, z1, m, o); B(-x1, y0, -z1, -x0, y1, -z0, m, o); };
  // 계단: ax축으로 from→to 방향으로 올라감
  const steps = (ax, from, to, lo, hi, n, H, y0, m) => {
    for (let i = 0; i < n; i++) {
      const a = from + (to - from) * i / n, b = from + (to - from) * (i + 1) / n, top = y0 + H * (i + 1) / n;
      const p0 = Math.min(a, b), p1 = Math.max(a, b);
      if (ax === 'x') M(p0, y0, lo, p1, top, hi, m || 'step'); else M(lo, y0, p0, hi, top, p1, m || 'step');
    }
  };
  const pad = (x, y, z, v, to) => { pads.push({ x, y, z, r: 1.1, v, to }); pads.push({ x: -x, y, z: -z, r: 1.1, v: [-v[0], v[1], -v[2]], to: [-to[0], to[1], -to[2]] }); };
  const heal = (x, y, z) => { pickups.push({ x, y, z, k: 'heal' }); if (x || z) pickups.push({ x: -x, y, z: -z, k: 'heal' }); };
  const lamp = (x, y, z) => { lamps.push({ x, y, z }); lamps.push({ x: -x, y, z: -z }); };
  const spawn = (x, y, z) => { spA.push({ x, y, z, yaw: -Math.PI / 2 }); spB.push({ x: -x, y, z: -z, yaw: Math.PI / 2 }); };
  const shell = (X, Z, H, wallM, floorM, roofM) => {
    B(-X - 1, -1, -Z - 1, X + 1, 0, Z + 1, floorM || 'floor');
    B(-X - 1, 0, -Z - 1, -X, H, Z + 1, wallM); B(X, 0, -Z - 1, X + 1, H, Z + 1, wallM);
    B(-X, 0, -Z - 1, X, H, -Z, wallM); B(-X, 0, Z, X, H, Z + 1, wallM);
    B(-X - 1, H, -Z - 1, X + 1, H + 1, Z + 1, roofM || 'roof');
  };
  const done = (def) => {
    for (const b of boxes) { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; b.s = cx < -0.6 ? -1 : cx > 0.6 ? 1 : (cz < -0.6 ? -1 : cz > 0.6 ? 1 : 0); }
    for (const l of lamps) l.s = l.x < 0 ? -1 : 1;
    return Object.assign({ boxes, lamps, pads, pickups, spawns: { A: spA, B: spB } }, def);
  };
  return { B, M, steps, pad, heal, lamp, spawn, shell, done };
}

function hall() {
  const { B, M, steps, pad, heal, lamp, spawn, shell, done } = builder();
  shell(22, 15, 11, 'wall', 'floor', 'roof');
  B(-2.6, 0, -2.6, 2.6, 11, 2.6, 'tower');
  // 북쪽·서쪽 2층 발코니 (반대편은 대칭)
  M(-22, 2.9, -15, -3, 3.2, -10, 'deck');
  M(-22, 2.9, -10, -17, 3.2, 6, 'deck');
  M(-22, 3.2, -10.15, -13, 4.1, -10, 'rail'); M(-8, 3.2, -10.15, -3, 4.1, -10, 'rail');
  M(-17.15, 3.2, -6, -17, 4.1, 2, 'rail');
  steps('z', 14, 6, -22, -19.6, 8, 3.2, 0);
  M(-17.5, 0, -10.5, -16.5, 2.9, -9.5, 'pillar'); M(-17.5, 0, -2.5, -16.5, 2.9, -1.5, 'pillar'); M(-17.5, 0, 5, -16.5, 2.9, 6, 'pillar');
  M(-10.5, 0, -10.8, -9.5, 2.9, -9.8, 'pillar'); M(-3.9, 0, -10.9, -3, 2.9, -10, 'pillar');
  M(-13, 0, 7, -10, 3, 10, 'kiosk');
  M(-8, 0, -4, -7.4, 3.4, 2, 'wall2');
  M(-5.5, 0, 6, -3.5, 1.1, 7, 'crate'); M(-13, 0, -5, -12, 1.1, -3, 'crate'); M(-1, 0, 8.5, 1, 1.2, 9.5, 'crate');
  M(-21.2, 3.2, -13.6, -19.8, 4.0, -12.6, 'crate'); M(-6, 0, 11.5, -4.6, 1.4, 12.9, 'crate');
  pad(-11, 0, -7.6, [0, 13.5, -4.6], [-10.6, 3.2, -12.2]);
  heal(-19.5, 3.2, -3); heal(0, 0, -12);
  spawn(-18, 0, 11.2); spawn(-16, 0, 13.2);
  for (const x of [-18, -11, -4]) { lamp(x, 5.6, -14.9); lamp(x, 2.0, -14.9); }
  for (const z of [-6, 2, 10]) lamp(-21.9, 5.6, z);
  lamp(-12, 5.6, 14.9); lamp(-5, 5.6, 14.9);
  return done({ id: 'hall', name: '태엽 대합실', desc: '금빛과 청록빛으로 나뉜 2층 대합실. 중앙 시계탑을 끼고 싸운다.', theme: 'hall', bounds: { x: 22, z: 15, top: 11 }, sky: 0x1b1626, fog: [0x2a2030, 30, 78] });
}

function boiler() {
  const { B, M, steps, pad, heal, lamp, spawn, shell, done } = builder();
  shell(18, 18, 10, 'wall', 'floor', 'roof');
  B(-5, 0, -5, 5, 2, 5, 'deck'); B(-1.3, 2, -1.3, 1.3, 7, 1.3, 'tower');
  steps('x', -9, -5, -1.6, 1.6, 4, 2, 0);
  M(-18, 3.3, -18, 6, 3.6, -14, 'deck');
  M(-18, 3.6, -14.15, -12, 4.5, -14, 'rail'); M(-8, 3.6, -14.15, 6, 4.5, -14, 'rail');
  steps('z', -5, -14, -18, -15.6, 9, 3.6, 0);
  M(-13, 0, 3, -12, 2.4, 10, 'pipe'); M(-9, 0, 9, -6, 3, 12, 'tank');
  M(-3, 0, 10, -1, 1.1, 11.5, 'crate'); M(-12.5, 0, -4, -11, 1.2, -2.5, 'crate');
  M(2, 0, -12, 2.6, 3, -7, 'wall2'); M(-15.5, 0, -13.6, -14.6, 3.3, -12.8, 'pillar'); M(5, 0, -14.8, 5.9, 3.3, -14, 'pillar');
  M(-4.2, 2, 3.2, -2.8, 3.0, 4.4, 'crate');
  pad(-10, 0, -11.4, [0, 14, -4.2], [-10, 3.6, -15.6]);
  heal(3.6, 2, -3.6); heal(-16, 3.6, -16.3);
  spawn(-15, 0, 14.4); spawn(-12.4, 0, 16);
  for (const x of [-13, -4, 5, 13]) lamp(x, 6.2, -17.9);
  for (const z of [-8, 2, 11]) lamp(-17.9, 5.8, z);
  return done({ id: 'boiler', name: '증기 보일러실', desc: '중앙 보일러 단상과 외곽 철제 통로. 구리 배관 사이의 근접전.', theme: 'boiler', bounds: { x: 18, z: 18, top: 10 }, sky: 0x101a1c, fog: [0x1a2a2a, 24, 70] });
}

function garden() {
  const { B, M, steps, pad, heal, lamp, spawn, done } = builder();
  const X = 20, Z = 14, H = 14;
  B(-X - 1, -1, -Z - 1, X + 1, 0, Z + 1, 'grass');
  for (const [a, b, c, d] of [[-X - 1, -Z - 1, -X, Z + 1], [X, -Z - 1, X + 1, Z + 1], [-X, -Z - 1, X, -Z], [-X, Z, X, Z + 1]]) { B(a, 0, b, c, 4.6, d, 'stone'); B(a, 4.6, b, c, H, d, 'none'); }
  B(-X - 1, H, -Z - 1, X + 1, H + 1, Z + 1, 'none');
  B(-2.6, 0, -2.6, 2.6, 0.8, 2.6, 'stone'); B(-0.7, 0.8, -0.7, 0.7, 3.6, 0.7, 'tower');
  M(-14, 0, -10, -8, 3.4, -5, 'glass');
  steps('x', -6, -14, -5, -3.4, 8, 3.4, 0);
  M(-6, 0, 2, -5.2, 2.3, 9, 'hedge'); M(-15, 0, 1.6, -10, 1.2, 2.6, 'hedge');
  M(-1, 0, 7, 1, 1.1, 8.5, 'crate'); M(-12, 3.4, -9.4, -10.6, 4.3, -8.2, 'crate');
  M(-17, 0, -3, -16, 2.6, -2, 'pillar'); M(-4.4, 0, -11.5, -3.4, 1.3, -9.5, 'crate');
  pad(-5, 0, -7.4, [-5.2, 14, 0], [-9.6, 3.4, -7.4]);
  heal(0, 0, -11.6); heal(-11.2, 3.4, -6.4);
  spawn(-17.4, 0, 9); spawn(-17.4, 0, 11.6);
  for (const x of [-15, -6, 3, 12]) lamp(x, 3.4, -13.9);
  lamp(-19.9, 3.4, 4); lamp(-19.9, 3.4, -8);
  return done({ id: 'garden', name: '달빛 온실 정원', desc: '지붕 없는 밤의 정원. 온실 지붕과 분수대를 둘러싼 탁 트인 교전.', theme: 'garden', bounds: { x: 20, z: 14, top: 14 }, sky: 0x141c3a, fog: [0x1c2748, 36, 95], open: true });
}

function library() {
  const { B, M, steps, pad, heal, lamp, spawn, shell, done } = builder();
  shell(20, 16, 10, 'wall', 'floor', 'roof');
  // 중앙 열람 단상 (2단) + 천구의 탑
  B(-4, 0, -4, 4, 0.5, 4, 'deck'); B(-3, 0.5, -3, 3, 1, 3, 'deck'); B(-0.8, 1, -0.8, 0.8, 6, 0.8, 'tower');
  // 북쪽 2층 서가 통로 (반대편은 대칭)
  M(-20, 2.9, -16, 2, 3.2, -12, 'deck');
  M(-17.8, 3.2, -12.15, -6.5, 4.1, -12, 'rail'); M(-1.5, 3.2, -12.15, 2, 4.1, -12, 'rail');
  steps('z', -4, -12, -20, -17.8, 8, 3.2, 0);
  M(-12.5, 0, -12.9, -11.5, 2.9, -12, 'pillar'); M(1, 0, -12.9, 2, 2.9, -12, 'pillar');
  // 책장 줄
  M(-14, 0, -7, -13.2, 3, 1, 'wall2'); M(-9, 0, -1, -8.2, 3, 7, 'wall2'); M(-14, 0, 5, -13.2, 3, 9, 'wall2');
  M(-6, 0, 8.5, -4.6, 1.1, 9.7, 'crate'); M(-17, 0, 3, -15.8, 1.2, 4.4, 'crate'); M(-1, 0, 10.5, 1, 1.2, 11.5, 'crate'); M(-10, 3.2, -15, -8.8, 4.0, -13.8, 'crate');
  pad(-4, 0, -9.4, [0, 13.5, -4.6], [-4, 3.2, -14]);
  heal(2.2, 1, -2.2); heal(-18.9, 3.2, -14.2);
  spawn(-17, 0, 11); spawn(-15, 0, 13.6);
  for (const x of [-16, -8, 0, 8]) lamp(x, 6, -15.9);
  for (const z of [-2, 8]) lamp(-19.9, 5.6, z);
  return done({ id: 'library', name: '황동 도서관', desc: '책장 사이 좁은 통로와 2층 서가, 가운데 천구의 단상.', theme: 'library', bounds: { x: 20, z: 16, top: 10 }, sky: 0x191410, fog: [0x241c16, 28, 76] });
}

function dock() {
  const { B, M, steps, pad, heal, lamp, spawn, done } = builder();
  const X = 22, Z = 13, H = 14;
  B(-X - 1, -1, -Z - 1, X + 1, 0, Z + 1, 'deck');
  for (const [a, b, c, d] of [[-X - 1, -Z - 1, -X, Z + 1], [X, -Z - 1, X + 1, Z + 1], [-X, -Z - 1, X, -Z], [-X, Z, X, Z + 1]]) { B(a, 0, b, c, 4.6, d, 'stone'); B(a, 4.6, b, c, H, d, 'none'); }
  B(-X - 1, H, -Z - 1, X + 1, H + 1, Z + 1, 'none');
  B(-1, 0, -1, 1, 8, 1, 'tower');
  // 북쪽 높은 부두 통로
  M(-22, 2.2, -13, -2, 2.5, -9, 'deck');
  M(-22, 2.5, -9.15, -13, 3.4, -9, 'rail'); M(-8, 2.5, -9.15, -2, 3.4, -9, 'rail');
  steps('x', 3, -2, -13, -11, 5, 2.5, 0);
  M(-14, 0, -9.8, -13.2, 2.2, -9, 'pillar'); M(-8, 0, -9.8, -7.2, 2.2, -9, 'pillar');
  // 화물 컨테이너
  M(-16, 0, 0, -10, 2.6, 2.6, 'wall2'); M(-6, 0, 4, -3.4, 2.6, 10, 'wall2');
  M(-8.5, 0, -3.5, -7.2, 1.2, -2.2, 'crate'); M(-19, 0, -4, -17.6, 1.3, -2.6, 'crate'); M(-1, 0, 5.5, 1, 1.2, 6.7, 'crate'); M(-18, 2.5, -12.2, -16.8, 3.3, -11, 'crate');
  pad(-10.5, 0, -6.6, [0, 12.5, -4.4], [-10.5, 2.5, -10.6]);
  heal(0, 0, -6); heal(-20.4, 2.5, -11);
  spawn(-19.5, 0, 8); spawn(-17.5, 0, 10.6);
  for (const x of [-17, -8, 2, 11]) lamp(x, 3.7, -12.9);
  lamp(-21.9, 3.7, 3); lamp(-21.9, 3.7, -5);
  return done({ id: 'dock', name: '해질녘 화물 부두', desc: '컨테이너와 높은 부두 통로. 탁 트인 야외에서 장거리 견제.', theme: 'dock', bounds: { x: 22, z: 13, top: 14 }, sky: 0x2a1c3a, fog: [0x3a2a48, 40, 105], open: true });
}

function theatre() {
  const { B, M, steps, pad, heal, lamp, spawn, shell, done } = builder();
  shell(18, 14, 11, 'wall', 'floor', 'roof');
  // 중앙 3단 무대
  B(-6, 0, -4, 6, 0.5, 4, 'deck'); B(-5, 0.5, -3, 5, 1, 3, 'deck'); B(-4, 1, -2, 4, 1.5, 2, 'deck');
  // 서쪽 2층 관람석 (동쪽은 대칭)
  M(-18, 2.9, -14, -12, 3.2, 14, 'deck');
  M(-12.15, 3.2, -14, -12, 4.1, -6.2, 'rail'); M(-12.15, 3.2, -4.8, -12, 4.1, 3, 'rail'); M(-12.15, 3.2, 8, -12, 4.1, 14, 'rail');
  steps('z', 2, -6, -12, -10, 8, 3.2, 0);
  M(-12.9, 0, -10, -12, 2.9, -9, 'pillar'); M(-12.9, 0, 8.6, -12, 2.9, 9.6, 'pillar'); M(-12.9, 0, 3.2, -12, 2.9, 4.2, 'pillar');
  // 무대 옆 막
  M(-8.6, 0, -12, -8, 3.4, -7, 'wall2'); M(1, 0, 7.5, 5, 2.6, 8.1, 'wall2');
  M(-7, 0, 9.6, -5.6, 1.2, 10.9, 'crate'); M(-9.4, 0, 4, -8.2, 1.1, 5.2, 'crate'); M(-16.5, 3.2, -3, -15.3, 4.0, -1.8, 'crate');
  pad(-9, 0, 6.6, [-5.2, 13.5, 0], [-13.4, 3.2, 6.6]);
  heal(0, 1.5, 0); heal(-16, 3.2, -11.5);
  spawn(-15.6, 0, 10.6); spawn(-14.2, 0, 12.6);
  for (const x of [-14, -5, 4, 13]) lamp(x, 6, -13.9);
  for (const z of [-8, 0, 8]) lamp(-17.9, 6.2, z);
  return done({ id: 'theatre', name: '황금 극장', desc: '3단 무대를 사이에 두고 양쪽 2층 관람석에서 내려다보는 전장.', theme: 'theatre', bounds: { x: 18, z: 14, top: 11 }, sky: 0x1a0f18, fog: [0x2a1622, 28, 76] });
}

const BUILD = { hall, boiler, garden, library, dock, theatre };
const cache = {};
export const MAP_IDS = ['hall', 'boiler', 'garden', 'library', 'dock', 'theatre'];
export function getMap(id) { if (!BUILD[id]) id = 'hall'; return cache[id] || (cache[id] = BUILD[id]()); }
export const MAP_INFO = MAP_IDS.map((id) => { const m = getMap(id); return { id, name: m.name, desc: m.desc }; });
