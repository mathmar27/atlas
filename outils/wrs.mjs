import {Document} from '@gltf-transform/core';import {KHRDracoMeshCompression} from '@gltf-transform/extensions';import fs from 'fs';import {io} from './wr.mjs';
const idx=JSON.parse(fs.readFileSync('skin.idx.json')),B=fs.readFileSync('skin.bin');const d=new Document(),b=d.createBuffer(),sc=d.createScene(),mats={},nodes={};
const g=(T,off,l)=>new T(B.buffer.slice(B.byteOffset+off,B.byteOffset+off+l*4));const acc=(t,a,n)=>d.createAccessor().setType(t).setArray(a).setNormalized(!!n).setBuffer(b);
for(const [n,o,nv,nf,mat,c] of idx){const m=mats[mat]||(mats[mat]=d.createMaterial(mat).setBaseColorFactor(mat==='Black'?[0,0,0,1]:mat==='Skin'||mat==='Skin-in'?[.85,.6,.45,1]:[1,.9,.85,1]));
 const p=d.createPrimitive().setMaterial(m).setAttribute('POSITION',acc('VEC3',g(Float32Array,o,nv*3))).setAttribute('NORMAL',acc('VEC3',g(Float32Array,o+nv*12,nv*3))).setIndices(acc('SCALAR',g(Uint32Array,o+nv*24,nf*3)));
 if(c){const f=g(Float32Array,o+nv*24+nf*12,nv*4);p.setAttribute('_SKIN',acc('VEC4',Uint8Array.from(f,x=>Math.round(x*255)),true))}
 if(!nodes[n]){const nd=nodes[n]=d.createNode(n).setExtras({name:n});sc.addChild(nd)}
 nodes[n].addChild(d.createNode(n+'_'+mat).setMesh(d.createMesh(n+'_'+mat).addPrimitive(p)))}
d.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({method:KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,encodeSpeed:3,decodeSpeed:5,quantizationBits:{POSITION:16,NORMAL:9,GENERIC:8,COLOR:8},quantizationVolume:'scene'});
const out='/home/claude/atlas/export/regions.glb';await io.write(out,d);console.log(out,fs.statSync(out).size)
