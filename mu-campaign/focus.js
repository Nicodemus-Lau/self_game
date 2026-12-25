/* 一条连续的缩放轴驱动三种空间尺度。倍率按指数递增，滚轮每刻都改变
   相同的相对距离；两个分界各保留一小段回差，避免触控板的惯性反复切层。 */
(()=>{
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const home=[1,7.5,13.55],min=0,max=18.35;
const cut=[4.95,13.3],back=[4.45,12.6];
function create({scene,local,view,select,render,changed,clearHover}){
 const stage=document.getElementById('theater'),map=document.getElementById('atlas'),detail=document.getElementById('district');
 const ghost=document.getElementById('flyover'),label=document.getElementById('scaleName');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let z=1,goal=1,cursor,animations=[],lastLabel='',snapToSelection=false;
 const center=()=>({x:stage.clientWidth/2,y:stage.clientHeight/2});
 const active=()=>view().level===2?detail:map;
 function stop(){
  for(const a of animations)a.cancel();
  animations=[];ghost.hidden=true;
 }
 function apply(){
  const v=view();
  v.globeZoom=2**((clamp(z,0,cut[0])-1)/4.1);
  v.mapZoom=2**((clamp(z,back[0],cut[1])-7.5)/3.25);
  v.detailZoom=2**((clamp(z,back[1],max)-back[1])/4.4);
  const zoom=[v.globeZoom,v.mapZoom,v.detailZoom][v.level];
  stage.dataset.zoom=zoom.toFixed(3);
  stage.dataset.depth=z.toFixed(3);
  stage.style.setProperty('--depth-pct',100*z/max+'%');
  const name=['世界','国家','近景'][v.level]+'  '+zoom.toFixed(1)+'×';
  if(lastLabel!==name){label.textContent=name;lastLabel=name}
 }
 function reset(){
  stop();z=goal=home[view().level];cursor=null;scene.anchor?.();local.enter?.();apply();
 }
 /* 切层时临时保留一张退出层的实际画面。围绕同一处地标推进或拉远，
    下层在原生清晰度上绘制，过渡结束立即停止额外的图层合成。 */
 function capture(){
  stop();
  if(reduced.matches)return;
  const source=active();
  if(!source.width||!source.height)return;
  ghost.width=source.width;ghost.height=source.height;
  ghost.getContext('2d',{alpha:false}).drawImage(source,0,0);
 }
 function blend(closer,from,to){
  if(reduced.matches)return;
  const main=active(),duration=closer?410:360;
  const opts={duration,easing:'cubic-bezier(.22,.6,.31,1)'};
  const delta='translate('+(to.x-from.x)+'px,'+(to.y-from.y)+'px)';
  const origin=p=>p.x+'px '+p.y+'px';
  ghost.style.transformOrigin=origin(from);
  ghost.hidden=false;
  const out=ghost.animate([
   {opacity:1,transform:'none'},
   {opacity:closer?.92:.76,offset:.32},
   {opacity:0,transform:delta+' scale('+(closer?2.55:.55)+')'}
  ],opts);
  // 外层始终铺满视口。拉远时用目标地块在大地图上的投影作为缩放支点。
  const start=closer?'scale(.86)':'scale(2.15)';
  const entry=main.animate([
   {transform:start,transformOrigin:origin(to),filter:'brightness(.8)'},
   {transform:'none',transformOrigin:origin(to),filter:'brightness(1)'}
  ],opts);
  animations=[out,entry];
  out.onfinish=()=>{if(animations[0]===out){ghost.hidden=true;animations=[]}};
 }
 function switchTo(level,id,manual){
  const v=view(),old=v.level,closer=level>old;
  const mid=center();
  const origin=old===2?mid:scene.point(id);
  if(old!==level)capture();
  select(id);v.level=level;clearHover();
  if(old!==level)scene.anchor?.();
  if(level!==2)local.focus('');
  if(level===2&&old!==2)local.enter?.();
  if(level===1){scene.anchor?.();scene.center(id)}
  if(level===0&&old!==0)scene.center(id);
  if(manual&&old!==level)z=goal=home[level];
  if(manual&&old===level)goal=z;
  apply();render();
  if(old!==level){
   const far=level===2?mid:scene.point(id);
   const visible=p=>p&&p.x>=0&&p.x<=mid.x*2&&p.y>=0&&p.y<=mid.y*2?p:mid;
   blend(closer,visible(origin),visible(far));
   cursor=mid;
   if(level!==2)scene.anchor?.(mid.x,mid.y);
  }
  changed();
 }
 function jump(level,id){
  if(!Number.isInteger(level)||level<0||level>2)return;
  switchTo(level,id,true);
 }
 /* 支持像素、行、整页三类 WheelEvent。大幅惯性输入分配给后续帧，
    不让单个异常大的事件直接越过整张国家地图。 */
 function zoom(steps,x,y,selected=false){
  if(!Number.isFinite(steps)||!steps)return;
  const mid=center();
  cursor=Number.isFinite(x)&&Number.isFinite(y)?{x,y}:mid;
  snapToSelection=selected;
  const v=view();
  if(selected&&v.level!==2){
   const p=scene.point(v.selected);
   if(p&&p.x>=0&&p.y>=0&&p.x<=2*mid.x&&p.y<=2*mid.y)cursor=p;
  }
  if(v.level===2)local.anchor?.(cursor.x,cursor.y);
  else scene.anchor?.(cursor.x,cursor.y);
  clearHover();
  // 立即响应相反方向的输入，抵消尚未用尽的惯性。
  if((goal-z)*steps<0)goal=z;
  goal=clamp(goal+steps,min,max);
 }
 function wheel(e,x,y){
  const step=e.deltaMode===1?e.deltaY*32:e.deltaMode===2?e.deltaY*120:e.deltaY;
  zoom(-clamp(step*(e.ctrlKey?.044:.01),-1.65,1.65),x,y);
 }
 function step(dt){
  if(goal===z)return false;
  const v=view(),level=v.level;
  const before=z;
  const ease=reduced.matches?1:1-Math.exp(-Math.min(.07,dt)*14);
  z+=clamp((goal-z)*ease,-1.28,1.28);
  if(Math.abs(goal-z)<.008)z=goal;
  const down=level<2&&z>=cut[level],up=level>0&&z<=back[level-1];
  if(down||up){
   let id=v.selected;
   if(level<2&&!snapToSelection){
    const hit=scene.hit(cursor.x,cursor.y);
    if(hit>=0)id=hit;
    else if(down&&level===1){
     // 空海域没有聚落模型。停在岸线层，不能突然传送回遥远的上一个选区。
     z=goal=cut[1]-.015;apply();return true;
    }
   }
   switchTo(level+(down?1:-1),id,false);
  }else if(before!==z)apply();
  return true;
 }
 function interrupt(){
  goal=z;stop();scene.anchor?.();
 }
 return {reset,zoom,wheel,step,jump,interrupt};
}
globalThis.MuFocus={create};
})();
