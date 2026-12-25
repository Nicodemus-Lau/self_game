/* 战场后送。模拟只给出受伤时间、归属及最终结果；同一伤员组、担架和两名
   救护员共用一个跟随键。离开地块后无需继续逐帧运算，返回时依游戏时间重建。 */
(()=>{
'use strict';
const PI=Math.PI,TAU=2*PI,size=.84,haul=62;
const clamp=x=>Math.max(0,Math.min(x,1));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(t,a,b)=>{const k=clamp((t-a)/(b-a));return k*k*(3-2*k)};
const names='杨白梁顾林钟赵宋冯徐岑吴黎陈叶周郑孙方邵苏杜高';
const given='怀川 林 远 程 景行 岩 肃 闻 潮 原 启 南舟 安之 云柏 平 简 烨 陆 沛 泽 其修 淮'.split(' ');
const stageNames=['轻伤卫兵','重伤卫兵','倒地伤员','战地救护','担架后送','脱险卫兵','殉职卫兵'];
const notes=['捂住伤处，跛行至战线侧翼','单膝支地，等待救护','倒地，救护员正在赶来',
 '救护员检查伤情，固定伤处','两名救护员合力抬往救护站','脱离危险，正尝试起身','抢救无效，同袍为其覆上军毯'];
const ageOf=(time,p)=>(time-p.at)*30/p.duration;
function movement(age){
 // 担架先离地，后起步。只在两端平缓加减速，中间匀速，让落地的鞋底跟得上位移。
 const t=clamp((age-16.2)/9.44),r=.09;
 return (t<r?t*t/(2*r):t>1-r?1-r-(1-t)**2/(2*r):t-r/2)/(1-r);
}
/* 担架只沿主街南侧或下街的真实道路移动。城镇歪斜随种子变化，
   每帧在相邻两个路口之间插值，不能用固定纵向偏移将患者拖进屋顶。 */
function streetY(points,x,fallback){
 if(!points?.length||points.some(p=>!p))return fallback;
 let i=1;
 while(i<points.length-1&&points[i].x<x)i++;
 const a=points[i-1],b=points[i];
 return mix(a.y,b.y,clamp((x-a.x)/(b.x-a.x||1)));
}
function people(scene,record,time,cell,west){
 if(!record?.casualties?.length)return [];
 const route=scene?.town?.battle,group=[],nodes=scene?.town?.nodes;
 const lower=nodes&&[nodes.lowerW,nodes.stores,nodes.weigh,nodes.guild,nodes.lowerE];
 for(const q of record.casualties){
  const age=ageOf(time,q);
  if(age<0||age>=30)continue;
  const id=cell?.id??record.id,slot=q.slot,dir=q.retreat??(q.side===record.attack?1:-1);
  const salt=(record.seed^Math.imul(q.id+11,39433)^Math.imul(q.side+3,913))>>>0;
  // 伤员分三列、两排，首名在中心。以实际城门间的战路为基准，给双方留出后送侧道。
  const at=.5+[0,-.32,.32][slot%3],row=Math.floor(slot/3);
  const home=route?MuTown.at(route,at):{x:300+at*600,y:428};
  const travel=movement(age),limp=clamp(age/3.8);
  const x=home.x+dir*(24*(limp-1)+travel*haul);
  const y=row?streetY(lower,x,504)+1.5:streetY(route?.points,x,431)+(dir>0?9:7);
  const phase=age<4?0:age<8?1:age<11?2:age<15?3:age<27?4:q.fatal?6:5;
  const task=phase===3&&q.magic?'晶光止血，救护员正在施术':notes[phase];
  const approaching=age>9.35&&age<10.9||age>13.2&&age<14.95;
  const name=names[salt%names.length]+given[Math.floor(salt/names.length)%given.length];
  group.push({key:'wounded-'+id+'-'+q.id,casualty:true,num:100+slot,kind:-1,country:q.side,
   x:west?1200-x:x,y,dir:west?-dir:dir,name,job:stageNames[phase],task,phase,at:q.at,
   duration:q.duration,magic:q.magic,fatal:q.fatal,hitW:approaching?44:phase===4?37:phase===3?30:phase>1?23:17,
   hitH:phase===2&&!approaching?20:phase===1?34:43});
 }
 return group;
}
function segment(c,col,width,x,y,x2,y2){
 c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=width;c.stroke();
}
function oval(c,x,y,w,h,color){
 c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=color;c.fill();
}
const pair=(from,to,p)=>from.map((a,i)=>mix(a,to[i],p));
function posture(a,b,p){
 return {hip:pair(a.hip,b.hip,p),feet:a.feet.map((f,i)=>pair(f,b.feet[i],p)),
  hands:a.hands.map((h,i)=>pair(h,b.hands[i],p)),tilt:mix(a.tilt,b.tilt,p),nod:mix(a.nod,b.nod,p)};
}
/* 以髋部为躯干原点，靴子、肘部、头盔均由 MuFolk 的同一套骨架绘制。
   受伤侧的步幅和抬脚高度更短。跪下时后膝贴地，前膝支撑手掌。 */
function patient(c,p,t,deck,sling,color){
 const kneel=smooth(t,3.54,4.82),fall=smooth(t,7.1,8.2);
 const effort=1-kneel,step=Math.sin(t*4.7),rise=Math.cos(t*4.7);
 const limp=effort*(.45+Math.max(0,step)*1.45),breath=Math.sin(t*3.4);
 const upright={
  hip:[0,-21.1+limp],tilt:.27+limp*.089+.033*breath,nod:.32+.12*breath,
  feet:[[1+3.95*step,-2.2-3.2*Math.max(0,-rise),.19*Math.max(0,-rise)],
   [-2-2.46*step,-1.86-1.35*Math.max(0,rise),.11*Math.max(0,rise)]],
  hands:[[9-step*4,-20+limp],[4.1,-27.2+limp]]};
 const crouched={hip:[0,-12.4],tilt:.49+.086*breath,nod:.49,
  feet:[[10.8,-2,0],[-10.6,-1.74,.67]],hands:[[11,-13.3],[5.4,-18.25]]};
 const level=deck*sling;
 const prone={hip:[0,-6.2+level],tilt:-1.48+.021*breath,nod:.08,
  feet:[[19.98,-2.66+level,-1.17],[18.4,-2.15+level,-.99]],
  hands:[[-1,-10.2+level],[-6,-10.4+level]]};
 let pose=posture(posture(upright,crouched,kneel),prone,fall);
 if(t>27&&!p.fatal){
  // 治疗成功后先屈膝半坐，再用手掌撑地起身。与倒地使用不同的动作次序。
  const seated={hip:[0,-6.35],tilt:-.44,nod:.45,
   feet:[[18,-2,-.8],[10.2,-1.95,-.18]],hands:[[-10,-2],[0,-12.6]]};
  const standing={hip:[0,-21.3],tilt:.14,nod:.21,feet:[[4,-2,0],[-4,-2,.05]],
   hands:[[7,-23],[3.6,-29]]};
  pose=posture(pose,seated,smooth(t,27,27.86));
  pose=posture(pose,crouched,smooth(t,27.8,28.52));
  pose=posture(pose,standing,smooth(t,28.5,29.49));
 }
 MuFolk.field(c,{...pose,color,wrapped:t>11.82});
}

/* 两名救护员共用一根抬杆的高度和同一段位移。换脚只取决于已走距离，
   交替跨步时仍保持肩膀和手腕同步，落下担架后再松手。 */
function bearer(c,side,t,deck,lift,travel,color){
 const first=side===-1;
 const approach=first?smooth(t,9.3,10.94):smooth(t,13.2,15.04);
 const leave=smooth(t,26.88,28.66);
 const visible=(first?smooth(t,9.35,9.92):smooth(t,13.26,13.73))*(1-smooth(t,27.45,28.66));
 if(!visible)return;
 const shift=first?smooth(t,14.08,15.24):1;
 const handle=side*29.5;
 const x=first?mix(-57,mix(-15.5,handle,shift),approach)-leave*18:mix(58,handle,approach)+leave*18;
 const kneel=first?smooth(t,10.41,11.43):smooth(t,14.12,15.17);
 const squat=kneel*(1-lift)*(1-leave);
 const moving=Math.sin(PI*approach)+Math.sin(PI*leave);
 const walk=smooth(t,16.2,16.67)*(1-smooth(t,25.16,25.64));
 const gait=travel*haul*TAU/(size*21.2)+side*PI/2;
 const phase=(1-lift)*t*8.1+lift*gait;
 const stride=Math.sin(phase)*(walk*5.22+moving*5.95);
 const rise=Math.cos(phase)*(walk*3.5+moving*3.2);
 const pulse=Math.sin(t*6.2),care=first?1-shift:0;
 const tilt=.1+squat*(.96-.3*care+.055*pulse);
 const y=-21.8+10.1*squat+Math.abs(stride)*.13;
 const grip=smooth(t,14.45,15.22)*(1-smooth(t,26.84,27.55));
 const support=first?smooth(t,10.74,11.38)*(1-shift):0;
 const hands=[0,1].map(i=>{
  // 急救时双腕分别落在肩和上臂上，举起时换握前后两根木杆。
  const resting=[(i?-1:1)*(3.9-stride)+3,y-1.6];
  const pressed=[(i?-10:-6)-x,-10.2+1.14*pulse-i];
  const onPole=[handle-x+(i?-1.6:1.6),deck+(i?.82:-1.22)];
  return pair(pair(resting,pressed,support),onPole,grip);
 });
 const feet=[[mix(1.38+stride,7,squat),-2.08-Math.max(0,-rise),.12*Math.max(0,-rise)],
  [mix(-1.46-stride,-12.6,squat),-1.96-Math.max(0,rise),.085*Math.max(0,rise)+.32*squat]];
 c.save();c.globalAlpha*=visible;c.translate(x,0);
 oval(c,.7,.4,10.3,2.46,'#120f11a6');
 MuFolk.field(c,{medic:true,color,hip:[-4.1*squat,y],tilt,nod:.2*squat+.047*pulse,
  skin:first?'#dba278':'#af7041',feet,hands});
 c.restore();
}
function litter(c,y,color,front,a){
 if(a<=0)return;
 c.save();c.globalAlpha*=a;c.translate(0,y);
 if(!front){
  // 帆布中央承重下垂，末端两根握把留在抬手外侧。
  segment(c,'#2c2221',3.2,-34,-2.3,34,-2.3);
  segment(c,'#d3a261',1.54,-34,-2.3,34,-2.3);
  c.beginPath();c.moveTo(-25,-3.5);c.lineTo(25,-3.5);c.lineTo(24,2.3);
  c.quadraticCurveTo(0,6.1,-24,2.3);c.closePath();
  c.fillStyle='#8d7756';c.fill();c.strokeStyle='#251a18';c.lineWidth=1.25;c.stroke();
  oval(c,-18.4,-4.5,7.8,3.6,'#eadfbd');
 }else{
  segment(c,'#261f20',3.65,-35,1,35,1);
  segment(c,'#deb078',1.76,-35,.9,35,.9);
  for(const x of [-22,-12,11,22])segment(c,'#544133',1.63,x,-1.1,x+.8,2.2);
  c.fillStyle=color;c.fillRect(-7,0,14,4.7);
  MuFolk.badge(c,0,1.4,3.7);
  for(const x of [-29.5,29.5]){
   oval(c,x-1.6,1.1,2,1.93,'#2a1b15');oval(c,x-1.6,1,1.54,1.46,'#d3a176');
  }
 }
 c.restore();
}
function treatment(c,t,magic,color){
 const a=smooth(t,11,11.86)*(1-smooth(t,13.92,14.65));
 if(!a)return;
 c.save();c.globalAlpha*=a;
 // 急救包置于身前，药瓶只在施法时发光，便于从地面火光中辨认救护动作。
 c.fillStyle='#342a20';c.fillRect(7,-7,12,8);c.fillStyle='#eee1c1';c.fillRect(8,-6,10,6);
 c.fillStyle='#764b32';c.fillRect(8,-5.6,10,1);MuFolk.badge(c,13,-3,2.6);
 if(magic){
  const glow=c.createRadialGradient(-7,-11,1,-7,-11,17);
  glow.addColorStop(0,'#ecfffed9');glow.addColorStop(.24,'#92ffe7a1');glow.addColorStop(1,'#5bffbd00');
  oval(c,-7,-11,17,17,glow);
  for(let i=0;i<5;i++){
   const k=(t*1.13+i*.2)%1;
   c.globalAlpha=a*Math.sin(PI*k);
   const x=-6+Math.sin(TAU*k+i*4.4)*8,y=-10-k*20;
   segment(c,color,2.4,x,y-2,x,y+2);segment(c,'#effffb',1.45,x-1.9,y,x+1.9,y);
  }
 }
 c.restore();
}
function shroud(c,t,color){
 const cover=smooth(t,27,28.48);
 if(!cover)return;
 c.save();
 // 由足端展开军毯。只有确认为阵亡的记录才进入这一段，不提前暴露结果。
 c.beginPath();c.rect(25-51*cover,-22,52*cover,25);c.clip();
 c.beginPath();c.moveTo(-25,-1);
 c.quadraticCurveTo(-25,-17,-15,-14.2);c.quadraticCurveTo(-7,-16.2,2,-12.7);
 c.quadraticCurveTo(12,-16.6,16,-9.4);c.lineTo(23,-8.1);c.lineTo(25,0);
 c.quadraticCurveTo(2,2,-25,-1);c.closePath();c.fillStyle='#bfb6a0';c.fill();
 c.strokeStyle='#342c26';c.lineWidth=1.2;c.stroke();
 segment(c,'#f0e9d6',1.6,-17,-10,-9,-8);segment(c,'#9f927a',1.7,8,-9,5,-1);
 segment(c,color,4.6,-5.5,-12.6,-10,-1.76);segment(c,'#f4d196',.87,-2.45,-12.4,-6.6,-1.36);
 c.restore();
}
function draw(c,p,time){
 const t=ageOf(time,p);
 if(t<0||t>=30)return;
 const color=MuAtlas.colors[p.country]||'#8de4d6';
 const lift=smooth(t,15.2,16.2)*(1-smooth(t,25.64,26.9)),travel=movement(t);
 const sling=smooth(t,14.1,15.17)*(1-smooth(t,26.9,27.46));
 const phase=travel*haul*TAU/(size*21.2)+PI/2;
 const deck=-4.85-16.3*lift+lift*.68*Math.abs(Math.sin(phase));
 c.save();c.scale(size*p.dir,size);c.lineJoin=c.lineCap='round';
 c.globalAlpha*=(.44+.56*smooth(t,0,.28))*(1-smooth(t,29.38,30));
 oval(c,1,.56,10+13*smooth(t,6.98,8.2),3.35,'#17100ea6');
 litter(c,deck,color,false,sling);
 bearer(c,-1,t,deck,lift,travel,color);
 bearer(c,1,t,deck,lift,travel,color);
 patient(c,p,t,deck,sling,color);
 litter(c,deck,color,true,sling);
 treatment(c,t,p.magic,color);
 if(p.fatal)shroud(c,t,color);
 c.restore();
}
globalThis.MuRescue=Object.freeze({people,draw});
})();
