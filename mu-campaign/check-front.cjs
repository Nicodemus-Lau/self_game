/* 在 mu-campaign 目录执行 node check-front.cjs。通关只使用界面可发出的实时命令。
   按 30 Hz 推进真实模拟秒，脚本每秒观察一次，给出的时间不依赖绘制帧率。 */
'use strict';
const assert = require('node:assert/strict');
global.window = {};
require('./front.js');
const {create, order, tick, action, count, path, held, ready, workshopStatus, points} = window.MuFront;

function seconds(s, n) {
  for (let i=0; i<n*30 && !s.result; i++) tick(s,1/30);
}
function go(s, i, goal) {
  assert.ok(order(s,[i],goal), '无法下令，种子 '+s.seed+'，分队 '+i+'，时间 '+s.elapsed);
}
function command(s, name, arg) {
  assert.ok(action(s,name,arg), '指令被拒 '+name+'，种子 '+s.seed+'，时间 '+s.elapsed);
}
function victory(s) {
  assert.equal(s.result?.won,true,'未能通关，种子 '+s.seed+'，战报 '+s.logs.join('；'));
  const saved=JSON.stringify(s);
  assert.equal(order(s,[0],3),false);
  tick(s,10);
  assert.equal(JSON.stringify(s),saved);
  return s;
}

/* 矿车与两份刻版分头送达。赤枫空队需先去书院，拿到南村刻版后再经过西渡口。 */
function gates(seed) {
  const s=create(1,seed);
  assert.equal(action(s,'boat'),false);
  assert.equal(action(s,'signal'),false);
  go(s,0,2); // 青锋去北领城。
  go(s,1,6); // 赤枫去书院。
  go(s,2,5); // 雁行去松桥村。
  let picked=false,returned=false,book=false;
  for(let t=0;t<s.limit&&!s.result;t++){
    if(t===6)command(s,'boost');
    if(!picked&&s.cargo[2].carrier===1){
      picked=true;
      go(s,1,7);
    }
    if(!s.ferry&&held(s,7)){
      command(s,'boat');
      assert.equal(action(s,'boat'),false);
      go(s,1,9); // 从西渡口经渡船去南校。
    }
    if(!returned&&s.cargo[0].done){
      returned=true;
      go(s,0,3); // 回河西营接应第一册课本。
    }
    if(!s.signal&&count(s)===13){
      command(s,'signal');
      assert.equal(action(s,'signal'),false);
    }
    if(!book&&s.cargo[3]?.carrier===0){
      book=true;
      go(s,0,5);
      if(s.sand)command(s,'boost');
    }
    seconds(s,1);
  }
  assert.ok(book&&s.cargo.every(c=>c.done));
  return victory(s);
}

/* 默认研究四项工艺，试制选深槽、乙片和东侧石岸，验收后公开，三处持续驻守。 */
function workshops(seed,variant='') {
  const s=create(2,seed);
  go(s,0,2);
  go(s,1,10); // 石室遗址取托架档案。
  go(s,2,5);
  assert.equal(action(s,'try',[0,1]),false);
  assert.equal(action(s,'publish',0),false);
  let picked=false;
  for(let t=0;t<s.limit&&!s.result;t++){
    if(t===6)command(s,'boost');
    if(!picked&&s.cargo[2].carrier===1){picked=true;go(s,1,9)}
    if(variant==='retry'&&t===18){
      command(s,'try',[0,0]);
      assert.equal(action(s,'try',[0,1]),false);
      assert.equal(s.works[0].lock,6);
    }
    if(variant==='leave'&&t===28)go(s,0,{x:1070,y:200});
    if(variant==='leave'&&t===31){
      assert.equal(s.works[0].age,0);
      assert.equal(workshopStatus(s,0),'待驻守');
      go(s,0,2);
    }
    for(let i=0;i<3;i++){
      const status=workshopStatus(s,i);
      if(status==='可试制')command(s,'try',[i,[1,1,0][i]]);
      if(status==='可公开')command(s,'publish',i);
    }
    seconds(s,1);
  }
  assert.ok([3,4,5,6].every(id=>s.tech.includes(id)));
  assert.ok(s.works.every(a=>a.open));
  assert.equal(s.hold,s.holdTime);
  assert.ok(s.elapsed>=107.999);
  return victory(s);
}

