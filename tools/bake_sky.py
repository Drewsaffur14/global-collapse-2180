"""Pre-filters three Poly Haven HDRI skies (CC0) into one atlas plus spherical harmonics.
usage: bake_sky.py day.npy dusk.npy night.npy  -> game/data/sky.webp, game/data/sky.json
Atlas: 3 columns (day, dusk, night) x 6 rows (roughness 0..1), 256x128 each, log-encoded: c = (2^(v*LOG) - 1) / K"""
import sys, json, numpy as np
from PIL import Image
K, LOG = 24., np.log2(1 + 24. * 12)
key = np.array([.62, .62, -.5]); key /= np.linalg.norm(key)  # local east, up, south: matches uKey in the renderer
def dirs(w, h): u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); ph = (u - .5) * 2 * np.pi; th = v * np.pi; return np.stack([np.sin(th) * np.sin(ph), np.cos(th), -np.sin(th) * np.cos(ph)], -1)
out = Image.new('RGB', (768, 768)); meta = []; BG = Image.new('RGB', (1024, 768))
for col, f in enumerate(sys.argv[1:4]):
    h = np.load(f).astype(float); H, W = h.shape[:2]; lum = h.sum(2); y, x = np.unravel_index(lum.argmax(), lum.shape); az = np.arctan2(key[0], -key[2]); h = np.roll(h, int(round((az / (2 * np.pi) + .5) * W)) - x, 1)
    sky = h[:H // 2]; wt = np.sin((np.arange(H // 2) + .5) / H * np.pi)[:, None, None]; mean = (sky * wt).sum((0, 1)) / wt.sum() / W; e = [.55, .42, .16][col] / mean.mean(); h = h * e; mean = mean * e
    h = np.minimum(h, 7. * mean.max()); hz = h[int(H * .47):H // 2].mean((0, 1)); g = mean * np.array([.17, .165, .13]) * 1.0; b = np.clip(((np.arange(H) + .5) / H - .5) / .03, 0, 1)[:, None, None]; h = np.where(b > 0, hz * (1 - b) + g * b, h)
    bg = np.clip(np.log2(1 + np.maximum(h[:H // 2], 0) * K) / LOG * 255 + np.random.default_rng(2).random((H // 2, W, 3)), 0, 255); BG.paste(Image.fromarray(bg.astype(np.uint8)), (0, col * 256))
    d = dirs(256, 128); s = np.asarray(Image.fromarray(np.zeros((1, 1), np.uint8)))  # source at 256x128
    src = h.reshape(128, H // 128, 256, W // 256, 3).mean((1, 3)); sw = np.sin((np.arange(128) + .5) / 128 * np.pi)[:, None] * np.ones((1, 256)); sm = src.reshape(64, 2, 128, 2, 3).mean((1, 3)); sd = dirs(128, 64).reshape(-1, 3); sww = (np.sin((np.arange(64) + .5) / 64 * np.pi)[:, None] * np.ones((1, 128))).ravel(); sc = sm.reshape(-1, 3)
    for lv in range(6):
        if lv == 0: im = src
        else:
            r = lv / 5; p = max(1.5, 2 / (r ** 4 + 1e-4) - 2); p = p / 4 + .5; q = dirs(64, 32).reshape(-1, 3); w = np.maximum(q @ sd.T, 0) ** p * sww; v = (w @ sc) / w.sum(1, keepdims=True); im = np.stack([np.asarray(Image.fromarray(np.pad(v.reshape(32, 64, 3)[..., k], ((0, 0), (4, 4)), 'wrap').astype(np.float32)).resize((288, 128), Image.BICUBIC))[:, 16:272] for k in range(3)], -1)
        e8 = np.log2(1 + np.maximum(im, 0) * K) / LOG * 255 + np.random.default_rng(1).random(im.shape) - .0; out.paste(Image.fromarray(np.clip(e8, 0, 255).astype(np.uint8)), (col * 256, lv * 128))
    D = d.reshape(-1, 3); c = src.reshape(-1, 3); w = sw.ravel() * (np.pi / 128) * (2 * np.pi / 256); X, Y, Z = D.T; B = [.282095 + 0 * X, .488603 * Y, .488603 * Z, .488603 * X, 1.092548 * X * Y, 1.092548 * Y * Z, .315392 * (3 * Z * Z - 1), 1.092548 * X * Z, .546274 * (X * X - Y * Y)]; A = [np.pi] + [2 * np.pi / 3] * 3 + [np.pi / 4] * 5
    meta.append(dict(sh=[[round(float((c[:, k] * w * b).sum() * a / np.pi), 4) for k in range(3)] for b, a in zip(B, A)], horizon=[round(float(v), 3) for v in hz], mean=[round(float(v), 3) for v in mean]))
out.save('game/data/sky.webp', quality=93, method=6); BG.save('game/data/sky_bg.webp', quality=86, method=6); json.dump(dict(K=K, LOG=float(LOG), sky=meta), open('game/data/sky.json', 'w')); out.save('/tmp/sky.png')
