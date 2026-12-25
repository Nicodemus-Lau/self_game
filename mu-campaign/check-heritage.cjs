/* 从公开指令发掘九处遗址，途中往返 JSON 存档。使用实际浏览器版史料，
   避免孤立模拟测试在图纸已丢失或资料过早揭露时仍报告成功。 */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
for(const file of ['atlas','heritage','nation','chronicle','insignia','chamber','annals','insights'])require('./'+file+'.js');
const N=MuNation,world=MuAtlas.generate(1);
let s=N.create(world);
const g={get s(){return s},world,get n(){return s.nations[0]},me:0};
const command=(type,value)=>N.act(s,world,g.me,{type,value});
const tick=()=>N.tick(s,world,[0]);
function until(predicate){
 const limit=s.time+650;
 while(!predicate()&&s.time<limit&&!s.end)tick();
 assert.ok(predicate(),'未达到预期进度 '+s.time);
}
function resume(){
 const saved=JSON.stringify(s),rng=s.rng,sites=s.sites.slice();
 s=N.migrate(JSON.parse(saved),world);
 assert.equal(s.rng,rng);assert.deepEqual(s.sites,sites);
}
assert.equal(new Set(s.sites).size,MuLore.relics.length);
assert.deepEqual(s.sites,N.create(world).sites);
assert.notDeepEqual(s.sites,N.create(MuAtlas.generate(701)).sites);
assert.equal(command('planCraft',6),'');
assert.equal(g.n.craft,1);
assert.ok(command('dig',-1));assert.ok(command('interpret',0));
for(let i=0;i<9;i++){
 const q=MuHeritage.quote(s,g.n,i);
 until(()=>g.n[q.key]>=q.amount);
 assert.doesNotMatch(MuAnnals.evidence(g),/准予执行/);
 assert.equal(command('dig',i),'');
 assert.ok(command('dig',(i+1)%9));
 const end=g.n.heritage.expedition.until;
 tick();resume();until(()=>s.time===end-1);
 assert.equal(g.n.heritage.finds[i],null);
 tick();assert.equal(g.n.heritage.finds[i].choice,-1);
 assert.ok(MuInsights.relic(g,i).includes(MuLore.relics[i].text));
 const choice=[1,0,0,2,0,2,1,0,2][i];
 assert.equal(command('interpret',3*i+choice),'');
 const old=JSON.stringify(g.n.heritage);
 assert.ok(command('interpret',3*i+choice));
 assert.ok(command('dig',i));
 assert.equal(old,JSON.stringify(g.n.heritage));
}
resume();
assert.equal(g.n.heritage.insight,12);assert.ok(g.n.heritage.blueprint);
assert.match(MuAnnals.evidence(g),/准予执行/);
assert.ok(g.n.skills.includes(6));
until(()=>g.n.stage===2);
assert.equal(command('planTech',12),'');
until(()=>g.n.research===12&&g.n.progress>0);
const points=g.n.archive[12];
assert.equal(command('planCraft',7),'');
tick();resume();
assert.equal(g.n.archive[12],points);
assert.equal(command('planTech',12),'');
assert.equal(g.n.progress,points);
until(()=>g.n.tech.includes(12));resume();
assert.equal(g.n.reports.length,2);
assert.equal(N.principal(g.n),g.n.tech.length-1);
const before=JSON.stringify(s);
for(const panel of ['history','survey'])for(let part=0;part<3;part++){
 assert.ok(MuInsights[panel](g,{part}).length>100);
}
assert.equal(before,JSON.stringify(s));
console.log('通过　九处遗址、八组互证、末页门槛、真实织机图纸、跨类换题及读档续研，完成于 '+s.time+' 秒。');
