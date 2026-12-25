/* 战损只读取地块记录，不修改模拟数据或原图集。每栋建筑的损毁方向和
   材料由固定种子决定。只在跨过战损档位时重绘静态断面；火、烟按游戏秒推进。 */
(()=>{
'use strict';
const tau=Math.PI*2,clamp=(a,b=0,c=1)=>Math.max(b,Math.min(a,c));
const cache=new WeakMap(),layouts=new WeakMap();
const unused={sprite:()=>false,layers:[],broken:new Set()};
const grade=value=>globalThis.MuScars?.grade?.(value)||(!value?0:value<25?1:value<50?2:value<75?3:4);
function random(seed){
 let x=seed>>>0;
 return (a=0,b=1)=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return a+(b-a)*x/4294967296};
}
function polygon(c,pts,fill,stroke,width=.5){
 c.beginPath();c.moveTo(...pts[0]);
 for(let j=1;j<pts.length;j++)c.lineTo(...pts[j]);
 c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function line(c,x,y,b,v,ink,w=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(b,v);c.strokeStyle=ink;c.lineWidth=w;c.stroke();
}
function oval(c,x,y,w,h,color){
 c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=color;c.fill();
}
function wash(c,x,y,r,color,edge='#1c151000'){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,edge);
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
}
/* 烧灼后木梁仍有受光面，折口露出较亮的木芯。 */
function timber(c,x,y,u,v,w=3,burned=false){
 c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x));
 const l=Math.hypot(u-x,v-y);
 polygon(c,[[0,0],[l+1,0],[l-1,w*.4],[l+1,w],[0,w]],burned?'#392619':'#885332','#21160e',.7);
 line(c,.2,.2,l,.2,burned?'#bd8255':'#ebb676',.75);
 line(c,0,w*.58,l*.83,w*.51,burned?'#1d120c':'#5d371d',.56);
 line(c,l-.7,.5,l,w-.1,'#da955b',.76);
 if(w>2.4)oval(c,1.8,w*.5,.51,.51,'#151412');
 c.restore();
}
const stone=[
 ['#625143','#988571','#c5b399'],['#5d5349','#8c8071','#bfae94'],
 ['#493c31','#6c5a4c','#ae9674'],['#382d23','#544037','#8d7060'],
 ['#643520','#9e522c','#d9814d'],['#403e40','#67605e','#8e8b88']
];
/* 碎石由正面、顶面和背光面构成。瓦片更薄，室内焦黑，落在外圈的
   石块保留浅色断面，不用平涂色块覆盖房屋。 */
