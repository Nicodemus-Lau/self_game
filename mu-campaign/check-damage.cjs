/* 隔离画布测试战损轮廓、动态效果、修缮与原始地形。不会改写存档或图集。 */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
async function run(){
 const browser=await chromium.launch({headless:true,...(fs.existsSync(edge)?{executablePath:edge}:{}),args:['--disable-gpu']});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:720},reducedMotion:'reduce'});
  const file=process.argv.includes('--source')?'index.html':'../穆大陆三大战役-RTS.html';
  /* 本地 file 页面不能读取采用外置素材的像素。让测试浏览器在同一虚拟源中
     直接读取磁盘的页面和素材，不启动网络服务，也不放宽浏览器安全设置。 */
  await page.route('http://mu.test/**',route=>{
   const name=decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
   const asset=name==='game.html'?path.resolve(__dirname,file):path.resolve(__dirname,path.basename(name));
   return fs.existsSync(asset)?route.fulfill({path:asset}):route.abort();
  });
  await page.goto('http://mu.test/game.html');
  await page.waitForFunction(()=>MuValley.ready());
  const {summary,preview}=await page.evaluate(mode=>{
   const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
   const world=MuAtlas.generate(1),s=MuNation.create(world),n=s.nations[0],id=n.capital;
   const cell=world.cells[id],seed=(Math.imul(id+1,31337)^world.seed)>>>0;
   Object.assign(n,{stage:2,stageAt:[0,0,0],skills:Array.from({length:9},(_,i)=>i),tech:Array.from({length:13},(_,i)=>i)});
   const model=MuDistrictMotion.progress(n,seed,400,true);
   const ground=canvas(1200,840);
   const scene=MuValley.make(ground.getContext('2d'),seed,cell,0,true,2,world,2,cell.x<world.width/2);
   const hall=scene.props.find(p=>p.role==='hall'),gate=scene.props.find(p=>p.a===0&&p.role==='gate');
   const forge=scene.props.find(p=>p.role==='forge'),house=scene.props.find(p=>p.role==='home');
   const mill=scene.props.find(p=>p.role==='mill');
   const icons=[hall,gate,forge,house,mill],board=canvas(7*193,6*183);
   const b=board.getContext('2d');b.fillStyle='#4c5735';b.fillRect(0,0,board.width,board.height);
   const frame=canvas(1200,840),ctx=frame.getContext('2d',{willReadFrequently:true});
   const record=(amount,peak=amount)=>{
    const all=v=>Object.fromEntries(['wall','granary','forge','homes','hall'].map(k=>[k,v]));
    return {id,seed,first:394,last:399,damage:all(amount),peak:all(peak)};
   };
   const draw=(amount,t=400,peak=amount,staticOnly=true)=>{
    const data=MuDamage.prepare(scene,record(amount,peak),model,t);
    const base=[...scene.props];
    if(!staticOnly){
     base.push(...MuDistrictMotion.layers(scene,model,t,data.broken),...data.layers);
     ctx.drawImage(ground,0,0);
    }else ctx.clearRect(0,0,1200,840);
    for(const p of base.sort((a,b)=>a.y-b.y)){
     ctx.save();
     if(!data.sprite(ctx,p))MuDistrictMotion.sprite(ctx,p,model,t,1);
     ctx.restore();
    }
    const bytes=ctx.getImageData(0,0,1200,840).data;
    let hash=0;for(let j=0;j<bytes.length;j+=41)hash=Math.imul(hash,31)+bytes[j]|0;
    return {hash,data};
   };
   const isolated=(item,data,t=400)=>{
    const sample=canvas(190,180),g=sample.getContext('2d',{willReadFrequently:true});
    g.translate(95,153);
    const f=135/Math.max(item.w,item.h);g.scale(f,f);g.translate(-item.x,-item.y);
    if(!data.sprite(g,item))MuDistrictMotion.sprite(g,item,model,t,1);
    return sample;
   };
   const count=(img,x,y,w,h)=>{
    const bytes=img.getContext('2d').getImageData(x,y,w,h).data;
    let n=0;for(let p=3;p<bytes.length;p+=4)if(bytes[p]>100)n++;
    return n;
   };
   const stages=[0,15,33,59,92],hashes=[],roof=[],gateSpan=[],breaches=[];
   const old=JSON.stringify(s);
   /* 直接检测同一墙段缺口中部的透明像素。只核对破损标志会漏掉
      “墙还在、上面多了一堆碎石”的错误。 */
   const example=MuDamage.prepare(scene,record(92),model,400);
   const strip=[...example.broken].find(p=>p.rampart).rampart.strip;
   const section=data=>{
    const sample=canvas(32,48),g=sample.getContext('2d',{willReadFrequently:true});
    g.translate(16-strip.center[0],36-strip.center[1]);
    for(const p of scene.props)if(p.rampart?.strip===strip&&!data.sprite(g,p))p.wall(g);
    return count(sample,14,16,4,10);
   };
   const intact=section(MuDamage.prepare(scene,null,model,400)),opening=section(example);
   const visible=MuDistrictMotion.layers(scene,model,400).length;
   let closed=0;
   for(const [i,value] of [...stages,61,0].entries()){
    const {hash,data}=draw(value,i>4?412:400,i>4?92:value);
    hashes.push(hash);
    breaches.push([...data.broken].filter(p=>p.rampart).length);
    if(i===4)closed=MuDistrictMotion.layers(scene,model,400,data.broken).length;
    for(const [j,item] of icons.entries()){
     const img=isolated(item,data);
     b.drawImage(img,193*i,183*j);
     if(item===hall)roof.push(count(img,16,0,158,80));
     if(item===gate)gateSpan.push(count(img,89,50,12,74));
    }
    const [x,y]=strip.center;
    for(const p of [...scene.props,...data.layers].sort((a,b)=>a.y-b.y)){
     if(!p.wall)continue;
     b.save();b.beginPath();b.rect(i*193,915,190,180);b.clip();
     b.translate(193*i+95,1025);b.scale(2.4,2.4);b.translate(-x,-y);
     if(!data.sprite(b,p))p.wall(b);
     b.restore();
    }
   }
   const start=draw(78,401,78,false).hash,later=draw(78,402,78,false).hash;
   const repaired=draw(0,418,78,false).data,back=draw(78,401,78,false).hash;
   /* 磨坊破损后不能留下悬空旋转的风帆，修复后旋转须恢复。 */
   const still=stages.slice(1).every(v=>{
    const loss=MuDamage.prepare(scene,record(v),model,400);
    return loss.broken.has(mill)&&isolated(mill,loss,400).toDataURL()===isolated(mill,loss,401).toDataURL();
   });
   const spinning=isolated(mill,repaired,418).toDataURL()!==isolated(mill,repaired,419).toDataURL();
   const summary={intact,opening,still,spinning,hashes,unique:new Set(hashes).size,roof,gateSpan,breaches,
    motion:start!==later,stable:start===back,closed,visible,restored:repaired.broken.size===0,
    clear:MuDamage.prepare(scene,null,model,100).broken.size===0,unchanged:JSON.stringify(s)===old,
    water:typeof scene.water==='function'&&!scene.water(hall.x,hall.y)};
   const preview=mode?(mode==='city'?frame:board).toDataURL('image/jpeg',.9):null;
   return {summary,preview};
  },process.env.MU_DAMAGE_PREVIEW);
  console.log(summary);
  if(preview)console.log(preview);
  assert.equal(summary.unique,7);
  assert.ok(summary.intact>35&&summary.opening===0);
  assert.ok(summary.roof[0]>summary.roof[2]&&summary.roof[2]>summary.roof[3]&&summary.roof[3]>summary.roof[4]);
  assert.ok(summary.gateSpan[0]>500&&summary.gateSpan[3]<80&&summary.gateSpan[4]<80);
  assert.ok(summary.breaches[4]>summary.breaches[1]&&summary.breaches[1]>0);
  assert.ok(summary.closed<summary.visible);
  for(const key of ['still','spinning','motion','stable','restored','clear','unchanged','water'])assert.ok(summary[key],key);
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
