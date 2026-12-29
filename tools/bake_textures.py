"""Bakes the PBR texture set from Poly Haven photo scans (CC0) plus generated layers.
Run: python3 tools/bake_textures.py SCANS   (a folder with <name>_{diff,nor_gl,arm}_1k.jpg)
pbr_color_*.webp   - albedo detail, neutral so the shader can tint it (0.5 = unchanged)
pbr_surface_*.webp - R,G = tangent normal, B = roughness
Vertical strips, one tile per layer in the order of LAYERS, at 1024 and 512 px."""
import sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image
N = 512; Y, X = np.mgrid[0:N, 0:N] / N
def R(s): return np.random.default_rng(2180 + s)
def noise(seed, beta=2., lo=1, hi=256, ax=1., ay=1.):  # periodic spectral noise, 0..1
    f = np.fft.fftfreq(N) * N; fx, fy = np.meshgrid(f * ax, f * ay); r = np.hypot(fx, fy); r[0, 0] = 1
    a = np.where((r >= lo) & (r <= hi), r ** (-beta / 2), 0); a[0, 0] = 0
    v = np.fft.ifft2(np.fft.fft2(R(seed).standard_normal((N, N))) * a).real
    v = (v - v.mean()) / v.std(); return np.clip(v * .18 + .5, 0, 1)
def cells(n, seed, jitter=1., p=2):  # periodic Worley: nearest, second, id
    g = int(round(n ** .5)); q = R(seed); P = np.array([[(i + .5 + (q.random() - .5) * jitter) / g, (j + .5 + (q.random() - .5) * jitter) / g] for i in range(g) for j in range(g)]) % 1
    d, i = cKDTree(P, boxsize=1).query(np.c_[X.ravel(), Y.ravel()], k=2, p=p); return d[:, 0].reshape(N, N) * g, d[:, 1].reshape(N, N) * g, i[:, 0].reshape(N, N)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def warp(img, dx, dy): return img[((Y + dy) * N).astype(int) % N, ((X + dx) * N).astype(int) % N]
rgb = lambda *c: np.stack([np.broadcast_to(np.asarray(v, float), (N, N)) for v in c], -1)
def mix(a, b, t): return a + (b - a) * t[..., None]
L = {}
def layer(name, h, col, rough, k):  # height, colour, roughness, relief strength
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * N / 512; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * N / 512
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    ao = np.clip(1 + (h - gaussian_filter(h, 9, mode='wrap')) * 1.6, .55, 1.25)[..., None]; col = col * ao
    col = col / col.reshape(-1, 3).mean(0) * .5 if name not in KEEP else col  # neutral on average
    L[name] = (np.clip(col, 0, 1), np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip(rough, .04, 1)], -1))
KEEP = {'facade'}
# plains: a quilt of fields, each with its own crop colour and furrow direction
f1, f2, fid = cells(36, 1, .75, np.inf); edge = ss(.0, .07, f2 - f1); q = R(2); ang = q.integers(0, 4, 64)[fid]; ton = q.random(64)[fid]; hue = q.random(64)[fid]
fur = np.choose(ang, [np.sin(X * N * np.pi / 4), np.sin(Y * N * np.pi / 4), np.sin((X + Y) * N * np.pi / 4), np.sin((X - Y) * N * np.pi / 4)]) * .5 + .5; g = noise(3, 1.2, 8)
layer('plains', .35 * g + .10 * fur * edge + .10 * ton + .16 * (1 - edge), mix(rgb(.40, .55, .28), rgb(.70, .62, .34), hue * .75) * (.72 + .4 * ton + .22 * g + .1 * fur)[..., None] * (.62 + .38 * edge)[..., None], .86 + .1 * g, 3.2)
def canopy(n1, n2, s, tint, k):
    a1, a2, i1 = cells(n1, s, 1.); b1, b2, i2 = cells(n2, s + 1, 1.); dome = np.sqrt(np.clip(1 - (a1 / .85) ** 2, 0, 1)); sm = np.sqrt(np.clip(1 - (b1 / .8) ** 2, 0, 1)); h = .7 * np.maximum(dome, sm * .62) + .22 * noise(s + 2, 1., 20); t = R(s + 3).random(n1 * 2)[i1]; u = noise(s + 4, 2.4, 1, 12)
    return h, mix(rgb(*tint[0]), rgb(*tint[1]), np.clip(t * .7 + u * .5 - .1, 0, 1)) * (.28 + .95 * h)[..., None], .78 + .18 * noise(s + 5, 1., 10), k
