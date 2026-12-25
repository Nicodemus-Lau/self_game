/* 地区近景。地表、聚落、人物分开绘制，只有进入新地区或聚落升级才重新铺地。
   地块内的比例是示意，海岸朝向和河流进出口则来自大地图相邻单元。 */
(()=>{
'use strict';
const W=1200,H=840,TAU=Math.PI*2;
const houses=document.getElementById('lodges'),plants=document.getElementById('woodland'),land=document.getElementById('meadow');
const quarter=document.getElementById('quarter');
const ready=()=>[houses,plants,land,quarter].every(a=>a.complete&&a.naturalWidth);
const swatches=[];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const canvas=(w,h)=>{const t=document.createElement('canvas');t.width=w;t.height=h;return t};
function disk(c,x,y,w,h,ink){
 c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=ink;c.fill();
}
/* 同一张地表纹理的四角对应草地、泥土、岩石和浅水。镜像接缝，
   让画面移动到地图两侧时看不到纹理重复的硬边。 */
function ground(c,i){
 if(!swatches[i]){
  const tile=canvas(1520,1008),b=tile.getContext('2d');
  for(const u of [1,-1])for(const v of [1,-1]){
   b.setTransform(u,0,0,v,u<0?1520:0,v<0?1008:0);
   b.drawImage(land,4+i%2*768,4+Math.floor(i/2)*512,760,504,0,0,760,504);
  }
  swatches[i]=tile;
 }
 const p=c.createPattern(swatches[i],'repeat');
 p.setTransform(new DOMMatrix().scale(.67,.54));return p;
}
/* 图集隔离行列按各排实际留白切分，脚点取自素材底缘。
   物件用脚点参与前后遮挡，人物可以绕到帐篷和石墙的背面。 */
const crop=[
 [[3,6,383,308],[425,6,313,313],[779,15,365,298],[1158,5,373,313],
 [7,338,383,311],[433,325,302,331],[770,335,376,318],[1201,325,290,332],
 [12,663,367,354],[394,657,355,359],[767,659,380,351],[1161,660,370,343]],
 [[1,4,376,317],[417,4,322,322],[773,5,371,319],[1152,39,381,264],
 [8,378,366,253],[389,373,375,268],[777,360,367,289],[1178,340,347,327],
 [0,698,379,307],[386,689,379,316],[771,710,374,287],[1156,691,377,312]],
 [[11,16,362,307],[412,15,333,312],[845,3,219,324],[1164,17,362,309],
 [6,361,374,286],[396,344,360,297],[812,345,296,311],[1210,352,274,311],
 [94,676,193,346],[420,665,300,358],[777,687,365,329],[1185,680,338,344]]
];
function sprite(c,item){
 if(item.wall)return item.wall(c);
 const {a,i,x,y,w,h,flip}=item;
 c.save();c.translate(x,y);if(flip)c.scale(-1,1);
 c.drawImage([houses,plants,quarter][a],...crop[a][i],-w/2,-h,w,h);c.restore();
}
function shade(c,{x,y,w,h,a,i}){
 const tree=a===1&&i<4;
 c.save();c.translate(x+(tree?.1:.07)*w,y-h*(tree?.015:.06));c.scale(w,Math.max(4,h*(tree?.37:.29)));
 const g=c.createRadialGradient(0,0,0,0,0,.62);
 g.addColorStop(0,'#111b13b3');g.addColorStop(.48,'#14170f80');g.addColorStop(1,'#15180c00');
 c.fillStyle=g;c.fillRect(-.63,-.63,1.26,1.26);c.restore();
}
function shore(c,kit,world,cell,west,spray){
 const {between:r,curve,pick}=kit;
 const {coast,river,lake,biome}=cell;
 if(!coast&&!river&&!lake&&biome!=='湿地')return ()=>false;
 /* 水系独立成遮罩。所有支流先汇合再统一描岸，避免河口被最后一笔海滩切断。 */
 const mask=canvas(W,H),q=mask.getContext('2d',{willReadFrequently:true});
 const angle=(x,y)=>Math.atan2((y-cell.y)/H,(x-cell.x)*(west?-1:1)/W);
 const bearing=id=>angle(world.cells[id].x,world.cells[id].y);
 const polar=(a,t)=>[600+600*t*Math.cos(a),420+420*t*Math.sin(a)];
 let sea=0;
 const seaEdge=coast&&world.edges.filter(e=>e.a===cell.id&&e.b===-1).sort((a,b)=>b.line.length-a.line.length)[0];
 if(seaEdge)sea=angle(...seaEdge.line[Math.floor(seaEdge.line.length/2)]);
 const water=[];
 function ribbon(line,width,fill=false){
  const path=new Path2D();
  line.forEach(([x,y],k)=>k?path.lineTo(x,y):path.moveTo(x,y));
  if(fill)path.closePath();
  water.push({path,width,fill,line});
 }
 if(coast){
  const line=[];
  for(let i=-22;i<=22;i++){
   const p=polar(sea,.806+.038*Math.cos(.42*i)+.011*Math.sin(1.24*i));
   line.push([p[0]-i*46*Math.sin(sea),p[1]+i*38*Math.cos(sea)]);
  }
  ribbon([...curve(line,3,7),polar(sea+.88,4),polar(sea-.88,4)],68,true);
 }
 if(river){
  const dst=cell.downstream<0?sea:bearing(cell.downstream);
  const upstream=cell.inlets?.length?cell.inlets:[];
  for(const src of upstream.length?upstream:[dst+1.24]){
   const gap=Math.atan2(Math.sin(dst-src),Math.cos(dst-src));
   const knots=[polar(src,upstream.length?1.6:.71)];
   for(let j=0;j<=9;j++)knots.push(polar(src+gap*j/9,.738+.022*Math.sin(j*1.17+src)));
   knots.push(polar(dst,1.6));
   ribbon(curve(knots,1.8,6),46+Math.min(18,cell.flow*1.6));
  }
 }
 if(lake||biome==='湿地'){
  for(let j=0;j<(lake?3:6);j++){
   const x=lake?r(748,870):r(205,1005),y=r(683,731),d=lake?r(74,124):r(19,64),line=[];
   for(let a=0;a<TAU;a+=.22)line.push([x+Math.cos(a)*d*r(.85,1.1),y+Math.sin(a)*d*r(.41,.54)]);
   ribbon(line,26,true);
  }
 }
 function edge(t,width,paint){
  t.fillStyle=t.strokeStyle=paint;t.lineCap=t.lineJoin='round';
  for(const a of water){if(a.fill)t.fill(a.path);t.lineWidth=Math.max(.5,a.width+width);t.stroke(a.path)}
 }
 const sand=({'黑岩':'#444744','青石':'#7f9391','白岩':'#ede3c7','青灰':'#86867a','石英':'#cecdba','赤岩':'#bf764b','晶石':'#7caa9f','黑沙':'#515255','银沙':'#a6a9a6','白沙':'#eee1c3','细沙':'#cba96e','金沙':'#d7ad5e','赤沙':'#af6543','晶砂':'#a8c4b6'})[coast?cell.sand:cell.stone]||'#c8b787';
 c.save();edge(c,31,'#202c2582');edge(c,23,ground(c,2));edge(c,19,sand);
 c.globalAlpha=.46;edge(c,18,ground(c,2));c.globalAlpha=1;
 edge(c,3,'#ddf5d58e');edge(c,0,ground(c,3));
 /* 由相同河口向水面内侧收缩边线，用连续水色代替平行色带。
    山溪和海湾在同一深浅图上合成，涨落处保留可见的河床纹理。 */
 const grad=canvas(W,H),b=grad.getContext('2d');
 edge(b,1,'#e6f7cf75');edge(b,-2,'#68ccb929');edge(b,-13,'#0d707385');edge(b,-24,'#073b5aa3');
 c.save();c.filter='blur(8px)';c.drawImage(grad,0,0);c.restore();

 c.restore();
 edge(q,28,'#666');edge(q,0,'#fff');
 const data=q.getImageData(0,0,W,H).data;
 const value=(x,y)=>x<0||x>=W||y<0||y>=H?0:data[4*(Math.floor(y)*W+Math.floor(x))];
 /* 岸线只在湿、干交界落碎石，动态反光只放在水域内部。 */
 for(let j=0;j<14600;j++){
  const x=r(0,W),y=r(0,H),v=value(x,y);
  if(v>190){
   if(j<2200&&value(x+8,y)>190&&value(x-8,y)>190)spray.push([x,y,r(1,7),r(0,TAU)]);
   else if(value(x,y-4)<190)disk(c,x,y,r(1,6),.8,'#fffbd5a1');
  }else if(v>0){
   const scale=r(.32,2.44);
   disk(c,x+.6,y+.6,scale*1.3,scale*.8,'#142724aa');
   disk(c,x,y,scale,scale*.62,pick([sand,'#8c8a76','#615d52','#b4b396','#ecdfb9']));
  }
 }
 const wet=(x,y)=>value(x,y)>0;
 wet.water=(x,y)=>value(x,y)>190;
 // 保留水道线形和岸边方向，流光从源头走向下游。局部水深遮罩仍在铺地后释放。
 wet.streams=water.filter(a=>!a.fill).map(a=>a.line);
 wet.surf=coast?{angle:sea,line:water[0].line.slice(0,-2)}:null;
 return wet;
}
/* 村路与田间小径共用一层薄土。道路两侧笔触逐级减淡，
   同时将清出的泥地留在每座建筑的门前。 */
function trails(c,kit,sites){
 const {between:r,curve,oval,pick}=kit;
 const tracks=
  [[[293,436],[433,393],[550,411],[600,430],[700,396],[817,388],[901,410]],
   [[584,341],[575,398],[537,469],[436,493],[351,544]],[[581,456],[653,489],[790,486],[849,549]],
   [[732,390],[718,433],[677,493],[566,531],[515,550]]];
 const lines=tracks.map(t=>curve(t,1.3,7)),soil=ground(c,1);
 c.save();c.lineCap=c.lineJoin='round';c.strokeStyle=soil;
 for(const [width,op] of [[33,.1],[23,.24],[15,.4],[9,.74]]){
  c.globalAlpha=op;
  for(const line of lines)kit.path(line,soil,width);
 }
 c.globalAlpha=1;
 const fill=(x,y,w,h,n)=>{
  for(let i=0;i<n;i++){
   const t=r(0,TAU),d=Math.sqrt(r(0,1)),size=r(7,26);
   c.globalAlpha=.58*(1-d*.74);
   oval(x+Math.cos(t)*d*w,y+Math.sin(t)*d*h,size,size*.54,soil);
  }
 };
 fill(600,436,160,98,1180);
 for(const [i,x,y,w] of sites)fill(x,y-4,w*.59,w*.22,95);
 c.globalAlpha=1;
 for(const line of lines)for(const [x,y] of line)for(let n=0;n<6;n++){
  const a=r(.35,1.8);
  oval(x+r(-11,11),y+r(-11,11),a,a*.55,pick(['#523e295b','#fce4ad66','#b8ae894a']));
 }
 c.restore();
}
function camp(capital){
 return [[0,588,337,175],[1,411,382,116],[2,755,355,105],
  [1,821,431,96,true],[2,378,510,78,true],[3,734,546,96]].slice(0,capital?6:4);
}
function make(c,seed,cell,owner,capital,age,world,stage,west){
 const props=[],spray=[],signals=[],grove=[];
 let streams=[],surf;
 let town=null,channel,water;
 MuTerrain.draw(c,age,seed,[],[],kit=>{
  const {between:r,pick,rect,wash,oval}=kit;
  const ice=cell.biome==='雪峰',dry=cell.biome==='荒漠',high=ice||cell.biome==='高原';
  const deep=cell.biome==='密林',wild=owner<0;
  rect(0,0,W,H,ground(c,ice?2:dry?1:0));
  const tint={'沿海':'#779f8040','沃野':'#dfc24a22','密林':'#143f4363','荒漠':'#ffcb7257','雪峰':'#e8f4fabe','高原':'#8d776071','湿地':'#618f805c','丘陵':'#9580492c'};
  rect(0,0,W,H,tint[cell.biome]||'#adc8723d');
  for(let i=0;i<119;i++)wash(r(0,W),r(0,H),r(38,204),pick(ice?['#a6c0de5f','#e9f8ffc2']:['#112c3265','#15423f51','#ffdc7557','#6e8e532c']));
  /* 固定水网的随机序列，建国不会令河床跳到另一边。 */
  const wet=shore(c,kit,world,cell,west,spray);
  /* 战后工事与城镇选址使用同一份岸线，浅滩也不可作为施工地。 */
  water=wet;
  streams=wet.streams||[];surf=wet.surf;
  if(stage>0)town=MuTown.plan(seed,cell,stage,capital,age,wet);
  const sites=stage===0?camp(capital):[];
  const queue=(a,i,x,y,w,flip=false,role)=>{
   const box=crop[a][i],h=w*box[3]/box[2];
   props.push({a,i,x,y,w,h,flip,role});
  };
  const open=(x,y,margin=0)=>{
   if(!town)return Math.hypot((x-600)/338,(y-428)/219)<1+margin;
   if(Math.hypot((x-600)/370,(y-416)/254)<1)return true;
   if(town.pier&&Math.abs(x-town.pier.x)<78&&Math.abs(y-town.pier.y)<75)return true;
   if(town.fields.some(f=>Math.abs(f.x-x)<64&&Math.abs(f.y-y)<93))return true;
   if(town.sites.some(p=>Math.abs(p.x-x)<64&&Math.abs(p.y-y)<96))return true;
   return town.roads.some(a=>a.points.some(p=>Math.hypot(p.x-x,p.y-y)<58));
  };
  const dense=deep?39:dry||ice?11:24;
  const groups=[];
  for(let i=0;i<dense;i++)groups.push([r(7,1196),r(12,899)]);
  /* 树、灌丛与山岭扎根的地方必须是陆地。林缘越靠近聚落，
     留出的空隙越多；无主地保留原生树丛。 */
  for(let j=0;j<(high?30:12);j++){
   const x=r(-20,1215),y=r(40,high?236:170);
   if(wet(x,y)||wet(x,y-35)||(town&&open(x,y)))continue;
   queue(1,ice?8:dry?10:high&&j%3===0?8:9,x,y,r(135,high?325:215),j%2);
  }
  for(const [cx,cy] of groups)for(let j=0;j<13;j++){
   const x=cx+r(-116,116),y=cy+r(-75,81),i=ice?7:dry?3:high?1:pick(deep?[1,0,0,1,1,0,2]:[0,0,1,3,0,1,2,0]);
   const scale=r(52,133),mirror=r(0,1)<.37;
   if(!wild&&open(x,y-16,.02)||wet(x,y)||wet(x,y-8)||x<-55||x>1260||y>922)continue;
   if(dry&&j>2)continue;
   if(wild&&Math.hypot((x-653)*.8,y-470)<106)continue;
   queue(1,i,x,y,scale,mirror);
  }
  for(let j=0;j<(wild?198:142);j++){
   const x=r(0,W),y=r(50,H+30),i=pick([4,4,11,5,4,5]),a=r(17,60);
   if(!wild&&open(x,y,-.12)||wet(x,y))continue;
   if(ice||dry){
    /* 寒带碎石盖雪、旱地碎石裸露，碎石成小簇散落。 */
    for(let k=0;k<4;k++){
     const u=x+r(-22,22),v=y+r(-11,11),d=r(1.4,8.7);
     oval(u+3,v+1,d*1.48,d*.57,'#2a252339');
     kit.poly([[u-d,v],[u-d*.5,v-d*.67],[u+d*.6,v-d*.75],[u+d,v],[u+d*.2,v+d*.3]],ice?'#6e7779':'#7b5031');
     kit.poly([[u-d,v],[u-d*.5,v-d*.67],[u+d*.62,v-d*.8],[u,v]],ice?'#f2ffff':'#d6995b');
    }
    if(j%13===2)queue(1,ice?8:10,x,y,r(43,93),j%2);
   }else queue(1,i,x,y,a,j%3===0);
  }
  /* 矿脉的数量由晶脉等级决定。晶体旁保留空地，便于辨认矿工的路线。 */
  for(let j=0;!town&&j<cell.crystal;j++){
   const x=wild?589+j*53:318+j*23,y=wild?406+j*27:365+j*31;
   if(!wet(x,y))queue(1,6,x,y,(wild?123:71)-j*13,j===1);
  }
  if(town){
   MuTown.paint(c,kit,town,ground(c,1),ground(c,2));
   for(const {a,i,x,y,w,flip,role} of town.sites.concat(town.trees))queue(a,i,x,y,w,flip,role);
   channel=MuDistrictMotion.shipRoute(wet,town.pier?.ship);
   signals.push(...town.signals);
  }else if(!wild){
   trails(c,kit,sites);
   for(const row of sites)queue(0,...row);
   for(const [i,x,y,w] of [[4,296,472,66],[4,439,348,54],[5,671,328,51],[4,881,488,64],[11,331,535,40],[5,782,554,31],[4,675,602,58]])if(!wet(x,y))queue(1,i,x,y,w);
   if(stage<2){
    wash(600,437,56,'#28170dd6');
    for(let i=0;i<17;i++){
     const x=600+Math.cos(i*TAU/17)*31,y=437+Math.sin(i*TAU/17)*16;
     oval(x,y,6.4,4.5,'#332723');oval(x,y-1.9,5,3.8,pick(['#766951','#8d7960','#796856']));
     oval(x-1,y-3.7,3,1.35,'#f5c98d7d');
    }
    for(let i=-3;i<4;i++){
     const a=i*.55;kit.path([[600-20*Math.cos(a),437-11*Math.sin(a)],[600+20*Math.cos(a),437+11*Math.sin(a)]],'#3d2116',6);
    }
   }
  }
  props.sort((a,b)=>a.y-b.y);
  const actors=[];
  for(const item of props){
   if(item.x<-item.w||item.x>W+item.w||item.y<-5)continue;
   shade(c,item);
   // 按植物的根部坐标生成枝梢和落叶，砾石、岩壁和房屋均不参与。
   if(item.a===1&&(item.i<4||item.i===7)&&item.w>62)grove.push(item);
   /* 只有人物能走到的物件需要逐帧排序，其余进入地表缓存。 */
   if(town?item.a!==1||item.y>190&&item.y<802&&item.x>98&&item.x<1102:!wild&&item.y>303&&item.y<641&&item.x>232&&item.x<960)actors.push(item);
   else sprite(c,item);
  }
  props.length=0;props.push(...actors);
  if(town?.fort)MuRamparts.build(props,town.wall,town.gates,seed);
 });
 return {props,spray,signals,town,channel,grove,streams,surf,water};
}
/* 火星、烟羽、溪流高光使用游戏内时钟。暂停时火焰和人物也同时静止。 */
function shimmer(c,scene,t){
 c.save();c.fillStyle='#eaffed';
 for(const [x,y,size,phase] of scene.spray){
  const a=t*1.25+phase;
  c.globalAlpha=.22*(1+Math.sin(a));
  c.fillRect(x+Math.cos(a)*2,y,size,1.1);
 }
 c.restore();
}
function smoke(c,x,y,t){
 c.save();c.translate(x,y);
 for(let i=0;i<10;i++){
  const a=(i*.1+t*.216)%1,w=5+a*18;
  const g=c.createRadialGradient(0,0,0,0,0,w);
  g.addColorStop(0,'rgba(231,219,191,'+(.3*(1-a))+')');g.addColorStop(1,'#f5ede000');
  disk(c,a*24+Math.sin(4*a+t)*a*14,-74*a,w,w,g);
 }
 c.restore();
}
function embers(c,t){
 c.save();c.translate(600,436);c.globalCompositeOperation='lighter';
 const g=c.createRadialGradient(0,0,0,0,0,52+Math.sin(t*9)*5);
 g.addColorStop(0,'#ff872495');g.addColorStop(1,'#fa681000');
 disk(c,0,0,69,53,g);
 for(let i=0;i<11;i++){
  const a=i*9+t*7,x=Math.cos(5*i)*16,y=3*Math.sin(a);
  const v=15+10*Math.sin(a)+14*(1-Math.abs(x)/16);
  c.beginPath();c.moveTo(x-5,y);c.quadraticCurveTo(x-8,y-v*.48,x+Math.cos(a)*5,y-v);
  c.bezierCurveTo(x+2,y-v*.43,x+10,y,x,y+1);
  c.fillStyle=i<7?'#e8530adb':'#c88929a9';c.fill();
 }
 for(let i=0;i<12;i++){
  const a=(i*11+t*43)%65;
  c.globalAlpha=1-a/65;c.fillStyle='#ffc65b';c.fillRect(14*Math.sin(i+a/22)+a*.29,-a-8,1.45,2);
 }
 c.restore();smoke(c,604,412,t);
}
window.MuValley={make,ready,sprite,shimmer,smoke,embers};
})();
