/* 国家议会的只读视图。客户端与主机共用 reason 判定，按钮上直接列出代价和未满足的条件。 */
(()=>{
'use strict';
const N=MuNation,A=MuAtlas;
/* 同一个河谷随文明阶段改变。所有面板共用一枚玩家徽章，
   只在地图上选择地点时不改变所属时代。实绘徽章来自一张三列两行的珐琅章图集。 */
const icon=MuInsignia.icon;
const crest=i=>'<i aria-hidden="true" class="arms badge'+i+'"></i>';
function panorama(g){
 const {n,s,world}=g;
 if(!g.live)return '<div class="chronicle"><h2>'+(g.preview?'部落起源':'联机大厅')+'</h2><span>六处营地　·　'+unclaimed(g)+' 处无主地</span></div>';
 const title=['原始部落','农耕定居','国家时代'][n.stage];
 const where=world.cells[n.capital]?.name||'故地';
 const sub=!n.land?'旁观中':n.stage<2?where+'　·　'+n.land+' 处聚落':N.regime[n.regime].name+'　·　'+n.land+' 地区';
 return '<div class="identity">'+crest(n.id)+'<div><h2>'+title+'</h2><p>'+sub+'</p></div></div>';
}
const b=(cmd,label,cls='',off=false,title='')=>'<button data-g="'+cmd+'" class="'+cls+'" '+(off?'disabled ':'')+(title?'title="'+title+'"':'')+'>'+label+'</button>';
const num=n=>Math.round(n).toLocaleString('zh-CN'),clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>('0'+n).slice(-2)).join(':');
const tag=i=>i<0?'<i class="paint" style="background:#abbabb"></i>无主地':'<i class="paint" style="background:'+A.colors[i]+'"></i>'+N.names[i];
const stat=(title,value,shape)=>'<div class="metric">'+icon(shape)+'<span>'+title+'</span><b>'+value+'</b></div>';
const h=(label,right='')=>'<div class="subhead"><b>'+label+'</b><span>'+right+'</span></div>';
const bar=(v,c='')=>'<div class="gauge '+c+'"><i style="width:'+Math.min(100,Math.max(0,v))+'%"></i></div>';
const active=(s)=>s.nations.filter(a=>a.land);
const liveFronts=(s,id)=>s.fronts.filter(f=>f.attacker===id||f.defender===id).sort((a,b)=>b.progress-a.progress);
const tabs=['总览','国策','科研','外交','纪事','考古','军务'],symbols=['home','hall','research','peace','book','compass','shield'];
const names=['世界','国家','详细'];
const stageName=n=>n.stage<2?N.stages[n.stage]:N.regime[n.regime].name;
const unclaimed=g=>g.s.owners.filter(k=>k===-1).length;
function growth(g){
 const {n}=g;
 return h(n.stage===0?'走向定居':'建立国家',Math.floor(n.development)+' / 100')+bar(n.development)+'<p>'+N.requirements(n)+'</p>';
}
function craftProgress(g){
 const {n}=g,t=N.craft[n.craft];
 if(!t)return '<p>'+(n.stage===0?'等待族人定居，解锁下一批技艺。':'技艺已齐备。')+'</p>';
 return b('tab:2','<div><b>'+icon('axe')+t.name+'</b><span>'+Math.floor(n.study)+' / '+t.cost+'　约 '+Math.max(0,Math.ceil((t.cost-n.study)/n.knowledge))+' 秒</span></div>'+bar(100*n.study/t.cost),'reading');
}
function expedition(g){
 const {n,world}=g,e=n.settlement;
 return h('迁徙拓荒','无主 '+unclaimed(g)+' 地')+(e?
 b('territory:'+e.to,'<div><b>'+icon('focus')+world.cells[e.to].name+'</b><span>'+Math.floor(e.progress*100)+'%　'+(e.remaining?'约 '+e.remaining+' 秒':'待足 8 粮')+' ›</span></div>'+bar(e.progress*100),'reading')
 :'<p>族人按人口、储粮和相邻地形，自动寻找新聚落。</p>');
}
function early(g,tab){
 const {n,s,world}=g;
 if(tab===1)return h('部落生计',n.shift>s.time?'剩 '+(n.shift-s.time)+' 秒':'每 12 秒可调')+
  '<p>分工影响采集、研习与迁居。换分工会保留已采的粮食和走过的路程。</p>'+
  N.focus.map((_,i)=>choice(g,'focus',i)).join('');
 return growth(g)+expedition(g)+h('部落技艺',n.skills.length+' / '+N.craft.length)+craftProgress(g)+
  '<p>建国后可制定国策、部署军务和使用魔法。</p>';
}

function top(g){
 const {n,s,preview,net}=g;
 if(!g.live)return '<span class="overline">国 家 意 志</span><span class="trim">实时战略　 /　 '+g.world.cells.length+' 地区</span>';
 if(n.stage<2)return '<div class="banner">'+crest(n.id)+n.name+'</div>'+stat('族人',num(n.people),'person')+stat('储粮',num(n.food),'food')+stat('发展',Math.floor(n.development)+'%',n.stage?'sickle':'fire')+stat('聚落',n.land,n.stage?'home':'tent')+stat('技艺',n.skills.length+' / '+N.craft.length,'axe');
 return '<div class="banner">'+crest(n.id)+n.name+'</div>'+stat('国库',num(n.funds),'coin')+stat('生产力',n.industry.toFixed(1),'power')+stat('民心',num(n.support),'person')+stat('魔力',num(n.mana),'gem')+stat('军队',num(n.army),'shield');
}
function controls(g){
 if(g.preview)return b('classic',icon('book')+'旧版战役','rBtn bare')+b('help',icon('help')+'玩法','rBtn');
 const stamp='<span class="timer">'+clock(g.s.time)+'</span>';
 return (g.net?b('room',icon('link')+g.net.code+' · '+g.net.players.length+'人','rBtn')+stamp:
 stamp+b('speed',g.speed+'×','rBtn','', 'V 切换速度')+b('pause',icon(g.paused?'play':'pause')+(g.paused?'继续':'暂停'),'rBtn',!!g.s.end,'空格暂停'))+
 b('menu',icon('back')+'离开','rBtn bare');
}
function seats(g,room){
 return '<div class="seats">'+g.s.nations.map((a,i)=>{
  const blocked=room&&(room.seats.includes(i)||!room.alive.includes(i));
  const text=blocked?(room.players.includes(i)?'在线':room.seats.includes(i)?'保留中':'已合并'):room?'可加入':g.world.cells[a.capital].biome+' · '+(g.world.cells[a.capital].river?'河流':g.world.cells[a.capital].coast?'海岸':'水源');
  return b((room?'join:':'seat:')+i,crest(i)+'<span><strong>'+a.name+'</strong><small>'+text+'</small></span>','seat clan'+i+(!room&&i===g.me?' chosen':''),blocked);
 }).join('')+'</div>';
}
function setup(g){
 const {world,me,n}=g,old=g.load(),a=world.cells[n.capital];
 return '<div class="setup">'+h('世界种子')+'<div class="gen">'+
 '<input id="seed" type="text" inputmode="numeric" value="'+world.seed+'" maxlength="10" aria-label="地图种子">'+
 b('seed','生成','rBtn')+b('dice',icon('dice')+'随机','rBtn')+'</div>'+
 h('选择你的部落')+seats(g)+
 '<div class="heritage"><div><div><b>'+n.name+'部落　·　'+n.people+' 人</b><small>'+icon('focus')+a.name+'</small></div><p><span>'+icon('sickle')+'物产 '+a.wealth+' 级</span><span>'+icon('gem')+'晶脉 '+a.crystal+' 级</span><span>'+icon('food')+'储粮 '+n.food+'</span></p></div></div>'+
 '<div class="startbar">'+b('start',icon('play')+'开始单人游戏','prime')+b('lan',icon('link')+'局域网联机','frameBtn')+
 b('spectate',icon('focus')+'战场观摩　·　围城与救护　›','resume')+
 (old?b('load',(old.s.end?'上局结算':'继续单人进度')+'　'+N.names[old.me]+'　'+clock(old.s.time)+'　›','resume'):'')+'</div></div>';
}
function waiting(g){
 const r=g.net;
 return h('联机大厅',r.host?'房主':'玩家')+'<div class="roomcode"><small>房间码</small><strong>'+r.code+'</strong><p>同网玩家打开主机地址，输入房间码加入。</p></div>'+
 g.s.nations.map(n=>'<div class="country">'+crest(n.id)+'<b>'+n.name+'</b><span>'+(n.id===g.me?'你的席位':r.players.includes(n.id)?'玩家在线':r.seats.includes(n.id)?'断线保留':'电脑托管')+'</span></div>').join('')+
 (r.host?b('launch','开始联机对局','prime'):'<p>等待房主开始对局…</p>');
}
function choice(g,type,i,label,cls='option'){
 const error=N.reason(g.s,g.world,g.me,{type,value:i,eventId:g.n.event?.id});
 const current=g.n[type]===i,chosen=current&&type!=='event';
 const items={focus:['food','tent','axe'],craft:['fire','axe','food','sickle','anvil','scroll'],policy:['coin','power','food','shield','book','coin'],regime:['crown','coin','shield','peace','food'],stance:['compass','flag','shield'],magic:['gem','food','shield','fire'],tech:['gem','power','flag','food','shield','book','gem','anvil','scroll','compass','globe','fire'],event:['scroll','book','flag']};
 const obj=items[type]?.[i];
 let content=label||'<div><b>'+N[type][i].name+'</b><small>'+(chosen?'执行中':error||'采用 ›')+'</small></div><p>'+N[type][i].desc+'</p>';
 if(obj&&cls.startsWith('option')){
  cls+=' illustrated';
  content='<span class="token">'+icon(obj)+'</span>'+content;
 }
 return b('act:'+type+':'+i+(type==='event'?':'+g.n.event.id:''),content,cls+(chosen?' chosen':''),!!error||g.locked,error);
}
function research(g){
 const {n}=g,t=N.tech[n.research];
 if(n.craft>=0)return craftProgress(g);
 if(!t)return b('tab:2',n.tech.length<N.tech.length?'主线完成 · 查看可选课题':'全科技已掌握','reading');
 const eta=Math.max(0,Math.ceil((t.cost-n.progress)/n.science));
 return b('tab:2','<div><b>'+icon('research')+t.name+'</b><span>'+Math.floor(n.progress)+' / '+t.cost+'　约 '+eta+' 秒</span></div>'+bar(100*n.progress/t.cost),'reading');
}
function overview(g,view){
 const {s,n,world}=g,being=active(s),fs=liveFronts(s,n.id);
 let html='<div class="census">'+icon('person')+num(n.people)+' 人　'+icon('coin')+'收入 '+(n.income>=0?'+':'')+n.income.toFixed(1)+' / 秒</div>';
 if(!n.land)return html+'<p>'+(n.merged>=0?'已自愿并入'+N.names[n.merged]+'，可共享联合体胜利。':'已失去全部领地，现可旁观余下进程。')+'</p>'+b('menu','返回主界面','frameBtn');
 html+=h('统一进程',being.length+' 方存续'+(unclaimed(g)?'　无主 '+unclaimed(g)+' 地':''))+
 '<div class="ratios">'+being.map(a=>'<i title="'+a.name+' '+a.land+'" style="width:'+100*a.land/s.owners.length+'%;background:'+A.colors[a.id]+'"></i>').join('')+'</div>'+
 '<div class="counts">'+being.map(a=>b('locate:'+a.id,tag(a.id)+' '+a.land)).join('')+'</div>'+
 h('研究院',n.tech.length+' / '+N.tech.length)+research(g)+
 h('军务',b('tab:6',N.stance[n.stance].name+'　›'))+
 '<p>'+fs.length+' 条战线　·　'+N.magic[n.magic].name+'</p>';
 if(n.settlement)html+=expedition(g);
 return html;
}
function defense(g,v){
 const {n,s,world}=g,fs=liveFronts(s,n.id);
 const nav=MuInsights.pages(['战线','方针','晶能','战损'],v);
 if(n.stage<2)return h('守备与巡行','建国后开放')+'<p>族人随迁徙队巡视边界。刻符记事后，满足人口和储粮条件便可建立常备军，拟定作战方针并调度晶能。</p>'+expedition(g)+b('tab:2','查看技艺路线','frameBtn');
 if(v.part===3)return nav+MuInsights.battles(g,false);
 if(v.part===2)return nav+reforms(g,2,true);
 if(v.part===1)return nav+h('军务方针',b('tab:3','主攻 · '+(n.target<0?'自动':N.names[n.target])+' ›'))+
  N.stance.map((_,i)=>choice(g,'stance',i)).join('');
 return nav+h('交战前线',fs.length?b('front','聚焦下一处　›'):'暂无交火')+
  '<p>现役 '+num(n.army)+' 人　·　军额 '+num(n.capacity)+' 人<br>'+N.stance[n.stance].name+'　·　'+N.magic[n.magic].name+'</p>'+
  fs.map(f=>b('battle:'+f.to,'<div><b>'+tag(f.attacker)+' → '+tag(f.defender)+'</b><span>'+world.cells[f.to].name+'　'+Math.round(f.progress*100)+'%</span></div>'+bar(f.progress*100,f.attacker===g.me?'':'hurt'),'reading')).join('')+
  b('tab:3','指定主攻方向','frameBtn');
}
function reforms(g,part,army=false){
 const {n,s}=g;
 const key=['policy','regime','magic'][part];
 const lock=n[['pivot','reform','attune'][part]]-s.time;
 return (army?'':'<div class="opts">'+['生产预算','制度路线','魔法应用'].map((a,i)=>b('part:'+i,a,'rBtn'+(part===i?' chosen':''))).join('')+'</div>')+
 h(['生产与分配','社会路线','晶能调度'][part],lock>0?'调整中 '+lock+' 秒':('当前 · '+N[key][n[key]].name))+
 '<p>'+['民心趋向 '+num(n.balance)+'。当前军额 '+num(n.capacity)+'。预算每 16 秒可调整一次。','改制消耗 40 金和 8 民心，70 秒后可再改。这里只模拟本世界的政治路线，反法西斯代表联合阵线。','术式由国家自动发动。改换间隔 12 秒。'+(n.recast>s.time?'冷却剩余 '+(n.recast-s.time)+' 秒。':'已就绪。')][part]+'</p>'+
 N[key].map((a,i)=>choice(g,key,i)).join('')+
 (part===2&&n.cast?b('battle:'+n.cast.cell,'上次施法　'+N.magic[n.cast.magic].name+' · '+g.world.cells[n.cast.cell].name+' ›','resume'):'');
}
function treaty(g,a){
 const {net,s,me}=g;
 if(!net||!net.seats.includes(a.id))return '';
 const ally=!!s.alliances?.[me]?.[a.id];
 const inv=net.invitations.find(i=>i.to===a.id||i.from===a.id);
 const invite=(action,name,active=false)=>b('ally:'+action+':'+a.id,name,'rBtn'+(active?' chosen':''),g.locked);
 return '<div class="opts pact">'+(ally?
  b('chat','同盟频道','rBtn chosen')+invite('leave','解除盟约'):
  inv?(inv.to===me?invite('accept','同意结盟',true)+invite('reject','拒绝'):invite('cancel','撤回结盟邀请')):
  net.players.includes(a.id)?invite('invite','邀请结盟'):b('','离线保留','rBtn',true))+'</div>';
}
function diplomacy(g){
 const {s,n,net}=g;
 const others=active(s).filter(a=>a.id!==n.id);
 others.sort((a,b)=>Number(!!net?.seats.includes(b.id))-Number(!!net?.seats.includes(a.id)));
 return h(n.stage<2?'部落交往':'统一与外交',active(s).length+' 方存续')+
  (net?'<p>结盟后双方停战，保留各自主权。可在同盟频道共享地块坐标。解盟后不再接收对方消息。</p>':'<p>同盟频道仅在玩家联机时开放。</p>')+
  (n.stage<2?'<p>部落自行迁居，双方建国后开放正式联合。</p>':'<p>指定主攻方向后部队自行作战。若接受并入邀请，将移交主权并共享结局。</p>')+
  (n.target>=0?choice(g,'target',-1,'恢复自动选择对手','frameBtn'):'')+
  others.map(a=>{
   const incoming=a.offer===n.id,out=n.offer===a.id,ally=s.alliances?.[n.id]?.[a.id];
   const canTarget=N.reason(s,g.world,n.id,{type:'target',value:a.id});
   const who=ally?'盟友':net?.seats.includes(a.id)?'玩家':'电脑';
   const mature=n.stage===2&&a.stage===2;
   return '<div class="treaty">'+b('locate:'+a.id,crest(a.id)+'<b>'+a.name+'</b><span>'+stageName(a)+' · '+who+'</span>'+icon('focus'),'country')+
    '<p>'+a.land+' 地区　'+num(a.people)+' 人　'+(a.stage<2?'聚落 '+g.world.cells[a.capital].name:num(a.army)+' 兵')+'</p>'+treaty(g,a)+
    (mature?'<p>'+N.union(s,n.id,a.id)+'</p><div class="opts">'+
     choice(g,'target',a.id,ally?'同盟停战':n.target===a.id?'主攻中':canTarget||'设为主攻','rBtn')+
     b(incoming?'confirm:'+a.id:'act:offer:'+(out?-1:a.id),incoming?'审核并入邀请':out?'撤回提案':'邀请并入','rBtn'+(incoming?' chosen':''),g.locked)+'</div>':'')+'</div>';
  }).join('');
}
function agenda(g){
 const {s,n}=g,e=n.event;
 if(!g.live||s.end)return '';
 if(!n.land)return '<div class="spectator">旁观中 · '+(n.merged>=0?'并入'+N.names[n.merged]:'已失去领地')+'</div>';
 if(e)return b('event',icon('flag')+'<b>'+e.title+'</b><span>审议　'+(e.until-s.time)+' 秒 ›</span>','summon');
 if(g.net?.invitations?.some(i=>i.to===n.id))return b('tab:3',icon('peace')+'有新的结盟邀请　›','summon');
 if(s.nations.some(a=>a.offer===n.id&&a.land))return b('tab:3',icon('peace')+'有新的联合邀请　›','summon');
 const found=n.heritage.finds.findIndex(a=>a?.choice===-1);
 if(found>=0)return b('relic:'+found,icon('compass')+'<b>遗物出土</b><span>鉴定　›</span>','summon');
 return '<div class="nextup"><span>下次议事　'+Math.max(0,n.next-s.time)+' 秒</span>'+b('help','胜利条件　›')+'</div>';
}
function eventBody(g){
 const e=g.n.event;
 return MuAnnals.context(g)+'<p>'+e.desc+'</p>'+e.options.map((o,i)=>{
  const err=N.reason(g.s,g.world,g.me,{type:'event',eventId:e.id,value:i});
  return choice(g,'event',i,'<div><b>'+o.name+'</b><small>'+(err||(!i?'超时代选':'决定 ›'))+'</small></div><p>'+o.desc+'</p>');
 }).join('')+'<p>还剩 '+(e.until-g.s.time)+' 秒，逾期由议会选择首项。</p>';
}
function panel(g,v){
 if(g.preview)return setup(g);
 if(!g.live)return waiting(g);
 const U=MuInsights;
 switch(v.tab){
 case 0:return U.pages(['国情','地方','考评'],v)+(v.part===1?U.locality(g,v):v.part===2?U.criteria(g):g.n.stage<2?early(g,0):overview(g,v));
 case 1:return g.n.stage<2?early(g,1):reforms(g,v.part);
 case 2:return U.tree(g,v);
 case 3:return diplomacy(g);
 case 4:return U.history(g,v);
 case 5:return U.survey(g,v);
 case 6:return defense(g,v);
 }
}
window.MuChamber={panorama,icon,b,tag,num,clock,h,names,liveFronts,top,controls,seats,panel,agenda,eventBody,
 nav:(v,g)=>(g.n.stage<2?['总览','生计','技艺','外交','纪事','考古','军务']:tabs).map((t,i)=>b('tab:'+i,icon(g.n.stage===2?symbols[i]:[g.n.stage?'home':'tent','food','axe','peace','book','compass','shield'][i])+'<span>'+t+'</span>',v.tab===i?'active':'',false,t)).join(''),
 layers:v=>names.map((t,i)=>b('level:'+i,icon(['globe','map','person'][i])+'<span>'+t+'</span><kbd>'+(i+1)+'</kbd>',v.level===i?'active':'',false,t+'地图 · '+(i+1))).join('')};
})();
