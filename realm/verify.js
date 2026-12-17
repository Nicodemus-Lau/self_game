/* 用 node verify.js 运行，无需安装依赖。模拟绘图接口，地图生成、寻路和对战都使用正式逻辑。 */
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
global.window={};
global.document={createElement:()=>({getContext:()=>({
  fillRect(){},drawImage(){},putImageData(){},
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
})})};
require('./world.js');require('./terrain.js');require('./path.js');require('./heroes.js');require('./battle.js');
const {Battle,dist,types,campRange,bounty}=window.Realm;
const world=window.createRealmWorld(42);
function tick(game,seconds,control){
  for(let t=0;t<seconds*30&&game.winner===null;t++)game.tick(1/30,control);
}
function quiet(){
  const g=new Battle(world,42);
  g.ai=()=>{};
  return g;
}
/* 营地和拾取测试每队只留一人，避免队友仍在驻守或对手全灭导致提前结算。 */
function pair(start=world.starts[0]){
  const g=quiet();
  g.units=[];
  const ally=g.spawn('guard',0,start.x,start.y);
  const rival=g.spawn('guard',1,world.starts[1].x,world.starts[1].y);
  g.command([rival],'hold');
  return {g,ally,rival,side:g.sides[0]};
}
function checkResult(g,winner){
  assert.equal(g.winner,winner);
  const finish=g.time,scores=g.sides.map(s=>s.score);
  g.tick(1/30);
  assert.equal(g.time,finish);
  assert.deepEqual(g.sides.map(s=>s.score),scores);
}
test('手动与自动行军都按所在格变速，双方适用同一组倍率',()=>{
  const g=quiet();
  const speeds={road:1.30,grass:1,marsh:.65,hill:.9,forest:.85};
  for(const [key,ratio] of Object.entries(speeds)){
    const row=[];
    for(let y=8;y<world.height&&!row.length;y+=16)for(let x=8;x<world.width;x+=16){
      if(world.terrainAt(x,y)===key){row.push(x,y);break}
    }
    assert.equal(row.length,2);
    const [x,y]=row;
    for(const team of [0,1]){
      const unit=g.spawn('guard',team,x,y),expect=types.guard.speed*.1*ratio;
      g.steer(unit,1,0,.1);
      assert.ok(Math.abs(unit.x-x-expect)<1e-6);
      g.command([unit],'move',{x:x-7,y});
      g.move(unit,.1);
      assert.ok(Math.abs(unit.x-x)<1e-6);
      assert.equal(g.vision(unit),153*(key==='hill'?1.25:1));
    }
  }
});
test('疏林只减免远程伤害，法术溅射逐人判定掩护',()=>{
  const g=quiet();
  // 固定前后两排的地形边界，避免地图种子改变英雄交手的几何关系。
  g.world={...world,terrainAt:(x,y)=>y>=1024?'forest':'grass'};
  g.units=[];
  const archer=g.spawn('archer',0,320,1008),target=g.spawn('guard',1,400,1032);
  const exposed=g.spawn('guard',1,400,1012),covered=g.spawn('guard',1,420,1032);
  g.strike(archer,target);assert.equal(target.max-target.hp,12);
  const fighter=g.spawn('guard',0,380,1032);
  g.strike(fighter,target);assert.equal(target.max-target.hp,12+fighter.dmg);
  const mage=g.spawn('mage',0,330,1032);
  g.strike(mage,target);assert.equal(target.max-target.hp,12+fighter.dmg+mage.dmg*.75);
  assert.equal(exposed.max-exposed.hp,12);assert.equal(covered.max-covered.hp,9);
});
test('种子 1507285629 的路网连通五个渡口，地形判定与障碍一致',()=>{
  const map=window.createRealmWorld(1507285629),cols=map.width/16,rows=map.height/16;
  const roads=new Set(),kinds=new Set();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=i*16+8,y=j*16+8,t=map.terrainAt(x,y);
    kinds.add(t);
    assert.equal(map.blocked(x,y),window.RealmTerrain.rules[t].speed===0);
    if(t==='road')roads.add(j*cols+i);
  }
  assert.equal(kinds.size,7);
  const key=p=>Math.floor(p.y/16)*cols+Math.floor(p.x/16);
  for(const p of [...map.bridges,...map.guests,...map.sites])assert.ok(roads.has(key(p)));
  const queue=[key(map.bridges[2])];roads.delete(queue[0]);
  for(const i of queue)for(const n of [i+1,i-1,i-cols,i+cols]){
    if(Math.abs(n%cols-i%cols)<=1&&roads.delete(n))queue.push(n);
  }
  assert.equal(roads.size,0);
});
test('五倍面积地形可重现，五桥与补给点均可达',()=>{
  assert.equal(world.width*world.height,1536*896*5);
  assert.equal(world.bridges.length,5);
  const other=window.createRealmWorld(42);
  for(const key of ['starts','sites','reserves','guests','heroSpots','bridges']){
    assert.ok(world[key].length>0);
    assert.deepEqual(other[key],world[key]);
  }
  assert.notDeepEqual(window.createRealmWorld(1307).sites,world.sites);
  const nav=window.createNavigator(world);
  for(const {x} of world.starts){
    const y=world.height/2;
    assert.ok(nav.can(x,y));
    assert.deepEqual(nav.route(x-55,y,x+55,y).at(-1),{x:x+55,y});
  }
  const origin=world.starts[0];
  for(const p of [world.starts[1],...world.sites,...world.reserves,...world.guests,...world.heroSpots,...world.bridges]){
    const route=nav.route(origin.x,origin.y,p.x,p.y);
    assert.ok(dist(route.at(-1),p)<1);
    for(const point of route)assert(nav.can(point.x,point.y));
  }
});
test('所有初始士兵和八位英雄均可单独操控，同伴不受影响',()=>{
  const g=quiet();
  for(const guest of [...g.guests]){
    g.encounter=guest;
    assert(g.hire('answer',guest.correct));
  }
  assert.equal(g.guests.length,0);
  const army=g.army(0);
  assert.equal(army.length,17);
  g.command(g.army(1),'hold');
  g.command(army,'hold');
  for(const u of army){
    const before=army.map(v=>[v.x,v.y]);
    tick(g,.1,{ids:new Set([u.id]),x:1,y:0});
    army.forEach((v,i)=>{
      if(u===v)assert(v.x>before[i][0],v.kind);
      else assert.deepEqual([v.x,v.y],before[i]);
    });
    g.command([u],'hold');
  }
});
test('旧擂台六人各出现一次，可以择一免费领队或在野外结识',()=>{
  const g=quiet(),ids=window.RealmHeroes.ids;
  assert.deepEqual(ids,['liang','adi','jaden','luna','huomian','nalin']);
  assert.deepEqual(g.guests.map(p=>p.kind).sort(),[...ids,'seer','rider'].sort());
  assert.deepEqual(g.guests,quiet().guests);
  assert(!g.deploy('seer'));
  const u=g.deploy('liang');
  assert.ok(u&&u.team===0);assert.equal(g.sides[0].gold,160);
  assert.equal(g.guests.length,7);assert(!g.guests.some(p=>p.kind==='liang'));
  assert(!g.deploy('adi'));
  tick(g,1);
  const v=g.guests.find(p=>p.kind==='adi');
  g.encounter=v;
  assert(g.hire('trade'));assert.equal(g.sides[0].gold,60);
  assert.deepEqual([...g.sides[0].unlocked],['staff','disc']);
  const other=quiet();tick(other,1);assert(!other.deploy('liang'));
});
test('专属兵种只在英雄加入后解锁，可训练、退款、控制，重开时清空',()=>{
  const g=quiet(),side=g.sides[0];
  for(const id of window.RealmHeroes.ids){
    const kind=types[id].troop;
    assert.equal(types[kind].unlock,id);
    assert(!g.train(0,id));assert(!g.train(0,kind));
    g.encounter=g.guests.find(p=>p.kind===id);
    const ally=g.hire('answer',g.encounter.correct);
    assert.equal(ally.kind,id);assert.ok(side.unlocked.has(kind));
    assert(!g.train(1,kind));assert(g.train(0,kind));
    g.cancel(0);assert.equal(side.gold,160);assert(g.train(0,kind));
    g.toggleCamp(0,[ally]);tick(g,types[kind].train+.1);
    const soldier=g.army(0).find(u=>u.kind===kind);
    assert.ok(soldier);assert.equal(side.gold,160-types[kind].cost);
    assert.equal(side.queue.length,0);
    g.command([soldier],'hold');assert.equal(soldier.order,'hold');
    g.toggleCamp(0,[ally]);side.gold=160;
  }
  assert.equal(side.unlocked.size,6);assert.equal(quiet().sides[0].unlocked.size,0);
});
test('重新派遣一名队员不会篡改其他人的分队命令',()=>{
  const g=quiet(),army=g.army(0);
  g.command(army,'move',world.bridges[1]);
  const goals=army.map(u=>({...u.goal}));
  assert.equal(new Set(goals.map(p=>JSON.stringify(p))).size,9);
  g.command([army[0]],'hold');
  tick(g,1);
  assert.equal(army[0].order,'hold');
  for(let i=1;i<army.length;i++)assert.deepEqual(army[i].goal,goals[i]);
});
test('进攻移动击败途中敌人后继续抵达目标',()=>{
  const y=world.height/2;
  const {g,ally}=pair({x:335,y}),enemy=g.spawn('guard',1,368,y);
  enemy.hp=1;
  const end=g.nav.nearest(600,y);
  g.command([ally],'advance',end);
  tick(g,10);
  assert.equal(enemy.hp,0);assert.ok(dist(ally,end)<2);
});
test('行军预排扣费、取消退款，免费扎营开训，撤营暂停，异地复营续训',()=>{
  const {g,ally,side}=pair();
  assert.ok(g.sides.every(s=>s.camp===null));
  const gold=side.gold;
  assert(g.train(0,'archer'));
  assert.equal(side.gold,gold-types.archer.cost);
  g.cancel(0);
  assert.equal(side.gold,gold);
  assert(g.train(0,'mage'));
  tick(g,6);
  assert.equal(side.queue[0].left,types.mage.train);
  const before=side.gold;
  g.toggleCamp(0,[ally]);
  const first=side.camp;
  assert.ok(first&&dist(first,ally)<campRange);
  assert.equal(side.gold,before);
  assert.equal(g.army(0).length,1);
  tick(g,1);
  const left=side.queue[0].left;
  assert.ok(left>0&&left<types.mage.train);
  g.toggleCamp(0,[ally]);
  assert.equal(side.camp,null);
  g.command([ally],'move',{x:660,y:world.height/2});
  tick(g,10);
  assert.equal(side.queue[0].left,left);
  g.toggleCamp(0,[ally]);
  const second=side.camp;
  assert.ok(second&&dist(first,second)>2*campRange);
  tick(g,left+.1);
  assert.equal(side.queue.length,0);
  assert.equal(g.army(0).length,2);
  const mage=g.army(0).find(u=>u.kind==='mage');
  assert.ok(mage&&dist(mage,second)<campRange);
});
test('行军中扎营会召回选中的队尾，未选中的斥候继续赶路',()=>{
  const g=quiet(),[scout,...party]=g.army(0),rear=party.at(-1);
  Object.assign(rear,g.nav.nearest(195,world.height/2));
  g.command([scout,...party],'move',world.bridges[1]);
  const destination=scout.goal;
  g.toggleCamp(0,party);
  const camp=g.sides[0].camp;
  assert.ok(dist(rear,camp)>campRange&&rear.path.length);
  tick(g,5);
  assert.equal(scout.goal,destination);
  assert.ok(scout.x>500);
  for(const u of party)assert.ok(dist(u,camp)<=campRange);
  g.toggleCamp(0,party);
  tick(g,.1);
  assert.ok(party.every(u=>u.order!=='rest'));
});
test('营地仅能由己方队员建立，不阻挡通行也不独立攻击',()=>{
  const {g,ally,rival,side}=pair();
  assert.equal(g.toggleCamp(0,[rival]),false);
  assert.equal(side.camp,null);
  g.toggleCamp(0,[ally]);
  const camp=side.camp;
  assert.ok(g.nav.can(camp.x,camp.y));
  assert.ok(!g.units.includes(camp));
  // 两位盾卫都原地驻守且超出近战范围，观察营具本身是否会造成伤害。
  const visitor=g.spawn('guard',1,camp.x,camp.y);
  assert.ok(dist(ally,visitor)>types.guard.reach);
  g.command([visitor],'hold');
  tick(g,4);
  assert.equal(visitor.hp,visitor.max);
});
test('营内脱战持续恢复，离开后自动收营，空营不生产',()=>{
  const {g,ally,side}=pair();
  g.hit(ally,ally.hp-10,1);
  g.toggleCamp(0,[ally]);
  tick(g,2);
  assert.equal(ally.hp,10);
  tick(g,4);
  const healed=ally.hp;
  assert.ok(healed>10);
  tick(g,2);
  assert.ok(ally.hp>healed&&ally.hp<=ally.max);
  assert(g.train(0,'mage'));
  g.command([ally],'move',{x:660,y:world.height/2});
  tick(g,10);
  assert.equal(side.camp,null);
  assert.equal(g.army(0).length,1);
  const pause=side.queue[0].left;
  tick(g,6);
  assert.equal(side.queue[0].left,pause);
});
test('物资短暂停留后只结算一次，冷却结束后换点刷新',()=>{
  const {g,side}=pair(world.sites[0]);
  const initial=g.sites.map(p=>({x:p.x,y:p.y}));
  const chest=g.sites[0],before=side.gold;
  tick(g,.3);
  assert.ok(chest.value>0&&chest.value<1);
  assert.equal(side.score,0);
  tick(g,1.2);
  assert.equal(side.score,1);
  assert.equal(side.gold,before+bounty);
  assert.equal(g.sites.length,initial.length-1);
  assert(!g.sites.includes(chest));
  tick(g,22);
  assert.equal(side.score,1);
  assert.equal(side.gold,before+bounty);
  assert.equal(g.sites.length,initial.length-1);
  tick(g,3);
  assert.equal(g.sites.length,initial.length);
  assert.ok(g.sites.some(p=>initial.every(q=>dist(p,q)>0)&&g.nav.can(p.x,p.y)));
});
test('双方同抢清除进度，独自留守的一方重新计时取箱',()=>{
  const {g,ally}=pair(world.sites[0]),chest=g.sites[0];
  g.command([ally],'hold');
  tick(g,.5);
  assert.ok(chest.value>0);
  const enemy=g.spawn('guard',1,chest.x+30,chest.y);
  g.command([enemy],'hold');
  tick(g,2);
  assert.equal(chest.value,0);
  assert.deepEqual(g.sides.map(s=>s.score),[0,0]);
  g.command([ally],'move',world.starts[0]);
  tick(g,1.2);
  assert.ok(chest.value<0&&chest.value>-1);
  tick(g,1);
  assert.deepEqual(g.sides.map(s=>s.score),[0,1]);
});
test('来客答错后仍可支付金币，且同一人只能招募一次',()=>{
  const g=quiet(),guest=g.guests[0];
  g.encounter=guest;
  assert(!g.hire('answer',1-guest.correct));
  assert(!g.hire('answer',guest.correct));
  assert(g.hire('trade'));assert.equal(g.sides[0].gold,60);
  assert(!g.hire('trade'));assert.equal(g.army(0).length,10);
});
test('分派队员争夺补给，正常人机对局率先收集八箱胜出',()=>{
  const g=new Battle(world,42),targets=new Map();
  assert.equal(g.goal,8);
  // 每秒把尚无人认领的箱子分给最近的空闲队员。对手完全自主，双方都用正式规则。
  let sawCamp=false;
  for(let i=0;i<180&&g.winner===null;i++){
    const army=g.army(0);
    const unclaimed=g.sites.filter(s=>!army.some(u=>targets.get(u)===s));
    const free=army.filter(u=>!g.sites.includes(targets.get(u)));
    for(const chest of unclaimed){
      if(!free.length)break;
      free.sort((a,b)=>dist(a,chest)-dist(b,chest));
      const runner=free.shift();
      g.command([runner],'move',chest);
      targets.set(runner,chest);
    }
    tick(g,1);
    if(g.sides[1].camp)sawCamp=true;
  }
  assert.ok(sawCamp);
  assert.equal(g.ending,'supply');
  assert.equal(g.sides[0].score,8);
  assert.ok(g.sides[1].score>0&&g.sides[1].score<8);
  assert.ok(g.army(1).length);
  checkResult(g,0);
});
test('全军阵亡立即收营并结算，排队中的援军不能延迟终局',()=>{
  const {g,ally,side}=pair();
  g.toggleCamp(0,[ally]);
  assert.ok(side.camp);
  assert(g.train(0,'guard'));
  ally.hp=1;
  g.spawn('guard',1,ally.x+21,ally.y);
  tick(g,2);
  assert.equal(g.army(0).length,0);
  assert.equal(g.ending,'elimination');
  assert.equal(side.camp,null);
  assert.equal(g.sides[1].score,0);
  checkResult(g,1);
});
test('正常对局不下令时，电脑自行争夺物资直至我方失败',()=>{
  const g=new Battle(world,42);
  tick(g,300);
  assert.ok(g.sides[1].score>0);
  assert.ok(g.sides[1].score===8||!g.army(0).length);
  checkResult(g,1);
});
