// Atlas 3D — visionneuse d'anatomie (modèles Z-Anatomy, CC BY-SA 4.0 ; noms : Terminologia Anatomica 2)
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const VER=new URL(import.meta.url).searchParams.get('v')||'0';
const CDN='https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/';
const EXPORT=(()=>{const ok=u=>{try{const x=new XMLHttpRequest();x.open('HEAD',u+'squelette.glb',false);x.send();return x.status===200}catch{return false}};return ok('export/')?'export/':ok('../export/')?'../export/':'export/'})();
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const LA=x=>CFG.latin?x:'';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const FEM=(()=>{try{return JSON.parse(localStorage.getItem('atlas.cfg')||'{}').sex==='f'}catch{return false}})();
// modèle féminin : données personnelles (favoris, scores, vignettes, vues…) rangées à part ; réglages communs
const LSK=k=>FEM&&!/^(cfg|theme|navgrid|tysnd|tylv|qm|opt)$/.test(k)?'f.'+k:k;
const LS={get(k,d){try{const v=localStorage.getItem('atlas.'+LSK(k));return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem('atlas.'+LSK(k),JSON.stringify(v))}catch{}}};

// ------------------------------------------------------------------ réglages
const MOBILE=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<600;
const DEF={shadows:!MOBILE,shadowStrength:.65,ground:true,detail:MOBILE?0:1,exposure:1.05,quality:'auto',fov:30,zoom:1,rotate:1,invertZoom:false,inertia:true,
 pin:1,halo:1,labels:!MOBILE,ghost:.07,tips:true,pqmode:'pins',pqlvl:'guide',latin:true,english:false,sex:'m'};
const CFG=Object.assign({},DEF,LS.get('cfg',{}));
// ------------------------------------------------------------------ morphologie féminine (déformation du modèle de base)
const SEX=FEM?'f':'m',SCL=1; // 'm' : Z-Anatomy ; 'f' : modèle féminin séparé (Human Reference Atlas)
const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
function warpF(v){const y=v.y,ax=Math.abs(v.x);let fx=1;
  fx+=.075*sm(.68,.84,y)*(1-sm(1.0,1.1,y))*(1-sm(.16,.20,ax));   // bassin plus large
  fx-=.07*sm(1.08,1.2,y)*(1-sm(1.46,1.52,y));                    // thorax et épaules plus étroits
  fx+=.22*sm(.775,.80,y)*(1-sm(.83,.875,y))*(1-sm(.05,.10,ax));  // angle sous-pubien plus ouvert
  v.x*=fx;return v.multiplyScalar(.93)}
const MALE=/penis|testi|scrot|prostat|epididym|seminal|deferens|ejaculat|^Urethra/i,FEMOLD=/uterus|^Vagina|Uterine tube|^Ovar|ligament of ovary/i;
const _wv=new THREE.Vector3();
function warpMesh(o,name){
  let g=o.geometry;if(g.userData.src){const src=g.userData.src;g=o.geometry=g.clone();g.setAttribute('position',src.clone())}else g.userData.src=g.attributes.position.clone();
  const P=g.attributes.position,M=o.matrixWorld,I=M.clone().invert(),bl=/^Urinary bladder/.test(name),sg=/^Sigmoid colon/.test(name),v=_wv;
  for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(M);
    if(bl){v.z=.042-(.042-v.z)*.6;v.y=.829+(v.y-.829)*.8}else if(sg)v.z=-.072+(v.z+.072)*(1-.25*(1-sm(.87,.93,v.y)));
    warpF(v).applyMatrix4(I);P.setXYZ(i,v.x,v.y,v.z)}
  P.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()}
// ------------------------------------------------------------------ systèmes
const MSYS=[
 {id:'squelette',label:'Squelette',files:['squelette.glb','sesamoides_main.glb'],color:0xe6d9bd,rough:.66},
 {id:'articulations',label:'Articulations et ligaments',files:['articulations.glb'],color:0xa9c2ab,rough:.6},
 {id:'muscles',label:'Muscles',files:['muscles_seuls.glb'],extra:{Fascia:'fascias.glb',Bursa:'bourses.glb'},color:0xa9463e,rough:.46},
 {id:'vaisseaux',label:'Cardiovasculaire',files:['vaisseaux.glb'],color:0xd9534f,rough:.36},
 {id:'nerfs',label:'Nerveux et organes des sens',files:['nerfs_seuls.glb'],extra:{Fascia:'nerfs_fascias.glb','White matter':'substance_blanche.glb'},color:0xead25c,rough:.5},
 {id:'visceres',label:'Viscères',files:['visceres_seuls.glb'],extra:{Fascia:'visceres_fascias.glb'},color:0xc98a7a,rough:.38},
 {id:'lymphatique',label:'Lymphatique',files:['lymphatique.glb','vaisseaux_lymphatiques.glb'],color:0x9ad68f,rough:.5},
 {id:'regions',label:'Peau et régions',files:['regions.glb'],color:0xd8a98b,rough:.6},
 {id:'insertions',label:'Insertions musculaires',files:['insertions.glb'],color:0xe0504a,rough:.6,internal:true},
];
const FD='femme/';
const FSYS=[ // modèle féminin : Human Reference Atlas, 3D Reference Organ Set for Female v1.5 (Browne & Schlehlein, HuBMAP), CC BY 4.0
 {id:'squelette',label:'Squelette (partiel)',files:[FD+'f_squelette.glb'],color:0xe6d9bd,rough:.66},
 {id:'articulations',label:'Articulations et ligaments',files:[FD+'f_articulations.glb'],color:0xa9c2ab,rough:.6},
 {id:'muscles',label:'Muscles (partiel)',files:[FD+'f_muscles.glb'],color:0xa9463e,rough:.46},
 {id:'vaisseaux',label:'Cardiovasculaire',files:[FD+'f_vaisseaux.glb'],color:0xd9534f,rough:.36},
 {id:'nerfs',label:'Nerveux et organes des sens',files:[FD+'f_nerfs.glb'],color:0xead25c,rough:.5},
 {id:'visceres',label:'Viscères',files:[FD+'f_visceres.glb'],color:0xc98a7a,rough:.38},
 {id:'feminin',label:'Génital féminin',files:[FD+'f_feminin.glb'],color:0xd98a8a,rough:.42},
 {id:'seins',label:'Seins',files:[FD+'f_seins.glb'],color:0xf0c0a8,rough:.5},
 {id:'lymphatique',label:'Lymphatique',files:[FD+'f_lymphatique.glb'],color:0x9ad68f,rough:.5},
 {id:'regions',label:'Peau',files:[FD+'f_regions.glb'],color:0xd8a98b,rough:.6},
 {id:'grossesse',label:'Grossesse (placenta)',files:[FD+'f_grossesse.glb'],color:0xc98080,rough:.45},
];
const SYS=SEX==='f'?FSYS:MSYS;
SYS.forEach(s=>{s.on=false;s.state='';s.parts=[];s.promise=null});

const SYSID=Object.fromEntries(SYS.map(s=>[s.id,s]));
const SHORT={seins:'Seins',grossesse:'Grossesse',articulations:'Articulations',vaisseaux:'Vaisseaux',nerfs:'Nerfs',feminin:'Génital féminin',regions:'Peau'};
const TYPE={Bone:'Os',Cartilage:'Cartilage',Teeth:'Dent','Teeth-roots':'Racine dentaire',Suture:'Suture',Tendon:'Tendon',Fascia:'Fascia',Ligament:'Ligament',
 'Articular capsule':'Capsule articulaire',Bursa:'Bourse synoviale',Fat:'Corps adipeux',Artery:'Artère',Vein:'Veine','Pulmonary artery':'Artère pulmonaire',
 'Pulmonary vein':'Veine pulmonaire',Gland:'Glande',Mucosa:'Muqueuse',Nerve:'Nerf',Nucleus:'Noyau','White matter':'Substance blanche'};
const FUNC={Abductor:'Abducteur',Adductor:'Adducteur',Extension:'Extenseur',Flexion:'Fléchisseur','External rotation':'Rotateur latéral','Internal rotator':'Rotateur médial',
 Levator:'Élévateur',Depressor:'Abaisseur','Orbicularis/Constrictor':'Orbiculaire / constricteur','Flexion fingers':'Fléchisseur des doigts','Extensor extremities':'Extenseur des doigts',
 'Extension hand/foot':'Extenseur main / pied','Flexion hand/foot':'Fléchisseur main / pied',Biarticular:'Bi-articulaire',Phonation:'Phonation',Ingestion:'Déglutition',Masticator:'Masticateur'};
const LOBE={'Frontal lobe':0xd99b9b,'Parietal lobe':0x9cc3dc,'Temporal lobe':0xa8d49e,'Occipital lobe':0xdcc998,'Limbic lobe':0xc6a4dc,Insula:0xdca8c8,'Interlobar sulci':0x8c7b70};
const GROUPS=[['all','Tout le squelette'],['crane','Crâne et face'],['rachis','Colonne vertébrale'],['thorax','Thorax'],['msup','Membre supérieur'],['minf','Membre inférieur']];
function boneGroup(en){const s=en.toLowerCase();
 if(/hip bone|femur|patella|tibia|fibula|talus|calcaneus|navicular|cuboid|cuneiform|metatarsal|of foot/.test(s))return'minf';
 if(/clavicle|scapula|humerus|radius|ulna|carpal|scaphoid|lunate|triquetr|pisiform|trapezi|capitate|hamate|of hand|sesamoid/.test(s))return'msup';
 if(/vertebra|atlas|axis|sacrum|coccyx|intervertebral/.test(s))return'rachis';
 if(/rib|stern|xiphoid|costal|manubrium/.test(s))return'thorax';
 return'crane'}

// ------------------------------------------------------------------ scène
const canvas=$('#c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',stencil:true});
renderer.setClearColor(0x000000,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const scene=new THREE.Scene();
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
const camera=new THREE.PerspectiveCamera(30,1,.01,60);camera.position.set(0,1,4.6);scene.add(camera);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const sun=new THREE.DirectionalLight(0xfff3e2,1.05),sun2=new THREE.DirectionalLight(0xa5d8ff,.65);scene.add(sun,sun.target,sun2,sun2.target);
sun.shadow.mapSize.setScalar(MOBILE?1024:2048);
const ground=new THREE.Mesh(new THREE.CircleGeometry(1.3,48),new THREE.ShadowMaterial({opacity:.28}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;ground.visible=false;scene.add(ground);
const _l=new THREE.Vector3(),_l2=new THREE.Vector3();
function updateLight(still){headLight();
  const t=controls.target,d=camera.position.distanceTo(t);_l.set(-.5,.72,.62).applyQuaternion(camera.quaternion).normalize();
  sun.position.copy(t).addScaledVector(_l,3);sun.target.position.copy(t);sun.target.updateMatrixWorld();
  _l2.set(.6,.35,-.75).applyQuaternion(camera.quaternion).normalize();
  sun2.position.copy(t).addScaledVector(_l2,3);sun2.target.position.copy(t);sun2.target.updateMatrixWorld();
  if(!sun.castShadow||!still)return;
  const r=THREE.MathUtils.clamp(d*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*1.8,.03,1.4),c=sun.shadow.camera;
  c.left=-r;c.right=r;c.top=r;c.bottom=-r;c.near=.4;c.far=5.6;c.updateProjectionMatrix();sun.shadow.normalBias=r*.0035;sun.shadow.bias=-r*.0005}
scene.add(new THREE.HemisphereLight(0xdfeeff,0x5a4a3a,.45));
// lampe frontale : pour les vues de dos et d'en dessous, sinon dans l'ombre
const headL=new THREE.DirectionalLight(0xfff4e6,0);scene.add(headL,headL.target);
function headLight(){const t=controls.target,d=_l.copy(camera.position).sub(t).normalize(),u=THREE.MathUtils.smoothstep(-d.y,.2,.65),b=THREE.MathUtils.smoothstep(-d.z,0,.7);headL.intensity=1.9*u+.8*b*(1-u);headL.position.copy(t).addScaledVector(d,3);headL.target.position.copy(t);headL.target.updateMatrixWorld()}
const world=new THREE.Group();scene.add(world);world.matrixWorldAutoUpdate=false;renderer.shadowMap.autoUpdate=false;
const pinG=new THREE.Group();scene.add(pinG);
const controls=new OrbitControls(camera,canvas);
controls.enableDamping=true;controls.dampingFactor=.14;controls.minDistance=.03;controls.maxDistance=12;controls.target.set(0,.9,0);controls.rotateSpeed=.9;
let dirty=true,shD=true;const invalidate=()=>{dirty=true};
controls.addEventListener('change',()=>{invalidate();shD=true;if(moving)lowRes()});
const dprFor=()=>CFG.quality==='eco'?1:Math.min(devicePixelRatio||1,CFG.quality==='max'?3:MOBILE?1.5:2);
let fullDpr=dprFor(),curDpr=fullDpr,moving=false,slow=0,lastT=0,restoreTimer=0;
let visN=0,visDirty=true,lastZoom=0;
function heavy(){if(BAT.on)return false;if(visDirty){visN=0;for(const p of parts)if(p.sys.on&&!p.hidden)visN+=p.meshes.length;visDirty=false}return visN>900}
// changer la taille du canevas l'efface : on redessine aussitôt, et seulement quand la vue bouge vraiment (pas sur un simple clic)
function lowRes(){if(heavy()&&curDpr>1.25){curDpr=1.25;renderer.setPixelRatio(curDpr);renderer.setSize(innerWidth,innerHeight,false);invalidate()}}
controls.addEventListener('start',()=>{moving=true;clearTimeout(restoreTimer);hideTip()});
controls.addEventListener('end',()=>{moving=false;restoreTimer=setTimeout(()=>{invalidate();if(curDpr!==fullDpr){curDpr=fullDpr;renderer.setPixelRatio(curDpr);resize()}},260)});
let booted=false;const VO={x:0,y:0,tx:0,ty:0,free:1};
function voStep(){const dx=VO.tx-VO.x,dy=VO.ty-VO.y;if(!dx&&!dy)return;const f=Math.abs(dx)+Math.abs(dy)<1;VO.x=f?VO.tx:VO.x+dx*.2;VO.y=f?VO.ty:VO.y+dy*.2;voSet();dirty=true}
function voSet(){if(VO.x||VO.y)camera.setViewOffset(innerWidth,innerHeight,VO.x,VO.y,innerWidth,innerHeight);else if(camera.view)camera.clearViewOffset()}
function resize(){const w=innerWidth,h=innerHeight;if(!w||!h)return;renderer.setPixelRatio(curDpr);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();voSet();shD=true;invalidate();if(booted)sheetOffset()}
addEventListener('resize',resize);resize();
new MutationObserver(()=>{if(booted)sheetOffset()}).observe(document.body,{attributes:true,attributeFilter:['class']});

// zoom molette / trackpad : proportionnel au geste, centré sur le curseur
const rcZ=new THREE.Raycaster(),zP=new THREE.Plane(),zA=new THREE.Vector3(),zB=new THREE.Vector3(),zN=new THREE.Vector2();
function zoomAt(x,y,f){
  const d=camera.position.distanceTo(controls.target),nd=THREE.MathUtils.clamp(d*f,controls.minDistance,controls.maxDistance);f=nd/d;if(Math.abs(f-1)<1e-5)return;tw=null;
  zN.set(x/innerWidth*2-1,-(y/innerHeight)*2+1);rcZ.setFromCamera(zN,camera);camera.getWorldDirection(zA);zP.setFromNormalAndCoplanarPoint(zA,controls.target);
  if(!rcZ.ray.intersectPlane(zP,zB))zB.copy(controls.target);
  camera.position.sub(zB).multiplyScalar(f).add(zB);controls.target.sub(zB).multiplyScalar(f).add(zB);invalidate()}
addEventListener('wheel',e=>{if(e.target!==canvas)return;e.preventDefault();e.stopPropagation();
  let dy=e.deltaY;if(e.deltaMode===1)dy*=32;else if(e.deltaMode===2)dy*=600;
  lastZoom=performance.now();setTimeout(invalidate,260);
  const k=(e.ctrlKey?.0085:.0015)*CFG.zoom*(CFG.invertZoom?-1:1);zoomAt(e.clientX,e.clientY,Math.exp(THREE.MathUtils.clamp(dy*k,-.45,.45)))},{capture:true,passive:false});
let tw=null;
function flyTo(center,radius,dir,ms=650){
  const d=Math.max(radius,.01)/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*1.18/Math.min(1,camera.aspect*1.15);
  const v=(dir?dir.clone():camera.position.clone().sub(controls.target)).normalize();
  tw={t0:performance.now(),ms,p0:camera.position.clone(),p1:center.clone().addScaledVector(v,d),q0:controls.target.clone(),q1:center.clone()};invalidate()}
const TY={on:false,lv:'guide',md:LS.get('tymd','learn'),snd:LS.get('tysnd',true)};
function loop(t){
  requestAnimationFrame(loop);
  if(TY.on){tyFrame(t);return}
  if(tw){const k=Math.min(1,(t-tw.t0)/tw.ms),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;camera.position.lerpVectors(tw.p0,tw.p1,e);controls.target.lerpVectors(tw.q0,tw.q1,e);if(k>=1)tw=null;dirty=true}
  if(EX.k!==EX.t){const d=EX.t-EX.k;EX.k=Math.abs(d)<.004?EX.t:EX.k+d*.22;exApply();if(!EX.on&&EX.k===0)exRestore();dirty=true}
  controls.update();voStep();
  {const d=camera.position.distanceTo(controls.target),n=THREE.MathUtils.clamp(d*.04,.0015,.12),f=d+3.2;if(Math.abs(camera.near-n)>n*.05||Math.abs(camera.far-f)>.3){camera.near=n;camera.far=f;camera.updateProjectionMatrix();dirty=true}}
  if(!dirty){lastT=t;return}
  if(moving){if(t-lastT>34)slow++;else slow=Math.max(0,slow-1);if(slow>6){if(curDpr>1){curDpr=1;renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight,false)}slow=0}}
  if(clip.on&&capsDirty)rebuildCaps();
  lastT=t;dirty=false;const still=!moving&&!tw&&t-lastZoom>200;updateLight(still);if(batV)batSync();if(BAT.on)batLod();if(still)barUI();if(still&&CFG.shadows&&shD){renderer.shadowMap.needsUpdate=true;shD=false}updatePins();pqUpdatePins();renderer.render(scene,camera);layoutLabels();legTick()}

// ------------------------------------------------------------------ données
let CAT={names:{},landmarks:{}};
const parts=[];const S={sel:null,hov:null,labels:CFG.labels,multi:new Set()};let MULTI=false;
let pickDirty=true,pickables=[];
const OPT=Object.assign({Fascia:false,Bursa:false,'White matter':false,Segments:false},LS.get('opt',{}));const LOADED=new Set();
const defHidden=p=>(p.optKey?!OPT[p.optKey]:p.optNeg?!!OPT[p.optNeg]:false)||!!p.ins||!!p.defOff||(p.mat in OPT&&!OPT[p.mat]);
function splitName(n){n=n.replace(/\.\d{3}$/,'').trim();const m=n.match(/^(.*)\.([lr])$/);return m?[m[1].trim(),m[2]]:[n.replace(/\.$/,''),'']}
const ABDO=/abdominal oblique|^Rectus abdominis|^Transversus abdominis|^Pyramidalis/;
function tint(mn,orig,s,name){const c=tint0(mn,orig,s,name);if(s.id==='muscles'&&ABDO.test(name)){c.set(0xad4b3f);const h=(hash(name)%100)/100;c.offsetHSL(0,0,(h-.5)*.02)}return c}
function tint0(mn,orig,s,name){
  if(mn==='Nail')return new THREE.Color(0xeec9b8);if(mn==='Sclera')return new THREE.Color(0xf2ebe4);if(mn==='Iris')return new THREE.Color(0x5b3d24);if(mn==='Pupil')return new THREE.Color(0x060606);
  if(s.id==='regions'&&SEX==='m'&&/^(Skin|Ligament)/.test(mn))return new THREE.Color(mn==='Ligament'?0xd99f84:0xdda488);
  if(s.id==='lymphatique'&&/^Lymph/.test(mn))return new THREE.Color(/duct|trunk|chyli/i.test(name)?0xd8dc74:/vessel/i.test(name)?0xa6d98b:0x55a868);
  if(mn==='Black')return new THREE.Color(/lash|brow/i.test(name)?0x1d130d:0x33200f);
  if(s.id==='insertions')return new THREE.Color(/^(End|Muscular ending)/i.test(mn)?0x3f86e8:0xe0504a);
  if(/^Bone|^Os-/.test(mn))return new THREE.Color(0xe6d9bd);
  if(/^Suture/.test(mn))return new THREE.Color(0xb9ab8f);
  if(/^Nerve/.test(mn))return new THREE.Color(0xead25c);
  if(LOBE[mn])return new THREE.Color(LOBE[mn]);
  const w=orig.r>.97&&orig.g>.97&&orig.b>.97,k=orig.r<.02&&orig.g<.02&&orig.b<.02;
  if(!w&&!k)return orig.clone();
  const c=new THREE.Color(s.color);
  if(s.id==='muscles'||mn==='Trapezius'||mn==='Diaphragm'||FUNC[mn]){c.set(0xa9463e);const h=(hash(name)%100)/100;c.offsetHSL((h-.5)*.02,0,(h-.5)*.07)}
  return c}
const SURF={uDetail:{value:0},uSec:{value:0}};const CAP={uProj:{value:null},uViewInv:{value:null},uCapN:{value:new THREE.Vector3(1,0,0)}};
function kindOf(mn,s){if(mn==='Black')return 6;if(/^(Nail|Sclera|Iris|Pupil)$/.test(mn))return 7;if(/^Bone|^Os-|Teeth|Suture|Dentine/.test(mn))return 1;if(/Tendon|Ligament|Fascia|capsule|Cartilage/i.test(mn))return 5;if(s.id==='muscles'||FUNC[mn])return 2;
  return{vaisseaux:3,nerfs:3,lymphatique:3,regions:4,squelette:1,insertions:3}[s.id]||0}
function surfKey(){return'surf'+(this.userData.kind|0)+(this.userData.halo?'h':'')+(CFG.detail>0?'d':'')+(this.userData.skin?'s':'')+(this.userData.bat?'b':'')+(this.userData.gb?'g':'')}
const GLSL_NOISE=`
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.55,s=0.;for(int i=0;i<3;i++){s+=a*vn(p);p=p*2.03+17.3;a*=.5;}return s;}
#define FADE(F) smoothstep(.7,.22,px*F)
float surfH(vec3 p,float px){float h=0.;
#if KIND==1
 float a=FADE(1100.),b=FADE(170.);if(a>0.)h+=a*(fbm(p*1100.)*.55-smoothstep(.62,.82,vn(p*2400.))*.3);if(b>0.)h+=b*fbm(p*170.)*.6;
#elif KIND==2
 float a=FADE(1300.),b=FADE(210.);if(a>0.)h+=a*fbm(p*1300.)*.5;if(b>0.)h+=b*fbm(p*210.)*.6;
#elif KIND==5
 float a=FADE(1700.),b=FADE(260.);if(a>0.)h+=a*fbm(p*1700.)*.6;if(b>0.)h+=b*fbm(p*260.)*.4;
#elif KIND==4
 float a=FADE(1500.),b=FADE(130.),c=FADE(420.);if(a>0.){vec3 q=p*1500.;h+=a*(.45-.55*smoothstep(.58,.86,vn(q))+.2*vn(q*2.3));}if(c>0.)h+=c*fbm(p*420.)*.3;if(b>0.)h+=b*fbm(p*130.)*.22;
#elif KIND==3
 float a=FADE(600.);if(a>0.)h+=a*fbm(p*600.)*.6;
#elif KIND==6
 float a=FADE(500.);if(a>0.)h+=a*fbm(vec3(p.x*1500.,p.y*70.,p.z*1500.))*1.2;
#else
 float a=FADE(800.),b=FADE(95.);if(a>0.)h+=a*fbm(p*800.)*.5;if(b>0.)h+=b*fbm(p*95.)*.6;
#endif
 return h;}
#if KIND==1
 #define BUMP .00022
 #define CAMP .22
#elif KIND==2
 #define BUMP .00014
 #define CAMP .16
#elif KIND==3
 #define BUMP .00007
 #define CAMP .08
#elif KIND==6
 #define BUMP .0005
 #define CAMP .7
#elif KIND==7
 #define BUMP 0.
 #define CAMP 0.
#elif KIND==4
 #define BUMP .00011
 #define CAMP .07
#else
 #define BUMP .00013
 #define CAMP .14
#endif
`;
function surfCompile(sh){
  const u=this.userData,det=CFG.detail>0&&!u.gb,cc=clip.on;CAP.uProj.value=camera.projectionMatrix;CAP.uViewInv.value=camera.matrixWorld;Object.assign(sh.uniforms,LMU,SURF,CAP);sh.uniforms.uCapB=u.capB||{value:0};
  if(u.bat)sh.uniforms.uPT=BAT.uPT;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vHP;varying vec3 vHN;'+(u.skin?'attribute vec4 _skin;varying vec4 vSk;':'')+(u.bat?BAT_VS:'')+(u.gb?'varying float vGO;':''))
    .replace('#include <begin_vertex>','#include <begin_vertex>\n'+(u.skin?'vSk=_skin;':'')+(u.bat?(u.gb?BAT_BG:BAT_BV)+'vPC=t0.rgb;vPE=t1.rgb;':'')+'vHP=(modelMatrix*vec4(transformed,1.)).xyz;vHN=normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vHP;varying vec3 vHN;uniform float uDetail;float gH=0.;\n#define KIND '+(u.kind|0)+'\n'+(u.skin?'#define SKINA\nvarying vec4 vSk;\n':'')+(u.bat?'varying vec3 vPC;varying vec3 vPE;\n':'')+(u.gb?'varying float vGO;\n':'')+'#define SECK '+(u.kind===1?'.78':u.kind===2?'.62':'.7')+'\n'+(det?'#define SURF_DETAIL\n':'')+(u.halo?'#define SURF_HALO\n':'')
      +'uniform float uSec;uniform mat4 uProj;uniform mat4 uViewInv;uniform vec3 uCapN;uniform float uCapB;\nfloat capVor(vec2 p){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=i+g;vec2 o=fract(sin(vec2(dot(q,vec2(127.1,311.7)),dot(q,vec2(269.5,183.3))))*43758.5453);float d=length(g+o-f);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return d2-d1;}\nuniform int uLmCount;uniform int uLmSel;uniform float uLmK;uniform vec3 uLmP[64];uniform vec3 uLmN[64];uniform vec3 uLmC[64];uniform float uLmR[64];\n'+(det?GLSL_NOISE:''))
    .replace('vec4 diffuseColor = vec4( diffuse, opacity );',u.gb?'vec4 diffuseColor = vec4( vPC, vGO );':u.bat?'vec4 diffuseColor = vec4( vPC, opacity );':'vec4 diffuseColor = vec4( diffuse, opacity );')
    .replace('vec3 totalEmissiveRadiance = emissive;',u.bat?'vec3 totalEmissiveRadiance = vPE;':'vec3 totalEmissiveRadiance = emissive;')
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>
    #ifdef SKINA
    {float ao=smoothstep(.0,.92,vSk.g);vec3 aoc=mix(vec3(.42,.17,.11),vec3(1.),ao);reflectedLight.indirectDiffuse*=aoc;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=mix(vec3(.72,.5,.44),vec3(1.),ao);}
    #endif
    #if KIND==4
    {float nv=saturate(dot(normal,normalize(vViewPosition)));
     #if NUM_DIR_LIGHTS>0
     float nl=dot(normal,directionalLights[0].direction),w=smoothstep(-.42,.05,nl)*(1.-smoothstep(.02,.5,nl));
     reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.30,.075,.035)*w*RECIPROCAL_PI*1.4;
     #endif
     reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.82,.72)*pow(1.-nv,3.5)*.16;}
    #endif`)
    .replace('#include <color_fragment>',`#include <color_fragment>
    #ifdef SKINA
    {float r=(vSk.r-.5)*2.;vec3 b0=diffuseColor.rgb;
     b0=mix(b0,b0*vec3(1.04,.66,.60),max(r,0.)*.62);b0=mix(b0,b0*vec3(1.05,1.03,.93),max(-r,0.));
     b0=mix(b0,b0*vec3(.70,.88,.98),vSk.b*.30);
     b0=mix(b0,b0*vec3(.83,.40,.40),smoothstep(.0,.9,vSk.a)*.85);diffuseColor.rgb=b0;}
    #endif
    #ifdef SURF_DETAIL
    {gH=surfH(vHP,length(fwidth(vHP)));diffuseColor.rgb*=1.+(gH-.45)*CAMP*uDetail;
     #if KIND==4
      {float px=length(fwidth(vHP));float m1=vn(vHP*26.)-.5,m2=vn(vHP*95.+7.)-.5;diffuseColor.rgb*=1.+vec3(.035,-.045,-.055)*(m1*1.5+m2)*min(1.,uDetail);float fr=smoothstep(.80,.93,vn(vHP*330.))*FADE(330.);diffuseColor.rgb*=1.-vec3(.10,.17,.20)*fr*smoothstep(.45,.75,vn(vHP*19.+3.))*min(1.,uDetail);}
     #endif
     #if KIND==6
      diffuseColor.rgb*=.55+.95*fbm(vec3(vHP.x*620.,vHP.y*38.,vHP.z*620.));
     #endif
     #if KIND==1
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.84,.72,.58),clamp((.42-gH)*1.6,0.,1.)*min(1.,uDetail)*.55);
     #endif
    }
    #endif
    #ifdef SURF_HALO
    {float bw=0.;vec3 bc=vec3(1.);vec3 hn=normalize(vHN);
     for(int i=0;i<64;i++){if(i>=uLmCount)break;float r=uLmR[i]*uLmK*(i==uLmSel?1.4:1.);float d=distance(vHP,uLmP[i]);if(d>r)continue;if(dot(hn,uLmN[i])<.0)continue;
       float w=1.-d/r;w=w*w*(3.-2.*w);w=min(1.,w*1.6)*(i==uLmSel?.95:(uLmSel>=0?.45:.8));if(w>bw){bw=w;bc=uLmC[i];}}
     diffuseColor.rgb=mix(diffuseColor.rgb,bc,bw);}
    #endif`)
    .replace('#include <dithering_fragment>',`#include <dithering_fragment>
 #if defined(CLIPCAP) && NUM_CLIPPING_PLANES > 0
 if(!gl_FrontFacing){
  vec4 pl=clippingPlanes[0];vec3 Q=vClipPosition;float tt=pl.w/dot(Q,pl.xyz);vec3 Pb=-Q*tt;
  vec4 cp=uProj*vec4(Pb,1.);gl_FragDepth=clamp(cp.z/cp.w*.5+.5-uCapB,0.,1.);
  vec3 W=(uViewInv*vec4(Pb,1.)).xyz;vec3 an=abs(uCapN);vec2 pc=an.y>.5?W.xz:an.x>.5?W.zy:W.xy;float f=1.;
  #if KIND==2
   f=mix(.68,1.04,smoothstep(.02,.16,capVor(pc/.0032)))*mix(.94,1.04,capVor(pc/.0007));
  #elif KIND==1
   f=mix(.78,1.05,smoothstep(.04,.3,capVor(pc/.0013)));
  #else
   f=mix(.9,1.03,capVor(pc/.0015));
  #endif
  gl_FragColor=linearToOutputTexel(vec4(diffuseColor.rgb*SECK*f,1.));
 } else gl_FragDepth=gl_FragCoord.z;
 #else
 if(!gl_FrontFacing)gl_FragColor=linearToOutputTexel(vec4(diffuseColor.rgb*.42,1.));
 #endif`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    #ifdef SURF_DETAIL
     roughnessFactor=clamp(roughnessFactor+(.45-gH)*.3*uDetail,.18,1.);
    #endif
    #ifdef SKINA
     roughnessFactor=clamp(roughnessFactor-.16*vSk.a-.05*max(vSk.r-.6,0.),.2,1.);
    #endif
    #if KIND==7
     roughnessFactor=.16;
    #endif`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    #ifdef SURF_DETAIL
    {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
     vec3 g=sign(dt)*(dFdx(gH)*r1+dFdy(gH)*r2);normal=normalize(abs(dt)*normal-BUMP*uDetail*g);}
    #endif`)}
function ingest(gltf,s){
  const root=gltf.scene;root.updateMatrixWorld(true);const owners=new Map();
  root.traverse(o=>{
    if(!o.isMesh)return;
    const owner=o.userData.name!==undefined?o:o.parent,name=owner&&owner.userData.name;
    const mn=(o.material&&o.material.name)||'';
    if(!name||mn==='Text'){o.visible=false;return}
    let p=owners.get(owner);
    if(!p){const [base,side]=splitName(name),nm=CAT.names[name];
      p={id:parts.length,name,base,side,sys:s,mat:mn.replace(/-\d+$/,''),meshes:[],fr:nm?nm[0]:'',la:nm?nm[1]:'',en:base,hidden:false,ghost:false,lmOn:false,flash:0,box:null};
      if(s.id==='insertions'){const m=name.match(/^(.*)\.([oe])(\d*)([lr])?$/);if(m){p.ins={muscle:m[1].replace(/^\(|\)$/g,''),type:m[2],side:m[4]||''};p.en=p.ins.muscle;p.side=p.ins.side}}
      if(/segment of liver|^Posterior segment of liver/.test(base))p.optKey='Segments';else if(base==='Liver')p.optNeg='Segments';
      if(/^Eye of face/.test(base))p.decor=true;
      p.hidden=defHidden(p);
      owners.set(owner,p);parts.push(p);s.parts.push(p);LOADED.add(name)}
    const base=tint(mn,o.material.color||new THREE.Color(1,1,1),s,p.base);
    const mat=new THREE.MeshStandardMaterial({color:base.clone(),roughness:s.rough,metalness:0,envMapIntensity:.7,side:o.material.side});
    mat.userData.kind=kindOf(mn,s);if(o.geometry.attributes._skin)mat.userData.skin=true;if(mn==='Skin-in')o.userData.inner=true;if(s.id==='regions')mat.roughness=mat.userData.kind===6?.58:.52;mat.userData.side0=[0,1,2].includes(mat.userData.kind)&&s.id!=='regions'?THREE.DoubleSide:o.material.side;mat.side=mat.userData.side0;
    mat.userData.capB={value:({1:4,2:3,0:2,3:1}[mat.userData.kind]||0)*4e-6+(hash(name)%997)*2e-9};
    if(mat.userData.kind===3&&s.id!=='lymphatique'){mat.polygonOffset=true;mat.polygonOffsetFactor=0;mat.polygonOffsetUnits=-2}
    mat.onBeforeCompile=surfCompile;mat.customProgramCacheKey=surfKey;o.castShadow=o.receiveShadow=true;
    if(s.id==='insertions'){mat.polygonOffset=true;mat.polygonOffsetFactor=-3;mat.polygonOffsetUnits=-3}
    mat.userData.base=base;o.material=mat;o.userData.part=p;p.meshes.push(o);o.matrixAutoUpdate=false});
  // hiérarchie aplatie : dans les modèles, certains maillages sont enfants d'autres (ex. artère radiale sous l'artère brachiale) ; masquer le parent masquait les enfants
  const ms=[];root.traverse(o=>{if(o.isMesh&&o.parent!==root)ms.push(o)});for(const m of ms)root.attach(m);
  root.traverse(o=>{o.matrixAutoUpdate=false});root.updateMatrixWorld(true);world.add(root)}
const title=p=>p.ins?(p.ins.type==='o'?'Origine — ':'Terminaison — ')+(p.fr||p.en):/^\?/.test(p.base)?'Structure non identifiée':(p.fr||p.en);
const sideFr=p=>p.side==='r'?'droite':p.side==='l'?'gauche':'';
function pbox(p){if(!p.box){p.box=new THREE.Box3();for(const m of p.meshes){const g=m.geometry;if(!g.boundingBox||SEX==='f'&&!g.userData.bbOk){g.computeBoundingBox();g.computeBoundingSphere();g.userData.bbOk=1}/* les boîtes des fichiers « femme » sont fausses */p.box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld))}p.center=p.box.getCenter(new THREE.Vector3());p.radius=p.box.getSize(new THREE.Vector3()).length()/2}return p.box}
const GOLD=new THREE.Color(0xffa41f),GREEN=new THREE.Color(0x4fd47f),RED=new THREE.Color(0xf0604e),HOVC=new THREE.Color(0x63c8ff),TYC=new THREE.Color(0x3d8bff);let INPQ=false;
function apply(p){visV++;
  const vis=p.sys.on&&!p.hidden&&!(p.decor&&SYSID.nerfs&&SYSID.nerfs.on),sel=(p===S.sel||S.multi.has(p))&&!p.lmOn,hov=p===S.hov;
  for(const m of p.meshes){const v1=vis&&(!m.userData.inner||clip.on||skinCut()),inB=BAT.on&&m.userData.bi!==undefined&&!p.lmOn;if(m.userData.vv!==(v1?p.ghost?2:1:0)){m.userData.vv=v1?p.ghost?2:1:0;shD=true}m.visible=v1&&!inB;const mt=m.material;
    if(mt.transparent!==p.ghost){mt.transparent=p.ghost;mt.depthWrite=!p.ghost;mt.needsUpdate=true}
    mt.opacity=p.ghost?(p.cg===2?.3:p.cg?(p.sys.id==='squelette'?.2:.1):CFG.ghost):1;m.renderOrder=p.ghost?5:0;m.castShadow=!p.ghost;
    if(p.flash){mt.color.copy(p.flash>0?GREEN:RED);mt.emissive.copy(mt.color).multiplyScalar(.25)}
    else if(sel&&Q.on&&p.sys.id==='nerfs'){mt.color.copy(TYC);mt.emissive.setRGB(.04,.12,.35)}
    else if(sel){mt.color.copy(mt.userData.base).lerp(GOLD,.82);mt.emissive.setRGB(.26,.13,.0)}
    else if(p.pqT){mt.color.copy(mt.userData.base).lerp(TYC,.8);mt.emissive.setRGB(.03,.08,.2)}
    else{mt.color.copy(mt.userData.base);if(p.pqDone)mt.color.lerp(GREEN,.55);if(hov&&INPQ){mt.color.lerp(HOVC,.5);mt.emissive.setRGB(.03,.07,.1)}else if(hov)mt.emissive.setRGB(.06,.085,.08);else mt.emissive.setRGB(0,0,0)}
    if(m.userData.bi!==undefined)batSet(m,v1&&inB&&!p.ghost,v1&&inB&&p.ghost?mt.opacity:0)}
  pickDirty=visDirty=capsDirty=batV=true;_sc=null;invalidate()}
const WHITEISH=new THREE.Color(0xf1e9d8);
const applyAll=()=>{_sc=null;parts.forEach(apply)};
// face interne de la peau : utile seulement si la peau est ouverte (coupe, région masquée)
let _sc=null;const skinCut=()=>{if(_sc===null)_sc=!!SYSID.regions&&SYSID.regions.parts.some(q=>q.hidden&&!defHidden(q)&&!q.decor);return _sc};
// ---- rendu par lots : les structures pleines d'un système sont dessinées en quelques appels au lieu de plusieurs centaines ; couleur et visibilité lues dans une petite texture
const BAT={on:true,n:0,W:256,data:null,tex:null,uPT:{value:null},g:new THREE.Group(),h:new THREE.Group()};BAT.g.matrixWorldAutoUpdate=BAT.h.matrixWorldAutoUpdate=false;scene.add(BAT.g,BAT.h);// h : les mêmes lots, pour ce qui est en transparence
const BAT_VS='attribute float aPid;uniform sampler2D uPT;varying vec3 vPC;varying vec3 vPE;',BAT_BV='int pi=int(aPid+.5)*2;vec4 t0=texelFetch(uPT,ivec2(pi&255,pi>>8),0),t1=texelFetch(uPT,ivec2((pi+1)&255,(pi+1)>>8),0);if(t0.a<.5)transformed=vec3(0.,-60.,0.);',BAT_BG=BAT_BV.replace('t0.a<.5','t1.a<.005')+'vGO=t1.a;';
const batDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});batDepth.onBeforeCompile=sh=>{sh.uniforms.uPT=BAT.uPT;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float aPid;uniform sampler2D uPT;').replace('#include <begin_vertex>','#include <begin_vertex>\n'+BAT_BV)};batDepth.customProgramCacheKey=()=>'batD';
function batGrow(n){const rows=Math.max(8,Math.ceil(n*2/BAT.W)),need=rows*BAT.W*4;if(BAT.data&&BAT.data.length>=need)return;const d=new Float32Array(Math.ceil(need*1.5/(BAT.W*4))*BAT.W*4);if(BAT.data)d.set(BAT.data);BAT.data=d;if(BAT.tex)BAT.tex.dispose();
  BAT.tex=new THREE.DataTexture(d,BAT.W,d.length/4/BAT.W,THREE.RGBAFormat,THREE.FloatType);BAT.tex.needsUpdate=true;BAT.uPT.value=BAT.tex}
function batSet(m,v,go=0){const i=m.userData.bi*8,d=BAT.data,c=m.material.color,e=m.material.emissive;d[i]=c.r;d[i+1]=c.g;d[i+2]=c.b;d[i+3]=v?1:0;d[i+4]=e.r;d[i+5]=e.g;d[i+6]=e.b;d[i+7]=go;BAT.tex.needsUpdate=true}
// version allégée pour les vues larges : sommets regroupés sur une grille fine (même tampon, second index)
function lodIndex(P,I,ranges,N){const R=new Int32Array(P.length/3);let cap=1<<15,H=null,KX,KY,KZ;
  for(const [a,b,cell] of ranges){const n=b-a;let sz=1<<10;while(sz<n*2)sz<<=1;H=new Int32Array(sz).fill(-1);const X=new Int32Array(n*3),D=new Uint8Array(n);
    for(let i=0;i<n;i++){const j=(a+i)*3,x=Math.floor(P[j]/cell),y=Math.floor(P[j+1]/cell),z=Math.floor(P[j+2]/cell);X[i*3]=x;X[i*3+1]=y;X[i*3+2]=z;const u=(a+i)*4,nx=N[u],ny=N[u+1],nz=N[u+2],ax=Math.abs(nx),ay=Math.abs(ny),az=Math.abs(nz),dd=D[i]=ax>ay&&ax>az?(nx>0?0:1):ay>az?(ny>0?2:3):(nz>0?4:5);let h=(Math.imul(dd,2654435)^Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&(sz-1);
      while(true){const e=H[h];if(e<0){H[h]=i;R[a+i]=a+i;break}if(D[e]===dd&&X[e*3]===x&&X[e*3+1]===y&&X[e*3+2]===z){R[a+i]=a+e;break}h=(h+1)&(sz-1)}}}
  const o=new Uint32Array(I.length);let q=0;for(let i=0;i<I.length;i+=3){const a=R[I[i]],b=R[I[i+1]],c=R[I[i+2]];if(a!==b&&b!==c&&a!==c){o[q++]=a;o[q++]=b;o[q++]=c}}return o.slice(0,q)}
function batLod(){const far=camera.position.distanceTo(controls.target)*(30/CFG.fov)*(moving?1.6:1)>1.7;if(BAT.far===far)return;BAT.far=far;for(const b of BAT.g.children)if(b.userData.lod)b.geometry.setIndex(far?b.userData.lod:b.userData.full)}
function batBuild(ps){BAT.far=undefined;const G=new Map(),v=new THREE.Vector3(),nm=new THREE.Matrix3();
  for(const p of ps){if(p.ins)continue;pbox(p);for(const m of p.meshes){if(m.userData.bi!==undefined)continue;const mt=m.material,k=[mt.userData.kind,mt.side,mt.roughness,!!mt.userData.skin,mt.polygonOffset,p.center.y/.36|0].join();if(!G.has(k))G.set(k,[]);G.get(k).push(m)}}
  for(const ms of G.values()){let nv=0,ni=0;for(const m of ms){const g=m.geometry;nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
    const P=new Float32Array(nv*3),N=new Int8Array(nv*4),I=new Uint32Array(ni),K=new Float32Array(nv),mt0=ms[0].material,sk=mt0.userData.skin?new Uint8Array(nv*4):null;let o=0,q=0;const rg=[];batGrow(BAT.n+ms.length);
    for(const m of ms){const g=m.geometry,p=g.attributes.position,n=g.attributes.normal,c=p.count,id=BAT.n++,s=g.attributes._skin;m.userData.bi=id;nm.getNormalMatrix(m.matrixWorld);const flip=m.matrixWorld.determinant()<0;
      for(let i=0;i<c;i++){const j=o+i;v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);P[j*3]=v.x;P[j*3+1]=v.y;P[j*3+2]=v.z;if(n){v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();N[j*4]=v.x*127;N[j*4+1]=v.y*127;N[j*4+2]=v.z*127}K[j]=id;
        if(sk){sk[j*4]=s.getX(i)*255;sk[j*4+1]=s.getY(i)*255;sk[j*4+2]=s.getZ(i)*255;sk[j*4+3]=s.getW(i)*255}}
      const ix=g.index?g.index.array:null,cn=ix?ix.length:c;for(let i=0;i<cn;i+=3){const a=ix?ix[i]:i,b=ix?ix[i+1]:i+1,d=ix?ix[i+2]:i+2;I[q++]=o+a;I[q++]=o+(flip?d:b);I[q++]=o+(flip?b:d)}
      if(m.geometry.boundingBox){const p0=m.userData.part;rg.push([o,o+c,Math.max(.0007,Math.min(mt0.userData.kind===3?.0009:.002,p0.radius*.03))])}else rg.push([o,o+c,1e-6]);o+=c}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,4,true));g.setAttribute('aPid',new THREE.BufferAttribute(K,1));if(sk)g.setAttribute('_skin',new THREE.BufferAttribute(sk,4,true));g.setIndex(new THREE.BufferAttribute(I,1));g.computeBoundingSphere();g.computeBoundingBox();
    const mt=mt0.clone();mt.userData=Object.assign({},mt0.userData,{bat:true,capM:null});mt.onBeforeCompile=surfCompile;mt.customProgramCacheKey=surfKey;mt.color.set(0xffffff);mt.emissive.set(0);
    const b=new THREE.Mesh(g,mt);b.castShadow=b.receiveShadow=true;b.customDepthMaterial=batDepth;b.matrixAutoUpdate=false;b.raycast=()=>{};b.userData.ms=ms;if(ni>30000){const L=lodIndex(P,I,rg,N);if(L.length<ni*.75){b.userData.full=g.index;b.userData.lod=new THREE.BufferAttribute(L,1)}}BAT.g.add(b);const gm=mt.clone();gm.userData=Object.assign({},mt.userData,{gb:true,skin:mt.userData.skin});gm.onBeforeCompile=surfCompile;gm.customProgramCacheKey=surfKey;gm.transparent=true;gm.depthWrite=false;const gh=new THREE.Mesh(g,gm);gh.matrixAutoUpdate=false;gh.raycast=()=>{};gh.renderOrder=5;gh.visible=false;b.userData.gh=gh;BAT.h.add(gh)}}
function batSync(){for(const b of BAT.g.children){let v=false,w=false;if(BAT.on)for(const m of b.userData.ms){const i=m.userData.bi*8;if(BAT.data[i+3])v=true;if(BAT.data[i+7])w=true;if(v&&w)break}b.visible=v;b.userData.gh.visible=w}batV=false}
let batV=true;function setBat(on){on=on&&!clip.on;if(BAT.on===on)return;BAT.on=on;BAT.g.visible=BAT.h.visible=on;applyAll()}

const dracoL=new DRACOLoader().setDecoderPath(CDN+'libs/draco/gltf/');
const gltfL=new GLTFLoader().setDRACOLoader(dracoL).setMeshoptDecoder(MeshoptDecoder);
let loading=0;
function setLoader(f){const el=$('#loader');el.style.opacity=f>=1?0:1;el.style.width=(f>=1?100:Math.max(4,f*100))+'%';if(f>=1)setTimeout(()=>{if(!loading)el.style.width='0'},450)}
function loadSys(s){
  if(s.promise)return s.promise;
  s.state='loading';loading++;sysRow(s);
  s.promise=(async()=>{
    s.xl=s.xl||{};const files=s.files.concat(Object.keys(s.extra||{}).filter(k=>OPT[k]).map(k=>(s.xl[k]=1,s.extra[k])));
    const prog=files.map(()=>0);
    try{
      const gl=await Promise.all(files.map((f,i)=>new Promise((res,rej)=>gltfL.load(EXPORT+encodeURI(f),res,e=>{if(e.total){prog[i]=e.loaded/e.total;s.prog=prog.reduce((a,b)=>a+b,0)/prog.length;sysRow(s);if(!s.quiet)setLoader(s.prog*.95)}},rej))));
      gl.forEach(g=>ingest(g,s));if(!s.internal){await new Promise(r=>setTimeout(r));batBuild(s.parts)}s.state='ready';s.parts.forEach(apply);indexSys(s);
    }catch(e){s.state='';s.promise=null;toast('Impossible de charger « '+s.label+' »');throw e}
    finally{loading--;setLoader(1);sysRow(s)}
  })();
  return s.promise}
async function setSys(s,on){
  if(on&&s.state!=='ready'){try{await loadSys(s)}catch{return}}
  s.on=on;if(on&&CURV&&!s.internal){let n=0;for(const p of s.parts){if(p.ins)continue;p.ghost=false;p.hidden=defHidden(p)||!CURV.f(p);if(!p.hidden)n++}toast((SHORT[s.id]||s.label)+' : '+n+' structure'+(n>1?'s':'')+' de la vue « '+CURV.n+' »')}
  s.parts.forEach(apply);sysRow(s);buildTree();if(!on&&S.sel&&S.sel.sys===s)select(null)}

// accélération du pointage (BVH), chargée en option
import('https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.7.0/build/index.module.js').then(m=>{
  THREE.Mesh.prototype.raycast=function(rc,hits){const g=this.geometry;
    if(g&&!g.boundsTree&&!g.userData.noBvh&&g.attributes.position&&g.attributes.position.count>1200){try{g.boundsTree=new m.MeshBVH(g)}catch{g.userData.noBvh=true}}
    m.acceleratedRaycast.call(this,rc,hits)}}).catch(()=>{});

// ------------------------------------------------------------------ pointage
const rc=new THREE.Raycaster(),ndc=new THREE.Vector2();
const clip={on:false,axis:'x',flip:false,plane:new THREE.Plane(new THREE.Vector3(-1,0,0),0),box:null};
function pick(ev,pins=true){
  const r=canvas.getBoundingClientRect();ndc.set((ev.clientX-r.left)/r.width*2-1,-(ev.clientY-r.top)/r.height*2+1);rc.setFromCamera(ndc,camera);
  if(PQ.on){if(PQ.st==='menu')return null;if(!pqHovM()||PQ.st==='end'){const h=rc.intersectObjects(PQ.pins.filter(s=>s.visible&&!s.userData.occ),false);return h.length?{pq:h[0].object.userData.i}:null}return pqMap(pickParts())}
  if(pins&&LM.bone){const h=rc.intersectObjects(LM.pins.filter(s=>s.visible),false);if(h.length)return{lm:h[0].object.userData.i}}
  return pickParts()}
function pickList(){if(pickDirty){pickables=[];for(const p of parts)if(p.sys.on&&!p.hidden&&!p.ghost)for(const m of p.meshes)pickables.push(m);pickDirty=false}return pickables}
function pickParts(){
  rc.firstHitOnly=!clip.on;
  const hits=rc.intersectObjects(pickList(),false);
  if(clip.on&&clip.plane.distanceToPoint(camera.position)<0){const X=new THREE.Vector3();
    if(rc.ray.intersectPlane(clip.plane,X)){const tX=X.distanceTo(rc.ray.origin),cnt=new Map();
      for(const h of hits){const p=h.object.userData.part;if(h.distance>tX&&p.capped)cnt.set(p,(cnt.get(p)||0)+1)}
      let best=null,bp=-1;for(const [p,c] of cnt)if(c%2&&p.capPri>bp){bp=p.capPri;best=p}
      if(best)return{part:best,point:X}}}
  for(const h of hits){if(clip.on&&clip.plane.distanceToPoint(h.point)<0)continue;if(clip.on&&h.face&&h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(rc.ray.direction)>0&&!h.object.userData.part.capped)continue;return{part:h.object.userData.part,point:h.point}}
  return null}
let down=null,hovRaf=0,lastMove=null;
canvas.addEventListener('contextmenu',e=>e.preventDefault());addEventListener('dragstart',e=>{if(e.target.tagName==='IMG'||e.target===canvas)e.preventDefault()});addEventListener('selectstart',e=>{const t=e.target.nodeType===3?e.target.parentElement:e.target;if(!t||!t.closest||!t.closest('input,textarea,#desc,.note'))e.preventDefault()});
canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,b:e.button};$('#results').classList.remove('on');if(innerWidth<=820&&!$('#left').classList.contains('closed'))leftOpen(false)});
canvas.addEventListener('pointerup',e=>{if(!down)return;const d=Math.hypot(e.clientX-down.x,e.clientY-down.y),b=down.b;down=null;if(d<5&&b===0)onClick(e)});
canvas.addEventListener('pointermove',e=>{lastMove=e;if(e.buttons||moving)return;if(!hovRaf)hovRaf=requestAnimationFrame(()=>{hovRaf=0;onHover(lastMove)})});
canvas.addEventListener('pointerleave',()=>{if(PQ.on&&pqHovM())pqHover(-1);else setHover(null);setLmHover(-1);hideTip()});
canvas.addEventListener('dblclick',e=>{const h=pick(e,false);if(h&&h.part&&!Q.on){select(h.part);focusSel()}});
function setHover(p){if(S.hov===p)return;const o=S.hov;S.hov=p;if(o)apply(o);if(p)apply(p)}
function onHover(e){
  const h=pick(e);canvas.style.cursor=h?(DIS?'crosshair':'pointer'):'';if(PQ.on){hideTip();if(pqHovM()&&PQ.st==='play'&&!PQ.lock)pqHover(h?h.pq:-1);return}
  if(h&&h.lm!==undefined){setHover(null);setLmHover(h.lm);if(!Q.on&&!(LEG.mute&&CFG.labels)){const L=LM.list[h.lm];showTip(e,L.fr||L.en,LA(L.la))}else hideTip();return}
  setLmHover(-1);
  if(Q.on&&(Q.mode||'').startsWith('lm')){setHover(null);hideTip();return}
  setHover(h?h.part:null);
  if(h&&!Q.on&&CFG.tips&&!(LEG.on&&LEG.mute))showTip(e,title(h.part)+(h.part.side?' · '+sideFr(h.part):''),LA(h.part.la));else hideTip()}
function onClick(e){
  const h=pick(e);
  if(PQ.on){pqClick(h);return}
  if(Q.on){quizClick(h,e);return}
  if(h&&h.lm!==undefined){if(!S.sel&&LM.bone)select(LM.bone);selectLm(h.lm,true);return}
  if((e.shiftKey||e.metaKey||e.ctrlKey||MULTI)&&h&&h.part){toggleMulti(h.part);return}
  if((EX.on||EX.arm)&&h&&h.part&&h.point){exClick(h);select(h.part);return}
  if(DIS&&h&&h.part){pushUndo();const p=h.part;p.hidden=true;apply(p);if(S.sel===p)select(null);setHover(null);hideTip();buildTree();return}
  select(h?h.part:null)}
const tip=$('#tip');
function showTip(e,a,b){tip.innerHTML=esc(a)+(b?'<small>'+esc(b)+'</small>':'');tip.style.display='block';const w=tip.offsetWidth;tip.style.left=Math.min(innerWidth-w-8,e.clientX+14)+'px';tip.style.top=(e.clientY+16)+'px'}
function hideTip(){tip.style.display='none'}
let toastT=0;function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toastT);toastT=setTimeout(()=>t.style.display='none',3200)}

// ------------------------------------------------------------------ sélection, visibilité, annulation
const undoStack=[];
let AVI=-1,CURV=null;// vue active : les systèmes ajoutés ensuite n'affichent que cette zone
function boxPred(ps,pad=.03){const b=new THREE.Box3();ps.forEach(p=>b.union(pbox(p)));b.expandByScalar(pad);return p=>{pbox(p);return b.containsPoint(p.center)}}
function setCurv(n,f){if(!n)AVI=-1;CURV=n&&f?{n,f,i:AVI}:null;const el=$('#curv');if(el){el.classList.toggle('on',!!CURV);if(CURV)el.querySelector('span').textContent=CURV.n;el.classList.toggle('av',!!CURV&&AVI>=0)}}
const snap=()=>({on:SYS.map(s=>s.on),st:parts.map(p=>(p.hidden?1:0)|(p.ghost?2:0)),cv:CURV});
function restore(sn){AVI=sn.cv?sn.cv.i??-1:-1;setCurv(sn.cv&&sn.cv.n,sn.cv&&sn.cv.f);SYS.forEach((s,i)=>{s.on=sn.on[i]&&s.state==='ready'});parts.forEach((p,i)=>{p.cg=false;const v=sn.st[i];if(v===undefined){p.hidden=defHidden(p);p.ghost=false}else{p.hidden=!!(v&1);p.ghost=!!(v&2)}});applyAll();SYS.forEach(sysRow);buildTree()}
const redoStack=[];const pushUndo=()=>{undoStack.push(snap());if(undoStack.length>40)undoStack.shift();redoStack.length=0};
function redo(){if(Q.on)return;const s=redoStack.pop();if(!s){toast('Rien à rétablir');return}undoStack.push(snap());exOff();restore(s);card()}
function undo(){if(Q.on)return;const s=undoStack.pop();if(!s){toast('Rien à annuler');return}if(INS.owner)closeIns(true);redoStack.push(snap());restore(s);if(LM.bone&&(LM.bone.hidden||!LM.bone.sys.on))closeLm();card()}
function select(p,fly){
  if(S.multi.size){const a=[...S.multi];S.multi.clear();a.forEach(apply)}
  const o=S.sel;if(o===p){if(fly&&p)focusSel();card();return}
  if(p&&LM.bone&&LM.bone!==p)closeLm();
  if(INS.owner&&INS.owner!==p&&!(p&&p.ins))closeIns();
  S.sel=p;if(o)apply(o);if(p)apply(p);card();markTree();if(fly&&p)focusSel();if(p&&innerWidth<=820&&!$('#left').classList.contains('closed'))leftOpen(false)}
function bestDir(p){const cur=camera.position.clone().sub(controls.target).normalize(),pl=pickList();if(p.hidden||p.ghost||pl.length<8||clip.on)return null;const rr=new THREE.Raycaster(),v=new THREE.Vector3(),S0=[];rr.firstHitOnly=true;
  for(const m of p.meshes){const P=m.geometry.attributes.position,st=Math.max(1,P.count/5|0);for(let i=0;i<P.count&&S0.length<10;i+=st)S0.push(v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld).clone())}
  const vis=d=>{let k=0;for(const q of S0){rr.set(v.copy(q).addScaledVector(d,3),d.clone().negate());rr.far=3-.0015;const h=rr.intersectObjects(pl,false).find(x=>x.object.userData.part!==p);if(!h)k++}return k/S0.length};
  const v0=vis(cur);if(v0>=.3)return null;let bd=null,bv=v0+.15;for(const a of[180,90,-90,45,-45,135,-135]){const d=cur.clone();d.y=Math.min(.3,Math.max(-.3,d.y));d.applyAxisAngle(new THREE.Vector3(0,1,0),a*Math.PI/180).normalize();const k=vis(d);if(k>bv){bv=k;bd=d}}return bd}
function focusSel(){const p=S.sel;if(!p)return;pbox(p);let d=null;if(!p.exOff)try{d=bestDir(p)}catch{}flyTo(p.exOff?p.center.clone().add(p.exOff):p.center,Math.max(p.radius*1.25,.035),d)}
function visibleBox(){const b=new THREE.Box3();for(const p of parts)if(p.sys.on&&!p.hidden&&!p.ghost)b.union(pbox(p));return b}
function fitAll(dir,ms,bx){const b=bx||visibleBox();if(b.isEmpty())return;const c=b.getCenter(new THREE.Vector3()),v=(dir?dir.clone():camera.position.clone().sub(controls.target)).normalize();if(!isFinite(v.x)||!v.lengthSq())v.set(0,0,1);
  const r=new THREE.Vector3(0,1,0).cross(v);if(r.lengthSq()<1e-4)r.set(1,0,0);r.normalize();const u=v.clone().cross(r);let w=0,h=0,d=0;for(let i=0;i<8;i++){const q=new THREE.Vector3(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).sub(c);w=Math.max(w,Math.abs(q.dot(r)));h=Math.max(h,Math.abs(q.dot(u)));d=Math.max(d,q.dot(v))}
  const t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),D=Math.max(h/t/(innerWidth<=820?.8:AVI>=0?.74:.84),w/t/(camera.aspect*VO.free*.92),.05)+d;
  tw={t0:performance.now(),ms:ms||650,p0:camera.position.clone(),p1:c.clone().addScaledVector(v,D),q0:controls.target.clone(),q1:c};invalidate()}
function isolate(p){pushUndo();for(const q of parts){q.ghost=false;q.hidden=q.ins?!(INS.owner===p&&INS.parts.includes(q)):q!==p}applyAll();buildTree();
  if(CAT.landmarks[p.name]&&LM.bone!==p)openLm(p);focusSel();card()}
function hideSel(){const p=S.sel;if(!p)return;pushUndo();p.hidden=true;apply(p);select(null);markTree()}
function ghostOthers(){const p=S.sel;if(!p)return;pushUndo();const any=parts.some(q=>q.ghost&&q!==p);for(const q of parts)if(q!==p&&!q.ins)q.ghost=!any;p.ghost=false;applyAll();card()}
function showAll(){if(Q.on)return;pushUndo();setCurv();exOff();if(INS.owner)closeIns(true);for(const p of parts){p.hidden=defHidden(p);p.ghost=false}applyAll();buildTree();card()}

// ------------------------------------------------------------------ reliefs osseux
const LM={bone:null,list:[],pins:[],sel:-1,hov:-1,quiz:false};
function boneGeo(p){
  if(p.W)return;let n=0;for(const m of p.meshes)n+=m.geometry.attributes.position.count;
  const W=new Float32Array(n*3),N=new Float32Array(n*3),v=new THREE.Vector3();let o=0;p.off=[];
  for(const m of p.meshes){p.off.push(o);const P=m.geometry.attributes.position,Nn=m.geometry.attributes.normal;
    for(let i=0;i<P.count;i++,o++){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);W[o*3]=v.x;W[o*3+1]=v.y;W[o*3+2]=v.z;
      if(Nn){v.fromBufferAttribute(Nn,i).transformDirection(m.matrixWorld);N[o*3]=v.x;N[o*3+1]=v.y;N[o*3+2]=v.z}}}
  p.W=W;p.N=N}
function pinTex(css,n){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
  x.beginPath();x.arc(32,32,25,0,7);x.fillStyle=css;x.fill();x.lineWidth=5;x.strokeStyle='#fff';x.stroke();
  x.fillStyle='#10181b';x.font='700 '+(n>9?26:30)+'px -apple-system,Segoe UI,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(n,32,34);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
function openLm(p,quiz=false){
  closeLm();exOff();const data=CAT.landmarks[p.name];if(!data||!data.length)return;
  boneGeo(p);const W=p.W,N=p.N,n=W.length/3;pbox(p);
  LM.bone=p;LM.quiz=quiz;LM.sel=LM.hov=-1;
  const tri=new THREE.Triangle(),A=new THREE.Vector3(),B=new THREE.Vector3(),C=new THREE.Vector3(),cp=new THREE.Vector3(),q=new THREE.Vector3(),fn=new THREE.Vector3();
  LM.list=data.map((d,i)=>{let bd=1e9;const s=new THREE.Vector3(),nn=new THREE.Vector3(0,0,1);q.set(d.p[0],d.p[1],d.p[2]);
    p.meshes.forEach((m,mi)=>{const o=p.off[mi],ix=m.geometry.index?m.geometry.index.array:null,nt=ix?ix.length:m.geometry.attributes.position.count;
      for(let t=0;t<nt;t+=3){const a=(o+(ix?ix[t]:t))*3,b=(o+(ix?ix[t+1]:t+1))*3,c=(o+(ix?ix[t+2]:t+2))*3;A.set(W[a],W[a+1],W[a+2]);
        if(Math.abs(A.x-q.x)>.06||Math.abs(A.y-q.y)>.06||Math.abs(A.z-q.z)>.06)continue;
        B.set(W[b],W[b+1],W[b+2]);C.set(W[c],W[c+1],W[c+2]);tri.set(A,B,C).closestPointToPoint(q,cp);const dd=cp.distanceToSquared(q);
        if(dd<bd){bd=dd;s.copy(cp);tri.getNormal(fn);if(fn.x*(N[a]+N[b]+N[c])+fn.y*(N[a+1]+N[b+1]+N[c+1])+fn.z*(N[a+2]+N[b+2]+N[c+2])<0)fn.negate();
          nn.set(N[a]+N[b]+N[c],N[a+1]+N[b+1]+N[c+1],N[a+2]+N[b+2]+N[c+2]).normalize();if(nn.lengthSq()<.5)nn.copy(fn)}}});
    if(bd>1e8){s.copy(q)}
    const col=new THREE.Color().setHSL(((i*137.508)%360)/360,.78,.6,THREE.SRGBColorSpace);
    return{...d,i,col,css:'#'+col.getHexString(),s,n:nn.clone(),snap:Math.sqrt(bd)}});
  // rayon de la zone locale : la moitié de la distance au repère voisin, bornée
  const rmax=Math.min(.02,Math.max(.007,p.radius*.13));
  for(const L of LM.list){let dn=1e9;for(const M of LM.list)if(M!==L)dn=Math.min(dn,M.s.distanceTo(L.s));L.r=Math.min(rmax,Math.max(.004,dn*.6))}
  for(const L of LM.list){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:pinTex(L.css,L.i+1),depthTest:false,depthWrite:false,sizeAttenuation:false,transparent:true}));
    sp.position.copy(L.s).addScaledVector(L.n,.0012);sp.renderOrder=20;sp.userData.i=L.i;sp.scale.setScalar(.02);pinG.add(sp);LM.pins.push(sp);
    const el=document.createElement('div');el.className='lab';el.style.setProperty('--c',L.css);el.innerHTML='<span>'+esc(L.fr||L.en)+'</span>';el.style.display='none';
    el.onclick=()=>{if(!Q.on)legTap(el,lmKey(p,L.i),()=>selectLm(L.i,true))};el.onmouseenter=()=>setLmHover(L.i);el.onmouseleave=()=>setLmHover(-1);$('#hud').appendChild(el);L.el=el;L.w=0;
    const ln=document.createElementNS('http://www.w3.org/2000/svg','line');ln.setAttribute('stroke',L.css);ln.style.display='none';$('#hudSvg').appendChild(ln);L.ln=ln}
  LM.list.forEach((L,k)=>{if(k<64){LMU.uLmP.value[k].copy(L.s);LMU.uLmN.value[k].copy(L.n);LMU.uLmC.value[k].set(L.col.r,L.col.g,L.col.b);LMU.uLmR.value[k]=L.r}});LMU.uLmCount.value=Math.min(64,LM.list.length);
  for(const m of p.meshes){m.material.userData.halo=true;m.material.needsUpdate=true}
  p.lmOn=true;document.body.classList.add('haslm');paintLm();apply(p);if(!quiz){if(LEG.on)legSet(false);legUI()}}
const V64=()=>Array.from({length:64},()=>new THREE.Vector3());
const LMU={uLmCount:{value:0},uLmSel:{value:-1},uLmK:{value:1},uLmP:{value:V64()},uLmN:{value:V64()},uLmC:{value:V64()},uLmR:{value:new Float32Array(64)}};
function paintLm(){LMU.uLmSel.value=LM.sel;LMU.uLmK.value=CFG.halo;invalidate()}
function closeLm(){
  const p=LM.bone;if(!p)return;
  for(const s of LM.pins){pinG.remove(s);s.material.map.dispose();s.material.dispose()}
  for(const L of LM.list){L.el.remove();L.ln.remove()}
  for(const m of p.meshes){m.material.userData.halo=false;m.material.needsUpdate=true}
  p.lmOn=false;document.body.classList.remove('haslm');LM.bone=null;LM.list=[];LM.pins=[];LM.sel=LM.hov=-1;apply(p);legUI()}
function selectLm(i,fly){
  if(!LM.bone)return;LM.sel=i===LM.sel&&!fly?-1:i;paintLm();
  $$('#cardBody .lm').forEach(b=>b.classList.toggle('sel',+b.dataset.lm===LM.sel));if(!Q.on)showDesc();
  if(fly&&LM.sel>=0){const L=LM.list[LM.sel];flyTo(L.s,Math.max(LM.bone.radius*.42,.028),L.n);const b=$('#cardBody .lm.sel');if(b)b.scrollIntoView({block:'nearest'})}
  invalidate()}
function setLmHover(i){if(LM.hov===i)return;LM.hov=i;invalidate()}
const _v=new THREE.Vector3(),_c=new THREE.Vector3(),occRc=new THREE.Raycaster();
function updatePins(){
  if(!LM.bone)return;const show=LM.bone.sys.on&&!LM.bone.hidden;
  for(const L of LM.list){const sp=LM.pins[L.i];let vis=show&&(!clip.on||clip.plane.distanceToPoint(L.s)>=0);
    if(vis){_v.copy(L.s).sub(camera.position);const d=_v.length();occRc.set(camera.position,_v.normalize());occRc.far=d-.0012;occRc.firstHitOnly=true;vis=occRc.intersectObjects(LM.bone.meshes,false).length===0}
    sp.visible=vis;
    const sel=L.i===LM.sel,hov=L.i===LM.hov;sp.scale.setScalar((sel?.031:hov?.025:.019)*CFG.pin*THREE.MathUtils.clamp(camera.aspect*1.1,.6,1));
    sp.material.opacity=(LM.sel>=0&&!sel&&!hov)?(LM.quiz&&Q.mode!=='lmfind'?.28:.6):1;sp.renderOrder=sel?22:hov?21:20}}
function layoutLabels(){
  if(!LM.bone)return;const w=innerWidth,h=innerHeight,p=LM.bone;
  const all=S.labels&&!Q.on,pts=[];
  for(const L of LM.list){const sp=LM.pins[L.i];let on=sp.visible&&(all||(L.i===LM.sel&&(!Q.on||Q.answered))||(L.i===LM.hov&&!Q.on));
    if(on){_v.copy(L.s).project(camera);if(_v.z>1||Math.abs(_v.x)>1.05||Math.abs(_v.y)>1.05)on=false;else pts.push({L,x:(_v.x+1)/2*w,y:(1-_v.y)/2*h})}
    if(!on){L.el.style.display='none';L.ln.style.display='none'}}
  if(!pts.length)return;
  // emprise de l'os à l'écran
  const b=pbox(p);let x0=1e9,x1=-1e9;
  for(let i=0;i<8;i++){_c.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).project(camera);const x=(_c.x+1)/2*w;x0=Math.min(x0,x);x1=Math.max(x1,x)}
  const padL=$('#left').classList.contains('closed')?16:344,padR=$('#card').classList.contains('on')&&innerWidth>820?346:16,mid=(x0+x1)/2;
  const colL=Math.max(padL+150,Math.min(x0-26,w-padR-320)),colR=Math.min(w-padR-150,Math.max(x1+26,padL+320));
  for(const side of[0,1]){const arr=pts.filter(q=>(q.x>=mid?1:0)===side).sort((a,b)=>a.y-b.y);let y=62;
    for(const q of arr){q.ly=Math.max(q.y,y);y=q.ly+23}
    let over=y-23-(h-84);if(over>0)for(let i=arr.length-1;i>=0;i--){const lim=(i===arr.length-1?h-84:arr[i+1].ly-23);arr[i].ly=Math.min(arr[i].ly,lim)}
    for(const q of arr){const L=q.L,el=L.el;el.style.display='block';if(!L.w)L.w=el.offsetWidth;el.classList.toggle('sel',L.i===LM.sel||L.i===LM.hov);
      const lx=side?colR:colL-L.w;el.style.transform=`translate(${lx.toFixed(1)}px,${(q.ly-10).toFixed(1)}px)`;
      const ln=L.ln;ln.style.display='';ln.setAttribute('x1',side?lx:lx+L.w);ln.setAttribute('y1',q.ly);ln.setAttribute('x2',q.x);ln.setAttribute('y2',q.y)}}}

// ------------------------------------------------------------------ insertions musculaires
const INS={owner:null,parts:[]};
async function openIns(p){
  const s=SYSID.insertions;if(!s)return;try{await loadSys(s)}catch{return}s.on=true;closeIns(true);exOff();
  let found=[];
  if(p.sys.id==='squelette'){
    boneGeo(p);if(!p.hashG){const c=.004,H=new Map(),W=p.W;for(let i=0;i<W.length;i+=3){const k=Math.floor(W[i]/c)+'_'+Math.floor(W[i+1]/c)+'_'+Math.floor(W[i+2]/c);let a=H.get(k);if(!a)H.set(k,a=[]);a.push(i)}p.hashG=H}
    const H=p.hashG,W=p.W,c=.004,bb=pbox(p).clone().expandByScalar(.006),v=new THREE.Vector3(),r2=.0032*.0032;
    for(const q of s.parts){if(!bb.intersectsBox(pbox(q)))continue;let near=0,tot=0;
      for(const m of q.meshes){const P=m.geometry.attributes.position,st=Math.max(1,Math.floor(P.count/40));
        for(let i=0;i<P.count;i+=st){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);tot++;const cx=Math.floor(v.x/c),cy=Math.floor(v.y/c),cz=Math.floor(v.z/c);let hit=false;
          for(let a=-1;a<=1&&!hit;a++)for(let b=-1;b<=1&&!hit;b++)for(let d=-1;d<=1&&!hit;d++){const arr=H.get((cx+a)+'_'+(cy+b)+'_'+(cz+d));if(!arr)continue;
            for(const g of arr){const dx=W[g]-v.x,dy=W[g+1]-v.y,dz=W[g+2]-v.z;if(dx*dx+dy*dy+dz*dz<r2){hit=true;break}}}
          if(hit)near++}}
      if(tot&&near/tot>=.45)found.push(q)}
  }else{const nb=norm(p.base),sub=/\b(head|part) of\b/.test(nb);found=s.parts.filter(q=>{if(!q.ins||(q.ins.side&&p.side&&q.ins.side!==p.side))return false;const nm=norm(q.ins.muscle);return nm===nb||(sub&&nm.length>5&&(' '+nb+' ').includes(' '+nm.replace(/ muscle$/,'')+' '))});if(found.length){p.ghost=true;apply(p)}}
  if(!found.length){toast(p.sys.id==='squelette'?'Aucune insertion musculaire modélisée sur cet os':'Insertions non modélisées pour cette structure');card();return}
  INS.owner=p;INS.parts=found;for(const q of found){q.hidden=false;apply(q)}card()}
function closeIns(silent){const o=INS.owner;for(const q of INS.parts){q.hidden=true;apply(q)}if(o&&o.sys.id!=='squelette'){o.ghost=false;apply(o)}INS.owner=null;INS.parts=[];if(!silent)card()}

// ------------------------------------------------------------------ carte
const notes=LS.get('notes',{});
function barUI(){$('#undo').classList.toggle('off',!undoStack.length);$('#redo').classList.toggle('off',!redoStack.length);let h=!!CURV;if(!h)for(const p of parts)if(p.sys.on&&!p.ins&&(p.ghost||p.hidden&&!defHidden(p))){h=true;break}$('#showAll').classList.toggle('off',!h)}
function sheetOffset(){const el=$('#card'),w=innerWidth,h=innerHeight,nar=w<=820,qz=$('#qz');if(document.body.classList.contains('inquiz')!==Q.on)document.body.classList.toggle('inquiz',Q.on);
  const L=!nar&&!$('#left').classList.contains('closed')&&!document.body.classList.contains('inpq')&&!Q.on?328:0,R=!nar&&el.classList.contains('on')?330:0;VO.tx=(R-L)/2;VO.free=Math.max(.35,(w-L-R)/w);
  VO.ty=PQ.on?Math.round(($('#pq').offsetHeight+20-62)/2):Q.on?-Math.round(qz.offsetHeight*(nar?.45:.4)):nar&&el.classList.contains('on')?Math.round(el.offsetHeight*.45)+24:nar?24:0;invalidate()}
function toggleMulti(p){
  if(S.sel){const o=S.sel;if(LM.bone)closeLm();if(INS.owner)closeIns(true);S.sel=null;if(!o.ins)S.multi.add(o);apply(o)}
  if(p.ins)return;if(S.multi.has(p))S.multi.delete(p);else S.multi.add(p);apply(p);card();markTree()}
function multiCard(){const el=$('#card'),a=[...S.multi];el.classList.add('on');
  $('#cardHead').innerHTML=`<button class="x" data-m="clear" title="Tout désélectionner">×</button><h1>${a.length} structure${a.length>1?'s':''} sélectionnée${a.length>1?'s':''}</h1><div class="en">Maj + clic pour ajouter ou retirer une structure</div>`;
  $('#cardBody').innerHTML=`<div class="acts"><button data-m="iso">Isoler</button><button data-m="hide">Masquer</button><button data-m="ghost">Estomper le reste</button><button data-m="focus">Centrer</button><button class="wide" data-m="fav">Ajouter aux favoris</button></div>
   <h3>Sélection</h3>`+a.map(p=>`<button class="lm" data-mrm="${p.id}" style="--c:var(--gold)"><i>×</i><span>${esc(title(p))}${p.side?' · '+sideFr(p):''}<small>${esc(p.sys.label)}</small></span></button>`).join('');sheetOffset()}
function multiAct(b){const a=[...S.multi];
  if(b.dataset.mrm!==undefined){toggleMulti(parts[+b.dataset.mrm]);if(!S.multi.size)card();return}
  const m=b.dataset.m;if(!m)return;
  if(m==='clear'){S.multi.clear();a.forEach(apply);card()}
  else if(m==='iso'){pushUndo();for(const q of parts){q.ghost=false;q.hidden=!!q.ins||!S.multi.has(q)}applyAll();buildTree();fitAll()}
  else if(m==='hide'){pushUndo();S.multi.clear();for(const q of a){q.hidden=true;apply(q)}buildTree();card()}
  else if(m==='ghost'){pushUndo();const any=parts.some(q=>q.ghost);for(const q of parts)if(!q.ins)q.ghost=!any&&!S.multi.has(q);applyAll()}
  else if(m==='focus'){const bx=new THREE.Box3();a.forEach(q=>bx.union(pbox(q)));flyTo(bx.getCenter(new THREE.Vector3()),bx.getSize(new THREE.Vector3()).length()/2)}
  else if(m==='fav'){for(const q of a)FAV[pkey(q)]=title(q);LS.set('fav',FAV);buildTree();toast(a.length+' structures ajoutées aux favoris')}}
// ---- fiches muscles (données intégrées : data/muscles.json)
let MUS=[];const FLD=[['Origine',1],['Terminaison',2],['Innervation',3],['Action',4]];
function ficheOf(p){if(p.sys.id!=='muscles'||!MUS.length)return null;if(p._fi!==undefined)return p._fi;if(!p.ins&&/fascia\b|bursa|sheath|retinac|septum|tendon of/i.test(p.base))return p._fi=null;const nb=' '+norm(p.ins?p.ins.muscle:p.base)+' ';let best=null;for(const m of MUS)if(nb.includes(' '+m[0]+' ')&&(!best||m[0].length>best[0].length))best=m;return p._fi=best}
function card(){
  if(S.multi.size&&!Q.on){multiCard();return}
  const p=S.sel,el=$('#card');if(!p||Q.on){el.classList.remove('on');sheetOffset();return}
  el.classList.add('on');if(el.dataset.pid!==String(p.id)){el.dataset.pid=p.id;el.classList.remove('full')}const lm=CAT.landmarks[p.name],bone=p.sys.id==='squelette',key=p.sys.id+'|'+p.base;
  const type=FUNC[p.mat]?'':TYPE[p.mat]||'';
  $('#cardHead').innerHTML=`<button class="x" data-a="close" title="Fermer (Échap)">×</button><button class="star ${FAV[key]?'on':''}" data-a="fav" title="Favori : à réviser (S)">★</button><h1>${esc(title(p))}</h1>${LA(p.la)?`<div class="la">${esc(p.la)}</div>`:''}${CFG.english&&p.en!==p.fr?`<div class="en">${esc(p.en)}</div>`:''}
   <div class="chips">${p.sys.internal?'':`<button class="chip" data-chip="sys" title="Afficher uniquement ce système">${esc(p.sys.label)}</button>`}${p.side?`<button class="chip" data-chip="side" title="Afficher uniquement ce côté du corps">Côté <b>${p.side==='r'?'droit':'gauche'}</b></button>`:''}${type?`<button class="chip" data-chip="type" title="Afficher uniquement les structures de ce type">${esc(type)}</button>`:''}${FUNC[p.mat]?`<button class="chip" data-chip="type" title="Afficher uniquement ce groupe musculaire">Groupe <b>${esc(FUNC[p.mat])}</b></button>`:''}</div>`;
  if(!p.ins&&seen(key)){const ch=$('#cardHead .chips');ch.insertAdjacentHTML('beforeend',`<span class="chip mem">${dot(key)}${LVN[stOf(key)]} · ${whenTxt(key)}</span>`)}
  const nvm=p.sys.id==='nerfs'?musOfNerve(p):[];const anyGhost=parts.some(q=>q.ghost&&q!==p);
  let h=`<div class="acts"><div class="quick"><button data-a="iso" title="Isoler (I)"><svg viewBox="0 0 24 24"><path d='M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4'/><circle cx='12' cy='12' r='3'/></svg>Isoler</button><button data-a="hide" title="Masquer (H)"><svg viewBox="0 0 24 24"><path d='m3 3 18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.8M6.5 6.6A16 16 0 0 0 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4.6-1.2'/></svg>Masquer</button>
    <button data-a="ghost" class="${anyGhost?'on':''}" title="Rendre les autres structures transparentes (G)"><svg viewBox="0 0 24 24"><circle cx='9' cy='12' r='6'/><path d='M15 6.3a6 6 0 0 1 0 11.4' stroke-dasharray='2 3'/></svg>Estomper</button><button data-a="focus" title="Centrer (F)"><svg viewBox="0 0 24 24"><circle cx='12' cy='12' r='7'/><path d='M12 2v4M12 18v4M2 12h4M18 12h4'/></svg>Centrer</button></div>
    ${lm?`<button class="wide ${LM.bone===p?'on':''}" data-a="lm">Reliefs osseux · ${lm.length}<kbd>R</kbd></button>`:''}
    ${bone&&!p.ins?`<button class="wide ${INS.owner===p?'on':''}" data-a="ins">Insertions musculaires sur cet os</button>`:''}
    ${p.sys.id==='muscles'&&FUNC[p.mat]?`<button class="wide ${INS.owner===p?'on':''}" data-a="ins">Origines et terminaisons</button>`:''}
    </div>${nvm.length?`<h3>Muscles innervés · ${nvm.length}</h3><div class="chipsW">${nvm.map((m,i)=>`<button data-nvm="${i}">${esc(musFr(m))}</button>`).join('')}</div><button class="wide nvb" data-nva="1">Les allumer en 3D</button>`:''}${(f=>f?`<h3>Fiche muscle</h3><dl class="facts">${FLD.map(x=>`<dt>${x[0]}</dt><dd>${esc(f[x[1]])}${x[1]===3&&SYSID.nerfs&&nvOf(f).length?`<button class="lk" data-nvf="1">Voir le nerf</button>`:''}</dd>`).join('')}</dl>`:'')(p.ins?null:ficheOf(p))}<div id="desc"></div>`;
  if(LM.bone===p){h+=`<h3>Reliefs</h3>`+LM.list.map(L=>`<button class="lm ${L.i===LM.sel?'sel':''}" data-lm="${L.i}" style="--c:${L.css}"><i>${L.i+1}</i><span>${esc(L.fr||L.en)}${LA(L.la)?`<small>${esc(L.la)}</small>`:''}</span></button>`).join('')
    +`<div class="note">La pastille est placée au point exact du modèle Z-Anatomy. Le halo coloré autour indique seulement la zone voisine : son étendue est indicative.</div>`}
  else if(bone&&!lm&&!p.ins)h+=`<div class="note">Les reliefs ne sont pas détaillés pour cet os dans le modèle. Os détaillés : fémur, tibia, fibula, os coxal, humérus, radius, ulna, scapula, sacrum, sphénoïde, occipital, frontal, atlas, axis, vertèbres types (C4, T8, L3), 6ᵉ côte, sternum.</div>`;
  if(INS.owner===p){const o=INS.parts.filter(q=>q.ins&&q.ins.type==='o'),e=INS.parts.filter(q=>q.ins&&q.ins.type==='e');
    const row=q=>`<button class="lm" data-ins="${q.id}" style="--c:${q.ins.type==='o'?'#e0504a':'#3f86e8'}"><i></i><span>${esc(q.fr||q.en)}${LA(q.la)?`<small>${esc(q.la)}</small>`:''}</span></button>`;
    const uniq=a=>{const s=new Set();return a.filter(q=>{const k=q.ins.muscle+q.ins.side;if(s.has(k))return false;s.add(k);return true})};
    if(bone)h+=`<h3>Origines (rouge) · ${uniq(o).length}</h3>${uniq(o).map(row).join('')||'<div class="note">Aucune</div>'}<h3>Terminaisons (bleu) · ${uniq(e).length}</h3>${uniq(e).map(row).join('')||'<div class="note">Aucune</div>'}`;
    else h+=`<div class="note">Surfaces d'origine en <b style="color:#e0504a">rouge</b> (${o.length}), de terminaison en <b style="color:#3f86e8">bleu</b> (${e.length}). Le muscle est estompé pour les laisser voir.</div>`}
  h+=`<h3>Mes notes</h3><textarea id="notes" placeholder="Innervation, vascularisation, moyen mnémotechnique…">${esc(notes[key]||'')}</textarea>`;
  $('#cardBody').innerHTML=h;
  {const c=$('#cardBody'),en=norm(p.base);$$('#cardBody [data-nvm]').forEach(b=>b.onclick=()=>openMus(nvm[+b.dataset.nvm]));const a=c.querySelector('[data-nva]'),f=c.querySelector('[data-nvf]');if(a)a.onclick=()=>linkNerve(en,nvm);if(f)f.onclick=()=>{const m=ficheOf(p),l=nvOf(m);linkNerve(l[l.length-1],[m])}}
  $('#notes').oninput=e=>{if(e.target.value.trim())notes[key]=e.target.value;else delete notes[key];LS.set('notes',notes)};
  showDesc();sheetOffset()}
// ---- favoris, filtres rapides, navigation
const FAV=LS.get('fav',{});const pkey=p=>p.sys.id+'|'+p.base;
function toggleFav(){const p=S.sel;if(!p||p.ins)return;const k=pkey(p);if(FAV[k])delete FAV[k];else FAV[k]=title(p);LS.set('fav',FAV);toast(FAV[k]?'Ajouté aux favoris':'Retiré des favoris');card();buildTree()}
function showOnly(pred,label,sys,forceDef){
  if(Q.on)return;pushUndo();setCurv();if(INS.owner)closeIns(true);if(sys)SYS.forEach(s=>{if(!s.internal)s.on=s===sys});
  for(const q of parts){q.ghost=false;q.hidden=!!q.ins||(!forceDef&&defHidden(q))||!pred(q)}
  if(S.sel){S.sel.hidden=false}
  applyAll();SYS.forEach(sysRow);buildTree();if(LM.bone&&(LM.bone.hidden||!LM.bone.sys.on))closeLm();fitAll();card();toast(label+' — « Tout afficher » (A) pour revenir')}
function chipClick(kind){const p=S.sel;if(!p)return;
  if(kind==='sys')showOnly(q=>q.sys===p.sys,'Système : '+p.sys.label,p.sys);
  else if(kind==='side'){const opp=p.side==='r'?'l':'r';showOnly(q=>q.side!==opp,'Côté '+(p.side==='r'?'droit':'gauche')+' (et structures médianes)')}
  else{const lab=FUNC[p.mat]?'Groupe '+FUNC[p.mat].toLowerCase():(TYPE[p.mat]||p.mat);showOnly(q=>q.mat===p.mat,'Type : '+lab,null,true)}}
function step(d){
  if(LM.bone&&LM.sel>=0){selectLm((LM.sel+d+LM.list.length)%LM.list.length,true);return}
  const p=S.sel;if(!p||p.ins)return;const arr=p.sys.parts.filter(q=>!q.hidden&&!q.ins),i=arr.indexOf(p);if(i<0||arr.length<2)return;select(arr[(i+d+arr.length)%arr.length],true)}
// ---- descriptions (Wikipédia / Wikidata, retrouvées par identifiant TA2)
const DESC=LS.get('desc',{});let descTok=0;
const WD='https://www.wikidata.org/w/api.php?format=json&origin=*&',WP=l=>'https://'+l+'.wikipedia.org/w/api.php?format=json&origin=*&';
const jget=async u=>{const r=await fetch(u);if(!r.ok)throw new Error('net');return r.json()};
const ANAT=['P7173','P1323','P1402','P1554','P696','P3490','P3189'];
const FACTS=[['P3490','Origine'],['P3491','Terminaison'],['P3189','Innervation'],['P2286','Vascularisation artérielle'],['P2289','Drainage veineux'],['P2288','Drainage lymphatique'],
 ['P3190','Innerve'],['P3261','Branche de'],['P3262','Branches'],['P361','Partie de'],['P527','Comprend']];
async function wpPage(lang,t){const j=await jget(WP(lang)+'action=query&redirects=1&prop=extracts|pageprops&exintro=1&explaintext=1&ppprop=disambiguation|wikibase_item&titles='+encodeURIComponent(t));
  const pg=j.query&&Object.values(j.query.pages||{})[0];if(!pg||pg.missing!==undefined||pg.invalid!==undefined||(pg.pageprops&&pg.pageprops.disambiguation!==undefined))return null;
  return{title:pg.title,text:(pg.extract||'').trim(),q:pg.pageprops&&pg.pageprops.wikibase_item}}
async function wdEntity(q){const j=await jget(WD+'action=wbgetentities&ids='+q+'&props=claims|sitelinks|descriptions&sitefilter=frwiki|enwiki&languages=fr|en');return j.entities&&j.entities[q]}
async function fetchDesc(t){
  let ent=null,page=null,lang='fr';
  if(t.id){const j=await jget(WD+'action=query&list=search&srlimit=1&srsearch='+encodeURIComponent('haswbstatement:P7173='+t.id));const q=j.query&&j.query.search[0]&&j.query.search[0].title;if(q)ent=await wdEntity(q)}
  if(!ent)for(const [l,ti] of [['fr',t.fr],['en',t.en]]){if(!ti)continue;const pg=await wpPage(l,ti);if(!pg||!pg.q)continue;const e=await wdEntity(pg.q);
    if(e&&e.claims&&ANAT.some(a=>e.claims[a])){ent=e;if(pg.text){page=pg;lang=l}break}}
  if(!ent)return{none:1};
  if(!page)for(const l of['fr','en']){const sl=ent.sitelinks&&ent.sitelinks[l+'wiki'];if(!sl)continue;const pg=await wpPage(l,sl.title);if(pg&&pg.text){page=pg;lang=l;break}}
  const facts=[],ids=new Set();
  for(const [P,lab] of FACTS){const v=(ent.claims[P]||[]).map(c=>c.mainsnak&&c.mainsnak.datavalue&&c.mainsnak.datavalue.value&&c.mainsnak.datavalue.value.id).filter(Boolean).slice(0,10);if(v.length){facts.push([lab,v]);v.forEach(i=>ids.add(i))}}
  let L={};if(ids.size){const j=await jget(WD+'action=wbgetentities&props=labels&languages=fr|en&ids='+[...ids].slice(0,50).join('|'));L=j.entities||{}}
  const lab=i=>{const e=L[i]&&L[i].labels;return e?(e.fr||e.en||{}).value:''};
  const f=facts.map(([a,v])=>[a,v.map(lab).filter(Boolean)]).filter(x=>x[1].length);
  let text=page?page.text:'';if(text.length>1500){const c=text.slice(0,1500),k=c.lastIndexOf('. ');text=k>600?c.slice(0,k+1):c+'…'}
  if(!text){const d=ent.descriptions&&(ent.descriptions.fr||ent.descriptions.en);if(d)text=d.value.charAt(0).toUpperCase()+d.value.slice(1)+'.'}
  if(!text&&!f.length)return{none:1};
  return{t:text,l:page?lang:'fr',u:page?page.title:'',f}}
function descTarget(noLm){const p=S.sel;if(!p)return null;
  if(!noLm&&LM.bone===p&&LM.sel>=0){const L=LM.list[LM.sel];return{key:'lm|'+L.en,id:L.id,fr:L.fr,en:L.en,name:L.fr||L.en,lm:true}}
  const nm=CAT.names[p.name]||[];return{key:p.ins?p.ins.muscle:p.base,id:nm[2],fr:p.wiki||p.fr,en:p.ins?p.ins.muscle:p.base,name:p.fr||p.en,info:p.info}}
function cleanText(t){const ps=t.split(/\n+/).map(x=>x.trim()).filter(Boolean),k=x=>norm(x).split(' ').slice(0,2).join(' '),out=[];
  for(const p of ps){const w=new Set(norm(p).split(' ').filter(x=>x.length>3));if(out.some(o=>{if(k(o)===k(p))return true;const v=norm(o).split(' ').filter(x=>x.length>3);let c=0;for(const x of v)if(w.has(x))c++;return c/Math.max(1,Math.min(v.length,w.size))>.45}))continue;out.push(p)}return out.join('\n')}
function paintDesc(t,d){const el=$('#desc');if(!el)return;
  if(d&&!d.none){const p=S.sel,mus=p&&p.sys.id==='muscles',fi=p&&ficheOf(p),drop=new Set(['Partie de','Comprend'].concat(mus?[]:['Origine','Terminaison','Innervation']).concat(fi?['Origine','Terminaison','Innervation','Vascularisation artérielle']:[]));
    d=Object.assign({},d,{t:cleanText(d.t||''),f:(d.f||[]).filter(x=>!drop.has(x[0]))});if(!d.t&&!d.f.length){el.innerHTML='';return}}const head=`<h3>${t.lm?'Relief : '+esc(t.name):'Description'}</h3>`;
  if(!d){el.innerHTML='';return}
  if(d.none){el.innerHTML='';return}
  const long=d.t.length>340;
  el.innerHTML=head+(d.t?`<div class="desc ${long?'':'open'}"><p>${esc(d.t).replace(/\n+/g,'<br>')}</p>${long?'<button class="more ghost" data-a="more">Lire la suite</button>':''}</div>`:'')
   +(d.f&&d.f.length?`<dl class="facts">${d.f.map(([a,v])=>`<dt>${esc(a)}</dt><dd>${v.map(esc).join(', ')}</dd>`).join('')}</dl>`:'')
   +(d.u?`<div class="src"><a target="_blank" rel="noopener" href="https://${d.l}.wikipedia.org/wiki/${encodeURIComponent(d.u.replace(/ /g,'_'))}">Wikipédia</a></div>`:'')}
async function showDesc(noLm){
  const t=descTarget(noLm),el=$('#desc');if(!t||!el)return;const tok=++descTok,thin=d=>t.lm&&(!d||d.none||!d.t);
  if(t.info){paintDesc(t,{t:t.info,l:'fr',u:'',f:[],own:1});return}
  if(DESC[t.key]){if(thin(DESC[t.key]))return showDesc(true);paintDesc(t,DESC[t.key]);return}
  el.innerHTML=`<h3>${t.lm?'Relief : '+esc(t.name):'Description'}</h3><div class="note">Chargement…</div>`;
  let d=null;try{d=await fetchDesc(t)}catch{}
  if(d){DESC[t.key]=d;const ks=Object.keys(DESC);if(ks.length>450)ks.slice(0,120).forEach(k=>delete DESC[k]);LS.set('desc',DESC)}
  if(tok!==descTok)return;if(thin(d))return showDesc(true);paintDesc(t,d)}
$('#card').addEventListener('click',e=>{
  if(innerWidth<=820&&e.target.closest('#cardHead')&&!e.target.closest('button')){$('#card').classList.toggle('full');sheetOffset();return}
  const b=e.target.closest('button');if(!b)return;if(S.multi.size){multiAct(b);return}const p=S.sel;if(!p)return;
  if(b.dataset.lm!==undefined){selectLm(+b.dataset.lm,true);return}
  if(b.dataset.ins!==undefined){const q=parts[+b.dataset.ins];pbox(q);flyTo(q.center,Math.max(q.radius*2.2,.04));return}
  if(b.dataset.chip){chipClick(b.dataset.chip);return}
  const a=b.dataset.a;
  if(a==='explode'){if(EX.on)setExplode(false);else explodeAround()}else if(a==='fav')toggleFav();else if(a==='prev')step(-1);else if(a==='next')step(1);else if(a==='more')b.parentNode.classList.add('open');
  else if(a==='close')select(null);else if(a==='iso')isolate(p);else if(a==='hide')hideSel();else if(a==='ghost')ghostOthers();else if(a==='focus')focusSel();
  if((a==='lm'||a==='ins')&&innerWidth<=820)$('#card').classList.add('full');
  if(a==='lm')toggleLm();else if(a==='ins'){if(INS.owner===p)closeIns();else openIns(p)}});
$('#card').addEventListener('mouseover',e=>{const b=e.target.closest('[data-lm]');setLmHover(b?+b.dataset.lm:-1)});
function toggleLm(){const p=S.sel;if(!p||!CAT.landmarks[p.name])return;if(LM.bone===p)closeLm();else{openLm(p);focusSel()}card()}

// ------------------------------------------------------------------ liste et recherche
const openGrp=new Set(['squelette']);let IDX=[],IDXC=[];
function indexCatalog(){IDXC=[];for(const n in CAT.names){const v=CAT.names[n],s=SYSID[v[3]];if(!s||s.internal)continue;const [b,sd]=splitName(n);IDXC.push({t:norm((v[0]||'')+' '+(v[1]||'')+' '+b),name:n,s,fr:v[0]||b,side:sd})}}
function sysRow(s){
  if(s.internal)return;let b=$('#sys-'+s.id);
  if(!b){b=document.createElement('button');b.id='sys-'+s.id;b.className='sys';b.style.setProperty('--c','#'+new THREE.Color(s.color).getHexString());
    b.innerHTML='<i></i><span></span><em></em><u class="solo" title="Afficher seulement ce système, avec le squelette">Seul</u><div class="bar"></div>';b.querySelector('span').textContent=SHORT[s.id]||s.label;b.title=s.label;b.onclick=e=>{if(Q.on)return;s.quiet=false;if(e.target.closest('.solo')){soloSys(s);return}if(s.state==='loading'&&s.want)return;s.want=true;setSys(s,!s.on).then(()=>{s.want=false})};$('#sysList').appendChild(b)}
  b.classList.toggle('on',s.on);const ld=s.state==='loading'&&!s.quiet;b.querySelector('em').textContent=ld?Math.round((s.prog||0)*100)+' %':'';
  b.querySelector('.bar').style.width=ld?(s.prog||0)*100+'%':'0'}
function indexSys(s){
  if(s.internal)return;
  for(const p of s.parts)IDX.push({t:norm(p.fr+' '+p.la+' '+p.en),p});
  if(s.id==='squelette')for(const p of s.parts){const l=CAT.landmarks[p.name];if(!l||p.side==='l')continue;l.forEach((L,i)=>IDX.push({t:norm(L.fr+' '+L.la+' '+L.en),p,lm:i,L}))}
  s.parts.sort((a,b)=>title(a).localeCompare(title(b),'fr')||a.side.localeCompare(b.side))}
function buildTree(){if(!$('#listD').open)return;
  const t=$('#tree');let h='';const fk=Object.keys(FAV);
  if(fk.length){const op=openGrp.has('fav');let rows='';
    if(op){const m=new Map();for(const p of parts)if(!p.ins&&FAV[pkey(p)]){const k=pkey(p);if(!m.has(k))m.set(k,[]);m.get(k).push(p)}
      for(const k of fk){const a=m.get(k);rows+=a?a.map(itemRow).join(''):`<button class="it" data-fav="${esc(k)}"><span>${esc(FAV[k]===1?k.split('|')[1]:FAV[k])}</span><small>à charger</small></button>`}}
    h+=`<div class="grp ${op?'open':''}" data-g="fav"><button>★ Favoris<em>${fk.length}</em></button><div class="items">${rows}</div></div>`}
  for(const s of SYS){if(s.internal||!s.on)continue;const op=openGrp.has(s.id);
    h+=`<div class="grp ${op?'open':''}" data-g="${s.id}"><button>${esc(s.label)}<em>${s.parts.length}</em></button><div class="items">${op?items(s):''}</div></div>`}
  t.innerHTML=h||'<div class="note">Choisis un système ci-dessus.</div>';markTree()}
const itemRow=p=>`<button class="it ${p.hidden?'hid':''}" data-id="${p.id}"><span>${esc(title(p))}</span>${CAT.landmarks[p.name]?`<span class="badge">${CAT.landmarks[p.name].length}</span>`:''}${p.side?`<small>${p.side==='r'?'D':'G'}</small>`:''}</button>`;
const items=s=>{const m=new Map();for(const p of s.parts){if(p.decor||/^\?/.test(p.base))continue;const k=title(p)+'|'+p.base;if(!m.has(k))m.set(k,[]);m.get(k).push(p)}
  return[...m.values()].map(a=>{const p=a.find(q=>q.side==='r')||a[0],lm=CAT.landmarks[p.name];return`<div class="it ${a.every(q=>q.hidden)?'hid':''}" role="button" tabindex="0" data-id="${p.id}" data-ids=" ${a.map(q=>q.id).join(' ')} "><span>${esc(title(p))}</span>${lm?`<span class="badge" title="${lm.length} reliefs">${lm.length}</span>`:''}${a.length>1?a.slice().sort((x,y)=>x.side<y.side?-1:1).map(q=>`<i class="sd" data-sid="${q.id}" title="Côté ${q.side==='r'?'droit':'gauche'}">${q.side==='r'?'D':'G'}</i>`).join(''):p.side?`<small>${p.side==='r'?'D':'G'}</small>`:''}</div>`}).join('')};
function markTree(){$$('#tree .it.sel,#tree .sd.sel').forEach(b=>b.classList.remove('sel'));if(S.sel){const sd=$(`#tree .sd[data-sid="${S.sel.id}"]`),b=$(`#tree .it[data-id="${S.sel.id}"]`)||(sd&&sd.closest('.it'));if(sd)sd.classList.add('sel');if(b){b.classList.add('sel');const t=$('#tree'),r=b.getBoundingClientRect(),tr=t.getBoundingClientRect();if(r.top<tr.top||r.bottom>tr.bottom)t.scrollTop+=r.top-tr.top-tr.height/2}}}
$('#tree').addEventListener('click',e=>{
  const g=e.target.closest('.grp>button');if(g){const id=g.parentNode.dataset.g;if(openGrp.has(id))openGrp.delete(id);else openGrp.add(id);buildTree();return}
  const b=e.target.closest('.it');if(!b||Q.on)return;
  if(b.dataset.fav){const k=b.dataset.fav,sy=SYSID[k.split('|')[0]];if(sy)setSys(sy,true).then(()=>{const p=parts.find(x=>!x.ins&&pkey(x)===k);if(p){if(p.hidden){p.hidden=false;apply(p)}select(p,true)}});return}
  const sd=e.target.closest('.sd'),p=parts[+(sd?sd.dataset.sid:b.dataset.id)];if(p.optKey&&!OPT[p.optKey]){enableOpt(p.optKey).then(()=>select(p,true));return}if(!p.sys.on){p.sys.on=true;p.sys.parts.forEach(apply);sysRow(p.sys);buildTree()}if(p.hidden){pushUndo();p.hidden=false;apply(p);b.classList.remove('hid')}select(p,true)});
$('#tree').addEventListener('mouseover',e=>{const sd=e.target.closest('.sd'),b=e.target.closest('.it[data-id]');setHover(sd?parts[+sd.dataset.sid]:b?parts[+b.dataset.id]:null)});
$('#tree').addEventListener('mouseleave',()=>setHover(null));$('#tree').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.classList.contains('it')){e.stopPropagation();e.target.click()}});
let resCur=0,resList=[];
function doSearch(){
  const q=norm($('#search').value),box=$('#results');if(q.length<2){box.classList.remove('on');return}
  const ws=q.split(' ');resList=IDX.concat(IDXC.filter(e=>!LOADED.has(e.name))).filter(e=>ws.every(w=>e.t.includes(w))).sort((a,b)=>(a.t.startsWith(q)?0:1)-(b.t.startsWith(q)?0:1)||(a.lm!==undefined?1:0)-(b.lm!==undefined?1:0)||a.t.length-b.t.length).slice(0,40);
  resCur=0;box.innerHTML=resList.map((e,i)=>`<button class="res ${i?'':'cur'}" data-i="${i}"><span>${esc(e.name?e.fr:e.lm!==undefined?(e.L.fr||e.L.en):title(e.p))}</span><small>${e.name?esc(e.s.label)+(e.side?' · '+(e.side==='r'?'D':'G'):''):e.lm!==undefined?'relief · '+esc(e.p.fr||e.p.en):esc(e.p.sys.label)+(e.p.side?' · '+(e.p.side==='r'?'D':'G'):'')}</small></button>`).join('')
    ||'<div class="note">Aucun résultat.</div>';box.classList.add('on')}
function goResult(i){const e=resList[i];if(!e)return;$('#results').classList.remove('on');$('#search').blur();if(Q.on)return;
  if(e.name){setSys(e.s,true).then(async()=>{let p=parts.find(x=>x.name===e.name);if(!p&&e.s.extra)for(const k in e.s.extra){if(OPT[k])continue;await enableOpt(k);p=parts.find(x=>x.name===e.name);if(p)break;disableOpt(k)}
    if(!p){toast('Cette structure n\'a pas de modèle 3D');return}if(p.hidden){p.hidden=false;apply(p)}select(p,true)});return}
  const p=e.p;if(!p.sys.on){p.sys.on=true;p.sys.parts.forEach(apply);sysRow(p.sys);buildTree()}
  if(p.hidden){pushUndo();p.hidden=false;apply(p)}
  select(p);if(e.lm!==undefined){if(LM.bone!==p)openLm(p);card();selectLm(e.lm,true)}else focusSel()}
$('#search').addEventListener('input',doSearch);$('#search').addEventListener('focus',doSearch);
$('#search').addEventListener('keydown',e=>{const n=resList.length;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();resCur=(resCur+(e.key==='ArrowDown'?1:n-1))%Math.max(n,1);$$('#results .res').forEach((b,i)=>{b.classList.toggle('cur',i===resCur);if(i===resCur)b.scrollIntoView({block:'nearest'})})}
  else if(e.key==='Enter')goResult(resCur);else if(e.key==='Escape'){e.target.value='';doSearch();e.target.blur()}e.stopPropagation()});
$('#results').addEventListener('click',e=>{const b=e.target.closest('.res');if(b)goResult(+b.dataset.i)});

// ------------------------------------------------------------------ systèmes : un seul contrôle, de la surface à la profondeur ; la cible à droite de chaque ligne affiche le système seul
const SYORD=['regions','muscles','vaisseaux','nerfs','lymphatique','visceres','feminin','seins','grossesse','articulations','squelette'];
async function soloSys(s){if(Q.on||PQ.on)return;try{await loadSys(s);if(s.id!=='squelette')await loadSys(SYSID.squelette)}catch{return}
  const on=['squelette','regions'].includes(s.id)?[s.id]:[s.id,'squelette'];pushUndo();exOff();if(LM.bone)closeLm();if(INS.owner)closeIns(true);if(S.sel&&!on.includes(S.sel.sys.id))select(null);
  SYS.forEach(x=>{if(!x.internal)x.on=on.includes(x.id)});for(const p of parts){p.ghost=false;if(p.sys.on)p.hidden=defHidden(p)||!!(CURV&&!CURV.f(p))}openGrp.clear();openGrp.add(s.id);applyAll();SYS.forEach(sysRow);buildTree();card()}
// préchargement : les autres systèmes sont préparés un par un pendant les temps morts (ordinateur seulement)
let lastAct=0;for(const ev of['pointerdown','pointermove','wheel','keydown'])addEventListener(ev,()=>{lastAct=performance.now()},{passive:true,capture:true});
async function preload(){if(MOBILE||(navigator.connection&&navigator.connection.saveData))return;const wait=ms=>new Promise(r=>setTimeout(r,ms));await wait(1200);
  for(const id of['muscles','articulations','vaisseaux','nerfs','visceres','lymphatique','regions','feminin','seins','grossesse']){const s=SYSID[id];if(!s||s.promise)continue;
    while(Q.on||PQ.on||TY.on||moving||tw||loading||document.hidden||performance.now()-lastAct<700)await wait(250);if(s.promise)continue;s.quiet=true;try{await loadSys(s)}catch{return}s.quiet=false;await wait(150)}
  if(NAV.on&&NAV.stack.length===1){NAV.stack[0]=pageHome();navRender(true)}}
// ------------------------------------------------------------------ barre d'outils
$('#orient').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(!b)return;if(b.dataset.d==='fit')fitAll();else viewDir(b.dataset.d)});
$('#mnav').addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;const n=b.dataset.n;if(n==='tools'){document.body.classList.toggle('tools');sheetOffset();return}document.body.classList.remove('tools');if(n==='explore'){if(NAV.on){navClose();return}leftOpen($('#left').classList.contains('closed'))}else{leftOpen(false);navOpen(n)}});
const DIRS={ant:[0,0,1],post:[0,0,-1],d:[-1,0,0],g:[1,0,0],sup:[0,1,.0001]};
function viewDir(v){const d=new THREE.Vector3(...DIRS[v]);if(S.sel&&!S.sel.hidden){pbox(S.sel);const iso=parts.filter(q=>q.sys.on&&!q.hidden&&!q.ghost).length<4;if(iso){flyTo(S.sel.center,S.sel.radius*1.2,d);return}}fitAll(d)}
$('#undo').onclick=undo;$('#redo').onclick=redo;$('#multiBtn').onclick=()=>{MULTI=!MULTI;$('#multiBtn').classList.toggle('on',MULTI);if(MULTI)toast('Sélection multiple : chaque clic ajoute ou retire une structure');else if(S.multi.size<2&&S.multi.size){const q=[...S.multi][0];select(q)}};$('#showAll').onclick=showAll;
$('#labBtn').onclick=()=>{if(LM.bone)setCfg('labels',!CFG.labels);else legSet(!LEG.on)};
function setClip(on){
  clip.on=on;$('#clipPop').classList.toggle('on',on);$('#clipBtn').classList.toggle('on',on);
  if(on){clip.box=visibleBox();if(clip.box.isEmpty())clip.box.set(new THREE.Vector3(-1,0,-1),new THREE.Vector3(1,1.8,1));updClip()}
  setBat(!on&&!EX.set.length);applyAll();shD=true;renderer.clippingPlanes=on?[clip.plane]:[];capsDirty=true;if(!on)rebuildCaps();SURF.uSec.value=on?1:0;
  for(const p of parts)for(const m of p.meshes){m.material.side=on?THREE.DoubleSide:(m.material.userData.side0??THREE.FrontSide);m.material.needsUpdate=true}
  pickDirty=true;invalidate()}
// ---- bouchons de coupe (stencil) : surface de section plane et texturée pour chaque structure traversée par le plan
const capG=new THREE.Group();scene.add(capG);let capsDirty=true;
const stOp=op=>({colorWrite:false,depthWrite:false,depthTest:false,stencilWrite:true,stencilFunc:THREE.AlwaysStencilFunc,stencilFail:op,stencilZFail:op,stencilZPass:op});
const sBack=new THREE.MeshBasicMaterial(Object.assign({side:THREE.BackSide},stOp(THREE.IncrementWrapStencilOp))),sFront=new THREE.MeshBasicMaterial(Object.assign({side:THREE.FrontSide},stOp(THREE.DecrementWrapStencilOp)));
const quadG=new THREE.PlaneGeometry(1,1);
function capCompile(sh){Object.assign(sh.uniforms,CAP);const k=this.userData.kind|0;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vW;uniform vec3 uCapN;
float capVor(vec2 p){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=i+g;vec2 o=fract(sin(vec2(dot(q,vec2(127.1,311.7)),dot(q,vec2(269.5,183.3))))*43758.5453);float d=length(g+o-f);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return d2-d1;}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
{vec3 an=abs(uCapN);vec2 pc=an.y>.5?vW.xz:an.x>.5?vW.zy:vW.xy;float f=1.;
${k===2?'f=.74;':k===1?'f=.9;':'f=.8;'}
diffuseColor.rgb*=f;}`)}
const capPri=k=>({1:6,5:4,2:3,0:2,3:1}[k]||0);
// maillage fermé ? (sinon pas de bouchon : les feuillets ouverts produiraient des éclats)
// structure fermée ? (ses maillages réunis ; sinon pas de bouchon : un feuillet ouvert produirait des éclats)
function partOpen(p){if(p.openR!==undefined)return p.openR;const key=new Map(),E=new Map(),v=new THREE.Vector3();
  const add=(a,b)=>{if(a===b)return;const k=a<b?a*8388608+b:b*8388608+a;E.set(k,(E.get(k)||0)+1)};
  for(const m of p.meshes){const g=m.geometry,P=g.attributes.position,I=g.index?g.index.array:null,n=I?I.length:P.count,id=new Int32Array(P.count);
    for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);const k=Math.round(v.x*1e4)+','+Math.round(v.y*1e4)+','+Math.round(v.z*1e4);let q=key.get(k);if(q===undefined){q=key.size;key.set(k,q)}id[i]=q}
    for(let t=0;t<n;t+=3){const a=id[I?I[t]:t],b=id[I?I[t+1]:t+1],c=id[I?I[t+2]:t+2];add(a,b);add(b,c);add(c,a)}}
  let open=0;for(const c of E.values())if(c===1)open++;return p.openR=E.size?open/E.size:1}
function capMatOf(mt){if(!mt.userData.capM){const m=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:THREE.NotEqualStencilFunc,
  stencilFail:THREE.ReplaceStencilOp,stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp});m.color=mt.color;m.userData.kind=mt.userData.kind|0;m.polygonOffset=true;m.polygonOffsetFactor=0;m.polygonOffsetUnits=-(capPri(m.userData.kind)*6+(mt.id%5));
  m.onBeforeCompile=capCompile;m.customProgramCacheKey=function(){return'cap'+this.userData.kind};mt.userData.capM=m}return mt.userData.capM}
const _hsl={h:0,s:0,l:0};
function capMatP(p,mt){if(!p._capM){const b=capMatOf(mt),m=b.clone();m.userData.kind=b.userData.kind;m.onBeforeCompile=capCompile;m.customProgramCacheKey=b.customProgramCacheKey;m.polygonOffset=true;m.polygonOffsetFactor=0;m.polygonOffsetUnits=b.polygonOffsetUnits;
  const h=hash(p.base),r=k=>((Math.imul(h^(k*2654435761),2246822507)>>>0)%1000)/1000,bone=(mt.userData.kind|0)===0&&p.sys.id==='squelette';
  m.color=b.color.clone();m.color.getHSL(_hsl);const a=bone?.35:1;m.color.setHSL((_hsl.h+(r(1)-.5)*.045*a+1)%1,Math.min(1,_hsl.s*(.85+r(2)*.3*a)),Math.max(.12,Math.min(.88,_hsl.l*(1+(r(3)-.5)*.42*a))));m.userData.c0=m.color.clone();p._capM=m}
  // la tranche prend la même couleur d'état que la structure : sélection, survol, réponse de quiz
  const m=p._capM,c=m.color.copy(m.userData.c0);if(p.flash)c.copy(p.flash>0?GREEN:RED);else if((p===S.sel||S.multi.has(p))&&!p.lmOn)c.lerp(Q.on&&p.sys.id==='nerfs'?TYC:GOLD,.9).multiplyScalar(1.2);else if(p.pqT)c.lerp(TYC,.85);else if(p.pqDone)c.lerp(GREEN,.55);else if(p===S.hov)c.lerp(WHITEISH,.22);return m}
function rebuildCaps(){capsDirty=false;for(const p of parts)p.capped=false;for(const c of capG.children.slice())capG.remove(c);if(!clip.on)return;
  const n=clip.plane.normal,q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),n),c=new THREE.Vector3(),sz=new THREE.Vector3();let ro=10;
  for(const p of parts){if(!p.sys.on||p.hidden||p.ghost||p.ins||p.sys.id==='regions')continue;const bb=pbox(p);if(!clip.plane.intersectsBox(bb))continue;
    if(/intercostal|^Transversus thoracis|^Subcostal|^Levatores/.test(p.base)||partOpen(p)>.03)continue;
    let dom=p.meshes[0];for(const m of p.meshes)if(m.geometry.attributes.position.count>dom.geometry.attributes.position.count)dom=m;if((dom.material.userData.kind|0)===4)continue;
    for(const m of p.meshes)for(const mat of[sBack,sFront]){const s=new THREE.Mesh(m.geometry,mat);s.matrixAutoUpdate=false;s.matrix.copy(m.matrixWorld);s.renderOrder=ro;s.raycast=()=>{};capG.add(s)}
    const cap=new THREE.Mesh(quadG,capMatP(p,dom.material));bb.getCenter(c);clip.plane.projectPoint(c,cap.position);cap.position.addScaledVector(n,2e-4);cap.quaternion.copy(q);
    cap.scale.setScalar(bb.getSize(sz).length()*1.02);cap.renderOrder=ro+1;cap.raycast=()=>{};capG.add(cap);p.capped=true;p.capPri=capPri(dom.material.userData.kind|0);ro+=2}
  capG.updateMatrixWorld(true);invalidate()}
function updClip(){capsDirty=true;const a=clip.axis,k=+$('#clipPos').value/1000,v=clip.box.min[a]+(clip.box.max[a]-clip.box.min[a])*k,s=clip.flip?1:-1;
  clip.plane.normal.set(a==='x'?s:0,a==='y'?s:0,a==='z'?s:0);CAP.uCapN.value.copy(clip.plane.normal);clip.plane.constant=-s*v;invalidate()}
$('#clipBtn').onclick=()=>setClip(!clip.on);$('#clipOff').onclick=()=>setClip(false);$('#clipPos').oninput=updClip;$('#clipFlip').onclick=()=>{clip.flip=!clip.flip;updClip()};
$$('#clipAxis button').forEach(b=>b.onclick=()=>{clip.axis=b.dataset.ax;$$('#clipAxis button').forEach(x=>x.classList.toggle('on',x===b));updClip()});
function shot(){const light=document.documentElement.dataset.theme==='light';scene.background=new THREE.Color(light?0xf3efe8:0x10191d);updatePins();renderer.render(scene,camera);
  canvas.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='atlas-'+(S.sel?norm(title(S.sel)).replace(/ /g,'-'):'vue')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)});scene.background=null;invalidate()};
function setTheme(t){document.documentElement.dataset.theme=t;LS.set('theme',t);invalidate()}
$('#theme').onclick=()=>setTheme(document.documentElement.dataset.theme==='light'?'dark':'light');setTheme(LS.get('theme','dark'));
function leftOpen(o){setTimeout(sheetOffset);$('#left').classList.toggle('closed',!o);document.body.classList.toggle('noleft',!o);invalidate()}
$('#closeLeft').onclick=()=>leftOpen(false);$('#menuBtn').onclick=()=>leftOpen(true);
function toggleHelp(f){const h=$('#help');h.classList.toggle('on',f===undefined?!h.classList.contains('on'):f);$('#helpBtn').classList.toggle('on',h.classList.contains('on'))}
$('#helpBtn').onclick=()=>toggleHelp();$('#helpClose').onclick=()=>toggleHelp(false);
$('#home').onclick=goHome;$('#listD').addEventListener('toggle',()=>buildTree());
addEventListener('keydown',e=>{if(TY.on)return;
  if((e.target.matches&&e.target.matches('input,textarea,select'))||e.metaKey||e.ctrlKey&&e.key!=='z')return;const k=e.key.toLowerCase();
  if(NAV.on){if(k==='escape')navBack();return}
  if(PQ.on){pqKey(k);return}
  if(Q.on){quizKey(e,k);return}
  if(k==='n'){navOpen();return}
  if(k==='/'){e.preventDefault();leftOpen(true);$('#search').focus()}
  else if(k==='?'){toggleHelp()}
  else if(k==='escape'){if($('#help').classList.contains('on'))toggleHelp(false);else if($('#settings').classList.contains('on'))$('#setClose').click();else if(EX.on||EX.arm)setExplode(false);else if(DIS)setDis(false);else if(clip.on)setClip(false);else if(LM.sel>=0)selectLm(-1);else if(S.sel)select(null);else if(LM.bone){closeLm();card()}}
  else if(k==='e'){if(EX.on||EX.arm)setExplode(false);else if(S.sel&&!S.sel.ins)explodeAround();else setExplode(true)}else if(k==='d')setDis(!DIS)
  else if(/^[1-5]$/.test(k)&&!e.altKey)viewDir(['ant','post','d','g','sup'][+k-1]);
  else if(k==='z'&&e.shiftKey||k==='y')redo();
  else if(k==='z')undo();else if(k==='a')showAll();else if(k==='l')$('#labBtn').click();
  else if(k==='arrowleft'||k==='arrowright'){if(S.sel){e.preventDefault();step(k==='arrowleft'?-1:1)}}
  else if(S.sel){if(k==='i')isolate(S.sel);else if(k==='h')hideSel();else if(k==='g')ghostOthers();else if(k==='f')focusSel();else if(k==='r')toggleLm();else if(k==='s')toggleFav()}});

// ------------------------------------------------------------------ vue éclatée (locale, progressive) et dissection
const EX={on:false,arm:false,k:0,t:0,R:.12,set:[],C:new THREE.Vector3()};let DIS=false;
const _eo=new THREE.Vector3();
function exCollect(keep){
  exRestore();setBat(false);
  for(const p of parts){if(!p.sys.on||p.hidden||p.ins||p.ghost)continue;pbox(p);if(p.box.distanceToPoint(EX.C)>EX.R)continue;
    const d=p.center.clone().sub(EX.C),l=d.length();if(l<1e-4)continue;p.exDir=d.multiplyScalar((.012+Math.min(l,.22)*.62)/l);EX.set.push(p)}
  if(keep){EX.k=EX.t;exApply()}}
function exApply(){
  for(const p of EX.set){_eo.copy(p.exDir).multiplyScalar(EX.k);
    for(const m of p.meshes){const u=m.userData;if(!u.w0){u.w0=m.matrixWorld.clone();u.l0=m.matrix.clone();u.pinv=m.parent.matrixWorld.clone().invert()}
      m.matrix.makeTranslation(_eo.x,_eo.y,_eo.z).multiply(u.w0).premultiply(u.pinv);m.updateMatrixWorld(true)}
    p.exOff=EX.k?_eo.clone():null}
  pickDirty=shD=true;invalidate()}
function exRestore(){for(const p of EX.set){for(const m of p.meshes){const u=m.userData;if(u.l0){m.matrix.copy(u.l0);m.updateMatrixWorld(true)}}p.exOff=null}if(EX.set.length){EX.set=[];setBat(true)}EX.k=0;pickDirty=shD=true}
function exUI(){const on=EX.on||EX.arm;$('#exPop').classList.toggle('on',on);$('#exBtn').classList.toggle('on',on);$('#exHint').textContent=EX.on?(EX.set.length+' structures dans la zone · clique ailleurs pour déplacer le centre'):'Clique sur la zone à éclater';
  const c=$('#cardBody [data-a=explode]');if(c)c.classList.toggle('on',EX.on)}
function exOff(){if(!EX.on&&!EX.arm&&!EX.set.length)return;EX.on=EX.arm=false;EX.t=0;exRestore();exUI();invalidate()}
function setExplode(on,point){
  if(!on){EX.on=EX.arm=false;EX.t=0;exUI();invalidate();return}
  if(Q.on)return;if(LM.bone){closeLm();card()}if(INS.owner)closeIns();
  if(!EX.on){$('#exPos').value=0;EX.t=0}
  if(point)EX.C.copy(point);else if(S.sel&&!S.sel.ins&&!S.sel.hidden){pbox(S.sel);EX.C.copy(S.sel.center)}else{EX.arm=true;exUI();return}
  EX.R=+$('#exRad').value/100;EX.arm=false;EX.on=true;exCollect(true);exUI();
  if(EX.t===0)toast('Glisse le curseur « Écartement » pour ouvrir la zone progressivement')}
function exClick(h){const c=h.point.clone();if(h.part.exOff)c.sub(h.part.exOff);setExplode(true,c)}
async function explodeAround(){const p=S.sel;if(!p||p.ins||Q.on)return;
  if(p.sys.id==='squelette'||p.sys.id==='articulations')for(const id of['squelette','articulations'])if(!SYSID[id].on)await setSys(SYSID[id],true);
  setExplode(true);flyTo(EX.C,Math.max(EX.R*1.9,.16))}
// ------------------------------------------------------------------ vues par région, articulation et appareil
const MYV=LS.get('myviews',[]);
function saveView(){const n=$('#mvName').value.trim()||'Vue '+(MYV.length+1),on=SYS.filter(s=>s.on&&!s.internal).map(s=>s.id),vis=[],hid=[];
  for(const p of parts)if(p.sys.on&&!p.ins)(p.hidden?hid:vis).push(p.name);
  MYV.push(Object.assign({n,on,opt:Object.keys(OPT).filter(k=>OPT[k]),cam:[...camera.position.toArray(),...controls.target.toArray()].map(x=>+x.toFixed(4))},vis.length<=hid.length?{vis}:{hid}));LS.set('myviews',MYV);viewsPane();toast('Vue « '+n+' » enregistrée')}
async function loadView(v){if(Q.on)return;for(const k of v.opt||[])await enableOpt(k);for(const id of v.on)if(SYSID[id])try{await loadSys(SYSID[id])}catch{return}
  pushUndo();setCurv();exOff();closeLm();if(INS.owner)closeIns(true);select(null);SYS.forEach(s=>{if(!s.internal)s.on=v.on.includes(s.id)});const set=new Set(v.vis||v.hid);
  for(const p of parts){p.ghost=false;p.hidden=!!p.ins||(v.vis?!set.has(p.name):set.has(p.name))}applyAll();SYS.forEach(sysRow);buildTree();
  tw={t0:performance.now(),ms:700,p0:camera.position.clone(),p1:new THREE.Vector3(...v.cam.slice(0,3)),q0:controls.target.clone(),q1:new THREE.Vector3(...v.cam.slice(3))};invalidate();if(innerWidth<=820)leftOpen(false)}
const EXM=/intercostal|platysma|abdominal part|rectus abdominis|oblique|serratus posterior|sternocleido|erector|multifid/i;
function setDis(on,silent){DIS=on;$('#disBtn').classList.toggle('on',on);canvas.style.cursor='';if(on&&!silent)toast('Dissection : chaque clic retire une structure. Annuler (Z) la remet.')}
$('#exBtn').onclick=()=>{if(EX.on||EX.arm)setExplode(false);else if(S.sel&&!S.sel.ins)explodeAround();else setExplode(true)};$('#exClose').onclick=()=>setExplode(false);
$('#exPos').oninput=e=>{EX.t=+e.target.value/100;invalidate()};
$('#exRad').oninput=e=>{EX.R=+e.target.value/100;if(EX.on){exCollect(true);exUI()}};
$('#disBtn').onclick=()=>{if(!Q.on)setDis(!DIS)};

// ------------------------------------------------------------------ panneau de réglages
const ROWS=[['h','Affichage'],['tog','shadows','Ombres portées'],['rng','shadowStrength','Intensité des ombres',.2,.95,.05],['tog','ground','Ombre au sol'],
 ['seg','detail','Relief des surfaces',[[0,'Aucun'],[1,'Léger'],[2,'Marqué']]],['rng','exposure','Luminosité',.6,1.7,.05],['seg','quality','Netteté',[['eco','Éco'],['auto','Auto'],['max','Max']]],
 ['rng','fov','Perspective',14,60,1],
 ['h','Navigation'],['rng','zoom','Vitesse du zoom',.3,4,.1],['rng','rotate','Vitesse de rotation',.3,2.5,.1],['tog','invertZoom','Inverser le sens du zoom'],['tog','inertia','Inertie des mouvements'],
 ['h','Reliefs osseux'],['rng','pin','Taille des pastilles',.6,1.8,.1],['seg','halo','Halos colorés',[[0,'Aucun'],[1,'Normal'],[1.6,'Large']]],['tog','labels','Étiquettes autour de l\'os'],
 ['h','Quiz'],['seg','pqmode','Répondre avec',[['pins','Pastilles'],['hover','Survol de la structure']]],
 ['h','Noms'],['tog','latin','Noms latins'],['tog','english','Noms anglais'],
 ['h','Divers'],['rng','ghost','Opacité des structures estompées',.02,.35,.01],['tog','tips','Nom au survol de la souris']];
function applyCfg(k){shD=true;if(k==='detail'||k==='shadows'||k==='*')for(const b of BAT.g.children)b.material.needsUpdate=true;
  if((k==='sex'||k==='*')&&(CFG.sex==='f'?'f':'m')!==SEX){LS.set('cfg',CFG);location.reload();return}
  renderer.toneMappingExposure=CFG.exposure;
  const st=CFG.shadows?CFG.shadowStrength:0;sun.castShadow=CFG.shadows;sun.intensity=1.5*st;sun2.intensity=1.5*(1-st);ground.visible=CFG.shadows&&CFG.ground&&ground.userData.ready===true;
  controls.rotateSpeed=.9*CFG.rotate;controls.enableDamping=CFG.inertia;
  if(camera.fov!==CFG.fov){const d=camera.position.distanceTo(controls.target),f=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/Math.tan(THREE.MathUtils.degToRad(CFG.fov/2));
    camera.position.sub(controls.target).multiplyScalar(f).add(controls.target);camera.fov=CFG.fov;camera.updateProjectionMatrix()}
  const d=dprFor();if(d!==fullDpr){fullDpr=curDpr=d;resize()}
  SURF.uDetail.value=[0,.7,1.5][CFG.detail]||0;
  if(k==='detail'||k==='shadows'||k==='*')for(const p of parts)for(const m of p.meshes)m.material.needsUpdate=true;
  if(k==='ghost'||k==='*')for(const p of parts)if(p.ghost)apply(p);
  if(k==='latin'||k==='english')card();
  S.labels=CFG.labels;if(booted)legUI();LMU.uLmK.value=CFG.halo;invalidate()}
function setCfg(k,v){CFG[k]=v;LS.set('cfg',CFG);applyCfg(k);if($('#settings').classList.contains('on'))buildSettings()}
function buildSettings(){
  $('#setBody').innerHTML=ROWS.map(r=>r[0]==='h'?`<h3>${r[1]}</h3>`:r[0]==='tog'?`<label class="row"><span>${r[2]}</span><input type="checkbox" data-k="${r[1]}" ${CFG[r[1]]?'checked':''}></label>`
   :r[0]==='rng'?`<label class="row"><span>${r[2]}</span><input type="range" data-k="${r[1]}" min="${r[3]}" max="${r[4]}" step="${r[5]}" value="${CFG[r[1]]}"></label>`
   :`<div class="row"><span>${r[2]}</span><div class="seg">${r[3].map(o=>`<button data-k="${r[1]}" data-v="${o[0]}" class="${CFG[r[1]]==o[0]?'on':''}">${o[1]}</button>`).join('')}</div></div>`).join('')
   +'<button class="big" id="setShot">Enregistrer une image de la vue</button><button class="big" id="setReset">Rétablir les réglages par défaut</button>'}
$('#settings').addEventListener('input',e=>{const t=e.target,k=t.dataset.k;if(!k)return;CFG[k]=t.type==='checkbox'?t.checked:+t.value;LS.set('cfg',CFG);applyCfg(k)});
$('#settings').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='setClose'){$('#settings').classList.remove('on');$('#setBtn').classList.remove('on')}
  else if(b.id==='setShot')shot();
  else if(b.id==='setReset'){Object.assign(CFG,DEF,{sex:SEX});LS.set('cfg',CFG);applyCfg('*');buildSettings()}
  else if(b.dataset.k){const v=b.dataset.v;setCfg(b.dataset.k,isNaN(+v)?v:+v)}});
$('#setBtn').onclick=()=>{const on=!$('#settings').classList.contains('on');$('#settings').classList.toggle('on',on);$('#setBtn').classList.toggle('on',on);if(on)buildSettings()};
applyCfg('*');booted=true;
// ------------------------------------------------------------------ apprentissage : une seule mémoire pour tous les quiz
// clés : « système|nom », « lm|os|relief », « fi|muscle|champ ». MEM[clé]=[niveau, échéance, vues, justes, dernière, oublis]
const Q={on:false,mode:'mix',queue:[],cur:null,answered:false,done:false,ok:0,ko:0,errs:new Set(),log:[],snap:null,t0:0};
const MEM=LS.get('srs',{}),LOG=LS.get('log',{}),SUSP=LS.get('susp',{}),CONF=LS.get('conf',{});
const PROG=Object.assign({sets:null,nw:10,exam:''},LS.get('prog',{}));
if(!PROG.sets)PROG.sets=SEX==='f'?['visceres|tr']:['squelette|ms','lm|ms','articulations|ms','muscles|ms','fi|ms','vaisseaux|ms','nerfs|ms'];
const IV=[0,1,3,7,16,35,90],LVN=['À découvrir','Fragile','En cours','Acquis'];
// une « journée » commence à 3 h du matin
const dayOf=(t=Date.now())=>{const d=new Date(t-108e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const dueIn=n=>{const d=new Date(Date.now()-108e5);d.setDate(d.getDate()+n);d.setHours(3,0,0,0);return d.getTime()};
const examLeft=()=>{if(!PROG.exam)return 0;const d=Math.ceil((new Date(PROG.exam+'T08:00:00').getTime()-Date.now())/864e5);return d>0?d:0};
const ivOf=l=>{const e=examLeft();return e?Math.min(IV[l],Math.max(1,Math.floor(e/3))):IV[l]};
const seen=k=>!!MEM[k]&&(MEM[k][2]>0||MEM[k][1]>0),stOf=k=>!seen(k)?0:MEM[k][0]<=1?1:MEM[k][0]===2?2:3,isDue=k=>seen(k)&&!SUSP[k]&&MEM[k][1]<=Date.now();
function learn(k,ok,o={}){const now=Date.now(),was=seen(k),v=MEM[k]||[0,0,0,0,0,0];while(v.length<6)v.push(0);const d=dayOf(),L=LOG[d]||(LOG[d]=[0,0,0]);L[0]++;if(ok)L[1]++;if(!was)L[2]++;v[2]++;
  if(ok){v[3]++;if(!was||v[1]<=now||v[0]===0){v[0]=Math.min(6,v[0]+(!was&&o.hard?2:1));v[1]=dueIn(ivOf(v[0]))}}
  else{if(was&&v[0]>0)v[5]++;v[0]=v[0]>3?1:0;v[1]=now;if(o.conf&&o.conf!==k){const c=k+'>'+o.conf;CONF[c]=(CONF[c]||0)+1;LS.set('conf',CONF)}}
  v[4]=now;MEM[k]=v;LS.set('srs',MEM);LS.set('log',LOG);return v}
function streak(){let n=0;for(let i=0;i<999;i++){const L=LOG[dayOf(Date.now()-i*864e5)];if(L&&L[0])n++;else if(i)break}return n}
const barOf=ks=>{const c=[0,0,0,0];let n=0;for(const k of ks)if(!SUSP[k]){c[stOf(k)]++;n++}return{c,n,pc:n?Math.round(c[3]/n*100):0}};
const barHtml=b=>`<i class="mb" title="${b.c[3]} acquis · ${b.c[2]} en cours · ${b.c[1]} fragiles · ${b.c[0]} à découvrir">${[3,2,1].map(i=>b.c[i]?`<u class="l${i}" style="width:${b.c[i]/b.n*100}%"></u>`:'').join('')}</i>`;
const whenTxt=k=>{if(!seen(k))return'';const d=Math.round((MEM[k][1]-dueIn(0))/864e5);return d<=0?'à revoir aujourd\'hui':d===1?'à revoir demain':'à revoir dans '+d+' jours'};
// ---- éléments : de la clé à la structure 3D
let KPn=-1;const KP=new Map(),ITC=new Map();
function kparts(k){if(KPn!==parts.length){KP.clear();ITC.clear();for(const p of parts){if(p.ins||p.decor)continue;const x=pkey(p);if(!KP.has(x))KP.set(x,[]);KP.get(x).push(p)}for(const a of KP.values())a.sort((x,y)=>(x.side==='l')-(y.side==='l'));KPn=parts.length}return KP.get(k)||[]}
const MUSN=new Map(),MUSX={deltoid:'Deltoïde',rhomboid:'Rhomboïdes (grand et petit)',gemellus:'Jumeaux (supérieur et inférieur)',gastrocnemius:'Gastrocnémien',iliocostalis:'Ilio-costal',longissimus:'Longissimus',spinalis:'Épineux (érecteur du rachis)'};// nom français de chaque muscle à fiche, d'après le catalogue
function musNames(){if(MUSN.size||!MUS.length||!CAT)return;const c=new Map();for(const n in CAT.names){const v=CAT.names[n];if(v[3]!=='muscles'||/\.l$/.test(n)||/fascia\b|bursa|sheath|retinac|septum|tendon/i.test(n))continue;const nb=' '+norm(splitName(n)[0])+' ';let best=null;for(const m of MUS)if(nb.includes(' '+m[0]+' ')&&(!best||m[0].length>best[0].length))best=m;if(best){if(!c.has(best))c.set(best,[]);c.get(best).push([v[0],nb.trim()])}}
  for(const [m,a] of c){const ex=a.filter(x=>x[1]===m[0]||x[1]===m[0]+' muscle');let f=(ex[0]||a.slice().sort((x,y)=>x[0].length-y[0].length)[0])[0];
    if(!ex.length)f=f.replace(/^(chef|partie|faisceau|ventre|muscle)\b.*?\s(du muscle |du |de la |de l'|des )/i,'');f=MUSX[m[0]]||f.replace(/^muscles? /i,'');MUSN.set(m[0],f.charAt(0).toUpperCase()+f.slice(1))}}
const musFr=m=>{musNames();return MUSN.get(m[0])||m[0]};
const musParts=m=>SYSID.muscles?SYSID.muscles.parts.filter(p=>p.side!=='l'&&!p.ins&&!p.decor&&!defHidden(p)&&ficheOf(p)===m):[];
function itemOf(k){kparts('');if(ITC.has(k))return ITC.get(k);let it=null;const a=k.split('|');
  if(a[0]==='lm'){const en=a.slice(2).join('|');for(const p of kparts('squelette|'+a[1])){const L=(CAT.landmarks[p.name]||[]);const i=L.findIndex(x=>x.en===en);if(i>=0){it={key:k,kind:'l',p,bone:p,idx:i,parts:[p],fr:L[i].fr||L[i].en,la:L[i].la};break}}}
  else if(a[0]==='fi'){const m=MUS.find(x=>x[0]===a[1]),f=FLD.find(x=>x[1]===+a[2]),ps=m?musParts(m):[];if(m&&f&&ps.length)it={key:k,kind:'f',p:ps[0],parts:ps,f:m,field:f,name:musFr(m),fr:musFr(m)+' : '+f[0].toLowerCase(),lab:m[f[1]],la:''}}
  else{const ps=kparts(k);if(ps.length)it={key:k,kind:'s',p:ps[0],parts:ps,fr:title(ps[0]),la:ps[0].la}}
  ITC.set(k,it);return it}
let KN=null;// libellé d'une clé même si le modèle n'est pas chargé
function keyLabel(k){const a=k.split('|');if(a[0]==='lm'){const en=a.slice(2).join('|');for(const s of['.r','','.l']){const L=(CAT.landmarks[a[1]+s]||[]).find(x=>x.en===en);if(L)return L.fr||L.en}return en}
  if(a[0]==='fi'){const m=MUS.find(x=>x[0]===a[1]),f=FLD.find(x=>x[1]===+a[2]);return m&&f?musFr(m)+' : '+f[0].toLowerCase():a[1]}
  if(!KN){KN=new Map();for(const e of IDXC)KN.set(e.s.id+'|'+splitName(e.name)[0],e.fr)}return KN.get(k)||a[1]}
const keySys=k=>{const a=k.split('|')[0];return a==='lm'?'squelette':a==='fi'?'muscles':a};
const lmKey=(p,i)=>'lm|'+p.base+'|'+CAT.landmarks[p.name][i].en;
const needSys=async ks=>{for(const id of new Set(['squelette',...ks.map(keySys)]))if(SYSID[id])await loadSys(SYSID[id])};
// ---- programme : couples « contenu × région »
const PSYS=[['squelette','Os'],['lm','Reliefs osseux'],['articulations','Articulations'],['muscles','Muscles'],['fi','Fiches muscles'],['vaisseaux','Vaisseaux'],['nerfs','Nerfs'],['visceres','Viscères']].filter(x=>SEX==='m'?SYSID[x[0]]||x[0]==='lm'||x[0]==='fi':SYSID[x[0]]);
const rankP=(a,b)=>(ficheOf(a)?0:1)-(ficheOf(b)?0:1)||pbox(b)&&pbox(a)&&b.radius-a.radius;
function setKeys(id){const [s,r]=id.split('|');
  if(s==='lm'){const o=[];if(SYSID.squelette.state==='ready')for(const p of uniq(regParts(SYSID.squelette,r)).sort(rankP))(CAT.landmarks[p.name]||[]).length>=2&&CAT.landmarks[p.name].forEach((L,i)=>o.push(lmKey(p,i)));return o}
  if(s==='fi'){const m=new Set();if(SYSID.muscles&&SYSID.muscles.state==='ready')for(const p of regParts(SYSID.muscles,r)){const f=ficheOf(p);if(f)m.add(f)}return[...m].flatMap(f=>[3,4,1,2].map(i=>'fi|'+f[0]+'|'+i))}
  if(!SYSID[s])return[];const f=quizSets(SYSID[s],r).sets.flatMap(q=>q.c.slice().sort(rankP));return(s==='muscles'?f.filter(ficheOf).concat(f.filter(p=>!ficheOf(p))):f).map(pkey)}
const progReady=()=>PROG.sets.every(id=>{const s=SYSID[keySys(id)];return!s||s.state==='ready'});
const dueKeys=()=>Object.keys(MEM).filter(k=>isDue(k)&&(k.includes('|')));
const newLeft=()=>Math.max(0,PROG.nw-((LOG[dayOf()]||[0,0,0])[2]));
// nouveautés : par petits groupes de 5 d'un même thème, en tournant entre les contenus du programme
function pickNew(n){const L=PROG.sets.map(id=>setKeys(id)).map(ks=>({t:ks.length,ks:ks.filter(k=>!seen(k)&&!SUSP[k]&&itemOk(k))})).filter(x=>x.ks.length).sort((a,b)=>b.ks.length/b.t-a.ks.length/a.t),out=[];
  while(out.length<n&&L.some(x=>x.ks.length))for(const x of L){out.push(...x.ks.splice(0,Math.min(5,n-out.length)));if(out.length>=n)break}return out}
// une fiche muscle n'arrive qu'une fois le muscle reconnu
function itemOk(k){if(k[0]!=='f'||!k.startsWith('fi|'))return true;const m=MUS.find(x=>x[0]===k.split('|')[1]);return!!m&&musParts(m).some(p=>stOf(pkey(p))>0)}
// ---- séances
async function dailyStart(more=0){toast('Préparation de la révision…');const due=dueKeys();try{await needSys(due.concat(PROG.sets))}catch{return}
  const d=shuffle(due.filter(itemOf)).sort((a,b)=>MEM[a][0]-MEM[b][0]).slice(0,60),nw=pickNew(more||newLeft());
  if(!d.length&&!nw.length){toast('Rien à revoir : tout est à jour. Tu peux ajouter des nouveautés ou élargir ton programme.');return}
  sesStart({title:'Révision du jour',keys:shuffle(d),fresh:nw,mode:'mix'})}
// séance sur un ensemble donné : ce qui est dû, puis les nouveautés, puis le plus fragile
async function studyStart(keys,o={}){keys=[...new Set(keys)].filter(k=>!SUSP[k]);try{await needSys(keys)}catch{return}keys=keys.filter(itemOf);const n=o.n||16;
  if(o.mode&&o.mode!=='mix'){const c=o.mode==='exam'?shuffle(keys.slice()).slice(0,o.n||20):o.all?shuffle(keys.slice()):shuffle(keys.slice()).sort((a,b)=>(isDue(a)?0:seen(a)?2:1)-(isDue(b)?0:seen(b)?2:1)).slice(0,n);sesStart({title:o.title,keys:c,fresh:[],mode:o.mode,def:o});return}
  const due=shuffle(keys.filter(isDue)).slice(0,n),fresh=keys.filter(k=>!seen(k)&&itemOk(k)).slice(0,Math.min(o.nw||8,Math.max(0,n-due.length)));
  if(due.length+fresh.length<6){const rest=keys.filter(k=>seen(k)&&!isDue(k)).sort((a,b)=>MEM[a][0]-MEM[b][0]||MEM[a][4]-MEM[b][4]).slice(0,8);due.push(...rest)}
  sesStart({title:o.title,keys:due,fresh,mode:'mix',def:o})}
function sesStart(o){if(PQ.on||TY.on)return;const n=o.keys.length+o.fresh.length;if(!n){toast('Aucune structure à travailler ici');return}
  navClose();if(!Q.on){Q.snap=snap();Q.cam=[camera.position.clone(),controls.target.clone()]}
  closeLm();if(INS.owner)closeIns(true);if(clip.on)setClip(false);exOff();setDis(false,true);if(LEG.on)legSet(false);select(null);hideTip();
  $('#toast').style.display='none';Q.on=true;Q.o=o;Q.mode='';Q.kind=o.mode;Q.exam=o.mode==='exam';Q.total=n;Q.fin=0;Q.ok=Q.ko=0;Q.errs=new Set();Q.log=[];Q.done=false;Q.t0=Date.now();Q.scn=null;Q.graded=new Set();Q.newN=0;Q.streak=0;
  // les nouveautés s'intercalent dans les révisions, et chacune est redemandée peu après sa découverte
  Q.queue=[];const a=o.keys.map(k=>({k})),f=o.fresh.map(k=>({k,show:true}));while(a.length||f.length){Q.queue.push(...f.splice(0,2));Q.queue.push(...a.splice(0,f.length?Math.max(1,Math.ceil(a.length/(f.length/2+1))):a.length))}
  $('#card').classList.remove('on');if(innerWidth<900)leftOpen(false);$('#qz').classList.add('on');document.body.classList.add('inquiz');quizAsk()}
// cadre 3D d'une question : la série de la structure, ses os voisins, le reste estompé
function sceneOf(it){if(it.scn)return it.scn;const p=it.p,s=p.sys,bone=s.id==='squelette',r=regOf(p);
  if(it.kind==='l')return it.scn={id:'l'+p.id,bone:p,set:[p],box:pbox(p)};
  const k0=pkey(p),q=quizSets(s,r).sets.find(q=>q.c.some(x=>x===p||pkey(x)===k0));let set,ps,gh=[];
  if(bone){ps=regParts(s,r);set=q?q.c:[p];if(!ps.includes(p))ps=ps.concat(p)}
  else if(q){const cx=q.cx||(q.cx=ctxOf(s,q.c));set=q.c;ps=q.c.concat(cx.solid);gh=cx.gh}
  else{set=[p];ps=[p].concat(nearBones([p]))}
  const b=new THREE.Box3();set.forEach(x=>b.union(pbox(x)));return it.scn={id:s.id+'|'+(q?q.id:p.id),sys:s,set,ps,gh,box:b}}
function setScene(it){const sc=sceneOf(it);if(Q.gho){for(const p of Q.gho){p.ghost=p.cg=false;apply(p)}Q.gho=null}
  if(Q.scn!==sc.id){closeLm();if(sc.bone){showSet(SYSID.squelette,[sc.bone]);openLm(sc.bone,true)}else showSet(sc.sys,sc.ps,sc.gh);Q.scn=sc.id;Q.moved=true}else Q.moved=false;return sc}
// meilleur angle pour voir la structure ; renvoie la direction et la part visible
function aim(p,first){const pl=pickList(),rr=new THREE.Raycaster(),v=new THREE.Vector3(),S0=[];rr.firstHitOnly=true;const mine=Array.isArray(p)?p:[p];for(const m of mine.flatMap(x=>x.meshes)){const P=m.geometry.attributes.position,st=Math.max(1,P.count/9|0);for(let i=0;i<P.count&&S0.length<14*mine.length;i+=st)S0.push(v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld).clone())}
  const vis=d=>{let k=0;for(const q of S0){rr.set(v.copy(q).addScaledVector(d,3),d.clone().negate());rr.far=3-.0015;if(!rr.intersectObjects(pl,false).find(x=>!mine.includes(x.object.userData.part)))k++}return k/S0.length};
  let bd=null,bv=-1;for(const a of first){const k=vis(a);if(k>bv+.12){bv=k;bd=a}if(k>.45)break}return{d:bd,v:bv}}
const AZ=[0,25,-25,180,90,-90,145,-145,60,-60].map(a=>new THREE.Vector3(0,.12,1).applyAxisAngle(new THREE.Vector3(0,1,0),a*Math.PI/180).normalize());
const AZV=AZ.concat([new THREE.Vector3(0,1,.25).normalize(),new THREE.Vector3(0,-1,.35).normalize()]);
function modeFor(it){const l=stOf(it.key)?MEM[it.key][0]:0,wr=it.kind!=='f'&&writable(it.fr);
  if(it.kind==='f')return'fact';if(Q.kind==='name'||Q.kind==='find')return Q.kind;if(Q.kind==='write')return'write';
  if(Q.exam){const x=Math.random();return x<.45&&wr?'write':x<.75?'find':'name'}
  if(l<=1)return Math.random()<.5?'name':'find';if(l===2)return wr&&Math.random()<.5?'write':'find';return wr?'write':'name'}
const writable=t=>cleanN(t).length<=46;
const qBtn=(id,t,c='')=>`<button id="${id}" class="${c}">${t}</button>`;
function qHead(){const pc=Q.fin/Q.total*100;return`<div id="qzTop"><span class="t">${esc(Q.o.title)}</span><div id="qzProg"><i style="width:${pc}%"></i></div><span>${Math.min(Q.fin+1,Q.total)} / ${Q.total}</span>${Q.exam?'<span id="qzTm"></span>':`<span class="ok">✓ ${Q.ok}</span>`}<button class="ghost" id="qzQuit" title="Quitter (Échap)">Quitter</button></div>`}
function clearHl(){for(const p of Q.hl||[]){p.flash=0;apply(p)}Q.hl=[];const o=S.sel;S.sel=null;if(o)apply(o)}
function hlite(ps,f){for(const p of ps){p.flash=f;apply(p);Q.hl.push(p)}}
const facts4=f=>`<dl class="facts mini">${FLD.map(x=>`<dt>${x[0]}</dt><dd>${esc(f[x[1]])}</dd>`).join('')}</dl>`;
function quizAsk(){clearTimeout(Q.tm);clearInterval(Q.iv);const e=Q.queue.shift();if(!e){quizEnd();return}
  const it=itemOf(e.k);if(!it||SUSP[e.k]){Q.fin++;quizAsk();return}
  Q.e=e;Q.cur=it;Q.answered=false;clearHl();const sc=setScene(it),t=it.p;let m=e.show?'show':modeFor(it);const R=Math.max(sc.box.getSize(new THREE.Vector3()).length()/2,.03);
  let q='',sub='',opts=null;const lm=it.kind==='l';
  let am=null;if(!lm){const base=sc.sys&&sc.sys.id==='squelette'?t:t;am=aim(base,AZV);if(m==='find'&&am.v<.12)m='name'}
  if(lm&&(m==='find'||m==='name'||m==='show')||lm&&m==='write'){const L=LM.list[it.idx];if(m==='find'){LM.sel=-1;paintLm();flyTo(it.bone.center,it.bone.radius*1.12,L.n.clone().setY(L.n.y*.4).normalize())}else{LM.sel=it.idx;paintLm();flyTo(L.s,Math.max(it.bone.radius*.62,.045),L.n)}}
  else if(m==='find'){const c=sc.box.getCenter(new THREE.Vector3());flyTo(c,R*1.1,am.d)}
  else{const thin=/^(vaisseaux|nerfs)$/.test(t.sys.id);if(am.v<.25||thin){Q.gho=sc.ps.concat(sc.gh||[]).filter(p=>p!==t&&!it.parts.includes(p)&&!p.ghost&&(am.v<.25||p.sys===t.sys));for(const p of Q.gho){p.ghost=true;p.cg=p.sys===t.sys&&thin?2:true;apply(p)}}
    if(it.kind==='f')hlite(it.parts,1);else{S.sel=t;apply(t)}flyTo(t.radius>R*.5?t.center:t.center.clone().lerp(sc.box.getCenter(new THREE.Vector3()),.25),Math.max(t.radius*1.5,Math.min(R*.8,t.radius*4),.05),am.d)}
  Q.mode=lm?'lm'+m:m;
  const where=lm?esc(title(it.bone)):esc(sc.sys.id==='squelette'?'Squelette':SHORT[sc.sys.id]||sc.sys.label);
  if(m==='show'){q=`<em>${esc(it.kind==='f'?it.name:it.fr)}</em>`;sub=it.kind==='f'?'':LA(it.la)?`<span class="la">${esc(it.la)}</span>`:where}
  else if(m==='find'){q=`Clique sur : <em>${esc(it.fr)}</em>`;sub=(LA(it.la)?`<span class="la">${esc(it.la)}</span> · `:'')+(lm?where+' · tourne l\'os si besoin':'tu peux tourner et zoomer')}
  else if(m==='name'){opts=nameOpts(it,sc);q=lm?'Quel est ce relief ?':'Quelle est cette structure ?';sub=where}
  else if(m==='fact'){opts=factOpts(it);q=`${it.field[0]} : <em>${esc(it.name)}</em> ?`;sub='Le muscle est affiché en vert.'}
  else{q=lm?'Écris le nom de ce relief':'Écris le nom de cette structure';sub=where+' · les accents et petites fautes sont acceptés'}
  const fr=it.kind!=='f'&&it.p.sys.id==='muscles'?ficheOf(it.p):null;
  $('#qz').className='panel on m-'+m;$('#qz').innerHTML=qHead()+`<div id="qzQ">${m==='show'?'<span class="nw">Nouveau</span>':''}${q}</div><div id="qzSub">${sub}</div>`
   +(m==='show'?(it.kind==='f'?`<div class="big1"><b>${it.field[0]}</b>${esc(it.lab)}</div>`:fr?facts4(fr):''):'')
   +(opts?`<div id="qzOpts" class="${opts.some(o=>(o.lab||o.fr).length>54)?'one':''}">${opts.map((o,i)=>`<button data-i="${i}"><kbd>${i+1}</kbd><span>${esc(o.lab||o.fr)}</span></button>`).join('')}</div>`:'')
   +(m==='write'?'<form id="qzW"><input id="qzIn" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Nom de la structure" enterkeyhint="done"><button class="on">Valider</button></form>':'')
   +`<div id="qzMore"></div><div id="qzFoot"><span id="qzMsg"></span><span class="sp"></span>${m==='show'?qBtn('qzNext','J\'ai retenu<kbd>↵</kbd>','on'):qBtn('qzSkip','Je ne sais pas')+qBtn('qzNext','Suivant<kbd>↵</kbd>','on hide')}</div>`;
  $('#qzQuit').onclick=quizQuit;$('#qzNext').onclick=quizNext;if($('#qzSkip'))$('#qzSkip').onclick=()=>quizAnswer(false);
  Q.opts=opts;$$('#qzOpts button').forEach(b=>b.onclick=()=>{if(Q.answered)return;const o=opts[+b.dataset.i];quizAnswer(o===it,{btn:b,other:o===it?null:o.key})});
  if(m==='write'){const f=$('#qzIn');$('#qzW').onsubmit=ev=>{ev.preventDefault();if(!Q.answered&&f.value.trim())quizAnswer(judge(f.value,it),{txt:f.value})};f.onkeydown=ev=>{ev.stopPropagation();if(ev.key==='Escape')quizQuit()};setTimeout(()=>f.focus({preventScroll:true}),60)}
  if(m==='show'){Q.answered=true;Q.shown=true}else Q.shown=false;
  if(Q.exam){const T=40,t1=Date.now()+T*1000,up=()=>{const s=Math.max(0,Math.ceil((t1-Date.now())/1000)),el=$('#qzTm');if(el){el.textContent=s+' s';el.classList.toggle('ko',s<=8)}if(!s&&!Q.answered)quizAnswer(false,{late:true})};up();Q.iv=setInterval(up,250)}
  sheetOffset()}
// distracteurs : d'abord ce que tu confonds, puis les voisins
function nameOpts(it,sc){const sm=new Set([it.fr]),out=[],add=x=>{if(x&&out.length<3&&!sm.has(x.fr)){sm.add(x.fr);out.push(x)}};
  const cf=Object.keys(CONF).filter(c=>c.startsWith(it.key+'>')).sort((a,b)=>CONF[b]-CONF[a]).slice(0,2).map(c=>itemOf(c.slice(it.key.length+1)));cf.forEach(add);
  if(it.kind==='l'){const L=LM.list,me=L[it.idx];shuffle(L.map((x,i)=>i).filter(i=>i!==it.idx).sort((a,b)=>L[a].s.distanceTo(me.s)-L[b].s.distanceTo(me.s)).slice(0,7)).forEach(i=>add(itemOf(lmKey(it.bone,i))))}
  else{let c=sc.set.filter(p=>p!==it.p);if(c.length<6)c=c.concat(regParts(it.p.sys,regOf(it.p)).filter(p=>p!==it.p));c=[...new Set(c)].map(p=>{pbox(p);return[p,p.center.distanceTo(it.p.center)]}).sort((a,b)=>a[1]-b[1]).slice(0,8).map(x=>x[0]);shuffle(c).forEach(p=>add(itemOf(pkey(p))))}
  if(out.length<3)shuffle(it.p.sys.parts.filter(p=>p.side!=='l'&&!p.ins&&!p.decor&&!defHidden(p)&&p!==it.p)).slice(0,30).forEach(p=>it.kind==='l'?0:add(itemOf(pkey(p))));return shuffle([it,...out])}
const coreF=t=>norm(String(t).replace(/\([^)]*\)/g,' '));
function factOpts(it){const i=it.field[1],toks=t=>new Set(coreF(t).split(' ').filter(w=>w.length>3)),near=(a,b)=>{const A=toks(a),B=toks(b);let n=0;A.forEach(w=>{if(B.has(w))n++});return n/Math.max(1,Math.min(A.size,B.size))},out=[],used=[it.lab];
  const reg=regOf(it.p),sc=m=>{const p=musParts(m)[0];return p?(regOf(p)===reg?0:1)+(pbox(p),pbox(it.p),p.center.distanceTo(it.p.center)):9};
  const pool=MUS.filter(m=>m!==it.f&&m[i]).map(m=>[m,sc(m)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);const cand=shuffle(pool.slice(0,14)).concat(pool.slice(14));
  for(const m of cand){if(out.length>=3)break;const lim=i===3?.99:.75;if(used.some(u=>coreF(u)===coreF(m[i])||near(u,m[i])>=lim))continue;used.push(m[i]);out.push({key:'fi|'+m[0]+'|'+i,lab:m[i],fr:''})}return shuffle([it,...out])}
// réponse écrite : mot à mot, tolérante aux accents et aux petites fautes mais pas aux mots voisins (abducteur / adducteur…)
const STOP=new Set('de la le du des l d les un une et muscle muscles os'.split(' '));
const cleanN=t=>norm(String(t).replace(/\([^)]*\)/g,' ').replace(/œ/g,'oe').replace(/æ/g,'ae'));
const stem=w=>w.length>4?w.replace(/(aux|ales|ale|al)$/,'al').replace(/(es|s|e|x)$/,''):w;
const wordsN=t=>cleanN(t).split(' ').filter(w=>w&&!STOP.has(w)).map(stem);let VOC=null;
function lev(a,b){const n=b.length;let p=Array.from({length:n+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
function judge(txt,it){if(!VOC){VOC=new Set();for(const e of IDXC)wordsN(e.fr).forEach(w=>VOC.add(w));for(const k in CAT.landmarks)CAT.landmarks[k].forEach(L=>wordsN(L.fr||'').forEach(w=>VOC.add(w)))}
  const same=(a,b)=>a===b||(a.length>3&&b.length>4&&!VOC.has(a)&&lev(a,b)<=(b.length<8?1:2)),test=ref=>{const R=wordsN(ref),W=wordsN(txt);if(!R.length)return false;if(W.join('')===R.join(''))return true;const left=W.slice();for(const r of R){const i=left.findIndex(w=>same(w,r));if(i<0)return false;left.splice(i,1)}return!left.length};
  return test(it.fr)||!!it.la&&test(it.la)}
function quizAnswer(ok,o={}){if(Q.answered||Q.done)return;Q.answered=true;clearInterval(Q.iv);const it=Q.cur,e=Q.e,first=!Q.graded.has(it.key),m=Q.mode.replace(/^lm/,'');
  if(first){Q.graded.add(it.key);ok?Q.ok++:Q.ko++;Q.fresh1=!seen(it.key)||e.nw;if(!seen(it.key))Q.newN++;Q.prev=MEM[it.key]?MEM[it.key].slice():null}
  Q.prevAll=MEM[it.key]?MEM[it.key].slice():null;learn(it.key,ok,{hard:m==='write',conf:o.other});Q.streak=ok?Q.streak+1:0;Q.last={it,first,ok,m,o};if(first)Q.log.push({k:it.key,ok,txt:o.txt||(o.other?keyLab2(o.other,it):o.late?'temps écoulé':'')});
  if(!ok){Q.errs.add(it.key);if(!Q.exam)Q.queue.splice(Math.min(3,Q.queue.length),0,{k:it.key,re:true})}else Q.fin++;
  if(Q.exam){if(!ok)Q.fin++;$$('#qzOpts button').forEach(b=>b.disabled=true);if(o.btn)o.btn.classList.add('pick');Q.tm=setTimeout(quizNext,220);return}
  $$('#qzOpts button').forEach((b,i)=>{if(Q.opts[i]===it)b.classList.add('good');else if(b===o.btn)b.classList.add('bad');b.disabled=true});
  const lm=it.kind==='l';let msg=ok?'Exact':'';
  if(m==='find'&&!lm){if(o.part&&!ok)hlite([o.part],-1);hlite(it.parts,1);if(!ok){const a=aim(it.p,AZV);flyTo(it.p.center,Math.max(it.p.radius*1.8,.07),a.d)}}
  else if(!lm&&it.kind!=='f'){const t=S.sel;S.sel=null;if(t)apply(t);hlite(it.parts,ok?1:1);const op=o.other&&!ok?itemOf(o.other):null;if(op&&op.kind==='s')hlite(op.parts.filter(p=>p.sys.on&&!p.hidden),-1)}
  if(lm){LM.sel=it.idx;paintLm();if(!ok&&m==='find'){const L=LM.list[it.idx];flyTo(L.s,Math.max(it.bone.radius*.62,.045),L.n)}}
  if(!ok){msg=(it.kind==='f'?'Réponse : ':'C\'est : ')+(it.lab||it.fr);if(o.other&&it.kind!=='f')msg+=`<small>${m==='find'?'Tu as cliqué':'Tu as choisi'} : ${esc(keyLab2(o.other,it))}${lm?'':' (en rouge)'}</small>`}
  const f=it.p.sys.id==='muscles'&&it.kind!=='f'?ficheOf(it.p):null,nk=it.kind==='l'?'squelette|'+it.bone.base:pkey(it.p),note=notes[nk];
  $('#qzMsg').innerHTML=ok?`${msg}<small>${whenTxt(it.key)}</small>`:msg.replace(/^([^<]*)/,x=>esc(x));$('#qzMsg').className=ok?'ok':'ko';
  $('#qzMore').innerHTML=(!ok&&f?facts4(f):'')+(note?`<div class="mynote">${esc(note)}</div>`:'')+(ok?'':`<div class="qzLn">${m==='write'&&o.txt?'<button data-qa="right">J\'avais juste</button>':''}<button data-qa="note">${note?'Modifier ma note':'Ajouter un moyen mnémo'}</button><button data-qa="susp" title="Ne plus me poser cette question">Hors programme</button></div>`);
  $$('#qzMore [data-qa]').forEach(b=>b.onclick=()=>quizAct(b.dataset.qa,nk));
  if($('#qzIn')){$('#qzIn').disabled=true;$('#qzIn').classList.add(ok?'good':'bad');$('#qzW button').style.display='none'}
  $('#qzSkip').style.display='none';const nx=$('#qzNext');nx.classList.remove('hide');nx.focus({preventScroll:true});sheetOffset();invalidate();if(ok)Q.tm=setTimeout(quizNext,it.kind==='f'?1300:950)}
const keyLab2=(k,it)=>k.startsWith('fi|')?(MUS.find(m=>m[0]===k.split('|')[1])||[])[+k.split('|')[2]]||'':keyLabel(k);
function quizAct(a,nk){const it=Q.cur;
  if(a==='right'){const p=Q.prevAll;if(p)MEM[it.key]=p;else delete MEM[it.key];const L=LOG[dayOf()];L[0]--;learn(it.key,true,{hard:true});Q.errs.delete(it.key);const i=Q.queue.findIndex(e=>e.k===it.key);if(i>=0)Q.queue.splice(i,1);Q.fin++;if(Q.last.first){Q.ko--;Q.ok++;const g=Q.log.find(x=>x.k===it.key);if(g)g.ok=true}quizNext()}
  else if(a==='susp'){SUSP[it.key]=1;LS.set('susp',SUSP);Q.queue=Q.queue.filter(e=>e.k!==it.key);Q.errs.delete(it.key);Q.fin++;toast('« '+it.fr+' » ne sera plus demandé (à rétablir dans Quiz › Mon programme)');quizNext()}
  else{$('#qzMore').innerHTML='<textarea id="qzNote" rows="2" placeholder="Une image, une phrase, un truc à toi…"></textarea>';const t=$('#qzNote');t.value=notes[nk]||'';t.oninput=()=>{if(t.value.trim())notes[nk]=t.value;else delete notes[nk];LS.set('notes',notes)};t.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();quizNext()}if(e.key==='Escape')t.blur()};t.focus();sheetOffset()}}
function quizNext(){if(!Q.on||Q.done||!Q.answered)return;clearTimeout(Q.tm);if(Q.shown){Q.queue.splice(Math.min(2,Q.queue.length),0,{k:Q.e.k,nw:true})}quizAsk()}
function quizClick(h,e){if(Q.answered||Q.done||tw)return;const it=Q.cur;
  // structures fines : on accepte un clic à quelques pixels
  if(Q.mode==='find'&&e&&(!h||h.part&&h.part.sys!==it.p.sys))for(const r of[4,8,MOBILE?14:11]){let f=null;for(let a=0;a<8&&!f;a++){const g=pick({clientX:e.clientX+Math.cos(a*.785)*r,clientY:e.clientY+Math.sin(a*.785)*r},false);if(g&&g.part&&g.part.sys===it.p.sys)f=g}if(f){h=f;break}}
  if(!h)return;
  if(Q.mode==='find'&&h.part){const p=h.part;if(it.p.sys!==p.sys)return;const ok=it.parts.includes(p);quizAnswer(ok,ok?{}:{part:p,other:pkey(p)})}
  else if(Q.mode==='lmfind'&&h.lm!==undefined){const ok=h.lm===it.idx||LM.list[h.lm].fr&&LM.list[h.lm].fr===it.fr;quizAnswer(ok,ok?{}:{other:lmKey(it.bone,h.lm)})}}
function quizEnd(){clearInterval(Q.iv);clearTimeout(Q.tm);Q.done=true;clearHl();if(Q.gho){for(const p of Q.gho){p.ghost=p.cg=false;apply(p)}Q.gho=null}const n=Q.ok+Q.ko,pc=n?Math.round(Q.ok/n*100):0,sec=Math.round((Date.now()-Q.t0)/1000),er=Q.log.filter(x=>!x.ok&&!SUSP[x.k]),tm=Object.keys(MEM).filter(k=>!SUSP[k]&&MEM[k][1]>Date.now()&&MEM[k][1]<=dueIn(1)).length;
  const col=pc>=80?'var(--ok)':pc>=50?'var(--gold)':'var(--ko)',nt=Math.round(Q.ok/Math.max(1,n)*200)/10;
  $('#qz').className='panel on end';$('#qz').innerHTML=`<div id="qzTop"><span class="t">${esc(Q.o.title)}</span><span class="sp"></span><span>${Math.floor(sec/60)} min ${sec%60} s</span></div>
   <div class="score" style="color:${col}">${Q.exam?String(nt).replace('.',',')+' / 20':pc+' %'}</div><div class="mut">${Q.ok} juste${Q.ok>1?'s':''} du premier coup sur ${n}${Q.newN?` · ${Q.newN} nouveauté${Q.newN>1?'s':''} apprise${Q.newN>1?'s':''}`:''}${tm?` · ${tm} à revoir demain`:''}</div>
   ${er.length?`<h3>À retravailler</h3><div class="errs scroll">${er.map(x=>`<button data-see="${esc(x.k)}"><span>${esc(keyLabel(x.k))}${x.k.startsWith('fi|')?`<small>${esc(itemOf(x.k).lab)}</small>`:''}</span>${x.txt?`<small class="ko">${esc(x.txt)}</small>`:''}</button>`).join('')}</div>`:'<p class="ok">Sans faute.</p>'}
   <div id="qzFoot">${er.length?qBtn('qzErr','Refaire les erreurs','on'):''}${Q.o.def?qBtn('qzAgain','Continuer cette série'):''}<span class="sp"></span>${qBtn('qzQuit','Terminer',er.length?'':'on')}</div>`;
  $('#qzQuit').onclick=quizQuit;if(er.length)$('#qzErr').onclick=()=>sesStart({title:'Erreurs · '+Q.o.title.replace(/^Erreurs · /,''),keys:shuffle(er.map(x=>x.k)),fresh:[],mode:Q.exam?'mix':Q.kind,def:Q.o.def});
  if($('#qzAgain'))$('#qzAgain').onclick=()=>{const d=Q.o.def;studyStart(d.keys,d)};
  $$('#qz [data-see]').forEach(b=>b.onclick=()=>{const it=itemOf(b.dataset.see);if(!it)return;clearHl();const sc=setScene(it);$$('#qz [data-see]').forEach(x=>x.classList.toggle('sel',x===b));if(it.kind==='l'){LM.sel=it.idx;paintLm();const L=LM.list[it.idx];flyTo(L.s,it.bone.radius*.62,L.n)}else{hlite(it.parts,1);const a=aim(it.p,AZV);flyTo(it.p.center,Math.max(it.p.radius*1.6,.07),a.d)}});sheetOffset()}
function quizQuit(){clearInterval(Q.iv);clearTimeout(Q.tm);closeLm();parts.forEach(p=>{p.flash=0});Q.hl=[];Q.gho=null;Q.on=false;Q.done=false;Q.mode='';const o=S.sel;S.sel=null;if(o)apply(o);
  $('#qz').className='panel';document.body.classList.remove('inquiz');if(Q.snap)restore(Q.snap);if(Q.cam)tw={t0:performance.now(),ms:500,p0:camera.position.clone(),p1:Q.cam[0],q0:controls.target.clone(),q1:Q.cam[1]};sheetOffset();navOpen(Q.o.def&&Q.o.def.back||'rev')}
function quizKey(e,k){if(k==='escape'){quizQuit();return}
  if(k==='enter'||k===' '){e.preventDefault();if(Q.done)return;if(Q.answered)quizNext();return}
  if(/^[1-4]$/.test(k)&&!Q.answered){const b=$$('#qzOpts button')[+k-1];if(b)b.click()}}
// ---- comparer deux structures confondues
async function compareView(a,b){try{await needSys([a,b])}catch{return}const x=itemOf(a),y=itemOf(b);if(!x||!y)return;navClose();pushUndo();
  if(x.kind==='l'){showSet(SYSID.squelette,[...new Set([x.bone,y.bone])]);openLm(x.bone);select(x.bone);selectLm(x.idx,true);toast('« '+x.fr+' » est sélectionné ; « '+y.fr+' » porte le numéro '+(y.idx+1));return}
  const ps=[x.p,y.p],bn=limbBones(ps).filter(p=>!ps.includes(p));showSet(x.p.sys,ps.concat(bn));setCurv(x.fr+' / '+y.fr,boxPred(ps));legSet(true,{only:new Set(ps)});const bx=new THREE.Box3();ps.forEach(p=>bx.union(pbox(p)));flyTo(bx.getCenter(new THREE.Vector3()),bx.getSize(new THREE.Vector3()).length()/2*1.3,aim(ps,AZV).d)}
// ---- liens nerf ↔ muscles (d'après l'innervation des fiches)
const NVL=[['axillary nerve',/axillaire/],['lateral pectoral nerve',/pectora\w+ lateral/],['medial pectoral nerve',/pectora\w+ (medial|lateral et medial)/],['subclavian nerve',/subclavier/],['long thoracic nerve',/thoracique long/],['accessory nerve xi',/accessoire xi/],['thoracodorsal nerve',/thoraco ?dorsal/],['dorsal scapular nerve',/dorsal de la scapula/],['suprascapular nerve',/supra ?scapulaire/],['inferior subscapular nerve',/subscapulaires? (inferieur|superieur et inferieur)/],['superior subscapular nerve',/subscapulaires? superieur/],['musculocutaneous nerve',/musculo ?cutane/],['radial nerve',/nerf radial/],['deep branch of radial nerve',/radial rameau profond/],['median nerve',/nerf median/],['anterior interosseous nerve of forearm',/interosseux anterieur/],['ulnar nerve',/nerf ulnaire/],['deep branch of ulnar nerve',/ulnaire rameau profond/],['femoral nerve',/nerf femoral/],['obturator nerve',/nerf obturateur/],['superior gluteal nerve',/glut\w+ superieur/],['tibial nerve',/nerf tibial/],['deep fibular nerve',/fibulaire profond/],['superficial fibular nerve',/fibulaire superficiel/],['common fibular nerve',/fibulaire commun/],['lateral plantar nerve',/plantaire lateral/],['medial plantar nerve',/plantaire medial/],['facial nerve vii',/facial vii/],['intercostal nerves',/intercostaux/],['iliohypogastric nerve',/ilio ?hypogastrique/],['ilio inguinal nerve',/ilio ?inguinal/],['nerve to piriformis muscle',/piriforme/],['nerve to quadratus femoris muscle',/nerf du (muscle )?carre femoral/],['nerve to mylohyoid muscle',/mylo ?hyoidien/]];
const nvOf=m=>{const t=norm(m[3]);return NVL.filter(x=>x[1].test(t)).map(x=>x[0])};
const nvPart=en=>SYSID.nerfs.parts.find(p=>p.side!=='l'&&norm(p.base)===en),musOfNerve=p=>{const b=norm(p.base);return NVL.some(x=>x[0]===b)?MUS.filter(m=>nvOf(m).includes(b)):[]};
// os utiles autour de structures d'un membre : ceux du membre, sans les côtes ni le bassin
function limbBones(ps,pad){const r=new Set(ps.map(regOf)),b=nearBones(ps,pad);return r.has('ms')&&!r.has('mi')&&!r.has('tc')?b.filter(p=>regOf(p)==='ms'):r.has('mi')?b.filter(p=>regOf(p)==='mi'):b}
async function linkNerve(en,ms,focus){if(!SYSID.nerfs||!SYSID.muscles)return;toast('Chargement…');try{await loadSys(SYSID.nerfs);await loadSys(SYSID.muscles)}catch{return}const nv=nvPart(en),mp=ms.flatMap(musParts);if(!nv||!mp.length){toast('Ce nerf n\'existe pas dans le modèle');return}
  const b0=NVL.filter(x=>x[0]===en||x[0].endsWith(' of '+en)).map(x=>nvPart(x[0])).filter(Boolean),all=mp.concat(nv,b0);pushUndo();showSet(SYSID.muscles,all.concat(limbBones(mp,.01)));setCurv(title(nv)+' · '+ms.length+' muscle'+(ms.length>1?'s':''),boxPred(all));select(focus==='nerve'?nv:null);if(focus!=='nerve')select(nv);const b=new THREE.Box3();mp.forEach(p=>b.union(pbox(p)));flyTo(b.getCenter(new THREE.Vector3()),b.getSize(new THREE.Vector3()).length()/2*1.05,aim(mp,AZV).d)}

// ------------------------------------------------------------------ planches : noms reliés aux structures visibles, ou planche muette pour s'interroger
const LEG={on:false,mute:false,only:null,els:[],t:0,sig:'',rv:new Set()};
function legSet(on,o={}){LEG.on=on;LEG.only=o.only||null;if(o.mute!==undefined)LEG.mute=o.mute;LEG.rv.clear();LEG.sig='';legClear();legUI();invalidate()}
function legClear(){for(const L of LEG.els){L.el.remove();L.ln.remove()}LEG.els=[]}
function legUI(){const lm=!!LM.bone&&!Q.on,on=!Q.on&&(LEG.on||lm&&CFG.labels),el=$('#legPop');el.classList.toggle('on',on);$('#labBtn').classList.toggle('on',on);document.body.classList.toggle('mute',on&&LEG.mute);
  $$('#legPop [data-lg]').forEach(b=>b.classList.toggle('on',(b.dataset.lg==='mute')===LEG.mute));$('#legN').textContent=LEG.mute?'Touche un « ? » pour vérifier':'';sheetOffset()}
$('#legPop').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.lg){LEG.mute=b.dataset.lg==='mute';LEG.rv.clear();$$('.lab.rv').forEach(x=>x.classList.remove('rv'));legUI();LEG.sig='';for(const L of LM.list)L.w=0;invalidate()}else if(LM.bone&&!LEG.on)setCfg('labels',false);else legSet(false)});
// étiquette d'une planche muette : un appui révèle le nom, puis « je savais / à revoir » alimente la mémoire
function legTap(el,key,pick){if(!LEG.mute||el.classList.contains('rv')){pick();return}el.classList.add('rv');LEG.rv.add(key);const g=document.createElement('span');g.className='ok2';g.innerHTML='<button data-v="1" title="Je savais">✓</button><button data-v="0" title="À revoir">✗</button>';
  g.onclick=e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;const ok=b.dataset.v==='1';learn(key,ok);el.classList.add(ok?'kok':'kko');g.remove()};el.appendChild(g);for(const L of LM.list)L.w=0;LEG.els.forEach(L=>L.w=0);invalidate()}
let legTm=0;const _lm4=new THREE.Matrix4();
function legTick(){if(!LEG.on||Q.on||PQ.on||NAV.on)return;const sg=camera.matrixWorld.elements.map(x=>x.toFixed(4)).join()+camera.projectionMatrix.elements[8].toFixed(3)+innerWidth+'x'+innerHeight+$('#left').className+$('#card').classList.contains('on')+visSig();
  if(sg===LEG.sig){legLines();return}if(LEG.busy!==sg){LEG.busy=sg;for(const L of LEG.els){L.el.style.opacity=.0;L.ln.style.opacity=0}clearTimeout(legTm);legTm=setTimeout(()=>{if(!LEG.on)return;if(moving||tw){LEG.busy='';invalidate();return}LEG.sig=sg;legCompute()},160)}}
let visV=0;const visSig=()=>'v'+visV+(EX.k>0?EX.k.toFixed(2):'');
function legLines(){}
function legCompute(){legClear();const w=innerWidth,h=innerHeight,nar=w<=820,pl=pickList();if(!pl.length)return;camera.updateMatrixWorld();
  const padL=nar?8:$('#left').classList.contains('closed')?14:338,padR=nar?8:$('#card').classList.contains('on')?344:84,top=nar?64:66,bot=nar?150:86,x0=padL,x1=w-padR,W=x1-x0,H=h-top-bot;if(W<200||H<150)return;
  const st=Math.max(7,Math.sqrt(W*H/2600)),C=new Map(),v=new THREE.Vector2(),rr=new THREE.Raycaster();rr.firstHitOnly=true;
  const hit=(x,y)=>{v.set(x/w*2-1,1-y/h*2);rr.setFromCamera(v,camera);for(const q of rr.intersectObjects(pl,false)){if(clip.on&&clip.plane.distanceToPoint(q.point)<0)continue;return q}return null};
  const put=(p,x,y,pt)=>{let c=C.get(p);if(!c)C.set(p,c=[]);c.push([x,y,pt])};
  for(let y=top;y<h-bot;y+=st)for(let x=x0+st/2;x<x1;x+=st){const q=hit(x,y);if(q)put(q.object.userData.part,x,y,q.point)}
  // structures fines (nerfs, vaisseaux) manquées par la grille
  const miss=[];const sn=new Set();for(const m of pl){const p=m.userData.part;if(!C.has(p)&&!sn.has(p)&&!p.decor&&(!LEG.only||LEG.only.has(p))){sn.add(p);miss.push(p)}}
  miss.sort((a,b)=>(pbox(b),pbox(a),b.radius-a.radius));for(const p of miss.slice(0,LEG.only?400:160)){let n=0;for(const m of p.meshes){const P=m.geometry.attributes.position,k=Math.max(1,P.count/6|0);for(let i=0;i<P.count&&n<2;i+=k){_v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld).project(camera);const x=(_v.x+1)/2*w,y=(1-_v.y)/2*h;if(_v.z>1||x<x0||x>x1||y<top||y>h-bot)continue;const q=hit(x,y);if(q&&q.object.userData.part===p){put(p,x,y,q.point);n++}}}}
  const by=new Map();for(const [p,c] of C){if(p.decor||p.ins||/^\?/.test(p.base)||LEG.only&&!LEG.only.has(p))continue;const k=pkey(p),o=by.get(k);if(!o||o.c.length<c.length)by.set(k,{p,c,k})}
  const L=[...by.values()].map(o=>{let mx=0,my=0;for(const q of o.c){mx+=q[0];my+=q[1]}mx/=o.c.length;my/=o.c.length;let b=o.c[0],bd=1e9;for(const q of o.c){const d=(q[0]-mx)**2+(q[1]-my)**2;if(d<bd){bd=d;b=q}}return{...o,x:b[0],y:b[1],pt:b[2],n:o.c.length+(o.p.sys.id==='squelette'?0:2.5)+(o.p===S.sel?1e4:0)}}).sort((a,b)=>b.n-a.n);
  const nb=L.some(o=>o.p.sys.id!=='squelette'),rowH=nar?25:24,per=Math.floor(H/rowH),max=Math.min(per*2,nar?14:44);
  // os de contexte : seulement s'il reste de la place
  const pick2=(nb?L.filter(o=>o.p.sys.id!=='squelette').concat(L.filter(o=>o.p.sys.id==='squelette').slice(0,8)):L).slice(0,max);if(!pick2.length)return;
  let mn=1e9,mxx=-1e9;for(const o of L)for(const q of o.c){if(q[0]<mn)mn=q[0];if(q[0]>mxx)mxx=q[0]}const mid=pick2.map(o=>o.x).sort((a,b)=>a-b)[pick2.length>>1];
  const lw=Math.min(nar?124:230,W*.32);
  const sd=[[],[]];for(const o of pick2)sd[o.x>=mid?1:0].push(o);for(const i of[0,1])while(sd[i].length>per&&sd[1-i].length<per)sd[1-i].push(sd[i].sort((a,b)=>Math.abs(a.x-mid)-Math.abs(b.x-mid)).shift());
  sd.forEach((a,i)=>{a.length=Math.min(a.length,per);a.sort((p,q)=>p.y-q.y);let y=top;const mk=a.map(o=>{const el=document.createElement('div');el.className='lab leg'+(LEG.rv.has(o.k)?' rv':'')+(o.p===S.sel?' sel':'');el.style.maxWidth=lw+'px';el.innerHTML=`<span>${esc(title(o.p))}</span>`;$('#hud').appendChild(el);return el}),mw=Math.min(lw,Math.max(30,...mk.map(e=>e.offsetWidth))),cl=Math.max(x0+mw,Math.min(mn-18,x0+W*.44)),cr=Math.min(x1-mw,Math.max(mxx+18,x1-W*.44));for(const o of a){o.ly=Math.max(o.y,y);y=o.ly+rowH}for(let j=a.length-1,lim=h-bot;j>=0;j--){a[j].ly=Math.min(a[j].ly,lim);lim=a[j].ly-rowH}
    a.forEach((o,j)=>{const el=mk[j],col='#'+new THREE.Color(o.p.sys.id==='vaisseaux'&&!tyArt(o.p)?0x6f86e8:o.p.sys.color).getHexString();el.style.setProperty('--c',col);el.title=LEG.mute?'':title(o.p);
      el.onclick=()=>legTap(el,o.k,()=>select(o.p));el.onmouseenter=()=>setHover(o.p);el.onmouseleave=()=>setHover(null);
      const wd=Math.min(lw,el.offsetWidth),lx=i?cr:cl-wd;el.style.transform=`translate(${lx.toFixed(1)}px,${(o.ly-10).toFixed(1)}px)`;const ln=document.createElementNS('http://www.w3.org/2000/svg','path');ln.setAttribute('d',`M${i?lx:lx+wd} ${o.ly}L${o.x.toFixed(1)} ${o.y.toFixed(1)}`);ln.setAttribute('stroke',col);$('#hudSvg').appendChild(ln);const dt=document.createElementNS('http://www.w3.org/2000/svg','circle');dt.setAttribute('cx',o.x);dt.setAttribute('cy',o.y);dt.setAttribute('r',2.6);dt.setAttribute('fill',col);const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.append(ln,dt);$('#hudSvg').appendChild(g);LEG.els.push({el,ln:g,p:o.p,k:o.k})})});
  $('#legN').textContent=LEG.mute?'Touche un « ? » pour vérifier':pick2.length<L.length?`${LEG.els.length} noms sur ${L.length} · zoome pour en voir plus`:''}

// ------------------------------------------------------------------ navigateur (Atlas / Quiz) et quiz à pastilles
const NAV={on:false,mode:'atlas',stack:[],grid:LS.get('navgrid',true),q:'',f:'all',last:null},PQ={on:false,get mode(){return CFG.pqmode==='hover'?'hover':'pins'},pins:[],items:[],queue:[],ok:0,ko:0,def:null,hv:-1,errs:new Set()},PQB=LS.get('pq',{});
const NSYS=[['squelette','Os'],['articulations','Articulations'],['muscles','Muscles'],['vaisseaux','Cœur et vaisseaux'],['nerfs','Système nerveux'],['visceres','Viscères']];
const NREG=[['tc','Tête et cou'],['tr','Tronc'],['ms','Membre supérieur'],['mi','Membre inférieur']];
function regOf(p){if(p.sys.id==='squelette'){const g=/trapezoid/i.test(p.en)?'msup':boneGroup(p.en);return g==='crane'?'tc':g==='msup'?'ms':g==='minf'?'mi':/^(Atlas|Axis|Vertebra C)/.test(p.base)?'tc':'tr'}
  const g=grpOf(p);if(g&&GREG[g])return GREG[g];pbox(p);const c=p.center,ax=Math.abs(c.x);if(p.sys.id==='visceres')return c.y>1.43?'tc':'tr';if(c.y>1.43&&ax<.14)return'tc';if(ax>.2||(ax>.15&&c.y>.95&&c.y<1.43&&p.radius<.2))return'ms';if(c.y<.84)return'mi';return'tr'}
function catOf(p,r){const n=p.base.toLowerCase();
  if(r==='tc')return/tooth|incisor|canine|molar|premolar/.test(n)?'Dents':/vertebra|atlas|axis/.test(n)?'Vertèbres cervicales':/cartilage|hyoid/.test(n)?'Larynx, os hyoïde et cartilages':'Os du crâne et de la face';
  if(r==='tr')return/costal cartilage/.test(n)?'Cartilages costaux':/vertebra|sacrum|coccyx/.test(n)?'Colonne vertébrale':'Côtes et sternum';
  if(r==='ms')return/metacarp/.test(n)?'Métacarpiens':/phalanx/.test(n)?'Phalanges de la main':/clavicle|scapula|humerus|radius|ulna/.test(n)?'Épaule, bras et avant-bras':'Os du carpe';
  return/metatars/.test(n)?'Métatarsiens':/phalanx/.test(n)?'Phalanges du pied':/hip bone|femur|patella|tibia|fibula/.test(n)?'Hanche, cuisse et jambe':'Os du tarse'}
function colKey(p){const n=p.base.toLowerCase();if(/costal cartilage/.test(n))return'cc';if(/\brib\b/.test(n))return'rib';if(/tooth|incisor|canine|molar|premolar/.test(n))return'tooth';if(/metacarp/.test(n))return'mc';if(/metatars/.test(n))return'mt';
  if(/phalanx/.test(n))return/proximal/.test(n)?'ph1':/middle/.test(n)?'ph2':'ph3';const v=n.match(/vertebra ([ctl])/);if(v)return'v'+v[1];if(/atlas|axis/.test(n))return'vc';return n}
const QPAL=[0xe8b4a0,0x9fc7e8,0xb9dba0,0xe6d28c,0xcfa8e0,0x8fd6c8,0xf0a8b8,0xa8b4ec,0xdcc0a0,0x9ad0a8,0xe4a070,0xc0c8d0,0xd8e08c,0xb0a0d8,0x80c0d8,0xe890a0];
function nearBones(ps,pad=.025){const b=new THREE.Box3(),left=ps.every(p=>p.side==='l');ps.forEach(p=>b.union(pbox(p)));b.expandByScalar(pad);
  return SYSID.squelette.parts.filter(q=>!defHidden(q)&&pbox(q).intersectsBox(b)&&!(ps.every(p=>p.side==='r')&&q.side==='l')&&!(left&&q.side==='r'))}
const BANDS={tc:[['Tête',1.5],['Cou',-9]],tr:[['Thorax',1.12],['Abdomen et région lombaire',.98],['Pelvis',-9]],ms:[['Épaule et bras',1.17],['Coude et avant-bras',.9],['Poignet et main',-9]],mi:[['Hanche et cuisse',.5],['Genou et jambe',.12],['Cheville et pied',-9]]};
const regParts=(s,r)=>s.parts.filter(p=>!p.ins&&!defHidden(p)&&regOf(p)===r&&!((r==='ms'||r==='mi')&&p.side==='l'));
// groupes anatomiques nommés (d'après le nom anglais du modèle) : séries de quiz et sections de l'atlas, comme Anatomy Learning
const GRP={
 muscles:[
  ['Muscles de l\'œil',/^(superior|inferior|medial|lateral) (rectus|oblique) muscle$|levator palpebrae|trochlea of superior oblique|common tendinous ring|tarsus$/i],
  ['Muscles de la face',/frontalis|occipitalis|epicranial|temporoparietalis|procerus|nasalis|depressor|levator (anguli|labii|nasolabialis)|zygomaticus|risorius|orbicularis|bucinator|mentalis|corrugator|platysma/i],
  ['Muscles masticateurs',/masseter|temporalis muscle|pterygoid|temporal fascia/i],
  ['Langue, pharynx et larynx',/glossus|pharyn|arytenoid|cricothyroid/i],
  ['Muscles supra-hyoïdiens',/digastric|mylohyoid|geniohyoid|stylohyoid/i],
  ['Muscles infra-hyoïdiens',/sternohyoid|sternothyroid|thyrohyoid|omohyoid/i],
  ['Muscles sous-occipitaux',/rectus posterior|obliquus (inferior|superior) capitis/i],
  ['Muscles du cou',/sternocleidomastoid|scalen|longus (capitis|colli)|rectus (anterior|lateralis) capitis|cervical fascia/i],
  ['Muscles profonds du dos',/iliocostalis|longissimus|spinalis|multifidus|rotatores|interspinales|intertransversarii|splenius|levatores|thoracolumbar/i],
  ['Muscles superficiels du dos',/trapezius|latissimus|rhomboid|levator scapulae|serratus posterior/i],
  ['Muscles du thorax',/pectoralis|subclavius|serratus anterior|intercostal|transversus thoracis|pectoral fascia|clavipectoral|diaphragm/i],
  ['Muscles de l\'abdomen',/abdominal oblique|rectus abdominis|transversus abdominis|pyramidalis|quadratus lumborum|linea alba|inguinal ligament|abdominal fascia|transversalis/i],
  ['Plancher pelvien',/levator ani|coccygeus|pubo-analis|anal sphincter/i],
  ['Épaule et coiffe des rotateurs',/intertubercular|deltoid|supraspinatus|infraspinatus|teres (major|minor)|subscapularis|subacromial|subdeltoid|coracobrachial bursa|acromial bursa/i],
  ['Muscles du bras',/biceps brachii|brachialis|coracobrachialis|triceps|anconeus|septum of arm|brachial fascia|bicipitoradial/i],
  ['Muscles de la main',/abductor pollicis brevis|flexor pollicis brevis|opponens pollicis|opponens digiti minimi muscle of hand|adductor pollicis|digiti minimi of hand|interossei muscles of hand|palmar interossei|lumbrical muscles of hand|palmar aponeurosis|fascia of hand|digits? of hand|metacarpal ligament/i],
  ['Avant-bras · loge antérieure',/pronator|flexor carpi|palmaris longus|flexor digitorum (superficialis|profundus)|flexor pollicis longus|common flexor tendon|flexor retinaculum of wrist/i],
  ['Avant-bras · loges postérieure et latérale',/brachioradialis|extensor carpi|^extensor digitorum$|^extensor digiti minimi$|extensor indicis|extensor pollicis|abductor pollicis longus|supinator|wrist|antebrachial|carpi|manus|abd\. pollicis|extensor digitorum and/i],
  ['Fessiers et pelvi-trochantériens',/gluteus|gluteal|piriformis|gemellus|obturator|quadratus femoris|tensor fasciae|sciatic bursa|trochanteric bursa/i],
  ['Muscles de la hanche (iliopsoas)',/psoas|iliacus|iliopectineal|iliopsoas/i],
  ['Cuisse · loge antérieure',/sartorius|rectus femoris|vastus|patell|fascia lata|iliotibial|femoral intermuscular/i],
  ['Cuisse · loge médiale (adducteurs)',/adductor (brevis|longus|magnus|minimus)|gracilis|pectineus/i],
  ['Cuisse · loge postérieure (ischio-jambiers)',/biceps femoris|semitendinosus|semimembranosus|anserine/i],
  ['Muscles du pied',/of foot|hallucis brevis|abductor hallucis|adductor hallucis|extensor digitorum brevis|flexor digitorum brevis|quadratus plantae|plantar aponeurosis|plantar interossei|metatarsal ligament/i],
  ['Jambe · loges antérieure et latérale',/tibialis anterior|extensor (digitorum|hallucis) longus|fibular|extensor retinaculum of ankle|anterior intermuscular septum of leg/i],
  ['Jambe · loge postérieure',/gastrocnemius|soleus|plantaris|popliteus|tibialis posterior|flexor (digitorum|hallucis) longus|calcaneal|flexor retinaculum of ankle|popliteal fascia|crural fascia|septum of leg|malleolus|tibia/i]],
 articulations:[
  ['Articulation temporo-mandibulaire',/temporomandibular|sphenomandibular|stylomandibular|pterygospinous/i],
  ['Larynx et os hyoïde',/thyrohyoid|cricothyroid|cricopharyngeal|quadrangular|stylohyoid/i],
  ['Disques intervertébraux cervicaux',/(disc|pulposus) C/],['Disques intervertébraux thoraciques',/(disc|pulposus) T/],['Disques intervertébraux lombaires',/(disc|pulposus) L/],
  ['Ligaments du rachis',/longitudinal ligament|ligamenta flava|interspinous|supraspinous|intertransverse|nuchal|iliolumbar/i],
  ['Côtes et sternum',/head of rib|costotransverse|intercostal membrane/i],
  ['Épaule et ceinture scapulaire',/glenohumeral|glenoid labrum|coracohumeral|coraco-acromial|acromioclavicular|sternoclavicular|interclavicular|costoclavicular|conoid|trapezoid ligament|transverse scapular|transverse humeral/i],
  ['Coude et avant-bras',/elbow|annular ligament|^(radial|ulnar) collateral ligament$|interosseous membrane of forearm|oblique cord|quadrate ligament|radio-ulnar/i],
  ['Main et doigts',/metacarp|of hand|^articular capsules of (proximal|distal) interphalangeal joints$|palmar interphalangeal/i],
  ['Poignet et carpe',/radiocarpal|ulnocarpal|carp|scapho|luno|lunate|triquetr|capitate|hamate|pis[io]|trapezi|wrist/i],
  ['Bassin',/sacro-iliac|sacrospinous|sacrotuberous|pubic|symphysis|obturator membrane|intercornual|triradiate/i],
  ['Hanche',/acetabul|hip joint|iliofemoral|ischiofemoral|pubofemoral|head of femur|zona orbicularis|frenula/i],
  ['Cheville',/talofibular|calcaneofibular|tibiotalar|tibionavicular|tibiocalcaneal|(anterior|posterior|transverse) tibiofibular|interosseous membrane of leg/i],
  ['Genou',/knee|cruciate|menisc|tibial collateral|fibular collateral|popliteal ligament|popliteofibular|infrapatellar|fibular head|superior tibiofibular/i],
  ['Pied et orteils',/tars|cune|cuboid|navicular|calcan|talo|toe|of foot|plantar|intersesamoid/i]],
 vaisseaux:[
  ['Cœur',/atrium|ventricle|leaflet|papillary|coronary|cardiac vein|interventricular|of heart|inferolateral branch/i],
  ['Vaisseaux pulmonaires',/lung|lobar artery|pulmonary/i],
  ['Aorte, veines caves et troncs',/aort|vena cava|brachiocephalic|azygos|common carotid|subclavian|superior intercostal vein|superior phrenic vein/i],
  ['Artères de l\'encéphale',/cerebral|cerebellar|communicating|basilar artery|callosomarginal|pericallosal|striate|sulcus|gyrus|prefrontal|parietal|frontobasal|orbitofrontal|(lateral|medial) occipital artery|temporal branch$|temporo-occipital|postcentral|insular|pontine|anterior spinal/i],
  ['Sinus veineux de la dure-mère',/sinus|intercavernous|venous plexus/i],
  ['Œil et orbite',/ophthalmic|ciliary|retinal|lacrimal|ethmoidal|supra-orbital|supratrochlear/i],
  ['Face, crâne et cou',/carotid|facial|lingual|maxillary|temporal|alveolar|palatine|labial|angular|submental|occipital|auricular|pharyngeal|meningeal|buccal|pterygoid|sphenopalatine|infra-orbital|jugular|retromandibular|thyroid|mental|mylohyoid|vertebral|thyrocervical|costocervical|cervical/i],
  ['Épaule et aisselle',/axillary|thoraco-acromial|lateral thoracic|subscapular|circumflex scapular|thoracodorsal|circumflex humeral|suprascapular|pectoral branches/i],
  ['Bras et coude',/brachial|collateral artery|cephalic|basilic|cubital/i],
  ['Avant-bras',/radial|ulnar|interosseous|antebrachial/i],
  ['Main',/palmar|carpal|metacarpal|of hand/i],
  ['Paroi du thorax et de l\'abdomen',/intercostal|thoracic|musculophrenic|epigastric|subcostal|phrenic/i],
  ['Tube digestif, foie et rate',/coeliac|gastric|hepatic|splenic|mesenteric|colic|ileal|appendicular|sigmoid|anorectal|gastroduodenal|pancreaticoduodenal|gastro-omental|portal|marginal/i],
  ['Reins et paroi postérieure',/renal|suprarenal|testicular|lumbar/i],
  ['Pelvis',/iliac|gluteal|pudendal|obturator|penis|sacral/i],
  ['Pied',/plantar|pedis|tarsal|arcuate|metatarsal|of foot|calcaneal|intercapitular/i],
  ['Hanche et cuisse',/femoral|great saphenous/i],
  ['Genou et jambe',/popliteal|genicular|tibial|fibular|patellar|small saphenous/i]],
 nerfs:[
  ['Nerfs crâniens',/nerve \((I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\)|chorda tympani|maxillary nerve|ophthalmic nerve|mandibular nerve|alveolar nerve|lingual nerve|buccal nerve|mental nerve|nerve to mylohyoid|cochlear nerve|vestibular nerve|trigeminal|optic (chiasm|tract)/i],
  ['Œil et oreille',/eyeball|cornea|iris|lens|retina|sclera|vitreous|ciliary|zonular|lacrimal|nasolacrimal|cochlea|vestibule$|tympanic|auditory tube/i],
  ['Noyaux gris centraux et diencéphale',/caudate|lentiform|putamen|globus|thalam|hypothal|habenula|mamillary|amygdal|hippocamp|fornix|septal|stria|red nucleus|septum pellucidum/i],
  ['Cervelet',/vermis|lobule|culmen|declive|flocculus|tonsil of cerebellum|lingula|cerebellar peduncle|nodule/i],
  ['Tronc cérébral',/medulla|pons|midbrain|peduncle|olive|colliculus|interpeduncular|aqueduct|geniculate|nucleus|nuclei/i],
  ['Cortex : gyrus et sillons',/gyr|sulc|pole|cuneus|insula|temporal plane|lat_fis|opercular|triangular part|orbital part/i],
  ['Ventricules, méninges et commissures',/ventricle|choroid|commissure|corpus callosum|falx|tentorium|central canal|dura/i],
  ['Moelle spinale',/tract|fasciculus|horn of spinal|spinal cord|intermediolateral|intermediomedial|lateral intermediate|nucleus proprius|reticular process|root of spinal|spinal ganglion|cauda equina|posterolateral/i],
  ['Plexus brachial',/brachial plexus|pectoral nerve|long thoracic|thoracodorsal|subscapular nerve|suprascapular|dorsal scapular|subclavian nerve/i],
  ['Nerfs de la main',/digital branches of (median|ulnar|radial)|palmar branch|dorsal branch of ulnar|(deep|superficial) branch of ulnar/i],
  ['Nerfs du bras et de l\'avant-bras',/axillary|musculocutaneous|brachial cutaneous|antebrachial|interosseous nerve|median nerve|ulnar nerve|radial nerve/i],
  ['Nerfs du tronc',/intercostal|iliohypogastric|ilio-inguinal|genitofemoral|sympathetic|pudendal/i],
  ['Nerfs du pied',/plantar|of foot|digital branches of (deep|superficial) fibular/i],
  ['Nerfs de la jambe',/tibial nerve|fibular|sural/i],
  ['Plexus lombaire et sacral, cuisse',/femoral|obturator|sciatic|gluteal|piriformis|quadratus femoris|saphenous/i]],
 visceres:[
  ['Bouche, glandes salivaires et pharynx',/tongue|gingiva|palate|parotid|sublingual|submandibular|pharynx|epiglottis/i],
  ['Cavité nasale',/nasal/i],
  ['Poumons et bronches',/lung|bronch|trachea|pleura/i],
  ['Glandes endocrines',/thyroid|parathyroid|hypophysis|pineal|suprarenal/i],
  ['Œsophage et estomac',/oesophagus|stomach/i],
  ['Intestins et péritoine',/duoden|jejun|ileum|colon|appendix|taenia|meso|omentum/i],
  ['Foie, voies biliaires et pancréas',/liver|gallbladder|bile|pancrea/i],
  ['Appareil urinaire',/kidney|renal|ureter|bladder|urethra/i],
  ['Appareil génital masculin',/penis|testis|epididym|deferens|ejaculat|seminal|prostate/i]]};
const GREG={'Épaule et coiffe des rotateurs':'ms','Muscles du bras':'ms','Fessiers et pelvi-trochantériens':'mi','Muscles de la hanche (iliopsoas)':'mi','Plancher pelvien':'tr','Muscles profonds du dos':'tr','Muscles superficiels du dos':'tr','Muscles du thorax':'tr','Muscles de l\'abdomen':'tr',
  'Muscles de l\'œil':'tc','Muscles de la face':'tc','Muscles masticateurs':'tc','Langue, pharynx et larynx':'tc','Muscles supra-hyoïdiens':'tc','Muscles infra-hyoïdiens':'tc','Muscles sous-occipitaux':'tc','Muscles du cou':'tc',
  'Épaule et ceinture scapulaire':'ms','Hanche':'mi','Bassin':'tr','Côtes et sternum':'tr','Ligaments du rachis':'tr','Disques intervertébraux cervicaux':'tc','Articulation temporo-mandibulaire':'tc','Larynx et os hyoïde':'tc',
  'Épaule et aisselle':'ms','Bras et coude':'ms','Hanche et cuisse':'mi','Pelvis':'tr','Artères de l\'encéphale':'tc','Sinus veineux de la dure-mère':'tc','Œil et orbite':'tc','Cœur':'tr','Vaisseaux pulmonaires':'tr',
  'Plexus brachial':'ms','Nerfs du bras et de l\'avant-bras':'ms','Plexus lombaire et sacral, cuisse':'mi','Nerfs du tronc':'tr','Moelle spinale':'tr','Nerfs crâniens':'tc','Œil et oreille':'tc','Cortex : gyrus et sillons':'tc','Cervelet':'tc','Tronc cérébral':'tc','Noyaux gris centraux et diencéphale':'tc','Ventricules, méninges et commissures':'tc'};
const grpOf=p=>{if(p._g!==undefined)return p._g;const G=GRP[p.sys.id],n=p.base[0]==='('?p.base.slice(1,-1):p.base,g=G&&G.find(x=>x[1].test(n));return p._g=g?g[0]:null};
const bandOf=(p,r)=>BANDS[r].find(b=>p.center.y>=b[1]*SCL)[0];
// regroupe les structures d'une région : groupe nommé, sinon bande de hauteur ; les groupes trop petits rejoignent leur bande
function groupsOf(s,r,ps){const bone=s.id==='squelette',m=new Map();for(const p of ps){pbox(p);const g=bone?catOf(p,r):grpOf(p)||bandOf(p,r);if(!m.has(g))m.set(g,[]);m.get(g).push(p)}
  if(!bone)for(const [g,a] of [...m])if(a.length<3&&m.size>1&&!BANDS[r].some(b=>b[0]===g)){m.delete(g);for(const p of a){const k=bandOf(p,r);if(!m.has(k))m.set(k,[]);m.get(k).push(p)}}
  if(!bone){const my=a=>a.reduce((t,p)=>t+p.center.y,0)/a.length;for(const [g,a] of [...m])if(a.length<3&&m.size>1){m.delete(g);for(const p of a){let bk=null,bd=1e9;for(const [k,b] of m){const d=Math.abs(my(b)-p.center.y);if(d<bd){bd=d;bk=k}}m.get(bk).push(p)}}}
  return m}
const QS=new Map();
function quizSets(s,r){if(s.state!=='ready')return{sets:[],pool:[]};const key=s.id+'|'+r+'|'+JSON.stringify(OPT);if(QS.has(key))return QS.get(key);const bone=s.id==='squelette',out=[];
  const pool=uniq(regParts(s,r)).filter(p=>p.fr&&!/ bone tissue$/.test(p.base)&&pbox(p)).sort((a,b)=>b.center.y-a.center.y);
  for(const [g,a] of groupsOf(s,r,pool))chunks(a,bone?14:12).forEach((c,i,all)=>{const t=g+(all.length>1?' · '+(i+1)+'/'+all.length:'');out.push({g,t,c,id:s.id+'|'+r+'|'+t})});
  const res={sets:out,pool};QS.set(key,res);return res}
// contexte d'une série : os voisins (pleins) + structures voisines estompées (muscles, organes)
function ctxOf(s,c){if(s.id==='squelette')return{solid:[],gh:[]};let solid=nearBones(c);const gh=[],set=new Set(c),b=new THREE.Box3();c.forEach(p=>b.union(pbox(p)));
  const R=s.id==='muscles'||s.id==='visceres'?s:s.id==='vaisseaux'||s.id==='nerfs'?SYSID.visceres:null,right=c.every(p=>p.side!=='l');
  if(R&&R.state==='ready'){const mr=Math.max(...c.map(p=>p.radius))*1.6,bc=b.getCenter(new THREE.Vector3());for(const q of R.parts){if(set.has(q)||q.ins||defHidden(q)||(right&&q.side==='l')||q.radius>mr)continue;if(pbox(q).intersectsBox(b))gh.push(q)}
    gh.sort((a,b2)=>a.center.distanceTo(bc)-b2.center.distanceTo(bc));gh.length=Math.min(gh.length,30)}
  // os qui cachent la cible vue de face (cage thoracique, voûte du crâne…) : estompés au lieu d'être pleins
  if(s.id==='vaisseaux'||s.id==='nerfs'||s.id==='visceres'){const d=new THREE.Vector3(.3,.1,1).normalize(),rr=new THREE.Raycaster(),hid=new Set(),ms=solid.flatMap(q=>q.meshes);
    const v=new THREE.Vector3(),dirs=[d,new THREE.Vector3(0,.1,1).normalize()];rr.firstHitOnly=false;
    for(const p of c)for(const m of p.meshes){const P=m.geometry.attributes.position,st=Math.max(1,Math.floor(P.count/6));
      for(let i=0;i<P.count;i+=st){v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);for(const dd of dirs){rr.set(v,dd);for(const h of rr.intersectObjects(ms,false))hid.add(h.object.userData.part)}}}
    if(hid.size){for(const q of hid)gh.push(q);solid=solid.filter(q=>!hid.has(q))}}
  return{solid,gh}}
// vignettes : rendu hors écran de la structure, mis en cache
const THS=LS.get('th7',{}),TH=new Map(Object.entries(THS)),thQ=[];let thRT=null,thBusy=false;const thCam=new THREE.PerspectiveCamera(26,1,.01,20);
function thumb(key,ps,img,ctx,gh){if(TH.has(key)){img.src=TH.get(key);return}thQ.push([key,ps,img,ctx,gh]);if(!thBusy){thBusy=true;setTimeout(thRun,30)}}
function thRun(){const job=thQ.shift();if(!job){thBusy=false;return}const [key,ps,img,ctx,gh]=job;
  if(!TH.has(key)&&ps.length){const N=176;thRT=thRT||new THREE.WebGLRenderTarget(N,N,{colorSpace:THREE.SRGBColorSpace});const set=new Set(ctx?ps.concat(ctx):ps),gs=new Set(gh||[]),sv=[],bx=new THREE.Box3();
    for(const p of parts)for(const m of p.meshes){const mt=m.material;sv.push(m,m.visible,mt.transparent,mt.opacity,mt.depthWrite);const g=!set.has(p)&&gs.has(p);m.visible=set.has(p)||g;if(m.visible){mt.transparent=g;mt.opacity=g?(p.sys.id==='squelette'?.2:.1):1;mt.depthWrite=!g}}
    ps.forEach(p=>bx.union(pbox(p)));const c=bx.getCenter(new THREE.Vector3()),sz=bx.getSize(new THREE.Vector3()),r=Math.max(Math.max(sz.y,Math.hypot(sz.x,sz.z))/2*1.08,ctx&&ctx.length?.045:0),d=new THREE.Vector3(ps.length>1?.45:.25,.1,1).normalize();
    thCam.position.copy(c).addScaledVector(d,r/Math.sin(13*Math.PI/180)*1.02);thCam.lookAt(c);thCam.near=.01;thCam.far=30;thCam.updateProjectionMatrix();thCam.updateMatrixWorld();
    const pv=pinG.visible,cv=capG.visible,gv=ground.visible,cl=renderer.clippingPlanes;pinG.visible=capG.visible=ground.visible=BAT.g.visible=BAT.h.visible=false;renderer.clippingPlanes=[];
    for(const L of[sun,sun2]){L.position.copy(c).add(new THREE.Vector3(-.5,.72,.62).applyQuaternion(thCam.quaternion).multiplyScalar(3));L.target.position.copy(c);L.target.updateMatrixWorld();L.updateMatrixWorld()}
    renderer.setRenderTarget(thRT);renderer.setClearColor(0,0);renderer.clear();renderer.render(scene,thCam);const px=new Uint8Array(N*N*4);renderer.readRenderTargetPixels(thRT,0,0,N,N,px);renderer.setRenderTarget(null);
    pinG.visible=pv;capG.visible=cv;ground.visible=gv;BAT.g.visible=BAT.h.visible=BAT.on;shD=true;renderer.clippingPlanes=cl;for(let i=0;i<sv.length;i+=5){const m=sv[i];m.visible=sv[i+1];m.material.transparent=sv[i+2];m.material.opacity=sv[i+3];m.material.depthWrite=sv[i+4]}
    const cvs=document.createElement('canvas');cvs.width=cvs.height=N;const x=cvs.getContext('2d'),im=x.createImageData(N,N);for(let y=0;y<N;y++)im.data.set(px.subarray((N-1-y)*N*4,(N-y)*N*4),y*N*4);x.putImageData(im,0,0);TH.set(key,cvs.toDataURL());if(/^[a-z]+\|(tc|tr|ms|mi)$|^v\|/.test(key)){THS[key]=TH.get(key);LS.set('th7',THS)}invalidate()}
  if(TH.has(key)&&img.isConnected)img.src=TH.get(key);setTimeout(thRun,12)}
// pages
const cardKeys=ps=>uniq(ps).filter(p=>p.fr).map(pkey);
const defKeys=d=>d.bone?d.lm.map(i=>lmKey(d.bone,i)):d.parts.slice().sort(rankP).map(pkey);
const dot=k=>`<i class="dt l${stOf(k)}" title="${LVN[stOf(k)]}${seen(k)?' · '+whenTxt(k):''}"></i>`;
const rowsHtml=(ks,o={})=>`<div class="rows">${ks.map(k=>`<button class="srow${SUSP[k]?' off':''}" data-nk="${esc(k)}">${dot(k)}<span>${esc(keyLabel(k))}</span></button>`).join('')}</div>`;
const act=(a,t,sub,cls='')=>`<button class="act ${cls}" data-act="${a}"><b>${t}</b><small>${sub}</small></button>`;
// ---- accueil Quiz : une action évidente (la révision du jour), puis le reste
function quizHomeHtml(){const due=dueKeys().length,nl=newLeft(),L=LOG[dayOf()]||[0,0,0],sk=streak(),all=Object.keys(MEM).filter(k=>k.includes('|')&&seen(k)&&!SUSP[k]),ac=all.filter(k=>stOf(k)===3).length,ex=examLeft();
  const fc=[0,1,2,3,4,5,6].map(i=>all.filter(k=>i===0?MEM[k][1]<=dueIn(0):MEM[k][1]>dueIn(i-1)&&MEM[k][1]<=dueIn(i)).length),mx=Math.max(1,...fc),dn=['dim','lun','mar','mer','jeu','ven','sam'],n=due+nl;
  return`<div class="hero"><div class="hL"><div class="hT">Révision du jour</div><div class="hN">${due?`<b>${due}</b> à revoir`:'Rien à revoir'}${nl?` · <b>${nl}</b> nouveauté${nl>1?'s':''}`:''}</div><div class="mut">${n?'Environ '+Math.max(1,Math.round((due*9+nl*28)/60))+' min. ':'Objectif du jour atteint. '}Chaque structure revient juste avant que tu l'oublies.</div>
    <div class="hB">${n?'<button class="go" data-act="daily">Commencer</button>':'<button class="go" data-act="more">Apprendre 10 nouveautés de plus</button>'}<button data-act="exam">Examen blanc</button><button data-act="prog">Mon programme</button></div></div>
   ${all.length?`<div class="hR"><div class="fc" title="Révisions prévues sur 7 jours">${fc.map((x,i)=>`<div><span>${x||''}</span><i style="height:${Math.round(x/mx*46)+2}px"></i><small>${i?dn[(new Date(Date.now()-108e5).getDay()+i)%7]:'auj.'}</small></div>`).join('')}</div>
    <div class="qhStats"><div><b>${sk}</b><span>jour${sk>1?'s':''} de suite</span></div><div><b>${L[0]}</b><span>réponses auj.</span></div><div><b>${ac}</b><span>acquises</span></div>${ex?`<div><b>${ex}</b><span>jours avant l'examen</span></div>`:''}</div></div>`:''}</div>${weakHtml()}`}
function weakKeys(){return Object.keys(MEM).filter(k=>k.includes('|')&&!SUSP[k]&&seen(k)&&MEM[k][0]<3&&MEM[k][2]>1&&((MEM[k][5]||0)>0||MEM[k][3]/MEM[k][2]<.6)).sort((a,b)=>(MEM[b][5]||0)-(MEM[a][5]||0)||MEM[a][3]/MEM[a][2]-MEM[b][3]/MEM[b][2])}
function confPairs(){const m=new Map();for(const c in CONF){const i=c.indexOf('>'),a=c.slice(0,i),b=c.slice(i+1);if(a.startsWith('fi|')||SUSP[a])continue;const k=[a,b].sort().join('>');m.set(k,(m.get(k)||0)+CONF[c])}return[...m].filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,n])=>[...k.split('>'),n])}
function weakHtml(){const w=weakKeys(),c=confPairs();if(!w.length&&!c.length)return'';
  return`<h2>Points faibles</h2><div class="weak">${w.length?`<div class="wk"><div class="chipsW">${w.slice(0,10).map(k=>`<button data-nk="${esc(k)}">${dot(k)}${esc(keyLabel(k))}</button>`).join('')}</div><button class="on" data-act="weak">Travailler ces ${Math.min(w.length,20)>1?Math.min(w.length,20)+' éléments':'éléments'}</button></div>`:''}${c.length?`<div class="wk"><div class="mut">Tu les confonds souvent : compare-les côte à côte.</div>${c.map(([a,b,n])=>`<button class="cmp" data-cmp="${esc(a)}>${esc(b)}">${esc(keyLabel(a))} <i>↔</i> ${esc(keyLabel(b))}<small>${n} fois</small></button>`).join('')}</div>`:''}</div>`}
function pageProg(){const n=Object.keys(SUSP).length;const html=()=>`<div class="prog"><p class="mut">Choisis ce qui est à ton programme : les nouveautés du jour viennent d'ici, par petits groupes d'un même thème.</p>
   <div class="ptab" style="--c:${NREG.length}"><span></span>${NREG.map(r=>`<b>${r[1]}</b>`).join('')}${PSYS.map(([s,l])=>`<b class="l">${l}</b>`+NREG.map(([r])=>{const id=s+'|'+r,on=PROG.sets.includes(id),ks=setKeys(id),rd=SYSID[keySys(id)].state==='ready';return rd&&!ks.length?'<span class="no">–</span>':`<button data-pg="${id}" class="${on?'on':''}"><b>${rd?ks.length:'…'}</b>${on&&rd?barHtml(barOf(ks)):''}</button>`}).join('')).join('')}</div>
   <div class="row"><span>Nouveautés par jour</span><div class="seg">${[5,10,15,20].map(x=>`<button data-pn="${x}" class="${PROG.nw===x?'on':''}">${x}</button>`).join('')}</div></div>
   <label class="row"><span>Date de l'examen<small>Les intervalles se resserrent pour tout revoir avant</small></span><input type="date" id="pgEx" value="${esc(PROG.exam)}"></label>
   ${Object.keys(SUSP).length?`<h2>Hors programme · ${Object.keys(SUSP).length}</h2><div class="chipsW">${Object.keys(SUSP).map(k=>`<button data-sus="${esc(k)}" title="Remettre au programme">${esc(keyLabel(k))} ↺</button>`).join('')}</div>`:''}</div>`;
  return{t:'Mon programme',secs:[{html}]}}
function progAct(e){let b=e.target.closest('[data-pg]');const sv=()=>{LS.set('prog',PROG);navRender()};
  if(b){const id=b.dataset.pg,i=PROG.sets.indexOf(id);if(i>=0)PROG.sets.splice(i,1);else{PROG.sets.push(id);const s=SYSID[keySys(id)];if(s.state!=='ready')loadSys(s).then(()=>NAV.on&&navRender()).catch(()=>{})}sv();return true}
  b=e.target.closest('[data-pn]');if(b){PROG.nw=+b.dataset.pn;sv();return true}
  b=e.target.closest('[data-sus]');if(b){delete SUSP[b.dataset.sus];LS.set('susp',SUSP);navRender();return true}return false}
// ---- page d'une série : ses structures, leur état, et les activités de la plus guidée à la plus exigeante
function pageSerie(def){const ks=()=>defKeys(def).filter((k,i,a)=>a.indexOf(k)===i);
  const mus=()=>def.bone||def.sys.id!=='muscles'?[]:[...new Set(def.parts.map(ficheOf).filter(Boolean))];
  const html=()=>{const K=ks(),b=barOf(K),nw=K.filter(k=>!seen(k)&&!SUSP[k]).length,du=K.filter(isDue).length,M=mus(),step=nw?'learn':du?'learn':b.pc<100?'type':'';const best=PQB[def.id];
    return`<div class="serie"><div class="sL">${def.k?`<img alt="" src="${TH.get(def.k)||''}" class="${TH.has(def.k)?'':'noth'}">`:''}<div class="big">${barHtml(b)}<div class="mut">${b.c[3]} acquis · ${b.c[2]} en cours · ${b.c[1]} fragiles · ${b.c[0]} à découvrir</div></div>
     <div class="acts2">${act('learn',nw?'Apprendre':du?'Réviser':'S\'entraîner',nw?`${nw} à découvrir : montré, puis redemandé jusqu'à être retenu`:du?du+' à revoir maintenant':'questions adaptées à ton niveau',step==='learn'?'on':'')}
      ${act('pin','Quiz','localiser ou identifier'+(best!==undefined?' · record '+best+' %':''))}${act('name','Reconnaître','choix multiple avec les voisins')}${act('type','Écrire le nom','lettre par lettre, sans modèle'+(PQB['ty|'+def.id]!==undefined?' · record '+PQB['ty|'+def.id]+' %':''),step==='type'?'on':'')}
      ${M.length?act('fact','Fiches muscles','origine, terminaison, innervation, action')+act('tab','Tableau à trous',M.length+' muscles, colonnes à cacher'):''}${act('examS','Examen','sans correction, note sur 20')}${act('see','Voir en 3D',def.bone?'avec ses reliefs':'planche avec les noms')}</div></div>
     <div class="sR">${rowsHtml(K)}</div></div>`};
  return{t:def.title,def,secs:[{html}],on:a=>{const K=ks(),o={title:def.title,keys:K};
    if(a==='learn')studyStart(K,{...o,nw:8});else if(a==='pin')pqStart(def);else if(a==='type')tyStart(def);else if(a==='name')studyStart(K,{...o,mode:'name',all:true});else if(a==='examS')studyStart(K,{...o,title:def.title+' · Examen',mode:'exam',n:20});
    else if(a==='fact'){const fk=mus().flatMap(m=>[1,2,3,4].map(i=>'fi|'+m[0]+'|'+i));studyStart(fk,{title:def.title+' · Fiches',keys:fk,mode:'fact',n:16})}
    else if(a==='tab')navPush(pageTable(def.title,mus()));
    else if(a==='see'){if(def.bone)viewPart(def.sys,def.bone,[def.bone],'lm');else{const cx=def.sys.id==='squelette'?def.ctx:def.ctx||def.parts;pushUndo();showSet(def.sys,cx,def.gh||[]);navClose();setCurv(def.title,boxPred(def.parts));const b=new THREE.Box3();def.parts.forEach(p=>b.union(pbox(p)));flyTo(b.getCenter(new THREE.Vector3()),b.getSize(new THREE.Vector3()).length()/2*1.1,new THREE.Vector3(0,0,1));legSet(true,{mute:false,only:def.sys.id==='squelette'?null:new Set(def.parts)})}}}}}
// ---- tableau des muscles : on cache une colonne, on la retrouve de tête, on vérifie d'un appui
const TBL={hide:new Set([3])};
function pageTable(t,ms){const rv=new Set();ms=[...new Set(ms)].sort((a,b)=>musFr(a).localeCompare(musFr(b),'fr'));const html=()=>`<div class="tblTop"><span class="mut">Colonnes à cacher :</span>${[[0,'Muscle'],...FLD.map(x=>[x[1],x[0]])].map(([i,l])=>`<button data-tc="${i}" class="${TBL.hide.has(i)?'on':''}">${l}</button>`).join('')}<span class="sp"></span><button class="on" data-act="tq">M'interroger</button></div>
   <div class="tblW"><table class="tbl"><thead><tr><th>Muscle</th>${FLD.map(x=>`<th>${x[0]}</th>`).join('')}</tr></thead><tbody>${ms.map((m,r)=>`<tr>${[0,...FLD.map(x=>x[1])].map(i=>{const k=r+'.'+i,h=TBL.hide.has(i)&&!rv.has(k);return`<td data-l="${i?FLD[i-1][0]:''}" ${TBL.hide.has(i)?`data-rv="${k}"`:''} class="${i?'':'nm'}${h?' hd':''}">${h?'<i>?</i>':`<span>${esc(i?m[i]:musFr(m))}</span>`}${!i?`<button class="eye" data-mu="${r}" title="Voir en 3D"><svg viewBox="0 0 24 24"><path d="M2.5 12S6 5 12 5s9.500 7 9.500 7-3.500 7-9.500 7-9.500-7-9.500-7Z"/><circle cx="12" cy="12" r="3"/></svg></button>`:''}</td>`}).join('')}</tr>`).join('')}</tbody></table></div>`;
  return{t:t+' · muscles',secs:[{html}],on:(a,e)=>{if(a==='tq'){const K=ms.flatMap(m=>[1,2,3,4].map(i=>'fi|'+m[0]+'|'+i));studyStart(K,{title:t+' · Fiches',keys:K,mode:'fact',n:16})}},
   tap:e=>{let b=e.target.closest('[data-tc]');if(b){const i=+b.dataset.tc;TBL.hide.has(i)?TBL.hide.delete(i):TBL.hide.add(i);rv.clear();navRender(true);return true}
    b=e.target.closest('[data-mu]');if(b){openMus(ms[+b.dataset.mu]);return true}b=e.target.closest('[data-rv]');if(b){const k=b.dataset.rv;rv.has(k)?rv.delete(k):rv.add(k);navRender(true);return true}return false}}}
async function openMus(m){try{await loadSys(SYSID.muscles)}catch{return}const p=musParts(m)[0];if(p)viewPart(SYSID.muscles,p,musParts(m).concat(nearBones(musParts(m))),'ctx')}
async function openKey(k){try{await needSys([k])}catch{return}const it=itemOf(k);if(!it)return;if(it.kind==='l'){viewPart(SYSID.squelette,it.bone,[it.bone],'lm');selectLm(it.idx,true);return}
  const sc=sceneOf(itemOf(pkey(it.p))||it);viewPart(it.p.sys,it.p,sc.ps||[it.p],'ctx')}
// ------------------------------------------------------------------ atlas : une galerie de vues prêtes ; un clic ouvre la vue
// os / a / m / v / n / o / l = squelette, articulations, muscles, vaisseaux, nerfs, viscères, lymphatique : '*', une expression sur le nom, ou une liste de groupes (GRP)
// G = les mêmes clés, en transparence ; r = côté droit seulement ; d = angle ; s = sphère qui filtre les systèmes ajoutés ensuite
const OSV={crane:/ethmoid bone$|^(Frontal|Occipital|Parietal|Temporal|Sphenoid|Zygomatic|Nasal|Lacrimal|Palatine|Inferior nasal concha) bone|^Maxilla|^Mandible|^Vomer|^Incus|^Malleus|^Stapes|^(Upper|Lower) /,cerv:/^(Atlas|Axis|Vertebra C)/,rach:/^(Atlas|Axis|Vertebra|Sacrum|Coccyx)/,
  cage:/rib$|sternum|^Xiphoid|^Vertebra T/,bas:/^(Hip bone|Sacrum|Coccyx)/,ep:/^(Scapula|Clavicle|Humerus)/,avb:/^(Radius|Ulna)/,main:/of hand$|metacarpal|^(Scaphoid|Lunate|Triquetrum|Pisiform|Trapezium|Trapezoid|Capitate|Hamate) bone/,
  pied:/of foot$|metatarsal|^(Talus|Calcaneus|Navicular bone|Cuboid bone)|cuneiform/,jb:/^(Tibia|Fibula)/};
const rx=(...a)=>new RegExp(a.map(r=>r.source).join('|'),'i');
const DVA=[-.45,.1,1],DVL=[-1,.08,.35],DVP=[-.4,.12,-1];
const AVM=[['Appareils',[
  ['Squelette',{os:'*'}],['Muscles',{m:'*',os:'*'}],['Cœur et vaisseaux',{v:'*',G:{os:'*'}}],['Système nerveux',{n:'*',G:{os:'*'}}],['Lymphatique',{l:'*',G:{os:'*'}}],
  ['Digestif',{o:/tongue|parotid|sublingual|submandibular|pharynx|oesophagus|stomach|duoden|jejun|ileum|colon|appendix|taenia|liver|gallbladder|bile|pancrea/i,G:{os:'*'}}],
  ['Respiratoire',{o:/lung|bronch|trachea|nasal cavity|nasopharynx|epiglottis|laryngopharynx/i,os:/cricoid|thyroid cartilage|arytenoid/i,G:{os:'*'}}],
  ['Urinaire',{o:/kidney|renal pelvis|ureter|bladder$|urethra|suprarenal/i,G:{os:rx(OSV.rach,OSV.bas,/rib$/)}}],
  ['Génital masculin',{o:/penis|testis|epididym|deferens|ejaculat|seminal|prostate|urethra|urinary bladder/i,G:{os:rx(OSV.bas,/Vertebra L[45]/)},d:DVA}],
  ['Endocrine',{o:/thyroid gland|parathyroid|hypophysis|pineal|suprarenal|^pancreas$|testis/i,G:{os:'*'}}]]],
 ['Tête et cou',[
  ['Crâne',{os:OSV.crane,d:[-.75,.1,1]}],['Dents',{os:/^(Upper|Lower) |^Mandible|^Maxilla/,d:[-.6,.05,1]}],
  ['Encéphale',{n:["Cortex : gyrus et sillons",'Cervelet','Tronc cérébral'],d:DVL}],
  ['Encéphale profond',{n:['Noyaux gris centraux et diencéphale','Ventricules, méninges et commissures','Tronc cérébral','Cervelet'],nx:/falx|tentorium|dura|central canal/i,G:{n:["Cortex : gyrus et sillons"]},d:DVL}],
  ['Œil et orbite',{n:/eyeball|cornea|iris|^lens|retina|sclera|vitreous|optic (nerve|chiasm|tract)|lacrimal/i,m:["Muscles de l'œil"],G:{os:OSV.crane},r:1,d:[-.8,.2,1]}],
  ['Muscles de la face',{m:['Muscles de la face','Muscles masticateurs'],mx:/platysma/i,os:OSV.crane,d:[-.75,.05,1]}],
  ['Muscles du cou',{m:['Muscles du cou','Muscles supra-hyoïdiens','Muscles infra-hyoïdiens'],os:rx(OSV.crane,OSV.cerv,/hyoid|clavicle|manubrium|thyroid cartilage|cricoid/),d:[-.8,-.1,1]}],
  ['Larynx',{a:['Larynx et os hyoïde'],m:/arytenoid|cricothyroid/i,os:/hyoid|thyroid cartilage|cricoid|arytenoid|corniculate/i,o:/^Trachea|epiglottis/i,d:[-.6,.1,1]}],
  ['Artères du cerveau',{v:["Artères de l'encéphale"],G:{n:["Cortex : gyrus et sillons",'Cervelet','Tronc cérébral']},d:[-.7,-.25,1]}],
  ['Nerfs crâniens',{n:['Nerfs crâniens','Tronc cérébral'],nx:/central canal/i,G:{os:OSV.crane},d:DVL,y:1.45}]]],
 ['Tronc',[
  ['Colonne vertébrale',{os:OSV.rach,a:['Disques intervertébraux cervicaux','Disques intervertébraux thoraciques','Disques intervertébraux lombaires'],d:DVL}],['Cage thoracique',{os:OSV.cage,d:DVA}],
  ['Cœur',{v:['Cœur'],d:[-.15,.1,1]}],['Poumons et bronches',{o:/bronch|trachea/i,G:{o:/lobe of (left|right) lung/i}}],
  ['Foie, estomac, pancréas',{o:/^liver$|gallbladder|bile duct|pancrea|^stomach$|duodenum/i,G:{os:rx(OSV.cage,/Vertebra L/)}}],
  ['Intestins',{o:/duoden|jejun|ileum|colon|appendix|taenia/i,G:{os:rx(OSV.bas,/Vertebra L/)}}],
  ['Muscles du thorax',{m:['Muscles du thorax'],os:rx(OSV.cage,OSV.ep),d:DVA}],["Paroi de l'abdomen",{m:["Muscles de l'abdomen"],os:rx(OSV.cage,OSV.bas,/Vertebra L/),d:DVA}],
  ['Muscles du dos',{m:['Muscles superficiels du dos'],os:rx(OSV.cage,OSV.rach,OSV.ep,OSV.bas,/Occipital/),d:DVP}],['Muscles profonds du dos',{m:['Muscles profonds du dos'],os:rx(OSV.rach,/rib$|Occipital/,OSV.bas),d:DVP}],
  ['Bassin',{os:rx(OSV.bas,/Vertebra L5/),a:['Bassin'],d:[-.3,.25,1]}],['Plancher pelvien',{m:['Plancher pelvien'],os:OSV.bas,d:[-.3,.9,.7]}],
  ['Moelle et nerfs du tronc',{n:['Moelle spinale','Nerfs du tronc'],G:{os:rx(OSV.rach,/rib$/)},d:DVP}]]],
 ['Membre supérieur',[
  ['Épaule',{os:OSV.ep,a:['Épaule et ceinture scapulaire'],r:1,d:DVA,s:['Humerus.r',1,.12],f:.13}],['Coiffe des rotateurs',{m:/supraspinatus|infraspinatus|teres minor|subscapularis/i,os:OSV.ep,r:1,d:[-.7,.2,-1]}],
  ['Muscles du bras',{m:['Muscles du bras'],os:rx(OSV.ep,OSV.avb),r:1,d:DVA}],['Coude',{os:rx(/^Humerus/,OSV.avb),a:['Coude et avant-bras'],ax:/membrane|carp/i,r:1,d:DVA,s:['Humerus.r',0,.10],f:.09}],
  ['Avant-bras, face antérieure',{m:['Avant-bras · loge antérieure'],os:rx(/^Humerus/,OSV.avb,OSV.main),r:1,d:[-.1,.05,1]}],['Avant-bras, face postérieure',{m:['Avant-bras · loges postérieure et latérale'],os:rx(/^Humerus/,OSV.avb,OSV.main),r:1,d:[-.6,.05,-1]}],
  ['Poignet',{os:rx(OSV.avb,OSV.main),a:['Poignet et carpe'],r:1,d:[-.1,.1,1],s:['Radius.r',0,.09],f:.06}],['Os de la main',{os:OSV.main,a:['Main et doigts'],r:1,d:[-.1,.05,1]}],
  ['Muscles de la main',{m:['Muscles de la main'],os:rx(OSV.main,OSV.avb),r:1,d:[-.1,.05,1],s:['Radius.r',0,.15,-.06],f:.1}],
  ['Artères et veines du bras',{v:['Épaule et aisselle','Bras et coude','Avant-bras','Main'],G:{os:rx(OSV.ep,OSV.avb,OSV.main)},r:1,d:DVA}],
  ['Plexus brachial et nerfs',{n:['Plexus brachial',"Nerfs du bras et de l'avant-bras",'Nerfs de la main'],G:{os:rx(OSV.ep,OSV.avb,OSV.main,OSV.cerv)},r:1,d:DVA}]]],
 ['Membre inférieur',[
  ['Hanche',{os:/^(Hip bone|Femur)/,a:['Hanche'],r:1,d:DVA,s:['Femur.r',1,.13],f:.13}],['Fessiers',{m:['Fessiers et pelvi-trochantériens'],os:rx(OSV.bas,/^Femur/),r:1,d:[-.8,.1,-1]}],
  ['Cuisse, face antérieure',{m:['Cuisse · loge antérieure','Cuisse · loge médiale (adducteurs)','Muscles de la hanche (iliopsoas)'],mx:/fascia|septum/i,os:rx(/^(Hip bone|Femur|Patella|Sacrum|Vertebra L)/,OSV.jb),r:1,d:DVA}],
  ['Cuisse, face postérieure',{m:['Cuisse · loge postérieure (ischio-jambiers)','Cuisse · loge médiale (adducteurs)'],os:rx(/^(Hip bone|Femur|Patella)/,OSV.jb),r:1,d:DVP}],
  ['Genou',{os:rx(/^(Femur|Patella)/,OSV.jb),a:['Genou'],r:1,d:DVA,s:['Femur.r',0,.11],f:.085}],
  ['Jambe, faces antérieure et latérale',{m:['Jambe · loges antérieure et latérale'],os:rx(OSV.jb,OSV.pied,/^Patella/),r:1,d:[-1,.1,.8]}],['Jambe, face postérieure',{m:['Jambe · loge postérieure'],mx:/fascia|septum/i,os:rx(OSV.jb,OSV.pied,/^Femur/),r:1,d:DVP}],
  ['Cheville',{os:rx(OSV.jb,OSV.pied),a:['Cheville','Pied et orteils'],r:1,d:[-1,.15,.7],s:['Tibia.r',0,.12,-.02],f:.08}],['Os du pied',{os:OSV.pied,r:1,d:[-1,.9,.6]}],
  ['Plante du pied',{m:['Muscles du pied'],mx:/aponeurosis/i,os:OSV.pied,r:1,d:[-.2,-1,.15]}],
  ['Artères et veines de la jambe',{v:['Hanche et cuisse','Genou et jambe','Pied'],G:{os:rx(/^(Hip bone|Femur|Patella)/,OSV.jb,OSV.pied)},r:1,d:DVA}],
  ['Nerfs du membre inférieur',{n:['Plexus lombaire et sacral, cuisse','Nerfs de la jambe','Nerfs du pied'],G:{os:rx(OSV.bas,/^(Femur|Patella)/,OSV.jb,OSV.pied)},r:1,d:DVP}]]]];
// modèle féminin (Human Reference Atlas) : squelette incomplet, organes très détaillés
const OSF=/^(Femur|Patella|Tibia|Fibula)/,AVF=[['Appareils',[
  ['Squelette',{os:'*'}],['Génital féminin',{fe:'*',G:{os:/bone tissue|sacrum|coccyx/}}],['Seins',{se:'*'}],['Placenta',{gr:'*'}],
  ['Cœur et vaisseaux',{v:'*',G:{os:'*'}}],['Système nerveux',{n:'*',G:{os:'*'}}],
  ['Respiratoire',{o:/bronch|trachea|lung|hilus/i,d:DVA}],['Urinaire',{o:/kidney|renal|calyx|ureter|bladder|trigone|urethr/i,G:{os:/bone tissue|sacrum|coccyx|lumbar/}}]]],
 ['Organes',[
  ['Cœur',{v:/atrium|ventricle|coronary|papillary|valve|cardiac|heart|interventricular|circumflex/i,d:DVA}],['Encéphale',{n:/gyrus|lobe|cerebell|pons|medulla|midbrain|operculum|pole|cune|cortex|insula/i,d:DVL}],['Œil',{n:/eyeball|cornea|iris|lens|retina|sclera|vitreous|humor|conjunctiv|ciliary|choroid|optic|macula|fovea/i,m:/rectus$|oblique$/i,mx:/femoris/i,r:1,d:[-.8,.2,1]}],
  ['Larynx',{o:/cartilage|epiglott/i,ox:/bronch|trachea/i,d:DVA}],['Foie et pancréas',{o:/liver|pancrea|gallbladder|bile|hepatic|cystic/i}],['Intestins',{o:/duoden|jejun|ileum|colon|cecum|caecum|appendix|rectum|ileocecal/i}],['Rate',{l:/spleen/i}]]],
 ['Rachis et genou',[['Colonne vertébrale',{os:/vertebra|sacrum|coccyx/i,d:DVL}],['Bassin',{os:/bone tissue|sacrum|coccyx|lumbar vertebra 5/i,d:[-.3,.25,1]}],['Genou',{os:OSF,a:'*',m:/quadriceps/i,r:1,d:DVA,s:['Femur.r',0,.11],f:.085}]]]];
const AVK={fe:'feminin',se:'seins',gr:'grossesse',os:'squelette',a:'articulations',m:'muscles',v:'vaisseaux',n:'nerfs',o:'visceres',l:'lymphatique'};
const AV=SEX==='m'?AVM:AVF,AVL=AV.flatMap(g=>g[1]),AVD='data/vth'+(SEX==='m'?'':'f')+'/';let avTok=0;
const avSys=v=>[...new Set(Object.keys(AVK).filter(k=>v[k]).concat(Object.keys(v.G||{})).map(k=>AVK[k]))];
function avPick(o,v,out){for(const k in AVK){const q=o[k];if(!q)continue;const no=o[k+'x'];for(const p of SYSID[AVK[k]].parts){if(defHidden(p)||p.decor||v.r&&p.side==='l')continue;const b=p.base;if(no&&no.test(b))continue;if(q==='*'||(q.test?q.test(b):q.includes(grpOf(p))))out.push(p)}}return out}
async function openView(i,quick){const V=AVL[i];if(!V||Q.on||PQ.on)return;const v=V[1],tok=++avTok;navClose();AVI=i;const ids=avSys(v),miss=ids.filter(id=>SYSID[id].state!=='ready');
  if(miss.length)toast('Chargement…');try{await Promise.all(ids.map(id=>loadSys(SYSID[id])))}catch{return}if(tok!==avTok)return;if(miss.length)$('#toast').style.display='none';
  pushUndo();const ps=avPick(v,v,[]),set=new Set(ps),gh=avPick(v.G||{},v,[]).filter(p=>!set.has(p)),main=SYSID[AVK[Object.keys(AVK).find(k=>v[k])]];showSet(main,ps,gh);
  let z=null,c=null;if(v.s){c=sphC(v.s);z=p=>{pbox(p);return!(p.sys.id==='muscles'&&EXM.test(p.name))&&nearPt(p,c,v.s[2]*.62)}}AVI=i;setCurv(V[0],z||boxPred(ps,.03));
  const d=new THREE.Vector3(...(v.d||[0,.04,1])).normalize();{const b=v.y||v.f?visibleBox():null;if(v.y)b.min.y=Math.max(b.min.y,v.y);if(v.f)b.intersect(new THREE.Box3().setFromCenterAndSize(c,new THREE.Vector3(2.4,2.4,2.4).multiplyScalar(v.f)));fitAll(d,quick?1:750,b)}if(innerWidth<=820)leftOpen(false)}
const sphC=s=>{const b=parts.find(p=>p.name===s[0]);pbox(b);return new THREE.Vector3((b.box.min.x+b.box.max.x)/2,(s[1]?b.box.max.y-.02:b.box.min.y)+(s[3]||0),(b.box.min.z+b.box.max.z)/2+(s[4]||0))};
const viewStep=k=>{if(AVI>=0)openView((AVI+k+AVL.length)%AVL.length)};
// page de l'atlas : les vues, puis celles que l'on a enregistrées
function pageAtlas(){let n=0;const html=()=>{n=0;const q=norm(NAV.q||'');let h=q?'':`<nav class="jump">${AV.map((g,i)=>`<button data-jp="${i}">${g[0]}</button>`).join('')}<button data-jp="mv">Mes vues</button></nav>`;
    AV.forEach((g,i)=>{const c=g[1].map(V=>[V,n++]).filter(([V])=>!q||norm(V[0]+' '+g[0]).includes(q));if(c.length)h+=`<h2 id="jp${i}">${g[0]}</h2><div class="vg">${c.map(([V,k])=>`<button data-av="${k}"><img alt="" loading="lazy" decoding="async" src="${AVD}${k}.webp?v=1"><span>${V[0]}</span></button>`).join('')}</div>`});
    if(!q)h+=`<h2 id="jpmv">Mes vues</h2><div class="mvs">${MYV.map((v,i)=>`<span><button data-mv="${i}">${esc(v.n)}</button><button data-mvd="${i}" title="Supprimer">×</button></span>`).join('')}<form id="mvF"><input id="mvName" placeholder="Nommer la vue affichée" maxlength="40"><button>Enregistrer</button></form></div>`;
    return h||'<div class="note">Aucune vue ne correspond.</div>'};
  return{t:'Atlas',srch:true,secs:[{html,always:true}],tap:e=>{const b=e.target.closest('button');if(!b)return false;const D=b.dataset;if(D.av!==undefined)openView(+D.av);else if(D.jp!==undefined)$('#jp'+D.jp).scrollIntoView({behavior:'smooth',block:'start'});else if(D.mv!==undefined){navClose();loadView(MYV[+D.mv])}else if(D.mvd!==undefined){MYV.splice(+D.mvd,1);LS.set('myviews',MYV);navRender(true)}else if(b.closest('#mvF')){e.preventDefault();saveView();navRender(true)}return true}}}
// retour au départ : le squelette entier, de face, sans rien d'ouvert
function goHome(){if(TY.on)tyQuit();if(PQ.on)pqQuit();if(Q.on)quizQuit&&quizQuit();navClose();avTok++;AVI=-1;document.body.classList.remove('tools');toggleHelp(false);$('#settings').classList.remove('on');if(LEG.on)legSet(false);if(clip.on)setClip(false);if(DIS)setDis(false,true);if(MULTI)$('#multiBtn').click();
  exOff();closeLm();if(INS.owner)closeIns(true);select(null);setCurv();SYS.forEach(s=>{if(!s.internal)s.on=s.id==='squelette'});for(const p of parts){p.ghost=p.cg=false;p.flash=0;p.hidden=defHidden(p)}undoStack.length=redoStack.length=0;$('#search').value='';$('#results').classList.remove('on');applyAll();SYS.forEach(sysRow);buildTree();fitAll(new THREE.Vector3(0,0,1),700)}
// ---- onglet Quiz : catégories repliables, étoiles et trophées, un quiz par ligne
const QREG={tc:'de la tête et du cou',tr:'du tronc',ms:'du membre supérieur',mi:'du membre inférieur'},QSYS={squelette:'Os',articulations:'Articulations',muscles:'Muscles',vaisseaux:'Vaisseaux',nerfs:'Nerfs',visceres:'Viscères'},QC=new Map(),QFOLD=LS.get('qfold',{});
let QZ=null;// data/quiz.json : vues calculées à l'avance (outils/gq.mjs)
function catJson(id){if(QC.has(id))return QC.get(id);const [sid,r]=id.split('|'),s=SYSID[sid],rl=(NREG.find(x=>x[0]===r)||[])[1]||'',ct=new Map(),out=(QZ[id]||[]).map((e,i)=>{let u=id+'|'+(e.b||e.t)+'|'+e.v+(e.x?'x':'');const c=(ct.get(u)||0)+1;ct.set(u,c);if(c>1)u+=c;
    const lb=e.x?sid==='muscles'?'plan profond':'en transparence':'vue '+e.v,kl=x=>(x.b||x.t)+'|'+(x.x?'x':x.v),sm=QZ[id].filter(x=>kl(x)===kl(e));return{id:u,no:i+1,name:e.t+' · '+lb+(sm.length>1?' '+(sm.indexOf(e)+1):''),title:rl+' · '+e.t,sys:s,e,img:'data/qth/'+e.f+'.webp?v=2',n:(e.p||e.l).length,dir:new THREE.Vector3(...e.d),fit:{c:new THREE.Vector3(...e.c),w:e.w,h:e.h},
     mk(){if(this.ok)return this;this.ok=true;if(e.b){this.bone=kparts('squelette|'+e.b)[0];this.lm=e.l;return this}
      this.parts=[];this.at=[];e.p.forEach((b,j)=>{const q=kparts(sid+'|'+b)[0];if(q){this.parts.push(q);this.at.push(new THREE.Vector3(e.a[j*3],e.a[j*3+1],e.a[j*3+2]))}});
      if(sid==='squelette'){const a=regParts(s,r);this.ctx=e.x?this.parts:a;this.gh=e.x?a.filter(q=>!this.parts.includes(q)):[]}
      else{const g=quizSets(s,r).sets.filter(q=>q.g===e.t).flatMap(q=>q.c),cx=ctxOf(s,g);this.ctx=e.x?this.parts:[...new Set(g.concat(cx.solid,this.parts))];this.gh=e.x?[...new Set(cx.solid.concat(cx.gh))].filter(q=>!this.parts.includes(q)):cx.gh}return this}}});
  out.forEach((d,i)=>{d.next=i<out.length-1?()=>out[i+1]:null});QC.set(id,out);return out}
async function qdPlay(d){if(d.sys.state!=='ready'){toast('Chargement…');try{await loadSys(d.sys)}catch{return}$('#toast').style.display='none'}if(NAV.qm==='write'&&!PQ.on)tyStart(d.mk());else pqStart(d.mk())}
function catDefs(id){if(QZ&&SEX==='m')return catJson(id);const [sid,r]=id.split('|'),s=SYSID[sid];if(!s||s.state!=='ready')return null;const key=id+JSON.stringify(OPT);if(QC.has(key))return QC.get(key);const bone=sid==='squelette',out=[],rl=(NREG.find(x=>x[0]===r)||[])[1]||'';
  for(const q of quizSets(s,r).sets)out.push({id:q.id,k:'q'+q.id,name:q.t,title:rl+' · '+q.t,sys:s,parts:q.c,n:q.c.length,mk(){if(!this.ctx){if(bone)this.ctx=regParts(s,r);else{const cx=q.cx||(q.cx=ctxOf(s,q.c));this.ctx=q.c.concat(cx.solid);this.gh=cx.gh;this.tc=cx.solid}}return this}});
  if(bone)for(const p of uniq(regParts(s,r)).map(p=>(pbox(p),p)).sort((a,b)=>b.center.y-a.center.y))if((CAT.landmarks[p.name]||[]).length>=4)chunks(CAT.landmarks[p.name].map((L,i)=>i),12).forEach((c,i,a)=>out.push({id:'lm|'+p.base+'|'+i,k:'p'+p.id,name:title(p)+lmPart(i,a.length),title:title(p)+' · reliefs'+lmPart(i,a.length),sys:s,bone:p,lm:c,n:c.length,mk(){return this}}));
  out.forEach((d,i)=>{d.no=i+1;d.next=i<out.length-1?()=>out[i+1].mk():null});QC.set(key,out);return out}
const qid=d=>NAV.qm==='write'?'ty|'+d.id:d.id;
const gauge=d=>{const pc=PQB[qid(d)];return`<span class="qg" title="${pc===undefined?'Pas encore joué':'Meilleur score : '+pc+' %'}">${PQTR[qid(d)]?`<em>${PQI.cup}</em>`:''}<i class="${pc>=84?'hi':pc>=60?'mi':'lo'}"><u style="width:${pc||0}%"></u></i></span>`};
const defHit=(d,q)=>{if(norm(d.name).includes(q))return true;if(d.e){const e=d.e,L=e.b&&(CAT.landmarks[e.b+'.r']||CAT.landmarks[e.b]||[]);return e.b?e.l.some(i=>L[i]&&norm(L[i].fr||'').includes(q)):e.p.some(b=>norm(keyLabel(d.sys.id+'|'+b)).includes(q))}return d.parts?d.parts.some(p=>norm(title(p)).includes(q)):d.lm.some(i=>norm((CAT.landmarks[d.bone.name][i].fr||'')).includes(q))};
function quizListHtml(){const q=norm(NAV.q||'');let h=q?'':`<div class="qm">${[['pin','Sur le modèle','Localise un point ou nomme-le'],['write','Au clavier','Écris le nom, de plus en plus de mémoire']].map(([k,a,b])=>`<button data-qm="${k}" class="${NAV.qm===k?'on':''}"><b>${a}</b><small>${b}</small></button>`).join('')}</div>`,f=0;for(const sid in QSYS)for(const [r] of NREG){const s=SYSID[sid];if(!s)continue;const id=sid+'|'+r,ds=catDefs(id);if(ds&&!ds.length)continue;const l=ds&&q?ds.filter(d=>defHit(d,q)):ds;if(q&&!(l&&l.length))continue;
    const fold=q?false:QFOLD[id]!==undefined?!!QFOLD[id]:f>0;f++;const st=ds?ds.reduce((a,d)=>a+starsOf(PQB[qid(d)]||0),0):0,tr=ds?ds.filter(d=>PQTR[qid(d)]).length:0;
    h+=`<section class="qcat${fold?' fold':''}"><button class="qch" data-qf="${id}"><b>${QSYS[sid]} ${QREG[r]}</b><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>`;
    if(!fold){h+=ds?`<div class="qct"><span class="st">${PQI.star}<b>${st}</b> / ${ds.length*3}</span>${NAV.qm==='write'?'':`<span class="tr">${PQI.cup}<b>${tr}</b> / ${ds.length}</span>`}</div><div class="ql${NAV.qg?' grid':''}">${l.map(d=>`<button class="qrow" data-qd="${id}#${d.no}"><img alt="" ${d.img?`loading="lazy" src="${d.img}"`:'src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" class="dy"'}><span>${esc(d.name)}</span>${gauge(d)}</button>`).join('')}</div>`:`<div class="qct">Chargement…</div>`;if(!ds)bgLoad(s)}
    h+='</section>'}return h||'<div class="note">Aucun quiz ne correspond.</div>'}
let qIO=null;function quizThumbs(){if(qIO)qIO.disconnect();qIO=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){qIO.unobserve(e.target);const d=qdOf(e.target.parentNode.dataset.qd);if(d&&d.mk())thumb(d.k,d.bone?[d.bone]:d.parts,e.target,d.bone||d.sys.id==='squelette'?null:d.tc,d.gh)}},{root:$('#navBody'),rootMargin:'250px'});$$('#navBody .qrow img.dy').forEach(i=>qIO.observe(i))}
function qdOf(x){const i=x.lastIndexOf('#'),ds=catDefs(x.slice(0,i));return ds&&ds[+x.slice(i+1)-1]||null}
function pageQuiz(){return{t:'Quiz',srch:true,secs:[{html:quizListHtml,always:true}],after:quizThumbs,tap:e=>{const m=e.target.closest('[data-qm]');if(m){NAV.qm=m.dataset.qm;LS.set('qm',NAV.qm);navRender(true);return true}const f=e.target.closest('[data-qf]');if(f){const id=f.dataset.qf;QFOLD[id]=f.parentNode.classList.contains('fold')?0:1;LS.set('qfold',QFOLD);navRender(true);return true}
    const b=e.target.closest('[data-qd]');if(b){const d=qdOf(b.dataset.qd);if(d)qdPlay(d);return true}return false}}}
function navCard(c,i){const mb=c.keys&&c.keys.length?barOf(c.keys):null,sc=mb&&mb.n&&mb.c[0]<mb.n?`<em class="sc ${mb.pc>=80?'ok':'nw'}">${mb.pc} %</em>`:'';
  return`<button class="ncard${c.quiz?' qz':''}" data-i="${i}">${sc}<img alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-th="${i}"><span>${esc(c.t)}${c.sub?`<small>${esc(c.sub)}</small>`:''}</span>${mb&&mb.c[0]<mb.n?barHtml(mb):''}</button>`}
const passF=c=>{if(!c.quiz||NAV.mode!=='rev'||NAV.f==='all'||!c.keys)return true;const b=barOf(c.keys);return NAV.f==='todo'?b.c[0]===b.n:NAV.f==='redo'?c.keys.some(isDue):b.pc>=80};
const SEG=(attr,cur,opts)=>`<div class="seg">${opts.map(([k,l])=>`<button data-${attr}="${k}" class="${cur===k?'on':''}">${l}</button>`).join('')}</div>`;
const quizFilt=()=>`<div class="qfl">${SEG('nf',NAV.f,[['all','Toutes'],['todo','À découvrir'],['redo','À revoir'],['ok','Maîtrisées']])}</div>`;
function tabsUI(){const m=NAV.on?NAV.mode:'model';$$('#navTabs button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));$$('#mnav button').forEach(b=>b.classList.toggle('on',NAV.on&&(b.dataset.n===m||m==='rev'&&b.dataset.n==='quiz')))}
function navRender(keep){if(keep&&NAV.stack.length)NAV.stack[NAV.stack.length-1].sc=$('#navBody').scrollTop;const pg=NAV.stack[NAV.stack.length-1],el=$('#nav');if(!pg){el.classList.remove('on');NAV.on=false;document.body.classList.remove('innav');tabsUI();return}
  NAV.cards=[];const q=norm(NAV.q);let h=pg.filt&&NAV.mode==='rev'?quizFilt():'';
  for(const sec of pg.secs){if(sec.html){if(!q||sec.always)h+=sec.html();continue}const cs=sec.cards.filter(c=>(!q||norm(c.t+' '+(c.la||'')+' '+(c.sub||'')).includes(q))&&passF(c));if(!cs.length)continue;h+=`<h2>${esc(sec.t)}${sec.n?`<small>${sec.n}</small>`:''}</h2><div class="ngrid ${NAV.grid?'':'list'}">${cs.map(c=>navCard(c,NAV.cards.push(c)-1)).join('')}</div>`}
  $('#nav').classList.toggle('nocard',!NAV.cards.length&&!q&&!pg.srch);$('#nav').dataset.mode=NAV.stack.length===1?NAV.mode:'';$('#navTitle').textContent=pg.t;$('#navBody').innerHTML=h+(NAV.cards.length||h?'':'<div class="note">Aucun résultat'+(NAV.f!=='all'&&NAV.mode==='rev'?' pour ce filtre':'')+'.</div>');$('#navBody').scrollTop=pg.sc||0;
  tabsUI();$('#navGrid').innerHTML=(pg.srch?NAV.qg:NAV.grid)?'<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>':'<svg viewBox="0 0 24 24"><path d="M5 5h5.500v5.500H5zM13.500 5H19v5.500h-5.500zM5 13.500h5.500V19H5zM13.500 13.500H19V19h-5.500z"/></svg>';if(pg.after)pg.after();
  NAV.cards.forEach((c,i)=>{const im=$(`#navBody [data-th="${i}"]`);if(TH.has(c.k))im.src=TH.get(c.k);else if(c.ps&&c.ps.length)thumb(c.k,c.ps,im,c.ctx,c.gh);else if(c.sys){im.classList.add('ld');bgLoad(c.sys)}else im.classList.add('noth')})}
let bgChain=Promise.resolve();const bgSeen=new Set();
function bgLoad(s){if(bgSeen.has(s))return;bgSeen.add(s);bgChain=bgChain.then(()=>loadSys(s)).then(()=>{if(NAV.on){if(NAV.stack[0])NAV.stack[0]=pageHome();if(NAV.stack.length===1)navRender()}}).catch(()=>{})}
function navOpen(mode){if(Q.on||PQ.on)return;document.body.classList.add('innav');if(mode)NAV.mode=mode;NAV.on=true;NAV.q='';$('#navSearch').value='';$('#nav').classList.add('on');NAV.stack=[];navPush(pageHome())}
function navPush(pg){const cur=NAV.stack[NAV.stack.length-1];if(cur)cur.sc=$('#navBody').scrollTop;NAV.stack.push(pg);navRender()}
function navBack(){NAV.stack.pop();if(NAV.stack.length===1)NAV.stack[0]={...pageHome(),sc:NAV.stack[0].sc};NAV.q='';$('#navSearch').value='';navRender()}
function navClose(){NAV.stack=[];navRender()}
// une structure appartient à une zone si sa surface (et non sa boîte) passe près du centre
function nearPt(p,c,r){pbox(p);if(p.box.distanceToPoint(c)>r)return false;for(const m of p.meshes){const P=m.geometry.attributes.position,st=Math.max(1,P.count/1500|0);for(let i=0;i<P.count;i+=st)if(_v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld).distanceToSquared(c)<r*r)return true}return false}
function pageHome(){if(NAV.mode==='quiz')return pageQuiz();if(NAV.mode==='atlas')return pageAtlas();const qz=NAV.mode==='rev';
  const bySys=NSYS.filter(x=>SYSID[x[0]]).map(([id,lab])=>{const s=SYSID[id],rd=s.state==='ready';return{t:lab,cards:NREG.map(([r,rl])=>{const ps=rd?regParts(s,r):null,ks=rd?setKeys(id+'|'+r):null;let sub='';
      if(rd&&ps.length){const n=quizSets(s,r).sets.length;sub=qz?n+' série'+(n>1?'s':'')+' · '+ks.length+' structures':ks.length+' structures'}
      return{t:rl,sub,k:id+'|'+r,ps,keys:ks,ctx:id!=='squelette'&&rd?regParts(SYSID.squelette,r):null,sys:s,go:async()=>{toast('Chargement…');try{await loadSys(s)}catch{return}$('#toast').style.display='none';navPush(pageRegion(s,r,rl))}}}).filter(c=>!c.ps||c.ps.length)}});
  if(qz)return{t:'Révision',secs:[{html:quizHomeHtml}].concat(NAV.last?[{html:()=>`<button class="qhLast" data-act="last">Reprendre « ${esc(NAV.last.title)} »</button>`}]:[],bySys),on:a=>{
    if(a==='daily')dailyStart();else if(a==='more')dailyStart(10);else if(a==='prog'){navPush(pageProg());Promise.all(PROG.sets.map(i=>loadSys(SYSID[keySys(i)]))).then(()=>NAV.on&&navRender(true)).catch(()=>{})}
    else if(a==='weak'){const w=weakKeys().slice(0,20);needSys(w).then(()=>sesStart({title:'Points faibles',keys:shuffle(w.filter(itemOf)),fresh:[],mode:'mix'})).catch(()=>{})}
    else if(a==='exam'){toast('Préparation de l\'examen…');needSys(PROG.sets).then(()=>{let ks=PROG.sets.flatMap(setKeys).filter(k=>!SUSP[k]);const kn=ks.filter(seen);if(kn.length>=20)ks=kn;studyStart(ks,{title:'Examen blanc',keys:ks,mode:'exam',n:20})}).catch(()=>{})}
    else if(a==='last')navPush(pageSerie(NAV.last))}};
}
function uniq(ps){const m=new Map();for(const p of ps){if(p.side==='l')continue;if(!m.has(p.base))m.set(p.base,p)}return[...m.values()].sort((a,b)=>title(a).localeCompare(title(b),'fr'))}
const chunks=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));if(o.length>1&&o[o.length-1].length<4)o[o.length-2].push(...o.pop());return o};
const regPred=r=>p=>regOf(p)===r&&!((r==='ms'||r==='mi')&&p.side==='l');
function quizCard(s,r,rl,q){const bone=s.id==='squelette',cx=ctxOf(s,q.c),names=q.c.slice(0,3).map(title).join(', ')+(q.c.length>3?'…':'');
  return{t:q.t,sub:q.c.length+' structures : '+names,k:'q'+q.id,ps:q.c,ctx:bone?null:cx.solid,gh:cx.gh,quiz:{id:q.id},keys:q.c.map(pkey),go:()=>navPush(pageSerie({id:q.id,k:'q'+q.id,title:rl+' · '+q.t,sys:s,ctx:bone?regParts(s,r):q.c.concat(cx.solid),gh:cx.gh,parts:q.c}))}}
function pageRegion(s,r,rl){const ps=regParts(s,r),us=uniq(ps),bone=s.id==='squelette',secs=[],rb=bone?[]:regParts(SYSID.squelette,r);
  if(NAV.mode==='atlas'){secs.push({t:'Vues',cards:[{t:'Survol',sub:ps.length+' structures',k:s.id+'|'+r,ps,ctx:rb,go:()=>viewSet(s,ps.concat(rb),rl,regPred(r))}]});
    for(const [g,c] of groupsOf(s,r,us)){const cx=bone?null:nearBones(c),cards=c.length>1?[{t:'Vue du groupe',sub:c.length+' structures',k:'g'+s.id+r+g,ps:c,ctx:cx,go:()=>viewSet(s,c.concat(cx||[]),g,boxPred(c))}]:[];
      secs.push({t:g,n:c.length,cards:cards.concat(c.sort((a,b)=>title(a).localeCompare(title(b),'fr')).map(p=>({t:title(p),la:p.la,keys:[pkey(p)],k:(bone?'p':'x')+p.id,ps:[p],...(bone?{}:(cx=>({ctx:cx.solid,gh:cx.gh}))(ctxOf(s,[p]))),go:()=>bone?navPush(pageBone(s,p,ps)):viewPart(s,p,c.concat(cx||[]),'ctx')})))})}}
  else{const Q2=quizSets(s,r),gm=new Map();for(const q of Q2.sets){if(!gm.has(q.g))gm.set(q.g,[]);gm.get(q.g).push(q)}
    const allC=bone?null:nearBones(Q2.pool);
    const fm=s.id==='muscles'?[...new Set(us.map(ficheOf).filter(Boolean))]:[];secs.push({t:rl,n:Q2.sets.length+' séries',cards:[{t:'Défi · 15 au hasard',sub:'tirées de toute la région ('+Q2.pool.length+')',k:s.id+'|'+r,ps,ctx:rb,go:()=>{const c=shuffle(Q2.pool.slice()).slice(0,15),cx=ctxOf(s,c);navPush(pageSerie({k:s.id+'|'+r,id:'defi|'+s.id+'|'+r,title:rl+' · Défi',sys:s,ctx:bone?ps:c.concat(cx.solid),gh:cx.gh,parts:c}))}}]
      .concat(Q2.pool.length<=40?[{t:'Toute la région',sub:Q2.pool.length+' structures',k:s.id+'|'+r,ps,ctx:rb,keys:Q2.pool.map(pkey),go:()=>navPush(pageSerie({k:s.id+'|'+r,id:'all|'+s.id+'|'+r,title:rl+' · Toute la région',sys:s,ctx:bone?ps:Q2.pool.concat(allC),gh:[],parts:Q2.pool}))}]:[])
      .concat(fm.length?[{t:'Tableau des muscles',sub:fm.length+' fiches à trous',k:s.id+'|'+r,ps,ctx:rb,go:()=>navPush(pageTable(rl,fm))}]:[]).concat(Q2.sets.map(q=>quizCard(s,r,rl,q)))});
    if(bone){const lb=us.filter(p=>(CAT.landmarks[p.name]||[]).length>=4);if(lb.length)secs.push({t:'Repères osseux',cards:lb.flatMap(p=>chunks(CAT.landmarks[p.name].map((L,i)=>i),12).map((c,i,a)=>({t:title(p)+lmPart(i,a.length),sub:lmSub(p,c),k:'p'+p.id,ps:[p],quiz:{id:'lm|'+p.base+'|'+i},keys:c.map(j=>lmKey(p,j)),go:()=>navPush(pageSerie({id:'lm|'+p.base+'|'+i,k:'p'+p.id,title:title(p)+' · reliefs'+lmPart(i,a.length),sys:s,bone:p,lm:c}))})))})}}
  return{t:(SHORT[s.id]||s.label)+' › '+rl,filt:true,secs}}
function pageBone(s,p,ctx){const lm=CAT.landmarks[p.name]||[],v=[{t:'Survol',sub:'dans sa région',k:'c'+p.id,ps:ctx,go:()=>viewPart(s,p,ctx,'ctx')},{t:'Os isolé',k:'p'+p.id,ps:[p],go:()=>viewPart(s,p,ctx,'iso')}];
  if(lm.length)v.push({t:'Reliefs osseux',sub:lm.length+' reliefs nommés',k:'p'+p.id,ps:[p],go:()=>viewPart(s,p,ctx,'lm')});
  const secs=[{t:title(p),cards:v}];if(lm.length>=4)secs.push({t:'Quiz',cards:chunks(lm.map((L,i)=>i),12).map((c,i,a)=>({t:'Reliefs'+lmPart(i,a.length),sub:lmSub(p,c),k:'p'+p.id,ps:[p],quiz:{id:'lm|'+p.base+'|'+i},keys:c.map(j=>lmKey(p,j)),go:()=>navPush(pageSerie({id:'lm|'+p.base+'|'+i,k:'p'+p.id,title:title(p)+' · reliefs'+lmPart(i,a.length),sys:s,bone:p,lm:c}))}))});
  return{t:title(p),secs}}
const lmPart=(i,n)=>n<2?'':n===2?[' · moitié supérieure',' · moitié inférieure'][i]:n===3?[' · tiers supérieur',' · tiers moyen',' · tiers inférieur'][i]:' · partie '+(i+1)+'/'+n;
const lmSub=(p,c)=>{const L=CAT.landmarks[p.name];return c.length+' reliefs : '+c.slice(0,3).map(i=>L[i].fr||L[i].en).join(', ')+'…'};
function shuffleSeed(a,seed){let h=hash(seed);const r=()=>{h=Math.imul(h^(h>>>15),2246822507)+1|0;return((h>>>0)%1e6)/1e6};a=a.slice();for(let i=a.length-1;i>0;i--){const j=r()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
function showSet(s,ps,gh=[]){exOff();closeLm();if(INS.owner)closeIns(true);if(clip.on)setClip(false);select(null);const set=new Set(ps),gs=new Set(gh);const on=new Set(ps.concat(gh).map(p=>p.sys));on.add(s);SYS.forEach(x=>{if(!x.internal)x.on=on.has(x)});
  for(const p of parts){p.ghost=p.cg=gs.has(p)&&!set.has(p);p.flash=0;p.hidden=!set.has(p)&&!p.ghost}applyAll();SYS.forEach(sysRow);buildTree()}
function viewSet(s,ps,lab,f){pushUndo();showSet(s,ps);navClose();setCurv(lab,f||boxPred(ps));fitAll(new THREE.Vector3(0,0,1),600);toast(lab+' · Survol')}
function viewPart(s,p,ctx,mode){pushUndo();showSet(s,mode==='ctx'?ctx:[p]);navClose();setCurv(title(p),mode==='ctx'?boxPred(ctx,.01):boxPred([p]));select(p);if(mode==='lm'){openLm(p);card()}focusSel();toast(title(p)+(mode==='lm'?' · Repères d\'os':mode==='iso'?' · isolé':' · Survol'))}
// quiz sur le modèle : « Localiser le point » (un nom, plusieurs points) ou « Identifier la structure » (un point, trois noms)
// trois jokers par partie, étoiles à 60, 84 et 100 %, trophée si tout est juste sans joker
const ZONE=new THREE.Color(0x86c4e4),PQTR=LS.get('pqt',{}),PQSEUIL=[60,84,100],starsOf=pc=>PQSEUIL.filter(x=>pc>=x).length;
const PQI={star:'<svg viewBox="0 0 24 24"><path d="M12 2.6l2.8 6 6.500.8-4.800 4.500 1.300 6.500L12 17.200 6.200 20.400l1.300-6.500L2.700 9.400l6.500-.8z"/></svg>',
 cup:'<svg viewBox="0 0 24 24"><path d="M7 3h10v6a5 5 0 0 1-10 0z"/><path class="ln" d="M7 5H3.500c0 3.500 1.200 5.500 4 5.800M17 5h3.500c0 3.500-1.200 5.500-4 5.800M12 14v4M8 21h8M9.500 18h5"/></svg>',
 pass:'<svg viewBox="0 0 24 24"><path d="M5 5l7 7-7 7zM12 5l7 7-7 7z"/></svg>',
 bomb:'<svg viewBox="0 0 24 24"><circle cx="10.500" cy="14" r="7"/><path class="ln" d="M15.500 9l1.800-1.800c.9-.9 2-.7 2.700.1M20.600 3.800v1M23 6.700h-1M22.400 4.600l-.7.7"/></svg>',
 shield:'<svg viewBox="0 0 24 24"><path d="M12 2.500l8 2.800v6c0 5-3.400 8.600-8 10.200-4.600-1.600-8-5.200-8-10.200v-6z"/></svg>'};
const PQJ={pass:['On passe !','La question reviendra plus tard, sans rien te coûter.'],bomb:['Boum !','La moitié des mauvaises réponses disparaît.'],shield:['Protégé !','Ta prochaine erreur ne comptera pas.']};
function pqStart(def){PQ.back=PQ.on?PQ.back:NAV.on?NAV.mode:'quiz';if(NAV.on&&NAV.mode==='quiz')NAV.qsc=$('#navBody').scrollTop;navClose();NAV.last=def;PQ.def=def;PQ.fb=null;PQ.out=new Set();PQ.snap=PQ.on?PQ.snap:snap();PQ.cam=PQ.on?PQ.cam:[camera.position.clone(),controls.target.clone()];pqClear();
  const s=def.sys,dir=new THREE.Vector3(0,.1,1).normalize(),rcq=new THREE.Raycaster();rcq.firstHitOnly=true;PQ.items=[];PQ.hv=-1;
  if(def.bone){showSet(s,[def.bone]);openLm(def.bone);const L=LM.list.slice();closeLm();
    for(const i of def.lm){const l=L[i];PQ.items.push({key:lmKey(def.bone,i),fr:l.fr||l.en,la:l.la,pos:l.s.clone().addScaledVector(l.n,.001),s:l.s.clone(),n:l.n.clone(),r:l.r,col:l.col.clone(),part:def.bone,li:i})}
    PQ.items.forEach((it,k)=>{if(k>=64)return;LMU.uLmP.value[k].copy(it.s);LMU.uLmN.value[k].copy(it.n);LMU.uLmC.value[k].set(it.col.r,it.col.g,it.col.b);LMU.uLmR.value[k]=it.r});LMU.uLmCount.value=Math.min(64,PQ.items.length);LMU.uLmSel.value=-1;
    for(const m of def.bone.meshes){m.material.userData.halo=true;m.material.needsUpdate=true}PQ.haloB=def.bone;def.bone.lmOn=true;apply(def.bone)}
  else{showSet(s,def.ctx,def.gh||[]);for(const [j,p] of def.parts.entries()){pbox(p);if(def.at){PQ.items.push({key:pkey(p),fr:title(p),la:p.la,pos:def.at[j].clone(),part:p});continue}const o=p.center.clone().addScaledVector(dir,p.radius+.3);rcq.set(o,dir.clone().negate());let h=rcq.intersectObjects(p.meshes,false)[0];
      // pas de surface en face du centre (arc, nerf courbe) : le sommet le plus proche du centre
      if(!h){let bd=1e9;const b=new THREE.Vector3();for(const m of p.meshes){const P=m.geometry.attributes.position,st=Math.max(1,P.count/900|0);for(let i=0;i<P.count;i+=st){_v.fromBufferAttribute(P,i).applyMatrix4(m.matrixWorld);const d=_v.distanceToSquared(p.center);if(d<bd){bd=d;b.copy(_v)}}}h={point:b}}
      PQ.items.push({key:pkey(p),fr:title(p),la:p.la,pos:h.point.clone().addScaledVector(dir,.001),part:p})}
    PQ.tinted=[];const keys=[...new Set(def.ctx.map(colKey))].sort();if(s.id==='squelette')def.ctx.forEach(p=>{const c=new THREE.Color(QPAL[keys.indexOf(colKey(p))%QPAL.length]);for(const m of p.meshes){const u=m.material.userData;if(/Cartilage|Teeth|Tendon/.test(p.mat)&&p.meshes.length>1)continue;u.base0=u.base0||u.base.clone();u.base.copy(c)}PQ.tinted.push(p);apply(p)})}
  PQ.pins=PQ.items.map((it,i)=>{const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:pqTex('#ffffff'),depthTest:false,depthWrite:false,sizeAttenuation:false,transparent:true,toneMapped:false}));sp.position.copy(it.pos);sp.renderOrder=30;sp.userData.i=i;pinG.add(sp);return sp});
  PQ.on=true;INPQ=true;PQ.t=null;PQ.play=null;PQ.st='menu';PQ.lock=false;PQ.sel=-1;document.body.classList.add('inpq');$('#card').classList.remove('on');canvas.style.cursor='';
  const b=new THREE.Box3();if(def.ctx)(s.id==='squelette'?def.ctx:def.parts).forEach(p=>b.union(pbox(p)));else PQ.items.forEach(it=>b.expandByPoint(it.pos));
  PQ.v0=def.bone?[def.bone.center.clone(),def.bone.radius*1.12]:[b.getCenter(new THREE.Vector3()),Math.max(b.getSize(new THREE.Vector3()).length()/2*1.15,.1)];if(def.fit)PQ.v0=[def.fit.c.clone(),Math.hypot(def.fit.w,def.fit.h)];pqPaint();pqView();
  const ti=$('#pqTi');ti.innerHTML=`<b>${esc(def.name||def.title)}</b><span>${def.no?'Quiz n° '+def.no:PQ.items.length+(def.bone?' reliefs':' structures')}</span>`;ti.classList.remove('go');void ti.offsetWidth;ti.classList.add('go')}
// cadrage au plus juste entre la barre du haut et le panneau du bas
function pqDist(){const f=PQ.def.fit;if(!f)return 0;const t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),fy=Math.max(.32,(innerHeight-$('#pq').offsetHeight-90)/innerHeight);return Math.max(f.h/(t*fy),f.w/(t*camera.aspect*.88),.05)*1.08+Math.min(f.w,f.h)*.5}
function pqView(ms=650,c){const f=PQ.def.fit,d=PQ.def.dir||new THREE.Vector3(0,0,1);if(!f){flyTo(...PQ.v0,d,ms);return}const q=(c||f.c).clone();tw={t0:performance.now(),ms,p0:camera.position.clone(),p1:q.clone().addScaledVector(d,pqDist()),q0:controls.target.clone(),q1:q};invalidate()}
function pqGo(play){PQ.play=play;PQ.st='play';PQ.ok=PQ.ko=0;PQ.res=[];PQ.jk={pass:3,bomb:3,shield:3};PQ.sh=PQ.used=PQ.lock=false;PQ.queue=shuffle(PQ.items.map((_,i)=>i));for(const it of PQ.items)it.done=false;$('#pqTi').classList.remove('go');pqAsk();if(play==='loc'&&PQ.def.fit)pqView(450)}
function pqTex(css,sh){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
  if(sh){x.beginPath();x.moveTo(32,3);x.lineTo(57,11);x.lineTo(57,31);x.quadraticCurveTo(55,51,32,61);x.quadraticCurveTo(9,51,7,31);x.lineTo(7,11);x.closePath();x.fillStyle='#7fb2ff';x.fill();x.lineWidth=3;x.strokeStyle='#0b1114';x.stroke()}
  x.beginPath();x.arc(32,sh?30:32,sh?14:22,0,7);x.fillStyle=css;x.fill();x.lineWidth=sh?3:5;x.strokeStyle='#0b1114';x.stroke();const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
function pqPin(i,css,sh){const sp=PQ.pins[i];if(!sp)return;sp.material.map.dispose();sp.material.map=pqTex(css,sh);sp.material.color.set(0xffffff);sp.material.needsUpdate=true}
function pqClear(){clearTimeout(PQ.tm);clearTimeout(PQ.tb);document.body.classList.remove('pqok','pqko');$('#pqFx').className='';$('#pqBar').classList.remove('sh');$('#pqTi').classList.remove('go');
  for(const sp of PQ.pins){pinG.remove(sp);sp.material.map.dispose();sp.material.dispose()}PQ.pins=[];setHover(null);PQ.hv=-1;
  for(const it of PQ.items)if(it.part&&it.part.flash){it.part.flash=0;apply(it.part)}
  for(const p of PQ.tinted||[])for(const m of p.meshes)if(m.material.userData.base0){m.material.userData.base.copy(m.material.userData.base0);m.material.userData.base0=null}
  if(PQ.haloB){for(const m of PQ.haloB.meshes){m.material.userData.halo=false;m.material.needsUpdate=true}PQ.haloB.lmOn=false;apply(PQ.haloB);PQ.haloB=null;LMU.uLmSel.value=-1}(PQ.tinted||[]).forEach(apply);PQ.tinted=[]}
const pqHovM=()=>PQ.play==='loc'&&PQ.mode==='hover';
const pqCnt=()=>`<div class="pqC"><span class="ok"><b>✓ ${PQ.ok}</b>Correctes</span><span class="ko"><b>✗ ${PQ.ko}</b>Incorrectes</span></div>`;
const pqJok=()=>`<div class="pqJ">${['pass','bomb','shield'].map(k=>`<button data-j="${k}" class="${k}${k==='shield'&&PQ.sh?' act':''}" title="${({pass:'Passer : la question reviendra plus tard',bomb:'Bombe : retire la moitié des mauvaises réponses',shield:'Bouclier : la prochaine erreur ne compte pas'})[k]}" ${PQ.jk[k]?'':'disabled'}>${PQI[k]}<span>${PQ.jk[k]}/3</span></button>`).join('')}</div>`;
function pqPaint(){const el=$('#pq'),n=PQ.items.length;el.className='on '+PQ.st+' '+(PQ.play||'');document.body.classList.toggle('pqmenu',PQ.st==='menu');
  if(PQ.st==='menu')el.innerHTML=`<div class="pqMd panel"><div class="h">Choisis le mode de quiz</div><div class="t"><button data-p="loc"><svg viewBox="0 0 40 26"><circle class="a" cx="17" cy="8" r="6"/><circle cx="33" cy="12" r="3"/><circle cx="8" cy="19" r="3"/><circle cx="27" cy="22" r="3"/></svg>Localiser<br>le point</button><button data-p="id"><svg viewBox="0 0 40 26"><rect class="a" x="4" y="1" width="32" height="6" rx="1.500"/><rect x="4" y="10" width="32" height="6" rx="1.500"/><rect x="4" y="19" width="32" height="6" rx="1.500"/></svg>Identifier<br>la structure</button><button data-p="write"><svg viewBox="0 0 40 26"><rect x="3" y="4" width="34" height="18" rx="3" style="fill:none;stroke:currentColor;stroke-width:2"/><path d="M9 10h.01M15 10h.01M21 10h.01M27 10h.01M31.500 10h.01M13 16.500h14" style="stroke:currentColor;stroke-width:2.600;stroke-linecap:round"/></svg>Écrire<br>le nom</button></div></div>`;
  else if(PQ.st==='end'){const pc=Math.round(PQ.ok/n*100),st=starsOf(pc),tr=st===3&&!PQ.used,msg=tr?'Parfait, sans une erreur ni un joker !':st===3?'Tout est juste. Refais-le sans joker pour le trophée.':st===2?'Très bien, il ne manque presque rien.':st===1?'Bon début. Regarde les points rouges, puis recommence.':'Touche les points rouges pour voir les noms, puis recommence.',s=PQ.sel>=0?PQ.items[PQ.sel]:null;
    el.innerHTML=`<div class="pqS${PQ.seen?' still':''}">${tr?`<i class="cup">${PQI.cup}</i>`:[0,1,2].map(i=>`<i class="${i<st?'on':''}" style="--i:${i}">${PQI.star}</i>`).join('')}</div><div class="pqR ${s?PQ.res[PQ.sel]?'ok':'ko':''}">${s?`<b>${esc(s.fr)}</b><span class="la">${esc(LA(s.la)?s.la:'')}</span>`:`<b>${tr?'Trophée':st+' / 3 étoile'+(st>1?'s':'')}</b><span>${msg}</span>`}</div><div class="pqEn panel">${pqCnt()}<button class="on" data-p="again">Répéter</button>${PQ.def.next?'<button data-p="next">Suivant</button>':''}</div>`;PQ.seen=true}
  else{const it=PQ.items[PQ.cur],f=PQ.fb?PQ.fb.ok?'ok':'ko':'';
    if(PQ.play==='loc')el.innerHTML=pqJok()+`<div class="pqL panel"><div class="pqN ${f}"><b>${esc(it.fr)}</b><span class="la">${esc(LA(it.la)?it.la:'')}</span></div>${pqCnt()}</div>`;
    else el.innerHTML=`<div class="pqH">${pqCnt()}${pqJok()}</div><div class="pqO">${PQ.opts.map((i,k)=>{const o=PQ.items[i],c=PQ.fb?i===PQ.cur?'ok':i===PQ.fb.i?'ko':'out':PQ.out.has(i)?'out':'';return`<button class="panel ${c}" data-o="${i}"><b>${esc(o.fr)}</b><span class="la">${esc(LA(o.la)?o.la:'')}</span></button>`}).join('')}</div>`}
  sheetOffset()}
function pqBar(){const n=PQ.items.length,pc=PQ.ok/n*100,el=$('#pqBar');el.innerHTML=`<div><i style="width:${pc}%"></i>${[0,1,2].map(i=>`<u class="${pc>=PQSEUIL[i]?'on':''}${i===2&&!PQ.ko&&!PQ.used?' cup':''}" style="left:${PQSEUIL[i]}%">${i===2&&!PQ.ko&&!PQ.used?PQI.cup:PQI.star}</u>`).join('')}</div>`;el.classList.add('sh');clearTimeout(PQ.tb);PQ.tb=setTimeout(()=>el.classList.remove('sh'),2400)}
// question suivante
function pqAsk(){PQ.fb=null;PQ.lock=false;PQ.out=new Set();document.body.classList.remove('pqok','pqko');if(!PQ.queue.length){pqEnd();return}
  PQ.cur=PQ.queue[0];const loc=PQ.play==='loc',hov=pqHovM();PQ.pins.forEach((sp,i)=>{sp.visible=!hov&&(loc?!PQ.items[i].done:i===PQ.cur);if(sp.userData.c){pqPin(i,'#ffffff');sp.userData.c=0}});if(PQ.sh)pqShield(true);
  if(!loc){const L=PQ.items,me=L[PQ.cur],cf=L.map((x,i)=>i).filter(i=>i!==PQ.cur&&L[i].fr!==me.fr),nr=cf.sort((a,b)=>L[a].pos.distanceTo(me.pos)-L[b].pos.distanceTo(me.pos)).slice(0,7),o=[];
    for(const i of shuffle(nr).sort((a,b)=>(CONF[me.key+'>'+L[b].key]||0)-(CONF[me.key+'>'+L[a].key]||0)))if(o.length<2&&!o.some(j=>L[j].fr===L[i].fr))o.push(i);PQ.opts=shuffle([PQ.cur,...o])}
  pqPaint();if(!loc)pqFocus(PQ.items[PQ.cur]);invalidate()}
// un point est-il visible depuis cette direction ?
function pqVis(it,d){occRc.set(_v.copy(it.pos).addScaledVector(d,PQ.v0[1]*4),_v2.copy(d).negate());occRc.firstHitOnly=true;occRc.far=PQ.v0[1]*4-.002;return!occRc.intersectObjects(pickList(),false).length}
const _v2=new THREE.Vector3();
function pqFocus(it){if(PQ.def.fit){const n=PQ.def.dir,c=it.pos.clone().lerp(PQ.v0[0],.2);c.addScaledVector(n,PQ.v0[0].clone().sub(c).dot(n));pqView(620,c);return}let d=camera.position.clone().sub(controls.target).normalize();if(!pqVis(it,d)){const c=(it.n?[it.n.clone().setY(it.n.y*.6).normalize(),it.n]:[]).concat(AZV),g=c.filter(a=>pqVis(it,a));if(g.length)d=(it.n?g[0]:g.sort((a,b)=>b.dot(d)-a.dot(d))[0]).clone()}
  const c=it.pos.clone().lerp(PQ.v0[0],.25);flyTo(c,PQ.v0[1]*.92,d,620)}
function pqShield(on){PQ.pins.forEach((sp,i)=>{if(sp.visible)pqPin(i,'#ffffff',on);sp.userData.c=on?1:0})}
function pqHover(i){if(PQ.hv===i)return;PQ.hv=i;if(PQ.def.bone){LMU.uLmSel.value=i;invalidate()}else setHover(i>=0?PQ.items[i].part:null)}
// survol (réglage) : la structure sous le pointeur, si elle fait partie du quiz
function pqMap(h){if(!h||!h.part)return null;const d=PQ.def;
  if(d.bone){if(h.part!==d.bone||!h.point)return null;let bi=-1,bd=1e9;PQ.items.forEach((it,i)=>{if(it.done||PQ.out.has(i))return;const x=it.s.distanceTo(h.point);if(x<bd){bd=x;bi=i}});return bi>=0&&bd<Math.max(PQ.items[bi].r*1.6,.008)?{pq:bi}:null}
  const i=PQ.items.findIndex((it,i)=>it.part===h.part&&!it.done&&!PQ.out.has(i));return i>=0?{pq:i}:null}
function pqClick(h){if(!h||h.pq===undefined||PQ.lock||tw)return;if(PQ.st==='end'){pqShow(h.pq);return}if(PQ.st==='play'&&PQ.play==='loc')pqAnswer(h.pq)}
function pqAnswer(i){if(PQ.lock||PQ.st!=='play')return;const w=PQ.cur,it=PQ.items[w],ok=i===w||PQ.items[i].fr===it.fr;pqHover(-1);
  if(!ok&&PQ.sh){PQ.sh=false;if(PQ.play==='id')PQ.out.add(i);pqShield(false);pqFx('shield','Ouf !','Le bouclier a encaissé. Essaie encore.',900);pqPaint();return}
  PQ.lock=true;PQ.fb={ok,i};PQ.res[w]=ok;ok?PQ.ok++:PQ.ko++;if(PQ.sh)pqShield(false),PQ.sh=false;learn(it.key,ok,{conf:ok?null:PQ.items[i].key});
  document.body.classList.add(ok?'pqok':'pqko');if(!PQ.def.bone){it.part.flash=1;apply(it.part);if(!ok&&PQ.play==='loc'){PQ.items[i].part.flash=-1;apply(PQ.items[i].part)}}
  PQ.pins[w].visible=true;pqPin(w,'#4fd47f');PQ.pins[w].userData.c=1;if(!ok&&PQ.play==='loc'){pqPin(i,'#f0604e');PQ.pins[i].userData.c=1}
  pqPaint();if(ok)pqBar();invalidate();
  PQ.tm=setTimeout(()=>{if(!PQ.def.bone){it.part.flash=0;apply(it.part);const o=PQ.items[i].part;o.flash=0;apply(o)}it.done=true;PQ.queue.shift();pqAsk()},ok?850:1700)}
function pqJoker(k){if(PQ.st!=='play'||PQ.lock||!PQ.jk[k])return;if(k==='pass'&&PQ.queue.length<2){toast('C\'est la dernière question');return}if(k==='shield'&&PQ.sh)return;
  const loc=PQ.play==='loc',bad=loc?PQ.items.map((_,i)=>i).filter(i=>i!==PQ.cur&&!PQ.items[i].done&&!PQ.out.has(i)):PQ.opts.filter(i=>i!==PQ.cur&&!PQ.out.has(i));if(k==='bomb'&&bad.length<2){toast('Il ne reste plus assez de réponses à retirer');return}
  PQ.jk[k]--;PQ.used=true;PQ.lock=true;pqFx(k,...PQJ[k],1150);pqPaint();PQ.tm=setTimeout(()=>{PQ.lock=false;
    if(k==='pass'){PQ.queue.push(PQ.queue.shift());pqAsk()}
    else if(k==='shield'){PQ.sh=true;pqShield(true);pqPaint();invalidate()}
    else{const kill=shuffle(bad).slice(0,loc?Math.ceil(bad.length*.6):1);for(const i of kill){PQ.out.add(i);if(loc&&PQ.pins[i].visible){_v.copy(PQ.pins[i].position).project(camera);const e=document.createElement('i');e.className='burst';e.style.cssText=`left:${(_v.x+1)/2*innerWidth}px;top:${(1-_v.y)/2*innerHeight}px`;document.body.appendChild(e);setTimeout(()=>e.remove(),520);PQ.pins[i].visible=false}}pqPaint();invalidate()}},1000)}
function pqFx(k,t,d,ms){const el=$('#pqFx');el.className='';el.innerHTML=`<div class="${k}"><b>${t}</b>${PQI[k]}<span>${d}</span></div>`;void el.offsetWidth;el.className='on';clearTimeout(PQ.tf);PQ.tf=setTimeout(()=>{el.className=''},ms)}
function pqEnd(){const n=PQ.items.length,pc=Math.round(PQ.ok/n*100),id=PQ.def.id;PQ.st='end';PQ.seen=false;PQ.sel=-1;PQB[id]=Math.max(PQB[id]||0,pc);LS.set('pq',PQB);if(pc===100&&!PQ.used){PQTR[id]=1;LS.set('pqt',PQTR)}
  PQ.pins.forEach((sp,i)=>{sp.visible=true;PQ.items[i].done=false;pqPin(i,PQ.res[i]?'#4fd47f':'#f0604e');sp.userData.c=1});pqPaint();pqView();if(PQ.ok)pqBar();invalidate()}
// fin de partie : toucher un point donne son nom
function pqShow(i){const o=PQ.items[PQ.sel];if(o&&!PQ.def.bone){o.part.flash=0;apply(o.part)}PQ.sel=i;const it=PQ.items[i];if(PQ.def.bone)LMU.uLmSel.value=i;else{it.part.flash=PQ.res[i]?1:-1;apply(it.part)}pqPaint();invalidate()}
// pastilles cachées derrière une structure : atténuées et non cliquables
function pqUpdatePins(){if(!PQ.on||!PQ.pins.length)return;const pl=pickList(),k=(.021*(MOBILE?1.22:1))*CFG.pin*THREE.MathUtils.clamp(camera.aspect*1.1,.6,1);
  for(const sp of PQ.pins){if(!sp.visible)continue;_v.copy(sp.position).sub(camera.position);const d=_v.length();occRc.set(camera.position,_v.normalize());occRc.far=Math.max(0,d-.0015);occRc.firstHitOnly=true;const i=sp.userData.i,big=PQ.st==='end'&&PQ.sel===i||PQ.fb&&i===PQ.cur?1.35:1;
    const oh=occRc.intersectObjects(pl,false)[0],occ=!!oh&&d-oh.distance>.011&&!(PQ.play==='id'&&PQ.st==='play')&&!(PQ.fb&&i===PQ.cur);sp.userData.occ=occ;sp.material.opacity=occ?.28:1;sp.scale.setScalar(k*(occ?.72:big))}}
function pqQuit(toNav){pqClear();PQ.on=INPQ=false;PQ.st='';document.body.classList.remove('inpq','pqmenu');$('#pq').className='';parts.forEach(p=>p.flash=0);if(PQ.snap)restore(PQ.snap);sheetOffset();
  if(PQ.cam)tw={t0:performance.now(),ms:500,p0:camera.position.clone(),p1:PQ.cam[0],q0:controls.target.clone(),q1:PQ.cam[1]};invalidate();if(toNav){navOpen(PQ.back);if(PQ.back==='quiz')$('#navBody').scrollTop=NAV.qsc||0}}
function pqZoom(k){const d=camera.position.clone().sub(controls.target);tw={t0:performance.now(),ms:260,p0:camera.position.clone(),p1:controls.target.clone().add(d.multiplyScalar(k)),q0:controls.target.clone(),q1:controls.target.clone()};invalidate()}
$('#pqTop').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b)return;const a=b.dataset.p;if(a==='quit')pqQuit(true);else if(a==='in')pqZoom(.78);else if(a==='out')pqZoom(1.28);else if(a==='see'){const d=PQ.def;pqQuit();pageSerie(d).on('see')}else pqStart(PQ.def)});
$('#pq').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.p;if(b.dataset.j)pqJoker(b.dataset.j);else if(b.dataset.o)PQ.out.has(+b.dataset.o)||pqAnswer(+b.dataset.o);else if(a==='loc'||a==='id')pqGo(a);else if(a==='write'){const d=PQ.def;pqQuit();tyStart(d)}else if(a==='again')pqStart(PQ.def);else if(a==='next'){const d=PQ.def.next();if(d)qdPlay(d);else pqQuit(true)}});
$('#pqFx').onclick=()=>{$('#pqFx').className=''};
function pqKey(k){if(k==='escape')pqQuit(true);else if(PQ.st==='play'&&PQ.play==='id'&&/^[1-3]$/.test(k)){const b=$$('#pq [data-o]')[+k-1];if(b&&!b.classList.contains('out'))b.click()}}
$('#navBody').addEventListener('click',e=>{const f=e.target.closest('[data-nf]');
  if(f){NAV.f=f.dataset.nf;navRender();return}
  const pg=NAV.stack[NAV.stack.length-1];if(pg.tap&&pg.tap(e))return;if(progAct(e))return;
  const ac=e.target.closest('[data-act]');if(ac&&pg.on){pg.on(ac.dataset.act,e);return}
  const nk=e.target.closest('[data-nk]');if(nk){openKey(nk.dataset.nk);return}
  const cp=e.target.closest('[data-cmp]');if(cp){const i=cp.dataset.cmp.indexOf('>');compareView(cp.dataset.cmp.slice(0,i),cp.dataset.cmp.slice(i+1));return}
  const b=e.target.closest('.ncard');if(b)NAV.cards[+b.dataset.i].go()});
$('#navBody').addEventListener('change',e=>{if(e.target.id==='pgEx'){PROG.exam=e.target.value;LS.set('prog',PROG);toast(examLeft()?'Examen dans '+examLeft()+' jours : les révisions s\'adaptent':'Pas de date d\'examen')}});
$('#navBackBtn').onclick=()=>{if(NAV.stack.length>1)navBack();else if(NAV.mode==='rev'){NAV.mode='quiz';NAV.stack=[];navPush(pageHome());$('#navBody').scrollTop=NAV.qsc||0}else navClose()};$('#navClose').onclick=navClose;$('#navGrid').onclick=()=>{if(NAV.stack.length===1&&NAV.mode==='quiz'){NAV.qg=!NAV.qg;LS.set('qgrid',NAV.qg)}else{NAV.grid=!NAV.grid;LS.set('navgrid',NAV.grid)}navRender(true)};NAV.qg=LS.get('qgrid',false);NAV.qm=LS.get('qm','pin');
$('#navRev').onclick=()=>{NAV.qsc=$('#navBody').scrollTop;NAV.mode='rev';NAV.stack=[];navPush(pageHome())};
$('#navSearch').oninput=e=>{NAV.q=e.target.value;navRender()};$('#navSearch').addEventListener('keydown',e=>e.stopPropagation());
$$('#navTabs button').forEach(b=>b.onclick=()=>{if(b.dataset.m==='model')navClose();else navOpen(b.dataset.m)});
// ------------------------------------------------------------------ démarrage
SYORD.map(i=>SYSID[i]).filter(Boolean).forEach(sysRow);SYS.forEach(sysRow);
$$('#sexSeg button').forEach(b=>{b.classList.toggle('on',b.dataset.sex===SEX);b.onclick=()=>{if(b.dataset.sex!==SEX)setCfg('sex',b.dataset.sex)}});
if(SEX==='f'){const o=$('#optList');if(o)o.style.display='none'}
$('#curv').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const c=b.dataset.c;if(c==='x')goHome();else viewStep(c==='next'?1:-1)});
$$('#optList button').forEach(b=>{const k=b.dataset.opt;b.classList.toggle('on',!!OPT[k]);b.onclick=()=>{if(Q.on)return;OPT[k]=!OPT[k];LS.set('opt',OPT);b.classList.toggle('on',OPT[k]);
  loadExtra(k).then(()=>{for(const p of parts)if(p.mat===k||p.optKey===k||p.optNeg===k){p.hidden=defHidden(p);apply(p)}buildTree()})}});
async function loadExtra(k){for(const s of SYS){if(!s.extra||!s.extra[k]||s.state!=='ready'||(s.xl&&s.xl[k])||!OPT[k])continue;s.xl=s.xl||{};s.xl[k]=1;
  loading++;setLoader(.3);try{const g=await new Promise((res,rej)=>gltfL.load(EXPORT+s.extra[k],res,null,rej));const n0=s.parts.length;ingest(g,s);const nw=s.parts.slice(n0);batBuild(nw);
    nw.forEach(apply);for(const p of nw)IDX.push({t:norm(p.fr+' '+p.la+' '+p.en),p});s.parts.sort((a,b)=>title(a).localeCompare(title(b),'fr')||a.side.localeCompare(b.side));sysRow(s)}
  catch{s.xl[k]=0;toast('Impossible de charger '+s.extra[k])}finally{loading--;setLoader(1)}}}
function disableOpt(k){OPT[k]=false;LS.set('opt',OPT);const b=$(`#optList [data-opt="${k}"]`);if(b)b.classList.remove('on');for(const p of parts)if(p.mat===k||p.optKey===k||p.optNeg===k){p.hidden=defHidden(p);apply(p)}}
async function enableOpt(k){if(OPT[k])return;OPT[k]=true;LS.set('opt',OPT);const b=$(`#optList [data-opt="${k}"]`);if(b)b.classList.add('on');await loadExtra(k);for(const p of parts)if(p.mat===k||p.optKey===k||p.optNeg===k){p.hidden=defHidden(p);apply(p)}}
if(innerWidth<900)leftOpen(false);
(async()=>{
  try{CAT=await (await fetch((SEX==='f'?'data/catalog_f.json':'data/catalog.json')+'?v='+VER)).json()}catch(e){$('#splashMsg').className='err';$('#splashMsg').textContent="Données introuvables (data/catalog.json). Lance l'appli avec « Lancer l'atlas.command ».";return}
  indexCatalog();requestAnimationFrame(loop);
  if(SEX==='m')fetch('data/quiz.json?v='+VER).then(r=>r.json()).then(d=>{let n=0;for(const k in d)d[k].forEach(e=>e.f=e.f??n++);QZ=d;if(NAV.on&&NAV.mode==='quiz'&&NAV.stack.length===1)navRender(true)}).catch(()=>{});
  fetch('data/muscles.json?v='+VER).then(r=>r.json()).then(d=>{MUS=d;if(S.sel)card()}).catch(()=>{});
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  try{await setSys(SYSID.squelette,true)}catch{}
  if(SEX==='f')try{await setSys(SYSID.feminin,true)}catch{}
  if(SYSID.squelette.state!=='ready'){$('#splashMsg').className='err';$('#splashMsg').textContent="Modèle introuvable : le dossier « export » doit se trouver à côté du dossier « atlas ».";return}
  if(!innerWidth||!innerHeight)await new Promise(r=>{const f=()=>{if(innerWidth&&innerHeight){removeEventListener('resize',f);r()}};addEventListener('resize',f)});resize();
  const b=visibleBox(),c=b.getCenter(new THREE.Vector3());controls.target.copy(c);camera.position.set(c.x,c.y,c.z+b.getSize(new THREE.Vector3()).length()/2/Math.sin(THREE.MathUtils.degToRad(15))*1.18/Math.min(1,camera.aspect*.8));
  ground.position.set(c.x,b.min.y-.002,c.z);ground.userData.ready=true;applyCfg();
  sheetOffset();VO.x=VO.tx;VO.y=VO.ty;voSet();fitAll(new THREE.Vector3(0,0,1),1);invalidate();const sp=$('#splash');sp.style.opacity=0;setTimeout(()=>sp.remove(),520);preload();
})();
// ------------------------------------------------------------------ quiz « Écrire le nom » (scène dédiée, légère)
const tyScene=new THREE.Scene(),tyCam=new THREE.PerspectiveCamera(22,1,.01,20),tyPiv=new THREE.Group();tyScene.add(tyPiv);
const TYBG=0xf3f3f0;
const tyVS=`varying vec3 vN;varying vec3 vV;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
const tyGhostM=new THREE.ShaderMaterial({uniforms:{uA:{value:1}},vertexShader:tyVS,transparent:true,depthWrite:false,
  fragmentShader:`uniform float uA;varying vec3 vN;varying vec3 vV;void main(){vec3 n=normalize(vN);float f=1.-abs(dot(n,normalize(vV)));float l=.9+.1*max(dot(n,normalize(vec3(.3,.7,.6))),0.);
  vec3 c=mix(vec3(.93,.935,.94),vec3(.50,.53,.58),pow(f,1.6))*l;gl_FragColor=vec4(c,(.30+.55*pow(f,1.8))*uA);}`});
const tyDepthM=new THREE.MeshBasicMaterial({colorWrite:false});
const tyTgtM=new THREE.ShaderMaterial({uniforms:{uA:{value:1},uG:{value:0},uC:{value:new THREE.Color(.2,.47,.95)}},vertexShader:tyVS,transparent:true,
  fragmentShader:`uniform float uA;uniform float uG;uniform vec3 uC;varying vec3 vN;varying vec3 vV;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float f=1.-max(dot(n,normalize(vV)),0.);float l=.56+.54*max(dot(n,normalize(vec3(.35,.6,.7))),0.);
  vec3 c=uC*l+mix(uC,vec3(1.),.45)*pow(f,2.)*.5;c=mix(c,vec3(.62,.80,1.),uG*.55);gl_FragColor=vec4(c,uA);}`,side:THREE.DoubleSide});
// ombre douce sous le modèle
const tyShM=new THREE.ShaderMaterial({uniforms:{uA:{value:1}},transparent:true,depthWrite:false,vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float uA;varying vec2 u;void main(){float r=length(u);gl_FragColor=vec4(.16,.18,.22,uA*.17*pow(max(0.,1.-r),1.8));}'});
const tySh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),tyShM);tySh.rotation.x=-Math.PI/2;tySh.layers.set(1);tyScene.add(tySh);
const tyMark=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),tyTgtM);tyMark.renderOrder=2;
// version allégée d'un maillage (regroupement des sommets sur une grille)
function tyLo(g,cell){const U=g.userData.tyLo||(g.userData.tyLo={}),key=cell.toPrecision(4);if(U[key])return U[key];
  const P=g.attributes.position,n=P.count;if(!g.boundingBox)g.computeBoundingBox();const mn=g.boundingBox.min,sz=g.boundingBox.getSize(new THREE.Vector3());
  const nx=Math.max(1,Math.ceil(sz.x/cell)+1),ny=Math.max(1,Math.ceil(sz.y/cell)+1),map=new Map(),rep=new Int32Array(n),acc=[];
  for(let i=0;i<n;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),k=Math.floor((x-mn.x)/cell)+nx*(Math.floor((y-mn.y)/cell)+ny*Math.floor((z-mn.z)/cell));let r=map.get(k);if(r===undefined){r=acc.length>>2;map.set(k,r);acc.push(0,0,0,0)}acc[r*4]+=x;acc[r*4+1]+=y;acc[r*4+2]+=z;acc[r*4+3]++;rep[i]=r}
  const m=acc.length>>2,pos=new Float32Array(m*3);for(let r=0;r<m;r++){const c=acc[r*4+3];pos[r*3]=acc[r*4]/c;pos[r*3+1]=acc[r*4+1]/c;pos[r*3+2]=acc[r*4+2]/c}
  const I=g.index?g.index.array:null,nt=I?I.length:n,idx=[];for(let t=0;t<nt;t+=3){const a=rep[I?I[t]:t],b=rep[I?I[t+1]:t+1],c=rep[I?I[t+2]:t+2];if(a!==b&&b!==c&&a!==c)idx.push(a,b,c)}
  if(idx.length<120)return U[key]=g;const o=new THREE.BufferGeometry();o.setAttribute('position',new THREE.BufferAttribute(pos,3));o.setIndex(m>65535?new THREE.Uint32BufferAttribute(idx,1):new THREE.Uint16BufferAttribute(idx,1));o.computeVertexNormals();return U[key]=o}
// tout le fond en transparence est fondu en un seul maillage : 2 dessins par modèle au lieu de plusieurs centaines
function tyMerge(ms){let nv=0,ni=0;for(const m of ms){const g=m.geometry;nv+=g.attributes.position.count;ni+=g.index?g.index.count:g.attributes.position.count}
  const P=new Float32Array(nv*3),N=new Int8Array(nv*4),I=new Uint32Array(ni),v=new THREE.Vector3(),nm=new THREE.Matrix3();let o=0,q=0;
  for(const m of ms){const g=m.geometry,p=g.attributes.position,n=g.attributes.normal,c=p.count,ix=g.index?g.index.array:null,cn=ix?ix.length:c,fl=m.matrixWorld.determinant()<0;nm.getNormalMatrix(m.matrixWorld);
    for(let i=0;i<c;i++){const j=o+i;v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);P[j*3]=v.x;P[j*3+1]=v.y;P[j*3+2]=v.z;if(n){v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();N[j*4]=v.x*127;N[j*4+1]=v.y*127;N[j*4+2]=v.z*127}}
    for(let i=0;i<cn;i+=3){const a=ix?ix[i]:i,b=ix?ix[i+1]:i+1,d=ix?ix[i+2]:i+2;I[q++]=o+a;I[q++]=o+(fl?d:b);I[q++]=o+(fl?b:d)}o+=c}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,4,true));g.setIndex(new THREE.BufferAttribute(I,1));return g}
function tyBuild(ctx,items){tyPiv.clear();if(TY.G)TY.G.dispose();const bb=new THREE.Box3();ctx.forEach(p=>bb.union(pbox(p)));const C=bb.getCenter(new THREE.Vector3()),R=Math.max(bb.getSize(new THREE.Vector3()).length()/2,.02);
  tyPiv.position.copy(C);tyPiv.rotation.set(0,0,0);const inner=new THREE.Group();inner.position.copy(C).negate();tyPiv.add(inner);TY.inner=inner;TY.C=C;TY.R=R;TY.M=new Map();
  const tset=new Set(items.map(it=>it.part).filter(Boolean)),gb=new THREE.Vector3();
  for(const p of ctx){const o={lo:[],hi:[]};for(const m of p.meshes){const g=m.geometry;if(!g.boundingBox)g.computeBoundingBox();const sc=m.matrixWorld.getMaxScaleOnAxis(),diag=g.boundingBox.getSize(gb).length()*sc;
      
      if(tset.has(p)){const hi=new THREE.Mesh(g,tyTgtM);hi.matrixAutoUpdate=false;hi.matrix.copy(m.matrixWorld);hi.layers.set(3);hi.visible=false;inner.add(hi);o.hi.push(hi)}}
    TY.M.set(p,o)}
  TY.G=tyMerge(ctx.flatMap(p=>p.meshes));{const lo=new THREE.Mesh(TY.G,tyGhostM);lo.frustumCulled=false;lo.layers.set(1);inner.add(lo)}
  tyMark.visible=false;tyMark.layers.set(3);inner.add(tyMark);const fb=TY.FB||bb;TY.FC=fb.getCenter(new THREE.Vector3());TY.FR=Math.max(fb.getSize(new THREE.Vector3()).length()/2*.86,.02)}
function tyView(it){if(it.v)return it.v;let c,r,d;
  if(it.s){c=it.s.clone();r=Math.max(TY.def.bone.radius*.6,.03);d=it.n.clone()}
  else{const p=it.part;pbox(p);c=p.center.clone();d=p.center.clone().sub(TY.FC);if(p.radius>TY.FR*.3){c=TY.FC.clone().lerp(c,.3);r=TY.FR}else if(p.radius<TY.FR*.07){r=Math.max(p.radius*7,TY.FR*.36);c=TY.FC.clone().lerp(c,.8)}else{r=Math.max(p.radius*3,TY.FR*.62);c=TY.FC.clone().lerp(c,.55)}}
  d.y=0;if(d.lengthSq()<1e-7)d.set(0,0,1);d.normalize();const f=Math.abs(d.z)<.2&&!it.s?.55:1;return it.v={c,r,yaw:Math.atan2(d.x,d.z)*f}}
const TY_BLUE=new THREE.Color(.2,.47,.95),TY_RED=new THREE.Color(.9,.16,.17),tyArt=p=>!!p&&p.sys.id==='vaisseaux'&&/artery|arteri|aorta|truncus|coronary|carotid|subclavian|iliac|femoral|brachial|radial|ulnar|tibial|popliteal|axillary|celiac|mesenteric|renal|gastric|hepatic|splenic|aortic|circumflex/i.test((p.mat||'')+' '+p.en)&&!/vein|vena|venous/i.test((p.mat||'')+' '+p.en);
function tyShow(it,on){if(on)tyTgtM.uniforms.uC.value.copy(tyArt(it.part)?TY_RED:TY_BLUE);if(it.part){const o=TY.M.get(it.part);if(o){o.lo.forEach(m=>m.visible=!on);o.hi.forEach(m=>m.visible=on)}}else{tyMark.visible=on;if(on){tyMark.position.copy(it.s);tyMark.scale.setScalar(it.r);tyMark.updateMatrix()}}}
const _tc=new THREE.Vector3();
function tySlot(i,x,y,size,al,cur,H){const it=TY.items[TY.order[i]];if(!it||size<4)return;const v=tyView(it);tyShow(it,true);
  const sp=i-TY.pos;tyPiv.rotation.set(cur?TY.pitch:0,-v.yaw+sp*.85+(cur?TY.sway+TY.yaw:0),0);{const fr=TY.FR;tySh.visible=TY.FB.min.y>TY.C.y-fr*1.6;tySh.position.set(TY.FC.x,TY.FB.min.y-fr*.16,TY.FC.z);tySh.scale.set(fr*.78,fr*.55,1);tyShM.uniforms.uA.value=al}tyPiv.updateMatrixWorld(true);_tc.copy(v.c).applyMatrix4(TY.inner.matrixWorld);
  const FX=1.9,FY=1.3,d=v.r*FY/Math.sin(THREE.MathUtils.degToRad(tyCam.fov/2))*1.06,el=.16;tyCam.position.set(_tc.x,_tc.y+Math.sin(el)*d,_tc.z+Math.cos(el)*d);tyCam.lookAt(_tc);
  tyCam.near=Math.max(.002,d-TY.R*2.2);tyCam.far=d+TY.R*2.4;tyCam.aspect=FX/FY;tyCam.updateProjectionMatrix();
  tyTgtM.uniforms.uG.value=cur?TY.glow:0;tyGhostM.uniforms.uA.value=al;tyTgtM.uniforms.uA.value=al;const vw=size*FX,vh=size*FY,vx=x-vw/2,vy=H-(y+vh/2);
  renderer.setViewport(vx,vy,vw,vh);renderer.setScissor(Math.max(0,vx),Math.max(0,vy),vw,vh);renderer.clearDepth();tyCam.layers.set(1);const shv=tySh.visible;tySh.visible=false;tyScene.overrideMaterial=tyDepthM;renderer.render(tyScene,tyCam);tyScene.overrideMaterial=null;tySh.visible=shv;renderer.render(tyScene,tyCam);renderer.clearDepth();tyCam.layers.set(3);renderer.render(tyScene,tyCam);tyShow(it,false)}
const tyEase=k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
function tyFrame(t){const W=innerWidth,H=innerHeight;TY.glow=TY.glowT?Math.max(0,1-(t-TY.glowT)/480):0;
  if(TY.anim){const k=Math.min(1,(t-TY.anim.t0)/760);TY.pos=TY.anim.a+(TY.anim.b-TY.anim.a)*(1-Math.pow(1-k,4)*(1+k*.6));if(k>=1){TY.pos=TY.anim.b;TY.anim=null}}
  if(!TY.drag){TY.sway=Math.sin(t/2600)*.2*(TY.calm?0:1)}
  renderer.setScissorTest(true);renderer.setViewport(0,0,W,H);renderer.setScissor(0,0,W,H);renderer.setClearColor(TYBG,1);renderer.clear();
  const mob=W<720,st=TY.stg||(TY.stg=(()=>{const e=$('#ty .tyStage');if(!e)return{top:60,bottom:H*.55};const r=e.getBoundingClientRect();return{top:r.top,bottom:r.bottom}})()),sh=Math.max(80,st.bottom-st.top),S=Math.min(W*(mob?.9:.5),sh*1.16),cy=(st.top+st.bottom)/2,gap=Math.min(W*(mob?.4:.36),S*1.08),sl=[];
  for(let i=Math.floor(TY.pos)-2;i<=Math.ceil(TY.pos)+2;i++){if(i<0||i>=TY.order.length)continue;const p=i-TY.pos,a=Math.abs(p);if(a>2.2)continue;sl.push([a,i,p])}
  sl.sort((u,v)=>v[0]-u[0]);for(const [a,i,p] of sl){const sc=1-.56*Math.min(1,a),al=Math.max(0,(1-.5*Math.min(1,a))*(a>1?Math.max(0,1.9-a)/.9:1));tySlot(i,W/2+Math.sign(p)*Math.min(a,1)*gap+Math.sign(p)*Math.max(0,a-1)*gap*.8,cy+a*S*.04,S*sc,al,i===TY.cur&&a<.5,H)}
  renderer.setScissorTest(false)}
// sons de clavier
let TYA=null;
function tySnd(k){if(!TY.snd)return;try{const A=TYA||(TYA=new(window.AudioContext||window.webkitAudioContext)());if(A.state==='suspended')A.resume();const t=A.currentTime,D=A.destination;
  const env=(g,v,a,b)=>{g.gain.setValueAtTime(0,t+a);g.gain.linearRampToValueAtTime(v,t+a+.004);g.gain.exponentialRampToValueAtTime(.0008,t+a+b)};
  const noise=(len,f,q,v,a=0,type='bandpass')=>{const n=A.createBufferSource(),N=A.sampleRate*len|0,b=A.createBuffer(1,N,A.sampleRate),d=b.getChannelData(0);for(let i=0;i<N;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/N,2.5);n.buffer=b;const fl=A.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=A.createGain();env(g,v,a,len);n.connect(fl);fl.connect(g);g.connect(D);n.start(t+a)};
  const tone=(f0,f1,len,v,a=0,type='sine')=>{const s=A.createOscillator(),g=A.createGain();s.type=type;s.frequency.setValueAtTime(f0,t+a);if(f1!==f0)s.frequency.exponentialRampToValueAtTime(f1,t+a+len);env(g,v,a,len);s.connect(g);g.connect(D);s.start(t+a);s.stop(t+a+len+.02)};
  if(k==='key'){const j=Math.random();noise(.028,2300+j*1400,1.1,.42);tone(170+j*40,72,.055,.2);noise(.018,5200,2,.08,.012)}
  else if(k==='bad'){tone(196,98,.13,.13,0,'triangle');noise(.05,500,1,.12)}
  else if(k==='ok'){tone(659.25,659.25,.32,.1);tone(987.77,987.77,.38,.08,.07)}
  else if(k==='end'){[523.25,659.25,783.99,1046.5].forEach((f,i)=>tone(f,f,.45,.09,i*.09))}
  else if(k==='swish')noise(.32,900,.5,.05,0,'lowpass')}catch{}}
// interface
const TYK=[['&1','é2','"3',"'4",'(5','-6','è7','_8','ç9','à0',')°','-_'],['*tab','a','z','e','r','t','y','u','i','o','p','^','$'],['*verr','q','s','d','f','g','h','j','k','l','m','ù'],['*maj','w','x','c','v','b','n',',',';',':','=','*maj'],['*espace']];
const tyQK=id=>'ty|'+id;
// parcours : par petits groupes, chaque nom revient trois fois (recopier, compléter, de mémoire)
function tyPlan(){const ix=shuffle(TY.items.map((_,i)=>i)),n=ix.length;if(TY.md!=='learn'){TY.order=ix;TY.lvs=ix.map(()=>'free');return}
  const g=Math.max(1,Math.round(n/5)),o=[],l=[];for(let k=0;k<g;k++){const c=ix.slice(Math.round(k*n/g),Math.round((k+1)*n/g));let last=-1;for(const v of['guide','mask','free']){let a=v==='guide'?c:shuffle(c);if(a.length>1&&a[0]===last)a=a.slice(1).concat(a[0]);for(const i of a){o.push(i);l.push(v)}last=a[a.length-1]}}TY.order=o;TY.lvs=l}
function tyStart(def){if(!TY.on){TY.back=NAV.on?NAV.mode:PQ.back||'quiz';if(NAV.on&&NAV.mode==='quiz')NAV.qsc=$('#navBody').scrollTop}navClose();NAV.last=def;TY.def=def;if(!TY.on){TY.snap=snap();TY.cam=[camera.position.clone(),controls.target.clone()];TY.dpr=renderer.getPixelRatio()}
  const s=def.sys;let ctx,items=[];
  if(def.bone){showSet(s,[def.bone]);openLm(def.bone);const L=LM.list.slice();closeLm();ctx=[def.bone];TY.FB=pbox(def.bone).clone();
    for(const i of def.lm){const l=L[i];items.push({key:lmKey(def.bone,i),fr:l.fr||l.en,la:l.la,s:l.s.clone(),n:l.n.clone(),r:Math.max(l.r||0,def.bone.radius*.07)})}}
  else{const qb=new THREE.Box3();def.parts.forEach(p=>qb.union(pbox(p)));qb.expandByVector(qb.getSize(new THREE.Vector3()).multiplyScalar(.18));const ps=new Set(def.parts);TY.FB=qb.clone();
    ctx=[...new Set(def.ctx.concat(def.gh||[],def.parts))].filter(p=>!p.ins&&!defHidden(p)&&(ps.has(p)||qb.containsPoint(pbox(p)&&p.center)));items=def.parts.map(p=>({key:pkey(p),fr:title(p),la:p.la,part:p}))}
  TY.items=items;tyPlan();TY.cur=0;TY.pos=0;TY.anim=null;TY.ok=TY.ko=0;TY.errs=new Set();TY.st='start';TY.t=null;TY.keys=0;TY.t0=0;TY.yaw=TY.pitch=0;TY.calm=false;
  tyBuild(ctx,items);TY.on=true;document.body.classList.add('tyon');renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setSize(innerWidth,innerHeight,false);renderer.autoClear=false;
  tyUI()}
function tyQuit(toNav){if(!TY.on)return;TY.on=false;renderer.setClearColor(0x000000,0);document.body.classList.remove('tyon');$('#ty').classList.remove('on');tyPiv.clear();TY.M=null;if(TY.G){TY.G.dispose();TY.G=null}
  renderer.autoClear=true;renderer.setPixelRatio(TY.dpr||curDpr);renderer.setSize(innerWidth,innerHeight,false);renderer.setScissorTest(false);
  if(TY.snap)restore(TY.snap);if(TY.cam)tw={t0:performance.now(),ms:10,p0:camera.position.clone(),p1:TY.cam[0],q0:controls.target.clone(),q1:TY.cam[1]};invalidate();if(toNav){navOpen(TY.back);if(TY.back==='quiz')$('#navBody').scrollTop=NAV.qsc||0}}
const tyL=c=>/[a-z0-9]/.test(tyF(c));
function tyF(c){return c.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()}
const tyNm=it=>it.fr.replace(/\s*\([^)]*\)/g,'').replace(/œ/g,'oe').replace(/Œ/g,'Oe').replace(/æ/g,'ae').replace(/\s+/g,' ').trim();
function tyNext(){const t=TY.t;while(t.pos<t.w.length&&!tyL(t.w[t.pos]))t.pos++}
function tyBegin(){const i=TY.order[TY.cur];TY.lv=TY.lvs[TY.cur]||'free';TY.t={i,w:tyNm(TY.items[i]),pos:0,err:0};tyNext();TY.yaw=TY.pitch=0;TY.calm=false;tyPaint()}
function tyKey(c){if(TY.st!=='run'||!TY.t||TY.busy)return;const t=TY.t;if(!c||c===' '||!tyL(c))return;if(!TY.t0)TY.t0=performance.now();
  tyKb(tyF(c));if(tyF(c)===tyF(t.w[t.pos])){TY.keys++;tySnd('key');tyKbFlash(c,'g');t.pos++;tyNext();if(t.pos>=t.w.length){tyDone();return}void(t.w[t.pos-1]===' '?c:c,'g')}
  else{t.err++;tySnd('bad');tyKbFlash(c,'r');const w=$('#ty .tyW');w.classList.remove('shk');void w.offsetWidth;w.classList.add('shk');if(TY.lv==='free'&&t.err%3===0){t.pos++;tyNext();if(t.pos>=t.w.length){tyDone();return}}}
  tyPaint()}
function tyHint(){const t=TY.t;if(TY.st!=='run'||!t||TY.busy)return;t.err++;t.pos++;tyNext();if(t.pos>=t.w.length){tyDone();return}tyPaint()}
function tySkip(){const t=TY.t;if(TY.st!=='run'||!t||TY.busy)return;t.err=99;t.pos=t.w.length;tyDone()}
function tyDone(){const t=TY.t,i=t.i;if(TY.lv==='free'&&!TY.items[i].gr&&(t.err===0||t.err>2)){TY.items[i].gr=true;learn(TY.items[i].key,t.err===0,{hard:TY.lv==='free'})}TY.busy=true;TY.glowT=performance.now();if(t.err===0){TY.ok++;tySnd('ok')}else{TY.ko++;TY.errs.add(i);if(t.err>2){TY.order.push(i);TY.lvs.push('free')}tySnd(t.err>2?'bad':'ok')}
  tyPaint(true);setTimeout(()=>{TY.busy=false;if(!TY.on)return;if(TY.cur+1>=TY.order.length){tyEnd();return}TY.cur++;TY.anim={t0:performance.now(),a:TY.pos,b:TY.cur};tySnd('swish');tyBegin();const w=$('#ty .tyTxt');w.classList.remove('in');void w.offsetWidth;w.classList.add('in')},t.err>2?1100:480)}
function tyEnd(){TY.st='end';TY.calm=false;const n=TY.ok+TY.ko,pc=Math.round(TY.ok/Math.max(1,n)*100),k=tyQK(TY.def.id);PQB[k]=Math.max(PQB[k]||0,pc);LS.set('pq',PQB);tySnd('end');
  const mn=TY.t0?(performance.now()-TY.t0)/60000:0;TY.res={pc,cpm:mn?Math.round(TY.keys/mn):0,tm:mn?Math.round(mn*60):0};TY.t=null;tyUI()}
function tyWord(fin){const t=TY.t,lv=TY.lv;let w='';
  for(let k=0;k<t.w.length;k++){const c=t.w[k],h=c===' '?' ':esc(c);if(k<t.pos)w+=`<b>${h}</b>`;else if(!tyL(c))w+=lv==='free'?'':`<i>${h}</i>`;
    else if(lv==='guide')w+=`<i${k===t.pos&&!fin?' class="cur"':''}>${h}</i>`;else if(lv==='mask')w+=`<i class="dot${k===t.pos&&!fin?' cur':''}">${k===0?h:'•'}</i>`;else{if(!fin)w+='<i class="cur"> </i>';break}}
  return w}
const TYLV={guide:'Recopie',mask:'Complète',free:'De mémoire'};
const TYI={x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',on:'<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',off:'<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 10l5 5M21 10l-5 5"/></svg>'};
function tySubl(it){const m=it.part&&it.part.sys.id==='muscles'&&ficheOf(it.part);const a=m&&FLD.map(x=>[x[1],m[x[0]]]).find(x=>/action/i.test(x[0])&&x[1]);return(LA(it.la)?`<em>${esc(it.la)}</em>`:'')+(a?`<span>${esc(a[1])}</span>`:'')}
function tyPaint(fin){if(!TY.t)return;const t=TY.t,it=TY.items[t.i],n=TY.order.length;
  $('#ty .tyLab').textContent=TYLV[TY.lv];$('#ty .tyPr i').style.transform=`scaleX(${(TY.cur+(fin?1:0))/n})`;$('#ty .tyN').textContent=(TY.cur+1)+' / '+n;
  const w=$('#ty .tyW');w.className='tyW '+TY.lv+(fin?t.err>2?' bad':' good':'')+(t.w.length>26?' lg':'');w.innerHTML=tyWord(fin);
  $('#ty .tySub').innerHTML=fin&&t.err>2?`C'était <b>${esc(it.fr)}</b>, il reviendra à la fin`:TY.lv==='free'&&!fin?(t.err?`<span>${t.err} faute${t.err>1?'s':''}</span>`:'&nbsp;'):tySubl(it)||'&nbsp;';
  $$('#ty .tyKb .nx').forEach(b=>b.classList.remove('nx'));if(!fin&&TY.lv!=='free'&&t.pos<t.w.length){const b=tyKeyEl(TY.lv==='guide'||t.pos===0?t.w[t.pos]:'');if(b)b.classList.add('nx')}}
// touche du clavier dessiné correspondant à un caractère
function tyKeyEl(c){if(!c)return null;const l=c.toLowerCase();return $(`#ty .tyKb [data-k="${/[éèçà]/.test(l)?{'é':'é2','è':'è7','ç':'ç9','à':'à0'}[l]:/[a-z]/.test(tyF(l))?tyF(l):''}"]`)||[...$$('#ty .tyKb [data-k]')].find(b=>b.dataset.k.length===2&&b.dataset.k.includes(l))}
function tyUI(){const el=$('#ty'),d=TY.def,n=TY.items.length;el.classList.add('on');el.dataset.st=TY.st;TY.stg=null;
  const kb=`<div class="tyKb">${TYK.map((r,j)=>`<div class="r r${j}">${r.map(k=>k[0]==='*'?k==='*espace'?'<button class="sp" data-ty="hint">un indice</button>':`<i class="${k.slice(1)}">${{tab:'tab',verr:'verr',maj:'maj'}[k.slice(1)]}</i>`:`<button data-k="${esc(k)}">${k.length>1?`<small>${esc(k[1])}</small>${esc(k[0])}`:k}</button>`).join('')}${j===1?'<button class="ent" data-ty="skip">passer</button>':''}</div>`).join('')}</div>`;
  const top=`<div class="tyTop"><button data-ty="quit" title="Quitter (Échap)">${TYI.x}</button><div class="tyMid"><b>${esc(d.title)}</b><div class="tyPr"><i></i></div></div><span class="tyN"></span><button data-ty="snd" title="Son du clavier">${TY.snd?TYI.on:TYI.off}</button></div>`,stg='<div class="tyStage"></div>';
  if(TY.st==='start')el.innerHTML=top+stg+`<div class="tyTxt in"><div class="tyW tyBig">Écris-les pour les retenir</div><div class="tySub"><span>${n} ${d.bone?'reliefs':'structures'}. La partie bleue change à chaque mot.</span></div>
    <div class="tyMd">${[['learn','Apprendre','Recopier, compléter, puis écrire de mémoire'],['free','Se tester','Directement de mémoire, une fois chacun']].map(([k,a,b])=>`<button data-tl="${k}" class="${TY.md===k?'on':''}"><b>${a}</b><small>${b}</small></button>`).join('')}</div><button class="tyGo" data-ty="go">Commencer</button></div>`;
  else if(TY.st==='end'){const r=TY.res,er=[...TY.errs].map(i=>TY.items[i].fr);el.innerHTML=top+stg+`<div class="tyTxt in tyEnd"><div class="tyW tyBig">${r.pc===100?'Sans une faute':r.pc>=80?'Presque tout est su':r.pc>=50?'La moitié est acquise':'À reprendre'}</div><div class="tySt"><span><b>${r.pc} %</b>sans faute</span><span><b>${Math.floor(r.tm/60)}:${String(r.tm%60).padStart(2,'0')}</b>de frappe</span>${r.cpm?`<span><b>${r.cpm}</b>lettres / min</span>`:''}</div>${er.length?`<div class="tyErr">À revoir : ${er.map(esc).join(', ')}</div>`:''}<div class="tyBtns">${er.length?'<button class="tyGo" data-ty="errs">Reprendre les erreurs</button><button data-ty="again">Tout recommencer</button>':'<button class="tyGo" data-ty="again">Recommencer</button>'}<button data-ty="nav">Autres quiz</button></div></div>`}
  else el.innerHTML=top+stg+`<div class="tyTxt in"><div class="tyLab"></div><div class="tyW"></div><div class="tySub"></div></div>`+kb;
  if(TY.st==='run')tyPaint()}
function tyKb(c){}
function tyKbFlash(c,k){const b=tyKeyEl(c);if(!b)return;b.classList.remove('g','r');b.classList.add(k);clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove(k),150)}
$('#ty').addEventListener('pointerdown',e=>{const k=e.target.closest('[data-k]');if(k){e.preventDefault();const o=k.dataset.k,w=TY.t&&TY.t.w[TY.t.pos]||'',m=[...o].find(c=>tyF(c)===tyF(w));tyKey(m||o[o.length-1]);return}
  const b=e.target.closest('button');if(b){e.preventDefault();const a=b.dataset.ty,l=b.dataset.tl;
    if(l){TY.md=l;LS.set('tymd',l);tyPlan();$$('#ty [data-tl]').forEach(x=>x.classList.toggle('on',x===b));return}
    if(a==='quit')tyQuit(true);else if(a==='snd'){TY.snd=!TY.snd;LS.set('tysnd',TY.snd);b.innerHTML=TY.snd?TYI.on:TYI.off}
    else if(a==='go'){tySnd('swish');TY.st='run';tyUI();tyBegin()}else if(a==='hint')tyHint();else if(a==='skip')tySkip();
    else if(a==='again')tyStart(TY.def);else if(a==='nav')tyQuit(true);
    else if(a==='errs'){const d=TY.def,ix=[...TY.errs];tyStart(d.bone?Object.assign({},d,{id:d.id+'|err',title:d.title+' · erreurs',lm:ix.map(i=>d.lm[i])}):Object.assign({},d,{id:d.id+'|err',title:d.title+' · erreurs',parts:ix.map(i=>TY.items[i].part)}))}
    return}
  TY.drag={x:e.clientX,y:e.clientY,yaw:TY.yaw,pitch:TY.pitch};TY.calm=true;try{e.target.setPointerCapture(e.pointerId)}catch{}});
$('#ty').addEventListener('pointermove',e=>{const d=TY.drag;if(!d)return;TY.yaw=d.yaw+(e.clientX-d.x)*.009;TY.pitch=THREE.MathUtils.clamp(d.pitch+(e.clientY-d.y)*.006,-.7,.7)});
addEventListener('resize',()=>{TY.stg=null});addEventListener('pointerup',()=>{if(TY.drag){TY.drag=null;TY.sway=0}});
addEventListener('keydown',e=>{if(!TY.on)return;if(e.metaKey||e.ctrlKey)return;const k=e.key;
  if(k==='Escape'){e.preventDefault();tyQuit(true);return}
  if(TY.st==='start'&&(k==='Enter'||k===' ')){e.preventDefault();tySnd('swish');TY.st='run';tyUI();tyBegin();return}
  if(TY.st==='end'&&k==='Enter'){e.preventDefault();tyStart(TY.def);return}
  if(k==='Tab'){e.preventDefault();tyHint();return}if(k==='Enter'){e.preventDefault();tySkip();return}
  if(k.length===1){e.preventDefault();tyKey(k)}});
window.__atlas={openView,AVL,goHome,barUI,pqGo,pqDist,pqUpdatePins,stopTw(){tw=null},ground,qdPlay,pqView,ctxOf,regParts,uniq,NREG,showSet,pbox,pkey,title,lmKey,pqAnswer,pqStart0:0,qdOf,catDefs,PQB,PQTR,TY,soloSys,setClip,setExplode,BAT,setBat,CFG,applyCfg,tyStart,renderer,scene,THREE,parts,SYS,S,LM,Q,PQ,NAV,CAT,camera,controls,select,isolate,openLm,openIns,setSys,MEM,LOG,SUSP,CONF,PROG,LEG,legSet,dailyStart,studyStart,sesStart,itemOf,judge,musFr,get MUS(){return MUS},setKeys,quizAnswer,quizNext,nvOf,nvPart,learn,keyLabel,factOpts,compareView,linkNerve,openKey,stOf,invalidate,pqStart,navOpen,quizSets,grpOf,SYSID,get CURV(){return CURV}};
