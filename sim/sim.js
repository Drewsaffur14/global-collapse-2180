// Headless, deterministic campaign simulation. Runs unchanged in a browser worker and on the Node server.
import { RES, BLD, UNITS, CIV, CLS, TERR_MOD, TERR_SPD, DOCTRINES, LENGTHS, DIFF, SPEEDS, COAL_MAX, COAL_VP, BASE_PRICE, MK, mkMul, mkHp } from './rules.js';
import { vdist, slerp, vec, unvec } from './geo.js';
import { aiThink, aiAnswer, aiChat, aiInit } from './ai.js';

export const STEP = 5, HOUR = 60, DAY = 1440;
const NR = RES.length;
const pk = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export class Sim {
  constructor(world, state) { this.W = world; if (state) this.load(state); }

  // ---------------------------------------------------------------- setup
  static create(world, cfg) {
    const s = new Sim(world), W = world, L = LENGTHS[cfg.length || 'normal'];
    const S = s.S = {
      v: 1, id: cfg.id || Math.random().toString(36).slice(2, 10), name: cfg.name || 'Campaign', t: 0, rng: (cfg.seed ?? Math.floor(Math.random() * 1e9)) >>> 0 || 1,
      cfg: { speed: cfg.speed || 'fast', length: cfg.length || 'normal', diff: cfg.diff || 'normal', vp: L.vp, days: L.day },
      nat: {}, prov: [], arm: {}, bat: {}, dip: {}, coal: {}, offers: [], props: [], news: [], msgs: [], sats: [], fly: [], nid: 1, over: null, lastWall: Date.now(),
    };
    S.prov = W.P.map(p => ({ o: p.home, m: p.city ? 80 : 75, b: {}, q: [], mq: [], a: 0 }));
    for (const c in W.C) {
      const cs = W.byC[c]?.filter(i => W.P[i].city) || [];
      S.nat[c] = { c, hu: null, doc: null, res: [], tech: {}, civ: {}, rq: [], cap: cs.find(i => W.P[i].cap) ?? cs[0] ?? W.byC[c][0], coal: null, vp: 0, cas: 0, op: 0, alive: 1, short: 0, st: { k: 0, l: 0, cap: 0 }, ai: null, nx: 0 };
    }
    S.nat.REB = { c: 'REB', hu: null, doc: 'swarm', res: Array(NR).fill(0), tech: { reb: 1 }, civ: {}, rq: [], cap: -1, coal: null, vp: 0, cas: 0, op: 0, alive: 1, short: 0, st: { k: 0, l: 0, cap: 0 }, ai: null, nx: 1e12 };
    s.index();
    const docs = Object.keys(DOCTRINES);
    for (const c in W.C) {
      const n = S.nat[c], cs = W.byC[c].filter(i => W.P[i].city).sort((a, b) => W.P[a].rank - W.P[b].rank), k = cs.length;
      n.doc = docs[Math.floor(s.r() * 3)];
      n.res = [3000 + 1500 * k, 1600 + 700 * k, 1600 + 700 * k, 1200 + 500 * k, 900 + 350 * k, 700 + 280 * k, 500 + 200 * k];
      n.tech = { exo: 1, cor: 1, mech: 1, scout: 1 };
      cs.forEach((i, q) => {
        const b = S.prov[i].b; b.muster = 1; if (q < 1 + k / 3) b.foundry = 1; if (q === 0 && k > 2) b.aero = 1; if (q === 0) { b.fab = 1; b.shelter = 1; }
        if (W.P[i].coast && !n._y) { b.yard = 1; n._y = 1; }
        s.spawn(c, i, q === 0 ? ['exo', 'exo', 'mech'] : q % 3 === 1 ? ['exo', 'mech'] : ['exo', 'exo'], q === 0 ? 'Capital Guard' : null);
      });
      const y = cs.find(i => W.P[i].coast); if (y !== undefined && k > 3) s.spawn(c, y, ['cor', 'cor'], null);
      if (k > 5) s.spawn(c, cs[0], ['scout'], null);
      delete n._y; aiInit(s, n);
    }
    s.recalc(); s.dayVP();
    s.news('world', null, 'The Global Sovereignty Council is gone', 'The Council archive was sealed at midnight. No treaty body now stands between the world\'s armies, and no government has claimed the Blackout of 2175.');
    return s;
  }
  load(st) { this.S = st; this.index(); this.recalc(); }
  index() {
    const { NN } = this.W, S = this.S; this.at = new Map(); this.na = {}; this.np = {}; this.visC = {}; this.pv = new Float64Array(this.W.NP).fill(1); this.pver = 1; this.dirty = 1;
    for (const c in S.nat) { this.na[c] = new Set(); this.np[c] = new Set(); }
    S.prov.forEach((p, i) => this.np[p.o].add(i));
    for (const id in S.arm) { const a = S.arm[id]; this.na[a.o].add(a.id); this.place(a); }
    this.g = new Float32Array(NN); this.gs = new Int32Array(NN); this.par = new Int32Array(NN); this.stamp = 1;
  }
    r() { let t = this.S.rng = (this.S.rng + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  id() { return this.S.nid++; }
  get day() { return Math.floor(this.S.t / DAY) + 1; }
  touch(i) { this.pv[i] = ++this.pver; }

  // ---------------------------------------------------------------- diplomacy lookups
  dip(a, b) { return this.S.dip[pk(a, b)] ||= { war: 0, rel: 0, row: {}, intel: {}, since: 0, truce: 0 }; }
  dipq(a, b) { return this.S.dip[pk(a, b)]; }
  war(a, b) { if (a === b) return false; if (a === 'REB' || b === 'REB') return true; return !!this.S.dip[pk(a, b)]?.war; }
  ally(a, b) { return a === b || !!(this.S.nat[a].coal && this.S.nat[a].coal === this.S.nat[b].coal); }
  row(owner, who) { return this.ally(owner, who) || !!this.dipq(owner, who)?.row[owner]; }
  intel(from, to) { return this.ally(from, to) || !!this.dipq(from, to)?.intel[from]; }
  wars(c) { const o = []; for (const k in this.S.dip) if (this.S.dip[k].war) { const [a, b] = k.split('|'); if (a === c) o.push(b); else if (b === c) o.push(a); } return o; }
  rel(a, b, d) { if (a === b || a === 'REB' || b === 'REB') return; const q = this.dip(a, b); q.rel = clamp(q.rel + d, -100, 100); }
  declare(a, b, chained) {
    if (a === b || this.war(a, b) || this.ally(a, b) || !this.S.nat[b].alive) return false;
    const q = this.dip(a, b); q.war = 1; q.since = this.S.t; q.row = {}; q.intel = {}; q.truce = 0; q.rel = Math.min(q.rel - 40, -50); q.agg = a;
    const A = this.S.nat[a], n = this.W.C;
    if (!chained) for (const c in n) if (c !== a && c !== b && this.S.nat[c].alive) { const x = this.dipq(b, c); if (x && x.rel > 15) this.rel(a, c, -12); else if (this.r() < .3) this.rel(a, c, -3); }
    this.news('war', [a, b], `${n[a].name} declares war on ${n[b].name}`, chained ? `${n[a].name} honors its coalition and enters the war.` : `Ambassadors were expelled within the hour. Formations on both sides are moving.`);
    this.S.props = this.S.props.filter(p => !((p.f === a && p.to === b) || (p.f === b && p.to === a)));
    // coalition partners of the attacked nation are called in
    const co = this.S.nat[b].coal && this.S.coal[this.S.nat[b].coal];
    if (co && !chained) for (const m of co.m) if (m !== b && !this.S.nat[m].hu && !this.war(a, m) && this.S.nat[a].coal !== co.id && this.r() < .75) this.declare(m, a, true);
    return true;
  }
  peace(a, b, why) {
    const q = this.dip(a, b); if (!q.war) return; q.war = 0; q.since = this.S.t; q.truce = this.S.t + 2 * DAY; q.rel = Math.max(q.rel + 25, -25);
    for (const id in this.S.bat) { const x = this.S.bat[id], A = this.S.arm[x.a], B = this.S.arm[x.d]; if (A && B && !this.war(A.o, B.o)) this.endBattle(x); }
    for (const c of [a, b]) for (const id of this.na[c]) { const u = this.S.arm[id]; if (u.n < this.W.NP && !this.canEnter(c, u.n) && !u.air) this.evict(u); }
    this.news('peace', [a, b], `${this.W.C[a].name} and ${this.W.C[b].name} end hostilities`, why || 'Terms were signed over an encrypted channel. Both sides keep the ground they hold.');
  }
  evict(u) { // send home formations left on ground they may no longer enter
    let best = -1, bd = 1e9; for (const i of this.np[u.o]) { const d = vdist(this.W.V[i], this.W.V[u.n]); if (d < bd) { bd = d; best = i; } }
    if (best >= 0) { this.unplace(u); u.n = best; u.to = -1; u.d = 0; u.path = null; this.place(u); }
  }

  // ---------------------------------------------------------------- armies
  spawn(o, node, kinds, name) {
    const n = this.S.nat[o], id = this.id(), dom = UNITS[kinds[0]].dom;
    const a = { id, o, nm: name || null, dom, n: node, to: -1, d: 0, path: null, u: kinds.map(k => ({ k, m: n.tech[k] || 1, h: this.maxHp(o, k, n.tech[k] || 1) })), nf: 0, k: 0 };
    if (dom === 'air' || dom === 'msl') a.air = { s: 'base', rdy: this.S.t };
    this.S.arm[id] = a; this.na[o].add(id); this.place(a); return a;
  }
  nameOf(a) { if (a.nm) return a.nm; const w = { land: 'Battlegroup', sea: 'Task Force', air: 'Wing', msl: 'Battery' }[a.dom]; return `${w} ${a.id}`; }
  place(a) { const k = a.n; let s = this.at.get(k); if (!s) this.at.set(k, s = new Set()); s.add(a.id); if (a.to >= 0) { let q = this.at.get(a.to); if (!q) this.at.set(a.to, q = new Set()); q.add(a.id); } a._v = null; }
  unplace(a) { this.at.get(a.n)?.delete(a.id); if (a.to >= 0) this.at.get(a.to)?.delete(a.id); a._v = null; }
  remove(a) { this.unplace(a); this.na[a.o].delete(a.id); delete this.S.arm[a.id]; for (const id in this.S.bat) { const b = this.S.bat[id]; if (b.a === a.id || b.d === a.id) this.endBattle(b); } if (a.dom === 'sea') for (const q of [...this.na[a.o]]) { const x = this.S.arm[q]; if (x?.air && x.cv === a.id) this.remove(x); } }
  maxHp(o, k, m) { const u = UNITS[k]; return Math.round(u.hp * mkHp(m) * (this.S.nat[o].doc === 'bastion' && u.cls === 1 && u.ech !== 3 || this.S.nat[o].doc === 'bastion' && k === 'arty' ? 1.15 : 1) * 10) / 10; }
  pos(a) {
    if (a.air) return this.airPos(a);
    const V = this.W.V; if (a.to < 0 || a.d <= 0) return V[a.n]; return a._v ||= slerp(V[a.n], V[a.to], Math.min(1, a.d / a.L));
  }
  airPos(a) {
    const q = a.air, V = this.W.V, home = () => a.cv && this.S.arm[a.cv] ? this.pos(this.S.arm[a.cv]) : V[a.n];
    if (q.s === 'base') return home(); if (q.s === 'pat') return q.p;
    return slerp(q.f, q.p, clamp((this.S.t - q.t0) / Math.max(1, q.t1 - q.t0), 0, 1));
  }
  speed(a) { let s = 1e9; const n = this.S.nat[a.o]; for (const u of a.u) { let v = UNITS[u.k].spd; if (n.doc === 'swarm' && (UNITS[u.k].cls === 0 || UNITS[u.k].drone)) v *= 1.1; if (v < s) s = v; } return s * (a.dom === 'land' ? 1 + .06 * (n.civ.logi || 0) : 1); }
  legMin(a, from, e, sp) { // minutes to cross edge e=[to,dist,kind] leaving from
    const [to, d, k] = e, W = this.W;
    if (a.dom === 'sea') return d / sp * 60;
    if (k === 1) return d / 62 * 60;
    if (k === 2) { const p = from < W.NP ? from : to, b = this.S.prov[p].b, mar = a.u.every(u => UNITS[u.k].sea); return d / 62 * 60 + (mar || b.dock || b.yard ? 60 : 210); }
    const p = W.P[to], t = a.u.some(u => UNITS[u.k].cls === 1) ? 'arm' : 'inf'; let m = TERR_SPD[t][p.terr] || 1;
    const pr = this.S.prov[to]; if (pr.b.maglev && (pr.o === a.o || this.row(pr.o, a.o))) m *= 1 + .25 * pr.b.maglev;
    return d / (sp * m) * 60;
  }
  canEnter(o, i) { const w = this.S.prov[i].o; return w === o || this.war(o, w) || this.row(w, o); }
  // Dijkstra with a straight-line bound. Returns node list after "from", or null.
  path(a, from, goal, opt = {}) {
    const W = this.W, { adj, NP, V } = W, st = ++this.stamp, g = this.g, gs = this.gs, par = this.par, sp = this.speed(a), sea = a.dom === 'sea', gv = V[goal], vm = Math.max(sp * 1.1 * 1.5, 62) / 60;
    const H = [[0, from]]; g[from] = 0; gs[from] = st; par[from] = -1; const done = new Set(); let it = 0;
    const push = x => { let i = H.length; H.push(x); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= x[0]) break; H[i] = H[p]; i = p; } H[i] = x; };
    const pop = () => { const r = H[0], x = H.pop(); if (H.length) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= x[0]) break; H[i] = H[c]; i = c; } H[i] = x; } return r; };
    while (H.length) {
      const [, u] = pop(); if (done.has(u)) continue; done.add(u); if (u === goal) break; if (++it > (opt.max || 9000)) return null;
      if (sea && u < NP && u !== from) continue; // harbours are ends, not corridors
      for (const e of adj[u]) {
        const v = e[0]; if (done.has(v)) continue;
        if (sea ? e[2] === 0 : (opt.land && e[2] !== 0)) continue;
        let pen = 0;
        if (v < NP) {
          if (sea) { if (v !== goal || !(this.S.prov[v].o === a.o || this.row(this.S.prov[v].o, a.o))) continue; }
          else if (!this.canEnter(a.o, v)) { if (!opt.force || (opt.only && !opt.only.includes(this.S.prov[v].o))) continue; pen = 600; }
          else if (opt.avoid && v !== goal && this.S.prov[v].o !== a.o && this.war(a.o, this.S.prov[v].o)) pen = 240;
        }
        const c = g[u] + this.legMin(a, u, e, sp) + pen;
        if (gs[v] !== st || c < g[v]) { g[v] = c; gs[v] = st; par[v] = u; push([c + vdist(V[v], gv) / vm, v]); }
      }
    }
    if (gs[goal] !== st || !done.has(goal)) return null;
    const o = []; for (let v = goal; v !== from && v >= 0; v = par[v]) o.push(v); return o.reverse();
  }
  edge(a, b) { return this.W.adj[a].find(e => e[0] === b); }
  // eta in minutes along remaining path
  eta(a) { if (a.air) return a.air.s === 'base' || a.air.s === 'pat' ? 0 : a.air.t1 - this.S.t; if (a.to < 0) return 0; const sp = this.speed(a); let t = this.legMin(a, a.n, this.edge(a.n, a.to), sp) * (1 - a.d / a.L), u = a.to; for (const v of a.path || []) { t += this.legMin(a, u, this.edge(u, v), sp); u = v; } return t; }
  route(a, goal, opt) { // picks the better end when ordered mid-leg
    if (a.to < 0) return goal === a.n ? { nodes: [], flip: 0 } : (p => p && { nodes: p, flip: 0 })(this.path(a, a.n, goal, opt));
    const sp = this.speed(a), t = this.legMin(a, a.n, this.edge(a.n, a.to), sp), f = a.d / a.L;
    const cost = (s, p) => { let c = 0, u = s; for (const v of p) { c += this.legMin(a, u, this.edge(u, v), sp); u = v; } return c; };
    const p1 = goal === a.to ? [] : this.path(a, a.to, goal, opt), p0 = goal === a.n ? [] : this.path(a, a.n, goal, opt);
    const c1 = p1 ? cost(a.to, p1) + t * (1 - f) : 1e9, c0 = p0 ? cost(a.n, p0) + t * f : 1e9;
    if (!p1 && !p0) return null; return c1 <= c0 ? { nodes: p1, flip: 0, mid: 1 } : { nodes: p0, flip: 1, mid: 1 };
  }
  setRoute(a, r) {
    if (r.mid) { if (r.flip) { const x = a.n; a.n = a.to; a.to = x; a.d = a.L - a.d; } a.path = r.nodes; a.hold = 0; a._v = null; return; }
    if (!r.nodes.length) { a.path = null; return; } this.unplace(a); a.path = r.nodes.slice(1); a.to = r.nodes[0]; a.L = this.edge(a.n, a.to)[1]; a.d = 0; a.hold = 0; this.place(a);
  }

  // ---------------------------------------------------------------- commands. Every player and AI action goes through here.
  cmd(o, c) {
    try { if (this.S.over && c.c !== 'msg') return { err: 'The campaign has ended.' }; const n = this.S.nat[o]; if (!n || !n.alive) return { err: 'Your nation no longer exists.' }; const f = this['c_' + c.c]; return f ? (f.call(this, o, c) || { ok: 1 }) : { err: 'Unknown order.' }; }
    catch (e) { if (globalThis.GC_DEBUG) throw e; return { err: 'Order failed: ' + e.message }; }
  }
  mine(o, id) { const a = this.S.arm[id]; if (!a || a.o !== o) throw new Error('that formation is gone'); return a; }
  c_move(o, { id, to, node, force, q }) {
    const a = this.mine(o, id); if (a.air) return this.c_fly(o, { id, m: 'ferry', to });
    let goal = to !== undefined ? to : node; if (a.dom === 'sea' && goal < this.W.NP && !(this.S.prov[goal].o === o || this.row(this.S.prov[goal].o, o))) { const e = this.W.adj[goal].filter(e => e[2] === 2).sort((x, y) => x[1] - y[1])[0]; if (!e) return { err: 'That province has no coast.' }; goal = e[0]; }
    if (a.dom === 'sea' && goal < this.W.NP && !this.W.P[goal].coast) return { err: 'Ships cannot reach that province.' };
    if (a.dom === 'land' && goal >= this.W.NP && !this.W.adj[goal]) return { err: 'No route.' };
    if (goal === a.n && a.to < 0) return { ok: 1 };
    let r = this.route(a, goal, { avoid: 1 });
    if (!r) {
      const opt = { force: 1 }; r = this.route(a, goal, opt); if (!r) return { err: a.dom === 'sea' ? 'No sea route.' : 'No route for this formation.' };
      const need = [...new Set(r.nodes.concat(a.to >= 0 ? [] : []).filter(v => v < this.W.NP && !this.canEnter(o, v)).map(v => this.S.prov[v].o))];
      if (!force) return { need, err: 'The route crosses closed borders.' };
      for (const x of need) { const t = this.dip(o, x).truce; if (t > this.S.t) return { err: `A truce with ${this.W.C[x].name} holds for ${Math.ceil((t - this.S.t) / 60)} more hours.` }; }
      for (const x of need) this.declare(o, x);
    }
    this.breakOff(a); this.setRoute(a, r); a.tgt = 0; a.orp = 0; return { ok: 1, eta: this.eta(a) };
  }
  // preview without committing
  c_plan(o, { id, to }) { const a = this.mine(o, id); if (a.air) return { eta: 0 }; let goal = to; if (a.dom === 'sea' && goal < this.W.NP && !(this.S.prov[goal].o === o || this.row(this.S.prov[goal].o, o))) { const e = this.W.adj[goal].filter(e => e[2] === 2).sort((x, y) => x[1] - y[1])[0]; if (!e) return { err: 'no coast' }; goal = e[0]; } let r = this.route(a, goal, { avoid: 1 }), need = []; if (!r) { r = this.route(a, goal, { force: 1 }); if (!r) return { err: 'No route' }; need = [...new Set(r.nodes.filter(v => v < this.W.NP && !this.canEnter(o, v)).map(v => this.S.prov[v].o))]; } const sp = this.speed(a); let u = a.to >= 0 ? (r.flip ? a.n : a.to) : a.n, t = 0; for (const v of r.nodes) { t += this.legMin(a, u, this.edge(u, v), sp); u = v; } return { ok: 1, eta: t, need, path: r.nodes }; }
  c_attack(o, { id, tid, force }) {
    const a = this.mine(o, id), b = this.S.arm[tid]; if (!b) return { err: 'Target lost.' };
    if (!this.war(o, b.o)) { if (this.ally(o, b.o)) return { err: 'That formation belongs to your coalition.' }; if (!force) return { need: [b.o], err: 'You are at peace.' }; const t = this.dip(o, b.o).truce; if (t > this.S.t) return { err: 'A truce is still in force.' }; this.declare(o, b.o); }
    if (a.air) return this.c_fly(o, { id, m: 'strike', tid });
    if (this.rangeOf(a) && vdist(this.pos(a), this.pos(b)) <= this.rangeOf(a)) { a.tgt = tid; this.breakOff(a); this.halt(a); return { ok: 1, msg: 'Firing.' }; }
    const goal = b.to >= 0 && b.d > b.L / 2 ? b.to : b.n; if (a.dom === 'land' && goal >= this.W.NP) return { err: 'Ground units cannot attack ships at sea.' };
    const r = this.c_move(o, { id, to: goal, force }); if (r.ok) a.tgt = tid; return r;
  }
  halt(a) { if (a.to >= 0) a.hold = 1; else a.path = null; }
  c_stop(o, { id }) { const a = this.mine(o, id); if (a.air) { if (a.air.s === 'pat' || a.air.s === 'out') this.flyHome(a); return; } a.tgt = 0; this.halt(a); }
  c_name(o, { id, nm }) { this.mine(o, id).nm = String(nm || '').replace(/[<>&"]/g, '').slice(0, 28) || null; }
  same(a, b) { return a.dom === b.dom && a.n === b.n && (a.cv || 0) === (b.cv || 0) && (a.air ? a.air.s === 'base' && b.air.s === 'base' : a.to < 0 && b.to < 0) && a.id !== b.id; }
  c_merge(o, { id, ids }) { const a = this.mine(o, id); let k = 0; for (const x of ids || [...this.na[o]]) { const b = this.S.arm[x]; if (!b || b.o !== o || !this.same(a, b)) continue; if (!ids && a.dom === 'msl') continue; a.u.push(...b.u); if (a.air) a.air.rdy = Math.max(a.air.rdy, b.air.rdy); if (!a.nm) a.nm = b.nm; b.u = []; for (const q in this.S.bat) { const t = this.S.bat[q]; if (t.d === b.id) t.d = a.id; else if (t.a === b.id) this.endBattle(t); } this.remove(b); k++; } if (!k) return { err: 'No friendly formation of the same kind is parked here.' }; }
  c_split(o, { id, pick }) { // pick: {unitKey: count}
    const a = this.mine(o, id); if (a.air && a.air.s !== 'base') return { err: 'Land first.' }; if (a.to >= 0) return { err: 'Stop at a province center first.' };
    const take = [], keep = [], p = { ...pick }; for (const u of a.u) if (p[u.k] > 0) { p[u.k]--; take.push(u); } else keep.push(u); if (!take.length || !keep.length) return { err: 'Leave at least one unit in each formation.' };
    const b = this.spawn(o, a.n, [take[0].k]); b.u = take; b.cv = a.cv; if (b.air) b.air.rdy = a.air.rdy; a.u = keep; return { ok: 1, id: b.id };
  }
  c_disband(o, { id }) { const a = this.mine(o, id); for (const u of a.u) this.S.nat[o].res[3] += UNITS[u.k].c[3] * .5; this.remove(a); }
  c_airlift(o, { id, to }) {
    const a = this.mine(o, id), W = this.W, ok = i => (this.S.prov[i].b.aero || this.S.prov[i].b.strip) && (this.S.prov[i].o === o || this.row(this.S.prov[i].o, o));
    if (a.dom !== 'land' || a.u.some(u => UNITS[u.k].cls !== 0 && !['scout', 'ugv', 'radar'].includes(u.k))) return { err: 'Only infantry, scouts, UGVs and sensor trucks can be airlifted.' };
    if (a.to >= 0 || a.n >= W.NP || !ok(a.n) || to >= W.NP || !ok(to)) return { err: 'Airlifts need an aerodrome or airstrip at both ends.' };
    const d = vdist(W.V[a.n], W.V[to]); if (d > 3500) return { err: 'Too far for one airlift (3,500 km).' }; this.breakOff(a);
    this.S.fly.push({ k: 'lift', a: a.id, n: a.n, to, t0: this.S.t + 45, t1: this.S.t + 45 + d / 850 * 60 }); this.unplace(a); this.at.get(a.n)?.delete(a.id); a.lift = { f: W.V[a.n], p: W.V[to], t0: this.S.t + 45, t1: this.S.t + 45 + d / 850 * 60 }; return { ok: 1, eta: 45 + d / 850 * 60 };
  }
  // air missions: strike (army or province), patrol (point), ferry (base)
  airRange(a) { return Math.min(...a.u.map(u => UNITS[u.k].rng || 1e9)); }
  isBase(o, i, rot) { const p = this.S.prov[i]; return (p.b.aero || p.b.strip) && (p.o === o || this.row(p.o, o)); }
  c_fly(o, { id, m, tid, to, lon, lat, force, cv }) {
    const a = this.mine(o, id), q = a.air, W = this.W, S = this.S; if (!q) return { err: 'Not an aircraft.' };
    if (q.s !== 'base' && !(q.s === 'pat' && m !== 'ferry')) return { err: 'That wing is already in the air.' }; if (q.rdy > S.t && q.s === 'base') return { err: `Refuelling for ${Math.ceil(q.rdy - S.t)} more minutes.` };
    let p, tp = to; if (tid) { const b = S.arm[tid]; if (!b) return { err: 'Target lost.' }; p = this.pos(b).slice(); if (m === 'strike' && !this.war(o, b.o)) { if (!force) return { need: [b.o], err: 'You are at peace.' }; this.declare(o, b.o); } }
    else if (to !== undefined) p = W.V[to]; else p = vec(lon, lat);
    const home = this.pos(a), hd = vdist(q.s === 'pat' ? (a.cv && S.arm[a.cv] ? this.pos(S.arm[a.cv]) : W.V[a.n]) : home, p), rg = this.airRange(a);
    if (a.dom === 'msl') return this.launch(a, p, { tid, to, force, d: hd });
    if (m === 'ferry') {
      const c = cv && S.arm[cv]; if (c) { if (c.o !== o || !c.u.some(u => UNITS[u.k].base)) return { err: 'Not a carrier.' }; if (a.u.some(u => u.k === 'bmb')) return { err: 'Bombers are too large for a carrier.' }; const load = [...this.na[o]].reduce((s, x) => s + (S.arm[x].cv === c.id ? S.arm[x].u.length : 0), 0); if (load + a.u.length > 8 * c.u.filter(u => UNITS[u.k].base).length) return { err: 'The carrier deck is full (8 per carrier).' }; p = this.pos(c); }
      else if (to === undefined || to >= W.NP || !this.isBase(o, to)) return { err: 'Aircraft need an aerodrome or airstrip there.' };
      const d = vdist(home, p); if (d > rg * 2) return { err: `Out of ferry range (${Math.round(rg * 2)} km).` };
      Object.assign(q, { s: 'ferry', f: home, p, t0: S.t, t1: S.t + d / this.speed(a) * 60, to: c ? -1 : to, cv: c ? c.id : 0 }); return { ok: 1, eta: q.t1 - S.t };
    }
    if (hd > rg) return { err: `Out of range: ${Math.round(hd)} km, reach is ${rg} km.` };
    if (m === 'strike' && !tid) { const w = S.prov[to].o; if (!this.war(o, w)) { if (w === o || this.ally(o, w)) return { err: 'That is friendly ground.' }; if (!force) return { need: [w], err: 'You are at peace.' }; this.declare(o, w); } }
    if (q.s === 'pat') { q.f = q.p; } else q.f = home;
    Object.assign(q, { s: 'out', m, p, tid: tid || 0, tp: tid ? -1 : (tp ?? -1), t0: S.t, t1: S.t + vdist(q.f, p) / this.speed(a) * 60 }); return { ok: 1, eta: q.t1 - S.t };
  }
  flyHome(a) { const q = a.air, S = this.S, f = this.airPos(a); let h = a.cv && S.arm[a.cv] ? this.pos(S.arm[a.cv]) : this.W.V[a.n]; Object.assign(q, { f, p: h, s: 'back', t0: S.t, t1: S.t + vdist(f, h) / this.speed(a) * 60 }); }
  launch(a, p, { tid, to, force, d }) {
    const S = this.S, u = a.u[0], U = UNITS[u.k], o = a.o; if (d > U.rng) return { err: `Out of range: ${Math.round(d)} km of ${U.rng} km.` };
    if (u.k === 'sat') { const ll = unvec(p); S.sats.push({ o, lon: ll[0], lat: ll[1], r: 500 + 200 * u.m, until: S.t + 3 * DAY }); a.u.shift(); if (!a.u.length) this.remove(a); return { ok: 1, msg: 'Satellite on station for three days.' }; }
    const w = tid ? S.arm[tid]?.o : S.prov[to]?.o; if (!w) return { err: 'Pick a formation or province as the target.' };
    if (!this.war(o, w)) { if (this.ally(o, w)) return { err: 'That is friendly.' }; if (!force) return { need: [w], err: 'You are at peace.' }; this.declare(o, w); }
    S.fly.push({ k: 'msl', o, u: u.k, m: u.m, f: this.W.V[a.n], p, tid: tid || 0, to: tid ? -1 : to, t0: S.t, t1: S.t + Math.max(4, d / U.spd * 60), v: w, id: this.id() }); a.u.shift(); if (!a.u.length) this.remove(a); return { ok: 1, eta: d / U.spd * 60 };
  }
  // ---- economy commands
  can(n, c, f = 1) { for (let i = 0; i < NR; i++) if (c[i] * f > n.res[i] + .01) return false; return true; }
  pay(n, c, f = 1) { for (let i = 0; i < NR; i++) n.res[i] -= c[i] * f; }
  lack(n, c) { return 'Not enough ' + c.map((v, i) => v > n.res[i] ? RES[i].n.toLowerCase() : 0).filter(Boolean).join(', ') + '.'; }
  bcost(k, lv) { return BLD[k].c.map(v => Math.round(v * (1 + .55 * (lv - 1)))); }
  bhours(i, k, lv) { const m = this.S.prov[i].m; return BLD[k].h * (1 + .4 * (lv - 1)) * (m < 70 ? 1 + (70 - m) / 100 : 1); }
  canBuild(o, i, k) {
    const p = this.S.prov[i], w = this.W.P[i], B = BLD[k]; if (p.o !== o) return 'Not your province.'; if (!B) return 'Unknown building.';
    if ((B.s === 'city') !== !!w.city) return B.s === 'city' ? 'Cities only.' : 'Not in cities.'; if (B.coast && !w.coast) return 'Needs a coast.'; if (B.dep && !w.dep) return 'Needs a resource deposit.';
    if (B.day && this.day < B.day) return `Available from day ${B.day}.`; const lv = (p.b[k] || 0) + p.q.filter(x => x.k === k).length + 1; if (lv > B.max) return 'Fully upgraded.'; if (p.q.length >= 4) return 'Queue is full.'; return null;
  }
  c_build(o, { i, k }) { const e = this.canBuild(o, i, k); if (e) return { err: e }; const n = this.S.nat[o], p = this.S.prov[i], lv = (p.b[k] || 0) + p.q.filter(x => x.k === k).length + 1, c = this.bcost(k, lv); if (!this.can(n, c)) return { err: this.lack(n, c) }; this.pay(n, c); p.q.push({ k, c, dur: this.bhours(i, k, lv) * 60, end: 0 }); if (p.q.length === 1) p.q[0].end = this.S.t + p.q[0].dur; this.touch(i); }
  c_info(o, { i }) { const p = this.S.prov[i]; if (!p || !this.intel(p.o, o)) return { err: 'No data.' }; const r = this.target(i); return { ok: 1, i, out: this.out(i), r, v: Math.round(clamp(r.reduce((s, x) => s + x[1], 0), 0, 100)) }; }
  c_annex(o, { i }) { const p = this.S.prov[i], n = this.S.nat[o]; if (p.o !== o || !this.W.P[i].city || this.W.P[i].home === o || p.a) return { err: 'Only occupied cities can be annexed.' }; if (p.m < 35) return { err: 'Morale must reach 35 first.' }; if (p.q.length) return { err: 'Finish construction there first.' }; const c = [4500, 1500, 0, 2500, 0, 300, 0]; if (!this.can(n, c)) return { err: this.lack(n, c) }; this.pay(n, c); p.q.push({ k: 'annex', c, dur: 24 * 60, end: this.S.t + 24 * 60 }); this.touch(i); }
  c_unbuild(o, { i, x }) { const p = this.S.prov[i]; if (p.o !== o || !p.q[x]) return { err: 'Nothing to cancel.' }; const j = p.q.splice(x, 1)[0], f = j.end ? clamp((j.end - this.S.t) / j.dur, 0, 1) : 1; this.pay(this.S.nat[o], j.c, -f); if (x === 0 && p.q[0]) p.q[0].end = this.S.t + p.q[0].dur; this.touch(i); }
  ucost(o, k) { const U = UNITS[k], f = this.S.nat[o].doc === 'swarm' && (U.cls === 0 || U.drone) ? .8 : 1; return U.c.map(v => Math.round(v * f)); }
  uhours(o, i, k) { const U = UNITS[k], p = this.S.prov[i]; return U.h * (1 - .08 * (p.b.recruit || 0)) * (this.S.nat[o].doc === 'bastion' && U.cls === 1 ? .85 : 1) * (p.m < 70 ? 1 + (70 - p.m) / 80 : 1) * (p.a ? 1.25 : 1); }
  canMob(o, i, k) { const p = this.S.prov[i], w = this.W.P[i], U = UNITS[k], n = this.S.nat[o]; if (p.o !== o || !w.city) return 'Units mobilize in your cities.'; if (w.home !== o && !p.a) return 'Occupied cities must be annexed before they can mobilize.'; if (!n.tech[k]) return 'Research it first.'; for (const b in U.req) if ((p.b[b] || 0) < U.req[b]) return `Needs ${BLD[b].n} level ${U.req[b]}.`; if (p.mq.length >= 5) return 'Queue is full.'; return null; }
  c_mob(o, { i, k }) { const e = this.canMob(o, i, k); if (e) return { err: e }; const n = this.S.nat[o], c = this.ucost(o, k), p = this.S.prov[i]; if (!this.can(n, c)) return { err: this.lack(n, c) }; this.pay(n, c); p.mq.push({ k, c, dur: this.uhours(o, i, k) * 60, end: 0 }); if (p.mq.length === 1) p.mq[0].end = this.S.t + p.mq[0].dur; this.touch(i); }
  c_unmob(o, { i, x }) { const p = this.S.prov[i]; if (p.o !== o || !p.mq[x]) return { err: 'Nothing to cancel.' }; const j = p.mq.splice(x, 1)[0], f = j.end ? clamp((j.end - this.S.t) / j.dur, 0, 1) : 1; this.pay(this.S.nat[o], j.c, -f); if (x === 0 && p.mq[0]) p.mq[0].end = this.S.t + p.mq[0].dur; this.touch(i); }
  labs(o) { let s = 0; for (const i of this.np[o]) s += this.S.prov[i].b.lab || 0; return Math.min(6, s); }
  tinfo(o, k) { const n = this.S.nat[o], civ = !!CIV[k], T = CIV[k] || UNITS[k], lv = ((civ ? n.civ : n.tech)[k] || 0) + 1; if (lv > 3) return { lv: 4 }; const f = [1, 1.7, 2.8][lv - 1]; let h = T.rh * [1, 1.5, 2.2][lv - 1] * (1 - .05 * this.labs(o)); if (!civ && n.doc === 'aegis' && (T.dom === 'air' || k === 'aad')) h *= .8; return { lv, c: T.r.map(v => Math.round(v * f)), h, day: T.day[lv - 1] }; }
  canRes(o, k) { const n = this.S.nat[o]; if (!CIV[k] && !UNITS[k] || k === 'reb') return 'Unknown programme.'; const t = this.tinfo(o, k); if (t.lv > 3) return 'Complete.'; if (n.rq.some(x => x.k === k)) return 'Already under way.'; if (this.day < t.day) return `Available on day ${t.day}.`; if (n.rq.length >= 2) return 'Both research teams are busy.'; return null; }
  c_research(o, { k }) { const e = this.canRes(o, k); if (e) return { err: e }; const n = this.S.nat[o], t = this.tinfo(o, k); if (!this.can(n, t.c)) return { err: this.lack(n, t.c) }; this.pay(n, t.c); n.rq.push({ k, c: t.c, dur: t.h * 60, end: this.S.t + t.h * 60 }); }
  c_unresearch(o, { x }) { const n = this.S.nat[o], j = n.rq.splice(x, 1)[0]; if (j) this.pay(n, j.c, -clamp((j.end - this.S.t) / j.dur, 0, 1)); }
  c_doctrine(o, { k }) { const n = this.S.nat[o]; if (n.docL) return { err: 'Your doctrine is already set.' }; if (!DOCTRINES[k]) return { err: 'Unknown doctrine.' }; n.doc = k; n.docL = 1; for (const id of this.na[o]) for (const u of this.S.arm[id].u) u.h = this.maxHp(o, u.k, u.m); }
  // ---- exchange
  c_sell(o, { r, amt, price }) { const n = this.S.nat[o]; amt = Math.floor(amt); price = Math.round(price * 100) / 100; if (r < 1 || r === 3 || r >= NR || !(amt >= 50) || !(price > 0) || price > 40) return { err: 'Check the amount and price.' }; if (n.res[r] < amt) return { err: this.lack(n, RES.map((_, i) => i === r ? amt : 0)) }; if (this.S.offers.filter(f => f.o === o).length >= 8) return { err: 'Eight open offers at most.' }; n.res[r] -= amt; this.S.offers.push({ id: this.id(), o, r, amt, price, t: this.S.t }); }
  c_unsell(o, { id }) { const x = this.S.offers.findIndex(f => f.id === id && f.o === o); if (x < 0) return { err: 'Already sold.' }; const f = this.S.offers.splice(x, 1)[0]; this.S.nat[o].res[f.r] += f.amt; }
  c_buy(o, { id, amt }) { const f = this.S.offers.find(f => f.id === id); if (!f || f.o === o) return { err: 'That offer is gone.' }; if (this.war(o, f.o)) return { err: 'You are at war with the seller.' }; const n = this.S.nat[o]; amt = Math.min(Math.floor(amt), f.amt); if (!(amt > 0)) return { err: 'Nothing to buy.' }; const c = amt * f.price; if (n.res[0] < c) return { err: 'Not enough credits.' }; n.res[0] -= c; n.res[f.r] += amt; this.S.nat[f.o].res[0] += c; f.amt -= amt; if (f.amt < 1) this.S.offers.splice(this.S.offers.indexOf(f), 1); this.rel(o, f.o, Math.min(3, c / 1500)); (this.S.px ||= {})[f.r] = f.price; }
  price(r) { let s = 0, w = 0; for (const f of this.S.offers) if (f.r === r) { s += f.price * f.amt; w += f.amt; } return w ? s / w : BASE_PRICE[r] * 1.2; }
  // ---- diplomacy
  note(to, f, text, kind) { this.S.msgs.push({ id: this.id(), t: this.S.t, f, to, x: String(text).slice(0, 500), k: kind || 'msg' }); if (this.S.msgs.length > 600) this.S.msgs.splice(0, 150); }
  c_msg(o, { to, x }) { x = String(x || '').trim(); if (!x) return { err: 'Write something first.' }; if (to === 'COAL') { const c = this.S.coal[this.S.nat[o].coal]; if (!c) return { err: 'You are not in a coalition.' }; this.note('#' + c.id, o, x); return; } if (!this.S.nat[to]?.alive) return { err: 'No one answers.' }; this.note(to, o, x); if (!this.S.nat[to].hu) aiChat(this, to, o, x); }
  c_war(o, { to }) { const q = this.dip(o, to); if (this.ally(o, to)) return { err: 'Leave the coalition first.' }; if (q.truce > this.S.t) return { err: `A truce holds for ${Math.ceil((q.truce - this.S.t) / 60)} more hours.` }; if (!this.declare(o, to)) return { err: 'Already at war.' }; }
  c_grant(o, { to, k, on }) { const q = this.dip(o, to); if (this.war(o, to)) return { err: 'You are at war.' }; if (k !== 'row' && k !== 'intel') return { err: 'Unknown treaty.' }; if (on) { if (!q[k][o]) this.rel(o, to, k === 'row' ? 5 : 8); q[k][o] = 1; } else { if (q[k][o]) this.rel(o, to, -6); delete q[k][o]; } if (!this.S.nat[to].hu && on) this.note(o, to, k === 'row' ? 'Our formations thank you for the open road.' : 'Your sensor feeds are coming through. We will remember this.'); }
  c_propose(o, { to, k, give, want }) {
    if (!this.S.nat[to]?.alive || to === o) return { err: 'No one answers.' }; if (this.S.props.some(p => p.f === o && p.to === to && p.k === k)) return { err: 'They are still considering your last proposal.' };
    if (k === 'peace' ? !this.war(o, to) : this.war(o, to)) return { err: k === 'peace' ? 'You are not at war.' : 'You are at war.' };
    if (k === 'coal') { const n = this.S.nat[o]; if (!n.coal) this.c_coalition(o, { name: null }); const c = this.S.coal[n.coal]; if (c.m.length >= COAL_MAX) return { err: `A coalition holds ${COAL_MAX} nations at most.` }; if (this.S.nat[to].coal) return { err: 'They already belong to a coalition.' }; }
    if (k === 'trade') { give = (give || []).slice(0, NR).map(v => Math.max(0, Math.floor(+v || 0))); want = (want || []).slice(0, NR).map(v => Math.max(0, Math.floor(+v || 0))); while (give.length < NR) give.push(0); while (want.length < NR) want.push(0); if (!give.some(Boolean) && !want.some(Boolean)) return { err: 'Offer or ask for something.' }; if (!this.can(this.S.nat[o], give)) return { err: this.lack(this.S.nat[o], give) }; }
    if (!['peace', 'row', 'intel', 'coal', 'trade'].includes(k)) return { err: 'Unknown proposal.' };
    const p = { id: this.id(), f: o, to, k, give, want, t: this.S.t, ans: this.S.t + 20 + Math.floor(this.r() * 60), exp: this.S.t + 2 * DAY }; this.S.props.push(p); return { ok: 1 };
  }
  c_answer(o, { id, yes }) { const p = this.S.props.find(p => p.id === id && p.to === o); if (!p) return { err: 'That proposal has expired.' }; return this.settle(p, yes); }
  settle(p, yes) {
    const S = this.S; S.props = S.props.filter(x => x !== p); const F = p.f, T = p.to; if (!yes) { this.rel(F, T, -2); this.note(F, T, { peace: 'The fighting continues.', row: 'Our borders stay closed.', intel: 'We keep our sensor data to ourselves.', coal: 'We will stay outside coalitions for now.', trade: 'Those terms do not work for us.' }[p.k], 'no'); return { ok: 1 }; }
    if (p.k === 'peace') this.peace(F, T); else if (this.war(F, T)) return { err: 'You are at war.' };
    if (p.k === 'row' || p.k === 'intel') { this.dip(F, T)[p.k][T] = 1; this.rel(F, T, 5); this.note(F, T, p.k === 'row' ? 'Granted. Your formations may cross our territory.' : 'Agreed. You now see what our sensors see.', 'yes'); }
    if (p.k === 'trade') { const f = S.nat[F], t = S.nat[T]; if (!this.can(f, p.give) || !this.can(t, p.want)) return { err: 'One side can no longer cover the deal.' }; this.pay(f, p.give); this.pay(t, p.give, -1); this.pay(t, p.want); this.pay(f, p.want, -1); this.rel(F, T, 6); this.note(F, T, 'The convoys are on their way.', 'yes'); }
    if (p.k === 'coal') { const c = S.coal[S.nat[F].coal]; if (!c || c.m.length >= COAL_MAX || S.nat[T].coal) return { err: 'That coalition can no longer take you.' }; c.m.push(T); S.nat[T].coal = c.id; for (const m of c.m) { if (m !== T) { if (this.war(m, T)) this.peace(m, T); this.rel(m, T, 15); } } this.news('coal', [T, F], `${this.W.C[T].name} joins the ${c.name}`, `The bloc now counts ${c.m.length} nations.`); }
    return { ok: 1 };
  }
  c_coalition(o, { name }) { const n = this.S.nat[o]; if (n.coal) return { err: 'You already belong to a coalition.' }; const id = this.id(); name = String(name || '').replace(/[<>&"]/g, '').slice(0, 30) || this.coName(); this.S.coal[id] = { id, name, m: [o], lead: o, t: this.S.t }; n.coal = id; this.news('coal', [o], `${this.W.C[o].name} founds the ${name}`, 'Invitations are said to be out already.'); }
  coName() { const a = ['Meridian', 'Northstar', 'Iron Tide', 'Longwatch', 'Open Sky', 'Red Harbor', 'Keystone', 'Second Dawn', 'Quiet Sea', 'High Pass', 'Ember', 'Lantern', 'Granite', 'Monsoon', 'Farlight', 'Copper Line'], b = ['Pact', 'Accord', 'League', 'Compact', 'Union', 'Front']; return a[Math.floor(this.r() * a.length)] + ' ' + b[Math.floor(this.r() * b.length)]; }
  c_leave(o) { const n = this.S.nat[o], c = this.S.coal[n.coal]; if (!c) return { err: 'You are not in a coalition.' }; c.m = c.m.filter(x => x !== o); n.coal = null; for (const m of c.m) { this.rel(o, m, -15); this.dip(o, m).truce = this.S.t + DAY; } if (c.m.length < 1) delete this.S.coal[c.id]; else if (c.lead === o) c.lead = c.m[0]; this.news('coal', [o], `${this.W.C[o].name} leaves the ${c.name}`, 'Former partners have a one-day truce to sort out their borders.'); }

  // ---------------------------------------------------------------- combat
  eff(n) { return n <= 10 ? 1 : n <= 20 ? (10 + (n - 10) * .3) / n : 13 / n * Math.max(.6, 1 - (n - 20) * .02); }
  power(a, side, terr) { // damage per hour versus each class
    const out = [0, 0, 0, 0, 0, 0], n = this.S.nat[a.o], e = this.eff(a.u.length);
    for (const u of a.u) { const U = UNITS[u.k]; let f = (.35 + .65 * u.h / this.maxHp(a.o, u.k, u.m)) * mkMul(u.m) * e; if (U.cls < 2) f *= TERR_MOD[U.cls ? 'arm' : 'inf'][terr] * (terr === 7 && U.sea ? 2 : 1); if (n.doc === 'aegis' && (U.dom === 'air' || u.k === 'aad')) f *= 1.15; const v = U[side]; for (let i = 0; i < 6; i++) out[i] += v[i] * f; }
    return out;
  }
  cover(a) { if (a.n >= this.W.NP || a.to >= 0) return 1; const b = this.S.prov[a.n].b, c = this.W.P[a.n].city; return Math.max(.4, (c ? .75 : .88) - .06 * ((b.shelter || 0) + (b.outpost || 0))); }
  hurt(a, dmg, by, scale = 1) { // apply class damage array to formation a
    if (!this.S.arm[a.id]) return 0; const W = a.u.map(u => [0, 1.5, 1, .55][UNITS[u.k].ech]), tw = W.reduce((x, y) => x + y, 0); let dealt = 0, lost = 0; const sh = this.r() * .4 + .8;
    a.u.forEach((u, i) => { const x = dmg[UNITS[u.k].cls] * W[i] / tw * scale * sh; dealt += Math.min(x, u.h); u.h -= x; }); const before = a.u.length; a.u = a.u.filter(u => u.h > .05); lost = before - a.u.length;
    if (lost) { this.S.nat[a.o].st.l += lost; if (by && this.S.nat[by]) this.S.nat[by].st.k += lost; const n = this.S.nat[a.o]; if (n.hu || this.S.nat[by]?.hu) (this.S.losses ||= {})[a.o] = (this.S.losses[a.o] || 0) + lost; }
    a.hit = this.S.t; if (!a.u.length) { const v = this.pos(a), ll = unvec(v); (this.S.fx ||= []).push({ t: this.S.t, k: 'die', lon: ll[0], lat: ll[1] }); if (n_h(this, a.o) || by && n_h(this, by)) this.news('battle', [by || a.o, a.o], `${this.nameOf(a)} destroyed`, `${this.W.C[a.o]?.name || 'Insurgents'} lost the formation${a.n < this.W.NP ? ' near ' + (this.W.P[a.n].city || this.W.P[a.n].name) : ' at sea'}.`, a.n); this.remove(a); } return dealt;
  }
  foe(a, b) { return this.war(a.o, b.o); }
  fightable(a, b) { return a.dom === b.dom || (a.dom === 'sea' && b.dom === 'land' && b.n >= this.W.NP) || (a.dom === 'land' && b.dom === 'land'); }
  engage(a, d, meet) { for (const id in this.S.bat) { const b = this.S.bat[id]; if (b.a === a.id && b.d === d.id || b.a === d.id && b.d === a.id) return; } const id = this.id(); this.S.bat[id] = { id, a: a.id, d: d.id, nx: this.S.t, meet: meet ? 1 : 0, r: 0 }; a.fight = 1; if (meet) d.fight = 1; const n = this.S.nat; if (n[a.o].hu || n[d.o].hu) this.news('battle', [a.o, d.o], `Fighting ${d.n < this.W.NP ? 'at ' + (this.W.P[d.n].city || this.W.P[d.n].name) : 'at sea'}`, `${this.nameOf(a)} has engaged ${this.nameOf(d)}.`, d.n); }
  endBattle(b) { delete this.S.bat[b.id]; for (const x of [b.a, b.d]) { const a = this.S.arm[x]; if (a) { a.fight = 0; for (const q in this.S.bat) { const y = this.S.bat[q]; if (y.a === x || (y.d === x && y.meet)) a.fight = 1; } } } }
  breakOff(a) { for (const id in this.S.bat) { const b = this.S.bat[id]; if (b.a === a.id || b.d === a.id) { if (b.r > 0) for (const u of a.u) u.h = Math.max(.5, u.h - this.maxHp(a.o, u.k, u.m) * .06); this.endBattle(b); } } }
  battles() {
    for (const id in this.S.bat) {
      const b = this.S.bat[id]; if (!b || b.nx > this.S.t) continue; const A = this.S.arm[b.a], D = this.S.arm[b.d]; if (!A || !D || !this.war(A.o, D.o) || vdist(this.pos(A), this.pos(D)) > 45) { this.endBattle(b); continue; }
      b.nx = this.S.t + HOUR; b.r++; const node = D.n, t = A.n >= this.W.NP && D.n >= this.W.NP ? 7 : this.W.P[Math.min(D.n, D.n < this.W.NP ? D.n : D.to)]?.terr ?? 7;
      const pa = this.power(A, 'a', t), pd = this.power(D, b.meet ? 'a' : 'd', t); if (b.meet) { const q = this.power(D, 'd', t), z = this.power(A, 'd', t); for (let i = 0; i < 6; i++) { pd[i] = Math.max(pd[i], q[i]); pa[i] = Math.max(pa[i], z[i]); } }
      const c = this.cover(D), mar = A.u.some(u => UNITS[u.k].sea) ? 1 : .8, land = A.n >= this.W.NP && D.n < this.W.NP ? mar : 1;
      this.hurt(D, pa, A.o, c * land); this.hurt(A, pd, D.o, 1); if (node < this.W.NP && this.W.P[node].city) { const p = this.S.prov[node]; p.m = Math.max(5, p.m - .4); }
    }
  }
  rangeOf(a) { let r = 0; for (const u of a.u) r = Math.max(r, UNITS[u.k].range || 0); return r; }
  ranged() {
    const S = this.S; for (const id in S.arm) {
      const a = S.arm[id]; if (a.fight || a.air || a.lift || a.ff) continue; const R = this.rangeOf(a); if (!R || (a.dom === 'land' && a.n >= this.W.NP)) continue; const W = this.warSet[a.o]; if (!W || !W.length) continue;
      const p = this.pos(a); let best = null, bs = 0; const cand = a.tgt && S.arm[a.tgt] && this.foe(a, S.arm[a.tgt]) && vdist(p, this.pos(S.arm[a.tgt])) <= R ? [a.tgt] : W.flatMap(e => [...this.na[e]]);
      for (const x of cand) { const b = S.arm[x]; if (!b || b.lift || b.air && b.air.s !== 'base' || b.air) continue; const q = this.pos(b); if (Math.abs(q[1] - p[1]) > R / 6000) continue; const d = vdist(p, q); if (d > R) continue; if (this.hidden(b, a.o)) continue; const s = b.u.length + (b.fight ? 3 : 0) + (x === a.tgt ? 50 : 0); if (s > bs) { bs = s; best = b; } }
      if (!best) continue; const sub = { ...a, u: a.u.filter(u => UNITS[u.k].range >= vdist(p, this.pos(best)) - 1) }; if (!sub.u.length) continue;
      const v = this.power(sub, 'a', best.dom === 'land' && best.n < this.W.NP ? this.W.P[best.n].terr : 7).map((x, i) => i < 2 && a.dom === 'land' ? x : x); const f = unvec(p), t = unvec(this.pos(best)); (S.fx ||= []).push({ t: S.t, k: 'shell', lon: f[0], lat: f[1], lon2: t[0], lat2: t[1] }); a.shot = S.t; this.hurt(best, v, a.o, this.cover(best) * .8);
    }
  }
  hidden(b, o) { // stealth formations need a detector
    if (!b.u.every(u => UNITS[u.k].stealth)) return false; if (b.fight) return false; const p = this.pos(b); for (const id of this.na[o]) { const a = this.S.arm[id]; let D = 0; for (const u of a.u) D = Math.max(D, UNITS[u.k].detect || 0); if (D && vdist(this.pos(a), p) < D) return false; } return true;
  }
  aa(p, o, foes) { // interception by enemy laser defense and patrolling fighters near point p, against aircraft of o
    const out = []; for (const e of foes) for (const id of this.na[e]) { const b = this.S.arm[id]; if (b.lift) continue; if (b.air ? b.air.s === 'pat' && b.u.some(u => u.k === 'asf') && vdist(this.pos(b), p) < 260 : b.u.some(u => UNITS[u.k].aa) && vdist(this.pos(b), p) < UNITS.aad.aa) out.push(b); } return out;
  }
  airTick() {
    const S = this.S, W = this.W; for (const id in S.arm) {
      const a = S.arm[id], q = a.air; if (!q) continue;
      if (q.s === 'base') { if (a.cv && !S.arm[a.cv]) { this.remove(a); continue; } if (!a.cv && a.dom === 'air' && S.t % HOUR === 0 && !this.isBase(a.o, a.n)) { if (!this.rebase(a)) this.remove(a); } continue; }
      if (q.s === 'pat') { if (S.t >= q.end) { this.flyHome(a); continue; } if (S.t % 15 === 0) this.patrol(a); continue; }
      if (S.t < q.t1) continue;
      if (q.s === 'out' && q.m === 'strike') { this.strike(a); if (S.arm[a.id]) this.flyHome(a); }
      else if (q.s === 'out') { q.s = 'pat'; q.end = S.t + 6 * HOUR; }
      else { if (q.s === 'ferry') { this.unplace(a); if (q.to >= 0) { a.n = q.to; a.cv = 0; } else a.cv = q.cv; this.place(a); } q.s = 'base'; const lv = a.cv ? 3 : S.prov[a.n].b.aero || .5; q.rdy = S.t + 60 / (1 + lv * .35); if (q.loop) { const z = q.loop; if (S.nat[a.o].hu) q.redo = S.t; } }
    }
  }
  rebase(a) { let b = -1, bd = this.airRange(a) * 2; for (const i of this.np[a.o]) if (this.isBase(a.o, i)) { const d = vdist(this.W.V[i], this.W.V[a.n]); if (d < bd) { bd = d; b = i; } } if (b < 0) return false; this.unplace(a); a.n = b; a.cv = 0; this.place(a); a.air = { s: 'base', rdy: this.S.t + 120 }; return true; }
  strike(a) {
    const S = this.S, q = a.air, W = this.W, foes = this.warSet[a.o] || []; let b = q.tid ? S.arm[q.tid] : null; if (b && vdist(this.pos(b), q.p) > 160) b = null;
    const pt = b ? this.pos(b) : q.p; let i = q.tp ?? -1; if (b && b.n < W.NP) i = b.n; if (!b && i >= 0) { let m = 0; for (const x of this.at.get(i) || []) { const y = S.arm[x]; if (this.foe(a, y) && !y.air && y.to < 0 && y.u.length > m) { m = y.u.length; b = y; } } }
    for (const d of this.aa(pt, a.o, foes)) { if (!S.arm[a.id]) return; if (a.u.every(u => UNITS[u.k].stealth) && this.r() < .6) continue; this.hurt(a, this.power(d, d.air ? 'a' : 'd', 0), d.o, .45); if (d.air && S.arm[a.id]) this.hurt(d, this.power(a, 'd', 0), a.o, .4); }
    if (!S.arm[a.id]) return; const ll = unvec(pt); (S.fx ||= []).push({ t: S.t, k: 'bomb', lon: ll[0], lat: ll[1] }); a.shot = S.t;
    if (b && S.arm[b.id] && this.foe(a, b)) { const back = this.power(b, 'd', 0); this.hurt(b, this.power(a, 'a', 0), a.o, 1.5 * (b.n < W.NP ? this.cover(b) : 1)); const f = b.u.some(u => UNITS[u.k].aa) ? .25 : .5; this.hurt(a, back, b.o, f); }
    if (i >= 0 && this.war(a.o, S.prov[i].o)) { const sg = a.u.reduce((s, u) => s + (UNITS[u.k].siege || .12), 0); this.wreck(i, sg * .5, a.o); }
  }
  wreck(i, s, by) { const p = this.S.prov[i]; p.m = Math.max(5, p.m - s * 2.2); const ks = Object.keys(p.b).filter(k => p.b[k] > 0); while (s > 0 && ks.length) { if (this.r() < Math.min(1, s) * .55) { const k = ks[Math.floor(this.r() * ks.length)]; if (p.b[k] > 0) p.b[k]--; if (!p.b[k]) delete p.b[k]; } s--; } this.touch(i); if (this.W.P[i].city) this.S.nat[by].cas = Math.min(30, this.S.nat[by].cas + .5); }
  patrol(a) {
    const S = this.S, foes = this.warSet[a.o]; if (!foes?.length) return; const c = a.air.p; let best = null, bs = -1; const ground = a.u.some(u => UNITS[u.k].a[0] + UNITS[u.k].a[1] > 3), ftr = a.u.some(u => u.k === 'asf');
    for (const e of foes) for (const id of this.na[e]) { const b = S.arm[id]; if (!b || b.lift) continue; const isAir = !!b.air; if (isAir ? b.air.s === 'base' || !ftr && b.air.s !== 'pat' : !ground) continue; if (vdist(this.pos(b), c) > (isAir ? 280 : 130)) continue; if (this.hidden(b, a.o)) continue; const s = (isAir ? 20 : 0) + b.u.length; if (s > bs) { bs = s; best = b; } }
    if (!best) return; const ll = unvec(this.pos(best)); (S.fx ||= []).push({ t: S.t, k: 'shell', lon: ll[0], lat: ll[1] + .3, lon2: ll[0], lat2: ll[1] }); a.shot = S.t; const pd = this.power(best, best.air ? 'a' : 'd', 0); this.hurt(best, this.power(a, 'a', 0), a.o, .3 * (best.air ? 1 : this.cover(best))); this.hurt(a, pd, best.o, .22);
  }
  missiles() {
    const S = this.S; for (const m of [...S.fly]) {
      if (S.t < m.t1) continue; S.fly.splice(S.fly.indexOf(m), 1);
      if (m.k === 'lift') { const a = S.arm[m.a]; if (!a) continue; a.lift = null; if (!this.canEnter(a.o, m.to)) m.to = m.n; a.n = m.to; this.place(a); this.arrive(a); continue; }
      const U = UNITS[m.u]; let b = m.tid ? S.arm[m.tid] : null, pt = b ? this.pos(b) : m.p, i = m.to; if (b && vdist(pt, m.p) > 120) b = null; if (b) { if (b.n < this.W.NP) i = b.n; } else if (i >= 0) for (const x of this.at.get(i) || []) { const y = S.arm[x]; if (this.war(m.o, y.o) && !y.air && y.to < 0) { b = y; break; } }
      let stop = 0; for (const e of [m.v]) for (const id of this.na[e]) { const d = S.arm[id]; if (d.air || d.lift || vdist(this.pos(d), pt) > 130) continue; for (const u of d.u) stop = 1 - (1 - stop) * (1 - (UNITS[u.k].shield || 0) * mkMul(u.m)); } if (m.u === 'orb') stop *= .3;
      const ll = unvec(pt), nm = i >= 0 ? this.W.P[i].city || this.W.P[i].name : 'the fleet'; if (this.r() < stop) { (S.fx ||= []).push({ t: S.t, k: 'pop', lon: ll[0], lat: ll[1] }); if (n_h(this, m.o) || n_h(this, m.v)) this.news('strike', [m.v, m.o], `${U.n} intercepted over ${nm}`, 'Laser batteries burned it down short of the target.', i); continue; }
      (S.fx ||= []).push({ t: S.t, k: m.u === 'orb' ? 'orb' : 'big', lon: ll[0], lat: ll[1] }); if (b) this.hurt(b, U.a.map(v => v * mkMul(m.m)), m.o, i >= 0 ? this.cover(b) : 1); if (i >= 0 && this.war(m.o, S.prov[i].o)) this.wreck(i, U.siege * 2, m.o);
      if (U.terror) { S.nat[m.o].cas = 30; for (const c in this.W.C) if (S.nat[c].alive && c !== m.o && !this.ally(c, m.o)) this.rel(c, m.o, -25); } this.news('strike', [m.o, m.v], `${U.n} hits ${nm}`, U.terror ? 'Governments that had stayed silent through every earlier battle issued statements within minutes.' : 'Emergency crews are working through the debris.', i);
    }
  }

  // ---------------------------------------------------------------- movement and capture
  moves(dt) {
    const S = this.S, NP = this.W.NP; for (const id in S.arm) {
      const a = S.arm[id]; if (!a || a.air || a.lift) continue; if (a.fight || a.hold) continue;
      if (a.to < 0) { // resume after a battle, or walk in once the defenders are gone
        if (a.dom === 'land' && a.n < NP && this.S.prov[a.n].o !== a.o && !this.arrive(a)) continue; if (!S.arm[id] || !a.path || !a.path.length) continue;
        const v = a.path.shift(), e = this.edge(a.n, v); if (!e) { a.path = null; continue; } this.unplace(a); a.to = v; a.L = e[1]; a.d = 0; this.place(a);
      }
      let left = dt, sp = this.speed(a), guard = 0;
      while (left > 0 && a.to >= 0 && guard++ < 20) {
        // leg kind lookup is cached on the formation
        if (a._e !== a.to || a._f !== a.n) { a._e = a.to; a._f = a.n; a._ed = this.edge(a.n, a.to); a._m = 0; } if (!a._m || S.t % HOUR === 0) a._m = this.legMin(a, a.n, a._ed, sp);
        if (a.to < NP && a.dom === 'land' && !this.canEnter(a.o, a.to)) { const x = a.n; if (x < NP || a.d > a.L * .5 || 1) { this.unplace(a); a.n = a.to; a.to = x; a.d = a.L - a.d; a.path = []; this.place(a); if (a.to < NP && !this.canEnter(a.o, a.to)) { this.unplace(a); a.to = -1; a.d = 0; this.place(a); this.evict(a); break; } } }
        // contact
        const rem = a.L - a.d; let hit = null; for (const x of this.at.get(a.to) || []) { if (x === a.id) continue; const b = S.arm[x]; if (!b || b.air || b.lift || !this.foe(a, b) || !this.fightable(a, b)) continue; if (b.to < 0 || b.d <= 0 && b.n === a.to) { if (rem < 14) hit = [b, 0]; } else if (b.n === a.to && b.to === a.n) { if (rem - b.d < 14) hit = [b, 1]; } else if (b.to === a.to && b.n === a.n) { if (Math.abs(b.d - a.d) < 12) hit = [b, 1]; } else if (b.to === a.to ? b.L - b.d < 12 && rem < 12 : b.n === a.to && b.d < 12 && rem < 12) hit = [b, 1]; if (hit) break; }
        if (hit) { if (!(a.u.every(u => UNITS[u.k].stealth) && this.hidden(a, hit[0].o) && a.dom === 'sea')) { this.engage(a, hit[0], hit[1] && !hit[0].fight); break; } }
        const v = a.L / a._m, step = Math.min(rem, v * left); a.d += step; left -= step / v; a._v = null;
        if (a.d >= a.L - .001) { this.unplace(a); a.n = a.to; a.to = -1; a.d = 0; a._e = -9; const nx = a.path && a.path.shift(); if (nx !== undefined && nx !== null) { a.to = nx; a.L = this.edge(a.n, nx)[1]; } else a.path = null; this.place(a); if (!this.arrive(a)) break; }
      }
    }
  }
  arrive(a) { // returns false when the formation should stop here this step
    const S = this.S, i = a.n; if (i >= this.W.NP) return true; const p = S.prov[i]; if (a.dom !== 'land' || p.o === a.o || !this.war(a.o, p.o)) return true;
    for (const x of this.at.get(i) || []) { const b = S.arm[x]; if (b && b.to < 0 && b.dom === 'land' && !b.lift && this.foe(a, b)) { if (a.to >= 0) { a.path = [a.to, ...(a.path || [])]; this.unplace(a); a.to = -1; this.place(a); } this.engage(a, b, 0); return false; } }
    if (a.u.some(u => UNITS[u.k].cap)) this.capture(i, a.o, a); return true;
  }
  capture(i, o, a) {
    const S = this.S, p = S.prov[i], w = this.W.P[i], old = p.o, N = S.nat[o], O = S.nat[old]; this.np[old].delete(i); this.np[o].add(i); p.o = o; p.a = 0;
    for (const j of p.q) if (old !== 'REB') this.pay(O, j.c, -.5); p.q = []; p.mq = []; const home = w.home === o; p.m = home ? 55 : w.city ? 26 : 34; for (const k in p.b) { if (w.city) { if (this.r() < .4) p.b[k]--; if (!p.b[k]) delete p.b[k]; } else delete p.b[k]; }
    for (const x of [...(this.at.get(i) || [])]) { const b = S.arm[x]; if (!b || b.o === o || !this.war(o, b.o) || b.to >= 0) continue; if (b.dom === 'sea') { const e = this.W.adj[i].find(e => e[2] === 2); if (e) { this.unplace(b); b.n = e[0]; this.place(b); } else this.remove(b); } else if (b.air?.s === 'base' && !b.cv) { if (!this.rebase(b)) this.remove(b); } }
    N.st.cap++; this.touch(i); this.dirty = 1; const C = this.W.C, on = C[o]?.name || 'Insurgents', dn = C[old]?.name || 'Insurgents'; if (old !== 'REB') { this.rel(o, old, -4); this.dip(o, old).last = S.t; if (o !== 'REB') for (const [b] of this.W.adj[i]) if (b < this.W.NP) { const z = S.prov[b].o; if (z !== o && z !== old && z !== 'REB') this.rel(o, z, -.6); } }
    if (w.city) { N.vpd = 1; for (const j of this.np[o]) if (S.prov[j].m < 90) S.prov[j].m += .5; this.news(home ? 'lib' : 'cap', [o, old], home ? `${w.city} is free` : `${w.city} falls to ${on}`, home ? `${on} has retaken the city from ${dn}.` : `${dn} ${O.cap === i ? 'has lost its capital' : 'could not hold the city'}. It is worth ${w.vp} victory points.`, i); }
    else if (N.hu || O.hu) this.news('prov', [o, old], `${on} takes ${w.name}`, `Lost by ${dn}.`, i);
    if (old !== 'REB' && O.cap === i) { const c = [...this.np[old]].filter(j => this.W.P[j].city).sort((x, y) => (this.W.P[x].home !== old) - (this.W.P[y].home !== old) || this.W.P[y].pop - this.W.P[x].pop); for (const j of this.np[old]) S.prov[j].m = Math.max(5, S.prov[j].m - 15); if (c.length) O.cap = c[0]; const loot = O.res.map(v => Math.max(0, v * .3)); for (let r = 0; r < NR; r++) { O.res[r] -= loot[r]; N.res[r] += loot[r]; } }
    if (old !== 'REB' && ![...this.np[old]].some(j => this.W.P[j].city)) this.eliminate(old, o);
  }
  eliminate(c, by) {
    const S = this.S, n = S.nat[c]; if (!n.alive) return; n.alive = 0; n.end = S.t; for (const id of [...this.na[c]]) this.remove(S.arm[id]); const left = [...this.np[c]];
    for (const i of left) { this.np[c].delete(i); const o = by && by !== 'REB' ? by : 'REB'; S.prov[i].o = o; S.prov[i].m = 30; S.prov[i].q = []; S.prov[i].mq = []; this.np[o].add(i); this.touch(i); }
    for (const k in S.dip) if (k.split('|').includes(c)) { S.dip[k].war = 0; S.dip[k].row = {}; S.dip[k].intel = {}; } S.offers = S.offers.filter(f => f.o !== c); S.props = S.props.filter(p => p.f !== c && p.to !== c); if (n.coal) { const co = S.coal[n.coal]; co.m = co.m.filter(x => x !== c); if (!co.m.length) delete S.coal[co.id]; else if (co.lead === c) co.lead = co.m[0]; n.coal = null; } this.dirty = 1;
    this.news('fall', [c, by].filter(x => x && x !== 'REB'), `${this.W.C[c].name} has fallen`, 'Its last city is under occupation. The government in exile asks its people to endure.');
  }

  // ---------------------------------------------------------------- economy
  out(i) { // daily output of province i
    const p = this.S.prov[i], w = this.W.P[i], n = this.S.nat[p.o], o = [0, 0, 0, 0, 0, 0, 0]; if (p.o === 'REB') return o; const mor = .25 + .75 * Math.min(1, p.m / 80), g = 1 + .05 * (n.civ.grid || 0);
    if (w.city) {
      const own = w.home === p.o ? 1 : p.a ? .5 : .25, nc = this.W.byC[w.home].filter(j => this.W.P[j].city).length, small = 1 + Math.max(0, 6 - nc) * .16, big = nc > 8 ? 1 - (nc - 8) * .04 : 1, size = .85 + .07 * Math.min(6, Math.max(0, Math.log2((w.pop || 1) / 2e5))), f = own * mor * g * (1 + .12 * (p.b.fab || 0)) * small * big * size;
      o[0] = 1000 * f; o[1] = 190 * f; o[2] = 380 * f; o[3] = 240 * f * (1 + .2 * (p.b.recruit || 0)); o[4] = 90 * f; o[5] = 80 * f; o[6] = 45 * f; o[w.main || 1] += [0, 560, 860, 0, 500, 440, 320][w.main || 1] * f;
    } else { const f = .5 * mor * g; o[0] = 70 * f; o[1] = 22 * f; o[3] = 20 * f; if (w.dep) { const r = [0, 1, 2, 4, 5, 6][w.dep]; o[r] += [0, 200, 300, 0, 170, 150, 110][r] * f * (1 + .3 * (p.b.extract || 0)); } }
    return o;
  }
  recalc() { const S = this.S; this.inc = {}; this.upk = {}; this.warSet = {}; for (const c in S.nat) { const o = Array(NR).fill(0); if (c !== 'REB' && S.nat[c].alive) for (const i of this.np[c]) { const x = this.out(i); for (let r = 0; r < NR; r++) o[r] += x[r]; } if (!S.nat[c].hu) { const e = DIFF[S.cfg.diff].eco; for (let r = 0; r < NR; r++) o[r] *= e; } this.inc[c] = o; const u = Array(NR).fill(0); for (const id of this.na[c]) for (const q of S.arm[id].u) { const k = UNITS[q.k].c; for (let r = 0; r < NR; r++) u[r] += k[r] * (r === 3 ? .02 : .045); } this.upk[c] = u; this.warSet[c] = S.nat[c].alive ? this.wars(c) : []; } for (const c in S.nat) if (c !== 'REB' && this.na.REB.size) { this.warSet[c].push('REB'); } this.warSet.REB = Object.keys(this.W.C).filter(c => S.nat[c].alive); }
  hour() {
    const S = this.S; this.recalc(); for (const c in S.nat) { const n = S.nat[c]; if (!n.alive || c === 'REB') continue; let sh = 0; const cap = 6000 + 2500 * this.np[c].size + 9000; for (let r = 0; r < NR; r++) { n.res[r] += (this.inc[c][r] - this.upk[c][r]) / 24; if (n.res[r] < 0) { n.res[r] = 0; if (r < 2) sh++; } if (n.res[r] > cap) n.res[r] = cap; } n.short = sh; n.cas = Math.max(0, n.cas - .3); }
    // healing and refit
    for (const id in S.arm) { const a = S.arm[id]; if (a.fight || a.lift) continue; const o = S.nat[a.o]; let h = 0, refit = 0; if (a.n < this.W.NP && a.to < 0) { const p = S.prov[a.n]; if ((p.o === a.o || this.row(p.o, a.o))) { if (this.W.P[a.n].city) { h = 1 + (p.b.clinic || 0) + (a.dom === 'sea' ? 2 * (p.b.yard || 0) : 0) + (a.air ? p.b.aero || 0 : 0); refit = p.o === a.o; } else h = .4; } } if (a.air && a.air.s !== 'base') h = 0; if (a.dom === 'land') h += o.civ.field || 0; for (const u of a.u) { const M = this.maxHp(a.o, u.k, u.m); if (h && u.h < M) u.h = Math.min(M, u.h + h * 1.6 / 24); if (refit && (o.tech[u.k] || 1) > u.m && this.r() < .12) { const f = u.h / M; u.m = o.tech[u.k]; u.h = this.maxHp(a.o, u.k, u.m) * f; } } }
    // exchange: AI buyers lift fairly priced player offers
    for (const f of [...S.offers]) if (S.nat[f.o].hu) { const fair = BASE_PRICE[f.r] * 1.3; if (f.price <= fair * (1 + this.r() * .5) && this.r() < .35) { const cs = Object.keys(this.W.C), b = cs[Math.floor(this.r() * cs.length)]; if (b !== f.o && S.nat[b].alive && !S.nat[b].hu && !this.war(b, f.o)) { const q = Math.min(f.amt, 200 + Math.floor(this.r() * 600), Math.floor(S.nat[b].res[0] * .4 / f.price)); if (q > 20) this.c_buy(b, { id: f.id, amt: q }); } } }
    S.offers = S.offers.filter(f => { if (S.t - f.t < 3 * DAY) return true; S.nat[f.o].res[f.r] += f.amt; return false; }); S.sats = S.sats.filter(s => s.until > S.t);
  }
  queues() {
    const S = this.S, W = this.W; for (let i = 0; i < W.NP; i++) {
      const p = S.prov[i];
      while (p.q.length && p.q[0].end && p.q[0].end <= S.t) { const j = p.q.shift(); if (j.k === 'annex') { p.a = 1; p.m = Math.max(p.m, 50); this.news('econ', [p.o], `${W.P[i].city} annexed by ${W.C[p.o].name}`, 'It can now mobilize units and produces at half rate.', i); } else p.b[j.k] = Math.min(BLD[j.k].max, (p.b[j.k] || 0) + 1); if (p.q[0]) p.q[0].end = j.end + p.q[0].dur; this.touch(i); this.done(p.o, 'build', j.k, i); }
      while (p.mq.length && p.mq[0].end && p.mq[0].end <= S.t) { const j = p.mq.shift(), U = UNITS[j.k]; let a = null; for (const x of this.at.get(i) || []) { const b = S.arm[x]; if (b.o === p.o && b.pool && b.dom === U.dom && b.to < 0 && !b.fight && !b.lift && b.u.length < 10 && (!b.air || b.air.s === 'base')) { if (U.dom === 'msl' && b.u[0].k !== j.k || U.dom === 'air' && UNITS[b.u[0].k].cls !== U.cls) continue; a = b; break; } } if (a) { const m = S.nat[p.o].tech[j.k] || 1; a.u.push({ k: j.k, m, h: this.maxHp(p.o, j.k, m) }); } else { a = this.spawn(p.o, i, [j.k]); a.pool = 1; } if (p.mq[0]) p.mq[0].end = j.end + p.mq[0].dur; this.touch(i); this.done(p.o, 'mob', j.k, i); }
    }
    for (const c in W.C) { const n = S.nat[c]; for (let x = n.rq.length - 1; x >= 0; x--) if (n.rq[x].end <= S.t) { const j = n.rq.splice(x, 1)[0], T = CIV[j.k] ? n.civ : n.tech; T[j.k] = (T[j.k] || 0) + 1; this.done(c, 'res', j.k, T[j.k]); } }
  }
  done(c, k, x, i) { const n = this.S.nat[c]; if (!n.hu) return; (n.log ||= []).push({ t: this.S.t, k, x, i, id: this.id() }); if (n.log.length > 80) n.log.splice(0, 30); }
  dayVP() { const S = this.S; for (const c in this.W.C) { let v = 0; for (const i of this.np[c]) v += this.W.P[i].vp; S.nat[c].vp = v; } }
  target(i) { // where a province's morale is heading, with the reasons
    const S = this.S, p = S.prov[i], w = this.W.P[i], n = S.nat[p.o], r = []; const home = w.home === p.o; r.push([home ? 'Homeland' : p.a ? 'Annexed' : 'Occupied', home ? 78 : p.a ? 66 : 42]);
    const wars = (this.warSet[p.o] || []).filter(x => x !== 'REB').length; if (wars) r.push(['Wars', -Math.min(20, wars * 4)]); if (n.short) r.push(['Shortages', -15 * n.short]); if (n.cas > 1) r.push(['World opinion', -Math.round(n.cas / 2)]);
    if (!home && n.cap >= 0) { const d = Math.min(14, Math.round(vdist(this.W.V[i], this.W.V[n.cap]) / 500)); if (d) r.push(['Distance to capital', -d]); } if (p.b.shelter) r.push(['Civic Shelter', 4 * p.b.shelter]); if (p.b.clinic) r.push(['Medical Center', 2 * p.b.clinic]); if (n.civ.civic) r.push(['Civic Resilience', 3 * n.civ.civic]);
    let foe = 0, own = 0; for (const x of this.at.get(i) || []) { const a = S.arm[x]; if (a.dom === 'land' && a.n === i && a.to < 0) { if (a.o === p.o) own += a.u.length; else if (this.war(a.o, p.o)) foe = 1; } } if (own && !home) r.push(['Garrison', Math.min(16, 6 + own * 2)]); if (foe) r.push(['Under attack', -10]); return r;
  }
  daily() {
    const S = this.S, W = this.W; for (let i = 0; i < W.NP; i++) { const p = S.prov[i]; if (p.o === 'REB') { if (this.r() < .06 && S.nat[W.P[i].home].alive && !W.P[i].city) { this.capture(i, W.P[i].home); } continue; } const t = clamp(this.target(i).reduce((s, x) => s + x[1], 0), 0, 100), d = t - p.m; p.m = clamp(p.m + Math.sign(d) * Math.min(Math.abs(d), 3 + Math.abs(d) * .2), 0, 100); this.touch(i); if (p.m < 33 && W.P[i].home !== p.o && this.r() < (W.P[i].city ? .3 : .025) * (1 - p.m / 45)) this.uprising(i); }
    for (const k in S.dip) { const q = S.dip[k]; if (!q.war) { q.rel += q.rel > 0 ? -Math.min(1, q.rel) : Math.min(1.2, -q.rel); if (!q.rel && !Object.keys(q.row).length && !Object.keys(q.intel).length && q.truce < S.t) delete S.dip[k]; } }
    this.recalc(); this.dayVP(); const day = this.day, rk = Object.keys(W.C).filter(c => S.nat[c].alive).sort((a, b) => S.nat[b].vp - S.nat[a].vp); S.hist ||= []; S.hist.push(rk.slice(0, 5).map(c => [c, S.nat[c].vp])); if (S.hist.length > 60) S.hist.shift();
    const wn = new Set(); for (const k in S.dip) if (S.dip[k].war) wn.add(k); this.news('day', rk.slice(0, 3), `Day ${day}: ${W.C[rk[0]].name} leads the world index`, `${W.C[rk[1]].name} and ${W.C[rk[2]].name} follow. ${wn.size ? wn.size + (wn.size === 1 ? ' war is' : ' wars are') + ' being fought.' : 'No wars are being fought.'}`); this.victory();
  }
  uprising(i) { const S = this.S, p = S.prov[i], w = this.W.P[i], g = [...(this.at.get(i) || [])].map(x => S.arm[x]).find(a => a.dom === 'land' && a.to < 0 && a.o === p.o), old = p.o; if (!g) { const back = S.nat[w.home].alive && this.war(w.home, old) ? w.home : 'REB'; this.capture(i, back); if (S.nat[old].hu && !w.city) this.news('reb', [old], `Uprising in ${w.name}`, 'With no garrison to stop them, local militias threw the administration out.', i); if (back === 'REB') this.spawn('REB', i, w.city ? ['reb', 'reb', 'reb'] : ['reb']); } else { const a = this.spawn('REB', i, w.city ? ['reb', 'reb', 'reb'] : ['reb', 'reb']); this.recalc(); this.engage(a, g, 0); } if (w.city) this.news('reb', [old], `Uprising in ${w.city}`, 'Crowds took the transit hubs first, then the armories.', i); }
  score(id) { const c = this.S.coal[id]; return c ? c.m.reduce((s, m) => s + this.S.nat[m].vp, 0) : 0; }
  victory() {
    const S = this.S; if (S.over) return; let w = null; for (const c in this.W.C) if (S.nat[c].alive && S.nat[c].vp >= S.cfg.vp) if (!w || S.nat[c].vp > w.vp) w = { k: 'nation', c: [c], vp: S.nat[c].vp }; for (const id in S.coal) if (S.coal[id].m.length > 1 && this.score(id) >= S.cfg.vp * COAL_VP) { const v = this.score(id); if (!w) w = { k: 'coalition', c: S.coal[id].m, name: S.coal[id].name, vp: v }; }
    if (!w && this.day > S.cfg.days) { const c = Object.keys(this.W.C).sort((a, b) => S.nat[b].vp - S.nat[a].vp)[0]; w = { k: 'time', c: [c], vp: S.nat[c].vp }; }
    if (w) { S.over = { ...w, day: this.day, t: S.t }; this.news('end', w.c, w.k === 'coalition' ? `The ${w.name} wins the war` : `${this.W.C[w.c[0]].name} wins the war`, `${w.vp} victory points on day ${this.day}. A new order takes shape around the victor.`); }
  }
  news(k, c, h, x, n) { this.S.news.push({ id: this.id(), t: this.S.t, k, c: c || [], h, x, n: n ?? -1 }); if (this.S.news.length > 260) this.S.news.splice(0, 60); }

  // ---------------------------------------------------------------- clock
  step() {
    const S = this.S; if (S.over) return; S.t += STEP; if (S.t % 15 === 0 || this.dirty) { this.dirty = 0; this.recalcWars(); }
    this.moves(STEP); this.battles(); this.missiles(); this.airTick(); if (S.t % 15 === 0) this.queues();
    if (S.t % HOUR === 0) { this.ranged(); this.hour(); } if (S.t % DAY === 0) this.daily();
    if (S.props.length && S.t % 15 === 0) for (const p of [...S.props]) { if (p.exp < S.t) S.props = S.props.filter(x => x !== p); else if (!S.nat[p.to].hu && S.t >= p.ans) this.settle(p, aiAnswer(this, p)); }
    for (const c in this.W.C) { const n = S.nat[c]; if (n.alive && !n.hu && n.nx <= S.t) aiThink(this, c, n); } if (S.fx && S.fx.length > 80) S.fx.splice(0, S.fx.length - 80);
  }
  recalcWars() { for (const c in this.S.nat) this.warSet[c] = []; for (const k in this.S.dip) if (this.S.dip[k].war) { const [a, b] = k.split('|'); this.warSet[a].push(b); this.warSet[b].push(a); } if (this.na.REB.size) for (const c in this.W.C) if (this.S.nat[c].alive) { this.warSet[c].push('REB'); this.warSet.REB.push(c); } }
  advance(min) { let n = Math.floor(min / STEP); const end = Date.now() + 1e9; while (n-- > 0 && !this.S.over) this.step(); }
}
const n_h = (s, c) => !!s.S.nat[c]?.hu;
