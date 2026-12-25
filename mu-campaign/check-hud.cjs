/* node mu-campaign/check-hud.cjs 检查实际交付版；加 --source 可在打包前验证目录版。
   所有输入均经浏览器原生事件，使用独立浏览器上下文，不干预玩家进度或游戏时钟。 */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright'),{makeServer}=require('./server.cjs');
const source=process.argv.includes('--source');
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const file=pathToFileURL(path.resolve(__dirname,source?'index.html':'../穆大陆三大战役-RTS.html')).href;
const q=(p,key)=>p.locator('[data-g="'+key+'"]:visible').first();
const read=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('mu.state.solo.2')));
const desktop={width:1366,height:768},mobile={width:390,height:844};

/* 两套综合回归共用这个入口。仅开发检查时从源码目录读取静态资源，
   实际请求依然由房间主机处理，不拦截、伪造或改动任何联机接口。 */
function hostForTests(auth){
 return makeServer(auth,source?fs.readFileSync(path.join(__dirname,'index.html')):undefined);
}
async function navigate(p,url){
 // 单文件版首次打开或重载需要解码内嵌图集。只放宽页面加载上限，
 // 不改变按钮等待、议事时间和界面自动收起的检查阈值。
 p.setDefaultNavigationTimeout(30000);
 if(source&&url.startsWith('http://127.0.0.1:')){
  // 区块动态模块使用带连字符的文件名。仅允许源码目录里的静态资源。
  await p.route(/^http:\/\/127\.0\.0\.1:\d+\/[a-z][a-z0-9-]*\.(?:js|css|webp)$/,route=>{
   const asset=new URL(route.request().url()).pathname.slice(1);
   return route.fulfill({path:path.join(__dirname,asset)});
  });
 }
 await p.goto(url);
}
async function hud(p,state){
 await p.locator('#realm[data-hud="'+state+'"]').waitFor({state:'visible',timeout:7000});
 if(state==='visible'){
  await p.waitForFunction(()=>!document.getElementById('ledger').inert);
 }
}
/* 开局、续玩和重连只保留顶栏与左侧的七个政务入口。检查实际点击
   位置，避免图标虽在 DOM 中却被移出视口或被地图挡住。 */
async function rail(p){
 await hud(p,'rail');
 await p.locator('#resources:visible').waitFor();
 await q(p,'expand').waitFor();
 const items=p.locator('#sections [data-g^="tab:"]');
 assert.equal(await items.count(),7);
 await p.waitForFunction(()=>{
  const ledger=document.getElementById('ledger');
  return ledger.inert&&Array.from(document.querySelectorAll('#sections [data-g^="tab:"]')).every(el=>{
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   return x<innerWidth/3&&el.contains(document.elementFromPoint(x,y));
  });
 });
}
/* 只有需要查看坐标和详细指令时才展开。聊天和弹窗各自处理 Tab，
   此处的快捷键只在正常地图界面使用。 */
async function reveal(p){
 if(await p.locator('#realm').getAttribute('data-hud')!=='visible')await p.keyboard.press('Tab');
 await hud(p,'visible');
}
async function enter(p){
 await rail(p);
 await p.keyboard.press('Tab');
 await hud(p,'visible');
}
async function bareMap(p){
 await hud(p,'hidden');
 await p.waitForFunction(()=>['headband','ministries','adviser','ledger','layers','scaleTools','focusTools','coordinate'].every(id=>{
  const el=document.getElementById(id),css=getComputedStyle(el);
  return el.inert&&(css.visibility==='hidden'||css.display==='none'||Number(css.opacity)===0);
 }));
 // 地图四边原先有可交互面板。收起后必须能直接点到地图。
 const hits=await p.evaluate(()=>[[.5,.06],[.9,.45],[.55,.92],[.12,.44]].map(([x,y])=>
  document.elementFromPoint(innerWidth*x,innerHeight*y)?.id));
 assert.ok(hits.every(id=>id==='atlas'||id==='district'),'隐藏界面仍在拦截输入 '+hits.join('、'));
}
async function scene(p,canvas){
 const {width,height}=p.viewportSize();
 const full={x:0,y:0,width,height};
 // 刚切层时画布会短暂放大或缩小。检查稳定后的绘制尺寸，避免将镜头过渡当成偏移。
 await p.waitForFunction(sel=>getComputedStyle(document.querySelector(sel)).transform==='none',canvas);
 assert.deepEqual(await p.locator('#theater').boundingBox(),full,'地图视口偏移');
 assert.deepEqual(await p.locator(canvas).boundingBox(),full,'画布没有铺满地图视口');
 return p.evaluate(sel=>{
  const c=document.querySelector(sel);
  return [c.width,c.height,document.querySelector('#coordinate .locationKey').textContent];
 },canvas);
}
async function staysOpen(p){
 // 保留超过闲置阈值的真实等待，避免因只等 CSS 过渡而误判受保护的状态。
 await p.waitForTimeout(2100);
 assert.equal(await p.locator('#realm').getAttribute('data-hud'),'visible','用户操作中界面被自动收起');
}

