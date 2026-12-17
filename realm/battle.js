/* 对战规则只接收世界坐标与指令。固定步进使寻路、整补和拾取不依赖绘制帧率。 */
(() => {
'use strict';
const heroes=window.RealmHeroes;
const types = {
  ...heroes.types,
  guard:  {name:'王庭盾卫', brief:'近战 · 前排', hp:165, dmg:17, reach:24, speed:51, period:1, cost:40, train:3},
  archer: {name:'林地游侠', brief:'远程 · 单体', hp:90, dmg:16, reach:110, speed:56, period:1.1, cost:55, train:4},
  mage:   {name:'秘法师', brief:'远程 · 范围', hp:82, dmg:26, reach:94, speed:45, period:1.65, cost:75, train:5},
  seer:   {name:'闻星迟', brief:'智者 · 扩展视野', hp:180, dmg:24, reach:132, speed:55, period:1.25},
  rider:  {name:'朔风', brief:'领骑 · 周期治疗', hp:285, dmg:28, reach:28, speed:68, period:1.05}
};
const quests = {
  ...heroes.quests,
  seer: [
    ['两座灯塔在同一晚亮起，哪一座才是真的？','比对潮痕和旧海图','跟着最亮的那盏灯走'],
    ['古卷里写着一条近路，可地图上没有。你打算怎么办？','去找驿站的行程记录','撕下这一页，免得误事'],
    ['两位镇长同时出现在水闸边。你怎么分辨？','核对水镜里昨夜的影像','听声音最响的那位']
  ],
  rider: [
    ['暴雨将至，渡船只剩一个空位。你把它留给谁？','留给掉队的伤员','留给装满金币的箱子'],
    ['驿站失了火，你会先带走什么？','还在睡梦里的孩子','明天的货单'],
    ['暴雪封山，最后一趟信鸟该送什么？','送取暖咒去断炭的村子','送我获胜的捷报']
  ]
};
const factions = [
  {name:'苍蓝王庭',bonus:'盾卫生命 +25%'},
  {name:'星辉议会',bonus:'秘法师伤害 +25%'}
];
const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp = (v,min,max)=>Math.min(max,Math.max(min,v));
const cap=40, campRange=110, pickupRange=42, bounty=55;
const gems={
  power:{name:'锋刃石',effect:'攻击 +4',color:'#ff8771'},
  vitality:{name:'生命石',effect:'生命 +30',color:'#75f0a8'},
  haste:{name:'疾风石',effect:'移速 +8',color:'#79dbff'}
};
const gemKeys=Object.keys(gems),gemLimit=3;
const supply=(p,drop)=>({x:p.x,y:p.y,team:-1,site:true,value:0,drop});
class Battle {
  constructor(world,seed,faction=0,difficulty=1) {
    this.world=world;
    this.nav=window.createNavigator(world);
    this.seed=seed; this.faction=faction; this.difficulty=difficulty;
    this.time=0; this.winner=null; this.units=[]; this.fx=[]; this.serial=0;
    this.msg=[]; this.encounter=null; this.kills=0; this.recruits=0;
    this.sides=[0,1].map(team=>({gold:160,queue:[],team,auto:null,camp:null,score:0,tickets:0,unlocked:new Set()}));
    this.starter=null;
    this.claims=new Map();
    this.goal=8;this.ending='';
    // 成对的初始箱和候选刷新点各自共享石种。单独混合种子，不改变英雄分布和问答顺序。
    this.gemOffset=(Math.imul(seed,0x9e3779b1)>>>16)%gemKeys.length;
    this.sites=world.sites.map((p,i)=>supply(p,gemKeys[(this.gemOffset+Math.min(i,world.sites.length-1-i))%gemKeys.length]));
    this.incoming=[];this.reserveIndex=0;
    this.bulletins=[];this.prize=null;this.nextPrize=0;this.round=0;
    let z=(seed^0x7318d79a)>>>0;
    const rand=()=>((z=(Math.imul(z,1664525)+1013904223)>>>0)/4294967296);
    // 每局只出现一次同名英雄，角色与会面点的配对由种子决定。原来的智者和领骑保留。
    const visitors=heroes.ids.slice();
    for(let i=visitors.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1));
      [visitors[i],visitors[j]]=[visitors[j],visitors[i]];
    }
    const roles=['seer','rider',...visitors];
    this.guests=[...world.guests,...world.heroSpots].map((p,i)=>{
      const kind=roles[i],list=quests[kind];
      const [question,yes,no]=list[Math.floor(rand()*list.length)];
      const correct=rand()<.5?0:1;
      return {...p,kind,guest:true,team:-1,question,correct,answers:correct?[no,yes]:[yes,no],tried:false};
    });
    this.planPrize();
    this.aiThink=[7,4,2][difficulty];this.aiCount=0;this.aiTarget=null;
    this.aiRest=0;this.aiNextRest=14;
    this.heal=4; this.second=1;
    for(let t=0;t<2;t++) {
      const start=world.starts[t];
      // 三列错位布阵，远程角色在后，单兵留出点选空间。
      ['guard','archer','mage'].forEach((kind,k)=>{
        const count=[4,3,2][k];
        for(let i=0;i<count;i++) this.spawn(kind,t,start.x+(t?-1:1)*(157-37*k),start.y+20+(i-(count-1)/2)*36);
      });
    }
  }
  log(text){this.msg.push(text)}
  spawn(kind,team,x,y){
    const p=this.nav.nearest(x,y), s=types[kind];
    const max=team===0&&kind==='guard'&&this.faction===0?Math.round(s.hp*1.25):s.hp;
    const dmg=team===0&&kind==='mage'&&this.faction===1?Math.round(s.dmg*1.25):s.dmg;
    const u={id:++this.serial,kind,team,...p,hp:max,max,dmg,face:team?-1:1,order:'idle',
      path:[],target:null,goal:null,scan:0,plan:0,cool:0,swing:-1,flash:0,walk:false,fought:-Infinity};
    u.gems=[];u.baseSpeed=s.speed;
    this.units.push(u);
    return u;
  }
  army(team){return this.units.filter(u=>u.team===team&&u.hp>0)}
  /* 实际脚下的地形决定移动、索敌与视野，分队里每个人单独结算。 */
  ground(u){return window.RealmTerrain.get(this.world,u.x,u.y)}
  speed(u){return u.baseSpeed*this.ground(u).speed*(u.slowUntil>this.time ? .70 : 1)}
  vision(u){return (types[u.kind].vision||(u.kind==='seer'?310:u.kind==='archer'?190:153))*this.ground(u).vision}
  /* 分队散开时用离重心最近的真人单位做锚点，不能在无人抵达的两队中间隔河扎营。 */
  leader(group){
    if(!group.length)return null;
    const center={x:0,y:0};
    for(const u of group){center.x+=u.x/group.length;center.y+=u.y/group.length}
    return group.reduce((p,u)=>dist(u,center)<dist(p,center)?u:p);
  }
  toggleCamp(team,group){
    const side=this.sides[team];
    if(this.winner!==null)return false;
    if(side.camp){side.camp=null;return true}
    const army=this.army(team);
    const party=group.filter(u=>army.includes(u)),lead=this.leader(party);
    if(!lead)return false;
    // 营具铺在队员身边，优先避开水岸和脚下的单位。狭窄地形也能扎营，营具不阻挡通行。
    let place=lead,best=Infinity;
    for(const r of [55,76,95,32,0])for(let i=0;i<12;i++){
      const a=i*Math.PI/6,sign=team?1:-1;
      const x=Math.round(lead.x+sign*r*Math.cos(a)),y=Math.round(lead.y+r*Math.sin(a));
      if(!this.nav.can(x,y))continue;
      let cost=r?Math.abs(r-55)*.2:1000;
      for(const dx of [-35,0,35])for(const dy of [-23,0,8])
        if(!this.nav.can(x+dx,y+dy))cost+=30;
      for(const v of [...this.units,...this.sites,...this.guests]){
        if(Math.abs(v.x-x)<59&&v.y>y-60&&v.y<y+35)cost+=70;
      }
      if(cost<best){best=cost;place={x,y}}
    }
    side.camp={x:place.x,y:place.y,team,camp:true};
    // 只让下令扎营的分队休息，圈外的队尾跟随到营，其他分队仍按原路线行动。
    for(const u of party){
      this.stop(u,'rest');
      u.goal=side.camp;
      if(dist(u,place)>campRange)this.setPath(u,place);
    }
    this.effect('spawn',place,.5,'#ffcf74');
    return true;
  }
  available(team){
    const s=this.sides[team];
    return cap-this.army(team).length-s.queue.length;
  }
  train(team,kind,silent=false) {
    const s=this.sides[team],spec=types[kind];
    if(!spec?.train)return false;
    if(spec.unlock&&!s.unlocked.has(kind)){
      if(!team&&!silent)this.log('先招募'+types[spec.unlock].name+'才能训练该兵种');
      return false;
    }
    const error=this.available(team)<=0?'人口已满':s.queue.length>=6?'训练队列已满':s.gold<spec.cost?'金币不足':'';
    if(error) {if(!team&&!silent)this.log(error);return false}
    s.gold-=spec.cost;
    s.queue.push({kind,left:spec.train});
    return true;
  }
  cancel(index){
    const s=this.sides[0],item=s.queue[index];
    if(!item)return;
    s.queue.splice(index,1);
    s.gold+=types[item.kind].cost;
  }
  /* 每队一个可收起的临时营地，没有血量、攻击、视野或胜负权重。进度属于队伍。 */
  tendCamps(dt,pulse){
    for(const s of this.sides){
      const b=s.camp;
      if(!b)continue;
      const near=this.army(s.team).filter(u=>dist(u,b)<=campRange);
      if(!near.length){
        s.camp=null;
        if(!s.team)this.log('队伍已离营，自动收起帐篷');
        continue;
      }
      if(pulse)for(const u of near){
        if(u.hp>=u.max||this.time-u.fought<3)continue;
        u.hp=Math.min(u.max,u.hp+9);
        this.effect('spawn',u,.55,'#94ffbb');
      }
      if(s.auto&&s.queue.length===0)this.train(s.team,s.auto,true);
      const q=s.queue[0];
      if(!q||(q.left-=dt)>0)continue;
      // 从营旁队员所在的通行区加入，避免跨河生成；训练结束也不复活全灭的队伍。
      const escort=this.leader(near);
      const u=this.spawn(q.kind,s.team,escort.x,escort.y);
      s.queue.shift();
      this.effect('spawn',u,0.52,s.team?'#ffd49f':'#88ffca');
      this.command([u],'move',{x:b.x+(s.team?-1:1)*55,y:b.y+28+this.serial%3*16});
    }
  }
  /* 目标发生变化才规划路线。每支分队的每个成员都有独立落点，重新选一个人不会覆盖其他人的命令。 */
  setPath(u,p){u.path=this.nav.route(u.x,u.y,p.x,p.y)}
  stop(u,order='idle'){
    u.order=order;u.path=[];u.target=null;u.goal=null;u.focus=null;u.walk=false;u.scan=0;
  }
  command(group,mode,p,target=null) {
    group=group.filter(u=>u.hp>0);
    if(!group.length)return;
    const cx=group.reduce((s,u)=>s+u.x,0)/group.length,cy=group.reduce((s,u)=>s+u.y,0)/group.length;
    const slots=mode==='hold'?[]:this.nav.formation(p.x,p.y,group.length,cx,cy);
    // 最近的单位先领附近的站位，减少队列交叉。
    for(const u of group){
      this.stop(u,mode);
      if(mode==='hold')continue;
      let best=0;
      for(let i=1;i<slots.length;i++)if(dist(slots[i],u)<dist(slots[best],u))best=i;
      u.goal=slots.splice(best,1)[0]||p;
      u.focus=target; u.plan=0;
      if(mode==='attack'){u.target=target;this.setPath(u,target);u.plan=.5}
      else this.setPath(u,u.goal);
    }
  }
  /* 键盘直接接管已选单位，沿两个轴分别试走，贴着河岸或树林时可沿边缘滑动。 */
  steer(u,dx,dy,dt){
    if(u.order!=='direct')this.stop(u,'direct');
    const speed=this.speed(u)*dt/Math.max(1,Math.hypot(dx,dy));
    if(this.nav.can(u.x+dx*speed,u.y))u.x+=dx*speed;
    if(this.nav.can(u.x,u.y+dy*speed))u.y+=dy*speed;
    u.walk=true;if(dx)u.face=Math.sign(dx);
  }
  move(u,dt){
    let step=this.speed(u)*dt;
    while(u.path.length&&step>0){
      const p=u.path[0],d=dist(u,p);
      if(d<=step){u.x=p.x;u.y=p.y;step-=d;u.path.shift()}
      else {
        const dx=(p.x-u.x)*step/d,dy=(p.y-u.y)*step/d;
        if(Math.abs(dx)>.05)u.face=Math.sign(dx);
        if(this.nav.can(u.x+dx,u.y+dy)){u.x+=dx;u.y+=dy}
        else {this.setPath(u,u.path[u.path.length-1]);return}
        step=0;
      }
      u.walk=true;
    }
  }
  effect(kind,p,life,color,extra={}){
    this.fx.push({kind,x:p.x,y:p.y,life,ttl:life,color,...extra});
  }
  closest(u,range){
    let best=null;
    for(const v of this.units) {
      if(v.team===u.team||v.hp<=0)continue;
      const d=dist(u,v);
      if(d<=range){best=v;range=d}
    }
    return best;
  }
  strike(u,target) {
    const spec=types[u.kind],color=u.team?'#ff9a64':'#9afcff';
    u.cool=spec.period;u.swing=this.time;u.fought=this.time;u.face=target.x>=u.x?1:-1;
    if((spec.hero||spec.unlock)&&heroes.onStrike(this,u,target)&&spec.hero){
      this.effect('skill',u,.72,'#ffdb78',{text:spec.skill});
    }
    this.hit(target,u.dmg,u.team,spec.reach>40);
    if(u.kind==='mage'){
      for(const v of this.units)if(v!==target&&v.team!==u.team&&v.hp>0&&dist(v,target)<39)this.hit(v,12,u.team,true);
      this.effect('blast',target,.32,'#e7acff');
    }
    if(spec.reach>40)this.effect('bolt',u,.21,color,{tx:target.x,ty:target.y-13});
    else this.effect('spark',target,.18,'#ffec93');
  }
  hit(v,amount,team,ranged=false){
    if(v.hp<=0)return;
    // 以受击者的位置判定掩护，法术溅射也逐人判定。保留小数，界面再取整。
    if(ranged)amount*=this.ground(v).ranged;
    // 破甲作用于本次实际伤害，临时护盾优先于生命值吸收，过期的护盾不再抵伤。
    if(v.exposedUntil>this.time)amount*=1.18;
    if(v.barrierUntil>this.time&&v.barrier>0){
      const absorbed=Math.min(v.barrier,amount);
      v.barrier-=absorbed;amount-=absorbed;
    }
    v.hp=Math.max(0,v.hp-amount);
    v.flash=.13;v.fought=this.time;
    if(v.hp===0){
      this.effect('blast',v,.48,'#ffe7a3');
      if(!team)this.kills++;
    }
  }
  updateUnit(u,dt){
    const spec=types[u.kind];
    u.cool-=dt;u.plan-=dt;u.scan-=dt;
    if(u.order==='rest'){
      // 以当时的营地对象为准，拔营后不再朝已收起的帐篷走。分两排停下，给队友留出空间。
      if(u.goal!==this.sides[u.team].camp)this.stop(u);
      else if(u.path.length){
        this.move(u,dt);
        if(dist(u,u.goal)<=campRange-12-22*(u.id%2))u.path=[];
        return;
      }
    }
    const fixed=u.order==='hold'||u.order==='direct'||u.order==='rest';
    if(u.order==='move'){
      this.move(u,dt);
      if(!u.path.length)this.stop(u);
      return;
    }
    if(u.target&&u.target.hp<=0){
      u.target=null;u.path=[];u.scan=0;
      // 集火只针对点选的目标。进攻移动则要在遭遇战后恢复原来的编队落点。
      if(u.order==='attack')this.stop(u);
      else if(u.goal&&!fixed)this.setPath(u,u.goal);
    }
    if(u.order!=='attack'&&u.scan<=0) {
      u.scan=.18+(u.id%5)*.015;
      const range=fixed?spec.reach:Math.max(spec.reach+22,95)*this.ground(u).vision;
      const next=this.closest(u,range);
      if(u.target!==next) {
        u.target=next;u.plan=0;u.path=[];
        if(!next&&u.goal)this.setPath(u,u.goal);
      }
    }
    const target=u.target;
    if(target) {
      if(dist(u,target)<=spec.reach){
        if(u.cool<=0)this.strike(u,target);
      } else if(!fixed){
        if(u.plan<=0){this.setPath(u,target);u.plan=.42+(u.id%4)*.05}
        this.move(u,dt);
      }
    } else if(!fixed) {
      this.move(u,dt);
      if(!u.path.length && u.order!=='idle')this.stop(u);
    }
  }
  separate(){
    // 只在挤到同一格时轻微分离，阻止人群把已驻守或手动操控的单位推走。
    for(let i=0;i<this.units.length;i++) {
      const a=this.units[i];
      for(let j=0;j<i;j++){
        const b=this.units[j];
        if(Math.abs(a.x-b.x)>17||Math.abs(a.y-b.y)>17)continue;
        let dx=a.x-b.x,dy=a.y-b.y;
        if(dx===0&&dy===0)dx=1;
        const d=Math.hypot(dx,dy);
        if(d>=17)continue;
        const push=Math.min(1.15,(17-d)*.32)/d;
        dx*=push;dy*=push;
        if(a.order!=='direct'&&a.order!=='hold'&&this.nav.can(a.x+dx,a.y+dy)){a.x+=dx;a.y+=dy}
        if(b.order!=='direct'&&b.order!=='hold'&&this.nav.can(b.x-dx,b.y-dy)){b.x-=dx;b.y-=dy}
      }
    }
  }
  /* 公告是双方都能看到的战局事件，独立于选中单位、相机和私人操作消息。 */
  announce(text){
    this.bulletins.push({time:this.time,text});
  }
  planPrize(){
    if(!this.world.bridges?.[3]||!this.guests.length)return;
    // 中桥有常规补给，另两座内桥轮换开放。只公布物资本身，视野外的单位仍受迷雾保护。
    const north=((Math.imul(this.seed,0x85ebca6b)>>>31)+this.round++)%2===0;
    const {x,y}=this.world.bridges[north?1:3],place=north?'松风桥':'芦泽桥';
    this.prize={x,y,place,site:true,rare:true,opensAt:this.time+22,open:false,
      duration:12,radius:64,value:0,contested:false};
    this.announce(place+' · 招募券将在 22 秒后开放');
  }
  contestPrize(dt){
    if(!this.prize&&this.time>=this.nextPrize)this.planPrize();
    const p=this.prize;
    if(!p)return;
    if(!this.guests.length){
      this.prize=null;this.nextPrize=Infinity;
      this.announce('野外英雄已全部入队，招募券停止投放');return;
    }
    if(this.time+1e-8<p.opensAt)return;
    if(!p.open){
      p.open=true;this.effect('spawn',p,.9,'#ffcf65');
      this.announce(p.place+' · 招募券已开放，独占 '+p.duration+' 秒可领取');
    }
    // 进度带符号，蓝正红负。人多不加速，同圈冻结，离场或易手后重新计时。
    let mask=0;
    for(const u of this.units)if(u.hp>0&&dist(p,u)<=p.radius)mask|=1<<u.team;
    p.contested=mask===3;
    if(p.contested)return;
    if(!mask){p.value=0;return}
    const team=mask-1,sign=team?-1:1;
    // 若本帧恰好跨过开放时刻，只计入已经解封的那部分时间。
    const elapsed=clamp(this.time-p.opensAt,0,dt);
    p.value=sign*(Math.max(0,sign*p.value)+elapsed/p.duration);
    if(Math.abs(p.value)<1-1e-8)return;
    this.sides[team].tickets++;
    this.announce(p.place+' · '+(team?'红方':'蓝方')+'夺得招募券');
    this.effect('spawn',p,.85,'#ffcf65');
    this.prize=null;this.nextPrize=this.time+24;
    this.aiTarget=null;
  }
  /* 宝石由离箱最近且还有空位的队员直接吸收，战死时一同消失。生命石保留已损失的血量。 */
  absorb(s,team){
    let carrier=null,closest=pickupRange;
    for(const u of this.units){
      if(u.team!==team||u.hp<=0||u.gems.length>=gemLimit)continue;
      const d=dist(u,s);
      if(d<=closest&&(!carrier||d<closest)){carrier=u;closest=d}
    }
    if(!carrier)return null;
    carrier.gems.push(s.drop);
    if(s.drop==='power')carrier.dmg+=4;
    if(s.drop==='vitality'){carrier.hp+=30;carrier.max+=30}
    if(s.drop==='haste')carrier.baseSpeed+=8;
    this.effect('spawn',carrier,.7,gems[s.drop].color);
    return carrier;
  }
  gather(dt){
    // 旧箱消失后轮换到其他路段，双方都不能靠久守同一点持续得分。
    while(this.incoming.length&&this.incoming[0]<=this.time){
      this.incoming.shift();
      const pool=this.world.reserves;
      let p=pool[this.reserveIndex%pool.length],best=-1;
      for(let i=0;i<pool.length;i++){
        const next=pool[this.reserveIndex++%pool.length];
        if(this.sites.some(s=>dist(s,next)<80))continue;
        const gap=Math.min(...this.units.map(u=>dist(u,next)));
        if(gap>best){p=next;best=gap}
        if(gap>=140)break;
      }
      const drop=gemKeys[(this.gemOffset+Math.floor(pool.indexOf(p)/2))%gemKeys.length];
      this.sites.push(supply(p,drop));
      this.effect('spawn',p,.45,'#ffe5a1');
    }
    for(const s of [...this.sites]){
      let blue=false,red=false;
      for(const u of this.units)if(u.hp>0&&dist(s,u)<=pickupRange){if(u.team)red=true;else blue=true}
      if(blue===red){s.value=0;continue}
      s.value=blue?Math.max(s.value,0)+dt:Math.min(s.value,0)-dt;
      if(Math.abs(s.value)<1-1e-8)continue;
      const team=blue?0:1,side=this.sides[team];
      side.score++;side.gold+=bounty;
      const carrier=this.absorb(s,team);
      this.sites.splice(this.sites.indexOf(s),1);
      this.incoming.push(this.time+25);
      this.effect('spawn',s,.75,'#ffe371');
      if(!team)this.log((carrier?types[carrier.kind].name+' · '+gems[s.drop].name+' '+gems[s.drop].effect:'宝石位已满')+' · 金币 +'+bounty);
      if(side.score>=this.goal){this.winner=team;this.ending='supply';break}
    }
    if(this.winner===null)this.contestPrize(dt);
  }
  /* 免费出战只发生在开局下令前，野外也会移除同名角色，专属兵种解锁持续到本局结束。 */
  deploy(kind){
    if(this.starter||this.time>0||this.winner!==null||this.available(0)<=0||!heroes.ids.includes(kind))return false;
    const guest=this.guests.find(p=>p.kind===kind);
    if(!guest)return false;
    this.starter=kind;
    const start=this.world.starts[0];
    return this.joinGuest(guest,{x:start.x+206,y:start.y+20});
  }
  joinGuest(guest,point,team=0){
    const u=this.spawn(guest.kind,team,point.x,point.y),spec=types[u.kind];
    this.guests=this.guests.filter(v=>v!==guest);
    this.claims.set(guest.kind,team);
    this.effect('spawn',u,.8,'#ffdf83');
    if(spec.troop)this.sides[team].unlocked.add(spec.troop);
    if(!team){
      this.encounter=null;this.recruits++;
      this.log(spec.name+' 已加入'+(spec.troop?' · 解锁'+types[spec.troop].name:'你的队伍'));
    }
    return u;
  }
  /* 用券跳过会面，英雄直接在己方分队附近出现。先检查唯一性、人口和落点，再扣券。 */
  redeem(team,kind,unit){
    const side=this.sides[team],guest=this.guests.find(v=>v.kind===kind);
    if(this.winner!==null||!guest||!side?.tickets||this.available(team)<=0||
       !this.units.includes(unit)||unit.team!==team||unit.hp<=0)return false;
    const [point]=this.nav.formation(unit.x+(team?24:-24),unit.y,1,unit.x,unit.y);
    const u=this.joinGuest(guest,point,team);
    side.tickets--;
    this.announce((team?'红方':'蓝方')+'使用招募券 · '+types[kind].name+'加入战局');
    return u;
  }
  hire(method,choice){
    const g=this.encounter;
    if(!g||!this.guests.includes(g))return false;
    if(this.available(0)<=0){this.log('预留一个人口后再招募');return false}
    if(method==='answer'&&!g.tried&&[0,1].includes(choice)){
      g.tried=true;
      if(choice!==g.correct)return false;
    }else if(method==='trade'&&this.sides[0].gold>=100)this.sides[0].gold-=100;
    else return false;
    return this.joinGuest(g,g);
  }
  /* 电脑分出一支小队争夺招募券，其他人继续抢箱。只在决策时派兵，避免逐帧全军寻路。 */
  sendRaiders(army){
    const p=this.prize;
    if(!p||p.opensAt-this.time>[9,15,19][this.difficulty])return army;
    if(!p.raiders){
      const size=Math.min([2,4,6][this.difficulty],Math.max(1,army.length-1));
      const sorted=army.slice().sort((a,b)=>dist(a,p)/a.baseSpeed-dist(b,p)/b.baseSpeed);
      p.raiders=new Set(sorted.slice(0,size).map(u=>u.id));
      this.command(sorted.slice(0,size),'advance',p);
    }else{
      const strays=army.filter(u=>p.raiders.has(u.id)&&!u.path.length&&!u.target&&dist(u,p)>p.radius);
      if(strays.length)this.command(strays,'advance',p);
    }
    return army.filter(u=>!p.raiders.has(u.id));
  }
  ai(dt){
    this.aiThink-=dt;
    if(this.aiThink>0)return;
    this.aiThink=[3.5,2,1][this.difficulty];
    const side=this.sides[1],army=this.army(1);
    if(side.tickets&&army.length&&this.guests.length){
      const guest=this.guests.find(v=>types[v.kind].hero)||this.guests[0];
      const recruit=this.redeem(1,guest.kind,this.leader(army));
      if(recruit){army.push(recruit);this.aiTarget=null}
    }
    const group=this.sendRaiders(army),lead=this.leader(group);
    if(!lead)return;
    const contact=group.some(u=>this.time-u.fought<3);
    if(side.camp){
      if(!contact&&this.time<this.aiRest&&side.queue.length)return;
      this.toggleCamp(1,group);
      this.aiTarget=null;
    }
    if(!contact&&this.time>=this.aiNextRest&&(side.queue.length||side.gold>=40)){
      this.aiNextRest=this.time+[30,23,18][this.difficulty];
      this.aiRest=this.time+8;
      if(!side.queue.length)this.train(1,['archer','guard','mage'][this.aiCount++%3],true)||this.train(1,'guard',true);
      if(side.queue.length){this.toggleCamp(1,group);return}
    }
    // 只在目标消失、或者全队停滞后重新选箱，避免大地图上反复改道。
    if(this.sites.includes(this.aiTarget)&&group.some(u=>u.path.length||u.target||dist(u,this.aiTarget)<pickupRange))return;
    if(!this.sites.length){this.aiTarget=null;return}
    const next=this.nearestSupply(lead);
    const weak=group.filter(u=>u.hp<u.max*.35).length>group.length/2;
    this.aiTarget=next;
    this.command(group,weak?'move':'advance',next);
  }
  /* 直线距离除以最快路面速度是耗时下界，超过当前最佳时间的箱子无需再寻路。 */
  nearestSupply(u){
    const speed=u.baseSpeed,fastest=speed*window.RealmTerrain.rules.road.speed;
    let best=Infinity,chosen=null;
    for(const p of this.sites.slice().sort((a,b)=>dist(a,u)-dist(b,u))){
      if(dist(u,p)/fastest>=best)break;
      const route=this.nav.route(u.x,u.y,p.x,p.y);
      const seconds=this.nav.travelTime(u.x,u.y,route,speed);
      if(seconds<best){best=seconds;chosen=p}
    }
    return chosen;
  }
  tick(dt,control=null){
    if(this.winner!==null||this.encounter)return;
    this.time+=dt;this.second-=dt;this.heal-=dt;
    const pulse=this.second<=0;
    if(pulse)this.second+=1;
    this.ai(dt);
    for(const u of this.units){
      if(u.hp<=0)continue;
      u.walk=false;u.flash=Math.max(0,u.flash-dt);
      if(control&&control.ids.has(u.id))this.steer(u,control.x,control.y,dt);
      else if(u.order==='direct')this.stop(u);
      if(this.heal<=0&&u.kind==='rider'){
        for(const v of this.units)if(v.team===u.team&&v.hp>0&&v.hp<v.max&&dist(v,u)<=96){
          v.hp=Math.min(v.max,v.hp+13);this.effect('spawn',v,.4,'#71ffaf');
        }
      }
      this.updateUnit(u,dt);
      if(this.winner!==null)break;
    }
    if(this.heal<=0)this.heal=4;
    this.units=this.units.filter(u=>u.hp>0);
    this.separate();
    for(const side of this.sides)if(!this.units.some(u=>u.team===side.team)){
      side.camp=null;this.winner=1-side.team;this.ending='elimination';return;
    }
    this.tendCamps(dt,pulse);this.gather(dt);
    for(const f of this.fx)f.ttl-=dt;
    this.fx=this.fx.filter(f=>f.ttl>0);
  }
}
window.Realm={Battle,types,factions,cap,dist,clamp,campRange,pickupRange,bounty,gems,gemLimit};
})();
