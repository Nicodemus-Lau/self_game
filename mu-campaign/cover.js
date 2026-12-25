/* 主菜单的低分辨率分层像素画。山脊和城市只烘焙一次，余烬、飞鸟另画，
   使离线版在集成显卡上也能保留细节。 */
(()=>{
'use strict';
window.paintMuCover=(canvas)=>{
 const w=800,h=492;canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');let state=853;
 const r=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const box=(x,y,b,d,f)=>{c.fillStyle=f;c.fillRect(Math.round(x),Math.round(y),Math.round(b),Math.round(d))};
 function poly(p,col){c.fillStyle=col;c.beginPath();p.forEach(([x,y])=>c.lineTo(Math.round(x),Math.round(y)));c.closePath();c.fill()}
 function glow(x,y,s,a){const g=c.createRadialGradient(x,y,0,x,y,s);g.addColorStop(0,a);g.addColorStop(1,'#fcbf5300');box(x-s,y-s,s*2,s*2,g)}
 const g=c.createLinearGradient(0,0,0,400);
 ['#122439','#505271','#b5716a','#f3a05e','#ffce83','#f4b672','#a68a79','#34465d'].forEach((v,i)=>g.addColorStop(i/7,v));box(0,0,w,h,g);
 for(let i=0;i<230;i++)box(r()*800,r()*109,1,1,'rgba(255,238,208,'+r()*.72+')');
 glow(521,160,194,'#fff7b471');
 for(let y=-59;y<=59;y++){let a=Math.sqrt(59*59-y*y);box(521-a,160+y,2*a+1,1,'#fff1b4')}
 for(let i=0;i<100;i++){
   const x=r()*w,y=r()*205,l=r()*72+5;
   for(let j=0;j<7;j++)box(x+r()*l-l,y+Math.floor(r()*7),l*r()+7,1+r()*2,y<105?'#efa9a126':'#fff1bf39');
 }
 // 用多重波叠加山峰，最远处山脊留受光雪线。
 for(let layer=0;layer<4;layer++){
   const tint=['#aa7872','#7a626a','#4b5060','#2d414f'][layer];
   for(let x=0;x<w;x++){
     const z=x+layer*37,y=180+layer*48+Math.sin(z/79)*36+Math.cos(z/23)*13+Math.sin(z/7)*5+Math.sin(z/2)*2+r()*3+Math.max(0,54-Math.abs(490-x)*.72);
     box(x,y,1,h-y,tint);
     if(layer<2)box(x,y,1,(3-layer)*r()*(3+Math.cos(z/8)*2),'#ffc38c70');
   }
 }
 // 谷底的河流与引桥
 for(let y=346;y<h;y++){
   const depth=y-346,x=490+Math.sin(depth/18)*(22+depth/4),a=14+depth*.45;
   box(x-a,y,2*a,1,'#827478');box(x-a+2*a*r(),y,r()*a*.55,1,'#e4ab7066');
 }
 function wall(x,y,a,b,tint){
   box(x,y,a,b,tint);box(x,y,3,b,'#bb7551');box(x+3,y,a*.27,b,'#634552');box(x,y,a,2,'#ea9f67');
   for(let j=0;j<b/2;j++)box(x+3+Math.floor(r()*(a-6)),y+Math.floor(r()*b),3,1,r()>.5?'#ed9b5d38':'#140f2280');
   for(let yy=y+6;yy<y+b-4;yy+=10)for(let xx=x+5;xx<x+a-3;xx+=6){
    box(xx-1,yy-1,3,5,'#162332');if(r()<.42){box(xx,yy,1,3,'#ffcc69');glow(xx,yy,5,'#ff98253b')}
   }
 }
 function tower(x,base,a,b,flag){
   let y=base-b;
   wall(x-a/2,y,a,b,'#283042');wall(x-a*.61,y-9,a*1.22,11,'#222838');
   if(flag){
     const pole=y-a*1.3-15;
     box(x,pole,1,y-pole,'#201c30');
     const L=Math.max(12,a*1.4);
     for(let i=0;i<L;i++){const dy=Math.sin(i*.16)*2+i*.15;box(x+i,pole+dy,1,a*.43*(1-i/L)+1,'#aa3035');box(x+i,pole+dy,1,1,'#ff9d4a')}
   }
   for(let j=0;j<a*1.08;j++){
     const f=j/(a*1.08),m=1+Math.pow(f,1.45)*a*.7;
     box(x-m,y-a*1.08-8+j,2*m,2,'#19283a');
     box(x-m,y-a*1.08-8+j,m*.47,1,'#8b4c49');box(x-m,y-a*1.08-8+j,1,1,'#ec9a60');
   }
   box(x-a*.71,y-9,a*1.42,2,'#161c28')
 }
 for(let x=330;x<737;x+=35){
   const y=304-(x-330)*.12;
   box(x,y,36,6,'#262935');box(x,y,36,1,'#d99664');
   for(let t=0;t<35;t++)box(x+t,y+5,1,17-Math.sqrt(17*17-(t-17)*(t-17)),'#262935');
   // 每个桥墩落至河面，倒影只在桥下裸露水面上延伸。
   const foot=370+Math.sin(x*.14)*8;
   box(x,y,6,foot-y,'#252838');box(x,y,1,foot-y,'#cb855c');
   box(x-1,foot-6,8,7,'#252838');
   for(let d=0;d<13;d++)box(x+Math.sin(d*1.7)*2,foot+2*d,5,1,'#282b3a5c');
 }
 for(let i=0;i<40;i++){
   const x=560+r()*231;
   tower(x,278,5+r()*13,26+r()*56+20*Math.sin(x),false)
 }
 tower(648,228,28,125,true);tower(610,241,24,98,true);tower(684,260,25,130,true);
 wall(600,184,90,76,'#242737');tower(637,233,36,87,true);
 for(let x=560;x<756;x+=23)tower(x,264,16,32+r()*38,x%2===0);
 wall(545,233,190,49,'#272733');
 for(let i=0;i<6;i++)tower(554+i*34,282,20,47+i%3*8,true);
 for(let i=0;i<23;i++){
   const x=535+r()*240,a=20+r()*46,y=268+r()*20+(x-650)*(x-650)*.001;
   poly([[x,y],[x+a,y],[x+a*.7,492],[x-22,492]],i%2?'#213342':'#192838');
   for(let j=0;j<8;j++)box(x+r()*a,y,r()*5+1,r()*63,'#c5976417')
 }
 function pine(x,y,s,t){
   box(x,y-s,2,s,t);
   for(let z=0;z<6;z++){const q=y-s+z*s*.11,b=(z+3)*s*.026;poly([[x,q],[x-b,q+s*.32],[x,q+s*.28],[x+b,q+s*.32]],t)}
 }
 for(let layer=0;layer<3;layer++){
   for(let x=0;x<w;x+=2){
     const y=289+layer*63+Math.sin(x/37)*21+Math.min(125,106-Math.abs(476-x)*.45)+r()*9;
     const t=['#162e39','#10222d','#091820'][layer];
     box(x,y,2,499-y,t);if(r()<.56)pine(x,y+5,12+r()*(20+13*layer),t);
   }
 }
 // 前景的晶簇、驿站灯与细小火星
 for(const [x,y,s] of [[718,432,89],[673,417,55],[760,406,72],[554,475,38],[369,445,26]]){
   glow(x,y-30,s*1.3,'#32f4ce26');
   for(let j=0;j<5;j++){
     const a=x+24*r(),b=y-r()*11,d=s*(r()*.8+.15),v=r()*46-23;
     poly([[a-9,b],[a+v-6,b-d*.67],[a+v,b-d],[a+v+9,b-d*.6],[a+9,b]],'#164b58');
     poly([[a-9,b],[a+v-6,b-d*.67],[a+v,b-d],[a+v+2,b-d*.6]],'#47b9ab');
     poly([[a+v-6,b-d*.67],[a+v,b-d],[a+v+2,b-d*.6]],'#bcffdf');
   }
 }
 for(let i=0;i<14;i++){
   const x=360+r()*150,y=96+r()*63,s=r()*4+1;
   poly([[x-s,y-1],[x,y],[x+s,y-s*.65],[x,y+1.6]],'#643f43')
 }
 for(let i=0;i<16500;i++)box(r()*w,r()*h,1,1,r()<.5?'#fbebac0b':'#0f1c300d');
};
})();
