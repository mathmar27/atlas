import {NodeIO,Document} from '@gltf-transform/core';import {ALL_EXTENSIONS,KHRDracoMeshCompression} from '@gltf-transform/extensions';import draco3d from 'draco3d';import fs from 'fs';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule(),'draco3d.encoder':await draco3d.createEncoderModule()});
export {io};
export async function write(idx,bin,out,q={}){const d=new Document(),b=d.createBuffer(),sc=d.createScene();const mats={};const B=fs.readFileSync(bin);
 for(const [n,o,nv,nf,mat='Lymph',nmesh] of idx){const g=(T,off,l)=>new T(B.buffer.slice(B.byteOffset+off,B.byteOffset+off+l*4));
  const m=mats[mat]||(mats[mat]=d.createMaterial(mat).setBaseColorFactor([1,1,1,1]));
  const p=d.createPrimitive().setMaterial(m).setAttribute('POSITION',d.createAccessor().setType('VEC3').setArray(g(Float32Array,o,nv*3)).setBuffer(b)).setAttribute('NORMAL',d.createAccessor().setType('VEC3').setArray(g(Float32Array,o+nv*12,nv*3)).setBuffer(b)).setIndices(d.createAccessor().setType('SCALAR').setArray(g(Uint32Array,o+nv*24,nf*3)).setBuffer(b));
  sc.addChild(d.createNode(n).setMesh(d.createMesh(n).addPrimitive(p)).setExtras({name:n}))}
 d.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({method:KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,encodeSpeed:3,decodeSpeed:5,quantizationBits:{POSITION:q.p||14,NORMAL:8},quantizationVolume:q.vol||'mesh'});
 await io.write(out,d);console.log(out,fs.statSync(out).size)}
if(process.argv[2]==='1')await write(JSON.parse(fs.readFileSync('lymph.idx.json')),'lymph.bin','/home/claude/atlas/export/vaisseaux_lymphatiques.glb',{vol:'scene',p:16});
if(process.argv[2]==='skin'){}
