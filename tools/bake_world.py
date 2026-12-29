"""Bakes game/data/* from public-domain Natural Earth vectors and NASA imagery. Run: python3 tools/bake_world.py"""
import json, math, base64, random, sys
from collections import defaultdict, Counter
import numpy as np, shapely
from shapely.geometry import shape, Point, Polygon, MultiPolygon, LineString, MultiPoint, box
from shapely.ops import unary_union
from shapely import STRtree
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
random.seed(2180); np.random.seed(2180)
G=0.75  # terrain facet size in degrees
log=lambda *a:print(*a,file=sys.stderr,flush=True)
load=lambda n:json.load(open('geo/'+n))['features']

# ---------- countries
C0={}
for f in load('ne_50m_admin_0_countries.geojson'):
    p=f['properties']; C0[p['ADM0_A3']]=p
byname={}
for a,p in C0.items():
    if p['ADMIN']==p['SOVEREIGNT']: byname[p['SOVEREIGNT']]=a
MERGE={'SOL':'SOM','CYN':'CYP','KAS':'IND','ESB':'GBR','WSB':'GBR','CNM':'CYP','USG':'CUB','KAB':'KAZ','ATC':'AUS','CLP':'FRA','CSI':'AUS'}
def owner(a):
    if a in MERGE: return MERGE[a]
    p=C0.get(a)
    if not p: return None
    if a in('ATA',): return None
    if a in('SAH','PSX','KOS','TWN'): return a
    return byname.get(p['SOVEREIGNT'],a)
def km2(g):
    if g.is_empty: return 0
    c=g.centroid.y; return g.area*111.32*110.57*math.cos(math.radians(c))
def polys(g):
    if g.is_empty: return []
    if g.geom_type=='Polygon': return [g]
    return [x for x in getattr(g,'geoms',[]) if x.geom_type=='Polygon']

places=[]
for f in load('ne_10m_populated_places_simple.geojson'):
    p=f['properties']; places.append((p['nameascii'] or p['name'],' '.join(p['name'].split()),p['longitude'],p['latitude'],p['pop_max'],owner(p['adm0_a3']) ,p['adm0cap'],p['adm0_a3']))
ptree=STRtree([Point(p[2],p[3]) for p in places])

raw=defaultdict(list)
for f in load('ne_10m_admin_1_states_provinces.geojson'):
    p=f['properties']; o=owner(p['adm0_a3'])
    if p.get('iso_3166_2') in('UA-43','UA-40') or p.get('name') in('Crimea','Sevastopol'): o='UKR'
    if not o: continue
    g=shapely.make_valid(shape(f['geometry'])).buffer(0)
    g0=g; g=shapely.set_precision(g,0.002)
    if g.is_empty or g.area<1e-4: g=g0.representative_point().buffer(.06,4)
    keep=[x for x in polys(g) if km2(x)>120]
    if not keep:
        ps=polys(g)
        if not ps: continue
        keep=[max(ps,key=km2)]
    raw[o].append([{'Autonomous Republic of Crimea':'Crimea'}.get(p.get('name_en'),p.get('name_en')) or p.get('name') or p['admin'],MultiPolygon(keep),max(map(km2,keep))])
log('countries',len(raw),'units',sum(map(len,raw.values())))

