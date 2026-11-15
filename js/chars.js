// SEFAED — 카툰 치비 캐릭터·총 모델 (전부 코드로 생성)
import * as THREE from '../lib/three.module.min.js';

const gradData = new Uint8Array([104, 100, 112, 255, 170, 166, 172, 255, 224, 222, 222, 255, 255, 255, 255, 255]);
export const GRAD = new THREE.DataTexture(gradData, 4, 1, THREE.RGBAFormat);
GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter; GRAD.needsUpdate = true;
const matCache = new Map();
export function toon(color, o) {
  const k = color + JSON.stringify(o || 0);
  if (!matCache.has(k)) { const m = new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: GRAD }, o || {})); if (!o) m.userData.vc = 'toon'; matCache.set(k, m); }
  return matCache.get(k);
}
export const glow = (color) => { const k = 'g' + color; if (!matCache.has(k)) { const m = new THREE.MeshBasicMaterial({ color }); m.userData.vc = 'glow'; matCache.set(k, m); } return matCache.get(k); };
const G = {
  sph: new THREE.SphereGeometry(1, 14, 10), head: new THREE.SphereGeometry(1, 26, 18), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone: new THREE.ConeGeometry(1, 1, 8), cap: new THREE.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI * 0.52),
  tor: new THREE.TorusGeometry(1, 0.12, 6, 18), half: new THREE.TorusGeometry(1, 0.16, 6, 14, Math.PI * 1.1),
};
const BRASS = '#C9963C', IRON = '#2A2D36', LEATHER = '#5A3B28';

// 여러 부품을 하나의 지오메트리로 합친다 (그리기 호출 줄이기). color: 정점 색, bone: 뼈 번호
const _m3 = new THREE.Matrix3(), _v3 = new THREE.Vector3();
export function mergeGeos(items) {
  let n = 0;
  const src = items.map((it) => { let g = it.geo; if (g.index) g = g.userData.ni || (g.userData.ni = g.toNonIndexed()); n += g.attributes.position.count; return [g, it]; });
  const hasC = items.some((it) => it.color), hasB = items.some((it) => it.bone != null && it.bone >= 0);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), Cc = hasC ? new Float32Array(n * 3) : null, SI = hasB ? new Uint16Array(n * 4) : null, SW = hasB ? new Float32Array(n * 4) : null; let o = 0;
  for (const [g, it] of src) {
    const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, m = it.m; _m3.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++, o++) {
      _v3.fromBufferAttribute(p, i).applyMatrix4(m); P[o * 3] = _v3.x; P[o * 3 + 1] = _v3.y; P[o * 3 + 2] = _v3.z;
      if (nn) { _v3.fromBufferAttribute(nn, i).applyMatrix3(_m3).normalize(); N[o * 3] = _v3.x; N[o * 3 + 1] = _v3.y; N[o * 3 + 2] = _v3.z; }
      if (uv) { U[o * 2] = uv.getX(i); U[o * 2 + 1] = uv.getY(i); }
      if (Cc) { const c = it.color; Cc[o * 3] = c ? c.r : 1; Cc[o * 3 + 1] = c ? c.g : 1; Cc[o * 3 + 2] = c ? c.b : 1; }
      if (SI) { SI[o * 4] = it.bone; SW[o * 4] = 1; }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (Cc) out.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
  if (SI) { out.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); }
  return out;
}
// root 아래 모든 메시를 종류별 한 덩어리로 합친다. skin=true면 뼈(Bone)에 묶인 스킨 메시로 만들어 관절은 계속 움직인다.
export function fuse(root, skin) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), bones = [], bk = new Map(), kill = [];
  if (skin) root.traverse((o) => { if (o.isBone) bones.push(o); });
  root.traverse((m) => {
    if (!m.isMesh || m.isSkinnedMesh || m.userData.nofuse) return;
    let bi = -1; if (skin) { for (let p = m.parent; p; p = p.parent) if (p.isBone) { bi = bones.indexOf(p); break; } if (bi < 0) return; }
    const mat = m.material, ol = !!m.userData.ol, vc = ol ? null : mat.userData.vc, k = ol ? 'ol' + mat.uuid : vc ? 'vc' + vc : mat.uuid;
    if (!bk.has(k)) bk.set(k, { mat: vc ? VC[vc] : mat, ol, items: [] });
    bk.get(k).items.push({ geo: m.geometry, m: new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), color: vc ? mat.color : null, bone: bi }); kill.push(m);
  });
  for (const m of kill) if (m.parent) m.parent.remove(m);
  const skel = skin ? new THREE.Skeleton(bones) : null, out = [];
  for (const b of bk.values()) {
    const geo = mergeGeos(b.items); let mesh;
    if (skin) { mesh = new THREE.SkinnedMesh(geo, b.mat); root.add(mesh); mesh.bind(skel); mesh.frustumCulled = false; }
    else { mesh = new THREE.Mesh(geo, b.mat); root.add(mesh); mesh.castShadow = !b.ol; }
    if (b.ol) mesh.userData.ol = 1; mesh.userData.fused = 1; out.push(mesh);
  }
  return out;
}
export const bake = (root) => fuse(root);

// 캐릭터용 재질: 가장자리가 은은하게 빛나는 툰
function rimify(m) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\tfloat rimF = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.4);\n\ttotalEmissiveRadiance += (diffuseColor.rgb * 0.24 + vec3(0.07, 0.055, 0.03)) * rimF;'); };
  m.customProgramCacheKey = () => 'rim'; return m;
}
function ctoon(color) { const k = 'c' + color; if (!matCache.has(k)) { const m = rimify(new THREE.MeshToonMaterial({ color, gradientMap: GRAD })); m.userData.vc = 'rim'; matCache.set(k, m); } return matCache.get(k); }
// 색을 정점에 구워 넣어 여러 색 부품을 한 번에 그리기 위한 공용 재질
export const VC = { toon: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD }), rim: rimify(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD })), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };
const BLOB = new THREE.CircleGeometry(0.42, 20), blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
const capC = new Map();
const capsule = (r, l) => { const k = Math.round(r * 1000) + '_' + Math.round(l * 1000); if (!capC.has(k)) capC.set(k, new THREE.CapsuleGeometry(r, l, 3, 10)); return capC.get(k); };
G.taper = new THREE.CylinderGeometry(1, 0.82, 1, 18);

// 부품 하나 + 외곽선. ol: 외곽선 재질(없으면 생략)
function part(parent, geo, mat, p, s, r, ol) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(p[0], p[1], p[2]);
  if (s == null) s = 1;
  if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(s[0], s[1], s[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  m.castShadow = true;
  if (ol) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox, t = ol.userData.t || 0.02, h = (a) => Math.max((bb.max[a] - bb.min[a]) / 2 * m.scale[a], 0.012);
    const o = new THREE.Mesh(geo, ol); o.scale.set(1 + t / h('x'), 1 + t / h('y'), 1 + t / h('z')); o.position.set((bb.max.x + bb.min.x) / 2 * (1 - o.scale.x), (bb.max.y + bb.min.y) / 2 * (1 - o.scale.y), (bb.max.z + bb.min.z) / 2 * (1 - o.scale.z)); o.userData.ol = 1; m.add(o);
  }
  parent.add(m); return m;
}

