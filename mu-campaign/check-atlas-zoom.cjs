/* 隔离画布检查三种界面密度、同一镜头的可逆缩放和球面采样。
   只读本地地图与模拟脚本，不加载真实玩家的存档或联机页面。 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
async function run(){
 const browser=await chromium.launch({headless:true,...(fs.existsSync(edge)?{executablePath:edge}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:720}});
  await page.setContent('<style>*{margin:0}canvas{width:1100px;height:720px}</style><main data-hud="visible"><canvas></canvas></main>');
  for(const file of ['atlas.js','nation.js'])await page.addScriptTag({path:path.resolve(__dirname,file)});
  const report=await page.evaluate(async()=>{
   const w=MuAtlas.generate(1),s=MuNation.create(w),home=w.capitals[0],adj=w.cells[home].near[0];
   const canvas=document.querySelector('canvas'),root=canvas.parentElement,c=canvas.getContext('2d');
   const scene=MuAtlas.create(canvas),v={selected:home,hover:-1,me:0,level:1,mapZoom:1,globeZoom:1};
   let labels=0,frames=0;
   const original=c.fillText.bind(c),gradient=c.createLinearGradient.bind(c);
   c.fillText=(...args)=>{labels++;original(...args)};
   c.createLinearGradient=(...args)=>{frames++;return gradient(...args)};
   const samples=[],proto=CanvasRenderingContext2D.prototype,put=proto.putImageData;
   proto.putImageData=function(data,...args){
    if(data.width===data.height)samples.push(data.width);
    return put.call(this,data,...args);
   };
   const draw=(ms=s.time*1000)=>{labels=frames=0;scene.draw(w,s,v,ms)};
   const drift=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
   const screen={x:550,y:360};
   let misses=0,globeError=0,mapError=0;
   draw();
   const normal={labels,frames};
   const focus=scene.point(adj);
   scene.anchor(focus.x,focus.y);
   for(const z of [1.07,1.19,1.72,2.5,3.8,2.2,.6,1]){
    v.mapZoom=z;draw();
    mapError=Math.max(mapError,drift(focus,scene.point(adj)));
    if(scene.hit(focus.x,focus.y)!==adj)misses++;
   }
   v.mapZoom=.65;draw();
   const far=labels;
   v.mapZoom=1;root.dataset.hud='rail';draw();
   const compact={labels,frames};
   root.dataset.hud='hidden';draw();
   const hidden={labels,frames};
   scene.drag(-27,15);draw();
   const pan=drift(scene.point(adj),{x:focus.x-27,y:focus.y+15});
   scene.center(home);draw();
   mapError=Math.max(mapError,drift(screen,scene.point(home)));
   // 让各地开始经营，而后核对暂停时的近景画面和离开地块再回来的结果。
   for(let i=0;i<304;i++)MuNation.tick(s,w,[0]);
   scene.center(home);v.mapZoom=3;draw();
   await new Promise(resolve=>setTimeout(resolve,185));draw();
   const hash=()=>{
    const pixels=c.getImageData(0,0,canvas.width,canvas.height).data;
    let a=0;
    for(let i=0;i<pixels.length;i+=37)a=Math.imul(31,a)+pixels[i]|0;
    return a;
   };
   const first=hash();
   scene.center(adj);draw();scene.center(home);draw();
   const back=hash();draw(s.time*1000+890);
   const moving=hash();
   root.dataset.hud='rail';v.level=0;draw();scene.center(home);draw();
   globeError=Math.max(globeError,drift(screen,scene.point(home)));
   const target=scene.point(adj);
   scene.anchor(target.x,target.y);
   for(const z of [1.12,1.46,1.95,1.66,1,.85,1]){
    v.globeZoom=z;draw();
    globeError=Math.max(globeError,drift(target,scene.point(adj)));
    if(scene.hit(target.x,target.y)!==adj)misses++;
   }
   scene.drag(-24,11);draw();scene.center(home);draw();
   globeError=Math.max(globeError,drift(screen,scene.point(home)));
   await new Promise(resolve=>setTimeout(resolve,190));
   draw();
   root.dataset.hud='hidden';draw();
   const frozen=hash(),before=samples.length;
   for(let i=0;i<6;i++)draw();
   const still=hash(),extra=samples.length-before;
   draw(s.time*1000+1750);
   const clouds=hash(),last=samples.at(-1);
   draw();const restored=hash();
   return {mapError,globeError,pan,misses,hidden,normal,far,compact,first,back,moving,samples,extra,frozen,still,clouds,restored,last};
  });
  assert.equal(report.misses,0);
  assert.ok(report.mapError<.01&&report.globeError<.01&&report.pan<.01);
  assert.ok(report.normal.labels>report.far&&report.normal.frames>0);
  assert.ok(report.compact.labels>0&&report.compact.frames===0);
  assert.deepEqual(report.hidden,{labels:0,frames:0});
  assert.equal(report.first,report.back);
  assert.notEqual(report.first,report.moving);
  assert.ok(report.samples.includes(288)&&Math.max(...report.samples)<=1024);
  assert.equal(report.extra,0);
  assert.equal(report.frozen,report.still);
  assert.equal(report.frozen,report.restored);
  assert.notEqual(report.frozen,report.clouds);
  assert.equal(report.last,288,'只重采样独立云层');
  console.log('通过　国家和地球仪连续缩放、拖动、命中、海岸与云层连续运动、暂停和视野恢复、分级标注与静止缓存',report);
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
