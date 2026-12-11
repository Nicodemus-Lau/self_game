import {drawFeatures} from './feature_views.js';
// Canvas only: accepts server state, draws it, never changes game rules.
export function startRenderer({canvas, ctx, size, poses, ground, sprites, attackSprites, ultSprites, weaponSprites, weaponArt, baseFacing, color, teacher, showNames, onError, frame}){
 let player,players,state,reached,hitFlashAt=-1e9,hitstopMs=70,clock=performance.now(),sourceError='';
 function changeResolution(){
  const dpr=Math.min(devicePixelRatio||1,1.5);
  const box=canvas.getBoundingClientRect();
  const w=Math.max(1,Math.round(box.width*dpr)), h=Math.max(1,Math.round(box.height*dpr));
  if(w!==canvas.width || h!==canvas.height){canvas.width=w;canvas.height=h}
}
new ResizeObserver(changeResolution).observe(canvas);

function camera(dt){
  const blend=Math.max(.12,1-Math.exp(-dt/65));
  for(const p of players){
    const spot=poses.get(p.id);
    const dx=p.x-spot.x;
    spot.x += dx*blend;spot.y += (p.y-spot.y)*blend;
    spot.xv=dx;
  }
  const scale=Math.min(canvas.width/size.w,canvas.height/size.h);
  return {x:0,y:0,scale,dx:(canvas.width-scale*size.w)/2,dy:(canvas.height-scale*size.h)/2};
}

function circle(x,y,rx,ry){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
}
function glow(x,y,r,hue,opacity=1){
  ctx.save();ctx.globalAlpha=opacity;ctx.shadowColor=hue;ctx.shadowBlur=15;
  circle(x,y,r,r*.32);ctx.strokeStyle=hue;ctx.lineWidth=2.5;ctx.stroke();ctx.restore();
}

// 平 A 四帧：用服务端 attack 特效的龄作为时钟，纯表现层，不改任何规则。
function attackFrame(p, now){
  const effects=state?.fx||[];
  let bestAge=99;
  for(const e of effects){
    if(e[0]!=='attack'||e[4]!==p.role)continue;
    if(Math.hypot(e[2]-p.x,e[3]-p.y)>70)continue;
    const age=(e[1]||0)+(now-reached)/1000;
    if(age>=0&&age<bestAge)bestAge=age;
  }
  if(bestAge>=.30)return -1;
  return Math.max(0,Math.min(3,Math.floor(bestAge/.075)));
}

// 大招四帧：用服务端 skill 特效的龄作时钟，比平 A 慢一倍（0.15s/帧），
// 让"蓄力—举械—劈落—收势"看得清。只覆盖起手 0.6s，之后的持续效果仍由
// state.ult / state.hero 的 Canvas 特效表现。
function ultFrame(p, now){
  const effects=state?.fx||[];
  let bestAge=99;
  for(const e of effects){
    if(e[0]!=='skill'||e[4]!==p.role)continue;
    if(!e[6]||!(e[6].kind||e[6].scheme))continue;
    if(Math.hypot(e[2]-p.x,e[3]-p.y)>90)continue;
    const age=(e[1]||0)+(now-reached)/1000;
    if(age>=0&&age<bestAge)bestAge=age;
  }
  if(bestAge>=.60)return -1;
  return Math.max(0,Math.min(3,Math.floor(bestAge/.15)));
}

function sprite(p, now){
  const v=poses.get(p.id), {x,y}=v;
  if(!p.hp)return;
  const hue=color(p.role), frameIndex=attackFrame(p,now);
  // 大招帧优先级最高：释放瞬间哪怕同时有平 A 特效，也播大招动作。
  const ultIndex=ultFrame(p,now);
  const usingUlt = ultIndex>=0 && !!ultSprites?.[p.role]?.[ultIndex];
  // 新 10 人有专属武器：攻击时播放带真实武器的 4 帧；待机时用立绘 + 自绘武器。
  const art=weaponArt?.[p.role];
  // 立绘原图朝向不一：bf=+1 原图朝右，bf=-1 原图朝左。用 facing*bf 统一对齐操作方向。
  const bf=baseFacing?.[p.role]||1;
  // 攻击帧已经烘焙成“朝右基准”，因此攻击帧只按 facing 翻转；待机立绘按 facing*bf 翻转。
  const usingAtkFrame = !usingUlt && frameIndex>=0 && !!attackSprites?.[p.role]?.[frameIndex];
  const img=usingUlt ? ultSprites[p.role][ultIndex]
          : usingAtkFrame ? attackSprites[p.role][frameIndex] : sprites[p.role];
  const self=p.id===player?.id;
  // 离线者席位保留但角色半透明，让教师一眼看出谁只是暂时离开。
  ctx.save();ctx.globalAlpha=p.away?.45:1;
  circle(x,y+2,22,5);ctx.fillStyle=p.outside?'#5a121ab3':'#080d16b3';ctx.fill();
  if(p.outside){ctx.save();ctx.strokeStyle='#ff6b6b';ctx.lineWidth=2;
    circle(x,y+2,24,7);ctx.stroke();ctx.restore();}
  if(self||p.bonus)glow(x,y+2,23,p.bonus?'#ffd481':hue,.75);
  if(p.shield){
    ctx.save();ctx.setLineDash([3,4]);circle(x,y+1,24,7);
    ctx.strokeStyle='#88effe';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
  }
  if(p.invuln){
    // 闪避无敌帧：实线青环，与出生护盾的虚线环区分。
    ctx.save();ctx.shadowColor='#a9f6ff';ctx.shadowBlur=10;
    circle(x,y+2,26,8);ctx.strokeStyle='#a9f6ff';ctx.lineWidth=2;ctx.stroke();ctx.restore();
  }
  if(p.skillActive){
    // 技能激活：普通技能琥珀环，大招是紫色双层环，投影时一眼可分。
    ctx.save();
    if(p.ultActive){
      ctx.shadowColor='#c9b8ff';ctx.shadowBlur=18;
      circle(x,y+2,29,9);ctx.strokeStyle='#c9b8ff';ctx.lineWidth=3;ctx.stroke();
      circle(x,y+2,34,11);ctx.strokeStyle='#e3d9ff';ctx.lineWidth=1.5;ctx.stroke();
    }else{
      ctx.shadowColor='#ffcf77';ctx.shadowBlur=14;
      circle(x,y+2,29,9);ctx.strokeStyle='#ffcf77';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
  }
  if(p.guardArmed){
    ctx.save();ctx.strokeStyle='#fff1ba';ctx.lineWidth=1.5;
    circle(x,y+2,32,10);ctx.stroke();ctx.restore();
  }
  const ult=state?.ult;
  const charging=ult?.charging?.find(c=>c[0]===p.id);
  if(charging){
    ctx.save();ctx.strokeStyle='#ffd275';ctx.lineWidth=4;ctx.shadowColor='#ffd275';ctx.shadowBlur=10;
    ctx.beginPath();ctx.arc(x,y-34,13,-Math.PI/2,-Math.PI/2+Math.PI*2*charging[1]);ctx.stroke();ctx.restore();
  }
  const rolling=ult?.rolling?.find(r=>r[0]===p.id);
  if(rolling){
    ctx.save();ctx.fillStyle='#6ee0ae';ctx.font='700 12px sans-serif';
    ctx.fillText('×'+rolling[1],x,y-58);ctx.restore();
  }
  if(ult?.marks?.some(m=>m[0]===p.id)){
    ctx.save();ctx.strokeStyle='#43dce8';ctx.lineWidth=2;ctx.setLineDash([4,3]);
    circle(x,y+2,27,9);ctx.stroke();ctx.restore();
  }
  const grab=ult?.grabs?.find(g=>g[0]===p.id||g[1]===p.id);
  if(grab){
    ctx.save();ctx.strokeStyle='#c69cff';ctx.lineWidth=2;ctx.setLineDash([3,4]);
    circle(x,y+2,31,10);ctx.stroke();ctx.restore();
  }
  const h=self?48:44, w=img?.naturalWidth ? h*img.naturalWidth/img.naturalHeight:36;
  const walk=Math.abs(v.xv)>2||Math.abs(p.y-v.y)>2 ? Math.sin(now/60)*2:0;
  const lunge=usingUlt ? [0,2,4,1][ultIndex]
          : art&&frameIndex>=0 ? [1,3,4,1][frameIndex] : 0;
  // 攻击帧与大招帧都自带朝右基准，只按 facing 翻转；待机立绘按 facing*bf 翻转以对齐操作方向。
  const flip=(usingAtkFrame||usingUlt) ? p.facing : p.facing*bf;
  ctx.save();ctx.translate(Math.round(x)+lunge*p.facing,Math.round(y+walk));ctx.scale(flip,1);
  ctx.imageSmoothingEnabled=false;
  if(img?.naturalWidth)ctx.drawImage(img,-w/2,-h,w,h);
  else{ctx.fillStyle=hue;ctx.fillRect(-12,-33,24,26);}
  // 攻击帧和大招帧都已经把武器画进图里，避免重复叠加；只有待机时才自绘武器。
  if(art && !usingAtkFrame && !usingUlt){
    const weapon=weaponSprites?.[p.role];
    if(weapon?.naturalWidth){
      const k=art.size/256;
      const swing=frameIndex>=0 ? [-0.55,-0.15,0.2,0.5][frameIndex] : 0;
      ctx.save();
      ctx.translate(9*bf,-h*0.52);
      ctx.rotate((art.rot||0)+swing);
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(weapon,-art.ax*k,-art.ay*k,256*k,256*k);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.fillStyle='#0a111d';ctx.fillRect(x-17,y-h-10,34,6);
  ctx.fillStyle=hue;ctx.fillRect(x-16,y-h-9,32*p.hp/100,4);
  ctx.fillStyle='#10192b';
  ctx.fillRect(x+20,y-h-15,17,16);
  ctx.fillStyle=color(p.team-1);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 12px "Microsoft YaHei",sans-serif';
  ctx.fillText(String(p.team),x+28.5,y-h-7);
  if(self || teacher&&showNames()){
    ctx.textAlign='center';ctx.textBaseline='top';ctx.font='700 13px "Microsoft YaHei",sans-serif';
    const label=(p.away?'（离线）':'')+p.name;
    const wide=ctx.measureText(label).width+8;
    ctx.fillStyle='#10192bea';ctx.fillRect(x-wide/2,y+8,wide,17);
    ctx.fillStyle=p.away?'#9fb4cf':'#edf6ff';ctx.fillText(label,x,y+9);
  }
  ctx.restore();
}

// 六招专属起手图形。t∈[0,1) 为特效进度，fade 随生命周期衰减。
// 形状映射决策类型，不靠换颜色糊弄——每种都是可分辨的几何语言。
function ultimateVisual(scheme,x,y,t,hue){
 const fade=1-t;
 ctx.save();ctx.globalAlpha=fade;ctx.shadowColor=hue;ctx.shadowBlur=16;
 if(scheme==='reflect'){
   // 反应·六边形镜面：六条边向外展开，命中时一条射线指回（射线由 reflect 事件另画）。
   ctx.strokeStyle='#fff1ba';ctx.lineWidth=3;
   ctx.beginPath();
   for(let i=0;i<=6;i++){
     const a=Math.PI*2*i/6-Math.PI/2, r=14+t*30;
     const px=x+Math.cos(a)*r, py=y+Math.sin(a)*r*.55;
     i?ctx.lineTo(px,py):ctx.moveTo(px,py);
   }
   ctx.stroke();
   ctx.globalAlpha=fade*.5;ctx.strokeStyle='#ffffff';ctx.lineWidth=1;
   ctx.beginPath();ctx.ellipse(x,y,18+t*26,(18+t*26)*.55,0,0,Math.PI*2);ctx.stroke();
 }else if(scheme==='trail'){
   // 预判·交叉刀锋：两道弧光在角色处交叉，地面刀痕由 drawTrails 持续绘制。
   ctx.strokeStyle='#ffd0c4';ctx.lineWidth=4;ctx.lineCap='round';
   for(const dir of [-1,1]){
     ctx.beginPath();
     ctx.moveTo(x-dir*(16+t*46),y-30+t*20);
     ctx.quadraticCurveTo(x,y-6,x+dir*(16+t*46),y+18-t*12);
     ctx.stroke();
   }
 }else if(scheme==='charge'){
   // 蓄力·压缩能量环：半径随进度收缩、亮度上升，给对手可读的危险信号。
   ctx.strokeStyle='#ffd275';ctx.lineWidth=2.5;
   const r=42-t*30;
   for(let i=0;i<3;i++){
     ctx.globalAlpha=fade*(.35+i*.2);
     ctx.beginPath();ctx.ellipse(x,y,r-i*8,(r-i*8)*.5,0,0,Math.PI*2);ctx.stroke();
   }
   ctx.globalAlpha=fade;ctx.fillStyle='#fff3d0';
   circle(x,y,5+t*9,(5+t*9)*.55);ctx.fill();
 }else if(scheme==='roll'){
   // 多段·三连残影：三个错位轮廓，与三次翻滚对应，颜色逐段变亮。
   for(let i=0;i<3;i++){
     ctx.globalAlpha=fade*(.55-i*.14);
     ctx.fillStyle=i===2?'#e8fff4':'#6ee0ae';
     const ox=(i-1)*(20+t*22);
     ctx.fillRect(x+ox-8,y-28,16,22);
   }
   ctx.globalAlpha=fade*.7;ctx.strokeStyle='#6ee0ae';ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(x-34,y-12);ctx.lineTo(x+34,y-12);ctx.stroke();
 }else if(scheme==='throw'){
   // 连锁·抓取手：起手画收紧的锁链环；抛物线在 throw 结果特效里画（那里才有落点）。
   ctx.strokeStyle='#c69cff';ctx.lineWidth=3;ctx.setLineDash([4,3]);
   const r=34-t*14;
   ctx.beginPath();ctx.ellipse(x,y,r,r*.5,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 }else if(scheme==='mark'){
   // 协同·锁定准星：四角括号向内收缩，不看血条也知道"打这个"。
   ctx.strokeStyle='#43dce8';ctx.lineWidth=3;
   const r=30-t*10, arm=9;
   for(const [sx,sy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
     ctx.beginPath();
     ctx.moveTo(x+sx*r,y+sy*(r-arm));ctx.lineTo(x+sx*r,y+sy*r);
     ctx.lineTo(x+sx*(r-arm),y+sy*r);ctx.stroke();
   }
   ctx.globalAlpha=fade*.55;ctx.lineWidth=1;
   ctx.beginPath();ctx.ellipse(x,y,r+8,r*.6,0,0,Math.PI*2);ctx.stroke();
 }
 ctx.restore();
}

function visual(event, now){
  const [kind,age,x,y,role,angle,data]=event;
  const t=(age+(now-reached)/1000)/.68;
  if(t>=1)return;
  const hue=color(role);
  if(kind==='spawn'||kind==='leave'){
    glow(x,y+2,12+t*36,kind==='spawn'?'#5deaff':'#a8b6e5',1-t);
    ctx.save();ctx.globalAlpha=(1-t)*.62;ctx.fillStyle='#76e6ff';
    for(const n of [-12,0,12])ctx.fillRect(x+n,y-12-20*t,2,12+8*t);
    ctx.restore();
    return;
  }
  if(kind==='skill'){
    // 大招起手：按 scheme 画专属图形，反馈即信息——看一眼就知道是什么性质的招。
    if(data?.scheme)ultimateVisual(data.scheme,x,y,t,hue);
    else glow(x,y,16+t*34,'#ffcf77',1-t);
    return;
  }
  // ---- 新增 10 人的原创大招/被动特效：形状各不相同，投影时一眼可分。----
  if(kind==='freeze'){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#bfeaff';ctx.lineWidth=3;
    ctx.shadowColor='#8fd8ff';ctx.shadowBlur=14;
    for(let i=0;i<6;i++){
      const a=Math.PI*2*i/6, r=16+t*22;
      ctx.beginPath();ctx.moveTo(x+Math.cos(a)*6,y+Math.sin(a)*3);
      ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r*.6);ctx.stroke();
    }
    ctx.restore();return;
  }
  if(kind==='blink'&&data?.tx!==undefined){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#ff8fd0';ctx.lineWidth=3;
    ctx.setLineDash([6,5]);ctx.shadowColor='#ff8fd0';ctx.shadowBlur=12;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(data.tx,data.ty);ctx.stroke();
    ctx.setLineDash([]);glow(data.tx,data.ty,14+t*26,'#ff8fd0',1-t);ctx.restore();return;
  }
  if(kind==='vortex'&&data?.tx!==undefined){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#ff6b5b';ctx.lineWidth=2.5;
    ctx.shadowColor='#ff6b5b';ctx.shadowBlur=12;
    const mx=x+(data.tx-x)*t, my=y+(data.ty-y)*t;
    for(let i=0;i<3;i++){
      circle(mx,my,10+i*9+(1-t)*12,(10+i*9)*.5);ctx.stroke();
    }
    ctx.restore();return;
  }
  if(kind==='quake'&&data?.r){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#ffae57';ctx.lineWidth=5;
    ctx.shadowColor='#ffae57';ctx.shadowBlur=16;
    circle(x,y,data.r*t,data.r*t*.32);ctx.stroke();ctx.restore();return;
  }
  if(kind==='clone'){
    ctx.save();ctx.globalAlpha=1-t;ctx.fillStyle='#c9b8ff';
    for(const dx of [-22,22]){ctx.fillRect(x+dx-8,y-28,16,22);}
    ctx.restore();return;
  }
  if(kind==='clone_miss'){
    ctx.save();ctx.globalAlpha=1-t;ctx.fillStyle='#c9b8ff';
    ctx.font='700 12px "Microsoft YaHei",sans-serif';ctx.fillText('落空',x-12,y-34);ctx.restore();return;
  }
  if(kind==='frenzy'){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#ff7a59';ctx.lineWidth=3;ctx.shadowColor='#ff7a59';ctx.shadowBlur=12;
    for(let i=0;i<3;i++){
      const a=Math.PI*2*i/3+t*4;
      ctx.beginPath();ctx.arc(x,y,20+t*12,a,a+1.2);ctx.stroke();
    }
    ctx.restore();return;
  }
  if(kind==='rally'){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#7dffb2';ctx.lineWidth=3;ctx.shadowColor='#7dffb2';ctx.shadowBlur=12;
    circle(x,y,16+t*26,(16+t*26)*.5);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-8,y-18);ctx.lineTo(x+8,y-18);
    ctx.moveTo(x,y-26);ctx.lineTo(x,y-10);ctx.stroke();ctx.restore();return;
  }
  if(kind==='trap_hit'){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#ffb454';ctx.lineWidth=4;
    for(let i=0;i<6;i++){
      const a=Math.PI*2*i/6, r=10+t*24;
      ctx.beginPath();ctx.moveTo(x+Math.cos(a)*8,y+Math.sin(a)*4);
      ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r*.5);ctx.stroke();
    }
    ctx.restore();return;
  }
  if(kind==='chain'&&data?.tx!==undefined){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#ffe9a9';ctx.lineWidth=2.5;
    ctx.shadowColor='#ffd275';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(x,y);
    for(let i=1;i<=4;i++){
      const p=i/5, jx=x+(data.tx-x)*p+Math.sin(i*7)*9;
      const jy=y+(data.ty-y)*p+Math.cos(i*5)*7;ctx.lineTo(jx,jy);
    }
    ctx.lineTo(data.tx,data.ty);ctx.stroke();ctx.restore();return;
  }
  if(kind==='steal'&&data?.tx!==undefined){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#a3d36b';ctx.lineWidth=4;
    ctx.setLineDash([3,5]);ctx.shadowColor='#a3d36b';ctx.shadowBlur=12;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(data.tx,data.ty);ctx.stroke();ctx.restore();return;
  }
  if(kind==='riposte'||kind==='combo'){
    glow(x,y,16+t*28,'#fff1ba',1-t);return;
  }
  if(kind==='shockwave'&&data?.r){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#d4a05b';ctx.lineWidth=4;
    circle(x,y,data.r*t,data.r*t*.35);ctx.stroke();ctx.restore();return;
  }
  if(kind==='slow'){
    ctx.save();ctx.globalAlpha=1-t;ctx.strokeStyle='#8fd8ff';ctx.lineWidth=2;
    circle(x,y,18+t*14,(18+t*14)*.45);ctx.stroke();ctx.restore();return;
  }
  if(kind==='guard'){
    glow(x,y,16+t*34,'#fff1ba',1-t);
    return;
  }
  if(kind==='ult_dash'&&data?.tx!==undefined){
    // 位移大招三件套：轨迹线 + 沿途残影 + 终点冲击波，纯 Canvas 无素材。
    const tx=data.tx, ty=data.ty, fade=1-t;
    ctx.save();
    ctx.globalAlpha=fade*.85;
    ctx.strokeStyle=hue;ctx.lineWidth=6;ctx.lineCap='round';
    ctx.shadowColor=hue;ctx.shadowBlur=18;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke();
    // 半透明残影剪影，沿路径分布，透明度递减。
    const ghosts=3;
    for(let i=1;i<=ghosts;i++){
      const p=i/(ghosts+1);
      ctx.globalAlpha=fade*(1-p)*.5;
      ctx.fillStyle=hue;
      ctx.fillRect(x+(tx-x)*p-10, y+(ty-y)*p-30, 20, 26);
    }
    // 终点扩散冲击波。
    ctx.globalAlpha=fade;
    ctx.shadowBlur=14;
    glow(tx,ty,14+t*30,hue,fade);
    ctx.restore();
    return;
  }
  if(kind==='throw'&&data?.tx!==undefined){
    // 连锁结果：抛物线 + 落点十字，给队友预判集火点。
    const tx=data.tx, ty=data.ty, fade=1-t;
    ctx.save();ctx.globalAlpha=fade;
    ctx.strokeStyle='#c69cff';ctx.lineWidth=3;ctx.setLineDash([6,4]);
    ctx.shadowColor='#c69cff';ctx.shadowBlur=12;
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo((x+tx)/2,Math.min(y,ty)-80, tx,ty);ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(tx-11,ty);ctx.lineTo(tx+11,ty);
    ctx.moveTo(tx,ty-11);ctx.lineTo(tx,ty+11);ctx.stroke();
    ctx.globalAlpha=fade*.6;glow(tx,ty,18+t*26,'#c69cff',fade);
    ctx.restore();
    return;
  }
  if(kind==='reflect'){
    // 反弹结果：沿服务端给的方向（招架者→攻击者）画一道白色回弹射线。
    ctx.save();ctx.globalAlpha=1-t;
    ctx.strokeStyle='#ffffff';ctx.lineWidth=2.5;ctx.shadowColor='#fff1ba';ctx.shadowBlur=12;
    const dx=Math.cos(angle), dy=Math.sin(angle);
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x+dx*(16+t*36),y+dy*(16+t*36)*.5-8);ctx.stroke();
    ctx.restore();
    return;
  }
  if(kind==='charge_hit'){
    // 蓄力结果：六道放射裂纹 + 白色冲击环。
    ctx.save();ctx.globalAlpha=1-t;
    ctx.strokeStyle='#fff3d0';ctx.lineWidth=3;ctx.shadowColor='#ffd275';ctx.shadowBlur=14;
    for(let i=0;i<6;i++){
      const a=Math.PI*2*i/6, r0=10+t*14, r1=r0+16;
      ctx.beginPath();
      ctx.moveTo(x+Math.cos(a)*r0,y+Math.sin(a)*r0*.5);
      ctx.lineTo(x+Math.cos(a)*r1,y+Math.sin(a)*r1*.5);ctx.stroke();
    }
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x,y);ctx.rotate(angle);
  ctx.globalAlpha=1-Math.min(1,t*1.7);
  if(kind==='dash'){
    ctx.shadowColor='#78e8f1';ctx.shadowBlur=12;ctx.fillStyle='#a9f6ff';
    for(const [y,w,offset] of [[-12,49,11],[0,88,0],[12,62,9]])ctx.fillRect(offset+t*85,y,w,3);
  }else if(kind==='attack'){
    ctx.shadowColor=hue;ctx.shadowBlur=16;ctx.fillStyle='#ffe9a9';
    ctx.beginPath();ctx.moveTo(8,-32);ctx.quadraticCurveTo(76,-35,82,-3);
    ctx.quadraticCurveTo(71,25,10,31);ctx.quadraticCurveTo(71,7,62,-9);
    ctx.quadraticCurveTo(50,-26,8,-32);ctx.fill();
  }else{
    ctx.strokeStyle='#fff5cf';ctx.lineWidth=4;ctx.beginPath();
    for(let i=0;i<6;i++){
      const q=i*Math.PI/3, a=8+18*t, b=a+11;
      ctx.moveTo(Math.cos(q)*a,Math.sin(q)*a);ctx.lineTo(Math.cos(q)*b,Math.sin(q)*b);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 新增 10 人的持续状态：陷阱、影分身、狂攻、减速。服务端只发轻量快照。
function drawHeroState(now){
 const hero=state?.hero;
 if(!hero)return;
 for(const [x,y] of hero.traps||[]){
   ctx.save();ctx.globalAlpha=.45+.25*Math.sin(now/140);
   ctx.strokeStyle='#ffb454';ctx.lineWidth=2;ctx.setLineDash([4,3]);
   circle(x,y,21,7);ctx.stroke();ctx.setLineDash([]);
   ctx.beginPath();ctx.moveTo(x-5,y-2);ctx.lineTo(x+5,y+2);
   ctx.moveTo(x+5,y-2);ctx.lineTo(x-5,y+2);ctx.stroke();ctx.restore();
 }
 const mark=(list,colour)=>{
   for(const [id] of list||[]){
     const p=players?.find(q=>q.id===id), v=p&&poses.get(p.id);
     if(!v)continue;
     ctx.save();ctx.globalAlpha=.55;ctx.strokeStyle=colour;ctx.lineWidth=2;
     circle(v.x,v.y+2,27,9);ctx.stroke();ctx.restore();
   }
 };
 mark(hero.clones,'#c9b8ff');
 mark(hero.frenzy,'#ff7a59');
 mark(hero.slow,'#8fd8ff');
}

function animate(now){
  ({player,players,state,reached,hitFlashAt,hitstopMs}=frame());
  const elapsed=Math.max(1,Math.min(150,now-clock));clock=now;
  const view=camera(elapsed);
  // 顿帧替身：镜头轻抖 + 白闪，只改表现层，poses 插值照常推进，不制造位置回跳。
  const hitAge=now-hitFlashAt;
  const hitPower=hitAge>=0&&hitAge<hitstopMs ? 1-hitAge/hitstopMs : 0;
  const shake=hitPower*hitPower*3;
  const jitterX=shake?(Math.random()-.5)*shake:0;
  const jitterY=shake?(Math.random()-.5)*shake:0;
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#131a25';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.translate(view.dx+jitterX,view.dy+jitterY);ctx.scale(view.scale,view.scale);ctx.translate(-view.x,-view.y);
  if(ground.naturalWidth)ctx.drawImage(ground,0,0,size.w,size.h);
  else{
    ctx.fillStyle='#282e39';ctx.fillRect(0,0,size.w,size.h);
    if(ground.complete&&!sourceError){sourceError='场地图加载失败';onError(sourceError);}
  }
  drawFeatures(ctx,state?.features,glow);
  drawHeroState(now);
  for(const p of [...players].sort((a,b)=>a.y-b.y))sprite(p,now);
  if(state)for(const effect of state.fx)visual(effect,now);
  if(hitPower>0){
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='rgba(255,246,214,'+(hitPower*.16).toFixed(3)+')';
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
  requestAnimationFrame(animate);
}


 requestAnimationFrame(animate);
}
