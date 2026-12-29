import fs from 'fs'; globalThis.GC_DEBUG=1;
import {buildWorld} from '../game/sim/geo.js'; import {Sim} from '../game/sim/sim.js'; import {viewFor,saveText} from '../game/sim/view.js';
const W=buildWorld(JSON.parse(fs.readFileSync(new URL('../game/data/world.json',import.meta.url))));
let t=Date.now(); const s=Sim.create(W,{seed:+process.argv[3]||7,length:'normal'}); console.log('create',Date.now()-t,'armies',Object.keys(s.S.arm).length,'VP',W.P.reduce((a,p)=>a+p.vp,0),'USA',s.S.nat.USA.vp,'adj',W.adj.length);
s.S.nat.USA.hu={n:'t'}; const days=+process.argv[2]||10; const mem={};
for(let d=0;d<days;d++){t=Date.now(); for(let i=0;i<288;i++) s.step(); const dt=Date.now()-t; t=Date.now(); const v=viewFor(s,'USA',mem); const vt=Date.now()-t;
 const S=s.S,al=Object.values(S.nat).filter(n=>n.alive).length-1,w=Object.values(S.dip).filter(q=>q.war).length; const top=Object.values(S.nat).sort((a,b)=>b.vp-a.vp).slice(0,4).map(n=>n.c+n.vp).join(' ');
 console.log(`d${s.day} ${dt}ms view ${vt}ms ${JSON.stringify(v).length>>10}KB alive ${al} wars ${w} arm ${Object.keys(S.arm).length} units ${Object.values(S.arm).reduce((x,a)=>x+a.u.length,0)} bat ${Object.keys(S.bat).length} coal ${Object.keys(S.coal).length} off ${S.offers.length} | ${top}`); if(S.over){console.log(S.over);break;}}
const S=s.S; console.log('save KB',saveText(S).length>>10); for(const c of ['USA','DEU','CHN','NGA','LUX']) console.log(c,S.nat[c].alive,S.nat[c].res.map(x=>x|0).join(','),'inc',s.inc[c].map(x=>x|0).join(','),'upk',s.upk[c].map(x=>x|0).join(','),JSON.stringify(S.nat[c].tech));
const k={};S.news.forEach(n=>k[n.k]=(k[n.k]||0)+1);console.log(k);S.news.filter(n=>n.k!='day'&&n.k!='prov').slice(-14).forEach(n=>console.log(n.h,'|',n.x));
const bad=Object.values(S.arm).filter(a=>a.u.some(u=>!(u.h>0))||!(a.n>=0));console.log('bad',bad.length, 'nan res',Object.values(S.nat).filter(n=>n.res.some(x=>!(x>=0))).length);
