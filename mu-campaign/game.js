/* 所有内容离线运行，目录版与单文件版共享战役代码。 */
(()=>{
'use strict';
const F=window.MuFront,T=window.MuFinal,L=window.MuLore,$=id=>document.getElementById(id);
const modal=$('panel'), key='mu.history.rts.v2', {points,lands,chapters,works,tech}=F;
const intro=[
 '5 分钟内接应 13 人，点燃火门，再把河西营的课本送到松桥村或南校。',
 '6 分钟内交付三份档案，试制并公开三项工艺，最后同时守住三座工坊 12 秒。',
 '通过征服或合并统一行星，再完成航天或碎晶威慑工程。所有政体科技到顶后，统一限时 180 秒。'
];
const hint=[
 ['按 1 选青锋队，右键北领城送矿车。按 3 选雁行队，右键松桥村送北村刻版。','按 2 选赤枫队，到书院取南村刻版。先去西渡口，花 1 车晶砂接应四人，再去南校。','点「点燃十三火门」，派空队到河西营取课本，送往任一村校。也可点任务直接派队。'],
 ['派赤枫队去石室遗址取档。三队各护送一份，点右侧工坊任务自动指路。','每座工坊留一队。营地会自动研究，出现「可试制」就点任务选工艺。','试制成功后连续驻守 24 秒，再点「公开工艺」。用 E 加速验收，守军不要离岗。'],
 ['左键选己方城镇，点「征召三队」补兵。右键目标派出一半驻军，框选在途队伍可随时转向。','点击他国领地，两次援粮后签署合并书。也可攻占敌方议会并守住 12 秒。保住河西营。','点己方城镇进研究院，补齐六项前沿，再选一项终局工程。同盟只停战，正式合并才算统一。']
];
/* 触屏采用点队伍、点目的地的交互，窄屏将操作提示切成与界面对应的手势。 */
const touchMode=()=>matchMedia('(pointer:coarse), (max-width:700px)').matches;
function instructions(text,chapter){
 if(!touchMode())return text;
 return text.replace(/按 [123] 选/g,'点').replace(/按 ([QWE])/g,'点 $1').replaceAll('右侧','任务栏')
   .replaceAll('再左键点','再点').replaceAll('点击','点').replaceAll('左键','')
   .replaceAll('右键',chapter===3?'用派兵指令点':'点');
}
const fresh=()=>({v:2,seed:Math.floor(10000+Math.random()*89999),clear:[false,false,false],active:0,saves:{},found:{},endings:{},best:0});
/* 以短促的钟音区分号令、出发和完成。只在用户按键后建立本页音源，不读写系统音量。 */
let audio;
function bells(notes,gain=.045){
 if(data.quiet||!window.AudioContext)return;
 try{
   audio??=new AudioContext();
   if(audio.state==='suspended')audio.resume().catch(()=>{});
   notes.forEach((hz,i)=>{
    const osc=audio.createOscillator(),env=audio.createGain(),at=audio.currentTime+.12*i;
    osc.type='sine';osc.frequency.value=hz;osc.connect(env);env.connect(audio.destination);
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(gain,at+.012);
    env.gain.exponentialRampToValueAtTime(.0001,at+(notes.length===1 ? .18 : .69));
    osc.start(at);osc.stop(at+.7);
   })
 }catch{}
}
function flames(){
 return '<div class="flames">'+L.heroes.map((h,i)=>'<div style="animation-delay:'+i*75+'ms">'+L.portrait(i)+'<small>'+h.name+'</small></div>').join('')+'</div>';
}
let data=fresh(),s=null,persistent=true,paused=false,speed=1,deploy=false,lastNotice,cacheKey='';
let stamp=0,carry=0,refresh=0,lastSave=0;
const time=t=>[Math.floor((t+1e-7)/60),Math.floor((t+1e-7)%60)].map(x=>String(Math.max(0,x)).padStart(2,'0')).join(':');
/* 保留旧版战史的收藏与解锁。仅载入含实时坐标、生产和行军状态的进行中战局。 */
function migrate(d){
 if(d?.v!==1||!Array.isArray(d.clear)||!d.found||!d.endings)return d;
 return {...fresh(),seed:d.seed,clear:d.clear,found:d.found,endings:d.endings,best:d.best||0,quiet:!!d.quiet};
}
try{
 const raw=localStorage.getItem(key)||localStorage.getItem('mu.history.v1');
 if(raw)data=accept(raw);
}catch{persistent=false}
const num=n=>['一','二','三'][n-1],title=n=>chapters[n-1];
const save=()=>{
 if(s){data.saves[s.chapter]=s;data.active=s.chapter}
 try{localStorage.setItem(key,JSON.stringify(data))}catch{persistent=false}
};
const open=n=>n===1||data.clear[n-2],last=()=>data.saves[data.active],unlock=()=>data.clear[0]?data.clear[1]?3:2:1;
function nextChapter(){const a=last();return a&&!a.result?a.chapter:a?.result?.won?Math.min(3,a.chapter+1):data.active||unlock()}
const button=(cmd,text,cls='key',off=false)=>'<button type="button" class="'+cls+'" data-do="'+cmd+'" '+(off?'disabled':'')+'>'+text+'</button>';
const line=(cmd,lbl,detail='',cls='action',off=false)=>button(cmd,'<b>'+lbl+'</b><small>'+detail+'</small>',cls,off);
const p=t=>'<p>'+t+'</p>',row=(a,b)=>'<div class="row">'+a+b+'</div>';
const close=()=>{modal.close();$('inside').innerHTML='';dock()};
modal.addEventListener('close',()=>{if(!modal.open)dock()});
function sheet(name,body,bottom='',wide=false,lock=false){
 $('inside').innerHTML='<div class="modalTop"><h2>'+name+'</h2>'+(lock?'':button('close','×','exit'))+'</div>'+body+(bottom?'<div class="actions">'+bottom+'</div>':'');
 modal.classList.toggle('wide',wide);modal.dataset.locked=String(lock);
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
function toast(t){clearTimeout(lastNotice);$('flash').textContent=t;$('flash').className='show';lastNotice=setTimeout(()=>$('flash').className='',2400)}
function home(){
 if(s)save();s=null;close();field.reset();$('game').hidden=true;$('home').hidden=false;
 const n=nextChapter(),live=data.saves[n]&&!data.saves[n].result;
 $('play').textContent=(live?'继续':'开启')+' · '+title(n);
 const welcome=touchMode()?'点选队伍，再点地名下令。<br>点法术图标，再点地图施法。':'左键选兵，右键下令。<br>按 Q、W、E 在地图上施放魔法。';
 $('opening').innerHTML=live?'已作战 '+time(data.saves[n].elapsed)+'，进度已保存。<br>点「继续」返回战场。':welcome;
 dock();
 $('status').textContent=(persistent?'本机自动保存':'本次会话存档')+'　战役 '+data.clear.filter(Boolean).length+'/3　遗物 '+Object.keys(data.found).length+'/9'+(data.best?'　最高 '+data.best+' 分':'');
}
function choose(){
 sheet('选择战役',chapters.map((t,i)=>{
   const a=data.saves[i+1];
   return button('enter:'+(i+1),row('<strong>第'+num(i+1)+'战　'+t+'</strong>','<span class="gold">'+(!open(i+1)?'未解锁':a&&!a.result?'续战 '+time(a.elapsed):data.clear[i]?'已通关':a?.result?'再次挑战':'可出征')+'</span>')+'<small>'+(open(i+1)?intro[i]:'完成“'+title(i)+'”后解锁。')+'</small>','era',!open(i+1));
 }).join('')+p('每役独立保存。重试保留已发现的遗物和过往胜利。'));
}
function start(n,retry=false){
 if(!open(n))return;
 const a=data.saves[n],resume=!retry&&a&&!a.result;
 s=resume?a:n===3?T.create(data.seed):F.create(n,data.seed);
 Magic.init(s);s.castCount??=[0,0,0];hover=aiming=null;unmark();$('map').classList.remove('targeting');
 s.group??=n===3?[]:[s.selected];paused=false;speed=1;deploy=false;carry=0;stamp=0;field.reset();close();clearTimeout(lastNotice);$('flash').className='';$('home').hidden=true;$('game').hidden=false;
 save();draw(true);field.paint();$('details').scrollTop=0;window.scrollTo(0,0);
 dock();
 if(!resume)briefing(n);
}
function rules(){
 const n=s?.chapter||nextChapter();
 const common=[
   '施法　按 Q、W、E 或点法术图标，再左键点地图。圈内目标生效，右键或 Esc 取消。魔力上限 100，每秒恢复 3 点。',
   '指挥　左键点选或拖框多选，Shift 加选，A 全选，右键去任意位置，S 停止。接近敌人会自动开火，交火时仍可改道。触屏可点队伍再点地名。',
   '时钟　双方同时行动。空格可暂停部署，V 切换 1、2、3 倍速，Esc 打开菜单。切到后台或查看资料时战局暂停。',
   '探索　菱形问号是前文明遗物。分队抵达或控制领地后，点问号即可查验。收集遗物不影响通关。'
 ];
 const extra=n===3?T.view(s||T.create(data.seed),3).brief:[
   '分队　数字键 1 至 3 选队。右键敌军可追击，重新下令可撤出。点任务会优先调动带有物资的队伍。败退后物资转存附近据点，分队在河西营重整。',
   '晶砂　选一支队伍，花 1 车晶砂抢行 8 秒。第一战还可用晶砂接应渡口，或让两队同时守住东西渡口 8 秒。'
 ];
 if(touchMode()){
   common[0]='施法　点法术图标，再点地图。也可以按住地图拖动预览，松开施放。再点同一图标取消。每秒恢复 3 点魔力。';
   common[1]='调兵　点选队伍或拖框多选，再点地名行军。第三战从己方城镇点「派出」后选目标。接敌自动交战。';
   common[2]='时钟　双方同时行动。底部可以暂停部署或调节速度，查看资料会暂停战局。';
   if(n!==3)extra[0]='分队　点头像可选队，点任务可自动派队。败退后货物留在附近据点，分队会在河西营重整。';
 }
 const sample=s||(n===3?T.create(data.seed):F.create(n,data.seed));
 const spellList=Magic.spells.map((q,i)=>'<div class="magicHelp">'+window.MuSpellFX.icon(i)+'<div><b>'+q.key+'　'+q.name+'</b>　'+q.cost+' 魔力 · 冷却 '+q.cd+' 秒<br>'+Magic.describe(sample,i)+'。</div></div>').join('');
 sheet('玩法指引　'+title(n),'<h3>通关目标</h3>'+p(intro[n-1])+hint[n-1].map((v,i)=>p('<b class="gold">0'+(i+1)+'</b>　'+instructions(v,n))).join('')+'<h3>战场魔法</h3>'+p(common[0])+spellList+'<h3>常用操作</h3>'+common.slice(1).concat(extra.map(v=>instructions(v,n))).map(p).join(''),button('close',s?'回到战场':'知道了','primary'));
}
function menuFiles(){
 sheet('战史存档',p('地图种子　'+data.seed+'　　已发现 '+Object.keys(data.found).length+' 件遗物')+
 chapters.map((t,i)=>{const a=data.saves[i+1];return line('enter:'+(i+1),t,a?(a.result?a.result.title:'已作战 '+time(a.elapsed)):'未出发','action',!open(i+1))}).join('')+
 p('新战史会重排遗迹，保留收藏、已解锁的战役和最高分。进行中的进度会被替换，可先导出备份。')+
 '<input type="file" id="load-file" accept=".json" hidden>',button('load','导入')+button('export','导出备份')+button('new','新战史'));
}
/* 存档只接受本游戏生成的结构。所有可进入 HTML 的文本排除标记，避免导入改变页面。 */
function accept(raw){
 if(raw.length>350000)throw Error();
 const d=migrate(JSON.parse(raw));
 if(/[<>&]/.test(JSON.stringify(d)))throw Error();
 if(!d||d.v!==2||!Number.isInteger(d.seed)||!Array.isArray(d.clear)||d.clear.length!==3||!d.saves||!d.found||!d.endings||!Number.isInteger(d.active)||d.active<0||d.active>3)throw Error();
 const unit=u=>Number.isFinite(u.x)&&Number.isFinite(u.y)&&Number.isFinite(u.hp);
 for(const [k,a] of Object.entries(d.saves)){
  if(!['1','2','3'].includes(k)||a.chapter!==+k||!Array.isArray(a.logs)||!Number.isFinite(a.elapsed)||a.elapsed<0||!Array.isArray(a.group)||!Number.isInteger(a.selected))throw Error();
  if(+k===3){if(!Array.isArray(a.columns)||!a.columns.every(unit)||a.owners.length!==12||a.troops.length!==12||a.selected<0||a.selected>11)throw Error();T.view(a,a.selected)}
  else if(a.squads.length!==3||!a.squads.every(unit)||!a.enemies.every(unit)||!a.squads.every(u=>Array.isArray(u.path))||!a.squads[a.selected]||!Array.isArray(a.cargo)||!Array.isArray(a.tech))throw Error();
 }
 for(const [i,arr] of Object.entries(d.found))if(!L.relics[i]||!Array.isArray(arr)||!arr.every(n=>[1,2,3].includes(n)))throw Error();
 return d;
}
let incoming=null;
document.addEventListener('change',async e=>{
 if(e.target.id!=='load-file'||!e.target.files.length)return;
 try{incoming=accept(await e.target.files[0].text());sheet('导入战史',p('将以种子 '+incoming.seed+' 的备份替换本机进度和收藏。旧版只导入解锁、收藏与成绩。'),button('files','返回')+button('restore','确认导入','primary'))}
 catch{sheet('无法读取',p('请选择从本游戏导出的完整 JSON 文件。本机存档未改动。'),button('files','返回'))}
});
function roster(){
 const status=i=>!s||s.chapter!==1?data.clear[0]:i<4?s.cargo[0].done:i<8?s.ferry:s.cargo[i<11?1:2].done;
 sheet('十三人名册','<div class="gallery">'+L.heroes.map((h,i)=>'<div class="hero">'+L.portrait(i)+'<div><h3>'+h.name+'</h3><span class="job">'+h.job+'</span></div><span class="extra">“'+h.quote+'”<br><span class="'+(status(i)?'mint':'gold')+'">'+(status(i)?'已就位':i<4?'矿道':i<8?'渡口':i<11?'松桥村':'南校')+'</span></span></div>').join('')+'</div>','',true)
}
/* 每个遗迹只占一个点。取同一地貌内的候选地轮换，固定种子在三场战役中共用。 */
function sites(seed){
 let x=seed;const draw=a=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return a.splice(x%a.length,1)[0]};
 const rock=[0,1,10,2],river=[7,8,4,11],town=[3,5,6,9];
 return [draw(rock),draw(river),draw(river),draw(rock),draw(rock),draw(town),draw(town),draw(town),draw(river)];
}
const known=i=>!!data.found[i]?.includes(s?.chapter);
const canRead=i=>s&&(s.chapter===3?s.owners[sites(s.seed)[i]]===0:F.held(s,sites(s.seed)[i]));
function shelf(){
 let n=Object.keys(data.found).length;
 const cards=L.relics.map((r,i)=>{
  const ok=canRead(i),a=data.found[i];
  return button('read:'+i,'<strong>'+(a?r.name:ok?'查验遗物':'尚未辨识')+'</strong><small>'+(s?lands[sites(s.seed)[i]]+'　':'')+(ok&&!known(i)?'有新线索':a?'考据 '+a.length+'/3':s?'需控制此地':'未收录')+'</small>','tech '+(ok&&!known(i)?'highlight':''),!ok&&!a)
 }).join('');
 sheet('遗物志　'+n+' / 9',p(s?'分队抵达或控制所在地后可查验。重访同一遗迹，不同年代的工匠会留下不同考据。':'每一场战役都能找到这些遗物。不同年代的人，对同一件东西有不同看法。')+'<div class="gallery">'+cards+'</div>'+(n===9&&data.clear[2]?button('decision','封存的最终决议','era'):''),'',true)
}
function read(i){
 const r=L.relics[i];
 if(!known(i)&&canRead(i)){
   (data.found[i]??=[]).push(s.chapter);data.found[i].sort();save();draw();
 }
 if(!data.found[i])return;
 bells([392,494,587]);
 sheet(r.name,'<div class="gold">'+r.chapter+'　'+lands[sites(data.seed)[i]]+'</div><blockquote>'+r.text+'</blockquote>'+data.found[i].map(k=>'<h3>'+title(k)+'时期</h3>'+p(r.notes[k-1])).join(''),button('shelf','返回遗物志')+button('close','合上','primary'));
}
function research(){
 const third=s.chapter===3;
 const list=tech.map(([name,prev,benefit],i)=>{
  const done=third?i<s.nations[0].crafts:s.tech.includes(i);
  const ready=s.chapter===2&&F.ready(s,i);
  return button('study:'+i,'<strong>'+name+'</strong>　'+(done?'已掌握':s.study===i?'研究中':ready?'可研究':'未掌握')+'<small>'+benefit+'</small><small>'+(prev.length?'前置　'+prev.map(k=>tech[k][0]).join('、'):'初始工艺')+'</small>','tech '+(s.study===i?'highlight':done||ready?'':'locked'),!ready);
 }).join('');
 const spells=Magic.spells.map((q,i)=>'<div class="magicHelp">'+window.MuSpellFX.icon(i)+'<div><b>'+q.key+'　'+q.name+'</b>　'+Magic.describe(s,i)+'</div></div>').join('');
 sheet('战场魔法与分晶术',spells+'<h3>分晶术</h3>'+p(third?'选己方领地，使用“改进军械”继续发展分晶术。前沿技术和终局工程在研究院内。':s.chapter===1?'本时代只掌握碎晶分等和断晶相应。第二战可研究各类工艺。':'每项需 18 秒。改选工艺会保留进度，完成后自动补足四项基础工艺。')+'<div class="gallery">'+list+'</div>','',true)
}
/* 时间、兵力和城防经常变化。保留原来的按钮节点，避免指针按下后刚好刷新而吞掉点击。 */
const markup=new Map();
function paintHTML(id,html){
 if(markup.get(id)===html)return;
 const root=$(id);
 if(!markup.has(id))root.innerHTML=html;
 else{
   const fragment=document.createElement('template');
   fragment.innerHTML=html;
   reconcile(root,fragment.content);
 }
 markup.set(id,html);
}
function reconcile(root,source){
 const children=Array.from(source.childNodes);
 while(root.childNodes.length>children.length)root.lastChild.remove();
 children.forEach((b,i)=>{
   const a=root.childNodes[i];
   if(!a){root.append(b);return}
   if(a.nodeName!==b.nodeName||a.dataset?.do!==b.dataset?.do){a.replaceWith(b);return}
   if(a.nodeType===3){if(a.nodeValue!==b.nodeValue)a.nodeValue=b.nodeValue;return}
   if(a.nodeName==='svg'&&a.isEqualNode(b))return;
   for(const attr of Array.from(a.attributes))if(!b.hasAttribute(attr.name))a.removeAttribute(attr.name);
   for(const {name,value} of b.attributes)if(a.getAttribute(name)!==value)a.setAttribute(name,value);
   reconcile(a,b);
 });
}
/* 地图底绘只在换时代或换种子时进行。覆盖层沿用同一组 1200×840 逻辑坐标。 */
function pos(i,dx=0,dy=0){
 const {x,y}=points[i];return 'left:'+((x+dx)/12)+'%;top:'+((y+dy)/8.4)+'%;'
}
function map(third){
 const stamp=s.chapter+'-'+s.seed;
 if(cacheKey!==stamp){
   const c=$('land').getContext('2d');c.save();window.MuTerrain.draw(c,s.chapter,s.seed,points,F.edges);c.restore();
   cacheKey=stamp;
 }
 const relicSites=sites(s.seed);
 const selected=third?s.selected:s.squads[s.selected].dest??s.squads[s.selected].at;
 const flags={},badges={};
 if(!third){
   const kinds=s.chapter===1?['矿车','北版','南版','课本']:['陶床','对铃','托架'];
   s.cargo.forEach((c,i)=>{if(!c.done)flags[c.to]='收'+kinds[i]});
   if(s.chapter===1){
     if(!s.ferry){flags[7]='接应';flags[8]='接应'}
     if(s.signal)flags[9]='收课本';
   }else works.forEach((w,i)=>{if(s.cargo[i].done)flags[w.to]=F.workshopStatus(s,i)});
   s.cargo.forEach((c,i)=>{if(!c.done&&c.carrier===null)flags[c.at]='取'+kinds[i]});
 }else{
   s.owners.forEach((n,i)=>{
     const seat=[3,2,9].indexOf(i),under=seat>=0&&s.siege[seat]!==null;
     const extra=under?'失守 '+Math.ceil(s.siege[seat])+'s':s.training[i]>0?'征 '+Math.ceil(s.training[i])+'s':s.fort[i]>0?'防 '+Math.ceil(s.fort[i])+'s':seat>=0&&s.nations[seat].alive?'议会':'';
     badges[i]='<span class="force '+['','red','purple'][n]+(under?' threat':'')+'">'+['河谷','北岭','海湾'][n]+' '+Math.ceil(s.troops[i])+(extra?' <span>'+extra+'</span>':'')+'</span>';
   });
 }
 paintHTML('sites',points.map((p,i)=>{
   const r=relicSites.indexOf(i),f=flags[i],badge=f?'<span class="pin '+(f.includes('取')||f.startsWith('可')?'quest':'')+'">'+f+'</span>':'';
   return '<button type="button" class="site '+(i===selected?'focus':'')+'" data-do="site:'+i+'" aria-label="'+lands[i]+'" style="'+pos(i)+'"><span class="plate">'+lands[i]+'</span>'+(badges[i]||badge)+(r>=0&&!known(r)?'<span class="relic" aria-hidden="true"></span>':'')+'</button>';
 }).join(''));
}
function inPlace(i){return F.held(s,works[i].to)}
function nextTarget(){
 const u=s.squads[s.selected],k=F.item(s,s.selected),a=s.chapter===1;
 if(k>=0)return s.cargo[k].to;
 if(a&&!s.ferry&&(u.at===7||u.at===8))return u.at;
 const c=s.cargo.find(c=>!c.done&&c.carrier===null);
 if(c)return c.at;
 if(a){if(!s.ferry)return 7;if(!s.signal)return 3}
 if(!a){const idx=works.findIndex((w,i)=>s.cargo[i].done&&!inPlace(i));if(idx>=0)return works[idx].to}
 return null;
}
/* 标注队伍当前真正得到的增益，刚刚出圈或法阵到时就移除。 */
function buffs(p){
 const ward=s.magic.fields.find(f=>f.i===0&&Magic.inside(f,p));
 const wind=s.magic.fields.find(f=>f.i===2&&Magic.inside(f,p));
 return (ward?'<span class="mint">　减伤 '+ward.power+'%</span>':'')+(wind?'<span class="gold">　加速 '+wind.power+'%</span>':'');
}
function frontPanel(){
 const first=s.chapter===1,u=s.squads[s.selected],a=F.count(s);
 const count=first?a:s.works.filter(w=>w.open).length;
 const total=first?13:3,afloat=F.held(s,7)||F.held(s,8);
 const goal=first?s.signal?'从河西营取课本，送到任一村校。':a===13?'十三人已到齐，发出共同信号。':!s.ferry&&afloat?'接应渡口四人，或同时守住两岸 '+Math.ceil(s.ferryTime-s.ferryProgress)+' 秒。':'护送矿车和刻版，接应渡口四人。':
   count===3?'三地同时驻守　'+Math.floor(s.hold)+' / '+s.holdTime+' 秒':'护送档案，驻守工坊并公开三种工艺。';
 paintHTML('ribbon',row('<h2>'+(first?'英雄就位':'工艺公开')+'　'+count+'/'+total+'</h2>','<b>晶砂 '+s.sand+' 车</b>')+'<div class="track"><i style="width:'+count/total*100+'%"></i></div><span class="goal">'+goal+'</span>');
 let panel='';
 if(first&&a===13&&!s.signal)panel+=button('signal','点燃十三火门','primary mission');
 if(first&&afloat&&!s.ferry&&s.sand>0)panel+=line('boat','接应渡口四人','消耗 1 车晶砂','action good');
 panel+='<h3 class="subhead">战场分队<small>已选 '+s.group.length+' 队　'+(touchMode()?'拖框多选':'Shift 加选')+'</small></h3>';
 panel+=s.squads.map((q,i)=>{
   const k=F.item(s,i),moving=q.path.length>0;
   const sub=q.down?'回营重整 '+Math.ceil(q.down)+' 秒':q.chase!=null?'追击敌军':moving?'行军 → '+(lands[q.dest]||'指定位置'):(lands[q.at]||'野外')+' · 驻守';
   const rate=Math.max(0,q.hp/q.max)*100;
   return button('team:'+i,L.portrait([0,4,8][i])+'<div class="desc">'+row('<b>'+(i+1)+'　'+q.name+'　'+Math.ceil(q.hp)+'</b>','<small>'+(q.boost?'抢行 '+Math.ceil(q.boost)+'s ':'')+(k<0?'':F.label(s,k))+'</small>')+'<div class="extra">'+(q.target!=null?'<span class="hot">交火　</span>':'')+sub+(q.down?'':buffs(q))+'</div><div class="vital"><i class="'+(rate<40?'hurt':'')+'" style="width:'+Math.round(rate)+'%"></i></div></div>','unit '+(s.group.includes(i)?'on ':'')+(q.down?'down':''));
 }).join('');
 const n=nextTarget();
 const free=n!==null&&n!==u.at&&n!==u.dest&&!u.down;
 panel+='<div class="pair">'+button('boost',u.boost?'抢行中 '+Math.ceil(u.boost)+'s':u.name+'抢行 · 1 车','key',u.down||u.boost||!s.sand)+
 (free?button('guide:'+n,'前往'+lands[n]):button('stop','原地驻守','key',!s.group.some(i=>s.squads[i].path.length)))+'</div>';
 if(first){
   panel+='<h3 class="subhead">接应路线<small>点任务直接派队</small></h3>';
   s.cargo.forEach((c,i)=>{
     const msg=c.done?'已送达':c.carrier===null?'去'+lands[c.at]+'取件':s.squads[c.carrier].name+' → '+lands[c.to];
     panel+=line('deliver:'+i,F.label(s,i),msg,'mission',c.done);
   });
   panel+=line('site:7','渡口四人',s.ferry?'已接应':afloat?'可用晶砂或守两岸':'派选中队去西渡口','mission',s.ferry);
 }else{
   panel+='<h3 class="subhead">工坊任务<small>点亮后试制或公开</small></h3>';
   works.forEach((w,i)=>{
     const state=F.workshopStatus(s,i),ready=state.startsWith('可');
     const c=s.cargo[i];
     const status=c.done?!inPlace(i)?(s.works[i].tested&&!s.works[i].open?'需驻守重验':'需驻军'):state:c.carrier===null?'去'+lands[c.at]+'取档':'送往'+lands[c.to];
     const cmd=!c.done?'deliver:'+i:!inPlace(i)?'site:'+w.to:'work:'+i;
     panel+=line(cmd,w.name+' · '+lands[w.to],status,'mission '+(ready?'good':''),false);
   });
   panel+=line('tech','营地研究',s.study===null?'选择军用工艺':tech[s.study][0]+' · '+Math.ceil(s.studyTime-s.studyProgress)+' 秒','action');
 }
 const idx=sites(s.seed).findIndex((n,i)=>!known(i)&&canRead(i));
 if(idx>=0)panel+=line('read:'+idx,'查验遗物',lands[sites(s.seed)[idx]],'action good');
 paintHTML('details',panel);
}
function work(i){
 const a=s.works[i],w=works[i],state=F.workshopStatus(s,i);
 if(state==='可公开'){sheet('公开'+w.name,p(w.benefit)+p('公开不可撤回。请继续留一支分队在'+lands[w.to]+'驻守。'),button('close','稍后')+button('publish:'+i,'公开工艺','primary'));return}
 if(state==='可试制'){sheet('试制'+w.name,p(w.riddle)+w.opts.map((v,j)=>button('answer:'+i+':'+j,v,'choice')).join(''));return}
 sheet(w.name+' · '+state,p(a.open?w.benefit:a.lock?'试制失败，冷却结束后可重试。':a.tested?'需连续驻守 24 秒才能公开工艺。中途离开会重新验收。':'研究完成后即可试制，前置工艺为'+w.need.map(v=>tech[v][0]).join('、')+'。'),button('tech','查看科技')+button('close','返回','primary'));
}
function finalPanel(){
 const a=T.view(s,s.selected),own=s.owners[s.selected]===0;
 paintHTML('ribbon',row('<h2>行星统一</h2>',button('nations','议会 '+a.nations.length+' 国','gold'))+
   '<span class="goal">'+a.objective+'</span><div class="stats">'+a.stats.map(([name,val])=>'<div class="stat">'+name+'<b>'+val+'</b></div>').join('')+'</div>');
 const i=sites(s.seed).indexOf(s.selected),picked=s.columns.filter(c=>s.group.includes(c.id));
 let tabs='';
 if(!s.choose&&s.menu===null){
   if(picked.length)tabs='<h3 class="subhead">野战军　'+picked.length+' 支<small>共 '+picked.reduce((a,c)=>a+Math.ceil(c.hp/100),0)+' 队</small></h3>'+picked.map(c=>buffs(c)).filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join('')+
    line('deploy',deploy?'取消指定目标':'行军 / 攻占',touchMode()?'点此后选目标':'右键改道或点此后选目标','action good');
   else if(own)tabs=line('deploy',deploy?'取消派兵':'派出 '+Math.floor(s.troops[s.selected]/2)+' 队',touchMode()?'点此后选目标':'右键派兵或点此后选目标','action good',s.troops[s.selected]<2);
 }
 paintHTML('details',tabs+'<h3>'+a.title+'</h3><p class="minor">'+a.info+(own?buffs(points[s.selected]):'')+'</p>'+a.actions.map(q=>line('act:'+q.key,q.label,q.hint,'action'+(['merge','project0','project1','ending0','ending1'].includes(q.key)&&!q.disabled?' good':''),q.disabled)).join('')+
  (i>=0&&!known(i)&&canRead(i)?line('read:'+i,'查验遗物','整理本地发现','action good'):'')+button('nations','查看各国局势','key'));
}
/* 施法时，地面落点和部队命令分开处理，点到己方也不会意外改道。 */
const Magic=window.MuMagic,Avatar=window.MuAvatar;
let aiming=null,hover=null,litSite=null,litCommand=null;
function makeBar(){
 $('spells').innerHTML=Magic.spells.map((q,i)=>button('spell:'+i,
   window.MuSpellFX.icon(i)+'<span class="spellData"><strong>'+q.name+'</strong><small>'+['减伤','攻击','加速'][i]+' · '+q.cost+'</small></span><kbd>'+q.key+'</kbd><span class="cool"></span>','spell rune'+i)).join('');
 for(const [i,node] of [...$('spells').children].entries()){
   node.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&s){hover=i;assist()}});
   node.addEventListener('pointerleave',()=>{hover=null;if(s)assist()});
 }
}
function updateMagic(){
 const m=s.magic;
 Avatar.setAlert(s.chapter===3?s.siege[0]!==null||s.defenders?.some((id,k)=>id&&s.owners[k]===0):s.squads.some(u=>!u.down&&u.hp<u.max*.4&&u.target!=null));
 $('mana').textContent=Math.floor(m.mana+1e-7)+' / 100';
 $('flow').style.width=m.mana+'%';
 for(const [i,node] of [...$('spells').children].entries()){
   const q=Magic.spells[i],cool=m.cd[i],short=m.mana+1e-8<q.cost;
   node.classList.toggle('armed',aiming===i);
   node.classList.toggle('empty',short||cool>0);
   node.setAttribute('aria-pressed',String(aiming===i));
   const feedback=cool>0?Math.ceil(cool)+' 秒':short?'缺 '+Math.ceil(q.cost-m.mana):'';
   const cd=node.querySelector('.cool');if(cd.textContent!==feedback)cd.textContent=feedback;
   const desc=Magic.describe(s,i);
   node.title=q.key+'　'+desc+'。消耗 '+q.cost+' 魔力，冷却 '+q.cd+' 秒。';
 }
}
function unmark(){
 if(litSite)litSite.classList.remove('pointed');
 if(litCommand)litCommand.classList.remove('tipTarget');
 litSite=litCommand=null;
}
function assist(){
 if(!s||s.result)return;
 const i=aiming??hover,q=Magic.spells[i];
 const current=s.choose?{title:'选择结局',text:'两项工程均已完成。点击右侧一个结局完成本次战役。'}:q?{
   title:q.key+' · '+q.name+'　'+(aiming!==null?(touchMode()?'点地图施放，再点图标取消':'左键施放，右键取消'):'消耗 '+q.cost+'　冷却 '+q.cd+' 秒'),
   text:Magic.describe(s,i)+'。'
 }:window.MuHints.next(s);
 current.text=instructions(current.text,s.chapter);
 if(deploy){current.title='指定目标';current.text='点地图上的目标地名，进攻敌城或增援己方。点空地可在野外集结。';current.cmd=null;current.site=null}
 if($('hintTitle').textContent!==current.title)$('hintTitle').textContent=current.title;
 if($('adviceText').textContent!==current.text)$('adviceText').textContent=current.text;
 const target=current.site==null?null:$('sites').children[current.site];
 const command=current.cmd&&$('game').querySelector('[data-do="'+current.cmd+'"]');
 if(litSite!==target||litCommand!==command)unmark();
 litSite=target;litCommand=command;
 if(litSite)litSite.classList.add('pointed');
 if(litCommand)litCommand.classList.add('tipTarget');
}
function aim(i){
 if(!s||s.result||s.choose)return;
 const q=Magic.spells[i];
 if(q&&s.magic.cd[i]>0){toast(q.name+'还需冷却 '+Math.ceil(s.magic.cd[i])+' 秒');return}
 if(q&&s.magic.mana+1e-8<q.cost){toast('还缺 '+Math.ceil(q.cost-s.magic.mana)+' 魔力，每秒恢复 3 点');return}
 field.cancel();hover=null;deploy=false;
 aiming=i===aiming?null:i;
 $('map').classList.toggle('targeting',aiming!==null);
 draw();field.paint();
}
function cast(p){
 const i=aiming;
 if(i===null)return;
 if(p&&Magic.cast(s,i,p)){
   s.castCount[i]++;Avatar.react(i);
   bells([[494,659,988],[156,77,293],[392,523,659]][i],.048);
   toast(s.logs.at(-1).replace(/^\d+:\d+\s*/,''));
   save();
 }
 aim(null);
}
/* 在同一张画布上复用向导，关闭部署说明后回到底部；无需后台运行第二套模型。 */
function dock(){
 const host=$(s?'pilot':'showcase');
 if($('miguang')?.parentElement!==host)Avatar.mount(host,s?'small':'home');
}
function briefing(n){
 const tasks=hint[n-1].map((v,i)=>'<li><b>0'+(i+1)+'</b><span>'+instructions(v,n)+'</span></li>').join('');
 sheet('第'+num(n)+'战　'+title(n),'<div class="brief"><div class="guideModel"><div class="model" id="trainer"></div><strong>弥光</strong><small>前文明战术终端　·　AI 向导</small></div><div><h3>通关目标</h3>'+p(intro[n-1])+'<ol>'+tasks+'</ol></div></div>'+
   '<div class="quickMagic">'+Magic.spells.map((q,i)=>'<span>'+window.MuSpellFX.icon(i)+'<b>'+q.key+' '+q.name+'</b>'+['保护己军','打击敌军','加速行动'][i]+'</span>').join('')+'</div>'+
   '<div class="castHow">'+(touchMode()?'点法术图标，再点地图施法。再次点同一图标可取消。':'按技能键，再左键点地图施法。右键取消，空格暂停。')+'</div>',
   button('rules','详细操作')+button('close','进入战场','primary'),true);
 Avatar.mount($('trainer'),'brief');
}

