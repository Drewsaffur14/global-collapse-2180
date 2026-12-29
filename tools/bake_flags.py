"""Rasterises national flags (flag-icons, MIT) into one sheet."""
import json,subprocess,io,os
from PIL import Image
w=json.load(open('game/data/world.json')); cs=sorted(w['countries'])
W,H,N=64,48,16
im=Image.new('RGB',(W*N,H*((len(cs)+N-1)//N)),(90,90,90)); ix={}
for k,c in enumerate(cs):
    f=f"node_modules/flag-icons/flags/4x3/{w['countries'][c]['iso']}.svg"
    ix[c]=k
    if not os.path.exists(f): print('noflag',c);continue
    png=subprocess.run(['rsvg-convert','-w',str(W),'-h',str(H),f],capture_output=True).stdout
    a=Image.open(io.BytesIO(png)).convert('RGBA'); im.paste(a,(k%N*W,k//N*H),a)
im.save('game/data/flags.png',optimize=True)
json.dump(ix,open('game/data/flags.json','w'),separators=(',',':'))
