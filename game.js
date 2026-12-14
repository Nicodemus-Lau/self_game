import {request} from './net.js';
import {startRenderer} from './render.js';
import {playFx, unlock, isMuted, toggleMute} from './audio.js';
'use strict';

const $ = id => document.getElementById(id);
const teacher = location.pathname === '/teacher';
const playerPage = location.pathname === '/';
const canvas = $('world');
const ctx = canvas.getContext('2d', {alpha:false});
const size = {w:1600, h:806};
const modes = {
  join:['进退房间','用学生页加入或退出。此阶段只显示在场状态。'],
  move:['同步移动','用 WASD 移动。攻击和闪避在此阶段关闭。'],
  combat:['命中练习','先在距离外攻击，再靠近测试扣血。'],
  ready:['等待全员准备','每人点「准备」，全员就绪后倒数 3 秒开赛。'],
  match:['全班对战','90 秒计时，Q 只放大招且 20 秒保底；能量球与充能带可加速冷却。']
};
const shortcuts = {ArrowUp:'up', KeyW:'up', ArrowDown:'down', KeyS:'down',
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right'};
const sprites = [];  // 角色数由 /api/info 下发，见下方初始化。
const attackSprites = [];  // 每人 4 帧平 A 动画，同样按服务端角色数构建。
const weaponSprites = [];  // 新 10 人的手持武器贴图，按 /api/info 下发的 weaponArt 构建。
const ultSprites = [];  // 新 10 人的大招起手 4 帧（Q 键释放瞬间播放）。
const ground = image('/assets/arena.jpg');
const keys = new Set();
const poses = new Map();
let roles = [], teams = {}, players = [], state = null, reached = 0, weaponArt = {}, baseFacing = [];
let player = null, revision = 0, generation = 0, attackQueued = false, dashQueued = false, skillQueued = false, seq = 0;
let limit = 30, failures = 0, lastRank = '', logRevision = '';
let hitstopMs = 70, hitFlashAt = -1e9, lastHitStamp = '';

function image(path){
  const result = new Image();
  result.src = path;
  return result;
}
function color(index){return roles[index]?.[2] || '#8cccf7'}
const wait = delay => new Promise(ok=>setTimeout(ok, delay));

function connectNotice(text){
  $('connection').textContent=text;
  $('connection').hidden=!text;
}
function persist(){
  try{
    if(playerPage && player)sessionStorage.setItem('arena-class',JSON.stringify({...player,seq}));
    else if(playerPage)sessionStorage.removeItem('arena-class');
  }catch{}
}
function dropControls(){
  keys.clear();attackQueued=false;dashQueued=false;skillQueued=false;
}
function joinState(identity, resume=0){
  generation++;
  player=identity;
  seq=resume;
  dropControls();
  $('welcome').hidden=!playerPage||!!player;
  $('player-controls').hidden=!playerPage||!player;
  $('join-error').textContent='';
  document.body.classList.toggle('playing',!!player);
  $('you').textContent=identity?.name || '';
  if(player)document.activeElement?.blur();
  persist();
}
function formControls(){
 const active=dir=>[...keys].some(code=>shortcuts[code]===dir);
 const x=Number(active('right'))-Number(active('left'));
 const y=Number(active('down'))-Number(active('up'));
 return [x,y];
}

async function poll(){
  const epoch=generation;
  const started=performance.now();
  try{
    let packet;
    if(player){
      const [dx,dy]=formControls();
      const attack=attackQueued,dash=dashQueued,skill=skillQueued;
      attackQueued=false;dashQueued=false;skillQueued=false;
      persistSequence(++seq);
      packet=await request('/api/input',{token:player.token,seq,dx,dy,attack,dash,skill});
    }else{
      packet=await request('/api/state');
    }
    if(epoch===generation){
      accept(packet);
      if(failures)connectNotice('');
      failures=0;
    }
  }catch(error){
    if(epoch===generation){
      if(error.status===401){
        joinState(null);
        $('join-error').textContent=error.message;
        connectNotice('');
      }else if(++failures>=3){
        connectNotice('连接暂时中断，正在重试。');
      }
    }
  }finally{
    const gap=player?130:teacher?125:170;
    setTimeout(poll,Math.max(15,gap-(performance.now()-started)));
  }
}

function persistSequence(next){
  // 刷新同一个标签页时沿用席位和递增编号。
  if(next===1 || next%5===0){
    try{sessionStorage.setItem('arena-class',JSON.stringify({...player,seq:next+5}))}catch{}
  }
}

function accept(next){
  if(next.rev<revision){
    // 本机服务重启时版本会从头计数。跨回合较小跳动仍视为旧包。
    if(performance.now()-reached<2500)return;
    poses.clear();
  }
  state=next; revision=next.rev; reached=performance.now();
  players=next.players.map(row=>{
    const [id,name,role,x,y,hp,score,facing,shield,team,bonus,invuln,skillActive,skillCd,guardArmed,energy,ultActive,ready,outside,away]=row;
    return {id,name,role,x,y,hp,score,facing,shield,team,bonus,invuln,skillActive,skillCd,guardArmed,energy,ultActive,ready,outside,away};
  });
  const keys=new Set();
  for(const p of players){
    keys.add(p.id);
    const pos=poses.get(p.id);
    if(!pos || Math.hypot(p.x-pos.x,p.y-pos.y)>180)poses.set(p.id,{x:p.x,y:p.y,xv:0});
  }
  for(const id of poses.keys())if(!keys.has(id))poses.delete(id);
  // 命中白闪：只认新出现的 hit（age < 0.12），且同一 stamp 不重复触发。
  // 服务端 fx 的 age 随每包递增，用它当指纹；400ms 节流避免连击闪成频闪灯。
  for(const fx of next.fx){
    if(fx[0]!=='hit'||fx[1]>=0.12)continue;
    const stamp=fx[1]+':'+fx[2]+':'+fx[3];
    if(stamp!==lastHitStamp && performance.now()-hitFlashAt>400){
      lastHitStamp=stamp;hitFlashAt=performance.now();
    }
  }
  playFx(next.fx);  // 六招 + 通用音效，靠服务端 fx id 去重。
  hud();
}

function hud(){
  const own=players.find(p=>p.id===player?.id);
  if(own){
    const cfg=roles[own.role]?.[3];
    $('you').textContent=own.name+' · '+teams[own.team]+(own.bonus?' · 武器 +'+own.bonus:'')
      +(cfg?' · '+cfg.weapon.name:'');
    if(playerPage&&cfg){
      const cd=Number(own.skillCd)||0, ready=cd<=0;
      const energy=Number(own.energy)||0, shown=cfg.skill.ultimate;
      $('skill-name').textContent=shown.name;
      $('skill-desc').textContent=shown.desc+(energy?'　·　能量加速中':'');
      $('skill-cd').textContent=ready?'就绪':cd.toFixed(1)+'s';
      $('skill-bar').style.width=(ready?'100':(100*(1-cd/20)).toFixed(0))+'%';
      $('skill-box').classList.toggle('ready',ready);
      $('skill-box').classList.toggle('active',!!own.skillActive);
      $('skill-box').classList.toggle('ult',ready);
      const pips=$('energy-pips');
      if(pips.children.length!==5){
        pips.replaceChildren(...Array.from({length:5},()=>document.createElement('i')));
      }
      [...pips.children].forEach((pip,i)=>pip.classList.toggle('filled',i<energy));
      $('energy-count').textContent=energy+' / 5 加速';
    }
  }
  $('count').textContent=players.length+' / '+limit;
  $('stage-name').textContent=modes[state.mode]?.[0]||'擂台';
  $('clock').textContent=state.seconds===null?'—':formatSeconds(state.seconds);
  $('timer-caption').textContent=state.mode==='match'?(state.finished?'本轮已结束':'本轮剩余'):
    state.mode==='ready'?'开赛倒计时':'课堂练习';
  const shrink=state.features?.shrink;
  if(state.mode==='ready'&&state.ready?.starts_in!=null){
    $('clock').textContent=formatSeconds(Math.ceil(state.ready.starts_in));
  }else if(shrink&&!state.finished){
    $('clock').textContent=shrink.phase==='final'?'决赛圈':
      (shrink.shrink_in==null?'':formatSeconds(Math.ceil(shrink.shrink_in)));
    $('timer-caption').textContent=shrink.phase==='shrink'?'圈收缩中':
      shrink.phase==='final'?'决赛圈':shrink.next?'下次收缩':'圈外掉血 '+shrink.dps+'/s';
  }
  $('rank-caption').textContent=state.mode==='match'?'小组积分前三':'小组练习积分';
  $('control-state').textContent=state.finished?'本轮已结束':state.mode==='join'?'等候教师开放移动':
    state.mode==='ready'?'点「准备」就绪，全员就绪后自动开赛':
    state.mode==='move'?'本阶段仅开放移动':'K 沿当前移动方向闪避，松键后沿上一次移动方向';
  // 准备按钮：只在 ready 阶段显示；玩家自己的就绪状态直接反映在按钮上。
  const readyBox=$('ready-box');
  if(readyBox){
    readyBox.hidden=state.mode!=='ready'||!player;
    if(state.mode==='ready'){
      const mine=!!own?.ready;
      $('ready-button').textContent=mine?'取消准备':'准备';
      $('ready-button').classList.toggle('prepared',mine);
      $('ready-count').textContent=(state.ready?.count||0)+' / '+(state.ready?.total||0)+' 已准备';
    }
  }
  const rank=state.teams;
  const top=rank.slice(0,3);
  if(JSON.stringify(top)!==lastRank){
    lastRank=JSON.stringify(top);
    $('ranking').replaceChildren();
    for(const [i,[team,name,score]] of top.entries()){
      const item=document.createElement('li'),number=document.createElement('span');
      const label=document.createElement('span'),points=document.createElement('strong');
      item.className='rank';item.style.setProperty('--role-color',color(team-1));
      number.className='rank-num';number.textContent=String(i+1).padStart(2,'0');
      label.className='rank-name';label.textContent=name;points.textContent=score;
      item.append(number,label,points);$('ranking').append(item);
    }
    if(!top.length){
      const empty=document.createElement('li');empty.className='quiet rank-empty';
      empty.textContent='等候玩家加入';$('ranking').append(empty);
    }
  }
  if(state.finished){
    const winning=rank[0]?.[2]||0;
    const tied=rank.filter(x=>x[2]===winning);
    const names=tied.slice(0,3).map(x=>x[0]).join('、');
    $('message-title').textContent=winning?names+(tied.length>3?' 等 '+tied.length+' 人':'')+' 领先':'本轮结束 · 无人得分';
    const mvp=state.mvp;
    $('message-detail').textContent=(mvp?'本局 MVP：'+mvp[0]+'（'+mvp[2]+' 击倒 · '+mvp[3]+' 伤害）　':'')
      +(winning?winning+' 分；同分按组号排展示名次':'点击「再来一局」回到准备阶段');
    $('rematch').hidden=!player;
  }else if(state.mode==='ready'){
    const ready=state.ready||{count:0,total:0};
    $('message-title').textContent=ready.starts_in!==null&&ready.starts_in!==undefined
      ?'即将开赛':'等待全员准备';
    $('message-detail').textContent=ready.count+' / '+ready.total+' 已就绪'
      +(teacher?'　·　可点「强制开赛」兜底':'　·　点下方「准备」按钮');
  }else if(!players.length){
    $('message-title').textContent='擂台已就绪';
    $('message-detail').textContent=teacher?'在下方教师台查看学生登录地址，或打开玩家页预演。':'进入玩家页后选择角色。';
  }
  $('message').hidden=((!state.finished&&state.mode!=='ready')&&players.length>0)||(playerPage&&!player);
  $('rematch').hidden=!state.finished||!player;
  if(teacher){
    for(const button of document.querySelectorAll('[data-mode]')){
      button.setAttribute('aria-pressed',String(button.dataset.mode===state.mode));
    }
    $('mode-help').textContent=modes[state.mode]?.[1]||'';
  }
}

function formatSeconds(n){
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
function buildRoles(){
  for(const [i,[name,style,hue,cfg]] of roles.entries()){
    const label=document.createElement('label'), radio=document.createElement('input');
    const graphic=document.createElement('img'), text=document.createElement('span');
    const n=document.createElement('b'), s=document.createElement('span'), skill=document.createElement('em');
    label.className='role';label.style.setProperty('--role-color',hue);
    radio.type='radio';radio.name='role';radio.value=i;radio.className='sr';radio.checked=i===0;
    graphic.alt='';graphic.src='/assets/fighter-'+i+'.png';
    n.textContent=name;
    s.textContent=style+(cfg?' · '+cfg.weapon.name:'');
    // Q 只放大招；新增 10 人另有触发式被动，登录页也标出来。
    const passive=cfg?.skill?.passive;
    skill.textContent=cfg?((passive?'被动 · '+passive.name+'　':'')+'Q · '+cfg.skill.ultimate.name+' / '+cfg.skill.ultimate.desc):'';
    text.append(n,s,skill);
    label.append(radio,graphic,text);$('role-list').append(label);
  }
}

function initPlayer(){
  try{
    const saved=JSON.parse(sessionStorage.getItem('arena-class')||'null');
    if(saved?.token)joinState(saved,Number(saved.seq)||0);
    else joinState(null);
  }catch{joinState(null)}
  $('join').disabled=!roles.length;
  $('ready-button').onclick=async ()=>{
    if(!player)return;
    const next=!players.find(p=>p.id===player.id)?.ready;
    try{
      accept(await request('/api/ready',{token:player.token,ready:next}));
    }catch(error){connectNotice(error.message)}
  };
  $('rematch').onclick=async ()=>{
    try{
      accept(await request('/api/mode',{mode:'ready'}));
    }catch(error){connectNotice(error.message)}
  };
  $('join-form').addEventListener('submit',async event=>{
    event.preventDefault();
    $('join').disabled=true;
    try{
      const selection=new FormData(event.currentTarget).get('role');
      if(selection===null)throw Error('请先选择角色。');
      const entry=await request('/api/join',{name:$('alias').value,role:Number(selection),team:Number($('team').value)});
      joinState(entry);
    }catch(error){$('join-error').textContent=error.message}
    finally{$('join').disabled=!roles.length}
  });
  $('leave').onclick=async ()=>{
    if(!player)return;
    const prior=player;
    $('leave').disabled=true;
    try{
      await request('/api/leave',{token:prior.token});
      if(player?.id===prior.id)joinState(null);
    }catch(error){
      if(error.status===401)joinState(null);
      else connectNotice('退出请求还未送达。保留页面可重试。');
    }finally{$('leave').disabled=false}
  };
  window.addEventListener('blur',dropControls);
  window.addEventListener('keydown',e=>{
    const focused=document.activeElement?.tagName;
    if(!player||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||
       ['INPUT','SELECT','TEXTAREA'].includes(focused))return;
    // 按钮有焦点时只屏蔽空格/回车（会误触发按钮）；J/K/Q/WASD 必须照常响应。
    // 否则点完「准备」后焦点留在按钮上，攻击键全部失效，看起来像卡死。
    if(focused==='BUTTON'&&(e.code==='Space'||e.code==='Enter'))return;
    if(shortcuts[e.code]){e.preventDefault();keys.add(e.code)}
    if(e.code==='KeyJ'||e.code==='KeyK'||e.code==='KeyQ'){
      e.preventDefault();
      if(!e.repeat&&['combat','match'].includes(state?.mode)&&!state.finished){
        if(e.code==='KeyJ')attackQueued=true;
        else if(e.code==='KeyK')dashQueued=true;
        else skillQueued=true;
      }
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
}

function eventText(e){
  if(e.kind==='join')return e.player+' 加入，玩家 #'+e.player_id+'，角色 '+e.role;
  if(e.kind==='leave')return e.player+' 离场 · '+e.reason;
  if(e.kind==='move')return e.player+' 发来方向 {dx:'+e.dx+', dy:'+e.dy+'} · 输入 #'+e.seq;
  if(e.kind==='crate')return e.player+' 击碎箱子';
  if(e.kind==='pickup')return e.player+' 拾取武器 · 攻击 +'+e.bonus;
  if(e.kind==='dash')return e.player+' 闪避位移 {dx:'+e.dx+', dy:'+e.dy+'}';
  if(e.kind==='ready')return e.player+' 已准备';
  if(e.kind==='unready')return e.player+' 取消准备';
  if(e.kind==='ready_all')return '全员 '+e.count+' 人就绪，倒数开赛';
  if(e.kind==='force_start')return '教师强制开赛 · 已准备 '+e.count+'/'+e.total;
  if(e.kind==='round_end')return '本轮结束'+(e.mvp?' · MVP '+e.mvp:'');
  if(e.kind==='zone_kill')return e.player+' 在圈外被毒倒（'+e.elapsed+'s）';
  if(e.kind==='away')return e.player+' 暂时离线，席位保留';
  if(e.kind==='back')return e.player+' 已回到场地';
  if(e.kind==='server_error')return '服务端异常 '+e.count+' 次 · '+e.error;
  if(e.kind==='zone_score')return (teams[e.team]||'第 '+e.team+' 组')+' 占点 +1（'+e.player+' 充能）';
  if(e.kind==='reflect')return e.player+' 招架反弹，'+e.attacker+' -'+e.damage;
  if(e.kind==='charge_release')return e.player+' 重拳释放 · '+e.damage+' 伤害（蓄力 '+e.ratio+'）';
  if(e.kind==='grab')return e.player+' 抓住了 '+e.target;
  if(e.kind==='throw')return e.player+' 投掷 '+e.target+' · 落点命中 '+e.collide+' 人';
  if(e.kind==='mark')return e.player+' 被标记，受到伤害 +50%';
  if(e.kind==='trail_hit')return e.player+' 踩中刀痕 -'+e.damage;
  if(e.kind==='skill')return e.player+' 发动技能「'+e.skill+'」';
  if(e.kind==='ultimate')return e.player+' 释放大招「'+e.skill+'」';
  if(e.kind==='charge')return e.player+' 在充能带蓄能';
  if(e.kind==='energy_pickup')return e.player+' 拾取能量球 · '+e.energy+'/5';
  if(e.kind==='energy_drop')return e.player+' 打碎箱子掉出能量球';
  if(e.kind==='guard')return e.player+' 招架了 '+e.attacker+'，反击已蓄力';
  if(e.kind==='counter')return e.player+' 反击命中 '+e.target;
  if(e.kind==='hit')return e.player+' 命中 '+e.target+' · 距离 '+e.distance+' · 对方生命值 '+e.hp+' · 当前 '+e.score+' 分';
  if(e.kind==='miss')return e.player+' 攻击未命中 · 范围内没有可命中的角色';
  if(e.kind==='mode')return '教师切换到 '+e.label;
  return '本轮结束，服务端已保留本轮结果';
}
async function teacherLog(){
 while(true){
  if(!document.body.classList.contains('clean')){
    try{
      const {events}=await request('/api/log');
      const sample=events.slice(0,6);
      const stamp=sample.map(e=>e.id).join(',');
      if(stamp!==logRevision){
        logRevision=stamp;$('events').replaceChildren();
        for(const event of sample){
          const item=document.createElement('li');item.textContent=eventText(event);$('events').append(item);
        }
      }
    }catch{}
  }
  await wait(600);
 }
}
async function initTeacher(){
 $('teacher-panel').hidden=false;
 for(const button of document.querySelectorAll('[data-mode]')){
  button.onclick=async ()=>{
   const all=document.querySelectorAll('[data-mode]');
   all.forEach(b=>{b.disabled=true});
   try{accept(await request('/api/mode',{mode:button.dataset.mode}));}
   catch(e){$('http-log').textContent=e.message;}
   finally{all.forEach(b=>{b.disabled=false});}
  };
 }
 $('force').onclick=async ()=>{
   $('force').disabled=true;
   try{
     accept(await request('/api/force',{}));
     $('http-log').textContent='POST /api/force · 200 · 强制开赛';
   }catch(e){$('http-log').textContent=e.message;}
   finally{$('force').disabled=false;}
 };
 $('probe').onclick=async ()=>{
   try{
     const next=await request('/api/state');accept(next);
     const data=next.players.slice(0,2).map(p=>p[1]+' ('+p[3]+', '+p[4]+')').join('、');
     $('http-log').textContent='GET /api/state · 200 · '+next.players.length+' 人 · '+(data||'当前空场');
   }catch(e){$('http-log').textContent='请求失败 · '+e.message}
 };
 $('probe-404').onclick=async ()=>{
   try{await request('/不存在的页面');}
   catch(e){$('http-log').textContent='GET /不存在的页面 · '+(e.status||'连接失败')+' · '+e.message}
 };
 $('clear').onclick=async ()=>{
   try{
     await request('/api/clear',{});$('http-log').textContent='';logRevision='';$('events').replaceChildren();
   }catch(e){$('http-log').textContent=e.message}
 };
 $('fullscreen').onclick=async ()=>{
   document.body.classList.add('clean');window.scrollTo(0,0);
   try{
     if(!document.documentElement.requestFullscreen)throw Error();
     await document.documentElement.requestFullscreen();
   }catch{document.body.classList.remove('clean');window.open('/screen','_blank','noopener');}
 };
 document.addEventListener('fullscreenchange',()=>{
   if(!document.fullscreenElement)document.body.classList.remove('clean');
 });
 try{
   const {urls}=await request('/api/room');
   if(!urls.length){
     $('invite-note').textContent='单机预演或尚未找到局域网地址。可先开两个玩家窗口。';
   }else{
     const select=$('lan-address');
     urls.forEach((addr,i)=>{
       const option=document.createElement('option');option.value=addr;option.textContent=addr;select.append(option);
     });
     const entry=$('join-address');
     const tip=urls.length>1?'有多个地址时，选连接课堂路由器的网卡 IPv4。':'将此地址发给学生，在电脑浏览器输入。';
     const update=()=>{entry.value=select.value;$('invite-note').textContent=tip};
     select.hidden=urls.length===1;
     select.onchange=update;update();
     $('copy-address').onclick=async()=>{
       try{await navigator.clipboard.writeText(entry.value);$('invite-note').textContent='已复制登录地址。'}
       catch{entry.focus();entry.select();$('invite-note').textContent='地址已选中，按 Ctrl+C 复制。'}
     };
     $('invite').hidden=false;
   }
 }catch(e){$('invite-note').textContent=e.message}
 teacherLog();
}

(async()=>{
 try{
  const info=await request('/api/info');
  roles=info.roles;teams=info.teams;limit=info.limit;
  // sprite 数组按服务端角色数重建，新增英雄不用再改前端常量。
  sprites.length=0;roles.forEach((_,i)=>sprites.push(image('/assets/fighter-'+i+'.png')));
  attackSprites.length=0;roles.forEach((_,i)=>attackSprites.push([0,1,2,3].map(f=>image('/assets/attack-'+i+'-'+f+'.png'))));
  weaponArt=info.weaponArt||{};
  baseFacing=info.baseFacing||[];
  weaponSprites.length=0;roles.forEach((_,i)=>weaponSprites.push(weaponArt[i]?image('/assets/weapon-'+i+'.png'):null));
  // 大招起手 4 帧：目前只有挂武器的新 10 人（带 weaponArt 的角色），其余留空走原逻辑。
  ultSprites.length=0;roles.forEach((_,i)=>ultSprites.push(weaponArt[i]?[0,1,2,3].map(f=>image('/assets/ult-'+i+'-'+f+'.png')):null));
  hitstopMs=Number(info.hitstopMs)||70;buildRoles();
  for(const [id,name] of Object.entries(teams)){
    const option=document.createElement('option');option.value=id;option.textContent=name;$('team').append(option);
  }
 }catch{connectNotice('页面未连上本机服务。请确认开房窗口还在。')}
 if(playerPage)initPlayer();
 if(teacher)initTeacher();
  // 音效：首次任意手势解锁 AudioContext（浏览器自动播放策略），静音按钮三页通用。
  const soundBtn=$('sound-toggle');
  const syncSound=()=>{soundBtn.textContent=isMuted()?'音效关':'音效开';soundBtn.setAttribute('aria-pressed',String(!isMuted()))};
  syncSound();
  soundBtn.onclick=()=>{unlock();toggleMute();syncSound()};
  const firstGesture=()=>{unlock();window.removeEventListener('keydown',firstGesture);window.removeEventListener('pointerdown',firstGesture)};
  window.addEventListener('keydown',firstGesture);
  window.addEventListener('pointerdown',firstGesture);
  if(location.pathname==='/screen')document.body.classList.add('clean');
 startRenderer({canvas,ctx,size,poses,ground,sprites,attackSprites,ultSprites,weaponSprites,weaponArt,baseFacing,color,teacher,showNames:()=>$('names').checked,onError:connectNotice,frame:()=>({player,players,state,reached,hitFlashAt,hitstopMs})});
 poll();
})();