layer('forest', *canopy(784, 1600, 10, [(.22, .40, .24), (.42, .52, .26)], 3.4)); layer('jungle', *canopy(324, 1296, 20, [(.16, .44, .20), (.50, .62, .20)], 4.2))
w1, w2 = noise(30, 2.6, 1, 9) - .5, noise(31, 3., 1, 10) - .5; dune = 1 - np.abs(np.sin((X * 6 + Y * 2 + w1 * .95) * np.pi)); rip = np.sin((X * 46 + Y * 12 + w2 * 9) * 2 * np.pi) * .5 + .5; s_ = noise(32, .6, 60)
layer('desert', .62 * dune ** 1.4 + .055 * rip + .04 * s_, mix(rgb(.78, .60, .36), rgb(.96, .82, .56), np.clip(dune * .8 + s_ * .35, 0, 1)), .82 + .12 * s_, 5.)
k1, k2, ki = cells(49, 40, 1.); wx = (noise(45, 3.2, 1, 24) - .5) * .22; wy = (noise(46, 3.2, 1, 24) - .5) * .22; k1, k2, kt = [warp(v, wx, wy) for v in (k1, k2, R(47).random(64)[ki])]; crk = ss(0, .3, k2 - k1); st = np.sin((Y * 9 + (noise(42, 3., 1, 16) - .5) * 5) * 2 * np.pi) * .5 + .5; rd = 1 - np.abs(noise(41, 3., 3, 90) - .5) * 4
hr = np.clip(.10 * crk + .20 * kt + .40 * rd + .12 * st + .22 * noise(43, 2.6, 5), 0, 1.3)
layer('rock', hr, mix(rgb(.40, .37, .34), rgb(.72, .68, .62), np.clip(hr * 1.1, 0, 1)) * mix(rgb(1, 1, 1), rgb(1.08, .95, .82), noise(44, 2.4, 1, 10)) * (.88 + .12 * crk)[..., None], .74 + .2 * (1 - np.clip(hr, 0, 1)), 6.)
c1, c2, _ = cells(16, 50, 1.); cr = 1 - ss(0, .05, c2 - c1 + (noise(51, 2, 4) - .5) * .18); sn = noise(52, 2.6, 2); layer('ice', .5 * sn - .4 * cr + .06 * noise(53, .8, 60), mix(rgb(.90, .94, .97), rgb(.58, .76, .86), np.clip(cr * .9 + (.5 - sn) * .5, 0, 1)), .42 + .35 * sn + .1 * noise(54, .4, 90), 3.4)
m = ss(.44, .58, noise(60, 2., 3)); t1, t2, _ = cells(256, 61); layer('tundra', .3 * m + .3 * noise(62, 1.4, 8) + .2 * np.clip(1 - t1 * 1.6, 0, 1), mix(rgb(.50, .47, .40), rgb(.46, .52, .28), m) * (.7 + .6 * noise(63, 1.1, 14))[..., None], .86 + .1 * m, 3.6)
def panels(seed, cuts, gw):  # irregular rectangular plating
    q = R(seed); lab = np.zeros((N, N), int); gr = np.ones((N, N)); rects = [(0, 0, N, N)]
    for _ in range(cuts):
        rects.sort(key=lambda r: -(r[2] - r[0]) * (r[3] - r[1])); x0, y0, x1, y1 = rects.pop(0); f = q.uniform(.32, .68)
        if x1 - x0 > y1 - y0: c = int(x0 + (x1 - x0) * f); rects += [(x0, y0, c, y1), (c, y0, x1, y1)]
        else: c = int(y0 + (y1 - y0) * f); rects += [(x0, y0, x1, c), (x0, c, x1, y1)]
    rv = np.zeros((N, N))
    for k, (x0, y0, x1, y1) in enumerate(rects):
        yy, xx = np.mgrid[y0:y1, x0:x1]; e = np.minimum(np.minimum(xx - x0, x1 - 1 - xx), np.minimum(yy - y0, y1 - 1 - yy)); gr[y0:y1, x0:x1] = ss(0, gw, e); lab[y0:y1, x0:x1] = k
        for a in range(x0 + 12, x1 - 6, 26):
            for b in (y0 + 9, y1 - 10): rv = np.maximum(rv, np.clip(1 - np.hypot((X * N - a), (Y * N - b)) / 3.2, 0, 1)) if y1 - y0 > 34 else rv
    return lab, gr, rv, len(rects), rects
