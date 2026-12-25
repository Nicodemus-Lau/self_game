/* 战场输入和绘制共用同一组地图坐标。游戏规则只接收逻辑位置，不依赖浏览器像素或帧率。 */
(() => {
'use strict';
const {points}=window.MuFront;
const point=t=>typeof t==='number'?points[t]:t;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));

function attach({state,select,order,site,readSite,armed,spell,cast}) {
 const map=document.getElementById('map'), ctx=document.getElementById('units').getContext('2d');
 let army=[], drag=null, ping=null, cursor=null;
 function preview(){
   const i=spell();
   if(i===null||!cursor)return null;
   return {i,...cursor,radius:window.MuMagic.spells[i].radius};
 }
 /* 使用当前视口的真实边界换算 1200×840 地图，避免浏览器缩放或左右留白影响右键目的地。 */
 function coords(e){
   const box=map.getBoundingClientRect();
   return {x:clamp((e.clientX-box.left)*1200/box.width,0,1200),y:clamp((e.clientY-box.top)*840/box.height,0,840)};
 }
 function nearest(p){
   let found=null, best=45;
   for(const u of army){
     const d=Math.hypot(u.x-p.x,u.y-p.y);
     if(d<best){found=u;best=d}
   }
   return found;
 }
 function spot(e,p){
   const b=e.target.closest('.site');
   if(b)return Number(b.dataset.do.split(':')[1]);
   const k=points.findIndex(q=>Math.hypot(q.x-p.x,q.y-p.y)<51);
   return k<0?null:k;
 }
 function send(p,unit,index){
   if(!state())return;
   if(unit&&unit.owner!==0){
     order({enemy:unit.id});
   }else order(index??p);
 }
 /* 指针按下时锁定目标，避免快跑的单位在抬起时已经走出命中区域。右键无须等到抬起。 */
 map.addEventListener('contextmenu',e=>e.preventDefault());
 map.addEventListener('pointerdown',e=>{
   const s=state();
   if(!s||s.result||e.isPrimary===false||![0,2].includes(e.button))return;
   e.preventDefault();
   const p=coords(e), icon=e.target.closest('.plate,.pin,.force,.relic');
   // 瞄准优先于地名、部队和拖选。按下后可继续拖动预览，抬起才扣除魔力。
   if(spell()!==null){
     if(e.button===2){drag=null;cast(null);return}
     cursor=p;drag={id:e.pointerId,spell:spell()};map.setPointerCapture(e.pointerId);return;
   }
   const k=spot(e,p),hit=nearest(p);
   // 兵旗经过地名牌时保留直接点选能力，旗帜之外的标签仍用来指定据点。
   const unit=hit&&(!icon||(Math.abs(hit.x-p.x)<31&&Math.abs(hit.y-p.y)<27))?hit:null;
   if(e.button===2){drag=null;send(p,unit,k);return}
   drag={id:e.pointerId,start:p,p,k,unit,add:e.shiftKey,box:false,relic:!!e.target.closest('.relic')};
   map.setPointerCapture(e.pointerId);
 });
 map.addEventListener('pointermove',e=>{
   const p=coords(e);
   cursor=p;
   if(spell()!==null||drag?.spell!=null){map.style.cursor='crosshair';return}
   if(!drag){
     const u=nearest(p);
     map.style.cursor=u&&u.owner===0?'pointer':'crosshair';
     return;
   }
   if(drag.id!==e.pointerId)return;
   drag.p=p;
   if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>10)drag.box=true;
 });
 function cancel(){drag=null}
 map.addEventListener('pointerleave',()=>{if(!drag)cursor=null});
 map.addEventListener('pointercancel',cancel);
 map.addEventListener('lostpointercapture',cancel);
 map.addEventListener('pointerup',e=>{
   if(!drag||e.pointerId!==drag.id||e.button!==0||!state())return;
   if(drag.spell!=null){
     const active=drag.spell;drag=null;
     if(active===spell()){
       const r=map.getBoundingClientRect();
       if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)cast(null);
       else cast(coords(e));
     }
     return;
   }
   const {start,p,k,box,unit,add,relic}=drag;drag=null;
   if(box){
     const contains=u=>u.x>=Math.min(start.x,p.x)-10&&u.x<=Math.max(start.x,p.x)+10&&
       u.y>=Math.min(start.y,p.y)-10&&u.y<=Math.max(start.y,p.y)+10;
     const chosen=army.filter(u=>u.owner===0&&contains(u)).map(u=>u.id);
     if(chosen.length)select(chosen,add);
   }else if(relic&&k!==null&&readSite(k))return;
   else if(armed())send(start,unit,k);
   else if(unit&&unit.owner===0)select([unit.id],add);
   else if(k!==null&&(!unit||state().chapter===3))site(k);
   else send(start,unit,null);
 });

 /* 同一目标允许多队驻守，错开重叠的旗帜。偏移只影响绘制与点选，不影响射程和占领。 */
 function gather(s){
   const front=s.chapter!==3, chosen=s.group;
   const display=[];
   function put(u,id,owner){
     if(u.down||u.hp<=0)return;
     const path=front?u.path:(u.target===null?[]:[point(u.target)]);
     const target=front?(owner?s.squads:s.enemies)[u.target]:u.fireAt;
     display.push({id,owner,x:u.x,y:u.y,source:u,path,hp:u.hp,max:u.max,
       moving:!!path?.length,dx:path?.[0]?.x-u.x||0,
       tag:front?(owner?'敌':String(id+1)):String(Math.ceil(u.hp/100)),
       selected:!owner&&chosen.includes(id),boost:!!u.boost,target,
       cargo:front&&!owner&&window.MuFront.item(s,id)>=0});
   }
   if(front){s.squads.forEach((u,i)=>put(u,i,0));s.enemies.forEach((u,i)=>put(u,i,1))}
   else s.columns.forEach(c=>put(c,c.id,c.owner));
   for(let i=0;i<display.length;i++){
     const a=display[i];
     for(let j=0;j<i;j++){
       const b=display[j], dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
       if(d>=64)continue;
       const shift=(64-d)/2;
       const x=d>2?dx/d:1,y=d>2?dy/d:0;
       a.x+=x*shift;b.x-=x*shift;a.y+=y*shift;b.y-=y*shift;
     }
   }
   for(const a of display){
     a.x=clamp(a.x,36,1164);a.y=clamp(a.y,36,810);
     if(a.target){
       const b=display.find(v=>v.source===a.target);
       a.target=b?{x:b.x,y:b.y}:{x:a.target.x,y:a.target.y};
     }
   }
   return display;
 }
 /* 用流动虚线区分行军命令和实际交火，特别标出当前选择的终点。 */
 function route(u,elapsed){
   if(u.owner!==0||!u.path?.length)return;
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
   ctx.beginPath();ctx.moveTo(u.x,u.y);
   for(const p of u.path)if(p)ctx.lineTo(p.x,p.y);
   ctx.lineWidth=u.selected?8:6;ctx.strokeStyle='#0d292bb0';ctx.stroke();
   ctx.setLineDash([11,9]);ctx.lineDashOffset=-elapsed*30;ctx.lineWidth=u.selected?4:3;
   ctx.strokeStyle=u.selected?'#ffe598':'#aae7d9';ctx.stroke();
   const goal=u.path.at(-1);
   if(goal&&u.selected){
     ctx.setLineDash([]);ctx.beginPath();ctx.ellipse(goal.x,goal.y,24,13,0,0,Math.PI*2);ctx.stroke();
   }
   ctx.restore();
 }
 /* 城防使用真实锁定的目标，短线为守军还击，数字牌下方的细条表示当前驻军剩余兵力。 */
 function defenses(s){
   ctx.save();
   const colors=['#7af5d3','#ff8862','#cd9cff'];
   for(const [i,p] of points.entries()){
     const id=s.defenders?.[i],target=id&&army.find(u=>u.id===id);
     const tint=colors[s.owners[i]];
     if(target){
       const t=(s.elapsed*1.8+i*.07)%1;
       const a=Math.max(0,t-.27);
       const pos=f=>[p.x+(target.x-p.x)*f,p.y-18+(target.y-p.y+18)*f-40*f*(1-f)];
       ctx.beginPath();ctx.moveTo(...pos(a));ctx.lineTo(...pos(t));
       ctx.strokeStyle='#172331';ctx.lineWidth=6;ctx.stroke();
       ctx.strokeStyle=tint;ctx.lineWidth=3;ctx.stroke();
       const [x,y]=pos(t);
       ctx.fillStyle='#fff7c4';ctx.fillRect(x-3,y-3,6,6);
     }
     if(target||s.wounds[i]>.1){
       ctx.fillStyle='#0b161a';ctx.fillRect(p.x-36,p.y-48,72,8);
       ctx.fillStyle=tint;
       // 溃散一队后编制会减少，以最近一次开火时的满编为基准避免血条反复跳满。
       const first=initial[i]??s.troops[i];
       initial[i]=Math.max(first,s.troops[i]);
       const hp=s.troops[i]-s.wounds[i]/100;
       ctx.fillRect(p.x-34,p.y-46,68*Math.max(0,hp)/Math.max(1,initial[i]),4);
     }else initial[i]=null;
   }
   ctx.restore();
 }
 let initial=[];
 function paint(){
   const s=state();if(!s)return;
   ctx.clearRect(0,0,1200,840);
   army=gather(s);
   // 当行军队列遮挡地名时，临时移到建筑另一边。南侧地图边界不足以继续下移。
   const labels=document.getElementById('sites').children;
   for(let k=0;k<labels.length;k++){
     const p=points[k];
     const over=army.some(u=>Math.abs(u.x-p.x)<72&&u.y-p.y>20&&u.y-p.y<101);
     labels[k].classList.toggle('shift',over);
   }
   army.forEach(u=>route(u,s.elapsed));
   const aim=preview();
   window.MuSpellFX.draw(ctx,s,aim,'ground');
   if(s.chapter===3)defenses(s);
   ctx.save();window.MuUnits.draw(ctx,army,s.elapsed);ctx.restore();
   window.MuSpellFX.draw(ctx,s,aim,'air');
   if(ping){
     // 鼠标反馈按实际时间淡出，战术暂停期间下令也能获得落点反馈。
     const t=(performance.now()-ping.at)/620;
     if(t>1)ping=null;
     else{
       ctx.save();ctx.translate(ping.x,ping.y);ctx.globalAlpha=1-t;
       ctx.strokeStyle=ping.hostile?'#ff8964':'#fff7ad';ctx.lineWidth=4;
       ctx.beginPath();ctx.arc(0,0,9+32*t,0,Math.PI*2);ctx.stroke();
       for(let i=0;i<4;i++){
         ctx.rotate(Math.PI/2);ctx.beginPath();ctx.moveTo(21,-9);ctx.lineTo(12,0);ctx.lineTo(21,9);ctx.stroke();
       }
       ctx.restore();
     }
   }
   if(drag?.box){
     const {start,p}=drag;
     ctx.save();ctx.fillStyle='#70ebbe32';ctx.strokeStyle='#dcfff2';ctx.lineWidth=2;
     ctx.beginPath();ctx.rect(start.x,start.y,p.x-start.x,p.y-start.y);ctx.fill();ctx.stroke();ctx.restore();
   }
 }
 function mark(target,hostile){
   const p=point(target);ping=p?{x:p.x,y:p.y,at:performance.now(),hostile}:null;
 }
 return {paint,mark,cancel,reset(){cursor=null;army=[];initial=[];drag=null;ping=null}};
}
window.MuField={attach};
})();
