// Reads the game's own .glb files (quantised, one primitive per mesh) into plain geometries keyed by mesh name.
import * as T from '../lib/three.module.min.js';
const TY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SZ = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export async function glb(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await r.arrayBuffer(), d = new DataView(b); if (d.getUint32(0, true) !== 0x46546C67) throw new Error('not a glb'); const n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), base = 28 + n;
  const acc = (i, k) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], C = TY[a.componentType], s = SZ[a.type], z = C.BYTES_PER_ELEMENT, st = v.byteStride || s * z, o = base + v.byteOffset + (a.byteOffset || 0), out = new C(a.count * (k || s)); const src = new C(b, o, Math.floor((v.byteLength - (a.byteOffset || 0)) / z)); for (let e = 0; e < a.count; e++) for (let c = 0; c < (k || s); c++) out[e * (k || s) + c] = src[e * st / z + c]; return out; }, o = {};
  for (const nd of j.nodes) { const p = j.meshes[nd.mesh].primitives[0], A = p.attributes, g = new T.BufferGeometry(), q = acc(A.POSITION), f = new Float32Array(q.length), s = nd.scale[0] / 32767; for (let i = 0; i < q.length; i++) f[i] = q[i] * s; g.setAttribute('position', new T.BufferAttribute(f, 3)); g.setAttribute('normal', new T.BufferAttribute(acc(A.NORMAL), 3, true)); g.setAttribute('acol', new T.BufferAttribute(acc(A.COLOR_0), 4, true)); g.setAttribute('surf', new T.BufferAttribute(new Float32Array(acc(A._SURF, 2)), 2)); g.setIndex(new T.BufferAttribute(acc(p.indices), 1)); o[nd.name] = g; }
  return o;
}