function clock(){
 const third=s.chapter===3,remaining=third?0:Math.ceil(s.limit-s.elapsed-1e-7);
 const status=paused?'暂停':speed+'× 实时';
 paintHTML('location','<i class="'+(paused?'stopped':'')+'"></i>'+status+'　'+(third?'用时 '+time(s.elapsed):'<span class="'+(remaining<=45?'hot':'')+'">剩余 '+time(remaining)+'</span>'));
 $('speed').textContent=speed+'×';
 $('pause').textContent=paused?'▶ 继续':'Ⅱ 暂停';
 $('pause').className='primary'+(paused?' live':'');
 $('freeze').hidden=!paused;
 $('freeze').textContent=touchMode()?'已暂停　点继续恢复':'已暂停　按空格继续';
 $('maphelp').textContent=aiming!==null?Magic.spells[aiming].name+'　左键施放　右键或 Esc 取消':deploy?'点击目的地派兵　再次点指令可取消':third?'左键选城或框选部队　右键派兵 / 追击　空格暂停':'左键框选　右键行军 / 追击　1–3 选队　空格暂停';
}
function draw(scroll=false){
 const third=s.chapter===3;
 if(third)s.group=s.group.filter(id=>s.columns.some(c=>c.owner===0&&c.id===id));
 paintHTML('ch-name','<small>第'+num(s.chapter)+'战</small>'+title(s.chapter));
 const unread=sites(s.seed).filter((v,i)=>!known(i)&&canRead(i)).length;
 paintHTML('links',button('chapters','战役','')+button('roster','名册','')+button('tech','科技','')+button('shelf','遗物<em>'+(unread?'◆ '+unread:Object.keys(data.found).length+'/9')+'</em>','')+button('log','战报','')+button('rules','玩法','')+button('pause','菜单',''));
 $('details').className=third?'politics':'';
 map(third);if(third)finalPanel();else frontPanel();clock();updateMagic();assist();
 if(scroll)$('details').scrollTop=0;
}
function finish(){
 const r=s.result,won=r.won;
 bells(won?[330,392,494,587,784]:[330,293,220]);
 if(won){data.clear[s.chapter-1]=true;if(r.score){data.endings[r.title]=Math.max(data.endings[r.title]||0,r.score);data.best=Math.max(data.best,r.score)}}
 save();
 const scores=r.score?'<div class="score">'+r.score.toLocaleString('zh-CN')+'　'+r.rank+'</div>'+r.lines.map(x=>'<div class="extra">'+x+'</div>').join(''):'';
 const hidden=Object.keys(data.found).length===9&&won&&s.chapter===3?button('epilogue','阅读最终决议','choice'):'';
 sheet(r.title,p(r.reason)+scores+p('作战 '+time(s.elapsed)+'　已收藏 '+Object.keys(data.found).length+' 件遗物')+hidden,
 button('home','主菜单')+button('retry','重试本战')+(won&&s.chapter<3?button('enter:'+(s.chapter+1),'下一战','primary'):button('chapters','选择战役','primary')),false,true);
}

