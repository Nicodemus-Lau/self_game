import {drawFeatures} from './feature_views.js';
// Canvas only: accepts server state, draws it, never changes game rules.
export function startRenderer({canvas, ctx, size, poses, ground, sprites, color, teacher, showNames, onError, frame}){
 let player,players,state,reached,floats=[],clock=performance.now(),sourceError='';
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

function sprite(p, now, stacks, colors, glyphs, floats, arms, winfo){
  const v=poses.get(p.id), {x,y}=v;
  if(!p.hp)return;
  const hue=color(p.role), img=sprites[p.role], self=p.id===player?.id;
  const levels=stacks.get(p.id)||[];
  const total=levels.reduce((sum,[,count])=>sum+count,0);
  const top=levels.reduce((best,[key,count])=>count>(best?.[1]||0)?[key,count]:best,null)?.[0];
  const buffColor=colors[top]||hue;
  const flashing=(floats||[]).some(f=>f.kind==='buff'&&f.pid===p.id&&now-f.t<350);
  circle(x,y+2,22,5);ctx.fillStyle='#080d16b3';ctx.fill();
  if(self||p.bonus)glow(x,y+2,23,p.bonus?'#ffd481':hue,.75);
  if(total){
    const radius=Math.min(28,22+total)+(flashing?8:0);
    ctx.save();ctx.globalAlpha=flashing?1:.88;ctx.shadowColor=buffColor;ctx.shadowBlur=flashing?18:10;
    circle(x,y+2,radius,radius*.32);ctx.strokeStyle=buffColor;ctx.lineWidth=2.2;ctx.stroke();ctx.restore();
  }
  if(p.shield){
    ctx.save();ctx.setLineDash([3,4]);circle(x,y+1,24,7);
    ctx.strokeStyle='#88effe';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
  }
  const h=self?48:44, w=img?.naturalWidth ? h*img.naturalWidth/img.naturalHeight:36;
  const walk=Math.abs(v.xv)>2||Math.abs(p.y-v.y)>2 ? Math.sin(now/60)*2:0;
  ctx.save();ctx.translate(Math.round(x),Math.round(y+walk));ctx.scale(p.facing,1);
  ctx.imageSmoothingEnabled=false;
  if(img?.naturalWidth)ctx.drawImage(img,-w/2,-h,w,h);
  else{ctx.fillStyle=hue;ctx.fillRect(-12,-33,24,26);}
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
  ctx.fillStyle='#e7f1ff';ctx.fillText('攻 '+p.dmg,x-17,base+19);
  const arm=arms.get(p.id)||['',0], weapon=arm[0];
  let gear='—';
  if(weapon){
    const mag=winfo.mag?.[weapon]||0;
    gear=mag?(winfo.names?.[weapon]||weapon)+' '+arm[1]+'/'+mag:(winfo.names?.[weapon]||weapon);
  }
  ctx.fillStyle=weapon?'#ffd275':'#90a5c0';ctx.fillText(gear,x-17,base+30);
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
  if(self || teacher&&showNames()){
    ctx.textAlign='center';ctx.textBaseline='top';ctx.font='700 13px "Microsoft YaHei",sans-serif';
    const wide=ctx.measureText(p.name).width+8;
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

function visual(event, now){
  const [kind,age,x,y,role,angle]=event;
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
  }else if(kind==='skill'){
    ctx.strokeStyle=hue;ctx.lineWidth=3;ctx.shadowColor=hue;ctx.shadowBlur=12;
    circle(0,0,12+t*46,(12+t*46)*.42);ctx.stroke();
    circle(0,0,6+t*28,(6+t*28)*.42);ctx.stroke();
  }else if(kind==='bolt'){
    ctx.fillStyle='#fff5cf';ctx.shadowColor=hue;ctx.shadowBlur=12;
    ctx.beginPath();ctx.arc(t*20,0,5-3*t,0,Math.PI*2);ctx.fill();
  }else if(kind==='shield'){
    ctx.strokeStyle='#88effe';ctx.lineWidth=3;ctx.shadowColor='#88effe';ctx.shadowBlur=12;
    ctx.beginPath();ctx.arc(0,0,26,-Math.PI*.75,Math.PI*.15);ctx.stroke();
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

function animate(now){
  ({player,players,state,reached,floats}=frame());
  const upgrade=state?.features?.upgrades;
  const stacks=new Map((upgrade?.stacks||[]).map(([id,list])=>[id,list]));
  const colors=upgrade?.colors||{}, glyphs=upgrade?.glyphs||{};
  const weapons=state?.features?.weapons;
  const arms=new Map((weapons?.self||[]).map(([id,weapon,ammo])=>[id,[weapon,ammo]]));
  const winfo={names:weapons?.names||{},mag:weapons?.mag||{}};
  const elapsed=Math.max(1,Math.min(150,now-clock));clock=now;
  const view=camera(elapsed);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#131a25';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.translate(view.dx,view.dy);ctx.scale(view.scale,view.scale);ctx.translate(-view.x,-view.y);
  if(ground.naturalWidth)ctx.drawImage(ground,0,0,size.w,size.h);
  else{
    ctx.fillStyle='#282e39';ctx.fillRect(0,0,size.w,size.h);
    if(ground.complete&&!sourceError){sourceError='场地图加载失败';onError(sourceError);}
  }
  drawFeatures(ctx,state?.features,glow);
  for(const p of [...players].sort((a,b)=>a.y-b.y))sprite(p,now,stacks,colors,glyphs,floats,arms,winfo);
  if(state)for(const effect of state.fx)visual(effect,now);
  drawFloats(now,floats||[]);
  requestAnimationFrame(animate);
}


 requestAnimationFrame(animate);
}
