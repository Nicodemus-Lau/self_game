/* 弥光 · 穆大陆战术终端。独立的光学云台、装甲滑轨与机身共同组成三维模型。
   坐标单位为主机半宽，Y 向下，Z 指向观察者。所有几何、刻印及镜片均在本地生成。 */
(()=>{
'use strict';
const pi=Math.PI,TAU=2*pi,S=Math.sin,C=Math.cos,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
canvas.id='miguang';
canvas.setAttribute('aria-label','弥光，前文明悬浮战术终端。拖动旋转，双击复位。');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const V=[],P=[],F=[],textures=[];
const alloy=(hex,spec=.24,shine=0,tex=0)=>[hex>>16,(hex>>8)&255,hex&255,spec,shine,tex];
// 冷轧钢外板、石墨夹层和蓝钢锁扣。用金属高光勾勒棱线，保留阴影中的板间缝隙。
const armor=alloy(0x8b9aa9,.52),cap=alloy(0xb6c5d1,.48),silver=alloy(0x596b7c,.68),
 gray=alloy(0x495a6d,.65),gun=alloy(0x293543,.56),casing=alloy(0x161f2b,.36),
 black=alloy(0x0a111b,.18),gap=alloy(0x03070e,.03),satin=alloy(0x182433,.75),
 inlay=alloy(0x172331,.42),nickel=alloy(0xa8c3d9,.72),blueSteel=alloy(0x2c5374,.72),
 light=alloy(0x248aff,0,1),dim=alloy(0x1467c7,0,.54),ice=alloy(0x88cfff,0,-1),
 glass=alloy(0xffffff,0,1,1),marking=alloy(0x0c131b,0,0,2);
let joint=0;
/* 以真实折面法线区分相邻倒角。顶点只作投影，光照按面计算，避免缩小后零件变成圆团。 */
function face(pts,mat,uv){
 const A=pts[0],B=pts[1],D=pts.at(-1);
 const u=B.map((v,i)=>v-A[i]),v=D.map((v,i)=>v-A[i]);
 const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
 const len=Math.hypot(nx,ny,nz);
 if(len<1e-9)return;
 const idx=V.length;
 for(let i=0;i<pts.length;i++){
   V.push([pts[i][0],pts[i][1],pts[i][2],joint]);
   P.push([0,0,0,uv?.[i]?.[0]||0,uv?.[i]?.[1]||0]);
 }
 F.push([idx,pts.length,nx/len,ny/len,nz/len,mat,joint]);
}
const rect=(x,y,w,h,k=0)=>k?[[x+k,y],[x+w-k,y],[x+w,y+k],[x+w,y+h-k],[x+w-k,y+h],[x+k,y+h],[x,y+h-k],[x,y+k]]:
 [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const mapAxis=(i,x,y,z)=>i===0?[x,y,z]:i===1?[z,y,x]:[x,z,y];
/* 同一块面板沿正面、舷侧或顶面挤出，前沿用一圈切削面接住环境反光。 */
function plate(poly,z0,z1,mat,bevel=0,axis=0,wall=mat){
 const n=poly.length;
 const center=poly.reduce((r,p)=>[r[0]+p[0]/n,r[1]+p[1]/n],[0,0]);
 const layer=(z,b)=>poly.map(([x,y])=>{
   const r=Math.hypot(x-center[0],y-center[1])||1;
   return mapAxis(axis,x+(center[0]-x)*b/r,y+(center[1]-y)*b/r,z);
 });
 const back=layer(z0,0),rim=layer(z1-bevel*Math.sign(z1-z0),0),front=layer(z1,bevel*1.4);
 face(front,mat);face(back,wall);
 for(let i=0;i<n;i++){
   const j=(i+1)%n;
   face([back[i],back[j],rim[j],rim[i]],wall);
   if(bevel)face([rim[i],rim[j],front[j],front[i]],mat);
 }
}
function box(x,y,w,h,z0,z1,m,c=0,b=0,axis=0,side){
 plate(rect(x,y,w,h,c),z0,z1,m,b,axis,side);
}
const strip=(x,y,w,h,z,m,axis=0)=>face(rect(x,y,w,h).map(([a,b])=>mapAxis(axis,a,b,z)),m);
function barrel(x,y,steps,n=16,axis=0){
 const at=(r,t,z)=>mapAxis(axis,x+C(t)*r,y+S(t)*r,z);
 for(let k=0;k<steps.length-1;k++){
   const [r,z,m]=steps[k],[r1,z1]=steps[k+1];
   for(let i=0;i<n;i++){
     const a=(i+.5)*TAU/n,b=a+TAU/n;
     const p=[at(r,a,z),at(r,b,z),at(r1,b,z1)];
     if(r1)p.push(at(r1,a,z1));
     face(p,m);
   }
 }
}
function bolt(x,y,z,axis=0,r=.022){
 const a=Array.from({length:6},(_,i)=>mapAxis(axis,x+r*C(pi*i/3),y+r*S(pi*i/3),z));
 face(a,black);strip(x-r*.58,y-r*.095,r*1.16,r*.19,z+Math.sign(z)*.002,silver,axis);
}
function decal(x,y,w,h,z,axis=0,flip=false){
 face(rect(x,y,w,h).map(([a,b])=>mapAxis(axis,a,b,z)),marking,flip?[[1,0],[0,0],[0,1],[1,1]]:[[0,0],[1,0],[1,1],[0,1]]);
}
function build(){
 // 主机受力框、背部检修盖和分离式热交换器。
 box(-1.025,-.95,2.05,1.915,-.72,.37,casing,.245,.054,0,gun);
 box(-.9,-.84,1.8,1.67,-.76,.484,black,.21,.055);
 box(-.865,-.804,1.73,1.60,-.714,-.848,gun,.165,.042);
 box(-.76,-.713,1.52,1.395,-.84,-.873,black,.158,.013);
 box(-.69,-.637,1.38,.41,-.866,-.931,silver,.083,.022);
 decal(-.44,-.582,.88,.29,-.934,0,true);
 for(let j=0;j<9;j++){
   const w=1.248-.04*Math.max(0,j-6);
   box(-w*.5,-.137+j*.075,w,.042,-.862,-.959,gray,.014,.012);
 }
 for(const d of [-1,1]){
   strip(.632*d-.027,.558,.054,.048,-.887,ice);
   box(.448*d-.18,.859,.36,.217,-.46,.35,black,.033,.018);
 }
 // 顶面通讯桥，左后方为一长一短两根刀片天线。
 box(-.722,-1.125,1.444,.336,-.616,.35,gun,.062,.024);
 box(-.63,-1.024,1.26,.901,-1.104,-1.19,armor,.12,.026,2,silver);
 for(let i=0;i<9;i++)strip(-.46+i*.102,-.54,.051,.285,-1.194,gun,2);
 box(-.485,-1.225,.97,.138,-.868,-.448,black,.027,.015);
 strip(-.206,-1.164,.412,.024,-.444,dim);
 for(let i=0;i<2;i++){
   const x=-.753+i*.15,h=i? .31:.543;
   box(x,-1.14,.117,.267,-.691,-.38,gray,.024,.012);
   plate([[x+.026,-1.11],[x+.02,-1.11-h+.05],[x+.078,-1.11-h],[x+.091,-1.11]],-.60,-.506,black,.006);
   strip(x+.032,-1.09-h+.041,.044,.024,-.504,i?silver:light);
 }
 // 上下楔形防护眉，留出云台的俯仰间隙。
 plate([[-.935,-.91],[-.729,-1.093],[.725,-1.093],[.935,-.91],[.635,-.714],[-.635,-.714]],-.195,.607,armor,.029,0,gun);
 box(-.485,-.84,.97,.118,.59,.635,gun,.022,.008);
 strip(-.334,-.8,.668,.027,.638,gap);
 for(let i=0;i<4;i++)strip(-.305+i*.055,-.794,.031,.017,.64,light);
 // 固定式切角遮光罩夹住云台上沿，侧面伸出的导轨让镜头退入装甲内部。
 plate([[-.792,-.719],[.792,-.719],[.552,-.515],[-.552,-.515]],.553,.826,gun,.028,0,black);
 plate([[-.733,-.692],[.733,-.692],[.643,-.617],[-.643,-.617]],.819,.844,silver,.01,0,casing);
 strip(-.384,-.586,.768,.016,.832,gap);
 decal(-.252,-1.061,.504,.182,.611);
 for(const d of [-1,1])bolt(.644*d,-.93,.613);
 plate([[-.86,.77],[-.65,.668],[.65,.668],[.86,.77],[.536,1.074],[-.536,1.074]],-.162,.555,silver,.036,0,gun);
 plate([[-.635,.76],[.635,.76],[.44,.979],[-.44,.979]],.54,.586,black,.016);
 for(let j=0;j<9;j++){
   const x=-.39+j*.095;
   plate([[x,.794],[x+.046,.794],[x+.078,.926],[x+.032,.926]],.583,.616,gray,.004);
 }
 // 底部供能模块和装甲龙骨。
 box(-.419,.995,.838,.24,-.45,.365,casing,.077,.026);
 box(-.335,1.161,.67,.135,-.352,.274,gun,.026,.014);
 strip(-.224,1.204,.448,.026,.278,ice);
 for(const d of [-1,1]){
   const reflect=poly=>poly.map(([x,y])=>[x*d,y]);
   plate(reflect([[.303,.964],[.52,.923],[.63,1.035],[.484,1.368],[.333,1.235]]),-.431,.227,armor,.025,0,silver);
 }
 // 左右模块沿滑轨少量外移。顶侧板与下装甲的切线互相呼应，中间露出纵向散热槽。
 for(const d of [-1,1]){
   const reflect=poly=>poly.map(([x,y])=>[x*d,y]);
   const slab=(p,a,b,m,k=.024,wall=silver)=>plate(reflect(p),a,b,m,k,0,wall);
   box(.985*d-.225,-.839,.45,1.64,-.662,.303,gun,.14,.026,0,casing);
   for(let i=0;i<6;i++)strip(-.5+i*.082,-.35,.043,.685,d*1.213,gap,1);
   joint=d>0?2:3;
   slab([[.798,-.84],[1.069,-.958],[1.291,-.762],[1.291,.449],[.948,.93],[.80,.768]],-.558,.501,black,.036,gun);
   // 侧壁分段钢板，活动锁扣与刻线。
   plate([[-.583,-.784],[-.48,-.934],[.291,-.934],[.536,-.684],[.536,-.035],[-.321,-.035],[-.583,-.301]],1.205*d,1.35*d,armor,.036,1,silver);
   box(-.524,-.955,.226,.826,1.339*d,1.38*d,gun,.042,.014,1);
   for(let i=0;i<5;i++)strip(-.492,-.758+i*.097,.16,.049,1.383*d,gap,1);
   strip(-.204,-.821,.052,.637,1.354*d,inlay,1);
   decal(-.091,-.65,.498,.179,1.356*d,1,d>0);
   for(let i=0;i<3;i++)strip(.258,-.332+i*.043,.144,.015,1.357*d,gun,1);
   bolt(-.231,-.121,d*1.358,1);bolt(.44,-.121,d*1.358,1);
   plate([[-.552,.056],[.495,.056],[.465,.421],[.211,.712],[-.353,.712],[-.552,.501]],1.216*d,1.333*d,silver,.028,1,gun);
   box(-.446,.126,.751,.318,1.327*d,1.385*d,black,.058,.022,1);
   for(let i=0;i<7;i++)box(-.395+i*.091,.166,.049,.235,1.38*d,1.422*d,gray,0,.009,1);
   strip(-.294,.564,.467,.042,1.34*d,casing,1);
   strip(-.26,.57,.264,.023,1.344*d,ice,1);
   slab([[.635,-.91],[.841,-1.111],[1.125,-1.111],[1.326,-.874],[1.326,-.288],[1.207,-.135],[1.052,-.135],[.777,-.419]],-.246,.579,armor,.022,gun);
   slab([[.718,-.862],[.891,-1.035],[1.048,-1.035],[1.225,-.858],[1.225,-.721],[.818,-.721]],.573,.604,cap,.012,gray);
   slab([[.88,-.651],[1.306,-.651],[1.306,-.535],[.996,-.535]],.58,.59,inlay,.003,inlay);
   strip(d>0?1.024:-1.272,-.603,.248,.019,.594,dim);
   // 两侧深色斜向导轨向前收尖，发光细线只占窄槽，避免干扰中央光学读数。
   slab([[.659,-.751],[.967,-.509],[.967,-.316],[.636,-.582]],.53,.712,gun,.012,black);
   slab([[.67,-.699],[.931,-.491],[.931,-.45],[.67,-.652]],.709,.72,silver,.003,casing);
   for(let j=0;j<3;j++){
     const x=1.096+j*.056;
     slab([[x,-.456],[x+.032,-.456],[x-.025,-.338],[x-.057,-.338]],.58,.593,gun,0,gun);
   }
   bolt(1.013*d,-.896,.61);
   slab([[.828,-.317],[.989,-.092],[1.292,-.092],[1.292,.358],[1.122,.579],[.814,.352]],.402,.517,casing,.018,gun);
   for(let j=0;j<6;j++){
     const y=-.047+j*.067;
     slab([[.933,y],[1.229,y],[1.203,y+.033],[.906,y+.033]],.514,.569,satin,.006,black);
   }
   slab([[.798,.415],[.922,.391],[1.235,.556],[1.185,.787],[.701,1.27],[.492,1.27],[.492,1.088]],-.308,.592,armor,.019,gun);
   slab([[.704,1.008],[1.119,.594],[1.158,.636],[.745,1.055]],.591,.602,gun,0,gun);
   slab([[.815,.994],[1.155,.651],[1.126,.774],[.938,.962]],.594,.609,inlay,0,inlay);
   slab([[.454,.748],[.754,.428],[.818,.522],[.52,.916]],.543,.71,satin,.012,black);
   slab([[.5,.776],[.75,.506],[.76,.533],[.533,.8]],.706,.717,silver,0,gun);
   bolt(.911*d,.572,.603);
   // 从后部也能看到独立的热交换组件。
   box(1.035*d-.11,-.68,.22,1.218,-.513,-.729,silver,.041,.02,0,gun);
   for(let i=0;i<7;i++)strip(1.034*d-.068,-.5+i*.112,.136,.056,-.732,black);
   joint=0;
 }
 // 外方内圆的两级云台。机械定焦环和光阑各自转动，不使用人形表情。
 box(-.748,-.738,1.496,1.43,.367,.567,gun,.236,.04);
 box(-.708,-.698,1.416,1.35,.554,.601,gap,.27,.025);
 for(const x of [-.595,.595])for(const y of [-.52,.45])bolt(x,y,.611,0,.036);
 barrel(0,-.035,[[.645,.565,gray],[.668,.614,gun],[.65,.685,satin],[.587,.706,black],[.565,.619]],12);
 joint=1;
 barrel(0,-.035,[[.539,.513,casing],[.549,.736,gray],[.526,.814,black],[.48,.837,silver],[.453,.839,satin],[.428,.886,gun],[.396,.91,black],[.365,.93,blueSteel],[.346,.926,dim],[.34,.931,gap],[.305,.889]],36);
 for(let i=0;i<20;i++){
   const a=i*pi/10,r=.49;
   barrel(r*C(a),r*S(a)-.035,[[.014,.849,i%5===0?nickel:black],[0,.849]],6);
 }
 joint=4;
 for(let i=0;i<36;i++){
   const t=TAU*i/36,w=i%3? .035:.076,r=i%3? .398:.383;
   const q=(a,u)=>[u*C(a),u*S(a)-.035,.917];
   face([q(t,r),q(t+w,r),q(t+w,.421),q(t,.421)],i%9===0?light:i%3===0?silver:gray);
 }
 joint=1;
 // 多层镀膜的物镜顶点向外隆起，剖面收进遮光罩。
 const pane=(r,a)=>[r*C(a),r*S(a)-.035,.962-r*r*.51];
 const uv=(r,a)=>[.5+1.49*r*C(a),.5+1.49*r*S(a)];
 for(let j=0;j<4;j++)for(let i=0;i<40;i++){
   const r=j*.083,r2=(j+1)*.083,a=TAU*i/40,b=TAU*(i+1)/40;
   const list=[[r,a],[r2,a],[r2,b]];if(j)list.push([r,b]);
   face(list.map(p=>pane(...p)),glass,list.map(p=>uv(...p)));
 }
 joint=0;
}
/* 用材质贴图刻出前文明器件编号。镜片分层模拟光阑、聚光点和镀膜反射。 */
function texture(n,fn){
 const c=document.createElement('canvas');c.width=c.height=n;
 const g=c.getContext('2d',{willReadFrequently:true});fn(g,n);
 return [g.getImageData(0,0,n,n).data,n];
}
textures[2]=texture(256,g=>{
 g.fillStyle='#131c22';g.scale(1,2.8);g.font='900 69px Arial';g.fillText('M',2,67);
 g.fillText('U',58,67);g.fillText('07',133,67);
 g.fillRect(119,17,5,52);
 for(let k=0;k<9;k++)g.fillRect(218+k*4,19,k%2+1,46);
 g.fillRect(4,76,245,3);
});
/* 主镜头固定为冰蓝色，警戒改变脉冲频率，施法通过侧壁状态灯区分。 */
const lens=[18,105,255], indicators=[[64,194,255],[66,117,255],[145,213,255]];
textures[1]=texture(256,(g,n)=>{
 const [red,green,blue]=lens;
 g.translate(n/2,n/2);
 const core=g.createRadialGradient(0,0,1,0,0,128);
 const color=l=>'rgb('+[red,green,blue].map(x=>Math.min(255,x*l)).join(',')+')';
 [[0,'#d8f6ff'],[.066,'#9bd9ff'],[.12,'#319aff'],[.21,color(1.16)],[.277,color(.65)],[.326,color(1.35)],[.358,color(.36)],[.53,'#030b1a'],[.62,color(.34)],[.665,'#040c16'],[.81,'#091427'],[.908,'#040914'],[.95,color(.86)],[1,'#05111e']].forEach(([x,c])=>core.addColorStop(x,c));
 g.fillStyle=core;g.fillRect(-128,-128,256,256);
 for(let j=0;j<18;j++){
   g.rotate(TAU/18);g.strokeStyle='#95c8ff85';g.lineWidth=1.1;
   g.beginPath();g.moveTo(69,10);g.lineTo(99,30);g.stroke();
 }
 g.strokeStyle=color(.92);g.lineWidth=2.5;
 for(let i=0;i<4;i++){g.rotate(pi/2);g.beginPath();g.arc(0,0,95,.22,.75);g.stroke()}
 const shine=g.createLinearGradient(-14,-123,0,-32);
 shine.addColorStop(0,'#e5fcffb0');shine.addColorStop(1,'#90c6ff00');
 g.fillStyle=shine;g.beginPath();g.ellipse(-20,-72,84,33,-.26,0,TAU);g.fill();
 g.fillStyle='#c7e9ffba';g.beginPath();g.ellipse(-60,-57,10,4,-.62,0,TAU);g.fill();
});
let size=0,im,depth;
function resize(n){
 size=canvas.width=canvas.height=n;im=ctx.createImageData(n,n);depth=new Float32Array(n*n);
}
/* 深度测试保证外壳遮挡内部器件。只在镜片和丝印上采样纹理，其余面板作恒定光照。 */
function triangle(a,b,c,r,g,bl,texture){
 const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
 if(Math.abs(det)<.00001)return;
 const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(size-1,Math.floor(Math.max(a[0],b[0],c[0])));
 const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(size-1,Math.floor(Math.max(a[1],b[1],c[1])));
 const dx=cy/det,dy=-cx/det,ex=-by/det,ey=bx/det,pix=im.data;
 const bytes=texture&&textures[texture][0];
 for(let y=y0;y<=y1;y++){
   let i=y*size+x0,u=(x0-a[0])*dx+(y-a[1])*dy,v=(x0-a[0])*ex+(y-a[1])*ey;
   for(let x=x0;x<=x1;x++,i++,u+=dx,v+=ex){
     if(u<-.00002||v<-.00002||u+v>1.00002)continue;
     const w=1-u-v,z=w*a[2]+u*b[2]+v*c[2];
     if(z<depth[i])continue;
     const p=i*4;
     if(bytes){
       const tx=(255.5*(w*a[3]+u*b[3]+v*c[3]))|0,ty=(255.5*(w*a[4]+u*b[4]+v*c[4]))|0;
       const j=(tx+256*ty)*4;
       if(bytes[j+3]<106)continue;
       pix[p]=bytes[j];pix[p+1]=bytes[j+1];pix[p+2]=bytes[j+2];
     }else{
       pix[p]=r;pix[p+1]=g;pix[p+2]=bl;
     }
     depth[i]=z;pix[p+3]=255;
   }
 }
}
let mode='',yaw=-.49,focus=0,pitch=0,lift=0,extra=0,drag=null,last=-100,now=0;
let pulse=-1,hue=0,alert=false,dirty=true;
build();
/* 为五个刚体分别构造旋转矩阵。镜头以光学中心为轴，转向指针，刻度盘独立校准。 */
function rotation(yaw,pitch,roll){
 const a=C(yaw),b=S(yaw),c=C(pitch),d=S(pitch),e=C(roll),f=S(roll);
 return [a*e-b*d*f,-a*f-b*d*e,b*c,c*f,c*e,d,-b*e-a*d*f,b*f-a*d*e,a*c];
}
function apply(m,x,y,z){
 return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
}
function compose(a,b){
 const out=[];
 for(let i=0;i<9;i++){
   const j=i%3,k=i-j;
   out[i]=a[k]*b[j]+a[k+1]*b[j+3]+a[k+2]*b[j+6];
 }
 return out;
}
function drawGlow(x,y,r,color,strength){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,'rgba('+color+','+strength+')');
 g.addColorStop(.35,'rgba('+color+','+strength*.5+')');
 g.addColorStop(1,'rgba('+color+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function render(t){
 const mini=mode==='small',still=reduced.matches;
 const n=mini?180:mode==='home'?720:386;
 if(size!==n)resize(n);
 const time=still?0:t,active=t<pulse;
 const energize=active?(still?1:S((pulse-t)*pi/.93)):0;
 const led=active?indicators[hue]:lens;
 im.data.fill(0);depth.fill(-10);
 // 机体保持稳定，只让云台按短促的机械节奏扫描、停驻。
 const bob=.013*S(time*1.35);
 const angle=yaw+extra+.009*S(time*.63);
 const body=rotation(angle,.206+lift+.005*S(time*1.08),-.009);
 const scan=still?0:.045*Math.tanh(5*S(time*1.12));
 const servo=compose(body,rotation(.108+.18*focus+scan,-.087+.21*pitch,0));
 const dial=compose(servo,rotation(0,0,.145*S(time*.78)+energize*.46));
 const shift=.056*energize;
 const matrix=[body,servo,body,body,dial];
 const pivot=apply(body,0,-.035,.58);
 const offsets=matrix.map((m,j)=>{
   if(j===1||j===4){
     const o=apply(m,0,-.035,.58+.031*energize);return pivot.map((x,i)=>x-o[i]);
   }
   return apply(m,j===2?shift:j===3?-shift:0,0,0);
 });
 const factor=n/(mini?3.44:mode==='home'?3.99:3.86);
 const ox=n*.5,oy=n*(mini? .513:.512)+bob*factor;
 // 长焦透视使机械结构随视角有轻微近大远小，不会在小头像中夸大镜头。
 function project(out,x,y,z){
   const k=factor*10/(10-z);
   out[0]=ox+x*k;out[1]=oy+y*k;out[2]=z;
 }
 for(let i=0;i<V.length;i++){
   const v=V[i],j=v[3],m=matrix[j],o=offsets[j],x=v[0],y=v[1],z=v[2];
   project(P[i],m[0]*x+m[1]*y+m[2]*z+o[0],m[3]*x+m[4]*y+m[5]*z+o[1],m[6]*x+m[7]*y+m[8]*z+o[2]);
 }
 for(let h=0;h<F.length;h++){
   const f=F[h],k=f[0],m=matrix[f[6]],a=f[5],x=f[2],y=f[3],z=f[4];
   let nx=m[0]*x+m[1]*y+m[2]*z,ny=m[3]*x+m[4]*y+m[5]*z,nz=m[6]*x+m[7]*y+m[8]*z;
   if(nz<0){nx=-nx;ny=-ny;nz=-nz}
   const key=Math.max(0,-.47*nx-.72*ny+.515*nz);
   const rim=Math.max(0,.916*nx-.34*ny-.25*nz)**3;
   const shine=a[3]*(153*Math.max(0,-.422*nx-.457*ny+.782*nz)**27+98*Math.max(0,.745*nx-.429*ny+.511*nz)**21);
   const base=(.397+.74*key-ny*.085)*(1+.037*S(h*243.1));
   let r=a[0]*base+shine*.89+rim*23,g=a[1]*(base+.035)+shine+rim*69,b=a[2]*(base+.077)+shine*1.08+rim*126;
   if(a[4]>0){
     const intensity=a[4]*(1+energize*.4+(alert? .25*S(time*9):.075*S(time*3)));
     r=led[0]*intensity;g=led[1]*intensity;b=led[2]*intensity;
   }else if(a[4]<0){r=a[0];g=a[1];b=a[2]}
   for(let j=1;j<f[1]-1;j++)triangle(P[k],P[k+j],P[k+j+1],r,g,b,a[5]);
 }
 ctx.putImageData(im,0,0);
 // 沿镜头的三维光轴投影光晕。转到侧面或背面时，遮光罩必须挡住光束。
 const eye=[],o=offsets[1],center=apply(servo,0,-.035,.962);
 project(eye,center[0]+o[0],center[1]+o[1],center[2]+o[2]);
 const facing=clamp((servo[8]-.34)*1.9,0,1);
 if(facing){
   const [x,y]=eye,flare=(alert? .31+.18*S(time*8):.18)+energize*.42;
   ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=facing;
   drawGlow(x,y,factor*.44,lens,.38+flare);
   ctx.translate(x,y);ctx.scale(1,.033);
   drawGlow(0,0,factor*(.94+energize*.27),lens,.38+flare);
   ctx.restore();
 }
 dirty=false;
}
/* 保持战斗脚本既有的挂载、告警和施法接口，只在模型可见时渲染。 */
function mount(host,placement){
 if(host&&canvas.parentElement!==host)host.appendChild(canvas);
 mode=placement;extra=0;drag=null;focus=0;pitch=lift=0;
 yaw=mode==='small'?-.24:-.49;
 alert=false;pulse=-1;render(now);
}
function update(ms){
 if(!canvas.isConnected||document.hidden||!canvas.clientWidth)return;
 if(ms-last<(drag?26:mode==='small'?110:57))return;
 last=ms;now=ms/1000;
 if(reduced.matches&&!drag&&!dirty&&now>pulse+.24)return;
 const aim=mode==='small'?-.24:-.49+focus*.18;
 yaw+=(aim-yaw)*.22;lift+=(pitch*.41-lift)*.19;
 render(now);
}
function react(i){
 if(![0,1,2].includes(i))return;
 hue=i;pulse=now+.93;render(now);
}
window.addEventListener('pointermove',e=>{
 if(drag||mode==='small'||reduced.matches||!canvas.isConnected)return;
 const r=canvas.getBoundingClientRect();if(!r.width)return;
 focus=clamp((e.clientX-r.x)/r.width-.5,-1,1);
 pitch=clamp((e.clientY-r.y)/r.height-.5,-.38,.38);
});
canvas.addEventListener('pointerdown',e=>{
 if(e.button!==0||mode==='small')return;
 drag={x:e.clientX,prev:extra};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
 if(!drag)return;
 // 水平拖动一个容器宽度恰好转过一周，跨过背面时不会强制纠正朝向。
 extra=drag.prev+(e.clientX-drag.x)*TAU/canvas.clientWidth;dirty=true;
});
canvas.addEventListener('lostpointercapture',()=>{drag=null;dirty=true});
canvas.addEventListener('dblclick',()=>{extra=0;focus=pitch=lift=0;yaw=-.49;render(now)});
window.MuAvatar={mount,update,react,setAlert(value){
 const next=!!value;if(next!==alert){alert=next;dirty=true}
}};
})();