/* 每秒 30 个固定物理步，显示帧单独绘制。在后台、菜单和暂停时丢弃时间差，避免恢复瞬间被进攻。 */
const STEP=1/30;
function frame(now){
 if(!modal.open||$('trainer'))Avatar.update(now);
 const dt=stamp?Math.min(.2,Math.max(0,(now-stamp)/1000)):0;
 stamp=now;
 if(s&&!s.result&&!document.hidden&&!modal.open){
   if(!paused&&!s.choose){
     carry+=dt*speed;
     const last=s.logs.at(-1);
     while(carry>=STEP&&!s.result&&!s.choose){
       if(s.chapter===3)T.tick(s,STEP);else F.tick(s,STEP);
       carry-=STEP;
     }
     if(s.logs.at(-1)!==last){
       refresh=0;
       if(/失守|告急|毁灭倒计时|出兵，目标/.test(s.logs.at(-1)))bells([220,164],.038);
       else if(/送达|就位|研究完成|验收完成|训练完成|合并完毕/.test(s.logs.at(-1)))bells([494,622],.025);
       if(/送达|败退|失守|就位|重整|夺取|合并|告急|毁灭|全部公开/.test(s.logs.at(-1)))toast(s.logs.at(-1));
     }
     if(s.result){draw();field.paint();finish()}
     else if(s.choose){draw(true);save()}
     else{
       if(now>=refresh){draw();refresh=now+140}
       if(now>=lastSave+1500){save();lastSave=now}
     }
   }
   if(!s.result)field.paint();
 }
 requestAnimationFrame(frame);
}
window.addEventListener('pagehide',()=>{if(s)save()});
document.addEventListener('visibilitychange',()=>{stamp=0;if(s&&document.hidden)save()});

