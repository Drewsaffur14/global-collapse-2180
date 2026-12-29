// What one nation is allowed to know. Both the local worker and the server send only this to a player.
import { UNITS } from './rules.js';
import { vec, unvec } from './geo.js';
const ch = km => { const c = 2 * Math.sin(km / 12742); return c * c; };
export function viewFor(s, o, mem) { // mem holds per-client cursors
  const S = s.S, W = s.W, n = S.nat[o], full = !mem.pv; const out = { t: S.t, id: S.id, me: o };
  // provinces that changed since this client last heard
  const P = []; for (let i = 0; i < W.NP; i++) if (s.pv[i] > (mem.pv || 0)) { const p = S.prov[i]; P.push(s.intel(p.o, o) ? [i, p.o, Math.round(p.m * 10) / 10, p.b, p.q.map(q => [q.k, q.end, q.dur]), p.mq.map(q => [q.k, q.end, q.dur]), p.a] : [i, p.o]); } mem.pv = s.pver; out.P = P;
  // sensor picture
  const src = [], see = Object.keys(S.nat).filter(c => c !== 'REB' && S.nat[c].alive && s.intel(c, o)); if (!see.includes(o)) see.push(o);
  for (const c of see) { for (const i of s.np[c]) src.push([W.V[i], ch(W.P[i].city ? 230 : 140), ch(W.P[i].city ? 230 : 140), 0]); for (const id of s.na[c]) { const a = S.arm[id]; let sg = 0, rd = 0, dt = 0; for (const u of a.u) { const U = UNITS[u.k]; sg = Math.max(sg, U.sight || 0); rd = Math.max(rd, U.radar || 0); dt = Math.max(dt, U.detect || 0); } src.push([s.pos(a), ch(sg), ch(Math.max(rd, sg)), ch(dt)]); } }
  for (const q of S.sats) if (see.includes(q.o)) src.push([vec(q.lon, q.lat), ch(q.r), ch(q.r), ch(q.r * .5)]);
  const A = []; for (const id in S.arm) {
    const a = S.arm[id], own = a.o === o, fr = see.includes(a.o); let lv = own ? 3 : fr ? 2 : 0; if (!lv) { const p = s.pos(a), st = a.u.every(u => UNITS[u.k].stealth || UNITS[u.k].hidden) && !a.fight; for (const q of src) { const v = q[0], d = (p[0] - v[0]) ** 2 + (p[1] - v[1]) ** 2 + (p[2] - v[2]) ** 2; if (d < (st ? q[3] : q[1])) { lv = 2; break; } if (!st && d < q[2]) lv = 1; } } if (!lv) continue;
    const e = { id: a.id, o: a.o, dom: a.dom, n: a.n, lv }; if (a.to >= 0) { e.to = a.to; e.f = a.d / a.L; e.leg = a.hold || a.fight ? 0 : (a._m && a._e === a.to ? a._m : s.legMin(a, a.n, s.edge(a.n, a.to), s.speed(a))); } if (a.fight) e.fight = 1; if (a.cv) e.cv = a.cv; if (a.lift) e.lift = a.lift;
    if (a.air) { const q = a.air; e.air = { s: q.s, t0: q.t0, t1: q.t1, rdy: q.rdy, end: q.end }; if (q.s !== 'base') { e.air.p = q.p; e.air.f = q.f; } } if (lv === 1) { e.c = a.u.length > 6 ? 3 : a.u.length > 2 ? 2 : 1; A.push(e); continue; }
    e.nm = s.nameOf(a); e.u = a.u.map(u => [u.k, u.m, Math.round(u.h * 10) / 10, s.maxHp(a.o, u.k, u.m)]); if (S.t - (a.shot ?? -99) < 30) e.shot = 1; if (own) { e.path = a.path; if (a.hold) e.hold = 1; e.eta = a.to >= 0 && !a.hold ? s.eta(a) : 0; e.spd = Math.round(s.speed(a)); e.rng = a.air ? (a.dom === 'msl' ? UNITS[a.u[0].k].rng : s.airRange(a)) : s.rangeOf(a); if (a.ff) e.ff = 1; } A.push(e);
  } out.A = A;
  out.N = Object.keys(W.C).map(c => { const m = S.nat[c], q = s.dipq(o, c); return [c, m.alive, m.vp, m.coal, m.hu ? m.hu.n || 'Commander' : 0, q ? Math.round(q.rel) : 0, q && q.war ? 1 : 0, q ? (q.row[c] ? 1 : 0) + (q.row[o] ? 2 : 0) + (q.intel[c] ? 4 : 0) + (q.intel[o] ? 8 : 0) : 0, q && q.truce > S.t ? q.truce : 0, (s.warSet[c] || []).filter(x => x !== 'REB')]; });
  out.M = { res: n.res.map(v => Math.floor(v)), inc: s.inc[o], upk: s.upk[o], tech: n.tech, civ: n.civ, rq: n.rq.map(q => [q.k, q.end, q.dur]), doc: n.doc, docL: n.docL, cap: n.cap, coal: n.coal, vp: n.vp, short: n.short, cas: n.cas, st: n.st, alive: n.alive, labs: s.labs(o) };
  out.C = S.coal; out.O = S.offers; out.R = S.props.filter(p => p.f === o || p.to === o); out.S = S.sats.filter(q => see.includes(q.o)); out.F = S.fly.filter(f => f.k === 'msl' && (f.o === o || f.v === o)); out.over = S.over; out.B = Object.values(S.bat).map(b => [b.a, b.d, b.nx]);
  if (full) { out.cfg = S.cfg; out.nm = S.name; out.hist = S.hist; }
  out.W = S.news.filter(x => x.id > (mem.w || 0) && (full || 1)); if (S.news.length) mem.w = S.news[S.news.length - 1].id; const ck = n.coal && '#' + n.coal; out.X = S.msgs.filter(x => x.id > (mem.x || 0) && (x.f === o || x.to === o || x.to === ck)); if (S.msgs.length) mem.x = S.msgs[S.msgs.length - 1].id; out.L = (n.log || []).filter(x => x.id > (mem.l || 0)); if (out.L.length) mem.l = out.L[out.L.length - 1].id;
  out.E = (S.fx || []).filter(f => f.t > (mem.f ?? S.t - 10)).filter(f => { const p = vec(f.lon, f.lat); return f.k === 'orb' || f.k === 'big' || src.some(q => (p[0] - q[0][0]) ** 2 + (p[1] - q[0][1]) ** 2 + (p[2] - q[0][2]) ** 2 < q[2] * 1.6); }); mem.f = S.t; return out;
}
export const saveText = S => JSON.stringify(S, (k, v) => k[0] === '_' || k === 'fx' ? undefined : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);