function block(c,x,y,w,h,palette=0){
 const [side,face,top]=stone[palette],d=Math.min(w*.28,h*.57);
 polygon(c,[[x,y-h],[x+w-d,y-h],[x+w,y-h-d],[x+w,y-d],[x+w-d,y],[x,y]],side,'#23160eba',.5);
 polygon(c,[[x,y],[x,y-h],[x+w-d,y-h],[x+w-d,y]],face);
 polygon(c,[[x,y-h],[x+d,y-h-d],[x+w,y-h-d],[x+w-d,y-h]],top);
 line(c,x+.3,y-h+.2,x+w-d,y-h+.2,'#ffe1b175',.42);
}
function rubble(c,r,x,y,w,height,count,palette=4){
 oval(c,x,y,w*.52,height*.38,'#21191165');
 const pieces=[];
 for(let j=0;j<count;j++){
  const a=r(-1,1),px=x+a*w*.5,py=y+r(-height*.78,height*.34)*(1-a*a);
  pieces.push({x:px,y:py,z:r(.35,1.26),turn:r(-.55,.55)});
 }
 pieces.sort((a,b)=>a.y-b.y);
 for(const a of pieces){
  const type=r()<.25?palette:Math.floor(r(0,4));
  c.save();c.translate(a.x,a.y);c.rotate(a.turn);c.scale(a.z,a.z);
  block(c,-2,1,r(3,7),type>3?r(.65,1.3):r(1.6,4.1),type);c.restore();
 }
}
function crack(c,r,x,y,depth){
 const n=6,dir=r()<.5?-1:1;
 for(let j=0;j<n;j++){
  const u=x+dir*r(-3,4),v=y+depth/n;
  line(c,x+.8,y,u+.8,v,'#deab7178',.85);
  line(c,x,y,u,v,'#211a14',2.1-.25*j);
  if(j===2||j===4)line(c,x,y,x-dir*r(2,6),y+3,'#311f12',.81);
  x=u;y=v;
 }
}
/* 修缮时保留梯子、脚手架木平台、斜撑、绳结及待用建材。 */
function scaffold(c,x,y,w,h){
 const bottom=y,top=y-h;
 for(let i=0;i<3;i++){
  const u=x+i*w*.5;
  timber(c,u,bottom,u,top-3,2.3);
  if(i<2)timber(c,u+1,bottom-4,u+w*.5,top+7,1.5);
 }
 for(let j=0;j<2;j++){
  const v=top+5+j*h*.46;
  timber(c,x-3,v,x+w+5,v,2.6);
  for(let i=0;i<3;i++)for(let k=0;k<3;k++)line(c,x+i*w*.5-1,v+k,x+i*w*.5+3,v+k-1,'#e3bb7f',.59);
 }
 timber(c,x+w+2,bottom+1,x+w-4,top+3,1.4);
 timber(c,x+w+8,bottom+1,x+w+2,top+3,1.4);
 for(let j=0;j<5;j++){
  const u=x+w+1-j,v=bottom-j*h/6;
  line(c,u,v,u+7,v,'#e1b677',1.2);
 }
 for(let i=0;i<4;i++)block(c,x+i%2*6,bottom+1-3*Math.floor(i/2),6,3,i%2);
}
/* 在模型自己的透明画布上挖开屋顶或城防，地面、街道和背后物体保留可见。
   source-atop 只烧灼现有材质，destination-out 才裁去实际缺损部分。 */
function hole(c,outline,burn=7){
 c.save();c.globalCompositeOperation='source-atop';
 polygon(c,outline,null,'#351d1088',burn*2.1);
 polygon(c,outline,null,'#241912dd',burn);
 polygon(c,outline,null,'#9e744f84',1.25);
 c.globalCompositeOperation='destination-out';polygon(c,outline,'#000');c.restore();
}
function affected(p){
 if(p.a!==0&&p.a!==2)return;
 if(p.role==='gate'||p.role==='tower')return 'wall';
 if(p.role==='granary'||p.role==='mill'||p.role==='shed'||p.a===2&&p.i===10)return 'granary';
 if(p.role==='hall'||p.a===0&&p.i===0)return 'hall';
 if(p.role==='forge'||p.a===0&&p.i===2)return 'forge';
 if(p.a===2&&[6,7,11].includes(p.i)||p.a===0&&p.i===3)return;
 return 'homes';
}
function plate(x,y,w,h){
 const canvas=document.createElement('canvas'),k=3;
 canvas.width=Math.ceil(w*k);canvas.height=Math.ceil(h*k);
 const c=canvas.getContext('2d');c.scale(k,k);c.translate(-x,-y);
 c.lineJoin='round';c.lineCap='round';
 return {c,paint:ctx=>ctx.drawImage(canvas,x,y,canvas.width/k,canvas.height/k)};
}
/* 轻伤只抽掉屋面几排瓦，不给屋顶套一圈黑边。依建筑檐线选破口位置，
   在暗部露出木椽，沿还在原位的瓦垄补出断边和几片翘起的瓦。 */
