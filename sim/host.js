// Drives a local campaign. Runs in a worker when it can, on the page when it cannot.
import { buildWorld } from './geo.js'; import { Sim } from './sim.js'; import { viewFor, saveText } from './view.js'; import { SPEEDS } from './rules.js';
export class LocalHost {
  constructor(post) { this.post = post; this.acc = 0; this.last = 0; this.rate = 0; }
  async on(m) {
    if (m.t === 'init') { this.W = buildWorld(m.world); this.post({ t: 'ready' }); }
    else if (m.t === 'new') { const s = Sim.create(this.W, m.cfg); s.S.nat[m.nat].hu = { n: m.who || 'Commander' }; s.cmd(m.nat, { c: 'doctrine', k: m.doc }); this.start(s, m.nat); }
    else if (m.t === 'load') {
      const st = JSON.parse(m.text), s = new Sim(this.W, st), me = m.nat; const base = SPEEDS[st.cfg.speed].x, off = m.away ? Math.min(7 * 1440, (Date.now() - st.lastWall) / 60000 * base) : 0; let left = Math.floor(off / 5), tot = left, from = st.t;
      while (left > 0 && !s.S.over) { const e = Date.now() + 120; while (left > 0 && Date.now() < e) { s.step(); left--; } this.post({ t: 'catch', f: 1 - left / tot, min: off }); await new Promise(r => setTimeout(r, 0)); } this.start(s, me, tot > 6 ? from : 0);
    } else if (m.t === 'rate') this.rate = m.x; else if (m.t === 'cmd') { const r = this.s.cmd(this.me, m.c); this.post({ t: 'ack', id: m.id, r }); this.push(); } else if (m.t === 'save') { this.s.S.lastWall = Date.now(); this.post({ t: 'saved', id: m.id, text: saveText(this.s.S), day: this.s.day }); } else if (m.t === 'stop') { clearInterval(this.iv); this.s = null; }
  }
  start(s, me, away) { clearInterval(this.iv); this.s = s; this.me = me; this.mem = {}; this.last = Date.now(); this.acc = 0; this.pushT = 0; const v = viewFor(s, me, this.mem); if (away) v.away = away; this.post({ t: 'view', v }); this.iv = setInterval(() => this.tick(), 50); }
  push() { this.pushT = Date.now(); this.post({ t: 'view', v: viewFor(this.s, this.me, this.mem) }); }
  tick() { const n = Date.now(), dt = Math.min(1000, n - this.last); this.last = n; if (!this.rate || !this.s || this.s.S.over) return; this.acc += dt / 60000 * this.rate; let k = 0; const end = n + 40; while (this.acc >= 5) { this.s.step(); this.acc -= 5; k++; if (Date.now() > end) { this.acc = Math.min(this.acc, 5); break; } } if (k) this.dirty = 1; if (this.dirty && n - this.pushT > 330) { this.dirty = 0; this.push(); } if (this.s.S.over) this.push(); }
}
