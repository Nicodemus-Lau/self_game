import {drawFeatures, weaponArt, drawWeaponSprite, shade} from './feature_views.js';
// Canvas only: accepts server state, draws it, never changes game rules.
export function startRenderer({canvas, ctx, size, poses, ground, sprites, color, teacher,
                               showNames, onError, frame, staticTables={}, onStats}){
 let player,players,state,reached,floats=[],selfPos=null,ownSwingAt=0,shake=0,clock=performance.now(),sourceError='';
 let localCast=null;                      // 自己刚按键的施法动作，不等服务器回包就先动起来
let flowMap=new Map();                   // 角色流派层数：buff 模型、武器光效、技能环共用
 // 低端机自动降一次分辨率：连续慢帧就把像素比压到 1，避免高 DPI 屏上 3 倍像素量。
 let quality=1.25, degraded=false, slow=0, lowFx=false, frameAvg=16;
 let autoSmooth=false, lastDraw=0, drawMs=0, effectiveLow=false, lastPlayerCount=0;
 let frameBudget=12.9;                       // 12.9ms≈73fps 上限；弱机自动放宽到 30fps
 let fpsFrames=0, fpsSince=performance.now();
 const nameWidth=new Map();
 const touchView=matchMedia('(pointer:coarse)').matches;
 let camX=size.w/2, camY=size.h/2;
 function changeResolution(){
  const cap=autoSmooth?1:((players?players.length:0)>12?1.1:quality);
  const dpr=Math.min(devicePixelRatio||1,cap);
  const box=canvas.getBoundingClientRect();
  const w=Math.max(1,Math.round(box.width*dpr)), h=Math.max(1,Math.round(box.height*dpr));
  if(w!==canvas.width || h!==canvas.height){canvas.width=w;canvas.height=h}
}
 function watchQuality(elapsed){
  // 帧时间指数平滑；持续偏慢就降特效等级，再慢就降分辨率，最慢时只画 30fps。
  frameAvg=frameAvg*.9+elapsed*.1;
  if(!lowFx&&frameAvg>23){lowFx=true}
  else if(lowFx&&frameAvg<18){lowFx=false}
  if(frameAvg>27)frameBudget=33.4;            // 约 30fps，直接把总绘制量砍一半
  else if(frameAvg<19)frameBudget=12.9;
  if(!autoSmooth&&frameAvg>31){autoSmooth=true;changeResolution()}
  else if(autoSmooth&&frameAvg<24){autoSmooth=false;changeResolution()}
  if(degraded)return;
  if(elapsed>20){slow++;if(slow>=20){degraded=true;quality=1;changeResolution();}}
  else if(elapsed<=18)slow=Math.max(0,slow-1);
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
  let scale=Math.min(canvas.width/size.w,canvas.height/size.h);
  let dx=(canvas.width-scale*size.w)/2, dy=(canvas.height-scale*size.h)/2;
  let x=0,y=0;
  if(touchView&&player&&players.length){
    // 手机横屏：按 CSS 像素 1:1.22 放大，让角色约 58px，并让镜头跟随自己；
    // 不再把整个 1600×806 塞进小屏，也不依赖设备 DPR（像素比由画布自己处理）。
    const box=canvas.getBoundingClientRect();
    const pxRatio=canvas.width/Math.max(1,box.width);
    scale=pxRatio*1.22;
    const spot=poses.get(player.id);
    if(spot){
      const follow=Math.max(.08,1-Math.exp(-dt/120));
      if(Math.hypot(spot.x-camX,spot.y-camY)>420){camX=spot.x;camY=spot.y}
      else{camX+=(spot.x-camX)*follow;camY+=(spot.y-camY)*follow}
    }
    const viewW=canvas.width/scale, viewH=canvas.height/scale;
    x=viewW>=size.w?(size.w-viewW)/2:Math.max(0,Math.min(size.w-viewW,camX-viewW/2));
    y=viewH>=size.h?(size.h-viewH)/2:Math.max(0,Math.min(size.h-viewH,camY-viewH/2));
    dx=dy=0;
  }
  return {x,y,scale,dx,dy};
}

function circle(x,y,rx,ry){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
}
function glow(x,y,r,hue,opacity=1){
  // 两层半透明描边模拟光晕。shadowBlur 在软件光栅化下极贵，30 人时是掉帧主因。
  ctx.save();ctx.strokeStyle=hue;
  ctx.globalAlpha=opacity*.22;ctx.lineWidth=7;
  circle(x,y,r+3,(r+3)*.32);ctx.stroke();
  ctx.globalAlpha=opacity;ctx.lineWidth=2.5;
  circle(x,y,r,r*.32);ctx.stroke();ctx.restore();
}

// 手持武器：每把武器按 art 有自己的握持姿势、待机浮动、挥击或后坐动画。
// 尺寸 7 左右是和 48px 高的小人匹配的比例：剑约 36px、弓约 34px，不再比角色还大。
function handWeapon(now, skin, swing, w, h, walk, step=0){
  const ranged=skin.kind==='ranged';
  const active=swing>0, p=Math.min(1,1-swing);   // 0=刚出手 → 1=动作结束
  if(ranged){
    ctx.save();
    const kick=step===2?2:0;
    ctx.translate(w*.30-(active?(1-p)*(7+kick):0), -h*.52+walk*.25);
    ctx.rotate(-.12+Math.sin(now/260)*.03-(active?(1-p)*(.16+step*.03):0));
    drawWeaponSprite(ctx,skin.art,skin.tint,6.8);
    if(active&&p<.5){                            // 枪口火光与硝烟
      ctx.globalAlpha=(.5-p)/.5;
      ctx.fillStyle='#fff3c4';
      ctx.beginPath();ctx.arc(10,0,3+7*p,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(10,0,1.5+3*p,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=(.5-p)*.5;
      ctx.fillStyle='#9fb3cc';
      for(const q of [-.5,0,.5]){ctx.beginPath();ctx.arc(12+10*p,q*12*p,2.5+1.6*p,0,Math.PI*2);ctx.fill()}
    }
    ctx.restore();
    return;
  }
  // 三连段用不同的起手角度：第一段横斩、第二段回撩、第三段重劈。
  const base=step===1?-.62:step===2?-1.28:-.95;
  const rot=active?base-.55+p*1.55:base+Math.sin(now/210)*.06;
  if(active&&!effectiveLow){                      // 挥击残影：两层低透明重影
    for(const [k,a] of [[.5,.22],[1,.12]]){
      ctx.save();
      ctx.globalAlpha=a*(p<.6?1:0);
      ctx.translate(w*.30,-h*.52+walk*.25);
      ctx.rotate(rot-k*.45*(step===1?-1:1));
      drawWeaponSprite(ctx,skin.art,skin.tint,7);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(w*.30,-h*.52+walk*.25);
  ctx.rotate(rot);
  drawWeaponSprite(ctx,skin.art,skin.tint,7);
  ctx.restore();
  if(active&&p<.8){                              // 挥击弧线
    ctx.save();
    ctx.globalAlpha=(1-p)*.55;ctx.strokeStyle=skin.tint;
    ctx.lineWidth=3;ctx.lineCap='round';
    ctx.beginPath();ctx.arc(w*.22,-h*.5,22+14*p,-1.5,.2);ctx.stroke();
    ctx.restore();
  }
}

// ── 施法动作：角色不是只冒一团光，身体本身也要做动作 ──
// 金鸡独立缺腿配色：像素小人的裤子/鞋子颜色按角色近似，抬腿时用来重画一条腿。
const LEG_PALETTE=[
  ['#2b3c58','#121722'], ['#7a2d30','#1b1c24'], ['#2f4a86','#e6ddc8'],
  ['#e7dcc7','#3b2a22'], ['#4a2f72','#d9a441'], ['#2e8a83','#b83a30'],
];
// 角色自己的肤色/衣服/拳套，用来画真正会伸出的手脚，而不只是特效线。
const LIMB_STYLE=[
  {skin:'#c98a63',cloth:'#2b4a78',glove:'#c98a63',boot:'#141a24'},
  {skin:'#a86b45',cloth:'#7a2d30',glove:'#a86b45',boot:'#1b1c24'},
  {skin:'#c98a63',cloth:'#2f4a86',glove:'#c33b32',boot:'#e6ddc8'},
  {skin:'#9c5f3f',cloth:'#e7dcc7',glove:'#9c5f3f',boot:'#3b2a22'},
  {skin:'#c98a63',cloth:'#4a2f72',glove:'#c98a63',boot:'#d9a441'},
  {skin:'#b97a52',cloth:'#2e8a83',glove:'#b97a52',boot:'#b83a30'},
];
function limbSegment(ctx,x1,y1,x2,y2,w,color){
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
  ctx.strokeStyle='#10151d';ctx.lineWidth=w+2;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
}
function limbJoint(ctx,x,y,r,color){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle='#10151d';ctx.fill();
  ctx.beginPath();ctx.arc(x,y,r-1.2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
}
// 持械手臂：把武器和角色连起来，挥砍时不再像武器自己飘在空中。
function drawWeaponArm(w,h,walk,role,skin){
  const st=LIMB_STYLE[role%LIMB_STYLE.length]||LIMB_STYLE[0];
  const hx=w*.30,hy=-h*.52+walk*.25;
  ctx.save();ctx.lineCap='round';
  limbSegment(ctx,4,-29,hx-2,hy+2,4.4,st.cloth);
  limbJoint(ctx,hx,hy,2.8,skin&&skin.kind==='ranged'?st.skin:st.glove);
  ctx.restore();
}
// 施法姿态只做位移/旋转/缩放，像素图也跟着动；返回需要额外绘制的部件。
function castPose(ctx, fx, t){
  const s=Math.sin(Math.PI*Math.min(1,t));
  const e=t*t*(3-2*t);
  const out={legs:false,echo:0};
  if(fx==='chain_kick'){
    ctx.translate(11*s,-2*s);ctx.rotate(.10*s);
  }else if(fx==='listen'){
    ctx.scale(1+.05*s,1-.05*s);
  }else if(fx==='spin_slash'){
    ctx.rotate(Math.PI*2*e);                       // 整圈旋身
  }else if(fx==='decoy'){
    ctx.translate(-20*s,0);out.echo=2;             // 后撤留残影
  }else if(fx==='triple_fist'){
    ctx.translate(9*Math.sin(t*Math.PI*3),0);ctx.rotate(.06*s);
  }else if(fx==='sway'){
    ctx.translate(15*Math.sin(t*Math.PI*2),0);
    ctx.rotate(.10*Math.sin(t*Math.PI*2));
  }else if(fx==='roundhouse'){
    ctx.translate(0,-12*s);ctx.rotate(Math.PI*2*e); // 跳起回旋
  }else if(fx==='crane'){
    // 金鸡独立：单脚站定、身体上拔，藏掉原图双腿后重画一条支撑腿和一条抬起的腿。
    ctx.translate(0,-9*s);ctx.rotate(.05*s);out.legs=true;
  }else if(fx==='pounce'){
    ctx.translate(20*e,-26*s);ctx.rotate(.20*s);
  }else if(fx==='grapple'){
    ctx.scale(1.05,.90+.10*(1-s));ctx.translate(5*s,0);
  }else if(fx==='elbow'){
    ctx.translate(15*e,-2*s);ctx.rotate(.16*s);
  }else if(fx==='low_sweep'){
    ctx.scale(1.06,.88);ctx.rotate(-.38*s);ctx.translate(0,7*s);
  }else if(fx==='ult_dragon'){
    ctx.translate(24*Math.sin(t*Math.PI*2),-7*s);ctx.rotate(.18*s);out.echo=2;
  }else if(fx==='ult_serpent'){
    ctx.translate(-12*s,0);ctx.rotate(.20*Math.sin(t*Math.PI*4));out.echo=3;
  }else if(fx==='ult_storm'){
    ctx.translate(5*Math.sin(t*Math.PI*7),0);ctx.rotate(.08*Math.sin(t*Math.PI*9));
  }else if(fx==='ult_moon'){
    ctx.translate(0,-18*s);ctx.rotate(Math.PI*2*e);out.echo=2;
  }else if(fx==='ult_quake'){
    ctx.translate(0,-36*Math.sin(Math.PI*Math.min(1,t*1.4)));
    ctx.scale(1-.08*s,1+.08*s);
  }else if(fx==='ult_eight'){
    ctx.translate(7*Math.sin(t*Math.PI*6),0);ctx.rotate(.08*s);out.echo=2;
  }
  return out;
}
// 金鸡独立：重画支撑腿与抬起的腿（在角色自己的坐标系里，+X 为面朝方向）。
function drawCraneLegs(role){
  const [pants,boot]=LEG_PALETTE[role%LEG_PALETTE.length]||LEG_PALETTE[0];
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  // 支撑腿：从胯下到脚掌
  ctx.strokeStyle='#0b1220';ctx.lineWidth=6.5;
  ctx.beginPath();ctx.moveTo(-1,-15);ctx.lineTo(3,-4);ctx.stroke();
  ctx.strokeStyle=pants;ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(-1,-15);ctx.lineTo(3,-4);ctx.stroke();
  ctx.strokeStyle=boot;ctx.lineWidth=4.5;
  ctx.beginPath();ctx.moveTo(3,-4);ctx.lineTo(8,-3);ctx.stroke();
  // 抬起的腿：膝盖向前上方，脚尖回收
  ctx.strokeStyle='#0b1220';ctx.lineWidth=6.5;
  ctx.beginPath();ctx.moveTo(1,-15);ctx.lineTo(12,-22);ctx.lineTo(15,-28);ctx.stroke();
  ctx.strokeStyle=pants;ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(1,-15);ctx.lineTo(12,-22);ctx.lineTo(15,-28);ctx.stroke();
  ctx.strokeStyle=boot;ctx.lineWidth=4.5;
  ctx.beginPath();ctx.moveTo(15,-28);ctx.lineTo(19,-31);ctx.stroke();
  ctx.restore();
}

// 普攻身体动作：6 个角色各三套起手/收势，连续出拳会切换动作。
function attackPose(ctx, role, a, step=0, ranged=false){
  const s=Math.sin(Math.PI*a);
  if(ranged){
    // 远程也有后坐/沉肩，不是站着不动只飞出一颗子弹。
    ctx.translate(-6*s,1*s);ctx.rotate(-.055*s);ctx.scale(1-.02*s,1+.02*s);
    return;
  }
  if(role===0){
    if(step===0){ctx.translate(12*s,-1*s);ctx.rotate(.12*s);ctx.scale(1+.05*s,1-.04*s)}
    else if(step===1){ctx.translate(7*s,-2*s);ctx.rotate(-.10*s);ctx.scale(1+.03*s,1-.03*s)}
    else{ctx.translate(14*s,-5*s);ctx.rotate(.20*s);ctx.scale(1+.08*s,1-.05*s)}
  }else if(role===1){
    ctx.rotate((step===1?-.42:step===2?.55:.38)*s);
    ctx.translate((step===2?5:3)*s,-(step===2?9:4)*s);
    ctx.scale(1+.04*s,1-.03*s);
  }else if(role===2){
    ctx.translate((step===1?9:11)*s,(step===2?-5:-1)*s);
    ctx.rotate((step===1?-.09:step===2?.20:.11)*s);
    ctx.scale(1+.06*s,1-.04*s);
  }else if(role===3){
    ctx.rotate((step===1?-.70:step===2?.92:.62)*s);
    ctx.translate((step===1?-2:2)*s,-(step===2?11:7)*s);
    ctx.scale(1+.04*s,1-.03*s);
  }else if(role===4){
    ctx.translate((step===1?8:13)*s,-(step===2?4:1)*s);
    ctx.rotate((step===1?-.13:.18)*s);
    ctx.scale(1+.07*s,1-.05*s);
  }else{
    ctx.translate((step===2?13:9)*s,(step===2?-4:-1)*s);
    ctx.rotate((step===1?-.12:.15)*s);
    ctx.scale(1+.05*s,1-.04*s);
  }
}

// 空手普攻用角色色画一条“劲力”肢体：三段动作的拳/掌/肘/腿方向不同。
function drawRoleStrike(role,a,tint,step=0){
  const k=Math.sin(Math.PI*Math.min(1,a));
  if(k<=.02)return;
  ctx.save();
  ctx.strokeStyle=tint;ctx.fillStyle=tint;ctx.lineCap='round';ctx.lineJoin='round';
  const st=LIMB_STYLE[role%LIMB_STYLE.length]||LIMB_STYLE[0];
  const ext=Math.sin(Math.PI*Math.min(1,a*1.15));
  // 先画真正伸出去的手脚：拳套/肤色/裤子，跟着三连段换方向。
  if(role===1||role===3){
    const hipY=-16, kneeX=role===1?16:15, kneeY=role===1?-12:-21;
    const footX=role===1?30:29, footY=role===1?-5:(step===0?-24:step===1?-28:-18);
    const kneePosX=ext*kneeX, kneePosY=hipY+(kneeY-hipY)*ext;
    const footPosX=ext*footX, footPosY=hipY+(footY-hipY)*ext;
    limbSegment(ctx,0,hipY,kneePosX,kneePosY,5,st.cloth);
    limbSegment(ctx,kneePosX,kneePosY,footPosX,footPosY,4.5,st.cloth);
    limbJoint(ctx,footPosX,footPosY,3.2,st.boot);
  }else if(role===2){
    const hy=step===2?-40:(step===1?-33:-29);
    const hx=step===2?22:step===1?27:30;
    limbSegment(ctx,6,-30,6+ext*10, -30+(hy+30)*ext*.5,5,st.cloth);
    limbSegment(ctx,6+ext*10,-30+(hy+30)*ext*.5,ext*hx,-30+(hy+30)*ext,4.5,st.skin);
    limbJoint(ctx,ext*hx,-30+(hy+30)*ext,5.2,st.glove);
  }else if(role===0){
    const hy=step===2?-39:step===1?-22:-30;
    const hx=step===2?25:30;
    limbSegment(ctx,6,-30,6+ext*12,-30+(hy+30)*ext*.5,5,st.cloth);
    limbSegment(ctx,6+ext*12,-30+(hy+30)*ext*.5,ext*hx,-30+(hy+30)*ext,4.5,st.skin);
    limbJoint(ctx,ext*hx,-30+(hy+30)*ext,3.2,st.skin);
  }else if(role===4){
    limbSegment(ctx,4,-28,ext*22,-34,5,st.cloth);
    limbSegment(ctx,ext*22,-34,ext*32,-30,4.5,st.skin);
    limbJoint(ctx,ext*32,-30,4.2,st.glove);
  }else{
    limbSegment(ctx,6,-30,ext*20,-22,5,st.cloth);
    limbSegment(ctx,ext*20,-22,ext*30,-26,4.5,st.skin);
    limbJoint(ctx,ext*30,-26,3.4,st.skin);
  }
  ctx.globalAlpha=.9*k;
  ctx.lineWidth=3.2;
  if(role===0){
    if(step===0){
      ctx.beginPath();ctx.moveTo(10,-29);ctx.lineTo(30,-29);ctx.stroke();
      ctx.beginPath();ctx.arc(32,-29,3.4,0,Math.PI*2);ctx.fill();
    }else if(step===1){
      ctx.beginPath();ctx.arc(21,-25,12,-1.1,1.3);ctx.stroke();
      ctx.beginPath();ctx.arc(31,-25,3.2,0,Math.PI*2);ctx.fill();
    }else{
      ctx.beginPath();ctx.moveTo(8,-18);ctx.lineTo(28,-35);ctx.stroke();
      ctx.beginPath();ctx.arc(31,-37,3.6,0,Math.PI*2);ctx.fill();
    }
  }else if(role===1){
    const lo=step===1?.2:-1.35, hi=step===1?1.55:.55;
    ctx.beginPath();ctx.arc(0,-8,34,lo,hi);ctx.stroke();
    ctx.globalAlpha=.55*k;
    ctx.beginPath();ctx.arc(0,-8,26,lo*.8,hi*.8);ctx.stroke();
  }else if(role===2){
    const high=step===1?-24:-32, low=step===1?-32:-24;
    ctx.beginPath();ctx.moveTo(10,low);ctx.lineTo(step===2?34:27,low-2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(10,high);ctx.lineTo(step===2?31:25,high);ctx.stroke();
  }else if(role===3){
    const start=step===1?.6:-.4, end=step===1?Math.PI*1.9:Math.PI*1.45;
    ctx.beginPath();ctx.arc(0,-6,32,start,end);ctx.stroke();
    ctx.globalAlpha=.6*k;
    ctx.beginPath();ctx.arc(0,-6,23,start*.8,end*.8);ctx.stroke();
  }else if(role===4){
    ctx.globalAlpha=.7*k;
    const off=step===2?14:8;
    ctx.beginPath();ctx.arc(9,-22,off,0,Math.PI*2);ctx.stroke();
    if(step===1){ctx.beginPath();ctx.moveTo(4,-26);ctx.lineTo(34,-26);ctx.stroke()}
  }else{
    if(step===1){
      ctx.beginPath();ctx.moveTo(10,-24);ctx.lineTo(12,-40);ctx.stroke();
      ctx.beginPath();ctx.arc(12,-42,3,0,Math.PI*2);ctx.fill();
    }else{
      ctx.beginPath();ctx.moveTo(11,-30);ctx.lineTo(24,-18);ctx.stroke();
      ctx.globalAlpha=.6*k;ctx.beginPath();ctx.moveTo(4,-34);ctx.lineTo(18,-14);ctx.stroke();
    }
  }
  ctx.restore();
}

// buff 模型：流派层数画成角色色光球，护架/连击/连胜/聚能/见切各有实体形状。
function drawBuffModels(ctx,p,x,y,now,rows,flow){
  if(effectiveLow)return;
  const detail=p.id===player?.id||players.length<=10||(teacher&&showNames());
  if(!detail)return;
  const rf=(staticTables.roleFlow||[])[p.role]||{};
  const tint=rf.color||'#ffd275';
  ctx.save();
  // 流派：一圈角色色光球，层数直接可见。
  if(flow?.stacks){
    for(let i=0;i<flow.stacks;i++){
      const a=now/900+i*Math.PI*2/Math.max(1,flow.stacks);
      const px=x+Math.cos(a)*23, py=y-30+Math.sin(a)*9;
      glow(px,py,8,tint,.45);
      ctx.fillStyle=tint;ctx.globalAlpha=.9;
      ctx.beginPath();ctx.arc(px,py,2.6,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=.35;ctx.strokeStyle=tint;ctx.lineWidth=1;
      ctx.beginPath();ctx.arc(px,py,5,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=.8;ctx.strokeStyle=tint;ctx.lineWidth=1.2;
    circle(x,y+2,21,7);ctx.stroke();
    ctx.globalAlpha=1;
  }
  let slot=0;
  for(const [key,remain,stacks] of rows){
    if(key==='flow')continue;
    const info=buffColors[key]||staticTables.buffs?.[key]||{};
    const c=info.color||'#8cccf7';
    const side=slot%2?1:-1, tier=Math.floor(slot/2);
    const bx=x+side*(27+tier*8), by=y-24-tier*9;
    ctx.globalAlpha=.8;
    ctx.fillStyle=c;ctx.strokeStyle=c;ctx.lineWidth=1.4;
    if(key==='guard'){
      ctx.beginPath();ctx.arc(bx,by,7,Math.PI*.15,Math.PI*.85);ctx.stroke();
      ctx.globalAlpha=.25;ctx.fill();
    }else if(key==='combo'){
      for(let i=0;i<3;i++){const a=now/500+i*2.1;ctx.beginPath();ctx.arc(bx+Math.cos(a)*5,by+Math.sin(a)*4,2.2,0,Math.PI*2);ctx.fill()}
    }else if(key==='streak'){
      ctx.beginPath();ctx.moveTo(bx-6,by+3);ctx.lineTo(bx-4,by-6);ctx.lineTo(bx,by-1);
      ctx.lineTo(bx+4,by-7);ctx.lineTo(bx+6,by+3);ctx.closePath();ctx.fill();
    }else if(key==='charged'||key==='perfect'){
      glow(bx,by,10,c,.5);
      ctx.beginPath();ctx.arc(bx,by,3.6,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=.45;ctx.beginPath();ctx.arc(bx,by,7,0,Math.PI*2);ctx.stroke();
    }else if(key==='momentum'){
      for(let i=0;i<2;i++){ctx.globalAlpha=.55;ctx.beginPath();ctx.arc(bx-4-i*3,by,9+i*4,-1.2,1.1);ctx.stroke()}
    }else{
      glow(bx,by,7,c,.35);
      ctx.globalAlpha=.85;ctx.beginPath();ctx.arc(bx,by,3,0,Math.PI*2);ctx.fill();
    }
    if(stacks>1){
      ctx.globalAlpha=.9;ctx.fillStyle='#fff';ctx.font='700 8px system-ui,sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(stacks),bx,by-10);
    }
    ctx.globalAlpha=1;
    slot++;
    if(slot>=8)break;
  }
  ctx.restore();
}

function sprite(p, now, stacks, colors, glyphs, floats, arms, winfo, cast){
  const v=poses.get(p.id), {x,y}=v;
  if(!p.hp)return;
  const hue=color(p.role), self=p.id===player?.id;
  const detail=self||(teacher&&showNames());
  const levels=stacks.get(p.id)||[];
  const total=levels.reduce((sum,[,count])=>sum+count,0);
  const top=levels.reduce((best,[key,count])=>count>(best?.[1]||0)?[key,count]:best,null)?.[0];
  const buffColor=colors[top]||hue;
  const flashing=(floats||[]).some(f=>f.kind==='buff'&&f.pid===p.id&&now-f.t<350);
  circle(x,y+2,22,5);ctx.fillStyle='#080d16b3';ctx.fill();
  if(self||p.bonus)glow(x,y+2,23,p.bonus?'#ffd481':hue,.75);
  if(total){
    const radius=Math.min(28,22+total)+(flashing?8:0);
    ctx.save();ctx.strokeStyle=buffColor;
    ctx.globalAlpha=(flashing?1:.88)*.22;ctx.lineWidth=7;
    circle(x,y+2,radius+3,(radius+3)*.32);ctx.stroke();
    ctx.globalAlpha=flashing?1:.88;ctx.lineWidth=2.2;
    circle(x,y+2,radius,radius*.32);ctx.stroke();ctx.restore();
  }
  if(p.shield){
    ctx.save();ctx.setLineDash([3,4]);circle(x,y+1,24,7);
    ctx.strokeStyle='#88effe';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
  }
  // 被动光环：身上有 buff 时画一圈对应颜色的虚环，低特效档位下省略。
  const rows=buffMap.get(p.id)||[];
  if(rows.length&&!effectiveLow){
    const info=buffColors[rows[0][0]]||{};
    ctx.save();
    ctx.setLineDash([4,5]);
    ctx.strokeStyle=info.color||'#8cccf7';
    ctx.globalAlpha=.55+.2*Math.sin(now/180);
    ctx.lineWidth=2;
    circle(x,y+1,27,27*.34);ctx.stroke();
    ctx.restore();
  }
  // 三连胜以上：脚下橙色火环 + 余烬，成为场上的“赏金目标”。
  const streakRow=rows.find(([key])=>key==='streak');
  if(streakRow&&streakRow[2]>=3&&!effectiveLow){
    ctx.save();
    glow(x,y+2,28,'#ff9c5c',.55);
    ctx.strokeStyle='#ff9c5c';ctx.globalAlpha=.75;ctx.lineWidth=2;
    circle(x,y+2,26,26*.34);ctx.stroke();
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5+now/700;
      ctx.globalAlpha=.35+.2*Math.sin(now/150+i);
      ctx.fillStyle='#ffd275';
      ctx.beginPath();ctx.arc(x+Math.cos(a)*24,y+3+Math.sin(a)*8-4,1.8,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  const h=self?48:44, img=sprites[p.role];
  const w=img?.naturalWidth?h*img.naturalWidth/img.naturalHeight:36;
  const walk=Math.abs(v.xv)>2||Math.abs(p.y-v.y)>2?Math.sin(now/60)*2:0;
  const arm=arms.get(p.id)||['',0], weapon=arm[0];
  const skin=(winfo.skins||{})[weapon];
  const unarmedNow=!skin||(skin.kind==='ranged'&&Number(arm[1])<=0);
  ctx.save();ctx.translate(Math.round(x),Math.round(y+walk));ctx.scale(p.facing,1);
  ctx.imageSmoothingEnabled=false;
  // 出场：从上方落入 + 由小放大，和角色专属登场特效一起播。
  const spawnAge=now-(v.spawnAt||0);
  if(v.spawnAt&&spawnAge>=0&&spawnAge<620&&!effectiveLow){
    const a=Math.min(1,spawnAge/620), ease=1-Math.pow(1-a,3);
    ctx.globalAlpha=.35+.65*ease;
    ctx.translate(0,-(1-ease)*26);
    const sc=.86+.14*ease;
    ctx.scale(sc,sc);
  }
  // 受击后短促抖动；站立时轻微呼吸，让原角色看起来是活的。
  const hitAge=now-(v.hitAt||0);
  if(v.hitAt&&hitAge>=0&&hitAge<160)ctx.translate(Math.sin(now/16+p.id)*2.2,0);
  if(!walk&&!effectiveLow)ctx.translate(0,Math.round(Math.sin(now/650+p.id)*.8));
  const swing=v.swing||0, step=v.attackStep||0;
  const rangedNow=!!skin&&skin.kind==='ranged'&&!unarmedNow;
  // 原角色本体 + 动作：普攻靠身体前压/转身/起跳和残影，施法用专门姿态。
  if(!cast&&swing>0)attackPose(ctx,p.role,1-swing,step,rangedNow);
  // 普攻残影：不换模型，只把原角色在身后拖两层，动作会明显有速度。
  if(!cast&&swing>0&&!effectiveLow&&img?.naturalWidth){
    const p=1-swing;
    for(let i=1;i<=2;i++){
      ctx.save();
      ctx.globalAlpha=(.16-.04*i)*(1-p*.4);
      ctx.translate(-i*8*p,-i*1.4*p);
      ctx.rotate((step===1?-1:1)*.04*i*p);
      ctx.drawImage(img,-w/2,-h,w,h);
      ctx.restore();
    }
  }
  // 施法动作：先套姿态变换，再画残影、本体与手持武器，三者一起动。
  const pose=cast?castPose(ctx,cast.fx,cast.t):null;
  if(pose&&pose.echo&&img?.naturalWidth&&!effectiveLow){
    for(let i=pose.echo;i>=1;i--){
      ctx.save();ctx.globalAlpha=.10+.04*(pose.echo-i);
      ctx.drawImage(img,-w/2-i*9,-h,w,h);ctx.restore();
    }
  }
  if(pose&&pose.legs&&img?.naturalWidth){
    // 金鸡独立：只藏下半身，原角色的上半身完整保留。
    ctx.save();ctx.beginPath();ctx.rect(-w/2-10,-h-6,w+20,h-12);ctx.clip();
    ctx.drawImage(img,-w/2,-h,w,h);ctx.restore();
    ctx.save();ctx.scale(h/48,h/48);drawCraneLegs(p.role);ctx.restore();
  }else if(img?.naturalWidth)ctx.drawImage(img,-w/2,-h,w,h);
  else{ctx.fillStyle=hue;ctx.fillRect(-12,-33,24,26);}
  // 受击白闪：只用原图的白色剪影，不改变模型本身。
  if(img?.naturalWidth&&v.hitAt&&hitAge<110&&!effectiveLow){
    ctx.save();
    ctx.globalAlpha=.58*(1-hitAge/110);
    ctx.filter='brightness(0) invert(1)';
    ctx.drawImage(img,-w/2,-h,w,h);
    ctx.filter='none';
    ctx.restore();
  }
  // 手持武器：原角色握着武器挥动；施法时也跟着抬手。
  if(skin){
    const rf=(staticTables.roleFlow||[])[p.role]||{};
    const flow=flowMap.get(p.id);
    const favored=(rf.favored||[]).includes(weapon);
    if(favored||flow?.stacks){
      // 适配武器 / 流派层数：武器模型外发光 + 角色色粒子。
      ctx.save();
      ctx.globalAlpha=.55;
      glow(w*.30,-h*.52+walk*.25,14,rf.color||hue,.5);
      for(let i=0;i<3;i++){
        const a=now/500+i*2.1;
        ctx.globalAlpha=.65;ctx.fillStyle=rf.color||hue;
        ctx.beginPath();ctx.arc(w*.30+Math.cos(a)*11,-h*.52+Math.sin(a)*7,1.8,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }
    const castSwing=cast&&skin.kind==='melee'&&cast.t<.5?1-cast.t/.5:0;
    drawWeaponArm(w,h,walk,p.role,skin);
    handWeapon(now,skin,Math.max(swing,castSwing),w,h,walk,step);
  }
  ctx.restore();
  drawBuffModels(ctx,p,x,y,now,rows,flowMap.get(p.id));
  // 头顶三行：血条+数字 / 攻击力 / 武器弹药与强化图标，字号 10px、行距 11。
  // 手机端自己的血条改画在脚下，避免出生在场地顶端时被 HUD 挡住。
  const mobileSelf=touchView&&self;
  const base=y-h-40, barBase=mobileSelf?y+6:base;
  const ceiling=Math.max(1,p.maxHp||100), ratio=Math.max(0,Math.min(1,p.hp/ceiling));
  ctx.fillStyle='#0a111d';ctx.fillRect(x-17,barBase+2,34,6);
  ctx.fillStyle=hue;ctx.fillRect(x-16,barBase+3,32*ratio,4);
  ctx.fillStyle='#10192b';ctx.fillRect(x-37,barBase,17,16);
  ctx.fillStyle=color(p.team-1);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 12px "Microsoft YaHei",sans-serif';
  ctx.fillText(String(p.team),x-28.5,barBase+8);
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='700 10px "Microsoft YaHei",sans-serif';
  ctx.fillStyle=ratio>.6?'#d9f4ff':ratio>=.3?'#ffd275':'#ff8c79';
  ctx.fillText(String(p.hp),x+21,barBase+5);
  if(detail&&!mobileSelf){
    ctx.fillStyle='#e7f1ff';ctx.fillText('攻 '+p.dmg,x-17,base+19);
  }
  let gear='—';
  if(weapon){
    const mag=Math.max(winfo.mag?.[weapon]||0,Number(arm[1])||0);
    const passive=(winfo.passives?.[weapon]||{}).name||'';
    gear=(winfo.names?.[weapon]||weapon)+(mag?' '+arm[1]+'/'+mag:'')
      +(passive?' · '+passive:'');
  }
  if(!mobileSelf){
    ctx.fillStyle=weapon?'#ffd275':'#90a5c0';ctx.fillText(gear,x-17,detail?base+30:base+19);
  }
  if(detail&&!mobileSelf){
    const shown=levels.slice(0,6), iconW=14, start=x+26;
    shown.forEach(([key,count],i)=>{
      const cx=start+i*iconW, cy=base+32, fill=colors[key]||hue;
      ctx.beginPath();ctx.arc(cx,cy,6,0,Math.PI*2);
      ctx.fillStyle=fill;ctx.globalAlpha=.92;ctx.fill();ctx.globalAlpha=1;
      ctx.fillStyle='#0b1220';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='700 9px "Microsoft YaHei",sans-serif';ctx.fillText(glyphs?.[key]||'·',cx,cy+.5);
      if(count>1){
        ctx.fillStyle='#0b1220';ctx.beginPath();ctx.arc(cx+5,cy+5,4.5,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#fff';ctx.font='700 8px system-ui,sans-serif';ctx.fillText(String(count),cx+5,cy+5.5);
      }
    });
  }
  if(detail){
    const nameY=mobileSelf?y+27:y+8;
    ctx.textAlign='center';ctx.textBaseline='top';ctx.font='700 13px "Microsoft YaHei",sans-serif';
    let wide=nameWidth.get(p.id);
    if(wide===undefined){wide=ctx.measureText(p.name).width+8;nameWidth.set(p.id,wide)}
    ctx.fillStyle='#10192bea';ctx.fillRect(x-wide/2,nameY,wide,17);
    ctx.fillStyle='#edf6ff';ctx.fillText(p.name,x,nameY+1);
  }
}

function drawFloats(now, floats){
  for(const f of floats){
    const life=f.kind==='buff'?1.2:.7, age=(now-f.t)/1000;
    if(age<0||age>=life)continue;
    const text=f.kind==='buff'?f.text:'-'+f.amount;
    ctx.save();ctx.globalAlpha=1-age/life;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font=f.kind==='buff'?'700 13px "Microsoft YaHei",sans-serif':'700 15px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';ctx.strokeText(text,f.x,f.y-22-28*age/life);
    ctx.fillStyle=f.color;ctx.fillText(text,f.x,f.y-22-28*age/life);
    ctx.restore();
  }
}

// 角色徽记：每个角色的技能外面都叠一层自己的“门派纹章”，
// 即使没有流派层数，技能也能看出是谁放的。
function drawRoleSigil(role, t, tint) {
  ctx.save();
  ctx.globalAlpha = (1 - t) * .32;
  ctx.strokeStyle = tint;
  ctx.fillStyle = tint;
  ctx.lineWidth = 2;
  const grow = 1 + t * .6;
  ctx.scale(grow, grow);
  if (role === 0) {
    ctx.beginPath(); ctx.arc(0, 0, 32, -.8, .8); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 32, Math.PI - .8, Math.PI + .8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-32, 0); ctx.quadraticCurveTo(0, 8, 32, 0); ctx.stroke();
  } else if (role === 1) {
    ctx.beginPath(); ctx.moveTo(-30, -14);
    ctx.bezierCurveTo(-6, -34, 18, 18, 30, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-24, 8);
    ctx.bezierCurveTo(-4, 28, 16, -12, 24, 12); ctx.stroke();
  } else if (role === 2) {
    ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3 + .3;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36); ctx.stroke();
    }
  } else if (role === 3) {
    ctx.beginPath(); ctx.arc(0, 0, 30, -1.8, 1.1); ctx.stroke();
    ctx.beginPath(); ctx.arc(6, -4, 18, -1.4, 1.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-22, 18); ctx.quadraticCurveTo(0, 30, 22, 18); ctx.stroke();
  } else if (role === 4) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 38); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 24, 0, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .3;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34); ctx.stroke();
    }
  }
  ctx.restore();
}

// t 为 0→1 的进度；tint 与 label 都来自服务端技能表。
function drawSkillFx(fx,t,tint,label){
  const isUlt=fx.startsWith('ult_');
  ctx.save();
  // 技能特效整体放大：普通技能 1.5 倍、终极技 1.85 倍，半径接近角色体型的 2–3 倍，
  // 30 人场面里也能一眼看到谁放了什么。
  ctx.scale(isUlt?1.85:1.5,isUlt?1.85:1.5);
  ctx.globalAlpha=1-Math.min(1,t*1.35);
  ctx.strokeStyle=tint;ctx.fillStyle=tint;
  const grow=10+t*(isUlt?78:60);
  // 通用起手冲击波 + 放射线：不管哪个技能，都有「出手了」的第一帧。
  ctx.save();
  ctx.globalAlpha=(1-t)*.7;
  ctx.lineWidth=3;
  circle(0,0,grow*1.02,grow*.58);ctx.stroke();
  if(t<.22){
    ctx.globalAlpha=(1-t/.22)*.9;ctx.lineWidth=2.5;
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5+.2, r0=grow*.55, r1=r0+14;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0*.6);
      ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1*.6);ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha=1-Math.min(1,t*1.35);
  if(fx==='chain_kick'){
    // 连环腿：三段前踢腿影 + 命中爆点
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.22);
      const ox=t*(24+i*26), lift=-10-i*4;
      ctx.lineWidth=6-i*1.4;
      ctx.beginPath();ctx.moveTo(ox-16,lift);ctx.lineTo(ox+14,lift-4);ctx.stroke();
      ctx.beginPath();ctx.arc(ox+16,lift-6,7-i,0,Math.PI*2);ctx.stroke();
    }
  }else if(fx==='listen'){
    // 听劲：护体双环 + 上升治疗光点 + 十字
    ctx.lineWidth=3;
    circle(0,0,grow*.72,grow*.72*.62);ctx.stroke();
    ctx.globalAlpha=(1-t)*.7;
    circle(0,0,grow*.45,grow*.45*.62);ctx.stroke();
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+t, r=grow*.55;
      ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r*.6-t*26,2.4,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=(1-t)*.9;ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(0,-grow*.28);ctx.lineTo(0,grow*.16);ctx.stroke();
    ctx.beginPath();ctx.moveTo(-grow*.22,-grow*.06);ctx.lineTo(grow*.22,-grow*.06);ctx.stroke();
  }else if(fx==='spin_slash'){
    // 旋身斩：整圈剑风 + 四道旋转刃光
    ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,grow*.78,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=(1-t)*.65;ctx.lineWidth=2;
    circle(0,0,grow*.55,grow*.55*.62);ctx.stroke();
    ctx.globalAlpha=1-t;ctx.save();ctx.rotate(t*9);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*grow*.32,Math.sin(a)*grow*.22);
      ctx.lineTo(Math.cos(a)*grow*.92,Math.sin(a)*grow*.62);ctx.stroke();
    }
    ctx.restore();
  }else if(fx==='decoy'){
    // 假身：三重残影 + 烟雾
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.25);
      ctx.lineWidth=2.5;
      circle(-t*76+i*12*t,0,10+i*3,(14+i*3)*.6);ctx.stroke();
    }
    ctx.globalAlpha=(1-t)*.5;
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5;
      ctx.beginPath();ctx.arc(Math.cos(a)*22-t*40,Math.sin(a)*14,5+8*t,0,Math.PI*2);ctx.fill();
    }
  }else if(fx==='triple_fist'){
    // 组合拳：三只递进拳影 + 冲击波
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.2);
      const off=grow*.3+i*13;
      ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(off,-6,9+i*4,-1.1,1.1);ctx.stroke();
      ctx.beginPath();ctx.arc(off+6,-6,3.5,0,Math.PI*2);ctx.fill();
    }
  }else if(fx==='sway'){
    // 摇闪：S 形闪身轨迹 + 叶片
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(-grow,0);
    ctx.bezierCurveTo(-grow*.4,-24*t,grow*.3,24*t,grow*.8,0);ctx.stroke();
    ctx.globalAlpha=(1-t)*.8;
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+t*2;
      ctx.beginPath();ctx.arc(Math.cos(a)*grow*.5,Math.sin(a)*grow*.3,3,0,Math.PI*2);ctx.fill();
    }
  }else if(fx==='roundhouse'){
    // 回旋踢：大弧腿影 + 新月刃
    ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,0,grow*.85,-1.5,1.4);ctx.stroke();
    ctx.globalAlpha=(1-t)*.7;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,grow*.55,-1.2,1.1);ctx.stroke();
    ctx.globalAlpha=1-t;
    ctx.beginPath();ctx.arc(grow*.9,0,grow*.35,-.8,.8);ctx.stroke();
  }else if(fx==='crane'){
    // 金鸡独立：金色光柱 + 展翅弧
    ctx.globalAlpha=(1-t)*.55;ctx.fillStyle=tint;
    ctx.fillRect(-7,-grow*1.9,14,grow*1.9);
    ctx.globalAlpha=1-t;ctx.lineWidth=3.5;
    for(const sgn of [-1,1]){
      ctx.beginPath();ctx.arc(0,-grow*.2,grow*.7,-1.1*sgn+.2,1.1*sgn-.2,sgn<0);ctx.stroke();
    }
    circle(0,0,grow*.4,grow*.4*.4);ctx.stroke();
  }else if(fx==='pounce'){
    // 飞身扑击：速度线 + 落地冲击环
    ctx.lineWidth=3;
    for(const dy of [-11,0,11]){
      ctx.beginPath();ctx.moveTo(-grow*1.8,dy);ctx.lineTo(grow*.4,dy*(1-t*.5));ctx.stroke();
    }
    ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(0,6,grow*.9,grow*.9*.34,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle=tint;
    ctx.beginPath();ctx.moveTo(grow*.95,0);ctx.lineTo(grow*.45,-12);ctx.lineTo(grow*.45,12);ctx.closePath();ctx.fill();
  }else if(fx==='grapple'){
    // 锁技：地面锁链 + 同心锁圈
    ctx.lineWidth=2.5;
    for(const r of [grow*.45,grow*.75]){circle(0,0,r,r*.42);ctx.stroke()}
    ctx.lineWidth=3;
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+t;
      const r0=grow*.35,r1=grow*.75;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0*.42);
      ctx.lineTo(Math.cos(a+.3)*r1,Math.sin(a+.3)*r1*.42);ctx.stroke();
    }
  }else if(fx==='elbow'){
    // 肘击：贴身爆点 + 放射短线
    ctx.lineWidth=4;ctx.beginPath();ctx.arc(grow*.35,0,grow*.32,-1.2,1.2);ctx.stroke();
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7;
      ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*grow*.45,Math.sin(a)*grow*.45);
      ctx.lineTo(Math.cos(a)*grow*.8,Math.sin(a)*grow*.8);ctx.stroke();
    }
  }else if(fx==='low_sweep'){
    // 扫腿：贴地大弧 + 尘土
    ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,6,grow*.85,-Math.PI*.95,Math.PI*.2);ctx.stroke();
    ctx.globalAlpha=(1-t)*.5;
    for(let i=0;i<5;i++){
      ctx.beginPath();ctx.arc(-grow*.4+i*12,-4+t*6,4+6*t,0,Math.PI*2);ctx.fill();
    }
  }else if(fx==='ult_dragon'){
    // 龙形百裂：三道龙形冲击 + 连续爪痕
    ctx.lineWidth=5;
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.22);
      const off=t*(40+i*30);
      ctx.beginPath();
      ctx.moveTo(-60+off,-18+i*14);
      ctx.bezierCurveTo(-20+off,-40+i*14,20+off,8+i*14,70+off,-8+i*14);ctx.stroke();
    }
    ctx.globalAlpha=(1-t)*.8;ctx.lineWidth=3;
    for(let i=0;i<4;i++){
      ctx.beginPath();ctx.moveTo(20+i*10,-22);ctx.lineTo(34+i*10,22);ctx.stroke();
    }
  }else if(fx==='ult_serpent'){
    // 幻步千杀：四道错位残影交叉斩
    for(let i=0;i<4;i++){
      ctx.globalAlpha=(1-t)*(1-i*.18);
      ctx.save();ctx.rotate(-.6+i*.4);ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(0,0,20+i*8+t*30,-.9,.9);ctx.stroke();ctx.restore();
    }
  }else if(fx==='ult_storm'){
    // 铁拳风暴：多圈拳风冲击波
    for(let i=0;i<4;i++){
      ctx.globalAlpha=(1-t)*(1-i*.2);ctx.lineWidth=6-i;
      circle(0,0,12+i*14+t*22,(12+i*14+t*22)*.45);ctx.stroke();
    }
    ctx.globalAlpha=(1-t)*.8;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      ctx.beginPath();ctx.arc(Math.cos(a)*34,Math.sin(a)*18,6,0,Math.PI*2);ctx.fill();
    }
  }else if(fx==='ult_moon'){
    // 月轮回旋：大月牙 + 外圈轨道
    ctx.globalAlpha=(1-t);ctx.lineWidth=10;
    ctx.beginPath();ctx.arc(0,0,44+t*20,-1.9,.5);ctx.stroke();
    ctx.globalAlpha=(1-t)*.6;ctx.lineWidth=3;
    circle(0,0,64+t*18,(64+t*18)*.5);ctx.stroke();
    ctx.globalAlpha=(1-t)*.9;
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5+t*2;
      ctx.beginPath();ctx.arc(Math.cos(a)*58,Math.sin(a)*26,2.5,0,Math.PI*2);ctx.fill();
    }
  }else if(fx==='ult_quake'){
    // 地震坐击：地面裂纹 + 碎石飞溅
    ctx.lineWidth=4;
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7;
      ctx.beginPath();ctx.moveTo(0,0);
      ctx.lineTo(Math.cos(a)*(30+t*50),Math.sin(a)*(14+t*22));ctx.stroke();
    }
    ctx.globalAlpha=(1-t)*.8;
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7+.4;
      ctx.fillRect(Math.cos(a)*(34+t*52)-3,Math.sin(a)*(16+t*24)-3,6,6);
    }
  }else if(fx==='ult_eight'){
    // 八臂泰拳：八道放射拳影 + 旋转气浪
    ctx.save();ctx.rotate(t*3);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      ctx.globalAlpha=(1-t)*.9;ctx.lineWidth=5;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*16,Math.sin(a)*10);
      ctx.lineTo(Math.cos(a)*(46+t*20),Math.sin(a)*(26+t*12));ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha=(1-t)*.5;ctx.lineWidth=3;
    circle(0,0,30+t*40,(30+t*40)*.5);ctx.stroke();
  }else{
    // 兜底：通用冲击环
    ctx.lineWidth=4;circle(0,0,grow*.7,grow*.7*.4);ctx.stroke();
  }
  ctx.restore();
}

