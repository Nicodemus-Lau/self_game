/* 三场即时战役共用的施法规则。模拟时间由战役的固定步长提供，暂停或读档不消耗法术时间。 */
(() => {
  'use strict';
  const root=typeof window==='undefined'?globalThis:window;
  const spells=[
    {name:'晶壁阵',key:'Q',cost:30,cd:10,radius:135,duration:8},
    {name:'落雷',key:'W',cost:40,cd:12,radius:105,duration:1.3},
    {name:'共鸣场',key:'E',cost:35,cd:15,radius:145,duration:10}
  ];

  /* 首战只有基础术式。第二战的工艺与第三战的研究各自强化对应法术。 */
  function bonus(s,i){
    if(s.chapter===1)return null;
    const late=s.chapter===3;
    const key=(late?['传力','观测','运输']:[10,8,11])[i];
    return {name:late?key:root.MuFront.tech[key][0],
      unlocked:(late?s.nations[0].tech:s.tech).includes(key)};
  }
  function power(s,i){
    const more=bonus(s,i)?.unlocked;
    if(i===0)return more?80:70;
    if(i===1)return s.chapter===3?(more?120:90):(more?80:60);
    return more?90:60;
  }
  function effect(s,i,p){
    if(i===0)return (s.chapter===3?'己方野战军和驻军':'己方分队')+'减伤 '+p+'%，持续 8 秒';
    if(i===1)return s.chapter===3?'对敌方野战军和驻军立即各造成 '+p+' 伤害，不能夺城':'对范围内每支敌军立即造成 '+p+' 伤害';
    return '己方'+['','行军','行军与工坊验收','行军、征兵与当地科研'][s.chapter]+'提速 '+p+'%，持续 10 秒';
  }
  function describe(s,i){
    const tech=bonus(s,i);
    return effect(s,i,power(s,i))+(tech?'。'+tech.name+(tech.unlocked?'已强化':'可强化'):'');
  }
  /* 旧战役存档没有魔力栏。重复调用不得让已有存档补满魔力或刷新冷却。 */
  function init(s){
    const m=s.magic??={mana:100,cd:[0,0,0],fields:[]};
    if(!Number.isFinite(m.mana))m.mana=100;
    m.mana=Math.max(0,Math.min(100,m.mana));
    if(!Array.isArray(m.cd)||m.cd.length!==3)m.cd=[0,0,0];
    for(let i=0;i<3;i++)if(!Number.isFinite(m.cd[i])||m.cd[i]<0)m.cd[i]=0;
    if(!Array.isArray(m.fields))m.fields=[];
    return m;
  }
  const inside=(f,p)=>(p.x-f.x)**2+(p.y-f.y)**2<=f.radius**2;
  /* 查询实际位置，进出法阵即时改变效果。同类场不叠加，落雷的残光不产生伤害。 */
  function factor(s,i,p){
    const f=s.magic?.fields.find(a=>a.i===i&&a.left>0&&inside(a,p));
    if(!f||i===1)return 1;
    return 1+(i===0?-1:1)*f.power/100;
  }
  function cast(s,i,p){
    if(s.result||s.choose||!Number.isInteger(i)||!spells[i]||!Number.isFinite(p?.x)||
       !Number.isFinite(p?.y)||p.x<0||p.x>1200||p.y<0||p.y>840)return false;
    const m=init(s),spell=spells[i];
    if(m.cd[i]>0||m.mana+1e-8<spell.cost)return false;
    m.mana=Math.max(0,m.mana-spell.cost);
    m.cd[i]=spell.cd;
    const f={i,x:p.x,y:p.y,left:spell.duration,duration:spell.duration,radius:spell.radius,power:power(s,i)};
    m.fields.push(f);
    let message=effect(s,i,f.power);
    if(i===1){
      // 各战役自行处理溃退和驻军编制，避免法术绕过停战协议、占领判定或复活规则。
      const result=(s.chapter===3?root.MuFinal:root.MuFront).lightning(s,f);
      message=result.hits?'命中 '+result.hits+' 处，造成 '+Number(result.damage.toFixed(1))+' 伤害':'未命中敌军';
    }
    const t=Math.floor(s.elapsed+1e-7);
    s.logs.push(Math.floor(t/60)+':'+String(t%60).padStart(2,'0')+'　'+spell.name+' · 魔力 −'+spell.cost+' · '+message+'。');
    if(s.logs.length>(s.chapter===3?70:60))s.logs.shift();
    return true;
  }
  function tick(s,dt){
    const m=s.magic||init(s);
    const mana=m.mana+3*dt;
    m.mana=mana>=100-1e-8?100:mana;
    for(let i=0;i<3;i++)m.cd[i]=m.cd[i]<=dt+1e-8?0:m.cd[i]-dt;
    for(let j=m.fields.length-1;j>=0;j--){
      const f=m.fields[j];
      f.left-=dt;
      if(f.left<=1e-8)m.fields.splice(j,1);
    }
  }
  root.MuMagic={spells,init,cast,describe,power,inside,factor,tick};
})();
