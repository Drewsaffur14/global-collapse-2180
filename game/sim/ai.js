// AI governments. They only act through Sim.cmd, under the same rules and costs as people.
import { UNITS, BLD, CIV, DIFF, BASE_PRICE, COAL_MAX, RES, mkMul } from './rules.js';
import { vdist } from './geo.js';
const DAY = 1440, NR = RES.length;
const STR = {
  rush: { u: { mech: 4, tank: 3, exo: 3, arty: 1.5, scout: .5, gun: 1, aad: .7 }, t: ['tank', 'mech', 'exo', 'gun', 'arty', 'aad', 'td', 'logi', 'stf', 'mlrs'] },
  tech: { u: { mech: 3, exo: 2, stf: 2, asf: 1.5, aad: 1.5, tank: 2, arty: 2, uav: .5 }, t: ['grid', 'asf', 'stf', 'aad', 'mech', 'tank', 'arty', 'field', 'uav', 'mlrs', 'msl', 'bmb'] },
  econ: { u: { exo: 4, mech: 2, td: 1.5, aad: 1, arty: 1.5, tank: 1.5 }, t: ['grid', 'civic', 'exo', 'mech', 'td', 'aad', 'arty', 'tank', 'field', 'asf'] },
  sea: { u: { cor: 1.5, dst: 1.5, mar: 3, mech: 2, exo: 2, cru: 1, sub: 1, stf: 1 }, t: ['mar', 'dst', 'cor', 'sub', 'stf', 'cru', 'mech', 'exo', 'tank', 'aad', 'car'] },
  turtle: { u: { exo: 4, td: 3, aad: 2, arty: 3, mech: 1.5, asf: 1 }, t: ['td', 'exo', 'aad', 'arty', 'field', 'civic', 'grid', 'asf', 'mech', 'mlrs'] },
};
export function aiInit(s, n) {
  const sea = [...s.np[n.c]].some(i => s.W.P[i].coast && s.W.P[i].city), k = ['rush', 'tech', 'econ', 'turtle', 'rush', sea ? 'sea' : 'tech'];
  n.ai = { s: k[Math.floor(s.r() * k.length)], ag: Math.min(1, .15 + s.r() * s.r() * .95), dd: 0, mk: 0 }; if ((s.W.byC[n.c] || []).filter(i => s.W.P[i].city).length < 3) n.ai.ag *= .25; n.nx = 30 + Math.floor(s.r() * 360 / 5) * 5;
}
export const ustr = (u) => { const U = UNITS[u.k]; return Math.sqrt((U.a[0] + U.a[1] + U.d[0] + U.d[1]) / 2 * mkMul(u.m) * u.h); };
export const astr = a => a.u.reduce((x, u) => x + ustr(u), 0) * Math.min(1, 14 / Math.max(10, a.u.length));
export function power(s, c) { let p = 4; for (const id of s.na[c]) p += s.S.arm[id].u.reduce((x, u) => x + ustr(u), 0); return p; }