// 技能名画在角色右侧，避开头顶的血条/攻击力/武器三行，也不会盖住施法动作。
function drawSkillLabel(t,tint,label){
  if(!label)return;
  ctx.save();
  const alpha=1-Math.min(1,t*1.7);
  ctx.globalAlpha=alpha;
  ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.font='700 16px "Microsoft YaHei",sans-serif';
  const wide=ctx.measureText(label).width+18;
  const bx=46, by=-22;
  ctx.strokeStyle=tint;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(10,-30);ctx.lineTo(bx-2,by+11);ctx.stroke();
  ctx.fillStyle='#0b1220e6';
  if(ctx.roundRect){
    ctx.beginPath();ctx.roundRect(bx,by,wide,23,6);ctx.fill();
  }else ctx.fillRect(bx,by,wide,23);
  ctx.strokeStyle=tint+'88';ctx.lineWidth=1.2;
  if(ctx.roundRect){
    ctx.beginPath();ctx.roundRect(bx,by,wide,23,6);ctx.stroke();
  }
  ctx.fillStyle=tint;ctx.fillText(label,bx+9,by+12);
  ctx.restore();
}

// 空手普攻：6 个角色 6 种形状，颜色一律取角色色（不是武器色）。
// 每个角色的普攻用一套独立的“打击形状”：拳、掌刀、双刺、月轮、铁山、肘膝。
// 重点是实心冲击 + 白色核心 + 速度线 + 地面尘，不再只画几根细弧线。
function _fxStar(x, y, r, tint, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, '#fff7d6');
  g.addColorStop(.28, tint);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff1c2'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .22;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * .45, y + Math.sin(a) * r * .45);
    ctx.lineTo(x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25);
    ctx.stroke();
  }
  ctx.restore();
}
function _fxDust(fx, tint, alpha, count = 5) {
  ctx.save();
  ctx.fillStyle = tint; ctx.globalAlpha = alpha * .45;
  for (let i = 0; i < count; i++) {
    const a = -.2 - i * .18, r = 14 + i * 7 + fx * 18;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, 2 + Math.sin(a) * 5, 2.4 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawRoleAttackFx(role,t,tint,step=0){
  ctx.save();
  if(step===1)ctx.rotate(-.16);
  else if(step===2){ctx.rotate(.13);ctx.scale(1.10,1.10)}
  ctx.scale(.82,.82);
  const fade=crowdAlpha*(1-t), p=1-t;
  const fx=44+24*p;
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.globalAlpha=fade;
  if(role===0){
    // 寸拳：两道实心拳风 + 正面冲击星
    for(const off of [-6,5]){
      ctx.fillStyle=tint;
      ctx.globalAlpha=fade*.48;
      ctx.beginPath();
      ctx.moveTo(6,off-5); ctx.lineTo(fx,off-2); ctx.lineTo(fx+10,off+1);
      ctx.lineTo(fx,off+4); ctx.lineTo(6,off+6); ctx.closePath(); ctx.fill();
      ctx.globalAlpha=fade*.9;ctx.fillStyle='#fff3d0';
      ctx.beginPath();ctx.arc(fx,off,3.2,0,Math.PI*2);ctx.fill();
    }
    _fxStar(fx+8,0,11+7*p,tint,fade);
    _fxDust(fx,tint,fade,4);
  }else if(role===1){
    // 掌刀：实心新月，边缘高光，前缘有白色切面
    const outer=50+28*p, inner=27+18*p;
    ctx.globalAlpha=fade*.38;ctx.fillStyle=tint;
    ctx.beginPath();
    ctx.arc(0,0,outer,-1.05,.95);
    ctx.arc(0,0,inner,.8,-.9,true);
    ctx.closePath();ctx.fill();
    ctx.globalAlpha=fade*.95;ctx.strokeStyle='#fff1c2';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,outer,-1.0,.9);ctx.stroke();
    ctx.globalAlpha=fade*.8;ctx.strokeStyle=tint;ctx.lineWidth=2;
    for(const a of [-.8,-.45,-.1,.25,.6]){
      const r0=inner-8,r1=outer-2;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0);
      ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1);ctx.stroke();
    }
    _fxStar(Math.cos(.25)*outer,Math.sin(.25)*outer,10,tint,fade);
    _fxDust(fx,tint,fade,5);
  }else if(role===2){
    // 双刺拳：一高一低两枚拳套 + 交叉速度线
    for(const [yy,rr] of [[-10,9],[8,8]]){
      ctx.globalAlpha=fade*.6;ctx.fillStyle=tint;
      ctx.beginPath();ctx.arc(fx-4,yy,rr+3*p,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=fade;ctx.fillStyle='#fff3d0';
      ctx.beginPath();ctx.arc(fx-4,yy,rr*.42,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=fade*.55;ctx.strokeStyle=tint;ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(8,yy+6);ctx.lineTo(fx-8,yy+2);ctx.stroke();
    }
    _fxStar(fx+8,-12,9,tint,fade*.9);
    _fxStar(fx+8,10,8,tint,fade*.8);
    _fxDust(fx,tint,fade,5);
  }else if(role===3){
    // 月轮扫：一圈实心月牙 + 外围尘环
    const r=44+26*p;
    ctx.globalAlpha=fade*.28;ctx.fillStyle=tint;
    ctx.beginPath();ctx.ellipse(0,0,r+16,(r+16)*.5,0,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=fade*.85;ctx.strokeStyle=tint;ctx.lineWidth=8;
    ctx.beginPath();ctx.ellipse(0,0,r,r*.5,0,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=fade;ctx.strokeStyle='#fff3d0';ctx.lineWidth=2.4;
    ctx.beginPath();ctx.ellipse(0,0,r,r*.5,0,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<5;i++){
      const a=t*3+i*Math.PI*2/5;
      ctx.globalAlpha=fade*.6;
      ctx.beginPath();ctx.arc(Math.cos(a)*(r+12),Math.sin(a)*(r+12)*.5,3,0,Math.PI*2);ctx.fill();
    }
    _fxStar(r+6,0,10,tint,fade);
    _fxDust(r,tint,fade,6);
  }else if(role===4){
    // 铁山靠：椭圆冲击波 + 碎屑
    const r=40+30*p;
    const g=ctx.createRadialGradient(0,0,4,0,0,r);
    g.addColorStop(0,'rgba(255,247,214,.45)');
    g.addColorStop(.45,'rgba(255,255,255,.12)');
    g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.globalAlpha=fade*.9;
    ctx.beginPath();ctx.ellipse(0,0,r,r*.62,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=tint;ctx.lineWidth=6;ctx.globalAlpha=fade*.9;
    ctx.beginPath();ctx.ellipse(0,0,r,r*.62,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle=tint;ctx.globalAlpha=fade*.75;
    for(let i=0;i<10;i++){
      const a=i*Math.PI*2/10+.2, rr=r*(.75+ .15*(i%2));
      const x=Math.cos(a)*rr, y=Math.sin(a)*rr*.6;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+5,y-3);ctx.lineTo(x+3,y+4);ctx.closePath();ctx.fill();
    }
    _fxStar(fx,0,12,tint,fade);
    _fxDust(fx,tint,fade,7);
  }else{
    // 肘膝连击：重型对角冲击 + 交叉打击
    const r=34+26*p;
    ctx.globalAlpha=fade*.5;ctx.fillStyle=tint;
    ctx.beginPath();
    ctx.moveTo(4,-8);ctx.lineTo(20,-34);ctx.lineTo(fx,-16);ctx.lineTo(fx,18);ctx.lineTo(16,8);ctx.closePath();ctx.fill();
    ctx.globalAlpha=fade;ctx.strokeStyle='#fff3d0';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(6,-4);ctx.lineTo(fx,-14);ctx.stroke();
    ctx.beginPath();ctx.moveTo(8,6);ctx.lineTo(fx-4,18);ctx.stroke();
    _fxStar(fx,0,12,tint,fade);
    _fxStar(fx-8,-16,6,tint,fade*.7);
    _fxDust(fx,tint,fade,5);
  }
  ctx.globalAlpha=1;
  ctx.restore();
}
function drawAttackFx(weapon,t,step=0){
  const skin=(staticTables.weapons?.skins||{})[weapon]||{};
  const tint=skin.tint||'#ffe9a9';
  const fade=crowdAlpha*(1-t);
  ctx.save();
  if(step===1)ctx.rotate(-.18);
  else if(step===2){ctx.rotate(.16);ctx.scale(1.1,1.1)}
  ctx.strokeStyle=tint;ctx.fillStyle=tint;ctx.lineCap='round';ctx.lineJoin='round';
  const grow=1+(1-t)*.5;
  if(weapon==='sword'){
    ctx.globalAlpha=fade;
    for(const [r,w,o] of [[44,6,0],[36,3,.35]]){
      ctx.lineWidth=w;ctx.beginPath();ctx.arc(0,0,r*grow,-1.05+o,.95+o);ctx.stroke();
    }
    ctx.fillStyle='#ffffff';ctx.globalAlpha=fade*.9;
    ctx.beginPath();ctx.arc(46*grow,0,2.5,0,Math.PI*2);ctx.fill();
  }else if(weapon==='dagger'){
    ctx.globalAlpha=fade;ctx.lineWidth=3.5;
    ctx.beginPath();ctx.arc(6,0,26,-.85,.35);ctx.stroke();
    ctx.beginPath();ctx.arc(14,0,30,-.5,.7);ctx.stroke();
  }else if(weapon==='staff'){
    ctx.globalAlpha=fade;ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,48*grow,-1.35,1.2);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,48*grow,-1.35,1.2);ctx.stroke();
    ctx.fillStyle=tint;ctx.beginPath();ctx.arc(46*grow,0,3.5,0,Math.PI*2);ctx.fill();
  }else if(weapon==='spear'){
    ctx.globalAlpha=fade;ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(70*grow,0);ctx.stroke();
    ctx.beginPath();ctx.moveTo(76*grow,0);ctx.lineTo(62*grow,-7);ctx.lineTo(62*grow,7);
    ctx.closePath();ctx.fill();
    ctx.globalAlpha=fade*.5;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(30,-9);ctx.lineTo(58,-9);ctx.stroke();
  }else if(weapon==='hammer'){
    ctx.globalAlpha=fade*.55;ctx.lineWidth=7;
    ctx.beginPath();ctx.ellipse(0,0,26+26*(1-t),18+18*(1-t),0,0,Math.PI*2);ctx.stroke();
    ctx.globalAlpha=fade;ctx.lineWidth=3;
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*20,Math.sin(a)*12);
      ctx.lineTo(Math.cos(a)*(40+20*(1-t)),Math.sin(a)*(24+12*(1-t)));ctx.stroke();
    }
  }else if(weapon==='axe'){
    ctx.globalAlpha=fade;
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,52*grow,-1.1,.9);ctx.closePath();
    ctx.globalAlpha=fade*.35;ctx.fill();
    ctx.globalAlpha=fade;ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,0,52*grow,-1.1,.9);ctx.stroke();
  }else if(weapon==='javelin'){
    ctx.globalAlpha=fade;ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(84*grow,0);ctx.stroke();
    ctx.globalAlpha=fade*.6;ctx.lineWidth=2;
    for(let i=0;i<4;i++){
      ctx.beginPath();ctx.moveTo(10+i*14,-4);ctx.lineTo(2+i*14,-10);ctx.stroke();
    }
  }else if(weapon==='bow'){
    ctx.globalAlpha=fade;ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(66*grow,0);ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-12,0);ctx.stroke();
    ctx.globalAlpha=fade*.7;
    for(const dy of [-4,0,4]){ctx.beginPath();ctx.moveTo(66*grow,0);ctx.lineTo(58*grow,dy);ctx.stroke()}
  }else if(weapon==='crossbow'){
    ctx.globalAlpha=fade;ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(74*grow,0);ctx.stroke();
    ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(58,0);ctx.lineTo(70,-8);ctx.stroke();
    ctx.beginPath();ctx.moveTo(58,0);ctx.lineTo(70,8);ctx.stroke();
  }else if(weapon==='sling'){
    ctx.globalAlpha=fade*.8;ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(0,0);
    ctx.quadraticCurveTo(34,34*(1-t)-10,68*grow,0);ctx.stroke();
    ctx.globalAlpha=fade*.5;
    for(let i=0;i<4;i++){
      ctx.beginPath();ctx.arc(20+i*12,8+6*(1-t),3+3*t,0,Math.PI*2);ctx.fill();
    }
  }else if(weapon==='dart'){
    ctx.globalAlpha=fade;
    for(let i=0;i<3;i++){
      const px=16+i*16;
      ctx.beginPath();ctx.moveTo(px+8,0);ctx.lineTo(px,-6);ctx.lineTo(px-8,0);
      ctx.lineTo(px,6);ctx.closePath();ctx.fill();
    }
  }else if(weapon==='shuriken'){
    ctx.globalAlpha=fade;ctx.translate(30,0);ctx.rotate(t*7);
    ctx.beginPath();
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, r=i%2?7:18;
      const px=Math.cos(a)*r, py=Math.sin(a)*r;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    }
    ctx.closePath();ctx.fill();
  }else{
    ctx.globalAlpha=fade;ctx.lineWidth=6;
    ctx.beginPath();ctx.arc(0,0,42,-1.15,.95);ctx.stroke();
  }
  ctx.globalAlpha=1;
  ctx.restore();
}