/* 选中据点与选中在途部队分别处理，防止改道时又从出发地扣掉一支军队。 */
function select(ids,add=false){
 if(!s||s.result||s.choose)return;
 if(!ids.length){toast(s.chapter===3?'暂无野战军，选城后右键派兵。':'各队正在重整。');return}
 s.group=add?[...new Set([...s.group,...ids])]:ids;
 if(s.chapter!==3)s.selected=ids[0];else s.menu=null;
 deploy=false;draw();field.paint();bells([415],.016);
}
function order(target){
 if(!s||s.result||s.choose)return;
 const third=s.chapter===3,enemy=target?.enemy,fromCity=third&&!s.group.length;
 const prev=third?s.nextId:null;
 const ok=third?T.order(s,s.group,target):F.order(s,s.group,target);
 deploy=false;
 if(!ok){
   if(target!==null)toast(third?'先选己方城镇或野战军，城内需留 1 队。':'分队正在重整，请改派其他队伍。');
   draw();return;
 }
 if(fromCity&&s.columns.some(c=>c.id===prev))s.group=[prev];
 const destination=enemy==null?target:third?s.columns.find(c=>c.id===enemy):s.enemies[enemy];
 field.mark(destination,enemy!=null||(third&&Number.isInteger(target)&&s.owners[target]!==0));
 draw();field.paint();save();bells([330,494],.022);
}
function site(k){
 if(s.chapter===3){
   if(deploy){order(k);return}
   s.selected=k;s.group=[];s.menu=null;deploy=false;
   draw(true);save();field.paint();bells([415],.018);
 }else order(k);
}
function readSite(k){
 const r=sites(s.seed).indexOf(k);
 if(r>=0&&canRead(r)){read(r);return true}
 return false;
}
const field=window.MuField.attach({state:()=>s,select,order,site,readSite,armed:()=>deploy,spell:()=>aiming,cast});
function dispatch(cmd){
 const [a,b,c]=cmd.split(':'),i=Number(b);
 if(aiming!==null&&!['spell','hold','speed'].includes(a))aim(null);
 switch(a){
 case 'spell':aim(i);return;
 case 'close':close();return;
 case 'home':home();return;
 case 'play':start(nextChapter());return;
 case 'enter':start(i);return;
 case 'retry':start(s.chapter,true);return;
 case 'restart':sheet('重试本战',p('本战将从头开始，保留地形、收藏与通关记录。'),button('close','取消')+button('retry','重新出发','primary'));return;
 case 'files':menuFiles();return;
 case 'new':sheet('另开一部战史',p('进行中的战局将被替换。已解锁战役、最高分和收藏保留。'),button('files','返回')+button('renew','更换地图','primary'));return;
 case 'renew':s=null;data={...fresh(),found:data.found,clear:data.clear,endings:data.endings,best:data.best};save();home();return;
 case 'restore':if(incoming){data=incoming;s=null;incoming=null;save();home()}return;
 case 'export':{const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const node=document.createElement('a');node.href=url;node.download='穆大陆战史-'+data.seed+'.json';node.click();setTimeout(()=>URL.revokeObjectURL(url),1200);return}
 case 'load':$('load-file').click();return;
 case 'rules':rules();return;
 case 'chapters':if(s?.result)home();choose();return;
 case 'shelf':shelf();return;
 case 'roster':roster();return;
 case 'tech':research();return;
 case 'read':read(i);return;
 case 'decision':case 'epilogue':sheet('玉碎计划最终决议','<blockquote>'+L.ending+'\n\n我们留给后来者的最后一项发明，是一个没有魔法之神的世界。'+'</blockquote>',button(s?.result?'home':'shelf','返回','primary'),false,!!s?.result);return;
 case 'sound':data.quiet=!data.quiet;save();bells([587]);dispatch('pause');return;
 case 'pause':save();sheet('战局暂停',p(title(s.chapter)+'　作战 '+time(s.elapsed)+'　'+(persistent?'进度已保存':'无法持久存储，请手动导出'))+button('sound',data.quiet?'开启音效':'关闭音效','choice')+button('export','导出本局备份','choice')+button('restart','重试本战','choice'),button('home','主菜单')+button('close','继续游戏','primary'));return;
 case 'log':sheet('战报',s.logs.slice().reverse().map(p).join(''));return;
 case 'nations':sheet('议会记录',T.view(s,s.selected).nations.map(p).join('')+p('同盟只能停战，合并才会减少政体。所有独立政体到达前沿上限后，行星毁灭倒计时启动。'),button('close','返回','primary'));return;
  case 'hold':paused=!paused;stamp=0;draw();save();return;
  case 'speed':speed=speed%3+1;clock();return;
  case 'team':select([i]);return;
  case 'all':select(s.chapter===3?s.columns.filter(c=>c.owner===0).map(c=>c.id):s.squads.flatMap((u,k)=>u.down?[]:[k]));return;
  case 'stop':order(null);return;
  case 'site':site(i);return;
  case 'guide':select([s.selected]);order(i);return;
  case 'deploy':deploy=!deploy;draw();if(deploy)toast('点地面行军，点据点增援或进攻。');return;
 }
 if(!s||s.result)return;
 if(s.chapter===3){
   if(a==='act'){
     deploy=false;
     if(!T.act(s,s.selected,b))return;
     if(s.result){finish();return}
     if(!['lab','back'].includes(b))toast(s.logs.at(-1));
   }
   draw(true);save();return;
 }
 let changed=true;
 switch(a){
   case 'deliver':{
     const cargo=s.cargo[i];if(!cargo||cargo.done)return;
     if(cargo.carrier!==null)s.selected=cargo.carrier;
     else if(F.item(s,s.selected)!==-1||s.squads[s.selected].down){
       const free=s.squads.findIndex((q,j)=>F.item(s,j)===-1&&!q.down);
       if(free===-1){toast('所有队伍都在护送，先完成一项交付。');return}
       s.selected=free;
     }
     select([s.selected]);order(cargo.carrier===null?cargo.at:cargo.to);return;
   }
   case 'study':close();changed=F.action(s,'study',i);break;
   case 'work':work(i);return;
   case 'answer':close();changed=F.action(s,'try',[i,Number(c)]);break;
   case 'publish':close();changed=F.action(s,'publish',i);break;
   case 'boost':case 'signal':case 'boat':changed=F.action(s,a);break;
   default:return;
 }
 if(changed&&['boat','answer','study','publish','boost'].includes(a))toast(s.logs.at(-1));
 if(changed&&a==='signal'){
    bells([262,330,392,494,523,784]);
    sheet('火门已点亮',flames()+p('最后一步　派空队到河西营领取课本，送至松桥村或南校。点「第一册课本」可以直接派队。'),button('close','护送课本','primary'),true);
 }
 if(!changed)toast('当前指令不可用，请改派另一支队伍。');
 draw();save();
}