/* 在画布中央发送一连串小幅滚轮。先等首个事件真正改变层内倍率，
   再逐次接近切层边界，避免把浏览器合并事件误认为一次操作切层。 */
async function wheelTo(p,from,to){
 const theater=p.locator('#theater'),layer=async()=>Number(await theater.getAttribute('data-layer'));
 assert.equal(await layer(),from);
 const {x,y,width,height}=await theater.boundingBox();
 await p.mouse.move(x+width/2,y+height/2);
 const zoom=Number(await theater.getAttribute('data-zoom')),direction=Math.sign(to-from);
 const step=async(distance=80)=>{
  await p.mouse.wheel(0,-distance*direction);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 };
 // 反向操作从上一次切层的边界开始。首步只走 20 像素，保持在两层间的回差内。
 await step(20);
 await p.waitForFunction(z=>Number(document.getElementById('theater').dataset.zoom)!==z,zoom);
 assert.equal(await layer(),from,'轻滚一次应先在当前地图缩放');
 const after=Number(await theater.getAttribute('data-zoom'));
 assert.ok((after-zoom)*direction>0,'地图缩放方向不符合滚轮输入');
 for(let i=0;i<30&&await layer()===from;i++)await step();
 assert.equal(await layer(),to,'连续缩放应进入相邻地图层级');
}

