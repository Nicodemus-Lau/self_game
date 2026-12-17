/* 旧擂台六位来客的顺序、流派和招式名与 config.py 对应。
   战场按自动攻击节奏触发招式，不需要额外选中或释放指令。 */
(() => {
'use strict';
const ids=['liang','adi','jaden','luna','huomian','nalin'];
const types={
  liang:{
    name:'梁小岚',hero:true,troop:'staff',style:'中国功夫',skill:'三段寸劲',
    brief:'功夫 · 连击',detail:'连续命中同一名敌人三次，第三击追加 34 点伤害。',
    hp:235,dmg:20,reach:29,speed:67,period:.81
  },
  adi:{
    name:'阿迪',hero:true,troop:'disc',style:'印度·Kalari',skill:'震地',
    brief:'震地 · 减速',detail:'每 4 秒震击周围敌人，造成 16 点伤害并减速 30%，持续 1.6 秒。',
    hp:255,dmg:29,reach:28,speed:57,period:1.06
  },
  jaden:{
    name:'杰登',hero:true,troop:'brawler',style:'美国·拳击',skill:'组合拳',
    brief:'拳击 · 爆发',detail:'连续追打同一名敌人，每第四拳造成双倍伤害。',
    hp:205,dmg:17,reach:25,speed:66,period:.56
  },
  luna:{
    name:'露娜',hero:true,troop:'scout',style:'巴西·卡波耶拉',skill:'旋风踢',
    brief:'回旋 · 群攻',detail:'每三击回旋扫踢一次，周围敌人额外受到 25 点伤害。',
    hp:215,dmg:21,reach:36,speed:72,period:.88
  },
  huomian:{
    name:'火面',hero:true,troop:'titan',style:'墨西哥·摔角',skill:'角力冲撞',
    brief:'摔角 · 护盾',detail:'每 5 秒冲撞前方最多三人，获得 20 至 40 点护盾，持续 3 秒。',
    hp:320,dmg:30,reach:26,speed:51,period:1.15
  },
  nalin:{
    name:'娜琳',hero:true,troop:'lancer',style:'泰国·泰拳',skill:'铁膝',
    brief:'穿刺 · 破甲',detail:'每 3.5 秒攻击直线上最多三人，使其受到的伤害提高 18%，持续 2.5 秒。',
    hp:230,dmg:27,reach:35,speed:61,period:.95
  },
  staff:{
    name:'青竹棍卫',unlock:'liang',short:'棍卫',brief:'长棍 · 横扫',detail:'横扫身边另一名敌人，造成 7 点伤害。',
    hp:145,dmg:17,reach:38,speed:57,period:1.02,cost:55,train:4
  },
  disc:{
    name:'掷轮手',unlock:'adi',short:'掷轮',brief:'环刃 · 弹射',detail:'环刃弹向目标旁另一名敌人，造成 8 点远程伤害。',
    hp:97,dmg:16,reach:107,speed:56,period:1.2,cost:65,train:4
  },
  brawler:{
    name:'铁拳卫',unlock:'jaden',short:'拳卫',brief:'拳套 · 重击',detail:'连续命中同一名敌人三次，第三拳追加 12 点伤害。',
    hp:150,dmg:13,reach:24,speed:59,period:.75,cost:55,train:4
  },
  scout:{
    name:'风翎斥候',unlock:'luna',short:'斥候',brief:'短弓 · 侦察',detail:'拥有开阔视野，停射 4 秒后首箭追加 8 点伤害。',
    hp:80,dmg:13,reach:100,speed:76,period:1,vision:260,cost:55,train:3
  },
  titan:{
    name:'磐石力士',unlock:'huomian',short:'力士',brief:'重甲 · 护盾',detail:'攻击时获得 14 点护盾，持续 3 秒，每 5 秒触发一次。',
    hp:228,dmg:21,reach:26,speed:40,period:1.31,cost:75,train:5
  },
  lancer:{
    name:'破阵枪兵',unlock:'nalin',short:'枪兵',brief:'长枪 · 贯穿',detail:'长枪可额外刺中直线上的另一名敌人，造成 11 点伤害。',
    hp:139,dmg:19,reach:40,speed:53,period:1.09,cost:60,train:4
  }
};

/* 题目后先放符合来客性格的回答，展示顺序由战局种子决定。 */
const quests={
  liang:[
    ['对面的拳劲比你重得多，第一招怎么接？','侧身让开拳锋，借力近身','站稳脚跟，和他硬拼一拳'],
    ['过竹林时，有人催你一棍劈断拦路的青竹。你会怎么做？','压弯竹梢，让队伍先过','劈断它，试试新练的力道']
  ],
  adi:[
    ['桥上有四支队伍，脚步声杂得很。你怎么找出重甲部队？','伏低身子，听桥板的震动','看谁的旗子举得最高'],
    ['我只能踏出一记震地，什么时候出手？','等追兵聚进狭窄的谷口','等他们散开到两边山坡']
  ],
  jaden:[
    ['对手挡住了我的第一拳。你会怎样指挥下一拳？','让刺拳探路，等他露出空当','退到擂台边，重新蓄一记重拳'],
    ['再有一拳就能打完这套组合，身旁又来了个对手。怎么办？','盯住原来的对手，把重拳打完','转身用第一拳试探新人']
  ],
  luna:[
    ['林间鼓声忽然换了拍子，你的步子怎么走？','跟着鼓点侧摆，顺势转身','钉住双脚，保持原来的架势'],
    ['山道上敌人从三面靠拢，给我留哪儿？','留出一圈空地让我旋踢','让我背靠山壁，身边站满队友']
  ],
  huomian:[
    ['三名壮汉堵住了路，身后是搬运补给的伙伴。你让我站哪儿？','站在队首，迎着三人撞开缺口','留到队尾，等伙伴们先走'],
    ['一场摔角结束，观众却只记得我的面具。你觉得它代表什么？','上场时答应过要守护的人','赢下来能换的那袋赏金']
  ],
  nalin:[
    ['盾墙只裂开一道窄缝，你会把下一击打向哪里？','对准缝里排成一线的敌兵','追击侧翼落单的轻骑'],
    ['我用铁膝打散了对手的架势，接下来呢？','让同伴立刻集中攻势','收队等他重新站稳再较量']
  ]
};

/* 只检验两点之间的直线，避免隔着山墙扫击或把环刃弹到河对岸。
   travelTime 遇到阻挡返回无穷大，此处速度取 1，毋须为每次攻击执行寻路。 */
const clear=(g,a,b)=>Number.isFinite(g.nav.travelTime(a.x,a.y,[b],1));
function nearby(g,u,origin,radius,skip=null){
  const list=[];
  for(const v of g.units){
    if(v===skip||v.team===u.team||v.hp<=0)continue;
    const d=Math.hypot(v.x-origin.x,v.y-origin.y);
    if(d<=radius&&clear(g,origin,v))list.push({v,d});
  }
  return list.sort((a,b)=>a.d-b.d||a.v.id-b.v.id).map(entry=>entry.v);
}

/* 将敌人相对位置投影到正面方向。点积排除背后单位，叉积绝对值是与攻击轴的垂直距离。 */
function forward(g,u,target,length,halfWidth,limit){
  const dx=target.x-u.x,dy=target.y-u.y,d=Math.hypot(dx,dy);
  const nx=d?dx/d:u.face,ny=d?dy/d:0;
  return nearby(g,u,u,length,target).filter(v=>{
    const x=v.x-u.x,y=v.y-u.y;
    return x*nx+y*ny>0&&Math.abs(x*ny-y*nx)<=halfWidth;
  }).slice(0,limit);
}

/* 连打只记录目标编号。换人或停手超过两秒都会重新起势，旋风踢允许中途换目标。 */
function combo(g,u,target,count){
  if(g.time>u.comboUntil||u.comboId!==target.id)u.comboCount=0;
  u.comboId=target.id;u.comboUntil=g.time+2;
  u.comboCount=((u.comboCount||0)+1)%count;
  return u.comboCount===0;
}
function ready(g,u,interval){
  if(u.skillAt>g.time)return false;
  u.skillAt=g.time+interval;
  return true;
}
function shield(g,u,amount){
  u.barrier=amount;u.barrierUntil=g.time+3;
  g.effect('spawn',u,.38,'#c69cff');
}

/* 普攻由 Battle.strike 统一结算。此处只处理附加效果，返回 true 才显示英雄招式名。
   冲撞表现为正面连锁攻击，招式本身不修改任何单位的坐标。 */
function onStrike(g,u,target){
  if(u.team===target.team||u.hp<=0||target.hp<=0)return false;
  switch(u.kind){
    case 'liang':
    case 'brawler':
    case 'jaden':{
      if(!combo(g,u,target,u.kind==='jaden'?4:3))break;
      const amount=u.kind==='liang'?34:u.kind==='jaden'?u.dmg:12;
      g.hit(target,amount,u.team);
      g.effect('blast',target,.27,u.kind==='liang'?'#62baff':'#ffd275');
      return u.kind!=='brawler';
    }
    case 'adi':
      if(!ready(g,u,4))break;
      for(const v of nearby(g,u,u,66)){
        v.slowUntil=g.time+1.6;
        g.hit(v,16,u.team);
        g.effect('blast',v,.34,'#ff8c79');
      }
      return true;
    case 'luna':
      if(!combo(g,u,u,3))break;
      for(const v of nearby(g,u,u,52)){
        g.hit(v,25,u.team);
        g.effect('blast',v,.29,'#6ee0ae');
      }
      return true;
    case 'huomian':{
      if(!ready(g,u,5))break;
      const others=forward(g,u,target,59,25,2);
      others.forEach((v,i)=>{
        g.hit(v,14+6*i,u.team);
        g.effect('blast',v,.3,'#c69cff');
      });
      shield(g,u,20+10*others.length);
      return true;
    }
    case 'nalin':
      if(!ready(g,u,3.5))break;
      for(const v of [target,...forward(g,u,target,75,13,2)]){
        v.exposedUntil=g.time+2.5;
        if(v!==target)g.hit(v,20,u.team);
        g.effect('spark',v,.31,'#43dce8');
      }
      return true;
    case 'titan':
      if(ready(g,u,5))shield(g,u,14);
      break;
    case 'staff':
    case 'lancer':{
      const staff=u.kind==='staff';
      const [v]=staff?nearby(g,u,u,39,target):forward(g,u,target,66,11,1);
      if(v){
        g.hit(v,staff?7:11,u.team);
        g.effect('spark',v,.2,staff?'#bbed8f':'#a3efff');
      }
      break;
    }
    case 'disc':{
      const [v]=nearby(g,u,target,62,target);
      if(v){
        g.hit(v,8,u.team,true);
        g.effect('bolt',target,.24,'#ffb073',{tx:v.x,ty:v.y-13});
      }
      break;
    }
    case 'scout':
      if(!(u.skillAt>g.time)){
        g.hit(target,8,u.team,true);
        g.effect('spark',target,.2,'#6ee0ae');
      }
      u.skillAt=g.time+4;
      break;
  }
  return false;
}

window.RealmHeroes={ids,types,quests,onStrike};
})();