function roof(c,p,r,steel,material,repaired){
 const gate=p.role==='gate',mill=p.role==='mill',tower=p.role==='tower';
 const hall=p.role==='hall'&&steel;
 const x=gate?32:hall?23:mill?4:tower?6:r(-3,13);
 const y=gate?-81:hall?-60:mill?-42:tower?-76:r(-69,-61);
 const ink=steel?'#4e4d4d':material===2?'#895935':'#863d1d';
 const edge=steel?'#ada29a':material===2?'#e2bc7c':'#e78e59';
 c.save();c.globalCompositeOperation='source-atop';
 c.translate(x,y);c.rotate(r(-.34,-.08));
 const scale=gate?.69:hall?.83:1;
 c.scale(scale,scale);
 if(!repaired){
  const outline=[[-13,-6],[-9,-5],[-10,-8],[-2,-7],[2,-4],[7,-5],[10,-2],[7,1],[13,3],[10,7],[5,6],[3,9],[-4,6],[-8,6],[-6,2],[-12,1]];
  polygon(c,outline,'#2c2017');
  for(let j=0;j<4;j++)line(c,-9,-4+j*2.4,7,-2+j*2.3,j%2?'#4c3322':'#392415',1);
  for(let j=-1;j<=1;j++){
   const u=j*5;
   line(c,u-3,-6,u+1,j===1?1:6,'#211912',2.5);
   line(c,u-4,-6,u,j===1?1:6,'#9d6d46',.91);
  }
  line(c,-11,-2,3,1,'#6c4226',1.6);line(c,-11,-2,3,1,'#be8851',.55);
 }
 for(let j=0;j<5;j++)for(let i=0;i<7;i++){
  const u=(i-3)*4.3+j*.72,v=(j-2)*3.7;
  if(!repaired&&i>0&&i<6&&j>=1&&j<=3&&Math.abs(i-3)+Math.abs(j-2)<3)continue;
  if(repaired&&Math.abs(i-3)+Math.abs(j-2)>2)continue;
  const h=r(2.4,4.5),lift=r(-1.3,.6);
  polygon(c,[[u,v-h],[u+3.7,v-h+.7],[u+5.2,v+lift],[u+1.1,v]],ink,'#261909a3',.5);
  line(c,u+1,v,u+4.9,v+lift,edge,.73);line(c,u+.75,v-3,u+1.1,v,edge,.42);
 }
 if(!repaired){
  const u=r(2,8);
  line(c,u,7,u-1,12,'#362212',1.1);line(c,u-1,12,u+3,14,'#301b0f',.86);
  line(c,u+3,14,u+1,20,'#412818',.67);line(c,u+2,14,u+6,15,'#372110',.56);
 }
 c.restore();
}
/* 破口处仍然能辨认建筑用途。磨坊留倒下的风帆，工坊留锈蚀的铜管，
   议事厅的晶冠折断在台基上，衣食用物则由谷袋及旧木桶表现。 */
function remains(c,p,r,level){
 if(level<3)return;
 if(p.role==='mill'){
  c.save();c.translate(-18,-9);c.rotate(-.29);
  polygon(c,[[-6,-2],[19,-2],[22,-6],[29,-4],[36,-9],[33,-12],[-6,-9]],'#c3ab80','#553e24');
  for(let k=0;k<5;k++)line(c,k*7-4,0,k*7-5,-10,'#593d27',1.25);
  timber(c,-10,-2,40,-2,3);c.restore();
 }else if(p.role==='hall'){
  for(let j=0;j<3;j++){
   const x=-21+j*5,y=-5,rise=r(8,16);
   polygon(c,[[x,y],[x-3,y-rise*.61],[x,y-rise],[x+4,y-5]],'#335860','#211f1d');
   polygon(c,[[x,y],[x-3,y-rise*.61],[x,y-rise],[x+1,y-5]],'#64979a');
   line(c,x-2,y-rise*.6,x,y-rise,'#c3ceab',.8);
  }
  for(let j=0;j<3;j++)line(c,-25,-6+j*1.4,-8,-8+j*1.4,j%2?'#654321':'#cca05c',1.4);
 }else if(p.role==='forge'){
  c.save();c.translate(9,-12);c.rotate(-.41);
  for(let j=0;j<4;j++)line(c,0,-j*2,24,-j*2,['#442b1f','#7c4224','#b86b38','#d1955d'][j],2);
  for(const u of [0,6,19,24])line(c,u,1,u,-8,'#523629',1.6);
  oval(c,25,-3,2.6,5,'#ad7749');oval(c,25,-3,1.9,3.9,'#2d1e16');c.restore();
 }else if(p.role==='granary'){
  oval(c,-14,-6,9,5,'#956e49');oval(c,-14,-8,8,3.4,'#c3a06a');
  for(let i=0;i<23;i++)oval(c,r(-11,11),r(-6,0),1,.55,'#e3b75c');
 }
}
/* 坐标以脚点为原点，屋宽和檐高分别归一到 100。战损侧由种子决定，
   只翻转新增的断面，不二次镜像建筑原画。 */
