// Static world graph shared by simulation and renderer.
const R = 6371, D = Math.PI / 180;
export const vec = (lo, la) => { const c = Math.cos(la * D); return [c * Math.cos(lo * D), Math.sin(la * D), -c * Math.sin(lo * D)]; };
export const unvec = v => [Math.atan2(-v[2], v[0]) / D, Math.asin(Math.max(-1, Math.min(1, v[1]))) / D];
export const vdist = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x * x + y * y + z * z) / 2)); };
export function slerp(a, b, f) {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(dot);
  if (w < 1e-7) return a.slice(); if (Math.PI - w < 1e-4) return f < .5 ? a.slice() : b.slice();
  const s = Math.sin(w), p = Math.sin((1 - f) * w) / s, q = Math.sin(f * w) / s;
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}
export function buildWorld(w) {
  const P = w.provinces.map((r, i) => ({ i, name: r[0], home: r[1], lon: r[2], lat: r[3], terr: r[4], area: r[5], coast: r[6], dep: r[7], city: r[8] || null, pop: r[9] || 0, cap: r[10] || 0 }));
  const NP = P.length, NN = NP + w.sea.length, lon = new Float32Array(NN), lat = new Float32Array(NN), V = new Array(NN);
  P.forEach((p, i) => { lon[i] = p.lon; lat[i] = p.lat; }); w.sea.forEach((s, i) => { lon[NP + i] = s[0]; lat[NP + i] = s[1]; });
  for (let i = 0; i < NN; i++) V[i] = vec(lon[i], lat[i]);
  const adj = Array.from({ length: NN }, () => []);
  const link = (a, b, k) => { const d = Math.max(8, vdist(V[a], V[b])); adj[a].push([b, d, k]); adj[b].push([a, d, k]); };
  for (const [a, b] of w.adj) link(a, b, 0);           // land
  for (const [a, b] of w.seaAdj) link(NP + a, NP + b, 1); // sea
  for (const [a, b] of w.ports) link(a, NP + b, 2);      // shoreline
  const byC = {}; P.forEach(p => (byC[p.home] ||= []).push(p.i));
  // victory points and resource specialities
  for (const c in byC) {
    const cs = byC[c].filter(i => P[i].city).sort((a, b) => P[b].cap - P[a].cap || P[b].pop - P[a].pop);
    cs.forEach((i, k) => { P[i].main = [1, 2, 4, 5, 6][k % 5]; P[i].rank = k; });
  }
  for (const p of P) p.vp = p.city ? Math.round(3 + Math.min(6, Math.max(0, Math.log2((p.pop || 1) / 2e5))) + (p.cap ? 3 : 0)) : 1;
  return { C: w.countries, P, NP, NN, lon, lat, V, adj, byC };
}
