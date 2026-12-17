/* 用 node --test verify-loot.js 检查当局养成与招募券。仅替代离屏绘图，沿用正式地图和对战规则。 */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
global.document={createElement:()=>({getContext:()=>({
  fillRect(){},drawImage(){},putImageData(){},
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
})})};
require('./world.js');require('./terrain.js');require('./path.js');require('./heroes.js');require('./battle.js');
const {Battle,types,dist,cap,bounty}=window.Realm;
const seed=1507285629,world=window.createRealmWorld(seed);
const battle=()=>new Battle(world,seed);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);

/* 按正式战局每秒 30 步计时。只推进拾取，避免两方在测试争夺进度时互相击杀。 */
function gather(g,steps){
  for(let i=0;i<steps;i++){
    g.time+=1/30;
    g.gather(1/30);
  }
}
function stand(u,p,dx=0){
  u.x=p.x+dx;u.y=p.y;
}
test('同种子重开复现宝石与招募券，双方都能抵达预告地点',()=>{
  const a=battle(),b=new Battle(window.createRealmWorld(seed),seed);
  assert.deepEqual(a.sites,b.sites);
  assert.deepEqual(a.prize,b.prize);
  assert.ok(a.sites.every(p=>['power','vitality','haste'].includes(p.drop)));
  assert.deepEqual(a.sites.map(p=>p.drop),b.sites.map(p=>p.drop).reverse());
  const p=a.prize;
  assert.ok(p.rare&&p.site&&p.place&&p.opensAt>0);
  assert.equal(p.duration,12);
  assert.equal(p.value,0);
  for(const s of world.starts){
    const end=a.nav.route(s.x,s.y,p.x,p.y).at(-1);
    assert.ok(end&&dist(end,p)<1);
  }
});
test('普通箱独占一秒，强化最近的未满三颗者，满员仍领取金币与比分',()=>{
  const g=battle(),side=g.sides[0],gold=side.gold;
  const far=g.army(0)[0],hero=g.deploy('luna');
  const {max,dmg}=hero;
  hero.hp-=12;
  function collect(drop,offset){
    const chest=g.sites[0];
    chest.drop=drop;
    stand(hero,chest);stand(far,chest,offset);
    gather(g,29);assert.ok(g.sites.includes(chest));
    gather(g,1);assert.ok(!g.sites.includes(chest));
  }
  collect('power',20);
  assert.equal(hero.dmg,dmg+4);
  collect('vitality',20);
  assert.equal(hero.max,max+30);
  assert.equal(hero.hp,max+30-12);
  collect('haste',20);
  close(g.speed(hero),(types.luna.speed+8)*g.ground(hero).speed);
  assert.deepEqual(hero.gems,['power','vitality','haste']);
  assert.deepEqual(far.gems,[]);
  collect('power',20);
  assert.deepEqual(far.gems,['power']);
  collect('power',120);
  assert.equal(hero.dmg,dmg+4);
  assert.equal(hero.gems.length,3);
  assert.equal(side.score,5);
  assert.equal(side.gold,gold+5*bounty);
  const fresh=battle().deploy('luna');
  assert.deepEqual(fresh.gems,[]);
  assert.equal(fresh.dmg,dmg);
});
test('预告期间不可提前占领，人数不加速，双方同圈暂停，独占累计十二秒仅得一券',()=>{
  const g=battle(),p=g.prize,red=g.army(1)[0];
  const before=g.sides.map(s=>[s.score,s.gold]);
  // 公告不依赖队伍是否看得见桥。预告、开放、归属各触发一次，普通操作提示不会冲掉它们。
  assert.ok(g.bulletins.some(b=>b.text.includes(p.place)&&b.text.includes('招募券')));
  g.bulletins.length=0;
  for(const u of g.army(0))stand(u,p);
  g.time=p.opensAt-2;
  gather(g,30);
  assert.equal(p.value,0);
  assert.equal(g.bulletins.length,0);
  g.time=p.opensAt;
  gather(g,90);
  assert.equal(g.bulletins.filter(b=>b.text.includes(p.place)&&b.text.includes('开放')).length,1);
  close(p.value,.25);
  stand(red,p);
  gather(g,120);
  assert.ok(p.contested);
  close(p.value,.25);
  stand(red,p,p.radius+1);
  gather(g,269);
  assert.ok(!p.contested);
  assert.equal(g.sides[0].tickets,0);
  gather(g,1);
  assert.equal(g.prize,null);
  gather(g,30);
  assert.deepEqual(g.sides.map(s=>s.tickets),[1,0]);
  assert.deepEqual(g.sides.map(s=>[s.score,s.gold]),before);
  assert.equal(g.bulletins.filter(b=>b.text.includes('蓝方')&&b.text.includes('招募券')).length,1);
  for(let i=0;i<3600&&!g.prize;i++)gather(g,1);
  assert.ok(g.prize&&g.prize!==p&&g.prize.opensAt>g.time);
  assert.notEqual(g.prize.place,p.place);
  assert.equal(g.prize.value,0);
});
test('空圈清零，阵亡单位不能阻止争夺，换边须重新计时',()=>{
  const g=battle(),p=g.prize,blue=g.army(0)[0],red=g.army(1)[0];
  g.time=p.opensAt;
  stand(blue,p);gather(g,180);close(p.value,.5);
  stand(blue,p,p.radius+1);gather(g,1);
  assert.equal(p.value,0);
  stand(blue,p);gather(g,180);close(p.value,.5);
  stand(red,p);blue.hp=0;
  gather(g,180);
  close(p.value,-.5);
  gather(g,180);
  assert.deepEqual(g.sides.map(s=>s.tickets),[0,1]);
  assert.ok(g.bulletins.some(b=>b.text.includes('红方')&&b.text.includes('招募券')));
});
test('用券只能在己方存活单位附近招募未入队英雄，失败不扣券，成功解锁兵种',()=>{
  const g=battle(),side=g.sides[0],gold=side.gold;
  const ally=g.army(0)[0],enemy=g.army(1)[0];
  assert.ok(!g.redeem(0,'liang',ally));
  side.tickets=2;
  assert.ok(!g.redeem(0,'liang',enemy));
  assert.ok(!g.redeem(0,'guard',ally));
  const dead=g.army(0)[1];dead.hp=0;
  assert.ok(!g.redeem(0,'liang',dead));
  assert.equal(side.tickets,2);
  const u=g.redeem(0,'liang',ally);
  assert.equal(u.team,0);
  assert.equal(u.kind,'liang');
  assert.ok(dist(ally,u)<150&&g.nav.can(u.x,u.y));
  assert.ok(!g.guests.some(v=>v.kind==='liang'));
  assert.ok(side.unlocked.has(types.liang.troop));
  assert.ok(!g.redeem(0,'liang',ally));
  assert.equal(side.tickets,1);
  assert.equal(side.gold,gold);
});
test('训练队列预留人口，满员时券与野外英雄都保留',()=>{
  const g=battle(),side=g.sides[0],ally=g.army(0)[0];
  for(let i=g.army(0).length;i<cap-1;i++)g.spawn('guard',0,ally.x,ally.y);
  assert.ok(g.train(0,'guard'));
  side.tickets=1;
  assert.ok(!g.redeem(0,'adi',ally));
  assert.equal(side.tickets,1);
  assert.ok(g.guests.some(v=>v.kind==='adi'));
  g.cancel(0);
  assert.ok(g.redeem(0,'adi',ally));
  assert.equal(side.tickets,0);
  assert.equal(g.army(0).length,cap);
});
test('电脑自主分兵争券并用券，英雄从双方共享的野外名单移除',()=>{
  const g=battle(),side=g.sides[1],visitors=g.guests.slice();
  // 保留完整的寻路、战斗与电脑决策，只让玩家原地待命，直到首位野外英雄归队。
  for(let i=0;i<90*30&&g.winner===null&&g.guests.length===visitors.length;i++)g.tick(1/30);
  assert.ok(g.bulletins.some(b=>b.text.includes('红方')&&b.text.includes('夺得')));
  assert.ok(g.bulletins.some(b=>b.text.includes('红方')&&b.text.includes('使用招募券')));
  assert.equal(side.tickets,0);
  const taken=visitors.filter(v=>!g.guests.includes(v));
  assert.equal(taken.length,1);
  assert.ok(g.army(1).some(u=>u.kind===taken[0].kind));
  assert.ok(!g.army(0).some(u=>u.kind===taken[0].kind));
  assert.equal(g.recruits,0);
});
test('野外来客已全部入队时停止投放，智者和领骑也能用券招募',()=>{
  const g=battle(),lead=g.army(0)[0];
  g.sides[0].tickets=g.guests.length;
  for(const {kind} of [...g.guests])assert.equal(g.redeem(0,kind,lead).kind,kind);
  assert.equal(g.sides[0].tickets,0);
  assert.equal(g.guests.length,0);
  gather(g,1);
  assert.equal(g.prize,null);
  gather(g,60*30);
  assert.equal(g.prize,null);
});
