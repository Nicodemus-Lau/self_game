/* 本局史料只读视图。时间用模拟钟，地名取初始营地或实地发掘记录。
   不拿当前首都、现有领土或后世的新工艺回填旧事。 */
(()=>{
'use strict';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p=text=>'<p>'+esc(text)+'</p>';
const origin=g=>g.world.cells[g.world.capitals[g.n.id]]?.name||'祖居地';
const where=(g,i)=>g.world.cells[g.s.sites?.[i]]?.name||'旧址';
const archive=g=>g.n.heritage?.chronicle||[];
const finds=g=>g.n.heritage?.finds||[];
const link=i=>MuChamber.b('relic:'+i,esc(MuLore.relics[i].name)+' ›','rBtn');
const decree=(g,title)=>archive(g).find(e=>e.site<0&&e.title.startsWith(title+' · '));
const result=e=>e.text.split('　').at(-1);
const enacted=e=>e.text.startsWith('议会代决')?'议会代决':'亲自裁决';
const stageOf=(n,at)=>at>0&&n.stageAt?.[2]!=null&&at>=n.stageAt[2]?2:
 at>0&&n.stageAt?.[1]!=null&&at>=n.stageAt[1]?1:0;

/* 工艺记录写它怎样进入日常生活。联合或缴获也算掌握，故不推断发明者。 */
const craftNotes=[
 '夜里轮值的人添了一件差事，每逢交班，要把灰里的炭拨红给下一班看。',
 '开路的人在斧刃上泼了水。木屑落得比过去细，斧柄却能多用一季。',
 '分粮时，孩子们照例去捡最饱满的穗子。这一回，长者叫他们留到开春。',
 '田界旁添了一行刻度。上游放水，下游凭水痕也能核对时辰。',
 '造车匠把轮毂套在同一根样轴上试过，远行的人从此能带上备用的轮子。',
 '仓门刻下第一排数。冬天再有人问起去年的收成，管仓的人带他去了门口。',
 '织工把纺好的线绕在木枝上，约定一臂长算一绞。布匹有了市集能认的尺寸。',
 '岸边的木桩上刻了几道吃水记号，迁居的人照着老船工的记号装粮。',
 '石匠在拱脚凿了暗记。轮到修墙时，后人能认出哪一块该先取下来。'
];
const techNotes=[
 '筛下的晶砂分袋装好。管库人头一回按亮度给袋口的绳子染色。',
 '工匠接上第一根传动轴，磨坊可以离开水边了。',
 '军中按两只一组登记铜铃。若调走其中一营，另一营也得在簿上留下去向。',
 '地头冒出白汽，轮值表上添了一行，夜间也得有人照看热渠。',
 '甲匠带来一片凹下去的护板。补给簿从此单列了替换甲片。',
 '门楣下钉了一张课表。夜班回来的人，把识字课挪到了第一行。',
 '巡线工出门带一盏试灯。灯芯渐暗的地方，就是下一段要查的接头。',
 '一块量规沿各家工坊传了一圈，最后那家打的轴，也装进了第一家的轮。',
 '印工把改错的版页另印一张，让各地抄录者逐条核对手里的旧本。',
 '测绘员在舆图边上留出空白，逐夜记下同一颗星掠过屋脊的时刻。',
 '船坞递来第一张工料单。惯用的车马脚费一栏划掉了，旁边补写了升轨费。',
 '议会把值守簿另装一册。签押人翻到末页，看见印好的空格要写谁来承担后果。',
 '织工把出土的底纹摆在经线底下。失传的晶力织机，终于织出一段没有断头的布。'
];

/* 同一件遗物会同时出现在国史和考古登记里。用登记重建出土与处置两条，
   这样即使较早的议案滚出存档，也不会重复计算或遗失考古记录。 */
function timeline(g){
 const {h,clock}=MuChamber,{n}=g,rows=[];
 const add=(at,stage,title,text,action='')=>rows.push({at,stage,title,text,action});
 add(0,0,origin(g)+' · 第一处营地',n.name+'的八十六人把锅架在一起。最早的名册按户排，最后一户管火。');
 for(const [keys,times,items,notes] of [[n.skills,n.skillAt,MuNation.craft,craftNotes],[n.tech,n.techAt,MuNation.tech,techNotes]]){
  for(const k of keys){
   const at=times?.[k],item=items[k];
   if(!item||!at)continue;
   add(at,stageOf(n,keys===n.skills?at-1:at),item.facility+' · '+item.name,notes[k]+'　'+item.desc);
  }
 }
 for(const r of n.reports||[]){
  add(r.at,r.stage,r.stage===1?'定居立村':'诸地建国',r.rank+' · '+r.score+' 分。'+r.bonus+'。'+
   '史官在'+origin(g)+'的首册之后，续开了第'+(r.stage+1)+'卷。');
 }
 const seen=new Set();
 for(const e of [...archive(g)].reverse()){
  if(e.site>=0)continue;
  const name=e.title.split(' · ')[0];
  add(e.at,e.stage,e.title,seen.has(name)?enacted(e)+'。'+result(e):e.text);
  seen.add(name);
 }
 finds(g).forEach((f,i)=>{
  if(!f)return;
  const item=MuLore.relics[i],place=where(g,i);
  add(f.at,stageOf(n,f.at),place+' · '+item.name,'考察队带回一份前文明遗物记录。“'+item.text+'”',link(i));
  if(f.choice>=0)add(f.atDecision,stageOf(n,f.atDecision),item.name+' · '+f.title,f.detail);
 });
 rows.reverse().sort((a,b)=>b.at-a.at||b.stage-a.stage);
 let page=h(esc(n.name)+'编年',rows.length+' 则 · 新近在前'),last=-1;
 for(const row of rows){
  if(row.stage!==last){
   last=row.stage;
   page+=h(['卷一　围火','卷二　立村','卷三　建国'][last],clock(n.stageAt?.[last]||0)+' 起');
  }
  page+='<div class="epoch"><small>'+clock(row.at)+'</small><b>'+esc(row.title)+'</b>'+p(row.text)+row.action+'</div>';
 }
 return page;
}

/* 每场战役以一件普通人的旧物串起三种后果。只有做过的决定才写入史册；
   触发条件和效果以模拟中的战役顺序及当时的议案原文为准。 */
const battles=[
 {lead:'十三扇门在同一夜失了守。收缴的旧册上，矿井、水道和书版各归一位领主。十三人把最后一张特许状摊开，背面正好能写新约。',
  outcomes:[
   '各镇各留一份副本。此后再起矿权纠纷，敲钟召集街坊的人须先读出这份约定。',
   '旧册上领主的印被工坊的戳盖住了。矿车重新下井，未入行会的人却仍在门口等候。',
   '守门人的姓名抄进了第一份军籍。夜里再有人经过，守卫要查的已经是军中通行证。'
  ]},
 {lead:'专营会的铁柜里，几十张契书夹着同一幅晶力机图。矿区递来的请愿书上满是黑指印，末尾还留着一块给不识字的工匠画零件。',
  outcomes:[
   '档案员把铁柜的钥匙交给学库。借阅簿第一行写着一位学徒的名字，归还时还夹了一张勘误。',
   '柜门仍由专营会掌管，税吏在旁边加放一张桌子。每一套准许开工的机器，都要给国库留下一联。',
   '抄图人带着两卷空纸过了边关，回来时两卷都已画满。关卡第一次给图纸开出了互免凭据。'
  ]},
 {lead:'测绘员把各国的晶脉图铺到同一张桌上。一条矿带从五份图的边缘进出，每个国家都把它算成了一整条。',
  outcomes:[
   '各方在同一幅地图下留出签名的位置。第一份联合宪章写明，归并后各地的旧名册照样收存。',
   '地图被送到前线。各军第一次用同一套编号标出山口和渡口，送信的人不必在旧边界换手。',
   '测绘员把图翻到背面，标出船坞所需的升轨窗口。留在地面的人仍得先谈妥由谁签发通行令。'
  ]}
];
function stories(g){
 const {h,b,clock}=MuChamber,{n,s}=g;
 const states=s.nations.filter(a=>a.land).length,count=n.tech.length;
 const progress=['国家科技 '+count+' 项','科技 '+count+' 项，生产力 '+Math.floor(n.industry),
  '尚有 '+states+' 个政体，科技 '+count+' 项'];
 return h('三大战役','已决 '+n.stories.filter(k=>k>=0).length+' / 3')+battles.map((battle,i)=>{
  const story=MuNation.stories[i],choice=n.stories[i],done=choice>=0,pending=n.event?.story===i+1;
  const record=done&&decree(g,story.name),status=done?(record?clock(record.at):'已决'):pending?'待裁决':'未发生';
  let page='<div class="epoch"><small>'+status+'</small><b>'+esc(story.name)+'</b>';
  if(!done){
   const wait=n.stage<2?'先建立国家':i&&n.stories[i-1]<0?'先完成'+MuNation.stories[i-1].name:progress[i];
   return page+p(story.desc)+(pending?p(battle.lead)+b('event','审议本案 ›','frameBtn'):p(wait+'。'))+'</div>';
  }
  page+=p('触发条件 · '+story.desc.split('。')[0]+'。')+p(battle.lead)+
   h(esc(MuNation.storyOptions[i][choice]),record?enacted(record):'史册所载');
  return page+p(battle.outcomes[choice])+(record?p(result(record)):'')+'</div>';
 }).join('');
}

/* 一份证物可与不同年代的另一份互证。凑齐一对才公布推论；
   缺一件时仅给现实地图上的查找地点，未出土的正文和名称仍保密。 */
const pairs=[
 [0,1,'先有井灯','矿灯早于合灯砖数代。两个矿坑约定向同一个名字祷告的那晚，井下的人已经会用晶砂照明了。'],
 [0,2,'帝国的第七拍','学徒少刻的一道槽和桥灯铜模上的歪痕恰好相合。一口矿井里的计时办法，后来成了港口辨认航灯的信号。'],
 [2,3,'殿灯学谁','试灯簿以港口通行的六明一暗为旧式。修正灯槽后，殿灯等到匠人祷告才改变，抄给别人看的图纸却传不过那堵墙。'],
 [3,4,'两岸的学堂','两国准许免去晨祷，殿中能应答的灯也随之减少。试灯簿上隔墙进行的观测，后来竟在两国的学堂里重现。'],
 [4,5,'告示的落款','回牒上只有两枚拼得回去的印。旧钱失效后的告示已有各地政权的印章，帝国一分为二在先，神罚过后，两国才碎成更多政体。'],
 [5,6,'失效的母钱','铸币所许诺以谷付工，水闸却打不开。军粮秤留下十九道印记，直到各营肯用同一杆秤，粮食才又越过战壕。'],
 [6,7,'联军留下的禁令','联军教人重刻灯槽，受试者也还记得怎样点灯。口述片里失去的能力只有一项，信奉那位受过祈祷的魔法之神。'],
 [7,8,'最后一班','口述者仍会辨认晶矿。黑山的灯添砂后照旧六明一暗。前人留给后来者的禁令，始终没有拦住下一位点灯人。']
];
function evidence(g){
 const {h}=MuChamber,found=finds(g),total=MuLore.relics.length,count=found.filter(Boolean).length;
 const ready=pairs.filter(([a,b])=>found[a]&&found[b]);
 let page=h('碎片互证',ready.length+' / '+pairs.length+' 条');
 if(count===total){
  const [title,...paragraphs]=MuLore.ending.split('\n\n');
  page+='<div class="epoch"><small>九件齐备</small><b>'+esc(title)+'</b>'+
   paragraphs.map(t=>p(t).replaceAll('\n','<br>')).join('')+'</div>';
 }else{
  page+=p(count?'已出土 '+count+' 件。再找到 '+(total-count)+' 件，可拼合决议末页。':'第一件遗物出土后，手记会标出可能相互印证的地点。');
 }
 for(const [a,b,title,text] of ready){
  page+='<div class="epoch"><b>'+esc(title)+'</b>'+p(text)+link(a)+' '+link(b)+'</div>';
 }
 const targets=new Map();
 for(const [a,b] of pairs){
  if(!!found[a]===!!found[b])continue;
  const missing=found[a]?b:a;
  if(!targets.has(missing))targets.set(missing,[]);
  targets.get(missing).push(found[a]?a:b);
 }
 if(targets.size)page+=h('待查地点',targets.size+' 处');
 for(const [i,known] of targets){
  page+='<div class="logline">'+p(where(g,i)+'的遗址可能与下列记录有关。')+known.map(link).join(' ')+'</div>';
 }
 return page;
}

/* 重读时代档案时按突破的那一秒截断。已经掌握纺织的部落和
   仍用兽皮的部落，在同一块土地上留下的开村记录也会不同。 */
function era(g,r){
 const {n}=g,home=origin(g);
 const had=k=>n.skillAt?.[k]!=null&&n.skillAt[k]<=r.at;
 const site=finds(g).findIndex(f=>f&&f.at<=r.at);
 if(r.stage===1){
  const fabric=had(6)?'织工把一绞麻线系在门柱上，认这儿是往后收布的地方。':
   '有人把沿途遮雨的兽皮卷好，塞进新屋梁下，留给下一趟远行。';
  const end=site>=0?'从'+where(g,site)+'带回的遗物也有了固定的存放处。':'头一回，孩子们知道明年该回哪块地里找谷穗。';
  return p(home+'的老人记得，分种那天，再没人问下次何时拔营。'+fabric+end);
 }
 const field=decree(g,'水边的田埂');
 const entry=field&&field.at<r.at?'最早入册的是“'+field.title.split(' · ')[1]+'”那回议定的田界。':'';
 const goods=had(7)?'渡口按船报数，船工留下一道道吃水线。':had(8)?'砌墙的石匠在墙脚嵌进一块写着村名的石头。':
  '各村赶车来报粮，泥地上的辙印交叠了好几层。';
 const ending=had(6)?'织工也带来一册布账，卷首记着给守夜人裁衣的尺寸。':entry||
  '那本账至今还留着第一页，纸上抄的是各村的旧名。';
 return p(home+'的记事人把散存各仓的刻符编成了第一册国簿。'+goods+ending);
}

/* 议事先找本国的旧裁决。重逢同一议题时提醒玩家上次的选择，
   第一回则以在地人物的短句引出争执，避免再念一遍议案选项。 */
function context(g){
 const {n,s}=g,e=n.event;
 if(!e)return '';
 const old=decree(g,e.title);
 if(old)return p('旧案 · '+MuChamber.clock(old.at)+'　上回'+enacted(old)+'，选了“'+old.title.slice(e.title.length+3)+'”。'+result(old));
 const home=origin(g),present=i=>!!finds(g)[i];
 const cites=(title,fallback)=>{
  const past=decree(g,title);
  return past?'上回议到“'+title+'”，有人把“'+past.title.slice(title.length+3)+'”刻在木筹上。'+fallback:fallback;
 };
 if(e.story===1){
  const hero=MuLore.heroes[n.skills.includes(6)?3:n.skills.includes(7)?4:8];
  return p(hero.job+hero.name+'留下过一句话，“'+hero.quote+'”');
 }
 if(e.story===2){
  const line=['市镇推举的代表把请愿书带进了议会。','接管旧领主财产的工坊，如今也坐在谈判桌旁。','守住领主府的卫军今日奉命守住档案室。'][n.stories[0]];
  return p(line+'请愿书的末尾没有签名，只有一幅机件的剖面图。');
 }
 if(e.story===3){
  const line=['学库的抄本里，多出了邻国的晶脉测量数。','专营会第一次把各地的采晶底账送来。','互授图纸的工匠们拼出了一张跨境矿图。'][n.stories[1]];
  return p(line+'桌上还留着 '+s.nations.filter(a=>a.land).length+' 个政体的席签。');
 }
 const local={
  '第一个冬天':home+'的守夜人挨户数过，营里已有 '+n.people+' 口人。最小的孩子还吃不了硬谷。',
  '石滩上的微光':present(0)?'有人把黑石搁在出土的灯座旁边，两道浅槽正好能容下一撮晶砂。':'捡石头的孩子说，捂在掌心里走了一路，天黑了，那一点光还在。',
  '山口的岔路':n.settlement?'去往'+g.world.cells[n.settlement.to].name+'的队伍还在路上。留营的人托猎手捎一句话。':home+'的老猎手说，山口两道脚印，一道向水，一道背水。',
  '水边的田埂':cites('山口的岔路','这回要分的田地，一头挨着水，一头挨着人家的门。'),
  '学徒与猎手':n.skills.includes(6)?'织工说，孩子们已经看得出经纬，晶纹比经纬更难认么？':'石斧的刃磨坏了还能再磨，带徒弟的师傅这一季只能留下一个。',
  '丰收后的集市':n.skills.includes(7)?'岸边挤满了船。最晚靠岸的船主想知道，明早还剩多少摊位。':'有人从远村带来一车新粮，问过夜能不能借块干地。',
  '共同的粮仓':cites('丰收后的集市','管仓人摆出三把木斗，同一个名字，竟能量出三份不同的粮。'),
  '旧矿涌潮':present(8)?'巡井工说，这层晶脉和山中那盏灯下的岩纹连在一起。':'第一封请愿信来自井下。矿工用煤灰写了两行，末尾按着一个掌印。',
  '粮车过境':'押车人在路单背面写着，沿线有人拿空袋排了整整一里。',
  '机坊停工':n.tech.includes(12)?'晶力织机停下来的这一刻，对街的工人终于听见了下工铃。':'交接班的簿子上，有个名字接连出现了三次。',
  '前线求援':'军医把两封申请用同一根线缝在了一起，怕送信人只带走其中一封。',
  '无名碑文':present(3)?'校勘员带来了出土的试灯簿，想对照石碑上的旧刻法。':'拓碑人的手札里夹着一页薄纸，上面描了两次改刀留下的痕迹。',
  '归乡之路':home+'的第一册户籍只有八十六人。驿丞请人把那页抄给议会看。',
  '结余的魔力':n.tech.includes(5)?'学舍的晚课已经散了，门外还有一排刚刚下工的人。':'管线人说，昨夜换班时，输晶表上还跳着一格蓝光。'
 };
 return local[e.title]?p(local[e.title]):'';
}
window.MuAnnals={timeline,stories,evidence,era,context};
})();
