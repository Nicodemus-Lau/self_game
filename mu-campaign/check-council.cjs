/* 可选浏览器回归。运行测试需要安装 Playwright，游戏本身与联机主机均无此依赖。
   全程使用隔离的浏览器上下文与临时回环端口，不访问玩家的本机存档。 */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const fs=require('node:fs'),{once}=require('node:events'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),{createAuthority}=require('./server.cjs');
const {hostForTests,navigate,enter,rail,reveal,wheelTo,staysOpen}=require('./check-hud.cjs');
require('./atlas.js');
require('./heritage.js');
require('./nation.js');
const entry=path.resolve(__dirname,'../穆大陆三大战役-RTS.html');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const q=(p,key)=>p.locator('[data-g="'+key+'"]:visible').first();
const tap=(p,key)=>q(p,key).click();
const expectText=async(p,selector,text)=>p.locator(selector).filter({hasText:text}).first().waitFor({state:'visible'});
const store=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('mu.state.solo.2')));
const runFast=async p=>{await reveal(p);await tap(p,'speed');await tap(p,'speed');await tap(p,'pause')};
/* 四倍速时间栏每 250 毫秒更新。用游戏的空格快捷键结束加速，
   避免自动化等待按钮位置稳定时跨过下一次议案。 */
const freeze=p=>p.keyboard.press('Space');

/* 先从界面保存当前进度，保留玩家刚才的全部操作，再由同一国家模拟逐秒运行。
   需要验证真实界面变化时退回转折前几秒的快照，让浏览器自己跨过转折。 */
async function checkpoint(p,label,ready,lead=0){
 await tap(p,'menu');await tap(p,'leave');await q(p,'load').waitFor();
 const {seed,me,s}=await store(p),w=MuAtlas.generate(seed),recent=[];
 const limit=s.time+900;
 while(!ready(s.nations[me],s,me)&&!s.end&&s.time<limit){
  if(lead){
   recent.push(structuredClone(s));
   if(recent.length>lead)recent.shift();
  }
  MuNation.tick(s,w,[me]);
 }
 assert.ok(ready(s.nations[me],s,me),'未到达'+label+'，进度为 '+s.time+' 秒');
 const sample=recent[0]||s;
 await p.evaluate(save=>localStorage.setItem('mu.state.solo.2',JSON.stringify(save)),{seed,me,s:sample});
 // 读取临界时刻后立即空格唤醒并暂停，避免先等菜单滑入时又流逝一秒。
 await tap(p,'load');await freeze(p);await reveal(p);
 assert.equal((await store(p)).s.time,sample.time,'读档应保持真实模拟进度');
 return {w,s,me,n:s.nations[me]};
}

