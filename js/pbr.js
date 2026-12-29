// Physically based surfaces: one texture array for colour detail, one for normal + roughness, and the lighting that reads them.
import * as T from '../lib/three.module.min.js';
export const LAYERS = 13, LAYER = { plains: 0, forest: 1, jungle: 2, desert: 3, rock: 4, ice: 5, tundra: 6, plating: 7, gunmetal: 8, concrete: 9, facade: 10, foliage: 11, water: 12 };
const arr = (d, n) => { const t = new T.DataArrayTexture(d, n, n, LAYERS); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = n > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter; t.generateMipmaps = n > 1; t.needsUpdate = true; return t; };
const flat = px => { const d = new Uint8Array(LAYERS * 4); for (let i = 0; i < LAYERS; i++) d.set(px, i * 4); return arr(d, 1); };
export const uniforms = () => ({ uPC: { value: flat([128, 128, 128, 255]) }, uPS: { value: flat([128, 128, 200, 255]) }, uDet: { value: 0 }, uTile: { value: new T.Vector3(1.6, 3.2, 0) } });
// loads both strips after the game is already on screen, then fades the detail in
export async function load(U, size, aniso) {
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); const b = await r.blob(); let im; try { im = await createImageBitmap(b, { colorSpaceConversion: 'none' }); } catch { im = await createImageBitmap(b); } const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * LAYERS), s = im.width; for (let i = 0; i < LAYERS; i++) { x.drawImage(im, 0, i * s, s, s, 0, 0, size, size); out.set(x.getImageData(0, 0, size, size).data, i * size * size * 4); await new Promise(r => setTimeout(r, 0)); } im.close?.(); const t = arr(out, size); t.anisotropy = aniso; return t; };
  const [c, s] = [await get('data/pbr_color.jpg'), await get('data/pbr_surface.jpg')]; U.uPC.value.dispose(); U.uPS.value.dispose(); U.uPC.value = c; U.uPS.value = s; return true;
}
export const GLSL = `precision highp sampler2DArray;
uniform sampler2DArray uPC,uPS;uniform vec3 uSun,uKey,uTile;uniform float uNight,uDet;
struct Srf{vec3 c;vec3 n;float r;};
void smp(vec2 u,vec2 dx,vec2 dy,float l,float w,inout vec3 c,inout vec3 s){c+=w*textureGrad(uPC,vec3(u,l),dx,dy).rgb;s=textureGrad(uPS,vec3(u,l),dx,dy).rgb;}
// triplanar sample: skips the planes that do not matter, so most pixels cost one lookup per map
Srf tri(vec3 p,vec3 px,vec3 py,vec3 n,float l){vec3 w=pow(abs(n),vec3(9.));w/=w.x+w.y+w.z;Srf o;o.c=vec3(0.);o.r=0.;vec3 d=vec3(0.),s;
if(w.x>.03){smp(p.zy,px.zy,py.zy,l,w.x,o.c,s);d+=w.x*vec3(0.,1.-2.*s.y,2.*s.x-1.);o.r+=w.x*s.z;}
if(w.y>.03){smp(p.xz,px.xz,py.xz,l,w.y,o.c,s);d+=w.y*vec3(2.*s.x-1.,0.,1.-2.*s.y);o.r+=w.y*s.z;}
if(w.z>.03){smp(p.xy,px.xy,py.xy,l,w.z,o.c,s);d+=w.z*vec3(2.*s.x-1.,1.-2.*s.y,0.);o.r+=w.z*s.z;}
o.n=d-n*dot(d,n);return o;}
// ground detail keeps its size on screen: two octaves, cross-faded while zooming
Srf ground(vec3 p,vec3 n,float l){vec3 px=dFdx(p),py=dFdy(p);Srf a=tri(p/uTile.x,px/uTile.x,py/uTile.x,n,l);if(uTile.z>.01){Srf b=tri(p/uTile.y,px/uTile.y,py/uTile.y,n,l);a.c=mix(a.c,b.c,uTile.z);a.n=mix(a.n,b.n,uTile.z);a.r=mix(a.r,b.r,uTile.z);}return a;}
vec3 lin(vec3 c){return c*c*(c*.305+.682)+c*.0125;}
vec3 film(vec3 x){x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(.4545));}
vec3 sky(vec3 d,vec3 up){float h=dot(d,up);return h>0.?mix(vec3(.62,.74,.80),vec3(.16,.36,.60),pow(h,.55)):mix(vec3(.50,.52,.50),vec3(.17,.16,.13),min(1.,-h*2.2));}
// albedo is linear; returns display colour. Cook-Torrance GGX key light plus an analytic sky for ambient and reflections
vec3 pbr(vec3 alb,vec3 n,float r,float m,vec3 w,vec3 emi){vec3 up=normalize(w),V=normalize(cameraPosition-w),H=normalize(V+uKey);float nv=max(dot(n,V),.04),nl=max(dot(n,uKey),0.),nh=max(dot(n,H),0.),vh=max(dot(V,H),0.),a=max(r*r,.004),a2=a*a,q=nh*nh*(a2-1.)+1.;
vec3 f0=mix(vec3(.04),alb,m),F=f0+(1.-f0)*pow(1.-vh,5.);float k=(r+1.)*(r+1.)*.125,D=a2/(3.1416*q*q),G=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));vec3 sun=vec3(1.,.94,.85)*2.8,dif=alb*(1.-m);
vec3 c=(dif*(1.-F)/3.1416+min(D*G,4.)*F)*sun*nl;float hemi=.5+.5*dot(n,up);c+=dif*mix(vec3(.15,.14,.12),vec3(.40,.50,.60),hemi)*.72;
vec4 e=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float ab=min(e.x*e.x,exp2(-9.28*nv))*e.x+e.y;vec2 br=vec2(-1.04,1.04)*ab+e.zw;c+=mix(sky(reflect(-V,n),up),vec3(.36,.42,.45),r*.8)*(f0*br.x+br.y)*.9;
float day=smoothstep(-.18,.28,dot(up,uSun));c*=mix(1.,mix(.34,1.,day),uNight);return film((c+emi*(1.-day*.75))*1.02);}`;
