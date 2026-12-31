import {chromium} from 'playwright';import fs from 'fs';
export async function open({w=1280,h=800,touch=false,cfg=null,q=''}={}){
 const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block',hasTouch:touch,isMobile:touch,deviceScaleFactor:1});const p=await c.newPage();p.errs=[];p.setDefaultTimeout(60000);
 p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errs.push(m.text())});
 await c.route('https://cdn.jsdelivr.net/npm/**',r=>{const u=r.request().url().replace('https://cdn.jsdelivr.net/npm/','').split('?')[0].replace(/^(three|three-mesh-bvh)@[^/]+/,'$1');const f='/home/claude/tools/node_modules/'+u;if(fs.existsSync(f))r.fulfill({path:f,contentType:f.endsWith('.wasm')?'application/wasm':'text/javascript',headers:{'access-control-allow-origin':'*'}});else r.abort()});
 if(cfg)await c.addInitScript(x=>{if(!localStorage.getItem('atlas.cfg'))localStorage.setItem('atlas.cfg',JSON.stringify(x))},cfg);
 await p.goto('http://localhost:8150/'+q);await p.waitForFunction(()=>window.__atlas&&__atlas.SYSID.squelette.state==='ready',null,{timeout:180000});return{b,p}}
