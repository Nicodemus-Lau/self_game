/* 议会各分栏只读取当前席位的状态。研究、考古、议案共用主机判定。 */
(()=>{
'use strict';
const N=MuNation,H=MuHeritage,{b,h,clock,icon,num,tag}=MuChamber;
const pages=(list,v)=>'<div class="opts subpages">'+list.map((title,i)=>b('page:'+i,title,'rBtn'+(v.part===i?' chosen':''))).join('')+'</div>';
const two=i=>String(i+1).padStart(2,'0');
const fixed=x=>Number((x||0).toFixed(1));
function criteria(g){
 const n=g.n,r=n.review,early=n.stage===0;
 if(n.stage===2)return h('国家时代','统一评分')+'<p>只剩一个政体，完成群星制宪，再掌握高轨航行或晶核威慑。结局按军力、主线科技、生产力、民心和统一用时评分。</p>'+b('ledger','回看历次考评','frameBtn');
 return h('本期考评','每项 2000 分')+'<p>全期储粮保持在 '+(early?25:55)+' 以上，新增 '+(early?4:9)+' 处聚落，投入 '+(early?48:78)+' 点研究，生产力净增 '+(early?8:12)+'。公共议事由平均民心和亲决比例各占一半，民心目标 '+(early?65:70)+'。</p>'+
 h('目前实绩',clock(r.seconds))+'<p>粮足时长 '+Math.round(100*r.fed/Math.max(1,r.seconds))+'%　聚落 +'+(n.land-r.land)+'<br>研究 '+fixed(r.invest)+' 点　生产力净增 '+fixed(n.industry-r.industry)+'<br>平均民心 '+fixed(r.support/Math.max(1,r.seconds))+'　亲决 '+r.manual+' / '+r.votes+' 案</p>'+
 h('下个时代的研究速度')+'<p>勉强及格 +2%　·　7000 及格 +5%<br>8500 优良 +8%　·　10000 满分 +12%</p>';
}
function locality(g,v){
 const c=g.world.cells[v.selected],id=g.s.owners[c.id],owner=g.s.nations[id];
 let html=h(c.name,tag(id))+'<p>'+c.biome+'　'+MuAtlas.coords(c)+'<br>物产 '+c.wealth+' 级　晶脉 '+c.crystal+' 级　驻军 '+num(g.s.garrison[c.id])+'</p>';
 if(owner){
  // 种子与详细地图保持一致，避免报告写有织坊，实地却是另一套抽签。
  const seed=(Math.imul(c.id+1,31337)^g.world.seed)>>>0;
  const m=MuDistrictMotion.progress(owner,seed,g.time,c.id===owner.capital);
  const items=[m.farm>0?'农田开垦':null,m.city>0?'街坊营造':null,m.stone?'石作':null,m.loom?'纺织坊':null,m.cart?'轮车':null,m.ship&&(c.coast||c.river)?'舟楫':null].filter(Boolean);
  html+=h('乡土见闻',N.stages[owner.stage])+'<p>'+(items.join(' · ')||'尚以营地生活为主。')+'</p><p>'+(owner.skills.includes(6)?'布衣正随各家换装普及。织坊的开设受工艺和当地条件影响。':'尚未掌握纺织。')+'</p>';
 }else html+='<p>尚无政体在这里定居。</p>';
 const i=g.s.sites.indexOf(c.id);
 if(g.s.scars?.[c.id])html+=b('loss:'+c.id,'战损记录　·　'+status(g.s,g.s.scars[c.id])+'　›','resume');
 return html+b('level:2','观察此地','frameBtn')+(i>=0?b('relic:'+i,'考察遗址 '+two(i),'frameBtn'):'');
}
/* 布局只保存列、行。真实依赖由模拟规则绘线，同一条路线同时用于高亮和估算。 */
const coords={
 craft:[[0,0],[0,2],[1,0],[2,0],[2,2],[3,0],[1,3],[3,3],[3,1.5]],
 tech:[[0,1.5],[1,1.5],[1,0],[2,1],[2,0],[1,3],[2,2],[3,1],[3,2],[4,1.5],[5,2.5],[5,.5],[2,3]]
};
function diagram(n,kind,selected,route){
 const points=coords[kind],items=N[kind],craft=kind==='craft';
 const done=craft?n.skills:n.tech,active=craft?n.craft:n.research,bank=craft?n.work:n.archive;
 const x=i=>10+points[i][0]*144,y=i=>10+points[i][1]*77;
 const width=(craft?4:6)*144;
 const wires=items.map((t,i)=>t.need.map(j=>{
  const a=x(j)+115,b=x(i),c=y(j)+30,d=y(i)+30,mid=(a+b)/2;
  const path=b-a>40?'M'+a+' '+c+' H'+(a+11)+' V'+(c-36)+' H'+(b-12)+' V'+d+' H'+b:
   'M'+a+' '+c+' C'+mid+' '+c+' '+mid+' '+d+' '+b+' '+d;
  return '<path class="'+(route.includes(i)?'target':done.includes(j)?'learned':'')+'" d="'+path+'"/>';
 }).join('')).join('');
 return '<div class="tech-scroll" tabindex="0" aria-label="研究依赖图，可左右滚动"><div class="tech-map" style="width:'+width+'px"><svg aria-hidden="true" width="'+width+'" height="314">'+wires+'</svg>'+
 items.map((t,i)=>{
  const learned=done.includes(i),current=active===i,off=N.facility(n,kind,i)||t.need.some(j=>!done.includes(j));
  const cls=learned?'known':current?'now':off?'locked':'ready';
  const mark=learned?'✓ 已掌握':current?'研究中':off?'未解锁':'可研究';
  const pct=Math.min(100,100*(bank[i]||0)/t.cost);
  return '<button data-g="node:'+kind+':'+i+'" aria-pressed="'+(selected===i)+'" class="topic '+cls+(route.includes(i)?' route':'')+'" style="left:'+x(i)+'px;top:'+y(i)+'px"><b>'+t.name+'</b><small>'+mark+(learned?'':' · '+t.cost+' 点')+'</small><i style="width:'+pct+'%"></i></button>';
 }).join('')+'</div></div>';
}
function tree(g,v){
 const n=g.n,craft=v.part===0,kind=craft?'craft':'tech',plan=craft?'planCraft':'planTech',items=N[kind];
 const done=craft?n.skills:n.tech,bank=craft?n.work:n.archive,active=craft?n.craft:n.research;
 const goal=craft?n.craftGoal:n.techGoal,live=n.craft>=0?N.craft[n.craft]:N.tech[n.research];
 const rate=n.stage===2?n.science:n.knowledge,boost=n.reports.find(r=>r.stage===n.stage)?.rate||0;
 const i=items[v.topic]?v.topic:goal>=0?goal:active>=0?active:0,t=items[i],path=N.path(n,kind,i);
 const left=path.reduce((total,k)=>total+Math.max(0,items[k].cost-(bank[k]||0)),0);
 const why=type=>N.reason(g.s,g.world,g.me,{type,value:i});
 const direct=why(kind),block=why(plan),button=direct?plan:kind;
 const remaining=rate>0&&left?'约 '+Math.ceil(left/rate)+' 秒':'';
 const title=done.includes(i)?'已掌握':goal===i?'目标已指定':block||(!direct?'开始研究':active===i?'锁定当前课题':'规划到此课题');
 const nav=pages(['聚落技艺','国家科研'],v);
 const pending=n.craftGoal>=0?'planCraft':n.techGoal>=0?'planTech':'';
 const status=live?live.name+'　'+fixed(n.craft>=0?n.study:n.progress)+' / '+live.cost+' 点':'暂无在研课题';
 const info='<div class="research-head">'+nav+'<div><b>'+icon('research')+status+'</b><span>每秒 '+rate.toFixed(2)+' 点'+(boost?'　时代 +'+boost+'%':'')+(n.heritage.insight?'　拓印 +'+n.heritage.insight+'%':'')+'</span></div>'+b('collapse','返回地图','rBtn back-map')+'</div>';
 const detail='<section class="project">'+h(t.name,fixed(bank[i])+' / '+t.cost+' 点')+'<p>'+t.desc+'</p><p>'+t.facility+'　·　'+(N.facility(n,kind,i)||'已开放')+'</p>'+
  (t.need.length?'<p>先修　'+t.need.map(k=>(done.includes(k)?'✓ ':'')+items[k].name).join('、')+'</p>':'')+
  (path.length&&!block||goal===i?h('研究顺序',remaining)+'<p>'+path.map(k=>items[k].name).join(' › ')+'</p>':'')+
  (t.blueprint?'<p>'+(n.heritage.blueprint?'✓':'需')+' 织机图纸　'+(n.skills.includes(6)?'✓':'需')+' 纺织</p>':'')+
  b('act:'+button+':'+i,title,'prime',!!block||g.locked,block)+
  (t.blueprint&&!n.heritage.blueprint?b('tab:5','发掘遗址 · 复原底纹','frameBtn'):'')+
  (pending?b('act:'+pending+':-1','取消目标，恢复自动研究','resume',g.locked):'')+'</section>';
 return info+'<div class="research-grid"><div class="research-field">'+h(craft?'技艺传承':'研究院',done.length+' / '+items.length)+diagram(n,kind,i,path)+
 '<p>点选课题查看用途。全国同研一项，改题保留投入。指定远期目标会依次补齐先修。</p></div>'+detail+'</div>';
}
function report(g,r,live=false){
 const rows=r.dimensions.map(d=>'<div class="grade"><div><b>'+d.name+'</b><small>'+d.detail+'</small></div><strong>'+d.score+' <small>/ '+d.max+'</small></strong></div>').join('');
 return '<div class="era-result"><div class="era-score"><span>'+N.stages[r.stage-1]+' · '+clock(r.at)+'</span><strong>'+r.score+' <small>/ 10000</small></strong><b>'+r.rank+'</b></div>'+
 MuAnnals.era(g,r)+rows+'<div class="era-bonus">'+icon('research')+r.bonus+'</div>'+
 (live?'<p>'+(g.net?'联机时间继续流逝。':'单人时间已暂停，确认后恢复。')+'该加成持续至下次时代交替。</p>'+b('ackEra','进入'+N.stages[r.stage]+'时代','prime'):'')+'</div>';
}
function history(g,v){
 const nav=pages(['编年','三大战役','时代评定'],v);
 if(v.part===0)return nav+MuAnnals.timeline(g);
 if(v.part===1)return nav+MuAnnals.stories(g);
 const rs=g.n.reports;
 return nav+(rs.length?[...rs].reverse().map(r=>h(N.stages[r.stage]+'时代')+report(g,r)).join(''):'<p>进入下一时代时封存本期考评，可在总览查看条件。</p>');
}
/* 军务和考古共用地块编号，既能在战时跟进救援，也能在原址读到停战后的记录。 */
const parts={wall:'城防',granary:'粮仓',forge:'工坊',homes:'民居',hall:'议事厅'};
const labels=['完好','轻损','重损','局部坍塌','废墟'];
const status=(s,r)=>s.fronts.some(f=>f.to===r.id)?'交战中':s.time-r.last<8?'清理战场':MuScars.severity(r)?'修复中':'已重建';
function battles(g,ruins){
 const {s,n,world}=g;
 const rows=Object.values(s.scars||{}).filter(r=>ruins?s.time-r.last>=30:r.defense===n.id||r.attack===n.id||s.owners[r.id]===n.id);
 rows.sort((a,b)=>b.last-a.last||a.id-b.id);
 const care=MuScars.odds(n,s.time);
 const intro=ruins?'沿城外战壕和修补过的墙体踏勘，查看本局的交战记录。':'新伤员获救率 '+care+'%。公众学舍与民生保障能提高获救率，辉光导流可解锁救护术。每组伤员在 30 秒后结算。';
 return h(ruins?'旧战场':'本国相关战场',rows.length+' 地')+'<p>'+intro+'</p>'+
 (rows.map(r=>b('loss:'+r.id,'<div><b>'+world.cells[r.id].name+'</b><small>'+status(s,r)+'　›</small></div><p>'+clock(r.last)+'　'+(ruins?r.clashes+' 次交锋　阵亡 '+r.dead:'待救 '+(r.wounded-r.dead-r.rescued)+'　获救 '+r.rescued+'　阵亡 '+r.dead)+'</p>','option')).join('')||
 '<p>'+(ruins?'停火 30 秒后，战场将收录于此。':'本国尚无交战记录。')+'</p>');
}
function loss(g,id){
 const r=g.s.scars[id],d=r.damage;
 const info=Object.keys(parts).filter(k=>r.peak[k]||k!=='wall').map(k=>
  '<div><b>'+parts[k]+'</b><span>'+labels[MuScars.grade(d[k])]+'</span><small>最重 · '+labels[MuScars.grade(r.peak[k])]+'</small></div>').join('');
 const gap=Math.round(MuScars.breach(r)*100);
 const effects=[gap?'守备 −'+gap+'%':'',d.granary?'当地入库 −'+Math.round(.8*d.granary)+'%':'',d.forge?'当地生产增量 −'+Math.round(.85*d.forge)+'%':''].filter(Boolean);
 let trace='';
 if(g.s.time-r.last>=30){
  const marks=[r.peak.wall>=50?'城墙断口嵌有新砌的浅色石料。':'',r.peak.forge>=50?'工坊地基压着烧断的屋梁。':'',r.peak.granary>=25?'仓址一带留有焦黑的谷壳。':''].join('');
  trace=h('战地踏勘',clock(r.first)+' 起')+'<p>'+marks+(r.memorial?'城外的纪念碑旁立着一排墓石。':'旧防线已经废弃。')+'</p>';
 }
 return h(tag(r.attack)+' → '+tag(r.defense),status(g.s,r))+
 '<p>最近交战 '+clock(r.start)+' 至 '+clock(r.last)+'　·　历经 '+r.clashes+' 次交锋</p>'+
 '<div class="lossTable">'+info+'</div><p>'+(effects.join('　')||'当前无粮食、工坊及守备减益。')+'</p>'+
 h('双方累计伤亡',r.wounded+' 人')+'<p>待救 '+(r.wounded-r.rescued-r.dead)+'　获救 '+r.rescued+'　阵亡 '+r.dead+'</p>'+trace+
 b('battle:'+id,'前往详细地图　›','prime');
}
function survey(g,v){
 const n=g.n,a=n.heritage,e=a.expedition,found=a.finds.filter(Boolean).length;
 const nav=pages(['考察','馆藏','互证','战迹'],v);
 if(v.part===3)return nav+battles(g,true);
 if(v.part===2)return nav+MuAnnals.evidence(g);
 const sites=g.s.sites.map((id,i)=>{
  const c=g.world.cells[id],f=a.finds[i],q=H.quote(g.s,n,i);
  if(v.part===1&&!f)return '';
  const label=f?(f.title||'待鉴定'):e?.site===i?'归期 '+Math.max(0,e.until-g.s.time)+' 秒':q.label+' · '+q.duration+' 秒';
  return b('relic:'+i,'<div><b>'+two(i)+'　'+(f?MuLore.relics[i].name:c.name)+'</b><small>'+label+'</small></div><p>'+c.biome+'　'+MuAtlas.coords(c)+'</p>','option'+(f?.choice===-1||e?.site===i?' chosen':''));
 }).join('');
 return nav+h(v.part?'出土遗物':'遗址勘察',found+' / '+H.count)+(v.part?'<p>拓印加速 +'+a.insight+'%　·　织机图纸'+(a.blueprint?'已复原':'未取得')+'</p>':'<p>派出一支考察队。无主地和他国领土需要更多补给。出土后可选择拓印、复原或公展。</p>')+(sites||'<p>尚未发掘遗址。</p>');
}
function relic(g,i){
 const item=MuLore.relics[i],n=g.n,a=n.heritage,f=a.finds[i],c=g.world.cells[g.s.sites[i]];
 const location=h(c.name,MuAtlas.coords(c));
 const locate=b('site:'+i,'定位到出土地','frameBtn');
 if(!f){
  const q=H.quote(g.s,n,i),why=N.reason(g.s,g.world,g.me,{type:'dig',value:i});
  const label=a.expedition?.site===i?'考察中，剩 '+(a.expedition.until-g.s.time)+' 秒':why||'派队发掘';
  return location+'<p>'+c.biome+'　·　'+item.place+'</p><p>预计用时 '+q.duration+' 秒，出发时扣除 '+q.label+'。考察队归来后再决定遗物用途。</p>'+b('excavate:'+i,label,'prime',!!why||g.locked)+locate;
 }
 const notes=item.notes.slice(0,1+Number(n.skills.includes(5))+Number(n.tech.includes(5)));
 return location+'<blockquote>“'+item.text+'”</blockquote>'+h(item.chapter+' · 考据',notes.length+' / 3')+
 notes.map(t=>'<p>'+t+'</p>').join('')+(notes.length<3?'<p>研习刻符记事、公众学舍可补全考据。</p>':'')+
 (f.choice<0?h('选择处置','只能决定一次')+H.options(n).map(([title,detail],k)=>b('decipher:'+(i*3+k),'<div><b>'+title+'</b><small>选定 ›</small></div><p>'+detail+'</p>','option',g.locked||g.s.end||!n.land)).join(''):
 h(f.title,clock(f.atDecision))+'<p>'+f.detail+'</p>')+locate;
}
window.MuInsights={pages,battles,loss,criteria,locality,tree,report,history,survey,relic};
})();
