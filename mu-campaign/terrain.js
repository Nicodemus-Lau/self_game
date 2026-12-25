/* 穆大陆南湾。只绘制静态地貌和建筑，让地名、棋子、阵营色由上层单独处理。 */
(function () {
  'use strict';

  function draw(ctx, chapter, seed, points, edges, district) {
    const c = ctx, W = 1200, H = 840, pi = Math.PI, tau = pi * 2;
    /* 分离地表和城镇的随机序列。切换年代时同一块田、同一棵树仍在原位。 */
    let state = seed >>> 0;
    function rand() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    const between = (a, b) => a + (b - a) * rand();
    const pick = a => a[Math.floor(rand() * a.length)];
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    function local(x, y, scale, paint, angle = 0) {
      c.save();
      c.translate(x, y);
      c.rotate(angle);
      c.scale(scale, scale);
      paint();
      c.restore();
    }
    function oval(x, y, a, b, color) {
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, tau);
      c.fillStyle = color;
      c.fill();
    }
    function trace(arr, close) {
      c.beginPath();
      arr.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      if (close) c.closePath();
    }
    function ink(color, width) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    function path(arr, color, width = 1) {
      trace(arr);
      ink(color, width);
    }
    function poly(arr, fill, outline, width = 1) {
      trace(arr, true);
      c.fillStyle = fill;
      c.fill();
      if (outline) ink(outline, width);
    }
    function wash(x, y, r, color) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, color.slice(0, 7) + '00');
      rect(x - r, y - r, r * 2, r * 2, g);
    }
    /* 先在控制点之间插值，再叠加短波动。河岸起伏不能大到淹掉渡口。 */
    function curve(knots, roughness, spacing) {
      const line = [knots[0]];
      for (let i = 1; i < knots.length; i++) {
        const a = knots[i - 2] || knots[0], b = knots[i - 1], d = knots[i], e = knots[i + 1] || d;
        const n = Math.ceil(Math.hypot(b[0] - d[0], b[1] - d[1]) / spacing);
        for (let j = 1; j <= n; j++) {
          const t = j / n, t2 = t * t, t3 = t2 * t;
          line.push(b.map((v, k) => v + .5 * ((d[k] - a[k]) * t +
            (2 * a[k] - 5 * v + 4 * d[k] - e[k]) * t2 +
            (3 * (v - d[k]) - a[k] + e[k]) * t3) + between(-roughness, roughness) * Math.sin(pi * t)));
        }
      }
      return line;
    }
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    const rim = '#433e32', light = '#fff1bc', shadow = '#25382957';
    const blue=['#215362','#327b81','#65b6ac'], red=['#813b2b','#be5430','#eb9252'],
      slate=['#283948','#506078','#929697'], brass=['#925222','#d99432','#ffcf67'];
    /* 地区层沿用手绘建筑和植被的笔触，但按所选领地重建村落和水系。
       传入的绘制函数只借用图元，跳过旧战役固定河谷和道路的生成。 */
    if (district) {
      district({local,between,pick,oval,rect,poly,path,wash,curve,field,timber,pine,oak,
        crystal,peak,hut,flag,tower,court,tent,works,windmill,blue,red,slate,brass});
      c.restore();
      return;
    }
    const xy = points.map(({ x, y }) => [x, y]);
    const west = curve([[752,-30],[756,12],[768,53],[745,95],[688,149],[676,192],[638,251],[610,318],[609,375],[590,418],[523,466],[471,510],[455,564],[469,615],[508,640],[568,651],[633,668],[665,698],[665,742],[622,776],[530,787],[494,830],[421,890]], 3, 5);
    const east = curve([[816,-30],[823,11],[840,49],[826,93],[771,136],[744,178],[744,223],[710,270],[696,333],[695,409],[669,458],[712,492],[744,534],[754,590],[747,623],[723,654],[721,690],[744,726],[780,745],[856,747],[935,789],[1064,784],[1128,802],[1186,822],[1260,818]], 3, 5);
    const shore = west.concat(east.slice().reverse());
    /* 航道按水平扫描线取两岸，避免绘制树木时反复查询画布像素。 */
    const limits = [west, east].map(line => {
      const xs = [];
      for (let i = 1; i < line.length; i++) {
        const [ax, ay] = line[i - 1], [bx, by] = line[i];
        for (let y = Math.ceil(ay); y < by; y++) xs[y] = ax + (y - ay) * (bx - ax) / (by - ay);
      }
      return xs;
    });
    function wet(x, y, margin = 0) {
      const j = Math.max(-25, Math.min(839, Math.round(y)));
      return x > limits[0][j] - margin && x < (limits[1][j] || 1320) + margin;
    }
    const turns = {
      '0-1': [[276,116],[422,134]], '0-3': [[204,228]], '1-2': [[690,115],[837,147]],
      '1-3': [[422,208]], '1-4': [[584,226],[587,305],[608,342]], '2-4': [[862,241],[750,317],[697,342]],
      '2-5': [[974,275]], '3-4': [[422,323],[534,342]], '3-6': [[207,471]], '3-7': [[385,474]],
      '4-5': [[724,342],[886,380]], '4-7': [[609,342],[536,426],[445,500]],
      '4-8': [[696,342],[755,430],[787,494]], '5-8': [[898,464]], '5-9': [[1040,550]],
      '6-7': [[298,579]], '6-10': [[210,689]], '7-10': [[361,658]],
      '7-11': [[508,681],[585,706]], '8-9': [[931,622]], '8-11': [[771,661],[707,706]],
      '9-11': [[911,701],[781,716],[715,713]], '10-11': [[461,726],[554,743]]
    };
    const roads = edges.filter(([a,b]) => a !== 7 || b !== 8).map(([a,b]) =>
      curve([xy[a], ...(turns[a + '-' + b] || []), xy[b]], 1.4, 10));
    const open = (x, y, pad) => !wet(x,y,pad) &&
      !(x > 692 && x < 826 && y > 86 && y < 175) &&
      !xy.some(([a,b]) => Math.abs(x-a) < pad + 52 && Math.abs(y-b) < pad + 50) &&
      !roads.some(road => road.some(([a,b]) => (x-a)**2 + (y-b)**2 < (pad+9)**2));

    /* 草场底色用多尺度色斑表现牧场、灌木和地势起伏，四角压低明度。 */
    rect(0, 0, W, H, '#aeb95f');
    for (const [x,y,r,tint] of [[62,90,425,'#466450'],[385,425,252,'#e9cb62'],[170,681,325,'#729858'],[585,143,305,'#7e9a59'],[999,304,442,'#edca6c'],[1035,561,332,'#9aab53'],[460,795,222,'#e4bf67'],[1141,108,296,'#6d9354']]) wash(x,y,r,tint);
    for (let i = 0; i < 10500; i++) {
      const x = between(-20,W+20), y = between(-20,H+20), r = between(2,23);
      const tone = pick(['#385e3815','#74984726','#f8df7d28','#dfe48428']);
      oval(x,y,r,r*.52,tone);
      oval(x+r*.65,y-r*.26,r*.66,r*.31,tone);
    }
    for (let i = 0; i < 29000; i++) {
      const x = rand()*W, y = rand()*H;
      rect(x,y,between(1,5),between(.6,1.8),pick(['#49583128','#ffffff28','#fce97c5c','#4d783342']));
      if (i%9 === 0) {
        path([[x-2,y-1],[x,y+1],[x+1,y-2]],'#40612468',1.1);
        if (i%3 === 0) rect(x+2,y-1,1.8,1.8,pick(['#fff1a1','#ffa857','#eff0af']));
      }
    }
    function field(x,y,w,h,angle,grain) {
      local(x,y,1,() => {
        rect(-3,-3,w+6,h+6,'#7f762e79');
        rect(-1,-1,w+2,h+2,'#efe298');
        rect(0,0,w,h,grain ? '#c68e38' : '#708635');
        for(let i = 2; i < w-2; i+=4) {
          rect(i,0,2.8,h,grain ? '#eabb4e':'#91ae43');
          for(let j=1;j<h-1;j+=3) rect(i,j,1.5,2,grain?pick(['#fee07a','#edb850']):pick(['#cdd46a','#b0c659']));
        }
        for(let i = 0; i <= w; i+=13) {
          rect(i-1,h-4,2,6,'#735231');
          rect(i-1,h-5,2,2,light);
        }
      },angle);
    }
    for (const [x,y,a] of [[866,302,-.29],[1016,244,.22],[1069,316,.22],[1071,414,.23],[960,493,-.21],[903,555,-.21],[224,503,-.27],[318,410,-.23],[373,192,-.29],[832,654,.24],[375,757,-.16],[67,663,.33]]) {
      const w = between(27,41), h = between(35,55);
      field(x,y,w,h,a,true);
      field(x+(w+6)*Math.cos(a),y+(w+6)*Math.sin(a),w*.72,h,a,false);
    }
    /* 水体的不同颜色沿同一岸线向内收，形成沙岸、浅滩、白沫和深水。 */
    trace(shore,true);
    ink('#72653873',28);
    ink('#c3aa5d',22);
    ink('#eacb7a',15);
    ink('#fee09a',8);
    c.save();
    c.clip();
    const sea = c.createLinearGradient(0,0,0,H);
    sea.addColorStop(0,'#329d9d');
    sea.addColorStop(.39,'#268990');
    sea.addColorStop(.57,'#2d9695');
    sea.addColorStop(.74,'#227f8b');
    sea.addColorStop(1,'#166579');
    rect(0,0,W,H,sea);
    trace(shore,true);
    ink('#46b8a467',62);
    ink('#55d7b28c',35);
    ink('#8be2bd99',17);
    ink('#c9f8ce',4);
    for (let i = 0; i < 5400; i++) {
      const x=between(410,1200), y=rand()*H;
      rect(x,y,between(1,19),between(.6,2.2),pick(['#b8fee638','#05597230','#d6fff32e']));
      if(i%16===0) path([[x,y],[x+6,y-1],[x+11,y],[x+17,y-2]],'#f3ffe699',1.5);
    }
    c.restore();

    /* 小径共用一层路基，交叉处先合并阴影，再铺亮砂和车辙。 */
    for (const [width,color] of [[17,'#69532d40'],[13,'#b48d4d'],[10,'#e5ba70'],[7,'#f1d48b']]) {
      for (const line of roads) path(line,color,width);
    }
    for (const line of roads) for (const [x,y] of line) {
      for(let j=0;j<5;j++) rect(x+between(-5,5),y+between(-5,5),between(1,3),1.5,pick(['#78592e40','#fff7c5a1']));
    }
    function timber(x,y,len,angle,width) {
      local(x,y,1,()=>{
        rect(-len/2+3,-width/2+5,len,width,'#164b4b84');
        rect(-len/2,-width/2,len,width,'#67412a');
        for(let i=-len/2+1;i<len/2;i+=5) {
          rect(i,-width/2,4.5,width,pick(['#d5974a','#f3b861','#bc7538','#da9c51']));
          rect(i,-width/2,1,width,'#ffd47b');
        }
        for(const side of [-1,1]) {
          const t=side*width/2;
          rect(-len/2,t-1,len,3,'#623d26');
          rect(-len/2,t-1,len,1,'#fbc974');
          for(let i=-len/2;i<=len/2;i+=16) {
            rect(i-2,t-4,4,7,'#67402b');
            rect(i-2,t-5,4,2,'#ffdd92');
          }
        }
      },angle);
    }
    timber(748,128,112,.25,17);
    timber(702,708,109,-.089,24);
    /* 绕开固定的桥头和河道，树冠不会压在道路中央。 */
    function pine(x,y,s) {
      local(x,y,s,()=>{
        const hue = pick([['#284e3c','#367050','#5a9753','#9aba58'],['#1e4e41','#2b6650','#3d8a61','#75af5b'],['#28553a','#447336','#78a23e','#bbc952']]);
        oval(5,0,13,5,shadow);
        rect(-1.6,-11,3.2,13,'#64432c');
        for(let k = 0;k<3;k++) {
          const r=11-k*2.2, base=-4-k*7;
          poly([[-r,base],[-r*.7,base-4],[-r*.85,base-4],[0,base-16],[r*.67,base-5],[r*.5,base-5],[r,base],[1,base+3]],hue[0]);
          poly([[-r+1,base-1],[0,base-16],[r*.46,base-4],[-1,base]],hue[1]);
          poly([[-r+1,base-1],[0,base-16],[-1,base-7],[-4,base-6],[-4,base-3]],hue[2]);
          path([[-r+2,base-3],[-3,base-9],[-1,base-12]],hue[3],1.15);
        }
      });
    }
    function oak(x,y,s) {
      local(x,y,s,()=>{
        oval(6,0,14,5,shadow);
        rect(-2,-10,4,12,'#71442d');
        const tones=pick([['#345d39','#64893a','#8fa934','#cbd354'],['#456835','#829537','#b7b43a','#e1d756'],['#2d5c39','#5a8d4a','#81ac43','#b0c758']]);
        oval(0,-10,12,9,tones[0]);
        for(const [cx,cy,r] of [[5,-13,8],[-5,-12,8],[0,-19,8]]) {
          oval(cx,cy,r,r,tones[1]);
          oval(cx-2,cy-3,r*.8,r*.7,tones[2]);
          oval(cx-4,cy-5,r*.45,r*.32,tones[3]);
        }
      });
    }
    function crystal(x,y,s) {
      local(x,y,s,()=>{
        wash(0,-8,19,'#45fff577');
        poly([[-5,-4],[-5,-13],[-1,-21],[5,-14],[5,-3],[0,0]],'#16b5ac','#184c50',1.4);
        poly([[-4,-12],[-1,-20],[1,-13],[0,-1],[-4,-4]],'#82f9d7');
        path([[-4,-12],[1,-13],[4,-14]],'#e3fff0',1.7);
        path([[-1,-18],[-3,-13],[-3,-7]],'#ffffff',1.25);
      });
    }
    function peak(x,y,s,black) {
      local(x,y,s,()=>{
        const col=black ? ['#262c39','#414653','#63616a','#918479','#c4b591'] : ['#414d42','#697056','#939467','#b2a068','#e1c887'];
        oval(7,-2,42,11,'#2a372a70');
        poly([[-39,0],[-24,-21],[-17,-23],[-2,-56],[8,-52],[20,-29],[22,-17],[36,0],[7,5]],col[0],col[0],2);
        poly([[-38,-2],[-24,-20],[-16,-24],[-2,-56],[7,-48],[-2,-24],[-6,-6],[-20,1]],col[2]);
        poly([[-22,-4],[-13,-27],[-3,-33],[-2,-51],[4,-40],[0,-27],[0,-16],[-8,-12],[-9,-4]],col[1]);
        poly([[6,-48],[15,-28],[18,-16],[28,-4],[12,-9],[10,-23],[5,-28]],col[1]);
        poly([[-16,-22],[-2,-56],[-2,-42],[-8,-33],[-11,-25]],col[3]);
        poly([[-9,-40],[-2,-56],[7,-51],[10,-45],[1,-50],[-3,-47]],col[4]);
        for(let i=0;i<13;i++) {
          const u=between(-31,31),v=between(-6,3),r=between(2,6);
          poly([[u-r,v],[u,v-r],[u+r,v],[u,v+2]],pick([col[0],col[1],col[2]]));
        }
      });
    }
    const scenery=[];
    for(const [x,y,rx,ry,count] of [[135,62,255,92,48],[50,181,111,146,22],[340,28,118,65,9],[23,758,80,147,26],[1165,116,92,199,24],[1154,627,60,137,14],[283,830,140,42,10]]) {
      for(let i=0;i<count;i++) {
        const angle=rand()*tau, r=Math.sqrt(rand());
        const px=x+Math.cos(angle)*r*rx,py=y+Math.sin(angle)*r*ry;
        if(!open(px,py,27))continue;
        const s=between(.62,1.58),black=x<400;
        scenery.push([py,()=>peak(px,py,s,black)]);
        if(black && rand()<.29)scenery.push([py+5,()=>crystal(px-15,py+5,s*.85)]);
      }
    }
    for(const [x,y,rx,ry,count] of [[316,64,113,55,96],[527,21,170,51,143],[628,112,86,83,49],[503,245,65,93,56],[146,314,129,101,117],[52,501,76,107,78],[270,385,54,55,23],[364,283,79,35,28],[442,386,45,48,27],[663,19,128,105,86],[906,44,92,93,91],[827,206,81,73,46],[1090,191,63,67,26],[1170,394,57,205,142],[1078,610,108,82,39],[832,380,76,60,29],[842,496,65,74,33],[893,714,87,75,37],[280,658,81,42,33],[195,776,100,89,64],[371,531,38,69,22],[502,761,66,44,31]]) {
      wash(x,y,Math.min(rx,ry)*1.31,'#305f3158');
      for(let i=0;i<count;i++) {
        const angle=rand()*tau, r=Math.sqrt(rand());
        const px=x+Math.cos(angle)*r*rx,py=y+Math.sin(angle)*r*ry;
        if(!open(px,py,10))continue;
        const paint=rand()<(y<320 ? .86 : .37) ? pine : oak, s=between(.57,1.28);
        scenery.push([py,()=>paint(px,py,s)]);
      }
    }
    scenery.sort((a,b)=>a[0]-b[0]).forEach(([,paint])=>paint());
    /* 城镇统一左上受光，暖石窗棂、屋脊亮边和落影在缩小后依然可辨。
       建筑零点在地基中心，所有垂直尺寸都向上量，给下方的地名留空。 */
    function flag(x,y,roof) {
      path([[x,y],[x,y-20]],rim,2);
      poly([[x,y-19],[x+7,y-20],[x+16,y-16],[x+11,y-14],[x+14,y-10],[x+6,y-13],[x,y-12]],roof[1],rim,1);
      path([[x+1,y-18],[x+6,y-19],[x+14,y-16]],roof[2],1.3);
      oval(x,y-21,1.7,1.7,'#ffda69');
    }
    function arch(x,y,w,h,color) {
      /* 桥洞宽而浅，门窗高而窄。限制拱顶高度，水面下的半圆不绘制。 */
      const rise=Math.min(w/2,h*.78);
      c.beginPath();
      c.moveTo(x-w/2,y);
      c.ellipse(x,y-h+rise,w/2,rise,0,pi,tau);
      c.lineTo(x+w/2,y);
      c.closePath();
      c.fillStyle=color;
      c.fill();
    }
    function hut(x,y,s,roof) {
      local(x,y,s,()=>{
        oval(4,0,23,6,shadow);
        rect(-17,-20,34,21,rim);
        rect(-15,-18,14,17,'#fbe2a4');
        rect(0,-17,15,16,'#ab8659');
        poly([[-17,-19],[-8,-32],[0,-19]],'#f7d68e',rim,1.5);
        rect(6,-34,5,14,rim);
        rect(7,-33,3,11,'#e5bd80');
        poly([[-9,-32],[9,-32],[20,-17],[0,-17]],roof[1],rim,1.7);
        path([[-20,-17],[-9,-32],[8,-32]],rim,3.4);
        path([[-20,-18],[-9,-33],[8,-33]],roof[2],2.4);
        for(let i=0;i<3;i++)path([[-6+i*3,-28+i*4],[10+i*3,-28+i*4]],roof[0],1);
        rect(-9,-26,2,9,rim);
        rect(-16,-15,31,2,'#63442d');
        arch(-8,0,7,12,'#633f2a');
        rect(-7,-7,1.5,6,'#cc9252');
        for(const a of [3,10]){rect(a,-12,4,6,rim);rect(a+1,-11,2,3,'#ffd973')}
      });
    }
    function tower(x,y,r,h,roof,dome=false) {
      oval(x+4,y,r+4,r*.46,shadow);
      rect(x-r-1,y-h,2*r+2,h,rim);
      oval(x,y, r+1,4,rim);
      rect(x-r,y-h,2*r,h,'#b18d61');
      oval(x,y, r,2.5,'#ac885c');
      rect(x-r+1,y-h,r+1,h,'#f7daa0');
      rect(x-r+3,y-h,3,h,'#fff2bf');
      rect(x+r-3,y-h,3,h,'#846346');
      for(let j=0;j<2;j++){
        const top=y-h+3+j*12;
        if(top>y-8)break;
        for(const dx of [-r*.43,r*.45])arch(x+dx,top+7,3,6,'#423738');
      }
      const base=y-h;
      rect(x-r-2,base-3,2*r+4,5,rim);
      rect(x-r-1,base-3,2*r+2,3,'#edbe78');
      if(!roof){
        for(let i=-r;i<=r-2;i+=6){
          rect(x+i-1,base-8,6,7,rim);
          rect(x+i,base-7,4,5,'#fada95');
        }
        return;
      }
      if(dome){
        oval(x,base-4,r+2,r+2,rim);
        oval(x,base-4,r+1,r+1,roof[0]);
        oval(x-2,base-5,r-1,r,roof[1]);
        oval(x-r*.48,base-r*.7,r*.32,r*.45,roof[2]);
        rect(x-r-2,base-5,2*r+4,r+4,rim);
        rect(x-r-1,base-4,2*r+2,r+1,'#c18a42');
        rect(x-r,base-4,2*r,r,'#f7dc91');
        for(let z=-r+3;z<r-1;z+=6)arch(x+z,base+r-4,3,Math.max(4,r-2),'#7d5039');
        oval(x,base-r-6,3.5,3.5,'#ffdb5e');
      }else{
        const tip=base-r*1.75-7;
        poly([[x-r-4,base-3],[x,tip],[x+r+4,base-3],[x,base]],roof[0],rim,1.6);
        poly([[x-r-2,base-4],[x,tip+2],[x+2,base-2]],roof[1]);
        poly([[x-r-2,base-4],[x,tip+2],[x-r*.4,base-5]],roof[2]);
        path([[x-r-3,base-4],[x,base-2],[x+r+3,base-4]],'#efae54',1.7);
        oval(x,tip,1.7,1.7,'#ffce56');
      }
    }
    function wall(x,y,w,h) {
      rect(x,y-h,w,h,rim);
      rect(x+1,y-h+1,w-2,h-3,'#b89568');
      rect(x+2,y-h+2,w-4,3,'#e2bd82');
      for(let i=0;i<w-5;i+=8) {
        rect(x+i,y-h-4,7,6,rim);
        rect(x+i+1,y-h-3,5,5,'#ffe0a0');
        rect(x+i+2,y-8,5,1,'#91674a');
      }
    }
    function gate(x,y,s) {
      local(x,y,s,()=>{
        arch(0,0,20,21,rim);
        arch(0,0,17,20,'#f8ce85');
        arch(0,0,12,17,'#432f25');
        for(let i=-4;i<5;i+=4)rect(i,-11,1,11,'#986034');
      });
    }
    function court(roof,grand) {
      tower(-31,-4,10,23,roof);
      tower(31,-5,10,23,roof);
      tower(0,-4,18,27,roof,true);
      rect(-28,0,56,23,rim);
      rect(-26,1,52,21,'#866044');
      for(const z of [-23,-15,-7,7,15,23]){
        rect(z-2,3,5,19,'#d8aa70');
        rect(z-2,3,3,18,'#ffebb0');
        rect(z-3,3,7,3,'#fff1be');
      }
      poly([[-32,4],[0,-11],[32,4]],roof[0],rim,2);
      path([[-31,3],[0,-12],[31,3]],'#ffcf64',2.4);
      rect(-28,4,56,2,'#efb555');
      for(let j=0;j<3;j++){
        const w=54+j*6;
        rect(-w/2,22+j*3,w,4,rim);
        rect(-w/2,22+j*3,w,2,'#ebcd8e');
      }
      if(grand)crystal(0,-33,.93);
      else flag(0,-47,roof);
    }
    function tent(x,y,s) {
      local(x,y,s,()=>{
        oval(3,0,23,6,shadow);
        poly([[-19,0],[-6,-26],[7,-26],[22,-1],[3,2]],'#f6d999',rim,2);
        poly([[-5,-25],[7,-25],[21,-1],[6,0]],'#b9773e');
        poly([[-6,-23],[-13,0],[0,0]],'#563828');
        path([[-19,-1],[-6,-26],[6,1]],blue[1],2.6);
        path([[-8,-27],[7,-27]],'#ffefae',2);
      });
    }
    function wheel(x,y,r) {
      oval(x,y,r,r,'#523520');
      oval(x,y,r-1,r-1,'#c98832');
      oval(x,y,r-3,r-3,'#66442b');
      for(let a=0;a<tau;a+=pi/4)path([[x,y],[x+(r-1)*Math.cos(a),y+(r-1)*Math.sin(a)]],'#efbb54',1.6);
      oval(x,y,2,2,rim);
    }
    /* 后两个时代增加工场烟囱和晶体装置。以固定位置的轮廓变化区分时代。 */
    function works(x,y) {
      if(chapter<2)return;
      local(x,y,.81,()=>{
        for(const [dx,h] of [[0,41],[12,30]]) {
          for(let j=0;j<4;j++)oval(dx+4+j*4,-h-j*4-4,4+j,3+j,'#fff4cd66');
          rect(dx-5,-h,10,h,rim);
          rect(dx-4,-h+1,7,h-2,'#954c2c');
          rect(dx-3,-h+1,3,h-2,'#d48955');
          for(let j=0;j<3;j++)rect(dx-6,-h+9*j,12,3,'#ebad48');
        }
        hut(6,3,.84,slate);
        wheel(15,3,9);
        if(chapter>2)crystal(-4,-19,1.05);
      });
    }
    function ship(x,y,s,roof) {
      local(x,y,s,()=>{
        oval(2,3,25,5,'#113b4d8c');
        path([[-24,2],[-14,5],[12,5],[25,-1]],'#b3f4d9',1.7);
        poly([[-22,-6],[23,-7],[14,2],[-12,2]],'#7e4729',rim,1.8);
        path([[-20,-5],[1,-3],[22,-6]],'#e6ac55',2.5);
        rect(-2,-34,2.5,30,'#512e24');
        poly([[-4,-32],[-6,-8],[-19,-9]],'#fff2b8',rim);
        poly([[2,-32],[17,-11],[1,-8]],'#fff2be',rim);
        poly([[5,-26],[12,-12],[6,-11]],roof[1]);
        poly([[-2,-35],[11,-32],[-2,-30]],roof[1]);
      });
    }
    /* 西、东渡口之间是唯一的渡船航线，其他跨河路段均有可见的桥面。 */
    const ferry = curve([xy[7],[565,568],[646,566],xy[8]],0,9);
    c.setLineDash([9,7]);
    path(ferry,'#195568',5);
    path(ferry,'#fff4b3',2.5);
    c.setLineDash([]);
    ship(598,566,1.04,blue);
    ship(834,804,.93,red);
    ship(884,825,.62,blue);
    for(const [x,y,s] of [[27,124,.78],[118,81,1.1],[93,91,1.38],[106,98,.86],[247,48,.85],[250,55,.62],[75,213,.91],[253,803,1.06],[271,806,.73]])crystal(x,y,s);
    /* 先绘制各处的生活细节，再画地标。种子只影响装饰，不能改变建筑占地。 */
    function windmill(x,y) {
      local(x,y,.8,()=>{
        tower(0,0,9,22,red);
        for(let i=0;i<4;i++)local(0,-20,1,()=>{
          rect(-1,-24,2,24,rim);
          rect(0,-24,6,16,'#85562a');
          rect(1,-23,4,14,'#fff0b6');
        },i*pi/2+.55);
        oval(0,-20,3,3,rim);
      });
    }
    windmill(985,476);
    windmill(264,494);
    hut(926,271,.62,red);
    hut(947,286,.6,brass);
    hut(1113,463,.56,slate);
    hut(186,546,.55,blue);
    function stoneBridge(){
      oval(0,15,61,16,'#113e4d80');
      wall(-58,0,116,16);
      rect(-60,-8,120,22,rim);
      rect(-59,-6,118,18,'#d6b27c');
      for(let i=-57;i<58;i+=8)rect(i,-4,7,14,'#f1d799');
      wall(-59,25,118,13);
      for(const i of [-32,0,32]){
        arch(i,26,27,15,'#705338');
        arch(i,27,23,14,'#ffdc97');
        arch(i,28,19,12,'#1c5557');
        path([[i-9,28],[i-6,26],[i+8,28]],'#89e5ca',1.6);
      }
      for(const a of [-1,1]){
        tower(a*46,-8,8,17,slate);
        tower(a*50,20,9,14,null);
        if(chapter>1)crystal(a*50,5,.58);
      }
    }
    function harbor(){
      timber(23,12,68,.16,15);
      timber(20,25,35,pi*.5,13);
      hut(-24,2,.9,brass);
      hut(-4,12,1.08,slate);
      tower(19,8,9,34,red);
      rect(11,-23,16,6,'#f7e2ac');
      rect(11,-16,16,5,red[1]);
      rect(11,-11,16,6,'#fff0b0');
      wash(19,-22,17,'#ffdf6466');
      ship(49,28,.81,red);
    }
    function ruins(){
      for(let j=0;j<3;j++)oval(0,16-j*4,44-j*6,13-j*1.4,['#363844','#54515a','#847965'][j]);
      for(const [x,h] of [[-30,19],[-20,41],[21,44],[34,22]]){
        rect(x-5,10-h,10,h,'#292d38');
        rect(x-4,10-h,5,h,'#6c6871');
        poly([[x-5,10-h],[x+5,6-h],[x+5,13-h],[x-5,15-h]],'#aa967c',rim);
        rect(x-6,9,12,3,'#292d38');
      }
      path([[-21,8],[-21,-21],[-7,-39],[8,-39],[21,-20],[21,7]],'#272737',10);
      path([[-24,-11],[-24,-23],[-9,-42],[9,-42],[21,-26]],'#8d8183',3);
      path([[-17,8],[-17,-19],[-5,-34],[5,-34],[17,-19],[17,7]],'#36c7bc',1.8);
      wash(0,-4,38,'#33fbdf87');
      crystal(0,4,1.38);
      crystal(-32,23,.7);
      crystal(31,20,.57);
    }
    const sites=[
      () => {
        peak(-16,9,1.21,true); peak(23,9,.89,true);
        crystal(-34,0,1.34); crystal(-24,9,.93); crystal(23,-11,1.25);
        arch(-1,12,32,33,'#191b23');
        for(const a of [-17,13]){
          rect(a-2,-17,9,32,rim);
          rect(a,-15,5,28,'#b77135');
          rect(a+1,-15,2,28,'#ffca6d');
        }
        rect(-23,-25,46,10,rim);rect(-22,-23,44,6,'#cf8236');rect(-22,-23,44,2,light);
        for(let i=0;i<6;i++)rect(-10-i,7+i*4,21+i*2,3,'#77502e');
        for(const d of [-1,1])path([[6*d,6],[11*d,31]],'#dcd9bf',2);
        hut(32,19,.74,slate);
        works(-37,20);
        crystal(18,23,.75);
        wheel(29,20,8);
      },
      () => {
        pine(-30,4,1.44);pine(31,0,1.34);
        for(const x of [-11,8])rect(x,-30,5,51,'#5a3928');
        path([[-9,18],[9,-6],[-10,-6],[10,18]],'#87552d',4);
        hut(-2,-8,1.1,blue);
        flag(-5,-38,blue);
        hut(-28,22,.84,slate);
        hut(24,16,.94,blue);
        if(chapter>1)crystal(16,-6,.82);
      },
      () => {
        if(chapter>2){court(red,true);tower(-41,18,8,18,red);tower(41,18,8,18,red);return}
        tower(0,0,14,32,red);tower(-28,1,10,22,red);tower(28,1,10,22,red);
        flag(0,-59,red);
        wall(-39,24,78,27);gate(0,24,1.17);
        tower(-36,24,10,24,null);tower(36,24,10,24,null);
        if(chapter===2)crystal(0,-4,.8);
      },
      () => {
        if(chapter>2){court(blue,true);return}
        for(let x=-46;x<=46;x+=6) {
          const top=-8-Math.floor((1-(x/46)**2)*16);
          poly([[x-3,top],[x-3,top-10],[x,top-14],[x+3,top-10],[x+3,top]],'#b17034',rim);
        }
        tent(-10,0,1.24);tent(22,9,1.05);tent(-28,23,.93);
        flag(-11,-30,blue);
        works(27,-5);
        oval(2,18,10,4,'#633729');wash(2,16,19,'#ffb326b8');
        poly([[-3,17],[1,5],[8,17]],'#ffb51f',rim);
        oval(2,15,2,4,light);
      },
      stoneBridge,
      () => {
        hut(-11,-5,.84,brass);hut(19,3,1.1,red);
        hut(-31,15,.88,red);hut(1,23,.98,red);
        works(32,16);
        if(chapter===1)windmill(33,21);
      },
      () => {
        tower(-26,5,9,16,blue);tower(25,4,10,23,blue);
        tower(-2,0,16,28,blue,true);
        hut(-18,21,1.03,blue);hut(19,22,1,blue);
        gate(0,23,.86);
        crystal(-2,-45,chapter>1 ? .91 : .5);
      },
      () => ferryTown(1,blue),
      () => ferryTown(-1,red),
      () => court(chapter>2?brass:red,chapter>2),
      ruins,harbor
    ];
    function ferryTown(dir,roof){
      timber(28*dir,5,64,-.12*dir,15);
      timber(47*dir,7,38,pi/2,14);
      hut(-18*dir,0,.86,brass);
      hut(6*dir,15,1.1,roof);
      flag(-18*dir,-25,roof);
      if(chapter>1)wheel(26*dir,12,10);
      ship(54*dir,26,.65,roof);
    }
    xy.forEach(([x,y],i)=>{
      state=(seed+7919*i)>>>0;
      local(x,y,1,()=>{
        if(i!==4) {
          oval(6,12,49,18,'#3028174a');
          oval(0,6,45,20,'#bd925c');
          oval(-2,4,44,19,'#dfb768');
          for(let j=0;j<32;j++)rect(between(-37,37),between(3,22),3,1.6,'#ffdf95');
        }
        sites[i]();
      });
    });
    c.restore();
  }
  window.MuTerrain = {draw};
})();
