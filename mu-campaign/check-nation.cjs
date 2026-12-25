/* 运行 node mu-campaign/check-nation.cjs。使用真实生成的大陆、
   固定一秒步进和正式命令接口，不修改资源、研究、地图或战线。 */
'use strict';
const assert=require('node:assert/strict');
require('./atlas.js');
require('./nation.js');
const N=MuNation,ids=N.names.map((_,i)=>i);
const clone=x=>JSON.parse(JSON.stringify(x));
const create=seed=>{
 const world=MuAtlas.generate(seed);
 return {world,s:N.create(world)};
};
const act=({s,world},id,type,value,extra={})=>{
 const cmd={type,value,...extra};
 const predicted=N.reason(s,world,id,cmd);
 const result=N.act(s,world,id,cmd);
 assert.equal(result,predicted);
 return result;
};
function inspect({world,s}){
 const borders=new Set();
 const armies=ids.map(()=>0),lands=ids.map(()=>0);
 assert.equal(s.owners.length,world.cells.length);
 for(const [k,owner] of s.owners.entries()){
  if(owner===-1){assert.equal(s.garrison[k],0);continue}
  assert.ok(ids.includes(owner));
  assert.ok(Number.isInteger(s.garrison[k])&&s.garrison[k]>=0);
  armies[owner]+=s.garrison[k];lands[owner]++;
 }
 for(const f of s.fronts){
  assert.ok(world.cells[f.from].near.includes(f.to));
  assert.notEqual(f.attacker,f.defender);
  assert.equal(s.nations[f.attacker].stage,2);
  assert.equal(s.nations[f.defender].stage,2);
  assert.ok(!s.alliances?.[f.attacker]?.[f.defender]);
  assert.equal(s.owners[f.from],f.attacker);
  assert.equal(s.owners[f.to],f.defender);
  assert.ok(f.progress>=0&&f.progress<=1&&f.power>=0);
  assert.ok(!borders.has(f.from)&&!borders.has(f.to));
  borders.add(f.from);borders.add(f.to);
 }
 for(const n of s.nations){
  assert.equal(armies[n.id],n.army);
  assert.equal(lands[n.id],n.land);
  if(n.land)assert.equal(s.owners[n.capital],n.id);
  assert.ok(n.funds>=0&&n.people>=0);
  assert.ok(n.food>=0&&n.development>=0&&n.development<=100);
  assert.ok(n.gatherLeft>0&&n.gatherLeft<=n.gatherPeriod);
  assert.ok(Number.isFinite(n.gatherYield)&&Number.isFinite(n.gatherLast));
  if(n.stage<2){
   assert.equal(n.army+n.funds+n.mana+n.tech.length,0);
   assert.equal(n.research,-1);
   assert.ok(!n.cast);
  }
  if(n.settlement){
   const e=n.settlement;
   assert.equal(s.owners[e.from],n.id);
   assert.equal(s.owners[e.to],-1);
   assert.ok(world.cells[e.from].near.includes(e.to));
   assert.ok(e.progress>=0&&e.progress<=1);
   assert.ok(Number.isInteger(e.total)&&e.total>0);
   assert.ok(Number.isInteger(e.remaining)&&e.remaining>=0&&e.remaining<=e.total);
  }
  if(n.craft>=0){assert.equal(n.work[n.craft],n.study);assert.equal(n.research,-1)}
  assert.ok(n.skills.every(i=>N.craft[i].need.every(j=>n.skills.includes(j))));
  assert.ok([n.industry,n.mana,n.support].every(i=>i>=0&&i<=100));
  assert.equal(n.tech.length,new Set(n.tech).size);
  assert.ok(n.tech.every(i=>N.tech[i].need.every(j=>n.tech.includes(j))));
  if(n.research>=0){
   assert.ok(!n.tech.includes(n.research));
   assert.equal(n.progress,n.archive[n.research]);
  }
  if(n.event&&!s.end){
   assert.ok(n.event.until>s.time);
   assert.equal(N.reason(s,world,n.id,{type:'event',eventId:n.event.id,value:0}),'');
  }
 }
 if(s.end?.winner>=0){
  assert.ok(s.owners.every(id=>id===s.end.winner||id===-1));
  const n=s.nations[s.end.winner];
  assert.ok(n.stories.every(k=>k>=0));
  assert.ok(n.tech.includes(10)||n.tech.includes(11));
  assert.deepEqual(s.end.allies,n.members);
  assert.ok(s.end.score>0&&s.end.score<=10000);
  assert.equal(s.end.rank==='满分',s.end.score===10000);
 }
}
function step(g,human=ids){
 const before=g.s.time<260?[...g.s.owners]:null;
 N.tick(g.s,g.world,human);
 if(before)for(const [k,id] of g.s.owners.entries()){
  if(id!==before[k])assert.ok(g.world.cells[k].near.some(j=>before[j]===id),'不可隔空拓荒');
 }
 inspect(g);
}
function loop(g,condition,limit,human=ids){
 while(!condition()&&g.s.time<limit&&!g.s.end)step(g,human);
 assert.ok(condition(),'超过预期模拟时间 '+limit);
}
function defend(g){
 loop(g,()=>g.s.nations.every(n=>n.stage===2),340);
 for(const i of ids)assert.equal(act(g,i,'stance',2),'');
}
function pact(g,lead,k){
 assert.equal(act(g,lead,'offer',k),'');
 assert.equal(act(g,k,'offer',lead,{accept:true}),'');
 inspect(g);
}
/* 首轮结算之前库存不涨。中途调整劳力不能把前几秒的收获取消，
   也不能新开采集周期。旧版在途存档按已走里程补出剩余时间。 */
{
 const g=create(1),{s,world}=g,n=s.nations[0];
 const initial=n.food,estimate=n.gatherYield;
 assert.equal(n.gatherPeriod,8);
 for(let i=1;i<8;i++){
  step(g,[0]);
  assert.equal(n.food,initial);assert.equal(n.gatherLeft,8-i);
  assert.equal(n.settlement.total,28);assert.equal(n.settlement.remaining,28-i);
 }
 assert.equal(n.gatherAt,0);
 step(g,[0]);
 assert.equal(n.gatherAt,8);assert.equal(n.gatherLeft,8);
 assert.equal(n.gatherLast,estimate);
 assert.equal(n.food,Math.round((initial+estimate)*10)/10);
 loop(g,()=>n.land>1,40,[0]);
 assert.equal(s.time,28);
 const times=[],titles=new Set();
 let settledAt=0;
 while(!n.founded&&s.time<340){
  if(n.event&&!titles.has(n.event.title)){
   times.push(n.event.until-27);titles.add(n.event.title);
  }
  step(g,[0]);
  if(n.stage===1&&!settledAt)settledAt=s.time;
 }
 assert.deepEqual(times,[16,55,94,133,172,211,250]);
 assert.ok(settledAt>=112&&settledAt<=128);
 assert.ok(n.founded>=285&&n.founded<=315);
 assert.ok(n.land>=12&&n.land<=18&&n.people>30000&&n.people<50000);
 console.log('通过　8 秒一轮采集、28 秒首块新地、7 次不同议案、'+settledAt+' 秒定居、'+n.founded+' 秒建国');
 const start=create(1),a=start.s.nations[0];
 for(let i=0;i<4;i++)step(start,[0]);
 const {gatherPool,gatherLeft,gatherYield,settlement:{remaining,progress}}=a;
 assert.equal(act(start,0,'focus',1),'');
 assert.equal(a.gatherPool,gatherPool);assert.equal(a.gatherLeft,gatherLeft);
 assert.ok(a.gatherYield<gatherYield&&a.gatherYield>gatherPool);
 assert.equal(a.settlement.progress,progress);assert.ok(a.settlement.remaining<remaining);
 const resumed={world,s:N.migrate(clone(start.s),world)};
 const old=clone(start.s);
 for(const country of old.nations){
  for(const k of ['gatherPeriod','gatherLeft','gatherLast','gatherAt','gatherYield','gatherPool','trail','tutor','birth'])delete country[k];
  delete country.settlement.total;delete country.settlement.remaining;
 }
 const prev=N.migrate(old,world).nations[0];
 assert.equal(prev.food,a.food);assert.equal(prev.study,a.study);assert.equal(prev.development,a.development);
 assert.equal(prev.settlement.progress,a.settlement.progress);
 assert.equal(prev.settlement.remaining,a.settlement.remaining);
 assert.equal(prev.gatherLeft,8);
 for(let i=0;i<42;i++){
  step(start,[0]);step(resumed,[0]);step({world,s:old},[0]);
 }
 assert.deepEqual(resumed.s,start.s);
 console.log('通过　途中改生计不重置里程和采集进度、新旧采集存档兼容');
}
{
 const g=create(1),{s}=g,n=s.nations[0],priorities=[2,2,0,1,1,1];
 assert.equal(act(g,0,'focus',2),'');
 while(!n.founded&&s.time<330){
  step(g,[0]);
  if(n.event&&n.rites<=priorities.length){
   assert.equal(act(g,0,'event',priorities[n.rites-1],{eventId:n.event.id}),'');
  }
 }
 assert.ok(n.stage===2&&n.event?.early);
 assert.equal(n.event.until,277);
 const funds=n.funds;
 assert.equal(act(g,0,'event',1,{eventId:n.event.id}),'');
 assert.equal(n.funds,funds+36);
 console.log('通过　主动加速建国保留原议案的完整决策时间');
}
{
 const g=create(1),{s,world}=g,n=s.nations[0],original=clone(s);
 assert.equal(s.owners.filter(i=>i===-1).length,144);
 assert.ok(s.nations.every(a=>a.stage===0&&a.people===86&&a.land===1));
 assert.deepEqual(s.owners,world.cells.map(c=>c.owner));
 for(const type of ['policy','regime','magic','target','offer','tech','stance']){
  assert.match(act(g,0,type,1),/建国/);
 }
 assert.ok(act(g,0,'craft',3));
 for(const cmd of [null,{},[],{type:'move',value:1},{type:'policy',value:NaN},
  {type:'target',value:0},{type:'magic',value:1.5},{type:'tech',value:11},
  {type:'event',value:2,eventId:0},{type:'regime',value:4},{type:'offer',value:6}]){
  assert.ok(N.act(s,world,0,cmd));
 }
 assert.ok(N.act(s,world,6,{type:'tech',value:0}));
 assert.deepEqual(s,original);
 assert.equal(act(g,0,'craft',1),'');
 assert.equal(act(g,0,'focus',1),'');
 assert.ok(act(g,0,'focus',2));
 loop(g,()=>n.event,20,[0]);
 assert.ok(n.event.early);
 assert.ok(n.food>0&&n.people>86);
 const study=n.study;
 assert.equal(act(g,0,'craft',0),'');
 assert.equal(act(g,0,'craft',1),'');
 assert.equal(n.study,study);
 assert.equal(act(g,0,'event',1,{eventId:n.event.id}),'');
 loop(g,()=>n.stage===1,150,[0]);
 assert.ok(n.land>1&&n.land<13&&n.skills.includes(2));
 assert.ok(act(g,0,'offer',2));
 loop(g,()=>n.stage===2,340,[0]);
 assert.ok(n.founded>=260&&n.food>=40&&n.people>=5000);
 assert.ok(N.craft.every((item,i)=>item.optional||n.skills.includes(i)));
 assert.ok(act(g,0,'focus',2));
 assert.ok(act(g,0,'craft',3));
 console.log('通过　六营地、野地零驻军、沿相邻地拓荒、部落议案、技艺和建国前限制');
 assert.equal(act(g,0,'policy',1),'');
 assert.ok(act(g,0,'policy',3));
 loop(g,()=>n.event,n.founded+35,[0]);
 assert.equal(n.event.story,1);
 assert.ok(s.fronts.length>0);
 assert.ok(n.cast?.magic===1);
 const {until,id}=n.event;
 assert.ok(act(g,0,'event',2,{eventId:id+1}));
 const active=n.research,progress=n.progress;
 assert.equal(act(g,0,'tech',2),'');
 assert.equal(act(g,0,'tech',active),'');
 assert.equal(n.progress,progress);
 loop(g,()=>s.time===until,until,[0]);
 assert.equal(n.stories[0],0);
 assert.ok(act(g,0,'event',1,{eventId:id}));
 const other={world,s:clone(s)};
 for(let i=0;i<130;i++){step(g,[0]);step(other,[0])}
 assert.deepEqual(other.s,s);
 assert.notDeepEqual(s.owners,original.owners);
 const old=clone(s);
 for(const a of old.nations)for(const key of ['stage','food','harvest','development','focus','settlement',
  'craft','skills','study','work','knowledge','shift','founded','rites'])delete a[key];
 const restored=N.migrate(old,world);
 assert.deepEqual(restored.owners,s.owners);
 assert.deepEqual(restored.nations[0].tech,n.tech);
 assert.equal(restored.nations[0].army,n.army);
 assert.ok(restored.nations.every(a=>a.stage===2));
 step({world,s:restored},[0]);
 console.log('通过　指令校验、自动交战、施法、保留研究、议案超时、存档复演');
}
{
 const g=create(4),{s}=g;
 s.alliances=ids.map(()=>ids.map(()=>false));
 loop(g,()=>s.fronts.length>0,390);
 const {attacker:i,defender:j}=s.fronts[0];
 assert.equal(act(g,i,'target',j),'');
 s.alliances[i][j]=s.alliances[j][i]=true;
 N.ceasefire(s);
 assert.equal(s.nations[i].target,-1);
 assert.match(act(g,i,'target',j),/同盟/);
 inspect(g);
 for(let tick=0;tick<30;tick++)step(g,[]);
 pact(g,i,j);
 assert.ok(s.nations[i].members.includes(j));
 console.log('通过　结盟撤线、同盟互不进攻、结盟后可独立决定是否合并');
}
{
 const g=create(33),{s}=g;
 defend(g);
 assert.equal(act(g,0,'offer',1),'');
 assert.ok(act(g,1,'offer',0),'同时发出不能变成让渡');
 assert.equal(act(g,0,'offer',-1),'');
 assert.ok(act(g,1,'offer',0,{accept:true}),'撤回的提案不能再签');
 assert.deepEqual(s.nations.map(n=>n.members),ids.map(id=>[id]));
 pact(g,1,2);pact(g,0,1);
 assert.equal(s.nations[2].merged,0);
 for(const k of [3,4,5])pact(g,0,k);
 assert.ok(act(g,2,'policy',1));
 assert.equal(s.end,null);
 loop(g,()=>s.end,1100);
 assert.equal(s.end.winner,0);
 assert.deepEqual(s.end.allies,ids);
 const saved=clone(s);
 step(g);
 assert.ok(act(g,0,'stance',1));
 assert.deepEqual(saved,s);
 console.log('通过　双向确认、联合体递归并入、共享胜利、统一后终局工程、结算锁定');
}
{
 const g=create(8001),{s}=g;
 defend(g);
 loop(g,()=>s.deadline>0,990);
 assert.equal(s.deadline,s.time+180);
 assert.ok(s.nations.every(n=>N.principal(n)===N.coreTech.length));
 // 封顶状态下所有电脑愿意缔约，断线保留的席位仍不能被自动并入。
 const pausedSeat={world:g.world,s:clone(s)},seat=pausedSeat.s.nations[1];
 seat.reserved=true;
 assert.equal(act(pausedSeat,0,'offer',1),'');
 for(let i=0;i<13;i++)step(pausedSeat,[0,2,3,4,5]);
 assert.ok(seat.cpu&&seat.land>0);
 assert.match(N.union(pausedSeat.s,0,1),/本人确认/);
 seat.reserved=false;
 step(pausedSeat,[0,2,3,4,5]);
 assert.equal(seat.merged,0);
 const alternative={world:g.world,s:clone(s)};
 loop(g,()=>s.end,1200);
 assert.equal(s.end.winner,-1);
 assert.equal(s.time,s.deadline);
 loop(alternative,()=>alternative.s.time===s.deadline-1,1200);
 for(const k of [1,2,3,4,5])pact(alternative,0,k);
 step(alternative);
 assert.equal(alternative.s.end.winner,0);
 assert.equal(alternative.s.deadline,0);
 console.log('通过　保留席位不代签、科技全满、毁灭计时、截止前一秒统一');
}
/* 远期目标按依赖顺序推进。技艺与国家项目共享同一研究席位；
   切换、取消、关闭游戏再读档都保留已投入的研究点。 */
{
 const g=create(1),{s,world}=g,n=s.nations[3];
 assert.deepEqual(N.path(n,'craft',6),[1,6]);
 assert.match(act(g,3,'planCraft',5),/定居/);
 assert.match(act(g,3,'planTech',10),/建国/);
 assert.ok(act(g,3,'planCraft',88));
 assert.equal(act(g,3,'planCraft',6),'');
 loop(g,()=>n.craft===6,55,[3]);
 assert.ok(n.skillAt[1]===s.time);
 step(g,[3]);
 const partial=n.study;
 assert.ok(partial>0);
 assert.equal(act(g,3,'planCraft',-1),'');
 assert.equal(n.craft,0);
 assert.equal(act(g,3,'planCraft',6),'');
 assert.equal(n.study,partial);
 loop(g,()=>n.skills.includes(6),100,[3]);
 assert.equal(n.skillAt[6],s.time);
 assert.equal(n.craftGoal,-1);
 assert.deepEqual(s.firsts,[]);
 loop(g,()=>n.founded,380,[3]);
 assert.deepEqual(n.stageAt,[0,n.reports[0].at,n.founded]);
 assert.deepEqual(s.firsts.map(a=>[a.stage,a.at,a.id]),n.reports.map(a=>[a.stage,a.at,3]));
 assert.ok(s.nations.some(country=>country.stageAt[1]<n.stageAt[1]),'电脑更早定居，公告仍归真人');
 for(const r of n.reports){
  assert.equal(r.dimensions.length,5);
  assert.equal(r.score,r.dimensions.reduce((sum,d)=>sum+d.score,0));
  assert.ok(r.dimensions.every(d=>d.score>=0&&d.score<=d.max&&d.detail));
  assert.equal(r.rate,{'满分':12,'优良':8,'及格':5,'勉强及格':2}[r.rank]);
 }
 assert.ok(!n.skills.includes(7));
 assert.match(act(g,3,'planTech',12),/图纸/);
 assert.match(N.facility(n,'tech',10),/联产总院/);
 const order=N.path(n,'tech',10);
 assert.ok(order.length>5&&order.at(-1)===10);
 assert.equal(new Set(order).size,order.length);
 assert.equal(act(g,3,'planTech',10),'');
 loop(g,()=>n.tech.length===1,n.founded+50,[3]);
 assert.ok(n.techAt[0]===s.time);
 assert.equal(n.research,order[1]);
 step(g,[3]);
 const previous=n.progress;
 assert.ok(previous>0);
 assert.equal(act(g,3,'planCraft',7),'');
 assert.equal(n.research,-1);
 step(g,[3]);
 assert.equal(n.archive[order[1]],previous);
 const started=n.study;
 assert.equal(act(g,3,'planTech',10),'');
 assert.equal(n.progress,previous);
 step(g,[3]);
 assert.equal(n.work[7],started);
 assert.equal(act(g,3,'planCraft',7),'');
 const resumed={world,s:N.migrate(clone(s),world)};
 for(let i=0;i<18;i++){step(g,[3]);step(resumed,[3])}
 assert.deepEqual(resumed.s,s);
 assert.ok(n.skills.includes(7)&&n.research>=0&&n.craft===-1);
 assert.equal(s.firsts.length,2);
 const old=clone(s);
 delete old.firsts;
 for(const country of old.nations){
  for(const k of ['reports','review','stageAt','skillAt','techAt','craftGoal','techGoal'])delete country[k];
  country.archive.length=N.coreTech.length;
 }
 const restored=N.migrate(old,world).nations[3];
 assert.equal(restored.archive.length,N.tech.length);
 assert.equal(restored.techAt[0],0);
 assert.equal(restored.techAt[12],null);
 assert.deepEqual(restored.reports,[]);
 // 两套存档只有本时代的评语不同，核对后续数值确实应用了当前档位。
 assert.ok(n.science>restored.science);
 assert.ok(Math.abs(n.science/restored.science-1-n.reports[1].rate/100)<.01);
 console.log('通过　纺织与舟楫支线、跨类切换保留进度、规划先修、真实玩家公告、时代追溯与加成');
}
{
 const g=create(2);
 loop(g,()=>g.s.nations.every(n=>n.stage===2),380,[]);
 assert.deepEqual(g.s.firsts,[]);
 assert.ok(g.s.nations.every(n=>n.reports.length===2));
 const j=create(1);
 loop(j,()=>j.s.nations.every(n=>n.stage===2),350);
 assert.deepEqual(j.s.firsts.map(r=>r.stage),[1,2]);
 for(const r of j.s.firsts){
  const expected=j.s.nations.map(n=>({id:n.id,...n.reports[r.stage-1]}))
   .sort((a,b)=>a.at-b.at||b.score-a.score||a.id-b.id)[0];
  assert.equal(r.id,expected.id);
 }
 console.log('通过　纯电脑无公告，多人同秒突破按评分和席位唯一结算');
}
/* 用一份可释读的图纸隔离考古模块，检查模拟层的交接。
   技艺、正式研究、时代分数和民心全由正常的命令和时间推进获得。 */
{
 const previous=globalThis.MuHeritage;
 const choices=[];
 globalThis.MuHeritage={
  init(s){for(const n of s.nations)n.heritage??={elapsed:0}},
  tick(s){for(const n of s.nations)n.heritage.elapsed++},
  decision(s,n,e,k,automatic){if(n.id===0&&!automatic)choices.push(e.options[k].name)},
  reason(s,w,id,cmd){return cmd.value===1?'':'没有这张图纸'},
  act(s,w,id){Object.assign(s.nations[id].heritage,{blueprint:true,insight:5})}
 };
 try{
  const g=create(1),n=g.s.nations[0];
  assert.equal(act(g,0,'planCraft',6),'');
  const priorities=[2,2,0,0,0,2,2];
  while(!n.founded&&g.s.time<390){
   step(g,[0]);
   if(n.event)assert.equal(act(g,0,'event',priorities[n.rites-1]??0,{eventId:n.event.id}),'');
  }
  assert.ok(choices.length>=7);
  assert.deepEqual(n.reports.map(r=>r.score),[10000,10000]);
  assert.deepEqual(n.reports.map(r=>r.rate),[12,12]);
  assert.equal(g.s.time,n.heritage.elapsed);
  assert.match(act(g,0,'planTech',12),/图纸/);
  assert.match(act(g,0,'interpret',0),/没有/);
  const base=n.science;
  assert.equal(act(g,0,'interpret',1),'');
  assert.ok(Math.abs(n.science/base-1.17/1.12)<.01);
  assert.equal(act(g,0,'planTech',12),'');
  assert.deepEqual(N.path(n,'tech',12),[0,1,5,12]);
  loop(g,()=>n.tech.includes(12),n.founded+190,[0]);
  assert.equal(n.techAt[12],g.s.time);
  assert.equal(N.principal(n),n.tech.length-1);
  assert.equal(n.techGoal,-1);
  console.log('通过　两时代主动决策可达满分、考古加成、图纸与工艺解锁失落织机');
 }finally{
  if(previous)globalThis.MuHeritage=previous;
  else delete globalThis.MuHeritage;
 }
}
/* 同一种子下重放两套决策。和平路线靠产业和联合，军事路线先扩大
   生产，再以制宪决策发动总攻，二者均不下达任何地块或单位命令。 */