// 每条被动一套专属触发特效：轨道、尖刺、锁链、裂纹、金色光柱……
const BUFF_SHAPES={momentum:'orbit',finisher:'burst',riposte:'flash',guard:'shield',
  rhythm3:'quake',afterglow:'wave',dance:'petals',thorns:'spikes',unyielding:'shield',
  clinch:'chain',steadfast:'shield',stillair:'wave',lightfoot:'speed',shuriken_h:'speed',
  sunder:'crack',gale:'speed',soften:'ring',swordsong:'blade',mirage:'echo',flurry:'fists',
  regen:'plus',breaker:'crack',golden:'pillar',rush:'chevron',suppress:'chain',
  stagger:'stars',lowcut:'sweep',snakeeye:'speed',
  combo:'blades',streak:'crown',perfect:'cross',charged:'core',flow:'flow'};
function drawBuffFx(key,t,tint){
  const shape=BUFF_SHAPES[key]||'ring';
  ctx.strokeStyle=tint;ctx.fillStyle=tint;ctx.lineCap='round';
  const grow=1-t;
  if(shape==='orbit'){
    ctx.lineWidth=2;
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3+t*4, r=20+10*t;
      ctx.globalAlpha=(1-t)*.9;
      ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r*.5-14*t,3,0,Math.PI*2);ctx.fill();
    }
  }else if(shape==='burst'){
    ctx.lineWidth=3;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, r0=8+t*16,r1=r0+10+10*t;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0);
      ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1);ctx.stroke();
    }
  }else if(shape==='flash'){
    ctx.lineWidth=3;
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.3);
      ctx.beginPath();ctx.arc(-10-i*10,0,14+i*5,-1,1);ctx.stroke();
    }
  }else if(shape==='shield'){
    ctx.lineWidth=2.5;
    ctx.beginPath();
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3-Math.PI/2, r=22+6*t;
      const px=Math.cos(a)*r, py=Math.sin(a)*r*.75;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    }
    ctx.closePath();ctx.stroke();
  }else if(shape==='quake'){
    ctx.lineWidth=3;
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+Math.PI/4;
      ctx.beginPath();ctx.moveTo(0,0);
      ctx.lineTo(Math.cos(a)*(24+i*6)*(1+t),Math.sin(a)*(10+i*3)*(1+t));ctx.stroke();
    }
  }else if(shape==='wave'){
    ctx.lineWidth=2.5;
    for(const off of [0,8,16]){
      ctx.globalAlpha=(1-t)*.8;
      ctx.beginPath();ctx.arc(0,off*.3,16+off+t*26,(Math.PI*.85),(Math.PI*2.15));ctx.stroke();
    }
  }else if(shape==='petals'){
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5+t*2, r=14+t*22;
      ctx.globalAlpha=(1-t)*.9;
      ctx.beginPath();ctx.ellipse(Math.cos(a)*r,Math.sin(a)*r*.5,4,2,a,0,Math.PI*2);ctx.fill();
    }
  }else if(shape==='spikes'){
    ctx.lineWidth=3;
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7, r0=10+t*6,r1=r0+12+12*t;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0*.6);
      ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1*.6);ctx.stroke();
    }
  }else if(shape==='chain'){
    ctx.lineWidth=2.5;
    for(let i=0;i<5;i++){
      const px=-24+i*12, py=8+Math.sin(i+t*3)*4;
      ctx.beginPath();ctx.arc(px,py,4,0,Math.PI*2);ctx.stroke();
    }
  }else if(shape==='crack'){
    ctx.lineWidth=2.5;
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5;
      ctx.beginPath();ctx.moveTo(0,4);
      ctx.lineTo(Math.cos(a)*14,4+Math.sin(a)*6);
      ctx.lineTo(Math.cos(a)*26,4+Math.sin(a)*12);ctx.stroke();
    }
  }else if(shape==='speed'){
    ctx.lineWidth=3;
    for(const dy of [-10,0,10]){
      ctx.beginPath();ctx.moveTo(-30-20*t,dy);ctx.lineTo(10-20*t,dy);ctx.stroke();
    }
  }else if(shape==='blade'){
    ctx.lineWidth=3.5;
    for(const o of [-8,8]){
      ctx.beginPath();ctx.moveTo(-16,o);ctx.lineTo(20,-o);ctx.stroke();
    }
  }else if(shape==='echo'){
    ctx.lineWidth=2;
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.25);
      ctx.beginPath();ctx.arc(-i*10-t*16,0,10+i*3,(14+i*3)*.62,0,Math.PI*2);ctx.stroke();
    }
  }else if(shape==='fists'){
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(1-i*.2);
      ctx.beginPath();ctx.arc(10+i*10,-4,5+i*2,0,Math.PI*2);ctx.fill();
    }
  }else if(shape==='plus'){
    ctx.lineWidth=3;
    for(let i=0;i<3;i++){
      const y=-8-i*8-14*t;
      ctx.beginPath();ctx.moveTo(-5,y);ctx.lineTo(5,y);ctx.stroke();
      ctx.beginPath();ctx.moveTo(0,y-5);ctx.lineTo(0,y+5);ctx.stroke();
    }
  }else if(shape==='pillar'){
    const grad=ctx.createLinearGradient(0,-80,0,10);
    grad.addColorStop(0,'#ffd27500');grad.addColorStop(1,'#ffd275aa');
    ctx.fillStyle=grad;ctx.globalAlpha=1-t;
    ctx.fillRect(-10,-80,20,90);
  }else if(shape==='chevron'){
    ctx.lineWidth=3;
    for(let i=0;i<3;i++){
      const x=6+i*10+10*t;
      ctx.beginPath();ctx.moveTo(x-8,-8);ctx.lineTo(x,0);ctx.lineTo(x-8,8);ctx.stroke();
    }
  }else if(shape==='stars'){
    for(let i=0;i<3;i++){
      const a=t*6+i*2;
      ctx.globalAlpha=(1-t)*.9;
      ctx.beginPath();ctx.arc(Math.cos(a)*18,Math.sin(a)*10-14,3,0,Math.PI*2);ctx.fill();
    }
  }else if(shape==='sweep'){
    ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(0,6,30+18*t,-Math.PI*.85,Math.PI*.15);ctx.stroke();
  }else if(shape==='blades'){
    ctx.lineWidth=2.4;
    for(let i=0;i<3;i++){
      const a=i*Math.PI*2/3+t*3, r=16+16*t;
      ctx.globalAlpha=(1-t)*.9;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.5,Math.sin(a)*r*.5);
      ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);ctx.stroke();
    }
  }else if(shape==='crown'){
    ctx.lineWidth=2.4;
    ctx.beginPath();
    for(let i=0;i<5;i++){
      const a=-Math.PI/2+i*Math.PI/2;
      const r=i%2?11+10*t:21+14*t;
      const px=Math.cos(a)*r,py=Math.sin(a)*r*.6-8*t;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    }
    ctx.closePath();ctx.stroke();
  }else if(shape==='cross'){
    ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-12-t*10,-12-t*10);ctx.lineTo(12+t*10,12+t*10);ctx.stroke();
    ctx.beginPath();ctx.moveTo(12+t*10,-12-t*10);ctx.lineTo(-12-t*10,12+t*10);ctx.stroke();
  }else if(shape==='core'){
    ctx.lineWidth=2;
    for(let i=0;i<3;i++){
      ctx.globalAlpha=(1-t)*(.9-i*.2);
      ctx.beginPath();ctx.arc(0,0,10+18*t+i*6,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=1-t;ctx.beginPath();ctx.arc(0,0,3.5,0,Math.PI*2);ctx.fill();
  }else if(shape==='flow'){
    ctx.lineWidth=2.2;
    for(let i=0;i<3;i++){
      const a=t*2+i*Math.PI*2/3;
      ctx.globalAlpha=(1-t)*.9;
      ctx.beginPath();ctx.arc(Math.cos(a)*(18+12*t),Math.sin(a)*(10+7*t)-6,3,0,Math.PI*2);ctx.fill();
    }
  }else{
    ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,0,14+22*t,(14+22*t)*.5,0,Math.PI*2);ctx.stroke();
  }
  ctx.globalAlpha=1;
  void grow;
}
function skillDamageFloat(x,y,label,damage,tint,t){
  const pop=t<.18?t/.18*1.35:(t<.3?1.35-(t-.18)/.12*.35:1);
  const rise=26*t;
  ctx.save();
  ctx.translate(x,y-6-rise);
  ctx.scale(pop,pop);
  ctx.globalAlpha=1-Math.max(0,(t-.55)/.45);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='700 20px "Microsoft YaHei",sans-serif';
  ctx.lineWidth=4.5;ctx.strokeStyle='#0b1220';
  ctx.strokeText('-'+damage,0,0);
  ctx.fillStyle=tint;ctx.fillText('-'+damage,0,0);
  ctx.font='700 12px "Microsoft YaHei",sans-serif';
  ctx.lineWidth=3;
  ctx.strokeText(label,0,-19);
  ctx.fillStyle='#fff3d6';ctx.fillText(label,0,-19);
  ctx.restore();
}

