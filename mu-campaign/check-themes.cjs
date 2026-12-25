/* 运行 node mu-campaign/check-themes.cjs，需要 Playwright。所有存档只写在
   临时浏览器上下文里，联机等候页使用单独的本机随机端口。 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{once}=require('node:events');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {createAuthority}=require('./server.cjs');
const {hostForTests,navigate,enter,rail,reveal}=require('./check-hud.cjs');
require('./atlas.js');
require('./heritage.js');
require('./nation.js');
/* 开发时可用 --source 对目录版逐步验证，默认仍检查交付给玩家的离线入口。 */
const file=pathToFileURL(path.resolve(__dirname,process.argv.includes('--source')?'index.html':'../穆大陆三大战役-RTS.html')).href;
const key='mu.state.solo.2',edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const desktop={width:1366,height:768},narrow={width:390,height:844};
const button=(p,cmd)=>p.locator('[data-g="'+cmd+'"]:visible').first();
const tap=(p,cmd)=>button(p,cmd).click();
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);

/* 用正式模拟逐秒走到两个转折点。取转折前几秒的真实存档，进入页面后
   用游戏自带四倍速跨过转折。无需更改时钟、阶段字段或界面渲染函数。 */
function snapshots(){
 /* 不同种子的粮食和迁徙速度会改变邻国建国的先后。只保留最近八秒，
    从真实的阶段转折向前取样，无需长期保存整段模拟历史。 */
 for(const seed of [1,41873,73,9076,59067]){
  const me=0,w=MuAtlas.generate(seed),s=MuNation.create(w),recent=[];
  let tribe,agrarian,peer,founded;
  while(!s.end&&s.time<900){
   const stage=s.nations[me].stage;
   if(stage===1&&!tribe){
    tribe=recent.at(-4);
    assert.equal(tribe?.s.nations[me].stage,0,'需要真实的定居前进度');
   }
   if(stage===2&&founded===undefined){
    founded=s.time;
    agrarian=recent.find(({s:past})=>past.time<=founded-2&&
     past.nations[me].stage===1&&past.nations.some(n=>n.stage===2&&n.land));
    if(!agrarian)break;
    peer=agrarian.s.nations.find(n=>n.stage===2&&n.land);
   }
   if(founded!==undefined&&s.time>=founded+10){
    assert.equal(s.nations[me].stage,2);
    return {tribe,agrarian,state:{seed,me,s},peer};
   }
   recent.push({seed,me,s:structuredClone(s)});
   if(recent.length>8)recent.shift();
   MuNation.tick(s,w,[me]);
  }
 }
 assert.fail('未找到能先观察已建国邻邦、再亲历本国建国的进度');
}
async function era(p,name){
 await p.locator('#realm[data-era="'+name+'"]:visible').waitFor();
}
async function check(p,name){
 await era(p,name);
 const result=await p.evaluate(async()=>{
  await document.fonts.ready;
  const root=document.querySelector('#realm');
  // 只等待有限的主题过渡，不等待地图和弥光的常驻动画。
  const transitions=root.getAnimations({subtree:true}).filter(a=>
   a instanceof CSSTransition&&a.effect.getComputedTiming().endTime<1200);
  await Promise.allSettled(transitions.map(a=>a.finished));
  const surface=['#realm','#headband','#ledger','#dossier','#coordinate','#adviser']
   .flatMap(sel=>[null,'::before','::after'].map(pseudo=>{
    const css=getComputedStyle(document.querySelector(sel),pseudo);
    // 内嵌纹理较大，比较时只保留图片长度及其余渐变、边框和颜色参数。
    const image=css.backgroundImage.replace(/url\([^)]+\)/g,source=>'texture('+source.length+')');
    return [image,css.backgroundColor,css.borderColor,css.color,css.boxShadow];
   }));
  return {surface,display:getComputedStyle(root).display,
   overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth};
 });
 assert.equal(result.display,'grid','国家模式布局样式未生效');
 assert.ok(result.overflow<=0,name+' 页面横向溢出 '+result.overflow+' 像素');
 return JSON.stringify(result.surface);
}
async function menu(p){
 await reveal(p);await tap(p,'menu');await tap(p,'leave');await era(p,'origin');
}
async function main(){
 const saves=snapshots(),errors=[];
 const browser=await chromium.launch({headless:true,args:['--disable-gpu'],
  ...(fs.existsSync(edge)?{executablePath:edge}:{})});
 const server=hostForTests(createAuthority(MuAtlas,MuNation));
 async function open(url){
  const p=await browser.newPage({viewport:desktop,reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(8000);
  await navigate(p,url);
  await button(p,'start').waitFor();
  return p;
 }
 try{
  const p=await open(file);
  await check(p,'origin');
  assert.equal(await p.locator('#dossier .seat').count(),6);
  await tap(p,'classic');await p.locator('#home:visible').waitFor();
  await tap(p,'realm');await era(p,'origin');
  await p.setViewportSize(narrow);
  await tap(p,'seat:2');await check(p,'origin');
  await tap(p,'start');await enter(p);await tap(p,'pause');await check(p,'tribe');
  assert.equal((await read(p)).me,2);
  await menu(p);
  console.log('通过　起源选席、旧战役往返、窄屏开局');

  const paints=new Set();
  for(const name of ['tribe','agrarian','state']){
   const save=saves[name];
   // 退出到选席页后再换测试进度，防止上局的 pagehide 自动保存覆盖样本。
   await p.setViewportSize(desktop);
   await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,save]);
   await p.reload();await era(p,'origin');
   // 存档仅比实际跨时代早数秒，先用空格暂停，再展开菜单做外观检查。
   await tap(p,'load');await p.keyboard.press('Space');await reveal(p);
   assert.equal((await read(p)).s.time,save.s.time);
   paints.add(await check(p,name));
   // 没有待裁决事项时只保留后台计时，出现议案时才展示入口。
   if(save.s.nations[save.me].event)await button(p,'event').waitFor();
   else assert.equal(await p.locator('#agenda .nextup:visible').count(),0);
   if(name==='agrarian'){
    const peer=saves.peer;
    await tap(p,'tab:3');await tap(p,'locate:'+peer.id);await reveal(p);
    await p.locator('#coordinate').filter({hasText:peer.name}).waitFor();
    await era(p,name);
    assert.equal((await read(p)).me,save.me);
   }
   for(const size of [desktop,narrow]){
    await p.setViewportSize(size);
    // 在每个时代和屏宽下，从已收起的左栏直接选择部落生计或国家政策。
    if(await p.locator('#realm').getAttribute('data-hud')==='visible')await p.keyboard.press('Tab');
    await rail(p);
    await tap(p,'tab:1');
    await button(p,name==='state'?'act:policy:1':'act:focus:1').click({trial:true});
    await tap(p,'tab:2');
    assert.equal(await p.locator('#sections [data-g^="tab:"]').count(),7);
    await check(p,name);
    // 窄屏研究树使用全屏视图，先合上研究栏，再由右下角切换地图。
    await p.keyboard.press('Tab');await rail(p);
    await tap(p,'level:2');await p.locator('#district:visible').waitFor();
    // 层级热键独立于操作栏状态，切层后仍应保留本国主题。
    await p.keyboard.press('2');await p.locator('#atlas:visible').waitFor();await check(p,name);
   }
   if(name!=='state'){
    const next=name==='tribe'?'agrarian':'state';
    await reveal(p);await tap(p,'speed');await tap(p,'speed');await tap(p,'pause');
    await era(p,next);await button(p,'ackEra').waitFor();
    /* 直接使用游戏刚写入的快照。四倍速下若跨过切换当秒，或在等待
       玩家阅读期间继续运算，当前时间都会晚于结算时间。 */
    const pending=await read(p),report=pending.s.nations[pending.me].reports.at(-1);
    assert.equal(report.stage,next==='state'?2:1);
    assert.equal(pending.s.time,report.at);
    assert.ok(pending.s.pendingEra);
    const sheet=p.locator('#briefcase[open] .era-result');
    assert.equal(await sheet.locator('.grade').count(),report.dimensions.length);
    assert.ok((await sheet.locator('.era-score').innerText()).includes(String(report.score)));
    assert.ok((await sheet.locator('.era-bonus').innerText()).includes(report.bonus));
    await p.waitForTimeout(1250);
    assert.equal((await read(p)).s.time,report.at,'时代事件阅读期间游戏仍在推进');
    if(name==='tribe'){
     await p.reload();await tap(p,'load');await button(p,'ackEra').waitFor();
     assert.equal((await read(p)).s.time,report.at,'读档丢失未读结算');
    }
    await check(p,next);
    await tap(p,'ackEra');await p.keyboard.press('Space');await reveal(p);
    assert.ok(!(await read(p)).s.pendingEra);
    await p.locator('#sections').filter({hasText:next==='state'?'国策':'生计'}).waitFor();
   }
   await menu(p);
   const out=await read(p);
   assert.equal(out.s.nations[out.me].stage,name==='tribe'?1:2);
   console.log('通过　'+MuNation.stages[save.s.nations[save.me].stage]+'续档、桌面与窄屏交互、时代校验');
  }
  assert.equal(paints.size,3,'三阶段实际表面样式没有区分');
  await p.close();

  server.listen(0,'127.0.0.1');await once(server,'listening');
  const host=await open('http://127.0.0.1:'+server.address().port+'/');
  await tap(host,'lan');await tap(host,'create');await button(host,'launch').waitFor();
  await check(host,'origin');await tap(host,'launch');await enter(host);await check(host,'tribe');
  await menu(host);await host.close();
  assert.deepEqual(errors,[]);
  console.log('通过　异国聚焦不切换本国时代、三阶段表面样式差异、联机等候与开局');
 }finally{
  await browser.close();
  if(server.listening){server.close();server.closeAllConnections()}
 }
}
main().catch(e=>{console.error(e.stack);process.exitCode=1});
