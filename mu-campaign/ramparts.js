/* 城防墙只负责墙体。输入为地面中心线，门洞先在闭合曲线的累计长度上裁掉，
   再按脚点的纵深切段，与民居、人物、门楼一起进入近景绘制队列。 */
(() => {
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const EPS=.00001;
function random(seed){
 let x=seed>>>0;
 return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296};
}
/* 相邻两条边的等距平行线交于同一斜接点。以切向分量表示偏移，
   避免按斜率计算时竖直墙除以零。极尖的输入折角限制外伸长度。 */
function join(edge,other){
 return clamp(dot(edge.t,other.n)/Math.max(.05,1+dot(edge.n,other.n)),-1.7,1.7);
}
function runs(points,gaps){
 const edges=[];
 let perimeter=0;
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  const x=b[0]-a[0],y=b[1]-a[1],length=Math.hypot(x,y);
  if(length<EPS)continue;
  // 屏幕纵轴向下，顺时针点列的左法线指向城外。
  edges.push({a,length,start:perimeter,t:[x/length,y/length],n:[y/length,-x/length]});
  perimeter+=length;
 }
 if(edges.length<3)return [];
 const holes=[];
 for(const {x,y,width} of gaps){
  if(!(width>0))continue;
  if(width>=perimeter)return [];
  let best=Infinity,s=0;
  for(const e of edges){
   const v=[x-e.a[0],y-e.a[1]],u=clamp(dot(v,e.t),0,e.length);
   const d=(v[0]-u*e.t[0])**2+(v[1]-u*e.t[1])**2;
   if(d<best){best=d;s=e.start+u}
  }
  // 复制首尾两侧的门洞区间，首点与末点之间同样能连续开门。
  for(const shift of [-perimeter,0,perimeter])holes.push([s+shift-width/2,s+shift+width/2]);
 }
 holes.sort((a,b)=>a[0]-b[0]);
 const parts=[];
 for(let i=0;i<edges.length;i++){
  const e=edges[i],before=edges[(i+edges.length-1)%edges.length],after=edges[(i+1)%edges.length];
  const cut=(a,b)=>{
   if(b-a<EPS)return;
   const left=a>EPS||holes.some(([,v])=>Math.abs(v-e.start)<EPS);
   const right=b<e.length-EPS||holes.some(([u])=>Math.abs(u-e.start-e.length)<EPS);
   const l=left?0:join(e,before),h=right?0:join(e,after);
   // 投影把高度映射为屏幕向上偏移，地面中心线始终经过原始坐标。
   const map=(s,w,z)=>{
    const length=b-a,reach=Math.min(27,length*.5);
    const before=Math.max(0,1-(s-a)/reach),after=Math.max(0,1-(b-s)/reach);
    // 只有转角附近的石块需要斜切。直道的垛口保持正交，门洞旁短段限制斜切幅度。
    const u=s+w*clamp(l*before+h*after,-reach/7,reach/7);
    return [e.a[0]+u*e.t[0]+w*e.n[0],e.a[1]+u*e.t[1]+w*e.n[1]-z];
   };
   parts.push({e,a,b,left,right,map});
  };
  let at=0;
  for(const [lo,hi] of holes){
   const x=clamp(lo-e.start,0,e.length),y=clamp(hi-e.start,0,e.length);
   if(y<=at)continue;
   cut(at,x);at=Math.max(y,at);
  }
  cut(at,e.length);
 }
 return parts;
}
function color(value,cool=0){
 const k=Math.round(value);
 return 'rgb('+clamp(k+15-cool,0,255)+','+clamp(k+2,0,255)+','+clamp(k-13+cool,0,255)+')';
}
function surface(c,points,paint,stroke,width=.46){
 c.beginPath();c.moveTo(...points[0]);
 for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
 c.closePath();c.fillStyle=paint;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
function trace(c,a,b,paint,width){
 c.beginPath();c.moveTo(...a);c.lineTo(...b);
 c.lineWidth=width;c.strokeStyle=paint;c.stroke();
}
/* 侧面砌石使用面内的长度、高度坐标。错缝和凿痕取决于整面墙的种子，
   纵深分段只负责裁切，分段线不会把石块变成整齐的竖缝。 */
function masonry(c,V,start,end,light,rand,cap=false){
 const band=(x,y,a,b,paint)=>surface(c,[V(x,a),V(y,a),V(y,b),V(x,b)],paint);
 band(start,end,0,24,color(41+light*.38));
 const rows=[0,3.7,7.5,11.2,14.8,18.35,21.1,24];
 for(let j=0;j<rows.length-1;j++){
  const z=rows[j],top=rows[j+1],pitch=j===0?12:j===6?7.8:9;
  for(let i=-1;i*pitch<end;i++){
   const u=i*pitch+(j%2)*pitch*.49,v=u+pitch;
   const base=80+light+rand()*32+(j===0?-20:j===6?15:0);
   const tint=Math.floor(rand()*13),chip=.23+rand()*.34,freckle=rand();
   if(v<=start||u>=end)continue;
   const x=Math.max(start,u+.21),y=Math.min(end,v-.21);
   if(y-x<.18)continue;
   const f=Math.min(chip,(y-x)*.24);
   surface(c,[V(x,z+.16),V(y-f,z+.16),V(y,z+.5),V(y,top-.26),V(x+f,top-.15),V(x,top-.54)],color(base,tint));
   trace(c,V(x+f,top-.34),V(y-.1,top-.34),color(base+36,tint),.43);
   trace(c,V(x+.2,z+.39),V(y-f,z+.39),'#17120e68',.36);
   if(y-x>2){
    trace(c,V(x+.24,z+.8),V(x+.24,top-.6),'#fff1d341',.43);
    const p=x+(y-x)*(.2+freckle*.52);
    trace(c,V(p,z+1.4),V(p+1,z+1.52),freckle<.5?'#301c1364':'#ffe3bf66',.45);
   }
  }
 }
 band(start,end,0,1.55,'#1b1c1799');
 band(start,end,3.54,4.13,'#ddcfaf8b');
 band(start,end,18.4,20,'#211c1672');
 band(start,end,20,20.56,'#e5cf9e92');
 band(start,end,23.34,24,color(168+light));
 if(cap)return;
 // 迎雨面的石块留下淋痕，根脚零星苔斑用小簇暖绿打破水平的灰色分带。
 for(let i=0;i<(end-start)*.18;i++){
  const x=mix(start,end,rand()),w=.6+rand()*2;
  band(x,Math.min(x+w,end),11+rand()*7,18.4,'#473b291f');
  const u=mix(start,end,rand()),moss=rand()>.52;
  for(let j=0;j<9;j++){
   const s=u+rand()*5-2.5;
   if(s<start||s>end)continue;
   const h=rand()*(j<2?3.4:1.7);
   trace(c,V(s,h),V(Math.min(end,s+.32+rand()),h+rand()*.4),
    moss?(j%2?'#87824ca6':'#414a28bd'):(j%2?'#8a76597d':'#3828179e'),.44+rand()*.51);
  }
 }
 for(let x=14;x<end;x+=30){
  if(x<start+.7||x>end-.7)continue;
  band(x-.94,x+.94,10,16,'#dbc5998f');
  band(x-.73,x+.66,10.54,16,'#251f1c');
  band(x-.32,x+.53,11,15.2,'#080f12');
 }
}
/* 墙道与垛口使用同一个地面基底。先画靠后的矮栏，再铺石板，最后画迎向镜头的墙垛。 */
function battlement(c,V,e,x,y,w1,w2,bottom,top,shade){
 const front=e.n[1]>0?w2:w1;
 const end=e.t[1]>0?y:x;
 const side=(u,v,paint)=>surface(c,[V(...u,bottom),V(...v,bottom),V(...v,top),V(...u,top)],paint,'#372a21b5');
 side([x,front],[y,front],color(shade+8-22*e.n[0]*Math.sign(front)));
 side([end,w1],[end,w2],color(shade-9-22*e.t[0]*Math.sign(e.t[1])));
 if(top-bottom>3){
  trace(c,V(x,front,bottom+1.6),V(y,front,bottom+1.6),'#30282286',.4);
  trace(c,V(x,front,top-.54),V(y,front,top-.54),'#fae1b896',.63);
 }
 surface(c,[V(x,w1,top),V(y,w1,top),V(y,w2,top),V(x,w2,top)],color(shade+64),'#695542',.49);
 trace(c,V(x,w1,top),V(y,w1,top),'#fff0c0bf',.5);
}
function blocks(c,part,lo,hi,seed,count,from,to){
 const {e,a,b,map:V}=part;
 const rand=random(seed),front=e.n[1]>=0?1:-1;
 const wall=(s,z)=>V(s,front*(z<4?6.45:5.85),z);
 // 灰褐石墙向顶部略收，基座更宽。竖向墙没有向镜头的长立面，厚度由顶面保留。
 const light=-(e.n[0]*front*23+e.n[1]*front*9);
 if(Math.abs(e.n[1])>.001)masonry(c,wall,lo,hi,light,rand);
 if(part.left&&lo<=a&&e.t[1]<0)masonry(c,(w,z)=>V(a,w,z),-6,6,19*e.t[0]-7,rand,true);
 if(part.right&&hi>=b&&e.t[1]>0)masonry(c,(w,z)=>V(b,w,z),-6,6,-19*e.t[0]-7,rand,true);
 const rim=(s,t,l,h,paint)=>surface(c,[V(s,l,24),V(t,l,24),V(t,h,24),V(s,h,24)],paint);
 rim(lo,hi,-6,6,'#615245');
 const span=(b-a)/count;
 const step=e.t[1]>=0?1:-1;
 const tiles=[];
 for(let j=from;j<to;j++){
  const x=a+j*span,y=x+span;
  for(let row=0;row<2;row++){
   const l=-5.93+row*4.25,h=l+4.15;
   rim(x+.1,y-.1,l,h,color(137+rand()*24,6));
   trace(c,V(x+.35,l+.35,24),V(y-.28,l+.35,24),'#f7edc079',.59);
   for(let k=0;k<4;k++){
    const u=mix(x,y,.12+rand()*.65),v=mix(l,h,rand());
    trace(c,V(u,v,24),V(u+.8,v,24),rand()<.5?'#4a413675':'#fff4d1bf',.49);
   }
  }
  const width=.61*span;
  const u=x+(span-width)*.5,v=u+width;
  rim(u+.2,v+.6,.45,2.6,'#41312681');
  tiles.push({u,v,shade:88+random(seed+317*j)()*29});
 }
 if(step<0)tiles.reverse();
 for(const outer of (front>0?[false,true]:[true,false])){
  if(!outer){battlement(c,V,e,lo,hi,-6.12,-4.7,24,25.14,113);continue}
  battlement(c,V,e,lo,hi,2.3,6.18,24,25.95,104);
  for(const {u,v,shade} of tiles){
   battlement(c,V,e,u,v,2.28,6.2,25.95,29.68,shade);
   battlement(c,V,e,u-.2,v+.2,2.05,6.4,29.68,30.46,shade+13);
  }
 }
}
function build(props,points,gaps=[],seed=1){
 const parts=runs(points,gaps);
 /* 地面投影在墙体之前绘制，保证墙角与门洞不会各受一次重叠阴影。
    投影只来自实际保留的墙段，门洞里仍然可以看到路面。 */
 if(!parts.length)return;
 const footprint=new Path2D();
 for(const {map:V,a,b} of parts){
  const x=V(a,0,0),y=V(b,0,0);
  footprint.moveTo(...x);footprint.lineTo(...y);
 }
 props.push({y:Math.min(...points.map(p=>p[1]))-34,wallShadow:true,wall(c){
  c.save();c.lineCap='butt';
  c.translate(5.5,4.3);c.strokeStyle='#241f1663';c.lineWidth=14;c.stroke(footprint);
  c.translate(-4,-3);c.strokeStyle='#21181083';c.lineWidth=15;c.stroke(footprint);
  c.restore();
 }});
 for(let i=0;i<parts.length;i++){
  const p=parts[i],len=p.b-p.a;
  /* 保存实际裁去城门后的同一段墙。战损沿中心线开口，所有纵深切片
     共用同一处断面，避免在斜向石墙上形成错开的缺口。 */
  const strip={length:len,center:p.map((p.a+p.b)/2,0,0),t:p.e.t,index:i};
  // 每个纵深片段保留整数个垛口。斜墙尽量每 18 个纵向单位分一次层，横墙整体缓存。
  const count=Math.max(1,Math.round(len/11.6));
  const groups=Math.min(count,Math.max(1,Math.ceil(Math.abs(p.e.t[1])*len/18)));
  for(let j=0;j<groups;j++){
   const from=Math.round(count*j/groups),to=Math.round(count*(j+1)/groups);
   const lo=p.a+len*from/count,hi=p.a+len*to/count;
   const top=p.map(lo,0,0),bottom=p.map(hi,0,0);
   const x=Math.floor(Math.min(top[0],bottom[0]))-16,y=Math.floor(Math.min(top[1],bottom[1]))-47;
   const w=Math.ceil(Math.abs(bottom[0]-top[0]))+33,h=Math.ceil(Math.abs(bottom[1]-top[1]))+65;
   const sprite=document.createElement('canvas');
   // 以三倍清晰度烘焙细石缝，帧内移动和缩放时只合成透明切片。
   sprite.width=w*3;sprite.height=h*3;
   const c=sprite.getContext('2d');
   c.scale(3,3);c.translate(-x,-y);c.lineJoin='round';c.lineCap='round';
   blocks(c,p,lo-(j? .39:0),hi+(j<groups-1? .39:0),(seed^Math.imul(i+1,74171))>>>0,count,from,to);
   props.push({y:(top[1]+bottom[1])*.5,rampart:{strip,x,y,w,h},wall(ctx){ctx.drawImage(sprite,x,y,w,h)}});
  }
 }
}
window.MuRamparts={build};
})();
