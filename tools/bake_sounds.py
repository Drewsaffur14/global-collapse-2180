"""Trims, levels and encodes the CC0 recordings used by the game. usage: bake_sounds.py <folder of clones>  -> game/sounds/*.mp3, sounds.json
To use your own recordings (for example files made with Higgsfield), drop them in game/sounds and point sounds.json at them."""
import subprocess, sys, json, os, numpy as np
R, SR = sys.argv[1], 44100; os.makedirs('game/sounds', exist_ok=True); g, o = 'c_game-sfx', 'c_opengameart-sound-effect-'; P = 'public/sounds/'
B = '25-cc0-bang-firework-sfx/25-CC0-bang-sfx/'; X = '150-combat-sound-effects/150gameeffectsounds/03_explosions_destruction/'
# name: (repository, path, start, length (0 = all), loop, volume, fades: low-pass Hz)
L = dict(tap=(g, P + 'interface-sounds/click_003.mp3', 0, .3, 0, .35), ok=(g, P + 'interface-sounds/confirmation_001.mp3', 0, .8, 0, .4), no=(g, P + 'interface-sounds/error_004.mp3', 0, .7, 0, .4), ping=(g, P + 'interface-sounds/confirmation_003.mp3', 0, 1, 0, .4), alarm=(g, P + 'opengameart/siren-1.mp3', 0, 3, 0, .32), win=(g, P + 'music-jingles/jingles_STEEL07.mp3', 0, 3, 0, .5),
    boom1=(g, P + 'sci-fi-sounds/explosionCrunch_000.mp3', 0, 2.2, 0, .8), boom2=(g, P + 'sci-fi-sounds/explosionCrunch_003.mp3', 0, 2.2, 0, .8), boom3=(o + '10', '100-cc0-sfx/100-CC0-SFX_0/explosion.ogg', 0, 3, 0, .8), far=(o + '8', 'basic-sound-effects/explosion_distant_0.mp3', 0, 4, 0, .6), big=(g, P + 'sci-fi-sounds/lowFrequency_explosion_000.mp3', 0, 4, 0, 1), rumble=(g, P + 'opengameart/thunder-1.mp3', 0, 7, 0, .7),
    gun1=(o + '9', B + 'cannon_01.ogg', 0, 2.5, 0, .7), gun2=(o + '9', B + 'cannon_03.ogg', 0, 2.5, 0, .7), gun3=(o + '9', 'cannon-fire/cannon_fire_0.ogg', 0, 2.5, 0, .7), shot1=(g, P + 'opengameart/gunshot-1.mp3', 0, .9, 0, .4), shot2=(g, P + 'opengameart/gunshot-3.mp3', 0, .9, 0, .4), rocket=(o + '10', '50-cc0-sci-fi-sfx/sci-fi-sfx/rocket_01.ogg', 0, 4, 0, .5), whoosh=(g, P + 'opengameart/whoosh-2.mp3', 0, 1.2, 0, .4),
    jet=(g, P + 'opengameart/airplane-1.mp3', 0, 8, 1, .4), rotor=(g, P + 'opengameart/helicopter-1.mp3', 0, 6, 1, .4), motor=(o + '5', 'some-sounds-0/all-in-one_0/motorseamless04.wav', 0, 6, 1, .35), ship=(o + '6', 'underwater-or-space-engine-rumble/deep_rumble.ogg', 0, 8, 1, .4), wind=(o + '8', 'park-ambiences/park_ambience_wind.wav', 0, 14, 1, .4), sea=(g, P + 'opengameart/ocean_wave-1.mp3', 0, 12, 1, .4), radio=(o + '8', 'radio-noise-1/radio_noise_loop.wav', 0, 1.1, 0, .12))
man = {}
for n, (r, p, a, d, loop, v) in L.items():
    raw = subprocess.run(['git', '-C', f'{R}/{r}', 'show', 'HEAD:' + p], capture_output=True).stdout; assert raw, n; open('/tmp/s.in', 'wb').write(raw)
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', '/tmp/s.in', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).copy(); full = len(x) / SR; th = np.abs(x).max() * .02; i = max(0, int(np.argmax(np.abs(x) > th)) - 200) if not loop else 0; x = x[i + int(a * SR):]; x = x[:int(d * SR)]
    if loop:
        F = int(min(.8, len(x) / SR / 4) * SR); w = np.sqrt(np.linspace(0, 1, F)); y = x[:-F].copy(); y[:F] = x[:F] * w + x[-F:] * w[::-1]; pad = int(.12 * SR); x = np.concatenate([y[-pad:], y, y[:pad]]); lp = [.12 + .026, .12 + .026 + len(y) / SR]
    else: F = int(min(.5, len(x) / SR / 3) * SR); x[-F:] *= np.linspace(1, 0, F) ** 1.5; lp = None
    x = x / (np.sqrt(np.mean(np.sort(x ** 2)[-len(x) // 4:])) + 1e-6) * .2; x = np.tanh(x * 1.1) * .9; S = np.abs(np.fft.rfft(x)); c = (S * np.fft.rfftfreq(len(x), 1 / SR)).sum() / S.sum(); x.astype(np.float32).tofile('/tmp/s.raw'); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '/tmp/s.raw', '-c:a', 'libmp3lame', '-b:a', '80k', f'game/sounds/{n}.mp3'], check=True)
    man[n] = dict(f=n + '.mp3', v=v, **({'loop': [round(q, 3) for q in lp]} if lp else {})); print(f'{n:8} src {full:6.2f}s out {len(x) / SR:5.2f}s centroid {c:6.0f}Hz peak@{np.abs(x).argmax() / SR:.2f}')
json.dump(man, open('game/sounds/sounds.json', 'w'), indent=1)
