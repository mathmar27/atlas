import {io} from './wr.mjs';import {weld,prune,dedup} from '@gltf-transform/functions';import {KHRDracoMeshCompression} from '@gltf-transform/extensions';import {MeshoptSimplifier as S} from 'meshoptimizer';import fs from 'fs';
await S.ready;console.log(S.simplify.toString().slice(0,0));
for(const [f,err] of [['vaisseaux',.00012],['nerfs_seuls',.00012],['muscles_seuls',.0001],['insertions',.0001],['substance_blanche',.00012],['visceres_seuls',.0001]]){
 const d=await io.read('orig/'+f+'.glb');let t0=0,t1=0;
 for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives())for(const s of p.listSemantics())if(/TEXCOORD|TANGENT|COLOR/.test(s))p.setAttribute(s,null);
 await d.transform(prune({keepExtras:true,keepLeaves:true}),weld());
 for(const n of d.getRoot().listNodes()){const me=n.getMesh();if(!me||me.done)continue;me.done=1;const M=n.getWorldMatrix(),sc=Math.hypot(M[0],M[1],M[2]);
  for(const p of me.listPrimitives()){const I=p.getIndices();if(!I)continue;const P=p.getAttribute('POSITION'),nv=P.getCount(),v=new Float32Array(nv*3),e=[];for(let i=0;i<nv;i++){P.getElement(i,e);v.set(e,i*3)}
   const ix=Uint32Array.from(I.getArray());t0+=ix.length/3;const N=p.getAttribute('NORMAL'),na=new Float32Array(nv*3);if(N)for(let i=0;i<nv;i++){N.getElement(i,e);na.set(e,i*3)}
   const [o]=N?S.simplifyWithAttributes(ix,v,3,na,3,[.0009/sc,.0009/sc,.0009/sc],null,0,err/sc,['LockBorder','ErrorAbsolute']):S.simplify(ix,v,3,0,err/sc,['LockBorder','ErrorAbsolute']);
   if(o.length<12)
     {t1+=ix.length/3;continue}
   t1+=o.length/3;const map=new Map(),re=new Uint32Array(o.length);for(let i=0;i<o.length;i++){let q=map.get(o[i]);if(q===undefined){q=map.size;map.set(o[i],q)}re[i]=q}
   for(const s of p.listSemantics()){const A=p.getAttribute(s),k=A.getElementSize(),a=new Float32Array(map.size*k);for(const [a0,b] of map){A.getElement(a0,e);for(let j=0;j<k;j++)a[b*k+j]=e[j]}p.setAttribute(s,d.createAccessor().setType(A.getType()).setArray(a).setBuffer(d.getRoot().listBuffers()[0]))}
   p.setIndices(d.createAccessor().setType('SCALAR').setArray(re).setBuffer(d.getRoot().listBuffers()[0]))}}
 await d.transform(prune({keepExtras:true,keepLeaves:true}));
 const X=d.getRoot().listExtensionsUsed().find(x=>x.extensionName==='KHR_draco_mesh_compression')||d.createExtension(KHRDracoMeshCompression);X.setRequired(true).setEncoderOptions({method:KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,encodeSpeed:3,decodeSpeed:5,quantizationBits:{POSITION:14,NORMAL:9}});
 const o='/home/claude/atlas/export/'+f+'.glb';await io.write(o,d);console.log(f,t0|0,'->',t1|0,fs.statSync('orig/'+f+'.glb').size,'->',fs.statSync(o).size)}
