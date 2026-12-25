/* 穆大陆 · 国家模拟。世界几何只读，所有随机数、计时和决策保存在局内状态。
   浏览器和联机房主复用同一套规则，所有指令都只能改变国家层面的优先级。 */
(() => {
'use strict';
/* 房主和离线模拟也加载战损模块。浏览器由入口按顺序注入。 */
if(typeof module!=='undefined'&&module.exports)require('./scars.js');
const scars=globalThis.MuScars;
const names=['雾川','铸岭','琉湾','苍原','霜庭','日渊'];
const entry=(name,desc)=>({name,desc});
const stages=['原始部落','农耕定居','国家'];
// 采集按整轮入库，拓荒以基础路程除以当前速度得到预计游戏秒。
const gatherPeriod=8,travelSeconds=[27.5,20,12.5];
const focus=[
 entry('采集储粮','每轮多收 3.2 粮，优先沿水源和沃野迁居，人口增长较快。'),
 entry('迁徙拓荒','拓荒速度 +35%，优先连片迁居，每轮多消耗约 1.3 粮。'),
 entry('打磨工具','技艺每秒 +0.14 点，优先寻找晶石，生产力增长较快。')
];
const regime=[
 entry('贵族专制','地方领主自筹守军，防御 +15%。学术特权使科研 −15%。'),
 entry('资本主义','资本加速投资，生产力每秒多增 0.05，税入 +1。贫富分化使民心均衡值 −10。'),
 entry('法西斯','强征扩军，军额 +20%，攻势 +16%。压制异议使民心均衡值 −26，科研 −20%，难以缔约。'),
 entry('反法西斯','联合议会使民心均衡值 +12，易缔约。对法西斯战力 +22%，对其余政体进攻 −8%。'),
 entry('共产国际','联产网络与生产力 65 解锁。公共调配提升科研、民心和补员，易缔约。生产力低于 60 将遭遇配给短缺。')
];
const policy=[
 entry('均衡预算','维持标准税收和军额，民心均衡值 +4。'),
 entry('工业扩张','每秒另投 1 金，生产力每秒多增 0.13，民心均衡值 −10。'),
 entry('民生保障','每秒另投 1 金，民心均衡值 +22，补员 +24%，获救率提高 8 个百分点。'),
 entry('战时统筹','军额 +25%，进攻 +10%。民心均衡值 −14，生产力每秒少增 0.05。'),
 entry('学院预算','科研 +35%，每秒另投 1.5 金。'),
 entry('商税优先','每秒加征 2 金，民心均衡值 −16。')
];
const stance=[
 entry('机动防御','均衡调配军力，优先夺取薄弱地带，自动发起反攻。'),
 entry('战略攻势','增开一条战线，进攻 +12%。纵深空虚，防御 −12%。'),
 entry('固守国境','撤回进攻部队，集中兵力守土，防御 +26%。')
];
const magic=[
 entry('封存晶能','停止施法，储满 100 魔力后，余晶每秒折合 1 金。'),
 entry('晶穗灌田','自动消耗 22 魔力，提高生产力 1.2、民心 2，冷却 22 秒。'),
 entry('棱镜壁垒','遭到进攻时消耗 25 魔力，全境防御 +35%，持续 14 秒，冷却 21 秒。'),
 entry('裂光锋矢','开战时消耗 30 魔力，所有进攻战线的战力 +38%，持续 12 秒，冷却 22 秒。'),
 entry('辉光救护','交战时消耗 18 魔力。14 秒内新伤员获救率提高 26 个百分点，冷却 18 秒。')
];
const node=(name,need,cost,desc)=>({name,need,cost,desc});
const craft=[
 {...node('保存火种',[],15,'熟食减少损耗，每轮多收约 1 粮。'),stage:0},
 {...node('磨制石斧',[],15,'开路速度 +12%，生产力 +2。'),stage:0},
 {...node('选种留种',[0],18,'每轮多收 1.6 粮。掌握后可以定居。'),stage:0},
 {...node('筑堤引水',[2],24,'引水入田，临水地区提高粮食产量。'),stage:1},
 {...node('木轮车轴',[1],24,'拓荒速度 +20%，生产力 +2。'),stage:1},
 {...node('刻符记事',[3,4],30,'记载人口、土地和储粮，建立国家所需的最后一项技艺。'),stage:1},
 {...node('纺织',[1],14,'能缝制布衣，各地有机会开设织坊，生产力每秒多增 0.012。'),stage:0,optional:true},
 {...node('舟楫',[4],16,'沿水路或进入岸边地区时，拓荒速度 +20%。'),stage:1,optional:true},
 {...node('石作营造',[1,3],20,'砌石加固聚落，建国后本土防御 +8%，修复速度提高 50%。'),stage:1,optional:true}
];
for(const item of craft)item.facility=item.stage?'定居工坊':'营地工台';
const tech=[
 node('碎晶分等',[],32,'筛出适用晶砂，每秒恢复魔力 +0.25。'),
 node('蒸晶动力',[0],58,'生产力每秒多增 0.05。'),
 node('军阵对铃',[0],54,'远距传令，进攻 +12%。'),
 node('井田热渠',[1],65,'民心均衡值 +6，补员速度 +20%。'),
 node('精锻晶甲',[1,2],82,'晶甲保护驻军，防御 +16%。'),
 node('公众学舍',[0],59,'每秒研究点 +0.35，培训医护使获救率提高 10 个百分点。'),
 node('辉光导流',[1,5],86,'每秒恢复魔力 +0.65，解锁辉光救护。'),
 node('万机联产',[3,6],110,'生产力 +8，解锁共产国际的技术条件。'),
 node('印制晶网',[2,6],108,'复制术式档案，每秒研究点 +0.4。'),
 node('衡轨学',[7,8],135,'轨道测绘覆盖疆域，进攻与防御 +8%。'),
 node('高轨航行',[9],165,'终局工程。空间工厂每秒提供 2 金，统一后可驶向深空。'),
 node('晶核威慑',[4,9],165,'终局工程。威慑使进攻 +18%，统一后可达成止战结局。'),
 {...node('失落织机',[1,5],63,'结合纺织和出土图纸复原晶力织机。每秒生产力 +0.08，民心均衡值 +5。'),optional:true,blueprint:true}
];
tech.forEach((item,k)=>{item.facility=k<6?'国家工坊':[10,11].includes(k)?'联产总院':'学舍实验室'});
const stories=[
 entry('黑山夜钟','掌握首项科技。十三城的领主失去禁术垄断，旧贵族的特权由谁接收？'),
 entry('断契议会','夜钟之后，掌握 4 项科技且生产力达 35。决定工坊和专利的归属。'),
 entry('群星制宪','断契之后，仅余 3 国或掌握 9 项科技。选择通往统一的道路。')
];
const clamp=(v,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v));
const round=v=>Math.round(v*10)/10;
const fine=v=>Math.round(v*100)/100;
const live=s=>s.nations.filter(n=>n.land>0);
const knows=(n,i)=>n.tech.includes(i);
const era=n=>knows(n,10)||knows(n,11);
const valid=(items,i)=>Number.isInteger(i)&&i>=0&&i<items.length;
function random(s){
 // 所有随机决策使用局内种子。重连或读档不会产生额外一次抽签。
 let x=s.rng;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0;
 return s.rng/4294967296;
}
const note=(s,n,text)=>{
 n.logs.unshift(Math.floor(s.time/60)+':'+String(s.time%60).padStart(2,'0')+'　'+text);
 n.logs.length=Math.min(n.logs.length,10);
};
const announce=(s,text)=>live(s).forEach(n=>note(s,n,text));
const ready=(n,k)=>!knows(n,k)&&!facility(n,'tech',k)&&tech[k].need.every(i=>knows(n,i));
const choices=[regime,policy,stance,magic];
const changes=['regime','policy','stance','magic'];
const locks=['reform','pivot','order','attune'];
const delays=[70,16,12,12];
const effect=(n,i,t)=>n.cast?.magic===i&&t-n.cast.at<(i===2?14:12);
const allies=(s,a,b)=>!!s.alliances?.[a]?.[b];
const settled=n=>n.stage===2;
const skilled=(n,k)=>n.skills.includes(k);
const available=(n,k)=>!skilled(n,k)&&n.stage>=craft[k].stage&&craft[k].need.every(i=>skilled(n,i));
/* 研究设施随聚落或生产技术自然解锁。同一时间全国仅提交一项成果。
   选远期目标时按依赖顺序走完未掌握的先修，已经掌握的分支只访问一次。 */
function path(n,kind,k){
 const items=kind==='tech'?tech:craft,learned=new Set(kind==='tech'?n.tech:n.skills),out=[];
 function visit(j){
  if(learned.has(j)||!valid(items,j))return;
  learned.add(j);
  for(const dep of items[j].need)visit(dep);
  out.push(j);
 }
 visit(k);return out;
}
function permit(n,kind,k){
 if(kind==='craft')return n.stage<craft[k].stage?'定居后开放定居工坊':'';
 if(!settled(n))return '建国后开放国家工坊';
 if(tech[k].blueprint){
  if(!n.heritage?.blueprint)return '需考古发现的织机图纸';
  if(!skilled(n,6))return '需先研习纺织';
 }
 return '';
}
function facility(n,kind,k){
 if(!valid(kind==='tech'?tech:craft,k))return '未知课题';
 const blocked=permit(n,kind,k);
 if(blocked||kind!=='tech')return blocked;
 if([10,11].includes(k)&&!knows(n,7))return '万机联产后开放联产总院';
 if(k>=6&&!knows(n,5))return '公众学舍后开放学舍实验室';
 return '';
}
function planning(n,kind,k){
 const goal=kind==='tech'?n.techGoal:n.craftGoal;
 if(k===-1)return goal<0?'尚未指定目标':'';
 if(!valid(kind==='tech'?tech:craft,k))return '未知课题';
 if(kind==='tech'?knows(n,k):skilled(n,k))return '已掌握';
 if(goal===k)return '已指定目标';
 return permit(n,kind,k);
}
const coreTech=tech.map((_,i)=>i).filter(i=>!tech[i].optional);
const principal=n=>coreTech.filter(k=>knows(n,k)).length;
function adjust(n,d){
 for(const k of ['industry','support','funds','mana','army','food','people','development']){
  if(!d[k])continue;
  if(k==='funds'||k==='army'||k==='people'||k==='food')n[k]=round(Math.max(0,n[k]+d[k]));
  else n[k]=(k==='development'?fine:round)(clamp(n[k]+d[k]));
 }
}

/* 事件只保存文案与数值，所有选项来自服务器端的剧本。第一项永远可用，
   自动处理提供小额保底，主动选择才可改变长期路线。 */
const opt=(name,desc,effects={})=>({name,desc,effects});
const beginnings=[
 ['第一个冬天','山口传来兽群的叫声。几户采集者带回一袋野谷，族人围坐在火堆旁分配收获。',[
   opt('留下种粮','储粮 +18。',{food:18}),
   opt('接纳流浪家庭','储粮 −12，人口 +55。',{food:-12,people:55}),
   opt('烧制储罐','生产力 +2，发展 +6。',{industry:2,development:6})]],
 ['石滩上的微光','雨水冲走了泥沙，露出一层微微发亮的黑石。族人与长者正在争论这块石头的用处。',[
   opt('做成刮刀','储粮 +12，生产力 +1。',{food:12,industry:1}),
   opt('请石匠试磨','储粮 −18，生产力 +4。',{food:-18,industry:4}),
   opt('立为界石','民心 +7，发展 +5。',{support:7,development:5})]],
 ['山口的岔路','迁居的族人在山口发现一条兽径。有人想沿路开辟新营地，猎人却想留下追踪兽群。',[
   opt('跟随兽群','储粮 +13。',{food:13}),
   opt('结绳标路','储粮 −18，建国前拓荒速度 +12%。',{food:-18,trail:12}),
   opt('沿途招徕族人','人口 +150，民心 −3。',{people:150,support:-3})]],
 ['水边的田埂','河流改道，冲出大片肥沃滩地。各家都想争取新田，分地的办法将影响聚落。',[
   opt('各家轮种','民心 +5，储粮 +12。',{support:5,food:12}),
   opt('修筑公渠','储粮 −24，生产力 +3，发展 +6。',{food:-24,industry:3,development:6}),
   opt('安置外来农户','储粮 −18，人口 +320。',{food:-18,people:320})]],
 ['学徒与猎手','磨石师傅愿意教年轻人辨认晶纹，但村中又要抽调帮手修补储藏谷物的地窖。',[
   opt('合力修窖','民心 +3，储粮 +8。',{support:3,food:8}),
   opt('专设学徒','储粮 −25，建国前技艺每秒 +0.06 点。',{food:-25,tutor:6}),
   opt('分置作坊','生产力 +3，民心 −4。',{industry:3,support:-4})]],
 ['丰收后的集市','相邻村落相约在河畔交换陶器和谷物。集市开张前，村民请你定下交易办法。',[
   opt('以物易物','储粮 +10，民心 +2。',{food:10,support:2}),
   opt('雇人修路','储粮 −22，生产力 +2，发展 +3。',{food:-22,industry:2,development:3}),
   opt('赈济小村','储粮 −30，民心 +9。',{food:-30,support:9})]],
 ['共同的粮仓','各村的仓廪相距甚远。有人提议统一量器和谷物账目，另一些人仍想让各家自己保管收成。',[
   opt('互借种粮','储粮 +26。',{food:26}),
   opt('刻下统一量器','储粮 −28，发展 +9。若已建国则改为国库 +36。',{food:-28,development:9,treasury:36}),
   opt('共建村社仓廪','储粮 −34，民心 +10，生产力 +2。',{food:-34,support:10,industry:2})]]
];
const acts=[
 {desc:'十三名守门人携乱魔法遗物围住领主府。封建特许状已经作废，新秩序由谁守护？',options:[
  opt('市镇自治','民心 +10，今后民心均衡值 +5。',{support:10}),
  opt('移交工坊','生产力 +8，民心 −5。',{industry:8,support:-5}),
  opt('编立卫军','军队 +850，民心 −8。',{army:850,support:-8})]},
 {desc:'晶力机只要一张图纸就能开工，专营会却锁死了档案。矿区代表正等待表决。',options:[
  opt('公共学库','科研永久 +15%。'),
  opt('专营纳税','国库 +80，今后税入每秒 +1，民心 −8。',{funds:80,support:-8}),
  opt('跨境互授','生产力 +6，此后各国对合并的认同 +12。',{industry:6})]},
 {desc:'行星的晶脉已接近承载极限。各国若同时触及科技上限，世界将进入毁灭倒计时。',options:[
  opt('联合宪章','合作认同 +24，民心 +6。',{support:6}),
  opt('统一军令','进攻 +32%，突破可连取两邻地，民心 −9。',{support:-9}),
  opt('天穹工程','科研永久 +30%，生产力 +6。',{industry:6})]}
];
const incidents=[
 ['旧矿涌潮','黑山深处浮现新的晶脉。矿井、城市和学舍都要求优先供能。',[
  opt('按例封存','魔力 +18。',{mana:18}),
  opt('增筑矿井','国库 −32，生产力 +4。',{funds:-32,industry:4}),
  opt('越冬供暖','民心 +7，魔力 −10。',{support:7,mana:-10})]],
 ['粮车过境','铁路会让军粮提前抵达，沿途村镇却在等待这批补给。',[
  opt('市集配售','国库 +24。',{funds:24}),
  opt('赈济沿线','民心 +9，国库 −26。',{support:9,funds:-26}),
  opt('特拨前线','军队 +580，民心 −5。',{army:580,support:-5})]],
 ['机坊停工','轮班太长，熔炉旁聚起工匠。厂主请求议会出面。',[
  opt('缩短轮班','民心 +5。',{support:5}),
  opt('改良工序','国库 −45，生产力 +5，民心 +2。',{funds:-45,industry:5,support:2}),
  opt('承接军契','国库 +75，民心 −8。',{funds:75,support:-8})]],
 ['前线求援','战区医院和补给队同时递来急报，库存仅够执行一项计划。',[
  opt('就地救护','军队 +200。',{army:200}),
  opt('调拨晶医','魔力 −24，军队 +710。',{mana:-24,army:710}),
  opt('发放抚恤','国库 −35，民心 +10。',{funds:-35,support:10})]],
 ['无名碑文','山谷出土的石刻记载了失传的晶纹。研究员和工厂都想保留原件。',[
  opt('放入博物馆','民心 +4。',{support:4}),
  opt('在机床上试制','魔力 −22，生产力 +5。',{mana:-22,industry:5}),
  opt('委托译印','国库 −36，当前项目研究点 +34。',{funds:-36,study:34})]],
 ['归乡之路','流民在边境搭起营地。他们希望能在本国定居。',[
  opt('让驿站接待','民心 +4。',{support:4}),
  opt('国营工坊招工','国库 −28，生产力 +3，民心 +4。',{funds:-28,industry:3,support:4}),
  opt('组建志愿队','军队 +450，国库 −18。',{army:450,funds:-18})]],
 ['结余的魔力','输晶管在夜间闲置，议会可以重新配置入库的能量。',[
  opt('封存备用','魔力 +16。',{mana:16}),
  opt('学舍夜课','魔力 −20，当前项目研究点 +28。',{mana:-20,study:28}),
  opt('外销晶砂','魔力 −28，国库 +86。',{mana:-28,funds:86})]]
];
function dispatch(s,n){
 if(n.event||n.next>s.time)return;
 if(!settled(n)){
  const [title,desc,options]=beginnings[Math.min(n.rites,beginnings.length-1)];
  n.event={id:++s.serial,title,desc,options,story:0,until:s.time+27,early:true};
  n.rites++;
  n.next=s.time+(n.rites>=beginnings.length?62:39);
  return;
 }
 const stage=n.stories.indexOf(-1);
 const trigger=[n.tech.length>0,n.tech.length>=4&&n.industry>=35,live(s).length<=3||n.tech.length>=9][stage];
 let title,desc,options;
 if(trigger){
  title=stories[stage].name;({desc,options}=acts[stage]);
 }else{
  const pool=incidents.map((_,i)=>i).filter(i=>i!==n.last&&
   (i!==3||s.fronts.some(f=>f.attacker===n.id||f.defender===n.id))&&
   ((i!==4&&i!==6)||n.research!==-1));
  n.last=pool[Math.floor(random(s)*pool.length)];
  [title,desc,options]=incidents[n.last];
 }
 n.event={id:++s.serial,title,desc,options,story:trigger?stage+1:0,until:s.time+19};
 n.next=s.time+26+Math.floor(random(s)*7);
}
function resolve(s,n,k,automatic=false){
 const e=n.event,o=e.options[k];
 if(e.story)n.stories[e.story-1]=k;
 if(o.effects.trail)n.trail=o.effects.trail;
 if(o.effects.tutor)n.tutor=o.effects.tutor;
 adjust(n,o.effects);
 if(settled(n)&&o.effects.treasury)adjust(n,{funds:o.effects.treasury});
 if(o.effects.study&&n.research>=0){
  n.progress+=o.effects.study;
  n.archive[n.research]=n.progress;
  if(n.progress>=tech[n.research].cost)learn(s,n,n.research);
 }
 if(e.early&&!settled(n)){n.review.votes++;if(!automatic)n.review.manual++}
 globalThis.MuHeritage?.decision?.(s,n,e,k,automatic);
 note(s,n,(automatic?'代决 · ':'')+e.title+' · '+o.name);
 n.event=null;
}

/* 合并向发起方移交主权。电脑按可见的认同门槛表态，真人必须双向明确同意；
   自愿加入者的胜利资格随联合体转移，被征服的政体不享受这项待遇。 */
function approval(s,a,b){
 const affinity=[0,-4,-25,11,16][a.regime]+(a.regime===b.regime?6:0);
 const score=Math.floor(a.support*.55+a.industry*.45+affinity+
  (a.stories[1]===2?12:0)+(a.stories[2]===0?24:0));
 // 每接纳一个政体，下一份联合条约都需要更高的跨区信任与行政准备。
 const need=Math.round(70+(a.members.length-1)*9+clamp((b.land-a.land)*.32,-8,11)+(b.regime===2?14:0));
 return {score,need,yes:a.stories[1]>=0&&s.time>=a.settle&&score>=need};
}
function union(s,id,other){
 const a=s.nations[id],b=s.nations[other];
 if(!a?.land||!b?.land||id===other)return '不可缔约';
 if(!settled(a)||!settled(b))return '双方建国后才可提出合并。';
 if(b.offer===id)return '确认后我国并入'+b.name+'，共享胜利。';
 if(!b.cpu)return '对方确认后并入我国，共享胜利。';
 if(b.reserved)return '对方暂时离线，保留席位期间需本人确认。';
 const p=approval(s,a,b);
 const info='认同 '+p.score+' / '+p.need+' · ';
 if(a.stories[1]===-1)return info+'需完成断契议会。';
 if(a.settle>s.time)return info+'整合新领地，剩 '+(a.settle-s.time)+' 秒。';
 if(!p.yes)return info+'提升生产力、民心或采取联合路线。';
 if(a.offer===other)return info+'审议中，约 '+Math.max(0,a.sent+12-s.time)+' 秒后并入我国。';
 return info+'达标，提案满 12 秒后并入我国。';
}
function clearBorders(s){
 s.fronts=s.fronts.filter(f=>s.owners[f.from]===f.attacker&&s.owners[f.to]===f.defender&&
   !allies(s,f.attacker,f.defender));
 for(const n of live(s)){
  if(n.target>=0&&(!s.nations[n.target].land||allies(s,n.id,n.target)))n.target=-1;
  if(n.offer>=0&&!s.nations[n.offer].land)n.offer=-1;
  if(n.settlement&&(s.owners[n.settlement.from]!==n.id||s.owners[n.settlement.to]!==-1))n.settlement=null;
 }
}
function combine(s,a,b,peace){
 const share=b.land/(a.land+b.land);
 a.industry=round(a.industry*(1-share)+b.industry*share);
 if(peace){
  a.settle=s.time+41;
  a.members.push(...b.members);
  for(const id of b.members)s.nations[id].merged=a.id;
  a.support=round(clamp(a.support*(1-share)+b.support*share-5));
  a.army+=b.army;
  a.funds+=b.funds;
  for(const k of b.tech)if(!knows(a,k)){
   a.tech.push(k);a.techAt[k]=s.time;a.archive[k]=tech[k].cost;
  }
  if(knows(a,a.research))research(a);
 }else{
  a.funds+=Math.floor(b.funds*.55);
  a.support=round(clamp(a.support-4));
  a.army+=Math.floor(b.army*.2);
 }
 a.people+=b.people;
 a.land+=b.land;
 for(let i=0;i<s.owners.length;i++)if(s.owners[i]===b.id)s.owners[i]=a.id;
 b.army=b.funds=b.land=b.people=0;b.capital=-1;b.event=null;b.settlement=null;b.target=b.offer=-1;
 if(a.offer===b.id)a.offer=-1;
 clearBorders(s);
 const msg=b.name+(peace?'签署联合宪章，加入':'政权瓦解，归入')+a.name+'。';
 note(s,b,msg);announce(s,msg);
}

/* 对指令采用白名单。按钮预览和房主执行使用同一个校验入口，拒绝旧事件、
   越界国家、重放命令和依赖尚未满足的研究。 */
function reason(s,w,id,cmd){
 if(s.end)return '本局已结束';
 if(!valid(s.nations,id)||!s.nations[id].land)return '政体已退出';
 if(!cmd||typeof cmd!=='object'||Array.isArray(cmd)||!Number.isInteger(cmd.value))return '无效指令';
 const n=s.nations[id],k=cmd.value,t=cmd.type,i=changes.indexOf(t);
 if(t==='dig'||t==='interpret')return globalThis.MuHeritage?.reason?.(s,w,id,cmd)??'未开放考古';
 if(t==='planTech'||t==='planCraft')return planning(n,t==='planTech'?'tech':'craft',k);
 if(!settled(n)&&!['focus','craft','event'].includes(t))return '建国后解锁';
 if(t==='focus'||t==='craft'){
  if(settled(n)&&t==='focus')return '已进入国家阶段';
  if(t==='focus'){
   if(!valid(focus,k))return '无效方向';
   if(n.focus===k)return '已采用';
   return n.shift>s.time?'调整中，剩 '+(n.shift-s.time)+' 秒':'';
  }
  if(!valid(craft,k))return '无效技艺';
  if(skilled(n,k))return '已掌握';
  if(n.craft===k)return '研习中';
  if(craft[k].stage>n.stage)return '定居后解锁';
  if(!available(n,k))return '前置 · '+craft[k].need.filter(j=>!skilled(n,j)).map(j=>craft[j].name).join('、');
  return '';
 }
 if(i>=0){
  if(!valid(choices[i],k))return '无效选项';
  if(t==='magic'&&k===4&&!knows(n,6))return '需辉光导流';
  if(n[t]===k)return '已采用';
  if(n[locks[i]]>s.time)return '调整中，剩 '+(n[locks[i]]-s.time)+' 秒';
  if(t==='regime'){
   if(k===4&&(!knows(n,7)||n.industry<65))return '需万机联产及生产力 65';
   if(n.funds<40)return '改制需 40 金';
   if(n.support<20)return '改制需民心 20';
  }
  return '';
 }
 if(t==='tech'){
  if(!valid(tech,k))return '无效科技';
  if(knows(n,k))return '已掌握';
  if(n.research===k)return '研究中';
  const blocked=facility(n,'tech',k);
  if(blocked)return blocked;
  if(!ready(n,k))return '前置 · '+tech[k].need.filter(j=>!knows(n,j)).map(j=>tech[j].name).join('、');
  return '';
 }
 if(t==='target'||t==='offer'){
  if(n[t]===k)return '已选定';
  if(k===-1)return cmd.accept===true?'联合提案已失效':'';
  if(!valid(s.nations,k)||k===id||!s.nations[k].land)return '无效政体';
  if(!settled(s.nations[k]))return '对方尚未建国';
  if(t==='target'&&allies(s,id,k))return '同盟之间不能交战';
  // 两名玩家可能在同一瞬间互邀。普通提案绝不能被解释为让渡主权，
  // 只有确认弹窗发出的明确接受指令才能并入另一政体。
  if(t==='offer'){
   const incoming=s.nations[k].offer===id;
   if(incoming&&cmd.accept!==true)return '对方已发来邀请，请审核后再决定';
   if(!incoming&&cmd.accept===true)return '联合提案已撤回';
  }
  if(t==='target'&&!w.cells.some(c=>s.owners[c.id]===id&&c.near.some(j=>s.owners[j]===k)))return '尚未接壤';
  return '';
 }
 if(t==='event'){
  const e=n.event;
  if(!e||cmd.eventId!==e.id||!valid(e.options,k))return '议案已变更';
  const d=e.options[k].effects;
  if(n.food+(d.food||0)<0)return '储粮不足';
  if(n.mana+(d.mana||0)<0)return '魔力不足';
  if(n.funds+(d.funds||0)<0)return '国库不足';
  if(d.study&&n.research===-1)return '没有在研项目';
  return '';
 }
 return '未知指令';
}
function act(s,w,id,cmd){
 const fail=reason(s,w,id,cmd);
 if(fail)return fail;
 const n=s.nations[id],k=cmd.value,t=cmd.type,i=changes.indexOf(t);
 if(i>=0){
  n[t]=k;n[locks[i]]=s.time+delays[i];
  if(t==='regime')adjust(n,{funds:-40,support:-8});
  if(t==='stance'&&k===2)s.fronts=s.fronts.filter(f=>f.attacker!==id);
  note(s,n,'执行 · '+choices[i][k].name);
 }else if(t==='focus'){
  n.focus=k;n.shift=s.time+12;
  note(s,n,'发展方向 · '+focus[k].name);
 }else if(t==='dig'||t==='interpret'){
  globalThis.MuHeritage.act(s,w,id,cmd);
 }else if(t==='craft'||t==='planCraft'){
  n.craftGoal=k;n.techGoal=-1;
  study(n);
  note(s,n,k<0?'恢复自动研习':'研习目标 · '+craft[k].name);
 }else if(t==='event')resolve(s,n,k);
 else if(t==='tech'||t==='planTech'){
  n.techGoal=k;n.craftGoal=-1;n.craft=-1;n.study=0;
  research(n);
  note(s,n,k<0?'恢复自动研究':'研究目标 · '+tech[k].name);
 }else if(t==='target'){
  n.target=k;
  note(s,n,k<0?'恢复自动选择对手':'主攻方向 · '+names[k]);
 }else if(t==='offer'){
  if(cmd.accept===true)combine(s,s.nations[k],n,true);
  else{
   n.offer=k;n.sent=s.time;
   note(s,n,k<0?'已撤回联合提案':'已向'+names[k]+'递交联合提案');
   if(k>=0)note(s,s.nations[k],n.name+'邀请我国并入其联合体。');
  }
 }
 // 暂停期间也能查看改制后的财政预估、军额和驻军，避免面板停在旧值。
 if(!n.cpu)refresh(s,w);
 return '';
}

/* 科研、生产、军费、粮食和魔力均随控制区实时更新。以人口平方根限制
   大国的科研优势，保留小国通过发展和外交追赶的余地。 */
function research(n){
 const order=n.regime===2||n.stance===1?[0,2,1,4,5,6,3,8,7,9,11,10]:
  [0,5,1,3,6,7,2,8,9,10,4,11];
 if(knows(n,n.techGoal))n.techGoal=-1;
 n.research=path(n,'tech',n.techGoal)[0]??order.find(k=>ready(n,k))??-1;
 n.progress=n.archive[n.research]||0;
}
function learn(s,n,k,loot=false){
 n.tech.push(k);n.archive[k]=tech[k].cost;n.techAt[k]=s.time;
 if(k===7)adjust(n,{industry:8});
 if(k===n.research)research(n);
 note(s,n,(loot?'缴获技术 · ':'研发完成 · ')+tech[k].name);
}
function regions(s,w){
 const groups=names.map(()=>({cells:[],edges:[],wild:[],wealth:0,crystal:0,water:0,forge:0,granary:0}));
 for(const c of w.cells){
  const owner=s.owners[c.id],g=groups[owner];
  if(owner===-1)continue;
  g.cells.push(c.id);
  const damage=s.scars?.[c.id]?.damage;
  if(damage){g.forge+=damage.forge;g.granary+=damage.granary}
  g.wealth+=c.wealth;g.crystal+=c.crystal;
  if(c.river||c.lake||c.coast)g.water++;
  for(const to of c.near){
   const other=s.owners[to];
   if(other===-1)g.wild.push({from:c.id,to});
   else if(other!==owner&&!allies(s,owner,other))g.edges.push({from:c.id,to,other});
  }
 }
 return groups;
}
/* 开局只有一处营地。人口使用世代时间，增长受食物与已开发土地约束；
   国家建立后人口和生产力原值延续，可用储粮转化为最初的公共预算。 */
function requirements(n){
 if(n.stage===0)return '定居需要发展 100、选种留种、350 人和 15 粮。';
 if(n.stage===1)return '建国需要发展 100、刻符记事、'+Math.min(5000,n.land*1800)+' 人和 40 粮。';
 return '已建立国家。';
}
function livelihood(n,g){
 if(settled(n)){
  // 粮仓损伤降低当地入库量。用国土均摊，一次局部围城不会拖垮整个大国。
  n.harvest=round((1.5+g.water/n.land)*(1-.8*g.granary/(100*n.land)));
  n.gatherYield=expected(n);
  return;
 }
 const water=g.water/n.land;
 const field=.55+.22*g.wealth/n.land+.55*water+.11*n.land;
 const crop=.3*skilled(n,0)+.5*skilled(n,2)+(.5+water)*skilled(n,3);
 // 储备不足时转入基本口粮配给，保护最小聚落不会陷入永久缺粮。
 const cost=.58+n.people/11000+.4*(n.focus===1);
 n.harvest=fine(.4*Math.max(n.food<50?1.1:-1.2,field+crop+(n.focus===0)-cost));
 n.knowledge=fine((.396+.018*g.crystal/n.land+.14*(n.focus===2)+.024*n.stage+n.tutor/100)*rate(n));
 n.gatherYield=expected(n);
}
function expected(n){
 const room=Math.max(0,(settled(n)?450:120+16*n.land)-n.food);
 return round(clamp(n.gatherPool+n.harvest*n.gatherLeft,-n.food,room));
}
/* 途中改换生计只改变剩余时段的效率，已采到的部分仍在队伍手上。
   入库时才改变粮仓实际数量，余量和倒计时随存档保存。 */
function gather(s,n){
 n.gatherPool=fine(n.gatherPool+n.harvest);
 if(--n.gatherLeft>0)return;
 n.gatherLast=expected(n);n.gatherAt=s.time;
 n.food=round(n.food+n.gatherLast);
 n.gatherLeft=n.gatherPeriod;n.gatherPool=0;
}
function study(n){
 if(skilled(n,n.craftGoal))n.craftGoal=-1;
 // 少数电脑先开出织坊，形成能观察到的技术差异。主线始终可以自动完成。
 const priority=settled(n)?[]:n.cpu&&[2,4].includes(n.id)?[1,6,0,2,3,4,5]:
  n.focus===1?[1,0,2,4,3,5]:[0,2,1,3,4,5];
 n.craft=path(n,'craft',n.craftGoal)[0]??priority.find(k=>available(n,k))??-1;
 n.study=n.work[n.craft]||0;
 if(n.craft>=0){n.research=-1;n.progress=0}
 else if(settled(n))research(n);
}
function practice(s,n){
 const k=n.craft;
 if(k<0)return;
 const points=fine(Math.min(craft[k].cost,n.study+n.knowledge));
 if(!settled(n))n.review.invest=fine(n.review.invest+points-n.study);
 n.study=n.work[k]=points;
 if(points<craft[k].cost)return;
 n.skills.push(k);n.skillAt[k]=s.time;
 if(k===1||k===4)adjust(n,{industry:2});
 note(s,n,'掌握技艺 · '+craft[k].name);
 study(n);
}
function develop(s,n,g){
 livelihood(n,g);
 gather(s,n);
 // 以万分之一人和千分之一点生产力累计余数，避免整秒取整让小部落
 // 获得额外人口，或让低速加工在长时间内完全没有收益。
 const rate=169+16*(n.focus===0)+40*n.stage;
 const growth=n.birth+n.people*(n.food>=15?rate:Math.floor(rate*.52));
 const room=1700*n.land+490*g.wealth;
 n.birth=growth%10000;
 n.people+=Math.min(Math.max(0,room-n.people),Math.floor(growth/10000));
 n.residue+=(n.focus===2?80:40)+12*skilled(n,6);
 adjust(n,{industry:Math.floor(n.residue/100)/10});n.residue%=100;
 n.review.seconds++;n.review.support+=n.support;
 if(n.food>=(n.stage===0?25:55))n.review.fed++;
 practice(s,n);
 const pace=n.stage===0?.75+.045*n.skills.length:.41+.026*n.skills.length;
 adjust(n,{development:pace+.04*(n.food>=50)+.02*(n.focus===2)});
 if(n.development<100)return;
 if(n.stage===0&&skilled(n,2)&&n.people>=350&&n.food>=15){
  n.stage=1;n.development=0;
  if(n.craft<0)study(n);
  note(s,n,'农耕定居 · 村落开始修渠和造车。');
 }else if(n.stage===1&&skilled(n,5)&&n.people>=Math.min(5000,n.land*1800)&&n.food>=40){
  // 快速发展可能在粮仓议案到期前建国。保留议案原截止时间，不提前代决。
  n.stage=2;n.founded=s.time;n.regime=0;n.magic=1;
  // 建国时继续在研的可选技艺，完成后再进入工坊科研，避免两个项目并跑。
  if(n.craft<0)research(n);
  n.army=Math.floor(n.people*.086);
  n.funds=75+Math.floor(Math.min(320,n.food)/4);
  n.mana=Math.min(90,16+g.crystal);
  n.next=s.time+27+n.id%3;n.march=s.time+6+n.id;n.plan=s.time+3+n.id;n.recast=s.time+6;
  announce(s,n.name+'建国，议会接管军务与晶能。');
 }
}
/* 拓荒路径由本地地貌和邻接关系决定。沿相连河段行进较快，爬坡和
   翻越高寒地区较慢。空地在整支队伍抵达之前不征税、不供给、不驻军。 */
function crossing(a,b){
 const river=a.inlets?.includes(b.id)||b.inlets?.includes(a.id);
 const terrain={'雪峰':.65,'荒漠':.32,'高原':.28,'密林':.12,'湿地':.18}[b.biome]||0;
 return Math.max(.68,1+terrain+Math.max(0,b.elevation-a.elevation)*.85-(river?.3:0));
}
function travel(n,w,advance=false){
 const move=n.settlement;
 if(!move)return;
 const a=w.cells[move.from],b=w.cells[move.to];
 const boat=skilled(n,7)&&(b.river||b.lake||b.coast||a.inlets?.includes(b.id)||b.inlets?.includes(a.id));
 const speed=1+(boat?.2:0)+.35*(n.focus===1)+.12*skilled(n,1)+.2*skilled(n,4)+(settled(n)?0:n.trail/100);
 const duration=travelSeconds[n.stage]*crossing(a,b)/speed;
 // 以已行进的比例保留在途里程。只重估未走的部分，消除小数误差造成的额外一秒。
 if(advance)move.progress=Math.min(1,move.progress+1/duration);
 move.total=Math.ceil(duration);
 move.remaining=Math.ceil((1-move.progress)*duration-1e-9);
 if(move.remaining===0){move.progress=1;move.remaining=0}
}
function colonize(s,w,groups){
 const reserved=new Set(live(s).map(n=>n.settlement?.to));
 // 同时争取同一片无主地时，优先选择权按秒轮转，不让低编号永久占优。
 for(let k=0;k<names.length;k++){
  const n=s.nations[(k+s.time)%names.length];
  if(!n.land)continue;
  const g=groups[n.id];
  if(!n.settlement&&n.food>=8){
   const home=w.cells[n.capital];
   let best=-Infinity,choice=null;
   for(const {from,to} of g.wild){
    if(reserved.has(to)||s.owners[to]!==-1)continue;
    const a=w.cells[from],b=w.cells[to],water=b.river||b.lake||b.coast;
    const shared=b.near.filter(i=>s.owners[i]===n.id).length;
    const compact=shared*.84-Math.hypot(home.x-b.x,home.y-b.y)/145;
    const value=b.wealth*(n.focus===0?1.1:.56)+b.crystal*(n.focus===2?1.25:.35)
     +(water?(n.focus===0?1.65:.75):0)+compact-2*crossing(a,b);
    if(value>best){best=value;choice={from,to,progress:0}}
   }
   if(choice){n.settlement=choice;reserved.add(choice.to)}
  }
  const move=n.settlement;
  if(!move)continue;
  const b=w.cells[move.to];
  travel(n,w,true);
  if(move.progress>=1&&n.food>=8){
   n.food=round(n.food-8);
   s.owners[move.to]=n.id;n.land++;s.safe[move.to]=s.time+12;
   n.settlement=null;
   note(s,n,'新聚落 · '+b.name+' · '+b.biome);
  }
 }
}
function income(n,g){
 livelihood(n,g);
 if(!settled(n))return;
 const communism=n.regime===4,shortage=communism&&n.industry<60;
 const scale=Math.sqrt(g.wealth/50);
 const gross=1.24+scale*(.8+n.industry*.018)+Number(n.regime===1)+
  Number(n.stories[1]===1)+2*Number(knows(n,10))+Number(n.magic===0&&n.mana>=100);
 const spend=[0,1,1,0,1.5,-2][n.policy]+n.army/5200+.028*n.land+Number(shortage);
 n.income=round(gross-spend);
 n.science=fine(rate(n)*Math.max(.65,(1.12+.32*scale+n.industry*.009+.35*knows(n,5)+.4*knows(n,8))*
  (1+[-.15,0,-.2,0,shortage?-.1:.22][n.regime]+.35*(n.policy===4)+.15*(n.stories[1]===0)
  +.30*(n.stories[2]===2))*(n.funds===0?.72:1)));
 n.knowledge=n.science;
 n.balance=clamp(59+5*knows(n,12)+[0,-10,-26,12,shortage?-25:19][n.regime]+[4,-10,22,-14,0,-16][n.policy]+
  6*knows(n,3)+5*(n.stories[0]===0)-(n.funds===0?15:0));
 n.capacity=Math.floor((1450+n.people*.065)*(1+.002*n.industry+.002*n.support+.2*(n.regime===2)+.25*(n.policy===3)));
}
function produce(s,n,g){
 income(n,g);
 gather(s,n);
 const cash=n.income+n.change;
 const paid=Math.floor(cash+.00001);
 n.change=round(cash-paid);n.funds=Math.max(0,n.funds+paid);
 // 以千分之一储存小数余量，避免每秒舍入掩盖缓慢的工业增长。
 const delta=.012*skilled(n,6)+.08*knows(n,12)+Math.max(.035,.085+.05*(n.regime===1)+.05*knows(n,1)+.13*(n.policy===1)
  -.05*(n.policy===3)+.025*(n.support>=70)-.025*(n.support<35));
 const output=1-.85*g.forge/(100*n.land);
 const value=n.residue+Math.round(delta*output*(n.funds>0?1000:600));
 n.residue=value%100;adjust(n,{industry:Math.floor(value/100)/10});
 if(s.time%3===0)n.support=round(n.support+clamp(n.balance-n.support,-.7,.7));
 n.mana=round(clamp(n.mana+.55+.45*Math.sqrt(g.crystal/50)+.25*knows(n,0)+.65*knows(n,6)));
 n.people+=Math.ceil(n.land/5);
 const recruits=Math.ceil((7+g.wealth*.11+.13*n.industry)*(1+.24*(n.policy===2)+.2*knows(n,3)
  +.23*(n.regime===4&&n.industry>=60))*(n.funds>0?1:.45));
 n.army+=clamp(n.capacity-n.army,-Math.round(n.army*.004),recruits);
 if(n.craft>=0)practice(s,n);
 else if(n.research>=0){
  n.progress=fine(n.progress+n.science);n.archive[n.research]=n.progress;
  if(n.progress>=tech[n.research].cost)learn(s,n,n.research);
 }
}

/* 国家自行将军额分到每块领土，边境、首都和受袭方向优先。余数按累计
   分配法摊还，确保各地可见驻军合计与全国军队人数完全相同。 */
function garrison(s,groups){
 for(const n of live(s)){
  const g=groups[n.id],weights=g.cells.map(k=>.45+1.25*(k===n.capital));
  const pos=new Map(g.cells.map((k,i)=>[k,i]));
  for(const e of g.edges)weights[pos.get(e.from)]+=.39+.20*(n.target===e.other);
  for(const f of s.fronts)if(f.defender===n.id)weights[pos.get(f.to)]+=.35;
  const total=weights.reduce((a,b)=>a+b,0);
  let added=0,sent=0;
  g.cells.forEach((k,i)=>{
   added+=weights[i];
   const subtotal=Math.round(n.army*added/total);
   s.garrison[k]=subtotal-sent;sent=subtotal;
  });
 }
}
function refresh(s,w){
 const groups=regions(s,w);
 for(const n of live(s)){
  income(n,groups[n.id]);
  travel(n,w);
 }
 garrison(s,groups);
}
function cast(s,n){
 const m=n.magic,cost=[0,22,25,30,18][m];
 if(!m||n.recast>s.time||n.mana<cost)return;
 const front=s.fronts.find(f=>m===4?f.attacker===n.id||f.defender===n.id:(m===2?f.defender:f.attacker)===n.id);
 if(m!==1&&!front)return;
 n.mana=round(n.mana-cost);
 n.recast=s.time+(m===4?18:m===2?21:22);
 n.cast={at:s.time,cell:m===1?n.capital:front.to,magic:m};
 if(m===1)adjust(n,{industry:1.2,support:2});
 note(s,n,'自动施法 · '+magic[m].name);
}
function edgePower(s,w,k){
 // 周边省份支援使突出部难守，也让战略合围比逐格强攻更有效。
 return s.garrison[k]+w.cells[k].near.reduce((a,j)=>a+(s.owners[j]===s.owners[k]?.22*s.garrison[j]:0),0);
}
function strength(s,n,b,attack){
 // 内地达到 40、75 省后，纵深补给线渐齐，防止统一末期因守土分摊而无限拉锯。
 const base=(.78+.003*n.support+.001*n.industry+.15*(n.land>40)+.1*(n.land>75))*(n.funds>0?1:.82);
 const techBoost=.08*knows(n,9);
 const coalition=n.regime===3&&b.regime===2?.22:0;
 return base*(1+techBoost+coalition+(attack?
  .16*(n.regime===2)-.08*(n.regime===3&&b.regime!==2)+.1*(n.policy===3)+
  .12*(n.stance===1)+.12*knows(n,2)+.18*knows(n,11)+.32*(n.stories[2]===1)+
  .38*effect(n,3,s.time)+.10*(n.target===b.id):
  .08*skilled(n,8)+.15*(n.regime===0)+.16*knows(n,4)+.35*effect(n,2,s.time)+.26*(n.stance===2)-.12*(n.stance===1)));
}
function advance(s,w,n,g){
 if(s.time<n.march||n.stance===2||n.army<300)return;
 if(n.target>=0&&!g.edges.some(e=>e.other===n.target))n.target=-1;
 const limit=1+(n.land>=16)+(n.land>=38)+(n.stance===1)+Math.floor(n.tech.length/6);
 if(s.fronts.filter(f=>f.attacker===n.id).length>=limit)return;
 const occupied=new Set(s.fronts.flatMap(f=>[f.from,f.to]));
 let chosen=null,best=-1;
 for(const e of g.edges){
  // 避免各国同时围攻最小的邻国。进入毁灭倒计时后放开会战规模。
  if(!s.deadline&&s.fronts.filter(f=>f.defender===e.other&&f.attacker!==n.id).length>=3)continue;
  if(occupied.has(e.from)||occupied.has(e.to)||s.time<s.safe[e.to])continue;
  const b=s.nations[e.other];
  if(!settled(b)||allies(s,n.id,b.id))continue;
  const ratio=(edgePower(s,w,e.from)+90)/(edgePower(s,w,e.to)+90);
  const value=(1+.055*w.cells[e.to].wealth+.035*w.cells[e.to].crystal)*
   (e.other===n.target?2:1)*(b.capital===e.to?(n.stories[2]===1?4:1.35):1)*
   (n.offer===e.other||b.offer===n.id?.65:1);
  const score=value*ratio*(.9+.35*random(s));
  if(score>best){chosen=e;best=score}
 }
 n.march=s.time+5+Math.floor(random(s)*5);
 if(!chosen)return;
 const {from,to,other}=chosen;
 s.fronts.push({from,to,attacker:n.id,defender:other,power:Math.round(edgePower(s,w,from)),progress:.08,at:s.time});
}
function capture(s,w,f,a,b){
 const city=w.cells[f.to],capital=f.to===b.capital;
 const decisive=a.stories[2]===1;
 if((capital&&b.land<=(s.deadline?13:5))||b.land===1||
    (decisive&&((capital&&a.land>1.25*b.land)||(b.land<12&&a.land>2*b.land)))){
  combine(s,a,b,false);return;
 }
 // 后期的统一军令和末日动员将单点突破扩大到周边省份。首都只会被
 // 正面突破，不能被周边连带易主跳过迁都流程。
 const nearby=city.near.filter(k=>s.owners[k]===b.id&&k!==b.capital)
  .slice(0,Math.min(b.land-2,decisive?2:s.deadline?1:0));
 for(const k of [f.to,...nearby]){
  const pop=Math.ceil(b.people/b.land);
  b.people-=pop;a.people+=pop;
  s.owners[k]=a.id;a.land++;b.land--;
  s.safe[k]=s.time+(k===f.to?32:20);
 }
 adjust(a,{funds:12,support:1});
 adjust(b,{support:capital?-8:-1,army:-Math.min(90,Math.ceil(b.army*.03))});
 const territory=city.name+(nearby.length?'等 '+(nearby.length+1)+' 地':'');
 note(s,a,'占领 '+territory+' · '+b.name);
 note(s,b,'失去 '+territory+' · '+a.name);
 if(capital){
  // 迁都时保留首都在领土内，首都不能成为单次点击就可摧毁大国的捷径。
  b.capital=w.cells.filter(c=>s.owners[c.id]===b.id)
   .sort((x,y)=>s.garrison[y.id]-s.garrison[x.id])[0].id;
  note(s,b,'政府迁至 '+w.cells[b.capital].name);
 }
 const stolen=b.tech.find(i=>ready(a,i));
 if(stolen!==undefined&&(capital||random(s)<.27))learn(s,a,stolen,true);
 clearBorders(s);
}
function battles(s,w,groups){
 for(const n of live(s))if(settled(n))advance(s,w,n,groups[n.id]);
 for(const n of live(s))if(settled(n))cast(s,n);
 for(const f of [...s.fronts]){
  if(!s.fronts.includes(f))continue;
  const a=s.nations[f.attacker],b=s.nations[f.defender];
  f.power=Math.round(edgePower(s,w,f.from));
  const attack=(f.power+100)*strength(s,a,b,true);
  const gap=scars?.breach(s.scars[f.to])||0;
  const defense=(edgePower(s,w,f.to)+100)*strength(s,b,a,false)*(1-gap);
  const ratio=attack/Math.max(1,defense);
  const age=s.time-f.at;
  // 前线至少维持数秒，使情报和自动施法有反应窗口。交战后按双方
  // 的局部优势结算突破速度，僵持过久则主动撤军休整。
  const loss=clamp(Math.ceil(Math.min(attack,defense)*.0065),1,7);
  const lossA=Math.min(a.army,Math.ceil(loss/Math.max(.5,ratio)));
  const lossB=Math.min(b.army,Math.ceil(loss*Math.min(2,ratio)));
  a.army-=lossA;b.army-=lossB;
  scars?.strike(s,w,f,a,b,lossA,lossB);
  const step=age<5?.062:clamp((ratio-.78)*.092,-.081,.105);
  f.progress=Math.round(clamp(f.progress+step,0,1)*1000)/1000;
  if(f.progress>=1||age>=34||f.progress===0){
   s.fronts.splice(s.fronts.indexOf(f),1);
   if(f.progress>=1)capture(s,w,f,a,b);
   else{
    s.safe[f.to]=s.time+9;
    note(s,b,'守住 '+w.cells[f.to].name+' · '+a.name+'撤军');
   }
  }
 }
}

/* 电脑与真人共用政策和科研规则，没有独立的资源加成。主动改制受同样的
   费用及冷却限制，政体偏好、边境压力和财政状况共同影响当前方针。 */
function automate(s,w,n,group){
 const issue=(type,value,eventId)=>act(s,w,n.id,{type,value,eventId});
 if(!settled(n)){
  if(n.event&&n.event.until<=s.time+12){
   const preferred=(n.id+n.rites)%3;
   if(issue('event',preferred,n.event.id))issue('event',0,n.event.id);
  }
  if(n.plan<=s.time){
   issue('focus',n.food<30?0:(n.id+n.stage)%3);
   n.plan=s.time+26;
  }
  return;
 }
 if(n.event&&n.event.until<=s.time+14){
  const e=n.event;
  const prefer=e.story?[n.regime===2?2:1,n.regime===1?1:0,n.regime===2?1:0][e.story-1]:
   Math.floor(random(s)*e.options.length);
  if(issue('event',prefer,e.id))issue('event',0,e.id);
 }
 if(s.time<n.plan)return;
 n.plan=s.time+25+Math.floor(random(s)*13);
 const danger=s.fronts.filter(f=>f.defender===n.id).length;
 const under=n.land<12||n.army<2200;
 issue('policy',n.funds<30?5:n.support<40?2:n.industry<42?1:
  n.tech.length<8&&n.id%2===0?4:danger>=2||n.regime===2?3:0);
 issue('stance',under&&danger>=2?2:n.regime===2||n.army>=n.capacity*.95||s.deadline?1:0);
 issue('magic',knows(n,6)&&n.id===2&&danger<2?4:under||danger>=2?2:n.industry<48?1:3);
 if(n.industry>=65&&knows(n,7)&&[0,3,5].includes(n.id))issue('regime',4);
 else if(n.regime===0&&n.id!==4)issue('regime',[1,1,3,2,0,1][n.id]);
 const rivals=[...new Set(group.edges.map(e=>e.other))].filter(k=>s.nations[k].land&&settled(s.nations[k])&&!allies(s,n.id,k));
 rivals.sort((a,b)=>s.nations[a].army-s.nations[b].army);
 n.target=rivals[0]??-1;
 if(!n.reserved&&s.time>n.founded+350&&s.time>=n.settle&&n.offer===-1&&n.stories[2]===0&&n.regime!==2){
  // 电脑只会主动吸收其他电脑，避免在玩家阅读议案时未经同意失去国家。
  const candidate=live(s).filter(b=>settled(b)&&b.cpu&&!b.reserved&&b.land<n.land&&b.id!==n.id&&b.offer===-1&&
    !s.nations.some(c=>c.offer===b.id)&&approval(s,n,b).yes)
   .sort((a,b)=>a.land-b.land)[0];
  if(candidate)issue('offer',candidate.id);
 }
}
function diplomacy(s){
 const proposals=live(s).filter(a=>a.offer>=0&&a.sent+12<=s.time)
  .sort((a,b)=>a.sent-b.sent||a.id-b.id);
 for(const a of proposals){
  const b=s.nations[a.offer];
  // 断线托管期间电脑可以继续维持内政和战线，不能代替席位主人移交主权。
  if(!a.land||!b?.land||!b.cpu||b.reserved||!settled(a)||!settled(b))continue;
  if(approval(s,a,b).yes)combine(s,a,b,true);
  else if(a.cpu)a.offer=-1;
 }
}
function finish(s){
 const active=live(s);
 if(active.length===1){
  s.deadline=0;
  const n=active[0];
  if(!era(n)||n.stories[2]===-1)return;
  const space=knows(n,10)&&(!knows(n,11)||n.stories[2]!==1);
  // 军力、科技、生产力、民心及时间均按上限计分。胜利要求唯一主权，
  // 军事和自愿联合使用相同的量表，任一终局科技都能通关。
  const score=Math.round(2000*clamp(n.army/15000,0,1)+2500*principal(n)/coreTech.length+
   20*n.industry+2000*clamp(n.support/80,0,1)+1500*clamp((780+n.founded-s.time)/330,0,1));
  const rank=grade(score);
  s.end={winner:n.id,allies:[...n.members],score,rank,title:space?'越过天穹':'晶核止战',
   desc:n.name+'统一穆大陆。'+(space?'第一座高轨船坞投入运转。':'各地晶核纳入统一管辖，军备竞赛停止。')+
    ' 军队 '+n.army+' 人，主线科技 '+principal(n)+'/'+coreTech.length+'，生产力 '+Math.floor(n.industry)+
    '，民心 '+Math.floor(n.support)+'。'};
 }else if(!s.deadline&&active.every(n=>principal(n)===coreTech.length)){
  s.deadline=s.time+180;
  announce(s,'各国科技均已封顶，180 秒内完成统一，否则行星毁灭。');
 }else if(s.deadline&&s.time>=s.deadline){
  s.end={winner:-1,allies:[],score:0,rank:'未统一',title:'行星毁灭',
   desc:'科技达到极限后，仍有 '+active.length+' 个独立政体。晶脉连锁崩解，文明停摆。'};
 }
}
/* 只存当前时代的累计值。口粮和民心按秒采样，研究按实际写入的点数
   累计，切换课题或在最后一秒改方向不会补算整段历史。 */
function review(n){
 return {land:n.land,industry:n.industry,seconds:0,fed:0,support:0,invest:0,votes:0,manual:0};
}
function chronicle(n){
 n.stageAt??=[0,n.stage>0?0:null,n.stage===2?n.founded:null];
 n.reports??=[];
 n.review??=review(n);
 n.craftGoal??=-1;n.techGoal??=-1;
 // 兼容旧档，无法追溯的既得成果按开局已存在处理，不赠送新支线和加成。
 n.skillAt??=craft.map((_,i)=>skilled(n,i)?0:null);
 n.techAt??=tech.map((_,i)=>knows(n,i)?0:null);
 for(const [nodes,points,times] of [[craft,n.work,n.skillAt],[tech,n.archive,n.techAt]]){
  while(points.length<nodes.length)points.push(0);
  while(times.length<nodes.length)times.push(null);
 }
}
function seal(s,n){
 const r=n.review,first=n.stage===1,food=first?25:55;
 // 部落时期的民心改善机会较少，目标需在现有议案下确实可以达成。
 const target=first?65:70;
 const dimension=(name,ratio,detail)=>({name,score:Math.round(2000*clamp(ratio,0,1)),max:2000,detail});
 const land=n.land-r.land,industry=round(n.industry-r.industry),support=round(r.support/r.seconds);
 const dimensions=[
  dimension('粮食储备',r.fed/r.seconds,'存粮至少 '+food+' 的时间占 '+round(100*r.fed/r.seconds)+'%'),
  dimension('开拓聚落',land/(first?4:9),'新增 '+land+' / '+(first?4:9)+' 处聚落'),
  dimension('技艺研习',r.invest/(first?48:78),'累计 '+round(r.invest)+' / '+(first?48:78)+' 点'),
  dimension('生产改进',industry/(first?8:12),'生产力净增 '+industry+' / '+(first?8:12)),
  dimension('公共议事',.5*clamp(support/target,0,1)+.5*r.manual/Math.max(1,r.votes),
   '平均民心 '+support+' / '+target+'，亲决 '+r.manual+' / '+r.votes+' 案')
 ];
 const score=dimensions.reduce((sum,d)=>sum+d.score,0);
 const rank=grade(score),rate={'满分':12,'优良':8,'及格':5,'勉强及格':2}[rank];
 n.stageAt[n.stage]=s.time;
 n.reports.push({stage:n.stage,at:s.time,score,rank,dimensions,rate,bonus:'本时代研究速度 +'+rate+'%'});
 n.review=review(n);
}
const grade=score=>score===10000?'满分':score>=8500?'优良':score>=7000?'及格':'勉强及格';
const rate=n=>1+((n.heritage?.insight||0)+(n.reports.find(r=>r.stage===n.stage)?.rate||0))/100;
/* 只在主机结算真实在线玩家。同秒突破先比较评分，再按席位打破平局。
   独立名单随存档同步，避免战报滚动或联机重连导致公告丢失、重复。 */
function milestone(s,players){
 for(const n of players.sort((a,b)=>b.reports.at(-1).score-a.reports.at(-1).score||a.id-b.id)){
  if(s.firsts.some(r=>r.stage===n.stage))continue;
  s.firsts.push({stage:n.stage,at:s.time,id:n.id,name:n.name,text:n.name+'率先进入'+stages[n.stage]+'时代。'});
 }
}
function supplies(){
 return {gatherPeriod,gatherLeft:gatherPeriod,gatherPool:0,gatherYield:0,gatherAt:0,gatherLast:0,
  birth:0,trail:0,tutor:0};
}
function origins(){
 return {...supplies(),stage:0,founded:0,food:30,harvest:0,development:0,settlement:null,
  focus:0,shift:0,skills:[],craft:0,work:craft.map(()=>0),study:0,knowledge:0,rites:0};
}
/* 旧档已控制的地块、首府、军队、科技进度和命令均由存档保留。新地图的
   起点只影响新局，不应重新分配旧档领土或迫使玩家重玩原始阶段。 */
function migrate(s,w){
 s.firsts??=[];s.scars??={};
 for(const n of s.nations){
  if(n.stage===undefined){
   Object.assign(n,origins(),{stage:2,food:120,development:100,skills:craft.flatMap((t,k)=>t.optional?[]:[k]),
    craft:-1,work:craft.map(t=>t.optional?0:t.cost),rites:beginnings.length});
  }else if(n.gatherLeft===undefined){
   // 旧版粮食已按秒结清，不补领读档前的时段，也不重置先前的研习、迁居和发展。
   Object.assign(n,supplies());
  }
  chronicle(n);
 }
 globalThis.MuHeritage?.init?.(s,w);
 refresh(s,w);
 return s;
}
function create(w){
 const s={time:0,rng:(w.seed>>>0)||1,serial:0,nations:[],owners:w.cells.map(c=>w.capitals.indexOf(c.id)),
  firsts:[],scars:{},fronts:[],garrison:w.cells.map(()=>0),safe:w.cells.map(()=>0),end:null,deadline:0};
 const groups=regions(s,w);
 s.nations=names.map((name,id)=>{
  const g=groups[id],land=g.cells.length;
  const n={...origins(),id,name,capital:w.capitals[id],land,people:86,
   army:0,industry:1,support:62,funds:0,mana:0,change:0,residue:0,income:0,science:0,balance:0,capacity:0,
   tech:[],research:-1,progress:0,archive:tech.map(()=>0),regime:0,
   policy:0,stance:0,magic:0,target:-1,event:null,stories:[-1,-1,-1],logs:[],offer:-1,
   sent:0,settle:0,merged:-1,members:[id],cast:null,recast:6+id,attune:0,reform:0,pivot:0,order:0,
   next:16+id%3,last:-1,plan:2+id,march:2+id,cpu:false};
  chronicle(n);
  income(n,g);
  note(s,n,'第一处营地 · '+w.cells[n.capital].name+'。族人自动采食、研习和迁居。');
  return n;
 });
 globalThis.MuHeritage?.init?.(s,w);
 garrison(s,groups);
 return s;
}
function tick(s,w,humanIds=[]){
 if(s.end)return;
 s.time++;
 scars?.tick(s);
 clearBorders(s);
 const groups=regions(s,w);
 for(const n of live(s))n.cpu=!humanIds.includes(n.id);
 const players=[];
 for(const n of live(s)){
  const before=n.stage;
  if(settled(n))produce(s,n,groups[n.id]);
  else develop(s,n,groups[n.id]);
  if(n.stage!==before){seal(s,n);if(!n.cpu)players.push(n)}
  if(n.event&&s.time>=n.event.until)resolve(s,n,0,true);
  dispatch(s,n);
  if(n.cpu)automate(s,w,n,groups[n.id]);
 }
 milestone(s,players);
 globalThis.MuHeritage?.tick?.(s,w);
 colonize(s,w,groups);
 const current=regions(s,w);
 garrison(s,current);
 battles(s,w,current);
 diplomacy(s);
 refresh(s,w);
 finish(s);
}
const storyOptions=acts.map(a=>a.options.map(o=>o.name));
globalThis.MuNation={names,tech,regime,policy,stance,magic,stories,storyOptions,stages,focus,craft,requirements,
 create,tick,reason,act,union,migrate,path,facility,principal,coreTech,ceasefire:clearBorders};
})();