/* ---------- 총 ---------- */
// 옆모습 윤곽(앞쪽 거리, 높이)을 두께만큼 밀어내 모서리를 깎은 판 부품을 만든다
const profC = new Map();
function prof(key, pts, t) {
  if (!profC.has(key)) {
    const sh = new THREE.Shape(); pts.forEach((p, k) => (k ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]))); sh.closePath();
    const bv = Math.min(0.007, t * 0.22), g = new THREE.ExtrudeGeometry(sh, { depth: t - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, steps: 1 });
    g.translate(0, 0, -(t - bv * 2) / 2); g.rotateY(Math.PI / 2); profC.set(key, g);
  }
  return profC.get(key);
}
// 총구는 -Z 방향, 손잡이가 원점. userData.muzzle = 총구까지 거리
export function buildGun(type, look, ol) {
  const g = new THREE.Group(), br = toon(BRASS), ir = toon(IRON), ac = toon(look.accent), mn = toon(look.main), gl = glow(look.eye || look.accent), lt = toon(LEATHER), bk = toon('#120f10'), wd = toon('#6b4630');
  const P = (geo, mat, p, s, r) => part(g, geo, mat, p, s, r, ol);
  const RX = [Math.PI / 2, 0, 0];
  const X = (name, mat, pts, t, x) => P(prof(type + name, pts, t), mat, [x || 0, 0, 0]);
  const tube = (mat, y, z0, z1, r, x) => P(G.cyl, mat, [x || 0, y, -(z0 + z1) / 2], [r, Math.abs(z1 - z0), r], RX);
  const band = (mat, y, z, r, x) => tube(mat, y, z - 0.011, z + 0.011, r, x);
  const ball = (mat, p, r) => P(G.sph, mat, p, r);
  const GR = [[-0.03, 0.01], [0.04, 0.01], [0.02, -0.15], [-0.055, -0.15]];
  const grip = (mat) => { X('g', mat || lt, GR, 0.046); P(G.tor, ir, [0, -0.028, -0.07], [0.034, 0.03, 0.03], [0, Math.PI / 2, 0]); };
  const can = (p, r, h) => { P(G.cyl, gl, p, [r, h, r]); P(G.cyl, br, [p[0], p[1] + h / 2, p[2]], [r * 1.2, 0.014, r * 1.2]); P(G.cyl, br, [p[0], p[1] - h / 2, p[2]], [r * 1.2, 0.014, r * 1.2]); };
  let mz = 0.6;
  switch (type) {
    case 'smg':
      X('b', br, [[-0.11, 0.005], [-0.12, 0.075], [0.3, 0.075], [0.34, 0.05], [0.34, 0.01], [0.1, -0.015], [0.03, 0.005]], 0.058);
      X('t', mn, [[-0.03, 0.073], [-0.005, 0.098], [0.24, 0.098], [0.275, 0.073]], 0.066);
      X('m', ir, [[0.12, -0.008], [0.185, -0.008], [0.205, -0.17], [0.145, -0.17]], 0.036);
      X('s', mn, [[-0.115, 0.07], [-0.29, 0.06], [-0.31, -0.05], [-0.27, -0.055], [-0.235, 0.022], [-0.115, 0.022]], 0.04);
      grip(); tube(ir, 0.042, 0.34, 0.5, 0.017); tube(br, 0.042, 0.46, 0.53, 0.027); tube(bk, 0.042, 0.528, 0.534, 0.014); can([0, 0.135, -0.17], 0.024, 0.055);
      P(G.box, ir, [0, 0.108, 0.02], [0.016, 0.022, 0.03]); P(G.box, ir, [0, 0.106, -0.225], [0.012, 0.018, 0.014]); mz = 0.55; break;
    case 'shotgun':
      X('b', br, [[-0.14, 0.0], [-0.14, 0.095], [0.16, 0.095], [0.2, 0.07], [0.2, -0.005], [0.06, -0.03], [0.02, 0.0]], 0.08);
      X('s', wd, [[-0.14, 0.09], [-0.35, 0.065], [-0.37, -0.07], [-0.31, -0.08], [-0.2, 0.0], [-0.14, 0.0]], 0.056);
      X('p', mn, [[0.25, -0.036], [0.47, -0.036], [0.47, 0.02], [0.25, 0.02]], 0.096);
      X('k', br, [[0.3, 0.02], [0.33, 0.02], [0.33, 0.092], [0.3, 0.092]], 0.132); X('l', br, [[0.6, 0.02], [0.63, 0.02], [0.63, 0.092], [0.6, 0.092]], 0.132);
      grip(wd); for (const sx of [-0.031, 0.031]) { tube(ir, 0.056, 0.2, 0.67, 0.03, sx); tube(bk, 0.056, 0.668, 0.674, 0.022, sx); }
      can([0, 0.132, 0.03], 0.026, 0.05); P(G.box, br, [0, 0.1, -0.64], [0.012, 0.02, 0.012]); mz = 0.68; break;
    case 'blade': {
      const pts = []; for (let k = 0; k <= 12; k++) { const a = -2.0 + k / 12 * 4.0; pts.push([0.2 + Math.cos(a) * 0.2, 0.02 + Math.sin(a) * 0.2]); }
      for (let k = 12; k >= 0; k--) { const a = -1.75 + k / 12 * 3.5; pts.push([0.265 + Math.cos(a) * 0.165, 0.02 + Math.sin(a) * 0.165]); }
      X('c', toon('#D8D2F0'), pts, 0.018); tube(lt, 0.02, -0.07, 0.07, 0.019); band(br, 0.02, 0.07, 0.027); band(br, 0.02, -0.07, 0.027); ball(gl, [0, 0.02, -0.1], 0.028); ball(br, [0, 0.02, 0.085], 0.024); mz = 0.42; break;
    }
    case 'pistol':
      X('b', toon('#F1EADB'), [[-0.065, 0.0], [-0.075, 0.085], [0.2, 0.085], [0.235, 0.06], [0.235, 0.015], [0.05, 0.0]], 0.05);
      X('a', ac, [[-0.078, 0.03], [-0.078, 0.088], [-0.02, 0.088], [-0.03, 0.03]], 0.056); X('f', ac, [[0.15, 0.012], [0.238, 0.012], [0.238, 0.04], [0.16, 0.04]], 0.056);
      grip(); tube(gl, 0.122, 0.0, 0.16, 0.025); band(br, 0.122, 0.0, 0.031); band(br, 0.122, 0.16, 0.031); P(G.box, br, [0, 0.098, -0.08], [0.02, 0.02, 0.12]); tube(br, 0.048, 0.235, 0.29, 0.02); tube(bk, 0.048, 0.288, 0.293, 0.013);
      for (const sx of [-1, 1]) { P(G.box, toon('#ffffff'), [sx * 0.027, 0.055, -0.07], [0.004, 0.045, 0.014]); P(G.box, toon('#ffffff'), [sx * 0.027, 0.055, -0.07], [0.004, 0.014, 0.045]); } mz = 0.3; break;
    case 'nailgun':
      X('b', mn, [[-0.09, 0.0], [-0.1, 0.11], [0.2, 0.11], [0.25, 0.07], [0.25, 0.0]], 0.076);
      X('n', ir, [[0.25, 0.015], [0.37, 0.028], [0.37, 0.058], [0.25, 0.07]], 0.042);
      X('h', br, [[-0.07, 0.108], [-0.05, 0.165], [0.15, 0.165], [0.17, 0.108], [0.13, 0.108], [0.12, 0.14], [-0.02, 0.14], [-0.03, 0.108]], 0.03);
      X('v', ir, [[-0.06, 0.03], [0.12, 0.03], [0.12, 0.045], [-0.06, 0.045]], 0.08);
      grip(); P(G.cyl, br, [0, -0.05, -0.16], [0.062, 0.05, 0.062], [0, 0, Math.PI / 2]); P(G.cyl, ir, [0, -0.05, -0.16], [0.028, 0.056, 0.028], [0, 0, Math.PI / 2]);
      tube(br, 0.043, 0.37, 0.39, 0.02); tube(bk, 0.043, 0.388, 0.393, 0.012); for (const sx of [-1, 1]) ball(gl, [sx * 0.04, 0.08, -0.14], 0.018); mz = 0.4; break;
    case 'revolver':
      X('b', ir, [[-0.055, 0.0], [-0.065, 0.075], [0.11, 0.08], [0.13, 0.02], [0.04, 0.0]], 0.044);
      X('g', wd, [[-0.035, 0.005], [0.04, 0.005], [0.005, -0.13], [-0.085, -0.16], [-0.105, -0.125], [-0.05, -0.1]], 0.044); P(G.tor, ir, [0, -0.028, -0.07], [0.034, 0.03, 0.03], [0, Math.PI / 2, 0]);
      tube(br, 0.045, 0.02, 0.11, 0.05); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; tube(bk, 0.045 + Math.sin(a) * 0.029, 0.108, 0.113, 0.01, Math.cos(a) * 0.029); }
      tube(mn, 0.056, 0.12, 0.58, 0.019); band(br, 0.056, 0.2, 0.027); band(br, 0.056, 0.38, 0.027); band(br, 0.056, 0.56, 0.027); ball(gl, [0, 0.056, -0.63], 0.04); P(G.tor, br, [0, 0.056, -0.63], [0.05, 0.05, 0.05]); P(G.tor, br, [0, 0.056, -0.63], [0.05, 0.05, 0.05], [0, Math.PI / 2, 0]);
      P(G.box, ir, [0, 0.092, 0.05], [0.014, 0.03, 0.02], [0.5, 0, 0]); mz = 0.66; break;
    case 'sniper':
      X('b', mn, [[-0.12, 0.0], [-0.12, 0.078], [0.34, 0.078], [0.39, 0.05], [0.39, 0.012], [0.1, -0.012], [0.04, 0.0]], 0.05);
      X('s', wd, [[-0.12, 0.075], [-0.37, 0.07], [-0.39, -0.075], [-0.33, -0.085], [-0.25, 0.0], [-0.12, 0.0]], 0.046);
      X('c', lt, [[-0.33, 0.07], [-0.2, 0.072], [-0.2, 0.09], [-0.31, 0.09]], 0.05);
      X('f', br, [[0.16, -0.012], [0.38, 0.01], [0.38, 0.03], [0.16, 0.03]], 0.058);
      X('m', ir, [[0.07, -0.008], [0.135, -0.008], [0.14, -0.1], [0.08, -0.1]], 0.034);
      grip(wd); tube(ir, 0.046, 0.39, 0.98, 0.016); tube(br, 0.046, 0.95, 1.05, 0.027); tube(bk, 0.046, 1.048, 1.054, 0.014); band(br, 0.046, 0.55, 0.023); band(br, 0.046, 0.75, 0.023);
      tube(br, 0.138, -0.05, 0.22, 0.027); tube(br, 0.138, 0.2, 0.275, 0.038); tube(gl, 0.138, 0.273, 0.279, 0.032); tube(br, 0.138, -0.09, -0.05, 0.033); tube(bk, 0.138, -0.094, -0.09, 0.025);
      P(G.box, ir, [0, 0.097, 0.0], [0.02, 0.05, 0.03]); P(G.box, ir, [0, 0.097, -0.17], [0.02, 0.05, 0.03]); P(G.cyl, br, [0.035, 0.138, -0.08], [0.012, 0.03, 0.012], [0, 0, Math.PI / 2]); mz = 1.05; break;
    case 'carbine':
      X('b', br, [[-0.1, 0.0], [-0.1, 0.078], [0.3, 0.078], [0.36, 0.045], [0.3, 0.0], [0.06, -0.015]], 0.05);
      X('f', mn, [[0.12, -0.03], [0.3, -0.01], [0.3, 0.02], [0.12, 0.02]], 0.058);
      X('s', lt, [[-0.1, 0.07], [-0.3, 0.06], [-0.3, -0.035], [-0.27, -0.035], [-0.26, 0.03], [-0.1, 0.03]], 0.036);
      X('w', ac, [[0.02, 0.04], [0.2, 0.05], [0.26, 0.06], [0.02, 0.06]], 0.11);
      grip(); tube(ir, 0.045, 0.34, 0.56, 0.017); tube(br, 0.045, 0.52, 0.58, 0.026); tube(bk, 0.045, 0.578, 0.584, 0.014); can([0, 0.118, -0.02], 0.025, 0.05); P(G.box, ir, [0, 0.09, -0.26], [0.012, 0.022, 0.014]); mz = 0.6; break;
    case 'cannon':
      X('h', ir, [[-0.1, 0.15], [-0.08, 0.21], [0.2, 0.21], [0.22, 0.15], [0.18, 0.15], [0.17, 0.185], [-0.05, 0.185], [-0.06, 0.15]], 0.03);
      grip(); tube(br, 0.06, -0.1, 0.36, 0.098); tube(ir, 0.06, 0.36, 0.45, 0.114); tube(bk, 0.06, 0.447, 0.454, 0.08); tube(br, 0.06, -0.16, -0.1, 0.086); tube(ir, 0.06, -0.19, -0.16, 0.06);
      band(ac, 0.06, 0.24, 0.104); band(ac, 0.06, 0.02, 0.104); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ball(br, [Math.cos(a) * 0.114, 0.06 + Math.sin(a) * 0.114, -0.405], 0.013); }
      for (const sx of [-1, 1]) { ball(gl, [sx * 0.092, 0.09, -0.12], 0.03); P(G.tor, br, [sx * 0.095, 0.09, -0.12], [0.034, 0.034, 0.04], [0, Math.PI / 2, 0]); } mz = 0.47; break;
    default:
      X('b', br, [[-0.055, 0.0], [-0.065, 0.078], [0.14, 0.078], [0.16, 0.02], [0.04, 0.0]], 0.05);
      grip(); tube(br, 0.045, 0.14, 0.24, 0.026); P(G.cone, br, [0, 0.045, -0.35], [0.13, 0.26, 0.13], RX); tube(gl, 0.045, 0.47, 0.476, 0.098); P(G.tor, ac, [0, 0.045, -0.475], [0.128, 0.128, 0.1]); P(G.tor, ac, [0, 0.045, -0.24], [0.04, 0.04, 0.05]);
      for (let k = 0; k < 3; k++) { P(G.cyl, br, [0, 0.1, -0.0 - k * 0.045], [0.013, 0.05, 0.013]); ball(ac, [0, 0.13, -0.0 - k * 0.045], 0.017); } P(G.tor, br, [0, 0.0, -0.2], [0.05, 0.05, 0.05], [0, Math.PI / 2, 0]); mz = 0.5;
  }
  g.userData.muzzle = mz; return g;
}