for(const peaceful of [true,false]){
 const g=create(1),{s}=g,n=s.nations[0];
 const choose=(type,value,extra)=>act(g,0,type,value,extra);
 let previous=0,adopted=false,crystal=false;
 while(!s.end&&s.time<1150){
  step(g,[0]);
  if(s.end)break;
  if(n.stage<2)continue;
  if(!previous)previous=n.founded;
  if(n.event){
   assert.ok(s.time-previous>=26&&s.time-previous<=32);
   previous=s.time;
   const pick=peaceful?(n.event.story===2?2:0):([1,3].includes(n.event.story)?1:0);
   assert.equal(choose('event',pick,{eventId:n.event.id}),'');
  }
  if(s.time===n.founded){
   assert.equal(choose('planTech',peaceful?10:11),'');
   choose('regime',3);choose('stance',2);choose('policy',1);
  }
  if(peaceful){
   if(n.industry>=50)choose('policy',2);
   if(n.offer<0){
    const rival=s.nations.filter(k=>k.land&&k!==n).sort((a,b)=>
      a.land-b.land+100*((a.regime===2)-(b.regime===2)))[0];
    if(rival)choose('offer',rival.id);
   }
  }else{
   if(n.industry>=60)choose('policy',4);
   if(n.industry>=65)choose('regime',4);
   if(n.stories[2]===1){
    choose('policy',3);choose('stance',1);choose('magic',3);
   }
   adopted||=n.regime===4;
   crystal||=n.cast?.magic===3;
  }
 }
 assert.equal(s.end.winner,0);
 assert.deepEqual([...s.end.allies].sort((a,b)=>a-b),peaceful?ids:[0]);
 if(!peaceful)assert.ok(adopted&&crystal);
 console.log('通过　'+(peaceful?'外交统一':'生产力解锁共产国际、前线自动施法、征服统一')+' · '+s.time+' 秒');
}
for(let seed=1;seed<=12;seed++){
 const g=create(seed);
 loop(g,()=>g.s.end,1200,[]);
 // 保留国政与战线原有的体积上限。战损按地块单独核算，禁止把逐帧模型或无限历史写入快照。
 const {scars,...base}=g.s;
 assert.ok(JSON.stringify(base).length<24000);
 assert.ok(Object.keys(scars).length<=g.world.cells.length);
 for(const r of Object.values(scars)){
  assert.ok(r.casualties.length<=6);
  assert.ok(JSON.stringify(r).length<480+r.casualties.length*160);
 }
 assert.ok(require('node:zlib').gzipSync(JSON.stringify(g.s),{level:1}).length<24000);
}
console.log('通过　12 个随机大陆全程自动推演，战线、首都与军队总数一致');
