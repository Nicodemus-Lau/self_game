/* 从河谷的定居点长出街巷和城防。建筑脚点、道路、职业行程采用相同的
   地图坐标，整份规划仅在本地绘制，不写入联机模拟或存档。 */
(()=>{
'use strict';
const TAU=2*Math.PI;
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const blend=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const coords=p=>[p.x,p.y];
function source(seed){
 let z=seed>>>0;
 return (a=0,b=1)=>{z=(Math.imul(z,1664525)+1013904223)>>>0;return a+(b-a)*z/4294967296};
}
/* 图上的边同时供铺路和行走使用。按弧长记录每个路口的里程，
   让运输队经过弯道时保持速度，短途不会因为路口多变得特别慢。 */
function measure(points){
 let total=0;
 const stops=[0];
 for(let j=1;j<points.length;j++){total+=dist(points[j-1],points[j]);stops.push(total)}
 return {points,stops,total};
}
function at(route,fraction,lane=0){
 const d=clamp(fraction,0,1)*route.total;
 let i=1;
 while(i<route.stops.length-1&&route.stops[i]<d)i++;
 const a=route.points[i-1],b=route.points[i],length=route.stops[i]-route.stops[i-1]||1;
 const p=blend(a,b,(d-route.stops[i-1])/length);
 p.x-=(b.y-a.y)*lane/length;p.y+=(b.x-a.x)*lane/length;
 p.dir=b.x>=a.x?1:-1;
 return p;
}
function network(){
 const nodes={},roads=[],links=new Map();
 function node(key,p){nodes[key]=p;links.set(key,[]);return p}
 function join(width,...keys){
  for(let j=1;j<keys.length;j++){
   const a=keys[j-1],b=keys[j],road={a,b,width,...measure([nodes[a],nodes[b]])};
   roads.push(road);links.get(a).push([b,road.total]);links.get(b).push([a,road.total]);
  }
 }
 /* 在已经落地的道路上取最短路，不在两个职业目的地之间直接画线。 */
 function route(...keys){
  const points=[nodes[keys[0]]];
  for(let i=1;i<keys.length;i++){
   const start=keys[i-1],end=keys[i],open=new Set([start]),cost={[start]:0},prev={};
   while(open.size){
    let k;
    for(const id of open)if(k===undefined||cost[id]<cost[k])k=id;
    if(k===end)break;
    open.delete(k);
    for(const [id,length] of links.get(k)){
     const next=cost[k]+length;
     if(next>=(cost[id]??Infinity))continue;
     cost[id]=next;prev[id]=k;open.add(id);
    }
   }
   const part=[];
   for(let p=end;p!==start;p=prev[p]){
    if(!prev[p])throw Error('街道未连接 '+start+' / '+end);
    part.push(nodes[p]);
   }
   points.push(...part.reverse());
  }
  return measure(points);
 }
 return {node,join,route,nodes,roads};
}
function plan(seed,cell,stage,capital,age,wet){
 const city=stage===2,fort=city&&capital;
 const rnd=source(seed^0x674a3841),{node,join,route,nodes,roads}=network();
 const fields=[],beds=[],sites=[],trees=[],gates=[],signals=[];
 /* 开口向河谷的陆地一侧避让。每个地块的街区有少量错动，
    农庄升级后沿用井口、南北轴和粮道的位置。 */
 const slant=rnd(-.085,.085),skew=rnd(-.051,.051),bend=rnd(-11,11);
 const shift=rnd(-12,12),p=(x,y)=>({
  x:x+(y-410)*slant+bend*Math.sin((y-259)*.017)+shift,
  y:y+(x-600)*skew+5*Math.sin((x-370)*.019+slant*15)
 });
 const pt=(key,x,y)=>node(key,p(x,y));
 const wall=[[300,418],[326,310],[423,245],[513,217],[686,217],[790,249],[869,312],[900,418],[866,504],[780,560],[695,594],[505,594],[410,555],[332,506]].map(([x,y])=>p(x,y));
 // 南门中心必须落在已投影的墙边上，才能在斜向的城墙上留出准确门洞。
 const south=node('south',blend(wall[10],wall[11],.5));
 node('west',wall[0]);node('east',wall[7]);
 const place=(a,i,q,w,flip=false,role='')=>{
  const item={a,i,...q,w,flip,role};sites.push(item);
  if(a===0&&i===10)signals.push([q.x+w*(flip?-.27:.27),q.y-w*.91]);
  return item;
 };
 const build=(a,i,x,y,w,flip=false,role)=>place(a,i,p(x,y),w,flip,role);
 const garden=(i,x,y,w)=>trees.push({a:1,i,...p(x,y),w,flip:rnd()<.5});
 /* 以老井为中心保留不开车的水池。货车经南侧主路横穿集市，
    议事厅、两排商铺以及住宅巷都接入回环的道路。 */
 pt('well',600,397);pt('hall',600,329);
 pt('nw',542,366);pt('ne',658,366);pt('sw',540,437);pt('se',660,437);
 pt('market',600,440);pt('tree',600,364);
 pt('weigh',600,504);pt('court',601,556);
 pt('stores',502,503);pt('guild',695,502);
 pt('left',442,429);pt('right',764,425);
 pt('laneW',439,356);pt('laneE',762,357);
 pt('yardW',371,423);pt('yardE',827,421);
 pt('lowerW',359,502);pt('lowerE',841,493);
 if(city){pt('northW',458,304);pt('northE',736,303)}
 pt('forkW',507,362);pt('forkE',691,361);
 pt('bendW',505,432);pt('bendE',694,433);
 join(23,'west','yardW','left','bendW','sw','market','se','bendE','right','yardE','east');
 join(27,'south','court','weigh','market');
 join(17,'sw','nw','tree','ne','se');join(18,'tree','hall');
 join(13,'laneW','forkW','nw');join(13,'ne','forkE','laneE');
 join(13,'guild','weigh','stores');
 join(12,'bendW','stores');join(12,'bendE','guild');
 /* 下街从东西货道的岔路直达南侧，给拐角的店屋留出进深。 */
 join(12,'laneW','left');join(12,'laneE','right');
 join(12,'yardW','lowerW','stores');join(12,'yardE','lowerE','guild');
 if(city){join(10,'northW','laneW');join(10,'northE','laneE')}
 if(city){
  pt('innerW',443,551);pt('innerE',761,551);
  join(10,'lowerW','innerW','court','innerE','lowerE');
  pt('watchW',364,363);pt('watchE',837,362);
  join(11,'laneW','watchW','yardW');join(11,'laneE','watchE','yardE');
 }
 /* 由城门向外测量可用陆地。丰水区优先让农田伸向岸边，山坡和晶脉
    留作矿场。道路到达水边即止，不把旱地建筑画进水里。 */
 const dry=(x,y,w,h)=>{
  for(let j=0;j<=4;j++)for(let k=0;k<=3;k++)if(wet(x+w*(j/4-.5),y+h*(k/3-.5)))return false;
  return true;
 };
 function reach(key,dx,dy,max,pad){
  const q=nodes[key];let d=0;
  for(let u=4;u<=max;u+=4){
   if(!dry(q.x+dx*u,q.y+dy*u,pad,pad))break;
   d=u;
  }
  return d;
 }
 const westRange=reach('west',-1,0,170,30),eastRange=reach('east',1,0,170,30);
 const leftMine=westRange>eastRange+16||Math.abs(westRange-eastRange)<=16&&seed%2;
 const sign=leftMine?-1:1,oreGate=leftMine?'west':'east',farmGate=leftMine?'east':'west';
 const mine=nodes[oreGate],outlet=nodes[farmGate],step=leftMine?westRange:eastRange;
 const service=node('ore',{x:mine.x+sign*Math.max(20,step*.74),y:mine.y});
 join(13,oreGate,'ore');
 const sideRoad=leftMine?eastRange:westRange;
 const shed=node('shed',{x:outlet.x-sign*Math.max(19,sideRoad*.53),y:outlet.y});
 join(13,farmGate,'shed');
 const leg=reach('south',0,1,172,22);
 const crossroads=node('mill',{x:south.x,y:south.y+Math.max(24,Math.min(65,leg*.68))});
 join(17,'south','mill');
 if(leg>86){node('track',{x:crossroads.x,y:south.y+leg});join(12,'mill','track')}
 /* 郊田紧邻城外分岔的驮道。田块只选完整可耕的矩形，退让林地和河岸。 */
 let fieldKey='mill',most=0;
 for(const side of [-1,1]){
  const q=crossroads;
  let n=0;
  for(let i=0;i<3+Math.min(3,cell.wealth);i++){
   const x=q.x+side*(54+40*i),y=q.y+29-i*4;
   if(!dry(x,y,45,63)||i>3&&i>=cell.wealth+2)break;
   const h=39+((seed+i*37)%15);fields.push({x,y:y+(h-53)*.5,w:37,h,green:(i+seed+(side>0?1:0))%3===0});n++;
  }
  if(n){
   const key=side===1?'fieldR':'fieldL';
   node(key,{x:q.x+side*(26+37*n),y:q.y-6-(n-1)*4});join(9,'mill',key);
   if(n>most){fieldKey=key;most=n}
  }
 }
 if(!fields.length||sideRoad>=100){
  for(let i=0;i<3;i++){
   const x=shed.x-sign*16,y=shed.y+34+i*29;
   if(!dry(x,y,61,32)||Math.abs(x-600)<331)break;
   fields.push({x,y,w:54,h:24,green:i%2===0});
   if(!most)fieldKey='shed';
  }
 }
 /* 低岸放不下大片谷田时沿两座侧门寻找梯田，顺着可用干地缩短田垄。
    城墙外缘和路肩之间必须留出推车通道，不能把田垄放在城门正中。 */
 if(!fields.length){
  for(const [key,dir] of [['shed',-sign],['ore',sign]]){
   const road=nodes[key];
   for(const dx of [0,-18,18]){
    for(const dy of [32,48]){
     const x=road.x+dir*dx,y=road.y+dy;
     if((x-600)*dir<318||!dry(x,y,35,28)||!dry(x,road.y+dy*.5,14,dy-4))continue;
     fieldKey=key;
     fields.push({x,y,w:31,h:23,green:true});
     for(const j of [1,2]){
      if(!dry(x,y+26*j,35,27))break;
      fields.push({x,y:y+26*j,w:31,h:23,green:j%2===0});
     }
     break;
    }
    if(fields.length)break;
   }
   if(fields.length)break;
  }
 }
 /* 码头只沿一条出城的陆路延伸至真实的岸边，记录岸上和水中的两端。
    各方向按可用通道排序，船旁需留足水面，窄溪不放船。 */
 let pier=null;
 if(wet.water){
  for(const [key,dx,dy,limit] of [[nodes.track?'track':'mill',0,1,157],['shed',-sign,0,148],['ore',sign,0,118]]){
   const start=nodes[key];
   for(let d=6;d<limit;d+=2){
    const x=start.x+d*dx,y=start.y+d*dy;
    if(x<56||x>1144||y>795)break;
    if(!wet.water(x,y))continue;
    if(!wet.water(x+dx*21,y+dy*21))break;
    const along=dy?1:-dx;
    const ship={x:x+dx*16+dy*36,y:y+dy*20+along*(dy?0:21)};
    const boat=[-16,0,16].every(k=>wet.water(ship.x+k,ship.y)&&wet.water(ship.x+k,ship.y-6));
    pier={start,x,y,d,dx,dy,ship:boat?ship:null};
    break;
   }
   if(pier)break;
  }
 }
 const granary=leftMine?'guild':'stores',forge=leftMine?'watchW':'watchE';
 /* 街道两旁预留进深。住宅的立面朝巷口，摊铺沿井台两侧布置，
    粮仓和加工场分占不同街坊，工匠运矿不必经过集市。 */
 if(city){
  if(fort){
   const post=(key,width,kind,size,flip)=>{
    const q=nodes[key];gates.push({...q,width});
    place(kind===11?0:2,kind,{x:q.x,y:q.y+(kind===11?9:24)},size,flip,'gate');
   };
   post('south',73,11,103,false);post('east',56,9,65,true);post('west',56,9,65,false);
   for(const i of [1,2,3,4,5,6,8,9,10,11,12,13]){
    const q=wall[i];place(2,8,{x:q.x,y:q.y+6},i%3===0?34:29,i>6,'tower');
   }
  }
  build(0,9,600,315,fort?129:97,false,'hall');
  build(2,6,600,415,46);
  for(const side of [-1,1]){
   const ax=600+side*86;
   build(2,side<0?4:5,ax,408,44,side>0,'market');
   build(2,side<0?5:4,600+side*44,486,42,side>0,'market');
   build(2,2,600+side*74,345,40,side<0);
   const industrial=side===sign;
   if(industrial){
    build(0,10,600+side*217,351,74,side<0,'forge');
    build(2,3,600+side*195,401,51,side<0);
   }else{
    build(2,10,600+side*211,349,69,side<0);
    build(2,1,600+side*191,404,55,true);
   }
   if(side===-sign)build(0,5,600+side*121,488,56,false,'granary');
   else build(2,3,600+side*125,485,66,side<0);
   if(fort||age>1)build(2,0,600+side*191,486,57,side<0);
   /* 连排住宅沿巷道留出门前空地。北侧的住宅随产业增长逐渐填充，
      保留一部分内院和树荫，避免房屋排成等间距的方阵。 */
   const rows=[[111,289,71],[193,295,73],[116,346,54],[187,349,55],[129,412,49],[65,541,73],[145,527,58]];
   for(let j=0;j<rows.length;j++){
    const [d,y,w]=rows[j];
    if(j===3||j===1&&industrial||j===2&&side===-1&&age<2||j===6&&!fort)continue;
    if(!fort&&j%3===0&&age===1||j===5&&rnd()<.26){garden(0,600+side*d,y,45);continue}
    const k=(seed+j+(side<0?1:0))%4;
    build(k===0?0:2,k===0?8:k===1?1:k===2?0:3,600+side*d,y,w*rnd(.89,1.01),rnd()<.5,'home');
   }
   if(fort){
    garden(0,600+side*178,527,43);
    build(0,8,600+side*36,271,58,side>0);
    if(age>1&&industrial)build(2,2,600+side*165,295,35,side>0);
   }
   if(age===3)build(0,3,600+side*210,300,37);
   garden(0,600+side*239,470,35);
   garden(side===1?2:0,600+side*159,343,40);
   garden(4,600+side*119,565,32);
   garden(0,600+side*48,337,33);
   garden(0,600+side*111,266,42);
  }
 }else{
  build(0,4,600,313,142,false,'hall');
  build(2,7,600,412,43);
  build(2,4,565,413,42,false,'market');
  build(0,5,600-sign*133,487,73,false,'granary');
  build(0,6,600+sign*192,351,87,true,'forge');
  build(0,4,600-sign*171,343,97,true);
  build(2,1,600+sign*106,403,67,true);
  build(0,2,600+sign*226,402,55);
  if(capital){
   build(0,4,600+sign*133,488,91);
   build(0,1,600-sign*218,399,56);
   build(2,10,600-sign*67,544,67,true);
  }
  for(const side of [-1,1]){
   beds.push({...p(600+side*195,471),w:47,h:24,angle:side*.044},
    {...p(600+side*105,564),w:86,h:30,angle:-side*.08});
   garden(0,600+side*153,586,66);
   garden(0,600+side*86,549,48);
   garden(4,600+side*126,588,32);
   garden(0,600+side*245,536,57);
   garden(0,600+side*103,340,68);
   garden(4,600+side*216,475,39);
  }
 }
 /* 磨坊与矿脉均沿外路选址，最靠近田地的平整地块优先。
    湿地过窄时用小型转运站，避免把大型建筑压入河床。 */
 function external(a,i,q,w,s,role){
  for(const [ox,oy] of [[0,-15],[s*12,-21],[-s*16,-21],[0,29]]){
   const x=q.x+ox,y=q.y+oy;
   if(!dry(x,y-7,w*.86,20)||Math.abs(x-600)<317)continue;
   place(a,i,{x,y},w,s<0,role);return true;
  }
  return false;
 }
 const oreCount=Math.max(1,cell.crystal);
 external(1,6,service,Math.min(84,40+oreCount*12),sign,'ore');
 if(!external(0,7,shed,city?80:62,-sign,'mill'))external(2,10,shed,43,-sign,'shed');
 for(let j=0;j<2;j++){
  garden(0,600+sign*(180+50*j),525-j*37,32+j*9);
  garden(4,600-sign*(181+31*j),524-j*28,29);
 }
 /* 各职业只在有路的地点间往返。巡逻绕过广场，接敌时沿东西门道推进。 */
 const jobs=[
  ['农人','往返麦田与粮仓',granary,fieldKey],
  ['晶矿工','运送矿石到工坊',city?forge:(leftMine?'laneW':'laneE'),'ore'],
  ['信使','在议事厅与城门间送信','hall','south'],
  ['工匠','运送器具到集市',city?forge:(leftMine?'laneW':'laneE'),leftMine?'sw':'se'],
  ['学徒','取水与抄写工艺记录','tree','lowerW'],
  ['医师','沿街巡诊','laneE','guild','stores','laneW']
 ];
 if(!city){
  jobs[1][0]='石匠';jobs[1][1]='采集石料，打制工具';
  jobs[2][0]='背篓人';jobs[2][1]='从村口递送货物';
  jobs[4][0]='采集者';jobs[4][1]='在井边取水';
  jobs[5][0]='草药师';jobs[5][1]='为居民送药';
 }
 const workers=jobs.map(([job,task,...keys])=>({job,task,...route(...keys)}));
 const patrol=route('yardW','laneW','nw','ne','laneE','yardE','right','lowerE','guild','stores','lowerW','left','yardW');
 const battle=route('west','east');
 return {nodes,roads,sites,trees,fields,beds,signals,pier,workers,patrol,battle,city,fort,wall:wall.map(coords),gates,seed,fieldKey};
}
function person(layout,index,time,cycle){
 const worker=layout.workers[index%6],phase=(time%cycle)/cycle,carry=phase>=.5;
 const f=clamp((carry?1-phase:phase)*2.3-.06,0,1);
 const point=at(worker,f,(Math.floor(index/6)%3-1)*3.5);
 return {...point,job:worker.job,task:worker.task,motion:Math.min(1,f*20,(1-f)*20),
  phase:worker.total*f*TAU/24,dir:point.dir*(carry?-1:1),carry};
}
/* 先画街区地坪和耕地，再铺道路。市集的环形铺石和门外的泥土路
   分别使用不同材料，即使没有界面也能从路宽辨别出入口和主街。 */
/* 农家院落把菜床沿着既有路口摆放，留一侧供人工搬运。
   低矮栅栏、篱笆投影和门前踩出的碎土都烘入地表。 */
function orchard(c,kit,q,r){
 const {path,oval}=kit;
 c.save();c.translate(q.x,q.y);c.rotate(q.angle);
 c.fillStyle='#62462693';c.fillRect(-q.w/2-2,-q.h/2-1,q.w+5,q.h+4);
 for(let j=0;j<q.h;j+=5){
  path([[-q.w/2,j-q.h/2],[q.w/2,j-q.h/2]],'#4932198a',3);
  for(let i=-q.w/2;i<q.w/2;i+=4){
   const y=j-q.h/2+r(-.8,.8);
   oval(i,y,2.7,2.1,'#36532c');
   oval(i-.6,y-1,2.1,1.2,r()<.52?'#93a448':'#b8b44e');
   if(r()<.28)oval(i-1,y-.7,1.4,1,'#dc8536');
  }
 }
 const y=q.h/2+2;
 path([[-q.w/2,y],[q.w/2,y]],'#43331b',3);
 path([[-q.w/2,y-2],[q.w/2,y-2]],'#c19d65',1);
 for(let i=-q.w/2;i<=q.w/2;i+=q.w/4){
  path([[i,y+3],[i,y-6]],'#684527',2.6);
  path([[i-.7,y-1],[i-.7,y-6]],'#d4ba88',1.1);
 }
 c.restore();
}
function paint(c,kit,layout,soil,stone){
 const {roads,sites,fields,nodes,city,wall,fort,seed}=layout;
 const r=source(seed^37981),{oval,path,poly}=kit;
 c.save();c.lineJoin=c.lineCap='round';
 if(fort){
  c.globalAlpha=.74;poly(wall,soil);c.globalAlpha=.19;poly(wall,stone);
  c.globalAlpha=1;poly(wall,'#b48c5575');
 }
 const dock=layout.pier;
 if(dock){
  c.save();c.translate(dock.start.x,dock.start.y);c.rotate(Math.atan2(dock.dy,dock.dx));
  const end=dock.d+23,planks=Math.max(0,dock.d-22);
  if(planks)path([[0,0],[planks+1,0]],soil,14);
  c.fillStyle='#18211b77';c.fillRect(planks,0,end-planks,14);
  for(let k=planks;k<end;k+=4){
   const h=k>end-11?13:9;
   c.fillStyle='#4e3826';c.fillRect(k,-h,4,h*2);
   c.fillStyle=r()<.5?'#a08057':'#907050';c.fillRect(k,-h,3.5,h*2-.5);
   c.fillStyle='#dfc496';c.fillRect(k,-h,.6,2*h);
   if((k-planks)%16===0)for(const y of [-h,h]){
    oval(k,y,2.8,2.7,'#463326');oval(k-.5,y-.5,2,1.7,'#d7be9a');
   }
  }
  c.restore();
 }
 for(const {x,y,w,h,green} of fields){
  c.save();c.translate(x-w*.5,y-h*.5);
  c.fillStyle='#603e23';c.fillRect(-1,-1,w+2,h+2);
  for(let x=1;x<w;x+=4){
   path([[x,0],[x,h]],'#25180572',2);
   for(let y=1;y<h;y+=1.45){
    const a=x+r(-1.45,1.45),b=y-r(3.5,7);
    path([[a,y],[a-1,b]],green?'#708332':'#ac7525',1.5);
    path([[a,b+3],[a-1.2,b]],green?(r()<.5?'#afba4f':'#d2cb69'):(r()<.5?'#f3d368':'#dcab3f'),1.2);
   }
  }
  path([[0,h-4],[w,h-4]],'#4f3822',2.6);path([[0,h-5],[w,h-5]],'#be9259',.86);
  for(const dx of [0,w*.5,w])path([[dx,h],[dx,h-9]],'#735131',2.4);
  c.restore();
 }
 for(const bed of layout.beds)orchard(c,kit,bed,r);
 c.globalAlpha=.20;
 for(const {x,y,w,a} of sites)if(a!==1){
  for(let j=0;j<36;j++)oval(x+r(-w*.47,w*.47),y+r(-w*.16,w*.1),r(5,w*.26),r(4,w*.12),soil);
 }
 const center=nodes.well;
 c.globalAlpha=.9;oval(center.x,center.y+3,city?83:71,city?52:43,soil);
 if(city){
  oval(center.x,center.y+3,77,51,'#978777');
  c.save();c.translate(center.x,center.y+3);c.scale(1,.66);
  for(let j=0;j<14;j++){
   const rad=j*5.4,num=6*(j+1),step=TAU/num;
   for(let i=0;i<num;i++){
    const t=(i+(j%2)*.5)*step;
    c.beginPath();c.arc(0,0,rad+2.8,t,t+step*.948);
    c.strokeStyle=(j===12||j===5)?'#d4c291':r()<.45?'#b9aa96':'#c6b69e';c.lineWidth=4.7;c.stroke();
   }
  }
  c.restore();
 }
 for(const [extra,alpha] of [[10,.22],[5,.52],[0,1]]){
  c.globalAlpha=city?alpha:alpha*.72;
  for(const road of roads)path(road.points.map(coords),soil,road.width*(city?1:.69)+extra);
 }
 c.globalAlpha=1;
 for(const {points:[a,b],width,total} of roads){
  const inside=city&&Math.abs((a.x+b.x)*.5-600)<303&&(a.y+b.y)*.5<594;
  const w=inside?width:width*(city? .8:.62);
  c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x));
  if(inside){
   c.fillStyle='#75695bd9';c.fillRect(0,-w*.5,total,w);
   for(let j=0;j<w-1;j+=3.5)for(let x=r(-4,0);x<total;x+=6.5){
    const h=Math.min(3,w-j);
    c.fillStyle=r()<.52?'#b0a089':'#998e7c';c.fillRect(x,j-w*.5,6.1,h);
    c.fillStyle='#fff3cf43';c.fillRect(x,j-w*.5,6.1,.6);
   }
   if(w>15)for(const k of [-1,1]){
    c.fillStyle='#d6bd92';c.fillRect(0,k*(w*.5-.8),total,1.5);
   }
  }else for(const k of [-1,1])path([[0,k*w*.27],[total,k*w*.27]],'#58351f4f',1.6);
  for(let j=0;j<total*.76;j++)oval(r(0,total),(r()<.5?-1:1)*r(w*.47,w*.7),r(.4,1.6),.65,r()<.5?'#53351863':'#fce4ab66');
  c.restore();
 }
 c.restore();
}
globalThis.MuTown={plan,at,person,paint};
})();
