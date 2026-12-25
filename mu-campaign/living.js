/* 区块的风、水与野生动物。坐标始终采用各区块本地地表的 1200×840 单位，
   湿地、岸线、植被和田垄均来自实际地形。只对正在入镜的场景建立绘制缓存。 */
(()=>{
'use strict';
const tau=2*Math.PI,{sin,cos}=Math,cache=new WeakMap();
const fraction=x=>x-Math.floor(x);
function path(points){
 const line=new Path2D();
 for(const [x,y] of points)line.lineTo(x,y);
 return line;
}
function build(scene,seed){
 let state=seed;
 const next=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
 const pick=a=>a[Math.floor(next()*a.length)];
 const trees=scene.grove||[],buds=[];
 // 每个被选中的树冠上布置几个独立的末梢。枝干固定在原处，风沿林冠传递。
 const candidates=trees.filter(a=>a.x>8&&a.x<1192&&a.y>55&&a.y<900);
 for(let k=0;k<Math.min(58,candidates.length);k++){
  const q=candidates[Math.floor(k*candidates.length/Math.min(58,candidates.length))];
  const lean=next()<.5?-1:1;
  for(let a=0;a<3;a++){
   const x=q.x+lean*q.w*(.09+.13*next()),y=q.y-q.h*(.41+.3*next());
   buds.push({x,y,lean,phase:next()*tau,size:2.3+next()*3.1,
    color:q.i===7?'#dadfc8':q.i===2?'#cf8036':pick(['#819746','#88934b','#49682f','#b3ae51'])});
  }
 }
 const current=(scene.streams||[]).map(path),sea=scene.surf;
 const coast=sea?path(sea.line):null;
 const sparkles=scene.spray.filter((_,i)=>i%4===1).slice(0,86);
 // 薄云投影使用一次性低分辨率柔边遮罩，平移时只需采样一张透明图。
 const mist=document.createElement('canvas');mist.width=248;mist.height=130;
 const m=mist.getContext('2d');
 for(let i=0;i<14;i++){
  const x=45+next()*158,y=47+next()*38,d=20+next()*25;
  const grad=m.createRadialGradient(x,y,0,x,y,d);
  grad.addColorStop(0,'#1023372b');grad.addColorStop(.6,'#14283b13');grad.addColorStop(1,'#172f4200');
  m.fillStyle=grad;m.fillRect(x-d,y-d,2*d,2*d);
 }
 return {buds,current,coast,sea,sparkles,mist};
}
function weather(scene,seed){
 if(!cache.has(scene))cache.set(scene,build(scene,seed));
 return cache.get(scene);
}
function water(c,w,t){
 c.save();c.lineCap=c.lineJoin='round';
 // 河道路径按上游至下游排列。负的虚线相位使泡沫以恒定地面速度漂向河口。
 if(w.current.length)for(let i=0;i<4;i++){
  c.save();c.translate(5.5*sin(i*1.7+t*.43),i*6.5-9.75+1.7*cos(t*.92+i));
  c.lineWidth=i===1?2.4:1.3;
  c.setLineDash([12+i*2,7,2.5,26,5,31+i*9]);
  c.lineDashOffset=-(t*(18+i*3)+i*15);
  c.strokeStyle=i===1?'#d8f1d662':'#e5ffff6c';
  for(const route of w.current)c.stroke(route);
  c.restore();
 }
 if(w.coast){
  // 岸线在铺地时向陆地扩展了 34 个单位，浪头从深水向同一条浅滩推进。
  for(let j=0;j<3;j++){
   c.save();
   const f=fraction(t*.23+j/3),d=11+22*f;
   c.translate(-cos(w.sea.angle)*d,-sin(w.sea.angle)*d);
   c.setLineDash([24,8,13,22,4,6,15,19]);c.lineDashOffset=t*5+j*39;
   c.globalAlpha=.72*sin(f*Math.PI);
   c.lineWidth=2.4-1.4*f;c.strokeStyle='#f5ffe2';c.stroke(w.coast);
   c.translate(cos(w.sea.angle)*3,sin(w.sea.angle)*3);
   c.globalAlpha*=.56;c.lineWidth=.85;c.stroke(w.coast);
   c.restore();
  }
 }
 c.strokeStyle='#fff8d5';c.lineWidth=1.45;
 for(const [x,y,s,a] of w.sparkles){
  const f=fraction(.36*t+a),r=2+f*(s+4);
  c.globalAlpha=sin(f*Math.PI)*.63;
  c.beginPath();c.ellipse(x+f*3,y+sin(t+a)*1.25,r,r*.28,0,.1,2.8);c.stroke();
 }
 c.restore();
}
function fields(c,beds,t){
 c.save();c.lineCap='round';
 for(const {x,y,w,h,green} of beds){
  const phase=t*2.7-x*.037;
  // 每条田垄分别受风，麦秆从地面向上弯曲。明暗带经过后恢复原来的穗色。
  for(let row=0;row<2;row++){
   c.strokeStyle=green?(row?'#d5df79bf':'#40631e9a'):(row?'#ffe18bbd':'#76411d87');
   c.lineWidth=row?1.15:1.6;c.beginPath();
   for(let i=-w*.5+2;i<w*.5;i+=4){
    const bend=2.7*sin(phase-i*.081)+1.1*sin(phase*1.87+i*.036);
    for(let j=-h*.5+3;j<h*.5-2;j+=5){
     const dx=bend+sin(t*2+j*.6)*.86,px=x+i,py=y+j;
     c.moveTo(px+dx*row*.45,py-3*row);c.lineTo(px+dx,py-6.3-row);
    }
   }
   c.stroke();
  }
 }
 c.restore();
}
function ground(c,scene,m,t,cell,seed){
 const w=weather(scene,seed);
 water(c,w,t);
 if(scene.town?.fields.length)fields(c,scene.town.fields,t);
}
function canopy(c,w,t,seed){
 c.save();
 for(const q of w.buds){
  const {x,y,size,phase,lean}=q;
  const gust=sin(t*2.23-x*.012+y*.006)+.5*sin(t*4.2+phase);
  c.globalAlpha=.56+.18*sin(t*2+phase);
  c.fillStyle=q.color;
  c.beginPath();c.ellipse(x+gust*2.2,y+gust*lean*1.1,size,size*.43,-lean*.52+.35*gust,0,tau);c.fill();
 }
 // 落叶被阵风卷走，再在树下落地。每片的周期独立，离开再回来仍沿原来的轨迹。
 for(let i=0;i<w.buds.length;i+=6){
  const q=w.buds[i],f=fraction((t+q.phase*3)/(6.3+i%4));
  if(f>.74)continue;
  const a=f/.74,px=q.x+32*a+9*sin(a*11+q.phase),py=q.y+71*a+3*sin(a*tau*3);
  c.globalAlpha=.93*sin(Math.PI*a);
  c.fillStyle=i%4?'#dfaa46':q.color;c.beginPath();
  c.ellipse(px,py,3.6,1+cos(t*6+i)*.68,t*2.85+i,0,tau);c.fill();
 }
 c.restore();
}
/* 飞鸟顺风成群掠过，翼尖比肘关节稍迟折返。影子与实际高度分离，
   转向角采用轨迹导数，翅膀收拢时进入短暂滑翔。 */
function flock(c,t,seed,snow){
 for(let j=0;j<2;j++){
  const time=t+seed%27+j*13,phase=fraction(time/(j?31:23)),side=j?-1:1;
  const x=side>0?phase*1600-185:1385-phase*1600;
  for(let i=0;i<(j?3:5);i++){
   const dx=Math.floor((i+1)/2)*29,sign=i%2?1:-1;
   const a=time*.65-i*.19,y=(j?620:178)+sin(a)*14+88*sin(phase*5+j)+sign*dx*.65;
   const px=x-side*dx,py=y+sin(t*1.95+i)*2;
   if(px<-30||px>1230)continue;
   const f=time*9+i*.9,wing=Math.min(1,1.8+2*sin(a*.8))*sin(f);
   c.save();c.translate(px+14,py+38);c.fillStyle='#1c150a46';
   c.beginPath();c.ellipse(0,0,7,2+Math.abs(wing),0,0,tau);c.fill();c.restore();
   c.save();c.translate(px,py);c.scale(side*(j?.82:1),j?.82:1);
   c.rotate(.13*cos(a));c.fillStyle=snow?'#2b363b':'#252f33';c.strokeStyle='#191e21';c.lineWidth=.7;
   c.beginPath();c.moveTo(-6,1);c.lineTo(-2,-1);c.lineTo(4,-1);c.lineTo(7,0);c.lineTo(2,2);c.closePath();c.fill();
   for(const dir of [-1,1]){
    const y1=wing*3+dir*2.7,y2=wing*7+dir*5+sin(f-.8)*1.4;
    c.beginPath();c.moveTo(2,0);c.quadraticCurveTo(2,y1,-5,y2);c.lineTo(-3,y1);c.lineTo(-2,1);c.closePath();
    c.fillStyle=dir>0?'#e6e1ce':'#67685f';c.fill();c.stroke();
   }
   c.restore();
  }
 }
}
/* 火塘周围的猎犬与居民按脚点一起排序。步频取自一周的实际路程，
   拐弯时身体缩短，前后腿交替落地，尾巴和耳朵各自随步态轻摆。 */
function hound(c,x,y,a,t){
 const stride=19*a-3.35*sin(2*a),ear=sin(2*stride);
 const right=cos(a),side=right>=0?1:-1;
 c.save();c.translate(x,y);
 function ellipse(x,y,w,h,fill,angle=0){
  c.fillStyle=fill;c.beginPath();c.ellipse(x,y,w,h,angle,0,tau);c.fill();
 }
 ellipse(1,1,16,4,'#271c1480');
 c.scale(side*(.42+.58*Math.abs(right)),1);
 c.lineJoin=c.lineCap='round';
 for(const front of [-1,1])for(const dir of [-1,1]){
  const phase=front*dir,dx=sin(stride)*phase,dy=Math.max(0,cos(stride)*phase);
  const base=front*8+dir;
  c.strokeStyle=dir<0?'#422615':'#ac6535';c.lineWidth=2.9;
  c.beginPath();c.moveTo(base,-11);c.lineTo(base+dx*3+front*1.8,-5-dy);
  c.lineTo(base+dx*5,-1-4*dy);c.stroke();
  ellipse(base+dx*5+.6,-1-4*dy,2,1.15,'#ecd0a0');
 }
 c.translate(0,ear*.72);
 c.strokeStyle='#773d20';c.lineWidth=4;
 c.beginPath();c.moveTo(-9,-10);c.quadraticCurveTo(-20,-9,-16,-18+sin(t*8)*3);c.stroke();
 ellipse(-16,-18+sin(t*8)*3,2.2,2.7,'#efdfbc');
 ellipse(0,-10,11.5,5.4,'#8a4726');ellipse(1,-8,8,3.3,'#edcc98');
 ellipse(5,-12,7.7,4.7,'#9c5527',-.43);ellipse(8,-11,3,4.6,'#f0ddb6',-.27);
 c.translate(11,-15+sin(stride)*.95);c.rotate(.15*sin(t*2));
 ellipse(0,0,5.3,4.7,'#af6233');ellipse(4,1,4.8,2.3,'#f7e3b8');
 for(const k of [-1,1]){
  c.fillStyle='#6b341c';c.beginPath();c.moveTo(k*2-2,-2);
  c.lineTo(k*2-1,-8+ear*.48);c.lineTo(k*2+2.4,-3);c.fill();
 }
 ellipse(8,0,1.4,1.2,'#281b13');ellipse(2,-1.6,.97,.97,'#100902');c.restore();
}
function actors(scene,m,t){
 const list=[];
 if(m.stage===0){
  const a=t*.46+(m.seed%47),x=600+102*sin(a),y=445+51*cos(a);
  list.push({y,wall:c=>hound(c,x,y,a,t)});
 }
 return list;
}
function artifacts(c,scene,m,t){
 for(const item of scene.props){
  if(item.a!==1||item.i!==6)continue;
  c.save();c.translate(item.x,item.y-item.h*.39);
  const pulse=.53+.32*sin(t*2.45+item.x)+.13*cos(t*5.34);
  c.globalCompositeOperation='lighter';c.globalAlpha*=pulse;
  const r=item.w*.57,g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,'#3de9ffbb');g.addColorStop(1,'#138dc300');
  c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);
  for(let i=0;i<6;i++){
   const q=fraction(t*.32+i/6+item.y),a=i*23+q*3;
   c.fillStyle='#a8ffff';c.beginPath();c.arc(r*.66*sin(a),-q*r*1.37,1.37*sin(q*Math.PI),0,tau);c.fill();
  }
  c.restore();
 }
 if(m.stage!==0)return;
 // 兽皮架上晾晒的两束染色皮条，固定端不动，自由端按风速滞后。
 for(const p of scene.props)if(p.a===0&&p.i===2){
  c.save();c.translate(p.x-p.w*.21,p.y-p.h*.74);
  for(let j=0;j<2;j++){
   c.beginPath();
   for(let i=0;i<=10;i++){
    const q=i*.1,u=q*(17+4*sin(t*2.8+p.x)),v=q*(7+4*j+4*sin(q*6-t*4+p.x));
    c.lineTo(u,v);
   }
   c.strokeStyle=j?'#e7b451':'#a84422';c.lineWidth=2.6;c.stroke();
  }
  c.restore();
 }
}
function air(c,scene,m,t,cell,seed){
 const w=weather(scene,seed),time=t+(seed%997)/31;
 c.save();
 artifacts(c,scene,m,t);
 canopy(c,w,time,seed);
 // 薄云以共同风向漂移，投影缓慢扫过林缘与屋顶，避免地块周期性整屏变暗。
 c.globalAlpha=.53;
 for(let j=0;j<3;j++){
  const x=fraction(time/66+j/3)*2200-780;
  c.drawImage(w.mist,x,95+j*275+66*sin(time*.15+j)-167,770,387);
 }
 c.restore();
 flock(c,time,seed,cell.biome==='冰原');
}
globalThis.MuLiving={ground,air,actors};
})();
