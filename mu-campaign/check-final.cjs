/* 用 node mu-campaign/check-final.cjs 回放第三战。游戏时钟由真实移动与生产逻辑推进。 */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('./front.js');
require('./final.js');
const {create,tick,order,view,act}=MuFinal;
const copy=s=>JSON.parse(JSON.stringify(s));
const live=s=>s.nations.filter(n=>n.alive).length;
function press(s,k,key){
  const menu=view(s,k),button=menu.actions.find(a=>a.key===key);
  assert.ok(menu.actions.length<=6&&menu.stats.length<=6);
  assert.ok(button&&!button.disabled,k+' '+key+' '+button?.hint);
  assert.ok(act(s,k,key));
}
function run(s,seconds){
  for(let i=0;i<Math.round(seconds*30);i++)tick(s,1/30);
  assert.ok(s.troops.every(x=>Number.isInteger(x)&&x>=0));
  assert.ok(s.columns.every(c=>c.hp>0&&c.hp<=c.max));
  assert.ok(s.nations.every(n=>n.food>=0&&n.sand>=0&&n.labs.length<=2));
}
const aid=s=>{press(s,2,'aid');press(s,9,'aid');};
const merge=s=>{press(s,2,'merge');press(s,9,'merge');};
const lab=(s,k)=>{press(s,3,'lab');press(s,3,k);};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' 与预期 '+b+' 不同');
const peaceful=create(46);
aid(peaceful);press(peaceful,3,'craft');
assert.equal(act(peaceful,2,'aid'),false);
run(peaceful,24);
aid(peaceful);merge(peaceful);press(peaceful,3,'craft');
run(peaceful,11);assert.equal(live(peaceful),3);
run(peaceful,1);
assert.equal(live(peaceful),1);
assert.equal(peaceful.countdown,null);
assert.equal(peaceful.result,null);
assert.equal(peaceful.nations[0].tech.length,6);
for(const [j,title] of ['星辰大海','终极威慑'].entries()){
  const s=copy(peaceful);
  lab(s,'project'+j);press(s,3,'craft');
  run(s,6);press(s,3,'craft');
  run(s,32);assert.equal(s.result,null);
  run(s,1);close(s.elapsed,75);
  assert.equal(s.result.title,title);assert.equal(s.result.won,true);
  assert.equal(s.result.score,10000);assert.equal(s.result.rank,'满分');
  const final=copy(s);
  run(s,1);assert.deepEqual(s,final);
  console.log('通过　和平统一 · '+title+' · 75 秒满分');
}
const choice=copy(peaceful);
lab(choice,'project0');lab(choice,'project1');
run(choice,39);
assert.equal(choice.choose,true);
for(const [j,title] of ['星辰大海','终极威慑'].entries()){
  const s=copy(choice);
  press(s,3,'ending'+j);
  assert.equal(s.result.title,title);
}
console.log('通过　两院并行 · 双工程完成后手选尾声');

const allies=create(45);
aid(allies);press(allies,2,'ally');press(allies,9,'ally');
lab(allies,'field2');lab(allies,'field3');run(allies,18);
lab(allies,'field4');lab(allies,'field5');run(allies,18);
assert.equal(allies.nations[0].tech.length,6);
assert.equal(allies.countdown,null);
assert.equal(live(allies),3);
lab(allies,'project0');
run(allies,35);assert.equal(allies.countdown,null);
run(allies,1);assert.equal(allies.countdown,180);
assert.ok(allies.nations.every(n=>n.tech.length===6));
assert.equal(allies.nations[0].projects.length,0);
run(allies,3);
assert.deepEqual(allies.nations[0].projects,['星辰大海']);
assert.equal(allies.result,null);
run(allies,141);aid(allies);run(allies,24);aid(allies);
close(allies.countdown,12);
const wreck=copy(allies);
run(wreck,12);
assert.equal(wreck.result.title,'行星毁灭');
assert.equal(wreck.result.won,false);
assert.equal(wreck.result.score,undefined);
merge(allies);run(allies,12);
close(allies.elapsed,252);
assert.equal(allies.countdown,null);
assert.equal(allies.result.title,'星辰大海');
assert.equal(allies.result.won,true);
console.log('通过　同盟三国 · 全员到顶才计 180 秒 · 同帧合并优先于毁灭');

/* 玩家训练同时可以调遣部队。分别下令、半途停下、多选集结、合并后回城。 */
const march=create(3);
press(march,3,'recruit');
assert.ok(order(march,[],{x:308,y:180}));
const head=march.columns[0].id;
run(march,1);close(march.columns[0].y,278);
assert.ok(order(march,[head],null));
run(march,1);close(march.columns[0].y,278);
march.selected=0;
assert.ok(order(march,[],{x:300,y:190}));
const join=march.columns.map(c=>c.id);
assert.ok(order(march,join,{x:240,y:240}));
run(march,3);
assert.equal(march.columns.length,1);
assert.equal(march.columns[0].hp,200);
assert.equal(march.troops[3],4);
assert.ok(order(march,[head],3));
run(march,3);
assert.equal(march.columns.length,0);
assert.equal(march.troops[3],6);
console.log('通过　60 像素每秒 · 暂停行军 · 多选改道 · 合流入驻 · 并行训练');