// 每个角色不同的登场地面纹章：圆、菱、三角、星、十字、六边形。
function drawSpawnGlyph(role,r,tint){
  ctx.save();
  ctx.strokeStyle=tint;ctx.fillStyle=tint;ctx.lineWidth=2.2;ctx.globalAlpha=.9;
  ctx.beginPath();
  if(role===0){
    ctx.arc(0,0,r,0,Math.PI*2);
  }else if(role===1){
    ctx.moveTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,0);ctx.closePath();
  }else if(role===2){
    ctx.moveTo(0,-r);ctx.lineTo(r*.9,r*.65);ctx.lineTo(-r*.9,r*.65);ctx.closePath();
  }else if(role===3){
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, rr=i%2?r*.42:r;
      const px=Math.cos(a)*rr,py=Math.sin(a)*rr;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    }
    ctx.closePath();
  }else if(role===4){
    ctx.moveTo(0,-r);ctx.lineTo(r*.26,-r*.26);ctx.lineTo(r,0);
    ctx.lineTo(r*.26,r*.26);ctx.lineTo(0,r);ctx.lineTo(-r*.26,r*.26);
    ctx.lineTo(-r,0);ctx.lineTo(-r*.26,-r*.26);ctx.closePath();
  }else{
    for(let i=0;i<6;i++){
      const a=-Math.PI/2+i*Math.PI/3;
      const px=Math.cos(a)*r,py=Math.sin(a)*r;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    }
    ctx.closePath();
  }
  ctx.stroke();
  ctx.globalAlpha=.18;ctx.fill();
  ctx.restore();
}

