/* 穆大陆前两役。指令只改变意图，移动、追击、交战、生产和验收全部按模拟秒推进。 */
(() => {
'use strict';
// 浏览器由入口依次加载脚本；旧的独立 Node 回归脚本只引入本文件。
if(typeof module!=='undefined'&&module.exports&&!window.MuMagic)require('./magic.js');
const points=[[153,144],[546,118],[998,146],[308,338],[653,342],[991,393],[144,588],[427,601],[786,589],[1039,691],[313,746],[652,742]].map(([x,y])=>({x,y}));
const edges=[[0,1],[0,3],[1,2],[1,3],[1,4],[2,4],[2,5],[3,4],[3,6],[3,7],[4,5],[4,7],[4,8],[5,8],[5,9],[6,7],[6,10],[7,8],[7,10],[7,11],[8,9],[8,11],[9,11],[10,11]];
const lands=['黑山矿口','北林哨','北领城','河西营','旧石桥','松桥村','书院','西渡口','东渡口','南校','石室遗址','南湾港'];
const chapters=['十三火门','技术解放战争','天下大同'];
const tech=[
 ['碎晶分等',[],'分出供暖的晶砂，供部队抢行。'],['断晶相应',[],'隔河传信，接应两岸的渡人。'],
 ['磨纹与嵌座',[0,1],'晶座可以换装三种工艺记录。'],
 ['窑边烘房',[2],'可试制传热陶床。'],['井底传铃',[2],'可试制井口对铃。'],
 ['采石托架',[2],'可试制承重托架。'],['异地试秤',[2],'托架试制的第二项前置，测出坚硬支点。'],
 ['行军暗灶',[3],'驻守分队脱战后每秒额外恢复 3 兵力。'],['斥候对铃',[4],'侦察封锁线，所有分队每秒额外造成 1 伤害。'],
 ['借力绞弩',[5],'运输中的分队每秒额外造成 2 伤害。'],['背桩盾',[5],'驻守分队受到的伤害降低四分之一。'],
 ['可调晶座',[6],'本营调校，每 24 秒补充 1 车晶砂。'],
 ['越冬伏哨',[7,8],'脱战行军中每秒额外恢复 2 兵力。'],
 ['隔墙弩阵',[8,9],'敌军败退后多休整 10 秒。'],['随军盾车',[10,11],'行进中受伤降低四分之一。']
];
const works=[
 {name:'传热陶床',src:0,to:2,need:[3],riddle:'湿谷的粮袋返潮。两片试泥里，浅槽很快变冷，深槽整夜温热。该换哪一片？',opts:['沿用浅槽','换装深槽','撤掉槽片'],ans:1,benefit:'双方补给改善。己方脱战后每秒多恢复 2 兵力，敌军休整缩短 6 秒。'},
 {name:'井口对铃',src:6,to:5,need:[4],riddle:'井口敲出两短一长。甲片只传杂音，乙片同节奏回响，丙片没有声音。选哪一片？',opts:['甲片','乙片','丙片'],ans:1,benefit:'双方提前听到警报。己方驻守时每秒多造成 2 伤害，敌军也会优先追击携档小队。'},
 {name:'承重托架',src:10,to:9,need:[5,6],riddle:'秤砣相同，西侧的试秤底座沉入河泥，东侧的底座在石上保持水平。把支点放在哪？',opts:['东侧石岸','西侧泥滩','让底座悬空'],ans:0,benefit:'两岸连通。双方都能从西渡口直接跨到东渡口。'}
];
const loadNames=['矿车','北村刻版','南村刻版','第一册课本'];
const routes=[[0,2],[6,5],[6,9],[3,5]];

const has=(s,i)=>s.tech.includes(i), published=(s,i)=>!!s.works[i]?.open;
const item=(s,i)=>s.cargo.findIndex(c=>c.carrier===i);
const label=(s,i)=>s.chapter===1?loadNames[i]:works[i].name+'档案';
const ready=(s,i)=>Number.isInteger(i)&&i>=0&&i<tech.length&&!has(s,i)&&tech[i][1].every(k=>has(s,k));
const held=(s,at)=>s.squads.some(u=>!u.down&&u.at===at);
const ferry=s=>s.ferry||published(s,2);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const near=u=>points.reduce((best,p,k)=>distance(u,p)<distance(u,points[best])?k:best,0);
const left=(v,dt)=>v<=dt+1e-8?0:v-dt;
const advance=(v,dt,max)=>v+dt>=max-1e-8?max:v+dt;

function note(s,msg){
 const now=Math.floor(s.elapsed+1e-6);
 s.logs.push(Math.floor(now/60)+':'+String(now%60).padStart(2,'0')+'　'+msg);
 if(s.logs.length>60)s.logs.shift();
}
function count(s){return (s.cargo[0].done?4:0)+(s.ferry?4:0)+(s.cargo[1].done?3:0)+(s.cargo[2].done?2:0)}
function unit(name,at,max){
 return {name,...points[at],at,max,hp:max,dest:null,path:[],target:null,chase:null,down:0,boost:0,
   quiet:0,repath:0,routeIndex:0,moving:false};
}
function cargo(at,to){return {at,to,done:false,carrier:null}}
function create(chapter,seed=1){
 const first=chapter===1;
 const s={chapter,seed,elapsed:0,limit:first?300:360,sand:2,supply:0,selected:0,
   tech:first?[0,1]:[0,1,2],study:first?null:3,studyProgress:0,studyTime:18,research:tech.map(()=>0),
   squads:[unit('青锋队',0,100),unit('赤枫队',3,120),unit('雁行队',6,100)],
   cargo:(first?routes.slice(0,3):works.map(w=>[w.src,w.to])).map(([a,b])=>cargo(a,b)),
   enemies:[unit('北路巡卫',4,118),unit('南路巡卫',8,108)],
   ferry:false,ferryProgress:0,ferryTime:8,signal:false,acceptTime:24,hold:0,holdTime:12,
   works:first?[]:works.map(()=>({tested:false,open:false,age:0,lock:0,hit:false})),logs:[],result:null};
 s.enemies.forEach((e,i)=>{e.routeIndex=((seed>>>0)+i*3)%6});
 window.MuMagic.init(s);
 collect(s);
 note(s,first?'护送矿车与两份刻版。空闲分队请去书院接另一份刻版。':'派人到石室遗址取托架档案。本营自动研究四项必要工艺。');
 return s;
}

/* 自由行军采用可见图寻路。河岸与 terrain.js 共用同一幅 1200×840 地图坐标。
   岸线按沙滩内缘近似，跨河只经木桥、石桥、港桥或已开通的渡船。 */
const banks=[
 [0,753,820],[50,768,841],[96,744,826],[140,695,768],[182,677,744],
 [222,659,745],[272,628,709],[316,611,698],[375,608,696],[414,594,692],
 [457,536,668],[495,482,716],[536,461,746],[570,455,753],[612,467,751],
 [640,508,736],[652,570,725],[669,635,720],[700,665,724],[724,669,742],
 [745,663,780],[761,645,886],[778,610,927],[790,518,1132],[840,485,1220]
];
const crossing=[
 [689,116,811,145],[593,342,714,342],[645,713,761,704],[427,601,786,589]
];
function bank(y){
 const i=banks.findIndex(b=>b[0]>=y);
 const [a,l,r]=banks[Math.max(0,i-1)], [b,m,n]=banks[Math.max(0,i)];
 const t=(y-a)/(b-a||1);
 return [l+t*(m-l),r+t*(n-r)];
}
function deck(s,x,y){
 return crossing.some(([l,a,r,b],i)=> (i<3||ferry(s))&&x>=l&&x<=r&&
    Math.abs(y-(a+(b-a)*(x-l)/(r-l)))<=15);
}
function land(s,x,y){
 const [l,r]=bank(y);
 return x<=l||x>=r||deck(s,x,y);
}
function ground(s,p){
 const x=Math.max(8,Math.min(1192,p.x)),y=Math.max(8,Math.min(832,p.y));
 if(land(s,x,y))return {x,y};
 // 点击水面时求鼠标到每段岸线的垂足，落点向陆地内收，防止海湾处误走到对岸。
 let best=null,d=Infinity;
 for(let i=1;i<banks.length;i++)for(const j of [1,2]){
   const a=banks[i-1],b=banks[i],dx=b[j]-a[j],dy=b[0]-a[0];
   const t=Math.min(1,Math.max(0,((x-a[j])*dx+(y-a[0])*dy)/(dx*dx+dy*dy)));
   const q={x:a[j]+dx*t+(j===1?-7:7),y:Math.max(8,Math.min(832,a[0]+dy*t))};
   if(q.x<8||q.x>1192||!land(s,q.x,q.y))continue;
   const z=distance(p,q);
   if(z<d){best=q;d=z}
 }
 return best;
}
function clear(s,a,b){
 const n=Math.ceil(distance(a,b)/9);
 for(let i=1;i<n;i++){
   const t=i/n;
   if(!land(s,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;
 }
 return true;
}
const network=[];
function graph(s){
 const key=ferry(s)?1:0;
 if(network[key])return network[key];
 const vertices=crossing.slice(0,3+key).flatMap(([x,y,r,b])=>[{x,y},{x:r,y:b}]);
 for(const [y,l,r] of banks){
   if(l>14)vertices.push({x:l-13,y});
   if(r<1186)vertices.push({x:r+13,y});
 }
 const links=vertices.map(()=>[]);
 vertices.forEach((a,i)=>{
   for(let j=0;j<i;j++){
     const b=vertices[j];
     if(!clear(s,a,b))continue;
     const d=distance(a,b);
     links[i].push([j,d]);links[j].push([i,d]);
   }
 });
 return network[key]={vertices,links};
}
/* 只在下新命令、追击目标移动、通行条件变更时寻路。路径只存普通坐标，存档可直接复原。 */
function path(s,start,goal){
 const a=Number.isInteger(start)?points[start]:start;
 const p=Number.isInteger(goal)?points[goal]:goal;
 if(!a||!p)return [];
 const b=ground(s,p);
 if(distance(a,b)<.1)return [];
 if(clear(s,a,b))return [b];
 const {vertices,links}=graph(s);
 const cost=vertices.map(v=>clear(s,a,v)?distance(a,v):Infinity);
 const seen=new Set(),prev=vertices.map(()=>-1);
 let best=Infinity,last=-1;
 while(true){
   let i=-1;
   for(let k=0;k<cost.length;k++)if(!seen.has(k)&&(i<0||cost[k]<cost[i]))i=k;
   if(i<0||cost[i]>=best)break;
   seen.add(i);
   const v=vertices[i],d=cost[i]+distance(v,b);
   if(d<best&&clear(s,v,b)){best=d;last=i}
   for(const [j,w] of links[i]){
     if(cost[i]+w<cost[j]){cost[j]=cost[i]+w;prev[j]=i}
   }
 }
 if(last<0)return [];
 const line=[b];
 for(let k=last;k>=0;k=prev[k])line.unshift({...vertices[k]});
 return line;
}
function stop(u){
 u.path=[];u.dest=null;u.chase=null;u.moving=false;u.repath=0;
}
function order(s,ids,target){
 if(s.result||!Array.isArray(ids))return false;
 const live=[...new Set(ids)].map(i=>s.squads[i]).filter(u=>u&&!u.down);
 if(!live.length)return false;
 const chase=Number.isInteger(target?.enemy)?target.enemy:null;
 if(chase!==null&&(!s.enemies[chase]||s.enemies[chase].down))return false;
 const point=Number.isInteger(target)?points[target]:target;
 if(target!==null&&chase===null&&(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)))return false;
 live.forEach((u,i)=>{
   stop(u);
   if(target===null)return;
   if(chase!==null){u.chase=chase;follow(s,u,s.enemies[chase]);return}
   const a=i*2*Math.PI/live.length;
   // 小队在同一地标周围展开，避免重叠到无法单选，仍都能进入接应半径。
   const goal=live.length===1?point:{x:point.x+Math.cos(a)*23,y:point.y+Math.sin(a)*23};
   u.path=path(s,u,goal);
   if(Number.isInteger(target)&&u.path.length)u.dest=target;
 });
 return true;
}
function follow(s,u,other){
 if(other.down){stop(u);return}
 if(distance(u,other)<79){u.path=[];u.repath=0;return}
 if(!u.repath){u.path=path(s,u,other);u.repath=.6}
}
function walk(u,step){
 u.moving=false;
 while(u.path.length&&step>0){
   const p=u.path[0],d=distance(p,u);
   if(d<=step){u.x=p.x;u.y=p.y;u.path.shift();step-=d}
   else {u.x+=(p.x-u.x)*step/d;u.y+=(p.y-u.y)*step/d;step=0}
   if(d>.001)u.moving=true;
 }
 if(!u.path.length)u.dest=null;
 const k=near(u);
 u.at=distance(u,points[k])<=46?k:null;
}
function collect(s){
 for(const [k,c] of s.cargo.entries()){
   if(c.done||c.carrier===null)continue;
   const u=s.squads[c.carrier];
   c.at=near(u);
   if(u.at===c.to||(s.chapter===1&&k===3&&[5,9].includes(u.at))){
     c.done=true;c.carrier=null;
     note(s,label(s,k)+'送达'+lands[u.at]+(s.chapter===1?'。':'，可在工坊试制。'));
   }
 }
 for(const [k,c] of s.cargo.entries()){
   if(c.done||c.carrier!==null)continue;
   const i=s.squads.findIndex((u,j)=>u.at===c.at&&!u.down&&item(s,j)===-1);
   if(i>=0){c.carrier=i;note(s,s.squads[i].name+'接到'+label(s,k)+'。')}
 }
}
function openFerry(s){
 s.ferry=true;s.ferryProgress=s.ferryTime;
 note(s,'渡口四人就位，东西两岸现在可以直接通行。');
}
function workshopStatus(s,i){
 const a=s.works[i],w=works[i],c=s.cargo[i];
 if(!a)return '';
 if(a.open)return '已公开';
 if(!c.done)return c.carrier===null?'待取档':'运输中';
 const missing=w.need.find(k=>!has(s,k));
 if(missing!==undefined)return '缺'+tech[missing][0];
 if(a.lock>0)return '稍后再试';
 if(!held(s,w.to))return '待驻守';
 if(!a.tested)return '可试制';
 return a.age>=s.acceptTime?'可公开':'验收 '+Math.floor(a.age)+'/'+s.acceptTime+' 秒';
}
function action(s,type,id){
 if(s.result)return false;
 const u=s.squads[s.selected];
 if(type==='move')return order(s,[s.selected],id);
 if(type==='boost'){
   if(!u||u.down||u.boost||!s.sand)return false;
   u.boost=8;s.sand--;
   note(s,u.name+'抢行，接下来 8 秒移动加快。');
 }else if(type==='boat'){
   if(!s.sand||s.ferry||s.chapter!==1||!(held(s,7)||held(s,8)))return false;
   s.sand--;openFerry(s);
 }else if(type==='signal'){
   if(s.signal||s.chapter!==1||count(s)!==13)return false;
   s.signal=true;s.cargo.push(cargo(3,5));
   note(s,'十三火门已燃。到河西营领取课本，送往松桥村或南校。');
   collect(s);
 }else if(type==='study'){
   if(s.chapter!==2||!ready(s,id))return false;
   s.study=id;s.studyProgress=s.research[id];
   note(s,'本营正在研究'+tech[id][0]+'。');
 }else if(type==='try'){
   if(!Array.isArray(id))return false;
   const [i,choice]=id,a=s.works[i],w=works[i];
   if(!a||workshopStatus(s,i)!=='可试制'||!w.opts[choice])return false;
   if(choice===w.ans){a.tested=true;note(s,w.name+'试制成功，驻守工坊 '+s.acceptTime+' 秒。')}
   else {a.lock=6;note(s,'试制失败，6 秒后可重新试制。')}
 }else if(type==='publish'){
   if(!s.works[id]||workshopStatus(s,id)!=='可公开')return false;
   s.works[id].open=true;
   note(s,works[id].name+'工艺向全境公开。');
   if(s.works.every(w=>w.open))note(s,'请在三座工坊各留一队，同时运转 '+s.holdTime+' 秒。');
 }else return false;
 return true;
}

/* 敌方分守两条路线。近距离发现运输队时脱离巡逻，超过追击范围或接近我方本营后回防。 */
const patrols=[[4,1,2,5,4,1],[8,9,11,7,4,5]];
function patrol(s,e,i){
 if(e.repath)return;
 const hunter=published(s,1);
 let focus=null,best=Infinity;
 for(const [j,u] of s.squads.entries()){
   if(u.down||distance(u,points[3])<100)continue;
   const d=distance(e,u),loaded=item(s,j)>=0;
   const range=hunter&&loaded?500:(e.chase===j?297:226);
   const value=d-(loaded?(hunter?130:45):0);
   if(d<range&&value<best){focus=j;best=value}
 }
 e.chase=focus;
 if(focus!==null){
   e.dest=null;
   follow(s,e,s.squads[focus]);
   e.repath=.65;
 }else{
   if(!e.path.length||e.dest===null){
     const route=patrols[i],k=route[e.routeIndex++%route.length];
     e.path=path(s,e,k);e.dest=k;
   }
   e.repath=.85;
 }
}
function hitPower(s,i,moving=s.squads[i].moving){
 return (moving?6:8)+(has(s,8)?1:0)+(item(s,i)>=0&&has(s,9)?2:0)+(!moving&&published(s,1)?2:0);
}
function strength(s,e){return (s.enemies[0]===e?6:5)+(s.chapter===2&&s.elapsed>120?1:0)}
function target(u,foes,radius){
 if(u.down)return null;
 const close=i=>i!==null&&!foes[i].down&&distance(u,foes[i])<=radius;
 if(close(u.chase))return u.chase;
 if(close(u.target))return u.target;
 let k=null;
 foes.forEach((v,i)=>{
   if(v.down)return;
   const d=distance(u,v);
   if(d<=radius){k=i;radius=d}
 });
 return k;
}
function rout(s,u,i,enemy){
 stop(u);u.hp=0;u.boost=0;u.target=null;u.quiet=0;
 if(enemy){
   u.down=26+(has(s,13)?10:0)-(published(s,0)?6:0);
   note(s,u.name+'败退，'+u.down+' 秒后重新集结。');
 }else{
   u.down=18;
   const k=item(s,i);
   let message=u.name+'败退，18 秒后在河西营重整。';
   if(k!==-1){
     const c=s.cargo[k];
     c.at=near(u);c.carrier=null;
     message+=label(s,k)+'寄存于'+lands[c.at]+'，派空队接应。';
   }
   note(s,message);
 }
}
function revive(s,u,i,enemy,dt){
 u.down=left(u.down,dt);
 if(u.down)return;
 // 敌人从北林哨或东渡口回防，避免在工坊中心立即复活。
 const at=enemy?(i?8:1):3;
 Object.assign(u,points[at],{at,hp:u.max,quiet:0});
 if(!enemy)note(s,u.name+'已在河西营重整。');
}
/* 落雷仅在确认施法时命中一次。沿用正常败退流程，移除已溃退的追击目标。 */
function lightning(s,field){
 let hits=0,damage=0;
 s.enemies.forEach((e,i)=>{
   if(e.down||!window.MuMagic.inside(field,e))return;
   const amount=Math.min(field.power,e.hp);
   hits++;damage+=amount;e.hp-=amount;e.quiet=0;
   if(e.hp>0)return;
   rout(s,e,i,true);
   for(const u of s.squads){
     if(u.chase===i)stop(u);
     if(u.target===i)u.target=null;
   }
 });
 return {hits,damage};
}
function fight(s,dt){
 const sides=[s.squads,s.enemies];
 // 先统一锁定射程内目标，再按秒施加双方伤害，避免计算顺序让先出手的一方占优。
 sides.forEach((units,side)=>units.forEach(u=>u.target=target(u,sides[1-side],side?108:115)));
 sides.forEach((units,side)=>units.forEach((u,i)=>{
   if(u.target===null)return;
   const v=sides[1-side][u.target];
   const protectedByShield=side&&(v.moving?has(s,14):has(s,10));
   // 护盾装备与晶壁阵依次折减伤害，敌军进入我方法阵不会获得保护。
   const ward=side?window.MuMagic.factor(s,0,v):1;
   v.hp-=dt*(side?strength(s,u):hitPower(s,i))*(protectedByShield ? .75 : 1)*ward;
   v.quiet=0;u.quiet=0;
 }));
 sides.forEach((units,side)=>units.forEach((u,i)=>{
   if(u.down)return;
   if(u.hp<=0){rout(s,u,i,side);return}
   u.quiet+=dt;
   if(u.quiet<4)return;
   const recovery=side?1.5:(u.moving?(has(s,12)?3:1):5+(has(s,7)?3:0))+(published(s,0)?2:0);
   u.hp=Math.min(u.max,u.hp+recovery*dt);
 }));
 sides.forEach((units,side)=>units.forEach(u=>{
   const foes=sides[1-side];
   if(u.target!==null&&foes[u.target].down)u.target=null;
   if(u.chase!==null&&foes[u.chase].down)stop(u);
 }));
}
function industry(s,dt){
 if(ready(s,s.study)){
   const k=s.study;
   s.studyProgress=s.research[k]=advance(s.studyProgress,dt,s.studyTime);
   if(s.studyProgress===s.studyTime){
     s.tech.push(k);
     note(s,'研究完成：'+tech[k][0]+'。');
     s.study=[3,4,5,6].find(id=>ready(s,id))??null;
     s.studyProgress=s.research[s.study]||0;
   }
 }
 for(const [i,a] of s.works.entries()){
   a.lock=left(a.lock,dt);
   if(!a.tested||a.open)continue;
   const w=works[i],secure=held(s,w.to);
   if(!secure&&a.age)note(s,w.name+'失去驻守，连续验收中断。');
   const before=a.age;
   a.age=secure?advance(a.age,dt*window.MuMagic.factor(s,2,points[w.to]),s.acceptTime):0;
   if(before<s.acceptTime&&a.age===s.acceptTime)note(s,w.name+'验收完成，可以公开。');
 }
 const all=s.works.every(a=>a.open)&&works.every(w=>held(s,w.to));
 s.hold=all?advance(s.hold,dt,s.holdTime):0;
 if(s.hold===s.holdTime){
   s.result={won:true,title:'技术重归众人',reason:'三所工坊在原厂断供后独立运转了 '+s.holdTime+' 秒。学会公布了工艺，商会失去了独占权。'};
 }
}
function fire(s,dt){
 if(!s.ferry){
   s.ferryProgress=held(s,7)&&held(s,8)?advance(s.ferryProgress,dt,s.ferryTime):0;
   if(s.ferryProgress===s.ferryTime)openFerry(s);
 }
 if(!s.signal&&!s.notified&&count(s)===13){
   s.notified=true;note(s,'十三位英雄已到齐，点燃火门后派空队去河西营取课本。');
 }
 if(s.cargo[3]?.done)s.result={won:true,title:'十三火门，今夜同明',reason:'十三位英雄终结了大贵族的统治。第一册课本抵达村校，门外等待的孩子终于可以进来。'};
}
/* 限定物理步长，避免慢设备遇到掉帧时越过拾取区。游戏时间只接受上层传入的秒数。 */
function update(s,dt){
 s.elapsed=advance(s.elapsed,dt,s.limit);
 s.squads.forEach((u,i)=>{
   if(u.down){revive(s,u,i,false,dt);return}
   u.repath=left(u.repath,dt);
   if(u.chase!==null)follow(s,u,s.enemies[u.chase]);
   const k=item(s,i);
   // 空队便于绕路接应，抢行可以拉开与巡卫的距离。运输矿车最重，其次是木刻版和档案。
   const speed=k<0?66:(s.chapter===1&&k===0?30:k===3?46:41);
   walk(u,speed*dt*(u.boost?1.7:1)*window.MuMagic.factor(s,2,u));
   u.boost=left(u.boost,dt);
 });
 s.enemies.forEach((e,i)=>{
   if(e.down){revive(s,e,i,true,dt);return}
   e.repath=left(e.repath,dt);
   patrol(s,e,i);
   walk(e,(e.chase!==null?48:34)*dt);
 });
 fight(s,dt);
 collect(s);
 if(s.chapter===1)fire(s,dt);
 else industry(s,dt);
 if((s.chapter===1&&s.cargo[0].done)||has(s,11)){
   s.supply=advance(s.supply,dt,24);
   if(s.supply>=24){s.supply=0;s.sand++}
 }
 if(!s.result&&s.elapsed>=s.limit){
   s.result={won:false,title:'时间耗尽',reason:s.chapter===1?'空队去书院领取另一份刻版，经过渡口时可用晶砂开渡。':'工坊要留人驻守。试制后验收 24 秒，公开工艺后还需同时运转 12 秒。'};
 }
 // 先应用这段时间内生效的法阵，再扣剩余时长，确保最后一个物理步仍受保护。
 window.MuMagic.tick(s,dt);
}
function tick(s,dt){
 if(!Number.isFinite(dt)||dt<=0||s.result)return;
 while(!s.result&&dt>1e-9){
   const step=Math.min(dt,1/30);
   update(s,step);
   dt-=step;
 }
}
window.MuFront={points,edges,lands,chapters,works,tech,create,tick,order,action,path,held,ready,count,item,label,workshopStatus,hitPower,strength,lightning};
})();