function house(p,model,level,rebuilding,seed){
 const r=random(seed),side=r()<.5?1:-1,gate=p.role==='gate',tower=p.role==='tower';
 const steel=gate||tower||p.role==='hall'&&model.stage===2;
 const low=p.a===0&&p.i<5||p.role==='market';
 const palette=steel?5:low?2:4;
 const frame=plate(p.x-p.w*.73,p.y-p.h*1.17,p.w*1.46,p.h*1.42);
 const c=frame.c;
 MuDistrictMotion.sprite(c,p.role==='mill'?{...p,brokenBlades:level}:p,model,0,1);
 c.translate(p.x,p.y);c.scale(side*p.w/100,p.h/100);
 c.save();c.globalCompositeOperation='source-atop';
 if(level){
  c.fillStyle=['','#29170c10','#26160d31','#28160f57','#211b178b'][level];c.fillRect(-60,-113,120,124);
  if(level>1){
   wash(c,9,-57,14+level*7,'#21181499');
   crack(c,r,1,-70,33);crack(c,r,9,-58,25);crack(c,r,-23,-53,34);
  }
 }else{
  /* 新瓦和补砌石块略浅，不再冒烟，也不阻断工坊生产。 */
  roof(c,p,r,steel,palette,true);
  c.restore();return frame.paint;
 }
 c.restore();
 if(level===1){
  roof(c,p,r,steel,palette,false);
  rubble(c,r,24,-2,26,4,9,palette);
 }
 if(level===2){
  /* 一整片屋面塌进楼内。透过缺口可见暗色内墙、楼板和几根断裂的檩条。 */
  const cut=[[-14,-111],[-10,-83],[-5,-78],[-7,-68],[-2,-63],[-4,-56],[3,-52],[5,-47],
    [12,-49],[15,-43],[23,-46],[23,-53],[31,-56],[28,-63],[34,-72],[31,-111]];
  hole(c,cut);
  if(!low){
   polygon(c,[[-5,-65],[9,-76],[27,-61],[32,-55],[15,-42],[0,-50]],'#311d14','#281a10');
   for(let j=0;j<3;j++)line(c,1,-59+j*4,26,-64+j*4,'#855533',1.6);
   timber(c,10,-49,10,-77,3.4,true);
   timber(c,-7,-65,11,-78,3.7,true);timber(c,11,-78,24,-64,3,true);
  }
  timber(c,-5,-54,29,-62,3.5,true);timber(c,22,-46,15,-65,2.8,true);
  for(let j=0;j<7;j++)block(c,r(1,25),-46+r(-6,2),r(3,7),r(1,3),palette);
  rubble(c,r,25,-2,51,10,32,palette);
  timber(c,6,-4,41,-11,3,true);
 }
 if(level===3){
  const cut=[[-26,-112],[-25,-83],[-19,-76],[-22,-69],[-15,-62],[-16,-53],[-8,-52],
   [-12,-43],[-3,-40],[-4,-32],[2,-29],[8,-25],[6,-20],[14,-21],[18,-15],[24,-16],
   [26,-22],[34,-19],[36,-24],[43,-21],[49,-26],[58,-24],[58,-112]];
  hole(c,cut,10);
  polygon(c,[[-15,-49],[-3,-53],[6,-42],[18,-45],[18,-27],[33,-24],[37,-12],[6,-11],[-10,-35]],'#40291c');
  for(let j=0;j<5;j++)line(c,-8,-43+j*4,16,-39+j*4,'#875838',1.2);
  timber(c,-12,-56,21,-41,4,true);timber(c,-6,-35,9,-59,3.6,true);
  timber(c,13,-19,13,-44,4.5,true);timber(c,32,-17,35,-37,3.5,true);
  for(let j=0;j<5;j++)for(let i=0;i<5-j;i++)block(c,9+i*6+j*2,-11-j*3.5,6,3.5,r()<.5?2:1);
  rubble(c,r,18,-7,73,18,62,palette);
  timber(c,-3,-23,27,-5,4,true);timber(c,24,-5,46,-18,4,true);
  rubble(c,r,6,0,72,8,19,palette);
 }
 if(level===4){
  const rim=[];
  for(let x=-53;x<=58;x+=5)rim.push([x,r(-16,-5)-Math.max(0,-x-22)*.55]);
  hole(c,[...rim,[60,-113],[-54,-113]],12);
  oval(c,0,-6,50,10,'#362418ae');
  polygon(c,[[-42,-17],[-15,-32],[38,-24],[46,-11],[9,-3],[-40,-5]],'#403028','#211912');
  for(let i=0;i<7;i++)line(c,-30+i*9,-22,-41+i*9,-9,'#62402c',1.25);
  /* 两端残垣错缝砌筑，中间留出烧穿的梁窝。 */
  for(let j=0;j<7;j++){
   const n=Math.max(1,5-j);
   for(let i=0;i<n;i++)block(c,-39+i*7+(j%2)*2.7,-12-j*3.2,7,3.2,r()<.4?3:1);
   if(j<4)for(let i=0;i<4-j;i++)block(c,35-i*7-(j%2)*3,-15-j*3.1,7,3.1,2);
  }
  timber(c,-19,-15,-23,-41,4,true);timber(c,22,-13,28,-35,4,true);
  timber(c,-26,-30,-9,-24,3.5,true);
  rubble(c,r,0,-10,89,20,90,palette);
  timber(c,-32,-9,4,-19,4.1,true);timber(c,2,-17,34,-6,4,true);
  for(let i=0;i<4;i++)timber(c,-13+i*3,-10+i*.6,-8+i*3,-18+i*.7,1.3,true);
  rubble(c,r,0,-2,92,10,42,palette);
 }
 remains(c,p,r,level);
 if(gate&&level>=3){
  /* 门楼横梁折断后从顶端裁到地面，门洞必须透出后方真实街道。 */
  const g=level===3?10:18;
  hole(c,[[-g-4,-106],[-g,-61],[-g-3,-42],[-g,-31],[-g+3,-16],[-g-3,7],
   [g+4,7],[g-2,-12],[g,-25],[g+4,-39],[g,-72],[g+5,-106]],5);
  for(const direction of [-1,1])rubble(c,r,direction*(g+12),-1,20,8,16,1);
 }
 if(rebuilding){
  const platform=level===4?38:level===3?49:68;
  scaffold(c,gate?-40:-22,1,gate?22:49,platform);
 }
 return frame.paint;
}
/* 同一道城墙按纵深被分成多个切片。先把每片转换为沿墙中心线的坐标：
   横轴沿地面的水平投影，纵轴始终竖直，故高低不受墙体方向影响。 */