provs=[] # name, geom, country
for c,L in sorted(raw.items()):
    area=sum(km2(x[1]) for x in L)
    # merge small
    amin=max(1200,min(area/26,9500))
    L=[[n,g,km2(g)] for n,g,_ in L]
    # tiny far islands dropped when the country has something larger
    if area>3000: L=[x for x in L if x[2]>130] or L
    while len(L)>1:
        i=min(range(len(L)),key=lambda k:L[k][2])
        if L[i][2]>=amin: break
        n,g,a=L.pop(i)
        best,bl=None,0
        gb=g.buffer(0.03)
        for k,x in enumerate(L):
            if not x[1].intersects(gb): continue
            l=x[1].intersection(gb).area
            if l>bl: bl,best=l,k
        if best is None: 
            best=min(range(len(L)),key=lambda k:L[k][1].distance(g))
            if L[best][1].distance(g)>4 and a>400:  # remote island group remains its own province
                L.append([n,g,1e9]); continue
        x=L[best]
        x[1]=unary_union([x[1],g]).buffer(0); 
        if a>x[2]: x[0]=n
        x[2]=x[2]+a
    # split big
    out=[]
    for n,g,_ in L:
        a=km2(g); lim=95000 if area<2.5e6 else 150000
        k=int(round(a/lim))
        if k<=1: out.append((n,g)); continue
        k=min(k,26)
        mx=max(polys(g),key=km2); cs=math.cos(math.radians(mx.centroid.y))
        x0,y0,x1,y1=g.bounds; pts=[]
        while len(pts)<k*60:
            P=np.random.rand(3000,2)*[x1-x0,y1-y0]+[x0,y0]
            P=P[shapely.contains_xy(g,P[:,0],P[:,1])]; pts+=P.tolist()
        P=np.array(pts[:4000]);Q=P*[cs,1]
        cen=Q[np.random.choice(len(Q),k,False)]
        for _ in range(25):
            d=((Q[:,None]-cen[None])**2).sum(2).argmin(1)
            cen=np.array([Q[d==j].mean(0) if (d==j).any() else cen[j] for j in range(k)])
        V=shapely.voronoi_polygons(MultiPoint(cen),extend_to=box(x0*cs-9,y0-9,x1*cs+9,y1+9))
        parts=[]
        for cell in V.geoms:
            cell=shapely.transform(cell,lambda q:q/[cs,1])
            q=g.intersection(cell).buffer(0)
            if not q.is_empty and km2(q)>500: parts.append(q)
        used=set()
        for q in parts:
            idx=[i for i in ptree.query(q) if q.contains(ptree.geometries[i])]
            idx.sort(key=lambda i:-places[i][4])
            nm=None
            if idx and places[idx[0]][1] not in used: nm=places[idx[0]][1]
            if not nm:
                dx=q.centroid.x-g.centroid.x;dy=q.centroid.y-g.centroid.y
                nm=(('North' if dy>0 else 'South') if abs(dy)>abs(dx)*cs else ('East' if dx>0 else 'West'))+' '+n
                b=nm;i=2
                while nm in used: nm=f'{b} {i}';i+=1
            used.add(nm); out.append((nm,q))
    for n,g in out: provs.append([n,g,c])
log('provinces',len(provs))

# topology-preserving simplify: node every outline together so neighbours share exact edges
geoms=[shapely.set_precision(p[1],0.005) for p in provs]
geoms=[g if not g.is_empty else provs[i][1].representative_point().buffer(.06,4) for i,g in enumerate(geoms)]
lines=shapely.unary_union([g.boundary for g in geoms],grid_size=0.005)
faces=list(shapely.polygonize([lines]).geoms); log('faces',len(faces))
gt=STRtree(geoms); own=defaultdict(list); gaps=[]
for f in faces:
    r=f.representative_point(); hits=[i for i in gt.query(r,predicate='intersects')]
    if hits: own[min(hits,key=lambda i:geoms[i].area)].append(f)
    elif f.area<.25 and f.area/f.length<.012: gaps.append(f)
for f in gaps:
    c=[i for i in gt.query(f,predicate='intersects')]
    if c: own[max(c,key=lambda i:geoms[i].boundary.intersection(f.boundary.buffer(1e-6)).length)].append(f)
geoms=[shapely.coverage_union_all(own[i]) if own.get(i) else g for i,g in enumerate(geoms)]
log('coverage valid',shapely.coverage_is_valid(np.array(geoms,dtype=object)))
sg=shapely.coverage_simplify(np.array(geoms,dtype=object),0.16)
ok=[];TINY=[]
for p,g,o in zip(provs,sg,geoms):
    if not g.is_valid: g=shapely.make_valid(g)
    ps=[x for x in polys(g) if km2(x)>260]
    if not ps and km2(g)>40: ps=[max(polys(g),key=km2)]
    if not ps:
        TINY.append(p); c=o.representative_point(); ps=[c.buffer(max(0.12,math.sqrt(max(o.area,0.001)/3.14)),4)]
    # drop interior slivers
    p[1]=MultiPolygon(ps); ok.append(p)
