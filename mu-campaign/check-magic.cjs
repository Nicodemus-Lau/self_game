/* 运行 node mu-campaign/check-magic.cjs，不依赖浏览器或绘图层。
   固定局面分别走真实战斗、移动、生产、外交与存档逻辑，确认施法实际改变这些结果。 */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('./magic.js');
require('./front.js');
require('./final.js');
const F=MuFront,T=MuFinal,M=MuMagic,posts=F.points;
const close=(got,want)=>assert.ok(Math.abs(got-want)<1e-6,got+' 与预期 '+want+' 不一致');
const copy=s=>JSON.parse(JSON.stringify(s));
const fire=(s,i,p)=>assert.ok(M.cast(s,i,p),M.spells[i].name+'未生效');
const column=(id,owner,x,y,target=null)=>({id,owner,x,y,hp:100,max:100,target,retreat:0,fireAt:null});

/* 三关均可从没有魔力栏的旧档恢复。空放仍消耗魔力，冷却与余量在读档后保留。 */
for(const chapter of [1,2,3]){
  const engine=chapter===3?T:F;
  const s=chapter===3?T.create(13):F.create(chapter,13);
  assert.deepEqual(s.magic,{mana:100,cd:[0,0,0],fields:[]});
  delete s.magic;
  M.init(s);
  assert.equal(M.cast(s,1,{x:-1,y:0}),false);
  assert.equal(M.cast(s,1,{x:0,y:NaN}),false);
  const at={x:0,y:0};
  fire(s,0,at);
  fire(s,1,at);
  assert.match(s.logs.at(-1),/未命中/);
  assert.equal(s.magic.mana,30);
  assert.equal(M.cast(s,0,at),false);
  assert.equal(M.cast(s,2,at),false);
  engine.tick(s,1.3);
  assert.deepEqual(s.magic.fields.map(f=>f.i),[0]);
  engine.tick(s,.7);
  close(s.magic.mana,36);
  fire(s,2,at);
  close(s.magic.mana,1);
  const saved=copy(s);
  M.init(saved);
  assert.deepEqual(saved.magic,s.magic);
  engine.tick(s,6);
  engine.tick(saved,6);
  assert.deepEqual(s.magic,saved.magic);
  assert.deepEqual(s.magic.fields.map(f=>f.i),[2]);
  engine.tick(s,4);
  assert.equal(s.magic.fields.length,0);
  assert.deepEqual(s.magic.cd.slice(0,2),[0,0]);
  engine.tick(s,23);
  close(s.magic.mana,100);
  assert.equal(s.magic.cd[2],0);
  s.result={won:true};
  assert.equal(M.cast(s,1,at),false);
}

/* 晶壁只保护己方，进入范围时生效。背桩盾与强化法阵按比例分别折减。 */
function ambush(chapter,ward,upgrade){
  const s=F.create(chapter,20),u=s.squads[0],e=s.enemies[0];
  Object.assign(e,{x:u.x+65,y:u.y});
  if(upgrade)s.tech.push(10);
  if(ward)fire(s,0,u);
  F.tick(s,1);
  return {loss:u.max-u.hp,incoming:e.max-e.hp};
}
const unguarded=ambush(1,false,false),warded=ambush(1,true,false);
assert.ok(unguarded.loss>0);
close(warded.loss,unguarded.loss*.30);
close(warded.incoming,unguarded.incoming);
close(ambush(2,true,true).loss,unguarded.loss*.20*.75);

/* 同一发雷可同时命中两队。对溃退目标立刻取消追击，残光不会重复扣血。 */
{
  const s=F.create(1,42),[a,b]=s.enemies;
  Object.assign(b,{x:a.x+105,y:a.y,hp:19});
  assert.ok(F.order(s,[0],{enemy:1}));
  fire(s,1,a);
  assert.equal(a.hp,a.max-60);
  assert.equal(b.hp,0);
  assert.ok(b.down>0);
  assert.equal(s.squads[0].chase,null);
  assert.match(s.logs.at(-1),/造成 79 伤害/);
  F.tick(s,1);
  assert.equal(a.hp,a.max-60);
}

