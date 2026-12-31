// vignettes des quiz : data/qth/N.webp
import {open} from './lib.mjs';import fs from 'fs';
const [a,z]=process.argv.slice(2).map(Number);fs.mkdirSync('thp',{recursive:true});
const {b,p}=await open({w:300,h:300});p.setDefaultTimeout(3e6);await p.evaluate(()=>{const A=__atlas;return Promise.all(['articulations','muscles','vaisseaux','nerfs','visceres'].map(i=>A.loadSys?A.loadSys(A.SYSID[i]):A.setSys(A.SYSID[i],true)))});
await p.waitForFunction(()=>__atlas.SYS.filter(s=>!s.internal&&s.id!=='regions'&&s.id!=='lymphatique').every(s=>s.state==='ready')&&__atlas.catDefs('squelette|tc')[0].e,null,{timeout:300000});
await p.addStyleTag({content:'html,body{background:none!important}body>*:not(canvas){display:none!important}#pqBar,#pqTi{display:none!important}'});
const ids=await p.evaluate(()=>['squelette','articulations','muscles','vaisseaux','nerfs','visceres'].flatMap(s=>['tc','tr','ms','mi'].flatMap(r=>(__atlas.catDefs(s+'|'+r)||[]).map((d,i)=>[s+'|'+r,i,d.e.f]))));
for(const [id,i,f] of ids){if(process.env.L?!process.env.L.split(',').includes(''+f):f<a||f>=z)continue;await p.evaluate(async([id,i])=>{const A=__atlas;await A.qdPlay(A.catDefs(id)[i]);for(const s of A.PQ.pins)s.visible=false;A.ground&&(A.ground.visible=false)},[id,i]);await p.waitForTimeout(1100);await p.evaluate(()=>{for(const s of __atlas.PQ.pins)s.visible=false;__atlas.invalidate()});await p.waitForTimeout(350);await p.screenshot({path:'thp/'+f+'.png',omitBackground:true})}
console.log('ok',ids.length,p.errs.filter(e=>!/TUNNEL|404/.test(e)).slice(0,3));await b.close()