/* ---------- 캐릭터용 곡면 도형 ---------- */
// 옆선(반지름, 높이)을 돌려 만든 매끈한 회전체
const lathC = new Map();
function lathe(key, pts, seg) { if (!lathC.has(key)) { if (pts[0][1] > pts[pts.length - 1][1]) pts = pts.slice().reverse(); lathC.set(key, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p[0], 0.0001), p[1])), seg || 11)); } return lathC.get(key); }
// 머리카락 한 가닥: 아래로 처지는 잎 모양 판 (curl: 끝이 옆으로 휘는 정도)
const lockC = new Map();
function lockGeo(len, w, curl, th) {
  const k = [len, w, curl, th].map((v) => Math.round(v * 1000)).join('_'); if (lockC.has(k)) return lockC.get(k);
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0.02); sh.quadraticCurveTo(-w * 0.58 + curl * 0.25, -len * 0.55, curl, -len); sh.quadraticCurveTo(w * 0.62 + curl * 0.25, -len * 0.5, w / 2, 0.02); sh.quadraticCurveTo(0, w * 0.3, -w / 2, 0.02);
  const bv = th * 0.4, g = new THREE.ExtrudeGeometry(sh, { depth: th - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv * 0.5, bevelSegments: 1, curveSegments: 3, steps: 1 });
  g.translate(0, 0, -(th - bv * 2) / 2); lockC.set(k, g); return g;
}
// 턱이 살짝 좁아지는 머리 (얼굴 그림이 +Z를 보도록 돌려 둠)
G.face = (() => { const pts = [], n = 22; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n, sn = Math.sin(a), c = Math.cos(a); pts.push(new THREE.Vector2(Math.max(0.0001, a < 0 ? c * (1 - 0.2 * sn * sn) : c), a < 0 ? sn * 0.95 : sn * 0.98)); } const g = new THREE.LatheGeometry(pts, 30); g.rotateY(-Math.PI / 2); return g; })();
// 신발 밑창
G.sole = (() => { const sh = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = Math.cos(a) * 0.118, y = 0.06 + Math.sin(a) * (Math.sin(a) > 0 ? 0.2 : 0.16); if (i) sh.lineTo(x, y); else sh.moveTo(x, y); } sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, steps: 1 }); g.rotateX(Math.PI / 2); g.translate(0, 0.02, 0); return g; })();

