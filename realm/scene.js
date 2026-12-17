/* 战场视图。逻辑坐标以地形像素计，单位的点击点、选中圈和小地图都以脚底为锚。 */
(() => {
'use strict';
const {dist,clamp,types,campRange,pickupRange,gems}=window.Realm, art=window.RealmArt;
const teamColor=['#65c9ff','#ff7567'];
function buffer(w,h){
  const c=document.createElement('canvas'); c.width=w;c.height=h;return c;
}
class Scene {
  constructor(game,canvas,mini){
    this.game=game;this.world=game.world;this.view=canvas;this.mini=mini;
    this.ctx=canvas.getContext('2d',{alpha:false});this.map=mini.getContext('2d',{alpha:false});
    this.zoom=1;
    this.fog=buffer(this.world.width/4,this.world.height/4);
    // 大图、缩略图按比例分两次预采样，避免全图模式下每帧缩小整张地表。
    this.far=buffer(this.world.width/2,this.world.height/2);
    this.far.getContext('2d').drawImage(this.world.ground,0,0,this.far.width,this.far.height);
    this.overview=buffer(mini.width,mini.height);
    this.overview.getContext('2d').drawImage(this.far,0,0,mini.width,mini.height);
    this.drag=null;this.hover=null;this.marker=null;this.lightAt=-1;
    this.resize();this.home();
  }
  resize(){
    const {width:w,height:h}=this.view.getBoundingClientRect();
    // 低矮屏幕优先容纳分队与附近的补给。大屏用整数地形图，文字在屏幕分辨率下绘制。
    this.w=this.view.width=Math.max(1,Math.round(w));this.h=this.view.height=Math.max(1,Math.round(h));
    this.base=Math.min(Math.max(w/790,1.16),h/315);
    this.minZoom=Math.min(w/this.world.width,h/this.world.height)/this.base;
    this.zoom=Math.max(this.minZoom,this.zoom);
    this.scale=this.base*this.zoom;
    this.ctx.imageSmoothingEnabled=false;
    this.vw=this.w/this.scale;this.vh=this.h/this.scale;
    this.center(this.cx??this.world.starts[0].x,this.cy??this.world.height/2);
  }
  center(x,y){
    // 缩小至全图时按短边留空，避免镜头越界或裁去最南、最北两条路。
    this.cx=this.vw>=this.world.width?this.world.width/2:clamp(x,this.vw/2,this.world.width-this.vw/2);
    this.cy=this.vh>=this.world.height?this.world.height/2:clamp(y,this.vh/2,this.world.height-this.vh/2);
    this.x=this.cx-this.vw/2;this.y=this.cy-this.vh/2;
  }
  home(){
    // 开局展示小队与补给；开战后跟随一名实际队员，避免把镜头移到分队之间的空地。
    const u=this.game.leader(this.game.army(0));
    if(this.game.time&&u)this.center(u.x,u.y);
    else this.center(this.world.starts[0].x+(this.vw<550?181:145),this.world.height/2);
  }
  pos(x,y){return {x:this.x+x/this.scale,y:this.y+y/this.scale}}
  magnify(k,x=this.w/2,y=this.h/2){
    const anchor=this.pos(x,y);
    this.zoom=clamp(this.zoom*k,this.minZoom,2.45);this.resize();
    const after=this.pos(x,y);
    this.center(this.cx+anchor.x-after.x,this.cy+anchor.y-after.y);
  }
  sees(p){
    const g=this.game;
    return p.team===0||g.units.some(u=>!u.team&&u.hp>0&&dist(u,p)<g.vision(u));
  }
  /* 绘制低分辨率渐变迷雾，远处仍可辨认地标，未侦察到的敌兵不显示也不可点选。 */
  lighting(){
    const c=this.fog.getContext('2d');
    c.globalCompositeOperation='source-over';
    c.clearRect(0,0,this.fog.width,this.fog.height);
    c.fillStyle='rgba(13,24,56,.32)';c.fillRect(0,0,this.fog.width,this.fog.height);
    c.globalCompositeOperation='destination-out';
    const reveal=(p,r)=>{
      const x=p.x*.25,y=p.y*.25;
      r*=.25;
      const grad=c.createRadialGradient(x,y,r*.76,x,y,r*1.2);
      grad.addColorStop(0,'#000');grad.addColorStop(1,'#0000');c.fillStyle=grad;
      c.fillRect(x-r*1.2,y-r*1.2,r*2.4,r*2.4);
    };
    for(const u of this.game.units)if(!u.team)reveal(u,this.game.vision(u));
    this.lightAt=this.game.time;
  }
  hit(p,touch=false){
    const pad=touch?Math.max(4,10/this.scale):0;
    let best=null,low=Infinity;
    const g=this.game;
    for(const u of [...g.units,...g.guests]){
      if(u.team===1&&!this.sees(u))continue;
      const hero=types[u.kind].hero;
      const dx=Math.abs(p.x-u.x),dy=Math.abs(p.y-u.y+(hero?19:11));
      const score=dx*dx+dy*dy*.65;
      if(dx<=(hero?16:12)+pad&&dy<=(hero?23:16)+pad&&score<low){best=u;low=score}
    }
    // 放大时可单独点选守在券上的队员。全景的券标和牌子使用屏幕像素，命中范围也按比例换算。
    if(best)return best;
    if(g.prize){
      const r=this.prizeBox,x=(p.x-this.x)*this.scale,y=(p.y-this.y)*this.scale;
      if(r?.point===g.prize&&Math.abs(x-r.x)<=r.w/2&&Math.abs(y-r.y)<=r.h/2)return g.prize;
      const scale=Math.max(1,.72/this.scale);
      if(Math.abs(p.x-g.prize.x)<=23*scale+pad&&Math.abs(p.y-g.prize.y+16*scale)<=21*scale+pad)return g.prize;
    }
    const camp=g.sides[0].camp;
    // 远景宝石是 15 像素的方形按钮，触屏额外提供与部队一致的容差。
    const reach=8/this.scale+pad;
    return g.sites.find(s=>this.scale<.58?Math.abs(p.x-s.x)<reach&&Math.abs(p.y-s.y)<reach:
      Math.abs(p.x-s.x)<22+pad&&Math.abs(p.y-s.y+12)<20+pad)||
      (camp&&Math.abs(p.x-camp.x)<46&&Math.abs(p.y-camp.y+19)<30?camp:null);
  }
  ring(x,y,r,color,thick=1.35){
    const c=this.ctx;
    c.beginPath();c.ellipse(Math.round(x),Math.round(y),r,r*.44,0,0,Math.PI*2);
    c.lineWidth=thick+1.8;c.strokeStyle='#12273abb';c.stroke();
    c.lineWidth=thick;c.strokeStyle=color;c.stroke();
  }
  bar(x,y,w,h,ratio,color){
    const c=this.ctx;
    x=Math.round(x-w/2);y=Math.round(y);w=Math.round(w);
    c.fillStyle='#132134';c.fillRect(x-1,y-1,w+2,h+2);
    c.fillStyle='#612e37';c.fillRect(x,y,w,h);
    c.fillStyle=color;c.fillRect(x,y,Math.ceil(w*ratio),h);
    c.fillStyle='#ffffff6b';c.fillRect(x,y,Math.ceil(w*ratio),1);
  }
  label(p,dy,text,color,icon=''){
    const c=this.ctx,s=this.scale;
    const x=Math.round((p.x-this.x)*s);
    let y=Math.round((p.y-this.y-dy)*s);
    const size=clamp(Math.round(8*s),12,16);
    // 英雄靠近屏顶时把提示放到脚下，保证姓名和感叹号完整可读。
    if(p.guest&&y<size+14)y=Math.round((p.y-this.y+9)*s)+size+10;
    if(y<size+10||y>this.h||x<0||x>this.w)return;
    c.save();c.resetTransform();
    c.font='bold '+size+'px "Microsoft YaHei",sans-serif';
    const width=Math.ceil(c.measureText(text).width)+16+(icon?16:0),height=size+10;
    c.translate(clamp(x,width/2+2,this.w-width/2-2)-x,0);
    c.fillStyle='#101d2be8';c.fillRect(x-Math.floor(width/2),y-height,width,height);
    c.strokeStyle=color;c.lineWidth=1;
    c.strokeRect(x-Math.floor(width/2)+.5,y-height+.5,width-1,height-1);
    c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
    if(icon)c.fillText(icon,x-width/2+13,y-height/2+.5);
    c.fillStyle='#fff3d5';c.fillText(text,x+(icon?8:0),y-height/2+.5);
    c.restore();
  }
  /* 争夺范围和结算共用真实半径，不能用人物脚底的扁椭圆替代。
     圈和券先落在地面，守在圈内的任何单位都能照常显示和选中。 */
  drawPrizeZone(p,time){
    const c=this.ctx,s=this.scale,locked=this.game.time+1e-8<p.opensAt;
    const turn=Math.PI*2,top=-Math.PI/2,team=teamColor[p.value<0?1:0];
    c.save();c.translate(p.x,p.y);
    c.beginPath();c.arc(0,0,p.radius,0,turn);
    c.fillStyle=p.contested?'#ff636222':'#ffd64d20';c.fill();
    c.lineWidth=5/s;c.strokeStyle='#2a1827ab';c.stroke();
    if(locked)c.setLineDash([7/s,4/s]);
    c.lineWidth=2/s;c.strokeStyle=p.contested?'#ff8369':'#ffe07a';c.stroke();
    c.setLineDash([]);
    if(p.value){
      c.beginPath();c.arc(0,0,p.radius,top,top+turn*Math.abs(p.value));
      c.lineWidth=4/s;c.strokeStyle=team;c.stroke();
    }
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);c.fillStyle='#442233';c.fillRect(-3,p.radius-3,6,6);
      c.fillStyle='#fff3ac';c.fillRect(-2,p.radius-2,4,4);
    }
    this.ring(0,0,25,'#ffd775');
    art.ticket(c,0,0,time,locked);
    c.restore();
  }
  /* 公告牌在迷雾上层，只公布占领时间，绝不绘制未知的敌军。远景用固定大小的券标，
     近景把进度牌排在圈外。镜头过近或据点靠近屏顶时，牌子可翻到圈下。 */
  drawPrizeStatus(p,time){
    const c=this.ctx,s=this.scale,locked=this.game.time+1e-8<p.opensAt;
    const cx=Math.round((p.x-this.x)*s),cy=Math.round((p.y-this.y)*s);
    const progress=Math.abs(p.value),ally=p.value>0,color=teamColor[ally?0:1];
    const edge=p.contested?'#ff9a77':progress?color:'#ffda73';
    const remaining=Math.ceil((1-progress)*p.duration-1e-8);
    const state=locked?Math.ceil(p.opensAt-this.game.time-1e-8)+' 秒后开放':
      p.contested?'争夺暂停 · '+Math.floor(progress*100)+'%':
      progress?(ally?'蓝方':'红方')+'还需 '+remaining+' 秒':'独占 '+p.duration+' 秒';
    // 短横屏全图只有两百多像素高，使用靠近卷轴的计时牌，避免挡住邻桥和补给。
    const compact=s<.22&&this.h<370;
    const seconds=locked?Math.ceil(p.opensAt-this.game.time-1e-8):remaining;
    const text=compact?(p.contested?'暂停':seconds+' 秒'):'招募券 · '+state;
    c.save();c.resetTransform();
    if(s<.72){
      c.save();c.translate(cx,cy);c.scale(.72,.72);
      art.ticket(c,0,0,time,locked);c.restore();
    }
    c.font='bold '+(s<1?12:14)+'px "Microsoft YaHei",sans-serif';
    const w=Math.ceil(c.measureText(text).width/2)*2+(compact?12:26),h=compact?22:progress?34:28;
    const gap=Math.max(30,Math.round(p.radius*s)+10),above=cy-gap-h/2,below=cy+gap+h/2;
    const x=clamp(compact?cx+w/2+19:cx,w/2+2,this.w-w/2-2);
    // 在顶部全图通报下方留出一行，尤其是横屏、全图视角的北侧桥梁。
    const safeTop=this.w<=675?100:74;
    const y=clamp(compact?cy:above<h/2+safeTop&&below<this.h-h/2?below:above,h/2+2,this.h-h/2-2);
    this.prizeBox={point:p,x,y,w,h};
    c.translate(x,y);c.fillStyle='#100d21';c.fillRect(-w/2-1,-h/2-1,w+2,h+2);
    c.fillStyle=edge;c.fillRect(-w/2,-h/2,w,h);
    c.fillStyle='#311e33';c.fillRect(-w/2+2,-h/2+2,w-4,h-4);
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff3cb';c.fillText(text,0,compact?0:14-h/2);
    if(progress&&!compact){
      c.fillStyle='#635265';c.fillRect(7-w/2,h/2-8,w-14,4);
      c.fillStyle=color;c.fillRect(7-w/2,h/2-8,Math.ceil((w-14)*progress),4);
    }
    c.restore();
  }
  draw(time,ids){
    const c=this.ctx,w=this.world,g=this.game,s=this.scale;
    if(g.time-this.lightAt>=.105)this.lighting();
    if(this.x<0||this.y<0){c.fillStyle='#0e1927';c.fillRect(0,0,this.w,this.h)}
    c.setTransform(s,0,0,s,-this.x*s,-this.y*s);
    // 放大时只拷贝当前视野，远景使用预先缩小的地形，避免每帧缩放整张大图。
    const sx=Math.max(0,Math.floor(this.x)),sy=Math.max(0,Math.floor(this.y));
    const sw=Math.min(w.width-sx,Math.ceil(this.vw)+2),sh=Math.min(w.height-sy,Math.ceil(this.vh)+2);
    if(s<.5){c.imageSmoothingEnabled=true;c.drawImage(this.far,0,0,w.width,w.height);c.imageSmoothingEnabled=false}
    else c.drawImage(w.ground,sx,sy,sw,sh,sx,sy,sw,sh);
    w.drawWater?.(c,time,this.x,this.y,this.vw,this.vh);
    const on=p=>p.x>this.x-64&&p.x<this.x+this.vw+64&&p.y>this.y-18&&p.y<this.y+this.vh+115;
    const objects=[...g.sites,...g.guests,...g.units].filter(on)
      .filter(u=>!u.id||u.team===0||this.sees(u)).sort((a,b)=>a.y-b.y);
    // 营地既不阻挡单位，也没有独立视野。先绘制地面圈和帐篷，保证每个单位都能看见和点选。
    const camps=g.sides.map(s=>s.camp).filter(p=>p&&on(p)&&this.sees(p));
    for(const p of camps){
      if(!p.team){
        c.save();c.beginPath();c.arc(p.x,p.y,campRange,0,Math.PI*2);
        c.fillStyle='#9cffbf16';c.fill();c.setLineDash([4,5]);c.lineWidth=1.1;
        c.strokeStyle='#caffe2c4';c.stroke();c.restore();
      }
      art.camp(c,p.team,p.x,p.y,time);
    }
    this.prizeBox=null;
    const prize=g.prize&&on(g.prize)?g.prize:null;
    if(prize)this.drawPrizeZone(prize,time);
    const lead=g.units.find(u=>ids.has(u.id)&&u.path.length);
    if(lead){
      c.save();c.beginPath();c.moveTo(lead.x,lead.y);
      for(const p of lead.path)c.lineTo(p.x,p.y);
      c.setLineDash([3,4]);c.lineWidth=1.3;c.strokeStyle=lead.order==='attack'?'#ffc19eaa':'#f5ffbbac';c.stroke();c.restore();
    }
    for(const p of objects){
      const {x,y,team}=p;
      if(p.site){
        if(this.hover===p||g.units.some(u=>u.team===0&&dist(u,p)<52)){
          c.save();c.strokeStyle='#ffefa5';c.setLineDash([4,3]);c.lineWidth=1;
          c.beginPath();c.arc(x,y,pickupRange,0,Math.PI*2);c.stroke();c.restore();
        }
        this.ring(x,y,21,teamColor[team]||'#f4db88');
        art.site(c,team,x,y,time);
        art.gem(c,p.drop,x+12,y-17);
      }else{
        if(p.guest){
          this.ring(x,y,16,'#ffdc75',1.7);
          for(let j=0;j<6;j++){
            const a=time*1.5+j*Math.PI/3;
            c.fillStyle=j%2?'#fff9bc':'#ffd955';
            c.fillRect(Math.round(x+17*Math.cos(a)),Math.round(y-13+11*Math.sin(a*2)),2,2);
          }
        }else if(types[p.kind].hero)this.ring(x,y,18,ids.has(p.id)?'#c5ff86':'#ffcf70',2);
        else if(ids.has(p.id))this.ring(x,y,14,'#b3ff81',2);
        else if(this.hover===p)this.ring(x,y,13,team?'#ff9d8b':'#ecffff');
        if(p.barrier>0&&p.barrierUntil>g.time)this.ring(x,y,21,'#80e8ff',2);
        if(p.slowUntil>g.time||p.exposedUntil>g.time)this.ring(x,y,16,p.exposedUntil>g.time?'#ff9d55':'#cba1ff');
        const age=g.time-p.swing;
        art.unit(c,p.kind,team,x,y,time+(p.id||0)*.237,p.walk,age>=0&&age<.32?age/.32+.01:0,p.face||-1);
        if(p.flash>0){c.fillStyle='#fff7bd';c.fillRect(Math.round(x)-2,Math.round(y)-16,4,3)}
      }
    }
    c.drawImage(this.fog,0,0,w.width,w.height);
    // 远景用高对比标记表示目标，小队被缩成几个像素时依然可以下令。
    if(s<.58)for(const p of objects){
      if(p.site){
        // 全景按屏幕像素绘制金框宝石，挑选强化路线不必反复缩放。
        c.save();c.resetTransform();
        const x=Math.round((p.x-this.x)*s),y=Math.round((p.y-this.y)*s);
        c.fillStyle='#151426';c.fillRect(x-7,y-7,15,15);
        c.fillStyle='#ffdb68';c.fillRect(x-6,y-6,13,13);
        c.fillStyle='#523223';c.fillRect(x-5,y-5,11,11);
        art.gem(c,p.drop,x,y);c.restore();continue;
      }
      const color=p.guest?'#da8eff':ids.has(p.id)?'#aaff82':teamColor[p.team];
      const r=(p.guest?4:2.4)/s;
      c.fillStyle='#10182a';c.fillRect(p.x-r-1/s,p.y-r-1/s,2*r+2/s,2*r+2/s);
      c.fillStyle=color;c.fillRect(p.x-r,p.y-r,2*r,2*r);
    }
    this.drawEffects(time);
    for(const p of camps){
      this.label(p,61,p.team?'赤焰行营':'野外休整',teamColor[p.team]);
    }
    for(const p of objects){
      const {x,y,team}=p;
      if(p.site){
        if(Math.abs(p.value)>.001)this.bar(x,y-33,33,3,Math.abs(p.value),p.value>0?'#6dd6ff':'#ff7265');
        else if(this.hover===p)this.label(p,32,gems[p.drop]?.name||'野外补给','#ffcd55');
      }else if(p.guest){
        if(s>=.58)this.label(p,(types[p.kind].hero?49:36)+Math.sin(time*2),types[p.kind].name,'#ffcb4f','!');
      }else{
        if(s<.58)continue;
        const hero=types[p.kind].hero;
        const selected=ids.has(p.id),up=hero?49:p.kind==='guard'||p.kind==='archer'?31:35;
        if(team||selected||hero||p.hp<p.max||this.hover===p||p.kind==='seer'||p.kind==='rider')
          this.bar(x,y-up,21,2,p.hp/p.max,team?'#f56d60':selected?'#92fc85':'#6fd4ff');
        if(hero&&s>.9&&(this.hover===p||selected&&ids.size===1))this.label(p,61,types[p.kind].name,'#ffdd88','★');
        if(selected){
          c.fillStyle='#edffc8';
          c.fillRect(Math.round(x)-3,Math.round(y)-up-7,6,2);c.fillRect(Math.round(x)-1,Math.round(y)-up-5,2,2);
        }
      }
    }
    if(prize)this.drawPrizeStatus(prize,time);
    c.resetTransform();
    if(this.drag){
      const d=this.drag;
      c.fillStyle='#7cdaff30';c.strokeStyle='#d3ffff';c.lineWidth=1.5;
      c.fillRect(d.x,d.y,d.w,d.h);c.strokeRect(d.x,d.y,d.w,d.h);
    }
    this.drawMap(ids);
  }
  drawEffects(time){
    const c=this.ctx;
    for(const f of this.game.fx){
      const t=1-f.ttl/f.life;
      c.fillStyle=f.color;
      if(f.kind==='skill'){
        // 招式名沿人物上方升起，保持屏幕字号固定，以免缩放时难以阅读。
        if(this.scale>.85){
          c.globalAlpha=Math.min(1,(1-t)*3);
          this.label(f,79+23*t,f.text,f.color);
          c.globalAlpha=1;
        }
      }else if(f.kind==='bolt'){
        const x=f.x+t*(f.tx-f.x),y=f.y-12+t*(f.ty-f.y+12)-15*Math.sin(t*Math.PI);
        c.fillRect(Math.round(x),Math.round(y),4,3);
      }else{
        c.globalAlpha=1-t;
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5,r=(f.kind==='blast'?31:14)*t;
          c.fillRect(Math.round(f.x+Math.cos(a)*r),Math.round(f.y-12+Math.sin(a)*r-(f.kind==='spawn'?t*27:0)),3,3);
        }
        c.globalAlpha=1;
      }
    }
    if(this.marker){
      const {x,y,born,color}=this.marker,age=time-born;
      if(age>.7)this.marker=null;
      else {
        c.globalAlpha=1-age/.7;this.ring(x,y,6+age*25,color,2);
        c.globalAlpha=1;
      }
    }
  }
  drawMap(ids) {
    const c=this.map,g=this.game,mini=this.mini;
    // 小地图与迷雾缓冲区各自按比例投影，不能依赖旧地图每四个像素对应一点的比例。
    const mx=mini.width/g.world.width,my=mini.height/g.world.height;
    c.drawImage(this.overview,0,0);
    c.drawImage(this.fog,0,0,mini.width,mini.height);
    const lead=g.units.find(u=>ids.has(u.id)&&u.path.length);
    if(lead){
      c.beginPath();c.moveTo(lead.x*mx,lead.y*my);
      for(const p of lead.path)c.lineTo(p.x*mx,p.y*my);
      c.lineWidth=2;c.strokeStyle='#ffe495';c.stroke();
    }
    const dot=(p,color,r)=>{
      const x=Math.round(p.x*mx),y=Math.round(p.y*my);
      c.fillStyle='#0b1727';c.fillRect(x-r-1,y-r-1,r*2+2,r*2+2);
      c.fillStyle=color;c.fillRect(x-r,y-r,r*2,r*2);
    };
    for(const p of g.sites)dot(p,teamColor[p.team]||'#ffda52',5);
    for(const p of g.guests)dot(p,'#dc9aff',5);
    for(const {camp:p} of g.sides)if(p&&this.sees(p)){
      const x=Math.round(p.x*mx),y=Math.round(p.y*my);
      c.fillStyle=teamColor[p.team];c.strokeStyle='#fff3cc';c.lineWidth=2;
      c.beginPath();c.moveTo(x,y-9);c.lineTo(x+9,y+6);c.lineTo(x-9,y+6);c.closePath();c.fill();c.stroke();
    }
    for(const p of g.units)if(!p.team||this.sees(p))dot(p,p.team?'#ff6651':ids.has(p.id)?'#adff7e':'#54cbff',types[p.kind].hero?5:3);
    c.strokeStyle='#fffbe1';c.lineWidth=2;
    c.strokeRect(Math.max(0,this.x)*mx+1,Math.max(0,this.y)*my+1,
      Math.min(mini.width,this.vw*mx)-2,Math.min(mini.height,this.vh*my)-2);
    // 小地图始终显示红印金券。指挥视口和队伍的点位都不能盖住该公共目标。
    if(g.prize){
      const p=g.prize;
      c.save();c.translate(Math.round(p.x*mx),Math.round(p.y*my));
      c.beginPath();c.arc(0,0,16+2*Math.sin(g.time*4),0,Math.PI*2);
      c.fillStyle='#32192ee6';c.fill();c.strokeStyle=p.contested?'#ff806d':'#ffed89';c.lineWidth=2;c.stroke();
      c.scale(.64,.64);
      art.ticket(c,0,17,g.time,g.time+1e-8<p.opensAt);c.restore();
    }
  }
}
window.RealmScene=Scene;
})();
