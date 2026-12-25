/* 详细地图的微缩人物。原点为两足间的地面，朝右，镜像和地面阴影由地图处理。 */
(()=>{
'use strict';
const ink='#272125',shoe='#382828',leather='#774125',brass='#dc9a41',cream='#ffe3a2',
 pale='#ebf5ea',steel='#8295a0',iron='#364657',blood='#a93227',hair='#3a2922';
const cloth=[
 ['#78472c','#ac5d2f','#62503e','#973c25','#594434','#49705a'],
 ['#b47e39','#6d4f33','#60606a','#ad4731','#915d33','#488064'],
 ['#b2752c','#3a5d72','#456782','#924835','#427664','#d9dccf']
];
/* 轮廓与衣纹在人物之间共用。动态肢体单独绘制，坐标不参与缓存键。 */
const patterns=new Map();
function shape(c,fill,d,border='',width=.9){
 let path=patterns.get(d);
 if(!path){path=new Path2D(d);patterns.set(d,path)}
 if(fill){c.fillStyle=fill;c.fill(path)}
 if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke(path)}
}
function rod(c,col,w,x,y,a,b){
 c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
}
function dot(c,col,x,y,r){
 c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
}
/* 肢段用垂直于骨骼的两个向量收束腕踝；亮面始终朝上，避免手脚像等宽棍子。 */
function limb(c,x,y,a,b,r,t,base,light){
 const k=1/Math.max(.1,Math.hypot(b-y,a-x)),u=(b-y)*k,v=(x-a)*k;
 c.beginPath();c.moveTo(x-r*u,y-r*v);c.lineTo(x+r*u,y+r*v);
 c.lineTo(a+t*u,b+t*v);c.lineTo(a-t*u,b-t*v);c.closePath();
 c.lineWidth=1.45;c.strokeStyle=ink;c.stroke();c.fillStyle=base;c.fill();
 if(light)rod(c,light,.85,x+r*.65*u,y+r*.65*v,a+t*.65*u,b+t*.65*v);
}
function leg(c,side,step,rise,bob,wild,soldier,skin){
 const near=side>0,x=-side*1.05,y=-22+bob;
 const a=step*side*6.8-side*1.65,b=-2.15+side*.55-rise*3.65;
 /* 前、后两腿以相反的步相落地。用等长两节腿的垂直平分线求膝盖，
    大步伸直时限制根号，防止世界坐标出现 NaN。 */
 const dx=a-x,dy=b-y,d2=dx*dx+dy*dy;
 const bend=Math.sqrt(Math.max(0,10.26*10.26/d2-.25));
 const kx=(a+x)*.5+dy*bend,ky=(b+y)*.5-dx*bend;
 const trouser=near?soldier?iron:'#624739':'#362c2a';
 limb(c,x,y,kx,ky,2.45,1.63,trouser,near?'#ab8760':'');
 limb(c,kx,ky,a,b,1.7,1.08,near?(wild?skin:soldier?iron:leather):shoe,near?(soldier?'#9ab1b8':'#ce9862'):'');
 rod(c,near?(soldier?steel:'#b58d60'):leather,1.4,kx-1.3,ky+1,kx+1.2,ky+1);
 c.save();c.translate(a,b);c.rotate(rise*.42);
 shape(c,shoe,'M-1.5-1.7H1L2.5 0 4 .3 4.6 1.4Q2 2.2-1.7 1.3Z',ink);
 if(near)shape(c,wild?'#d3a372':'#9a6842','M0-1.5 1.3-.6 4 .6 2.5 .6Z');
 c.restore();
}
function pack(c,kind,late,carry){
 if(late&&(kind===2||kind===4)){
  shape(c,leather,'M-8-11-4-12-3-4-8-3Z',ink);
  shape(c,'#f7e2b0','M-8-15-5-15-4-6-7-6Z',ink,.7);
  shape(c,blood,'M-8-12-5-12-5-10-8-10Z');
  return;
 }
 if(carry){
  if(late&&kind===1){
   shape(c,'#248ea9','M-12-10-13-15-10-17-8-13-7-19-4-17-5-9Z',iron);
   shape(c,'#a4ffff','M-12-14-10-16-9-11ZM-7-17-5-17-6-10Z');
  }else if(kind===5||!kind){
   shape(c,'#537637','M-11-10Q-16-14-14-16L-9-13-11-18Q-6-17-8-12L-4-16-5-10Z',ink,.7);
   shape(c,'#b1c568','M-13-15-10-11-9-16-8-10Z');
   dot(c,kind===0?'#f7b14c':'#f3e5ad',-11,-13,1.7);
  }else shape(c,'#b6a27b','M-13-12-11-16-8-15-6-17-4-10Z',ink);
 }
 shape(c,'#976230','M-13-12-4-13-3-2-10-1Z',ink,1.2);
 shape(c,'#674224','M-8-11-4-12-3-2-6-2Z');
 shape(c,'','M-13-12-5-13M-11-8-6-9M-10-5-5-6M-11-11-9-3','#e0ad69',1.05);
}
function head(c,kind,stage,skin,coat,color,farmer,tone){
 const guard=kind<0;
 c.save();c.translate(1,-17);
 shape(c,skin,'M-2 2-2-3Q1-6 3-4L3-1 4 .3 3 .9 2.7 2.5 1 3 0 5-2 3Z',ink,.85);
 shape(c,'#ffce94','M1-3 3-2 3-1 4 .3 2 .1 1 1Z');
 shape(c,'#985333','M-1 0 1 1 3 2 1 3 0 4-2 3Z');
 rod(c,ink,.85,1.5,-1,2.9,-1.1);
 if(guard){
  shape(c,iron,'M-4 2-4-2Q-4-6 0-6 4-6 4-2L5-1 1-1-1 3Z',ink,1.1);
  shape(c,steel,'M-4-2Q-3-6 1-5L3-2ZM-3-1H0L-1 2-3 1Z');
  shape(c,pale,'M-3-3Q-2-5 1-5L0-3Z');
  rod(c,kind===-2?cream:steel,1.45,-3,-1.7,4,-1.7);
  if(kind===-2){
   shape(c,blood,'M1-5Q-5-11-10-4L-10-1-6-4-2-4Z',ink);
   shape(c,'#fa8342','M0-6Q-5-9-8-5L-4-6Z');
  }
 }else{
  shape(c,hair,'M-3 3-4-1Q-4-5-1-5 3-6 3.5-2L1-3 0 0-1 0-2 3Z',ink,.75);
  if(stage===0||kind===5||kind===4){
   /* 松发、束髻、猎羽和药师的发带由职业决定，沿途不会随机跳变。 */
   if(kind===0||kind===4||kind===5){
    shape(c,hair,'M-2-4Q-6-4-5 0L-6 6-3 4-1-2Z');
    dot(c,hair,-3,-4,1.8);
    if(kind===0)dot(c,'#67402b',-3,-5.4,1.65);
   }else if(kind===1){
    shape(c,'#d6b473','M-3-3Q-9-4-9-9-4-8-3-3Z',shoe,.7);
    shape(c,blood,'M-3-3-6-10Q-3-8-3-3Z');
   }else if(kind===2||tone===1){
    shape(c,hair,'M-2 0 1 1 3 1 1 4-2 2Z');
   }
   rod(c,stage?color:kind===5?'#a5cb79':kind===3?'#df6942':'#daa85c',1.15,-4,-2.9,3,-2.9);
  }else if(farmer){
   shape(c,'#ad7126','M-7-1-1-7 1-7 7-1Q2 0-7-1Z',ink);
   shape(c,'#efc165','M-6-2 0-7 1-3 5-2Z');
   rod(c,cream,1,-6,-1.8,5,-1.8);
  }else if(stage===1){
   shape(c,'#865234','M-5 1-5-3Q-4-7 2-5L4-2 0-3-2 2Z',ink);
   shape(c,'#d09b5b','M-4-3Q-2-6 2-4L-2-3-4 0Z');
   rod(c,color,.95,-4,-2.3,3,-3.1);
  }else{
   shape(c,kind===1?steel:coat,'M-4-1-4-4Q-2-7 2-5L4-2 5-1 0-2-2 0Z',ink);
   rod(c,kind===1?cream:color,1.2,-3,-3,3,-3);
   if(kind===1)dot(c,'#fff3b2',3,-3.1,1.35);
  }
 }
 c.restore();
}
/* 工具原点为掌心。手腕随肘部移动，武器的攻击角在肩、肘和掌心三处共同变化。 */
function tool(c,kind,late,farmer,time,attack){
 if(kind<0||(!late&&kind===1)){
  c.rotate(attack?1.34:kind===-2?.52:.24);
  if(kind===-2){
   shape(c,steel,'M-1.6 0V-16L0-21 1.7-16 1.4 0Z',ink);
   shape(c,pale,'M-1-1V-16L0-20V-1Z');
   rod(c,brass,2,-3.5,-1.5,3.5,-1.5);
   rod(c,leather,2,0,0,0,4);
  }else{
   rod(c,ink,2.3,0,-19,0,14);rod(c,'#d69f59',1,0,-19,0,14);
   shape(c,steel,'M-2-19 0-26 2-19 0-16Z',ink);
   shape(c,pale,'M0-25V-17L-1.5-19Z');
   if(late)shape(c,blood,'M0-17-7-13-3-12 0-15Z',ink,.5);
  }
 }else if(farmer){
  rod(c,leather,2,-1,2,3,-6);
  shape(c,steel,'M2-5Q9-9 4-14 13-10 5-4Z',ink);
  shape(c,'','M4-6Q9-9 6-12',pale,1);
 }else if(!late&&kind===3){
  rod(c,leather,2,0,4,2,-10);
  shape(c,'#fe6724','M2-8Q-3-10 0-15L2-13 3-19Q9-12 2-8Z','#91321f');
  c.rotate(.06*Math.sin(time*10));
  shape(c,'#fff490','M2-9Q-1-11 3-15 6-10 2-9Z');
 }else if((late&&(kind===1||kind===3))||(!late&&kind===2)){
  c.rotate(.25);rod(c,ink,2.6,0,4,0,-11);rod(c,'#cf924a',1.5,0,4,0,-11);
  shape(c,steel,kind===1?'M-8-9Q-2-16 8-9L2-10 1-9-2-10Z':'M-4-13H4L5-9H-4Z',ink);
  rod(c,pale,1,-3,-12,3,-12);
 }else if(late&&(kind===2||kind===4)){
  shape(c,'#dcad6d','M-1-6 6-7 8 0 1 1Z',leather);
  shape(c,'#fff2ca','M0-5 5-6 6-1 1 0Z');dot(c,blood,3,-3,1.2);
 }else if(kind===5){
  rod(c,ink,2.6,-2,17,2,-15);rod(c,'#d6ab6a',1.3,-2,17,2,-15);
  shape(c,late?'#67e7c6':'#a2c85c','M2-19 5-15 2-12-1-15Z',ink);
 }
}

function draw(c,p,time,stage,color){
 const kind=p.kind,guard=kind<0,leader=kind===-2,late=stage>=2,wild=stage===0;
 const farmer=p.job==='农人'||stage>0&&kind===0;
 const phase=p.phase??time*7,move=p.motion??1,step=Math.sin(phase)*move,rise=Math.cos(phase)*move;
 const attack=guard&&p.attack,carry=!!p.carry;
 const tone=((p.name?.charCodeAt(0)||0)+kind+8)%3;
 const skin=['#d38c5b','#bb7548','#e0a174'][tone],coat=guard?iron:cloth[stage]?.[kind]||'#906342';
 const packer=!guard&&(carry||kind===4||kind===5||(kind===0&&!farmer)||(late&&kind===2));
 const bob=Math.abs(step)*.92+.18*Math.sin(time*2.5+kind)+(attack?1.1:0);
 c.save();c.lineJoin='round';c.lineCap='round';
 leg(c,-1,step,Math.max(0,-rise),bob,wild,guard,skin);
 leg(c,1,step,Math.max(0,rise),bob,wild,guard,skin);
 c.translate(attack?1.8:0,-22+bob);
 // 背负重物时向前倾身，脚底仍由上面的独立腿部计算固定在地面。
 c.rotate((carry?.14:.045)+(attack?.15:0)+.018*step);
 const cape=leader||late&&(kind===2||kind===5)||!late&&kind===1;
 if(cape){
  c.save();c.translate(-2,-13);c.rotate(.075*step+.035*Math.sin(time*3));
  shape(c,guard?'#982d27':coat,'M0 0Q-5 0-5 7L-11 20-6 18-5 21 0 18 2 5Z',ink,1.1);
  shape(c,'#391d27aa','M-3 4-5 19 0 16 1 5-3 12Z');
  shape(c,'','M-2 2-5 10-8 17',leader?brass:'#ffdda66b',1.15);
  c.restore();
 }
 /* 远臂先画，身体遮住上臂根部。工具在远手，近手负盾或扶住肩带。 */
 const elbow=4+step*2+(attack?4:0),hand=8+step*2+(attack?5:0),grip=attack?-10:-4+step;
 limb(c,2,-12,elbow,-6,1.9,1.4,coat,'');
 limb(c,elbow,-6,hand,grip,1.4,1.1,guard?iron:skin,'');
 c.save();c.translate(hand,grip);tool(c,kind,late,farmer,time,attack);c.restore();
 dot(c,ink,hand,grip,1.82);dot(c,guard?steel:skin,hand,grip,1.35);
 if(packer)pack(c,kind,late,carry);
 shape(c,coat,'M-4-13-1-15 4-13 5-9 3-4 5 4 2 6-6 4-4-3-5-9Z',ink,1.35);
 shape(c,'#28192465','M-4-12 1-11-3-4 0-4-2 4-5 3-4-5Z');
 shape(c,'#fff0bd64','M1-14 4-12 4-9 2-6 2-10-2-11ZM2-3 4 3 2 5Z');
 if(wild){
  shape(c,'#97643a','M-5-13 0-16 4-14 5-10 3-11 2-8 0-11-3-9-6-7Z',shoe);
  shape(c,'#e4b77a','M-5-12-1-15 2-13-1-13-3-10-3-12Z');
  shape(c,kind===5?'#5b6743':kind===0?'#885531':'#684228','M-5-2 3-4 5 4 2 3 0 6-2 3-6 5Z',ink,.75);
  shape(c,'#c39055','M0-2 2-2 2 3 1 1 0 4Z');
 }else if(guard){
  shape(c,steel,'M-4-12 0-14 4-12 5-8 3-5-3-5-5-9Z',ink);
  shape(c,iron,'M-4-11 2-9 3-5-3-6Z');
  shape(c,pale,'M-1-13 3-12 4-10 1-11-3-10Z');
  shape(c,color,'M-2-4H3L4 6 0 8-3 5Z',iron);
  shape(c,'#1427396e','M-2-3 0 7-3 5Z');
 }else{
  shape(c,'#f4d6a4','M-2-14 2-14 4-12 3-8Z');
  shape(c,'', 'M-5 3 3 5',late?color:'#e3b861',1.4);
  if(kind===3||kind===0)shape(c,'#815039','M-2-7 3-9 5 4 0 6Z',shoe,.7);
 }
 rod(c,shoe,2.4,-4,-3.9,3.5,-4.1);rod(c,brass,1.2,1,-4,3,-4);
 if(packer||late&&kind===3){
  rod(c,shoe,2,-3,-13,3,-5);rod(c,'#d59859',.8,-3,-13,3,-5);
 }
 if(!wild){
  shape(c,guard||kind===5?blood:color,'M-4-14 1-16 4-14 2-12-3-13Z',shoe,.6);
  if(kind===5)shape(c,cream,'M1-13 3-12 5-5 2-7Z');
 }
 head(c,kind,stage,skin,coat,color,farmer,tone);
 if(guard){
  limb(c,-3,-11,-3,-5,2.4,1.7,iron,steel);
  c.save();c.translate(attack?-1:1,-5+step*.65);c.rotate(attack?.26:-.12);
  shape(c,iron,'M-6-6 0-8 5-6 4 3 0 8-5 4Z',ink,1.3);
  shape(c,color,'M-5-5 0-7 4-5 3 3 0 6-4 3Z',leader?cream:'#c7d8e0',1);
  shape(c,'#1c24397a','M0-7 4-5 3 3 0 6Z');
  shape(c,iron,'M-4-2 0-5 4-2 0-3Z');
  dot(c,ink,0,0,2);dot(c,brass,0,0,1.5);dot(c,cream,-.4,-.4,.68);
  /* 精锻晶甲按卫兵逐件换装，盾上的晶棱仍保留本国底色。 */
  if(p.crystal){
   shape(c,'#24768a','M0-6 3.8-.3 0 6-3.8-.3Z','#b6f7ff',.85);
   shape(c,'#7ff6ff','M0-5 0 5-3-.5Z');
   dot(c,'#ffffff',0,0,1+.45*Math.cos(time*2));
  }
  c.restore();
 }else{
  const ex=-3-step*3.1,ey=-6+Math.abs(step);
  const hx=packer?0:ex+2.8-step*2,hy=packer?-10:-.2-Math.abs(step)*.85;
  limb(c,-3,-12,ex,ey,2.2,1.5,wild?skin:coat,wild?'#e7ac70':'#fff1b078');
  limb(c,ex,ey,hx,hy,1.52,1.05,late&&kind===5?coat:skin,'#f4bd80');
  rod(c,kind===5?blood:leather,1.65,ex-1,ey,ex+1,ey);
  dot(c,ink,hx,hy,1.75);dot(c,skin,hx,hy,1.28);
 }
 c.restore();
}
/* 伤员与救护员沿用街上卫兵的头盔、靴子、五官和甲片。
   不同姿势直接指定骨盆、手掌与脚踝的位置。用圆交点求膝肘，
   抬担架时手跟随杠杆，半跪时膝盖落地，不用压扁整个人物。 */
function joint(x,y,a,b,length,sign){
 const dx=a-x,dy=b-y;
 const d2=Math.max(.1,dx*dx+dy*dy),bend=sign*Math.sqrt(Math.max(0,length*length/d2-.25));
 return [(x+a)*.5+dy*bend,(y+b)*.5-dx*bend];
}
function fieldLeg(c,pose,i){
 const [x,y]=pose.hip,[a,b,pitch]=pose.feet[i];
 const [kx,ky]=joint(x,y,a,b,10.35,1);
 const dark=pose.medic?'#32474c':iron,light=pose.medic?'#869e9a':steel;
 limb(c,x,y,kx,ky,2.57,1.77,i?dark:'#312b2a',i?light:'');
 limb(c,kx,ky,a,b,1.74,1.09,i?leather:shoe,i?'#b48a60':'');
 dot(c,ink,kx,ky,1.96);dot(c,i?light:dark,kx,ky,1.5);
 if(i&&pose.wrapped){
  // 绷带横过小腿，方向与胫骨垂直；倒地、坐起时仍包住同一处。
  const u=(b-ky)/6,v=(kx-a)/6;
  for(let j=0;j<3;j++){
   const t=.23+.14*j,s=kx+(a-kx)*t,h=ky+(b-ky)*t;
   rod(c,j===1?'#bfb193':pale,1.45,s-u,h-v,s+u,h+v);
  }
 }
 c.save();c.translate(a,b);c.rotate(pitch);
 shape(c,shoe,'M-1.5-1.7H1L2.5 0 4 .3 4.6 1.4Q2 2.2-1.7 1.3Z',ink);
 if(i)rod(c,'#b68c60',.8,.3,-1.2,3,.32);
 c.restore();
}
/* 医疗队的白底绿菱章，缝在臂带、药箱和担架布上。 */
function badge(c,x,y,r){
 c.save();c.translate(x,y);c.scale(r/4,r/4);
 shape(c,'#fff6d9','M0-5 5 0 0 5-5 0Z',ink,.84);
 shape(c,'#187461','M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z');
 c.restore();
}
function fieldArm(c,pose,i){
 const [x,y]=pose.hip,[a,b]=pose.hands[i];
 const co=Math.cos(pose.tilt),si=Math.sin(pose.tilt),dx=i?-2.1:2.1;
 const sx=x+dx*co+11.6*si,sy=y+dx*si-11.6*co;
 const [ex,ey]=joint(sx,sy,a,b,6.8,i?-1:1);
 const coat=pose.medic?i?'#e9e3c5':'#9b998c':i?steel:iron;
 limb(c,sx,sy,ex,ey,2.34,1.65,coat,i?pale:'');
 limb(c,ex,ey,a,b,1.68,1.14,pose.medic?'#714733':iron,i?'#c5b6a0':'');
 dot(c,coat,ex,ey,1.38);
 if(i){
  const x=sx*.58+ex*.42,y=sy*.58+ey*.42;
  dot(c,ink,x,y,2.38);dot(c,pose.color,x,y,1.96);
  if(pose.medic)badge(c,x,y,1.76);
 }
 dot(c,ink,a,b,1.97);dot(c,pose.medic?'#f6d49c':'#ac9371',a,b,1.37);
}
function field(c,pose){
 const {hip,tilt,color,medic}=pose;
 c.save();c.lineJoin=c.lineCap='round';
 fieldLeg(c,pose,0);fieldLeg(c,pose,1);
 fieldArm(c,pose,0);
 c.save();c.translate(...hip);c.rotate(tilt);
 if(medic){
  // 药箱背在腰后，近臂抬起时标记依旧清楚。
  shape(c,'#694328','M-9-13-3-14-2-3-9-2Z',ink,1.2);
  shape(c,'#b6844b','M-10-11-4-12-3-6-9-5Z',shoe);
  badge(c,-6.9,-8.25,2.3);
 }
 shape(c,medic?'#ded6b7':iron,'M-4-13-1-15 4-13 5-9 3-4 5 4 2 6-6 4-4-3-5-9Z',ink,1.35);
 shape(c,'#28192465','M-4-12 1-11-3-4 0-4-2 4-5 3-4-5Z');
 if(medic){
  shape(c,'#327264','M-1-15 4-12 2-7 4 4-1 5 0-6Z',iron,.55);
  shape(c,pale,'M1-14 4-12 2-9Z');
  rod(c,leather,1.45,-4,-13,3,-4);
 }else{
  shape(c,steel,'M-4-12 0-14 4-12 5-8 3-5-3-5-5-9Z',ink);
  shape(c,iron,'M-4-11 2-9 3-5-3-6Z');
  shape(c,pale,'M-1-13 3-12 4-10 1-11-3-10Z');
  shape(c,color,'M-2-4H3L4 6 0 8-3 5Z',iron);
  if(pose.wrapped){
   shape(c,'#f5e8c3','M-4-12 4-8 3-5-5-9Z','#968567',.64);
   rod(c,'#fffce8',.8,-4,-10.9,3.6,-7.4);
  }
 }
 rod(c,shoe,2.35,-4,-4,3.5,-4);rod(c,brass,1.2,1,-4,3,-4);
 shape(c,color,'M-4-14 1-16 4-14 2-12-3-13Z',shoe,.66);
 // 颈部绕衣领转动，低头查看伤口时脸和肩线不会错位。
 c.translate(0,-14);c.rotate(pose.nod||0);c.translate(0,14);
 head(c,medic?3:-1,2,pose.skin||'#cf8c5d',medic?'#f4ebd4':iron,color,false,0);
 if(medic){
  rod(c,'#297465',1.4,-2,-20.1,4.4,-20);
  dot(c,pale,2,-20,.8);
 }
 c.restore();
 fieldArm(c,pose,1);
 c.restore();
}
window.MuFolk=Object.freeze({draw,field,badge});
})();
