/* 用 node verify-heroes.js 运行。模拟小型地形，伤害、视野、寻路与状态均走正式战斗逻辑。 */
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
require('./terrain.js');
require('./path.js');
require('./heroes.js');
require('./battle.js');
const {Battle,types}=window.Realm;
const {ids,quests}=window.RealmHeroes;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const loss=v=>v.max-v.hp;

/* 主目标和前排敌人处于疏林，身后的敌人在平原。右边设置一道完整的 16 像素岩墙，
   让墙后的敌人在震地、枪刺等招式的几何范围内，检验技能能否正确排除隔墙目标。 */
const world={
  width:848,height:432,sites:[],reserves:[],guests:[],heroSpots:[],
  starts:[{x:100,y:208},{x:760,y:208}],
  blocked:(x,y)=>x>=320&&x<336,
  terrainAt:(x,y)=>x>=320&&x<336?'rock':x>270?'forest':'grass'
};
function fight(kind,title,check){
  test(types[kind].name+' · '+title,()=>{
    const g=new Battle(world,42),spec=types[kind];
    g.units=[];g.time=1;
    const u=g.spawn(kind,0,280,220),friend=g.spawn('guard',0,292,218);
    const target=g.spawn('guard',1,300,220),front=g.spawn('guard',1,315,220);
    const behind=g.spawn('guard',1,259,220),blocked=g.spawn('guard',1,344,220);
    if(spec.hero){
      assert.ok(ids.includes(kind));
      assert.equal(types[spec.troop].unlock,kind);
      assert.equal(quests[kind].length,2);
      assert.ok(quests[kind].every(row=>row.length===3&&new Set(row).size===3));
    }else{
      assert.equal(types[spec.unlock].troop,kind);
      assert.ok(spec.cost>0&&spec.train>0);
    }
    // 控制出拳时间而不推进周围士兵的自动索敌，避免测试被位置变化或敌方反击干扰。
    function strike(v=target,delay=spec.period){
      g.time+=delay;
      g.strike(u,v);
    }
    const skills=()=>g.fx.filter(f=>f.kind==='skill').map(f=>f.text);
    check({g,u,target,front,behind,blocked,strike,skills});
    assert.deepEqual(skills(),spec.hero?[spec.skill]:[]);
    assert.deepEqual([u.x,u.y],[280,220]);
    for(const v of [friend,blocked]){
      assert.equal(loss(v),0);
      assert.ok(!v.slowUntil&&!v.exposedUntil);
    }
  });
}

fight('liang','三段寸劲换人重算，第三击追加伤害',({u,target,behind,strike,skills})=>{
  strike();strike(behind);strike();strike();
  assert.deepEqual(skills(),[]);
  assert.equal(loss(target),3*u.dmg);
  strike();
  assert.equal(loss(target),4*u.dmg+34);
  assert.equal(loss(behind),u.dmg);
});
fight('adi','震地对群体减速，按地形叠乘且按时解除',({g,u,target,front,behind,strike})=>{
  strike();
  assert.equal(loss(target),u.dmg+16);
  assert.equal(loss(front),16);assert.equal(loss(behind),16);
  near(g.speed(front),types.guard.speed*.85*.70);
  near(g.speed(behind),types.guard.speed*.70);
  strike();assert.equal(loss(front),16);
  g.time+=.6;near(g.speed(front),types.guard.speed*.85);
});
fight('jaden','连续命中同一人第四拳翻倍',({u,target,strike,skills})=>{
  strike();strike();strike();
  assert.deepEqual(skills(),[]);
  assert.equal(loss(target),3*u.dmg);
  strike();assert.equal(loss(target),5*u.dmg);
});
fight('luna','换目标仍可完成第三击回旋扫踢',({u,target,front,behind,strike,skills})=>{
  strike();strike(behind);assert.deepEqual(skills(),[]);
  strike();
  assert.equal(loss(target),2*u.dmg+25);
  assert.equal(loss(front),25);
  assert.equal(loss(behind),u.dmg+25);
});
fight('huomian','正面冲撞叠盾，超出护盾的伤害才扣血',({g,u,target,front,behind,strike})=>{
  strike();
  assert.equal(loss(target),u.dmg);
  assert.equal(loss(front),14);assert.equal(loss(behind),0);
  assert.equal(u.barrier,30);
  g.hit(u,31,1);
  assert.equal(u.barrier,0);assert.equal(loss(u),1);
  strike();assert.equal(u.barrier,0);
});
fight('nalin','铁膝直线破甲并放大后续伤害，超时失效',({g,u,target,front,behind,strike})=>{
  strike();
  near(loss(target),u.dmg*1.18);near(loss(front),20*1.18);
  assert.equal(loss(behind),0);assert.ok(!behind.exposedUntil);
  g.hit(front,10,0);near(loss(front),30*1.18);
  g.time+=2.6;
  g.hit(front,10,0);near(loss(front),30*1.18+10);
});
fight('staff','横扫命中最近的另一名敌人',({u,target,front,behind,strike})=>{
  strike();
  assert.equal(loss(target),u.dmg);
  assert.equal(loss(behind),7);assert.equal(loss(front),0);
});
fight('disc','环刃弹射一次，两次伤害均受疏林减免',({u,target,front,behind,strike})=>{
  strike();
  near(loss(target),u.dmg*.75);near(loss(front),8*.75);
  assert.equal(loss(behind),0);
});
fight('brawler','铁拳中断后从头连打，第三拳重击',({u,target,strike})=>{
  strike();strike();
  strike(target,2.1);assert.equal(loss(target),3*u.dmg);
  strike();strike();assert.equal(loss(target),5*u.dmg+12);
});
fight('scout','远视侦察，停射四秒后首箭再获加成',({g,u,target,strike})=>{
  assert.equal(g.vision(u),260);
  strike();near(loss(target),(u.dmg+8)*.75);
  strike();near(loss(target),(2*u.dmg+8)*.75);
  strike(target,4);near(loss(target),(3*u.dmg+16)*.75);
});
fight('titan','护盾三秒过期，五秒后才能再次获得',({g,u,target,strike})=>{
  strike();assert.equal(u.barrier,14);
  g.hit(u,4,1);assert.equal(u.barrier,10);assert.equal(loss(u),0);
  strike(target,3.1);
  g.hit(u,4,1);assert.equal(loss(u),4);
  strike(target,2);assert.equal(u.barrier,14);
  g.hit(u,4,1);assert.equal(loss(u),4);
});
fight('lancer','长枪贯穿前排，身后与墙外敌人不受伤害',({u,target,front,behind,strike})=>{
  strike();
  assert.equal(loss(target),u.dmg);
  assert.equal(loss(front),11);assert.equal(loss(behind),0);
});
