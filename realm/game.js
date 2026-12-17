/* 雾境战旗。直接打开 index.html 即可独立试玩，所有资源与逻辑都在本地。 */
(async () => {
'use strict';
const $=id=>document.getElementById(id);
await window.RealmFighters.ready;
const {Battle,types,factions,dist,bounty,gems,gemLimit}=window.Realm;
const view=$('view'),mini=$('mini'),dialog=$('dialog'),modal=$('modal');
const selected=new Set(),keys=new Set(),groups=new Map(),basic=['guard','archer','mage'];
const heroes=window.RealmHeroes.ids,special=heroes.map(k=>types[k].troop),kinds=basic.concat(special);
let currentTroop=null,gemKey='',lastBulletin=0;
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const timeLabel=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
let g,scene,started=false,rate=1,mode='',drag=null,miniDrag=false,miniTap=null;
let clock=0,meet=null,delay=0,hudTime=0,portraitKey='',queueKey='',noticeTimer;
let sound=false,synth=null;
let terrainCursor=null;
const roster=()=>g.units.filter(u=>!u.team&&u.hp>0&&selected.has(u.id));
function beep(notes=[560],wave='triangle'){
  if(!sound||!synth)return;
  if(synth.state==='suspended')synth.resume();
  notes.forEach((hz,i)=>{
    const osc=synth.createOscillator(),gain=synth.createGain(),when=synth.currentTime+i*.075;
    osc.type=wave;osc.frequency.value=hz;
    gain.gain.setValueAtTime(.054,when);gain.gain.exponentialRampToValueAtTime(.001,when+.14);
    osc.connect(gain);gain.connect(synth.destination);osc.start(when);osc.stop(when+.16);
  });
}
function notify(text){
  $('toast').textContent=text;$('toast').hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('toast').hidden=true,2400);
}
function select(units,append=false,toggle=false){
  if(!append)selected.clear();
  for(const u of units)if(u.hp>0&&u.team===0){
    if(toggle&&selected.has(u.id))selected.delete(u.id);
    else selected.add(u.id);
  }
  // 单选英雄时把其传授的兵种放入第四个招募位，队列中的其他兵种照常训练。
  if(selected.size===1){
    const spec=types[roster()[0]?.kind];
    if(spec?.troop)currentTroop=spec.troop;
    if(spec?.unlock)currentTroop=roster()[0].kind;
  }
  setMode('');hud();if(selected.size)beep([460]);
}
function centerArmy(){
  if(scene.zoom<.65)scene.magnify(1/scene.zoom);
  const u=g.leader(roster());
  if(u)scene.center(u.x,u.y);else scene.home();
}
function toggleOverview(){
  if(scene.zoom<=scene.minZoom+.001)centerArmy();
  else scene.magnify(scene.minZoom/scene.zoom);
  hud();
}
/* 鼠标悬空时看指向地形，移出战场后看所选队员脚下。触屏可直接点右上角查看规则。 */
function terrainPanel(){
  const u=roster()[0];
  const status=u?' · '+g.ground(u).name:'';
  const rows=Object.values(window.RealmTerrain.rules).map(r=>
    '<div><i style="--swatch:'+r.color+'"></i><strong>'+r.name+'</strong><span>'+r.info+'</span></div>').join('');
  popup('<h2>地形效果'+status+'</h2><div class="terrainList">'+rows+'</div>'+
    '<p>按每名队员脚下的地形结算。高地可提前发现敌人，武器射程不变。疏林会削弱箭矢与法术，包括溅射伤害。</p>'+
    '<p>右键下令时自动估算通行时间。按 <kbd>G</kbd> 切换全图，<kbd>空格</kbd> 定位所选部队。</p>'+
    '<button id="ok" class="primary">返回战场</button>');
  $('ok').onclick=closePopup;
}
/* 快速定位所选分队附近的补给，只移动镜头，仍由玩家决定是否前往。 */
function findSupply(){
  const u=g.leader(roster())||g.leader(g.army(0));
  if(!u||!g.sites.length){notify('等待下一批补给');return}
  const p=g.nearestSupply(u);
  if(scene.zoom<.65)scene.magnify(1/scene.zoom);
  scene.center(p.x,p.y);
  scene.marker={...p,born:clock,color:'#ffd56a'};
}
/* 全图公告只暴露争夺点和进度，无需先侦察桥面。定位与派兵分开，避免看一眼就调走全队。 */
function locatePrize(){
  if(!g.prize)return;
  if(scene.zoom<.65)scene.magnify(1/scene.zoom);
  scene.center(g.prize.x,g.prize.y);
}
function sendRaid(){
  if(!g.prize)return;
  if(!roster().length){notify('先点选一名队员，或按 Z 全选');return}
  order(g.prize,g.prize,'advance');
}
function prizeStatus(p){
  const remaining=Math.max(0,Math.ceil(p.opensAt-g.time-1e-8));
  if(remaining)return remaining+' 秒后开放 · 独占 '+p.duration+' 秒';
  if(p.contested)return '双方争夺 · 进度暂停';
  if(!p.value)return '已开放 · 独占 '+p.duration+' 秒';
  const left=Math.ceil((1-Math.abs(p.value))*p.duration-1e-8);
  return (p.value>0?'蓝方':'红方')+'占领中 · 还需 '+left+' 秒';
}
function lootHud(lead,put){
  const p=g.prize,tickets=g.sides[0].tickets;
  put('ticketCount',tickets);
  $('lootBook').classList.toggle('ready',tickets>0);
  $('prizeBanner').hidden=!p;
  if(p){
    put('prizeName','招募券 · '+p.place);
    put('prizeState',prizeStatus(p));
    $('prizeProgress').style.width=(Math.abs(p.value)*100)+'%';
    $('prizeProgress').style.background=p.contested?'#ffcf79':p.value<0?'#ff776c':'#66caff';
  }
  // 操作提示会互相替换，公告另行显示。电脑刚夺券就用券时保留两条消息。
  if(lastBulletin!==g.bulletins.length){
    lastBulletin=g.bulletins.length;
    if(p){
      const c=$('locatePrize').querySelector('canvas').getContext('2d');
      c.clearRect(0,0,54,44);window.RealmArt.ticket(c,27,39,0,!p.open);
    }
    const recent=g.bulletins.filter(b=>g.time-b.time<7).slice(-2);
    put('bulletin','全图通报　'+recent.map(b=>b.text).join(' / ')+(tickets&&g.guests.length?'　点击用券':''));
    if(started)beep([698,880,1047]);
  }
  $('bulletin').hidden=!!p||!lastBulletin||g.time-g.bulletins.at(-1).time>=7;
  const key=selected.size===1&&lead?lead.gems.join('/'):'';
  if(key!==gemKey){
    gemKey=key;$('gemSlots').hidden=!key;
    if(key){
      const c=$('gemSlots').querySelector('canvas').getContext('2d');
      c.clearRect(0,0,45,15);
      // 一格 15 像素，宝石居中，在头像与血条旁保留三个固定槽位。
      for(let i=0;i<gemLimit;i++){
        c.fillStyle='#091323';c.fillRect(15*i+1,1,13,13);
        window.RealmArt.gem(c,lead.gems[i],15*i+7,7);
      }
      $('gemSlots').title=lead.gems.map(k=>gems[k].effect).join(' · ')+'（I）';
    }
  }
}
/* 扎营跟随当前分队的位置。拔营不撤销玩家在其他区域下达的行动指令。 */
function toggleCamp(){
  // 未选单位时只指定一名向导，避免无意间召回已经派出去的所有分队。
  if(!g.sides[0].camp&&!roster().length){
    const guide=g.leader(g.army(0));
    if(!guide)return;
    select([guide]);
  }
  const a=roster();
  if(!g.toggleCamp(0,a))return;
  begin();setMode('');
  const camp=g.sides[0].camp;
  if(camp){
    if(meet)for(const u of a)meet.ids.delete(u.id);
    if(Math.abs(camp.x-scene.cx)>scene.vw*.37||Math.abs(camp.y-scene.cy)>scene.vh*.32)
      scene.center(camp.x,camp.y);
    notify('已扎营 · 圈内脱战后回血，可招募队员');beep([440,554,660]);
  }else{
    notify('已拔营 · 再次扎营可接着训练');beep([554,440]);
  }
  hud();
}
function startGame(seed,faction=0,difficulty=1){
  if(dialog.open)dialog.close();
  const world=window.createRealmWorld(seed);
  g=new Battle(world,seed,faction,difficulty);
  scene=new window.RealmScene(g,view,mini);
  started=false;clock=0;meet=null;delay=0;rate=1;drag=null;miniDrag=false;terrainCursor=null;
  groups.clear();keys.clear();queueKey='';portraitKey='';currentTroop=null;lastBulletin=0;
  $('toast').hidden=true;$('tip').hidden=true;$('speed').textContent='1×';
  select([g.army(0)[1]]);scene.draw(0,selected);
  heroPanel();
}
function begin(){started=true;hudTime=0}
function setMode(next){
  mode=next;
  for(const [id,cmd] of [['moveBtn','move'],['attackBtn','advance']])
    $(id).classList.toggle('active',mode===cmd);
  view.style.cursor=mode?'crosshair':'default';
  $('hint').textContent=({move:'指定目的地　·　Esc 取消',advance:'选择目标或地面，部队会沿途迎敌　·　Esc 取消'})[mode]||
    '点选或框选　·　右键移动或攻击　·　WASD 操控　·　C 扎营';
}
function engage(m){
  if(!roster().length){notify('请先点选我方单位');return}
  setMode(mode===m?'':m);
}
function order(p,target,override=''){
  const active=override||mode;
  const a=roster();
  if(!a.length){notify('先点选一名我方单位，或按 Z 全选');return}
  begin();meet=null;
  let action=active||'move',aim=p,focus=null;
  if(action!=='hold'&&active!=='move'){
    if(target?.guest){
      if(a.some(u=>dist(u,target)<=55)){openGuest(target);setMode('');return}
      meet={guest:target,ids:new Set(selected)};
      aim=target;action='move';notify('前往会面 · '+types[target.kind].name);
    }else if(target?.rare){
      aim=target;action='advance';notify('前往'+target.place+' · 同圈暂停，离场清零');
    }else if(target?.site){
      aim=target;notify('独占 1 秒 · '+gems[target.drop].name+' '+gems[target.drop].effect);
    }else if(target?.camp){
      aim=target;action='move';
    }else if(target?.team===1){
      aim=target;focus=target;action='attack';
    }
  }
  g.command(a,action,aim,focus);
  if(!target&&(action==='move'||action==='advance')&&a[0].path.length){
    const lead=a[0],seconds=g.nav.travelTime(lead.x,lead.y,lead.path,lead.baseSpeed);
    if(Number.isFinite(seconds)&&seconds>=3)notify(types[lead.kind].name+' · 预计行军 '+Math.ceil(seconds)+' 秒');
  }
  if(action!=='hold')scene.marker={...aim,born:clock,color:action==='move'?'#bcff86':'#ffa261'};
  if(action==='hold')notify('停步，自动迎敌');
  beep(action==='hold'?[340]:[620,740]);setMode('');hud();
}
function add(kind){
  if(g.train(0,kind)){
    begin();beep([440,660]);
    if(!g.sides[0].camp)notify('已加入队列，扎营后开始训练');
  }
  hud();
}
function toggleAuto(kind){
  const side=g.sides[0];
  side.auto=side.auto===kind?null:kind;
  if(side.auto)begin();
  notify(side.auto?(side.camp?'持续训练 · ':'扎营后持续训练 · ')+types[kind].name:'已停止持续训练');hud();
}
function initShop(){
  kinds.forEach((kind,i)=>{
    const spec=types[kind],b=document.createElement('button');
    b.id='buy-'+kind;
    // 首次测量画布前隐藏未解锁兵种，避免九个训练按钮把战场的初始宽度撑大。
    b.hidden=!!spec.unlock;
    b.title=spec.name+' · '+spec.train+' 秒训练（'+('QER'[i]||'V')+'）　'+(spec.detail||'')+'右键或长按持续招募';
    b.classList.toggle('special',!!spec.unlock);
    b.innerHTML='<canvas width="64" height="64"></canvas><span>'+(spec.short||['盾卫','游侠','法师'][i])+'<b>'+icon('coin')+spec.cost+'</b></span>';
    window.RealmArt.portrait(b.querySelector('canvas').getContext('2d'),kind,0,0,0,64);
    let timer,held=false;
    b.onpointerdown=e=>{
      held=false;
      if(e.pointerType==='touch')timer=setTimeout(()=>{held=true;toggleAuto(kind)},550);
    };
    b.onpointerup=b.onpointercancel=b.onpointerleave=()=>clearTimeout(timer);
    b.onclick=()=>{if(!held)add(kind);held=false};
    b.oncontextmenu=e=>{e.preventDefault();if(e.pointerType!=='touch'&&!held)toggleAuto(kind)};
    $('shop').append(b);
  });
}
function hud(){
  const team=g.army(0),side=g.sides[0],a=roster(),lead=a[0];
  const put=(id,msg)=>{if($(id).textContent!==String(msg))$(id).textContent=String(msg)};
  for(const id of selected)if(!a.some(u=>u.id===id))selected.delete(id);
  lootHud(lead,put);
  put('gold',Math.floor(side.gold));put('count',team.length);
  put('allyScore',side.score);put('foeScore',g.sides[1].score);put('clock',timeLabel(g.time));
  const cursor=terrainCursor&&scene.pos(terrainCursor.x,terrainCursor.y);
  const over=cursor&&cursor.x>=0&&cursor.x<g.world.width&&cursor.y>=0&&cursor.y<g.world.height;
  const ground=g.ground(over?cursor:lead||team[0]||g.world.starts[0]);
  put('terrainName',(over?'指向 · ':'脚下 · ')+ground.name);
  put('terrainEffect',ground.info);$('terrainBtn').style.setProperty('--swatch',ground.color);
  put('overview',scene.zoom<=scene.minZoom+.001?'近景':'全图');
  put('objectiveText',g.sites.length?'抢先收集 '+g.goal+' 箱':'补给抵达 · '+Math.ceil(g.incoming[0]-g.time)+' 秒');
  const deployed=!!side.camp;
  put('campStatus',deployed?'营地整补':side.queue.length?'训练暂停':'行军中');
  put('campText',deployed?'拔营':'扎营');
  $('campBtn').classList.toggle('active',deployed);
  $('campBtn').setAttribute('aria-pressed',String(deployed));
  $('campBtn').title=deployed?'收起帐篷，保留训练进度（C）':'在所选队员身边扎营，休整和训练（C）';
  $('cycleTroop').hidden=side.unlocked.size<2;
  $('shop').classList.toggle('expanded',!!currentTroop);
  for(const k of kinds){
    const b=$('buy-'+k);b.classList.toggle('active',side.auto===k);
    b.hidden=!!types[k].unlock&&k!==currentTroop;
    b.setAttribute('aria-pressed',String(side.auto===k));
  }
  $('campStatus').title=side.auto?'持续招募 · '+types[side.auto].name:'';
  if(side.auto&&special.includes(side.auto)&&currentTroop!==side.auto)
    put('campStatus','连训'+types[side.auto].short);
  const q=side.queue,key=q.map(v=>v.kind).join('/');
  if(key!==queueKey||!q.length&&$('queue').childElementCount){
    queueKey=key;$('queue').replaceChildren();
    q.forEach((item,i)=>{
      const b=document.createElement('button');b.title=types[item.kind].name+' · 点击取消并退款';
      b.textContent=types[item.kind].short?.[0]||['盾','弓','法'][kinds.indexOf(item.kind)];
      b.append(document.createElement('i'));b.onclick=()=>{g.cancel(i);hud()};
      $('queue').append(b);
    });
  }
  if(q.length)$('queue').querySelector('i').style.width=(100*(1-q[0].left/types[q[0].kind].train))+'%';
  const kind=lead?.kind||'party';
  if(kind!==portraitKey){
    portraitKey=kind;
    const c=$('portrait').getContext('2d');c.clearRect(0,0,88,88);
    if(lead)window.RealmArt.portrait(c,kind,0,0,0,88);
    else {c.save();c.scale(.8,.8);window.RealmArt.camp(c,0,55,75,0);c.restore()}
  }
  const list=a.length?a:team,hp=list.reduce((s,u)=>s+u.hp,0),max=list.reduce((s,u)=>s+u.max,0);
  put('unitName',a.length>1?'分队 × '+a.length:lead?types[kind].name:factions[g.faction].name);
  const land=lead?g.ground(lead).name.replace('道路与桥梁','道路'):'';
  put('role',a.length>1?'首名队员 · '+land:lead?types[kind].brief+' · '+land:'点选我方队员');
  put('hp',Math.ceil(hp)+' / '+max);$('hpBar').style.width=(max?100*hp/max:0)+'%';
  for(const id of ['moveBtn','attackBtn','holdBtn'])$(id).disabled=!a.length;
  $('allBtn').disabled=!team.length;
  $('hint').hidden=started&&!mode;
  $('hint').classList.toggle('mode',!!mode);
  if(g.msg.length){notify(g.msg.at(-1));g.msg.length=0}
}
function popup(content){
  clearControls();$('tip').hidden=true;setMode('');
  modal.innerHTML=content;if(!dialog.open)dialog.showModal();
}
function closePopup(){
  if(g.winner!==null)return;
  g.encounter=null;dialog.close();view.focus({preventScroll:true});hud();
}
/* 只有由擂台服务托管时才能返回大厅。带上种子打开战术地图，便于复盘当前路线。 */
function versionLinks(){
  if(!/^https?:$/.test(location.protocol))return '';
  return '<div class="row"><a href="/home">返回经典大厅</a><a target="_blank" rel="noopener" href="atlas.html?mode=11&amp;seed='+g.seed+'">查看同图布阵</a></div>';
}
function pause(){
  if(dialog.open||g.winner!==null)return;
  popup('<h2>战局暂停</h2><p>'+factions[g.faction].name+'　·　种子 '+g.seed+'　·　'+timeLabel(g.time)+'</p>'+
    '<button id="resume" class="primary">继续对战</button><button id="replay">同图重开</button>'+
    '<button id="config">切换阵营与地图</button><button id="rules">操作说明</button>'+versionLinks());
  $('resume').onclick=closePopup;$('replay').onclick=()=>startGame(g.seed,g.faction,g.difficulty);
  $('config').onclick=configure;$('rules').onclick=help;
}
function configure(){
  popup('<h2>新战局</h2><p>林地游击 · 1 对 1 人机对战。先拿到 '+g.goal+' 箱补给或击败全部敌军即可获胜。</p>'+
    '<label>我方阵营<select id="faction">'+factions.map((f,i)=>'<option value="'+i+'">'+f.name+' · '+f.bonus+'</option>').join('')+'</select></label>'+
    '<label>电脑难度<select id="difficulty"><option>新手</option><option>标准</option><option>精锐</option></select></label>'+
    '<label>地图种子<input id="seed" maxlength="10" inputmode="numeric" value="'+g.seed+'"></label>'+
    '<div class="row"><button id="roll">随机种子</button><button id="back">返回</button></div>'+
    '<div id="error" hidden class="error">请输入 0 到 4294967295 的整数种子</div><button class="primary" id="start">开始新对战</button>');
  $('faction').selectedIndex=g.faction;$('difficulty').selectedIndex=g.difficulty;
  $('roll').onclick=()=>$('seed').value=randomSeed();
  $('back').onclick=()=>{if(g.winner!==null)finish();else{dialog.close();pause()}};
  $('start').onclick=()=>{
    const raw=$('seed').value.trim();
    if(!/^[0-9]{1,10}$/.test(raw)||Number(raw)>4294967295){$('error').hidden=false;return}
    startGame(Number(raw),$('faction').selectedIndex,$('difficulty').selectedIndex);
  };
}
function help(){
  popup('<h2>林地游击</h2><p>蓝方先拿到 '+g.goal+' 箱补给或击败全部敌军即可获胜。独占补给圈 1 秒可获得 1 分和 '+bounty+' 金币。25 秒后别处会出现新箱子。点击左上角目标可定位最近的补给。</p>'+
    '<p><kbd>I</kbd> 查看物品。普通箱的强化石自动给圈内离箱最近且未满三颗的队员。阵亡后强化消失。招募券提前 22 秒全图通报，<kbd>J</kbd> 定位，独占 12 秒得券，同圈暂停，离场清零。招募券不计入补给比分。</p>'+
    '<p><kbd>B</kbd> 查看六位英雄。开局可免费选一人，其余可野外结识。用券可直接招募野外英雄，包括闻星迟和朔风。英雄自动出招，解锁的专属兵种本局可一直训练。</p>'+
    '<p><kbd>C</kbd> 免费扎营，选中的队员会靠拢休整。圈内队员脱战 3 秒后每秒恢复 9 生命。营地不会攻击，再按一次或全员离开即可拔营。</p>'+
    '<p><kbd>左键</kbd> 点选或拖框，双击选同兵种。<kbd>Shift</kbd> 加选，<kbd>Tab</kbd> 逐个切换，<kbd>Z</kbd> 全选，<kbd>Ctrl + 1~5</kbd> 编队，数字键调队。</p>'+
    '<p><kbd>右键</kbd> 或点地面下令，点敌人集火。<kbd>WASD</kbd> 直接走位，<kbd>F</kbd> 沿途迎敌，<kbd>X</kbd> 停步。</p>'+
    '<p><kbd>G</kbd> 切换全图，<kbd>T</kbd> 查看地形加成。方向键、中键拖拽或小地图移动镜头。滚轮缩放，空格定位部队。触屏拖空地平移，从友军开始拖动可框选。</p>'+
    '<p><kbd>Q / E / R</kbd> 招募常规兵，<kbd>V</kbd> 招募当前专属兵。点「换兵」或选中另一位英雄即可切换。扎营时训练，拔营保留进度。右键或长按兵种开启或停止持续训练，点击队列退款。</p>'+
    '<button class="primary" id="ok">返回战场</button>');
  $('ok').onclick=closePopup;
}
/* 两个用券入口走同一套人口与唯一性校验。以当前分队为落点，未选人时落在主力旁。 */
function useTicket(kind){
  const guide=g.leader(roster())||g.leader(g.army(0));
  const u=g.redeem(0,kind,guide);
  if(!u)return;
  if(meet?.guest.kind===kind)meet=null;
  closePopup();select([u]);centerArmy();beep([523,659,784]);
}
function lootPanel(){
  const a=roster(),unit=g.leader(a)||g.leader(g.army(0));
  const tickets=g.sides[0].tickets,room=g.available(0)>0;
  const guests=g.guests.map(v=>v.kind);
  const canSpend=tickets>0&&room&&guests.length>0;
  const tip=!guests.length?'野外英雄已全部入队。':!tickets?'独占招募券据点 12 秒可得一张。双方同圈暂停，离场清零。':
    !room?'人口已满，腾出一个名额后再招募。券会保留。':'选择一位野外英雄，直接加入'+types[unit.kind].name+'所在分队。';
  const menu=canSpend?'<div id="ticketList">'+guests.map(k=>
    '<button data-recruit="'+k+'" aria-pressed="false"><canvas width="64" height="64"></canvas><span><strong>'+
    types[k].name+'</strong><small>'+(types[k].troop?types[types[k].troop].name:types[k].brief)+'</small></span></button>').join('')+'</div>':'';
  const stones=Object.entries(gems).map(([k,item])=>
    '<div><canvas width="15" height="15" data-stone="'+k+'"></canvas><strong style="color:'+item.color+'">'+item.name+
    ' × '+unit.gems.filter(v=>v===k).length+'</strong><small>'+item.effect+'</small></div>').join('');
  popup('<div id="lootTitle"><h2>招募券 × '+tickets+'</h2><button id="lootBack">返回战场</button></div>'+
    '<p>'+tip+'</p>'+menu+
    (canSpend?'<button id="redeem" class="primary" disabled>请选择英雄</button>':
      g.prize?'<button id="goPrize" class="primary">定位'+g.prize.place+' · '+prizeStatus(g.prize)+'</button>':'')+
    '<div class="lootStats"><strong>'+types[unit.kind].name+' · 强化 '+unit.gems.length+' / '+gemLimit+'</strong>'+
    '<span>攻击 '+unit.dmg+'　生命 '+unit.max+'　基础移速 '+unit.baseSpeed+'</span></div>'+
    '<div id="stoneList">'+stones+'</div>'+
    '<p>独占普通箱 1 秒，最近且未满三颗的队员获得强化石。每颗效果可叠加，持续到该队员阵亡或本局结束。</p>'+
    '<div id="news"><strong>全图通报</strong>'+g.bulletins.slice(-4).reverse().map(e=>
       '<div><time>'+timeLabel(e.time)+'</time>'+e.text+'</div>').join('')+'</div>');
  $('lootBack').onclick=closePopup;
  if($('goPrize'))$('goPrize').onclick=()=>{closePopup();locatePrize()};
  for(const c of modal.querySelectorAll('[data-stone]'))window.RealmArt.gem(c.getContext('2d'),c.dataset.stone,7,7);
  const options=modal.querySelectorAll('[data-recruit]');
  for(const b of options){
    const k=b.dataset.recruit;
    window.RealmArt.portrait(b.querySelector('canvas').getContext('2d'),k,-1,0,0,64);
    b.onclick=()=>{
      for(const other of options)other.setAttribute('aria-pressed',String(other===b));
      $('redeem').disabled=false;
      $('redeem').textContent='使用 1 张券招募'+types[k].name;
      $('redeem').onclick=()=>useTicket(k);
    };
  }
  dialog.scrollTop=0;
}
/* 开局选一名领队。进入战斗后同一份名册可定位队友，或派当前分队去会见来客。
   仅在点选卡片时演示一次攻击，关窗后不再刷新这六张画布。 */
function heroPanel(){
  const free=!g.starter&&!started&&g.time===0;
  const colors=['#76cafe','#ff935e','#ffcb60','#6fefab','#c199fc','#54e4e2'];
  const active=k=>g.army(0).find(u=>u.kind===k);
  const guest=k=>g.guests.find(v=>v.kind===k);
  let chosen=roster().find(u=>types[u.kind].hero)?.kind||g.starter||heroes[0];
  const cards=heroes.map((k,i)=>{
    const h=types[k],t=types[h.troop];
    const state=free?'':active(k)?'在队':guest(k)?'野外':g.claims.get(k)===1?'红方':'阵亡';
    return '<button class="fighterCard" data-hero="'+k+'" style="--tone:'+colors[i]+'">'+
      '<canvas class="model" width="160" height="160"></canvas><span class="fighterBio">'+
      '<strong>'+h.name+'</strong><span>'+h.style+'</span>'+
      '<span class="teaches"><canvas width="64" height="64"></canvas>'+t.name+'</span></span>'+
      (state?'<small>'+state+'</small>':'')+'</button>';
  }).join('');
  popup('<div class="rosterTitle"><h2 tabindex="-1" id="rosterTitle">'+(free?'选择出战英雄':'英雄名册')+'</h2>'+
    '<p>'+(free?'首位领队免费，可通过野外会面或招募券增援。':'可用招募券直接招募，或前往野外答题、支付 100 金币。')+'</p></div>'+
    '<div id="heroList">'+cards+'</div><div id="heroInfo" aria-live="polite"></div>'+
    '<div class="heroActions"><button id="heroBack">'+(free?'不带英雄出发':'返回战场')+
    '</button><button id="rosterTicket" hidden>用券招募</button><button class="primary" id="heroAction"></button></div>');
  const buttons=[...$('heroList').children];
  function updateInfo(k){
    chosen=k;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hero===k)));
    const h=types[k],t=types[h.troop];
    $('heroInfo').innerHTML='<div><strong>'+h.skill+'</strong><small>自动施展 · 生命 '+h.hp+'</small><p>'+h.detail+'</p></div>'+
      '<div><strong>'+t.name+'</strong><small>'+t.cost+' 金币 · 训练 '+t.train+' 秒</small><p>'+t.detail+'</p></div>';
    const rival=g.claims.get(k)===1;
    $('rosterTicket').hidden=!guest(k)||!g.sides[0].tickets;
    $('rosterTicket').disabled=g.available(0)<=0;
    $('rosterTicket').textContent=g.available(0)>0?'用 1 张券招募':'人口已满';
    $('heroAction').disabled=rival;
    $('heroAction').textContent=free?h.name+'出战':active(k)?'定位'+h.name:guest(k)?'派队会面 · '+h.name:rival?'已被红方招募':'切换兵种 · '+t.name;
  }
  for(const b of buttons){
    const k=b.dataset.hero,ctx=b.querySelector('.model').getContext('2d');
    const show=phase=>{ctx.clearRect(0,0,160,160);window.RealmFighters.showcase(ctx,k,0,0,160,phase)};
    show(0);
    window.RealmArt.portrait(b.querySelector('.teaches canvas').getContext('2d'),types[k].troop,0,0,0,64);
    let animation;
    b.onclick=()=>{
      updateInfo(k);beep([520]);
      cancelAnimationFrame(animation);
      const start=performance.now();
      function play(now){
        if(!b.isConnected||!dialog.open)return;
        const phase=(now-start)/620;
        if(phase>=1||chosen!==k){show(0);return}
        show(phase);animation=requestAnimationFrame(play);
      }
      animation=requestAnimationFrame(play);
    };
  }
  updateInfo(chosen);
  $('rosterTitle').focus({preventScroll:true});
  dialog.scrollTop=0;
  $('heroBack').onclick=closePopup;
  $('rosterTicket').onclick=()=>useTicket(chosen);
  $('heroAction').onclick=()=>{
    const ally=active(chosen),visitor=guest(chosen);
    if(free||ally){
      const u=ally||g.deploy(chosen);
      if(!u)return;
      closePopup();select([u]);centerArmy();
    }else if(visitor){
      closePopup();
      if(!roster().length)select([g.leader(g.army(0))]);
      order(visitor,visitor);
    }else if(g.sides[0].unlocked.has(types[chosen].troop)){
      currentTroop=types[chosen].troop;
      closePopup();notify('可继续训练'+types[currentTroop].name);
    }
  };
}
function openGuest(v){
  meet=null;g.encounter=v;
  const seer=v.kind==='seer',spec=types[v.kind];
  const desc=spec.hero?spec.skill+' · '+spec.detail+' 加入后可训练'+types[spec.troop].name+'。':
    seer?'星路测绘师 · 视野约为盾卫的两倍。重视证据，相信实地考察。':'雪原领骑 · 每 4 秒治疗附近友军。最看重同行者的安危。';
  popup('<h2>万界来客 · '+types[v.kind].name+'</h2><div class="row"><canvas id="hero" width="80" height="80"></canvas><p>'+desc+'</p></div>'+
    (v.tried?'<p class="error">你的回答没能说服我。若能筹齐路费，我依然愿意同行。</p>':'<p>“'+v.question+'”</p>'+
    v.answers.map((s,i)=>'<button id="ans'+i+'">'+s+'</button>').join(''))+
    '<div class="row"><button class="primary" id="hire">支付 100 金币</button><button id="later">稍后再谈</button></div>'+
    (g.available(0)<=0?'<p class="error">人口已满。请先取消一个训练名额。</p>':''));
  window.RealmArt.portrait($('hero').getContext('2d'),v.kind,-1,0,0,80);
  function join(method,i){
    const u=g.hire(method,i);
    if(u){closePopup();select([u]);centerArmy();beep([523,659,784])}else openGuest(v);
  }
  if(!v.tried)for(let i=0;i<2;i++){
    $('ans'+i).disabled=g.available(0)<=0;
    $('ans'+i).onclick=()=>join('answer',i);
  }
  $('hire').disabled=g.sides[0].gold<100||g.available(0)<=0;
  $('hire').onclick=()=>join('trade');$('later').onclick=closePopup;
}
function finish(){
  const won=g.winner===0;
  const reason=g.ending==='supply'?(won?'我方':'敌方')+'集齐补给':(won?'敌军已被全歼':'我方全军覆没');
  popup('<h2>'+(won?'胜利':'战败')+' · '+reason+'</h2><p>补给比分　我方 '+g.sides[0].score+' ∶ '+g.sides[1].score+' 敌方</p>'+
    '<p>用时 '+timeLabel(g.time)+'　击退 '+g.kills+' 名敌军　招募 '+g.recruits+' 位英雄</p><p>地图种子 '+g.seed+'</p>'+
    '<button id="replay" class="primary">再战此图</button><button id="config">新战局</button>'+versionLinks());
  $('replay').onclick=()=>startGame(g.seed,g.faction,g.difficulty);$('config').onclick=configure;
}
dialog.addEventListener('cancel',e=>{e.preventDefault();if(g.winner===null)closePopup();else finish()});