function chooseCuts(scene,seed,level){
 const strips=Array.from(new Set(scene.props.filter(p=>p.rampart).map(p=>p.rampart.strip)))
  .filter(p=>Math.abs(p.t[0])>.69&&p.length>52);
 const r=random(seed);
 const scored=strips.map(p=>({p,weight:r()+.5*Math.abs(p.t[0])+(p.center[1]>550?.95:0)}));
 scored.sort((a,b)=>b.weight-a.weight);
 const cuts=new Map();
 for(const {p} of scored.slice(0,[2,2,3,4,6][level])){
  const [x,y]=p.center,slope=p.t[1]/p.t[0];
  const radius=Math.min([14,11,17,22,28][level],Math.abs(p.length*p.t[0])*.39);
  const bottom=[-21,-20,-10,10,11][level],half=radius*(level>2?.52:.26);
  const contour=[[-radius,-44],[-radius,-30],[-radius+3,-25],[-.76*radius,-23],
   [-.84*radius,-19],[-.62*radius,-18],[-half-1,bottom-3],[-half,bottom],
   [half,bottom],[half-2,bottom-5],[radius*.61,-17],[radius*.72,-18],[radius*.69,-23],
   [radius,-27],[radius,-43]];
  cuts.set(p,{x,y,slope,radius,half,contour,level,seed:seed^Math.imul(p.index+1,87011)});
 }
 return cuts;
}
function wallImage(p,cut){
 const {x,y,w,h}=p.rampart;
 const frame=plate(x,y,w,h),c=frame.c;
 p.wall(c);
 c.transform(1,cut.slope,0,1,cut.x,cut.y);
 hole(c,cut.contour,6);
 return frame.paint;
}
function wallDebris(c,cut,repair){
 const {x,y,slope,radius:w,half,level,seed}=cut,r=random(seed);
 c.save();c.transform(1,slope,0,1,x,y);
 if(level===0){
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)block(c,-9+i*6+j*2,-12-3.4*j,6,3.3,0);
 }else{
  for(const side of [-1,1]){
   c.save();c.scale(side,1);
   /* 断面有可见宽度，石块从墙基逐层退台，不能把通路重新填住。 */
   for(let j=0;j<(level>=3?7:level===2?4:2);j++){
    const u=half+j*(w-half)/7;
    block(c,u,(level>=3?2:level===2?-12:-21)-j*3.4,r(4,7),3.4,j%3);
   }
   rubble(c,r,half+5,4,level<3?10:18,level<3?4:8,8+level*5,0);
   if(level>=2)timber(c,half+1,3,half+11,-7,2.2,true);
   c.restore();
  }
  if(repair)scaffold(c,-w-1,6,2*w-8,34);
 }
 c.restore();
}
function shadow(p,cuts){
 const mask=new Path2D();mask.rect(-40,-60,1300,980);
 for(const cut of cuts.values()){
  if(cut.level<3)continue;
  const u=cut.half;
  mask.rect(cut.x-u,cut.y-21,2*u,42);
 }
 return c=>{c.save();c.clip(mask,'evenodd');p.wall(c);c.restore()};
}
/* 火舌内部亮黄，外缘赤红。烟柱和飞灰的位移取决于游戏秒而非帧数。
   八秒后停止明火并搭起脚手架，换成低处的修缮扬尘。 */
