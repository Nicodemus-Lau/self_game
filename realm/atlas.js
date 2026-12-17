/* 这是独立的布阵预览。照用试玩版的地图生成器、通行表与像素画，预览不会改写战局。 */
(async () => {
'use strict';
await window.RealmFighters.ready;
const $=id=>document.getElementById(id), canvas=$('atlas'),c=canvas.getContext('2d',{alpha:false});
const {Battle,types,dist,clamp,gems}=window.Realm, art=window.RealmArt, W=canvas.width,H=canvas.height;
const team=['#67ceff','#ff8d75'],gold='#ffdb72',purple='#e1adff';
const params=new URLSearchParams(location.search);
let mode=['33','51','11'].includes(params.get('mode'))?params.get('mode'):'51';
let seed=Number(params.get('seed')||1507285629),world,nav,match,starts=[],zoom=1,x=0,y=0,plain=false,more=false;
let shade=null,highlight=null,queued=false;
let drag=null,origin=null,goal=null,path=[],focus=[];
if(!Number.isInteger(seed)||seed<0||seed>4294967295)seed=1507285629;

/* 在实际连通区内找空地，每个起点留五格见方的队形空间。沿中心旋转复制，保证 3v3 出发条件对称。 */
function pickStart([ax,ay],used){
  const fields=[];
  for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++){
    const p={x:ax+i*16,y:ay+j*16,rank:i*i+j*j};
    if(p.x<175||p.y<237||p.y>H-210||p.x>W*.34)continue;
    fields.push(p);
  }
  const hub=world.starts[0],landmarks=[...match.guests,...match.sites,...world.bridges];
  check:for(const p of fields.sort((a,b)=>a.rank-b.rank)){
    if(landmarks.some(q=>dist(q,p)<210)||used.some(q=>dist(q,p)<315))continue;
    for(let dx=-32;dx<=32;dx+=16)for(let dy=-32;dy<=32;dy+=16)
      if(!nav.can(p.x+dx,p.y+dy))continue check;
    const end=nav.route(hub.x,hub.y,p.x,p.y).at(-1)||hub;
    if(dist(end,p)<1)return {x:p.x,y:p.y};
  }
  throw new Error('该种子没有足够的开阔起点，请换一张');
}
function layout(){
  starts=[];
  const solo=mode==='51',duel=mode==='11';
  const add=(p,t,name)=>starts.push({...p,t,name});
  if(duel){
    for(const t of [0,1])add(match.leader(match.army(t)),t,t?'电脑':'玩家');
  }else{
    const points=[];
    for(const a of (solo?[[300,360],[300,1024],[300,1688],[572,680],[572,1368]]:[[300,360],[300,1024],[300,1688]]))
      points.push(pickStart(a,points));
    if(solo)add({x:420,y:1024},0,'游击队');
    else points.forEach((p,i)=>add(p,0,'蓝 '+(i+1)));
    const east=points.map(p=>({x:W-p.x,y:H-p.y})).sort((a,b)=>a.y-b.y);
    east.forEach((p,i)=>add(p,1,'红 '+(i+1)));
  }
  focus=[...starts,...match.guests,...match.sites];
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  $('mode').textContent=duel?'1v1　试玩版全景':solo?'5v1　非对称布阵预览':'3v3　六人布阵预览';
  $('blueText').textContent=duel?'玩家':solo?'单人方':'蓝方 × 3';
  $('redText').textContent=duel?'电脑':solo?'联军 × 5':'红方 × 3';
  reset();
}
function build(value){
  seed=value;$('seed').value=seed;
  // 同一地图种子可带回人机实战，预览的多人阵型不会改变对战人数。
  if(/^https?:$/.test(location.protocol)){
    $('versions').hidden=false;
    $('battleLink').href='./?seed='+seed;
  }
  world=window.createRealmWorld(seed);match=new Battle(world,seed);nav=match.nav;shade=null;
  // 预览停在开局，首轮刷新位置和开放时间直接取本种子的战局数据。
  const p=match.prize;
  $('prizeName').textContent='首轮招募券 · '+p.place;
  $('prizeRule').textContent='开局 '+p.opensAt+' 秒后开放，独占 '+p.duration+' 秒可得，双方同圈暂停计时';
  layout();
}
art.ticket($('ticketIcon').getContext('2d'),27,42,0);
for(const [drop,gem] of Object.entries(gems)){
  const item=document.createElement('span');
  item.style.setProperty('--tint',gem.color);
  item.innerHTML='<canvas width="15" height="15" aria-hidden="true"></canvas><strong>'+gem.name+'</strong>'+gem.effect;
  art.gem(item.querySelector('canvas').getContext('2d'),drop,7,7);
  $('gemKey').append(item);
}
/* 地图画布的内部像素与世界坐标一一对应。缩放和移动只改变观察窗口，不会修改寻路数据。 */
function limit(){
  x=clamp(x,0,W-W/zoom);y=clamp(y,0,H-H/zoom);
}
function reset(){
  origin=goal=null;path=[];zoom=1;x=y=0;drag=null;
  $('route').hidden=$('readout').hidden=true;draw();
}
function ring(p,rx,ry,stroke,fill){
  c.beginPath();c.ellipse(p.x,p.y,rx,ry,0,0,2*Math.PI);
  c.fillStyle=fill;c.fill();c.lineWidth=2;c.strokeStyle=stroke;c.stroke();
}
function label(p,dy,text,color,bg,flag=false){
  c.save();c.font='bold 19px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
  const w=Math.ceil((c.measureText(text).width+(flag?50:24))/2)*2, l=Math.round(p.x-w/2),t=Math.round(p.y+dy-17);
  c.fillStyle='#091321bf';c.fillRect(l-2,t-2,w+4,39);
  c.fillStyle=color;c.fillRect(l,t,w,33);
  c.fillStyle=bg;c.fillRect(l+2,t+2,w-4,29);
  if(flag){
    c.fillStyle='#ffedc5';c.fillRect(l+11,t+7,3,20);
    c.fillStyle=color;c.fillRect(l+14,t+8,12,9);c.fillRect(l+26,t+10,3,5);
    c.fillStyle='#fff';c.fillRect(l+14,t+8,9,2);
    c.fillStyle='#112033';c.fillRect(p.x-5,t+33,10,4);c.fillRect(p.x-2,t+37,4,4);
    c.fillStyle=color;c.fillRect(p.x-5,t+32,10,3);c.fillRect(p.x-2,t+35,4,4);
  }
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=flag?'#fff9e9':color;
  c.fillText(text,Math.round(p.x)+(flag?11:0),t+17);c.restore();
}
function army(p){
  const dir=p.t?-1:1;
  if(mode==='11'){
    for(const u of match.army(p.t))art.unit(c,u.kind,p.t,u.x/markerScale(),u.y/markerScale(),1,false,0,dir);
    label(p,-106,p.name,team[p.t],p.t?'#782d2b':'#144675',true);
    return;
  }
  // 三种小兵组成起点图标，表示一支队伍的位置，人数不代表最终兵力。
  ring(p,51,18,team[p.t],'#16223257');
  c.save();c.translate(p.x,p.y);c.scale(1.34,1.34);
  art.unit(c,'mage',p.t,-dir*23,-1,1,false,0,dir);
  art.unit(c,'archer',p.t,0,6,1,false,0,dir);
  art.unit(c,'guard',p.t,dir*23,0,1,false,0,dir);c.restore();
  label(p,-68,p.name,team[p.t],p.t?'#782d2b':'#144675',true);
}
/* 全图模式增大可点击旗标，放大后逐步回归实际地形像素。标记与地形共用相同锚点。 */
const markerScale=()=>Math.max(1,2.1/zoom);
/* 圈的半径表示实战争夺范围，随地图缩放。图标与名牌另行缩放，放大后仍留出桥名位置。 */
function prizeMarker(p,scale,compact){
  const r=match.prize.radius/scale;
  c.save();c.translate(p.x,p.y);
  if(compact){
    c.scale(.53,.53);
    art.ticket(c,0,16,0);
    label({x:0,y:0},-40,'招募券',gold,'#812838');
  }else{
    const center={x:0,y:0};
    ring(center,r,r,'#6d1f32','#f1383355');
    c.setLineDash([8,5]);ring(center,r-2,r-2,'#ffed89','#71253655');c.setLineDash([]);
    label(center,-Math.max(68,r+24),'✦ 招募券',gold,'#812838');
    label(center,Math.max(58,r+24),match.prize.place,'#fff1bc','#12263ae8');
    c.scale(1.42,1.42);
    art.ticket(c,0,7,0);
  }
  c.restore();
}
/* 窄屏全图不挤压长名牌，用阵营颜色与编号标出各队。放大后恢复人物与名称。 */
function compactMarkers(){
  const factor=W/canvas.clientWidth/zoom;
  c.save();c.scale(factor,factor);
  const toScreen=p=>({x:p.x/factor,y:p.y/factor});
  if(more)for(const p of world.reserves)ring(toScreen(p),3,3,'#ffe58a','#372f21ba');
  for(const p of match.sites){
    const q=toScreen(p);
    c.save();c.translate(q.x,q.y);c.scale(.5,.5);
    art.site(c,-1,0,0,.35);
    c.scale(1.5,1.5);art.gem(c,p.drop,7,-10);c.restore();
  }
  prizeMarker(toScreen(match.prize),factor,true);
  for(const p of match.guests){
    const q=toScreen(p);
    ring(q,6,6,'#382849',purple);
  }
  c.font='bold 12px Consolas,monospace';c.textAlign='center';c.textBaseline='middle';
  for(const p of starts){
    const q=toScreen(p);
    ring(q,10,10,team[p.t],p.t?'#782d2b':'#144675');
    c.fillStyle='#fff';c.fillText(p.name.match(/\d+/)?.[0]||'1',q.x,q.y+.5);
  }
  c.restore();
}
function markers(){
  if(canvas.clientWidth*zoom<850){compactMarkers();return}
  const ratio=markerScale(),scaled=p=>({...p,x:p.x/ratio,y:p.y/ratio});
  c.save();c.scale(ratio,ratio);
  if(more)for(const p of world.reserves.map(scaled)){
    c.save();ring(p,13,13,'#33281c','#372f21aa');c.setLineDash([5,4]);
    ring(p,11,11,'#ffe395','#96733644');c.restore();
  }
  world.bridges.forEach((p,i)=>{
    if(dist(p,match.prize)>0)label(scaled(p),58,['北岭桥','松风桥','河心岛','芦泽桥','落霞桥'][i],'#fff1bc','#12263ae8');
  });
  prizeMarker(scaled(match.prize),ratio,false);
  for(const p of match.sites.map(scaled)){
    ring(p,25,11,'#5b3c21','#7957367d');ring(p,23,9,gold,'#c6771033');
    c.save();c.translate(p.x,p.y);c.scale(1.5,1.5);
    art.site(c,-1,0,0,.35);art.gem(c,p.drop,12,-17);c.restore();
  }
  for(const p of match.guests.map(scaled)){
    ring(p,22,10,purple,'#51275c77');c.save();c.translate(p.x,p.y);
    const size=types[p.kind].hero?1.18:1.4;
    c.scale(size,size);art.unit(c,p.kind,-1,0,0,1,false,0,p.x*ratio>W/2?-1:1);c.restore();
    label(p,-68,'✦ '+types[p.kind].name,purple,'#33244f');
  }
  starts.map(scaled).forEach(army);c.restore();
}
/* 叠层按通行格逐格生成，只在切换种子或图例选项时重绘。 */
const terrain=window.RealmTerrain;
for(const key of ['road','grass','forest','marsh','hill']){
  const rule=terrain.rules[key],b=document.createElement('button');
  b.innerHTML='<i style="--swatch:'+rule.color+'"></i>'+rule.name+'<small>'+rule.info+'</small>';
  b.title='在地图上高亮'+rule.name;b.setAttribute('aria-pressed','false');b.dataset.key=key;
  b.onclick=()=>{
    highlight=highlight===key?null:key;shade=null;
    for(const el of $('groundKey').children)el.setAttribute('aria-pressed',String(el.dataset.key===highlight));
    draw();
  };
  $('groundKey').append(b);
}
function drawMask(){
  if(!shade){
    shade=document.createElement('canvas');shade.width=W/16;shade.height=H/16;
    const mask=shade.getContext('2d');
    for(let row=0;row<shade.height;row++)for(let col=0;col<shade.width;col++){
      const chosen=world.terrainAt(col*16+8,row*16+8)===highlight;
      mask.fillStyle=chosen?terrain.rules[highlight].color+'a8':'#041124a8';
      mask.fillRect(col,row,1,1);
    }
  }
  c.drawImage(shade,0,0,W,H);
}
function draw(){
  c.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);c.imageSmoothingEnabled=false;
  c.drawImage(world.ground,0,0);world.drawWater(c,1,x,y,W/zoom,H/zoom);
  if(highlight)drawMask();
  if(origin){
    c.beginPath();c.moveTo(origin.x,origin.y);
    path.forEach(p=>c.lineTo(p.x,p.y));c.lineJoin='round';c.lineCap='round';
    c.lineWidth=12/zoom;c.strokeStyle='#1e2834a8';c.stroke();
    c.lineWidth=6/zoom;c.strokeStyle='#fff6af';c.setLineDash([14/zoom,18/zoom]);c.stroke();c.setLineDash([]);
  }
  if(!plain)markers();
  for(const p of [origin,goal])if(p){
    ring(p,20/zoom,20/zoom,'#14272e','#faf4bd');ring(p,13/zoom,13/zoom,'#fff4cc',p===origin?'#328eed':'#e96642');
  }
}
function point(e){
  const rect=canvas.getBoundingClientRect();
  return {x:x+(e.clientX-rect.left)*W/rect.width/zoom,y:y+(e.clientY-rect.top)*H/rect.height/zoom};
}
function magnify(k,a={x:x+W/(zoom*2),y:y+H/(zoom*2)}){
  const last=zoom;zoom=clamp(zoom*k,1,7);
  x=a.x-(a.x-x)*last/zoom;y=a.y-(a.y-y)*last/zoom;limit();draw();
}
/* 点击名牌或物资时吸附到脚下。窄屏图标按屏幕像素绘制，命中框也需要反算成世界坐标。 */
function markerAt(p){
  if(plain)return null;
  const prize=match.prize;
  if(canvas.clientWidth*zoom<850){
    const factor=W/canvas.clientWidth/zoom;
    if(Math.abs(p.x-prize.x)<=22*factor&&p.y>=prize.y-31*factor&&p.y<=prize.y+11*factor)return prize;
    return focus.find(q=>dist(q,p)<=11*factor);
  }
  const scale=markerScale();
  if(Math.abs(p.x-prize.x)<=54*scale&&Math.abs(p.y-prize.y)<=Math.max(86*scale,prize.radius+42*scale))return prize;
  return focus.find(q=>Math.abs(q.x-p.x)<=42*scale&&p.y>=q.y-scale*(q.name&&mode==='11'?124:q.name||q.guest?87:36)&&p.y<=q.y+19*scale);
}
/* 路线距离按实际折线计算，不把河流与树木当成平地。 */
function measure(p){
  const marker=markerAt(p);
  const spot=marker?{x:marker.x,y:marker.y}:nav.nearest(p.x,p.y);
  $('route').hidden=false;
  if(!origin||goal){
    origin=spot;goal=null;path=[];$('route').textContent='已选起点，点击目的地';
  }else{
    path=nav.route(origin.x,origin.y,spot.x,spot.y);goal=path.at(-1)||origin;
    let length=0,prev=origin;for(const q of path){length+=dist(q,prev);prev=q}
    const duration=nav.travelTime(origin.x,origin.y,path,types.guard.speed);
    $('route').textContent=dist(spot,goal)>1||!Number.isFinite(duration)?'无法抵达该点':
      '行程 '+(length/16).toFixed(1)+' 格　·　盾卫约 '+duration.toFixed(1)+' 秒';
  }
  draw();
}
function inspect(p){
  const marker=markerAt(p),t=terrain.get(world,p.x,p.y);
  const gem=gems[marker?.drop];
  $('readout').hidden=false;
  $('readout').textContent=marker?.rare?marker.place+' · 招募券可招募一位英雄':
    gem?'补给箱 · '+gem.name+'　'+gem.effect:t.name+'　'+t.info;
}
canvas.onpointerleave=()=>$('readout').hidden=true;
canvas.onpointerdown=e=>{
  inspect(point(e));
  if(e.button!==0||drag)return;
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x,y,a:e.clientX,b:e.clientY,moved:false};
};
canvas.onpointermove=e=>{
  if(!drag){inspect(point(e));return}
  if(drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.a,dy=e.clientY-drag.b,r=canvas.getBoundingClientRect();
  if(Math.hypot(dx,dy)<5&&!drag.moved)return;
  drag.moved=true;canvas.style.cursor='grabbing';
  x=drag.x-dx*W/r.width/zoom;y=drag.y-dy*H/r.height/zoom;limit();
  if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;draw()})}
};
canvas.onpointerup=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.moved)measure(point(e));drag=null;canvas.style.cursor='';
};
canvas.onpointercancel=()=>{drag=null;canvas.style.cursor=''};
canvas.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.22:1/1.22,point(e))};
function setPlain(b){
  plain=b;$('layers').textContent=plain?'显示标记':'纯地形';
  $('layers').setAttribute('aria-pressed',String(plain));draw();
}
$('layers').onclick=()=>setPlain(!plain);
$('locatePrize').onclick=()=>{
  // 定位不改测距起点，允许玩家先选出发地，再放大查看桥上的争夺圈。
  plain=false;zoom=Math.max(zoom,2.4,900/canvas.clientWidth);
  x=match.prize.x-W/(2*zoom);y=match.prize.y-H/(2*zoom);
  limit();setPlain(false);
};
$('reserve').onclick=()=>{
  more=!more;$('reserve').setAttribute('aria-pressed',String(more));setPlain(false);
};
$('zoomIn').onclick=()=>magnify(1.4);$('zoomOut').onclick=()=>magnify(1/1.4);
$('reset').onclick=()=>{
  if(highlight)$('groundKey').querySelector('[aria-pressed="true"]').click();
  if(more)$('reserve').click();
  setPlain(false);reset();
};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
  mode=b.dataset.mode;setPlain(false);layout();
});
$('seed').oninput=()=>$('seed').setCustomValidity('');
$('seedForm').onsubmit=e=>{
  e.preventDefault();const el=$('seed'),n=Number(el.value);
  if(!Number.isInteger(n)||n<0||n>4294967295){
    el.setCustomValidity('请输入 0 到 4294967295 之间的整数');el.reportValidity();return;
  }
  build(n);
};
$('roll').onclick=()=>{
  $('seed').setCustomValidity('');build(crypto.getRandomValues(new Uint32Array(1))[0]);
};
window.addEventListener('resize',draw);
window.addEventListener('keydown',e=>{if(e.key==='Escape')reset()});
if(matchMedia('(pointer:coarse), (max-width:635px)').matches)$('msg').textContent='点两处测行军路线　·　按 ＋ 放大后拖动地图';
build(seed);
})().catch(error=>{document.getElementById('mode').textContent='地图加载失败，请重新打开';console.error(error)});