provs=ok
tt=STRtree([p[1] for p in provs])
for t in TINY:
    for j in tt.query(t[1]):
        if provs[j] is t or any(provs[j] is q for q in TINY): continue
        d=provs[j][1].difference(t[1]).buffer(0)
        if not d.is_empty: provs[j][1]=MultiPolygon(polys(d))

# ---------- cities
cinfo={}
def ncity(c,area):
    p=C0[c]['POP_EST']
    for a,q in C0.items():
        if a!=c and owner(a)==c: p+=q['POP_EST']
    return max(1,min(12,int(round(.9*math.log2(p/2e6+1)+.6*math.log2(area/1e5+1)+1)))),p
FORCE={'USA':['Washington, D.C.','New York','Chicago','Los Angeles','Houston','Seattle','Miami','Denver','Atlanta']}
bycountry=defaultdict(list)
for i,p in enumerate(provs): bycountry[p[2]].append(i)
ptr=STRtree([p[1] for p in provs])
place_prov={}
for i,pl in enumerate(places):
    P=Point(pl[2],pl[3])
    best=None
    for j in ptr.query(P.buffer(0.35)):
        if provs[j][2]!=pl[5]: continue
        d=provs[j][1].distance(P)
        if best is None or d<best[0]: best=(d,j)
    if best and best[0]<0.35: place_prov[i]=best[1]
prov_places=defaultdict(list)
for i,j in place_prov.items(): prov_places[j].append(i)
city={}
for c,L in bycountry.items():
    area=sum(km2(provs[i][1]) for i in L)
    n,pop=ncity(c,area)
    cand=[]
    for j in L:
        if not prov_places[j]: continue
        b=max(prov_places[j],key=lambda i:(places[i][6]==1 and places[i][7]==c)*1e9+(places[i][1] in FORCE.get(c,[]))*1e8+places[i][4])
        cand.append((j,b))
    cand.sort(key=lambda t:-((places[t[1]][6]==1 and places[t[1]][7]==c)*1e9+(places[t[1]][1] in FORCE.get(c,[]))*1e8+places[t[1]][4]))
    if not cand: # microstate: use the country name
        j=max(L,key=lambda i:km2(provs[i][1])); r=provs[j][1].representative_point()
        city[j]=(C0[c]['NAME_LONG'],r.x,r.y,50000,1)
    for j,b in cand[:n]:
        pl=places[b]; city[j]=(pl[1],pl[2],pl[3],pl[4],int(pl[6]==1 and pl[7]==c))
    if not any(city[j][4] for j in L if j in city):
        j=next(j for j in L if j in city); city[j]=city[j][:4]+(1,)
    seen=False
    for j in sorted((j for j in L if j in city),key=lambda j:-city[j][3]):
        if city[j][4]:
            if seen: city[j]=city[j][:4]+(0,)
            seen=True
    cinfo[c]=dict(area=area,pop=pop)
log('cities',len(city))

# ---------- terrain grids
dem=np.asarray(Image.open('node_modules/three-globe/example/img/earth-topology.png').convert('L')).astype(float)
bm=np.asarray(Image.open('node_modules/three-globe/example/img/earth-blue-marble.jpg').convert('RGB')).astype(float)
log('dem',dem.shape,dem.max(),'bm',bm.shape)
def samp(img,lon,lat,r=2):
    H,W=img.shape[:2]; x=int((lon+180)/360*W)%W; y=min(H-1,max(0,int((90-lat)/180*H)))
    ys=slice(max(0,y-r),y+r+1); xs=[(x+k)%W for k in range(-r,r+1)]
    return img[ys][:,xs].reshape(-1,*img.shape[2:])
NX,NY=int(360/G),int(180/G)
hg=np.zeros((NY+1,NX),float)
for j in range(NY+1):
    for i in range(NX):
        s=samp(dem,-180+i*G,90-j*G,max(1,int(dem.shape[1]*G/360/2)))
        hg[j,i]=.5*s.mean()+.5*s.max()
