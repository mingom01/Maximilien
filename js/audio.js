// SEFAED — 합성 효과음
let ctx = null, master = null, noiseBuf = null; export let volume = 0.6;
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
}
function tone(type, f0, f1, dur, vol, delay) {
  const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, freq, q, delay) {
  const t = ctx.currentTime + (delay || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
const S = {
  smg: (v) => { noise(0.07, 0.5 * v, 2400, 0.8); tone('square', 520, 140, 0.06, 0.12 * v); },
  shotgun: (v) => { noise(0.22, 0.8 * v, 900, 0.5); tone('sawtooth', 180, 50, 0.18, 0.25 * v); },
  blade: (v) => { noise(0.12, 0.3 * v, 5200, 3); tone('sine', 1400, 700, 0.1, 0.08 * v); },
  pistol: (v) => { noise(0.08, 0.5 * v, 1900, 1); tone('triangle', 700, 200, 0.08, 0.16 * v); },
  nailgun: (v) => { noise(0.05, 0.45 * v, 3400, 2); tone('square', 900, 300, 0.04, 0.08 * v); },
  revolver: (v) => { noise(0.16, 0.7 * v, 1300, 0.7); tone('sawtooth', 260, 70, 0.14, 0.22 * v); },
  sniper: (v) => { noise(0.35, 0.9 * v, 700, 0.4); tone('sawtooth', 320, 40, 0.3, 0.3 * v); },
  carbine: (v) => { noise(0.08, 0.55 * v, 2000, 0.9); tone('square', 420, 120, 0.07, 0.13 * v); },
  cannon: (v) => { noise(0.3, 0.8 * v, 400, 0.5); tone('sine', 150, 40, 0.3, 0.4 * v); },
  horn: (v) => { tone('triangle', 660, 990, 0.1, 0.2 * v); tone('sine', 1320, 880, 0.12, 0.1 * v); },
  turret: (v) => { noise(0.04, 0.3 * v, 3000, 2); },
  hit: () => { tone('square', 1500, 1100, 0.05, 0.14); },
  head: () => { tone('square', 2100, 1500, 0.08, 0.18); tone('sine', 3000, 2400, 0.1, 0.1, 0.03); },
  hurt: () => { tone('sawtooth', 200, 90, 0.14, 0.2); },
  kill: () => { tone('triangle', 660, 660, 0.09, 0.2); tone('triangle', 990, 990, 0.16, 0.2, 0.09); },
  skill: () => { tone('sine', 400, 1200, 0.2, 0.2); noise(0.2, 0.2, 3000, 1); },
  ult: () => { tone('sawtooth', 200, 800, 0.5, 0.2); tone('sine', 400, 1600, 0.6, 0.2); noise(0.5, 0.25, 1500, 0.5); },
  boom: (v) => { noise(0.5, 0.9 * (v || 1), 300, 0.4); tone('sine', 120, 30, 0.45, 0.5 * (v || 1)); },
  bell: () => { for (const f of [220, 330, 554]) tone('sine', f, f * 0.98, 1.4, 0.25); noise(0.4, 0.5, 500, 0.5); },
  heal: () => { tone('sine', 520, 780, 0.15, 0.18); tone('sine', 780, 1040, 0.2, 0.15, 0.1); },
  pad: () => { tone('sine', 260, 900, 0.25, 0.22); },
  reload: () => { noise(0.05, 0.3, 2000, 3); noise(0.05, 0.3, 1400, 3, 0.25); },
  tp: () => { tone('sine', 1200, 200, 0.25, 0.2); noise(0.2, 0.2, 4000, 2); },
  count: () => { tone('square', 660, 660, 0.09, 0.12); },
  go: () => { tone('square', 990, 990, 0.3, 0.16); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.2, i * 0.12)); },
  lose: () => { [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.97, 0.3, 0.2, i * 0.16)); },
  click: () => { tone('square', 800, 600, 0.04, 0.08); },
};
export function play(name, vol) { if (!ctx || !S[name]) return; try { S[name](vol == null ? 1 : vol); } catch (e) { /* */ } }
