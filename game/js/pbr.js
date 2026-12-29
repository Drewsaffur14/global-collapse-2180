// Lighting core shared by every surface: photo-scanned texture arrays, GGX key light, image-based light from an HDRI sky, soft shadows, haze.
import * as T from '../lib/three.module.min.js';
export const LAYERS = 13;
// what each quality level switches on
export const Q = {
  low: { tex: 512, post: 0, msaa: 0, shadow: 0, taps: 0, ao: 0, vol: 0, refl: 0, bloom: 0, dpr: 1.35, trees: .5, detail: 26, parts: 140, aniso: 2 },
  medium: { tex: 512, post: 1, msaa: 4, shadow: 1024, taps: 8, ao: 0, vol: 0, refl: 0, bloom: 1, dpr: 1.5, trees: .8, detail: 36, parts: 260, aniso: 4 },
  high: { tex: 1024, post: 1, msaa: 4, shadow: 2048, taps: 12, ao: 8, vol: 14, refl: .5, bloom: 1, dpr: 1.75, trees: 1.5, detail: 48, parts: 520, aniso: 8 },
  ultra: { tex: 1024, post: 1, msaa: 4, shadow: 4096, taps: 20, ao: 14, vol: 26, refl: .75, bloom: 1, dpr: 2, trees: 2.4, detail: 60, parts: 800, aniso: 16 },
};
const arr = (d, n) => { const t = new T.DataArrayTexture(d, n, n, LAYERS); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = n > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter; t.generateMipmaps = n > 1; t.needsUpdate = true; return t; };
const flat = px => { const d = new Uint8Array(LAYERS * 4); for (let i = 0; i < LAYERS; i++) d.set(px, i * 4); return arr(d, 1); };
// tileable fractal noise, used for ground variation, clouds, haze, foam and smoke
export function noise3(N = 48) {
  let s = 9; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, out = new Float32Array(N * N * N); let amp = .5, tot = 0;
  for (const f of [4, 8, 16, 24]) { const g = new Float32Array(f * f * f).map(rnd); tot += amp; for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const X = x / N * f, Y = y / N * f, Z = z / N * f, i = X | 0, j = Y | 0, k = Z | 0, S = t => t * t * (3 - 2 * t), a = S(X - i), b = S(Y - j), c = S(Z - k), i1 = (i + 1) % f, j1 = (j + 1) % f, k1 = (k + 1) % f, G = (p, q, r) => g[(r * f + q) * f + p]; const l = (G(i, j, k) * (1 - a) + G(i1, j, k) * a) * (1 - b) + (G(i, j1, k) * (1 - a) + G(i1, j1, k) * a) * b, h = (G(i, j, k1) * (1 - a) + G(i1, j, k1) * a) * (1 - b) + (G(i, j1, k1) * (1 - a) + G(i1, j1, k1) * a) * b; out[o] += amp * (l * (1 - c) + h * c); } amp *= .5; }
  let lo = 9, hi = -9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const t = new T.Data3DTexture(new Uint8Array(out.map(v => (v - lo) / (hi - lo) * 255)), N, N, N); t.format = T.RedFormat; t.type = T.UnsignedByteType; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), px = (r, g, b, a = 255) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const uniforms = () => ({ uPC: { value: flat([128, 128, 128, 255]) }, uPS: { value: flat([128, 128, 200, 255]) }, uDet: { value: 0 }, uTile: { value: V(1.6, 3.2, 0) }, uNz: { value: noise3() }, uSkyT: { value: px(90, 110, 130) }, uSkyB: { value: px(90, 110, 130) }, uSkyW: { value: V(1, 0, 0) }, uSH: { value: [V(.47, .53, .69), V(.1, .13, .24), V(-.06, -.07, -.1), V(.07, .08, .11), V(), V(), V(), V(), V()] }, uKeyC: { value: V(3, 2.8, 2.5) }, uDay: { value: 1 }, uTM: { value: 1 }, uExp: { value: 1 }, uHaz: { value: V(.5, .6, .7) }, uFog: { value: new T.Vector4(0, 0, 0, 0) }, uWind: { value: V() }, uShT: { value: px(255, 255, 255) }, uShM: { value: new T.Matrix4() }, uShP: { value: new T.Vector4(0, 0, 0, 0) }, uRe: { value: px(0, 0, 0, 0) }, uReM: { value: new T.Matrix4() }, uReK: { value: 0 }, uFl: { value: [0, 1, 2].map(() => new T.Vector4()) } });