base=np.percentile(hg,30); hg=np.clip((hg-base)/(255-base),0,1)
hq=np.clip(hg*255,0,255).astype(np.uint8)
def biome(lon,lat,h):
    s=samp(bm,lon,lat,3); R,Gc,B=np.median(s,axis=0); l=(R+Gc+B)/3; al=abs(lat)
    if B>R+12 and B>Gc+4: 
        R,Gc,B=(90,100,60)  # water sample at the coast
        l=83
    if l>165 and max(R,Gc,B)-min(R,Gc,B)<45: return 5     # ice
    if h>.40: return 4                    # mountain
    if al>66: return 6                    # tundra
    if R>Gc+9 and l>88 and al<48: return 3       # desert
    if l<50: return 2 if al<23 else 1   # jungle / forest
    if l<62 and Gc>=R+3: return 1 if al>23 else 2
    if h>.27: return 4
    return 0
# ---------- mosaic: clip each province by the triangle grid
allT=[]; bio_ct=defaultdict(Counter)
key=lambda x,y:(int(round(x*500)),int(round(y*500)))
def cellTris(i,j):
    x=-180+i*G;y=90-j*G;x2=x+G;y2=y-G
    return ([(x,y),(x,y2),(x2,y)],[(x2,y),(x,y2),(x2,y2)]) if (i+j)%2==0 else ([(x,y),(x,y2),(x2,y2)],[(x,y),(x2,y2),(x2,y)])
