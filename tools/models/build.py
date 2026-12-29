"""python3 tools/models/build.py [names]  -> game/models/*.glb   (needs: pip install bpy)"""
import sys, os, time; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; from units import U
t = time.time(); out = {}; only = sys.argv[1:]
for n, f in U.items():
    if only and n not in only: continue
    for m in (1, 2, 3):
        k = Kit(); f(k, m)
        if not k.bm.faces: continue
        out[n if m == 1 else f'{n}_mk{m}'] = finish(k, True)
    print(n, [len(out[x][1]) for x in out if x.split('_mk')[0] == n], round(time.time() - t), 's', flush=True)
if out: os.makedirs('game/models', exist_ok=True)
if out: write_glb('game/models/units.glb' if not only else '/tmp/units_test.glb', out, 'units'); print(os.path.getsize('game/models/units.glb' if not only else '/tmp/units_test.glb') // 1024, 'KB')
if not only or 'scenery' in only:
    from scenery import S, mountain, MOUNT; sc = {}
    for n, f in S.items(): k = Kit(); f(k); sc[n] = finish(k, True); print(n, len(sc[n][1]), flush=True)
    for n, sd in MOUNT.items(): sc[n] = finish(mountain(sd), False, 24, .5, -1); print(n, len(sc[n][1]), round(time.time() - t), flush=True)
    write_glb('game/models/scenery.glb', sc, 'scenery'); print(os.path.getsize('game/models/scenery.glb') // 1024, 'KB')
