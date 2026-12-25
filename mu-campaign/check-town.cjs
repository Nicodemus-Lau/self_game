/* 城镇规划浏览器回归。实际绘制种子 1 的每个地块，用该地的海岸与河网
   检查三种城市阶段的道路和落脚点。测试只在隔离的浏览器页运行。 */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
async function run(){
 const br=await chromium.launch({headless:true,...(fs.existsSync(edge)?{executablePath:edge}:{}),args:['--disable-gpu']});
 try{
  const page=await br.newPage();
  const file=process.argv.includes('--source')?'index.html':'../穆大陆三大战役-RTS.html';
  await page.goto(pathToFileURL(path.resolve(__dirname,file)).href);
  await page.waitForFunction(()=>MuValley.ready());
  const result=await page.evaluate(()=>{
   const world=MuAtlas.generate(1),plan=MuTown.plan;
   const failures=[],c=document.createElement('canvas');
   c.width=1200;c.height=840;
   const ctx=c.getContext('2d');
   let plans=0;
   /* 仅替换测试页的入口，复用铺地时传入的水陆判定，避免另写一份河岸算法。 */
   MuTown.plan=(seed,cell,stage,capital,age,wet)=>{
    const selected=plan(seed,cell,stage,capital,age,wet);
    for(const city of [selected,plan(seed,cell,1,false,1,wet),plan(seed,cell,2,true,3,wet)]){
     plans++;
     const fail=reason=>failures.push([cell.id,city.city,city.fort,reason]);
     if(!city.fields.length)fail('缺少农田');
     if(city.fort&&city.gates.length!==3)fail('城门数量');
     if(city.fort&&city.wall.some(([x,y])=>wet(x,y)))fail('城墙落入水面');
     if(city.sites.some(p=>wet(p.x,p.y)))fail('建筑脚点落入水面');
     const plots=city.sites.filter(s=>!['gate','tower'].includes(s.role)&&s.a!==1);
     for(const road of city.roads){
      for(let j=0;j<=25;j++){
       const p=MuTown.at(road,j/25);
       if(wet(p.x,p.y)){fail('路面入水 '+road.a+' '+road.b);break}
       // 图片含有屋檐的透视范围，只检查底边向内的建筑基座。
       if(plots.some(s=>Math.abs(s.x-p.x)<s.w*.29&&p.y<s.y-1&&p.y>s.y-s.w*.19)){
        fail('住宅基座占道 '+road.a+' '+road.b);break;
       }
      }
     }
     for(const walk of [...city.workers,city.patrol,city.battle]){
      if(!Number.isFinite(walk.total)||walk.total<=0)fail('无效行程');
      for(let i=1;i<walk.points.length;i++){
       const a=walk.points[i-1],b=walk.points[i];
       if(!city.roads.some(r=>r.points.includes(a)&&r.points.includes(b)))fail('离开路网');
      }
     }
    }
    return selected;
   };
   for(const cell of world.cells){
    const seed=(Math.imul(cell.id+1,31337)^world.seed)>>>0;
    MuValley.make(ctx,seed,cell,0,true,1,world,2,cell.x<world.width/2);
   }
   return {cells:world.cells.length,plans,failures};
  });
  assert.equal(result.plans,result.cells*3);
  assert.deepEqual(result.failures,[]);
  console.log('通过　'+result.cells+' 个地块，'+result.plans+' 份规划，城门、道路、建筑脚点、田地和行人路线');
 }finally{await br.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