def addgeom(g,pi):
    x0,y0,x1,y1=g.bounds; shapely.prepare(g)
    ts=[]
    for i in range(int((x0+180)//G),int((x1+180)//G)+1):
        for j in range(int((90-y1)//G),int((90-y0)//G)+1):
            ts+=cellTris(i,j)
    T=shapely.polygons(np.array(ts)); T0=np.array(ts)
    inside=shapely.contains(g,T); hit=shapely.intersects(g,T)&~inside
    for t in T0[inside]: allT.append((pi,t))
    I=shapely.intersection(g,T[hit])
    for q in I:
        for r in polys(q):
            if r.area<2e-5: continue
            for rr in [r]:
                if len(rr.exterior.coords)==4 and not rr.interiors: allT.append((pi,np.array(rr.exterior.coords)[:3])); continue
                try: tri=shapely.constrained_delaunay_triangles(rr)
                except Exception: continue
                for t in tri.geoms: allT.append((pi,np.array(t.exterior.coords)[:3]))
for pi,p in enumerate(provs):
    addgeom(p[1],pi)
nprov=len(provs)
# Antarctica, decorative and neutral
for f in load('ne_50m_admin_0_countries.geojson'):
    if f['properties']['ADM0_A3']=='ATA':
        g=shapely.make_valid(shape(f['geometry'])).buffer(0).simplify(.4).buffer(0)
        g=MultiPolygon([x for x in polys(g) if x.area>3]).intersection(box(-180,-88,180,-60)); addgeom(MultiPolygon(polys(g)),65535)
log('triangles',len(allT))
from scipy.spatial import cKDTree
flat=np.array([v for _,t in allT for v in t]); uq,inv=np.unique(np.round(flat,5),axis=0,return_inverse=True); inv=inv.ravel()
par=list(range(len(uq)))
def fnd(x):
    while par[x]!=x: par[x]=par[par[x]];x=par[x]
    return x
for a,b in cKDTree(uq).query_pairs(0.005): par[fnd(a)]=fnd(b)
flat=uq[[fnd(i) for i in inv]].reshape(-1,3,2)
allT=[(p,flat[i]) for i,(p,_) in enumerate(allT)]

V=[];Tp=[];Tb=[]
edges=defaultdict(list)
for pi,t in allT:
    a=(t[1]-t[0]); b=(t[2]-t[0]); cr=a[0]*b[1]-a[1]*b[0]
    if abs(cr)<1e-6: continue
    if cr<0: t=t[[0,2,1]]
    k=[key(*v) for v in t]
    if len(set(k))<3: continue
    cx,cy=t.mean(0); gi=int((cx+180)/G)%NX; gj=min(NY,int(round((90-cy)/G)))
    b=biome(cx,cy,hg[gj,gi])
    if pi!=65535: bio_ct[pi][b]+=abs(cr)
    else: b=5
    V.append(k);Tp.append(pi);Tb.append(b)
    for q in range(3):
        e=(k[q],k[(q+1)%3]); edges[(min(e),max(e))].append(pi)
adj=defaultdict(float);B=[];singles=[]
for (a,b),L in edges.items():
    s=set(L)
    if 65535 in s: continue
    if len(L)==1: singles.append((a,b,L[0]))
    elif len(s)==2:
        x,y=sorted(s); B.append((a,b,x,y)); m=(a[1]+b[1])/1000
        adj[(x,y)]+=math.hypot((a[0]-b[0])/500*math.cos(math.radians(m)),(a[1]-b[1])/500)*111
bt=STRtree([p[1] for p in provs]); fixed=0
for a,b,x in singles:
    ax,ay,bx,by=a[0]/500,a[1]/500,b[0]/500,b[1]/500; mx,my=(ax+bx)/2,(ay+by)/2; l=math.hypot(bx-ax,by-ay) or 1; nx,ny=-(by-ay)/l*.012,(bx-ax)/l*.012
    o=65535
    for s_ in (1,-1,4,-4):
        if o!=65535: break
        for j in bt.query(Point(mx+nx*s_,my+ny*s_),predicate='intersects'):
            if j!=x: o=int(j)
    if o!=65535: fixed+=1
    B.append((a,b,min(x,o),max(x,o)))
log('singles',len(singles),'interior',fixed)
# T-junction leftovers: add adjacency by geometry
pt=STRtree([p[1] for p in provs])
for i,p in enumerate(provs):
    for j in pt.query(p[1].buffer(0.03)):
        if j<=i or (i,j) in adj: continue
        q=p[1].buffer(0.03).intersection(provs[j][1])
        if q.area>0.004: adj[(i,j)]=q.area/0.03*100
# +-180 seam (Chukotka)
W=[(i,p[1]) for i,p in enumerate(provs) if p[2]=='RUS' and (p[1].bounds[0]<-179.9 or p[1].bounds[2]>179.9)]
for i,a in W:
    for j,b in W:
        if i<j and a.bounds[2]>179.9 and b.bounds[0]<-179.9 or i<j and b.bounds[2]>179.9 and a.bounds[0]<-179.9: adj[(i,j)]=100
adj={k:v for k,v in adj.items() if v>6}
log('tris',len(V),'border segs',len(B),'adj',len(adj))

# ---------- province table
BN=['plains','forest','jungle','desert','mountain','arctic','arctic']
centers=[]
for i,p in enumerate(provs):
    big=max(polys(p[1]),key=km2)
    r=big.representative_point(); c=big.centroid
    if big.contains(c): r=c
    if i in city:
        q=Point(city[i][1],city[i][2])
        r=q if p[1].contains(q) else shapely.shortest_line(p[1],q).interpolate(0)
    centers.append((round(r.x,3),round(r.y,3)))
coast=set()
for a,b,x,y in B:
    if y==65535: coast.add(x)
P=[]
for i,p in enumerate(provs):
    b=bio_ct[i].most_common(1)[0][0] if bio_ct[i] else 0
    dep=0
    if i not in city and random.random()<.34:
        dep=random.choices([1,2,3,4,5],weights={0:[5,3,1,1,1],1:[3,4,1,1,2],2:[3,2,1,1,3],3:[1,1,5,1,2],4:[1,4,1,2,4],5:[1,2,4,1,2],6:[1,2,4,1,2]}[b])[0]
    row=[p[0],p[2],centers[i][0],centers[i][1],b,int(km2(p[1])),int(i in coast),dep]
    if i in city: row+=[city[i][0],int(city[i][3]),city[i][4]]
    P.append(row)

# ---------- sea graph
land=unary_union([p[1] for p in provs]); ant=box(-180,-90,180,-68)
land=unary_union([land,ant]); 
lp=polys(land); lt=STRtree(lp)
shr=[x.buffer(-0.06) for x in lp]; shr=[y for x in shr for y in polys(x)]; st=STRtree(shr); [shapely.prepare(x) for x in shr]
def onland(x,y,pad=0.0):
    P_=Point(x,y); return len(lt.query(P_.buffer(pad) if pad else P_,predicate='intersects'))>0
S=[]
def neardeg(x,y): 
    i=lt.nearest(Point(x,y)); return lp[i].distance(Point(x,y))
lat=-64.0
while lat<81:
    cs=max(.2,math.cos(math.radians(lat))); n=max(20,int(360*cs/1.25)); 
    row=int(round((lat+64)/1.25))
    for k in range(n):
        x=-180+(k+(row%2)*.5)*360/n
        if onland(x,lat,0.12): continue
        d=neardeg(x,lat)
        if d>2.6 and (row%3 or k%3): continue
        S.append((round(x,2),round(lat,2)))
    lat+=1.25
EXTRA=[(-79.92,9.55),(-79.45,8.7),(32.33,31.6),(32.62,29.75),(-5.6,35.95),(-4.4,35.95),(-7,35.9),(26.0,39.9),(26.8,40.45),(27.9,40.75),(28.95,40.95),(29.12,41.35),(43.35,12.55),(42.9,13.6),(44.6,12.0),(56.4,26.5),(55.3,26.2),(57.2,25.4),(100.6,3.0),(102.2,2.0),(103.6,1.15),(104.6,1.4),(11.1,56.5),(10.9,55.4),(12.7,56.1),(12.6,55.4),(10.6,57.9),(1.5,51.0),(0.2,50.3),(2.4,51.9),(22.5,59.7),(25,59.8),(27.5,60.0),(120,24.5),(142,45.8),(140.7,41.4),(-66,43),(130,34.6),(33.6,28),(105.8,-5.9),(115.7,-8.8),(36.6,45.1),(37.2,46.2),(15.6,38.2),(15.6,37.7),(-169,65.8)]
S+=EXTRA
st2=STRtree([Point(s) for s in S]); SE={}
CAN={((-79.92,9.55),(-79.45,8.7)),((32.33,31.6),(32.62,29.75))}
STR=set(EXTRA)
def clear(a,b,thin=False):
    L=LineString([a,b]); T=0
    for i in st.query(L,predicate='intersects'): 
        T+=shr[i].intersection(L).length
        if T>(.25 if thin else .02): return False
    return True
def dist(a,b):
    la,lb=math.radians(a[1]),math.radians(b[1]); d=math.sin((lb-la)/2)**2+math.cos(la)*math.cos(lb)*math.sin(math.radians(b[0]-a[0])/2)**2
    return 12742*math.asin(min(1,math.sqrt(d)))
Sx=np.radians(np.array(S)); 
xyz=np.c_[np.cos(Sx[:,1])*np.cos(Sx[:,0]),np.cos(Sx[:,1])*np.sin(Sx[:,0]),np.sin(Sx[:,1])]
from scipy.spatial import cKDTree
kt=cKDTree(xyz)
for i,s in enumerate(S):
    dd,ii=kt.query(xyz[i],k=13)
    cnt=0
    for d,j in zip(dd[1:],ii[1:]):
        km=d*6371
        if km>520 or (cnt>=8 and km>200): continue
        t=S[j]
        if abs(s[0]-t[0])<180 and not clear(s,t,s in STR or t in STR): continue
        cnt+=1; SE[(min(i,j),max(i,j))]=int(round(km))
for a,b in CAN: i,j=S.index(a),S.index(b); SE[(min(i,j),max(i,j))]=80
# largest component
nb=defaultdict(list)
for i,j in SE: nb[i].append(j);nb[j].append(i)
seen={};comp=[]
for i in range(len(S)):
    if i in seen: continue
    q=[i];seen[i]=1;c=[i]
    while q:
        u=q.pop()
        for v in nb[u]:
            if v not in seen: seen[v]=1;q.append(v);c.append(v)
    comp.append(c)
comp.sort(key=len,reverse=True); log('sea comps',[len(c) for c in comp[:8]],[S[c[0]] for c in comp[:8]])
keep=sorted(comp[0]+[x for c in comp[1:] if len(c)>=5 for x in c]); re={o:n for n,o in enumerate(keep)}
S2=[S[i] for i in keep]; SE2=[[re[i],re[j],d] for (i,j),d in SE.items() if i in re and j in re]
kt=cKDTree(xyz[keep]); main=set(re[i] for i in comp[0])
ports=[]
for i in coast:
    c=centers[i]; g=provs[i][1]
    cand=[]
    X=np.radians(np.array(c)); v=[math.cos(X[1])*math.cos(X[0]),math.cos(X[1])*math.sin(X[0]),math.sin(X[1])]
    dd,ii=kt.query(v,k=40)
    for d,j in zip(dd,ii):
        s=S2[j]
        if abs(s[0]-c[0])>180: continue
        L=LineString([c,s]); other=L.intersection(land).difference(g.buffer(.12)).length
        if other<0.12: cand.append((d*6371*(1 if j in main else 1.5),int(j)))
    for d,j in sorted(cand)[:3]: ports.append([i,j,int(d)])
havep=set(p[0] for p in ports)
for i,r in enumerate(P): r[6]=int(i in havep)
log('sea nodes',len(S2),'edges',len(SE2),'ports',len(havep),'of',len(coast),'missing',[provs[i][0]+'/'+provs[i][2] for i in coast if i not in havep][:60])

# ---------- country table
nb2=defaultdict(set)
for (a,b) in adj:
    if provs[a][2]!=provs[b][2]: nb2[provs[a][2]].add(provs[b][2]);nb2[provs[b][2]].add(provs[a][2])
CT={}
for c in bycountry:
    q=C0[c]; CT[c]=dict(name={'COD':'DR Congo','COG':'Congo','PRK':'North Korea','KOR':'South Korea','CAF':'Central African Republic','VAT':'Vatican City'}.get(c) or (q['NAME'] if '.' not in q['NAME'] else q['NAME_LONG']),iso=(q['ISO_A2_EH'] or '').lower(),gdp=q['GDP_MD'],pop=cinfo[c]['pop'],region=q['SUBREGION'],cont=q['CONTINENT'])
CT['USA']['name']='United States'
if 'KOS' in CT: CT['KOS']['iso']='xk'
if 'TWN' in CT: CT['TWN']['iso']='tw'

# ---------- decoration
rivers=[]
for f in load('ne_50m_rivers_lake_centerlines.geojson'):
    if f['properties']['scalerank']>5: continue
    g=shape(f['geometry']).simplify(.12)
    for l in ([g] if g.geom_type=='LineString' else g.geoms):
        co=[[round(x,2),round(y,2)] for x,y in l.coords]
        if len(co)>1: rivers.append(co)
lakes=[]
for f in load('ne_50m_lakes.geojson'):
    g=shape(f['geometry']).buffer(0)
    if km2(g)<2500 or f['properties'].get('name')=='Caspian Sea': continue
    g=g.simplify(.08).buffer(0)
    for q in polys(g):
        if km2(q)<900: continue
        lakes+= [[round(v,2) for xy in list(t.exterior.coords)[:3] for v in xy] for t in shapely.constrained_delaunay_triangles(shapely.segmentize(Polygon(q.exterior),1.5)).geoms]
# vertices -> indexed
vid={};VL=[]
I=[]
for k in V:
    for v in k:
        if v not in vid: vid[v]=len(VL);VL.append(v)
        I.append(vid[v])
b64=lambda a:base64.b64encode(a.tobytes()).decode()
va=np.array(VL); va=np.c_[va[:,0]*.36,va[:,1]*.36] # 1/180 deg per unit
va=np.round(va).astype(np.int16)
Bv=[]
for a,b,x,y in B:
    if a in vid and b in vid: Bv.append((vid[a],vid[b],x,y))
Bv=np.array(Bv)
world=dict(version=1,countries=CT,provinces=P,adj=[[int(a),int(b),int(v)] for (a,b),v in adj.items()],sea=[list(s) for s in S2],seaAdj=SE2,ports=ports)
json.dump(world,open('game/data/world.json','w'),ensure_ascii=False,separators=(',',':'))
mesh=dict(grid=G,nx=NX,ny=NY,height=b64(hq),verts=b64(va),idx=b64(np.array(I,np.uint32)),tprov=b64(np.array(Tp,np.uint16)),tbio=b64(np.array(Tb,np.uint8)),
 bseg=b64(Bv[:,:2].astype(np.uint32)),bprov=b64(Bv[:,2:].astype(np.uint16)),rivers=rivers,lakes=lakes)
json.dump(mesh,open('game/data/terrain.json','w'),separators=(',',':'))
log('verts',len(VL),'rivers',len(rivers),'laketris',len(lakes))