function plume(c,p,t,elapsed){
 const {x,y,size,level,seed}=p;
 c.save();c.translate(x,y);c.scale(size,size);
 const phase=t+seed%97;
 if(elapsed>=8){
  const f=(phase*.81)%1;
  for(let j=0;j<4;j++){
   const a=(f+j*.24)%1;
   c.globalAlpha=(1-a)*.36;
   wash(c,Math.sin(phase+j)*5+a*8,2-a*12,4+a*8,'#e7cca0','#e4d0a400');
  }
  c.restore();return;
 }
 const heat=clamp((8-elapsed)/2)*(.55+level*.125);
 c.globalAlpha=heat;
 for(let j=0;j<9;j++){
  const a=(phase*.37+j/9)%1;
  c.globalAlpha=heat*(1-a)*.76;
  const drift=(9+level*3)*a+Math.sin(phase*1.7+j*.7)*a*5;
  wash(c,drift,-7-a*54,6+14*a,j%3?'#342d29':'#706051','#63584d00');
 }
 c.globalAlpha=heat;
 c.globalCompositeOperation='lighter';
 wash(c,0,-4,13+Math.cos(t*5)*2,'#ff6a1b9c','#f46b0900');
 c.globalCompositeOperation='source-over';
 for(let j=-2;j<=2;j++){
  const q=phase*6+j*2.1,h=(11+level*2-Math.abs(j)*3)*(1+.23*Math.cos(q)),x=j*3;
  const bend=2.2*Math.sin(q*.54)+3;
  const g=c.createLinearGradient(x,1,x,-h);
  g.addColorStop(0,'#fff4ac');g.addColorStop(.37,'#ffae28');g.addColorStop(.8,'#ef4b0b');g.addColorStop(1,'#e95d0d15');
  c.beginPath();c.moveTo(x-3,0);c.bezierCurveTo(x-5,-h*.45,x+3,-h*.7,x+bend,-h);
  c.quadraticCurveTo(x+6,-h*.24,x+3,0);c.closePath();c.fillStyle=g;c.fill();
 }
 for(let j=0;j<8;j++){
  const a=(phase*.87+j*.127)%1;
  const u=Math.sin(phase*3+j)*6+11*a,v=-a*34;
  c.globalAlpha=heat*(1-a);line(c,u,v,u+.7,v-1.8,'#ffe070',1.14);
 }
 c.restore();
}
function cached(p,key,make){
 const last=cache.get(p);
 if(last?.key===key)return last.paint;
 const paint=make();cache.set(p,{key,paint});return paint;
}
function build(scene,model,seed,levels,peaks,repair){
 const painters=new Map(),broken=new Set(),sources=[],extras=[];
 const cuts=scene.town?.fort&&(levels.wall||peaks.wall)?chooseCuts(scene,seed,levels.wall):new Map();
 if(cuts.size){
  for(const p of scene.props){
   const cut=cuts.get(p.rampart?.strip);
   if(p.wallShadow&&levels.wall>=3)painters.set(p,shadow(p,cuts));
   if(!cut||!levels.wall)continue;
   painters.set(p,cached(p,seed+'/w/'+cut.level,()=>wallImage(p,cut)));broken.add(p);
  }
  for(const cut of cuts.values()){
   const {x,y,level}=cut;
   const frame=plate(x-55,y-68,110,118);
   wallDebris(frame.c,cut,repair);
   extras.push({y:y+9,wall:frame.paint});
   if(level)sources.push({x:x+cut.half,y:y-3,size:.81,seed:cut.seed>>>0,level,priority:3});
  }
 }
 const groups={};
 for(const p of scene.props){
  const key=affected(p);
  if(!key||!levels[key]&&!peaks[key])continue;
  const salt=(seed^Math.imul(Math.round(p.x*7+p.y*109),73531))>>>0;
  (groups[key]??=[]).push({p,salt,priority:random(salt)()});
 }
 for(const [key,group] of Object.entries(groups)){
  const depth=levels[key],peak=Math.max(peaks[key],depth);
  group.sort((a,b)=>a.priority-b.priority);
  for(let i=0;i<group.length;i++){
   const {p,salt}=group[i];
   /* 同街民居分批受损，不让所有房屋同时失去屋顶。重要设施按照记录档位
      精确表现。修复后仍沿用原来命中的街坊，留下一小块新瓦或新石。 */
   const variation=key==='homes'||p.role==='tower'?Math.floor(i*2.35/group.length):0;
   if(peak<=variation)continue;
   const level=Math.max(0,depth-variation);
   if(p.role==='mill'&&!level)continue;
   painters.set(p,cached(p,[salt,level,repair&&level>0].join('/'),()=>house(p,model,level,repair,salt)));
   if(!level)continue;
   broken.add(p);
   const side=random(salt)()<.5?-1:1,gate=p.role==='gate';
   const x=p.x+side*p.w*(gate?.29:repair?.13:.08);
   const y=p.y-p.h*(repair?.15:[0,.59,.48,.28,.12][level]);
   sources.push({x,y,size:clamp(p.w/68,.55,1.64),level,seed:salt,
    priority:gate?5:key==='homes'||p.role==='tower'?1:4});
  }
 }
 sources.sort((a,b)=>b.priority-a.priority||b.level-a.level||b.size-a.size);
 return {broken,extras,sources:sources.slice(0,10),sprite(c,p){
  const paint=painters.get(p);
  if(!paint)return false;
  paint(c);return true;
 }};
}
function prepare(scene,record,model,time){
 if(!record?.damage||!scene?.props)return unused;
 const keys=['wall','granary','forge','homes','hall'];
 const levels={},peaks={};
 for(const k of keys){
  levels[k]=grade(record.damage[k]||0);peaks[k]=grade(record.peak?.[k]||0);
 }
 const elapsed=Math.max(0,time-record.last),repair=elapsed>=8,seed=(record.seed??model.seed)>>>0;
 const key=[seed,repair,...Object.values(levels),...Object.values(peaks)].join('/');
 let layout=layouts.get(scene);
 if(layout?.key!==key){
  layout=build(scene,model,seed,levels,peaks,repair);layout.key=key;layouts.set(scene,layout);
 }
 const {broken,sprite,extras,sources}=layout;
 const layers=extras.slice();
 for(const p of sources)layers.push({y:p.y+45,wall:c=>plume(c,p,time,elapsed)});
 return {broken,sprite,layers};
}
globalThis.MuDamage={prepare};
})();
