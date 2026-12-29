"""Hard-surface modelling kit on Blender's bmesh. +Z forward, +Y up, about one unit long."""
import bpy, bmesh, math, random, json, struct
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
PI = math.pi
# name: (surface id, colour, takes nation tint)   7 plating 8 gunmetal 9 concrete 10 facade 4 rock 5 snow 20 glass 21 light 22 rubber
MAT = dict(hull=(7, 0xb9c0bf, 1), hull2=(7, 0x8d9594, 1), grey=(7, 0x8a9293, 0), dark=(8, 0x4a5255, 0), steel=(8, 0x8f9799, 0), black=(8, 0x1d2224, 0), rubber=(22, 0x26292a, 0), glass=(20, 0x1a343d, 0), glow=(21, 0x9ff3e4, 0), hot=(21, 0xff7a38, 0), lamp=(21, 0xfff0c8, 0), white=(7, 0xe4e8e6, 0), con=(9, 0xb9b2a4, 0), con2=(9, 0x8e8a80, 0), fac=(10, 0xffffff, 0), fac2=(10, 0xdcebee, 0), fac3=(10, 0xf4e8d6, 0), deck=(8, 0x565e61, 0), sand=(9, 0xb39d74, 0), wood=(9, 0x6b5138, 0), rock=(4, 0xa09484, 0), snow=(5, 0xf2f5f6, 0), cloth=(9, 0x5d6350, 1), orange=(7, 0xd9632e, 0))
KEYS = list(MAT)
class Kit:
    def __init__(s): s.bm = bmesh.new(); s.lay = s.bm.faces.layers.int.new('m'); s.seed = random.Random(7)
    def _fin(s, geom_faces, mat, M=None, bev=0, seg=1):
        fs = [f for f in geom_faces if f.is_valid]; vs = list({v for f in fs for v in f.verts})
        for f in fs: f[s.lay] = KEYS.index(mat)
        if bev:
            es = [e for e in {e for f in fs for e in f.edges} if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            r = bmesh.ops.bevel(s.bm, geom=es, offset=bev, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True); fs = list({f for f in fs if f.is_valid} | set(r['faces'])); vs = list({v for f in fs for v in f.verts})
        if M is not None: bmesh.ops.transform(s.bm, matrix=M, verts=vs)
        for f in fs: f[s.lay] = KEYS.index(mat)
        return fs
    def M(s, x=0, y=0, z=0, rx=0, ry=0, rz=0, sc=None): m = Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4(); return m @ Matrix.Diagonal((*sc, 1)) if sc else m
    def box(s, w, h, l, x, y, z, mat='hull', b=.006, rx=0, ry=0, rz=0, seg=1):
        v = [s.bm.verts.new((a * w / 2, c * h / 2, d * l / 2)) for a in (-1, 1) for c in (-1, 1) for d in (-1, 1)]; F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        s._fin([s.bm.faces.new([v[i] for i in f]) for f in F], mat, s.M(x, y, z, rx, ry, rz), min(b, w * .3, h * .3, l * .3), seg); return s
    def loft(s, rings, mat='hull', cap=True, M=None, bev=0):  # rings: lists of equal length of 3D points
        R = [[s.bm.verts.new(p) for p in r] for r in rings]; n = len(R[0]); fs = []
        for a, b in zip(R, R[1:]):
            for i in range(n): fs.append(s.bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])))
        if cap: fs += [s.bm.faces.new(R[0][::-1]), s.bm.faces.new(R[-1])]
        bmesh.ops.recalc_face_normals(s.bm, faces=fs); s._fin(fs, mat, M, bev); return s
    def cyl(s, r1, r2, h, x, y, z, mat='dark', ax='y', n=14, b=0, rx=0, ry=0, rz=0):
        ring = lambda r, t: [((r * math.cos(2 * PI * i / n)), t, r * math.sin(2 * PI * i / n)) for i in range(n)]; e = dict(y=(0, 0, 0), z=(PI / 2, 0, 0), x=(0, 0, -PI / 2))[ax]
        A = [ring(r1, -h / 2 + b), ring(max(.0005, r2), h / 2 - b)]
        if b: A = [ring(r1 - b, -h / 2)] + A + [ring(max(.0005, r2 - b), h / 2)]
        s.loft(A, mat, True, s.M(x, y, z, rx, ry, rz) @ Euler(e).to_matrix().to_4x4()); return s
    def ball(s, r, x, y, z, mat='hull', sc=(1, 1, 1), n=2):
        g = bmesh.ops.create_icosphere(s.bm, subdivisions=n, radius=r, matrix=s.M(x, y, z, sc=sc)); s._fin(list({f for v in g['verts'] for f in v.link_faces}), mat); return s
    def prof(s, pts, w, x=0, mat='hull', b=.01, top=1.):  # side outline [z,y] extruded across x; top<1 narrows the upper part
        ys = [p[1] for p in pts]; lo, hi = min(ys), max(ys); f = lambda y: 1 - (1 - top) * (y - lo) / max(1e-6, hi - lo); s.loft([[(x - w / 2 * f(y), y, z) for z, y in pts], [(x + w / 2 * f(y), y, z) for z, y in pts]], mat, True, None, b); return s
    def plan(s, pts, y0, y1, mat='hull', top=1., b=.006, cx=0, cz=0, tz=None, M=None):  # deck outline [x,z] raised from y0 to y1, scaled by top
        tz = top if tz is None else tz; s.loft([[(p[0], y0, p[1]) for p in pts], [(cx + (p[0] - cx) * top, y1, cz + (p[1] - cz) * tz) for p in pts]], mat, True, M, b); return s
    def body(s, secs, mat='hull', n=16, M=None, cap=True):  # superellipse fuselage: (z, half width, half height, centre y, squareness)
        R = []
        for z, a, b_, cy, e in secs:
            r = []
            for i in range(n): t = 2 * PI * i / n; c, q = math.cos(t), math.sin(t); r.append((a * math.copysign(abs(c) ** e, c), cy + b_ * math.copysign(abs(q) ** e, q), z))
            R.append(r)
        s.loft(R, mat, cap, M); return s
    def wing(s, root, tip, th, mat='hull', mir=True, y=0, dih=0, tt=.35):  # root/tip: (x, z_lead, z_trail)
        for sg in ((1, -1) if mir else (1,)):
            R = []
            for (x, a, b), t, yy in ((root, th, y), (tip, th * tt, y + dih)):
                c = a - b; R.append([(sg * x, yy, a), (sg * x, yy + t / 2, a - c * .3), (sg * x, yy + t * .3, a - c * .7), (sg * x, yy, b), (sg * x, yy - t * .25, a - c * .7), (sg * x, yy - t * .35, a - c * .3)])
            s.loft(R, mat)
        return s
    def fin(s, x, y, z0, z1, h, sweep, th=.012, mat='hull', cant=0, tl=.5):
        c = z1 - z0; M = s.M(x, y, 0, 0, 0, cant); s.loft([[(-th / 2, 0, z0), (th / 2, 0, z0), (th / 2, 0, z1), (-th / 2, 0, z1)], [(-th / 5, h, z0 - sweep), (th / 5, h, z0 - sweep), (th / 5, h, z0 - sweep + c * tl), (-th / 5, h, z0 - sweep + c * tl)]], mat, True, M); return s
    def pipe(s, a, b, r, mat='dark', n=6): a, b = Vector(a), Vector(b); d = b - a; q = Vector((0, 1, 0)).rotation_difference(d); M = Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(); ring = lambda t: [(r * math.cos(2 * PI * i / n), t, r * math.sin(2 * PI * i / n)) for i in range(n)]; s.loft([ring(-d.length / 2), ring(d.length / 2)], mat, True, M); return s
    def mir(s, f):
        for sg in (-1, 1): f(sg)
        return s
    def wheel(s, x, y, z, r, w, sg=1, n=16): s.cyl(r, r, w, x, y, z, 'rubber', 'x', n, r * .12).cyl(r * .62, r * .62, w * 1.04, x, y, z, 'grey', 'x', 10, r * .06).cyl(r * .22, r * .22, w * 1.16, x, y, z, 'dark', 'x', 6); return s
    def track(s, sg, x, w, z0, z1, h, nw=6, skirt=True):
        r = h / 2; X = sg * x; L = [(z1, 0)] ; pts = []
        for i in range(7): t = -PI / 2 + PI * i / 6; pts.append((z1 + r * math.cos(t), r + r * math.sin(t) + (.02 if i > 2 else 0)))
        for i in range(7): t = PI / 2 + PI * i / 6; pts.append((z0 + r * math.cos(t), r + r * math.sin(t) + (.02 if i < 4 else 0)))
        s.prof(pts, w, X, 'rubber', 0); per = [(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))]
        for (a, b) in per:
            d = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, int(d / .045)); an = math.atan2(b[1] - a[1], b[0] - a[0])
            for j in range(k): t = (j + .5) / k; s.box(w * 1.06, .012, .024, X, a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t, 'dark', 0, -an)
        for i in range(nw): s.cyl(r * .62, r * .62, w * 1.12, X, r * .72, z0 + (z1 - z0) * (i + .5) / nw, 'grey', 'x', 12, r * .08).cyl(r * .2, r * .2, w * 1.2, X, r * .72, z0 + (z1 - z0) * (i + .5) / nw, 'dark', 'x', 6)
        if skirt:
            n = 4
            for i in range(n): L_ = (z1 - z0 + h * .9) / n; s.box(.016, h * .52, L_ * .96, sg * (x + w / 2 + .014), h * .86, z0 - h * .45 + L_ * (i + .5), 'hull', .005)
        return s
    def vents(s, x, y, z, w, l, n=5, rx=0, mat='black'):
        for i in range(n): s.box(w, .006, l / n * .55, x, y, z - l / 2 + l * (i + .5) / n, mat, 0, rx)
        return s
    def ant(s, x, y, z, h=.3, mat='black'): s.pipe((x, y, z), (x, y + h, z - h * .12), .0035, mat, 4).cyl(.01, .008, .02, x, y + .01, z, 'dark', 'y', 6); return s