/* 共鸣场按实际位置加速。先测试行进中的分队，再验证工坊验收。 */
{
  const s=F.create(1,12),u=s.squads[1],start=u.x;
  fire(s,2,u);
  F.order(s,[1],{x:570,y:u.y});
  F.tick(s,1);
  close(u.x-start,66*1.6);
  F.tick(s,1);
  const x=u.x;
  F.tick(s,.5);
  close(u.x-x,33);
  const w=F.create(2,12);
  w.tech.push(8,11);
  assert.equal(M.power(w,1),80);
  assert.equal(M.power(w,2),90);
  Object.assign(w.squads[0],posts[2],{at:2});
  w.cargo[0].done=true;w.cargo[0].carrier=null;
  w.works[0].tested=true;
  fire(w,2,posts[2]);
  F.tick(w,1);
  close(w.works[0].age,1.9);
}

/* 同盟、援粮停战及已签署合并书的国家都不受落雷伤害。空城须地面部队占领。 */
for(const pact of ['ally','aid','sign','enemy']){
  const s=T.create(7),p=posts[2],n=s.nations[1];
  if(pact==='ally')n.ally=true;
  if(pact==='aid'){n.aid=1;n.lastAid=0}
  if(pact==='sign')n.sign=10;
  s.columns=[column(1,1,p.x,p.y),column(2,0,p.x,p.y)];
  fire(s,1,p);
  const damage=pact==='enemy'?90:0;
  close(s.columns[0].hp,100-damage);
  close(s.columns[1].hp,100);
  close(s.wounds[2],damage);
}
{
  const s=T.create(7),p=posts[2];
  s.nations[0].tech.push('观测');
  s.troops[2]=1;s.wounds[2]=15;
  s.columns=[column(1,1,p.x,p.y)];
  fire(s,1,p);
  assert.equal(s.magic.fields[0].power,120);
  assert.equal(s.columns.length,0);
  assert.equal(s.troops[2],0);
  assert.equal(s.wounds[2],0);
  assert.equal(s.owners[2],1);
  assert.equal(s.siege[1],null);
}

/* 分别核对驻军与野战军受击。野战军靠近时敌军会优先与之交战。 */
for(const mobile of [true,false]){
  const s=T.create(7),p=posts[3];
  s.columns=[column(1,1,p.x+48,p.y,3)];
  if(mobile)s.columns.push(column(2,0,p.x+20,p.y));
  const shield=copy(s);
  shield.nations[0].tech.push('传力');
  fire(shield,0,p);
  T.tick(shield,1);T.tick(s,1);
  const hurt=a=>mobile?100-a.columns[1].hp:a.wounds[3];
  assert.ok(hurt(s)>0);
  close(hurt(shield),hurt(s)*.2);
}

/* 共鸣场只加速场内的研究院和征兵队列，其他据点即使属于同一国家也不受益。 */
{
  const s=T.create(7),p=posts[3];
  for(const [k,id] of [[3,2],[6,3]]){
    assert.ok(T.act(s,k,'recruit'));
    assert.ok(T.act(s,k,'lab'));
    assert.ok(T.act(s,k,'field'+id));
  }
  s.nations[0].tech.push('运输');
  s.columns=[column(1,0,p.x,p.y,{x:550,y:p.y})];
  fire(s,2,p);
  T.tick(s,1);
  close(s.columns[0].x-p.x,60*1.15*1.9);
  close(s.training[3],3.1);
  close(s.training[6],4);
  close(s.nations[0].labs[0].left,16.1);
  close(s.nations[0].labs[1].left,17);
}
console.log('三役施法测试通过，已核对扣费与冷却、存档、护盾、落雷、行军、验收、征兵、科研、外交与占领。');