const war=create(46);
press(war,9,'aid');press(war,9,'ally');
for(const k of [3,0,7])press(war,k,'recruit');
run(war,5);
for(const k of [3,0,7]){
  war.selected=k;
  assert.ok(order(war,[],2));
  assert.equal(order(war,[],2),false);
  run(war,0.3);
  assert.ok(order(war,[],2));
}
press(war,3,'fort');
let fighting=false;
for(let i=0;i<15*30;i++){
  tick(war,1/30);
  if(war.columns.some(c=>c.fireAt))fighting=true;
}
assert.ok(fighting);assert.equal(war.owners[2],0);
assert.equal(live(war),3);
assert.ok(war.siege[1]>0&&war.siege[1]<=12);
const replay=copy(war);
run(war,12);run(replay,12);assert.deepEqual(war,replay);
assert.equal(live(war),2);
assert.equal(war.nations[0].tech.length,2);
lab(war,'field2');run(war,6);
assert.equal(war.nations[0].tech.length,3);
const idle=create(7);
run(idle,30);assert.equal(idle.columns.length,0);
run(idle,110);assert.ok(idle.elapsed>=99);
assert.equal(idle.result?.title,'河谷议会陷落');
assert.equal(idle.result.won,false);
assert.equal(idle.result.rank,undefined);
console.log('通过　自动交火 · 围城救援 · 存档复现 · 征服复核 · 首府失守');

/* 种子 3 会出现双方议会相隔不足一秒先后失守。先取得对方议会的一方
   应随领土交接收复首府，原有失守计时不能在统一后继续。 */
const conquest=create(3);
const until=t=>run(conquest,t-conquest.elapsed);
function dispatch(from,to){
  conquest.selected=from;
  assert.ok(order(conquest,[],to));
  run(conquest,1);
}
for(const k of [3,0,7,6]) press(conquest,k,'recruit');
press(conquest,3,'craft');
until(6);
for(const k of [0,3,7,6])dispatch(k,2);
press(conquest,3,'craft');
until(11);press(conquest,7,'recruit');
until(12);press(conquest,3,'fort');
until(13);press(conquest,6,'recruit');
until(17);press(conquest,3,'craft');
until(19);press(conquest,7,'recruit');
until(22);press(conquest,6,'recruit');
until(24);press(conquest,3,'craft');
until(38);assert.equal(live(conquest),2);
lab(conquest,'field2');lab(conquest,'field3');
for(const k of [4,5,7])press(conquest,k,'recruit');
until(45);
for(const k of [2,4,5,6,7])dispatch(k,9);
until(60);
assert.equal(conquest.owners[3],2);
assert.equal(conquest.owners[9],0);
assert.ok(conquest.siege[0]>conquest.siege[2]);
until(84);
assert.equal(conquest.result,null);
assert.equal(live(conquest),1);
assert.equal(conquest.owners[3],0);
assert.equal(conquest.siege[0],null);
lab(conquest,'field4');lab(conquest,'field5');
until(90);lab(conquest,'project0');
until(129);
assert.equal(conquest.result.title,'星辰大海');
assert.equal(conquest.result.score,10000);
console.log('通过　全军事征服 · 双方互占首府 · 兼并解围 · 129 秒满分');

/* 保留真实双工程存档，替换评分所需的军民及供给数据，复现文档中的特定比例。 */
function award(army,people,works,reserve,craftCount,time,prior=army){
  const s=copy(choice),n=s.nations[0];
  s.troops.fill(0);s.troops[0]=army;
  s.pop.fill(0);s.pop[0]=people;
  s.closed=s.closed.map((x,i)=>i<works?0:1);
  s.armyHistory=[prior,prior,army];
  n.crafts=craftCount;n.sand=reserve*2;n.food=1000;s.elapsed=time;
  press(s,3,'ending0');
  return s.result;
}
assert.equal(award(16,97.2,8,24,12,210).score,9313);
assert.equal(award(9,97.2,8,24,12,210).score,8499);
assert.ok(award(10,97.2,8,24,12,210).score>8499);
assert.equal(award(20,53,10,30,15,180).score,8499);
assert.ok(award(20,54,10,30,15,180).score>8499);
assert.equal(award(20,108,10,30,15,180,2).score,8499);
for(const [score,grade,args] of [
  [6999,'勉强及格',[0,0,0,21.78,7,336]],[7000,'及格',[0,0,0,21.84,7,336]],
  [8499,'及格',[10,54,10,14.94,15,336]],[8500,'优良',[10,54,10,15,15,336]],
  [9999,'优良',[20,108,10,29.94,15,180]],[10000,'满分',[20,108,10,30,15,180]]
]){
  const got=award(...args);
  assert.equal(got.score,score);assert.equal(got.rank,grade);
}
console.log('通过　评分示例 · 时间与储备 · 兵力历史 · 人口封顶 · 四档边界');
