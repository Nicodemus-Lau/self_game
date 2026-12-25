/* 穆大陆地图。地理数据只取决于世界种子；模拟与前端各自重建，无需联机传输图像。 */
(() => {
'use strict';
const W=1800,H=1200, PI=Math.PI, TAU=2*PI;
const colors=['#64e5c6','#fa8a70','#beabff','#f8c66c','#76c5ff','#f993bd'];
const biomes=['沿海','沃野','密林','高原','雪峰','荒漠','湿地','丘陵'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const pick=(r,a)=>a[Math.floor(r()*a.length)];
function source(seed){
 let z=seed>>>0;
 return ()=>{
  z=(z+0x6d2b79f5)|0;
  let a=Math.imul(z^z>>>15,1|z);
  a=(a+Math.imul(a^a>>>7,61|a))^a;
  return ((a^a>>>14)>>>0)/4294967296;
 };
}
/* 二维连续噪声给地貌决定骨架，再用细尺度噪声表现破碎的岩脉。 */
function geography(seed){
 const r=source(seed^92738),v=Float32Array.from({length:65536},r);
 function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=ease(x-i),t=ease(y-j);
  const a=i&255,b=(i+1)&255,c=(j&255)<<8,d=((j+1)&255)<<8;
  return mix(mix(v[c+a],v[c+b],u),mix(v[d+a],v[d+b],u),t);
 }
 function climate(x,y){
  return .7*noise(x/215+8,y/198)+.3*noise(x/97,y/71);
 }
 function height(x,y){
  const u=x+65*(noise(x/95,y/147)-.5),v=y+47*(noise(x/135,y/124)-.5);
  const broad=noise(u/221,v/199),spine=1-Math.abs(2*noise(u/150+44,v/135)-1);
  return .04+.79*broad*broad+(.09+.32*broad)*spine*spine+.13*noise(u/57,v/42);
 }
 return {noise,climate,height};
}
/* 在站点间的中垂线上裁剪凸多边形，左右格共用一条边；拟合出的折线同样复用。 */
function voronoi(p,near){
 let a=[[p.x-155,p.y-155],[p.x+155,p.y-155],[p.x+155,p.y+155],[p.x-155,p.y+155]];
 for(const q of near){
  const dx=q.x-p.x,dy=q.y-p.y,h=dx*(q.x+p.x)/2+dy*(q.y+p.y)/2;
  const b=[];let v=a[a.length-1],dv=dx*v[0]+dy*v[1]-h;
  for(const w of a){
   const dw=dx*w[0]+dy*w[1]-h;
   if((dv<=0)!==(dw<=0)){
    const t=dv/(dv-dw);
    b.push([mix(v[0],w[0],t),mix(v[1],w[1],t)]);
   }
   if(dw<=0)b.push(w);
   v=w;dv=dw;
  }
  a=b;
 }
 return a.map((v,i)=>{
  const w=a[(i+1)%a.length],x=(w[0]+v[0])/2,y=(w[1]+v[1])/2;
  let q=null,d=Infinity;
  for(const k of near){
   const l=(k.x-x)**2+(k.y-y)**2;
   if(l<d){d=l;q=k}
  }
  return {v,w,q};
 });
}
function rough(v,w,r,strength){
 const dx=w[0]-v[0],dy=w[1]-v[1],len=Math.hypot(dx,dy);
 const n=Math.ceil(len/(strength>.1?1.55:5));
 const a=[v],angle=r()*TAU,angle2=r()*TAU;
 for(let i=1;i<n;i++){
  const t=i/n;
  const bias=strength*(.62*Math.sin(angle+t*6.1)+.32*Math.cos(angle2+t*16)+.19*Math.sin(angle+t*37)+.36*(r()-.5))*Math.sin(t*PI);
  a.push([v[0]+t*dx+bias*dy,v[1]+t*dy-bias*dx]);
 }
 a.push(w);return a;
}
/* 地表排水从海岸向内扩展，每次只跨越最低的分水岭。
   洼地的水面抬至溢流口，保留原始床面。给相连的平坦湖格加一个极小水头差来打破平流环。 */
function drainage(cells,edges,r){
 const visited=new Set(),delta=.00001;
 for(const p of cells)p.elevation=p.coast?p.bed:Infinity;
 while(visited.size<cells.length){
  let low;
  for(const p of cells)if(!visited.has(p.id)&&(!low||p.elevation<low.elevation))low=p;
  visited.add(low.id);
  for(const id of low.near){
   const p=cells[id];
   if(p.coast||visited.has(id))continue;
   p.elevation=Math.min(p.elevation,Math.max(low.elevation+delta,p.bed));
  }
 }
 const land=cells.slice().sort((a,b)=>b.elevation-a.elevation);
 for(const p of land){
  p.lake=p.elevation-p.bed>.04;
  if(p.lake)p.biome='湿地';
  p.downstream=-1;p.inlets=[];p.flow=1;
  if(p.coast)continue;
  let grade=0;
  for(const id of p.near){
   const q=cells[id],slope=(p.elevation-q.elevation)/distance(p,q);
   if(slope>grade){p.downstream=id;grade=slope}
  }
  if(p.downstream<0)throw Error('内陆水系缺少溢流口');
 }
 /* 汇水面积越大，水道越宽。离散山泉与湖泊也提供常年径流。 */
 const heads=[];
 for(const p of land){
  if(!p.coast&&p.elevation>.6&&p.wet>.25&&heads.every(q=>distance(p,q)>225))heads.push(p);
  p.river=p.lake||p.flow>=4||p.inlets.length>0||heads.includes(p);
  if(p.downstream<0)continue;
  const q=cells[p.downstream];
  q.flow+=p.flow;
  if(p.river)q.inlets.push(p.id);
 }
 const rivers=[];
 for(const p of land){
  if(!p.river)continue;
  // 折线穿越相邻两格的共边。河口取本格最长海岸的中点，避免出口落在别的流域。
  const b=p.downstream,edge=edges.filter(e=>(e.a===p.id&&e.b===b)||(e.b===p.id&&e.a===b))
   .sort((x,y)=>y.line.length-x.line.length)[0];
  const outlet=edge.line[Math.floor(edge.line.length/2)],start=[p.x,p.y];
  const line=rough(start,outlet,r,.14);
  if(b>=0)line.push(...rough(outlet,[cells[b].x,cells[b].y],r,.14).slice(1));
  rivers.push({line,head:{x:p.x,y:p.y},from:p.id,to:b,flow:p.flow});
 }
 return rivers;
}
/* 用真实的汇流、湖面、海岸弯向、局部起伏和底岩组合地名。
   同形地貌按方位消歧，保留地貌名称，避免引入尚未存在的城堡与农田。 */
function placeNames(cells,edges,geo){
 const used=new Set();
 for(const p of cells){
  const {x,y,elevation:h,biome,wet}=p,near=p.near.map(i=>cells[i]);
  const rank=geo.noise(x/82+74,y/79+12);
  const rock=['黑岩','青石','白岩','青灰','石英','赤岩','晶石'][Math.min(6,Math.floor(rank*7))];
  const sand=['黑沙','银沙','白沙','细沙','金沙','赤沙','晶砂'][Math.min(6,Math.floor(rank*7))];
  /* 地名和近景从相同的底岩与沉积物取材，开拓以后仍能辨认原地貌。 */
  p.stone=rock;p.sand=sand;
  const frost=Math.abs(p.lat)>29||h>.55;
  const plant=frost?['寒杉','云杉','落叶松','冷杉']:wet>.63?['阔叶','青藤','苔藓','常绿']:['青松','野麦','白茅','芦花'];
  const flora=plant[Math.floor(geo.noise(x/62,y/55+29)*4)];
  const high=near.filter(q=>q.elevation>h+.14).length,low=near.filter(q=>q.elevation<h-.14).length;
  const vertical=y<H/2?'北':'南',horizontal=x<W/2?'西':'东';
  const dir=Math.abs(p.lat)>.69*Math.abs(p.lon)?vertical:horizontal;
  const sector=horizontal+vertical;
  const meeting=p.inlets.length===2?'双河':p.inlets.length>=3?'众水':'';
  let name,variant;
  if(p.coast){
   const shores=edges.filter(e=>e.a===p.id&&e.b<0);
   const a=shores.reduce((b,e)=>e.line.length>b.line.length?e:b).line;
   const [sx,sy]=a[Math.floor(a.length/2)];
   const coast=near.filter(q=>q.coast);
   const bend=coast.reduce((z,q)=>z+(x-q.x)*(sx-x)+(y-q.y)*(sy-y),0)/(coast.length||1);
   const form=p.river?'河口':h>.49?'海崖':bend>1400?'岬':bend<0?'湾':h<.3?'滩':'海岸';
   const material=h<.38?sand:rock;
   const shore=meeting==='双河'?'双流':meeting||material;
   name=shore+form;
   variant=dir+'岸'+shore+(form==='海岸'?'滩':form==='海崖'?'崖':form);
  }else if(p.lake){
   const basin=p.elevation-p.bed>.13?'深湖':wet>.53?'苇湖':'浅湖';
   name=(meeting||rock)+basin;variant=(meeting||rock)+'湖盆';
  }else if(biome==='雪峰'){
   name=rock+(low>=4?'雪峰':'雪岭');variant=low>=4?'孤脊雪峰':'石脊雪岭';
  }else if(p.river){
   const shape=high>=3?'河谷':h>.48?'溪谷':biome==='湿地'?'河沼':meeting?'冲积原':'河漫滩';
   name=(meeting||rock)+shape;
   name=name.replace('河河','河');
   variant=(p.inlets.length?flora:'泉源')+shape;
  }else if(biome==='高原'){
   name=rock+(low>=3?'台地':'高原');variant=rock+'高地';
  }else if(biome==='丘陵'){
   name=rock+(low>=3?'山脊':'丘陵');variant=flora+'丘陵';
  }else if(biome==='荒漠'){
   name=sand+(high>=3?'洼地':'荒原');variant=rock+'砾漠';
  }else if(biome==='密林'){
   name=flora+(high>=3?'林谷':'密林');variant=rock+'林地';
  }else if(biome==='湿地'){
   name=rock+'苇沼';variant=flora+'湿地';
  }else{
   const form=high>=3?'盆地':h>.36?'缓坡':'草原';
   const meadow=frost?'冷蒿':wet>.58?'苇花':wet>.5?'白茅':'野麦';
   name=(form==='草原'?meadow:flora)+form;variant=rock+form;
  }
  const options=p.coast?[variant,name,sector+name,dir+name]:[name,variant,dir+name,dir+variant,sector+name,sector+variant];
  const band=Math.abs(p.lat)<13?'赤道':Math.abs(p.lat)>29?'远'+vertical:'近'+vertical;
  let title=[...options,band+name,band+horizontal+name].find(n=>!used.has(n));
  // 极少见的同一方位同形同质地名用测绘序号消歧。
  for(let i=2;!title;i++)if(!used.has(name+'·'+i))title=name+'·'+i;
  p.name=title;used.add(title);
 }
}
/* 六个起源地先在相隔的腹地寻找水源与耕地，再按起点间距和邻接可达性择优。
   只有聚落自身属于部落，附近的河谷与沿岸均由后续模拟决定何时定居。 */
function origins(cells,r){
 const anchors=Array.from({length:6},(_,id)=>({
  x:900+(id%3-1)*419+(r()-.5)*85,y:(id<3?399:801)+(r()-.5)*89
 }));
 const fit=c=>!['雪峰','荒漠','高原'].includes(c.biome)&&c.elevation<.59;
 const water=c=>c.river||c.lake||c.coast;
 const plots=cells.map(c=>{
  const near=c.near.map(id=>cells[id]),fresh=c.river||c.lake;
  const access=fresh?1:c.coast? .84:near.some(water)? .59:0;
  const soil=c.biome==='沃野'?1:c.biome==='湿地'? .72:c.biome==='沿海'? .7:.42;
  const room=near.filter(fit).length;
  const score=3.4*access+2*soil+.3*room+.12*c.near.length+.32*c.wealth-.76*Math.abs(c.wet-.54)-Math.abs(c.elevation-.27)+r()*.34;
  return {c,score,room};
 });
 const caps=[];
 for(let id=0;id<6;id++){
  let best=-Infinity,target;
  for(const {c,score,room} of plots){
   if(c.owner!==-1||!fit(c))continue;
   const offset=distance(c,anchors[id]);
   const close=Math.min(460,...caps.map(k=>distance(c,cells[k])));
   const merit=score-(offset/141)**2-.04*Math.max(0,360-close)-.6*Math.max(0,245-close)
     -(water(c)?0:3)-(room>=3?0:1.8)-Math.max(0,3-c.near.length)*6;
   if(merit>best){target=c;best=merit}
  }
  target.owner=id;caps.push(target.id);
 }
 return caps;
}
function coords(c){
 const format=(v,pos,neg)=>(v>=0?pos:neg)+' '+Math.abs(v).toFixed(2)+'°';
 return format(c.lat,'北纬','南纬')+' · '+format(c.lon,'东经','西经');
}
function generate(seed){
 seed=(seed>>>0)||1;
 const r=source(seed),geo=geography(seed);
 const angle=Array.from({length:7},()=>r()*TAU);
 const points=[];
 /* 错排站点避免方格纹。从陆心向外按地势扩张，海湾只改变边缘，不会分离国土。 */
 for(let j=-2;j<=18;j++)for(let i=-2;i<=22;i++){
  const x=Math.round((i+(j&1)*.5+(r()-.5)*.62)*91),y=Math.round((j+(r()-.5)*.65)*79);
  const dx=(x-900)/728,dy=(y-600)/474,t=Math.atan2(dy,dx);
  const shape=.11*Math.sin(t*2+angle[0])+.106*Math.sin(t*3+angle[1])+.115*Math.cos(t*5+angle[2])+.09*Math.sin(t*8+angle[3]);
  const score=Math.hypot(dx,dy)-shape-.36*(geo.noise(x/153,y/146)-.5);
  points.push({x,y,id:-1,score,ok:x>90&&y>90&&x<W-90&&y<H-90});
 }
 const candidates=points.filter(p=>p.ok);
 for(const p of candidates){
  p.sides=voronoi(p,points.filter(q=>q!==p&&distance(p,q)<244));
 }
 const land=[],pool=new Set([candidates.reduce((a,b)=>a.score<b.score?a:b)]);
 while(land.length<150&&pool.size){
  let p;for(const q of pool)if(!p||q.score<p.score)p=q;
  pool.delete(p);p.id=land.length;land.push(p);
  for(const k of p.sides)if(k.q.ok&&k.q.id<0)pool.add(k.q);
 }
 const edges=[],shared=new Map();
 const cells=land.map(p=>{
  const near=[],poly=[];
  let coast=false;
  for(const {v,w,q} of p.sides){
   const sea=q.id<0;
   if(sea)coast=true;else near.push(q.id);
   const code=Math.min(q.id,p.id)*1000+Math.max(q.id,p.id);
   let line;
   if(!sea&&shared.has(code))line=shared.get(code).slice().reverse();
   else{
    line=rough(v,w,r,sea? .217:.078);
    if(!sea)shared.set(code,line);
    edges.push({a:p.id,b:q.id,line});
   }
   poly.push(...line.slice(0,-1));
  }
  const {id,x,y}=p;
  const elevation=clamp(geo.height(x,y)*(coast? .68:1),0,.997),wet=geo.climate(x,y);
  const bio=elevation>.79||y<210&&elevation>.55?4:elevation>.62?3:coast?0:wet<.3?5:elevation>.47?7:wet>.68?2:wet>.55&&elevation<.26?6:1;
  const wealth=clamp(1+(r()<.61?1:0)+(bio<2||r()<.2?1:0),1,3);
  const crystal=clamp(1+(r()<.48?1:0)+(elevation>.5||r()<.2?1:0),1,3);
  // 球面渲染直接使用弧度，地理数值统一换算为上北、右东的十进制度。
  return {id,x,y,poly,near,coast,elevation,bed:elevation,wet,biome:biomes[bio],wealth,crystal,
   owner:-1,river:false,lat:lat(p)*180/PI,lon:lon(p)*180/PI};
 });
 const rivers=drainage(cells,edges,r);
 placeNames(cells,edges,geo);
 const capitals=origins(cells,r);
 return {seed,cells,capitals,edges,rivers,width:W,height:H};
}
/* 图面与模拟分层。重型地形着色只在换种子时运行；占领变化只需要重绘所属颜色。 */
function surface(w,h){
 const a=document.createElement('canvas');a.width=w;a.height=h;
 return a;
}
function path(c,a,close=false){
 c.beginPath();
 for(let i=0;i<a.length;i++)i?c.lineTo(...a[i]):c.moveTo(...a[i]);
 if(close)c.closePath();
}
function ink(c,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
function fill(c,color){c.fillStyle=color;c.fill()}
function dot(c,x,y,r){c.beginPath();c.arc(x,y,r,0,TAU)}
function line(c,a,color,width){path(c,a);ink(c,color,width)}
/* 地理模型只提供大地形。以下数组都为制图缓存，暗部方向与聚落、树林投影一致。
   用多尺度折叠噪声刻出坡脊，山脊高度随原有地形增加，低处保留开阔河谷。 */
function terrainRelief(world,c,r,geo){
 const {noise}=geo;
 for(const p of world.cells){path(c,p.poly,true);fill(c,'white');ink(c,'white',1)}
 const img=c.getImageData(0,0,W,H),pixels=img.data,len=W*H;
 const dist=new Uint16Array(len),height=new Float32Array(len),wet=new Uint8Array(len);
 const relief=new Float32Array(len);
 /* 以 3:4 近似正交与斜角距离。两趟扫描得到曲折的浅滩，不会在海面留下方形色带。 */
 for(let i=0;i<len;i++){
  if(pixels[i*4+3]>=128)continue;
  if(i<W||i%W===0){dist[i]=300;continue}
  dist[i]=Math.min(300,3+dist[i-1],3+dist[i-W],4+dist[i-W-1],4+dist[i-W+1]);
 }
 for(let i=len-W-1;i>=W;i--){
  if(dist[i]){
   if((i+1)%W!==0)dist[i]=Math.min(dist[i],3+dist[i+1],3+dist[i+W],4+dist[i+W+1],4+dist[i+W-1]);
   continue;
  }
  const x=i%W,y=i/W|0,h=geo.height(x,y);
  const u=x+18*noise(x/40,y/29)+6*noise(x/13,y/19),v=y+19*noise(x/34+21,y/47)+5*noise(x/9+10,y/11);
  const a=1-Math.abs(2*noise(u/67+71,v/53)-1);
  const b=1-Math.abs(2*noise(u/28,v/31+16)-1);
  const d=1-Math.abs(2*noise(u/11+23,v/10)-1);
  const grain=noise(x/4,y/4);
  const ridge=.56*a*a+.25*b+.13*d+.06*grain;
  const mountain=ease(clamp((h-.27)*2.1,0,1));
  const m=geo.climate(x,y)+.15*(noise(u/21,v/19)-.5);
  wet[i]=255*clamp(m,0,1);
  // 山地切得更深，低地的坡向阴影只在缓丘处出现。分开保存高度和起伏便于调整雪线。
  height[i]=h+(.07+.36*mountain)*(ridge-.52);
  relief[i]=height[i]*(.25+.32*mountain)+(.034+.12*mountain)*ridge;
 }
 for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
  const d=dist[i]/3,j=i*4;
  let red,green,blue;
  if(d){
   const t=noise(x/120,y/93),u=noise(x/16,y/18);
   const shelf=clamp(1-d/(34+36*t+25*u),0,1);
   const shoal=shelf*shelf;
   const windy=noise(x/26,y/4),grain=r()-.5;
   const l=t*12+u*6+windy*4+grain*4;
   const fade=clamp(Math.min(x,y,W-x,H-y)/59+shelf,0,1);
   // 浪脊沿等深线走，短风纹会截断它们。海床透色只出现在大陆架上。
   const wave=d+3.8*windy+2*u+grain;
   const surf=d<1.8?98:wave<23?Math.max(0,1-Math.abs(wave%7-3.5))*(22+65*windy)*shoal:0;
   red=mix(13,3+l*.55+shoal*(34+34*u)+surf,fade);
   green=mix(49,32+l+shelf*42+shoal*76+surf,fade);
   blue=mix(72,58+l+shelf*38+shoal*47+surf*.84,fade);
  }else{
   const h=height[i],m=wet[i]/255,grain=r()-.5;
   // 以朝西北的太阳向量近似法线光照；附近较高的崖脊在背坡投下冷色阴影。
   const sx=relief[i+1]-relief[i-1],sy=relief[i+W]-relief[i-W];
   const norm=1/Math.sqrt(.00034+sx*sx+sy*sy);
   const light=clamp((.77*sx+.62*sy)*norm,-.96,.96);
   const shadow=clamp(Math.max(relief[i-4*W-4]-.033,relief[i-11*W-12]-.087,relief[i-20*W-21]-.159)-relief[i],0,.105);
   const valley=clamp((relief[i-3]+relief[i+3]+relief[i+W*3]+relief[i-W*3]-4*relief[i])*5,-.18,.25);
   const dry=ease(clamp((.39-m)*5,0,1)),grass=ease(clamp((m-.28)*2.05,0,1));
   const stone=ease(clamp((h-.395+grain*.043)*4.35,0,1));
   const snow=ease(clamp((h-y/5300+.074+grain*.075-.73)*7.3,0,1));
   const tint=13*(noise(x/17,y/11)-.5)+15*grain;
   const shade=(light*72-shadow*420-valley*74)*(1-.68*snow*(light>0));
   red=mix(mix(137-87*grass+65*dry,145,stone),225,snow)+tint+shade;
   green=mix(mix(154-55*grass+7*dry,134,stone),234,snow)+tint+.92*shade;
   blue=mix(mix(74-5*grass+14*dry,119,stone),235,snow)+tint*.67+shade*.7;
  }
  pixels[j]=red;pixels[j+1]=green;pixels[j+2]=blue;pixels[j+3]=255;
 }
 c.putImageData(img,0,0);
 return {dist,height,wet};
}
/* 树冠先在小画布烘焙为多层叶团与投影。相同光向的树种可复用，不靠逐帧描边堆细节。 */
function groveSprites(r){
 const sprites=[];
 for(let k=0;k<15;k++){
  const a=surface(32,32),c=a.getContext('2d');
  c.translate(14,17);c.scale(1.7,1.7);
  const cool=k>=10;
  const tones=[['#263d21','#485e25','#7e902b','#b1be53'],['#143829','#205533','#458039','#8ba64d'],['#102c2c','#194840','#2b6553','#74a16d']][Math.floor(k/5)];
  c.beginPath();c.ellipse(3,3,6,3.6,.4,0,TAU);fill(c,'#1626248a');
  for(let j=0;j<13;j++){
   const u=j*2.4,l=1-j/14,x=Math.sin(u)*4.4*l,y=Math.cos(u)*3*l-j*(cool? .55:.27);
   const size=(1.9+r()*1.65)*(cool?l*.8+.32:1);
   dot(c,x,y,size);fill(c,tones[0]);
   dot(c,x-.34,y-.5,size*.86);fill(c,tones[1]);
   dot(c,x-.73,y-.88,size*.64);fill(c,tones[2]);
   dot(c,x-.95,y-1.18,size*(.22+.23*r()));fill(c,tones[3]);
  }
  sprites.push(a);
 }
 return sprites;
}
function vegetation(c,r,geo,field,forest){
 const {dist,height,wet}=field,trees=groveSprites(r);
 forest.trees=trees;forest.grid=Array.from({length:400},()=>[]);
 /* 按地表水分、海拔和连续林缘择点，树种渐变跨过地格边界。行序从北向南处理遮挡。 */
 for(let j=13;j<H-13;j+=3)for(let i=13;i<W-13;i+=3){
  const x=i+Math.floor(r()*3),y=j+Math.floor(r()*3),k=x+y*W;
  if(dist[k]||dist[k+4]||dist[k-4]||dist[k-5*W])continue;
  const h=height[k],m=wet[k]/255;
  if(h>.67||m<.245)continue;
  const shade=geo.noise(x/45+16,y/33)*.62+geo.noise(x/13,y/14)*.38;
  const density=shade+.41*m-.65*Math.max(0,h-.35);
  if(density<.696||r()>(density-.69)*2.5)continue;
  const variant=h>.44||y<232?10:m>.45?5:0;
  const width=6+r()*7.2;
  const kind=variant+Math.floor(r()*5);
  forest.grid[Math.floor(x/90)+20*Math.floor(y/60)].push(x,y,width,kind);
  c.drawImage(trees[kind],x-width*.45,y-width*.57,width,width);
 }
}
function paintLand(world,forest){
 const a=surface(W,H),c=a.getContext('2d',{willReadFrequently:true});
 c.lineJoin=c.lineCap='round';
 const r=source(world.seed^8421),geo=geography(world.seed);
 const field=terrainRelief(world,c,r,geo);
 forest.water=chartWater(world,field.dist);
 /* 近岸暗礁、零碎白浪与离岸短波，深水留出蓝色负空间。 */
 for(let i=0;i<19700;i++){
  const x=Math.floor(r()*W),y=Math.floor(r()*H),d=field.dist[y*W+x]/3;
  if(!d||Math.min(x,W-x,y,H-y)<22)continue;
  if(d<16&&r()<.105){
   c.beginPath();c.ellipse(x,y+1,3.2,1.8,0,0,TAU);fill(c,'#162e3f72');
   c.beginPath();c.ellipse(x,y,2.1,1.5,-.26,0,TAU);fill(c,'#666954');
   c.fillStyle='#efe2b3';c.fillRect(x-2,y-1.25,2.5,1);
   continue;
  }
  c.fillStyle=d<28?pick(r,['#d3fafac0','#e8efe5a1','#17565972']):pick(r,['#a8dbe12a','#a8dbe124','#031d371d','#ffffff1c']);
  c.fillRect(x,y,r()*8+1,.35+r()*.72);
 }
 vegetation(c,r,geo,field,forest);
 for(const e of world.edges)if(e.b<0){
  line(c,e.line,'#4434278f',4.5);line(c,e.line,'#ffdd93e0',2.6);line(c,e.line,'#eef8dfee',1.12);
 }
 /* 河谷暗边、浅滩和水心分层绘制。支流汇合后加宽，以真实汇水面积控制宽度。 */
 for(const [width,color] of [[7.6,'#20341c49'],[5.3,'#3d5140cb'],[4.5,'#d9c185'],[3.8,'#1c4b5b'],[2.65,'#41a3ab'],[.84,'#9edfd0']]){
  for(const river of world.rivers)line(c,river.line,color,width*(.55+Math.sqrt(river.flow)*.18));
 }
 for(const p of world.cells)if(p.lake){
  c.save();path(c,p.poly,true);c.clip();c.translate(p.x,p.y);c.rotate(r()*PI);
  const size=12+Math.min(12,(p.elevation-p.bed)*45),rim=[];
  for(let k=0;k<52;k++){
   const a=TAU*k/52,len=size*(.84+.22*r()+.18*Math.sin(3*a)+.07*Math.sin(7*a));
   rim.push([len*Math.cos(a),len*.71*Math.sin(a)]);
  }
  const water=c.createRadialGradient(0,0,1,0,0,size);
  water.addColorStop(0,'#123e5b');water.addColorStop(.56,'#22748a');water.addColorStop(1,'#86dacf');
  path(c,rim,true);ink(c,'#143b35a8',5);ink(c,'#bfc99e',2.4);fill(c,water);
  c.clip();c.rotate(-PI*.25);
  for(let i=0;i<26;i++){
   c.fillStyle=i%2?'#f5fff678':'#0938527e';c.fillRect(-size+2*size*r(),-size+2*size*r(),1+r()*5,.63);
  }
  c.restore();
 }
 return a;
}
/* 帐篷、茅舍、石塔采用同一俯视角。地标底下留出空场，屋顶和城楼高出图标外圈。
   按发展阶段、规模和布局各烘焙一次，每次领土变化只需把现成模型合成至政区图。 */
const towns=new Map();
function town(stage,large,layout,shore,sharp=false){
 const model=stage*64+Number(large)*32+Number(shore)*16+layout;
 const id=model+(sharp?256:0);
 if(towns.has(id))return towns.get(id);
 const ratio=sharp?5:2;
 const a=surface(72*ratio,72*ratio),c=a.getContext('2d'),r=source(model*1243+47);
 c.scale(ratio,ratio);c.translate(36,36);c.lineJoin=c.lineCap='round';
 function poly(points,color,edge){
  path(c,points,true);if(edge)ink(c,edge,1.1);
  fill(c,color);
 }
 function oval(x,y,rx,ry,color){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);fill(c,color);
 }
 function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function tent(x,y,k){
  c.save();c.translate(x,y);c.scale(k,k);
  oval(2,1,6,2.2,'#28201e88');
  poly([[-5,0],[-2,-5],[3,-7],[6,-2],[2,1]],'#76462f','#442914');
  poly([[-2,-5],[3,-7],[6,-2],[2,1]],'#c48341');
  poly([[-5,0],[-2,-6],[2,1]],'#fadd8e');
  poly([[-3.2,0],[-2,-3],[0,.7]],'#492218');
  line(c,[[-2,-5],[3,-7]],'#fff0b5',.7);
  line(c,[[-2,-4],[-2,-7]],'#54311b',.7);
  c.restore();
 }
 const roof=[['#80381d','#cf5c2b'],['#48362d','#bb7d49'],['#283444','#55737e'],['#79331d','#c25231']][layout];
 function house(x,y,k){
  c.save();c.translate(x,y);c.scale(k,k);
  oval(2,1,6,2.3,'#2518118f');
  poly([[-4,0],[-4,-5],[4,-5],[4,0],[1,1]],'#fde6ac','#543424');
  poly([[1,1],[1,-4],[4,-5],[4,0]],'#946543');
  rect(-2.8,-2.9,1.5,3.1,'#4c2a19');rect(.1,-2,.9,1.1,'#6c4129');
  poly([[-5,-4],[-2.5,-7],[3,-8],[5.5,-4],[1,-2]],stage===1?'#965026':roof[0],'#4a2317');
  poly([[-5,-4],[-2.5,-7],[3,-8],[1,-3]],stage===1?'#e5ad59':roof[1]);
  line(c,[[-2.5,-7.2],[3,-8.2]],'#ffda8e',.77);
  c.restore();
 }
 function tower(x,y,banner){
  c.save();c.translate(x,y);
  oval(2,1,5,2,'#2b231da3');
  poly([[-3,0],[-3,-7],[3,-7],[3,0],[0,1]],'#efd8a7','#332b22');
  poly([[0,1],[0,-6],[3,-7],[3,0]],'#896542');
  rect(-1.99,-4.7,.97,2.3,'#423029');
  poly([[-3.8,-6],[0,-11],[3.8,-6],[0,-5]],roof[0],'#3b2824');
  poly([[-3.8,-6],[0,-11],[0,-5]],roof[1]);
  if(banner){
   rect(0,-17,.8,7,'#513728');
   poly([[.5,-17],[7,-16],[4.6,-14.3],[6.5,-13],[.5,-13]],'#cb382b','#592e20');
   rect(.5,-17,1.5,4,'#ffdf72');
  }
  c.restore();
 }
 const radius=shore?(large?22:18):large?20:11;
 const ring=(t,rad)=>[Math.cos(t)*rad,Math.sin(t)*rad*.75];
 const townWall=stage===2&&!shore&&(large||layout!==1);
 if(!shore){
  oval(1,3,radius+4,radius*.75+3,'#2c211d4a');
  oval(0,0,radius+2,radius*.75+2,stage===0?'#b996599c':'#c09a65ce');
  for(let i=0;i<8;i++)line(c,[[0,0],ring(i*PI/4,radius)],'#f4d18b97',1.5);
 }
 if(townWall){
  const perimeter=Array.from({length:8},(_,i)=>ring(i*PI/4,radius));
  for(const [dy,width,color] of [[2,4.5,'#3a2b22'],[1.4,3.4,'#917552'],[0,2.4,'#e8cd97']]){
   path(c,perimeter.map(([x,y])=>[x,y+dy]),true);ink(c,color,width);
  }
  c.setLineDash([1.45,1.65]);path(c,perimeter,true);ink(c,'#72543c',.68);c.setLineDash([]);
 }
 const count=large?(stage===0?7:10):stage===0?4:6;
 const buildings=[];
 for(let i=0;i<count;i++){
  const angle=i*TAU/count+.2+layout*.38;
  const [x,y]=ring(angle,radius*(townWall? .76:.94)+r()*2);
  if(shore&&Math.abs(y)<8&&x>0)continue;
  buildings.push({x,y,k:(large?1.11:.87)*(.9+r()*.2)});
 }
 if(townWall)for(let i=0;i<8;i+=large?1:2){
  const [x,y]=ring(i*PI/4,radius);
  buildings.push({x,y,tower:true,banner:i===6&&large});
 }
 buildings.sort((a,b)=>a.y-b.y);
 for(const p of buildings){
  if(p.tower)tower(p.x,p.y,p.banner);
  else if(stage===0)tent(p.x,p.y,p.k);
  else house(p.x,p.y,p.k);
 }
 if(!stage){
  const x=large?14:9,y=4;
  oval(x,y,3.6,1.8,'#4a291b');
  poly([[x-2,y],[x-1,y-3],[x,y-2],[x+1,y-6],[x+2,y]],'#ff6828');
  oval(x,y-.5,1.2,1.4,'#fff477');
 }
 const houseTop=buildings.find(b=>!b.tower);
 a.fire=stage?{x:houseTop.x+1,y:houseTop.y-7*houseTop.k}:{x:large?14:9,y:2};
 towns.set(id,a);return a;
}
/* 大陆图分批更新聚落。最早一批为首府，余下按地块错开，与详细层施工期重叠；
   分段值作为缓存键，避免每秒重绘整张大陆。 */
function growth(n,time){
 const stage=n.stage??2,at=n.stageAt?.[stage];
 if(!stage||!at)return 4;
 const period=stage===1?5:8;
 return clamp(Math.floor((time-at)/period)-1,0,4);
}
function built(n,id,time){
 const stage=n.stage??2,group=id===n.capital?0:1+id%3;
 return stage>0&&growth(n,time)<=group?stage-1:stage;
}
function villages(c,world,owners,nations,time,frame){
 const zoom=frame?.zoom||1;
 for(const p of world.cells){
  if(frame&&!frame.visible[p.id])continue;
  const n=nations[owners[p.id]];
  if(!n)continue;
  const stage=built(n,p.id,time),large=n.capital===p.id;
  const r=source(world.seed^Math.imul(p.id+1,55439));
  c.save();path(c,p.poly,true);c.clip();
  /* 垦地围绕住区成片分布，田埂方向在同一地格内相近。入口道路留出到城心的视线。 */
  if(stage&&!p.lake&&['沃野','沿海','湿地','丘陵'].includes(p.biome)){
   const detail=ease(clamp((zoom-1.3)/1.15,0,1));
   const angle=(r()-.5)*1.2;
   for(let i=0;i<p.wealth;i++){
    const bearing=i*2.31+angle,rad=19+r()*9+(large?6:0);
    const fx=p.x+rad*Math.cos(bearing),fy=p.y+rad*Math.sin(bearing);
    if(detail){
     c.save();c.globalAlpha=detail;
     line(c,[[p.x,p.y],[fx,fy]],'#685332b8',2.3);
     line(c,[[p.x,p.y],[fx,fy]],'#e5c177dc',1.23);
     c.restore();
    }
    c.save();c.translate(fx,fy);c.rotate(angle+r()*.31);
    c.transform(1,0,r()*.4-.2,1,0,0);c.globalAlpha=.64+.23*detail;
    let offset=-8;
    for(let q=0;q<3;q++){
     const w=9+r()*11,h=3+r()*5;
     c.fillStyle='#665234ab';c.fillRect(-w/2-.5,offset-.5,w+1,h+1);
     c.fillStyle=pick(r,['#a68937','#c8ab5b','#8a9936','#b1a04d','#7f8e45']);c.fillRect(-w/2,offset,w,h);
     for(let k=1;k<h;k+=1.92){
      c.fillStyle='#62412096';c.fillRect(-w/2,k+offset,w,.85);
      c.fillStyle='#ffeb92a3';c.fillRect(-w/2,k+offset-.85,w,.69);
     }
     offset+=h+1.1;
    }
    if(detail){
     c.globalAlpha=detail;
     line(c,[[-8,-8],[-8,offset]],'#543719',.57);
     for(let k=-8;k<offset;k+=4){
      c.fillStyle='#513c26';c.fillRect(-8.31,k,.67,1.18);
      c.fillStyle='#eedb94';c.fillRect(-8.31,k,.58,.48);
     }
     // 筑堤引水后田间可见窄渠，只在水源充足的地块绘制。
     if(n.skills?.includes(3)&&(p.river||p.coast||p.wet>.56)){
      line(c,[[-9,-7],[-9,offset],[7,offset]],'#5c5635',1.35);
      line(c,[[-9,-7],[-9,offset],[7,offset]],'#99dad2',.7);
     }
    }
    c.restore();
   }
  }
  const token=town(stage,large,p.id%4,p.lake,zoom>1.5);
  const size=large?72:(48+p.wealth*7);
  c.drawImage(token,p.x-size/2,p.y-size/2,size,size);
  c.restore();
 }
}
/* 靠近地面时复用底图生成过的树坐标和原始树冠图，避免随机重撒或整图放大。
   每个索引块宽 90、高 60 个地图单位，按可见范围取数。水面压回树层之上。 */
function natural(c,world,forest,frame){
 const {x0,y0,x1,y1,zoom,visible}=frame;
 if(zoom<1.14)return;
 c.save();
 const detail=ease(clamp((zoom-1.14)/.9,0,1));
 if(zoom>1.95){
  c.globalAlpha=.88*ease(clamp((zoom-1.95)/.8,0,1));
  const pools=world.cells.filter(p=>p.lake&&visible[p.id]);
  for(let y=Math.max(0,Math.floor((y0-12)/60));y<=Math.min(19,Math.floor((y1+12)/60));y++){
   for(let x=Math.max(0,Math.floor((x0-12)/90));x<=Math.min(19,Math.floor((x1+12)/90));x++){
    const batch=forest.grid[x+y*20];
    for(let i=0;i<batch.length;i+=4){
     const u=batch[i],v=batch[i+1],span=batch[i+2];
     if(pools.some(p=>Math.abs(p.x-u)<31&&Math.abs(p.y-v)<25))continue;
     c.drawImage(forest.trees[batch[i+3]],u-span*.45,v-span*.57,span,span);
    }
   }
  }
 }
 c.globalAlpha=detail;
 for(const edge of world.edges)if(edge.b<0&&visible[edge.a]){
  line(c,edge.line,'#c3a677de',1.8);line(c,edge.line,'#e9f4dc',.75);
 }
 for(const flow of world.rivers){
  if(!visible[flow.from]&&!visible[flow.to])continue;
  const factor=.55+Math.sqrt(flow.flow)*.18;
  const stream=flow.line;
  line(c,stream,'#194353',3.72*factor);line(c,stream,'#43969e',2.8*factor);
  line(c,stream,'#98d4cb',1.34*factor);
 }
 c.restore();
}
/* 商旅沿道路的二次曲线移动。坐标和切线角共用同一参数，避免上下坡时车身
   突然转向。道路按端点固定相位，离开视野再返回也会出现在应到的位置。 */
function traders(c,p,q,via,n,time,zoom){
 const key=p.id*151+q.id;
 if(zoom<.75||zoom<1.2&&key%2)return;
 const t=(key*.127+time/(14+key%15))%1,u=1-t;
 const dx=u*(via[0]-p.x)+t*(q.x-via[0]),dy=u*(via[1]-p.y)+t*(q.y-via[1]);
 const x=u*u*p.x+2*u*t*via[0]+t*t*q.x,y=u*u*p.y+2*u*t*via[1]+t*t*q.y;
 c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
 // 商队在村口逐渐进入房舍的遮挡范围，不从屋顶穿过。
 const size=clamp(1.4/Math.sqrt(zoom),.85,1.65);
 c.scale(size,size);
 c.globalAlpha=ease(clamp((Math.min(u,t)-.14)*12,0,1));
 if(n.skills?.includes(4)){
  c.fillStyle='#2b201bbd';c.fillRect(-3,-1.65,6.7,4.4);
  c.fillStyle='#73421e';c.fillRect(-2.8,-1.5,5.5,3);
  c.fillStyle='#f2d599';c.fillRect(-2.2,-1.1,4.3,2.3);
  for(const side of [-1,1]){
   line(c,[[-1,side*1.7],[1,side*1.7]],'#2a2019',.72);
   line(c,[[1.4,side*.76],[4,side*.54]],'#744a28',.44);
  }
  line(c,[[3.9,0],[5.3,0]],'#37241a',1.6);dot(c,5.5,0,.64);fill(c,'#eaca90');
 }else{
  for(let j=0;j<3;j++){
   const offset=Math.sin(time*6+j)*.32;
   dot(c,-3*j,offset,1.18);fill(c,'#302318');
   dot(c,-3*j+.22,offset,.8);fill(c,j?'#f7c984':'#fdf6d3');
  }
 }
 c.restore();
}
function politics(world,base,owners,nations,global,time){
 const a=surface(W,H),c=a.getContext('2d');
 c.drawImage(base,0,0);c.lineJoin=c.lineCap='round';
 regions(c,world,owners,nations,global,time);
 return a;
}
function regions(c,world,owners,nations,global,time,frame){
 for(const p of world.cells)if(owners[p.id]>=0&&(!frame||frame.visible[p.id])){
  path(c,p.poly,true);fill(c,colors[owners[p.id]]+(global?'91':'59'));
 }
 for(const {a,b,line:points} of world.edges){
  if(frame&&!frame.visible[a]&&!frame.visible[b])continue;
  const i=owners[a],j=b>=0?owners[b]:-1;
  if(i<0&&j<0)continue;
  if(i===j){
   if(global)continue;
   line(c,points,'#152a31a0',.88);
   // 只有已经相连的同国聚落之间才出现道路，不提前暴露荒野中的网格。
   const p=world.cells[a],q=world.cells[b];
   // 用端点编号决定道路位置，邻近聚落增减不会改变既有道路。
   const chance=source(world.seed^Math.imul(a*151+b,278131));
   if(distance(p,q)>108||chance()<.3)continue;
   const via=points[Math.floor(points.length/2)];
   c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo(...via,q.x,q.y);
   ink(c,'#412d21ab',3.1);ink(c,'#eed19bc9',1.65);
   if(frame){
    if(frame.zoom>1.72){
     c.save();c.globalAlpha=ease(clamp((frame.zoom-1.72)/1.1,0,1));
     c.setLineDash([.45,1.64]);ink(c,'#96562adc',1.16);c.restore();
    }
   }
   continue;
  }
  const width=global?1.65:1;
  if(i<0||j<0){
   const id=i>=0?a:b;
   c.save();path(c,world.cells[id].poly,true);c.clip();
   line(c,points,'#142533d6',width*7.2);
   line(c,points,colors[owners[id]],width*4.4);c.restore();
   continue;
  }
  if(!global)for(const id of [a,b]){
   c.save();path(c,world.cells[id].poly,true);c.clip();
   line(c,points,colors[owners[id]]+'b4',10);
   c.restore();
  }
  line(c,points,'#071821cf',4.6*width);
  line(c,points,'#fff4cfd9',1.35*width);
 }
 if(!global)villages(c,world,owners,nations,time,frame);
}
/* 经纬换算以赤道上的大陆中心为零度。中纬度略拉伸南北方向，极区留给公海。 */
const RAD=.00167;
const limitLon=a=>a-Math.floor((a+PI)/TAU)*TAU;
const lon=p=>(p.x-W/2)*RAD;
const lat=p=>(H/2-p.y)*RAD;
function globePoint(p,v,cx,cy,r){
 const a=lon(p)-v.longitude,b=lat(p),z=Math.cos(b)*Math.cos(a),y=Math.sin(b);
 const sa=Math.sin(v.latitude),ca=Math.cos(v.latitude);
 if(z*ca+y*sa<.005)return null;
 return {x:cx+r*Math.cos(b)*Math.sin(a),y:cy-r*(y*ca-z*sa)};
}
function globeInverse(x,y,v,ca,sa){
 const t=1-x*x-y*y;
 if(t<0)return null;
 const z=Math.sqrt(t),a=limitLon(v.longitude+Math.atan2(x,z*ca-y*sa)),b=Math.asin(clamp(z*sa+y*ca,-1,1));
 return [W/2+a/RAD,H/2-b/RAD];
}
/* 用正投影的逆变换保持鼠标下的经纬度。给定缩放后的屏幕弦长 x、y，
   地表点的纬度满足 sin(纬度)=z·sin(视角)+y·cos(视角)。
   反三角函数有两个解，取离上帧最近的合法解，避免在极区突然翻转。
   缩小到指针已在球外时，只能将该点留在最近的球面边缘。 */
function steer(v,dx,dy,from,to){
 const ca=Math.cos(v.latitude),sa=Math.sin(v.latitude);
 const land=globeInverse(dx/from,-dy/from,v,ca,sa);
 if(!land)return;
 const lng=(land[0]-W/2)*RAD,phi=(H/2-land[1])*RAD;
 const radius=Math.max(to,Math.hypot(dx,dy)/.9999);
 const x=clamp(dx/radius,-Math.cos(phi),Math.cos(phi)),y=-dy/radius;
 const z=Math.sqrt(Math.max(0,1-x*x-y*y)),angle=Math.atan2(y,z);
 const half=Math.asin(clamp(Math.sin(phi)/Math.max(1e-9,Math.sqrt(1-x*x)),-1,1));
 const a=limitLon(half-angle),b=limitLon(PI-half-angle);
 const dist=k=>Math.abs(k-v.latitude)+Math.max(0,Math.abs(k)-PI/2)*100;
 v.latitude=clamp(dist(a)<=dist(b)?a:b,-PI/2,PI/2);
 v.longitude=limitLon(lng-Math.atan2(x,z*Math.cos(v.latitude)-y*Math.sin(v.latitude)));
}
/* 投影先绘天幕和固定的黄铜量角环，再贴球面。刻度只用于辨别屏幕方位，
   经纬度仍以实际球面反算为准。表圈与天幕一起缓存，拖球时无需重绘金属纹理。 */
function bezel(c,cx,cy,r,rand){
 const wide=r>=210;
 c.save();c.translate(cx,cy);
 const gold=c.createLinearGradient(-r*.9,-r,r*.85,r);
 for(const [at,col] of [[0,'#50341f'],[.12,'#a87339'],[.24,'#ffedb1'],[.37,'#bb854a'],[.51,'#6b4324'],[.68,'#dab37b'],[.85,'#9f6c3e'],[1,'#41291d']])gold.addColorStop(at,col);
 const ring=(n,color,width)=>{dot(c,0,0,n*r);ink(c,color,width)};
 const outer=1.105,inner=1.012;
 ring(1.058,'#060a0ef0',.106*r);
 ring(1.058,gold,.093*r);
 ring(1.058,'#35271e',.08*r);
 ring(1.058,'#131f26',.066*r);
 ring(outer+.004,'#372419',1.6);ring(outer,gold,1.4);ring(outer-.012,'#dab476',.9);
 ring(1.027,gold,1.2);ring(inner,gold,1.7);ring(1.003,'#211810',2.6);
 for(let i=0;i<r*5;i++){
  const a=rand()*TAU,l=(1.013+rand()*.09)*r;
  c.fillStyle=rand()>.45?'#140c065c':'#ffdea133';c.fillRect(l*Math.cos(a),l*Math.sin(a),rand()*1.7,.7);
 }
 const count=wide?360:180;
 for(let i=0;i<count;i++){
  const a=TAU*i/count,x=Math.sin(a),y=-Math.cos(a);
  const length=i%(count/12)===0?.056:i%(count/36)===0?.039:i%5===0?.026:.014;
  line(c,[[x*r*1.09,y*r*1.09],[x*r*(1.09-length),y*r*(1.09-length)]],length>.02?'#eccea0':'#ab906b',length>.04?1.65:.85);
  if(wide&&i%30===15){
   c.save();c.rotate(a);if(y>0){c.translate(0,-r*1.046);c.rotate(Math.PI)}else c.translate(0,-r*1.046);
   c.font='bold '+Math.max(8,Math.round(.027*r))+'px Georgia';c.fillStyle='#d8b888';
   c.textAlign='center';c.textBaseline='middle';c.fillText(String(i),0,0);c.restore();
  }
 }
 for(let i=0;i<8;i++){
  c.save();c.rotate(TAU*i/8);c.translate(0,-1.064*r);
  if(i%2===0){
   const k=r*.019;
   path(c,[[-1.7*k,0],[0,-4.2*k],[1.7*k,0],[0,3.1*k]],true);fill(c,'#8d6034');ink(c,'#281808',1.4);
   path(c,[[-1.55*k,0],[0,-4.12*k],[0,2.9*k]],true);fill(c,'#f6d999');
   path(c,[[1.5*k,0],[0,-4*k],[0,0]],true);fill(c,'#c69b60');
  }
  const rr=r*(i%2===0?.019:.012);
  dot(c,0,0,rr);fill(c,i%2?'#282221':'#392719');ink(c,'#f1c789',1.1);
  dot(c,0,0,rr*.64);fill(c,i===0?'#d13b20':i%2?'#cfaa6a':'#497d7a');
  dot(c,-rr*.28,-rr*.29,rr*.24);fill(c,'#ffefbf');
  c.restore();
 }
 c.restore();
}
function galaxy(width,height,cx,cy,seed,ratio){
 const a=surface(width*ratio,height*ratio),c=a.getContext('2d');c.scale(ratio,ratio);
 const rand=source(seed^63297);
 const g=c.createRadialGradient(cx,cy,0,cx,cy,Math.max(width,height)*.69);
 for(const [at,color] of [[0,'#2e464a'],[.55,'#132d3a'],[1,'#080f19']])g.addColorStop(at,color);
 c.fillStyle=g;c.fillRect(0,0,width,height);
 for(let i=0;i<width*height*.00235;i++){
  const x=rand()*width,y=rand()*height,k=rand();
  c.fillStyle=pick(rand,['#b2eaff','#e8ead8','#d8e3ff']);c.globalAlpha=.18+rand()*.69;
  dot(c,x,y,.18+k*k*.84);c.fill();
  if(k>.988){
   c.fillRect(x-3.5,y-.21,7,.42);c.fillRect(x-.21,y-3.5,.42,7);
  }
 }
 return a;
}
function instruments(side,seed){
 const a=surface(side,side),c=a.getContext('2d');
 const cx=side/2,cy=cx,r=cx/1.36,rand=source(seed^7183);
 const glow=c.createRadialGradient(cx,cy,r*.9,cx,cy,r*1.36);
 glow.addColorStop(0,'#72f5ff9d');glow.addColorStop(.22,'#3085ae55');glow.addColorStop(1,'#2684c200');
 c.fillStyle=glow;c.fillRect(0,0,side,side);
 bezel(c,cx,cy,r,rand);
 return a;
}
function atmosphere(seed){
 const {noise}=geography(seed^33104),clouds=new Uint8Array(960*480);
 function weather(x,y){
  const k=noise(x/70,y/62)*58;
  const n=noise((x+k)/49,(y+k)/19)*.51+noise(x/29,(y+k)/11)*.27+noise(x/8,(y+k)/6)*.14+noise(x/3,y/2)*.08;
  const pole=clamp((Math.abs(y-240)-189+18*(n-.4))/45,0,1);
  return Math.min(255,Math.max(0,n-.53)*354+pole*pole*172);
 }
 for(let y=0;y<480;y++)for(let x=0;x<960;x++){
  // 球壳上 -180° 和 180° 是同一条经线，平滑拼接两侧的云层与极地冰盖。
  const k=weather(x,y);
  clouds[x+y*960]=x>876?mix(k,weather(x-960,y),ease((x-876)/84)):k;
 }
 return clouds;
}
/* 云图独立于政区贴图。仅转动南北视角时重算各点的纬圈、经差和光照；
   东西转动与风带的漂移都只需在同一条纬圈上偏移取样。这样不必每帧重画行星。 */
function winds(v,sky,weather,ms){
 const size=288,rad=size/2;
 if(!weather.canvas){
  const canvas=surface(size,size),c=canvas.getContext('2d');
  Object.assign(weather,{canvas,c,img:c.createImageData(size,size),
   x:new Float32Array(size*size),row:new Int32Array(size*size),fade:new Float32Array(size*size)});
 }
 const {c,img,x,row,fade}=weather,d=img.data;
 if(weather.latitude!==v.latitude){
  weather.latitude=v.latitude;
  const sa=Math.sin(v.latitude),ca=Math.cos(v.latitude);
  for(let j=0,k=0;j<size;j++)for(let i=0;i<size;i++,k++){
   const u=(i+.5-rad)/rad,b=(rad-j-.5)/rad,z2=1-u*u-b*b;
   if(z2<=0)continue;
   const z=Math.sqrt(z2),phi=Math.asin(clamp(z*sa+b*ca,-1,1));
   x[k]=480+Math.atan2(u,z*ca-b*sa)*960/TAU;
   row[k]=960*clamp(Math.floor(240-phi*480/PI),0,479);
   const light=clamp(.69+.47*z-.21*u+.17*b,.43,1.05);
   d[4*k]=216*light;d[4*k+1]=243*light;d[4*k+2]=255*light;
   fade[k]= Math.min(1,z*3.2)*clamp((1.47-Math.abs(phi))*4,0,1);
  }
 }
 // 每秒更新至多 20 次；角速度以游戏时钟计算。转向也使用同一片云，暂停时完全复用。
 const step=Math.floor(ms/50),key=step+','+v.latitude+','+v.longitude;
 if(weather.key!==key){
  weather.key=key;
  const drift=(v.longitude*960/TAU-step*.127)%960;
  for(let k=0;k<x.length;k++){
   if(!fade[k])continue;
   const pos=x[k]+drift,at=pos<0?pos+960:pos>=960?pos-960:pos,i=at|0;
   d[4*k+3]=fade[k]*mix(sky[row[k]+i],sky[row[k]+(i===959?0:i+1)],at-i)*1.19;
  }
  c.putImageData(img,0,0);
 }
 return weather.canvas;
}
/* 从海床距离场择取短波、沿岸泊位和洋流。离岸超过一定距离才允许
   船只沿水面折返，尖岬或狭小海湾没有足够水深时跳过，不穿越陆地。 */
function chartWater(world,dist){
 const rand=source(world.seed^61919),surf=[],ports=[],currents=[],roads=[];
 const depth=(x,y)=>x<0||x>=W||y<0||y>=H?100:dist[(x|0)+(y|0)*W]/3;
 for(const {a,b,line:points} of world.edges){
  const p=world.cells[a];
  if(b>=0){
   if(distance(p,world.cells[b])<=108&&source(world.seed^Math.imul(a*151+b,278131))()>=.3){
    roads.push({a,b,via:points[Math.floor(points.length/2)]});
   }
   continue;
  }
  let length=12;
  for(let j=1;j<points.length-1;j++){
   const [x,y]=points[j];
   length+=Math.hypot(x-points[j-1][0],y-points[j-1][1]);
   if(length<14)continue;
   const heading=Math.atan2(y-p.y,x-p.x);
   let angle=heading,best=0;
   // 在离岸方向两侧找水深增长最快的方向，比直接使用锯齿海岸的局部法线更稳。
   for(let k=-3;k<=3;k++){
    const d=heading+k*.31,u=Math.cos(d),v=Math.sin(d);
    const score=depth(x+12*u,y+12*v)+.39*depth(x+30*u,y+30*v);
    if(score>best){best=score;angle=d}
   }
   if(best<10)continue;
   const u=Math.cos(angle),v=Math.sin(angle);
   if(depth(x+7*u,y+7*v)<4.5)continue;
   const ripple={x,y,angle,a,phase:rand(),span:4+rand()*4};
   surf.push(ripple);length=0;
   if(best<18||ports.some(q=>q.a===a))continue;
   let open=true;
   for(let k=13;k<67;k+=6){
    if(depth(x+u*k,y+v*k)<10){open=false;break}
   }
   if(open)ports.push(ripple);
  }
 }
 for(let i=0;i<1550;i++){
  // 大陆以外也有海洋。用球面的经度范围采样，排除两极的海冰。
  const x=W/2+(rand()-.5)*TAU/RAD,y=H/2+(rand()-.5)*2.38/RAD;
  if(depth(x,y)<41)continue;
  currents.push({x,y,phase:rand(),span:6+rand()*14});
 }
 // 保留水道中段，绕开坐落在源头和下游交界处的聚落。
 const channels=world.rivers.map(f=>{
  const p=world.cells[f.from],q=world.cells[f.to];
  const course=f.line.filter(([x,y])=>Math.hypot(p.x-x,p.y-y)>17&&(!q||Math.hypot(q.x-x,q.y-y)>17));
  return {a:f.from,b:f.to,course,flow:f.flow};
 });
 return {surf,ports,currents,roads,channels};
}
/* 聚落达到定居阶段后才有近岸渔舟。学会舟楫的聚落可以使用较深的航道；
   帆布、码头和舱盖随纺织及建国进程出现。所有运动从模拟秒反算。 */
function harbor(c,dock,n,stage,t,zoom){
 const deep=n.skills?.includes(7),sail=deep&&n.skills.includes(6);
 const period=deep?23:17;
 const phase=TAU*((t/period+dock.phase)%1),out=deep?23:12;
 const x=14+out*(1-Math.cos(phase)),y=4.4*Math.sin(phase);
 c.save();c.translate(dock.x,dock.y);c.rotate(dock.angle);
 for(const side of [-1,1])line(c,[[-1,side*1.44],[10,side*1.44]],'#302320',1.05);
 for(let i=0;i<=10;i++){
  c.fillStyle=i%2?'#895735':'#c09459';c.fillRect(i-.45,-1.5,.9,3);
 }
 for(const side of [-1,1]){
  dot(c,9.5,side*1.46,.65);fill(c,'#4f321e');
 }
 c.translate(x,y);c.rotate(Math.atan2(4.4*Math.cos(phase),out*Math.sin(phase)));
 const size=(stage===2?1.12:.86)*clamp(1.1/Math.sqrt(zoom),.84,1.3);
 c.scale(size,size);
 for(const side of [-1,1]){
  c.beginPath();c.moveTo(1,side*1.6);c.quadraticCurveTo(-5,side*2.4,-11,side*4);
  ink(c,'#baf5e799',.83);
 }
 c.beginPath();c.moveTo(-5,-1.5);c.quadraticCurveTo(2,-3,6,0);c.quadraticCurveTo(2,3,-5,1.5);
 c.closePath();fill(c,'#a66d36');ink(c,'#321e18',.95);ink(c,'#f8d999',.42);
 for(let i=-3;i<3;i+=2)line(c,[[i,-1.45],[i,1.45]],'#573220',.54);
 if(sail){
  path(c,[[-2,-4],[2.6,0],[-1.5,4],[.2,0]],true);
  fill(c,'#fff3c6');ink(c,'#825630',.5);
 }else if(stage===2){
  c.fillStyle='#e8c680';c.fillRect(-3,-1.3,4.2,2.6);
 }else{
  const stroke=2*Math.sin(t*3.2);
  for(const side of [-1,1])line(c,[[0,0],[stroke,side*3.7]],'#fbdda1',.53);
 }
 c.restore();
}
/* 炊烟由工艺模型上的火堆或屋脊升起。基于常驻图标的落点，缩放时不会漂到邻屋。 */
function hearth(c,p,n,t,zoom){
 const stage=built(n,p.id,t),large=n.capital===p.id;
 if(!large&&p.id%3&&zoom<1.7)return;
 const token=town(stage,large,p.id%4,p.lake,zoom>1.5);
 const size=(large?72:48+p.wealth*7)/72;
 const x=p.x+token.fire.x*size,y=p.y+token.fire.y*size;
 const offset=t+p.id*2.3;
 c.save();c.translate(x,y);
 if(!stage){
  const light=1+.18*Math.sin(offset*11)+.09*Math.sin(offset*16);
  dot(c,0,0,6.7*light);fill(c,'#ffc54238');
  dot(c,0,-.5,2.25*light);fill(c,'#ff7015');
  dot(c,.1,-1,1.45*light);fill(c,'#ffe978');
 }
 for(let i=0;i<6;i++){
  const a=(i/6+offset*.31)%1;
  c.globalAlpha=.56*(1-a);
  dot(c,a*(3.3+1.35*Math.sin(offset*2-a*6)),-1-a*14,1.1+2.55*a);
  fill(c,stage===2?'#d5c6b3':'#fff7db');
 }
 c.restore();
}
function activity(c,world,nations,owners,t,frame,water){
 const {zoom,visible,x0,x1,y0,y1}=frame;
 c.save();
 for(const d of water.surf){
  if(d.x<x0-20||d.x>x1+20||d.y<y0-20||d.y>y1+20)continue;
  const wave=(t*.26+d.phase)%1;
  c.save();c.translate(d.x,d.y);c.rotate(d.angle);
  const reach=16-11*wave,span=d.span*(.6+wave*.4);
  c.globalAlpha=Math.sin(wave*PI)*.91;
  c.beginPath();c.moveTo(reach,-span);
  c.quadraticCurveTo(reach-2.4,.2,reach+1,span);
  ink(c,'#dcfff5',.95);
  c.globalAlpha*=.56;line(c,[[reach+1,-span*.6],[reach+.7,span*.22]],'#c4f9fe',.78);
  c.restore();
 }
 for(const d of water.currents){
  if(d.x<x0-32||d.x>x1+32||d.y<y0||d.y>y1)continue;
  const phase=(t*.24+d.phase)%1,dx=(phase-.5)*19;
  c.globalAlpha=Math.sin(phase*PI)*.57;
  line(c,[[d.x+dx,d.y],[d.x+dx+d.span,d.y-.4]],'#caeeea',.96);
 }
 c.globalAlpha=1;
 // 顺真实汇流方向推进短波，按整段虚线周期取余，长局中也不会突然回跳。
 c.save();
 for(const {a,b,course,flow} of water.channels){
  if(course.length<2||!visible[a]&&!visible[b])continue;
  const k=.74+Math.sqrt(flow)*.13;
  c.setLineDash([3.3*k,9.5*k]);c.lineDashOffset=-(t*6.8+a)%(12.8*k);
  line(c,course,'#d8fffad6',.95*k);
 }
 c.restore();
 for(const d of water.ports){
  if(!visible[d.a])continue;
  const n=nations[owners[d.a]];if(!n)continue;
  const stage=built(n,d.a,t);
  if(stage>0)harbor(c,d,n,stage,t,zoom);
 }
 for(const {a,b,via} of water.roads){
  if((!visible[a]&&!visible[b])||owners[a]<0||owners[a]!==owners[b])continue;
  traders(c,world.cells[a],world.cells[b],via,nations[owners[a]],t,zoom);
 }
 for(const p of world.cells)if(visible[p.id]&&owners[p.id]>=0)hearth(c,p,nations[owners[p.id]],t,zoom);
 c.restore();
}
/* 正投影逐像素反算球面位置。拖动时以低分辨率更新，静止后仅缓存一帧高清球面。 */
function planet(data,v,size,clouds,buffer){
 if(!buffer||buffer.canvas.width!==size){
  const canvas=surface(size,size),c=canvas.getContext('2d');
  buffer={canvas,c,img:c.createImageData(size,size)};
 }
 const {c,img}=buffer,d=img.data;
 const ca=Math.cos(v.latitude),sa=Math.sin(v.latitude),r=size/2;
 for(let j=0;j<size;j++){
  const y=(r-j-.5)/r,w=Math.sqrt(1-y*y);
  for(let i=Math.ceil((1-w)*r-.5);i<(1+w)*r-.5;i++){
   const x=(i+.5-r)/r,z=Math.sqrt(Math.max(0,1-x*x-y*y));
   const lng=limitLon(v.longitude+Math.atan2(x,z*ca-y*sa)),phi=Math.asin(clamp(z*sa+y*ca,-1,1));
   const tx=Math.floor(W/2+lng/RAD),ty=Math.floor(H/2-phi/RAD);
   const n=(tx+W*ty)*4,t=(j*size+i)*4;
   // 极地冰盖锁定在地表，低纬度的云层交给独立的风带纹理。
   const cloud=Math.abs(phi)>1.13?clamp((Math.abs(phi)-1.13)*4.7,0,1)*
    clouds[clamp(Math.floor(480+lng*960/TAU),0,959)+960*clamp(Math.floor(240-phi*480/PI),0,479)]/255:0;
   const within=tx>=0&&tx<W&&ty>=0&&ty<H;
   let red=within?data[n]:13,green=within?data[n+1]:49,blue=within?data[n+2]:72;
   const rim=(1-z)**3;
   const shadow=clamp(.63+z*.49-x*.27+y*.24,.23,1.11);
   const grid=Math.min(Math.abs(Math.sin(lng*12))*Math.cos(phi),Math.abs(Math.sin(phi*12)));
   const lines=clamp(1.1-grid*r/8,0,1)*19;
   red=shadow*mix(red,224,cloud)+lines+rim*65;
   green=shadow*mix(green,248,cloud)+lines+rim*126;
   blue=shadow*mix(blue,255,cloud)+lines+rim*171;
   d[t]=red;d[t+1]=green;d[t+2]=blue;d[t+3]=255;
  }
 }
 c.putImageData(img,0,0);
 return buffer;
}
function inside(x,y,poly){
 let hit=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }
 return hit;
}
function create(canvas){
 const c=canvas.getContext('2d');
 let w=0,h=0,dpr=1,r=1,g=1,v,world,s,cacheSeed=0,base,sheet,ownership='',sphere;
 let space,sky,picture,tag='',skyKey='',marks=[],moved=-1000,now=0;
 const buffers=[],forest={},weather={};
 let level=-1,spot=null,magnification=1,seedAtDraw=0,dial,hud,landscape,groundTag='';
 /* anchor 接收画布内 CSS 坐标。倍率由上层动画持续写入，因此在 draw 内用
    上一次实际画出的比例修正中心，拖动、重置视角、换层都不会继承旧锚点。 */
 function anchor(x,y){
  spot=Number.isFinite(x)&&Number.isFinite(y)?{x,y,level}:null;
 }
 function scaleView(){
  const globe=v.level===0,zoom=globe?clamp(v.globeZoom||1,.8,2):clamp(v.mapZoom||1,.5,3.8);
  const radius=.433*Math.min(w,h)*(globe?zoom:1);
  const scale=clamp(Math.min(w/790,h/554),.58,2.25)*(globe?1:zoom);
  if(level!==v.level||seedAtDraw!==world.seed)spot=null;
  else if(zoom!==magnification){
   moved=performance.now();
   if(spot&&spot.level===level){
    const dx=spot.x-w/2,dy=spot.y-h/2;
    if(globe)steer(v,dx,dy,r,radius);
    else{
     // 旧中心加上新旧像素比的差值，保证指向的世界坐标保持不动。
     v.cx+=dx*(1/g-1/scale);v.cy+=dy*(1/g-1/scale);
     bound(scale);
    }
   }
  }
  r=radius;g=scale;level=v.level;magnification=zoom;seedAtDraw=world.seed;
 }
 function bound(scale){
  // 缩出陆地边缘时保留约一格视距，避免海面上的滚轮操作丢失整片大陆。
  const x=Math.min(W/2,w*.42/scale),y=Math.min(H/2,h*.42/scale);
  v.cx=clamp(v.cx,90-x,W-90+x);v.cy=clamp(v.cy,90-y,H-90+y);
 }
 function center(id){
  const p=world?.cells[id];if(!p||!v)return;
  anchor();
  if(v.level===0){v.longitude=lon(p);v.latitude=lat(p)}
  else{v.cx=p.x;v.cy=p.y}
 }
 function drag(dx,dy){
  if(!v)return;
  anchor();
  if(v.level===0){
   v.longitude=limitLon(v.longitude-1.18*dx/r);
   v.latitude=clamp(v.latitude+1.18*dy/r,-1.55,1.55);
   moved=performance.now();
  }else{
   v.cx-=dx/g;v.cy-=dy/g;bound(g);moved=performance.now();
  }
 }
 function project(p){
  if(!p)return null;
  return v.level===0?globePoint(p,v,w/2,h/2,r):{x:(p.x-v.cx)*g+w/2,y:(p.y-v.cy)*g+h/2};
 }
 function point(id){return project(world?.cells[id])}
 function hit(x,y){
  if(!v)return -1;
  // 转向地平线后投影间距会收缩。优先命中最近的城心，避免指到城星却进入邻国。
  let nearest=-1,dist=Infinity;
  for(const a of world.cells){
   const q=point(a.id);if(!q)continue;
   const d=(q.x-x)**2+(q.y-y)**2;
   const cap=s.nations[s.owners[a.id]]?.capital===a.id;
   if(d<dist&&d<(cap?42:v.level===0?3:17)){nearest=a.id;dist=d}
  }
  if(nearest!==-1)return nearest;
  for(const mark of marks)if(Math.abs(mark.x-x)<mark.w&&Math.abs(mark.y-y)<mark.h)return mark.id;
  const p=v.level===0?globeInverse((x-w/2)/r,(h/2-y)/r,v,Math.cos(v.latitude),Math.sin(v.latitude)):[v.cx+(x-w/2)/g,v.cy+(y-h/2)/g];
  if(!p)return -1;
  for(const a of world.cells){
   if(Math.abs(a.x-p[0])<98&&Math.abs(a.y-p[1])<98&&inside(...p,a.poly))return a.id;
  }
  return -1;
 }
 /* 只保留当前视窗的一张陆地图。静止时直接复用政区、树木、田地和
    高分辨率屋舍；水流、炊烟和行旅在其上独立绘制，不必反复栅格化地形。
    镜头运动中使用原有全图，停稳后再细化近景，避免逐帧创建大图。 */
 function ocean(){
  const x0=v.cx-w/(2*g),x1=v.cx+w/(2*g),y0=v.cy-h/(2*g),y1=v.cy+h/(2*g);
  const visible=world.cells.map(p=>p.x>=x0-122&&p.x<=x1+122&&p.y>=y0-122&&p.y<=y1+122);
  const frame={x0,x1,y0,y1,visible,zoom:magnification};
  const active=performance.now()-moved<128,detailed=magnification>1.1&&!active;
  if(!detailed&&!sheet)sheet=politics(world,base,s.owners,s.nations,false,s.time);
  if(active){
   c.fillStyle='#0d3148';c.fillRect(0,0,w,h);
   c.save();c.translate(w/2-v.cx*g,h/2-v.cy*g);c.scale(g,g);
   c.drawImage(sheet,0,0);c.restore();
  }else{
   const stamp=[world.seed,ownership,w,h,dpr,v.cx,v.cy,g,magnification].join(':');
   if(!landscape||groundTag!==stamp){
    if(!landscape||landscape.width!==canvas.width||landscape.height!==canvas.height){
     landscape=surface(canvas.width,canvas.height);
    }
    const land=landscape.getContext('2d',{alpha:false});
    land.setTransform(dpr,0,0,dpr,0,0);land.lineJoin=land.lineCap='round';
    land.fillStyle='#0d3148';land.fillRect(0,0,w,h);
    land.translate(w/2-v.cx*g,h/2-v.cy*g);land.scale(g,g);
    if(detailed){
     land.drawImage(base,0,0);
     natural(land,world,forest,frame);
     regions(land,world,s.owners,s.nations,false,s.time,frame);
    }else land.drawImage(sheet,0,0);
    groundTag=stamp;
   }
   c.drawImage(landscape,0,0,w,h);
  }
  c.save();c.translate(w/2-v.cx*g,h/2-v.cy*g);c.scale(g,g);
  activity(c,world,s.nations,s.owners,now*.001,frame,forest.water);
  /* 海图经纬线延伸至画面外，拖到大陆边缘也可继续辨认方向。 */
  for(let i=-5;i<16;i++){
   const a=(i-5)*PI/12/RAD+W/2,b=(i-5)*PI/12/RAD+H/2;
   line(c,[[a,-1300],[a,H+1300]],'#c0f4f51d',.72/g);
   line(c,[[-1300,b],[W+1300,b]],'#c0f4f51d',.72/g);
  }
  c.restore();
  const shade=c.createRadialGradient(w/2,h/2,Math.min(w,h)*.23,w/2,h/2,Math.hypot(w,h)*.51);
  shade.addColorStop(0,'#0d182000');shade.addColorStop(.63,'#0d182017');shade.addColorStop(1,'#06172480');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
 }
 function globe(){
  if(!sky)sky=atmosphere(world.seed);
  const keySize=w+','+h+','+dpr;
  if(!space||skyKey!==keySize){
   skyKey=keySize;space=galaxy(w,h,w/2,h/2,world.seed,dpr);
   // 背景星点固定在视窗，铜环和辉光单独烘焙。连续缩放只伸缩一幅小纹理。
   const side=Math.min(1536,Math.ceil(Math.min(w,h)*1.54*dpr));
   dial=instruments(side,world.seed);
  }
  if(!sphere)sphere=politics(world,base,s.owners,s.nations,true).getContext('2d').getImageData(0,0,W,H).data;
  // 交互时使用固定采样上限。尺寸分桶使滚轮只改变绘制半径，停稳后再补一张清晰图。
  const active=performance.now()-moved<150;
  const size=active?288:Math.min(1024,Math.ceil(2*r*dpr/64)*64);
  const key=size+','+v.longitude+','+v.latitude;
  if(key!==tag){
   tag=key;
   const slot=active?0:1;
   buffers[slot]=planet(sphere,v,size,sky,buffers[slot]);
   picture=buffers[slot].canvas;
  }
  c.drawImage(space,0,0,w,h);
  c.drawImage(dial,w/2-r*1.36,h/2-r*1.36,2.72*r,2.72*r);
  c.drawImage(picture,w/2-r,h/2-r,2*r,2*r);
  // 将开阔海域的反光投回球面，弧段在两极、地平线和太阳背面逐渐消退。
  c.save();
  for(const d of forest.water.currents){
   const phase=(d.phase+now*.00026)%1;
   const a=project({x:d.x+phase*14,y:d.y});if(!a)continue;
   const b=project({x:d.x+phase*14+d.span,y:d.y-.6});if(!b)continue;
   const edge=1-((a.x-w/2)**2+(a.y-h/2)**2)/(r*r);
   c.globalAlpha=Math.sin(PI*phase)*.44*clamp(edge*6,0,1);
   line(c,[[a.x,a.y],[b.x,b.y]],'#9addf0',1.14);
  }
  c.restore();
  c.drawImage(winds(v,sky,weather,now),w/2-r,h/2-r,2*r,2*r);
  dot(c,w/2,h/2,r);ink(c,'#c4fcffb0',1.3);
 }
 function highlight(id,selected){
  const p=world.cells[id];if(!p)return;
  const points=[];
  for(const [x,y] of p.poly){
   const q=project({x,y});if(!q)return;
   points.push([q.x,q.y]);
  }
  path(c,points,true);
  fill(c,selected?(s.owners[id]<0?'#fbea9770':'#ffe29333'):'#ffffff39');
  if(selected){ink(c,'#172531bc',4.3);ink(c,'#fff4c1',2.2)}
  else ink(c,'#f7ffffad',1.4);
 }
 function arrow(f){
  const a=point(f.from),b=point(f.to);
  if(!a||!b)return;
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  const small=v.level===0,k=small? .56:1,pad=small?3:8;
  if(len<2*pad+7)return;
  const color=colors[s.owners[f.from]];if(!color)return;
  const stop=clamp(f.progress,0,1)*(len-2*pad)+pad;
  c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(dy,dx));
  const end=len-pad;
  path(c,[[pad,0],[end,0]]);ink(c,'#081820ce',8*k);ink(c,color+'82',5*k);
  line(c,[[pad,0],[stop,0]],color,5*k);
  c.setLineDash([2*k,9*k]);c.lineDashOffset=-now*.024*k;
  line(c,[[pad,0],[end,0]],'#fff6cf',1.6*k);c.setLineDash([]);
  path(c,[[end+2*k,0],[end-9*k,-6*k],[end-7*k,0],[end-9*k,6*k]],true);
  ink(c,'#16242ce0',3*k);fill(c,color);
  dot(c,stop,0,3.5*k);fill(c,'#fff7dc');ink(c,'#332c29',1.1);
  c.restore();
 }
 /* 前五个模拟秒在施法所在格显出符阵。以模拟时间决定寿命，快进与联机均遵循战局。 */
 function magic(cast){
  if(!cast||!cast.magic||s.time-cast.at>=5)return;
  const p=point(cast.cell);if(!p)return;
  const color=['','#dbff86','#81eeff','#ffb08d','#82ffdc'][cast.magic];
  const type=cast.magic;
  const pulse=now*.0018,life=1-(s.time-cast.at)/5;
  const size=(v.level===0?13:31)+2*Math.sin(pulse*2);
  c.save();c.translate(p.x,p.y);
  c.globalAlpha=.38+.62*life;
  const glow=c.createRadialGradient(0,0,0,0,0,size*1.6);
  glow.addColorStop(0,color+'dc');glow.addColorStop(.56,color+'74');glow.addColorStop(1,color+'00');
  dot(c,0,0,size*1.6);fill(c,glow);
  c.rotate(pulse*.47);dot(c,0,0,size);ink(c,'#122f44aa',3.2);ink(c,color,1.8);
  const n=type===2?6:type===3?3:5;
  const form=[];
  for(let i=0;i<n;i++){
   const t=i*TAU/n;
   form.push([size*Math.cos(t),size*Math.sin(t)]);
  }
  path(c,form,true);ink(c,'#ffffe9ee',1.5);
  for(let i=0;i<2*n;i++){
   const t=i*TAU/(2*n),range=size*(1.22+.12*Math.sin(pulse+i));
   dot(c,range*Math.cos(t),range*Math.sin(t),1.6);fill(c,'#fffde4');
  }
  c.restore();
 }
 /* 拓荒路线用细虚线标记，行进点跟随模拟进度，与带箭头的战线区分。 */
 function expansion(n){
  const route=n.settlement;
  if(!route||v.level===0)return;
  const a=point(route.from),b=point(route.to);if(!a||!b)return;
  const dx=b.x-a.x,dy=b.y-a.y,dist=Math.hypot(dx,dy);
  if(dist<8)return;
  const color=colors[n.id];
  // 路程整秒结算，余下的画面时间只用于在两个真实位置之间补帧。
  const fraction=clamp(now*.001-s.time,0,1);
  const t=clamp(route.progress+fraction/Math.max(1,route.total||1),0,1);
  c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(dy,dx));
  if(hud==='hidden'){
   if(magnification>1.42){
    c.translate(t*dist,0);
    for(let k=0;k<3;k++){
     dot(c,-6*k,Math.sin(now*.004+k),2.2);fill(c,color);ink(c,'#342416',1.15);
    }
   }
   c.restore();return;
  }
  const curve=[[0,0],[dist,0]];
  line(c,curve,'#081722bd',4.6);
  c.setLineDash([4,6]);c.lineDashOffset=-now*.013;
  line(c,curve,'#ffe397',2.2);c.setLineDash([]);
  for(let k=2;k>=0;k--){
   const pos=t*dist-8*k;if(pos<0)continue;
   dot(c,pos,0,k===0?5:3);
   fill(c,k===0?'#fff6b0':color);ink(c,'#192421',1.5);
  }
  dot(c,dist,0,7+.9*Math.sin(now*.004));ink(c,'#1a2e2aa1',4);ink(c,'#ffe395',2);
  c.restore();
 }
 function settlement(id,cap,selected){
  const owner=s.owners[id];
  if(owner<0)return;
  const q=point(id);if(!q||q.x<-60||q.x>w+60||q.y<-44||q.y>h+44)return;
  const {x,y}=q,color=colors[owner],small=v.level===0;
  if(!cap&&!selected&&(small||magnification<.78))return;
  const radius=cap?(small?8:magnification>1.9?9:12):selected?6:4;
  if(selected){
   dot(c,x,y,radius+5+1.7*Math.sin(now*.0038));ink(c,'#f7edbb',1.5);
  }
  dot(c,x,y,radius);fill(c,'#14222e');ink(c,cap?'#feeab2':color,cap?1.55:1.1);
  if(!cap){dot(c,x,y,radius*.45);fill(c,color);return}
  // 同一聚落从帐篷、定居屋舍发展到首都，图标随阶段切换。
  const stage=built(s.nations[owner],id,s.time);
  if(stage<2){
   c.save();c.translate(x,y);c.scale(radius*.077,radius*.077);
   if(stage===0){
    path(c,[[-9,6],[0,-8],[9,6],[3,6],[0,-1],[-3,6]],true);fill(c,color);
   }else{
    path(c,[[-9,-1],[0,-8],[9,-1],[7,-1],[7,7],[2,7],[2,1],[-2,1],[-2,7],[-7,7],[-7,-1]],true);fill(c,color);
   }
   c.restore();
  }else{
   const star=[];
   for(let i=0;i<10;i++){
    const t=i*PI/5-PI/2,l=radius*(i%2? .37:.78);
    star.push([x+l*Math.cos(t),y+l*Math.sin(t)]);
   }
   path(c,star,true);fill(c,color);
  }
 }
 function label(id,cap,priority){
  const p=world.cells[id],q=point(id);if(!q)return;
  const small=v.level===0,compact=hud==='rail'||magnification<.8;
  if(q.x<0||q.x>w||q.y<0||q.y>h)return;
  const owner=s.owners[id],n=s.nations[owner],color=colors[owner]||'#b1c4b7';
  const size=cap?(small?clamp(Math.round(r/21),12,17):15):priority?14:12;
  const stage=n?.stage??2;
  const title=cap?n.name+(stage===0?'部落':stage===1?'聚落':'')+(small||compact?'':' · '+p.name):p.name;
  c.font=(cap||priority?'700 ':'600 ')+size+'px "Microsoft YaHei",sans-serif';
  c.textAlign='center';c.textBaseline='middle';
  const hw=c.measureText(title).width/2+(cap?9:4),hh=size*.5+(cap?5:3);
  const x=cap||priority?clamp(q.x,hw+4,w-hw-4):q.x;
  if(x<hw||x>w-hw)return;
  // 不让标签压住湖心或开拓队的终点，悬停与点击仍然映射到相同的地格。
  const busy=p.lake||s.nations.some(n=>n.settlement?.to===id);
  const extra=small?0:clamp((magnification-1)*16,0,42);
  const offsets=cap?(small?[22,-22]:[30+extra,-30-extra,30,-30]):owner<0?(small?[19,-19]:busy?[21,-21,0]:[0,14,-14]):[17,-17];
  /* 小屏世界地图底部有可点的坐标牌。下方容不下铭牌时优先向上排，
     保留原有候选位置，避免邻国占位后整块铭牌消失。 */
  if(small&&w<=735&&q.y+offsets[0]+hh>h-37)offsets.reverse();
  const y=offsets.map(k=>q.y+k).find(y=>y>hh&&y<h-hh&&!marks.some(m=>Math.abs(m.x-x)<m.w+hw+3&&Math.abs(m.y-y)<m.h+hh+3));
  if(y===undefined)return;
  marks.push({x,y,w:hw,h:hh,id});
  if(!compact&&(cap||priority)){
   path(c,[[x-hw+4,y-hh],[x+hw-4,y-hh],[x+hw,y-hh+4],[x+hw,y+hh-4],[x+hw-4,y+hh],[x-hw+4,y+hh],[x-hw,y+hh-4],[x-hw,y-hh+4]],true);
   const metal=c.createLinearGradient(x,y-hh,x,y+hh);
   metal.addColorStop(0,'#866c4d');metal.addColorStop(.15,'#433627');metal.addColorStop(.52,'#221e1a');metal.addColorStop(.88,'#191916');metal.addColorStop(1,'#75553c');
   c.save();c.shadowColor='#000b';c.shadowBlur=4;c.shadowOffsetY=2;
   fill(c,metal);c.restore();ink(c,priority?'#ffe298':cap?'#debb7e':color,1.2);
   if(cap)for(const dx of [hw-4,4-hw]){dot(c,x+dx,y,1.25);fill(c,'#eacd93')}
  }else{
   c.lineWidth=3.6;c.strokeStyle=owner<0?'#182b2bbe':'#0d2630e6';c.strokeText(title,x,y+.5);
  }
  c.fillStyle=cap?color:priority?'#fff0bd':owner<0?'#e5e7d8':'#fffce9';c.fillText(title,x,y+.5);
 }
 function draw(map,state,view,ms){
  world=map;s=state;v=view;now=ms||0;
  w=canvas.clientWidth;h=canvas.clientHeight;
  if(!w||!h)return;
  dpr=Math.min(2,window.devicePixelRatio||1);
  hud=canvas.closest?.('[data-hud]')?.dataset.hud;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  c.setTransform(dpr,0,0,dpr,0,0);c.lineJoin=c.lineCap='round';
  const key=s.owners.join(',')+'|'+s.nations.map(n=>(n.stage??2)+'/'+n.capital+'/'+(v.level===0?4:growth(n,s.time))).join(',');
  if(cacheSeed!==map.seed){
   cacheSeed=map.seed;ownership='';space=sky=null;weather.key='';
   base=paintLand(world,forest);
  }
  if(ownership!==key){
   ownership=key;sheet=sphere=picture=null;tag='';
  }
  const focus=world.cells[v.selected]||world.cells[world.capitals[v.me]]||world.cells[0];
  if(!Number.isFinite(v.cx)){v.cx=focus.x;v.cy=focus.y}
  if(!Number.isFinite(v.longitude)){v.longitude=0;v.latitude=0}
  scaleView();
  if(v.level===0)globe();else ocean();
  marks=[];
  if(v.level===1&&s.scars)globalThis.MuBattlefield?.smoke(c,s,point,now/1000);
  if(hud==='hidden'){
   for(const n of s.nations)if(n.land){expansion(n);magic(n.cast)}
   return;
  }
  if(v.hover>=0&&v.hover!==v.selected)highlight(v.hover,false);
  if(v.selected>=0)highlight(v.selected,true);
  for(const n of s.nations)if(n.land)magic(n.cast);
  for(const n of s.nations)expansion(n);
  for(const f of s.fronts)arrow(f);
  const caps=new Set(s.nations.map((n,i)=>n.capital??world.capitals[i]).filter((id,i)=>s.owners[id]===i));
  for(const p of world.cells)settlement(p.id,caps.has(p.id),p.id===v.selected);
  for(const id of caps)label(id,true,id===v.selected);
  for(const id of [v.selected,v.hover])if(world.cells[id]&&!caps.has(id))label(id,false,true);
  if(v.level!==0&&magnification>=.87)for(const p of world.cells){
   if(hud==='rail'&&magnification<1.35&&s.owners[p.id]<0&&p.id%4)continue;
   if(!caps.has(p.id)&&p.id!==v.selected&&p.id!==v.hover)label(p.id,false,false);
  }
 }
 return {draw,hit,drag,center,point,anchor};
}
globalThis.MuAtlas={generate,create,biomes,colors,coords};
})();