lab, gr, rv, k, _ = panels(70, 26, 4); tn = R(71).random(k)[lab]; scr = ss(.66, .8, noise(72, .5, 6, 256, .06, 1.)); wear = np.clip((1 - gr) * noise(73, 1.4, 6) * 1.6 + ss(.7, .84, noise(74, 1.6, 6)) * .7, 0, 1)
layer('plating', .45 * gr + .1 * tn + .14 * rv - .03 * scr + .02 * noise(75, .5, 60), (rgb(.62, .64, .63) * (.84 + .24 * tn)[..., None]) * (.55 + .45 * gr)[..., None] + (.24 * wear + .10 * scr)[..., None], .5 - .22 * wear + .12 * noise(76, 1.6, 4) + .06 * tn, 4.)
br = noise(80, .4, 4, 256, .03, 1.); lab, gr, rv, k, _ = panels(81, 9, 3); layer('gunmetal', .3 * gr + .05 * br + .1 * rv, rgb(.5, .52, .54) * (.7 + .5 * br)[..., None] * (.6 + .4 * gr)[..., None], .36 + .28 * br + .1 * noise(82, 2, 3), 3.)
lab, gr, rv, k, _ = panels(90, 12, 3); cn = noise(91, 1.3, 10); stn = noise(92, 2.4, 2, 60, 1., .25); pit = ss(.72, .84, noise(93, .6, 40)); layer('concrete', .28 * gr + .12 * cn - .1 * pit, rgb(.60, .585, .555) * (.74 + .28 * cn + .24 * stn)[..., None] * (.72 + .28 * gr)[..., None], .84 + .12 * cn, 3.4)
# facade: 8 bays by 16 floors, glass is smooth, frames are rough; the shader lights the glass at night
bx, by = X * 8 % 1, Y * 16 % 1; win = ss(.10, .14, bx) * ss(.10, .14, 1 - bx) * ss(.16, .22, by) * ss(.12, .18, 1 - by); mul = 1 - .8 * (1 - ss(.0, .03, np.abs(bx - .5))) * win; wid = (np.floor(X * 8) * 17 + np.floor(Y * 16) * 31).astype(int) % 128; v = R(95).random(128)[wid]; gl = win * mul
layer('facade', .5 * (1 - gl) + .04 * noise(96, 1, 20), mix(rgb(.70, .70, .67) * (.86 + .2 * noise(97, 1.8, 3))[..., None], rgb(.16, .27, .32) * (.7 + .7 * v)[..., None], gl), .74 - .66 * gl + .04 * noise(98, 1, 10), 5.)
n1, n2, i = cells(1024, 100); fl = noise(101, .7, 20, 256, 1., .4); layer('foliage', .5 * np.clip(1 - n1, 0, 1) + .35 * fl, rgb(.40, .56, .34) * (.4 + .7 * np.clip(1 - n1, 0, 1) + .35 * fl)[..., None], .7 + .2 * fl, 4.2)
wv = noise(110, 3., 3, 26) * .8 + noise(111, 2.6, 12, 60) * .25; layer('water', wv, rgb(.5, .5, .5), .10 + .06 * noise(112, 1.5, 6), 7.)
LAYERS = ['plains', 'forest', 'jungle', 'desert', 'rock', 'ice', 'tundra', 'plating', 'gunmetal', 'concrete', 'facade', 'cliff', 'water']
SCAN = dict(plains='rocky_terrain_02', forest='aerial_rocks_04', jungle='leafy_grass', desert='sand_01', rock='rock_face_03', ice='snow_02', tundra='aerial_rocks_01', plating='blue_metal_plate', gunmetal='metal_plate_02', concrete='concrete_layers_02', cliff='marble_cliff_03')
S = 1024; up = lambda a: np.stack([np.asarray(Image.fromarray((np.clip(a[..., k], 0, 1) * 65535).astype(np.uint16)).resize((S, S), Image.BICUBIC)).astype(float) / 65535 for k in range(3)], -1)
def scan(n, layer_):
    f = lambda k: np.asarray(Image.open(f'{sys.argv[1]}/{SCAN[layer_]}_{k}_1k.jpg').convert('RGB')).astype(float) / 255
    c, nn, arm = f('diff'), f('nor_gl'), f('arm'); lo = np.stack([gaussian_filter(c[..., k], 170, mode='wrap') for k in range(3)], -1); c = c / lo * lo.mean((0, 1))  # flatten uneven exposure so tiling does not show
    c = c * (arm[..., :1] ** .8); c = c / c.reshape(-1, 3).mean(0) * .5; m = c.mean(-1, keepdims=True); c = m + (c - m) * dict(plating=.25, gunmetal=.6).get(layer_, .45); v = nn[..., :2] * 2 - 1; r = arm[..., 1]
    if layer_ == 'desert': d = up(L['desert'][1]); v = v * .7 + (d[..., :2] * 2 - 1) * .75; c = c * (.7 + .6 * up(L['desert'][0]))
    if layer_ == 'plains': c = c * .55 + up(L['plains'][0]) * .45; v = v * .9 + (up(L['plains'][1])[..., :2] * 2 - 1) * .35
    if layer_ in ('forest', 'jungle'): c = c * (.45 + 1.1 * up(L[layer_][0]).mean(-1, keepdims=True)); v = v * .6 + (up(L[layer_][1])[..., :2] * 2 - 1) * .8
    if layer_ == 'plating': c = c * (.35 + 1.3 * up(L['plating'][0])); v = v * .8 + (up(L['plating'][1])[..., :2] * 2 - 1) * .7; r = r * .5 + up(L['plating'][1])[..., 2] * .5
    return np.clip(c, 0, 1), np.concatenate([np.clip(v * .5 + .5, 0, 1), r[..., None]], -1)
O = {k: scan(0, k) if k in SCAN else (up(L[k][0]), up(L[k][1])) for k in LAYERS}
for i, n in enumerate(('pbr_color', 'pbr_surface')):
    st = Image.fromarray((np.concatenate([O[k][i] for k in LAYERS]) * 255 + .5).astype(np.uint8))
    for z in (1024, 512): (st if z == S else st.resize((z, z * len(LAYERS)), Image.LANCZOS)).save(f'game/data/{n}_{z}.webp', quality=[78, 84][i], method=5)
    if i == 0: col = st
    else: srf = st
sh = Image.new('RGB', (7 * 256, 1024))
for i in range(len(LAYERS)):
    for r, im in enumerate((col, srf)): sh.paste(im.crop((0, i * S, S, i * S + S)).resize((254, 254)), ((i % 7) * 256, (i // 7) * 512 + r * 256))
sh.save('/tmp/pbr_preview.png')