def finish(kit, ao_ground=True, rays=28, dist=.4, smooth=.62):
    bm = kit.bm; bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update(); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm); rnd = random.Random(3); dirs = []
    for i in range(rays): u = (i + .5) / rays; ph = i * 2.39996; r = math.sqrt(u); dirs.append((r * math.cos(ph), r * math.sin(ph), math.sqrt(1 - u)))
    vid = {}; V = []; I = []
    for f in bm.faces:
        if f.calc_area() < 1e-9: continue
        m = f[kit.lay]; tri = []
        for v in f.verts:
            n = Vector((0, 0, 0))
            for g in v.link_faces:
                if g is f or (g[kit.lay] == m and g.normal.dot(f.normal) > smooth): n += g.normal * g.calc_area()
            n = n.normalized() if n.length else f.normal; k = (v.index, m, round(n.x * 40), round(n.y * 40), round(n.z * 40))
            if k not in vid:
                t = n.orthogonal().normalized(); b = n.cross(t); o = v.co + n * .004 + (f.calc_center_median() - v.co) * .04; hit = 0
                for d in dirs:
                    w = t * d[0] + b * d[1] + n * d[2]; h = tree.ray_cast(o, w, dist)
                    if h[0] is not None: hit += 1 - (h[3] / dist) ** 1.5
                    elif ao_ground and w.y < 0 and o.y / -w.y < dist: hit += .6 * (1 - o.y / -w.y / dist)
                vid[k] = len(V); V.append((tuple(v.co), tuple(n), m, max(0., 1 - hit / rays * 1.15)))
            tri.append(vid[k])
        I.append(tri)
    return V, I
