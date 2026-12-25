/* 视野内的聚落建造与生活。所有变化以本局种子、解锁时点和游戏时钟重算。
   无人观察的地区不会分配动画对象，返回同一地格时取回同一条行程上的新位置。 */
(()=>{
'use strict';
const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
function noise(seed,salt){
 let z=(seed^Math.imul(salt,0x9e3779b1))>>>0;
 z=Math.imul(z^(z>>>16),0x85ebca6b);
 return ((z^(z>>>13))>>>0)/4294967296;
}
/* 时代决定可用的公共空间；具体器物还受技艺、地格与传播速度限制。
   时间戳 0 指旧档已知技术，迁移存档时直接保留既有建设。 */
function progress(n,seed,time,home){
 const since=(i)=>n?.stage>=i?(n.stageAt?.[i]>0?time-n.stageAt[i]:1e6):-1e6;
 const elapsed=(i,tech=false)=>{
  if(!(tech?n?.tech:n?.skills)?.includes(i))return -1e6;
  const at=(tech?n.techAt:n.skillAt)?.[i];
  return at>0?time-at:1e6;
 };
 const grade=(i,tech=false,delay=0,length=12)=>clamp((elapsed(i,tech)-delay)/length);
 const speed=home?0:3+noise(seed,3)*9;
 const farm=clamp((since(1)-2-speed)/32),stone=grade(8),loomAge=Math.max(elapsed(6),elapsed(12,true));
 /* 石作只加快学会后的余量，避免中途点出它时工地瞬间完工。 */
 const started=Math.max(0,since(2)-3-speed);
 const city=clamp(started/58+Math.max(0,Math.min(started,elapsed(8)))*(1/38-1/58));
 const cloth=clamp((loomAge-speed)/42);
 const loom=loomAge>7+speed&&noise(seed,55)<(home?.89:.49)+Number(elapsed(12,true)>0)*.48;
 const stage=n?.stage===undefined?-1:city>.09?2:farm>.09?1:0;
 const cart=grade(4)>.26,ship=grade(7)>.22;
 const tech=Array.from({length:13},(_,i)=>grade(i,true,speed,13));
 const skill=Array.from({length:9},(_,i)=>grade(i,false,0,10));
 return {seed,stage,farm,city,cloth,loom,cart,ship,tech,skill,stone,home};
}
function wardrobe(model,index){
 const q=noise(model.seed,index+204);
 if(model.cloth>q)return model.city>q?2:1;
 return .24*model.city+.22*model.farm>q?1:0;
}
function oval(c,x,y,w,h,color){
 c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=color;c.fill();
}
function line(c,x,y,u,v,color,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function poly(c,points,color){
 c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=color;c.fill();
}
function wheel(c,x,y,r,t){
 c.save();c.translate(x,y);c.scale(.93,1);c.rotate(t);
 for(let i=0;i<4;i++){line(c,-r,0,r,0,'#53341b',1.4);c.rotate(Math.PI/4)}
 c.beginPath();c.arc(0,0,r,0,tau);c.lineWidth=2;c.strokeStyle='#352315';c.stroke();
 c.lineWidth=.75;c.strokeStyle='#e2ae68';c.stroke();oval(c,0,0,1.8,1.8,'#dfbc81');c.restore();
}
/* 车把与车辕连接。牲畜四足错开半步，车轮旋转距离取自实际行程。 */
function ox(c,stride,coat){
 c.save();const gait=Math.sin(stride);
 oval(c,1,0,15,3,'#1c190f4a');
 for(const side of [-1,1])for(const front of [-1,1]){
  const x=front*7+side*2,k=side*front*gait;
  line(c,x,-9,x+2*k,-4,side>0?coat:'#402715',2.75);
  line(c,x+2*k,-4,x+3*k,Math.min(0,-Math.cos(stride)*side*front*2),'#3b2417',2);
 }
 c.translate(0,-11+Math.abs(gait)*.7);
 line(c,-9,-1,-13,7+gait,'#684121',1.4);
 oval(c,0,1,11,5.9,'#3b271b');oval(c,0,0,10,5.2,coat);
 oval(c,-2,-2,5,2,'#ecd9ab');oval(c,7,-1,4.5,5,coat);
 oval(c,12,-1,4.4,3.8,coat);oval(c,15,1,3,2.3,'#dac8ae');
 line(c,10,-3,8,-7,'#ffedc7',1.5);line(c,14,-3,16,-7,'#ffedc7',1.5);
 oval(c,13,-2,.85,.86,'#251a13');c.restore();
}
function wagon(c,phase,dir,ore){
 c.save();c.scale(dir,1);
 c.translate(10,0);ox(c,phase*.24,ore?'#97562e':'#c88f56');
 line(c,-24,-8,8,-12,'#472e1a',2.6);line(c,-24,-9,8,-13,'#c1924f');
 line(c,4,-14,8,-4,'#452519',2.1);
 c.translate(-29,0);oval(c,0,0,16,3,'#140e0855');
 rect(c,-13,-15,26,9,'#4f2b12');
 for(let j=0;j<4;j++){
  if(ore)poly(c,[[-12+6*j,-12],[-9+6*j,-20-j%2*3],[-4+6*j,-13]],j%2?'#62d6d5':'#309fa9');
  else oval(c,-9+6*j,-14,4.3,4.5+j%2*2,'#ebbd68');
 }
 for(let j=0;j<3;j++)rect(c,-14,-13+j*3,28,2.3,j===0?'#e2ba79':'#a86c33');
 for(const x of [-12,0,11])rect(c,x,-14,1.7,9,'#5e3518');
 wheel(c,-8,-4,4.7,phase/4.7);wheel(c,8,-4,4.7,phase/4.7);
 c.restore();
}
/* 有纺织技术的聚落按地格独立判定作坊。木机上的梭子左右穿行，布匹随风摆动。 */
function loom(c,x,y,t,electric){
 c.save();c.translate(x,y);
 oval(c,0,0,25,5,'#39231765');
 for(let i=-1;i<=1;i+=2){
  rect(c,i*18-2,-27,4,28,'#543114');rect(c,i*18-1,-27,1.2,28,'#d4a464');
 }
 rect(c,-22,-25,44,3,'#573219');
 for(let j=0;j<15;j++)line(c,-14+2*j,-22,-14+2*j,-9,j%3?'#e9cf8a':'#ff634b',1.1);
 rect(c,-16,-10,32,10,electric?'#246383':'#a03527');
 for(let j=0;j<3;j++)rect(c,-16,-7+3*j,32,1,'#f8d581');
 const shuttle=Math.sin(t*(electric?7:3))*10;
 line(c,shuttle-6,-14,shuttle+6,-14,'#382015',3);
 line(c,shuttle-4,-15,shuttle+4,-15,electric?'#65fff4':'#d59854',1);
 c.restore();
}
function frame(c,item,done){
 const w=item.w*.8,h=Math.min(38,item.h*.43),x=item.x,y=item.y;
 c.save();c.translate(x,y);
 oval(c,0,0,w*.62,6,'#4c412a7d');
 for(const i of [-.46,-.15,.15,.46]){
  const u=i*w;
  line(c,u,0,u,-h,'#603e22',3.8);line(c,u-1,0,u-1,-h,'#deb675',1.2);
  if(i<.4)line(c,u,-h,u+w*.31,-2,'#8f5c2d',2);
 }
 for(let j=0;j<3;j++){
  rect(c,-w*.54,-h+j*h/3,w*1.08,3,'#65411a');
  rect(c,-w*.54,-h+j*h/3,w*1.08,1,'#f4ca8a');
 }
 for(let i=0;i<7*done;i++)rect(c,w*.32+i%2*3,-3-i*3,12,2.5,'#b5a787');
 c.restore();
}
/* 水道在铺地时标定。沿水面逐段采样，船首、船尾也要留在河道内。 */
function shipRoute(wet,port){
 if(!wet.water)return;
 let best,score=-1;
 const test=(x,y)=>{
  if(!wet.water(x,y))return;
  for(let i=0;i<8;i++){
   const u=Math.cos(i*tau/16),v=Math.sin(i*tau/16);
   const reach=sign=>{
    let d=0;
    while(d<210){
     const a=x+u*(d+5)*sign,b=y+v*(d+5)*sign;
     if(!wet.water(a,b)||!wet.water(a+v*5,b-u*5)||!wet.water(a-v*5,b+u*5))break;
     d+=5;
    }
    return d-21;
   };
   const left=reach(-1),right=reach(1),len=left+right;
   const value=len-.18*Math.hypot(x-(port?.x??600),y-(port?.y??420));
   if(len>28&&value>score){score=value;best={x:x-u*left,y:y-v*left,u,v,len}}
  }
 };
 if(port)test(port.x,port.y);
 for(let y=64;y<801;y+=29)for(let x=66;x<1140;x+=32)test(x,y);
 return best;
}
function mill(c,item,t){
 c.save();c.translate(item.x,item.y);c.scale(item.w/72,item.w/72);
 oval(c,4,-3,29,7,'#2e1b146b');
 const shade=c.createLinearGradient(-21,0,21,0);
 shade.addColorStop(0,'#795539');shade.addColorStop(.22,'#fae3ad');shade.addColorStop(.65,'#bea17a');shade.addColorStop(1,'#50361e');
 poly(c,[[-21,-2],[-13,-53],[13,-53],[20,-2],[1,1]],shade);
 /* 顺塔身逐层缩窄砖缝，瓦面、门板和梁柱用受光面区分。 */
 for(let j=1;j<=11;j++){
  const w=20-j*.64,y=-j*4;
  line(c,-w,y,w,y,'#432c1559',.7);line(c,-w,y+.7,w,y+.7,'#f8e6b364',.7);
  for(let i=-1;i<=1;i++)line(c,8*i+j%2*4,y,8*i+j%2*4,y+4,'#39271255',.6);
 }
 for(let j=0;j<3;j++)rect(c,-18-j,-27+j*10,36+j*2,2,'#5c3c2a');
 rect(c,-5,-17,11,17,'#3f2719');rect(c,-4,-16,8,15,'#825335');
 poly(c,[[-18,-49],[0,-68],[17,-49]],'#663421');
 poly(c,[[-18,-49],[0,-68],[1,-49]],'#bd6842');
 for(let i=-3;i<=3;i+=2)line(c,i,-14,i,-2,'#392515',.8);
 for(let j=1;j<6;j++){
  line(c,-3*j,-68+j*3,0,-67+j*3,'#ffde9f99',1);
  line(c,0,-67+j*3,3*j,-68+j*3,'#412012',1);
 }
 for(const i of [-1,1]){
  rect(c,i*10-2,-35,4,6,'#462212');line(c,i*10,-35,i*10,-29,'#e3b782',.7);
 }
 /* 风车的叶片与塔身同样参与战损。一档折断迎风叶片，二档只剩
    主轴和几根木条，塔身坍塌后不再绘制转子。 */
 const loss=item.brokenBlades||0;
 if(loss>=3){c.restore();return}
 c.translate(0,-48);c.rotate(loss?.48:t*.85+.1*Math.sin(t));
 for(let j=0;j<4;j++){
  c.rotate(tau/4);
  if(loss>1||loss===1&&j===0){
   const tip=7+j*3;
   poly(c,[[-1.7,0],[-1.7,-tip],[-.25,-tip+2],[1.7,-tip-1],[1.7,0]],'#472811');
   line(c,-1,-tip,-1,0,'#c5945a',1);continue;
  }
  rect(c,-1.7,-36,3.4,36,'#4e2f16');rect(c,-1,-36,1,36,'#b98446');
  poly(c,[[1,-34],[10,-34],[7,-9],[1,-10]],'#eed9a3');
  for(let i=0;i<5;i++)line(c,0,-34+6*i,10-i*.8,-34+6*i,'#774528',.92);
 }
 oval(c,0,0,4,4,'#513825');oval(c,-1,-1,2,2,'#ddae71');c.restore();
}
/* 公共建筑先搭架、铺砖，再陆续开放。林木和旧民居保留至新街区成形。 */
function sprite(c,p,m,t,transition){
 const building=p.a===0||p.a===2;
 if(building&&m.stage>0&&transition<1){
  const delay=noise(m.seed,Math.round(p.x+p.y*3))*.62;
  const done=clamp((transition-delay)/.37);
  if(!done)return;
  if(done<1){
   c.save();c.globalAlpha*=clamp(done*2-.25);
   c.beginPath();c.rect(p.x-p.w*.7,p.y-p.h*done,p.w*1.4,p.h*done);c.clip();
   if(p.role==='mill')mill(c,p,t);else MuValley.sprite(c,p);
   c.restore();frame(c,p,done);return;
  }
 }
 if(p.role==='mill')mill(c,p,t);else MuValley.sprite(c,p);
}
function layers(scene,m,t,broken){
 const out=[],town=scene.town,seed=m.seed;
 const add=(y,wall)=>out.push({y,wall});
 /* 无主地的飞鸟沿同一条风向穿越山谷，以地块编号错开各群。 */
 if(m.stage<0){
  const f=(t/38+noise(seed,171))%1;
  add(900,c=>{
   for(let j=0;j<5;j++){
    const x=f*1450-110-j*17,y=350+65*Math.sin(f*5)+j*(j%2?8:-7);
    for(const dir of [-1,1]){
     c.beginPath();c.moveTo(x,y);
     c.quadraticCurveTo(x+dir*5,y-5,x+dir*10,y+Math.sin(t*5+j)*5);
     c.strokeStyle='#20241f';c.lineWidth=1.8;c.stroke();
    }
   }
  });
  return out;
 }
 const {skill,tech}=m;
 /* 场规划里的 sites 与渲染队列的 props 不是同一对象。用同一脚点与
    精灵索引关联受损设施，修复后自动恢复原来时钟上的作业进度。 */
 const closed=broken?.size?new Set([...broken].filter(p=>p.a!==undefined).map(p=>[p.x,p.y,p.a,p.i].join('/'))):null;
 const working=p=>p&&!closed?.has([p.x,p.y,p.a,p.i].join('/'));
 const find=role=>town?.sites.find(p=>p.role===role&&working(p));
 const smith=town?find('forge'):scene.props.find(p=>p.x===755&&p.a===0&&p.i===2&&working(p));
 if(m.loom&&smith){
  const q=smith;
  add(q.y+12,c=>{
   c.save();c.globalAlpha*=clamp(m.cloth*4);
   loom(c,q.x+14,q.y+12,t,tech[12]>.4);c.restore();
  });
 }
 if(!town){
  /* 播种、磨制、储藏各自留下一处可见工具，先于定居出现。 */
  if(skill[2])add(540,c=>{
   c.globalAlpha*=skill[2];
   for(let j=0;j<4;j++){
    oval(c,453,516+j*6,36,4,'#67482d');
    for(let i=0;i<8;i++){
     const x=425+i*8,y=516+j*6;
     line(c,x,y,x+2,y-6,'#6c9140',2);line(c,x,y,x-3,y-4,'#abbf56',2);
    }
   }
  });
  if(skill[1])add(422,c=>{
   c.globalAlpha*=skill[1];
   for(let i=0;i<5;i++)oval(c,379+11*i,418,8,5,i%2?'#aaa38b':'#766555');
   line(c,403,417,412,393,'#684325',4);
   poly(c,[[404,391],[424,395],[421,402],[402,396]],'#6a6a63');
  });
  if(skill[0])add(475,c=>{
   c.globalAlpha*=skill[0];
   for(let i=0;i<2;i++)line(c,632+i*37,475,632+i*37,453,'#54361a',3);
   line(c,629,454,673,454,'#916037',4);
   for(let i=0;i<4;i++)oval(c,638+i*8,461+Math.sin(t+i),3,7,'#bc6235');
  });
  return out;
 }
 const road=(j,rate,ore)=>{
  const path=town.workers[j],f=(t*rate/path.total+noise(seed,j+33))%2;
  const a=f<1?f:2-f,p=MuTown.at(path,a,3),dir=p.dir*(f<1?1:-1);
  add(p.y,c=>{c.save();c.translate(p.x,p.y);c.scale(.83,.83);
   wagon(c,t*rate,dir,ore);c.restore()});
 };
 if(m.cart&&find('granary'))road(0,15,false);
 if(m.cart&&smith&&tech[7]>.35)road(1,21,true);
 const q=town.nodes.mill;
 for(let j=0;j<3;j++){
  const a=t*.22+j*2,px=q.x+Math.sin(a)*26,py=q.y+16+5*j;
  add(py,c=>{c.save();c.translate(px,py);c.scale(Math.cos(a)>0? .6:-.6,.6);ox(c,a*8+j,j?'#e2d6a5':'#916644');c.restore()});
 }
 if(m.ship&&scene.channel){
  const {x,y,u,v,len}=scene.channel;
  const phase=(t*11/len+noise(seed,44))%2,dir=phase<1?1:-1;
  const f=phase<1?phase:2-phase,px=x+u*f*len,py=y+v*f*len;
  add(py,c=>{
   for(let j=0;j<8;j++){
    const d=(j+t*3)%8,offset=(d+7)*dir;
    oval(c,px-u*offset,py-v*offset,3+d,1.4+d*.18,'rgba(221,244,221,'+(.5-d*.054)+')');
   }
   MuValley.sprite(c,{a:2,i:11,x:px,y:py+4+Math.sin(t*2)*1.3,w:43,h:44,flip:u*dir<0});
  });
 }
 const well=town.nodes.well||{x:600,y:420};
 if(skill[3])add(well.y+5,c=>{
  c.globalAlpha*=skill[3];
  for(let i=0;i<6;i++){
   const d=(t*.65+i/6)%1,x=well.x+8+16*d,y=well.y+1-Math.sin(Math.PI*d)*10;
   oval(c,x,y,1.8,1.5,'#90ddeb');
  }
 });
 const hall=find('hall');
 if(skill[5]&&hall)add(hall.y+4,c=>{
  const x=hall.x-39,y=hall.y+3;
  c.globalAlpha*=skill[5];line(c,x,y,x,y-47,'#59371f',2);
  poly(c,[[x,y-46],[x+21,y-45+Math.sin(t*3)*3],[x+15,y-39],[x+19,y-34],[x,y-35]],tech[5]>.35?'#14667e':'#aa3625');
 });
 if(m.stone&&hall)add(hall.y+9,c=>{
  c.globalAlpha*=m.stone;
  for(let j=0;j<3;j++)rect(c,hall.x-22+j*2,hall.y+7-j*3,44-j*4,2.7,j%2?'#897f67':'#d2c9aa');
 });
 if(tech[0])for(const p of town.sites){
  if(!working(p)||!(p.role==='forge'||tech[6]>.3&&['gate','market','hall'].includes(p.role)))continue;
  add(p.y+1,c=>{
   c.save();c.globalAlpha*=tech[0];
   const x=p.x+p.w*.32,y=p.y;
   line(c,x,y,x,y-24,'#543720',2);c.shadowColor='#75fffd';c.shadowBlur=10;
   oval(c,x,y-24,3+Math.sin(t*3+x),5,'#b5ffff');c.restore();
  });
 }
 /* 工坊的活塞随蒸晶动力开动；学舍的匾板在印制术普及后挂出通告。 */
 if(tech[1]&&smith)add(smith.y+1,c=>{
  c.save();c.globalAlpha*=tech[1];c.translate(smith.x-17,smith.y);
  rect(c,-9,-6,18,6,'#55361d');rect(c,-6,-16,12,11,'#434b4b');
  const rise=Math.sin(t*4)*4;rect(c,-2,-22+rise,4,13,'#c0d2cf');rect(c,-6,-22+rise,12,3,'#9a6d39');
  wheel(c,-6,-7,7,t*4);c.restore();
 });
 const signal=town.fort?find('gate'):hall;
 if(tech[2]&&signal){
  add(signal.y+5,c=>{
   c.globalAlpha*=tech[2];c.translate(signal.x-22,signal.y);
   line(c,0,-32,0,0,'#664529',2);line(c,-4,-31,13,-31,'#664529',3);
   c.translate(8,-30);c.rotate(.25*Math.sin(t*3));
   poly(c,[[-3,0],[3,0],[5,9],[-5,9]],'#d59837');
   line(c,-5,8,5,8,'#ffe3a2',2);oval(c,0,10,1.4,2,'#6c4725');
  });
 }
 if(tech[3])add(well.y+2,c=>{
  c.globalAlpha*=tech[3]*.8;MuValley.smoke(c,well.x,well.y-6,t);
 });
 if(tech[5]&&hall)add(hall.y+14,c=>{
  c.globalAlpha*=tech[5];c.translate(hall.x-27,hall.y+14);
  rect(c,-10,-24,20,17,'#643419');rect(c,-8,-22,16,13,'#395654');
  for(let i=-1;i<=1;i+=2)rect(c,i*7,-7,2,7,'#4a2512');
  if(tech[8]>.1){
   c.globalAlpha*=tech[8];rect(c,-7,-21,14,11,'#ffe3a4');
   for(let i=0;i<3;i++)rect(c,-5,-19+i*3,10-i,1,'#663120');
  }
 });
 if(tech[11]&&hall)add(hall.y+1,c=>{
  const x=hall.x,y=hall.y-7;
  c.globalAlpha*=tech[11]*(.57+.21*Math.sin(t));c.strokeStyle='#4dfffd';c.lineWidth=1.6;
  c.shadowBlur=5;c.shadowColor='#1276be';
  for(let j=0;j<3;j++){
   c.beginPath();c.ellipse(x,y,42+j*4,12+j*2,0,t+j*2,t+j*2+4);c.stroke();
  }
 });
 if(tech[10])add(900,c=>{
  /* 高轨航迹在地表留下移动光迹，不在画外生成粒子。 */
  const a=(t/29+noise(seed,91))%1;
  c.translate(-60+1320*a,360-135*a);c.rotate(-.102);
  c.globalAlpha*=tech[10];c.shadowBlur=8;c.shadowColor='#47e4ef';
  for(let i=0;i<10;i++)line(c,-6*i,0,-6*i-6,0,'rgba(163,252,255,'+(.8-.076*i)+')',1.8);
  oval(c,0,0,4,2.4,'#fffada');
 });
 if(tech[9]&&hall)add(hall.y+5,c=>{
  c.save();c.translate(hall.x+34,hall.y+2);rect(c,-4,-10,8,10,'#684122');
  c.translate(0,-17);oval(c,0,0,6,7,'#184653');c.rotate(t*.3);
  for(let j=0;j<3;j++){c.rotate(tau/6);c.beginPath();c.ellipse(0,0,11,5,0,0,tau);c.strokeStyle='#eec572';c.stroke()}
  c.restore();
 });
 return out;
}
globalThis.MuDistrictMotion={progress,wardrobe,layers,sprite,shipRoute};
})();