function visual(event, now, fxColors, skillColors, crowd){
  let [kind,age,x,y,role,angle,label,damage]=event;
  // clamp 到 [0,1)：时钟抖动或虚拟时钟下插值可能为负，负半径会让 arc 抛错中断整帧。
  const t=Math.max(0,Math.min(.999,(age+(now-reached)/1000)/.68));
  const hue=color(role);
  // 特效归属：有 pid 的挥击/施法/被动会钉在角色当前坐标上。
  // 角色一边走一边打时，刀光不会留在原地，而是跟着人走。
  const pid=event[8]||0;
  const owner=pid?players.find(p=>p.id===pid):null;
  const spot=owner?poses.get(pid):null;
  const flow=pid?flowMap.get(pid):null;
  const rf=(staticTables.roleFlow||[])[owner?.role]||{};
  let effectAngle=angle;
  if(spot&&owner){
    if(kind==='attack'){
      x=spot.x;y=spot.y-17;
      if(Math.cos(angle)*owner.facing<0)effectAngle=angle+Math.PI;
    }else if(kind==='bolt'){
      x=spot.x+owner.facing*18;y=spot.y-18;
    }else if(String(kind).startsWith('skill_')){
      x=spot.x;y=spot.y-20;
    }else if(kind==='buff'){
      x=spot.x;y=spot.y-22;
    }else if(kind==='break'||kind==='empty'){
      x=spot.x;y=spot.y-24;
    }else if(kind==='combo'||kind==='streak'||kind==='perfect_dodge'){
      x=spot.x;y=spot.y-30;
    }
  }
  // 技能命中：带技能名与伤害的独立动画飘字 + 命中冲击环，颜色取自服务端技能表。
  if(kind==='skill_hit'){
    const tint=skillColors[label]||'#ffe9a9';
    ctx.save();
    ctx.globalAlpha=(1-t)*.9;
    ctx.strokeStyle=tint;ctx.lineWidth=3;
    circle(x,y,12+t*34,(12+t*34)*.5);ctx.stroke();
    ctx.globalAlpha=(1-t)*.55;ctx.lineWidth=6;
    circle(x,y,6+t*20,(6+t*20)*.5);ctx.stroke();
    ctx.restore();
    skillDamageFloat(x,y,label||'技能',damage,tint,t);
    return;
  }
  // 每个技能一种独立施法动画；颜色与类别都由服务端下发。
  if(String(kind).startsWith('skill_')){
    const fx=String(kind).slice(6), tint=fxColors[fx]||hue;
    const isUlt=fx.startsWith('ult_');
    ctx.save();ctx.translate(x,y);
    // 脚下扩散的地面圆环：先锁定「人站在哪」，大特效不会看起来飘在空中。
    ctx.save();
    const ring=(isUlt?46:30)+t*(isUlt?118:76);
    ctx.globalAlpha=(1-t)*(isUlt?.9:.75);
    ctx.strokeStyle=tint;ctx.lineWidth=isUlt?5:3;
    ctx.beginPath();ctx.ellipse(0,20,ring,ring*.32,0,0,Math.PI*2);ctx.stroke();
    if(isUlt){
      ctx.globalAlpha=(1-t)*.5;ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(0,20,ring*.65,ring*.65*.32,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
    // 上升的光点，让施法有「起势」。
    ctx.save();
    ctx.globalAlpha=(1-t)*.8;
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7+t*2.2;
      const r=18+28*t, px=Math.cos(a)*r, py=Math.sin(a)*14-6-t*44;
      ctx.beginPath();ctx.arc(px,py,1.8+1.4*(1-t),0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    // 先画角色自己的门派徽记，再叠技能本身特效。
    const roleTint=color(owner?.role||0);
    drawRoleSigil(owner?.role||0,t,roleTint);
    ctx.save();ctx.strokeStyle=roleTint;ctx.globalAlpha=(1-t)*.28;ctx.lineWidth=1.5;
    circle(0,20,34+18*t,(34+18*t)*.32);ctx.stroke();ctx.restore();
    if(flow?.stacks){
      // 流派层数：技能外面再套角色色环，层数越高环越亮。
      ctx.save();
      ctx.strokeStyle=rf.color||tint;ctx.lineWidth=1.6+flow.stacks*.35;
      ctx.globalAlpha=.28+.09*flow.stacks;
      circle(0,20,38+flow.stacks*6,(38+flow.stacks*6)*.32);ctx.stroke();
      ctx.globalAlpha=.8;
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='700 9px system-ui,sans-serif';
      ctx.fillStyle=rf.color||tint;ctx.fillText('流派 ×'+flow.stacks,0,38);
      ctx.restore();
    }
    ctx.save();ctx.rotate(effectAngle);drawSkillFx(fx,t,tint,label);ctx.restore();
    drawSkillLabel(t,tint,label);
    ctx.restore();
    return;
  }
  // 被动触发：每个被动自己的形状与颜色 + 「被动 · 名字」，技能/武器/角色共用这套提示。
  if(kind==='buff'){
    const info=(staticTables.buffs||{})[label]||{};
    const tint=info.color||'#ffd275';
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    drawBuffFx(label,t,tint);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha=1-Math.max(0,(t-.6)/.4);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 11px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    const text='被动 · '+(info.name||label);
    ctx.strokeText(text,x,y-98-10*t);ctx.fillStyle=tint;ctx.fillText(text,x,y-98-10*t);
    ctx.restore();
    return;
  }
  if(kind==='flow'){
    // 流派层数到 3/5：角色色双环 + 流派名 + 层数。
    const tint=rf.color||'#ffe9a9';
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    ctx.strokeStyle=tint;ctx.lineWidth=3;
    circle(0,0,22+40*t,(22+40*t)*.52);ctx.stroke();
    ctx.globalAlpha=(1-t)*.5;ctx.lineWidth=1.5;
    circle(0,0,38+50*t,(38+50*t)*.52);ctx.stroke();
    ctx.globalAlpha=1-Math.max(0,(t-.55)/.45);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='800 14px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    const text=(label||rf.name||'流派')+' ×'+(damage||'');
    ctx.strokeText(text,0,-54-14*t);ctx.fillStyle=tint;ctx.fillText(text,0,-54-14*t);
    ctx.restore();return;
  }
  if(kind==='combo'){
    // 连击里程碑：金色扩散环 + 层数，让玩家知道“打顺了”。
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    ctx.strokeStyle='#ffd275';ctx.lineWidth=2.6;
    circle(0,0,22+38*t,(22+38*t)*.5);ctx.stroke();
    ctx.globalAlpha=(1-t)*.35;ctx.lineWidth=1.2;
    circle(0,0,34+52*t,(34+52*t)*.5);ctx.stroke();
    ctx.globalAlpha=1-Math.max(0,(t-.6)/.4);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='800 13px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    const comboText=(label||damage||'')+' 连击';
    ctx.strokeText(comboText,0,-48-12*t);ctx.fillStyle='#ffe9a9';ctx.fillText(comboText,0,-48-12*t);
    ctx.restore();return;
  }
  if(kind==='streak'){
    // 连胜：橙色火环 + 「N 连胜」，持续到阵亡。
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    ctx.strokeStyle='#ff9c5c';ctx.lineWidth=3;
    circle(0,0,24+36*t,(24+36*t)*.52);ctx.stroke();
    ctx.globalAlpha=(1-t)*.55;ctx.lineWidth=1.4;
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+t;ctx.beginPath();
      ctx.moveTo(Math.cos(a)*18,Math.sin(a)*18*.5);
      ctx.lineTo(Math.cos(a)*(30+18*t),Math.sin(a)*(30+18*t)*.5);ctx.stroke();
    }
    ctx.globalAlpha=1-Math.max(0,(t-.6)/.4);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='800 13px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    const streakText=(label||damage||'')+' 连胜';
    ctx.strokeText(streakText,0,-50-12*t);ctx.fillStyle='#ffbe7a';ctx.fillText(streakText,0,-50-12*t);
    ctx.restore();return;
  }
  if(kind==='perfect_dodge'){
    // 见切：青金色一闪，表示在弹道贴脸时按 K 成功。
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    ctx.strokeStyle='#43dce8';ctx.lineWidth=3;
    circle(0,0,18+42*t,(18+42*t)*.55);ctx.stroke();
    ctx.globalAlpha=(1-t)*.8;ctx.strokeStyle='#fff3c4';ctx.lineWidth=1.5;
    circle(0,0,30+46*t,(30+46*t)*.55);ctx.stroke();
    ctx.globalAlpha=1-Math.max(0,(t-.55)/.45);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='800 15px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3.5;ctx.strokeStyle='#0b1220';
    ctx.strokeText('见切',0,-58-14*t);ctx.fillStyle='#8ff8ff';ctx.fillText('见切',0,-58-14*t);
    ctx.restore();return;
  }
  if(kind==='bounty'){
    // 终结连胜者的赏金。
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    ctx.strokeStyle='#ffd275';ctx.lineWidth=2.4;
    circle(0,0,16+34*t,(16+34*t)*.5);ctx.stroke();
    ctx.globalAlpha=1-Math.max(0,(t-.6)/.4);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='800 14px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    ctx.strokeText('赏金',0,-42-12*t);ctx.fillStyle='#ffe9a9';ctx.fillText('赏金',0,-42-12*t);
    ctx.restore();return;
  }
  if(kind==='core_spawn'){
    // 能量核心出现：中央金色扩散环 + 文字，提示所有人去抢。
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-t;
    ctx.strokeStyle='#ffd275';ctx.lineWidth=3;
    circle(0,0,28+80*t,(28+80*t)*.46);ctx.stroke();
    ctx.globalAlpha=(1-t)*.55;ctx.lineWidth=1.6;
    circle(0,0,54+110*t,(54+110*t)*.46);ctx.stroke();
    ctx.restore();return;
  }
  if(kind==='core_end'){
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=(1-t)*.5;
    ctx.strokeStyle='#90a5c0';ctx.lineWidth=2;
    circle(0,0,70+30*t,34+15*t);ctx.stroke();
    ctx.restore();return;
  }
  if(kind==='resonance'){
    // 技能与角色被动共鸣：金色双环 + 星芒 + 名字，明确告诉玩家「这次技能吃到被动了」。
    ctx.save();
    ctx.translate(x,y);
    ctx.globalAlpha=1-t;ctx.strokeStyle='#ffd275';ctx.lineWidth=3.5;
    circle(0,0,20+34*t,(20+34*t)*.55);ctx.stroke();
    ctx.globalAlpha=(1-t)*.6;ctx.lineWidth=1.6;
    circle(0,0,34+48*t,(34+48*t)*.55);ctx.stroke();
    ctx.globalAlpha=(1-t)*.95;ctx.fillStyle='#ffe9a9';
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+t*.6, r0=16+20*t, r1=r0+9;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0*.6);
      ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1*.6);ctx.stroke();
    }
    ctx.globalAlpha=1-Math.max(0,(t-.55)/.45);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 14px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3.5;ctx.strokeStyle='#0b1220';
    const text='共鸣 · '+(label||'');
    ctx.strokeText(text,0,-72-16*t);ctx.fillStyle='#ffe9a9';ctx.fillText(text,0,-72-16*t);
    ctx.restore();
    return;
  }
  if(kind==='crit'){
    ctx.save();
    ctx.globalAlpha=1-t;
    ctx.translate(x,y);ctx.rotate(t*.6);
    ctx.strokeStyle='#fff0a8';ctx.lineWidth=3.5;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, a0=10+t*18, a1=a0+14;
      ctx.beginPath();ctx.moveTo(Math.cos(a)*a0,Math.sin(a)*a0);
      ctx.lineTo(Math.cos(a)*a1,Math.sin(a)*a1);ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha=1-t;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 14px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    ctx.strokeText('暴击',x,y-46-16*t);ctx.fillStyle='#fff0a8';ctx.fillText('暴击',x,y-46-16*t);
    ctx.restore();
    return;
  }
  if(kind==='thorns'){
    ctx.save();
    ctx.globalAlpha=1-t;ctx.strokeStyle='#d8bcff';ctx.lineWidth=2.5;
    for(let i=0;i<3;i++){
      const a=-Math.PI/2+(i-1)*.4;
      const r0=8+t*16, r1=r0+12;
      ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r0,y+Math.sin(a)*r0);
      ctx.lineTo(x+Math.cos(a)*r1,y+Math.sin(a)*r1);ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if(kind==='double'){
    ctx.save();
    ctx.globalAlpha=1-t;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 12px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    ctx.strokeText('连刺',x,y-30-12*t);ctx.fillStyle='#a8e0ff';ctx.fillText('连刺',x,y-30-12*t);
    ctx.restore();
    return;
  }
  // 闪避：残影 + 「闪避」提示，证明锁定弹可以被躲开。
  if(kind==='dodge'){
    ctx.save();
    ctx.translate(x,y);ctx.rotate(angle||0);
    ctx.globalAlpha=1-t;ctx.strokeStyle='#a9f6ff';ctx.lineWidth=2.5;
    for(let i=0;i<3;i++){
      circle(-i*14-t*26,0,11+i*2,(15+i*2)*.6);ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha=1-t;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 15px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3.5;ctx.strokeStyle='#0b1220';
    ctx.strokeText('闪避',x,y-34-18*t);
    ctx.fillStyle='#a9f6ff';ctx.fillText('闪避',x,y-34-18*t);
    ctx.restore();
    return;
  }
  if(kind==='heal_drop'){
    // 回血包落地：绿色光柱 + 十字，和武器光柱区分开。
    ctx.save();
    ctx.globalAlpha=(1-t)*.7;
    const grad=ctx.createLinearGradient(x,0,x,y);
    grad.addColorStop(0,'#8fe3c000');grad.addColorStop(1,'#8fe3c0bb');
    ctx.fillStyle=grad;ctx.fillRect(x-13,y-110,26,110);
    ctx.globalAlpha=1-t;ctx.strokeStyle='#8fe3c0';ctx.lineWidth=2.5;
    circle(x,y,10+t*42,(10+t*42)*.4);ctx.stroke();
    ctx.fillStyle='#e9fff6';
    ctx.fillRect(x-3,y-25,6,16);ctx.fillRect(x-8,y-20,16,6);
    ctx.restore();
    return;
  }
  if(kind==='heal_pickup'){
    // 拾取回血：绿色扩散环 + 「+25」上浮。
    ctx.save();
    ctx.globalAlpha=1-t;ctx.strokeStyle='#8fe3c0';ctx.lineWidth=3;
    circle(x,y,8+t*26,(8+t*26)*.55);ctx.stroke();
    ctx.globalAlpha=1-t;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 18px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=4;ctx.strokeStyle='#0b1220';
    ctx.strokeText(label||'+25',x,y-24-32*t);
    ctx.fillStyle='#b9f5dd';ctx.fillText(label||'+25',x,y-24-32*t);
    ctx.restore();
    return;
  }
  if(kind==='loot'){
    // 补给落下：竖直光柱 + 扩散环 + 武器名
    ctx.save();
    ctx.globalAlpha=(1-t)*.7;
    const grad=ctx.createLinearGradient(x,0,x,y);
    grad.addColorStop(0,'#ffd27500');grad.addColorStop(1,'#ffd275aa');
    ctx.fillStyle=grad;ctx.fillRect(x-14,y-120,28,120);
    ctx.globalAlpha=1-t;
    ctx.strokeStyle='#ffd275';ctx.lineWidth=2.5;
    circle(x,y,10+t*54,(10+t*54)*.36);ctx.stroke();
    ctx.restore();
    return;
  }
  if(kind==='pickup'){
    // 拾取：脚下绿环 + 角色右侧的武器/被动胶囊，避开头顶三行与技能名标签。
    ctx.save();
    ctx.globalAlpha=1-t;ctx.strokeStyle='#8fe3c0';ctx.lineWidth=3;
    circle(x,y,8+t*30,(8+t*30)*.45);ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha=1-Math.max(0,(t-.7)/.3);
    ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.font='700 12px "Microsoft YaHei",sans-serif';
    const wide=ctx.measureText(label).width+16;
    const bx=44, by=-2;
    ctx.strokeStyle='#8fe3c0';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(9,-14);ctx.lineTo(bx-2,by+11);ctx.stroke();
    ctx.fillStyle='#0b1220e6';
    if(ctx.roundRect){
      ctx.beginPath();ctx.roundRect(bx,by,wide,23,6);ctx.fill();
    }else ctx.fillRect(bx,by,wide,23);
    ctx.strokeStyle='#8fe3c088';ctx.lineWidth=1.2;
    if(ctx.roundRect){
      ctx.beginPath();ctx.roundRect(bx,by,wide,23,6);ctx.stroke();
    }
    ctx.fillStyle='#b9f5dd';ctx.fillText(label,bx+8,by+12);
    ctx.restore();
    return;
  }
  if(kind==='spawn'){
    // 角色登场：角色色地面纹章 + 双扩散环 + 上升光柱 + 粒子 + 名字。
    const ease=1-Math.pow(1-t,2), tint=hue;
    ctx.save();
    ctx.translate(x,y+2);
    ctx.globalAlpha=(1-t)*.9;ctx.strokeStyle=tint;ctx.lineWidth=3;
    circle(0,0,12+54*ease,(12+54*ease)*.36);ctx.stroke();
    ctx.globalAlpha=(1-t)*.5;ctx.lineWidth=1.6;
    circle(0,0,22+82*ease,(22+82*ease)*.36);ctx.stroke();
    drawSpawnGlyph(role,16+10*ease,tint);
    ctx.globalAlpha=(1-t)*.65;ctx.fillStyle=tint;
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4+role*.7+t*.8;
      const rr=18+34*ease;
      ctx.beginPath();
      ctx.arc(Math.cos(a)*rr,Math.sin(a)*rr*.42-20-28*t,2.2,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    ctx.save();ctx.globalAlpha=(1-t)*.45;ctx.strokeStyle=tint;ctx.lineWidth=2;
    for(let i=0;i<3+role%3;i++){
      const a=-Math.PI/2+(i-(1+role%3)/2)*.28;
      ctx.beginPath();
      ctx.moveTo(x+Math.cos(a)*18,y+Math.sin(a)*6);
      ctx.lineTo(x+Math.cos(a)*(26+role*3),y-64-role*4);
      ctx.stroke();
    }
    ctx.restore();
    if(label&&(players.length<=10||pid===player?.id)){
      ctx.save();
      ctx.globalAlpha=1-Math.max(0,(t-.62)/.38);
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='700 15px "Microsoft YaHei",sans-serif';
      ctx.lineWidth=3.5;ctx.strokeStyle='#0b1220';
      ctx.strokeText(label+' 登场',x,y-76-18*t);
      ctx.fillStyle=tint;ctx.fillText(label+' 登场',x,y-76-18*t);
      ctx.restore();
    }
    return;
  }
  if(kind==='leave'){
    glow(x,y+2,12+t*36,'#a8b6e5',1-t);
    ctx.save();ctx.globalAlpha=(1-t)*.62;ctx.fillStyle='#76e6ff';
    for(const n of [-12,0,12])ctx.fillRect(x+n,y-12-20*t,2,12+8*t);
    ctx.restore();
    return;
  }
  if(kind==='break'||kind==='empty'){
    // 近战碎裂 / 远程空仓：武器名 + 四散碎片，明确告诉玩家「这把用完了」。
    const color=kind==='break'?'#ffb066':'#9fb3cc';
    ctx.save();
    ctx.translate(x,y);
    ctx.globalAlpha=(1-t)*.95;
    ctx.strokeStyle=color;ctx.fillStyle=color;
    ctx.lineWidth=2.5;
    circle(0,0,14+t*30,(14+t*30)*.5);ctx.stroke();
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7+t*1.4, r0=8+t*10, r1=r0+10+16*t;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a)*r0,Math.sin(a)*r0*.7);
      ctx.lineTo(Math.cos(a)*r1,Math.sin(a)*r1*.7+8*t);ctx.stroke();
    }
    ctx.globalAlpha=1-Math.max(0,(t-.4)/.6);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 14px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3.5;ctx.strokeStyle='#0b1220';
    const text=(kind==='break'?'武器碎裂 · ':'空仓 · ')+(label||'');
    ctx.strokeText(text,0,-58-16*t);ctx.fillStyle=color;ctx.fillText(text,0,-58-16*t);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x,y);ctx.rotate(effectAngle);
  ctx.globalAlpha=1-Math.min(1,t*1.7);
  if(kind==='dash'){
    ctx.fillStyle='#a9f6ff';
    for(const [y,w,offset] of [[-12,49,11],[0,88,0],[12,62,9]])ctx.fillRect(offset+t*85,y,w,3);
  }else if(kind==='attack'){
    // 空手普攻用角色色和角色专属形状；持械普攻用武器自己的轨迹，再叠一层角色色外圈。
    const tag=String(label||'');
    const step=Math.max(0,Math.min(2,Number(damage)||0));
    if(flow?.stacks){
      ctx.save();
      ctx.strokeStyle=rf.color||hue;ctx.lineWidth=1.4+flow.stacks*.35;
      ctx.globalAlpha=.18+.07*flow.stacks;
      circle(0,0,40+flow.stacks*5,(40+flow.stacks*5)*.34);ctx.stroke();
      ctx.restore();
    }
    if(tag.startsWith('role:')){
      drawRoleAttackFx(Number(tag.slice(5))||0,t,hue,step);
    }else{
      ctx.save();
      ctx.globalAlpha=(1-t)*.22*crowdAlpha;
      ctx.strokeStyle=hue;ctx.lineWidth=8;ctx.lineCap='round';
      ctx.beginPath();ctx.arc(0,0,52*(1-.18*t),-1.2,1.0);ctx.stroke();
      ctx.restore();
      drawRoleSigil(owner?.role||0,t,color(owner?.role||0));
      if(label)drawAttackFx(label,t,step);
      else{
        ctx.lineCap='round';
        ctx.strokeStyle='#ffe9a9';
        for(const [r,w,alpha] of [[42,7,.55],[34,4,.9],[26,2.5,1]]){
          ctx.globalAlpha=(1-t)*alpha*crowdAlpha;
          ctx.lineWidth=crowd?w*.75:w;
          ctx.beginPath();ctx.arc(0,0,r*(crowd?.8:1),-1.15,.95);ctx.stroke();
        }
        ctx.globalAlpha=1;
      }
    }
  }else if(kind==='skill'){
    ctx.strokeStyle=hue;ctx.lineWidth=3;
    circle(0,0,12+t*46,(12+t*46)*.42);ctx.stroke();
    circle(0,0,6+t*28,(6+t*28)*.42);ctx.stroke();
  }else if(kind==='bolt'){
    // 远程出手：枪口楔形闪光
    ctx.fillStyle='#fff5cf';
    ctx.beginPath();ctx.arc(t*20,0,5-3*t,0,Math.PI*2);ctx.fill();
    ctx.globalAlpha=(1-t)*.6;
    ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(30,0);ctx.lineTo(0,8);ctx.closePath();ctx.fill();
  }else if(kind==='shield'){
    ctx.strokeStyle='#88effe';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,26,-Math.PI*.75,Math.PI*.15);ctx.stroke();
  }else{
    // hit：受击火花
    ctx.strokeStyle='#fff5cf';ctx.lineWidth=4;ctx.beginPath();
    for(let i=0;i<6;i++){
      const q=i*Math.PI/3, a=8+18*t, b=a+11;
      ctx.moveTo(Math.cos(q)*a,Math.sin(q)*a);ctx.lineTo(Math.cos(q)*b,Math.sin(q)*b);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 派生视图只在收到新状态包时重建一次；animate 每秒跑 60 次，而包约 14 次/秒。
// 静态表来自 /api/info 一次下发，动态部分仍只读 state.features。
let derived=null, derivedFor=null;
let buffMap=new Map(), buffColors={}, crowdAlpha=1;
function derive(state, players, reached){
  const f=state?.features||{}, st=staticTables||{};
  const upgrade=f.upgrades||{}, weapons=f.weapons||{}, skills=f.skills||{};
  const stW=st.weapons||{}, stS=st.skills||{}, stU=st.upgrades||{};
  const stacks=new Map((upgrade.stacks||[]).map(([id,list])=>[id,list]));
  const arms=new Map((weapons.self||[]).map(([id,weapon,ammo])=>[id,[weapon,ammo]]));
  const winfo={names:weapons.names||stW.names||{},mag:weapons.mag||stW.mag||{},
               skins:weapons.skins||stW.skins||{},
               passives:stW.passives||{}};
  const sorted=[...players].sort((a,b)=>a.y-b.y);
  // 挥动强度由服务端特效就近匹配，按包算一次，不在每帧做 fx×玩家 的循环。
  // 有 pid 时直接按角色匹配；没有 pid 的旧式特效才退回距离匹配。
  const swings=new Map();
  const casts=new Map();
  const spawns=new Map();
  const hits=new Map();
  for(const e of state?.fx||[]){    const kind=String(e[0]),age=e[1],ex=e[2],ey=e[3],pid=e[8]||0;
    const at=reached-age*1000;
    if(kind==='spawn'&&pid&&age<=.7)spawns.set(pid,{at});
    if(kind==='hit'&&pid&&age<=.2){
      const old=hits.get(pid);
      if(!old||at>old)hits.set(pid,at);
    }
    if(kind.startsWith('skill_')&&age<=.8&&pid){
      // 施法动作：记录开始时刻，动画每帧自己推进；角色移动时动作跟着走。
      casts.set(pid,{fx:kind.slice(6),at,label:e[6]||''});
    }
    if(age>.45||!(kind==='attack'||kind==='bolt'||kind.startsWith('skill_')))continue;
    if(pid){
      const old=swings.get(pid);
      if(!old||at>old.at)swings.set(pid,{at,dur:420,step:Number(e[7])||0});
      continue;
    }
    let best=null,bd=3600;
    for(const p of players){
      const d=(p.x-ex)**2+(p.y-17-ey)**2;
      if(d<bd){bd=d;best=p}
    }
    if(best){
      const old=swings.get(best.id);
      if(!old||at>old.at)swings.set(best.id,{at,dur:420,step:Number(e[7])||0})
    }
  }
  return {stacks,arms,winfo,sorted,swings,casts,spawns,hits,
    colors:upgrade.colors||stU.colors||{}, glyphs:upgrade.glyphs||stU.glyphs||{},
    fxColors:skills.fx_colors||stS.fx_colors||{},
    skillColors:skills.skill_colors||stS.skill_colors||{},
    buffs:new Map((f.buffs||[]).map(([id,list])=>[id,list])),
    flow:new Map((f.flow||[]).map(([id,stacks,key,name])=>[id,{stacks,key,name}])),
    buffColors:st.buffs||{}};
}
const EMPTY={stacks:new Map(),arms:new Map(),winfo:{names:{},mag:{},skins:{},passives:{}},
  sorted:[],swings:new Map(),casts:new Map(),spawns:new Map(),hits:new Map(),flow:new Map(),
  colors:{},glyphs:{},fxColors:{},skillColors:{}};

function animate(now){
  requestAnimationFrame(animate);
  // 帧率上限：60Hz 屏约 60fps，高刷屏约 73fps，避免 144Hz 空转两倍多的 GPU/CPU。
  if(now-lastDraw<frameBudget)return;
  lastDraw=now;
  const started=performance.now();
  const view0=frame();
  player=view0.player;players=view0.players;state=view0.state;
  reached=view0.reached;floats=view0.floats;selfPos=view0.selfPos;
  ownSwingAt=view0.ownSwingAt;shake=view0.shake;
  localCast=view0.localCast||null;
  effectiveLow=lowFx||autoSmooth;
  // 30 人同场时限制 DPR 到 1.1，别在 2K/4K 屏上白画 2 倍像素。
  if(players.length!==lastPlayerCount){
    lastPlayerCount=players.length;
    if(players.length>12)changeResolution();
  }
  if(state!==derivedFor){
    derivedFor=state;derived=state?derive(state,players,reached):null;
    buffMap=derived?.buffs||new Map();buffColors=derived?.buffColors||{};
    flowMap=derived?.flow||new Map();
  }
  // 挥击进度每帧按时间推进：其他人的动作不会停在 14 次/秒的动画包上。
  for(const p of players){
    const v=poses.get(p.id);if(!v)continue;
    const sw=(derived||EMPTY).swings.get(p.id);
    v.swing=sw?Math.max(0,1-(now-sw.at)/sw.dur):0;
    v.attackStep=sw?(sw.step||0):(v.attackStep||0);
    const sp=(derived||EMPTY).spawns.get(p.id);
    v.spawnAt=sp?sp.at:0;
    v.hitAt=(derived||EMPTY).hits.get(p.id)||0;
  }
  // 自己的位置用本地预测，按键立刻动；其他人仍按服务器位置平滑。
  if(player&&selfPos){
    const v=poses.get(player.id);
    if(v){
      v.xv=(selfPos.x-v.x)*.5;v.x=selfPos.x;v.y=selfPos.y;
      // 普攻本地先挥起来，不等下一个状态包。
      if(ownSwingAt&&now-ownSwingAt<420)v.swing=Math.max(v.swing||0,1-(now-ownSwingAt)/420);
    }
  }
  const d=derived||EMPTY;
  const elapsed=Math.max(1,Math.min(150,now-clock));clock=now;
  watchQuality(elapsed);
  const view=camera(elapsed);
  if(shake>0.05){
    view.dx+=(Math.random()-.5)*shake*2;
    view.dy+=(Math.random()-.5)*shake*2;
  }
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#131a25';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.translate(view.dx,view.dy);ctx.scale(view.scale,view.scale);ctx.translate(-view.x,-view.y);
  if(ground.naturalWidth)ctx.drawImage(ground,0,0,size.w,size.h);
  else{
    ctx.fillStyle='#282e39';ctx.fillRect(0,0,size.w,size.h);
    if(ground.complete&&!sourceError){sourceError='场地图加载失败';onError(sourceError);}
  }
  drawFeatures(ctx,state?.features,glow,staticTables,effectiveLow);
  // 30 人同场时，别人的被动飘字会糊成一片：只保留自己附近的，教师台/小场全画。
  const verbose=players.length<=10||(teacher&&showNames());
  const crowd=players.length>12;
  crowdAlpha=crowd?.42:1;
  // 施法/挥击/被动这类贴身特效先画在角色下面：特效再大也不会把人盖住。
  // 命中火花、伤害飘字、断武提示留到角色之后画，保证读数永远在最上层。
  const underKind=effect=>{
    const kind=effect[0];
    return kind==='attack'||kind==='bolt'||kind==='dash'||kind==='buff'
      ||String(kind).startsWith('skill_');
  };
  function paintEffects(under){
    if(!state)return;
    for(const effect of state.fx){
      if(underKind(effect)!==under)continue;
      if(!verbose&&effect[0]==='buff'){
        if(!player)continue;                       // 观战页 30 人时不画满屏被动字
        const near=players.find(p=>p.id===player.id);
        if(near&&Math.hypot(effect[2]-near.x,effect[3]-near.y)>70)continue;
      }
      // 流畅模式：普攻弧和被动特效只画自己附近的，画面立刻轻一大截。
      if(effectiveLow&&(effect[0]==='attack'||effect[0]==='buff')){
        const me=player?players.find(p=>p.id===player.id):null;
        if(!me||Math.hypot(effect[2]-me.x,effect[3]-me.y)>240)continue;
      }
      visual(effect,now,d.fxColors,d.skillColors,crowd);
    }
  }
  paintEffects(true);
  // 施法动作：自己的按键立即播；其他人用服务器特效里的 pid 对齐到角色本身。
  const liveCast=localCast&&now-localCast.at<800?localCast:null;
  for(const p of d.sorted){
    let cast=d.casts.get(p.id);
    if(liveCast&&liveCast.id===p.id)cast=liveCast;
    let info=null;
    if(cast){
      const t=(now-cast.at)/800;
      if(t>=0&&t<1)info={fx:cast.fx,t};
    }
    sprite(p,now,d.stacks,d.colors,d.glyphs,floats,d.arms,d.winfo,info);
  }
  paintEffects(false);
  drawFloats(now,floats||[]);
  drawMs=performance.now()-started;
  fpsFrames++;
  if(now-fpsSince>500){
    const value=fpsFrames*1000/(now-fpsSince);
    fpsFrames=0;fpsSince=now;
    if(onStats)onStats({fps:value,drawMs,lowFx:effectiveLow,players:players.length});
  }
}


 requestAnimationFrame(animate);
}
