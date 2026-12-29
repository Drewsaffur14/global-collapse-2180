"""Renders Poly Haven's scanned trees (CC0) into a colour + normal atlas for camera-facing cards.
usage: bake_trees.py <folder with one sub-folder per tree>  -> game/data/trees_color.webp, trees_normal.webp, trees.json"""
import bpy, sys, math, json, os, numpy as np
from mathutils import Vector
from PIL import Image
SRC, N, EL = sys.argv[1], 384, math.radians(42)
L = [('fir_tree_01', 'a'), ('fir_tree_01', 'b'), ('fir_tree_01', 'c'), ('tree_small_02', ''), ('jacaranda_tree', ''), ('island_tree_01', ''), ('island_tree_02', ''), ('quiver_tree_01', '')]
A = np.zeros((2 * N, 4 * N, 4), np.uint8); B = np.zeros((2 * N, 4 * N, 3), np.uint8); meta = []
def emit(o, mode):
    for sl in o.material_slots:
        m = sl.material; nt = m.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); e = nt.nodes.new('ShaderNodeEmission'); t = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader')
        if mode == 'c':
            ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 1.6; ao.samples = 8; k = p.inputs['Base Color']
            if k.links: nt.links.new(k.links[0].from_socket, ao.inputs['Color'])
            else: ao.inputs['Color'].default_value = k.default_value
            nt.links.new(ao.outputs['Color'], e.inputs[0])
        else:
            g = nt.nodes.new('ShaderNodeNewGeometry'); a = nt.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, .5, .5); a.inputs[2].default_value = (.5, .5, .5); nt.links.new(g.outputs['Normal'], a.inputs[0]); nt.links.new(a.outputs[0], e.inputs[0])
        al = p.inputs['Alpha']
        if al.links: nt.links.new(al.links[0].from_socket, mx.inputs[0])
        else: mx.inputs[0].default_value = 1
        nt.links.new(t.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
if len(sys.argv) < 3:  # one process per tree keeps memory down
    import subprocess
    for i in range(len(L)): subprocess.run([sys.executable, __file__, SRC, str(i)], check=False)
    for i in range(len(L)):
        z = np.load(f'/tmp/tree_{i}.npz', allow_pickle=True); x, y = (i % 4) * N, i // 4 * N; A[y:y + N, x:x + N] = z['a']; B[y:y + N, x:x + N] = z['b']; meta.append(z['m'].item())
for i, (n, v) in enumerate(L if len(sys.argv) > 2 else []):
    if i != int(sys.argv[2]): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{n}/{n}_1k.gltf'); sc = bpy.context.scene; ob = None
    for o in list(sc.objects):
        if o.type == 'MESH' and (not v or f'_{v}_LOD0' in o.name): ob = o
        elif o.type == 'MESH': bpy.data.objects.remove(o)
    ob.location = (0, 0, 0); bpy.context.view_layer.update(); co = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('co', co); W = np.array(ob.matrix_world); co = co.reshape(-1, 3) @ W[:3, :3].T
    base = co[co[:, 2] < co[:, 2].min() + .05 * np.ptp(co[:, 2])].mean(0); base[2] = max(0, co[:, 2].min()); co -= base; U = co[:, 2] * math.cos(EL) + co[:, 1] * math.sin(EL); xs = max(abs(co[:, 0].min()), abs(co[:, 0].max())) * 2; S = max(xs, U.max() - U.min()) * 1.03; lo = min(U.min(), 0) - .01 * S; H = float(co[:, 2].max())
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = S; cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; d = Vector((0, -math.cos(EL), math.sin(EL))); up = Vector((0, math.sin(EL), math.cos(EL))); cam.location = Vector(base) + up * (lo + S / 2) + d * 60; cam.rotation_euler = (EL * -1 + math.pi / 2, 0, 0); c.clip_end = 200
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.cycles.debug_use_spatial_splits = False; sc.render.resolution_x = sc.render.resolution_y = N; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'; sc.cycles.transparent_max_bounces = 16
    r = {}
    for mode in 'cn':
        sc.view_settings.view_transform = 'Standard' if mode == 'c' else 'Raw'; emit(ob, mode); sc.render.filepath = f'/tmp/tree_{mode}.png'; bpy.ops.render.render(write_still=True); r[mode] = np.asarray(Image.open(f'/tmp/tree_{mode}.png').convert('RGBA')).astype(float)
    x, y = (i % 4) * N, i // 4 * N; col, nor = r['c'], r['n']
    from PIL import ImageFilter
    for im in (col, nor):  # bleed colour under the transparent area so mipmaps stay clean
        a = im[..., 3:] / 255; blur = im[..., :3] * a; w = a.copy()
        for q in (2, 6, 18, 50): 
            bl = lambda z: np.stack([np.asarray(Image.fromarray(z[..., k].astype(np.float32)).filter(ImageFilter.BoxBlur(q))) if False else np.asarray(Image.fromarray(np.clip(z[..., k], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(q))).astype(float) for k in range(z.shape[2])], -1)
            bw = bl(w * 255) / 255; bc = bl(blur) / np.maximum(bw, 1e-3); fill = (w < .5) & (bw > .02); blur = np.where(fill, bc, blur / np.maximum(w, 1e-3) * (w >= .5) if False else blur); blur = np.where((w >= .02) & ~fill, blur / np.maximum(w, .02), blur) if q == 2 else blur; w = np.where(fill, 1, np.where(w >= .02, 1, w))
        im[..., :3] = np.clip(blur, 0, 255)
    np.savez(f'/tmp/tree_{i}.npz', a=col.astype(np.uint8), b=nor[..., :3].astype(np.uint8), m=dict(n=n + v, base=round(float(-lo / S), 4), size=round(float(S / H), 4), h=round(H, 2))); sys.exit()
Image.fromarray(A).save('game/data/trees_color.webp', quality=88, method=6, exact=True); Image.fromarray(B).save('game/data/trees_normal.webp', quality=88, method=6); json.dump(dict(cols=4, rows=2, el=42, t=meta), open('game/data/trees.json', 'w'))
bg = Image.new('RGBA', (4 * N, 4 * N), (120, 130, 90, 255)); bg.alpha_composite(Image.fromarray(A)); bg.paste(Image.fromarray(B), (0, 2 * N)); bg.convert('RGB').save('/tmp/trees.jpg')
