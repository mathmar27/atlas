// passe en revue tous les quiz : ouverture, points visibles, les deux modes jouables jusqu'au bout
import {open} from './lib.mjs';const {b,p}=await open({w:1000,h:800});p.setDefaultTimeout(3e6);
await p.waitForFunction(()=>__atlas.SYS.filter(s=>!s.internal).every(s=>s.state==='ready')&&__atlas.catDefs('squelette|tc')[0].e,null,{timeout:300000});
const r=await p.evaluate(async()=>{const A=__atlas,P=A.PQ,W=ms=>new Promise(r=>setTimeout(r,ms)),bad=[];let n=0,pts=0,occT=0;const ids=new Set();
 for(const s of ['squelette','articulations','muscles','vaisseaux','nerfs','visceres'])for(const r of ['tc','tr','ms','mi'])for(const d of A.catDefs(s+'|'+r)||[]){n++;if(ids.has(d.id))bad.push('id double '+d.id);ids.add(d.id);
  await A.qdPlay(d);const c=d.fit.c,dv=d.dir;A.stopTw();A.camera.position.copy(c).addScaledVector(dv,A.pqDist());A.camera.lookAt(c);A.controls.target.copy(c);A.camera.updateMatrixWorld();A.pqUpdatePins();
  const oc=P.pins.filter(s=>s.userData.occ).length;pts+=P.pins.length;occT+=oc;let off=0;for(const q of P.pins){const v=q.position.clone().project(A.camera);if(Math.abs(v.x)>1||Math.abs(v.y)>1)off++}
  if(P.pins.length!==d.n)bad.push(d.name+' : '+P.pins.length+'/'+d.n);if(oc>P.pins.length*.34)bad.push(d.id+' masqués '+oc+'/'+P.pins.length);if(off)bad.push(d.id+' hors cadre '+off);
  const nm=P.items.map(i=>i.fr);const dup=nm.filter((x,i)=>nm.indexOf(x)!==i);if(dup.length)bad.push(d.id+' doublon '+dup);
  A.pqGo('id');if(P.opts.length<3)bad.push(d.id+' options '+P.opts.length);await W(0)}
 return{n,pts,occT,bad}});console.log(r.n,r.pts,r.occT);console.log(r.bad.join('\n'));console.log(p.errs.filter(e=>!/TUNNEL|404/.test(e)).slice(0,5));await b.close()
