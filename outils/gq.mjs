// génère data/quiz.json : pour chaque série, les vues où tous les points sont visibles, avec l'emplacement des points
import {open} from './lib.mjs';import fs from 'fs';
const {b,p}=await open({w:800,h:600});p.setDefaultTimeout(3e6);
await p.waitForFunction(()=>__atlas.SYS.filter(s=>!s.internal).every(s=>s.state==='ready')&&__atlas.MUS.length,null,{timeout:300000});
const out={};
const only=process.argv[2];for(const s of ['squelette','articulations','muscles','vaisseaux','nerfs','visceres'])for(const r of ['tc','tr','ms','mi']){if(only&&!only.split(',').includes(s))continue;
 const t0=Date.now();const res=await p.evaluate(async([sid,r])=>{const A=__atlas,T=A.THREE,s=A.SYSID[sid],V3=T.Vector3,rc=new T.Raycaster();rc.firstHitOnly=true;const f3=v=>[v.x,v.y,v.z].map(x=>+x.toFixed(4));
  const side=r==='ms'||r==='mi',D=(az,el,n)=>{const a=az*Math.PI/180,e=el*Math.PI/180;return{d:new V3(Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)).normalize(),n}};
  // droite du corps = x<0
  const DIR=[D(-28,8,'antérieure'),D(0,5,'antérieure'),D(-85,6,'latérale'),D(180,5,'postérieure'),D(-150,8,'postérieure'),D(80,6,side?'médiale':'latérale gauche'),D(30,8,'antérieure'),D(150,8,'postérieure'),D(0,80,'supérieure'),D(0,-72,'inférieure'),D(-60,-35,'inférieure'),D(-40,45,'supérieure')];
  const isUD=v=>/rieure$/.test(v.n)&&Math.abs(v.d.y)>.5;
  const dirsOf=t=>{let L=DIR;const ud=/crâne|pied|tarse|tarsiens|Plancher|Bassin|sous-occ|Encéphale|encéphale|Cervelet|Foie/i.test(t);if(!ud)L=L.filter(v=>!isUD(v));if(sid!=='squelette'&&side)L=L.filter(v=>v.n!=='médiale');if(/dos\b|sous-occ|Ligaments du rachis|Fessiers/i.test(t))L=[DIR[4],DIR[3],DIR[2]];else if(sid==='muscles'||sid==='nerfs'||sid==='vaisseaux')L=L.filter(v=>!/postérieure/.test(v.n)||side);return L};
  const solidM=ps=>ps.flatMap(q=>q.meshes);
  const frame=d=>{const x=new V3(0,1,0).cross(d);if(x.lengthSq()<.02)x.set(1,0,0);x.normalize();return[x,d.clone().cross(x).normalize()]};
  function ext(ps,d){const [X,Y]=frame(d),v=new V3(),m=[1e9,-1e9,1e9,-1e9,1e9,-1e9];for(const q of ps)for(const me of q.meshes){const P=me.geometry.attributes.position,st=Math.max(1,P.count/1200|0);for(let i=0;i<P.count;i+=st){v.fromBufferAttribute(P,i).applyMatrix4(me.matrixWorld);const a=v.dot(X),b=v.dot(Y),c=v.dot(d);m[0]=Math.min(m[0],a);m[1]=Math.max(m[1],a);m[2]=Math.min(m[2],b);m[3]=Math.max(m[3],b);m[4]=Math.min(m[4],c);m[5]=Math.max(m[5],c)}}return{X,Y,m,c:X.clone().multiplyScalar((m[0]+m[1])/2).addScaledVector(Y,(m[2]+m[3])/2).addScaledVector(d,(m[4]+m[5])/2),w:(m[1]-m[0])/2,h:(m[3]-m[2])/2}}
  // surface visible de chaque structure : grille de rayons parallèles, ancrage au point le plus « intérieur »
  function scan(set,ms,d,N=84){const e=ext(set,d),{X,Y,m}=e,S=Math.max(m[1]-m[0],m[3]-m[2])/N,nx=Math.ceil((m[1]-m[0])/S)+1,ny=Math.ceil((m[3]-m[2])/S)+1,G=new Array(nx*ny).fill(null),H=[],o=new V3(),nd=d.clone().negate(),far=m[5]+2;
   for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){o.set(0,0,0).addScaledVector(X,m[0]+i*S).addScaledVector(Y,m[2]+j*S).addScaledVector(d,far);rc.set(o,nd);const h=rc.intersectObjects(ms,false)[0];if(h){G[j*nx+i]=h.object.userData.part;H[j*nx+i]=h.point.clone()}}
   const want=new Set(set),R=new Map();for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const q=G[j*nx+i];if(!want.has(q))continue;let k=1;for(;k<9;k++){let ok=true;for(let a=-k;a<=k&&ok;a++)for(const [x,y] of [[i+a,j-k],[i+a,j+k],[i-k,j+a],[i+k,j+a]])if(x<0||y<0||x>=nx||y>=ny||G[y*nx+x]!==q){ok=false;break}if(!ok)break}
     let e=R.get(q);if(!e)R.set(q,e={n:0,k:0,sx:0,sy:0,c:[]});e.n++;e.sx+=i;e.sy+=j;e.c.push([k,i,j]);e.k=Math.max(e.k,k)}
   const at=[],big=N>80;for(const [q,x] of [...R].sort((a,b)=>a[1].n-b[1].n)){const mx=x.sx/x.n,my=x.sy/x.n;const fr=c=>at.length?Math.min(...at.map(z=>Math.hypot(z[0]-c[1],z[1]-c[2]))):99,cs=x.c.filter(c=>c[0]>=x.k-(x.k>3?1:0)).sort((a,b)=>(a[1]-mx)**2+(a[2]-my)**2-(b[1]-mx)**2-(b[2]-my)**2);let best=cs[0];if(big&&fr(best)<5){best=cs.find(c=>fr(c)>=5)||x.c.filter(c=>c[0]>=Math.min(2,x.k)&&fr(c)>=5).sort((a,b)=>(a[1]-mx)**2+(a[2]-my)**2-(b[1]-mx)**2-(b[2]-my)**2)[0]||x.c.slice().sort((a,b)=>fr(b)-fr(a))[0]}at.push([best[1],best[2]]);x.at=H[best[2]*nx+best[1]].clone().addScaledVector(d,.0012);x.g=[best[1],best[2]]}
   // petites structures fines manquées par la grille
   const v=new V3();for(const q of set)if(!R.has(q)){let n=0,at=null;for(const me of q.meshes){const P=me.geometry.attributes.position,st=Math.max(1,P.count/60|0);for(let i=0;i<P.count;i+=st){v.fromBufferAttribute(P,i).applyMatrix4(me.matrixWorld);o.copy(v).addScaledVector(d,far*2);rc.set(o,nd);const h=rc.intersectObjects(ms,false)[0];if(h&&h.object.userData.part===q){n++;at=at||h.point.clone()}}}if(n>=3)R.set(q,{n:1,k:1,at:at.addScaledVector(d,.0012)})}
   return{e,R}}
  const res=[];const push=(q,v,ps,sc,x,no)=>{const e=ext(ps,v.d);res.push({s:q.id,t:q.t,v:v.n,d:f3(v.d),c:f3(e.c),w:+e.w.toFixed(4),h:+e.h.toFixed(4),p:ps.map(z=>z.base),a:ps.flatMap(z=>f3(sc.R.get(z).at)),...(x?{x:1}:{})})};
  // points trop proches à l'écran : on garde l'ancrage, mais on limite le nombre par vue
  const gs=new Map();for(const q of A.quizSets(s,r).sets){if(!gs.has(q.g))gs.set(q.g,{id:q.id,t:q.g,c:[]});gs.get(q.g).c.push(...q.c)}
  for(const q of gs.values()){const bone=sid==='squelette',cx=bone?{solid:A.regParts(s,r),gh:[]}:A.ctxOf(s,q.c),solid=[...new Set(q.c.concat(cx.solid))],ms=solidM(solid);let left=new Set(q.c),guard=0;const used=new Set(),DR=dirsOf(q.t);
   while(left.size>=2&&guard++<5){let bv=null;for(const v of DR){if(used.has(v))continue;const sc=scan(q.c,ms,v.d,48),vis=q.c.filter(z=>sc.R.has(z)&&(sc.R.get(z).n>=3||sc.R.get(z).k>=1&&sc.R.get(z).n>=1&&z.radius<.03)),nw=vis.filter(z=>left.has(z)).length,score=Math.min(nw,16)+(DR.indexOf(v)<1?1.4:DR.indexOf(v)<3?.6:0);if(!bv||score>bv.score)bv={v,score,nw}}
     if(!bv||bv.nw<2)break;used.add(bv.v);const sc=scan(q.c,ms,bv.v.d,110);let ps=q.c.filter(z=>sc.R.has(z));const nv=ps.filter(z=>left.has(z));if(nv.length<2)break;if(guard>1&&nv.length<3)break;
     if(ps.length<3)break;if(guard>1){const o=ps.filter(z=>!left.has(z)).sort((a,b)=>sc.R.get(b).n-sc.R.get(a).n).slice(0,Math.max(0,9-nv.length));ps=ps.filter(z=>left.has(z)||o.includes(z))}if(ps.length>16)ps=ps.sort((a,b)=>left.has(b)-left.has(a)||sc.R.get(b).n-sc.R.get(a).n).slice(0,16);push(q,bv.v,ps,sc);ps.forEach(z=>left.delete(z));await new Promise(r=>setTimeout(r))}
   if(left.size){// structures profondes : les autres sont estompées
     let ps=[...left].slice(0,16);if(ps.length<4){const c=new V3();ps.forEach(z=>c.add(z.center));c.divideScalar(ps.length);ps=ps.concat(q.c.filter(z=>!left.has(z)).sort((a,b)=>a.center.distanceTo(c)-b.center.distanceTo(c)).slice(0,5-ps.length))}
     let bv=null;const m2=solidM(ps);for(const v of DR){const sc=scan(ps,m2,v.d,60),n=ps.filter(z=>sc.R.has(z)).length+(DR.indexOf(v)<2?.6:0);if(!bv||n>bv.n)bv={v,n}}
     const sc=scan(ps,m2,bv.v.d,110);const vis=ps.filter(z=>sc.R.has(z));if(vis.length>=2)push(q,bv.v,vis,sc,1);left=new Set([...left].filter(z=>!vis.includes(z)));if(left.size)(window.__miss=window.__miss||[]).push(...[...left].map(z=>z.name))}}
  const shuf=a=>a.map((x,i)=>[Math.sin(i*7.3+a.length),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  // reliefs osseux : chaque os sous plusieurs angles
  if(sid==='squelette')for(const p of A.uniq(A.regParts(s,r)).map(q=>(A.pbox(q),q)).sort((a,b)=>b.center.y-a.center.y)){A.openLm(p);const L=A.LM.list;if(L.length<4)continue;const it=A.LM.list.map((l,i)=>({i,s:l.s.clone(),n:l.n.clone()}));const ms=p.meshes;
    const see=(l,d)=>{if(l.n.dot(d)<.12)return false;rc.set(l.s.clone().addScaledVector(d,.0025),d);rc.far=2;const h=rc.intersectObjects(ms,false).length;rc.far=Infinity;return!h};
    let left=new Set(it),g=0;const used=new Set();while(left.size&&g++<7){let bv=null;for(const v of DIR){if(used.has(v)||isUD(v)&&side&&g<4)continue;const vis=it.filter(l=>see(l,v.d)),nw=vis.filter(l=>left.has(l)).length,sc=nw+(DIR.indexOf(v)<4?.4:0);if(!bv||sc>bv.sc)bv={v,vis,nw,sc}}if(!bv||!bv.nw)break;if(g>1&&bv.nw<3){if(isUD(bv.v)||g>=4||!side)break;g=3;continue}used.add(bv.v);
      let vis=bv.vis.filter(l=>left.has(l)).slice(0,16);vis=vis.concat(shuf(bv.vis.filter(l=>!left.has(l))).slice(0,Math.max(0,(used.size>1?9:16)-vis.length)));if(vis.length<4&&used.size>1)continue;if(vis.length<3)break;
      const e=ext([p],bv.v.d);res.push({b:p.base,t:A.title(p),v:bv.v.n,d:f3(bv.v.d),c:f3(e.c),w:+e.w.toFixed(4),h:+e.h.toFixed(4),l:vis.map(l=>l.i)});vis.forEach(l=>left.delete(l))}
    if(left.size)(window.__missL=window.__missL||[]).push(p.name+':'+[...left].map(l=>L[l.i].fr||L[l.i].en).join('/'));}
  return res},[s,r]);
 if(res.length)out[s+'|'+r]=res;console.log(s,r,res.length,Math.round((Date.now()-t0)/1000)+'s');fs.writeFileSync(`quiz_${only||'all'}.json`,JSON.stringify(out))}
console.log(await p.evaluate(()=>JSON.stringify([window.__miss,window.__missL])),p.errs.filter(e=>!/TUNNEL/.test(e)));await b.close()
