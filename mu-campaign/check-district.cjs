/* 只创建隔离的测试画布，验证真实地图的邻区、渲染时钟和技术门槛。 */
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
  if(process.argv.includes('--source')&&!await page.evaluate(()=>Boolean(window.MuDistrictMotion)))await page.addScriptTag({path:path.join(__dirname,'district-motion.js')});
  const data=await page.evaluate(()=>{
   const w=MuAtlas.generate(1),s=MuNation.create(w),n=s.nations[0],id=n.capital;
   const seed=(Math.imul(id+1,31337)^w.seed)>>>0;
   const cv=document.createElement('canvas');
   cv.style='position:fixed;inset:0;z-index:9999;width:1080px;height:720px;display:block';
   document.body.append(cv);
   const d=MuDistrict.create(cv),v={selected:id},m=MuDistrictMotion;
   const draw=(t,i=id)=>{v.selected=i;d.draw(w,s,v,t)};
   const hash=()=>{
    const a=cv.getContext('2d').getImageData(0,0,1080,720).data;
    let h=0;for(let i=0;i<a.length;i+=97)h=Math.imul(h,31)+a[i]|0;
    return h;
   };
   draw(0);
   const near=d.neighbors(w,id),p=near[0],edge=d.drag(-p.dx*6000,-p.dy*6000);
   draw(1,edge);
   const tr=cv.getContext('2d').getTransform();
   const fallback=Math.abs(p.dx)>Math.abs(p.dy)?
    Math.abs(p.dx>0?tr.e:tr.e+1200*tr.a-1080)<.01:
    Math.abs(p.dy>0?tr.f:tr.f+840*tr.a-720)<.01;
   const reciprocal=d.neighbors(w,edge).find(q=>q.id===id);
   Object.assign(n,{stage:0,industry:70,skills:[0,1,2,3,4,5,6,7,8],tech:[],stageAt:[0,120,300],skillAt:[10,20,30,140,170,220,40,250,260]});
   d.enter();draw(120);const old=hash();
   n.stage=1;draw(120);const pause=hash();
   draw(134);const pending=hash();
   draw(200);const farm=hash();
   n.stage=2;n.tech=Array.from({length:13},(_,i)=>i);n.techAt=n.tech.map(()=>315);
   const snapshot=JSON.stringify(s);
   draw(300);draw(330);draw(400);
   const city=hash(),people=JSON.stringify(d.people());
   draw(403);const later=hash();
   draw(404,edge);d.enter();draw(400);const back=hash(),returned=JSON.stringify(d.people());
   const noWeave=m.progress({...n,skills:[],tech:[]},seed,400,true);
   const learned=m.progress(n,seed,400,true);
   const looms=new Set(Array.from({length:64},(_,i)=>m.progress({...n,tech:[]},i,400,false).loom));
   const wet={water:(x,y)=>x>100&&x<900&&y>100&&y<150};
   const channel=m.shipRoute(wet,{x:160,y:124});
   const valid=channel&&Array.from({length:41},(_,j)=>wet.water(channel.x+channel.u*channel.len*j/40,channel.y+channel.v*channel.len*j/40)).every(Boolean);
   return {edge,fallback,expected:p.id,reverse:!!reciprocal,old,pause,pending,farm,city,later,back,stable:people===returned,unchanged:snapshot===JSON.stringify(s),
    absent:!noWeave.loom&&!noWeave.ship&&!noWeave.cart,visible:learned.loom&&learned.ship&&learned.cart,variants:looms.size,valid};
  });
  console.log(data);
  assert.equal(data.edge,data.expected);assert.ok(data.reverse);
  assert.equal(data.old,data.pause);assert.notEqual(data.pending,data.old);assert.notEqual(data.farm,data.pending);
  assert.notEqual(data.city,data.later);assert.equal(data.city,data.back);
  assert.equal(data.variants,2);
  for(const k of ['fallback','stable','unchanged','absent','visible','valid'])assert.ok(data[k],k);
  if(process.env.MU_DISTRICT_PREVIEW)await page.screenshot({path:process.env.MU_DISTRICT_PREVIEW});
  /* 只读取当前画布的实际变换矩阵，检查鼠标锚点和换区位置，
     不依赖镜头对象的私有字段。手工时钟让动画验证不受机器帧率影响。 */
  await page.emulateMedia({reducedMotion:'no-preference'});
  const camera=await page.evaluate(()=>{
   const w=MuAtlas.generate(1),s=MuNation.create(w),id=s.nations[0].capital;
   const cv=document.createElement('canvas');
   cv.style='position:fixed;inset:0;z-index:9999;width:1080px;height:720px;display:block';
   document.body.append(cv);
   let now=100;
   const real=performance.now;
   performance.now=()=>now;
   const d=MuDistrict.create(cv),v={selected:id,detailZoom:1},ctx=cv.getContext('2d');
   const draw=()=>d.draw(w,s,v,28);
   const pixel=(x=540,y=360)=>{
    const {a,e,f}=ctx.getTransform();
    return {x:(x-e)/a,y:(y-f)/a,k:a};
   };
   const hash=()=>{
    const a=ctx.getImageData(0,0,1080,720).data;
    let h=0;for(let i=0;i<a.length;i+=97)h=Math.imul(h,31)+a[i]|0;
    return h;
   };
   /* Edge 的 Canvas 矩阵以单精度返回，世界坐标反算误差低于千分之一像素。 */
   const eq=(a,b)=>Math.abs(a-b)<.001;
   draw();d.anchor(733,253);
   const point=pixel(733,253),base=pixel();
   const zoom=[1.08,1.36,1.89,2.5].every(z=>{
    v.detailZoom=z;draw();const p=pixel(733,253);
    return eq(p.x,point.x)&&eq(p.y,point.y)&&eq(p.k,base.k*z);
   });
   const row=d.neighbors(w,id).sort((a,b)=>Math.abs(b.dx)-Math.abs(a.dx))[0];
   const sign=Math.sign(row.dx),pos=pixel();
   const gap=(sign>0?1200-pos.x:pos.x)*pos.k-540;
   d.drag(-sign*gap,0);draw();
   const edge=pixel(),before=hash();
   d.drag(-sign*80,0);draw();const preview=hash();
   d.drag(sign*80,0);const cancelled=d.release();draw();const restored=hash();
   d.drag(-sign*55,0);draw();const rollback=d.release();now+=500;draw();
   const returned=hash();
   d.drag(-sign*204,0);draw();const released=d.release();
   v.selected=released;draw();const start=hash();
   now+=172;draw();const halfway=hash();
   now+=500;draw();const end=hash(),arrival=pixel();
   const tangent=p=>(p.y-360/p.k)/(840-720/p.k);
   const opposite=eq(arrival.x,sign>0?540/arrival.k:1200-540/arrival.k);
   const kept=eq(arrival.k,base.k*2.5)&&eq(tangent(arrival),tangent(edge));
   d.enter();v.selected=id;draw();
   const home=pixel(),reset=eq(home.x,600)&&eq(home.y,420);
   const col=d.neighbors(w,id).sort((a,b)=>Math.abs(b.dy)-Math.abs(a.dy))[0];
   v.selected=col.id;draw();now+=500;draw();
   const vertical=pixel(),north=eq(vertical.y,col.dy>0?360/vertical.k:840-360/vertical.k);
   d.enter();v.selected=id;draw();
   d.drag(-sign*(600*home.k-540+250),0);draw();d.release(true);now+=500;draw();
   const forced=eq(pixel().x,edge.x);
   performance.now=real;
   return {zoom,preview:before!==preview,cancelled:cancelled===undefined&&restored===before,
    rollback:rollback===undefined&&returned===before,committed:released===row.id,
    moving:new Set([start,halfway,end]).size===3,opposite,kept,reset,north,forced};
  });
  console.log(camera);
  for(const [key,value] of Object.entries(camera))assert.ok(value,key);
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