document.addEventListener('click',e=>{
 const bt=e.target.closest('button[data-do]');
 if(!bt||bt.disabled)return;
 // 地图的鼠标与触摸已在 pointerup 处理；保留键盘操作地名按钮的能力。
 if(e.detail!==0&&bt.closest('#map'))return;
 const cmd=bt.dataset.do;
 if(e.shiftKey&&cmd.startsWith('team:')){select([Number(cmd.slice(5))],true);return}
 if(cmd!=='sound'&&!cmd.startsWith('team:'))bells([cmd==='play'?392:494],.022);
 dispatch(cmd);
 if(e.detail>0)bt.blur();
});
modal.addEventListener('cancel',ev=>{if(modal.dataset.locked==='true')ev.preventDefault()});
document.addEventListener('keydown',e=>{
 if(!s||modal.open||s.result||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.key==='Escape'){
   e.preventDefault();
   if(aiming!==null)aim(null);
   else if(deploy){deploy=false;draw()}else dispatch('pause');
   return;
 }
 const i=['KeyQ','KeyW','KeyE'].indexOf(e.code);
 if(i!==-1){e.preventDefault();aim(i);return}
 if(aiming!==null&&['Digit1','Digit2','Digit3','KeyA','KeyS'].includes(e.code))aim(null);
 if(/^[123]$/.test(e.key)&&s.chapter<3)select([Number(e.key)-1],e.shiftKey);
 const cmd={Space:'hold',KeyA:'all',KeyS:'stop',KeyV:'speed'}[e.code];
 if(cmd){e.preventDefault();dispatch(cmd)}
});
document.querySelectorAll('.crest').forEach(el=>{
 el.innerHTML='<svg viewBox="0 0 40 44" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M20 2 36 11 34 29 20 42 6 29 4 11Z M20 8 26 19 20 35 14 19Z M14 19H26 M20 8V35 M9 15 14 24 M31 15 26 24"/></svg>';
});
window.paintMuCover($('scene'));
for(let i=0;i<46;i++){
 const dot=document.createElement('b');dot.style.cssText='left:'+Math.random()*97+'%;top:'+(42+Math.random()*58)+'%;animation-delay:-'+Math.random()*12+'s;animation-duration:'+(4+Math.random()*9)+'s';$('sparks').append(dot)
}
makeBar();home();
requestAnimationFrame(frame);
})();
