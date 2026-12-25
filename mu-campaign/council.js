/* 国家模式只接收国策和议案。镜头选择、移动及人物跟随始终留在本机。 */
(()=>{
'use strict';
const $=id=>document.getElementById(id),root=$('realm'),modal=$('briefcase');
const M=MuChamber,N=MuNation,{b,icon,tag,clock,num,h}=M;
const scene=MuAtlas.create($('atlas')),local=MuDistrict.create($('district'));
const g=MuSession.create(refresh,warn);
let replay=null;
let v,toastTimer,shown='',eventId=-1,drag,frontIndex=-1,lastFrame=0,paintAt=-1,casting=-1;
const rect=()=>$('theater').getBoundingClientRect();
const pos=e=>{const box=rect();return [e.clientX-box.left,e.clientY-box.top]};
const homeId=()=>g.n.capital>=0?g.n.capital:g.world.capitals[g.me];
const cell=()=>g.world.cells[v.selected];
const keyNames=['世界地图','国家地图','详细地图'];
const cache=new Map();
/* 窄栏始终贴边。单纯移动、拖图和缩放都不唤醒政务卷宗。
   按需打开的侧栏离开后回收，固定、正在输入、研究与议案阅读除外。 */
const overlays=['headband','ministries','agenda','adviser','ledger','layers','scaleTools','focusTools','coordinate','engagement','alarm','bulletin','hoverTip'].map($);
const overMap=el=>el===$('atlas')||el===$('district');
let deadline=0,reading=false,pressed=false,pinned=false,placeUntil=0,tipAt=0,tipXY;
const camera=MuFocus.create({scene,local,view:()=>v,render:draw,select:chooseCell,clearHover,changed(){
 geography();refresh();showPlace();
}});
function clearHover(){
 if(v)v.hover=-1;
 $('hoverTip').hidden=true;tipAt=0;tipXY=null;
}
function showPlace(){
 if(!g.live||root.dataset.hud==='hidden')return;
 placeUntil=performance.now()+4200;
 root.classList.add('showPlace');
}
function pinDrawer(on){
 pinned=on;
 const btn=$('drawerTools').querySelector('button');
 btn.setAttribute('aria-pressed',String(on));btn.textContent=on?'已固定':'固定';
 btn.title=on?'取消固定，移开后自动收起':'固定面板，操作地图时保持打开';
}
function hud(mode){
 const hidden=mode==='hidden',rail=mode==='rail',open=mode==='visible';
 root.dataset.office=open?String(v.tab):'';
 if(mode)root.dataset.hud=mode;else delete root.dataset.hud;
 root.classList.toggle('hudBoot',false);
 if(!open){
  reading=false;deadline=0;
  if(pinned)pinDrawer(false);
 }
 if(hidden||!mode){
  clearHover();placeUntil=0;root.classList.remove('showPlace');$('bulletin').classList.remove('lit');
 }
 for(const el of overlays)el.inert=hidden||rail&&el.id==='ledger';
 $('expand').setAttribute('aria-expanded',String(open));
 if(open)deadline=performance.now()+4200;
}
function collapse(){
 if(g.live)hud('rail');
}
function idle(){
 const now=performance.now();
 if(placeUntil&&now>placeUntil&&!$('coordinate').matches(':hover')&&!pressed){
  placeUntil=0;root.classList.remove('showPlace');
 }
 if(tipAt&&now>=tipAt&&tipXY&&!drag&&!modal.open&&!root.hidden){
  tipAt=0;tooltip(...tipXY);
 }
 if(root.dataset.hud!=='visible'||pinned||drag||pressed||modal.open||!$('courier').hidden)return;
 if(document.activeElement?.matches('input,textarea,select,[contenteditable="true"]'))return;
 if(deadline&&now>=deadline)collapse();
}
function toggleHud(){
 if(!g.live||!$('courier').hidden||modal.open)return;
 if(root.dataset.hud==='visible')collapse();
 else hud('visible');
}
function hideHud(){
 if(!g.live||!$('courier').hidden||modal.open)return;
 hud(root.dataset.hud==='hidden'?'rail':'hidden');
}
root.addEventListener('pointermove',e=>{
 if(!g.live)return;
 if(!overMap(e.target)){
  deadline=0;
  if(e.target.closest('#coordinate'))showPlace();
 }else if(root.dataset.hud==='visible'&&!pinned&&!deadline&&v.tab!==2){
  deadline=performance.now()+(reading?1550:900);
 }
},{passive:true});
function mapAction(){
 clearHover();
 if(root.dataset.hud==='visible'&&!pinned)collapse();
}
root.addEventListener('pointerdown',e=>{
 if(!g.live)return;
 if(overMap(e.target))mapAction();
 else deadline=0;
 pressed=true;
},{capture:true,passive:true});
for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,()=>{pressed=false});
root.addEventListener('wheel',e=>{
 if(overMap(e.target))mapAction();else deadline=0;
},{capture:true,passive:true});
/* 高频刷新的议案、研究树和时间栏保留已有节点。只替换变动的文字和属性，
   命令一旦换号则丢弃旧按钮，避免一次按下跨越两个不同的决定。 */
function reconcile(old,next){
 if(old.nodeName!==next.nodeName||old.dataset?.g!==next.dataset?.g){
  old.replaceWith(next);return;
 }
 if(old.nodeType===Node.TEXT_NODE){
  if(old.data!==next.data)old.data=next.data;
  return;
 }
 if(old.nodeType!==Node.ELEMENT_NODE||old.id==='dialogNotice')return;
 for(const a of [...old.attributes])if(!next.hasAttribute(a.name))old.removeAttribute(a.name);
 for(const a of next.attributes)if(old.getAttribute(a.name)!==a.value)old.setAttribute(a.name,a.value);
 const children=[...next.childNodes];
 children.forEach((child,i)=>{
  if(i<old.childNodes.length)reconcile(old.childNodes[i],child);
  else old.appendChild(child);
 });
 while(old.childNodes.length>children.length)old.lastChild.remove();
}
function put(id,html){
 if(cache.get(id)===html)return;
 const node=$(id),scroll=node.scrollTop,chart=node.querySelector('.tech-scroll');
 /* 加速时数值每秒变化四次。按下期间保持原按钮，避免松手落到另一个议案上。 */
 if(node.querySelector('button:active')&&(id!=='insert'||shown==='event'))return;
 // 每秒刷新倒计时会重建议案按钮。沿用同一条命令的键盘焦点，
 // 议案编号变化或选项已不可用时不把焦点转交给另一项。
 const focused=node.contains(document.activeElement)&&document.activeElement.dataset.g;
 const dynamic=(id==='insert'&&shown==='event'&&node.querySelector('[data-g^="act:event:"]'))||
  id==='agenda'||(id==='dossier'&&v.tab===2&&chart);
 // 时钟不伴随任何命令变更时，只写时分秒。
 if(id==='controls'&&node.querySelector('.timer')){
  const old=node.querySelector('.timer'),stamp=html.match(/<span class="timer">([^<]+)<\/span>/);
  if(stamp&&cache.get(id)?.replace(old.outerHTML,stamp[0])===html){
   old.textContent=stamp[1];cache.set(id,html);return;
  }
 }
 cache.set(id,html);
 if(dynamic){
  const next=node.cloneNode(false);next.innerHTML=html;
  reconcile(node,next);return;
 }
 const chartX=chart?.scrollLeft,chartY=chart?.scrollTop;
 node.innerHTML=html;node.scrollTop=scroll;
 if(chart)node.querySelector('.tech-scroll')?.scrollTo(chartX,chartY);
 if(focused&&!node.inert){
  const target=Array.from(node.querySelectorAll('[data-g]')).find(el=>el.dataset.g===focused&&!el.disabled);
  target?.focus({preventScroll:true});
 }
}
function warn(text){
 clearTimeout(toastTimer);
 const box=modal.open?$('dialogNotice'):$('bulletin');
 if(!box)return;
 box.textContent=text;box.classList.add('lit');
 toastTimer=setTimeout(()=>{box.classList.remove('lit');box.textContent=''},3200);
}
function show(kind,title,content){
 const move=shown!==kind;modal.dataset.sheet=kind;
 shown=kind;
 put('insert','<div class="folio"><h2>'+title+'</h2>'+b('dismiss','×','closeSheet',false,'关闭')+'</div><div id="dialogNotice" role="status"></div>'+content);
 if(!modal.open)modal.showModal();
 if(move)modal.scrollTop=0;
}
function close(confirm=true){
 const era=shown==='era';
 shown='';if(modal.open)modal.close();
 if(replay){replay=null;put('insert','')}
 if(era&&confirm)g.ackEra();
}
/* 公告独立于可隐藏的界面。即使同帧弹出本国考评，也把一次性公告放到最上层。 */
let newsTimer;
function clearNews(){
 const el=$('broadcast');clearTimeout(newsTimer);
 if(!el.hidden)el.hidePopover?.();
 el.hidden=true;el.textContent='';
}
function broadcast(){
 const news=g.eraNews,el=$('broadcast');
 if(!news||!el.hidden)return;
 el.textContent='全境通报　·　'+news.text;el.hidden=false;
 el.showPopover?.();g.ackNews();
 newsTimer=setTimeout(clearNews,7000);
}
modal.addEventListener('cancel',e=>{e.preventDefault();close()});
/* 只允许从选席页进入观摩。独立画布和模拟时钟保证退出后仍是原来的地图与存档。 */
function spectate(){
 if(!g.preview)return;
 const jump=(t,label)=>'<button class="rBtn" data-time="'+t+'">'+label+'</button>';
 show('playback',MuBattlefield.example.title+'　·　围城与救护',
  '<canvas id="battleFilm" aria-label="围城战例，点击任一伤员跟随其救护过程"></canvas>'+
  '<div class="battleLine"><b id="battleStatus"></b><span id="battleCount"></span></div>'+
  '<div id="battleJumps"><button class="rBtn" id="battlePlay">暂停</button><button class="rBtn" id="battleZoom">近景</button>'+
  jump(-3,'开战前')+jump(7,'破城')+jump(19,'后送')+jump(42,'晶愈')+jump(65,'修复')+jump(94,'遗址')+'</div>');
 replay=MuBattlefield.playback($('battleFilm'));
}
function loss(id){
 if(!g.s.scars?.[id])return;
 v.lossId=id;
 show('loss',g.world.cells[id].name+' · 战场记录',MuInsights.loss(g,id));
}
function help(){
 show('help','弥光 · 操作指南',
 h('地图　展开与收回')+'<p>移到左侧图标上看名称，点开部门，移回地图后侧栏自动收回。想对照地图可点「固定」。Tab 开关政务栏，I 隐藏或恢复界面。点地图显示地点和坐标。</p>'+
 h('起源　生存与定居')+'<p>从一处营地起步，选生计和优先研习的技艺。储粮自动入库，拓荒队抵达后用 8 粮建立新聚落。顺河而行较快，翻山较慢。按 F 查看目的地，再按 3 进入详细地图。走完六成路程后能看到先遣队。</p>'+
 h('联机　结盟和定位')+'<p>在外交中邀请另一位玩家结盟，双方保留主权并停止交战。选地后点「发同盟」，或按 T 进入同盟频道。点消息里的地名可直接定位。点击经纬度可复制。</p>'+
 h('01　决定国家走向')+'<p>在国策里安排生产、改制、选术式。在军务切换作战方针，外交中指定主攻国家。部队自己补给、行军和交战。在技艺或科研面板点选课题，下达研究目标。切换保留已投点数；指定远期项目会先补齐先修。</p>'+
 h('战地　伤员与重建')+'<p>军务的战线可直达交战地。点击伤员跟随救护，点战损查看伤亡和建筑状况。停火 8 秒后自动重建，石作营造会加快修复。考古的战迹栏可回看旧战场。</p>'+
 h('遗址　实地发掘')+'<p>在考古里派出考察队，归队后对遗物选择拓印、复原或公展。织机图纸与纺织技艺可开启失落织机。到互证栏对读出土文字，纪事可回看决定和时代评分。</p>'+
 h('02　及时审议')+'<p>隐藏界面时对局继续，不会弹出议案。按 E 或点「审议」查看待决事项。部落议事有 27 秒作答，建国后有 19 秒，超时选首项。纪事列出三次重大抉择的触发条件。联机中查看面板不暂停。</p>'+
 h('03　观察世界')+'<p>滚轮或双指捏合连续缩放，靠近陆地时自动显现城镇和居民。鼠标指向哪里就放大哪里。拖动平移或转动地球仪。双击靠近，右键退一层。数字 1、2、3 切换世界、国家、详细。详细地图拖过边缘可进入邻区，也可点「邻区」按方向前往。点击人物跟随，点空地解除。F 看战线，H 回首府。</p>'+
 h('04　赢得统一')+'<p>征服或联合至只剩一个政体，完成群星制宪，掌握高轨航行或晶核威慑。所有存续政体科技封顶后，若仍分裂，180 秒后行星毁灭。自愿加入联合体可以共享胜利。</p>'+
 '<p>单人可用空格暂停、V 变速。详细地图按驻军和产业抽样显示个人，人数以国家统计为准。</p>'+b('dismiss','明白了','prime'));
}
function draw(){
 if(root.hidden||!v)return;
 const detail=v.level===2;
 $('atlas').hidden=detail;$('district').hidden=!detail;
 // 选席页只让景物活动；进入战局后所有渲染共用模拟时钟，暂停时停在同一帧。
 const time=g.live?g.time:performance.now()/1000;
 if(detail)local.draw(g.world,g.s,v,time);else scene.draw(g.world,g.s,v,time*1000);
}
/* 收件箱只读取主机发给本席的消息。聊天文字只写 textContent，坐标卡由地块编号本地生成，
   因此玩家无法在文字里夹带按钮，也不会因收信者看到的疆界变化而丢失原地点。 */
const friends=()=>g.net&&g.live?g.s.nations.filter(a=>g.s.alliances?.[g.me]?.[a.id]):[];
const chatReady=()=>!!(g.net&&g.live&&g.n.land&&!g.s.end);
let sending=false,lastInbox='',seen=0;
function channel(open){
 $('courier').hidden=!open||!chatReady();
 if(!$('courier').hidden){
  mailbox();
  if(friends().length&&!matchMedia('(pointer:coarse)').matches)$('letter').focus({preventScroll:true});
 }
 geography();
}
function mailbox(){
 const box=$('mailbox'),mates=friends(),messages=g.net?.messages||[];
 if(!chatReady())$('courier').hidden=true;
 const off=g.locked||!mates.length||sending;
 $('letter').disabled=!mates.length||g.locked;
 $('sendLetter').disabled=off;
 $('letter').placeholder=mates.length?'输入消息，回车发送':'请先在外交中结盟';
 $('recipients').textContent=mates.length?'发送给　'+mates.map(a=>a.name+(g.net.players.includes(a.id)?'':'（离线）')).join('、'):'你还没有盟友';
 const stamp=messages.map(m=>m.id).join(',')+'|'+mates.map(a=>a.id).join(',');
 if(stamp!==lastInbox){
  lastInbox=stamp;
  const bottom=box.scrollHeight-box.scrollTop-box.clientHeight<36;
  box.replaceChildren();
  if(!messages.length)box.textContent=mates.length?'仅直接盟友可见。选中地图地块，点「发同盟」共享位置。':'点「管理盟约」向同一房间的其他玩家发出邀请。';
  for(const m of messages){
   const item=document.createElement('article'),label=document.createElement('small');
   label.textContent=(m.from===g.me?'我':N.names[m.from])+'　'+clock(m.time);
   label.style.color=MuAtlas.colors[m.from];item.append(label);
   if(m.text){const text=document.createElement('p');text.textContent=m.text;item.append(text)}
   const place=g.world.cells[m.cell];
   if(place){
    const card=document.createElement('button');
    card.dataset.g='pin:'+place.id;
    card.className='postcard';
    card.innerHTML='<b>'+icon('focus')+place.name+'　›</b><span>'+MuAtlas.coords(place)+'</span>';
    item.append(card);
   }
   box.append(item);
  }
  if(bottom||messages.at(-1)?.from===g.me)box.scrollTop=box.scrollHeight;
 }
 if(!$('courier').hidden){
  if(!seen||messages.at(-1)?.id>seen)box.scrollTop=box.scrollHeight;
  seen=messages.at(-1)?.id||0;
 }
}
async function send(letter='',id=null){
 if(!chatReady()||sending)return;
 if(!friends().length){channel(false);tab(3);return warn('先向同房间的玩家邀请结盟，接受后即可发坐标。')}
 const text=letter.trim();
 if(!text&&id===null)return;
 const code=g.net.code;
 sending=true;mailbox();
 try{
  const done=await g.request('chat',{text,cell:id});
  if(done&&g.net?.code===code){
   if(letter&&$('letter').value===letter)$('letter').value='';
   channel(true);
   $('mailbox').scrollTop=$('mailbox').scrollHeight;
  }
 }finally{sending=false;mailbox()}
}
$('compose').addEventListener('submit',event=>{
 event.preventDefault();send($('letter').value);
});
function copyPlace(){
 const text=cell().name+'　'+MuAtlas.coords(cell())+'　地图种子 '+g.world.seed;
 const fallback=()=>{
  show('copy','地理坐标','<input id="copyValue" aria-label="选中位置" readonly><p>已选中这条位置，复制后即可分享。</p>');
  $('copyValue').value=text;$('copyValue').select();
 };
 if(!navigator.clipboard?.writeText)return fallback();
 navigator.clipboard.writeText(text).then(()=>warn('已复制地名、经纬度与种子'),fallback);
}
function geopanel(c){
 const newMail=(g.net?.messages||[]).filter(m=>m.from!==g.me&&m.id>seen).length;
 const can=chatReady(),stage=g.n.stage;
 put('focusTools',b('locate:'+g.me,icon(stage===0?'tent':'home')+(stage<2?'营地':'首府'),'rBtn',false,'返回中心 H')+
 (g.live?b('front',icon('focus')+(stage<2?'拓荒':'战线'),'rBtn',false,'聚焦动态 F'):'')+
 (can?b('chat',icon('link')+'同盟'+(newMail?' '+newMail:''),'rBtn chatKey'+(newMail?' chosen':''),false,'同盟频道 T'):'')+
 (v.level===0?b('north',icon('compass')+'复位','rBtn'):'')+
 (g.live&&$('courier').hidden?b('hide','隐藏','rBtn hideHud',false,'隐藏界面 · I'):''));
 put('chatLocation',can&&friends().length?b('post:'+c.id,icon('focus')+'分享 '+c.name+' 的位置','',g.locked):'');
}
function geography(){
 const c=cell(),own=g.s.owners[c.id],p=v.level===2&&local.current(),r=v.relics.indexOf(c.id);
 const heading=p?p.name+' · '+p.job:c.name;
 const sub=p?c.name+'　'+p.task:c.biome+'　物产 '+c.wealth+'　晶脉 '+c.crystal+(own>=0&&g.s.nations[own].stage===2?'　驻军 '+num(g.s.garrison[c.id]):'');
 const f=v.level===2&&g.s.fronts.find(a=>a.to===c.id||a.from===c.id);
 /* 先遣队进场仍属拓荒阶段。沿用战况牌位置，直到主机确认归属才切换居民视图。 */
 const party=v.level===2&&own<0&&g.s.nations.find(a=>a.settlement?.to===c.id);
 const route=party?.settlement,arrived=route&&local.people().length>0;
 const march=route?'<div><b>'+tag(party.id)+' · '+(arrived?'先遣队':'拓荒队')+'</b><strong>'+
  Math.floor(route.progress*100)+'%</strong><b>'+(route.remaining?'约 '+route.remaining+' 秒':'等候 8 粮')+'</b></div>'+
  '<div class="gauge"><i style="width:'+route.progress*100+'%"></i></div>':'';
 put('engagement',f?'<div><b>'+tag(f.attacker)+'　进攻</b><strong>'+Math.round(100*f.progress)+'%</strong><b>防守　'+tag(f.defender)+'</b></div>'+
  '<div class="gauge" style="background:'+MuAtlas.colors[f.defender]+'"><i style="background:'+MuAtlas.colors[f.attacker]+';width:'+100*f.progress+'%"></i></div>':march);
 const enter=p?b('release','解除跟随','rBtn'):v.level===2?(own<0&&!arrived?b('level:1','回到国家层','rBtn'):b('observe','观察个人','rBtn')):b('level:'+(v.level+1),keyNames[v.level+1]+'　›','rBtn');
 const coords=b('copy',icon('focus')+MuAtlas.coords(c),'locationKey',false,'复制地名和经纬度');
 put('coordinate','<div><div><b>'+heading+'</b><small>'+tag(p?p.country:own)+'</small></div>'+coords+'<span>'+sub+'</span></div>'+
 '<div class="placeBtns">'+(g.s.scars?.[c.id]?b('loss:'+c.id,'战损','rBtn'):'')+(v.level===2?b('neighbors','邻区','rBtn'):'')+(r>=0&&g.live?b('relic:'+r,'遗物','rBtn'):'')+
 (chatReady()?b('post:'+c.id,'发同盟','rBtn sendPin',g.locked,'仅发送此地坐标给所有直接盟友'):'')+enter+'</div>');
 put('layers',M.layers(v));geopanel(c);
 $('theater').dataset.layer=String(v.level);
 put('trail','<span>'+keyNames[v.level]+'</span>　'+(v.level===0?'拖动旋转':v.level===1?'拖动平移':own<0&&!arrived?'野地观察':'点人跟随')+'　<span>滚轮缩放</span>');
}
function advise(){
 const {n,s}=g;
 let msg='';
 if(g.preview)msg='左侧图标打开政务，滚轮连续缩放。点选营地作为起源。';
 else if(!g.live)msg='左侧图标打开政务，滚轮连续缩放。空席将由电脑接管。';
 else if(s.end)msg='战局已结束。点击查看统一结果。';
 else if(!n.land)msg='你可以继续观察各国，或离开对局。';
 else if(n.event)msg='待审议 · '+n.event.title+'　'+n.event.desc;
 else if(n.stage<2&&s.time<8)msg='先定生计与技艺，族人会自行拓荒。按 F 找到迁居地。';
 else if(n.logs.length>1)msg=n.logs[0];
 else if(n.stage<2)msg=N.requirements(n);
 else msg='先到国策选择生产预算。军务可改变作战方针，F 聚焦交战区。';
 $('prompt').textContent=msg;$('guide').title='弥光 · 操作指南　'+msg;
 const critical=g.offline?'与主机失联 · 正在重连':s.deadline?'行星毁灭　'+clock(Math.max(0,s.deadline-s.time)):s.end?'已结算 · 查看结果':g.paused?'已暂停　空格继续':'';
 put('alarm',critical?b(s.end?'finish':g.net?'room':'pause',critical,g.paused?'freeze':'alert'):'');
}
function refresh(reset=false){
 const {s,n}=g;
 /* 由本席位的真实发展阶段直接驱动。读档、加入进行中的房间及刷新后
    立即恢复原先材质，切换镜头、选择他国都不会引起误切换。 */
 const era=g.live?['tribe','agrarian','state'][n.stage]:'origin';
 if(root.dataset.era!==era){
  root.dataset.era=era;
  $('panorama').classList.toggle('arrived',!reset);
  if(!reset&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   $('panorama').animate([{opacity:.22},{opacity:1}],{duration:700,easing:'ease-out'});
  }
 }
 put('panorama',M.panorama(g));
 if(reset){
  $('courier').hidden=true;$('letter').value='';$('mailbox').replaceChildren();seen=0;lastInbox='';
  close(false);clearNews();drag=null;frontIndex=-1;eventId=-1;casting=-1;
  v={stage:n.stage,level:g.live?1:0,me:g.me,selected:homeId(),hover:-1,tab:0,part:0,longitude:0,latitude:0,relics:s.sites};
  $('dossier').scrollTop=0;$('hoverTip').hidden=true;
  $('bulletin').classList.remove('lit');
  root.classList.toggle('planning',!g.live);
  root.classList.toggle('inRoom',!!g.net);
  root.classList.toggle('hudBoot',g.live);
  reading=false;pressed=false;
  fingers.clear();pinch=0;pinDrawer(false);hud(g.live?'rail':undefined);
  camera.reset();local.focus('');draw();
 }
 if(v.stage!==n.stage){
  reading=false;v.stage=n.stage;v.part=v.tab=0;$('dossier').scrollTop=0;
  v.topic=null;
 }
 mailbox();
 put('resources',M.top(g));put('controls',M.controls(g));
 root.dataset.office=root.dataset.hud==='visible'?String(v.tab):'';
 put('sections',g.live?M.nav(v,g):'');
 put('agenda',M.agenda(g));
 put('dossier',M.panel(g,v));
 geography();advise();
 if(g.live){
  MuAvatar.setAlert(!!n.event||!!s.deadline);
  if(v.level===2){draw();geography()}
  if(n.cast&&n.cast.at!==casting){casting=n.cast.at;MuAvatar.react(n.cast.magic-1)}
  if(g.eraEvent){
   const r=g.eraEvent;
   if(shown!=='era')show('era',n.name+' · '+N.stages[r.stage]+'时代',MuInsights.report(g,r,true));
  }else if(s.end&&!v.ended){v.ended=true;finish()}
  else if(shown==='relic')relic(v.site);
  else if(shown==='loss')loss(v.lossId);
  else if(!s.end&&n.event){
   // 仅更新玩家自己打开的议案，不让后台事件抢走镜头或输入框的焦点。
   if(shown==='event')decision();
   else if(eventId!==n.event.id&&root.dataset.hud==='visible'&&!modal.open&&$('courier').hidden)
    warn('新议案 · '+n.event.title+'　按 E 审议');
   eventId=n.event.id;
  }else if(shown==='event')close();
  broadcast();
 }else MuAvatar.setAlert(false);
}
function chooseCell(id){
 if(!g.world.cells[id])return;
 v.selected=id;
 if(g.preview&&g.s.owners[id]>=0){
  v.me=g.me=g.s.owners[id];
  for(const a of g.s.nations)a.cpu=a.id!==g.me;
 }
}
function layer(level,id=v.selected){
 if(!g.world.cells[id])return;
 camera.jump(level,id);
}
function goTo(id,level=1){
 if(id<0||!g.world.cells[id])return;
 layer(level,id);
 if(level===0){scene.center(id);draw()}
}
function front(){
 if(!g.live)return;
 if(g.n.stage<2){
  const e=g.n.settlement;
  if(!e)return warn('族人正在筹备下一次迁徙。');
  goTo(e.to);return warn('拓荒目的地 · '+cell().name+'　按 3 观察先遣队');
 }
 const own=M.liveFronts(g.s,g.me),list=own.length?own:g.s.fronts;
 if(!list.length)return warn('目前没有交战，战线建立后可在此聚焦。');
 const f=list[++frontIndex%list.length];
 goTo(f.to,v.level===2?2:1);
 warn(N.names[f.attacker]+' → '+N.names[f.defender]+'　'+cell().name+'　推进 '+Math.round(f.progress*100)+'%');
}
function decision(){
 const e=g.n.event;
 if(e)show('event',(e.story?'时代抉择 · ':g.n.stage<2?'部落议事 · ':'议案 · ')+e.title,M.eventBody(g));
}
function finish(){
 const end=g.s.end;if(!end)return;
 const result=end.winner===-1?'统一失败':end.allies.includes(g.me)?'共同胜利':'本国战败';
 show('finish',result+' · '+end.title,'<p>'+end.desc+'</p>'+
 (end.winner>=0?'<div class="roomcode"><small>'+N.names[end.winner]+'　统一评分</small><strong>'+end.score+' / 10000</strong><p>'+end.rank+'</p></div>':'')+
 b('dismiss','回看地图','frameBtn')+b('leave','返回主界面','prime'));
}
function askLeave(){
 if(g.preview)return help();
 const note=g.net?'离开会释放席位，电脑将接管本国。最后一位玩家离开后房间关闭。':'单人战局将自动保存在此浏览器中，可从首页继续。';
 show('leave','离开本局','<p>'+note+'</p>'+b('dismiss','取消','frameBtn')+b('leave',g.net?'释放席位并离开':'保存并离开','prime'));
}
function tab(i,part=i===2&&g.n.stage===2?1:0){
 if(!g.live)return;
 reading=i!==0||part!==0;
 hud('visible');deadline=0;
 v.topic=null;
 v.tab=i;v.part=part;
 $('dossier').scrollTop=0;refresh();
 if(i===2){
  const chart=$('dossier').querySelector('.tech-scroll'),node=chart?.querySelector('[aria-pressed="true"]');
  if(node)chart.scrollTo(node.offsetLeft-(chart.clientWidth-node.offsetWidth)/2,node.offsetTop-(chart.clientHeight-node.offsetHeight)/2);
 }
}
function lobby(){
 if(!g.linked){
  show('lan','局域网联机',h('主机')+'<p>双击游戏同目录的「启动穆大陆联机.cmd」，保持窗口开启。主机需要 Node.js 18 或更新版本。点击下面的按钮在主机网页建房。</p>'+
  '<a class="prime" href="http://127.0.0.1:8787/">打开本机联机入口　›</a>'+h('其他玩家')+'<p>用浏览器访问主机窗口显示的同网地址，点「局域网联机」，输入房间码后选择空席。仅用于可信局域网。</p>');
  return;
 }
 const seat=g.seat();
 show('lan','局域网联机','<p>每席从一个部落开始。最多 6 位玩家，允许中途接管空席。</p>'+
 (seat?b('rejoin','重连房间 '+seat.code,'frameBtn'):'')+
 h('创建房间','世界 '+g.world.seed)+b('create',icon('link')+'以'+g.n.name+'身份创建房间','prime')+
 h('加入已有房间')+'<div class="gen"><input id="roomId" maxlength="6" placeholder="输入 6 位房间码" autocomplete="off" aria-label="房间码">'+b('peek','查找空席','rBtn')+'</div><div id="vacancies"></div>');
}
let found=null,connecting=false;
async function netAction(cmd,i){
 if(connecting)return;
 connecting=true;
 try{
  if(cmd==='peek'){
   const code=$('roomId').value.trim().toUpperCase();
   if(!/^[A-Z0-9]{6}$/.test(code))return warn('请输入 6 位房间码。');
   found=await g.fetchData('peek',{code});
   if($('vacancies'))$('vacancies').innerHTML=h('选择空席',found.started?'进行中':'等待开局')+M.seats(g,found);
   return;
  }
  if(cmd==='launch')await g.request('start');
  if(cmd==='join'&&found)await g.connect('join',{code:found.code,me:i});
  if(cmd==='create')await g.connect('create',{seed:g.world.seed,me:g.me});
  if(cmd==='rejoin'&&g.seat())await g.connect('state',g.seat());
 }catch(e){warn(e.message)}
 finally{connecting=false}
}
function switchMode(classic){
 close();root.hidden=classic;$('home').hidden=!classic;
 MuAvatar.mount($(classic?'showcase':'muDock'),classic?'home':'small');
 if(!classic){draw();refresh()}
}
function relic(i){
 v.site=i;
 show('relic',g.n.heritage.finds[i]?MuLore.relics[i].name:'未掘遗址 · '+String(i+1).padStart(2,'0'),MuInsights.relic(g,i));
}
function neighbors(){
 // 地图坐标向下为南，atan2 从东顺时针递增，每 45 度归入最近的方向。
 const list=local.neighbors(g.world,v.selected);
 const arrows=['→ 东','↘ 东南','↓ 南','↙ 西南','← 西','↖ 西北','↑ 北','↗ 东北'];
 show('neighbors',cell().name+' · 相邻地区','<p>拖过画面边缘也能跨区。以下方向按国家地图标示。</p>'+
 list.map(p=>b('neighbor:'+p.id,'<div><b>'+arrows[(Math.round(p.angle*4/Math.PI)+8)%8]+'　'+p.name+'</b><small>'+tag(g.s.owners[p.id])+'　›</small></div>','option')).join(''));
}
async function command(value){
 const [op,a,z,ev]=value.split(':'),i=Number(a);
 if(['level','locate','front','battle','observe','north','territory','release','pin'].includes(op))reading=false;
 switch(op){
 case 'expand':return toggleHud();
 case 'collapse':return collapse();
 case 'pinDrawer':return pinDrawer(!pinned);
 case 'hide':return hideHud();
 case 'zoom':return camera.zoom(i*1.25,undefined,undefined,true);
 case 'classic':return switchMode(true);
 case 'realm':return switchMode(false);
 case 'seed':case 'dice':{
  const seed=op==='dice'?Math.floor(Math.random()*990000)+10000:Number($('seed').value);
  if(!Number.isInteger(seed)||seed<1||seed>4294967295)return warn('种子应为 1 到 4294967295 的整数。');
  return g.open(seed,g.me,true);
 }
 case 'seat':return goTo(g.world.capitals[i],v.level);
 case 'start':
  if(g.load()&&!g.load().s.end)return show('replace','另开单人游戏','<p>新世界会替换上一次未完成的国家模式单人进度。旧版战役不受影响。</p>'+b('dismiss','取消','frameBtn')+b('new','确认新开','prime'));
 case 'new':return g.open(g.world.seed,g.me);
 case 'load':{
  const old=g.load();if(old)return g.open(old.seed,old.me,false,old.s);
  return warn('未找到当前浏览器的单人进度。');
 }
 case 'lan':return lobby();
 case 'peek':case 'join':case 'create':case 'launch':case 'rejoin':return netAction(op,i);
 case 'room':return show('room','房间 '+g.net.code,'<p>在线 '+g.net.players.length+' / 6　·　其余由电脑接管</p>'+g.s.nations.map(n=>'<p>'+tag(n.id)+'　'+(g.net.players.includes(n.id)?'在线':g.net.seats.includes(n.id)?'断线保留':'电脑')+'</p>').join('')+'<p>刷新可重连，断线 12 秒后由电脑托管，120 秒后席位释放。</p>');
 case 'level':if(g.live&&root.dataset.hud==='hidden')collapse();return layer(i);
 case 'copy':return copyPlace();
 case 'post':return send('',i);
 case 'territory':case 'pin':channel(false);return goTo(i,1);
 case 'chat':return channel($('courier').hidden);
 case 'allies':channel(false);return tab(3);
 case 'ally':{
  if(a==='leave')return show('disband','解除盟约','<p>解除与'+N.names[Number(z)]+'的盟约后，停止互通消息，双方可再次交战。</p>'+b('dismiss','维持盟约','frameBtn')+b('disband:'+z,'确认解除','prime'));
  const success=await g.request('ally',{mode:a,value:Number(z)});
  if(success&&a==='accept')channel(true);
  return;
 }
 case 'disband':close();return g.request('ally',{mode:'leave',value:i});
 case 'locate':return goTo(g.s.nations[i].capital>=0?g.s.nations[i].capital:g.world.capitals[i],1);
 case 'north':camera.interrupt();v.longitude=v.latitude=0;draw();return;
 case 'front':return front();
 case 'spectate':return spectate();
 case 'loss':return loss(i);
 case 'battle':if(modal.open)close();if(!pinned)collapse();return goTo(i,2);
 case 'observe':{
  showPlace();
  const list=local.people(),p=local.current();local.focus(list[(list.indexOf(p)+1)%list.length]?.key);draw();return geography();
 }
 case 'release':local.focus('');return geography();
 case 'tab':return tab(i);
 case 'spells':return tab(1,2);
 case 'part':return tab(1,i);
 case 'page':return tab(v.tab,i);
 case 'ledger':return tab(4,2);
 case 'node':{
  v.topic=Number(z);refresh();
  if(matchMedia('(max-width:735px)').matches)$('dossier').querySelector('.project')?.scrollIntoView({block:'nearest'});
  return;
 }
 case 'ackEra':return close();
 case 'neighbors':return neighbors();
 case 'neighbor':close();reading=false;return goTo(i,2);
 case 'relic':return relic(i);
 case 'site':close();reading=false;return goTo(g.s.sites[i],2);
 case 'excavate':case 'decipher':{
  const site=v.site,excavate=op==='excavate';
  await g.act({type:excavate?'dig':'interpret',value:i});
  if(shown!=='relic'||v.site!==site)return;
  if(excavate&&g.n.heritage.expedition?.site===i){close();tab(5);warn('考察队已出发 · '+g.world.cells[g.s.sites[i]].name)}
  else if(!excavate&&g.n.heritage.finds[site]?.choice>=0)relic(site);
  return;
 }
 case 'event':return decision();
 case 'confirm':return show('confirm','确认移交主权','<p>并入'+N.names[i]+'后，你将进入旁观模式，共享联合体的胜利。此决定不可撤回。</p>'+b('dismiss','保留主权','frameBtn')+b('accept:'+i,'确认并入','prime'));
 case 'accept':
  close();
  if(g.s.nations[i].offer!==g.me)return warn('该邀请已撤回。');
  return g.act({type:'offer',value:i,accept:true});
 case 'act':{
  const cmd={type:a,value:Number(z)};if(a==='event')cmd.eventId=Number(ev);
  await g.act(cmd);
  if(a==='event'&&!g.n.event&&shown==='event')close();
  return;
 }
 case 'pause':if(!g.live||g.net||g.s.end)return;g.paused=!g.paused;return refresh();
 case 'speed':if(!g.live||g.net||g.s.end)return;g.speed=g.speed===4?1:g.speed*2;return refresh();
 case 'menu':return askLeave();
 case 'help':return g.s.end?finish():help();
 case 'finish':return finish();
 case 'dismiss':return close();
 case 'leave':return g.leave();
 }
}
document.addEventListener('click',e=>{
 const node=e.target.closest('[data-g]');
 if(!node||node.disabled||root.hidden&&node.dataset.g!=='realm')return;
 if(node.closest('#sections')&&root.dataset.hud==='visible'&&node.dataset.g==='tab:'+v.tab)return collapse();
 command(node.dataset.g);
});
document.addEventListener('keydown',e=>{
 if(root.hidden||e.repeat||e.metaKey||e.altKey||e.ctrlKey)return;
 if(g.live&&!modal.open&&$('courier').hidden&&e.code==='Tab'&&!e.shiftKey&&e.target.tagName!=='INPUT'){
  e.preventDefault();return toggleHud();
 }
 if(e.target.id==='letter'){
  if(e.key==='Escape'&&!e.isComposing)channel(false);
  return;
 }
 if(e.target.tagName==='INPUT'){
  if(e.key==='Enter')command(e.target.id==='roomId'?'peek':'seed');
  return;
 }
 if(modal.open)return;
 if(e.code==='Escape'&&!$('courier').hidden){channel(false);return}
 if(e.code==='Escape'&&root.dataset.hud==='visible'){collapse();return}
 if(e.code==='KeyI'){e.preventDefault();return hideHud()}
 if(['Equal','Minus','NumpadAdd','NumpadSubtract'].includes(e.code)){
  e.preventDefault();return camera.zoom(['Equal','NumpadAdd'].includes(e.code)?1.25:-1.25,undefined,undefined,true);
 }
 if(e.code==='KeyT'&&chatReady()){e.preventDefault();return channel($('courier').hidden)}
 const cmd={Digit1:'level:0',Digit2:'level:1',Digit3:'level:2',KeyH:'locate:'+g.me,KeyF:'front',KeyV:'speed',Space:'pause',Escape:'menu',KeyE:'event'}[e.code];
 if(cmd){e.preventDefault();command(cmd)}
});
/* 鼠标与触屏复用投影。所有触点都交给稳定的剧场节点捕获，
   即使缩放时两张画布交换可见性，第二根手指仍能连续控制同一镜头。 */
const fingers=new Map();
let pinch=0;
const spacing=()=>{
 const [[x1,y1],[x2,y2]]=[...fingers.values()];
 return {x:(x1+x2)/2,y:(y1+y2)/2,d:Math.max(4,Math.hypot(x1-x2,y1-y2))};
};
function tooltip(x,y){
 if(root.dataset.hud==='hidden')return;
 const tip=$('hoverTip'),p=v.level===2?local.hit(x,y):null;
 const id=v.hover=v.level===2?-1:scene.hit(x,y),c=g.world.cells[id];
 tip.hidden=!p&&!c;
 if(tip.hidden)return;
 tip.textContent=p?p.name+' · '+p.job+'　跟随':c.name+' · '+(N.names[g.s.owners[id]]||'无主地')+'　'+MuAtlas.coords(c);
 tip.style.left=Math.max(5,Math.min(x+14,$('theater').clientWidth-tip.offsetWidth-6))+'px';
 tip.style.top=Math.max(4,y-45)+'px';
}
const theater=$('theater');
theater.addEventListener('contextmenu',e=>{
 if(!overMap(e.target))return;
 e.preventDefault();if(v.level)layer(v.level-1);
});
theater.addEventListener('pointerdown',e=>{
 if(!overMap(e.target)||e.button!==0)return;
 const point=pos(e);fingers.set(e.pointerId,point);
 // 捕获在当前画布上可保留桌面浏览器的原生双击；多指时转移到父节点。
 if(fingers.size===1){
  e.target.setPointerCapture(e.pointerId);
  const [x,y]=point;
  drag={id:e.pointerId,x,y,ox:x,oy:y,moved:false};
  camera.interrupt();clearHover();
 }else if(fingers.size===2){
  for(const id of fingers.keys())theater.setPointerCapture(id);
  pinch=spacing().d;drag=null;local.release?.(true);
 }
});
theater.addEventListener('pointermove',e=>{
 const [x,y]=pos(e);
 if(fingers.has(e.pointerId)){
  fingers.set(e.pointerId,[x,y]);
  if(pinch&&fingers.size>=2){
   const p=spacing();
   // 五个滚轮步进约等于手指间距放大一倍。
   camera.zoom(Math.log2(p.d/pinch)*5,p.x,p.y);pinch=p.d;
   return;
  }
  if(!drag||drag.id!==e.pointerId||drag.crossed)return;
  if(!drag.moved&&Math.hypot(x-drag.ox,y-drag.oy)<4)return;
  drag.moved=true;
  const next=(v.level===2?local:scene).drag(x-drag.x,y-drag.y);
  if(v.level===2&&Number.isInteger(next)){drag.crossed=true;goTo(next,2)}
  drag.x=x;drag.y=y;return;
 }
 if(!overMap(e.target)||e.pointerType==='touch'||drag||root.dataset.hud==='hidden')return clearHover();
 if(!tipXY||Math.hypot(x-tipXY[0],y-tipXY[1])>4){
  clearHover();tipXY=[x,y];tipAt=performance.now()+370;
 }
});
function endPointer(e){
 if(!fingers.delete(e.pointerId))return;
 const aborted=e.type!=='pointerup';
 if(pinch){
  if(!fingers.size)pinch=0;
  return;
 }
 if(!drag||drag.id!==e.pointerId)return;
 const {moved,crossed}=drag;drag=null;
 if(v.level===2&&moved&&!crossed){
  const next=local.release?.(aborted);
  if(!aborted&&Number.isInteger(next))return goTo(next,2);
 }
 if(moved||aborted)return geography();
 const [x,y]=pos(e);
 if(root.dataset.hud==='hidden'&&e.pointerType==='touch')collapse();
 if(v.level===2){local.focus(local.hit(x,y)?.key);showPlace();return geography()}
 const id=scene.hit(x,y);if(id<0){root.classList.remove('showPlace');return}
 chooseCell(id);showPlace();refresh();
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])theater.addEventListener(type,e=>{
 // 转移捕获时旧元素也会收到 lostpointercapture，不能误删仍在按住的触点。
 if(e.type!=='lostpointercapture'||!theater.hasPointerCapture(e.pointerId))endPointer(e);
});
theater.addEventListener('pointerleave',clearHover);
theater.addEventListener('dblclick',e=>{
 if(!overMap(e.target))return;
 if(v.level===2)return camera.zoom(1.8,...pos(e));
 const id=scene.hit(...pos(e));if(id>=0)layer(v.level+1,id);
});
theater.addEventListener('wheel',e=>{
 if(!overMap(e.target))return;
 e.preventDefault();
 if(e.deltaY&&!drag)camera.wheel(e,...pos(e));
},{passive:false});
function update(ms){
 const dt=lastFrame?Math.min(.35,(ms-lastFrame)/1000):0;lastFrame=ms;
 if(!root.hidden&&!document.hidden){
  if(replay){replay(dt);requestAnimationFrame(update);return}
  idle();
  if(!modal.open||!['help','leave'].includes(shown))g.frame(dt);
  const moving=camera.step(dt);
  if(moving||ms-paintAt>(drag?15:v.level===2?33:50)){draw();paintAt=ms}
 }
 requestAnimationFrame(update);
}
$('home').hidden=true;
MuAvatar.mount($('muDock'),'small');
const old=g.load();
g.open(old?.seed||1,old?.me||0,true);
if(g.linked&&g.seat())netAction('rejoin');
requestAnimationFrame(update);
})();