/* 单选、编队、自由位置、转向、停步和临时加速必须马上生效。 */
function movement() {
  const s=create(1,0),u=s.squads[1],start={x:u.x,y:u.y};
  go(s,1,{x:524,y:338});
  assert.equal(u.dest,null);
  tick(s,1/30);
  assert.ok(u.x>start.x&&u.x<start.x+3);
  const x=u.x;
  go(s,1,{x:150,y:338});
  tick(s,1/30);
  assert.ok(u.x<x);
  go(s,1,null);
  const stopped=u.x;
  seconds(s,1);
  assert.equal(u.x,stopped);
  s.selected=1;
  command(s,'boost');
  assert.equal(action(s,'boost'),false);
  go(s,1,{x:490,y:338});
  seconds(s,1);
  assert.ok(u.x-stopped>100);
  assert.ok(order(s,[0,1,2],3));
  assert.ok(s.squads.every(a=>a.path.length));
  assert.equal(new Set(s.squads.map(a=>JSON.stringify(a.path.at(-1)))).size,3);
  for(let i=0;i<points.length;i++)for(let j=0;j<points.length;j++){
    if(i!==j)assert.deepEqual(path(s,i,j).at(-1),points[j]);
  }
  assert.ok(path(s,7,8).length>1);
}

/* 独立布置一场近战，检查集火、追击、同步掉血、倒下寄存和重整。 */
function combat() {
  const s=create(1,2),[a,b]=s.squads,e=s.enemies[0];
  Object.assign(e,{x:210,y:144});
  Object.assign(b,{x:155,y:129});
  assert.ok(order(s,[0,1],{enemy:0}));
  seconds(s,1);
  assert.equal(a.target,0);
  assert.equal(b.target,0);
  assert.ok(e.hp<e.max-12);
  assert.ok(a.hp<a.max||b.hp<b.max);
  go(s,1,null);
  assert.equal(b.chase,null);
  a.hp=.01;
  e.target=0;
  e.chase=0;
  seconds(s,1);
  assert.ok(a.down>0&&a.down<=18);
  assert.ok(Number.isInteger(s.cargo[0].at));
  assert.equal(s.cargo[0].carrier,1);
  assert.equal(order(s,[0],3),false);
  seconds(s,18);
  assert.equal(a.down,0);
  assert.equal(a.at,3);
  assert.equal(a.hp,a.max);
}

/* 关卡倒计时独立于玩家输入，研究中途切换保留各项已用秒数。 */
function timing() {
  const s=create(2,3);
  seconds(s,5);
  command(s,'study',4);
  seconds(s,3);
  command(s,'study',3);
  assert.ok(Math.abs(s.studyProgress-5)<1e-6);
  assert.equal(ready(s,null),false);
  const restored=JSON.parse(JSON.stringify(s));
  seconds(s,8);
  seconds(restored,8);
  assert.deepEqual(s,restored);
  for(const chapter of [1,2]){
    const idle=create(chapter,72);
    seconds(idle,idle.limit);
    assert.equal(idle.elapsed,idle.limit);
    assert.equal(idle.result?.won,false);
  }
}

movement();
combat();
timing();
const seeds=[...Array(100).keys(),65535,20261223,4294967295];
const ranges=[[],[]];
for(const seed of seeds){
  ranges[0].push(gates(seed).elapsed);
  ranges[1].push(workshops(seed).elapsed);
}
workshops(3,'retry');
workshops(3,'leave');
for(const [i,list] of ranges.entries()){
  console.log('第'+(i+1)+'战 '+list.length+' 个种子通过，用时 '+Math.min(...list).toFixed(1)+'~'+Math.max(...list).toFixed(1)+' 秒。');
}
console.log('已验证实时下令、中途转向、过桥、集火、追击、接应、复活、研发、验收、超时和读档。');
