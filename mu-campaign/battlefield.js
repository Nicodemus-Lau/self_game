/* 战后遗迹属于地块。采用城外原有的道路、岸线和农田选址，
   不将坟冢画在河床或城门里。缓存只跟随两块可见地表的生命周期。 */
(()=>{
'use strict';
const cache=new WeakMap(),pi=Math.PI;
function poly(c,col,pts,line=0){
 c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);
 if(line){c.lineWidth=line;c.strokeStyle=col;c.stroke()}
 else{c.closePath();c.fillStyle=col;c.fill()}
}
function oval(c,col,x,y,w,h){
 c.beginPath();c.ellipse(x,y,w,h,0,0,pi*2);c.fillStyle=col;c.fill();
}
function choose(scene,seed){
 const town=scene.town,locations=[];
 const dry=(x,y)=>{
  for(const dx of [-45,-21,0,21,45])for(const dy of [-14,0,14])if(scene.water?.(x+dx,y+dy))return false;
  return true;
 };
 // 只在城墙外侧试位。路段的最近点通过点在线段上的投影取值，端点之外钳回端点。
 function score(x,y){
  if(!dry(x,y))return Infinity;
  let weight=0;
  for(const r of town.roads){
   const [p,q]=r.points,dx=q.x-p.x,dy=q.y-p.y;
   const u=Math.max(0,Math.min(1,((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy||1)));
   if(Math.abs(x-p.x-u*dx)<51+r.width/2&&Math.abs(y-p.y-u*dy)<18+r.width/2)weight+=20;
  }
  for(const f of town.fields)if(Math.abs(x-f.x)<47+f.w/2&&Math.abs(y-f.y)<17+f.h)weight+=10;
  for(const p of scene.props)if(p.w&&Math.abs(x-p.x)<45+p.w/2&&p.y>y-15&&p.y-p.h<y+16)weight+=p.a===1?1:15;
  return weight;
 }
 const side=seed%2?1:-1;
 for(const [dx,y] of [[117,618],[-117,618],[207,590],[-207,590],[270,555],[-270,555],
   [108,650],[-108,650],[196,629],[-196,629],[278,606],[-278,606],[120,180],[-120,180]]){
  const x=600+dx*side;
  locations.push({x,y,weight:score(x,y)});
 }
 locations.sort((a,b)=>a.weight-b.weight);
 const grave=locations.find(p=>p.weight<Infinity);
 const ditch=grave&&locations.find(p=>p.weight<Infinity&&Math.abs(p.x-grave.x)>115);
 return {grave,ditch};
}
/* 断续曲折的壕沟由背坡、断木、阴影和向阳的土沿叠成，战后撤下桩上的军旗。 */
function trench(c,pos,quiet){
 c.translate(pos.x,pos.y);
 const path=[[-46,5],[-28,-5],[-10,-3],[0,4],[17,0],[24,-6],[45,-1]];
 c.lineCap='round';c.lineJoin='round';
 const edge=(dy,col,w)=>poly(c,col,path.map(([x,y])=>[x,y+dy]),w);
 edge(0,'#45341d77',18);edge(-2,'#ae905e',12);edge(0,'#59412d',9);edge(0,'#271e1a',5);
 for(let i=-4;i<=4;i++){
  const x=i*10,y=path.reduce((a,p)=>Math.abs(p[0]-x)<Math.abs(a[0]-x)?p:a)[1];
  poly(c,'#31241b',[[x,y+4],[x-2,y-6]],2.8);
  poly(c,'#b8925f',[[x-.5,y+2],[x-2.5,y-6]],.9);
 }
 edge(5,'#745736',5);edge(4,'#be9f6c',1.5);
 for(let i=0;i<24;i++)oval(c,i%3?'#91774a':'#5b482d',-48+i*4,7+Math.sin(i*7.2)*5,1+i%3,1.1);
 if(!quiet){
  poly(c,'#3e2a1c',[[32,3],[33,-21]],2);
  poly(c,'#a43e2c',[[33,-21],[45,-18],[42,-16],[46,-13],[33,-15]]);
 }else{
  for(const x of [-28,-12,14,31])for(const d of [-3,0,3])poly(c,'#656635',[[x,9],[x+d,3+Math.abs(d)]],1.5);
 }
}
/* 石碑按正立面、背阴面和上方受光面分层，镶入一片蓝晶。墓石只代表墓园规模。 */
function memorial(c,pos,r,time){
 c.translate(pos.x,pos.y);
 oval(c,'#251e1477',1,3,49,17);oval(c,'#a38e68',0,1,47,15);
 oval(c,'#605e40',0,1,43,13);
 const stone=(x,y,w,h)=>{
  c.save();c.translate(x,y);
  poly(c,'#322a22a6',[[-w,1],[w+3,1],[w+3+h*.56,2-h*.22],[1,-h*.22]]);
  poly(c,'#392f25',[[-w-1,2],[w+1,2],[w+4,-1],[w+4,1-h],[3-w,-h],[-w-1,2-h]]);
  poly(c,'#736963',[[w,1],[w+3,-1],[w+3,1-h],[w,3-h]]);
  poly(c,'#d7caaa',[[-w,1],[w,1],[w,3-h],[-w,3-h]]);
  poly(c,'#fff1cd',[[-w,3-h],[w,3-h],[w+3,1-h],[3-w,1-h]]);
  poly(c,'#756853',[[-w*.54,5-h],[w*.45,5-h]],.9);c.restore();
 };
 const count=Math.min(10,2+Math.floor(Math.sqrt(r.dead)));
 for(let i=0;i<count;i++){
  const half=i%2?-1:1,row=i>=6;
  const x=half*((row?20:16)+Math.floor((i%6)/2)*9),y=row?8:-2;
  oval(c,'#a7906d',x,y+3,4.1,2.6);stone(x,y,2.5,10+i%2);
  oval(c,'#eadcb7',x-1,y+3,1.3,.8);
 }
 stone(0,10,12,7);stone(-1,6,9,8);stone(-1,1,5,30);
 poly(c,'#ebdfba',[[-6,-26],[-1,-37],[4,-26]]);
 poly(c,'#897966',[[4,-26],[-1,-37],[7,-28]]);
 poly(c,'#4b4437',[[-1,-23],[2,-18],[-1,-11],[-4,-18]]);
 poly(c,'#5ab3bc',[[-1,-22],[1,-18],[-1,-12],[-3,-18]]);
 const glow=.36+.25*Math.cos(time*1.9);
 oval(c,'rgba(165,244,255,'+glow+')',-1,-18,2,3);
 for(let j=0;j<3;j++)poly(c,'#866f53',[[-3,-9+2*j],[1,-9+2*j]],.8);
 for(let j=0;j<8;j++)oval(c,j%2?'#eaa450':'#9c3426',j*2-8,7+Math.sin(j*4),1.5,1);
}
function traces(scene,r,t){
 if(!scene.town)return [];
 if(!cache.has(scene))cache.set(scene,choose(scene,r.seed));
 const {grave,ditch}=cache.get(scene),extra=[];
 if(ditch)extra.push({y:ditch.y+7,wall:c=>trench(c,ditch,t-r.last>=8)});
 if(grave&&r.memorial)extra.push({y:grave.y+12,wall:c=>memorial(c,grave,r,t)});
 return extra;
}
/* 国家层只画活跃战场的火点和向上消散的烟，点击后才能看到街道和伤员。 */
function smoke(c,s,point,t){
 for(const r of Object.values(s.scars)){
  const elapsed=t-r.last;
  if(elapsed>=8)continue;
  const loc=point(r.id);if(!loc)continue;
  c.save();c.translate(loc.x+8,loc.y+1);
  c.globalAlpha=Math.max(0,1-Math.max(0,elapsed-1)/7);
  for(let i=0;i<9;i++){
   const v=(r.seed%73+t*.39+i/9)%1;
   const x=v*11+Math.sin(t*1.9+i*3)*v*3,y=-v*33,w=1.5+v*6;
   const grd=c.createRadialGradient(x,y,0,x,y,w);
   grd.addColorStop(0,'rgba(49,39,35,'+(.7*(1-v))+')');grd.addColorStop(1,'#191d2000');
   oval(c,grd,x,y,w,w);
  }
  oval(c,'#e67438',0,0,3,3.5+Math.sin(t*10));oval(c,'#ffdc77',0,0,1.4,2.6);
  c.restore();
 }
}
/* 观摩与玩家战局完全隔离。示例是六个电脑政体按正式规则推进的东岸细沙湾之役。
   保留开战前的一份快照即可回看任一时刻，既不写存档也不向联机房间发指令。 */
const example={seed:95,id:132,begin:513,title:'东岸细沙湾'};
function playback(canvas){
 const {seed,id,begin}=example;
 const world=MuAtlas.generate(seed),start=begin-3,end=begin+97;
 let s=MuNation.create(world);
 const view={selected:id,detailZoom:1},local=MuDistrict.create(canvas);
 const $=id=>document.getElementById(id);
 while(s.time<start&&!s.end)MuNation.tick(s,world,[]);
 const origin=JSON.stringify(s);
 let time=start,pause=false,wasTracking=false,last=-1;
 function paint(){
  if(time<s.time)s=JSON.parse(origin);
  while(s.time<Math.floor(time)&&!s.end)MuNation.tick(s,world,[]);
  local.draw(world,s,view,time);
  if(wasTracking&&!local.current()){
   wasTracking=false;local.enter();local.draw(world,s,view,time);
  }
  const r=s.scars[view.selected],p=local.current();
  const state=!r?'城防完好':r.last===s.time?'围城交战':s.time-r.last<8?'前线撤离':MuScars.severity(r)?'修复街区':'战后遗址';
  const desc=p?p.name+' · '+p.task:state;
  $('battleStatus').textContent=MuChamber.clock(s.time)+'　'+desc;
  $('battleCount').textContent=r?'待救 '+(r.wounded-r.rescued-r.dead)+'　获救 '+r.rescued+'　阵亡 '+r.dead:'点选人物跟随，再点空地解除';
  $('battlePlay').textContent=time>=end?'重播':pause?'继续':'暂停';
  $('battleZoom').textContent=view.detailZoom>1?'全城':'近景';
 }
 function seek(t){
  time=Math.max(start,Math.min(end,begin+t));local.enter();wasTracking=false;
  view.detailZoom=t===42||t===19?1.65:1;
  paint();
 }
 canvas.addEventListener('click',e=>{
  const box=canvas.getBoundingClientRect(),p=local.hit(e.clientX-box.left,e.clientY-box.top);
  if(!p){local.enter();wasTracking=false}
  else{local.focus(p.key);wasTracking=true}
  paint();
 });
 $('battlePlay').onclick=()=>{if(time>=end){pause=false;seek(-3)}else{pause=!pause;paint()}};
 $('battleZoom').onclick=()=>{local.enter();wasTracking=false;view.detailZoom=view.detailZoom>1?1:1.8;paint()};
 for(const btn of $('battleJumps').querySelectorAll('[data-time]'))btn.onclick=()=>seek(+btn.dataset.time);
 paint();
 return dt=>{
  if(!pause&&time<end)time=Math.min(end,time+dt*(time>begin+56?3:1.25));
  if(last!==time||canvas.clientWidth!==canvas._viewWidth){
   canvas._viewWidth=canvas.clientWidth;last=time;paint();
  }
 };
}
globalThis.MuBattlefield={traces,smoke,playback,example};
})();