/* 鼠标和触摸都通过同一套屏幕转世界坐标。拖框始末点留在屏幕坐标系，释放时统一换算。 */
function screen(e){
  const r=view.getBoundingClientRect();
  // 浏览器缩放和布局舍入可能让显示尺寸与画布像素不同，框选和物品判定使用画布像素。
  return {x:(e.clientX-r.left)*view.width/r.width,y:(e.clientY-r.top)*view.height/r.height};
}
function clearControls(){
  keys.clear();drag=null;miniDrag=false;terrainCursor=null;
  if(scene){scene.drag=null;scene.hover=null}
}
view.oncontextmenu=mini.oncontextmenu=e=>e.preventDefault();
view.onpointerdown=e=>{
  if(dialog.open||drag)return;
  const p=screen(e),touch=e.pointerType==='touch';
  const hit=scene.hit(scene.pos(p.x,p.y),touch);
  drag={...p,hit,touch,id:e.pointerId,button:e.button,pan:e.button===1||(touch&&!hit&&!mode),
    cx:scene.cx,cy:scene.cy,shift:e.shiftKey,travel:false};
  view.setPointerCapture(e.pointerId);$('tip').hidden=true;
};
view.onpointermove=e=>{
  const p=screen(e);
  terrainCursor=e.pointerType==='touch'?null:p;
  if(drag){
    if(drag.id!==e.pointerId)return;
    const dx=p.x-drag.x,dy=p.y-drag.y;
    if(Math.hypot(dx,dy)>(drag.touch?9:5))drag.travel=true;
    if(!drag.travel)return;
    if(drag.pan||drag.button===2)scene.center(drag.cx-dx/scene.scale,drag.cy-dy/scene.scale);
    else scene.drag={x:drag.x,y:drag.y,w:dx,h:dy};
  }else if(e.pointerType!=='touch'){
    const hit=scene.hit(scene.pos(p.x,p.y));scene.hover=hit;
    view.style.cursor=mode?'crosshair':hit?'pointer':'default';
    const tip=$('tip');
    tip.hidden=!hit;
    if(hit){
      tip.textContent=hit.camp?'点击回营 · 脱战后恢复生命':hit.rare?'招募券 · '+prizeStatus(hit):
        hit.site?gems[hit.drop].name+' · '+gems[hit.drop].effect+' · +1 分 / +'+bounty+' 金币':
        hit.guest?'点击前往招募 · '+types[hit.kind].name:types[hit.kind].name+'　'+Math.ceil(hit.hp)+'/'+hit.max;
      tip.style.left=Math.max(4,Math.min(scene.w-tip.offsetWidth-5,p.x+16))+'px';
      tip.style.top=Math.max(4,Math.min(scene.h-40,p.y+19))+'px';
    }
  }
};
view.onpointerup=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag,p=screen(e);drag=null;scene.drag=null;
  if(d.travel){
    if(!d.pan&&d.button===0){
      const p1=scene.pos(Math.min(p.x,d.x),Math.min(p.y,d.y)),p2=scene.pos(Math.max(p.x,d.x),Math.max(p.y,d.y));
      const inside=g.army(0).filter(u=>u.x>=p1.x-5&&u.x<=p2.x+5&&u.y>=p1.y&&u.y<=p2.y+20);
      select(inside,d.shift);
    }
    return;
  }
  if(d.button===1)return;
  const pos=scene.pos(p.x,p.y),hit=scene.hit(pos,d.touch);
  if(pos.x<0||pos.y<0||pos.x>=g.world.width||pos.y>=g.world.height)return;
  if(d.button===0&&!mode&&hit?.id&&hit.team===0){select([hit],d.shift,d.shift);return}
  order(pos,hit);
};
view.onpointerleave=()=>{terrainCursor=null;scene.hover=null;$('tip').hidden=true};
view.onpointercancel=clearControls;
view.ondblclick=e=>{
  const p=screen(e),u=scene.hit(scene.pos(p.x,p.y));
  if(u?.id&&u.team===0)select(g.army(0).filter(v=>v.kind===u.kind));
};
view.onwheel=e=>{
  e.preventDefault();if(drag)return;
  const p=screen(e);scene.magnify(e.deltaY<0?1.16:1/1.16,p.x,p.y);
};
function mapCommand(e,command=false){
  const r=mini.getBoundingClientRect();
  const p={x:(e.clientX-r.left)/r.width*g.world.width,y:(e.clientY-r.top)/r.height*g.world.height};
  // 小地图的券标按屏幕像素绘制，统一在内部画布坐标内吸附到桥心。
  const prize=g.prize,near=prize&&Math.hypot((p.x-prize.x)*mini.width/g.world.width,(p.y-prize.y)*mini.height/g.world.height)<=16;
  if(command)order(near?prize:p,near?prize:scene.hit(p,true));
  else if(near)locatePrize();
  else scene.center(p.x,p.y);
}
mini.onpointerdown=e=>{
  mini.setPointerCapture(e.pointerId);
  miniTap=e.button===2||!!mode;miniDrag=!miniTap;mapCommand(e,miniTap);
};
mini.onpointermove=e=>{if(miniDrag)mapCommand(e)};
mini.onpointerup=mini.onpointercancel=()=>{miniDrag=false};
$('focus').onclick=centerArmy;
$('zoomIn').onclick=()=>scene.magnify(1.2);$('zoomOut').onclick=()=>scene.magnify(1/1.2);
$('home').onclick=centerArmy;
$('overview').onclick=toggleOverview;
$('terrainBtn').onclick=terrainPanel;
$('objective').onclick=findSupply;
$('lootBook').onclick=$('gemSlots').onclick=$('bulletin').onclick=lootPanel;
$('locatePrize').onclick=locatePrize;$('raid').onclick=sendRaid;
$('allBtn').onclick=()=>select(g.army(0));$('holdBtn').onclick=()=>order(null,null,'hold');
$('moveBtn').onclick=()=>engage('move');$('attackBtn').onclick=()=>engage('advance');
$('campBtn').onclick=toggleCamp;
$('heroesBtn').onclick=()=>heroPanel();
$('cycleTroop').onclick=()=>{
  const list=[...g.sides[0].unlocked];
  currentTroop=list[(list.indexOf(currentTroop)+1)%list.length];
  notify(types[currentTroop].name+' · '+types[currentTroop].detail);hud();
};
$('speed').onclick=()=>{rate=rate===1?1.5:rate===1.5?2:1;$('speed').textContent=rate+'×'};
$('audio').onclick=()=>{
  if(!synth&&window.AudioContext)synth=new AudioContext();
  if(!synth){notify('此浏览器不支持音效');return}
  sound=!sound;beep([554,740]);$('audio').innerHTML=icon(sound?'sound':'mute');
  $('audio').title=sound?'关闭音效':'开启音效';$('audio').setAttribute('aria-label',$('audio').title);
};
$('pauseGame').onclick=pause;$('manual').onclick=help;
window.addEventListener('keydown',e=>{
  if(dialog.open||e.altKey||e.metaKey)return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey&&!/^[1-5]$/.test(k))return;
  // 同一次 Esc 默认也会关闭刚打开的原生对话框，需先消费这次按键。
  if(k==='escape'||k===' '||k==='tab'||k.startsWith('arrow')||e.ctrlKey)e.preventDefault();
  if(e.repeat)return;
  keys.add(k);
  if(k==='escape'){if(mode)setMode('');else pause()}
  else if(k===' ')centerArmy();
  else if(k==='c')toggleCamp();
  else if(k==='tab'){
    // 按出生顺序循环，确保挤在桥头或藏在另一单位身后的友军也能被单独操作。
    const army=g.army(0);
    if(!army.length)return;
    const at=army.findIndex(u=>selected.has(u.id));
    const i=at<0?0:(at+(e.shiftKey?-1:1)+army.length)%army.length;
    const u=army[i];select([u]);
    if(Math.abs(u.x-scene.cx)>scene.vw*.43||Math.abs(u.y-scene.cy)>scene.vh*.4)centerArmy();
  }
  else if(k==='z')select(g.army(0));
  else if(k==='x')order(null,null,'hold');
  else if(k==='m')engage('move');
  else if(k==='f')engage('advance');
  else if(k==='h')help();
  else if(k==='b')heroPanel();
  else if(k==='i')lootPanel();
  else if(k==='j')locatePrize();
  else if(k==='v'){if(currentTroop)add(currentTroop);else notify('先招募一位擂台英雄，按 B 打开名册')}
  else if(k==='g')toggleOverview();
  else if(k==='t')terrainPanel();
  else if(k==='p')pause();
  else if(['q','e','r'].includes(k))add(kinds['qer'.indexOf(k)]);
  else if(/^[1-5]$/.test(k)){
    if(e.ctrlKey){groups.set(k,new Set(selected));notify('已保存编队 '+k)}
    else if(groups.has(k))select(g.army(0).filter(u=>groups.get(k).has(u.id)));
  }
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',clearControls);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started)pause()});
window.addEventListener('resize',()=>{
  const atHome=!started&&Math.abs(scene.cy-g.world.height/2)<1&&scene.x<350;
  const overview=scene.zoom<=scene.minZoom+.001;
  scene.resize();
  if(overview)scene.magnify(scene.minZoom/scene.zoom);
  else if(atHome)scene.home();
});
const axis=(pos,neg)=>Number(keys.has(pos))-Number(keys.has(neg));
function update(dt){
  const x=axis('d','a'),y=axis('s','w');
  let control=null;
  if((x||y)&&selected.size){control={x,y,ids:selected};begin();meet=null}
  if(!started)return;
  g.tick(dt,control);
  if(g.winner!==null){hud();beep(g.winner===0?[523,659,784,1046]:[440,349,293]);finish();return}
  if(meet){
    if(!g.guests.includes(meet.guest)){
      notify(types[meet.guest.kind].name+'已被招募，会面取消');meet=null;return;
    }
    const party=g.army(0).filter(u=>meet.ids.has(u.id));
    if(party.some(u=>dist(u,meet.guest)<=55)){openGuest(meet.guest);return}
    if(!party.length)meet=null;
  }
  if(control&&!drag){
    const u=roster()[0];
    if(u&&(Math.abs(u.x-scene.cx)>.36*scene.vw||Math.abs(u.y-scene.cy)>.36*scene.vh))
      scene.center(u.x,u.y);
  }
}
let last=performance.now();
function frame(now){
  const dt=Math.min(.12,(now-last)/1000);last=now;
  if(!dialog.open){
    clock+=dt;
    if(!drag&&!miniDrag){
      const dx=axis('arrowright','arrowleft'),dy=axis('arrowdown','arrowup');
      if(dx||dy)scene.center(scene.cx+dx*dt*430,scene.cy+dy*dt*430);
    }
    // 固定 30 次逻辑更新，慢帧最多补算约 7 步，防止切换标签后一次性推完整局。
    delay+=dt*rate;
    while(delay>=1/30&&!dialog.open){delay-=1/30;update(1/30)}
    hudTime-=dt;
    if(hudTime<=0){hud();hudTime=.1}
    scene.draw(clock,selected);
  }
  requestAnimationFrame(frame);
}
initShop();
window.RealmArt.ticket($('lootBook').querySelector('canvas').getContext('2d'),27,39,0);
$('loading').hidden=true;
const preset=new URLSearchParams(location.search).get('seed');
startGame(preset!==null&&/^[0-9]{1,10}$/.test(preset)&&Number(preset)<2**32?Number(preset):randomSeed());
requestAnimationFrame(frame);
})().catch(error=>{
  const loading=document.getElementById('loading');
  loading.hidden=false;loading.textContent='战场加载失败，请重新打开试玩版。';console.error(error);
});