async function test(){
 assert.ok(fs.readFileSync(entry).equals(fs.readFileSync(path.resolve(__dirname,'../穆大陆三大战役-试玩版.html'))));
 const br=await chromium.launch({headless:true,...(fs.existsSync(edge)?{executablePath:edge}:{}),args:['--disable-gpu']});
 let offset=0;
 const auth=createAuthority(MuAtlas,MuNation,()=>performance.now()+offset),srv=hostForTests(auth),errors=[];
 srv.listen(0,'127.0.0.1');
 await once(srv,'listening');
 const interval=setInterval(auth.pulse,200);
 const addr='http://127.0.0.1:'+srv.address().port+'/';
 async function tab(url){
  const p=await br.newPage({viewport:{width:1366,height:768}});
  p.setDefaultTimeout(8000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await navigate(p,url);await q(p,'start').waitFor();return p;
 }
 try{
  if(!process.argv.includes('--lan')){
  const single=process.argv.includes('--source')?path.join(__dirname,'index.html'):entry;
  const p=await tab(pathToFileURL(single).href),click=k=>tap(p,k);
  await click('classic');await p.locator('#home').waitFor();await click('realm');
  await p.locator('#seed').fill('41873');await click('seed');
  await click('seat:2');await click('north');
  const box=await p.locator('#atlas').boundingBox(),px=box.x+box.width*.5,py=box.y+box.height*.5;
  await p.mouse.move(px,py);await p.mouse.down();await p.mouse.move(px+100,py-20,{steps:8});await p.mouse.up();
  await click('north');await wheelTo(p,0,1);
  await expectText(p,'#layers .active','国家');
  await p.mouse.dblclick(px,py);await p.locator('#district').waitFor();
  await expectText(p,'#coordinate','无主地');
  assert.equal(await p.locator('[data-g="observe"]').count(),0);
  await p.keyboard.press('1');await click('seat:0');
  await click('start');await enter(p);await click('pause');
  const opening=await store(p);
  assert.equal(opening.s.owners.filter(i=>i<0).length,144);
  assert.equal(opening.s.nations[0].stage,0);
  /* 跟随时让真实时钟走过一次自动保存。暂停中的同一帧无法检查姓名稳定性。 */
  await click('level:2');
  const place=await p.locator('#coordinate b').textContent();
  await click('observe');await q(p,'release').waitFor();
  const person=await p.locator('#coordinate b').textContent();
  assert.notEqual(person,place);
  await runFast(p);
  await p.waitForFunction(t=>JSON.parse(localStorage.getItem('mu.state.solo.2')).s.time>t,opening.s.time);
  await freeze(p);await reveal(p);assert.equal(await p.locator('#coordinate b').textContent(),person);
  await click('release');await expectText(p,'#coordinate b',place);
  await click('observe');await p.keyboard.press('2');await p.keyboard.press('3');
  await reveal(p);await q(p,'observe').waitFor();assert.equal(await q(p,'release').count(),0);
  await p.keyboard.press('2');
  await click('tab:1');await click('act:focus:1');await click('tab:2');
  await click('node:craft:1');await click('act:craft:1');
  assert.equal((await store(p)).s.nations[0].craft,1);
  await click('node:craft:6');await click('act:planCraft:6');
  assert.equal((await store(p)).s.nations[0].craftGoal,6);
  await checkpoint(p,'部落议案',n=>n.event?.early,4);
  await runFast(p);await q(p,'event').waitFor();await freeze(p);await reveal(p);await click('event');
  await p.locator('#briefcase [data-g^="act:event:1:"]').click();
  assert.equal((await store(p)).s.nations[0].event,null);
  const migration=await checkpoint(p,'拓荒',n=>!!n.settlement);
  const destination=migration.n.settlement.to;
  assert.equal(migration.s.owners[destination],-1);
  await click('front');await reveal(p);await expectText(p,'#coordinate','无主地');
  await expectText(p,'#coordinate b',migration.w.cells[destination].name);
  const settled=await checkpoint(p,'农耕定居',n=>n.stage===1,4);
  assert.ok(settled.n.land>1,'部落没有自主拓荒');
  await runFast(p);await click('ackEra');await freeze(p);await reveal(p);await expectText(p,'.identity','农耕定居');
  await checkpoint(p,'建立国家',n=>n.stage===2,4);
  await runFast(p);await click('ackEra');await freeze(p);await reveal(p);await expectText(p,'#sections','国策');
  await click('tab:1');await click('act:policy:1');
  await click('part:1');assert.equal(await q(p,'act:regime:4').isDisabled(),true);await click('act:regime:3');
  await click('part:2');await click('act:magic:3');await click('tab:2');
  await click('node:tech:11');await click('act:planTech:11');
  assert.equal((await store(p)).s.nations[0].techGoal,11);
  await click('tab:6');await click('page:1');await click('act:stance:1');
  const saved=await store(p);
  assert.equal(saved.seed,41873);assert.equal(saved.s.nations[0].regime,3);assert.equal(saved.s.nations[0].policy,1);
  await checkpoint(p,'首次时代抉择',n=>n.event?.story===1,4);
  await runFast(p);
  /* 时代抉择与普通议案一样，由玩家主动打开，不能自动遮挡地图。 */
  await q(p,'event').waitFor();await freeze(p);
  assert.equal(await p.locator('#briefcase').evaluate(el=>el.open),false);
  await p.keyboard.press('e');
  await p.locator('#briefcase[open] [data-g^="act:event:1:"]').waitFor();
  await p.locator('#briefcase [data-g^="act:event:1:"]').click();
  assert.equal((await store(p)).s.nations[0].stories[0],1);
  const field=await checkpoint(p,'本国战线',(n,s,id)=>!n.event?.story&&
   s.fronts.some(f=>f.attacker===id||f.defender===id));
  await click('tab:6');await expectText(p,'#dossier','聚焦下一处');
  await click('front');await reveal(p);await click('level:2');await expectText(p,'#engagement','进攻');
  const battleName=await p.locator('#coordinate b').textContent();
  assert.ok(field.s.fronts.some(f=>(f.attacker===field.me||f.defender===field.me)&&
   field.w.cells[f.to].name===battleName),'战线聚焦应指向本国正在交战的地区');
  await click('tab:2');
  const topic=MuNation.tech.findIndex((_,i)=>i!==field.n.research&&
   !MuNation.reason(field.s,field.w,field.me,{type:'tech',value:i}));
  assert.ok(topic>=0,'缺少可切换的研究主题');
  await click('node:tech:'+topic);await click('act:tech:'+topic);
  await click('tab:5');await click('relic:0');await click('excavate:0');
  assert.equal((await store(p)).s.nations[0].heritage.expedition.site,0);
  await click('menu');await click('leave');await q(p,'load').waitFor();
  await p.reload();await click('load');await enter(p);await click('pause');
  const restored=(await store(p)).s.nations[0];
  assert.equal(restored.research,topic);
  assert.equal(restored.heritage.expedition.site,0,'重载不能丢失考察队');
  /* 使用重载后的真实归期。馆藏中复原图纸，随后从纪事页查阅
     两次时代评定，查阅档案不会再次获得加成。 */
  await checkpoint(p,'考察队归来',n=>n.heritage.finds[0]);
  await click('tab:5');await click('page:1');await click('relic:0');await click('decipher:1');
  const recovered=(await store(p)).s.nations[0];
  assert.ok(recovered.heritage.blueprint);
  assert.equal(recovered.heritage.finds[0].choice,1);
  await click('dismiss');await click('tab:4');await click('page:2');
  assert.equal(await p.locator('#dossier .era-score').count(),2);
  assert.deepEqual(recovered.reports,restored.reports);
  await click('menu');await click('leave');await click('lan');await expectText(p,'#insert','主机');await click('dismiss');
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(200);
  await click('load');await enter(p);await click('tab:1');assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
  await p.close();
  console.log('通过　原入口、种子、滚轮、双击、跟随、国策、自动战线、议案、研究、考察队续档、图纸复原、时代纪事、手机宽度');
  }
  const host=await tab(addr),guest=await tab(addr),third=await tab(addr);
  await tap(host,'lan');await tap(host,'create');
  const code=await host.locator('.roomcode strong').innerText();
  for(const [client,id] of [[guest,1],[third,2]]){
   await tap(client,'lan');await client.locator('#roomId').fill(code);await tap(client,'peek');
   assert.equal(await q(client,'join:0').isDisabled(),true);await tap(client,'join:'+id);
  }
  await expectText(host,'#dossier','玩家在线');await tap(host,'launch');
  /* 首次开局直接从窄栏进入外交，第三席通过展开按钮打开聊天。 */
  await Promise.all([host,guest,third].map(rail));
  await tap(guest,'tab:3');await tap(host,'tab:3');await tap(third,'expand');await tap(third,'chat');
  await tap(host,'ally:invite:1');await tap(guest,'ally:accept:0');await expectText(guest,'#recipients','雾川');
  await expectText(host,'.treaty .country','盟友');
  /* 逐秒推进真实主机，所有席位按正常流程续约，避免加速时被误判成断线。
     拓荒才开始时交还自然时钟，留出发送坐标及由盟友核对位置的时间。 */
  const seats=await Promise.all([host,guest,third].map(client=>client.evaluate(()=>
   JSON.parse(sessionStorage.getItem('mu.state.room.1')))));
  let move;
  for(let step=0;step<150;step++){
   const [leader]=seats.map(seat=>auth.dispatch('state',seat));
   move=leader.s.nations[leader.me].settlement;
   if(move&&move.progress<.5&&leader.s.owners[move.to]===-1)break;
   offset+=1000;
  }
  assert.ok(move&&move.progress<.5,'联机房主未能开始拓荒');
  await tap(host,'tab:0');await q(host,'territory:'+move.to).waitFor();
  await tap(host,'front');await reveal(host);await expectText(host,'#coordinate','无主地');
  const pos=await host.locator('.locationKey').innerText(),name=await host.locator('#coordinate b').innerText();
  await host.locator('#coordinate .sendPin').click();
  await expectText(guest,'.postcard',name);
  assert.equal(await guest.locator('.postcard span').innerText(),pos);
  await guest.locator('.postcard').click();await reveal(guest);await expectText(guest,'#coordinate',name);
  assert.equal(await guest.locator('.locationKey').innerText(),pos);
  await tap(guest,'chat');
  const letter=guest.locator('#letter');
  await letter.fill('<b>前往此地</b>');
  await staysOpen(guest);
  assert.ok(await letter.evaluate(el=>document.activeElement===el),'聊天输入未保持焦点');
  assert.equal(await letter.inputValue(),'<b>前往此地</b>');
  await letter.press('Tab');
  assert.equal(await guest.locator('#realm').getAttribute('data-hud'),'visible','聊天时按 Tab 不应收起界面');
  await letter.press('Enter');
  await expectText(host,'#mailbox p','<b>前往此地</b>');
  assert.equal(await host.locator('#mailbox p b').count(),0);
  assert.equal(await third.locator('#mailbox article').count(),0);
  await guest.reload();await enter(guest);await tap(guest,'chat');await expectText(guest,'.postcard',name);
  await tap(host,'allies');await tap(host,'ally:leave:1');await tap(host,'disband:1');
  await expectText(guest,'#recipients','你还没有盟友');assert.equal(await guest.locator('#mailbox article').count(),0);
  /* 三个独立页面在同一轮询段内收到各自评分和同一条首发公告。
     由主机自然模拟到定居，再验证三人都未确认时仍能推进。 */
  const clients=[host,guest,third];
  for(const p of clients)if(await p.locator('#courier').isVisible())await p.keyboard.press('Escape');
  let advanced;
  for(let step=0;step<240;step++){
   [advanced]=seats.map(seat=>auth.dispatch('state',seat));
   if(advanced.s.nations.slice(0,3).every(n=>n.stage>=1))break;
   offset+=1000;
  }
  assert.ok(advanced.s.nations.slice(0,3).every(n=>n.stage===1));
  assert.equal(advanced.s.firsts.length,1);
  const first=advanced.s.firsts[0],at=advanced.s.time;
  assert.ok(advanced.players.includes(first.id));
  await Promise.all(clients.map(async p=>{
   await expectText(p,'#broadcast',first.name);
   await q(p,'ackEra').waitFor();
  }));
  offset+=2000;
  assert.ok(auth.dispatch('state',seats[0]).s.time>=at+2,'多人阅读时代事件不应暂停主机');
  await Promise.all(clients.map(p=>tap(p,'ackEra')));
  /* 时代报告关闭后按需再展开各自界面。等待同伴离席期间保持房间在线，
     最后核实在线人数已同步到留下的房主。 */
  for(const p of [guest,third]){
   await reveal(p);await tap(p,'menu');await tap(p,'leave');
  }
  await reveal(host);
  await expectText(host,'#controls','1人');await tap(host,'menu');await tap(host,'leave');
  console.log('通过　三席联机、互相结盟、野地坐标跳转、文字防转义、非盟友隔离、重连、解盟清理、首位公告和独立结算');
  assert.deepEqual(errors,[]);
 }finally{
  clearInterval(interval);await br.close();srv.close();srv.closeAllConnections();
 }
}
test().catch(e=>{console.error(e.stack);process.exitCode=1});
