import {drawFeatures, weaponArt, drawWeaponSprite, shade} from './feature_views.js';
// Canvas only: accepts server state, draws it, never changes game rules.
export function startRenderer({canvas, ctx, size, poses, ground, sprites, color, teacher,
                               showNames, onError, frame, staticTables={}, onStats}){
 let player,players,state,reached,floats=[],selfPos=null,ownSwingAt=0,shake=0,clock=performance.now(),sourceError='';
 // 低端机自动降一次分辨率：连续慢帧就把像素比压到 1，避免高 DPI 屏上 3 倍像素量。
 let quality=1.25, degraded=false, slow=0, lowFx=false, frameAvg=16;
 let smoothMode=false, smoothApplied=false, lastDraw=0, drawMs=0, effectiveLow=false;
 let frameBudget=12.9;                       // 12.9ms≈73fps 上限；弱机自动放宽到 30fps
 let fpsFrames=0, fpsSince=performance.now();
 const nameWidth=new Map();
 function changeResolution(){
  const cap=smoothMode?1:(players.length>12?1.1:quality);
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
  const scale=Math.min(canvas.width/size.w,canvas.height/size.h);
  return {x:0,y:0,scale,dx:(canvas.width-scale*size.w)/2,dy:(canvas.height-scale*size.h)/2};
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
function handWeapon(now, skin, swing, w, h, walk){
  const ranged=skin.kind==='ranged';
  const active=swing>0, p=Math.min(1,1-swing);   // 0=刚出手 → 1=动作结束
  if(ranged){
    ctx.save();
    ctx.translate(w*.30-(active?(1-p)*7:0), -h*.52+walk*.25);
    ctx.rotate(-.12+Math.sin(now/260)*.03-(active?(1-p)*.16:0));
    drawWeaponSprite(ctx,skin.art,skin.tint,14);
    if(active&&p<.5){                            // 枪口火光与硝烟
      ctx.globalAlpha=(.5-p)/.5;
      ctx.fillStyle='#fff3c4';
      ctx.beginPath();ctx.arc(12,0,4+10*p,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(12,0,2+4*p,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=(.5-p)*.5;
      ctx.fillStyle='#9fb3cc';
      for(const q of [-.5,0,.5]){ctx.beginPath();ctx.arc(14+12*p,q*14*p,3+2*p,0,Math.PI*2);ctx.fill()}
    }
    ctx.restore();
    return;
  }
  const base=-.95;
  const rot=active?base-.55+p*1.55:base+Math.sin(now/210)*.06;
  if(active&&!effectiveLow){                      // 挥击残影：两层低透明重影
    for(const [k,a] of [[.5,.22],[1,.12]]){
      ctx.save();
      ctx.globalAlpha=a*(p<.6?1:0);
      ctx.translate(w*.30,-h*.52+walk*.25);
      ctx.rotate(rot-k*.45);
      drawWeaponSprite(ctx,skin.art,skin.tint,15);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(w*.30,-h*.52+walk*.25);
  ctx.rotate(rot);
  drawWeaponSprite(ctx,skin.art,skin.tint,15);
  ctx.restore();
  if(active&&p<.8){                              // 挥击弧线
    ctx.save();
    ctx.globalAlpha=(1-p)*.55;ctx.strokeStyle=skin.tint;
    ctx.lineWidth=3.5;ctx.lineCap='round';
    ctx.beginPath();ctx.arc(w*.22,-h*.5,26+18*p,-1.5,.2);ctx.stroke();
    ctx.restore();
  }
}

function sprite(p, now, stacks, colors, glyphs, floats, arms, winfo){
  const v=poses.get(p.id), {x,y}=v;
  if(!p.hp)return;
  const hue=color(p.role), img=sprites[p.role], self=p.id===player?.id;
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
  const h=self?48:44, w=img?.naturalWidth ? h*img.naturalWidth/img.naturalHeight:36;
  const walk=Math.abs(v.xv)>2||Math.abs(p.y-v.y)>2 ? Math.sin(now/60)*2:0;
  ctx.save();ctx.translate(Math.round(x),Math.round(y+walk));ctx.scale(p.facing,1);
  ctx.imageSmoothingEnabled=false;
  if(img?.naturalWidth)ctx.drawImage(img,-w/2,-h,w,h);
  else{ctx.fillStyle=hue;ctx.fillRect(-12,-33,24,26);}
  // 手持武器：12 把各有形状与握持动画，攻击/射击时由服务端特效驱动挥动。
  const arm=arms.get(p.id)||['',0], weapon=arm[0];
  const skin=(winfo.skins||{})[weapon];
  if(skin)handWeapon(now,skin,v.swing||0,w,h,walk);
  ctx.restore();
  // 头顶三行：血条+数字 / 攻击力 / 武器弹药与强化图标，字号 10px、行距 11。
  const base=y-h-40, ceiling=Math.max(1,p.maxHp||100), ratio=Math.max(0,Math.min(1,p.hp/ceiling));
  ctx.fillStyle='#0a111d';ctx.fillRect(x-17,base+2,34,6);
  ctx.fillStyle=hue;ctx.fillRect(x-16,base+3,32*ratio,4);
  ctx.fillStyle='#10192b';ctx.fillRect(x-37,base,17,16);
  ctx.fillStyle=color(p.team-1);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 12px "Microsoft YaHei",sans-serif';
  ctx.fillText(String(p.team),x-28.5,base+8);
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='700 10px "Microsoft YaHei",sans-serif';
  ctx.fillStyle=ratio>.6?'#d9f4ff':ratio>=.3?'#ffd275':'#ff8c79';
  ctx.fillText(String(p.hp),x+21,base+5);
  if(detail){
    ctx.fillStyle='#e7f1ff';ctx.fillText('攻 '+p.dmg,x-17,base+19);
  }
  let gear='—';
  if(weapon){
    const mag=winfo.mag?.[weapon]||0;
    const passive=(winfo.passives?.[weapon]||{}).name||'';
    gear=(winfo.names?.[weapon]||weapon)+(mag?' '+arm[1]+'/'+mag:'')
      +(passive?' · '+passive:'');
  }
  ctx.fillStyle=weapon?'#ffd275':'#90a5c0';ctx.fillText(gear,x-17,detail?base+30:base+19);
  if(detail){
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
    ctx.textAlign='center';ctx.textBaseline='top';ctx.font='700 13px "Microsoft YaHei",sans-serif';
    let wide=nameWidth.get(p.id);
    if(wide===undefined){wide=ctx.measureText(p.name).width+8;nameWidth.set(p.id,wide)}
    ctx.fillStyle='#10192bea';ctx.fillRect(x-wide/2,y+8,wide,17);
    ctx.fillStyle='#edf6ff';ctx.fillText(p.name,x,y+9);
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

// 12 个技能各有一套独立施法动画：形状、节奏、残留都不同。
// t 为 0→1 的进度；tint 与 label 都来自服务端技能表。
function drawSkillFx(fx,t,tint,label){
  ctx.save();
  ctx.globalAlpha=1-Math.min(1,t*1.35);
  ctx.strokeStyle=tint;ctx.fillStyle=tint;
  const grow=6+t*54;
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

// 技能名单独画在未旋转的坐标系里，角色朝左时也不会被翻到脚下。
function drawSkillLabel(t,tint,label){
  if(!label)return;
  ctx.save();
  ctx.globalAlpha=1-Math.min(1,t*1.7);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='700 13px "Microsoft YaHei",sans-serif';
  ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
  ctx.strokeText(label,0,-86);ctx.fillText(label,0,-86);
  ctx.restore();
}

// 12 把武器各自的普攻轨迹：剑是交叉斩、锤是冲击波、枪是直线突刺、弓是箭线……
function drawAttackFx(weapon,t){
  const skin=(staticTables.weapons?.skins||{})[weapon]||{};
  const tint=skin.tint||'#ffe9a9';
  const fade=crowdAlpha*(1-t);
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
}

// 每条被动一套专属触发特效：轨道、尖刺、锁链、裂纹、金色光柱……
const BUFF_SHAPES={momentum:'orbit',finisher:'burst',riposte:'flash',guard:'shield',
  rhythm3:'quake',afterglow:'wave',dance:'petals',thorns:'spikes',unyielding:'shield',
  clinch:'chain',steadfast:'shield',stillair:'wave',lightfoot:'speed',shuriken_h:'speed',
  sunder:'crack',gale:'speed',soften:'ring',swordsong:'blade',mirage:'echo',flurry:'fists',
  regen:'plus',breaker:'crack',golden:'pillar',rush:'chevron',suppress:'chain',
  stagger:'stars',lowcut:'sweep',snakeeye:'speed'};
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

function visual(event, now, fxColors, skillColors, crowd){
  const [kind,age,x,y,role,angle,label,damage]=event;
  // clamp 到 [0,1)：时钟抖动或虚拟时钟下插值可能为负，负半径会让 arc 抛错中断整帧。
  const t=Math.max(0,Math.min(.999,(age+(now-reached)/1000)/.68));
  const hue=color(role);
  // 技能命中：带技能名与伤害的独立动画飘字，颜色取自服务端技能表。
  if(kind==='skill_hit'){
    skillDamageFloat(x,y,label||'技能',damage,skillColors[label]||'#ffe9a9',t);
    return;
  }
  // 每个技能一种独立施法动画；颜色与类别都由服务端下发。
  if(String(kind).startsWith('skill_')){
    const fx=String(kind).slice(6), tint=fxColors[fx]||hue;
    ctx.save();ctx.translate(x,y);
    ctx.save();ctx.rotate(angle);drawSkillFx(fx,t,tint,label);ctx.restore();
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
    ctx.strokeText(text,x,y-72-14*t);ctx.fillStyle=tint;ctx.fillText(text,x,y-72-14*t);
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
    // 拾取：绿环 + 被动名上浮
    ctx.save();
    ctx.globalAlpha=1-t;ctx.strokeStyle='#8fe3c0';ctx.lineWidth=3;
    circle(x,y,8+t*30,(8+t*30)*.45);ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha=1-t;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 13px "Microsoft YaHei",sans-serif';
    ctx.lineWidth=3;ctx.strokeStyle='#0b1220';
    ctx.fillStyle='#8fe3c0';
    ctx.strokeText('被动 · '+label,x,y-26-26*t);ctx.fillText('被动 · '+label,x,y-26-26*t);
    ctx.restore();
    return;
  }
  if(kind==='spawn'||kind==='leave'){
    glow(x,y+2,12+t*36,kind==='spawn'?'#5deaff':'#a8b6e5',1-t);
    ctx.save();ctx.globalAlpha=(1-t)*.62;ctx.fillStyle='#76e6ff';
    for(const n of [-12,0,12])ctx.fillRect(x+n,y-12-20*t,2,12+8*t);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(x,y);ctx.rotate(angle);
  ctx.globalAlpha=1-Math.min(1,t*1.7);
  if(kind==='dash'){
    ctx.fillStyle='#a9f6ff';
    for(const [y,w,offset] of [[-12,49,11],[0,88,0],[12,62,9]])ctx.fillRect(offset+t*85,y,w,3);
  }else if(kind==='attack'){
    // 12 把武器各自的普攻轨迹；没有武器信息时退回通用挥击弧。
    if(label)drawAttackFx(label,t);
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
function derive(state, players){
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
  const swings=new Map();
  for(const e of state?.fx||[]){
    const kind=e[0],age=e[1],ex=e[2],ey=e[3];
    if(age>.28||!(kind==='attack'||kind==='bolt'||String(kind).startsWith('skill_')))continue;
    let best=null,bd=3600;
    for(const p of players){
      const d=(p.x-ex)**2+(p.y-17-ey)**2;
      if(d<bd){bd=d;best=p}
    }
    if(best)swings.set(best.id,Math.max(swings.get(best.id)||0,1-age/.28));
  }
  return {stacks,arms,winfo,sorted,swings,
    colors:upgrade.colors||stU.colors||{}, glyphs:upgrade.glyphs||stU.glyphs||{},
    fxColors:skills.fx_colors||stS.fx_colors||{},
    skillColors:skills.skill_colors||stS.skill_colors||{},
    buffs:new Map((f.buffs||[]).map(([id,list])=>[id,list])),
    buffColors:st.buffs||{}};
}
const EMPTY={stacks:new Map(),arms:new Map(),winfo:{names:{},mag:{},skins:{},passives:{}},
  sorted:[],swings:new Map(),colors:{},glyphs:{},fxColors:{},skillColors:{}};

function animate(now){
  requestAnimationFrame(animate);
  // 帧率上限：60Hz 屏约 60fps，高刷屏约 73fps，避免 144Hz 空转两倍多的 GPU/CPU。
  if(now-lastDraw<frameBudget)return;
  lastDraw=now;
  const started=performance.now();
  const view0=frame();
  player=view0.player;players=view0.players;state=view0.state;
  reached=view0.reached;floats=view0.floats;selfPos=view0.selfPos;
  ownSwingAt=view0.ownSwingAt;shake=view0.shake;smoothMode=!!view0.smoothMode;
  if(smoothMode!==smoothApplied){smoothApplied=smoothMode;changeResolution()}
  effectiveLow=lowFx||smoothMode;
  if(state!==derivedFor){
    derivedFor=state;derived=state?derive(state,players):null;
    buffMap=derived?.buffs||new Map();buffColors=derived?.buffColors||{};
    for(const p of players){const v=poses.get(p.id);if(v)v.swing=(derived?.swings.get(p.id))||0;}
  }
  // 自己的位置用本地预测，按键立刻动；其他人仍按服务器位置平滑。
  if(player&&selfPos){
    const v=poses.get(player.id);
    if(v){
      v.xv=(selfPos.x-v.x)*.5;v.x=selfPos.x;v.y=selfPos.y;
      // 普攻本地先挥起来，不等下一个状态包。
      if(ownSwingAt&&now-ownSwingAt<260)v.swing=Math.max(v.swing||0,1-(now-ownSwingAt)/260);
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
  for(const p of d.sorted)sprite(p,now,d.stacks,d.colors,d.glyphs,floats,d.arms,d.winfo);
  // 30 人同场时，别人的被动飘字会糊成一片：只保留自己附近的，教师台/小场全画。
  const verbose=players.length<=10||(teacher&&showNames());
  const crowd=players.length>12;
  crowdAlpha=crowd?.42:1;
  if(state)for(const effect of state.fx){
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
