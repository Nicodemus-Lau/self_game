import {request} from './net.js';
import {startRenderer} from './render.js';
import {weaponArt} from './feature_views.js';
'use strict';

const $ = id => document.getElementById(id);
// 版本号直接显示在左上角：如果看不到 v7，说明还在跑旧的擂台窗口。
const BUILD='v7 · 2026-12-11';
const teacher = location.pathname === '/teacher';
const playerPage = location.pathname === '/';
const canvas = $('world');
const ctx = canvas.getContext('2d', {alpha:false});
const size = {w:1600, h:806};
const modes = {
  join:['进退房间','用学生页加入或退出。此阶段只显示在场状态。'],
  move:['同步移动','用 WASD 移动。攻击和闪避在此阶段关闭。'],
  combat:['命中练习','先在距离外攻击，再靠近测试扣血。'],
  match:['全班对战','3 分钟计时，练习分清零。击倒得 1 分。']
};
const shortcuts = {ArrowUp:'up', KeyW:'up', ArrowDown:'down', KeyS:'down',
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right'};
const upgradeKeys = {Digit1:0, Numpad1:0, Digit2:1, Numpad2:1, Digit3:2, Numpad3:2};
const upgradeLabels = {damage:'重拳',reach:'长臂',haste:'快招',berserk:'逆风',armor:'铁壁',
  vigor:'强身',regen:'回春',aegis:'韧甲',speed:'疾行',dashcd:'轻盈',dashlen:'疾风',
  focus:'专注',arcane:'秘技',edge:'磨刃',venom:'淬毒',supply:'补给',scav:'拾荒',swift:'连捷'};
const sprites = Array.from({length:6}, (_, i) => image('/assets/fighter-'+i+'.png'));
const ground = image('/assets/arena.jpg');
const keys = new Set();
const poses = new Map();
let roles = [], teams = {}, passives = [], skillBook = [], players = [], state = null, reached = 0;
let player = null, revision = 0, generation = 0, seq = 0;
// 输入按发生顺序排队，一次轮询发一个动作：130ms 内连按 Q+E、J+J 不再互相覆盖。
const inputQueue = [];
let prevCastSeq = 0;
let limit = 30, failures = 0, lastRank = '', logRevision = '';
// 不变的外观/颜色/名称表由 /api/info 一次下发，状态包只带会变的数据。
let staticTables = {weapons:{},skills:{},upgrades:{}};
let currentOffer = null, choiceBusy = false, choiceSignature = '', choiceRemain = 0;
let floats = [], prevStacks = new Map();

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
function queueInput(action){
  // 队列上限防止页面卡住时按键无限堆积；满了就丢最新的，保留先按的动作。
  if(inputQueue.length<8)inputQueue.push(action);
}
function dropControls(){
  keys.clear();inputQueue.length=0;
  attackHeld=false;pendingSkill=null;
}
function joinState(identity, resume=0){
  generation++;
  player=identity;
  seq=resume;
  dropControls();
  floats=[];prevStacks=new Map();prevCastSeq=0;
  pred=null;lastSelf=null;renderBuffs.signature='';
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

const EMPTY_ACTION={attack:false,dash:false,skill:null,ult:false};
let smoothRtt=0;
// 手感相关：按住 J 连续普攻；本地预测自己的位置，按键立即有反应。
let attackHeld=false, pendingSkill=null, pred=null, predSpeed=285, lastSelf=null;
let shake=0, ownSwingAt=0, lastSwingAt=0;
// 流畅模式（F2）：关掉他人特效、把像素比压到 1，弱机/多开时用。
let smoothMode=false;
try{smoothMode=localStorage.getItem('arena-smooth')==='1'}catch{}
let perfOverlay=null, perfVisible=false, lastStats=null, smoothHintAt=0;
function localPredict(){
  // 本地按服务端同一套方向输入推进自己的位置；accept() 再用服务器位置软校正。
  const own=players.find(p=>p.id===player?.id);
  if(!own)return null;
  const live=state&&['combat','match'].includes(state.mode)&&!state.finished;
  if(!live||own.hp<=0){pred={x:own.x,y:own.y};localPredict.at=0;return pred}
  const [dx,dy]=formControls();
  pred=pred||{x:own.x,y:own.y};
  const magnitude=Math.max(1,Math.hypot(dx,dy));
  if(dx||dy){
    const now=performance.now();
    const dt=Math.min(.05,(now-(localPredict.at||now))/1000);
    localPredict.at=now;
    pred.x+=dx*predSpeed*dt/magnitude;
    pred.y+=dy*predSpeed*dt/magnitude;
    pred.x=Math.max(70,Math.min(1530,pred.x));
    pred.y=Math.max(54,Math.min(690,pred.y));
  } else localPredict.at=0;
  return pred;
}
function reconcileSelf(own, stamp){
  if(!own||own.hp<=0){pred={x:own?.x||0,y:own?.y||0};lastSelf=null;return}
  if(!pred){pred={x:own.x,y:own.y};lastSelf={x:own.x,y:own.y,t:stamp};return}
  // 用服务器位移估算真实移速，让预测和强化/武器加成一致（原来把单位写错，预测会偏慢）。
  if(lastSelf&&own.hp>0){
    const dt=(stamp-lastSelf.t)/1000;
    const dist=Math.hypot(own.x-lastSelf.x,own.y-lastSelf.y);
    if(dt>0.05&&dist>2){
      const estimate=dist/dt;
      if(estimate>40&&estimate<600)predSpeed=predSpeed*.85+estimate*.15;
    }
  }
  lastSelf={x:own.x,y:own.y,t:stamp};
  const ex=own.x-pred.x, ey=own.y-pred.y, error=Math.hypot(ex,ey);
  if(error>90){pred.x=own.x;pred.y=own.y}            // 被击退/重生：直接对齐
  else if(error>1){pred.x+=ex*.18;pred.y+=ey*.18}    // 否则每包软校正
}
async function poll(){
  const epoch=generation;
  const started=performance.now();
  let sent=null;
  try{
    let packet;
    if(player){
      const [dx,dy]=formControls();
      sent=inputQueue.shift()||(attackHeld?{attack:true}:EMPTY_ACTION);
      // 按住 J 时本地也按约 450ms 甩一次武器，不等服务器特效回来才有挥击感。
      if((attackHeld||sent.attack)&&performance.now()-lastSwingAt>450){
        lastSwingAt=performance.now();ownSwingAt=lastSwingAt;
      }
      persistSequence(++seq);
      packet=await request('/api/input',{token:player.token,seq,dx,dy,
        attack:sent.attack||false,dash:sent.dash||false,skill:sent.skill??null,
        ult:sent.ult||false});
    }else{
      packet=await request('/api/state');
    }
    if(epoch===generation){
      accept(packet);
      if(failures)connectNotice('');
      failures=0;
      sent=null;                       // 已送达，队列里不用补回
    }
  }catch(error){
    if(epoch===generation){
      // 网络失败时把动作放回队首，技能/攻击不会因为一次丢包凭空消失。
      if(sent&&sent!==EMPTY_ACTION&&error.status!==401)inputQueue.unshift(sent);
      if(error.status===401){
        joinState(null);
        $('join-error').textContent=error.message;
        connectNotice('');
      }else if(++failures>=3){
        connectNotice('连接暂时中断，正在重试。');
      }
    }
  }finally{
    const spent=performance.now()-started;
    smoothRtt=smoothRtt?smoothRtt*.8+spent*.2:spent;
    // 帧率已经偏低时把轮询放宽，别让弱机同时扛渲染和请求（本地预测兜住移动手感）。
    const lowFps=(lastStats?.fps||60)<42&&!smoothMode;
    const base=player?(lowFps?100:70):teacher?(smoothMode?160:125):(lowFps?140:130);
    const gap=Math.min(160,base+Math.max(0,smoothRtt-base*.5));
    setTimeout(poll,Math.max(12,gap-spent));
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
  const before=new Map(players.map(p=>[p.id,p]));
  state=next; revision=next.rev; reached=performance.now();
  players=next.players.map(row=>{
    const [id,name,role,x,y,hp,score,facing,shield,team,bonus,dmg,maxHp]=row;
    return {id,name,role,x,y,hp,score,facing,shield,team,bonus,dmg,maxHp};
  });
  const stamp=performance.now();
  // 技能命中由特效画带技能名的飘字，普通掉血才用 -N，避免同一次命中两个数字。
  const skillHits=(next.fx||[]).filter(e=>e[0]==='skill_hit')
    .map(e=>({x:e[2],y:e[3]+25}));
  // 同一次轮询内的多次命中合并成一个飘字；血量上升是重生，不推。
  for(const p of players){
    const old=before.get(p.id);
    if(old&&old.hp>0&&p.hp<old.hp){
      if(skillHits.some(s=>Math.abs(s.x-old.x)<40&&Math.abs(s.y-old.y)<40))continue;
      floats.push({kind:'hit',x:old.x,y:old.y,
        amount:old.hp-p.hp,t:stamp,color:p.id===player?.id?'#ff8c79':'#ffe9a9'});
    }
  }
  const upgrade=next.features?.upgrades;
  const nowStacks=new Map((upgrade?.stacks||[]).map(([id,list])=>[id,new Map(list)]));
  if(player){
    const old=prevStacks.get(player.id)||new Map();
    const current=nowStacks.get(player.id)||new Map();
    const own=players.find(p=>p.id===player.id);
    for(const [key,count] of current){
      const delta=count-(old.get(key)||0);
      if(delta>0&&own)floats.push({kind:'buff',x:own.x,y:own.y,
        text:(upgradeLabels[key]||key)+' +'+delta,
        color:(staticTables.upgrades?.colors||{})[key]||'#78e8f1',t:stamp,pid:player.id});
    }
  }
  prevStacks=nowStacks;
  // 施法提示：自己与观战页显示技能名，同时让该角色光环闪一下。
  const cast=next.features?.skills?.cast;
  if(cast&&cast[2]>prevCastSeq){
    prevCastSeq=cast[2];
    const actor=players.find(p=>p.id===cast[0]);
    if(actor&&(player?.id===cast[0]||location.pathname==='/screen')){
      floats.push({kind:'buff',x:actor.x,y:actor.y,text:cast[1],
        color:'#78e8f1',t:stamp,pid:cast[0]});
    }
  }
  floats=floats.filter(f=>stamp-f.t<1300);
  // 自己：用本地预测位置渲染，服务器位置用于软校正；技能冷却快好时补发缓冲的技能。
  const ownNow=players.find(p=>p.id===player?.id);
  if(ownNow&&player){player.role=ownNow.role;player.team=ownNow.team}
  // 打击感：自己掉血/击倒对手时给一点屏幕震动。
  const oldOwn=before.get(ownNow?.id);
  if(oldOwn&&ownNow){
    if(oldOwn.hp>ownNow.hp)shake=Math.max(shake,Math.min(9,3+(oldOwn.hp-ownNow.hp)*.18));
    if(oldOwn.score<ownNow.score)shake=Math.max(shake,7);
  }
  shake*=.86;
  reconcileSelf(ownNow,stamp);
  if(pendingSkill&&ownNow){
    const cd=(next.features?.skills?.cd||[]).find(([id])=>id===player.id)?.[1]||[0,0];
    if(performance.now()>pendingSkill.expire)pendingSkill=null;
    else if(cd[pendingSkill.slot]<=.02){queueInput({skill:pendingSkill.slot});pendingSkill=null}
  }
  const keys=new Set();
  for(const p of players){
    keys.add(p.id);
    const pos=poses.get(p.id);
    if(!pos || Math.hypot(p.x-pos.x,p.y-pos.y)>180)poses.set(p.id,{x:p.x,y:p.y,xv:0});
  }
  for(const id of poses.keys())if(!keys.has(id))poses.delete(id);
  hud();
}

function buffLayer(){
  let layer=$('field').querySelector('.buff-hud');
  if(!layer){
    layer=document.createElement('div');
    layer.className='buff-hud';layer.hidden=true;
    layer.setAttribute('role','status');layer.setAttribute('aria-label','当前被动');
    $('field').append(layer);
  }
  return layer;
}
// 被动徽章：角色/武器/技能三类被动统一显示在技能条上方，带剩余秒数。
function renderBuffs(){
  const layer=buffLayer();
  const rows=(state?.features?.buffs||[]).find(([id])=>id===player?.id)?.[1]||[];
  const keys=rows.map(row=>row[0]).join('|');
  if(keys!==renderBuffs.signature){
    renderBuffs.signature=keys;
    layer.replaceChildren();
    for(const [key] of rows){
      const chip=document.createElement('span');
      chip.className='buff-chip';chip.dataset.key=key;
      const info=(staticTables.buffs||{})[key]||{};
      chip.style.setProperty('--buff-color',info.color||'#8cccf7');
      const name=document.createElement('b');name.textContent=info.name||key;
      const time=document.createElement('small');
      chip.append(name,time);layer.append(chip);
    }
  }
  if(!rows.length){layer.hidden=true;return}
  layer.hidden=false;
  for(const [i,[key,remain,stacks]] of rows.entries()){
    const chip=layer.children[i];if(!chip)continue;
    chip.lastChild.textContent=remain.toFixed(1)+'s'+(stacks>1?' ×'+stacks:'');
  }
}

// 底部装备栏：武器建模 + 两条武器被动、三条角色被动、Q/E/R 技能与技能被动、能量条。
// 只用一次建 DOM，之后每次轮询只改文字与样式，避免重建导致点击丢失。
let loadout=null, loadoutSig='';
const CONSTANT_PASSIVES=new Set(['borrow','serpent','chin','rhythm','thick','steel','snakeeye']);
function ensureLoadout(){
  if(loadout)return loadout;
  loadout=document.createElement('div');
  loadout.className='loadout';loadout.hidden=true;
  loadout.innerHTML=`
    <div class="lo-weapon">
      <canvas class="lo-art" width="96" height="96"></canvas>
      <div class="lo-winfo"><b class="lo-wname">空手</b>
        <small class="lo-wstats">伤害 34</small>
        <em class="lo-wpass">无武器被动</em></div>
    </div>
    <div class="lo-passlist"></div>
    <div class="lo-skills">
      <button type="button" class="lo-skill" data-slot="0"><i>Q</i><b>技能</b><small>被动</small><u></u></button>
      <button type="button" class="lo-skill" data-slot="1"><i>E</i><b>技能</b><small>被动</small><u></u></button>
      <button type="button" class="lo-skill lo-ult" data-slot="ult"><i>R</i><b>终极</b><small>能量 0%</small><u></u></button>
    </div>`;
  $('field').append(loadout);
  loadout.querySelector('[data-slot="0"]').onclick=e=>{castSkill(0);e.currentTarget.blur()};
  loadout.querySelector('[data-slot="1"]').onclick=e=>{castSkill(1);e.currentTarget.blur()};
  loadout.querySelector('[data-slot="ult"]').onclick=e=>{castUlt();e.currentTarget.blur()};
  return loadout;
}
function buildLoadout(own, weaponKey, ammo){
  const panel=ensureLoadout();
  const skins=staticTables.weapons?.skins||{}, passives=staticTables.weapons?.passives||{};
  const skin=skins[weaponKey], pass=passives[weaponKey];
  const canvas=panel.querySelector('.lo-art');
  const c=canvas.getContext('2d');
  c.clearRect(0,0,48,48);c.save();c.scale(2,2);c.translate(24,24);c.rotate(-.62);
  if(skin)weaponArt(c,skin.art,skin.tint,17);
  else{
    c.strokeStyle='#5b6b82';c.lineWidth=2;c.beginPath();
    c.arc(0,-6,6,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(0,0);c.lineTo(0,12);c.stroke();
  }
  c.restore();
  panel.querySelector('.lo-wname').textContent=skin?skin.name+(skin.ammo?' '+ammo+'/'+skin.ammo:''):'空手';
  panel.querySelector('.lo-wstats').textContent=skin
    ?(skin.kind==='ranged'?'远程':'近战')+(skin.ammo?' · 余弹 '+ammo:' · 无弹药消耗')
    :'空手伤害 34';
  panel.querySelector('.lo-wpass').textContent=pass
    ?pass.name+(pass.extra_name?' + '+pass.extra_name:'')
    :'无武器被动';
  // 角色三条被动
  const list=panel.querySelector('.lo-passlist');
  const rows=passivesOf(own.role);
  list.replaceChildren();
  for(const item of rows){
    const chip=document.createElement('span');chip.className='lo-pass';chip.dataset.key=item.key;
    const icon=document.createElement('i');icon.textContent=item.name.slice(0,1);
    const body=document.createElement('span');
    const name=document.createElement('b');name.textContent=item.name;
    const state=document.createElement('small');state.textContent=item.hint;
    body.append(name,state);chip.append(icon,body);list.append(chip);
  }
  // Q/E/R 名称与技能被动
  const names=staticTables.skills?.names?.[own.role]||['Q','E'];
  const info=staticTables.skills?.info||{};
  for(const slot of [0,1]){
    const button=panel.querySelector(`[data-slot="${slot}"]`);
    button.querySelector('b').textContent=names[slot];
    const skill=info[names[slot]];
    button.querySelector('small').textContent='被动 '+(skill?.passive||'—');
    button.style.setProperty('--lo-color',(staticTables.skills?.fx_colors||{})[skill?.fx]||'#8cccf7');
  }
  const ult=(staticTables.ults||[])[own.role];
  const ultBtn=panel.querySelector('[data-slot="ult"]');
  if(ult){
    ultBtn.querySelector('b').textContent=ult.name;
    ultBtn.style.setProperty('--lo-color',ult.color||'#ffd275');
    ultBtn.title='终极技能 · '+ult.name+'：'+ult.hint;
  }
  loadoutSig=[weaponKey,own.role,ammo>0?1:0].join('|');
}
function passivesOf(role){
  const rows=passives[role];
  if(!Array.isArray(rows))return [];
  return rows;
}
function renderLoadout(){
  const own=players.find(p=>p.id===player?.id);
  const active=playerPage&&player&&own&&state&&!state.finished
    &&['combat','match'].includes(state.mode)&&own.hp>0;
  if(!active){if(loadout)loadout.hidden=true;return}
  const arm=(state.features?.weapons?.self||[]).find(([id])=>id===own.id);
  const weaponKey=arm?.[1]||'', ammo=arm?.[2]||0;
  const sig=[weaponKey,own.role,ammo>0?1:0].join('|');
  if(sig!==loadoutSig)buildLoadout(own,weaponKey,ammo);
  const panel=ensureLoadout();
  panel.hidden=false;
  const cd=(state.features?.skills?.cd||[]).find(([id])=>id===own.id)?.[1]||[0,0];
  const energy=(state.features?.skills?.energy||[]).find(([id])=>id===own.id)?.[1]||0;
  for(const slot of [0,1]){
    const button=panel.querySelector(`[data-slot="${slot}"]`);
    const ready=cd[slot]<=0;
    button.classList.toggle('cooling',!ready);
    button.disabled=!ready;
    button.querySelector('u').style.height=ready?'0%':Math.min(100,cd[slot]/12*100)+'%';
    if(!ready)button.querySelector('small').textContent=cd[slot].toFixed(1)+'s';
    else{
      const skill=(staticTables.skills?.info||{})[(staticTables.skills?.names?.[own.role]||[])[slot]];
      button.querySelector('small').textContent='被动 '+(skill?.passive||'—');
    }
  }
  const ultBtn=panel.querySelector('[data-slot="ult"]');
  const readyUlt=energy>=100;
  ultBtn.classList.toggle('ready',readyUlt);
  ultBtn.disabled=!readyUlt;
  ultBtn.querySelector('small').textContent='能量 '+Math.round(energy)+'%';
  const fill=ultBtn.style.getPropertyValue('--lo-color')||'#ffd275';
  ultBtn.style.background=`linear-gradient(to top, ${fill}44 ${Math.min(100,energy)}%, #152238 ${Math.min(100,energy)}%)`;
  // 角色被动：触发中的亮起并显示剩余秒数，常驻被动保持半亮。
  const buffRows=((state.features?.buffs||[]).find(([id])=>id===own.id)?.[1])||[];
  const byKey=new Map(buffRows.map(row=>[row[0],row]));
  for(const chip of panel.querySelectorAll('.lo-pass')){
    const key=chip.dataset.key;
    const row=byKey.get(key);
    const constant=CONSTANT_PASSIVES.has(key);
    chip.classList.toggle('on',!!row);
    chip.classList.toggle('always',constant&&!row);
    if(row)chip.querySelector('small').textContent=row[1].toFixed(1)+'s'+(row[2]>1?' ×'+row[2]:'');
    else{
      const def=passivesOf(own.role).find(item=>item.key===key);
      chip.querySelector('small').textContent=def?def.hint:'';
    }
  }
}

function hud(){
  const own=players.find(p=>p.id===player?.id);
  if(own){
    const status=[];
    if(own.dmg)status.push('攻 '+own.dmg);
    const arms=state.features?.weapons;
    const mineArm=(arms?.self||[]).find(([id])=>id===own.id);
    const weaponKey=mineArm?.[1];
    if(weaponKey){
      const label=staticTables.weapons?.names?.[weaponKey]||weaponKey;
      const passive=staticTables.weapons?.passives?.[weaponKey];
      status.push(label+(passive?' · '+passive.name:''));
      if(passive)$('you').title=label+' 被动 · '+passive.name+'：'+passive.hint;
    }else $('you').title='';
    const levels=new Map((state.features?.upgrades?.stacks||[])
      .find(([id])=>id===player?.id)?.[1]||[]);
    for(const [key,count] of levels)status.push((upgradeLabels[key]||key)+' '+count);
    $('you').textContent=own.name+' · '+teams[own.team]
      +(status.length?' · '+status.join(' · '):'');
  }
  $('count').textContent=players.length+' / '+limit;
  $('stage-name').textContent=modes[state.mode]?.[0]||'擂台';
  $('clock').textContent=state.seconds===null?'—':formatSeconds(state.seconds);
  $('clock').classList.toggle('urgent',state.mode==='match'&&!state.finished
    &&state.seconds!==null&&state.seconds<=30);
  $('timer-caption').textContent=state.mode==='match'?(state.finished?'本轮已结束':'本轮剩余'):'课堂练习';
  $('rank-caption').textContent=state.mode==='match'?'小组积分前三':'小组练习积分';
  $('control-state').textContent=state.finished?'本轮已结束':state.mode==='join'?'等候教师开放移动':
    state.mode==='move'?'本阶段仅开放移动':'K 沿当前移动方向闪避，松键后沿上一次移动方向';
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
    $('message-detail').textContent=winning?winning+' 分；同分按组号排展示名次':'教师可以重新开始一轮';
  }else if(!players.length){
    $('message-title').textContent='擂台已就绪';
    $('message-detail').textContent=teacher?'在下方教师台查看学生登录地址，或打开玩家页预演。':'进入玩家页后选择角色。';
  }
  $('message').hidden=(!state.finished&&players.length>0)||(playerPage&&!player);
  if(teacher){
    for(const button of document.querySelectorAll('[data-mode]')){
      button.setAttribute('aria-pressed',String(button.dataset.mode===state.mode));
    }
    $('mode-help').textContent=modes[state.mode]?.[1]||'';
  }
  renderLoadout();
  renderUpgrade();
}

function skillLayer(){
  let layer=$('field').querySelector('.skill-hud');
  if(!layer){
    layer=document.createElement('div');
    layer.className='skill-hud';layer.hidden=true;
    layer.setAttribute('role','group');layer.setAttribute('aria-label','技能冷却');
    $('field').append(layer);
  }
  return layer;
}

// 技能施放：冷却只差一点时先记住，冷却好立刻补发（服务端也有同样的缓冲）。
function castSkill(slot){
  if(!player||!state||state.finished||!['combat','match'].includes(state.mode))return;
  const cd=(state.features?.skills?.cd||[]).find(([id])=>id===player.id)?.[1]||[0,0];
  if(cd[slot]>.35)return;
  if(cd[slot]>0){pendingSkill={slot,expire:performance.now()+500};return}
  queueInput({skill:slot});
}
// 终极技能：能量满 100 才能放，按 R 或点底部 R 键。
function castUlt(){
  if(!player||!state||state.finished||!['combat','match'].includes(state.mode))return;
  const own=players.find(p=>p.id===player.id);
  const energy=(state.features?.skills?.energy||[]).find(([id])=>id===player.id)?.[1]||0;
  if(energy<100||!own?.hp)return;
  queueInput({ult:true});
}

function renderSkills(){
  const layer=skillLayer();
  if(!playerPage||!player||!state||!['combat','match'].includes(state.mode)||state.finished){
    if(!layer.hidden){layer.hidden=true;layer.replaceChildren()}
    return;
  }
  const cd=(state.features?.skills?.cd||[]).find(([id])=>id===player.id)?.[1]||[0,0];
  const names=staticTables.skills?.names?.[player.role]||['Q 技能','E 技能'];
  // 按钮只建一次，轮询只更新文字：避免点击途中按钮被重建导致 click 丢失，
  // 也避免焦点反复落在被移除的 BUTTON 上吞掉键盘。
  if(layer.querySelectorAll('.skill-button').length!==2){
    layer.replaceChildren();
    for(const i of [0,1]){
      const button=document.createElement('button');
      button.type='button';button.className='skill-button';
      // 点完按钮立刻失焦，否则焦点留在 BUTTON 上会吞掉后续 WASD/Q/E 键盘操作。
      button.onclick=()=>{castSkill(i);button.blur()};
      layer.append(button);
    }
  }
  for(const [i,button] of [...layer.querySelectorAll('.skill-button')].entries()){
    button.classList.toggle('cooling',cd[i]>0);
    button.textContent=(i?'E ':'Q ')+names[i]+(cd[i]>0?' '+cd[i].toFixed(1)+'s':'');
    button.disabled=cd[i]>0;
  }
  layer.hidden=false;
}

function upgradeLayer(){
  let layer=$('field').querySelector('.upgrade-offer');
  if(!layer){
    layer=document.createElement('div');
    layer.className='upgrade-offer';layer.hidden=true;
    layer.setAttribute('role','group');layer.setAttribute('aria-label','局内三选一强化');
    $('field').append(layer);
  }
  return layer;
}

function renderUpgrade(){
  const layer=upgradeLayer();
  const offers=state?.features?.upgrades?.offers;
  const mine=playerPage&&player?offers?.find(item=>item.player===player.id):null;
  currentOffer=mine||null;
  if(!mine||state.finished){
    if(!layer.hidden){layer.hidden=true;layer.replaceChildren()}
    choiceSignature='';choiceRemain=0;choiceBusy=false;
    return;
  }
  // 再次击倒只刷新剩余时间；时间回跳时重画，让倒计时条重新开始。
  if(mine.remain>choiceRemain+.5)choiceSignature='';
  choiceRemain=mine.remain;
  const signature=[mine.player,...mine.options.map(option=>option.key+':'+option.stack)].join('|');
  if(signature!==choiceSignature){
    choiceSignature=signature;
    layer.replaceChildren();
    const title=document.createElement('span');
    title.className='upgrade-title';title.textContent='击倒对手 · 三选一强化';
    layer.append(title);
    for(const [index,option] of mine.options.entries()){
      const card=document.createElement('button');
      card.type='button';card.className='upgrade-card';
      card.style.setProperty('--role-color',option.color||color(player.role));
      const num=document.createElement('span');num.className='upgrade-key';num.textContent=String(index+1);
      const name=document.createElement('b');name.textContent=option.label;
      const detail=document.createElement('small');
      detail.textContent=option.kind+' · '+option.stack+'/'+option.max+' 层';
      const desc=document.createElement('small');desc.textContent=option.desc||'';
      const bar=document.createElement('span');bar.className='upgrade-bar';
      bar.style.animationDuration=Math.max(.1,mine.remain)+'s';
      card.append(num,name,detail,desc,bar);
      card.disabled=choiceBusy;
      card.onclick=()=>{card.blur();takeUpgrade(index)};
      layer.append(card);
    }
  }
  layer.hidden=false;
}

async function takeUpgrade(index){
  if(!player||!currentOffer||choiceBusy)return;
  choiceBusy=true;
  const layer=upgradeLayer();
  for(const button of layer.querySelectorAll('.upgrade-card'))button.disabled=true;
  try{
    accept(await request('/api/choice',{token:player.token,index}));
  }catch(error){
    choiceBusy=false;
    for(const button of layer.querySelectorAll('.upgrade-card'))button.disabled=false;
    if(error.status===401)joinState(null);
    else connectNotice('强化选择未送达，可以再点一次。');
  }
}

function formatSeconds(n){
  return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
}
function buildRoles(){
  for(const [i,[name,style,hue]] of roles.entries()){
    const label=document.createElement('label'), radio=document.createElement('input');
    const graphic=document.createElement('img'), text=document.createElement('span');
    const n=document.createElement('b'), s=document.createElement('span');
    label.className='role';label.style.setProperty('--role-color',hue);
    radio.type='radio';radio.name='role';radio.value=i;radio.className='sr';radio.checked=i===0;
    graphic.alt='';graphic.src='/assets/fighter-'+i+'.png';
    n.textContent=name;s.textContent=style;text.append(n,s);
    // 被动与 Q/E 技能说明来自 /api/info，由服务端提供，前端只展示。
    const rows=passives[i]||[];
    for(const passive of rows){
      const line=document.createElement('span');line.className='role-passive';
      line.textContent='被动 · '+passive.name+'：'+passive.hint;
      line.title=passive.desc;
      text.append(line);
    }
    const book=skillBook[i];
    if(book){
      const line=document.createElement('span');line.className='role-skill';
      line.textContent='Q '+book.q.name+'（'+book.q.damage+' 伤害 / '+book.q.cd+'s · 被动 '
        +book.q.buff.name+'）'
        +' · E '+book.e.name+'（'+(book.e.damage?book.e.damage+' 伤害 / ':'辅助 / ')
        +book.e.cd+'s · 被动 '+book.e.buff.name+'）';
      line.title='Q · '+book.q.name+'：'+book.q.hint+'\n  技能被动 '+book.q.buff.name+'：'+book.q.buff.hint
        +'\nE · '+book.e.name+'：'+book.e.hint+'\n  技能被动 '+book.e.buff.name+'：'+book.e.buff.hint;
      text.append(line);
    }
    label.append(radio,graphic,text);$('role-list').append(label);
  }
}

// 图鉴：把 12 把武器（含被动）与 12 个技能（含伤害、冷却、动画颜色）都摆出来，
// 让学生不用等掉落也能看清「所有东西长什么样、怎么打」。
let codexPanel=null;
function initCodex(){
  if(codexPanel)return;
  const open=$('codex-open');
  codexPanel=document.createElement('section');
  codexPanel.className='codex';codexPanel.hidden=true;
  codexPanel.setAttribute('role','dialog');codexPanel.setAttribute('aria-label','武器与技能图鉴');
  const head=document.createElement('div');head.className='codex-head';
  const title=document.createElement('h2');title.textContent='武器与技能图鉴';
  const close=document.createElement('button');close.type='button';close.className='plain';
  close.textContent='关闭';close.onclick=closeCodex;
  head.append(title,close);
  const tip=document.createElement('p');tip.className='quiet';
  tip.textContent='场上每 10 秒在随机位置掉落一把随机武器，走上去自动拾取；远程武器出手会锁定最近敌人，被锁的人按 K 闪避可以躲开。';
  codexPanel.append(head,tip);
  const weapons=staticTables.weapons||{};
  if(weapons.skins){
    const h=document.createElement('h3');h.textContent='12 把武器 · 每把都有独立建模与被动';
    const grid=document.createElement('div');grid.className='codex-grid';
    for(const [key,skin] of Object.entries(weapons.skins)){
      const card=document.createElement('article');card.className='codex-card';
      const box=document.createElement('canvas');box.width=96;box.height=96;box.className='codex-art';
      const c=box.getContext('2d');c.scale(2,2);c.translate(24,24);c.rotate(-.62);
      weaponArt(c,skin.art,skin.tint,19);
      const body=document.createElement('div');
      const name=document.createElement('b');name.textContent=skin.name;
      const kindTag=document.createElement('small');
      const mag=skin.ammo?(' · '+skin.ammo+' 发'):'';
      kindTag.textContent=(skin.kind==='ranged'?'远程':'近战')+mag;
      const passive=weapons.passives?.[key]||{};
      const pn=document.createElement('span');pn.className='codex-passive';
      pn.textContent='被动 · '+(passive.name||'—');
      const ph=document.createElement('small');ph.textContent=passive.hint||'';
      body.append(name,kindTag,pn,ph);
      if(passive.extra_name){
        const en=document.createElement('span');en.className='codex-passive';
        en.textContent='附加 · '+passive.extra_name;
        const eh=document.createElement('small');eh.textContent=passive.extra_hint||'';
        body.append(en,eh);
      }
      card.append(box,body);grid.append(card);
    }
    codexPanel.append(h,grid);
  }
  if(skillBook.length){
    const h=document.createElement('h3');h.textContent='12 个主动技能 · 每个都有独立动画与伤害';
    const table=document.createElement('div');table.className='codex-skills';
    for(const [i,book] of skillBook.entries()){
      const row=document.createElement('div');row.className='codex-role';
      const who=document.createElement('b');who.textContent=roles[i]?.[0]||('角色 '+(i+1));
      who.style.color=color(i);
      row.append(who);
      for(const slot of ['q','e']){
        const entry=book[slot];
        const item=document.createElement('span');item.className='codex-skill';
        const dot=document.createElement('i');
        dot.style.background=(staticTables.skills?.fx_colors||{})[entry.fx]||'#8cccf7';
        const text=document.createElement('span');
        const passive=entry.buff?(' · 被动 '+entry.buff.name):'';
        text.textContent=slot.toUpperCase()+' '+entry.name+' · '
          +(entry.damage?entry.damage+' 伤害':'辅助')+' · '+entry.cd+'s'+passive+' · '+entry.hint;
        if(entry.buff)text.title='技能被动 · '+entry.buff.name+'：'+entry.buff.hint;
        item.append(dot,text);row.append(item);
      }
      table.append(row);
    }
    codexPanel.append(h,table);
  }
  if(passives.length){
    const h=document.createElement('h3');h.textContent='18 条角色被动 · 每人 3 条';
    const table=document.createElement('div');table.className='codex-skills';
    for(const [i,row] of passives.entries()){
      const line=document.createElement('div');line.className='codex-role three';
      const who=document.createElement('b');who.textContent=roles[i]?.[0]||('角色 '+(i+1));
      who.style.color=color(i);
      line.append(who);
      for(const passive of row){
        const item=document.createElement('span');item.className='codex-skill';
        const dot=document.createElement('i');
        dot.style.background=(staticTables.passiveColors||{})[passive.key]||'#8cccf7';
        const text=document.createElement('span');
        text.textContent=passive.name+' · '+passive.hint;
        text.title=passive.desc;
        item.append(dot,text);line.append(item);
      }
      table.append(line);
    }
    codexPanel.append(h,table);
  }
  document.body.append(codexPanel);
  open.onclick=()=>{codexPanel.hidden=false;open.blur()};
  codexPanel.addEventListener('click',event=>{if(event.target===codexPanel)closeCodex()});
}
function closeCodex(){
  if(codexPanel&&!codexPanel.hidden)codexPanel.hidden=true;
}

// 性能自检：F3 显示帧率/绘制耗时/网络延迟，F2 切流畅模式（关他人特效、像素比 1）。
function toggleSmooth(){
  smoothMode=!smoothMode;
  try{localStorage.setItem('arena-smooth',smoothMode?'1':'0')}catch{}
  connectNotice(smoothMode?'已开启流畅模式：关闭他人特效并把分辨率降到 1 倍（F2 关闭）'
    :'已关闭流畅模式（F2 重新开启）');
  setTimeout(()=>connectNotice(''),2600);
  updatePerf();
}
function ensurePerf(){
  if(perfOverlay)return perfOverlay;
  perfOverlay=document.createElement('div');
  perfOverlay.className='perf-overlay';perfOverlay.hidden=true;
  document.body.append(perfOverlay);
  return perfOverlay;
}
function togglePerf(){
  perfVisible=!perfVisible;
  const box=ensurePerf();
  box.hidden=!perfVisible;
  updatePerf();
}
function updatePerf(){
  if(!perfVisible)return;
  const box=ensurePerf();
  const stats=lastStats||{};
  const ping=Math.round(smoothRtt||0);
  const fps=Math.round(stats.fps||0);
  const draw=(stats.drawMs||0).toFixed(1);
  box.textContent=`${BUILD} · FPS ${fps} · 绘制 ${draw}ms · 延迟 ${ping}ms · ${players.length} 人`
    +` · ${smoothMode?'流畅模式':'标准画质'}${stats.lowFx?' · 低特效':''}`
    +`\nF2 流畅模式 / F3 关闭本面板`;
}

function initPlayer(){
  initCodex();
  try{
    const saved=JSON.parse(sessionStorage.getItem('arena-class')||'null');
    if(saved?.token)joinState(saved,Number(saved.seq)||0);
    else joinState(null);
  }catch{joinState(null)}
  $('join').disabled=!roles.length;
  $('join-form').addEventListener('submit',async event=>{
    event.preventDefault();
    $('join').disabled=true;
    try{
      const selection=new FormData(event.currentTarget).get('role');
      if(selection===null)throw Error('请先选择角色。');
      const entry=await request('/api/join',{name:$('alias').value,role:Number(selection),team:Number($('team').value)});
      joinState(entry);
      $('join').blur();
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
    if(e.code==='F2'){e.preventDefault();toggleSmooth();return}
    if(e.code==='F3'){e.preventDefault();togglePerf();return}
    if(e.code==='Escape')closeCodex();
    if(!player||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
    const active=document.activeElement;
    // 只有真正在文本框/下拉里打字才拦；按钮（含技能条、强化卡、模式键）不该吞掉游戏按键。
    const typing=(['INPUT','SELECT','TEXTAREA'].includes(active?.tagName)
      &&!active?.closest?.('.upgrade-offer,.entry'));
    if(typing)return;
    if(shortcuts[e.code]){e.preventDefault();keys.add(e.code)}
    if(e.code==='KeyJ'||e.code==='KeyK'){
      e.preventDefault();
      if(['combat','match'].includes(state?.mode)&&!state.finished){
        if(e.code==='KeyJ'){
          attackHeld=true;
          if(!e.repeat)queueInput({attack:true});
        }else if(!e.repeat)queueInput({dash:true});
      }
    }
    if(e.code==='KeyQ'||e.code==='KeyE'){
      e.preventDefault();
      if(!e.repeat)castSkill(e.code==='KeyQ'?0:1);
    }
    if(e.code==='KeyR'){
      e.preventDefault();
      if(!e.repeat)castUlt();
    }
    // 强化卡不吞掉 WASD / J / K；数字键 1-3（含小键盘）只在选择出现时生效。
    if(currentOffer&&!choiceBusy&&upgradeKeys[e.code]!==undefined){
      e.preventDefault();
      if(!e.repeat)takeUpgrade(upgradeKeys[e.code]);
    }
  });
  window.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='KeyJ')attackHeld=false;
  });
}

function eventText(e){
  if(e.kind==='join')return e.player+' 加入，玩家 #'+e.player_id+'，角色 '+e.role;
  if(e.kind==='leave')return e.player+' 离场 · '+e.reason;
  if(e.kind==='move')return e.player+' 发来方向 {dx:'+e.dx+', dy:'+e.dy+'} · 输入 #'+e.seq;
  if(e.kind==='loot')return '补给掉落 '+e.weapon+' · 被动 '+e.passive;
  if(e.kind==='pickup')return e.player+' 拾取 '+e.weapon+(e.ammo?'（'+e.ammo+' 发）':'')
    +' · 被动 '+e.passive+(e.hint?'：'+e.hint:'');
  if(e.kind==='recover')return e.player+' 的 '+e.weapon+' 触发回收，未消耗弹药（剩 '+e.ammo+'）';
  if(e.kind==='bonebreak')return e.player+' 的碎骨命中 '+e.target+' · 减速 '+e.slow+'%';
  if(e.kind==='dash')return e.player+' 闪避位移 {dx:'+e.dx+', dy:'+e.dy+'} · 无敌 '+e.dodge+' 秒';
  if(e.kind==='skill')return e.player+' 施放 '+e.name+' · 冷却 '+e.cd+' 秒';
  if(e.kind==='skill_hit')return e.player+' 的 '+e.name+' 命中 '+e.target+'，造成 '+e.damage+' 伤害';
  if(e.kind==='skill_wait')return e.player+' 的 '+['Q','E'][e.slot]+' 技能还需 '+e.remain+' 秒';
  if(e.kind==='skill_blocked')return e.player+' 昏迷，无法施法';
  if(e.kind==='shoot')return e.player+' 发射 '+e.weapon+(e.shots>1?' ×'+e.shots:'')
    +' · 剩余弹药 '+e.ammo
    +(e.locked?' · 锁定 '+e.locked:' · 未找到目标，直射')
    +(e.passive?' · 被动 '+e.passive:'');
  if(e.kind==='empty')return e.player+' 的 '+e.weapon+' 没有弹药，改为空手攻击';
  if(e.kind==='hit')return e.player+' 命中 '+e.target+' · 距离 '+e.distance+' · 对方生命值 '+e.hp+' · 当前 '+e.score+' 分';
  if(e.kind==='ult')return e.player+' 释放终极技 '+e.name;
  if(e.kind==='ult_wait')return e.player+' 能量不足（'+e.energy+'/100）';
  if(e.kind==='passive')return e.player+' 触发被动 · '+e.name;
  if(e.kind==='crit')return e.player+' 暴击 '+e.target+'，造成 '+e.damage+' 伤害';
  if(e.kind==='thorns')return e.player+' 反震 '+e.target+'，反弹 '+e.damage+' 伤害';
  if(e.kind==='double')return e.player+' 的连刺追加命中 '+e.target;
  if(e.kind==='upgrade_offer')return e.player+' 击倒 '+e.target+' · 获得强化选择';
  if(e.kind==='upgrade')return e.player+' 选择 '+e.label+' '+e.stack+'/'+(e.maximum||4);
  if(e.kind==='miss')return e.player+' 攻击未命中 · 范围内没有可命中的角色';
  if(e.kind==='mode')return '教师切换到 '+e.label+(e.seconds?' · '+e.seconds+' 秒':'');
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
 for(const button of document.querySelectorAll('[data-duration]')){
  button.onclick=()=>{$('match-seconds').value=button.dataset.duration;button.blur()};
 }
 for(const button of document.querySelectorAll('[data-mode]')){
  button.onclick=async ()=>{
   const all=document.querySelectorAll('[data-mode]');
   all.forEach(b=>{b.disabled=true});
   try{
     const body={mode:button.dataset.mode};
     if(body.mode==='match'){
       const seconds=Math.max(30,Math.min(900,Number($('match-seconds').value)||180));
       body.seconds=seconds;
     }
     accept(await request('/api/mode',body));
   }
   catch(e){$('http-log').textContent=e.message;}
   finally{all.forEach(b=>{b.disabled=false});}
  };
 }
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
 $('build').textContent=BUILD;
 try{
  const info=await request('/api/info');
  roles=info.roles;teams=info.teams;limit=info.limit;
  staticTables=info.static||staticTables;
  staticTables.buffs=info.buffs||{};
  staticTables.passiveColors=info.passiveColors||{};
  passives=info.passives||[];skillBook=info.skills||[];buildRoles();
  for(const [id,name] of Object.entries(teams)){
    const option=document.createElement('option');option.value=id;option.textContent=name;$('team').append(option);
  }
 }catch{connectNotice('页面未连上本机服务。请确认开房窗口还在。')}
 if(playerPage)initPlayer();
 if(teacher)initTeacher();
 if(location.pathname==='/screen')document.body.classList.add('clean');
 // ?codex 直接打开图鉴，方便课堂投屏或自动化核对画面。
 if(new URLSearchParams(location.search).has('codex')){initCodex();codexPanel.hidden=false}
 startRenderer({canvas,ctx,size,poses,ground,sprites,color,teacher,staticTables,
  showNames:()=>$('names').checked,onError:connectNotice,
  frame:()=>({player,players,state,reached,floats,selfPos:pred,
    ownSwingAt,shake,smoothMode}),
  onStats:stats=>{
    lastStats=stats;window.__dshStats=stats;
    if(perfVisible)updatePerf();
    // 连续低帧时提示一次，避免课堂里不知道可以开流畅模式。
    if(stats.fps<45&&!smoothMode&&!smoothHintAt){
      smoothHintAt=performance.now();
      connectNotice('帧率偏低：按 F2 开启流畅模式，F3 查看帧率');
    }
    if(stats.fps>52&&performance.now()-smoothHintAt>12000)smoothHintAt=0;
  }});
 // 自己的位置每帧本地推进，不等网络；服务端位置只在 accept() 里软校正。
 function predictLoop(){localPredict();requestAnimationFrame(predictLoop)}
 predictLoop();
 poll();
})();