export function aiThink(s, c, n) {
  if (!n.ai) aiInit(s, n); const S = s.S, E = (s.warSet[c] || []).filter(x => x !== 'REB'), w = E.length > 0;
  n.nx = S.t + (w ? 90 : 240) + Math.floor(s.r() * 12) * 5; economy(s, c, n, w); military(s, c, n, E); if (S.t - n.ai.dd >= DAY) { n.ai.dd = S.t; diplomacy(s, c, n, E); }
}
function economy(s, c, n, w) {
  const S = s.S, st = STR[n.ai.s], cs = [...s.np[c]].filter(i => s.W.P[i].city), home = cs.filter(i => s.W.P[i].home === c || S.prov[i].a);
  if (n.rq.length < 2) for (const k of [...st.t, ...Object.keys(CIV), 'exo', 'mech', 'tank', 'cor']) { if (['dst', 'cor', 'cru', 'sub', 'car', 'mar'].includes(k) && !cs.some(i => s.W.P[i].coast)) continue; const t = s.tinfo(c, k); if (t.lv > (s.day > 12 ? 3 : s.day > 6 ? 2 : 1) + (CIV[k] ? 1 : 0)) continue; if (!s.canRes(c, k) && s.can(n, t.c, w ? 1.6 : 1.15)) { s.cmd(c, { c: 'research', k }); if (n.rq.length >= 2) break; } }
  // construction
  const want = i => { const b = S.prov[i].b, p = s.W.P[i], o = []; const top = i === n.cap || home.indexOf(i) < 2; o.push(['fab', 1]); if (top) o.push(['foundry', 2]); o.push(['muster', n.ai.s === 'sea' ? 2 : 1]); if (top && n.ai.s !== 'econ') o.push(['aero', 2]); if (p.coast && (n.ai.s === 'sea' || home.indexOf(i) < 1)) o.push(['yard', n.ai.s === 'sea' ? 3 : 1]); if (n.ai.s === 'turtle') o.push(['shelter', 2]); if (n.ai.s === 'econ' || n.ai.s === 'tech') o.push(['lab', 1], ['recruit', 1]); o.push(['fab', 3], ['foundry', top ? 3 : 1], ['recruit', 2], ['shelter', 1], ['clinic', 1], ['fab', 5]); if (n.ai.s === 'tech' && s.day > 9) o.push(['launch', 1], ['aero', 4]); return o.find(([k, l]) => (b[k] || 0) < l && !s.canBuild(c, i, k)); };
  let nb = 0; for (const i of home) { if (S.prov[i].q.length || nb > 2) continue; const q = want(i); if (!q) continue; const lv = (S.prov[i].b[q[0]] || 0) + 1; if (s.can(n, s.bcost(q[0], lv), w ? 1.8 : 1.1)) { s.cmd(c, { c: 'build', i, k: q[0] }); nb++; } }
  for (const i of cs) if (s.W.P[i].home !== c && !S.prov[i].a && S.prov[i].m >= 40 && !S.prov[i].q.length && s.W.P[i].vp > 5 && n.res[0] > 9000 && n.res[3] > 5000) { s.cmd(c, { c: 'annex', i }); break; }
  if (n.res[0] > 6000) for (const i of s.np[c]) { const p = s.W.P[i]; if (p.dep && !p.city && !S.prov[i].b.extract && !S.prov[i].q.length && p.home === c) { if (s.can(n, s.bcost('extract', 1), 2.5)) s.cmd(c, { c: 'build', i, k: 'extract' }); break; } }
  // mobilization: keep upkeep below income and field a balanced mix
  let have = {}, tot = 0; for (const id of s.na[c]) for (const u of S.arm[id].u) { have[u.k] = (have[u.k] || 0) + 1; tot++; }
  const inc = s.inc[c], up = s.upk[c], cap = 3 + home.length * (w ? 7 : 4 + n.ai.ag * 2) + Math.min(40, s.day) * home.length * .3;
  if (tot < cap) for (const i of home) {
    if (S.prov[i].mq.length) continue; let best = null, bs = 1e9; for (const k in st.u) { if (s.canMob(c, i, k)) continue; const co = s.ucost(c, k); if (!s.can(n, co, 1.05)) continue; let ok = 1; for (let r = 0; r < NR; r++) if (co[r] && inc[r] > 0 && up[r] + co[r] * .045 > inc[r] * (w ? .95 : .7)) ok = 0; if (!ok) continue; const f = (have[k] || 0) / st.u[k] + s.r() * .4; if (f < bs) { bs = f; best = k; } }
    if (best) { s.cmd(c, { c: 'mob', i, k: best }); have[best] = (have[best] || 0) + 1; if (++tot >= cap) break; }
  }
  // exchange, twice a day
  if (S.t - n.ai.mk > DAY / 2) {
    n.ai.mk = S.t; const day = r => Math.max(60, inc[r]); for (let r = 1; r < NR; r++) { if (r === 3) continue; const net = inc[r] - up[r]; if (n.res[r] > day(r) * 4 + 1200 && S.offers.filter(o => o.o === c).length < 3 && S.offers.length < 260) s.cmd(c, { c: 'sell', r, amt: Math.min(1500, Math.floor(n.res[r] * .3 / 50) * 50), price: Math.round(BASE_PRICE[r] * (.85 + s.r() * .5) * 100) / 100 }); else if (n.res[r] < day(r) * 1.6 && n.res[0] > 2500) { const o = S.offers.filter(o => o.r === r && o.o !== c && !s.war(c, o.o)).sort((a, b) => a.price - b.price)[0]; if (o && o.price < BASE_PRICE[r] * 2.2) s.cmd(c, { c: 'buy', id: o.id, amt: Math.min(o.amt, Math.floor(n.res[0] * .25 / o.price)) }); } }
  }
}
function military(s, c, n, E) {
  const S = s.S, W = s.W, NP = W.NP, mine = [...s.na[c]].map(i => S.arm[i]); const foes = new Set(E); foes.add('REB');
  const land = mine.filter(a => a.dom === 'land' && !a.lift && a.to < 0 && !a.fight && a.n < NP); const done = new Set();
  for (const a of land) { if (done.has(a.id) || !S.arm[a.id]) continue; for (const b of land) if (b !== a && S.arm[b.id] && !done.has(b.id) && s.same(a, b) && a.u.length + b.u.length <= 10) { s.cmd(c, { c: 'merge', id: a.id, ids: [b.id] }); done.add(b.id); } }
  // targets next door
  const est = new Map(), strAt = v => { if (est.has(v)) return est.get(v); let x = 0; for (const id of s.at.get(v) || []) { const a = S.arm[id]; if (a.dom === 'land' && foes.has(a.o) && !a.lift) x += astr(a); } const p = S.prov[v]; x *= 1 + .06 * ((p.b.shelter || 0) + (p.b.outpost || 0)) + (W.P[v].city ? .25 : .1); est.set(v, x); return x; };
  const T = new Map(), threat = new Map(); if (E.length || s.na.REB.size) for (const i of s.np[c]) for (const [v] of W.adj[i]) { if (v >= NP) continue; const o = S.prov[v].o; if (o === c || !foes.has(o)) continue; const p = W.P[v]; if (!T.has(v)) T.set(v, (p.city ? p.vp * 3 : 1.4) + (p.home === c ? 6 : 0) + (S.nat[o].cap === v ? 6 : 0)); const x = strAt(v); if (x) threat.set(i, (threat.get(i) || 0) + x); }
  for (const e of E) for (const id of s.na[e]) { const a = S.arm[id]; if (a.dom === 'land' && a.to >= 0 && a.to < NP && S.prov[a.to].o === c) threat.set(a.to, (threat.get(a.to) || 0) + astr(a)); }
  const claim = new Map(); for (const a of mine) if (a.dom === 'land' && a.to >= 0) { const g = a.path && a.path.length ? a.path[a.path.length - 1] : a.to; claim.set(g, (claim.get(g) || 0) + astr(a)); }
  const idle = land.filter(a => S.arm[a.id]).sort((a, b) => astr(b) - astr(a)); let calls = 0; const tk = [...T.keys()], front = i => tk.some(v => vdist(W.V[v], W.V[i]) < 420);
  if ((T.size || threat.size) && idle.length) {
    const lead = idle.find(a => a.u.some(u => UNITS[u.k].cap)) || idle[0], tot = idle.reduce((x, a) => x + astr(a), 0); let star = -1, ss = 0; for (const [v, val] of T) { const z = val / (1 + vdist(W.V[v], W.V[lead.n]) / 500) / (1 + strAt(v) / Math.max(1, tot * .5)); if (z > ss) { ss = z; star = v; } }
    let rally = -1, rd = 1e9; if (star >= 0) for (const [i, , k] of W.adj[star]) if (i < NP && k === 0 && S.prov[i].o === c) { const d = vdist(W.V[i], W.V[lead.n]) - (W.P[i].city ? 150 : 0); if (d < rd) { rd = d; rally = i; } } if (n.ai.ral >= 0 && S.prov[n.ai.ral].o === c && W.adj[n.ai.ral].some(e => T.has(e[0])) && s.r() < .8) rally = n.ai.ral; n.ai.ral = rally;
    for (const a of idle) {
      if (calls > 9) break; if (!S.arm[a.id]) continue; const here = W.P[a.n], q = astr(a), hp = a.u.reduce((x, u) => x + u.h, 0) / a.u.reduce((x, u) => x + s.maxHp(c, u.k, u.m), 0), th = threat.get(a.n) || 0, cap = a.u.some(u => UNITS[u.k].cap), others = [...(s.at.get(a.n) || [])].some(id => id !== a.id && S.arm[id].o === c && S.arm[id].dom === 'land' && S.arm[id].to < 0), post = here.city && !others && (a.n === n.cap || front(a.n) || here.home !== c && S.prov[a.n].m < 45);
      if (hp < .45) { if (here.city) continue; let b = -1, bd = 1e9; for (const i of s.np[c]) if (W.P[i].city) { const d = vdist(W.V[i], W.V[a.n]); if (d < bd) { bd = d; b = i; } } if (b >= 0) { s.cmd(c, { c: 'move', id: a.id, to: b }); calls++; } continue; }
      let best = -1, bs = 0; for (const [i, x] of threat) { const p = W.P[i]; if (!p.city || i === a.n) continue; const g = [...(s.at.get(i) || [])].reduce((z, id) => z + (S.arm[id].o === c ? astr(S.arm[id]) : 0), 0) + (claim.get(i) || 0); if (g > x) continue; const v = p.vp * 3 / (1 + vdist(W.V[i], W.V[a.n]) / 300); if (v > bs) { bs = v; best = i; } }
      if (cap && hp > .55) for (const [v, val] of T) { const x = strAt(v), cl = claim.get(v) || 0; if (x ? q + cl < x * (n.ai.s === 'turtle' ? 1.5 : 1.2) + 1 : cl > 0) continue; if (post && th > q * .6 && !W.adj[a.n].some(e => e[0] === v)) continue; const z = val / (1 + vdist(W.V[v], W.V[a.n]) / 260) * (1 + s.r() * .3); if (z > bs) { bs = z; best = v; } }
      if (best < 0) { if (post && a.u.length < 3) continue; if (rally < 0 || a.n === rally || vdist(W.V[rally], W.V[a.n]) > 3500) continue; best = rally; }
      if (post) { if (a.u.length < 3) { if (a.n === n.cap || th) continue; } else { const k = a.u.find(u => u.k === 'exo') || a.u.find(u => UNITS[u.k].cap && a.u.filter(z => UNITS[z.k].cap).length > 1); if (k) s.cmd(c, { c: 'split', id: a.id, pick: a.n === n.cap && a.u.length > 6 ? { [k.k]: 3 } : { [k.k]: 1 } }); } }
      const r = s.cmd(c, { c: 'move', id: a.id, to: best }); calls++; if (r.ok && best !== rally) claim.set(best, (claim.get(best) || 0) + astr(a));
    }
  }
  // overseas landings when the enemy is out of reach by land
  if (E.length && calls < 3 && (n.ai.ag > .45 || n.ai.s === 'sea')) { const far = E.filter(e => ![...T.keys()].some(v => S.prov[v].o === e)); if (far.length && s.r() < .35 && !mine.some(a => a.dom === 'land' && a.n >= NP)) { const a = idle.find(a => S.arm[a.id] && a.to < 0 && a.u.length >= 4 && a.u.some(u => UNITS[u.k].cap) && a.n !== n.cap); if (a) { let b = -1, bs = 0; for (const v of s.np[far[0]]) { const p = W.P[v]; if (!p.coast) continue; const d = vdist(W.V[v], W.V[a.n]); if (d > 4500 || strAt(v) * 1.6 > astr(a)) continue; const z = p.vp / (1 + d / 900); if (z > bs) { bs = z; b = v; } } if (b >= 0) s.cmd(c, { c: 'move', id: a.id, to: b }); } } }
  // aircraft, ships and missiles
  if (E.length) for (const a of mine) {
    if (!S.arm[a.id] || s.r() < .3) continue; const p = s.pos(a); if (a.air) {
      if (a.air.s !== 'base' || a.air.rdy > S.t) continue; const rg = a.dom === 'msl' ? UNITS[a.u[0].k].rng : s.airRange(a); if (a.u[0].k === 'sat') continue;
      if (a.u.some(u => u.k === 'asf' || u.k === 'uav') && a.dom === 'air') { let f = null; for (const b of mine) if (S.arm[b.id] && b.fight && vdist(s.pos(b), p) < rg) { f = b; break; } const at = f ? (f.n < NP ? f.n : -1) : [...threat.keys()].find(i => vdist(W.V[i], p) < rg) ?? -1; if (at >= 0) s.cmd(c, { c: 'fly', id: a.id, m: 'patrol', to: at }); continue; }
      let t = null, ts = 0; for (const e of E) for (const id of s.na[e]) { const b = S.arm[id]; if (b.air || b.lift) continue; const d = vdist(s.pos(b), p); if (d > rg * .95 || s.hidden(b, c)) continue; const near = b.fight ? 4 : b.to >= 0 && b.to < NP && S.prov[b.to].o === c ? 3 : T.has(b.n) ? 2 : .4; if (a.dom === 'msl' && b.u.length < 4) continue; const z = near * Math.min(8, b.u.length) * (b.u.some(u => UNITS[u.k].aa) ? .5 : 1); if (z > ts) { ts = z; t = b; } } if (t) s.cmd(c, { c: 'fly', id: a.id, m: 'strike', tid: t.id });
    } else if (a.dom === 'sea' && a.to < 0 && !a.fight) {
      const q = a.u.reduce((x, u) => x + UNITS[u.k].hp * u.h / 20, 0); let t = null, ts = 1e9; for (const e of E) for (const id of s.na[e]) { const b = S.arm[id]; if (b.n < NP || b.air || s.hidden(b, c)) continue; const d = vdist(s.pos(b), p); if (d > 1800 || b.dom === 'sea' && b.u.reduce((x, u) => x + UNITS[u.k].hp * u.h / 20, 0) > q * 1.1) continue; if (d < ts) { ts = d; t = b; } }
      if (t) { s.cmd(c, { c: 'attack', id: a.id, tid: t.id }); continue; } if (a.u.some(u => UNITS[u.k].range > 200) && s.r() < .4) { let b = -1, bd = 3000; for (const e of E) for (const v of s.np[e]) if (W.P[v].coast && W.P[v].city) { const d = vdist(W.V[v], p); if (d < bd) { bd = d; b = v; } } if (b >= 0) { const e = W.adj[b].find(e => e[2] === 2); if (e && a.n !== e[0]) s.cmd(c, { c: 'move', id: a.id, node: e[0] }); } }
    }
  }
}
function diplomacy(s, c, n, E) {
  const S = s.S, W = s.W, me = power(s, c), D = DIFF[S.cfg.diff];
  for (const e of E) { const q = s.dip(c, e), dur = (S.t - q.since) / DAY, his = power(s, e), idle = (S.t - (q.last || q.since)) / DAY; let p = 0; if (his > me * 1.6) p = .35; if (idle > 2.5) p += .3; if (dur > 9) p += .15; if (n.res[0] < 800) p += .15; if (dur > 1 && s.r() < p) s.cmd(c, { c: 'propose', to: e, k: 'peace' }); }
  const nb = new Map(); for (const i of s.np[c]) for (const [v, , k] of W.adj[i]) if (v < W.NP && S.prov[v].o !== c && S.prov[v].o !== 'REB') nb.set(S.prov[v].o, (nb.get(S.prov[v].o) || 0) + 1);
  // neighbors drift toward friendship or friction
  for (const o of nb.keys()) if (!s.war(c, o)) s.rel(c, o, (s.r() - .42 - n.ai.ag * .15) * 9); 
  let sea = 0; if (nb.size < 2 || n.ai.s === 'sea') for (let z = 0; z < 5; z++) { const cs = Object.keys(W.C), o = cs[Math.floor(s.r() * cs.length)]; if (o !== c && S.nat[o].alive && vdist(W.V[S.nat[o].cap], W.V[n.cap]) < 2600 && [...s.np[o]].some(i => W.P[i].coast)) { nb.set(o, 1); sea++; } }
  const worldWars = Object.values(S.dip).filter(q => q.war).length;
  if (s.day >= 2 && E.length === 0 && worldWars < 8 + s.day * 1.2) {
    let best = null, bs = 0; for (const o of nb.keys()) { const T = S.nat[o], q = s.dip(c, o); if (!T.alive || s.ally(c, o) || q.war || q.truce > S.t || q.rel > 22) continue; let his = power(s, o); if (T.coal) for (const m of S.coal[T.coal].m) if (m !== o) his += power(s, m) * .45; const ratio = me / his; if (ratio < 1.15) continue; let z = n.ai.ag * (Math.min(3, ratio) - .8) * (1 - q.rel / 45); if (T.hu) { if (s.day <= D.grace || (S.lastHit || 0) > S.t - 2 * DAY) continue; z *= D.aggr * .8; } if (z > bs) { bs = z; best = o; } }
    if (best && s.r() < bs * .13) { if (S.nat[best].hu) { S.lastHit = S.t; s.note(best, c, ['Your border garrisons are thin and our patience is thinner. Consider this formal notice.', 'We asked for guarantees and received silence. Our formations are already moving.', 'This is not personal. Your cities are simply where our future lies.'][Math.floor(s.r() * 3)]); } s.cmd(c, { c: 'war', to: best }); }
  }
  if (s.day >= 2 && s.r() < .12) { const o = [...nb.keys()].find(o => { const T = S.nat[o]; return T.alive && !s.war(c, o) && s.dip(c, o).rel > 18; }); if (o) { const T = S.nat[o]; if (T.hu) { if (!T.coal && !n.coal && s.r() < .3) s.cmd(c, { c: 'propose', to: o, k: 'coal' }); else if (!s.dip(c, o).row[o]) s.cmd(c, { c: 'propose', to: o, k: s.r() < .5 ? 'row' : 'intel' }); } else if (!T.coal && (!n.coal || S.coal[n.coal].m.length < 3)) s.cmd(c, { c: 'propose', to: o, k: 'coal' }); } }
  for (const h in S.nat) if (S.nat[h].hu && s.r() < .012 && !s.war(c, h) && S.nat[h].alive) { const mx = [1, 2, 4, 5, 6].sort((a, b) => n.res[b] - n.res[a]), g = mx[0], w = mx[4]; if (n.res[g] > 1500) { const give = Array(NR).fill(0), want = Array(NR).fill(0); give[g] = 600; want[w] = Math.round(600 * BASE_PRICE[g] / BASE_PRICE[w] * (.8 + s.r() * .3) / 10) * 10; s.cmd(c, { c: 'propose', to: h, k: 'trade', give, want }); } break; }
}
const val = v => v.reduce((x, q, r) => x + q * (r === 3 ? 1.8 : BASE_PRICE[r] || 1), 0);
export function aiAnswer(s, p) {
  const S = s.S, me = p.to, o = p.f, q = s.dip(me, o), n = S.nat[me], a = power(s, me), b = power(s, o);
  if (p.k === 'peace') { const dur = (S.t - q.since) / DAY; if (dur < .5) return false; let v = (b / a - .9) * .8 + dur * .06 - n.ai.ag * .3 + (E(s, me) > 1 ? .25 : 0) + (n.res[0] < 1500 ? .2 : 0); return s.r() < v; }
  if (p.k === 'trade') return s.can(n, p.want, 1.3) && val(p.give) >= val(p.want) * (1.12 - q.rel / 300);
  if (p.k === 'row') return q.rel >= 8 || q.rel > -5 && s.r() < .35; if (p.k === 'intel') return q.rel >= 20 || q.rel > 5 && s.r() < .25;
  if (p.k === 'coal') { if (n.coal) return false; const c = S.coal[S.nat[o].coal]; if (!c || c.m.length >= COAL_MAX) return false; const threat = E(s, me) ? 12 : 0; return q.rel + threat + (b > a ? 6 : -4) + s.r() * 14 > 26; }
  return false;
}
const E = (s, c) => (s.warSet[c] || []).filter(x => x !== 'REB').length;
// Chat understands a handful of plain intents and says so honestly when it does not.
export function aiChat(s, me, o, x) {
  const q = s.dip(me, o), t = x.toLowerCase(), cold = q.rel < -15, warm = q.rel > 20, say = m => s.note(o, me, m), pick = a => a[Math.floor(s.r() * a.length)];
  if (s.war(me, o)) return say(/peace|truce|cease|stop|end/.test(t) ? 'Put it in writing. Send a formal peace proposal and our council will vote on it.' : pick(['We have nothing to discuss while your formations are in the field.', 'Save your breath for your garrison commanders.']));
  if (/coalition|alliance|ally|allies|join/.test(t)) return say(warm ? 'We are listening. Send a coalition invitation.' : cold ? 'After how your government has behaved? No.' : 'Trust comes first. Open your borders, trade with us, and ask again in a few days.');
  if (/trade|sell|buy|deal|alloy|deuterium|provision|processor|rare/.test(t)) return say('Our trade office reads every proposal. Fair terms get a quick yes, and generous ones are remembered.');
  if (/right of way|passage|border|cross|intel|sensor|share/.test(t)) return say(warm ? 'We could agree to that. Send the formal request.' : 'Perhaps. A treaty request will get you a clear answer.');
  if (/threat|attack|destroy|surrender|invade|war/.test(t)) { s.rel(me, o, -6); return say(pick(['Your words have been recorded and passed to our general staff.', 'Careful. We have read threats like that before, and we are still here.'])); }
  if (/thank|friend|respect|good|great|hello|hi\b|hey|greet/.test(t)) { if ((q.nice || 0) < S_day(s)) { q.nice = S_day(s); s.rel(me, o, 3); } return say(cold ? 'Courtesy is a start. Actions would be better.' : pick(['Well met. These are hard years to be a good neighbor in, so we value it.', 'Our people send their regards to yours.'])); }
  say('Our translators passed that along. For anything binding, send a treaty, trade or coalition proposal.');
}
const S_day = s => s.day;
