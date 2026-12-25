/* 详细地图复用同一份地格、产业、驻防及战线。人物是抽样展现，镜头操作不修改国家状态。 */
(()=>{
'use strict';
const W=1200,H=840,tau=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const families='梁陶白黎简商陈程李穆郁顾谢方苏陆贺叶林温江徐秦余沈艾邵柳';
const given='明川 月白 子行 云砚 素禾 言 松 石青 遥 秋枫 迟 璐 星原 九歌 闻声 柏 霁 芷 柯 兰舟 望 砚清 东 迎春 星 临溪 岩 初夏 北 知远'.split(' ');
/* 一条小径从聚落出发，经过路口，抵达各自工作处。返回时沿原路负重，
   脚步按实际走过的路程计算，走到两端会短暂停下。 */
const foragers=[
 ['采集者','辨认浆果和根茎',525,449,441,442,339,465],
 ['猎手','沿林缘巡查兽径',559,367,456,405,307,370],
 ['石匠','收集石料，打制工具',536,399,468,418,361,435],
 ['守火人','照看营火',574,464,626,469,666,433],
 ['背篓人','运送口粮',533,487,650,502,805,466],
 ['草药师','采集药草',632,368,711,394,846,378]
];
function trip(path,t,cycle,row){
 const [job,task,x0,y0,x1,y1,x2,y2]=path;
 const l=Math.hypot(x1-x0,y1-y0),length=l+Math.hypot(x2-x1,y2-y1);
 const phase=(t%cycle)/cycle,back=phase>=.5;
 const u=clamp((back?1-phase:phase)*2.45-.075,0,1),dist=length*u;
 const [ax,ay,bx,by,k]=dist<l?[x0,y0,x1,y1,dist/l]:[x1,y1,x2,y2,(dist-l)/(length-l)];
 const walk=Math.min(1,u*20,(1-u)*20);
 return {job,task,x:ax+(bx-ax)*k,y:ay+(by-ay)*k+row*13,
  dir:(bx<ax?-1:1)*(back?-1:1),motion:walk,phase:dist*tau/32,carry:back};
}
/* 方位直接取大陆上相邻地格的重心连线；西岸的聚落镜像不改变地理方向。 */
function neighbors(world,id){
 const cell=world?.cells[id];
 if(!cell)return [];
 return cell.near.map(i=>{
  const p=world.cells[i],angle=Math.atan2(p.y-cell.y,p.x-cell.x);
  return {id:i,name:p.name,angle,dx:Math.cos(angle),dy:Math.sin(angle)};
 }).sort((a,b)=>a.angle-b.angle);
}
function create(canvas){
 const c=canvas.getContext('2d'),blend=document.createElement('canvas');
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 /* 只保留当前与邻区两张地表。过境后对调，立即回拖时无需再次生成地形。
    居民、运输和火焰始终由本帧的模拟时钟计算，缓存不包含动态对象快照。 */
 const panel=()=>({id:-1,back:document.createElement('canvas'),cache:'',people:[],watch:'',x:W/2,y:H/2,k:0});
 let main=panel(),spare=panel(),world,state,time,w=1,h=1,d=1,swipe=null,pivot=null,idle=null;
 const active=()=>swipe?.committed?spare:main;
 const current=()=>active().people.find(p=>p.key===active().watch);
 function focus(key){active().watch=key||'';return current()}
 function center(p,id){
  p.id=id;p.watch='';p.people=[];p.x=W/2;p.y=H/2;p.k=0;p.zoom=1;p.entrance=null;
 }
 function finish(){
  if(swipe?.committed){
   /* 即使系统关闭动画，第一帧也必须先放到正确的入境边界。 */
   spare.entrance=swipe;[main,spare]=[spare,main];
  }
  swipe=null;
 }
 function enter(){
  finish();center(main,-1);pivot=null;
  if(idle!==null)window.cancelIdleCallback?.(idle);
  idle=null;
 }
 function anchor(u,v){
  if(!Number.isFinite(u)||!Number.isFinite(v))return;
  if(swipe&&!swipe.committed)finish();
  active().watch='';pivot={u,v};
 }
 function hit(u,v){
  if(swipe)return;
  const {x,y,k,scene,people}=main;
  const a=x+(u-w/2)/k,b=y+(v-h/2)/k;
  const size=scene?.town?(scene.town.city? .64:.8):1;
  const hit=p=>Math.abs(a-p.x)<(p.hitW||Math.max(13,20*size))&&b>=p.y-(p.hitH||52*size)&&b<p.y+6;
  // 担架比普通行人宽。拥挤时优先点到伤员，避免落在身后经过的巡逻队上。
  const front=people.slice().reverse();
  return front.find(p=>p.casualty&&hit(p))||front.find(hit);
 }
 /* x、y 是镜头中心，限位以可见半宽、半高为界，缩小时不允许露出底色。
    归一化的是沿边位置，城市和荒野底图视距不同，仍能从同一相对高度入境。 */
 function limits(k){return {u:Math.min(W/2,w/(2*k)),v:Math.min(H/2,h/(2*k))}}
 function fraction(p){
  const {u,v}=limits(p.k);
  return {x:W-2*u>.01?(p.x-u)/(W-2*u):.5,y:H-2*v>.01?(p.y-v)/(H-2*v):.5};
 }
 function choose(dx,dy){
  let best,score=.38*Math.hypot(dx,dy);
  for(const p of neighbors(world,main.id)){
   const value=dx*p.dx+dy*p.dy;
   if(value>score){score=value;best=p}
  }
  return best;
 }
 function start(neighbor,horizontal,sign,distance,corner=false){
  center(spare,neighbor.id);pivot=null;main.watch='';
  const size=horizontal?w:h;
  swipe={neighbor,horizontal,sign,corner,part:clamp(distance/size,0,.96),start:fraction(main)};
 }
 /* 动画采用平滑的三次曲线；回弹在零点减速，跨区后留在入口附近。
    仅镜头用真实时间，暂停模拟也可以切区。 */
 function settle(goal){
  swipe.goal=goal;swipe.from=swipe.part;swipe.at=performance.now();
  swipe.duration=(goal?215:110)+(goal?175:225)*Math.abs(goal-swipe.part);
  swipe.committed=!!goal;
  if(reduced?.matches)finish();
 }
 function release(cancel=false){
  if(!swipe||swipe.committed||swipe.goal!==undefined)return;
  const span=swipe.horizontal?w:h;
  if(!cancel&&swipe.part*span>=clamp(span*.145,65,136))return swipe.neighbor.id;
  settle(0);
 }
 /* 靠近边缘时在浏览器空闲期预铺一个最接近拖动方向的候选区。
    只算静态底图；回到画面中央或改变目标后旧请求自动失效。 */
 function warm(dx,dy){
  if(!window.requestIdleCallback||idle!==null||Math.hypot(dx,dy)<1)return;
  const {u,v}=limits(main.k);
  const xGap=(dx>0?W-u-main.x:main.x-u)*main.k;
  const yGap=(dy>0?H-v-main.y:main.y-v)*main.k;
  if((!dx||xGap>180)&&(!dy||yGap>160))return;
  const p=choose(dx,dy);
  if(!p||p.id===spare.id)return;
  const origin=main.id;
  idle=window.requestIdleCallback(deadline=>{
   idle=null;
   if(swipe||main.id!==origin||deadline.timeRemaining()<9)return;
   center(spare,p.id);terrain(spare);
  });
 }
 /* 拖动地面与镜头方向相反。触及边界后只消费越界部分，反向时先撤回预览，
    多余位移再用于原区平移。大陆上没有陆邻的海岸不会被强行绕过。 */
 function drag(dx,dy){
  if(!main.k)return;
  if(swipe?.committed)finish();
  pivot=null;main.watch='';
  if(swipe){
   const {horizontal,sign,neighbor}=swipe,span=horizontal?w:h;
   const over=swipe.part*span-sign*(horizontal?dx:dy);
   if(over>0){
    swipe.goal=undefined;swipe.part=clamp(over/span,0,.96);
    if(over>=clamp(span*.37,160,350))return neighbor.id;
    return;
   }
   if(horizontal)dx=-sign*over;else dy=-sign*over;
   swipe=null;
  }
  const {u,v}=limits(main.k),a=main.x-dx/main.k,b=main.y-dy/main.k;
  main.x=clamp(a,u,W-u);main.y=clamp(b,v,H-v);
  const rx=(a-main.x)*main.k,ry=(b-main.y)*main.k;
  if(Math.abs(rx)+Math.abs(ry)<.01){warm(-dx,-dy);return}
  const p=choose(rx,ry);
  if(!p)return;
  const horizontal=Math.abs(rx)>=Math.abs(ry);
  const side=horizontal?rx:ry,span=horizontal?w:h;
  start(p,horizontal,Math.sign(side),Math.abs(side),Math.min(Math.abs(rx),Math.abs(ry))>1);
  if(Math.abs(side)>=clamp(span*.37,160,350))return p.id;
 }
 function terrain(p){
  const {id,back}=p;
  const cell=world.cells[id],owner=state.owners[id],n=state.nations[owner],home=n?.capital===id;
  const seed=(Math.imul(id+1,31337)^world.seed)>>>0;
  const model=MuDistrictMotion.progress(n,seed,time,home),stage=model.stage;
  const transition=stage===2?model.city:stage===1?model.farm:1;
  const age=stage<2?1:n.industry>=70?3:n.industry>=35?2:1;
  // 迁都后留下旧城防及其缺口，只有行政归属随政权转移。
  const walled=home||!!state.scars?.[id]?.peak.wall;
  const stamp=[seed,owner,walled,age,stage].join('/');
  /* 领地东西朝向同时作用于画布和人物命中点，进入同一地区时位置不变。 */
  const west=cell.x<world.width/2;
  const mapX=px=>west?W-px:px;
  if(stamp!==p.cache||transition<1&&!p.prior){
   if(!p.back.width||back.width!==W*2){back.width=W*2;back.height=H*2}
   /* 施工时最多保留一张上一代地表。重新进入仍用同一粒种子还原旧景，
      过渡结束后立即释放，不给未观看的地格建立独立画布。 */
   const build=(image,era,level)=>{
    const ctx=image.getContext('2d');
    ctx.setTransform(west?-2:2,0,0,2,west?W*2:0,0);
    return MuValley.make(ctx,seed,cell,owner,walled,level,world,era,west);
   };
   if(transition<1){
    const image=document.createElement('canvas');image.width=W*2;image.height=H*2;
    p.prior={image,scene:build(image,stage-1,1)};
   }
   p.scene=build(back,stage,age);p.cache=stamp;
  }
  if(transition>=1)p.prior=null;
  return {cell,id,owner,n,home,seed,model,stage,transition,west,mapX};
 }
 function paint(panel,c,view,ox=0,oy=0){
  const s=state;
  const {cell,id,owner,n,home,seed,model,stage,transition,west,mapX}=terrain(panel);
  const {back,scene,prior}=panel;
  const previous=panel.people.find(p=>p.key===panel.watch);
  /* 选择的拓荒目标改由别国接手时不把跟随镜头转给陌生队伍。 */
  if(previous&&!previous.casualty&&previous.country!==(owner<0?s.nations.find(a=>a.settlement?.to===id)?.id:owner))panel.watch='';
  const people=panel.people=[],record=s.scars?.[id];
  const clash=s.fronts.filter(f=>f.to===id||f.from===id).sort((a,b)=>b.progress-a.progress)[0];
  function add(key,num,country,x,y,dir,job,task,kind,attack=false,travel=null){
   const hash=(seed+num*367+(kind<0?country*173:0))>>>0;
   x=mapX(x);if(west)dir=-dir;
   people.push({key,num,job,task,country,x,y,dir,kind,attack,name:families[hash%families.length]+given[(hash+Math.floor(hash/9))%given.length],motion:travel?.motion??(clash? .5:1),phase:travel?.phase??(time*6.8+num),carry:!!travel?.carry});
  }
  /* 先遣队的最后四成路程进入近景，来向按两地中心坐标换算。
     这里只生成沿途居民的可见样本，无主地的产量、归属和驻军仍由主机结算。
     使用居民同一个键，队伍落地时镜头可继续跟着这个人。 */
  const expedition=stage<0&&s.nations.find(a=>a.settlement?.to===id);
  if(expedition&&expedition.settlement.progress>=.6){
   const e=expedition.settlement,from=world.cells[e.from];
   const bearing=Math.atan2((from.y-cell.y)/H,(from.x-cell.x)/W);
   const dx=Math.cos(bearing),dy=Math.sin(bearing);
   const t=clamp((e.progress-.6+(time-s.time)/e.total)/.4,0,1);
   for(let j=0;j<4;j++){
    const distance=1-t,side=(j%2?1:-1)*(18+4*j);
    const px=600+dx*(110+distance*157+Math.floor(j/2)*39)-dy*side;
    const py=422+dy*(74+distance*96+Math.floor(j/2)*24)+dx*side;
    add('c'+j,j,expedition.id,mapX(px),py,(dx>0?-1:1)*(west?-1:1),
     ['采集者','猎手','石匠','背篓人'][j],e.remaining?'随队寻找营址':'等待粮食运抵',j===3?4:j,false,
     {motion:t<1?1:0,phase:t*36+j*4.4,carry:j!==1});
   }
  }
  const initial=home?8:4;
  const count=stage<0?0:Math.round(initial+3*model.farm+model.city*(9+cell.wealth*2+Math.floor(n.industry/16)-initial-3));
  for(let j=0;j<count;j++){
   const kind=j%6,carrier=kind===0&&stage<2;
   /* 采集者回程仍对齐实际入库时间。农庄与城镇从同一份路网获取线路；
      矿工走矿路，运粮走外门，进入战斗后居民留在各自的街坊。 */
   const worker=scene.town?.workers[kind];
   const period=carrier?n.gatherPeriod:worker?Math.max(9,worker.total/15+2):12+kind*1.7;
   const clock=carrier?period-n.gatherLeft+time-s.time:time+(seed%37)+j*4.57;
   const trail=carrier&&j>0?['采集者','沿林缘寻找野果',657,462,717,420,843,377]:foragers[kind];
   const p=worker?MuTown.person(scene.town,j,clock,period):trip(trail,clock,period,Math.floor(j/6));
   if(prior&&j<initial+3*(stage-1)){
    const prev=prior.scene.town;
    const old=prev?MuTown.person(prev,j,clock,period):trip(trail,clock,period,Math.floor(j/6));
    const mix=clamp((transition-.1-j*.023)*2,0,1);
    p.x=old.x+(p.x-old.x)*mix;p.y=old.y+(p.y-old.y)*mix;
    if(mix<.5){p.job=old.job;p.task=old.task}
   }
   if(clash&&worker){
    const refuge=MuTown.at(scene.town.patrol,(.12+.021*j)%1);
    Object.assign(p,refuge,{motion:0});
   }
   if(!clash&&model.loom&&kind===3&&worker){
    p.job='织工';p.task=model.tech[12]>.4?'校准晶力织机，运送布卷':'在织坊与集市间运送布匹';
   }
   const desc=clash?'离开交战区':carrier&&p.carry?'把本轮收获送回粮仓':p.task;
   add('c'+j,j,owner,p.x,p.y,p.dir,p.job,desc,kind,false,p);
  }
  /* 战场展示双方最接近突破的那条战线，战果统一由国家模拟结算。 */
  for(const side of stage<2?[]:clash?[0,1]:[0]){
   const country=side?clash.attacker:owner,fromHere=clash?.from===id;
   const force=clash?(side?clash.power:s.garrison[clash.to]):s.garrison[id];
   const amount=Math.min(12,Math.ceil(Math.sqrt((force||0)/5)));
   const army=clash&&!side?clash.defender:country;
   for(let j=0;j<amount;j++){
    const route=clash?scene.town.battle:scene.town.patrol;
    const front=clash? .67-.34*clash.progress:0;
    const t=clash?front+(side?1:-1)*(.033+Math.floor(j/3)*.044+.005*Math.sin(time*3+j)):(time*32/route.total+j/amount)%1;
    const p=MuTown.at(route,t,clash?(j%3-1)*6:(j%2?2:-2));
    const dir=clash?(side?-1:1):p.dir,attack=clash&&Math.floor(3*time+j)%4===0;
    add('g'+army+'-'+j,40+j,army,p.x,p.y,dir,j?'卫兵':'队长',clash?(side?'沿边境推进':'阻击来军')+(fromHere?' · 出境战线':' · 本地战线'):'巡逻商道',j?-1:-2,attack);
   }
  }
  if(record)people.push(...MuRescue.people(scene,record,time,cell,west));
  people.sort((a,b)=>a.y-b.y);
  /* 以屏幕坐标反算缩放前后的世界坐标差。每帧都以同一像素为轴，
     直到下次滚轮输入改锚点或拖动接管镜头；比例严格乘在原始视距上。 */
  const track=people.find(p=>p.key===panel.watch),scale=track?1.38:1-.08*model.farm-.04*model.city;
  const zoom=Math.max(1,Number(view.detailZoom)||1);
  const k=Math.max(w/W,h/H,Math.min(w/850,h/562)*scale)*zoom;
  const chrome=!canvas.closest('[data-hud="hidden"],[data-hud="rail"]');
  const {u,v}=limits(k);
  let {x,y}=panel;
  if(track){x=track.x;y=track.y-30}
  else{
   panel.watch='';
   if(pivot&&panel.k&&panel.zoom!==zoom&&panel===active()){
    x+=(pivot.u-w/2)*(1/panel.k-1/k);
    y+=(pivot.v-h/2)*(1/panel.k-1/k);
   }
  }
  if(panel.entrance||swipe&&panel===spare){
   /* 东行从邻区西边缘进入，南行从北边缘进入。斜向越过角点时，两轴
      同时取对边，普通横移或纵移只换一轴，避免沿切线突然回中。 */
   const {horizontal,sign,neighbor,corner,start}=panel.entrance||swipe;
   panel.entrance=null;
   const edge=sign>0?0:1;
   x=u+(W-2*u)*(horizontal?edge:corner?(neighbor.dx>0?0:1):start.x);
   y=v+(H-2*v)*(!horizontal?edge:corner?(neighbor.dy>0?0:1):start.y);
  }
  x=clamp(x,u,W-u);y=clamp(y,v,H-v);
  Object.assign(panel,{x,y,k,zoom});
  c.setTransform(d*k,0,0,d*k,d*(ox+w/2-x*k),d*(oy+h/2-y*k));c.imageSmoothingEnabled=true;
  if(prior){c.drawImage(prior.image,0,0,W,H);c.globalAlpha=transition}
  c.drawImage(back,0,0,W,H);c.globalAlpha=1;
  /* 西岸地格在首次铺地时镜像。动态物体仅翻转场景坐标，人物已经在
     add 中换过朝向。把建筑和人物按脚点合并绘制，避免人物穿过屋顶。 */
  const orient=()=>{if(west){c.translate(W,0);c.scale(-1,1)}};
  /* 两组环境效果共用聚落的局部坐标，西岸镜像在此统一处理。 */
  c.save();orient();globalThis.MuLiving?.ground?.(c,scene,model,time,cell,seed,west);c.restore();
  c.save();orient();MuValley.shimmer(c,scene,time);c.restore();
  const damage=record?MuDamage.prepare(scene,record,model,time):null;
  const layers=[...scene.props,...people,...MuDistrictMotion.layers(scene,model,time,damage?.broken),
   ...(globalThis.MuLiving?.actors?.(scene,model,time)||[]),...(damage?.layers||[])];
  if(record)layers.push(...MuBattlefield.traces(scene,record,time));
  if(prior){
   for(const p of prior.scene.props)layers.push({...p,old:true});
   if(stage===1)layers.push({fire:true,old:true,y:436});
  }
  if(stage===0)layers.push({fire:true,y:436});
  const depth=p=>p.y+(p.casualty?5:0);
  layers.sort((a,b)=>depth(a)-depth(b));
  for(const p of layers){
   c.save();
   if(p.old)c.globalAlpha*=1-transition;
   else if(prior&&(p.a===1||p.wall))c.globalAlpha*=transition;
   if(p.fire){orient();MuValley.embers(c,time)}
   else if(p.wall||p.a!==undefined){
    orient();
    if(p.old||!damage?.sprite(c,p))MuDistrictMotion.sprite(c,p,model,time,p.old?1:transition);
   }else if(p.casualty){
    c.translate(p.x,p.y);
    if(p===track){
     c.strokeStyle='#f8e2ac';c.lineWidth=1.4;
     c.beginPath();c.ellipse(0,0,p.hitW+3,8,0,0,tau);c.stroke();
    }
    MuRescue.draw(c,p,time);
   }
   else{
    c.translate(p.x,p.y);
    const size=1-.2*model.farm-.16*model.city;c.scale(size,size);
    const shade=c.createRadialGradient(3,0,1,3,0,18);
    shade.addColorStop(0,'#17110dde');shade.addColorStop(1,'#11130f00');
    c.save();c.scale(1,.42);c.fillStyle=shade;c.fillRect(-18,-18,40,37);c.restore();
    if(p===track&&chrome){
     c.beginPath();c.ellipse(0,0,17,7,0,0,tau);
     c.strokeStyle='#fff1ac';c.lineWidth=1.6;c.stroke();
    }
    c.scale(p.dir,1);
    const attire=p.country===owner?model:MuDistrictMotion.progress(s.nations[p.country],seed,time,false);
    const dress=p.kind<0?2:MuDistrictMotion.wardrobe(attire,p.num);
    p.crystal=p.kind<0&&attire.tech[4]>(p.num%8)/8;
    MuFolk.draw(c,p,time,dress,MuAtlas.colors[p.country]);
   }
   c.restore();
  }
  c.save();c.globalAlpha=transition;
  if(!record?.damage.forge)for(const [sx,sy] of scene.signals)MuValley.smoke(c,mapX(sx),sy,time);
  c.restore();
  c.save();orient();globalThis.MuLiving?.air?.(c,scene,model,time,cell,seed,west);c.restore();
  /* 近景边缘用极淡的暖冷明暗收束，保留雪、沙、草地本来的色相。 */
  const fog=c.createRadialGradient(x,y,Math.min(w,h)*.32/k,x,y,Math.hypot(w,h)*.56/k);
  fog.addColorStop(0,'#1d1b1100');fog.addColorStop(1,'#091d2382');c.fillStyle=fog;c.fillRect(0,0,W,H);
  if(clash&&scene.town){
   for(let j=0;j<6;j++){
    const t=(time*1.7+j*.4)%1;
    const point=MuTown.at(scene.town.battle,.67-clash.progress*.34+.2*(t-.5),j*3-7);
    c.fillStyle='#fff4be';c.fillRect(mapX(point.x),point.y-18*Math.sin(t*Math.PI),7,2);
   }
  }
  for(const a of s.nations){
   if(!a.cast||a.cast.cell!==id||time-a.cast.at>5)continue;
   const t=clamp((time-a.cast.at)/5,0,1);
   /* 农田与市集会因河岸换向，术式同步使用当前规划中的地标。 */
   const focus=a.cast.magic===1?scene.town?.fields[0]:scene.town?.nodes.well;
   c.save();c.translate(mapX(focus?.x??600),focus?.y??436);c.scale(1,.57);c.globalAlpha=1-t;
   c.strokeStyle=['','#dcff87','#69f6ff','#ffac65','#82ffdc'][a.cast.magic];c.lineWidth=5;
   c.shadowBlur=9;c.shadowColor=c.strokeStyle;
   for(let i=0;i<3;i++){c.beginPath();c.arc(0,0,88+i*24+80*t,0,tau);c.stroke()}
   for(let i=0;i<15;i++){c.rotate(tau/15);c.strokeRect(96+80*t,-6,12,12)}
   c.restore();
  }
  if(track&&chrome){
   c.fillStyle='#091b25ef';c.fillRect(track.x-71,track.y-83,142,25);
   c.font='bold 14px Microsoft YaHei';c.fillStyle='#fff1bf';c.textAlign='center';
   c.fillText(track.name+' · '+track.job,track.x,track.y-65);
  }
 }
 /* 同步移动两块地表。只让接缝内的一条窄带重叠并柔化，画面其他区域
    始终不透明。复用临时画布，裁掉邻区尚未进场的部分，避免整幅逐帧拷贝。 */
 function compose(view){
  const {horizontal,sign,part}=swipe;
  const width=canvas.width,height=canvas.height,span=horizontal?width:height;
  const travel=Math.round(part*span);
  const band=Math.floor(Math.min(34*d,travel*.6,(span-travel)*.6));
  const out=-sign*(travel-band)/d,offset=sign*(span-travel-band);
  paint(main,c,view,horizontal?out:0,horizontal?0:out);
  if(travel<=0)return;
  if(blend.width!==width||blend.height!==height){blend.width=width;blend.height=height}
  const b=blend.getContext('2d');
  const edge=sign>0?offset:span+offset;
  const left=horizontal&&sign>0?edge:0,top=!horizontal&&sign>0?edge:0;
  const bw=horizontal?travel+band:width,bh=horizontal?height:travel+band;
  b.save();b.setTransform(1,0,0,1,0,0);b.clearRect(left,top,bw,bh);
  b.beginPath();b.rect(left,top,bw,bh);b.clip();
  paint(spare,b,view,horizontal?offset/d:0,horizontal?0:offset/d);
  if(band){
   b.setTransform(1,0,0,1,0,0);
   const end=edge+sign*band*2;
   const mask=horizontal?b.createLinearGradient(edge,0,end,0):b.createLinearGradient(0,edge,0,end);
   mask.addColorStop(0,'#0000');mask.addColorStop(.25,'#0002');
   mask.addColorStop(.75,'#000d');mask.addColorStop(1,'#000');
   b.globalCompositeOperation='destination-in';b.fillStyle=mask;
   b.fillRect(left,top,bw,bh);
  }
  b.restore();
  c.save();c.setTransform(1,0,0,1,0,0);
  c.drawImage(blend,left,top,bw,bh,left,top,bw,bh);c.restore();
 }
 function draw(map,s,view,clock){
  w=canvas.clientWidth;h=canvas.clientHeight;
  if(!w||!h||!MuValley.ready())return;
  d=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
  if(map!==world)enter();
  world=map;state=s;time=clock;
  const id=view.selected;
  if(id!==active().id){
   if(swipe?.committed)finish();
   const neighbor=neighbors(world,main.id).find(p=>p.id===id);
   if(!neighbor){
    finish();center(main,id);pivot=null;
   }else{
    if(!swipe||swipe.neighbor.id!==id){
     const horizontal=Math.abs(neighbor.dx)>=Math.abs(neighbor.dy);
     start(neighbor,horizontal,Math.sign(horizontal?neighbor.dx:neighbor.dy),0);
    }
    /* 首次铺地可能跨帧，完成后再启动缓动计时，避免入场时跳过前半程。 */
    terrain(spare);settle(1);
   }
  }
  if(swipe&&swipe.goal!==undefined){
   const t=clamp((performance.now()-swipe.at)/swipe.duration,0,1);
   swipe.part=swipe.from+(swipe.goal-swipe.from)*t*t*(3-2*t);
   if(t>=1)finish();
  }
  if(swipe)compose(view);
  else paint(main,c,view);
 }
 return {draw,hit,drag,release,anchor,enter,neighbors,focus,current,people:()=>active().people};
}
window.MuDistrict={create,neighbors};
})();