/* ---------- 얼굴 텍스처 ---------- */
function faceTex(L) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.scale(2, 2);
  x.fillStyle = L.skin; x.fillRect(0, 0, 512, 256);
  const cx = 128, cy = 144;
  if (L.robot) {
    x.fillStyle = '#0e2a30'; x.beginPath(); x.roundRect(cx - 58, cy - 38, 116, 70, 26); x.fill();
    const g = x.createLinearGradient(0, cy - 38, 0, cy + 32); g.addColorStop(0, 'rgba(120,255,235,0.25)'); g.addColorStop(1, 'rgba(120,255,235,0)'); x.fillStyle = g; x.beginPath(); x.roundRect(cx - 58, cy - 38, 116, 70, 26); x.fill();
    x.fillStyle = L.eye; x.shadowColor = L.eye; x.shadowBlur = 10; x.beginPath(); x.ellipse(cx - 25, cy - 10, 13, 13, 0, 0, 7); x.ellipse(cx + 25, cy - 10, 13, 13, 0, 0, 7); x.fill(); x.shadowBlur = 0;
    x.fillStyle = '#0e2a30'; x.beginPath(); x.ellipse(cx - 25, cy - 10, 5, 5, 0, 0, 7); x.ellipse(cx + 25, cy - 10, 5, 5, 0, 0, 7); x.fill();
    x.strokeStyle = L.eye; x.lineWidth = 4; x.lineCap = 'round'; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(cx + i * 10, cy + 12); x.lineTo(cx + i * 10, cy + 24); x.stroke(); }
  } else if (L.glowEyes) {
    x.fillStyle = '#0b0b10'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = L.eye; x.shadowColor = L.eye; x.shadowBlur = 16;
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(cx + s * 12, cy - 2); x.quadraticCurveTo(cx + s * 32, cy - 22, cx + s * 54, cy - 18); x.quadraticCurveTo(cx + s * 44, cy + 6, cx + s * 12, cy - 2); x.fill(); }
    x.shadowBlur = 0;
  } else {
    x.fillStyle = 'rgba(0,0,0,0.07)'; x.beginPath(); x.ellipse(cx, cy + 62, 46, 16, 0, 0, 7); x.fill();
    for (const s of [-1, 1]) {
      const ex = cx + s * 35;
      x.fillStyle = 'rgba(235,105,110,0.36)'; x.beginPath(); x.ellipse(cx + s * 56, cy + 28, 17, 9, 0, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ex, cy, 21, 28, 0, 0, 7); x.fill();
      x.save(); x.beginPath(); x.ellipse(ex, cy, 21, 28, 0, 0, 7); x.clip();
      const gr = x.createLinearGradient(0, cy - 24, 0, cy + 26); gr.addColorStop(0, '#15131c'); gr.addColorStop(0.4, L.eye); gr.addColorStop(1, '#ffffff');
      x.fillStyle = gr; x.beginPath(); x.ellipse(ex + s * 1.5, cy + 3, 16, 24, 0, 0, 7); x.fill();
      x.fillStyle = '#0d0b10'; x.beginPath(); x.ellipse(ex + s * 1.5, cy + 2, 7, 11, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(20,16,24,0.45)'; x.fillRect(ex - 24, cy - 30, 48, 12);
      x.restore();
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ex - 6, cy - 10, 6, 7.5, -0.3, 0, 7); x.ellipse(ex + 7, cy + 12, 3, 3.5, 0, 0, 7); x.fill();
      x.strokeStyle = '#1b1418'; x.lineWidth = 6.5; x.lineCap = 'round'; x.beginPath(); x.moveTo(ex - 23, cy - 15); x.quadraticCurveTo(ex, cy - 35, ex + 23, cy - 15); x.stroke();
      x.lineWidth = 3.5; x.beginPath(); x.moveTo(ex + s * 23, cy - 15); x.lineTo(ex + s * 30, cy - 21); x.stroke();
      x.lineWidth = 4.5; x.beginPath(); x.moveTo(ex - s * 20, cy - 49 + (L.hairdo === 'mohawk' ? 7 : 0)); x.quadraticCurveTo(ex, cy - 54, ex + s * 19, cy - 46); x.stroke();
    }
    x.fillStyle = 'rgba(120,60,50,0.35)'; x.beginPath(); x.ellipse(cx, cy + 20, 3, 2, 0, 0, 7); x.fill();
    x.strokeStyle = '#7a3a34'; x.lineWidth = 3.5; x.lineCap = 'round'; x.beginPath(); x.arc(cx, cy + 33, 11, 0.12 * Math.PI, 0.88 * Math.PI); x.stroke();
    if (L.hat === 'top') { x.strokeStyle = '#2b2b30'; x.lineWidth = 5; x.beginPath(); x.moveTo(cx - 22, cy + 30); x.quadraticCurveTo(cx - 10, cy + 20, cx, cy + 27); x.quadraticCurveTo(cx + 10, cy + 20, cx + 22, cy + 30); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ---------- 캐릭터 ---------- */
export class CharModel {
  constructor(hero, rim) {
    const L = hero.look, B = L.bulk || 1, robot = !!L.robot;
    this.hero = hero; this.group = new THREE.Group(); this.t = Math.random() * 9; this.idle = Math.random() * 9; this.dead = 0; this.kick = 0;
    this.ol = new THREE.MeshBasicMaterial({ color: rim || 0x111111, side: THREE.BackSide }); this.ol.userData.t = 0.016;
    const ol = this.ol, root = new THREE.Bone(); this.root = root; this.group.add(root);
    const main = ctoon(L.main), dark = ctoon(L.dark), acc = ctoon(L.accent), skin = ctoon(L.skin), hair = ctoon(L.hair), br = ctoon(BRASS), lt = ctoon(LEATHER), ir = ctoon(IRON), boot = robot ? br : ctoon('#2b2529'), white = ctoon('#f4efe3');
    const P = (par, geo, mat, p, s, r) => part(par, geo, mat, p, s, r, ol);
    const HP = Math.PI / 2;
    // 다리 (무릎 관절) — 회전체로 매끈하게
    const legMat = robot ? ir : ctoon('#' + new THREE.Color(L.dark).lerp(new THREE.Color(L.main), 0.24).lerp(new THREE.Color('#ffffff'), 0.1).getHexString());
    this.legs = []; this.knees = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Bone(); leg.position.set(s * 0.105 * B, 0.6, 0); root.add(leg);
      P(leg, lathe('thigh', [[0, 0.03], [0.08, 0.03], [0.102, -0.02], [0.104, -0.11], [0.09, -0.24], [0.072, -0.285], [0, -0.285]]), legMat, [0, 0, 0], [B, 1, B]);
      const knee = new THREE.Bone(); knee.position.y = -0.27; leg.add(knee);
      if (robot) P(knee, G.sph, br, [0, 0, 0], 0.1 * B); else P(knee, G.sph, acc, [0, -0.01, 0.062 * B], [0.062, 0.07, 0.042]);
      P(knee, lathe('shin', [[0, 0.015], [0.068, 0.015], [0.084, -0.03], [0.08, -0.1], [0.07, -0.13], [0, -0.13]]), legMat, [0, 0, 0], [B, 1, B]);
      P(knee, lathe('boot', [[0, -0.09], [0.098, -0.09], [0.122, -0.105], [0.127, -0.145], [0.11, -0.16], [0.102, -0.24], [0.112, -0.315], [0, -0.315]]), boot, [0, 0, 0], [B, 1, B]);
      P(knee, G.tor, acc, [0, -0.125, 0], [0.118 * B, 0.118 * B, 0.15], [HP, 0, 0]);
      P(knee, G.sph, boot, [0, -0.275, 0.075], [0.118 * B, 0.082, 0.19 * B]);
      P(knee, G.sph, robot ? ir : ctoon('#3a3136'), [0, -0.27, 0.185 * B], [0.098 * B, 0.068, 0.085]);
      P(knee, G.sole, acc, [0, -0.36, 0], [B, 1, B]);
      this.legs.push(leg); this.knees.push(knee);
    }
    // 상체
    const up = new THREE.Bone(); up.position.y = 0.6; root.add(up); this.up = up;
    P(up, lathe('pelvis', [[0, -0.05], [0.14, -0.05], [0.196, 0.0], [0.202, 0.07], [0.186, 0.118], [0, 0.118]]), legMat, [0, 0, 0], [B, 1, 0.82 * B]);
    P(up, G.cyl, lt, [0, 0.105, 0], [0.192 * B, 0.045, 0.159 * B]);
    P(up, G.box, br, [0, 0.105, 0.156 * B], [0.07, 0.056, 0.02]);
    if (L.extra === 'boiler') {
      P(up, G.sph, main, [0, 0.3, 0], [0.31, 0.29, 0.27]); P(up, G.cyl, glow(L.eye), [0, 0.31, 0.245], [0.1, 0.03, 0.1], [HP, 0, 0]); P(up, G.tor, ir, [0, 0.31, 0.252], [0.105, 0.105, 0.12]);
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P(up, G.sph, ir, [Math.cos(a) * 0.15, 0.31 + Math.sin(a) * 0.15, 0.225], 0.018); }
      P(up, G.tor, br, [0, 0.3, 0], [0.31, 0.27, 0.12], [HP, 0, 0]); P(up, G.cyl, ir, [0, 0.56, 0], [0.13, 0.06, 0.13]);
    } else {
      P(up, lathe('torso', [[0, 0.09], [0.168, 0.09], [0.158, 0.17], [0.17, 0.26], [0.2, 0.36], [0.214, 0.42], [0.192, 0.468], [0.11, 0.502], [0.07, 0.52], [0, 0.52]], 18), main, [0, 0, 0], [B, 1, 0.8 * B]);
      P(up, G.cyl, robot ? ir : skin, [0, 0.535, 0], [0.058, 0.08, 0.058]);
      P(up, G.tor, acc, [0, 0.5, 0], [0.098, 0.098, 0.3], [HP, 0, 0]);
      P(up, G.box, white, [0, 0.31, 0.151 * B], [0.07, 0.24, 0.02]);
      for (const s of [-1, 1]) P(up, G.box, acc, [s * 0.06, 0.31, 0.158 * B], [0.04, 0.27, 0.022], [0, 0, s * 0.2]);
    }
    // 팔 (팔꿈치 관절)
    const armMat = robot ? ir : main;
    const mkArm = (s) => {
      const a = new THREE.Bone(); a.position.set(s * 0.258 * B, 0.42, 0); up.add(a);
      if (robot) P(a, G.sph, br, [0, 0, 0], 0.088 * B);
      P(a, lathe('sleeveU', [[0, 0.075], [0.058, 0.068], [0.09, 0.02], [0.082, -0.08], [0.065, -0.185], [0, -0.195]]), armMat, [0, 0, 0], [B, 1, B]);
      const el = new THREE.Bone(); el.position.y = -0.19; a.add(el);
      if (robot) P(el, G.sph, br, [0, 0, 0], 0.07 * B);
      P(el, lathe('sleeveL', [[0, 0.012], [0.056, 0.012], [0.065, -0.07], [0.058, -0.12], [0, -0.12]]), armMat, [0, 0, 0], [B, 1, B]);
      P(el, lathe('cuff', [[0, -0.1], [0.076, -0.1], [0.086, -0.145], [0.072, -0.165], [0, -0.165]]), acc, [0, 0, 0], [B, 1, B]);
      P(el, G.sph, boot, [0, -0.212, 0], [0.074 * B, 0.084 * B, 0.07 * B]); P(el, G.sph, boot, [-s * 0.048 * B, -0.195, 0.045], 0.034 * B);
      a.userData.el = el; return a;
    };
    this.armR = mkArm(-1); this.armL = mkArm(1); this.elR = this.armR.userData.el; this.elL = this.armL.userData.el;
    const hold = new THREE.Bone(); hold.position.set(0, -0.23, 0.03); hold.rotation.x = -HP; this.elR.add(hold);
    this.gun = buildGun(L.gun, L, ol); this.gun.rotation.z = Math.PI; this.gun.scale.setScalar(1.15); hold.add(this.gun);
    // 머리
    const head = new THREE.Bone(); head.position.y = 0.79; up.add(head); this.head = head;
    const R = 0.32;
    const hm = rimify(new THREE.MeshToonMaterial({ map: faceTex(L), gradientMap: GRAD })); hm.customProgramCacheKey = () => 'rimface'; this.faceMat = hm;
    this.headMesh = part(head, robot || L.glowEyes ? G.head : G.face, hm, [0, 0, 0], R, null, ol);
    if (!robot && L.hairdo !== 'hood') for (const s of [-1, 1]) P(head, G.sph, skin, [s * 0.305, -0.04, 0.0], [0.04, 0.072, 0.056]);
    const cap = (mat, sc, rx) => P(head, G.cap, mat, [0, 0.01, -0.01], sc || R * 1.07, [rx == null ? -0.42 : rx, 0, 0]);
    const back = (sc, y) => P(head, G.sph, hair, [0, y || -0.01, -0.09], sc || [0.33, 0.322, 0.318]);
    // 머리 둘레(az: 정면 0, 오른쪽 +)의 높이 y 지점에 가닥을 붙인다. 기울기는 머리 곡면을 따라 자동.
    const lock = (az, y, len, w, o) => {
      o = o || {}; const rr = Math.sqrt(Math.max(0.0004, R * R - y * y)) * (o.r || 1.02);
      const m = P(head, lockGeo(len, w, o.curl || 0, o.th || 0.05), o.mat || hair, [Math.sin(az) * rr, y + (o.dy || 0), Math.cos(az) * rr]);
      m.rotation.order = 'YXZ'; m.rotation.set(o.lean != null ? o.lean : -Math.asin(Math.max(-0.9, Math.min(0.9, y / R))) * 0.85, az, o.tilt || 0); return m;
    };
    const fringe = (list, y, len, w, o) => { for (const az of list) lock(az, y, len, w, o); };
    switch (L.hairdo) {
      case 'sweep':
        cap(hair); back([0.335, 0.32, 0.32]);
        for (const [az, len, w, c] of [[-0.78, 0.2, 0.16, 0.05], [-0.3, 0.26, 0.19, 0.08], [0.2, 0.23, 0.18, 0.08], [0.7, 0.19, 0.15, 0.06]]) lock(az, 0.21, len, w, { curl: c });
        lock(-1.35, 0.1, 0.27, 0.13, { curl: 0.03 }); lock(1.35, 0.1, 0.24, 0.13, { curl: 0.03 }); fringe([2.2, 2.75, 3.3, 3.85], 0.0, 0.2, 0.22);
        for (let i = 0; i < 6; i++) lock(-1.25 + i * 0.5, 0.27, 0.3 + (i % 2) * 0.07, 0.16, { tilt: Math.PI + (i - 2.5) * 0.2 + 0.25, lean: -0.5 - (i % 2) * 0.3, th: 0.06, r: 0.9 }); break;
      case 'mohawk':
        cap(ctoon('#1f1a1c'), R * 1.035, -0.3);
        for (let i = 0; i < 6; i++) { const z = 0.2 - i * 0.09, m = P(head, lockGeo(0.25 + (i === 1 || i === 2 ? 0.05 : 0), 0.17, 0, 0.075), hair, [0, Math.sqrt(R * R - z * z) - 0.03, z]); m.rotation.order = 'YXZ'; m.rotation.set(0, Math.PI / 2, Math.PI + 0.4 - i * 0.2); } break;
      case 'hood':
        P(head, G.cap, hair, [0, -0.04, -0.03], [R * 1.22, R * 1.32, R * 1.22], [-0.25, 0, 0]); P(head, G.cone, hair, [0, 0.39, -0.1], [0.1, 0.22, 0.1], [-0.6, 0, 0]); P(head, G.sph, hair, [0, -0.1, -0.12], [0.355, 0.285, 0.285]);
        P(head, G.tor, ctoon(L.accent), [0, -0.02, 0.11], [0.33, 0.35, 0.2], [0.18, 0, 0]); for (const s of [-1, 1]) P(head, G.box, hair, [s * 0.235, -0.255, 0.125], [0.1, 0.16, 0.05], [0, 0, s * 0.3]); break;
      case 'buns':
        cap(hair); back();
        for (const s of [-1, 1]) { P(head, G.sph, hair, [s * 0.265, 0.29, -0.05], 0.145); P(head, G.tor, acc, [s * 0.215, 0.215, -0.04], [0.07, 0.07, 0.25], [HP, 0, s * 0.8]); lock(s * 1.25, 0.08, 0.36, 0.1, { curl: -s * 0.03, lean: 0.06 }); }
        lock(-0.52, 0.21, 0.2, 0.22, { curl: 0.03 }); lock(0, 0.22, 0.18, 0.22); lock(0.52, 0.21, 0.2, 0.22, { curl: -0.03 }); fringe([2.3, 3.14, 3.98], 0.0, 0.18, 0.26); break;
      case 'shaggy':
        cap(hair); back([0.345, 0.325, 0.335]);
        for (let i = 0; i < 12; i++) lock(i / 12 * Math.PI * 2 + 0.2, 0.13 + (i % 3) * 0.04, 0.2 + (i % 2) * 0.07, 0.18, { curl: ((i % 3) - 1) * 0.07, tilt: i % 2 ? 0.28 : -0.28 });
        for (let i = 0; i < 4; i++) lock(-0.8 + i * 0.55, 0.28, 0.2, 0.15, { tilt: Math.PI + (i - 1.5) * 0.35, lean: -0.3, r: 0.8 }); break;
      case 'short':
        cap(hair, R * 1.05, -0.3); for (const s of [-1, 1]) lock(s * 1.3, 0.06, 0.15, 0.09); fringe([2.3, 2.9, 3.4, 4.0], 0.03, 0.12, 0.22); break;
      case 'pony':
        cap(hair); back([0.335, 0.32, 0.318]);
        P(head, G.tor, ctoon(L.accent), [0, 0.21, -0.29], [0.065, 0.065, 0.3], [0.5, 0, 0]);
        { const m = P(head, lockGeo(0.66, 0.22, 0.1, 0.11), hair, [0, 0.22, -0.31]); m.rotation.order = 'YXZ'; m.rotation.set(-0.45, Math.PI, 0); }
        lock(-0.42, 0.22, 0.28, 0.26, { curl: 0.1 }); lock(0.4, 0.21, 0.19, 0.2, { curl: 0.05 }); lock(0.72, 0.2, 0.22, 0.075, { mat: ctoon(L.streak), curl: 0.03, r: 1.05 });
        for (const s of [-1, 1]) lock(s * 1.35, 0.08, 0.25, 0.1, { lean: 0.04 }); fringe([2.5, 3.78], 0.0, 0.16, 0.24); break;
      case 'cap':
        P(head, G.cap, hair, [0, 0.01, -0.01], R * 1.09, [-0.2, 0, 0]);
        for (const s of [-1, 1]) { P(head, G.sph, hair, [s * 0.287, -0.08, -0.02], [0.078, 0.18, 0.125]); P(head, G.sph, br, [s * 0.318, 0.0, 0.0], [0.03, 0.05, 0.05]); }
        P(head, G.tor, lt, [0, 0.135, 0], [0.335, 0.335, 0.2], [HP - 0.2, 0, 0]);
        lock(-0.3, 0.16, 0.13, 0.15, { mat: ctoon('#C98A5A'), curl: 0.03, r: 1.0 }); lock(0.15, 0.16, 0.11, 0.14, { mat: ctoon('#C98A5A'), curl: 0.03, r: 1.0 }); break;
      case 'bob':
        cap(hair); back([0.35, 0.345, 0.34], -0.045);
        for (let i = 0; i < 5; i++) lock((i - 2) * 0.3, 0.21, 0.15, 0.18);
        for (const s of [-1, 1]) { lock(s * 1.2, 0.1, 0.37, 0.21, { lean: 0.07 }); P(head, G.cyl, br, [s * 0.345, 0, 0.02], [0.09, 0.03, 0.09], [0, 0, HP]); P(head, G.cyl, glow(L.accent), [s * 0.363, 0, 0.02], [0.04, 0.01, 0.04], [0, 0, HP]); }
        fringe([1.9, 2.5, 3.14, 3.78, 4.38], 0.06, 0.35, 0.27, { lean: 0.05 }); break;
      default:
        P(head, G.cyl, br, [0, 0.36, 0], [0.016, 0.14, 0.016]); P(head, G.sph, glow(L.eye), [0, 0.45, 0], 0.038);
        for (const s of [-1, 1]) { P(head, G.cyl, ir, [s * 0.32, 0, 0], [0.095, 0.06, 0.095], [0, 0, HP]); P(head, G.cyl, br, [s * 0.355, 0, 0], [0.05, 0.03, 0.05], [0, 0, HP]); }
        P(head, G.tor, ir, [0, -0.225, 0], [0.255, 0.255, 0.32], [HP, 0, 0]); P(head, G.tor, br, [0, -0.025, 0.215], [0.21, 0.16, 0.3]); P(head, G.tor, br, [0, 0.235, 0], [0.215, 0.215, 0.2], [HP, 0, 0]);
    }
    if (L.hat === 'top') { P(head, lathe('hat', [[0, 0.29], [0.36, 0.285], [0.37, 0.3], [0.22, 0.315], [0.205, 0.33], [0.215, 0.58], [0.2, 0.595], [0, 0.6]], 20), main, [0, 0, -0.02]); P(head, G.cyl, acc, [0, 0.35, -0.02], [0.214, 0.055, 0.214]); P(head, G.cyl, br, [0, 0.35, 0.193], [0.035, 0.012, 0.035], [HP, 0, 0]); }
    if (L.goggles) { for (const s of [-1, 1]) { P(head, G.cyl, br, [s * 0.105, 0.215, 0.265], [0.082, 0.055, 0.082], [HP - 0.6, 0, 0]); P(head, G.cyl, glow(L.hairdo === 'cap' ? '#F0B040' : '#58D8C8'), [s * 0.105, 0.23, 0.288], [0.06, 0.02, 0.06], [HP - 0.6, 0, 0]); } P(head, G.box, lt, [0, 0.215, 0.26], [0.05, 0.03, 0.03], [-0.6, 0, 0]); }
    // 장식
    switch (L.extra) {
      case 'scarf': P(up, G.tor, acc, [0, 0.5, 0], [0.16, 0.16, 0.36], [HP, 0, 0]); this.flap = P(up, G.box, acc, [-0.12, 0.34, -0.2], [0.11, 0.38, 0.03], [0.5, 0, 0]); P(up, G.box, lt, [0.0, 0.3, 0.158], [0.36, 0.035, 0.02], [0, 0, 0.75]); for (const s of [-1, 1]) P(up, G.sph, acc, [s * 0.26, 0.47, 0], [0.11, 0.07, 0.13]); break;
      case 'piston': P(this.elL, G.cyl, br, [0, -0.09, 0], [0.125, 0.22, 0.125]); P(this.elL, G.box, main, [0, -0.25, 0], [0.21, 0.17, 0.21]); P(this.elL, G.cyl, ir, [0, 0.03, 0], [0.14, 0.05, 0.14]); P(this.elL, G.cyl, ir, [0, -0.35, 0], [0.07, 0.05, 0.07]); for (const s of [-1, 1]) { P(up, G.sph, main, [s * 0.275 * B, 0.48, 0], [0.17, 0.115, 0.18]); P(up, G.tor, br, [s * 0.275 * B, 0.48, 0], [0.13, 0.13, 0.2], [HP, 0, 0]); } P(up, G.box, br, [0, 0.33, 0.2], [0.26, 0.12, 0.03]); break;
      case 'cape': this.flap = P(up, G.box, ctoon(L.hair === '#22242C' ? L.main : L.hair), [0.06, 0.14, -0.19], [0.38, 0.66, 0.03], [0.22, 0, 0]); P(up, G.sph, acc, [0.2, 0.46, 0.04], 0.07); P(up, G.box, lt, [0, 0.3, 0.158], [0.36, 0.035, 0.02], [0, 0, -0.75]); for (let i = 0; i < 3; i++) P(up, G.cyl, br, [-0.1 + i * 0.05, 0.36 - i * 0.05, 0.172], [0.014, 0.05, 0.014]); break;
      case 'bag': P(up, G.box, acc, [-0.23, 0.05, 0.02], [0.14, 0.16, 0.2]); P(up, G.box, white, [-0.305, 0.05, 0.02], [0.012, 0.1, 0.035]); P(up, G.box, white, [-0.305, 0.05, 0.02], [0.012, 0.035, 0.1]); P(up, G.box, acc, [0, 0.19, 0.158], [0.2, 0.28, 0.02]); this.flap = P(up, G.box, main, [0, 0.0, -0.15], [0.38, 0.32, 0.03], [0.15, 0, 0]); for (let i = 0; i < 3; i++) P(up, G.cyl, glow('#7CFFB0'), [0.2, 0.08, -0.06 + i * 0.06], [0.02, 0.09, 0.02]); break;
      case 'pack': P(up, G.box, lt, [0, 0.3, -0.21], [0.3, 0.32, 0.17]); P(up, G.box, br, [0, 0.36, -0.3], [0.2, 0.1, 0.02]); P(up, G.cyl, br, [0.1, 0.52, -0.23], [0.03, 0.28, 0.03], [0, 0, 0.3]); P(up, G.tor, br, [0.155, 0.67, -0.23], [0.05, 0.05, 0.06]); for (const s of [-1, 1]) { P(up, G.box, lt, [s * 0.1, 0.32, 0.155], [0.045, 0.36, 0.022]); P(up, G.cyl, br, [s * 0.1, 0.42, 0.17], [0.022, 0.014, 0.022], [HP, 0, 0]); } P(up, G.box, main, [0, 0.2, 0.162], [0.16, 0.12, 0.02]); break;
      case 'tails': for (const s of [-1, 1]) P(up, G.box, main, [s * 0.09, -0.1, -0.155], [0.15, 0.44, 0.03], [0.25, 0, s * 0.12]); P(up, G.sph, acc, [0, 0.46, 0.165], [0.05, 0.03, 0.03]); for (const s of [-1, 1]) P(up, G.sph, acc, [s * 0.045, 0.46, 0.165], [0.04, 0.035, 0.02]); for (let i = 0; i < 3; i++) P(up, G.sph, br, [0, 0.36 - i * 0.07, 0.165], 0.016); P(up, G.tor, br, [-0.12, 0.2, 0.16], [0.04, 0.04, 0.05]); break;
      case 'wings': this.wings = []; for (const s of [-1, 1]) { const w = new THREE.Bone(); w.position.set(s * 0.1, 0.36, -0.18); up.add(w); for (let i = 0; i < 4; i++) P(w, G.box, i % 2 ? acc : br, [s * (0.22 + i * 0.04), 0.16 - i * 0.12, -0.02 * i], [0.56 - i * 0.09, 0.09, 0.02], [0, 0, s * (0.55 - i * 0.22)]); P(w, G.sph, br, [0, 0.1, 0], 0.05); this.wings.push(w); } P(up, G.box, br, [0, 0.34, -0.18], [0.17, 0.22, 0.09]); P(up, G.cyl, glow('#F0B040'), [0, 0.34, -0.228], [0.04, 0.012, 0.04], [HP, 0, 0]); P(up, G.tor, ctoon('#F3E9CF'), [0, 0.5, 0], [0.165, 0.165, 0.36], [HP, 0, 0]); this.flap = P(up, G.box, ctoon('#F3E9CF'), [0.1, 0.36, -0.2], [0.09, 0.34, 0.025], [0.5, 0, 0]); break;
      case 'boiler': for (const s of [-1, 1]) { P(up, G.sph, br, [s * 0.3, 0.47, 0], [0.14, 0.12, 0.14]); P(up, G.tor, ir, [s * 0.2, 0.2, -0.21], [0.12, 0.12, 0.14], [0, HP, 0]); } P(up, G.cyl, ir, [0, 0.36, -0.27], [0.1, 0.32, 0.1]); P(up, G.cyl, br, [0, 0.54, -0.27], [0.06, 0.08, 0.06]); break;
      case 'ring': this.ring = P(up, G.tor, br, [0, 0.5, -0.25], [0.42, 0.42, 0.3]); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; P(this.ring, G.sph, glow(L.accent), [Math.cos(a), Math.sin(a), 0], [0.08, 0.08, 0.12]); } P(up, G.box, dark, [0.05, 0.28, 0.16], [0.15, 0.32, 0.02], [0, 0, -0.15]); P(up, G.sph, br, [-0.08, 0.4, 0.165], 0.025); break;
    }
    const wrap = (m) => { const b = new THREE.Bone(); b.position.copy(m.position); b.rotation.copy(m.rotation); m.parent.add(b); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); b.add(m); return b; };
    if (this.flap) this.flap = wrap(this.flap); if (this.ring) this.ring = wrap(this.ring);
    fuse(this.group, true);
    const blob = new THREE.Mesh(BLOB, blobMat); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.scale.setScalar(L.bulk || 1); this.group.add(blob);
    this.group.scale.setScalar(hero.h / 1.68);
  }
  setRim(color, through) { this.ol.color.set(color); this.ol.depthTest = !through; this.group.traverse((o) => { if (o.userData.ol) o.renderOrder = through ? 5 : 0; }); }
  // st: {speed, ground, pitch, dead, fire}
  // st: {speed, fwd, side, vy, ground, pitch, dead, fire, hurt, cast, reload, zoom, dash, cheer, show}
  update(dt, st) {
    const k = (a, b, r) => a + (b - a) * Math.min(1, dt * r), A = this.an || (this.an = { sp: 0, air: 0, df: 1, ds: 0, land: 0, rel: 0, zoom: 0, cast: 0, hurt: 0, dash: 0, cheer: 0, wasG: true });
    const sp = st.speed || 0, g = st.ground !== false, fw = st.fwd != null ? st.fwd : sp, sd = st.side || 0, ml = Math.hypot(fw, sd) || 1;
    A.sp = k(A.sp, Math.min(1, sp / 5.5), 10); A.air = k(A.air, g ? 0 : 1, 14);
    A.df = k(A.df, sp > 0.6 ? fw / ml : 1, 9); A.ds = k(A.ds, sp > 0.6 ? sd / ml : 0, 9);
    if (g && !A.wasG) A.land = Math.min(1, 0.45 + Math.max(0, -(A.vy || 0)) * 0.06); A.wasG = g; A.vy = st.vy || 0; A.land = Math.max(0, A.land - dt * 5);
    A.rel = k(A.rel, st.reload ? 1 : 0, 9); A.zoom = k(A.zoom, st.zoom ? 1 : 0, 12); A.dash = k(A.dash, st.dash ? 1 : 0, 14); A.cheer = k(A.cheer, st.cheer ? 1 : 0, 7);
    if (st.cast) A.cast = 1; A.cast = Math.max(0, A.cast - dt * 3.2); if (st.hurt) A.hurt = 1; A.hurt = Math.max(0, A.hurt - dt * 6);
    if (st.fire) this.kick = 1; this.kick = Math.max(0, this.kick - dt * 9);
    this.idle += dt; if (A.sp > 0.04) this.t += dt * (4.2 + sp * 1.25);
    const ph = this.t, sn = Math.sin(ph), mv = A.sp, air = A.air, br = Math.sin(this.idle * 2.0), up = Math.max(-1, Math.min(1, (st.vy || 0) / 8)), land = A.land, p = st.pitch || 0;
    this.dead = st.dead ? Math.min(1, this.dead + dt * 1.7) : 0; const dd = this.dead, de = 1 - Math.pow(1 - dd, 3), live = 1 - de;
    // 다리: 이동 방향에 맞춰 앞뒤·옆으로 젓고, 공중에서는 접는다
    for (let i = 0; i < 2; i++) {
      const pi = ph + (i ? Math.PI : 0), hipG = Math.sin(pi) * 0.9 * mv * A.df, kneeG = 0.07 + 1.25 * mv * Math.max(0, -Math.cos(pi)) * (0.55 + 0.45 * Math.abs(A.df)) + 0.5 * mv * Math.abs(A.ds) * Math.max(0, Math.sin(pi));
      const hipA = i ? 0.3 - up * 0.15 : -0.55 - up * 0.35, kneeA = (i ? 0.45 : 0.9) * (0.6 + 0.4 * up);
      this.legs[i].rotation.x = (hipG * (1 - air) + hipA * air - land * 0.35) * live + de * (i ? 0.2 : -0.35);
      this.knees[i].rotation.x = (kneeG * (1 - air) + kneeA * air + land * 0.7) * live + de * (i ? 0.5 : 0.15) + Math.sin(Math.min(1, dd * 2.2) * Math.PI) * 0.9;
      this.legs[i].rotation.z = ((i ? 1 : -1) * 0.05 * (1 - mv) - Math.sin(pi) * 0.42 * mv * A.ds) * live + de * (i ? 0.25 : -0.2);
    }
    const bob = (Math.abs(Math.cos(ph)) - 0.55) * 0.05 * mv * (1 - air);
    this.root.position.y = (bob - land * 0.075 + Math.abs(Math.sin(this.idle * 7)) * 0.07 * A.cheer) * live + de * 0.24 - Math.sin(Math.min(1, dd * 2.2) * Math.PI) * 0.1 + (dd > 0.82 ? Math.sin((dd - 0.82) / 0.18 * Math.PI) * 0.03 : 0);
    this.root.rotation.z = (sn * 0.035 * mv - A.ds * 0.13 * mv + Math.sin(this.idle * 0.6) * 0.018 * (1 - mv)) * live + de * 0.12;
    this.root.rotation.x = -de * Math.PI / 2;
    // 상체: 달릴 때 앞으로 숙이고 다리 반대로 비튼다
    this.up.position.y = 0.6 + br * 0.006;
    this.up.rotation.y = (-sn * 0.13 * mv * Math.abs(A.df) + A.cast * 0.35) * live;
    this.up.rotation.x = (-p * 0.18 + (g ? 0.15 * mv * A.df : -0.06) + A.dash * 0.5 - A.hurt * 0.28 - this.kick * 0.04 + land * 0.18 + A.rel * 0.1) * live - de * 0.15;
    this.up.rotation.z = (A.ds * 0.08 * mv + A.zoom * 0.04) * live;
    // 팔: 조준 자세를 기본으로 장전·시전·피격·환호를 섞는다
    const wb = Math.sin(ph * 2) * 0.035 * mv;
    let rx = -1.0 - p + this.kick * 0.22 + wb - A.zoom * 0.2 + A.rel * 0.5, rz = 0.14, ex = -(Math.PI / 2 - 1.0) - this.kick * 0.1 - A.zoom * 0.25 + A.rel * 0.25;
    let lx = -1.12 - p * 0.85 + br * 0.015 + wb - A.zoom * 0.15, lz = -0.52, lex = -0.6 - A.zoom * 0.2;
    if (A.rel > 0.01) { lx += A.rel * (0.5 + Math.sin(this.idle * 13) * 0.14); lex += A.rel * -0.5; lz += A.rel * 0.12; }
    if (A.cast > 0.01) { const c = Math.sin(Math.min(1, A.cast * 1.4) * Math.PI * 0.5); lx = lx + (-1.75 - p - lx) * c; lz = lz + (0.1 - lz) * c; lex = lex + (-0.08 - lex) * c; }
    if (A.dash > 0.01) { lx += A.dash * 1.3; lex += A.dash * 0.3; rx += A.dash * 0.35; }
    if (A.cheer > 0.01) { rx += (-2.75 - rx) * A.cheer; ex += (-0.2 - ex) * A.cheer; lx += (-2.4 - lx) * A.cheer * 0.8; lz += (0.25 - lz) * A.cheer; }
    this.armR.rotation.x = rx * live + de * -0.5; this.armR.rotation.z = rz + de * -0.9; this.elR.rotation.x = ex * live;
    this.armL.rotation.x = lx * live + de * -2.5; this.armL.rotation.z = lz * live + de * 0.7; this.elL.rotation.x = lex * live + de * -0.3;
    // 머리: 몸이 흔들려도 시선은 고정, 가만히 있을 때는 살짝 둘러본다
    this.head.rotation.x = (-p * 0.55 - A.hurt * 0.25 + A.rel * 0.22 + land * 0.1) * live + de * 0.3;
    this.head.rotation.y = (sn * 0.09 * mv * Math.abs(A.df) + (st.show ? Math.sin(this.idle * 0.55) * 0.22 : Math.sin(this.idle * 0.45) * 0.05) * (1 - mv)) * live;
    this.head.rotation.z = (Math.sin(this.idle * 0.9) * 0.035 * (1 - mv) + A.zoom * 0.1 - A.ds * 0.05 * mv) * live + de * 0.25;
    if (this.flap) this.flap.rotation.x = 0.2 + Math.min(0.95, sp * 0.1) + Math.sin(ph * 0.7) * 0.07 * mv + br * 0.03 + air * Math.max(0, -up) * 0.5 + A.dash * 0.4;
    if (this.wings) { const o = 0.12 + br * 0.03 + air * (0.62 + Math.sin(this.idle * 9) * 0.15) + A.cheer * 0.4; this.wings[0].rotation.y = o; this.wings[1].rotation.y = -o; }
    if (this.ring) this.ring.rotation.z += dt * (0.8 + A.cast * 6);
  }
  dispose() { this.ol.dispose(); this.faceMat.map.dispose(); this.faceMat.dispose(); this.group.traverse((o) => { if (o.userData.fused) o.geometry.dispose(); }); }
}
