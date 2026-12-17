/* 万界战场 · 原创像素图集。所有图形在首次使用时以原生像素烘焙，
   后续只按队色与动画相位取帧，避免团战时逐像素重复绘图。 */
(() => {
  'use strict';
  const atlas = new Map();
  // 英雄的原图由独立图集绘制，专属兵种仍沿用本文件的像素烘焙和阵营色阶。
  const fighters = new Set(['liang','adi','jaden','luna','huomian','nalin']);
  const troops = new Set(['staff','disc','brawler','scout','titan','lancer']);
  const colors = {
    k:'#121930', i:'#243350', s:'#43567b', b:'#7a94b0', m:'#b3cadd', w:'#e8f5f6', W:'#fffef1',
    l:'#613127', r:'#9f5027', o:'#e3892e', g:'#ffc649', y:'#fff395', f:'#e6975e', a:'#ffcc8a',
    v:'#432764', p:'#8141b5', P:'#ba78ef', A:'#f1b4ff', e:'#89fff3', h:'#48c2da',
    T:'#154635', B:'#29895d', F:'#71d777', E:'#e4ff89',
    D:'#6d163e', C:'#ae1955', R:'#ec265b', U:'#ff6c8c', J:'#ffbdd1',
  };
  // 同一布料的五档色阶，分别表现背光、暗褶、底色、受光面和亮边。
  function palette(team) {
    const cloth = team === 0 ? ['#102957','#124895','#167fe3','#39b9ff','#9af3ff'] :
      team === 1 ? ['#5a1935','#a32738','#e84132','#ff7751','#ffbd80'] :
        ['#35234f','#5d3787','#9957d7','#d78cfc','#ffe0ff'];
    return {...colors, d:cloth[0], c:cloth[1], t:cloth[2], u:cloth[3], j:cloth[4]};
  }

  function bake(key,width,height,ox,oy,team,draw) {
    if (atlas.has(key)) return atlas.get(key);
    const img=document.createElement('canvas');
    img.width=width; img.height=height;
    const c=img.getContext('2d');
    c.imageSmoothingEnabled=false;
    c.translate(ox,oy);
    const pal=palette(team);
    function box(x,y,w,h,color) {
      c.fillStyle=pal[color]||color;
      c.fillRect(x,y,w,h);
    }
    // 图案中的每个字母是一个色号，点代表留空。按连续同色段合并填充。
    function stamp(x,y,rows) {
      rows.forEach((row,j)=>{
        for(let i=0;i<row.length;){
          let end=i+1;
          while(row[end]===row[i]) end++;
          if(row[i]!=='.') box(x+i,y+j,end-i,1,row[i]);
          i=end;
        }
      });
    }
    // 使用整数像素的直线，避免绘制斜边时产生模糊的半透明轮廓。
    function line(x,y,X,Y,col,size=1) {
      const n=Math.max(1,Math.abs(X-x),Math.abs(Y-y));
      for(let k=0;k<=n;k++) box(x+Math.round((X-x)*k/n),y+Math.round((Y-y)*k/n),size,size,col);
    }
    function shadow(x,y,w,h) {
      for(let i=-h;i<=h;i++){
        const dx=Math.round(w*Math.sqrt(1-(i/(h+.4))**2));
        box(x-dx,y+i,2*dx+1,1,'#0f222766');
      }
    }
    draw({box,line,stamp,shadow,c});
    atlas.set(key,img);
    return img;
  }

  const heads = {
    staff:[
      '.........kkk.........',
      '.......kkgygkk.......',
      '.....kkgyyggookk.....',
      '....kgyyyggogookk....',
      '..kkgggyggogogorokk..',
      '.kkoggooggorogorrokk.',
      'koyyyggyyyyggggoorrok',
      'kkkrrrrooooorrrrlllkk',
      '...ktttuujjuttuuk....',
      '...kccctttttttcck....',
      '...krrffflffallak....',
      '...kffafaakaaakak....',
      '....krrfaakaaakfk....',
      '.....klrffaaaafk.....',
      '......kkrrfffkk......',
      '........kkkkk........',
    ],
    disc:[
      '.....kkkkkkk.....',
      '...kktujjjutkk...',
      '..ktuujjuttuttk..',
      '.kuttccctuujjuk..',
      'kuttujjuttcccttk.',
      'kcttccddkogogctk.',
      'kdccctggooyggotk.',
      'kcttgoklrffrlrkk.',
      'kdtoorlrfkffffkk.',
      '.kcofffrfkffffkk.',
      '.kcgollrffofgrk..',
      '.kcyggottttuuk...',
      '..kgkctuujttck...',
      '...kkdctttcck....',
      '....kkcdddk......',
      '......kkkk.......',
    ],
    brawler:[
      '..k....kk..k.....',
      '..kkkkkllkkokk...',
      '.kkoogoggogokk...',
      '.krooggggogoork..',
      'klroggrorgorrok..',
      '.klrlllrrllrlrk..',
      'kcccttuuujjuttkk.',
      '.kttctttttttttck.',
      '.klrlrrfflaafllk.',
      '.klfrrffakaaaakk.',
      '..krffafakaaaakk.',
      '..klrffaaaafafk..',
      '...krlrfaayyyfk..',
      '....klrrfaaffk...',
      '.....kkkrrrkk....',
      '........kkk......',
    ],
    scout:[
      '..kk.............',
      '..kwkk...........',
      '..kemwk..........',
      '...khmwk.........',
      '..kkhemwkkkk.....',
      '.kBkkhwwutjuk....',
      '.kFBkgttuuttuk...',
      '.kBBgtuttctctuk..',
      '..kTggttctttttuk.',
      '.kgogkougggggook.',
      '.kTklrrogygrroogk',
      '.kBklrroffkfaaakk',
      '.kFkrogaafkfaafkk',
      '..kkrrrfaaaaaafk.',
      '..kBrllrrfaaffk..',
      '..kTgggkllrrkk...',
      '...kBFFBggkkk....',
      '....kkTBBFk......',
      '......kkkk.......',
    ],
    titan:[
      '......kkkkkkkkk......',
      '....kksbbmmmmmskk....',
      '...ksbmwwsbmwmmbsk...',
      'kk.ksbmmmskbmbbbsk.kk',
      'kwkbsbbboogoobbsskkwk',
      'kmmksbsgogyygogsskmkk',
      '.ksmbsgogkuukgogbmkk.',
      '..kkbsogokttkogobkk..',
      '...kgockkkkkkkkkogk..',
      '..kssctkiigggggkctsk.',
      '..kbsctkkooiiookctsk.',
      '..kbsotgbbssbbggotsk.',
      '...ksggmwwmbmwmggkk..',
      '...kkobmmsksksmsokk..',
      '....ksbsbikikibskk...',
      '.....kkssikikisk.....',
      '.......kkkkkkk.......',
    ],
    lancer:[
      '....kkkkkk.......',
      '..kkttuuujkk.....',
      '.kuttcccckutk....',
      'kutckkkkkkkuk....',
      'kcckk..kkogokk...',
      'kck..kkmbgygbsk..',
      '.k..kmmwmgygmbsk.',
      '...ksmwwwgygmmmk.',
      '..kkbmmmgggggggkk',
      '.kwwwbssbgygbssok',
      '.kkmwkkkksggkkkk.',
      '..kmbskjkkggkjkk.',
      '..kmbsikkkggkkik.',
      '..ksmbbmmoyombbk.',
      '...ksmwwmoWomsk..',
      '...ktssbboogbsk..',
      '..kctukksbsskk...',
      '...kkcttkkkk.....',
      '.....kkk.........',
    ],
    guard:[
      '...kkkkkkk.....',
      '..kujjuttck....',
      '.kutckkktck....',
      '.kckkkkggkkk...',
      '..ksmwmygmbsk..',
      '.ksmWWWygwmmbk.',
      '.kbmwwwygmmmsk.',
      'ksmsbbbggbbbssk',
      'kbwwmmmwwmmmbbk',
      'ksbbkkkkkkkkbsk',
      'ksmbkikkjkkjkk.',
      '.kbmsmkiikkik..',
      '.ksbmwwwwmbsk..',
      '..ksbsisisiik..',
      '...kkkssbssk...',
      '......kkkkk....',
    ],
    archer:[
      '....kkkkkkk.....',
      '..kkduujjjukk...',
      '.kcttujutuuttk..',
      '.kctuttttttctuk.',
      'kctutttcckkkkuk.',
      'kdtctcckkgyggkk.',
      'kctccckrogrroogk',
      'kdtctkrorrlaaaak',
      'kctcdkrlrfkfaakk',
      'kdtckggfrakaaakk',
      '.kcdkrofrfkaaafk',
      '.kdcdklrafaaffk.',
      '..kddckrllffrk..',
      '.kkcttcckkklk...',
      '..kkcttttttck...',
      '....kkkkkkkk....',
    ],
    mage:[
      '........kkkkkkk....',
      '......kkjuutcck....',
      '.....kuutccdk......',
      '....kuttcttk.......',
      '....kuutcttck......',
      '...kuttctcttck.....',
      '..kduuttttccck.....',
      '..klroogggoork.....',
      '.kcttuuuyguuttkk...',
      'kctuuujjjjjjuuutkk.',
      'kdccttttttttttcccdk',
      '.kkdddkkkkkkkkddkk.',
      '...kddkikikkkikk...',
      '...kcdkikeekkeek...',
      '...kcdkikhhkkhhk...',
      '..ktcddkikkkkik....',
      '..kkctcckkkkdk.....',
      '....kkccuttck......',
      '......kkkkkk.......',
    ],
    seer:[
      '.......kyk.......',
      '......kgWgk......',
      '..k..kgagagk..k..',
      '.kgkkgkkPkkgkkgk.',
      '.korowWWWWwwoork.',
      '..kbWwwWWWWWwmk..',
      '.kmWwmWWwwWwwmbk.',
      '.kwwmWwwmawwmwmk.',
      'kbwmkwwmbfffmwsk.',
      'kbmgkwwmfakafakk.',
      'kbwlkmmmaakafakk.',
      'ksmwmbmafaPaafbk.',
      'ksbwmkmmaaaaakmk.',
      'kbwmskwmffffkbmk.',
      'kmwmbkswkrrksbbk.',
      'kbwmbkkmkpppkbmk.',
      '.ksmbkkkppvkkbbk.',
      '..kbk..kkkk..ksk.',
    ],
    rider:[
      '.......kkk.......',
      '...k..kgWgk...k..',
      '..kykkgoyogkkyk..',
      '..kgogyjgjygogk..',
      '..kroggoeoggrrk..',
      '.kkoyyyyyyyygoik.',
      'kwkroglrrroorlik.',
      'kmwkrrlorraarrlk.',
      '.kmwklrlfafafafk.',
      '.kbbkrlrfakaakk..',
      '..kgogllfakaaakk.',
      '.ktkggkrraaaafk..',
      'kctkrrklllrrrlk..',
      'kttckkkklrrllk...',
      'kctttggkkkkkk....',
      '.kccgoygcttck....',
      '..kkkkrkkkkk.....',
    ],
  };
  const armor=[
    '..kkkkkkkkk..',
    '.kctuujjutck.',
    'kswbgctttgmbk',
    'kbmggmbbmgmbk',
    '.ksbwwmmmbsk.',
    '..kbmmmmbsk..',
    '..kssbbsbsk..',
    '..kllgygllk..',
    '.kstcgootcsk.',
    '.kbccttctcbk.',
    '..kkkkkkkkk..',
  ];
  const robe=[
    '..kkkkkkkkk..',
    '.kctuujjutck.',
    'kctgcttccgtck',
    '.kctgtttgctk.',
    '..kctgygtck..',
    '..kcttgtcck..',
    '..kllgygllk..',
    '.kcttgoottck.',
    '.kcutgtgtcck.',
    'kcutgtttgttck',
    'kggggoooggggk',
    '.kkkkkkkkkkk.',
  ];
  const shield=[
    '...kkk...',
    '.kkgygkk.',
    'kggutuggk',
    'kgtjutcok',
    'kgtuyutok',
    'kgtgygtok',
    'kgtcgtcok',
    'kgttttcok',
    '.kgctcok.',
    '..kgcok..',
    '...kok...',
    '....k....',
  ];
  const bow=[
    '.kk.....',
    '.kgk....',
    '.ksok...',
    '..ksok..',
    '..k.rok.',
    '..k..ogk',
    '..s..kgk',
    '..s..krk',
    '..s..krk',
    '..s..kgk',
    '..k..ogk',
    '..k.rok.',
    '..ksok..',
    '.ksok...',
    '.kgk....',
    '.kk.....',
  ];
  const star=[
    '....y....',
    '....W....',
    '..ggWgg..',
    '..gAygp..',
    'yWWyWgWWy',
    '..Pgygp..',
    '..ggWgg..',
    '...ror...',
    '....l....',
  ];

  // 环刃中间保留透明区域，拳套和岩甲使用不同轮廓，缩小到战场大小时仍可区分。
  const chakram=[
    '....kkkkk....','..kkwWwmkkk..','.kwWygoyymbk.','.kwgokkkogmk.',
    'kwyok...kogmk','kWgk.....kgwk','kyok.....kogk','kwgk.....kgmk',
    'kmook...koymk','.kbgokkkogwk.','.kbmygogywbk.','..kkmbwmkkk..','....kkkkk....'
  ];
  const glove=[
    '..kkkkkk.','.kjuuuujk','kuuttuujk','kuttctutk','ktctcctck',
    'kctkuutdk','.kygggokk','.kgoygok.','..kkkkk..'
  ];
  const stoneFist=[
    '..kkkkkkk..','.kmwwmbbsk.','kmbbsmbbssk','kwmssmsbisk',
    'kbmsbbsbisk','kctuujjuttk','.kctttttck.','.kgggygook.','..kkkkkkk..'
  ];

  /* 手腕、兵器和头部都以肩线为原点。攻击相位 0/1/2/3 对应待机、蓄势、
     发力和收招；长兵器只移动局部关节，脚底与游戏选择圈始终对齐。 */
  function troopGear(p,kind,lean,y,swing,icon){
    const {box,line,stamp,c}=p, active=swing===2;
    c.save();c.translate(lean,y);
    function arm(x,v){
      line(3,4,x-2,v-2,'k',5);line(4,5,x-1,v-1,'c',3);
      line(4,5,x-1,v-1,'u');
    }
    function grip(x,v){
      stamp(x-2,v-2,['.kkk.','kafak','kffrk','krrlk','.kkk.']);
    }
    function head(){
      const rows=heads[kind];
      stamp(-Math.floor(rows[0].length/2),4-rows.length,rows);
    }
    if(kind==='staff'){
      // 斗笠下的念珠与分节青竹。六个竹节沿棍身插值，横扫时保持同样的间距。
      head();
      for(const [x,v] of [[-6,1],[-5,3],[-4,5],[-2,6],[0,6],[2,5],[4,3]]){
        box(x,v,2,2,'l');box(x,v,1,1,'g');
      }
      const [x,v,X,V]=[[-6,10,16,-9],[0,10,11,-15],[-5,7,23,0],[-8,7,17,4]][swing];
      line(x-1,v-1,X-1,V-1,'k',4);line(x,v,X,V,'B',2);line(x,v,X,V,'F');
      for(let i=0;i<=5;i++){
        const a=x+Math.round((X-x)*i/5),b=v+Math.round((V-v)*i/5);
        box(a,b,2,2,i%5?'T':'o');box(a,b,2,1,i%5?'E':'y');
      }
      if(active){line(20,-8,24,-3,'E');line(23,-9,25,-6,'W')}
      grip(x+Math.round((X-x)*.28),v+Math.round((V-v)*.28));
      grip(x+Math.round((X-x)*.56),v+Math.round((V-v)*.56));
    }else if(kind==='disc'){
      const x=icon?8:[11,-10,22,11][swing],v=[3,-1,0,6][swing];
      line(-5,-1,-13,swing===1?0:5,'d',3);line(-5,-1,-13,swing===1?0:5,'u');
      arm(swing===1?-10:active?12:6,4);head();
      if(active){line(10,0,18,-2,'y');line(13,2,17,1,'W');grip(12,3)}
      if(swing!==3)stamp(x-6,v-6,chakram);
      if(!swing||swing===1)grip(x+(swing===1?3:-4),v+4);
      if(swing===3)grip(7,5);
    }else if(kind==='brawler'){
      // 额带飘向身后，双拳分别负责护脸与出拳。
      line(-6,-5,-14,swing===2?-6:-3,'k',3);line(-6,-5,-14,swing===2?-6:-3,'u');
      const x=[8,5,17,11][swing],v=[2,1,0,3][swing];
      arm(x,v);head();
      stamp(-11,swing===1?-3:-1,glove);stamp(x-4,v-4,glove);
      if(active){line(10,-4,15,-5,'y');line(10,4,15,4,'W');box(22,-1,2,2,'y')}
    }else if(kind==='scout'){
      // 箭袋位于披风外，拉弓相位把弓弦中点向后移，松弦时箭头前移。
      for(let i=0;i<2;i++){
        line(-11+i*3,-4,-5,6,'l',2);box(-12+i*3,-6,2,4,'E');
      }
      stamp(-9,1,['.kkkkk.','kFFBBTk','kBFFBTk','kTBBBTk','.kTBBTk','..kTTTk','...kkk.']);
      const x=icon?7:[8,10,10,8][swing],v=swing?2:5,pull=swing===1?8:1;
      arm(x+4,v);head();
      line(x,v-7,x-pull,v,'k');line(x-pull,v,x,v+7,'k');
      for(const sign of [-1,1]){
        line(x,v+sign*7,x+4,v+sign*3,'k',3);line(x+4,v+sign*3,x+5,v,'k',3);
        line(x+1,v+sign*7+1,x+5,v+sign*3+1,'E');
        line(x+5,v+sign*3+1,x+6,v+1,'F');
      }
      if(swing===1||active){
        const n=active?10:0;
        line(x-8+n,v,x+9+n,v,'k',2);line(x-8+n,v,x+9+n,v,'g');
        stamp(x+8+n,v-2,['w...','mw..','bwwk','mw..','w...']);
        grip(x-pull,v);
      }
      grip(x+4,v+1);
    }else if(kind==='titan'){
      // 玄岩重甲和双拳向两侧扩展。锤地时前臂压低、石屑朝外飞溅。
      for(const x of [-13,5])stamp(x,-1,[
        '..kkkkkk.','.kmwwwmbk','kuujjuutk','kuttctttk','ktggoggck','.kddccck.','..kkkkk..'
      ]);
      const x=[10,11,15,12][swing],v=[8,-2,12,10][swing];
      arm(x,v);head();
      stamp(-15,4,stoneFist);stamp(x-5,v-4,stoneFist);
      if(active){
        for(const [a,b] of [[10,16],[21,15],[24,12],[20,7]]){
          box(a,b,3,2,'s');box(a,b,2,1,'y');
        }
      }
    }else if(kind==='lancer'){
      // 丝穗随枪尖移动，枪身从腰侧斜持过渡到平刺，轮廓与盾卫明显分离。
      const [x,v,X,V]=[[-9,9,13,-3],[-19,7,8,1],[-2,4,23,1],[-6,7,17,1]][swing];
      arm(active?10:6,4);head();
      line(x-1,v-1,X,V-1,'k',3);line(x,v,X,V,'o');
      line(X-1,V+1,X-5,V+6,'d',3);line(X,V+1,X-4,V+6,'u');
      if(!swing)stamp(X-1,V-5,[
        '......kkk','....kkWmk','..kkwWmk.','.kmwWmbk.','kwmmbsk..','kbsskk...','.kkk.....'
      ]);
      else stamp(X-1,V-2,['..kkk....','.kwwwkk..','kwWWwwmkk','.kbbskk..','..kkk....']);
      box(X-2,V-1,3,3,'g');box(X-2,V-1,2,1,'y');
      // 双手始终落在枪杆上，只沿枪杆前后滑动。
      for(const wrist of active?[1,11]:[-4,6]){
        grip(wrist,v+Math.round((V-v)*(wrist-x)/(X-x)));
      }
    }
    c.restore();
  }

  function body(p,kind,step,swing,icon) {
    const {box,line,stamp}=p;
    const mage=kind==='mage', seer=kind==='seer', archer=kind==='archer';
    const rider=kind==='rider', robeUser=mage||seer;
    const tall=kind==='titan'?3:rider||seer?2:0;
    const lean=swing===1?-1:swing===2?2:0;
    const bob=step===1||step===3||step===5||swing===2?1:0;
    const y=-12-tall+bob;
    // 后侧披风与靴子分层，身体上移时脚底保持在地面锚点。
    const wind=step===0?0:(step===5?1:2);
    for(let j=0;j<10+tall;j++){
      const x=-4-Math.floor(j*(.32+wind*.14))+lean;
      box(x-1,y+j,8,1,'k');box(x,y+j,7,1, j===9+tall?'k':j===8+tall?'g':'d');
      if(j<8+tall)box(x,y+j,2,1,j<4?'u':'t');
    }
    for(const side of [-1,1]){
      const stride=step<4?[0,1,0,-1][step]*side:0;
      const bx=side*3-2+stride,by=stride<0?-1:0;
      box(bx,by-5-tall,5,6+tall,'k');box(bx+1,by-5-tall,3,4+tall,'s');
      box(bx+1,by-2,4,2,'l');box(bx+1,by-2,2,1,'o');box(bx+4,by,2,1,'k');
    }
    if(archer){
      for(const off of [0,3]){
        line(-6-off,y-6,-3,y+2,'k',2);
        line(-6-off,y-5,-3,y+2,'o');
        box(-7-off,y-7,2,3,'w');
      }
    }
    const torso=robeUser||kind==='staff'||kind==='disc'?robe:armor;
    stamp(lean-6,y,seer?torso.map((s,i)=>i<8?s.replaceAll('c','v').replaceAll('t','p').replaceAll('u','P'):s):torso);
    if(troops.has(kind)){troopGear(p,kind,lean,y,swing,icon);return}
    if(robeUser){
      box(lean-7,y+3,3,5,'k');box(lean-6,y+4,2,3,'t');box(lean-6,y+7,2,1,'g');
    }
    // 手势分为蓄势、前伸、收回。挥动时手持物也随腕部换位。
    const hand=lean+6+(swing===2?3:0),hy=y+6-(swing===1?2:0);
    if(swing===2){
      box(lean+4,hy-1,5,4,'k');box(lean+4,hy,5,2,'u');box(lean+4,hy+1,5,1,'c');
    }
    if(archer) {
      stamp(hand-1,hy-8,bow);
      if(swing===1||swing===2) {
        line(hand-7,hy,hand+6,hy,'k',2);line(hand-6,hy,hand+6,hy,'g');
        box(hand+6,hy-1,2,3,'w');
      }
    } else if(robeUser) {
      line(hand+1,hy-10,hand,hy+6,'k',3);line(hand+2,hy-10,hand+1,hy+6,'o');
      if(seer)stamp(hand-2,hy-15,star);
      else stamp(hand-1,hy-13,['...k...','..kek..','.khWhk.','kgueugk','kgtctgk','.kgggk.','..klk..']);
      if(swing===2){box(hand+6,hy-14,2,2,'e');box(hand-3,hy-11,1,1,'W')}
    } else {
      const [dx,dy]=[[2,-11],[-2,-13],[12,-2],[9,-7]][swing];
      line(hand-1,hy-1,hand+dx-1,hy+dy-1,'k',4);
      line(hand,hy,hand+dx,hy+dy,'m',2);line(hand,hy,hand+dx,hy+dy,'W');
      if(swing===2){box(hand+2,hy-4,2,8,'l');box(hand+2,hy-3,1,7,'g')}
      else{box(hand-3,hy-3,8,2,'l');box(hand-2,hy-3,6,1,'g')}
    }
    box(hand-2,hy-1,5,5,'k');box(hand-1,hy,3,3,'r');box(hand-1,hy,3,1,'g');
    const face=heads[kind];
    const hx=lean-Math.floor(face[0].length/2);
    stamp(hx,y-face.length+4,face);
    if(!archer&&!robeUser)stamp(lean-10,y+1,shield);
    if(icon){
      // 方形头像补齐胸像两侧的披肩，保持与战场造型一致的领口和队色。
      for (let i=0;i<6;i++) {
        box(-9-i,y+6+i,4+i,1,i===0?'g':'c');
        box(-9-i,y+6+i,2,1,i<4?'u':'t');
      }
    }
  }

  function unit(ctx,kind,team,x,y,time,walk,attack,face) {
    if(fighters.has(kind))return window.RealmFighters.unit(...arguments);
    if(!heads[kind]) kind='guard';
    const step=walk?Math.floor(time*10)%4:4+Math.floor(time*1.8)%2;
    const swing=attack>0?(attack<.28?1:attack<.68?2:3):0;
    // 留出平刺和射箭的空间，所有帧使用同一脚底锚点，翻身时不偏移。
    const width=troops.has(kind)?68:52;
    const img=bake('u'+kind+team+step+swing,width,38,25,34,team,p=>{
      p.shadow(0,0,kind==='titan'?14:10,2);body(p,kind,step,swing,false);
    });
    x=Math.round(x);y=Math.round(y);
    ctx.save();ctx.imageSmoothingEnabled=false;
    if(face<0){ctx.translate(x,y);ctx.scale(-1,1);ctx.drawImage(img,-25,-34)}
    else ctx.drawImage(img,x-25,y-34);
    ctx.restore();
  }

  function portrait(ctx,kind,team,x,y,size) {
    if(fighters.has(kind))return window.RealmFighters.portrait(...arguments);
    if(!heads[kind])kind='guard';
    // 头像沿用战场的正面帧，按帽顶高度调整裁切，头顶统一保留一行空白。
    const top=troops.has(kind)?heads[kind].length+9+(kind==='titan'?3:0):
      kind==='mage'?29:kind==='seer'||kind==='rider'?30:26;
    const img=bake('p'+kind+team,26,26,13,top,team,p=>{
      p.box(-13,-32,26,34,'k');
      for(let i=0;i<8;i++)p.box(-13+i,-26+i,26-i*2,26,'d');
      for(const [x,y] of [[-11,-19],[10,-24],[-9,-24],[9,-15]])p.box(x,y,1,1,'u');
      body(p,kind,4,0,true);
    });
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,Math.round(x),Math.round(y),Math.round(size),Math.round(size));ctx.restore();
  }

  // 旗面随风摆动，逐列错开一格，旗杆固定在原位置。
  function flag(p,x,y,phase,width,height) {
    p.box(x-1,y-2,3,height+9,'k');p.box(x,y-1,1,height+8,'o');
    p.box(x-1,y-3,3,3,'g');p.box(x-1,y-3,2,1,'y');
    for(let i=0;i<width;i++){
      // 四帧各错开四分之一周期，逐列偏移相位，让波峰沿旗杆向外行进。
      const wave=Math.round(Math.sin(i*.45-phase*Math.PI/2));
      const v=y+wave;
      p.box(x+1+i,v,1,height,'k');
      p.box(x+1+i,v+1,1,height-2,wave>0?'c':'t');
      p.box(x+1+i,v+1,1,1,'u');
      if(i===3||i===4)p.box(x+1+i,v+2,1,Math.max(1,height-4),'y');
      if(i>=width-3)p.box(x+1+i,v+height-1,1,1,'g');
    }
  }
  // 脚点是前帘的下沿。小帐镜像放在营地后方，两顶帐篷的开口都朝向篝火。
  function tent(p,x,y,r,h,depth,direction) {
    const {box,line,c,stamp,shadow}=p;
    c.save();
    c.translate(x,y);c.scale(direction,1);
    shadow(-Math.round(depth/2),-2,r+Math.round(depth/2)+2,5);
    const peg=(a,b)=>{
      box(a-1,b-4,3,5,'k');box(a,b-4,1,4,'r');box(a-1,b-5,3,2,'o');box(a-1,b-5,2,1,'a');
    };
    // 斜拉绳和木楔的锚点在帐面以外，向后的一组比前面高两格。
    for(const side of [-1,1]){
      const end=side<0?-r-depth-2:r+4;
      line(side*2,-h+1,end,-3,'l');
      line(side*2,-h,end,-4,'a');
      peg(end,side<0?-2:0);
    }
    const offset=Math.round(depth*.4);
    // 背光的左侧帐布。脊线和下摆都沿同一个透视方向收缩。
    for(let i=0;i<=depth;i++){
      const dy=Math.round(i*offset/depth);
      const dx=-i;
      const col=i===depth?'k':i===depth-1?'j':i===0?'d':i%6===0?'c':i%6===1?'t':'c';
      line(dx,-h-dy,dx-r,-dy-2,col,2);
      box(dx-r,-dy-2,2,1,'g');box(dx-r,-dy-1,2,1,'k');
      box(dx,-h-dy-1,2,3,'k');box(dx,-h-dy,2,2,'u');
    }
    line(-depth+1,-h-offset+1,-1,-h+1,'j');
    line(-depth+1,-h-offset+2,-1,-h+2,'u');
    // 正面的六道褶从帐尖辐射到下摆，分层勾出黄铜包边、帘子和内部阴影。
    for(let j=0;j<=h;j++){
      const f=j/h,half=1+Math.round((r-1)*(.64*f+.36*f*f));
      const v=j-h;
      box(-half-1,v,half*2+3,2,'k');
      box(-half,v,half*2+1,1,'t');
      const fold=Math.ceil(half*.29);
      box(-half,v,fold,1,'u');box(-half,v,1,1,'j');
      box(-half+fold,v,Math.max(1,fold-1),1,'c');
      box(half-fold,v,fold+1,1,'c');box(half,v,1,1,'d');
      if(j>h-4)box(-half,v,2*half+1,1,j===h?'l':j===h-1?'o':'g');
      if(j<h*.34)continue;
      const gap=Math.round(r*.51*((f-.34)/.66)**.74);
      box(-gap,v,gap*2+1,1,'k');
      if(gap>2)box(2-gap,v,gap-1,1,'#432338');
      if(gap>4)box(3-gap,v,2,1,'#8e3e2a');
      for(const sign of [-1,1]){
        const edge=sign*(gap+1);
        box(edge,v,1,1,sign===1?'o':'y');
        box(edge+sign,v,1,1,'g');
        if(gap>3&&j<h-3)box(edge+2*sign,v,1,1,sign===1?'u':'j');
      }
    }
    // 木撑相交于帐尖，门楣悬挂菱形扣。入口铺有细窄的编织垫。
    line(-3,-h-3,1,-h+2,'l',2);line(3,-h-3,-2,-h+2,'l',2);
    line(-3,-h-3,1,-h+1,'a');line(3,-h-3,-1,-h+1,'o');
    stamp(-2,-h+2,['..g..','.gyg.','gyWyg','.gyg.','..g..']);
    const w=Math.floor(r*.48);
    for(let i=0;i<4;i++)box(-w+i-1,i,2*w,1,['l','r','o','l'][i]);
    box(-w+1,1,2*w-2,1,'g');
    for(const s of [-1,1]){
      const u=Math.round(s*r*.7);
      stamp(u-2,-7,['ooogo','.yyg.','..g..','..o..']);
    }
    c.restore();
  }
  const pack=[
    '...kkkkk...',
    '..krggork..',
    '.kkkklkkk..',
    'kbaaaafrrk.',
    'kmwaforrkk.',
    '.klogggork.',
    'kkrolorrlkk',
    'kflaggglork',
    'krlryyglrlk',
    'krlrooolrlk',
    '.klllllllkk',
    '..kkkkkkk..',
  ];
  function stump(p,x,y) {
    p.shadow(x,y,6,2);
    p.stamp(x-4,y-7,['..lllll..','.loaaaal.','loygoroal','lraagaaol','llorroorl','lrollorlr','llorllrll','.lllllll.']);
  }
  // 八相位火苗共享四个外焰剪影，亮芯和飘起的余烬独立错相。
  function fire(p,x,y,phase){
    const {box,line,c,shadow,stamp}=p;
    c.save();c.translate(x,y);
    shadow(1,1,13,4);
    for(const [w,h,col] of [[18,7,'#ff91262c'],[13,6,'#ff932e55'],[9,5,'#ff94255e']]){
      for(let i=-h;i<=h;i++){
        const radius=Math.round(w*Math.sqrt(1-(i/(h+.2))**2));
        box(-radius,i,radius*2+1,1,col);
      }
    }
    for(const [a,b] of [[-10,-1],[-7,-4],[-3,-5],[2,-5],[6,-3],[8,0],[5,2],[1,3],[-4,3],[-8,2]]){
      stamp(a,b,['.bmm.','bwwbs','sbbss','.iik.']);
    }
    for(const s of [-1,1]){
      line(-6*s,-2,6*s,1,'k',4);
      line(-6*s,-2,6*s,1,'r',3);line(-6*s,-2,6*s,1,'o');
      box(6*s,1,2,2,'a');
    }
    const heights=[
      [4,6,9,6,7,12,16,10,8,4,5,7],
      [3,6,5,7,10,15,12,9,5,7,9,4],
      [5,8,5,7,12,10,9,13,7,8,6,4],
      [4,7,10,6,8,9,13,15,8,7,4,3],
    ][phase%4];
    heights.forEach((h,i)=>{
      const v=i-5,core=6-Math.abs(v)+(phase+i)%2;
      box(v,-h,1,h+1,'#ed4730');
      if(h>3)box(v,-h+2,1,h-1,'#ff8d18');
      if(core>0)box(v,-core,1,core+1,'#ffe644');
      if(core>3)box(v,3-core,1,core-2,'#fff6b1');
    });
    for(let i=0;i<3;i++){
      const a=(phase+i*3)%8;
      box([-5,3,6][i]+(a>>1),-10-a*2,1,2,a<5?'y':'o');
    }
    c.restore();
  }
  function camp(ctx,team,x,y,time) {
    const phase=Math.floor(time*8)%8;
    const img=bake('camp'+team+phase,102,74,51,58,team,p=>{
      p.shadow(-13,-4,35,10);p.shadow(9,-17,24,7);
      flag(p,-27,-52,phase>>1,16,8);
      p.box(-28,-45,3,9,'k');p.box(-27,-45,1,9,'o');
      tent(p,10,-17,12,20,7,-1);
      tent(p,-16,-4,18,31,11,1);
      // 两只行囊、木桩和火堆围出休息区，右侧留给正在行军或休整的单位。
      p.shadow(-34,1,9,3);p.stamp(-43,-11,pack);p.stamp(-36,-9,pack);
      p.shadow(25,-10,6,2);p.stamp(20,-21,pack);
      stump(p,-9,9);stump(p,25,6);
      fire(p,8,6,phase);
    });
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,Math.round(x)-51,Math.round(y)-58);
    ctx.restore();
  }
  function site(ctx,team,x,y,time){
    const phase=Math.floor(time*6)%8;
    // 箱子是中立消耗品，颜色不随领地变化。背包靠在右前侧，亮星轮流照亮箱角和锁扣。
    const img=bake('loot'+phase,36,34,18,26,-1,p=>{
      const {stamp,box}=p;
      p.shadow(0,1,16,4);
      stamp(-14,-16,[
        '...kkkkkkkkkkkkkkkkk...',
        '..kyggggggggggggggggk..',
        '.kyygyyffaggffffgyyggk.',
        'kygygroaaaggooooggygork',
        'kggygrooroggooroggygrrk',
        'kggogrrrrrgggrrrggogrlk',
        'kygggyyyyyyyyyyygggggok',
        'krooorrlkkggkklloooorlk',
        'kygggggkyyyyyykggggggok',
        'kglglllkgykkggklllggrlk',
        'kgrgrrokgykkogkrrrggork',
        'kgrgoorlkgoogklrorggork',
        'kglgrrlllkkkklllrroorlk',
        'kgggoolllrrrrrllloggrlk',
        'kygygggggggggggggggggok',
        'kroooooooooooooooooorlk',
        '.kkkkkkkkkkkkkkkkkkkkk.',
      ]);
      stamp(5,-9,pack);
      for(const [a,b,t] of [[-9,-16,phase],[6,-18,(phase+4)%8],[-2,-8,(phase+2)%8]]){
        if(t>4)continue;
        const r=3-Math.abs(2-t);
        box(a-r,b,2*r+1,1,'y');box(a,b-r-1,1,2*r+3,'y');box(a,b,1,1,'W');
      }
    });
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,Math.round(x)-18,Math.round(y)-26);
    ctx.restore();
  }
  // 三种成长石用不同的轮廓及明暗面区分，缩小时仍可按颜色判断补给种类。
  const stones={
    power:['#6b1e37','#c92d48','#ff5548','#ffa078',[
      '....kkk....','...k4W3k...','..k4WW32k..','.k3443321k.','k234433221k',
      'k123332211k','.k1233221k.','..k12211k..','...k121k...','....k1k....','.....k.....']],
    vitality:['#105041','#0c946a','#22dd87','#9fff98',[
      '...........','.kkk...kkk.','k443kkk443k','k4W43k3432k','k343333332k',
      'k233333322k','.k2333321k.','..k23321k..','...k221k...','....k1k....','.....k.....']],
    haste:['#133979','#1067cf','#29bdff','#9bfbff',[
      '.......kkkk','....kkk44Wk','..kk44WW4k.','.k34WW432k.','k3443332kk.',
      'k4332kkk32k','k33233432k.','k323332kk..','k2322kk....','k12kk......','kkk........']]
  };
  function gem(ctx,drop,x,y){
    if(!stones[drop])return;
    const img=bake('gem'+drop,11,11,0,0,-1,({box})=>{
      const [dark,mid,base,light,rows]=stones[drop],tones={1:dark,2:mid,3:base,4:light};
      rows.forEach((row,j)=>{
        for(let i=0;i<row.length;i++)if(row[i]!=='.')box(i,j,1,1,tones[row[i]]||row[i]);
      });
    });
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,Math.round(x)-5,Math.round(y)-5);
    ctx.restore();
  }
  /* 招募券以争夺圈的圆心为脚点。预告时显示小锁，解封后露出皇冠，卷轴和封蜡仍是同一轮廓。
     悬浮只移动卷轴，不移动地面阴影或点击位置。 */
  function ticket(ctx,x,y,time,locked=false){
    const phase=Math.floor(time*6)%8;
    const img=bake('ticket'+locked+phase,54,44,27,39,1,({box,stamp,shadow,c})=>{
      shadow(0,0,18,3);
      c.translate(0,[0,-1,-2,-2,-1,0,1,1][phase]);
      // 金箔包边、内框与两端卷起的纸轴。
      box(-20,-31,40,24,'k');box(-19,-30,38,22,'o');box(-19,-30,38,2,'y');
      box(-18,-28,36,19,'r');box(-17,-27,34,17,'y');
      box(-16,-26,32,15,'g');box(-15,-25,30,13,'#fff4bb');box(-15,-16,30,4,'#ffe48b');
      for(const left of [-22,15]){
        box(left+1,-33,5,28,'k');box(left,-31,7,24,'k');
        box(left+1,-30,5,22,'r');box(left+1,-28,4,17,'o');
        box(left+2,-28,2,17,'g');box(left+2,-26,1,12,'y');
        for(const top of [-32,-10])stamp(left,top,['..yyy..','.yWWyg.','.ygggo.','..rro..']);
      }
      box(-13,-24,13,11,'r');box(-12,-23,11,9,'#412442');
      if(locked)stamp(-10,-23,['..www..','.wm.bw.','.wb.bw.','yyyyyyg','ygggggo','ygglkgo','ygglggo','ggglggo','oooooor']);
      else stamp(-11,-23,['....W....','W..yWy..W','yg.gyg.gy','ygoygyogy','.ggggggg.','.oygygyo.','..rrrrr..','.yyyyyyg.','.ooooooo.']);
      box(2,-24,11,2,'r');box(2,-20,8,1,'o');box(2,-17,10,1,'o');
      // 玫红缎带与蜡印，金星落在印章正中。
      stamp(1,-10,['.kCUURkkRURCk.','.kCURCkkRRRCk.','.kURCCkkCRRRk.','kURRRk..kCURCk','kURCRk..kCRRCk','kRkRRk..kCRkRk','kk.kCk..kCk.kk','...kk....kk...']);
      stamp(1,-19,['....kkkkkk....','..kkUUUURRkk..','.kUUJJUURRRCk.','.kUUURggRRRCk.','kURRUUyyRRRCCk','kURRyyyyyyyRCk','kURRyyWWyyRRCk','kRRRRyyyyRRCCk','kCRRyyRRyyRCCk','.kCRRRRRRRCCk.','.kCCCRRRCCCDk.','..kkCCCCDDkk..','....kkkkkk....']);
      for(const [a,b,t] of [[-17,-31,phase],[16,-28,(phase+4)%8],[-11,-8,(phase+2)%8]]){
        if(t>4)continue;
        const r=3-Math.abs(t-2);
        box(a-r,b,r*2+1,1,'y');box(a,b-r-1,1,r*2+3,'y');box(a,b,1,1,'W');
      }
    });
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(img,Math.round(x)-27,Math.round(y)-39);
    ctx.restore();
  }
  window.RealmArt={unit,camp,site,portrait,gem,ticket};
})();
