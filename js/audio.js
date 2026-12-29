// Recorded sound with distance, stereo position and looping ambience. Files and volumes live in sounds/sounds.json, so any of them can be replaced without touching code.
let ac, out, wet, man = {}, buf = {}, loops = {}, muted = false, last = {};
const base = 'sounds/';
export const init = m => { muted = m; fetch(base + 'sounds.json').then(r => r.ok ? r.json() : {}).then(j => { man = j; }).catch(() => { }); };
export const mute = m => { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : .9, ac.currentTime, .05); };
export function wake() { // browsers only allow sound after a tap
  if (!ac && !muted) try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .9; const c = ac.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 5; out.connect(c).connect(ac.destination); wet = ac.createConvolver(); const n = ac.sampleRate * 2.2 | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } wet.buffer = b; const wg = ac.createGain(); wg.gain.value = .5; wet.connect(wg).connect(out); for (const k of ['tap', 'ok', 'ping', 'no', 'alarm', 'boom1', 'far', 'wind', 'sea']) get(k); } catch { ac = null; }
  if (ac?.state === 'suspended') ac.resume();
}
const get = k => buf[k] ||= man[k] && ac ? fetch(base + man[k].f).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).catch(() => null) : undefined;
// near: 1 right in front of the camera, 0 at the edge of hearing. Distant sounds lose their highs and gain echo.
export async function play(k, { vol = 1, near = 1, pan = 0, rate = 1, gap = 0 } = {}) {
  if (!ac || muted || ac.state !== 'running' || !man[k]) return; const n = performance.now(); if (gap && n - (last[k] || 0) < gap) return; last[k] = n; const b = await get(k); if (!b) { delete buf[k]; return; } const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; s.buffer = b; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = 400 + 17000 * near ** 2; g.gain.value = man[k].v * vol * (.12 + .88 * near); s.connect(f).connect(g); let e = g; if (p) { p.pan.value = Math.max(-.85, Math.min(.85, pan)); g.connect(p); e = p; } e.connect(out); if (near < .95) { const w = ac.createGain(); w.gain.value = .8 * (1 - near); e.connect(w).connect(wet); } s.start();
}
// sets the level of a looping sound; it starts itself when first needed and stops when silent for a while
export async function loop(k, v, rate = 1) {
  if (!ac || ac.state !== 'running' || !man[k]?.loop) return; let L = loops[k]; if (!L) { if (v < .02) return; L = loops[k] = { g: ac.createGain() }; L.g.gain.value = 0; L.g.connect(out); const b = await get(k); if (!b) return; const s = L.s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = man[k].loop[0]; s.loopEnd = Math.min(b.duration, man[k].loop[1]); s.connect(L.g); s.start(0, s.loopStart); } if (!L.s) return; L.g.gain.setTargetAtTime(v * man[k].v, ac.currentTime, .5); L.s.playbackRate.setTargetAtTime(rate, ac.currentTime, .4);
}
const UI = { tap: ['tap'], ok: ['ok'], no: ['no'], ping: ['ping'], alarm: ['alarm'], win: ['win'] };
export const ui = k => { if (k === 'boom') return boom(.55, 0, 1); for (const n of UI[k] || []) play(n, { gap: 60 }); if (k === 'ping') play('radio', { gap: 900 }); };
export function boom(near, pan, size = 1) { const r = .9 + Math.random() * .25; if (near > .35) play('boom' + (1 + Math.floor(Math.random() * 3)), { near, pan, rate: r / Math.sqrt(size), vol: Math.min(1.4, .6 + size * .4), gap: 90 }); else play('far', { near: near + .3, pan, rate: r, gap: 250 }); if (size > 1.4) { play('big', { near: 1, pan, rate: .9 }); play('rumble', { near: .8, pan, gap: 2500 }); } }
const GUN = { tank: 'gun', td: 'gun', arty: 'gun', cru: 'gun', dst: 'gun', cor: 'shot', mlrs: 'rocket', aad: 'rocket', hawk: 'rocket', msl: 'rocket' };
export const gun = (k, near, pan) => { const g = GUN[k] || 'shot'; play(g === 'gun' ? 'gun' + (1 + Math.floor(Math.random() * 3)) : g === 'shot' ? 'shot' + (1 + Math.floor(Math.random() * 2)) : g, { near, pan, rate: .88 + Math.random() * .24, vol: g === 'shot' ? .6 : .8, gap: 110 }); };
