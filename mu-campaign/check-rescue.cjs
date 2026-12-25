/* 以游戏本身的投影、路网、人物和救护代码绘制。独立画布不改玩家存档。
   运行 node mu-campaign/check-rescue.cjs，测试依赖 Playwright。 */
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
async function run(){
 const browser=await chromium.launch({headless:true,...(fs.existsSync(edge)?{executablePath:edge}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1160,height:790}});
  for(const file of ['atlas.js','town.js','folk.js','rescue.js'])await page.addScriptTag({path:path.resolve(__dirname,file)});
  const data=await page.evaluate(()=>{
   const world=MuAtlas.generate(41873),cell=world.cells[24],seed=(Math.imul(cell.id+1,31337)^world.seed)>>>0;
   const scene={town:MuTown.plan(seed,cell,2,true,3,()=>false)};
   const record={id:cell.id,seed,attack:0,defense:1,
    casualties:Array.from({length:6},(_,i)=>({id:6+i,side:i%2,slot:i,at:0,fatal:i%2===1,magic:i<2,duration:30}))};
   const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true});
   const people=(t,west=false)=>MuRescue.people(scene,record,t,cell,west);
   canvas.width=420;canvas.height=200;
   const before=JSON.stringify(record);
   const check=(ok,why)=>{if(!ok)throw new Error(why)};
   const hashes=new Set(),jobs=new Set();
   const initial=people(0),names=initial.map(p=>p.name).join('/'),keys=initial.map(p=>p.key).join('/');
   check(new Set(initial.map(p=>p.key)).size===6,'同地多人跟随键冲突');
   check(!people(-1).length&&!people(30).length,'受伤时间边界有残留');
   check(!MuRescue.people(scene,null,12,cell,false).length,'无战事的地块出现伤员');
   for(let tick=0;tick<300;tick++){
    const t=tick/10,group=people(t),reverse=people(t,true);
    // 复现 41873 种子第 24 区的粮仓，主街和下街之间不能横穿屋顶。
    for(const [j,a] of group.entries()){
     check(j<3?a.y<449&&a.y>415:a.y>491&&a.y<514,'担架偏离真实街道');
    }
    check(group.length===6&&names===group.map(p=>p.name).join('/'),'人名漂移');
    check(keys===group.map(p=>p.key).join('/'),'跟随键漂移');
    for(const [i,p] of group.entries()){
     const q=reverse[i];
     check(p.casualty&&p.job&&p.task&&p.hitW>0&&p.hitH>0,'缺少命中或人物信息');
     check(Math.abs(p.x+q.x-1200)<1e-6&&p.y===q.y&&p.dir===-q.dir,'西岸镜像错位');
     check(p.x>80&&p.x<1120&&p.y>70&&p.y<820,'伤员超出地块');
     for(const other of group.slice(0,i)){
      check(Math.hypot(p.x-other.x,p.y-other.y)>27,'救护队重叠');
     }
     if(tick){
      const prev=people(t-.1)[i];
      check(Math.hypot(p.x-prev.x,p.y-prev.y)<2,'受伤或后送瞬移');
     }
     jobs.add(p.job);
    }
   }
   // 着重核验躯干和关节的连续性，以及抬杆时二人和伤员共享刚性高度。
   const base=MuFolk,poses=[];
   window.MuFolk={...base,field(ctx,o){poses.push(o);base.field(ctx,o)}};
   function frame(t,i=0,op={}){
    poses.length=0;
    c.clearRect(0,0,420,200);c.save();c.translate(210,172);c.scale(3.6,3.6);
    const start=c.getTransform().toString();
    MuRescue.draw(c,{...people(t)[i],...op},t);
    check(c.getTransform().toString()===start&&c.globalAlpha===1,'救护渲染污染后续绘图');
    c.restore();
    for(const pose of poses){
     check([...pose.feet.flat(),...pose.hands.flat(),...pose.hip,pose.tilt].every(Number.isFinite),'肢体坐标无效');
    }
    const pixels=c.getImageData(0,0,420,200).data;
    let h=0,count=0;
    for(let k=3;k<pixels.length;k+=4){
     if(pixels[k])count++;
     h=(Math.imul(h,31)^(pixels[k]+pixels[k-1]*256))|0;
    }
    check(count>450,'伤员没有实际绘制');
    return h;
   }
   for(const t of [.45,1.16,4.7,5.8,7.6,8.57,10.3,12,14.63,15.4,16.5,17.86,18.18,22.1,26.6,27.78,29.22]){
    const hash=frame(t);
    hashes.add(hash);
    check(hash===frame(t),'暂停或返回同一时刻，动作发生变化');
    const patient=poses.at(-1);
    check(!patient.medic,'伤员与医护角色混淆');
    if(t===5.8)check(patient.hip[1]>-15&&patient.feet[1][0]<-8,'未半跪');
    if(t===8.57)check(patient.tilt< -1.2&&patient.hip[1]>-8,'未倒地');
    if(t===12)check(poses.length===2&&poses[0].medic,'医护未施救');
    if(t>16.4&&t<25){
     const [rear,front]=poses;
     check(rear.medic&&front.medic&&poses.length===3,'需要两人抬运');
     check(rear.hands[1][1]===front.hands[1][1]&&patient.hip[1]<-24,'抬杆与伤员高度不一致');
     check(rear.feet[0][0]!==front.feet[0][0],'担架两端必须交替迈步');
    }
    if(t===29.22)check(patient.hip[1]<-19,'获救后未站起');
   }
   check(frame(12)!==frame(12,0,{magic:false}),'救护法术无表现');
   check(frame(29.1)!==frame(29.1,0,{fatal:true}),'生还和阵亡表现相同');
   check(poses.at(-1).hip[1]>-8,'阵亡后不应站起');
   check(JSON.stringify(record)===before,'渲染修改主机记录');
   return {poses:hashes.size,stages:jobs.size,groups:initial.length};
  });
  assert.equal(data.poses,17);
  assert.equal(data.stages,7);
  assert.equal(data.groups,6);
  console.log('通过　伤员跛行、半跪倒地、战地救护、双人举担架、恢复或阵亡、六组并发及西岸镜像',data);
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
