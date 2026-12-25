/* 将开局观摩和真实续档串起来检查。使用浏览器的临时上下文，不访问玩家档案。 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
async function run(){
 const browser=await chromium.launch({headless:true,...(fs.existsSync(edge)?{executablePath:edge}:{})});
 try{
  const p=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(18000);
  const game=process.argv.includes('--source')?'index.html':'../穆大陆三大战役-RTS.html';
  await p.goto(pathToFileURL(path.resolve(__dirname,game)).href);
  const click=id=>p.locator('[data-g="'+id+'"]:visible').first().click();
  const text=id=>p.locator('#'+id).innerText();
  const jump=t=>p.locator('#battleJumps [data-time="'+t+'"]').click();
  // 档案来自六个自动政体的真实战斗。同步验证旧都再次被围时，其城墙仍能被击破。
  const gameState=await p.evaluate(()=>{
   const {seed,id,begin}=MuBattlefield.example;
   const w=MuAtlas.generate(seed),s=MuNation.create(w);
   while(s.time<begin+42&&!s.end)MuNation.tick(s,w,[]);
   const saved=JSON.stringify({s,me:s.owners[id],seed});
   localStorage.setItem('mu.state.solo.2',saved);
   const r=s.scars[id];
   if(!r||r.first!==begin)throw Error('观摩战例已偏离开战时间，请重新核对推演。');
   const a=s.nations[r.attack],b=s.nations[r.defense];
   const medical=r.casualties.some(q=>q.magic);
   const base=MuScars.odds({...a,cast:null},s.time);
   const boosted=MuScars.odds({...a,cast:{at:s.time,magic:4}},s.time);
   b.tech=b.tech.filter(k=>k!==6);
   const locked=MuNation.reason(s,w,b.id,{type:'magic',value:4});
   const original=b.capital;
   b.capital=-1;r.damage.wall=0;
   MuScars.strike(s,w,{to:id,at:s.time},a,b,1,1);
   return {id,medical,oldWall:r.damage.wall,previous:original,boost:boosted-base,locked,saved};
  });
  assert.equal(gameState.medical,true);
  assert.equal(gameState.previous,gameState.id);
  assert.match(gameState.locked,/辉光导流/);
  assert.equal(gameState.boost,26);
  assert.ok(gameState.oldWall>0);
  await p.reload();await click('spectate');
  await p.locator('#battlePlay').click();
  await jump(42);
  assert.match(await text('battleStatus'),/修复街区/);
  // 中心广场在画布中线稍下方。点击按窗口实测尺寸换算，检查跟随而非直接读模拟对象。
  const box=await p.locator('#battleFilm').boundingBox();
  await p.mouse.click(box.x+box.width*.494,box.y+box.height*.539);
  assert.match(await text('battleStatus'),/晶光止血/);
  await jump(94);
  assert.match(await text('battleStatus'),/战后遗址/);
  assert.match(await text('battleCount'),/待救 0/);
  await jump(-3);assert.match(await text('battleStatus'),/城防完好/);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>localStorage.getItem('mu.state.solo.2')),gameState.saved);
  await click('load');await p.keyboard.press('Space');
  await click('tab:6');await click('page:3');await click('loss:'+gameState.id);
  assert.match(await text('briefcase'),/粮仓[\s\S]*工坊[\s\S]*阵亡/);
  await click('battle:'+gameState.id);await p.locator('#district:visible').waitFor();
  await click('tab:5');await click('page:3');
  assert.match(await text('dossier'),/旧战场/);
  assert.deepEqual(errors,[]);
  console.log('通过　观摩暂停、伤员跟随、辉光救护、遗迹回看、旧都再战、存档隔离及军务战损定位');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
