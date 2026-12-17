/* 画布只在开局烘焙一次。寻路只读 16 像素的通行表，贴图以更细的 2 像素间距取样。 */
(() => {
  'use strict';
  const W = 3360, H = 2048, X = W/2, Y = H/2, COLS = W/16, ROWS = H/16;
  const {abs, round, floor, min, max, sqrt, sin, cos} = Math;
  const point = (x, y) => ({x: round(x), y: round(y)});
  const opposite = p => point(W-p.x,H-p.y);
  const square = t => t*t;
  const cell = (x,y) => (x>>4)+(y>>4)*COLS;
  const index = (x,y) => (x>>1)+(y>>1)*X;
  const inside = (p,x,y,r) => square(p.x-x)+square(p.y-y) < r*r;
  function randomSource(seed) {
    let state = seed >>> 0;
    return (a,b) => {
      state = (Math.imul(state,1664525) + 1013904223) >>> 0;
      return a + floor(state/4294967296 * (b-a+1));
    };
  }

  /* 平滑噪声用在林线、草色和泥路边缘。不同尺度共享同一张随机表，不依赖全局随机数。 */
  function makeNoise(random) {
    const grid = Float32Array.from({length: 65536}, () => random(-1000,1000)*.001);
    return (x,y,s) => {
      const a=x/s, b=y/s, ix=floor(a), iy=floor(b);
      const u=a-ix, v=b-iy, n=(ix+iy*239)&65535;
      const p=u*u*(3-2*u), q=v*v*(3-2*v);
      return ((1-p)*grid[n]+p*grid[(n+1)&65535])*(1-q)+
             ((1-p)*grid[(n+239)&65535]+p*grid[(n+240)&65535])*q;
    };
  }

  /* 只在开局连通的林间空地内选补给位置。先从左半边取格心，再绕地图中心
     旋转 180° 成对放置，让两支队伍到对应补给的路程一致。 */
  function supplySpots(walls,road,left,starts,landmarks,seed){
    const visited=new Uint8Array(walls.length);
    const queue=[cell(starts[0].x,starts[0].y)];
    visited[queue[0]]=1;
    for(let i=0;i<queue.length;i++){
      const k=queue[i];
      for(const step of [-1,1,-COLS,COLS]){
        const n=k+step;
        if(n<0||n>=walls.length||abs(k%COLS-n%COLS)>1||walls[n]||visited[n])continue;
        visited[n]=1;
        queue.push(n);
      }
    }
    const pick=randomSource(seed^0x97b46d), candidates=[], spots=[];
    for(const k of queue){
      const x=(k%COLS)*16+8, y=floor(k/COLS)*16+8;
      if(x>X-80||x<48||y<48||y>H-48||x>left[y]-42)continue;
      if(x<507&&abs(y-Y)<135)continue;
      // 桥面比补给箱宽得多，需按实际跨度给桥头路牌留出额外空间。
      if(landmarks.some(p=>inside(p,x,y,90) ||
          (p.span && abs(p.x-x)<p.span+26 && abs(p.y-y)<p.half+22)))continue;
      // 留出 3×3 格取箱空间，避免贴着树木或水岸刷新。
      if([-1,1,-COLS,COLS,-COLS-1,-COLS+1,COLS-1,COLS+1].some(d=>walls[k+d]))continue;
      const edge=road[index(x,y)];
      if(!edge&&![[-32,0],[32,0],[0,32],[0,-32]].some(([dx,dy])=>road[index(x+dx,y+dy)]))continue;
      candidates.push({x,y,rank:pick(0,100)+(edge<=15?100:0)});
    }
    // 使用独立随机序列，不让补给位置随装饰图案数量变化。优先选路肩而非路中央。
    candidates.sort((a,b)=>b.rank-a.rank);
    for(const {x,y} of candidates){
      if(spots.some(p=>inside(p,x,y,135)))continue;
      const spot=point(x,y);
      spots.push(spot,opposite(spot));
      if(spots.length===40)break;
    }
    // 从同一连通区另选三对会面点。与刷新点保持间距，避免招募英雄时误取补给。
    // 左右按中心旋转配对，优先选地标稀疏的路段，既有补给的数量和次序保持不变。
    const heroSpots=[];
    const away=[...landmarks,...starts,{x:300,y:360},{x:300,y:H-360}];
    for(let i=0;i<3;i++){
      let best=-1,chosen;
      for(const p of candidates){
        if(p.x<155||p.x>X-220||p.y<228||p.y>H-228||spots.some(q=>inside(q,p.x,p.y,102)))continue;
        let separation=Infinity;
        for(const q of away)separation=min(separation,square(q.x-p.x)+square(q.y-p.y));
        if(separation>best){chosen=p;best=separation}
      }
      if(!chosen||best<square(170))throw new Error('地图缺少英雄会面位置');
      const spot=point(chosen.x,chosen.y);
      heroSpots.push(spot,opposite(spot));away.push(spot);
    }
    return {reserves:spots,heroSpots};
  }

  // 地图含 210×128 个通行格，正好是初版 96×56 格面积的五倍。
  const GRASS=0,ROAD=1,FOREST=2,MARSH=3,HILL=4,WATER=5,ROCK=6;
  const terrainNames=['grass','road','forest','marsh','hill','water','rock'];

  function layout(seed) {
    const pick=randomSource(seed), noise=makeNoise(pick);
    const starts=[point(300,Y),point(W-300,Y)];
    const home=point(pick(516,561),Y+pick(102,132)),guest=point(pick(579,615),Y-pick(85,113));
    const guests=[guest,opposite(guest)];
    const high=point(X+pick(-44,44),pick(180,267));
    const upper=point(X+pick(-42,42),pick(566,682));
    const bridges=[high,upper,point(X,Y),opposite(upper),opposite(high)];
    const left=new Int16Array(H), right=new Int16Array(H);
    const bend=pick(24,42)*(pick(0,1)?1:-1);
    // 每段河道经过两座桥之间的弯点。靠近桥头时平滑地拉回桥心，防止桥面悬空。
    const anchors=[point(X+pick(-39,39),0),high,upper,bridges[2]];
    for(let y=0;y<Y;y++){
      const i=y<high.y?0:y<upper.y?1:2;
      const a=anchors[i], b=anchors[i+1], t=(y-a.y)/(b.y-a.y);
      const offset=sin(t*Math.PI)*(bend*(i%2?1:-1)+noise(y,12,83)*19);
      const center=round(a.x+(b.x-a.x)*t+offset);
      const width=round(59+noise(y,39,97)*12+noise(y,82,14)*3+41*max(0,1-square((y-Y)/94)));
      left[y]=center-width; right[y]=center+width;
      left[H-y-1]=W-right[y]; right[H-y-1]=W-left[y];
    }
    for(const b of bridges) {
      b.span=b.y===Y?141:110;
      b.half=b.y===Y?33:27;
    }
    const road=new Uint8Array(X*Y),track=new Uint8Array(COLS*ROWS);
    // 把同宽的道路笔刷缓存起来。额外 18 像素是林缘退让带，不计算沿路移速加成。
    const brushes=new Map();
    function stamp(x,y,radius){
      // 林间小径宽度接近一格。给中心线两侧各 2 像素做标记，让对角转弯也有连续的加速格。
      for(let dy=-2;dy<=2;dy+=4)for(let dx=-2;dx<=2;dx+=4){
        const n=cell(x+dx,y+dy);
        track[n]=track[track.length-1-n]=1;
      }
      const r=18+radius;
      if(!brushes.has(r)){
        const brush=[];
        for(let dy=-r;dy<=r;dy+=2)for(let dx=-r;dx<=r;dx+=2){
          const depth=round(r-sqrt(dx*dx+dy*dy));
          if(depth>0)brush.push((dy>>1)*X+(dx>>1),depth);
        }
        brushes.set(r,brush);
      }
      const brush=brushes.get(r),base=index(x,y);
      for(let i=0;i<brush.length;i+=2){
        const k=base+brush[i],v=brush[i+1];
        if(v>road[k])road[k]=road[road.length-1-k]=v;
      }
    }
    // 三次样条经过所有岔口。各段扰动位于两端连线的法向，保留主路线和沿岸纵路的弯曲感。
    function lane(radius,...pts){
      for(let j=0;j<pts.length-1;j++){
        const a=pts[max(0,j-1)], b=pts[j], c=pts[j+1], d=pts[min(pts.length-1,j+2)];
        const count=Math.ceil(Math.hypot(c.x-b.x,c.y-b.y)/3);
        for(let i=0;i<count;i++){
          const t=i/count, s=1-t;
          const interp=k=>round((1+2*t)*s*s*b[k]+(1+2*s)*t*t*c[k]+
            (t*s*s*(c[k]-a[k])-s*t*t*(d[k]-b[k]))*.5);
          stamp(interp('x'),interp('y'),radius);
        }
      }
    }
    function curve(p,q,sway=58){
      const d=Math.hypot(q.x-p.x,q.y-p.y)||1, shift=pick(-sway,sway)/d;
      return point((p.x+q.x)*.5-(q.y-p.y)*shift,(p.y+q.y)*.5+(q.x-p.x)*shift);
    }
    // 五条干道的西端连接各出生区域，东端接过河路线。节点位于不同纵深，局部路形随种子变化。
    const rows=bridges.map((b,i)=>{
      const y=[298,641,Y,1407,1750][i];
      const node=(x,jitter)=>point(x+pick(-62,62),b.y+pick(-jitter,jitter));
      return [
        i===2?starts[0]:point(pick(245,336),y+pick(-44,44)),
        i===2?point(449,Y+pick(-18,18)):node(558,89),
        node(814,96),node(1092,108),node(1377,76),
        point(b.x-b.span-56,b.y),point(b.x-65,b.y)
      ];
    });
    for(const [i,r] of rows.entries()){
      lane(i===2?18:pick(13,17),r[0],r[1],curve(r[1],r[2]),r[2],r[3],curve(r[3],r[4],37),r[4],r[5],r[6]);
    }
    // 西侧迂回路、河岸巡道、相邻路线之间的斜向支路与内环构成可以换向的路网。
    for(let i=0;i<4;i++){
      const a=rows[i],b=rows[i+1],j=pick(1,2),k=pick(2,3);
      const midY=round((a[0].y+b[0].y)*.5);
      lane(11,a[0],point(pick(104,208),midY+pick(-58,58)),b[0]);
      lane(12,a[4],curve(a[4],b[4],62),b[4]);
      const fork=point(pick(605,742),midY+pick(-38,38));
      lane(10,a[j],fork,b[3-j]);
      if(i===1)lane(11,fork,guest,b[1]);
      else if(i===2)lane(11,a[1],home,fork);
      else lane(9,fork,(pick(0,1)?a[0]:b[0]));
      const turn=point(pick(981,1168),midY+pick(-61,61));
      lane(pick(9,13),a[k],turn,b[5-k]);
      const bank=pick(0,1)?a[4]:b[4];
      lane(10,turn,curve(turn,bank,28),bank);
      if(pick(0,2))lane(9,fork,curve(fork,turn,65),turn);
    }
    lane(10,guest,curve(guest,rows[2][2],28),rows[2][2]);
    lane(10,home,curve(home,rows[2][2],38),rows[2][2]);
    // 两端另开林缘小径，便于从最外侧绕开桥头的伏击。
    for(const i of [0,4]){
      const r=rows[i], edge=x=>point(x,i?H-pick(68,111):pick(68,111));
      lane(9,r[0],edge(440),edge(683),r[2]);
      lane(10,r[2],edge(990),edge(1211),r[4]);
    }
    const caches=[home,rows[0][1],rows[1][pick(2,3)],rows[2][3],rows[3][pick(2,3)],rows[4][1]];
    const sites=[...caches,point(X,Y),...caches.map(opposite).reverse()];
    for(const p of [...caches,sites[caches.length]])stamp(p.x,p.y,21);
    stamp(guest.x,guest.y,28);

    const walls=new Uint8Array(COLS*ROWS),terrain=new Uint8Array(COLS*ROWS);
    const wooded=[], crags=[];
    const stops=[...starts,...guests,...sites];
    // 林地和山脊内部的密林、峭壁会阻挡通行；外围的疏林和高地可以穿越。湿地多在低洼处。
    // 噪声分成大区块与破碎边缘两层。不同种子的阻挡和效果区都改变，保留开局机动空间。
    for(let j=0;j<ROWS;j++)for(let i=0;i<COLS/2;i++){
      const x=i*16+8,y=j*16+8,k=cell(x,y);
      const inWater=x>=left[y]&&x<=right[y];
      const deck=bridges.some(b=>abs(y-b.y)<=b.half-2&&abs(x-b.x)<=b.span);
      const island=square(x-X)+square(y-Y)<square(46);
      const size=road[index(x,y)];
      let wall=0,kind=GRASS;
      if(inWater&&!deck&&!island){wall=1;kind=WATER}
      else if(deck||track[k]||size>=19){kind=ROAD}
      else {
        const base=(x>=158&&x<=487&&abs(y-Y)<110)||(abs(x-300)<98&&abs(abs(y-Y)-664)<89);
        const clear=base||stops.some(p=>inside(p,x,y,57));
        const rough=noise(x,y,33)*.19+noise(x,y,21)*.09;
        const level=noise(x+773,y+192,173)*.8+noise(x+530,y,79)*.35+rough;
        const trees=noise(x,y+159,145)*.78+noise(x,y+275,69)*.43+rough;
        if(!clear){
          if(level>.44)kind=HILL;
          else if(level<-.50)kind=MARSH;
          else if(trees>.16)kind=FOREST;
          if(!size&&x<left[y]-12){
            if(level>.71)wall=3;
            else if(trees>.47||y<36||x<36||y>H-36)wall=2;
          }
        }
        if(wall)kind=ROCK;
      }
      const reverse=walls.length-1-k;
      terrain[k]=terrain[reverse]=kind;walls[k]=walls[reverse]=wall;
      if(wall>=2){
        const items=wall===2?wooded:crags;
        items.push(point(x,y),point(W-x,H-y));
      }
    }
    function terrainAt(x,y){
      return x<0||y<0||x>=W||y>=H?'rock':terrainNames[terrain[cell(x,y)]];
    }
    function blocked(x,y) {
      return x<0||x>=W||y<0||y>=H||walls[cell(x,y)]!==0;
    }
    const {reserves,heroSpots}=supplySpots(walls,road,left,starts,[...stops,...bridges],seed);
    return {width:W,height:H,starts,sites,reserves,guests,heroSpots,bridges,blocked,terrainAt,terrain,noise,left,right,road,walls,wooded,crags};
  }

  function paint(map,seed) {
    const {starts,reserves,guests,bridges,blocked,terrain,noise,left,right,road,walls,wooded,crags}=map;
    const ground=document.createElement('canvas');
    ground.width=W; ground.height=H;
    const g=ground.getContext('2d',{alpha:false});
    g.imageSmoothingEnabled=false;
    const pick=randomSource(seed^0x4d2b1c);
    function box(x,y,w,h,c){
      g.fillStyle=c;g.fillRect(round(x),round(y),w,h);
    }
    function oval(x,y,a,b,c){
      g.fillStyle=c;
      for(let j=-b;j<=b;j++){
        const s=round(a*sqrt(1-square(j/(b+.5))));
        g.fillRect(round(x)-s,round(y)+j,2*s+1,1);
      }
    }
    const lights=[];
    function drawWater(ctx,time,x,y,w,h){
      const tick=floor(time*5);
      for(const p of lights){
        if(p.x<x-11||p.x>x+w||p.y<y-6||p.y>y+h+6)continue;
        const t=(tick+p.k)%18;
        if(t>9)continue;
        const r=min(4,t,9-t);
        ctx.fillStyle=t===4?'#ebffdf':'#8be3cf';
        ctx.fillRect(p.x-r,p.y+(t>>1),r*2+1,1);
        if(t===4)ctx.fillRect(p.x,p.y,1,5);
      }
    }
    // 把 2×2 的颜色块直接写入位图，避免上百万次逐点切换画笔。
    const pixels=g.createImageData(W,H), data=new Uint32Array(pixels.data.buffer);
    const colors=list=>list.split(' ').map(v=>(0xff000000|(parseInt(v.slice(4),16)<<16)|
      (parseInt(v.slice(2,4),16)<<8)|parseInt(v.slice(0,2),16))>>>0);
    const lawn=colors('4a8748 55984b 64a34b 76b34e 85bc53 94c455 a4ca5b b1d064');
    const dirt=colors('ad8349 c79453 d7a55b e0b568 e8bf75 f1d38b');
    const sea=colors('226896 287ea7 2996b3 30a5b6 3ab7bd 58c7bd 8ad6b6 bef1c7');
    const bank=colors('423e49 655353 856a55 b58c62 d9b576 f5da95');
    const glade=colors('225744 286849 307952 338b59 3e995e 4aa465 5eae69 70b76d');
    const marsh=colors('2d7376 388586 459799 52aaaa 64b6ae 7abfa8 8cc89e 9aca95');
    const mesa=colors('7e4e36 905432 a7673c b7773b cb8935 d49d43 deb243 eed35c');
    // 以通行格为地表色块的中心，在三个同类相邻格的内角处做倒角。
    // 用细尺度噪声打散垂直边缘；只修改画面，通行判定始终使用原始格表。
    const tint=new Uint8Array(X*Y);
    for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
      const a=max(0,min(W-1,x+round(noise(x,y,10)*7)));
      const b=max(0,min(H-1,y+round(noise(x,y,6)*6)));
      const k=cell(a,b), dx=(a&15)-8,dy=(b&15)-8;
      let kind=terrain[k];
      if(abs(dx)+abs(dy)>=11){
        const u=dx<0?-1:1,v=dy<0?-COLS:COLS,other=terrain[k+u];
        if(other===terrain[k+v]&&other===terrain[k+u+v])kind=other;
      }
      tint[index(x,y)]=kind;
    }
    function land(x,y){
      const k=index(x,y),n=noise(x,y,66),rough=noise(x,y,13);
      let r=road[k]-18;
      r+=rough*4+noise(x,y,6)*2+pick(-1,1);
      if(r>0){
        const groove=abs(r-5)<1.75;
        let shade=(r<2?1:groove?2.4:3.85)+rough*.44+noise(x,y,30)*.6+pick(0,15)*.033;
        if(pick(1,22)===1)shade+=pick(-2,2);
        return dirt[min(5,max(0,floor(shade)))];
      }
      const shade=4.15+1.45*n+noise(x,y,26)*1.15+rough*.55+pick(-10,10)*.025;
      const kind=tint[k];
      const tone=max(0,min(7,floor(shade-(r>-3?.8:0))));
      if(kind===FOREST)return glade[tint[k-X]!==FOREST?min(tone+2,7):tone];
      if(kind===MARSH){
        // 水面以横向的深浅水纹为主，独立于河道的蓝色急流。
        if(tint[k-X]!==MARSH)return marsh[1];
        if(tint[k+X]!==MARSH)return marsh[7];
        return marsh[max(0,min(7,floor(shade-.7+noise(x*.22,y,9)*2.8)))];
      }
      if(kind===HILL){
        // 台地南边缘铺两层矮岩坎，朝阳面用浅色轮廓勾边，保留土黄草坡。
        if(tint[k+2*X]!==HILL)return mesa[tone>4?1:0];
        if(tint[k+4*X]!==HILL)return mesa[tone>3?3:2];
        if(tint[k+5*X]!==HILL||tint[k-2*X]!==HILL)return mesa[7];
        return mesa[max(3,min(7,floor(shade+1.3)))];
      }
      const tree=walls[cell(x,y)]===2;
      return lawn[max(0,tone-(tree?3:0))];
    }
    function channel(x,y){
      const island=57-sqrt(square(x-X)+square(y-Y)*1.15)+noise(x,y,12)*4;
      const d=max(left[y]-x,x-right[y],island);
      if(d>4)return land(x,y);
      const n=noise(x*0.3,y,6);
      if(d>=-4)return bank[d>2?3:d>0?5:4];
      if(d>=-10)return bank[round(1.3+n)];
      if(d>=-13)return sea[n>.3?7:5];
      const shade=7.4+d*.13+n*.63+noise(x*.45,y,19)*.72;
      return sea[max(0,min(6,floor(shade)))];
    }
    for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
      const c=(x<left[y]-5||x>right[y]+5)?land(x,y):channel(x,y), k=x+W*y;
      data[k]=data[k+1]=data[k+W]=data[k+W+1]=c;
    }
    g.putImageData(pixels,0,0);

    // 小面积同色花群、草须和路上碎石，保留大片整色草面给单位轮廓。
    function lawnAt(x,y){
      return x>=0&&y>=0&&x<W&&y<H&&lawn.includes(data[round(x)+W*round(y)]);
    }
    function tuft(x,y){
      box(x-2,y,6,1,'#569645');
      box(x-3,y-2,2,2,'#619e44');box(x+1,y-3,1,3,'#62a343');
      box(x+2,y-4,2,2,'#c8dd68');box(x-4,y-3,2,1,'#bbd860');
    }
    for(let i=0;i<16500;i++){
      const x=pick(5,W-6),y=pick(5,H-6),c=data[x+y*W];
      if(lawn.includes(c)){
        if(i%3===0)tuft(x,y);
        else box(x,y,pick(2,4),pick(1,2),pick(0,1)?'#abce5d':'#76ae4a');
      }else if(dirt.includes(c)){
        const len=pick(2,5);
        box(x,y,len,2,'#c69655');box(x-1,y-1,len-1,1,'#f8d890');
      }
    }
    function flowers(x,y,color){
      for(let j=0;j<6;j++){
        const a=x+pick(-11,11), b=y+pick(-8,8);
        if(!lawnAt(a,b))continue;
        box(a,b-2,1,3,'#498349');box(a-1,b-4,3,2,color);box(a,b-5,1,2,'#fff7ca');
        box(a+1,b-2,2,1,'#4e8e45');
      }
    }
    for(let i=0;i<840;i++){
      flowers(pick(10,W-12),pick(12,H-11),['#ffaf4d','#fded7c','#fff7ce','#f68164'][i%4]);
    }
    for(let i=0;i<2650;i++){
      const y=pick(0,H-1), x=pick(left[y]+11,right[y]-13);
      if(!sea.includes(data[x+y*W])||bridges.some(b=>abs(y-b.y)<b.half+12))continue;
      box(x,y,pick(2,11),1,pick(0,2)?'#54c7c780':'#b3e9c89c');
      if(i%5===0)lights.push({x,y,k:pick(0,18)});
    }
    for(let i=0;i<230;i++){
      const y=pick(20,H-20), side=i%2?-1:1,x=side===1?right[y]:left[y];
      if(bridges.some(b=>abs(y-b.y)<b.half+10))continue;
      for(let j=0;j<7;j++){
        const a=x+pick(3,11)*side,b=y+pick(-5,5);
        const h=pick(5,13);
        box(a,b-h,2,h,'#4c7b47');box(a,b-h,1,h-3,'#bbce5e');
        if(j%3===0)box(a,b-h-3,2,5,'#98553c');
      }
    }

    function bridge(a,b,y,h){
      const top=y-h,base=y+h;
      box(a,base,b-a,11,'#142a3c66');
      box(a,top-2,b-a,h*2+8,'#332f36');
      box(a,base,b-a,4,'#73412f');
      for(let x=a+1;x<b-1;x+=8){
        const w=min(7,b-x-1);
        box(x,top,w,h*2,['#b27144','#be8250','#c88951','#be7844'][pick(0,3)]);
        box(x,top,1,h*2,'#edb972');
        box(x,top+1,w,5,'#59342c66');
        for(let n=0;n<5;n++)box(x+pick(1,4),y+pick(-h+5,h-13),1,pick(3,9),n%2?'#88452f88':'#f8c77a88');
        box(x+3,top+9,2,2,'#5a3d36');box(x+3,base-8,2,2,'#5a3d36');
      }
      for(const z of [top,base]){
        box(a,z-8,b-a,5,'#462f2e');box(a,z-8,b-a,2,'#e0a45b');
        const count=round((b-a)/22);
        for(let j=0;j<=count;j++){
          const x=round(a+j*(b-a)/count);
          box(x-4,z-14,9,17,'#463231');box(x-3,z-12,6,14,'#8d4e37');
          box(x-3,z-12,2,14,'#bd7b46');box(x-3,z-5,7,2,'#dbb06c');
          box(x-3,z-14,7,4,'#f8cf89');box(x-1,z-13,3,2,'#bb774a');
        }
      }
    }
    for(const b of bridges){
      if(b.y===Y){
        bridge(X-b.span,X-46,Y,b.half);bridge(X+46,X+b.span,Y,b.half);
      }else bridge(b.x-b.span,b.x+b.span,b.y,b.half);
    }
    // 叶冠每格两像素。深色在下、嫩芽朝光，给不同生态的林块共用轮廓和多种色谱。
    const fir=[
      '........1........',
      '.......171.......',
      '.......1651......',
      '......17651......',
      '......65441......',
      '.....1766441.....',
      '....165554331....',
      '......34221......',
      '.....1665441.....',
      '....17555643.....',
      '...1654554331....',
      '..154434343321...',
      '....12432231.....',
      '....165554441....',
      '...16564554331...',
      '..1654454334321..',
      '.15434534433221..',
      '1323342322323221.',
      '..121222222121...',
      '.....118891......',
      '.......8a91......',
      '......189991.....',
      '.....11a89811....'
    ];
    const oak=[
      '......1111.........',
      '.....167661........',
      '...11677665111.....',
      '..1676565556751....',
      '.166556544656551...',
      '.155453335555441...',
      '..143466543344431..',
      '.16677655543465431.',
      '167665464555444431.',
      '1654555554423433321',
      '.144454432343434321',
      '156534333244433221.',
      '14443322443322211..',
      '.13322444332121....',
      '..122112221911.....',
      '.....189a891.......',
      '......18a991.......',
      '......18a891.......',
      '.....1aa98991......',
      '....1a81981891.....'
    ];
    const stone=[
      '....bbbbbb....',
      '..bbggfffgbb..',
      '.bgfffggffefb.',
      'bfffffeeeefeb.',
      'bfeeeedeeedecb',
      'beeddcdddddcbb',
      'bcddbccdccccb.',
      '.bbcbbbbbbb...'
    ];
    const leaves=[
      '193c37 1c4e3c 225f3b 2a7740 418f40 68ac43 9ec851',
      '173a38 164943 1d5e4b 257752 368d53 55ac57 8bc460',
      '224537 265436 306c34 438438 67a13d 8fbd4c b9d65f',
      '1c4343 194d46 216a5e 278067 40965e 62ac5e 96ca63'
    ];
    function sprite(rows,palette,scale){
      const c=document.createElement('canvas');
      c.width=rows[0].length*scale;c.height=rows.length*scale;
      const pen=c.getContext('2d'), colors=('000000 '+palette+
        ' 65412e 432d27 b57a40 35433e 495657 6c7975 92998a b9baa0 d5d0ac').split(' ');
      rows.forEach((row,j)=>{
        for(let i=0;i<row.length;i++){
          if(row[i]==='.')continue;
          pen.fillStyle='#'+colors[parseInt(row[i],20)];
          pen.fillRect(i*scale,j*scale,scale,scale);
        }
      });
      return c;
    }
    const trees=leaves.map(palette=>[sprite(fir,palette,2),sprite(oak,palette,2),
                                      sprite(fir,palette,1),sprite(oak,palette,1)]);
    const rocks=[sprite(stone,leaves[0],1),sprite(stone,leaves[0],2)];
    const things=[];
    function grow(x,y,kind,tone){
      const img=trees[tone][kind],r=img.width>>1;
      oval(x+3,y-4,r+3,6,'#23492b66');
      oval(x+2,y-2,floor(r*.6),4,'#243e3266');
      things.push({x,y,img});
    }
    // 疏林只长单株幼树和蕨叶，沼泽铺浮萍、香蒲，山丘露出稀疏石片，便于识别可通行区域。
    for(let y=16;y<H-8;y+=16)for(let x=8;x<W-6;x+=16){
      const u=x+pick(-5,5),v=y+pick(-4,4),c=data[u+v*W],roll=pick(0,99);
      if(glade.includes(c)){
        if(roll<15)grow(u,v+4,pick(2,3),3);
        else if(roll<47){
          box(u-3,v,7,2,'#235d46');box(u,v-4,2,5,'#a2d878');
          box(u-3,v-3,2,2,'#7cc166');box(u-1,v-2,2,2,'#77b95f');
          box(u+3,v-3,3,2,'#7bca6e');
        }
      }else if(marsh.includes(c)){
        if(roll<18){
          box(u-6,v,12,2,'#377b73');box(u-4,v-2,8,3,'#7fab4e');
          box(u-3,v-3,5,1,'#c9da70');box(u-1,v+1,3,1,'#478676');
          if(roll<5){box(u-1,v-5,4,3,'#fff1d6');box(u,v-3,2,2,'#ffc160')}
        }else if(roll<34){
          for(let d=-4;d<=4;d+=4){
            const h=pick(4,10);
            box(u+d,v-h,2,h,'#436f49');box(u+d,v-h,1,h-2,'#d8db70');
            if(!d)box(u+d,v-h-3,2,5,'#854831');
          }
        }else{
          box(u-5,v,10,1,'#328789');box(u-4,v-1,7,1,'#aeebcd');
          if(roll%3===0)lights.push({x:u,y:v,k:pick(0,18)});
        }
      }else if(mesa.includes(c)){
        if(roll<8)things.push({x:u,y:v,img:rocks[0]});
        else if(roll<54){
          box(u-3,v,6,2,'#aa784e');box(u-3,v-1,4,1,'#f4dd87');
          box(u+3,v-3,2,1,'#c88c4f');box(u+3,v-4,3,1,'#ffe790');
        }
      }
    }
    // 相邻四格最多一棵大树，空隙填小针叶树。向下收一点树冠，减少误挡路面目标。
    const groves=new Set();
    for(const p of wooded){
      const key=(p.x>>5)+(p.y>>5)*(W>>5);
      const tone=noise(p.x,p.y,86)>.29?2:noise(p.x,p.y,86)<-.4?3:pick(0,1);
      const kind=noise(p.x,p.y,132)+pick(-5,5)*.08>.13?1:0;
      if(!groves.has(key)){
        groves.add(key);
        grow(p.x+pick(-1,10),p.y+pick(8,15),kind,tone);
      }else if(pick(0,9)<7){
        grow(p.x+pick(-3,4),p.y+pick(4,8),kind+2,tone);
      }
    }
    // 岩脊的岩面与顶层分别绘制，避免分块接缝像一排格子。
    crags.sort((a,b)=>a.y-b.y);
    for(const p of crags){
      const x=p.x,y=p.y,z=round(12+noise(x,y,35)*8),jag=pick(-3,4);
      p.top=y-z-3;
      oval(x+2,y+5,15,6,'#303f365c');
      box(x-10,y-z,21,z+9,'#354944');
      box(x-8,y-z,15,z+7,'#636961');
      box(x-6,y-z,7,z+7,'#93907a');box(x-4,y-z,3,z+5,'#a9a286');
      box(x+jag,y-z,2,z+7,'#555d56');
      box(x+2,y-z,3,z+1,'#828574');box(x+6,y-3,2,10,'#454e49');
      oval(x,y-z,13,11,'#5e6655');oval(x,y-z-2,13,11,'#ada780');
      if(jag>0)box(x-6,y-z+3,4,pick(4,12),'#639040');
      if(walls[cell(x,y+16)]!==3||walls[cell(x-16,y)]!==3){
        things.push({x:x+pick(-7,7),y:y+9,img:rocks[pick(0,1)]});
      }
    }
    for(const p of crags)oval(p.x,p.top,13,12,'#879249');
    for(const p of crags){
      const x=p.x+pick(-3,3),y=p.top+pick(-2,2);
      oval(x,y-3,12,9,pick(0,2)?'#99af55':'#a9b45d');
      if(pick(0,4)===0)g.drawImage(rocks[0],x-6,y-7);
      else if(pick(0,2)===0)tuft(x,y);
      else{
        box(x-4,y,4,2,'#828c4b');box(x-4,y-1,3,1,'#d5ce79');
        box(x+3,y+2,3,2,'#91994e');
      }
    }
    for(let i=0;i<660;i++){
      const x=pick(8,W-8),y=pick(10,H-15);
      if(!lawnAt(x,y)||blocked(x,y)||road[index(x,y)]>7||reserves.some(p=>inside(p,x,y,20)))continue;
      oval(x,y,8,3,'#40503869');
      things.push({x,y,img:rocks[0]});
      box(x+8,y-3,4,3,'#67746b');box(x+8,y-4,3,2,'#afa987');
    }
    things.sort((a,b)=>a.y-b.y);
    for(const {x,y,img} of things)g.drawImage(img,x-(img.width>>1),y-img.height);
    for(let i=0;i<wooded.length;i+=6){
      const p=wooded[i];
      const x=p.x+pick(-12,14),y=p.y+12;
      if(blocked(x,y)||!lawnAt(x,y))continue;
      box(x,y-3,2,3,'#f8dfad');box(x-2,y-5,6,3,'#c44937');
      box(x-1,y-6,4,2,'#fc794c');box(x,y-5,1,1,'#fff2b0');
    }
    // 桥头路牌只作地标，不额外阻挡寻路。
    const brown='#513733', timber='#aa6638', light='#e2aa62';
    function post(x,y){
      oval(x+2,y,7,3,'#3b4e397f');
      box(x-2,y-22,5,23,brown);box(x-1,y-22,2,22,timber);box(x-1,y-22,1,20,light);
      for(let k=0;k<2;k++){
        const dx=x+(k?1:-1),dy=y-20+8*k;
        box(dx-8,dy,17,7,brown);box(dx-7,dy+1,15,5,timber);box(dx-7,dy+1,15,1,light);
        const a=k?-1:1;
        box(dx+a*8-1,dy+1,3,5,brown);box(dx+a*10-1,dy+2,3,3,brown);
        box(dx+a*8-1,dy+2,3,3,timber);box(dx+a*9,dy+3,1,1,light);
        box(dx+a*3-1,dy+3,4,1,'#fae295');box(x-1,dy+2,2,2,'#634035');
      }
    }
    // 出发地是普通草甸。碎石和花簇靠近林线，中央给临时扎营留出开阔地。
    for(const p of starts){
      const s=p.x<X?1:-1;
      for(const [dx,dy] of [[-48,44],[33,-62],[6,77],[-64,-29]]){
        const x=p.x+s*dx,y=p.y+s*dy;
        flowers(x,y,dy>0?'#ffe88f':'#fff2cf');
        tuft(x+10*s,y+6);
        if(dx<0)g.drawImage(rocks[0],x-14,y-7);
      }
    }
    for(const p of guests){
      oval(p.x,p.y,26,12,'#70583a55');
      for(let i=0;i<16;i++){
        // 铭纹在地面上投影为椭圆，纵向取横向一半以匹配俯视角。
        const a=i*Math.PI/8,x=round(p.x+24*cos(a)),y=round(p.y+12*sin(a));
        box(x-3,y-2,7,4,'#7a7460');box(x-3,y-2,7,3,'#b0a883');
        if(i%2===0)box(x-1,y-2,3,1,'#bfefdf');
      }
      for(const side of [-1,1]){
        const x=p.x+side*29,y=p.y-5;
        oval(x,y,7,3,'#394c3c6e');
        box(x-5,y-3,11,4,'#58574d');box(x-4,y-17,9,14,'#565954');
        box(x-3,y-18,5,14,'#a1a688');box(x-4,y-18,7,2,'#d2cca1');
        box(x-1,y-13,2,6,'#47877c');box(x-2,y-11,4,1,'#9feadc');
        tuft(x+3,y);
      }
    }
    for(const b of bridges) {
      post(b.x-b.span-12,b.y+27);post(b.x+b.span+12,b.y-18);
    }
    return {ground,drawWater};
  }

  window.createRealmWorld=function(seed){
    const map=layout(seed);
    const {width,height,starts,sites,reserves,guests,heroSpots,bridges,blocked,terrainAt}=map;
    return {width,height,starts,sites,reserves,guests,heroSpots,bridges,blocked,terrainAt,...paint(map,seed)};
  };
})();