const image = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); const b = await r.blob(); try { return await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { return await createImageBitmap(b); } };
export async function texture(u, o = {}) { const t = new T.Texture(await image(u)); t.flipY = false; t.generateMipmaps = !!o.mip; t.minFilter = o.mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter; if (o.repeat) t.wrapS = T.RepeatWrapping; t.anisotropy = o.aniso || 1; t.needsUpdate = true; return t; }
// loads both strips after the game is already on screen, then the renderer fades the detail in
export async function load(U, size, aniso) {
  const get = async u => { const im = await image(u), c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * LAYERS), s = im.width; for (let i = 0; i < LAYERS; i++) { x.drawImage(im, 0, i * s, s, s, 0, 0, size, size); out.set(x.getImageData(0, 0, size, size).data, i * size * size * 4); await new Promise(r => setTimeout(r, 0)); } im.close?.(); c.width = 0; const t = arr(out, size); t.anisotropy = aniso; return t; };
  const c = await get(`data/pbr_color_${size}.webp`), s = await get(`data/pbr_surface_${size}.webp`); U.uPC.value.dispose(); U.uPS.value.dispose(); U.uPC.value = c; U.uPS.value = s; return true;
}
export const NOISE = `precision highp sampler3D;uniform sampler3D uNz;uniform vec3 uWind;float nz(vec3 p){return texture(uNz,p).r;}
float cloudy(vec3 w){return smoothstep(.50,.74,nz(w*.017+uWind)*.62+nz(w*.049+uWind*2.3)*.38);}`;
export const SHADOW = n => `uniform sampler2D uShT;uniform mat4 uShM;uniform vec4 uShP;float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 vog(int i,float n,float a){float r=sqrt((float(i)+.5)/n),t=float(i)*2.39996+a;return r*vec2(cos(t),sin(t));}
${n ? `// percentage-closer soft shadows: contact stays sharp, long shadows blur with distance from the caster
float shade(vec3 w,vec3 n){if(uShP.x<.01)return 1.;vec3 s=(uShM*vec4(w+n*uShP.w,1.)).xyz;float e=max(abs(s.x-.5),abs(s.y-.5));if(e>.497||s.z>1.)return 1.;float a=ign(gl_FragCoord.xy)*6.283,zb=0.,nb=0.,z=s.z-uShP.w*.012;
for(int i=0;i<6;i++){float d=texture2D(uShT,s.xy+vog(i,6.,a)*uShP.y*9.).r;if(d<z){zb+=d;nb+=1.;}}
float pen=nb<.5?1.6:clamp((z-zb/nb)*uShP.z,1.4,9.),o=0.;for(int i=0;i<${n};i++)o+=step(z,texture2D(uShT,s.xy+vog(i,${n}.,a)*uShP.y*pen).r);return mix(1.,mix(o/${n}.,1.,smoothstep(.40,.497,e)),uShP.x);}` : 'float shade(vec3 w,vec3 n){return 1.;}'}`;
export const GLSL = (q, fx = 1) => `precision highp sampler2DArray;
uniform sampler2DArray uPC,uPS;uniform sampler2D uSkyT;uniform vec3 uSun,uKey,uTile,uSH[9],uKeyC,uHaz;uniform vec4 uFog,uFl[3];uniform float uNight,uDet,uDay,uTM,uExp;
${NOISE}${SHADOW(q.shadow ? q.taps : 0)}
struct Srf{vec3 c;vec3 n;float r;};
void smp(vec2 u,vec2 dx,vec2 dy,float l,float w,inout vec3 c,inout vec3 s){c+=w*textureGrad(uPC,vec3(u,l),dx,dy).rgb;s=textureGrad(uPS,vec3(u,l),dx,dy).rgb;}
// triplanar sample: skips the planes that do not matter, so most pixels cost one lookup per map
Srf tri(vec3 p,vec3 px,vec3 py,vec3 n,float l){vec3 w=pow(abs(n),vec3(9.));w/=w.x+w.y+w.z;Srf o;o.c=vec3(0.);o.r=0.;vec3 d=vec3(0.),s;
if(w.x>.04){smp(p.zy,px.zy,py.zy,l,w.x,o.c,s);d+=w.x*vec3(0.,1.-2.*s.y,2.*s.x-1.);o.r+=w.x*s.z;}
if(w.y>.04){smp(p.xz,px.xz,py.xz,l,w.y,o.c,s);d+=w.y*vec3(2.*s.x-1.,0.,1.-2.*s.y);o.r+=w.y*s.z;}
if(w.z>.04){smp(p.xy,px.xy,py.xy,l,w.z,o.c,s);d+=w.z*vec3(2.*s.x-1.,1.-2.*s.y,0.);o.r+=w.z*s.z;}
o.n=d-n*dot(d,n);return o;}
// ground detail keeps its size on screen: two octaves, cross-faded while zooming
Srf ground(vec3 p,vec3 n,float l){vec3 px=dFdx(p),py=dFdy(p);Srf a=tri(p/uTile.x,px/uTile.x,py/uTile.x,n,l);if(uTile.z>.01){Srf b=tri(p/uTile.y,px/uTile.y,py/uTile.y,n,l);a.c=mix(a.c,b.c,uTile.z);a.n=mix(a.n,b.n,uTile.z);a.r=mix(a.r,b.r,uTile.z);}return a;}
vec3 lin(vec3 c){return c*c*(c*.305+.682)+c*.0125;}
vec3 film(vec3 x){x*=uExp;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(.4545));}
vec3 fin(vec3 c){return uTM>.5?film(c):c;}
// world direction to the sky's own frame, turned so the photographed sun sits on the key light
vec3 loc(vec3 d,vec3 up){vec3 e=normalize(cross(vec3(0.,1.,0.),up));float x=dot(d,e),y=dot(d,cross(up,e));return vec3(x*.3843-y*.9232,dot(d,up),-(y*.3843+x*.9232));}
vec3 irr(vec3 l){return max(uSH[0]*.282095+(uSH[1]*l.y+uSH[2]*l.z+uSH[3]*l.x)*.488603+(uSH[4]*l.x*l.y+uSH[5]*l.y*l.z+uSH[7]*l.x*l.z)*1.092548+uSH[6]*.315392*(3.*l.z*l.z-1.)+uSH[8]*.546274*(l.x*l.x-l.y*l.y),vec3(0.));}
vec3 env(vec3 l,float r){float u=atan(l.x,-l.z)*.159155+.5,v=clamp(acos(clamp(l.y,-1.,1.))*.31831,.006,.994),k=clamp(r,0.,1.)*5.,f=min(floor(k),4.);return mix(textureLod(uSkyT,vec2(u,(f+v)/6.),0.).rgb,textureLod(uSkyT,vec2(u,(f+1.+v)/6.),0.).rgb,k-f);}
float dayAt(vec3 up){return mix(uDay,smoothstep(-.18,.26,dot(up,uSun)),uNight);}
vec3 haze(vec3 c,vec3 w){float D=distance(cameraPosition,w),h=exp(-max(0.,length(w)-100.)*.5);return mix(c,uHaz,(1.-exp(-max(0.,D-uFog.x)*uFog.y))*h*uFog.z);}
// albedo is linear. Cook-Torrance GGX key light, HDRI ambient and reflections, up to three explosion lights
vec3 pbr(vec3 alb,vec3 n,float r,float m,vec3 w,vec3 emi,float ao,vec3 gn){vec3 up=normalize(w),V=normalize(cameraPosition-w),H=normalize(V+uKey);float nv=max(dot(n,V),.04),nl=max(dot(n,uKey),0.),nh=max(dot(n,H),0.),vh=max(dot(V,H),0.);r=clamp(r,.06,1.);float a=r*r,a2=a*a,q=nh*nh*(a2-1.)+1.;
vec3 f0=mix(vec3(.04),alb,m),F=f0+(1.-f0)*pow(1.-vh,5.);float k=(r+1.)*(r+1.)*.125,D=a2/(3.1416*q*q),G=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));vec3 dif=alb*(1.-m);float sh=nl>0.?shade(w,gn):0.;sh*=1.-.62*cloudy(w+uKey*3.)*uFog.w;
vec3 c=(dif*(1.-F)/3.1416+min(D*G,12.)*F)*uKeyC*nl*sh;c+=dif*irr(loc(n,up))*ao;
vec4 e=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float ab=min(e.x*e.x,exp2(-9.28*nv))*e.x+e.y;vec2 br=vec2(-1.04,1.04)*ab+e.zw;c+=env(loc(reflect(-V,n),up),r)*(f0*br.x+br.y)*clamp(pow(nv+ao,1.+r*2.)-1.+ao,0.,1.);
${fx ? `for(int i=0;i<3;i++)if(uFl[i].w>0.){vec3 l=uFl[i].xyz-w;float d2=dot(l,l);c+=dif*vec3(1.,.52,.2)*uFl[i].w*max(dot(n,l)/sqrt(d2)*.8+.2,0.)/(d2*3.+.08);}` : ''}
float day=dayAt(up);c*=mix(1.,mix(.24,1.,day),uNight);return haze(c+emi*(1.-day*.8),w);}`;