async function keyboardAndMouse(p){
 const press=key=>p.keyboard.press(key),click=cmd=>q(p,cmd).click();
 await click('start');await rail(p);
 const opening=await scene(p,'#atlas');
 await p.mouse.move(548,353,{steps:5});
 assert.equal(await p.locator('#realm').getAttribute('data-hud'),'rail','普通移动不应展开面板');
 await press('Tab');await hud(p,'visible');
 await press('Space');await p.locator('#alarm .freeze').waitFor();
 await press('Tab');await rail(p);
 await click('expand');await hud(p,'visible');
 await p.mouse.move(520,360);await rail(p);
 assert.deepEqual(await scene(p,'#atlas'),opening,'自动收起改变了地图位置');
 await click('tab:1');await hud(p,'visible');await p.mouse.move(484,381);
 assert.doesNotMatch(await p.locator('#dossier').innerText(),/秒后入库|每\s*\d+\s*秒收粮/,'后台采集不应显示入库倒计时');
 await rail(p);
 await click('tab:2');await hud(p,'visible');
 // 科技树占据屏幕中央。先找出露在边缘的实际地图，避免误点科技节点。
 const target=await p.evaluate(()=>{
  for(let y=innerHeight-16;y>0;y-=16){
   const x=Math.round(innerWidth*.56);
   if(document.elementFromPoint(x,y).id==='atlas')return {x,y};
  }
 });
 assert.ok(target,'研究面板旁缺少可操作的地图');
 await p.mouse.move(target.x,target.y);await staysOpen(p);
 await p.mouse.click(target.x,target.y);await rail(p);
 await click('tab:0');await click('pinDrawer');await p.mouse.click(560,352);await staysOpen(p);
 assert.equal(await q(p,'pinDrawer').getAttribute('aria-pressed'),'true');
 await click('collapse');await rail(p);
 await press('i');await bareMap(p);await press('Tab');await hud(p,'visible');
 await click('hide');await bareMap(p);await press('Tab');await hud(p,'visible');
 await press('3');await p.locator('#district:visible').waitFor();
 const detail=await scene(p,'#district');
 await press('Tab');await rail(p);
 assert.deepEqual(await scene(p,'#district'),detail,'跟随区域在手动收起后发生偏移');
 await wheelTo(p,2,1);await rail(p);
 await wheelTo(p,1,0);await wheelTo(p,0,1);await wheelTo(p,1,2);
 await press('2');await p.locator('#atlas:visible').waitFor();
 await p.mouse.move(520,330);await p.mouse.down();await p.mouse.move(630,350,{steps:6});await p.mouse.up();
 await rail(p);
 console.log('通过　窄栏开局、鼠标移动与收起、暂停、完全隐藏、三级渐进缩放、拖动、阅读保护和画布位置');

 /* 利用游戏自带二倍速等待首案。模拟自行发布议案时不能抢占地图，
    打开后既要保留原生 Tab 焦点，也要有足够时间阅读和选择。 */
 await reveal(p);await click('speed');await press('Space');await press('i');await bareMap(p);
 await p.locator('#agenda [data-g="event"]').waitFor({state:'attached',timeout:18000});
 await bareMap(p);
 assert.equal(await p.locator('#briefcase').evaluate(el=>el.open),false);
 await reveal(p);await press('e');await p.locator('#briefcase[open] [data-g^="act:event:0:"]').waitFor();
 await press('Tab');
 const focused=()=>p.evaluate(()=>document.getElementById('briefcase')
  .querySelector('button:focus')?.dataset.g);
 const choice=await focused();
 assert.ok(choice,'按 Tab 后议案应获得键盘焦点');
 await staysOpen(p);
 assert.equal(await focused(),choice,'议案倒计时刷新不应抢走键盘焦点');
 await p.locator('#briefcase [data-g^="act:event:0:"]').click();
 await press('Space');await reveal(p);await p.locator('#alarm .freeze').waitFor();
 assert.equal((await read(p)).s.nations[0].event,null);
 await click('menu');await click('leave');
 assert.equal(await p.locator('#realm').getAttribute('data-hud'),null);
 const previous=await read(p);
 await p.reload();await click('load');await rail(p);
 assert.equal((await read(p)).s.time,previous.s.time,'续玩进度与离开时不一致');
 await press('Tab');await hud(p,'visible');await q(p,'menu').waitFor();
 console.log('通过　议案不抢镜、键盘唤起、弹窗阅读、提交选择、退出和续玩');
}
async function touch(p){
 await q(p,'start').tap();await rail(p);
 const before=await scene(p,'#atlas');
 await p.touchscreen.tap(188,238);await rail(p);
 assert.deepEqual((await scene(p,'#atlas')).slice(0,2),before.slice(0,2));
 await q(p,'expand').tap();await hud(p,'visible');await q(p,'collapse').tap();await rail(p);
 await q(p,'level:2').tap();await p.locator('#district:visible').waitFor();
 const detail=await scene(p,'#district');
 await p.touchscreen.tap(180,233);await rail(p);
 assert.deepEqual((await scene(p,'#district')).slice(0,2),detail.slice(0,2),'触屏收起后画布尺寸发生变化');
 await q(p,'level:1').tap();await p.locator('#atlas:visible').waitFor();
 await q(p,'tab:1').tap();await q(p,'act:focus:1').tap();
 assert.equal((await read(p)).s.nations[0].focus,1,'触屏国策未执行');
 await q(p,'collapse').tap();await rail(p);
 await q(p,'tab:2').tap();await q(p,'node:craft:6').tap();
 await q(p,'act:planCraft:6').tap();
 const plan=(await read(p)).s.nations[0];
 assert.equal(plan.craftGoal,6,'触屏应可选择纺织计划');
 assert.equal(plan.craft,1,'计划应从缺少的石斧开始');
 console.log('通过　窄屏触控唤起、自动收起、详细地图切换、生计选择和研究计划');
}
async function main(){
 const errors=[];
 const br=await chromium.launch({headless:true,args:['--disable-gpu'],
  ...(fs.existsSync(edge)?{executablePath:edge}:{})});
 async function open(viewport,hasTouch){
  const p=await br.newPage({viewport,hasTouch,isMobile:hasTouch});
  p.on('pageerror',err=>errors.push(err.message));p.setDefaultTimeout(8000);
  await navigate(p,file);await q(p,'start').waitFor();
  assert.equal(await p.locator('#realm').getAttribute('data-hud'),null);
  return p;
 }
 try{
  const [pc,mobilePage]=await Promise.all([open(desktop,false),open(mobile,true)]);
  await Promise.all([keyboardAndMouse(pc),touch(mobilePage)]);
  assert.deepEqual(errors,[]);
 }finally{await br.close()}
}
module.exports={hostForTests,navigate,enter,hud,rail,reveal,wheelTo,staysOpen};
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1});