def write_glb(path, meshes, name):
    """meshes: {name: (V, I)}. Quantised glTF 2.0: colour in COLOR_0 (alpha = ambient occlusion), surface id and tint in _SURF."""
    bufs = bytearray(); views = []; acc = []; ms = []; nodes = []
    def view(b, target, stride=None):
        while len(bufs) % 4: bufs.append(0)
        views.append(dict(buffer=0, byteOffset=len(bufs), byteLength=len(b), target=target, **({'byteStride': stride} if stride else {}))); bufs.extend(b); return len(views) - 1
    for k, (V, I) in meshes.items():
        P = [v[0] for v in V]; s = max(max(abs(c) for c in p) for p in P) or 1; q = lambda p: [int(round(max(-1, min(1, c / s)) * 32767)) for c in p]; b = bytearray(); lo = [32767] * 3; hi = [-32767] * 3
        for p, n, m, ao in V:
            sf, col, tint = MAT[KEYS[m]]; p = q(p); lo = [min(a, c) for a, c in zip(lo, p)]; hi = [max(a, c) for a, c in zip(hi, p)]; b += struct.pack('<4h4b4B4B', *p, 0, *[int(round(c * 127)) for c in n], 0, col >> 16, col >> 8 & 255, col & 255, int(ao * 255), sf, tint, 0, 0)
        v = view(b, 34962, 20); n = len(V); big = n > 65535; i = view(struct.pack('<%d%s' % (len(I) * 3, 'I' if big else 'H'), *[x for t in I for x in t]), 34963); A = len(acc)
        acc += [dict(bufferView=v, byteOffset=0, componentType=5122, normalized=True, count=n, type='VEC3', min=[c / 1 for c in lo], max=[c / 1 for c in hi]), dict(bufferView=v, byteOffset=8, componentType=5120, normalized=True, count=n, type='VEC3'), dict(bufferView=v, byteOffset=12, componentType=5121, normalized=True, count=n, type='VEC4'), dict(bufferView=v, byteOffset=16, componentType=5121, count=n, type='VEC4'), dict(bufferView=i, componentType=5125 if big else 5123, count=len(I) * 3, type='SCALAR')]
        ms.append(dict(name=k, primitives=[dict(attributes={'POSITION': A, 'NORMAL': A + 1, 'COLOR_0': A + 2, '_SURF': A + 3}, indices=A + 4, material=0)])); nodes.append(dict(name=k, mesh=len(ms) - 1, scale=[s] * 3))
    js = json.dumps(dict(asset=dict(version='2.0', generator='Global Collapse 2180 model kit'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(name=name, nodes=list(range(len(nodes))))], nodes=nodes, meshes=ms, materials=[dict(name='painted', pbrMetallicRoughness=dict(metallicFactor=.3, roughnessFactor=.55))], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(bufs))]), separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4); bufs += b'\0' * (-len(bufs) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bufs)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bufs), 0x004E4942) + bufs)
