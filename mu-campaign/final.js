/* 天下大同 · 即时战役。时钟、命令、在途军队和生产线均随存档保存。 */
(() => {
  'use strict';
  const {points,lands,edges}=window.MuFront;
  const near=points.map((_,k)=>edges.filter(e=>e.includes(k)).map(([a,b])=>a===k?b:a));
  const names=['河谷','北岭','海湾'], caps=[3,2,9];
  const fields=['热工','精炼','观测','协同','传力','运输'];
  const effects=['粮食增产','晶砂增产','据点射程 +12','部队攻击 +15%','守备加强','行军提速 15%'];
  const endings=['星辰大海','终极威慑'];
  const crafts=['行军暗灶','斥候对铃','借力绞弩','背桩盾','可调晶座','越冬伏哨','隔墙弩阵','随军盾车'];
  const sum=a=>a.reduce((x,y)=>x+y,0);
  const living=s=>[0,1,2].filter(i=>s.nations[i].alive);
  const owned=(s,i)=>s.owners.flatMap((j,k)=>j===i?[k]:[]);
  const has=(n,k)=>Number(n.tech.includes(fields[k]));
  const union=(a,b)=>[...new Set([...a,...b])];
  const missing=n=>fields.filter(f=>!n.tech.includes(f)&&!n.labs.some(l=>l.name===f));
  const clamp=x=>Math.max(0,Math.min(x,1));
  const secs=t=>Math.ceil(Math.max(t-1e-7,0))+'秒';
  const decay=(t,d)=>t>d+1e-7?t-d:0;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const units=c=>Math.ceil(c.hp/100);
  const site=k=>Number.isInteger(k)&&k>=0&&k<points.length;
  const note=(s,msg)=>{
    const t=Math.floor(s.elapsed+1e-7);
    s.logs.push(Math.floor(t/60)+':'+String(t%60).padStart(2,'0')+'　'+msg);
    if(s.logs.length>70)s.logs.shift();
  };
  function create(seed=1){
    const zeros=()=>points.map(()=>0);
    const s={chapter:3,seed,elapsed:0,selected:3,menu:null,countdown:null,choose:false,
      owners:[0,1,1,0,1,1,0,0,2,2,2,2],troops:points.map(()=>2),pop:points.map(()=>10),
      dispatch:zeros(),wounds:zeros(),defenders:zeros(),fort:zeros(),closed:zeros(),training:zeros(),siege:[null,null,null],
      columns:[],nextId:1,armyHistory:[],sampleAt:1,logs:[],result:null,
      nations:names.map((name,i)=>({
        name,alive:true,food:30,sand:30,tech:fields.slice(2*i,2*i+2),crafts:7,upgrade:0,
        projects:[],labs:[],archives:[],ally:false,aid:0,lastAid:-90,sign:0,hostile:0,
        muster:1+i,attackAt:28+i*4+((seed>>>0)%3),orders:0
      }))};
    window.MuMagic.init(s);
    note(s,'右键目的地派兵，点己方研究院研发。点北岭与海湾可援粮止战。');
    return s;
  }
  function economy(s,i) {
    const n=s.nations[i], ids=owned(s,i);
    const army=sum(ids.map(k=>s.troops[k]))+sum(s.columns.filter(c=>c.owner===i).map(units));
    const people=sum(ids.map(k=>s.pop[k])), works=ids.filter(k=>!s.closed[k]).length;
    // 维持费与产出均按每秒计算，粮食供军民、晶砂供工坊及研究院。
    const grain=Math.max(1,Math.ceil(people/10)+Math.ceil(army/2))/6;
    const dust=Math.max(1,ids.length+n.labs.length)/6;
    return {army,people,works,grain,dust};
  }
  function production(s,i,dt){
    const n=s.nations[i], e=economy(s,i);
    n.food=Math.max(0,n.food+dt*((4*e.works+2*has(n,0)+(n.crafts>=8?2:0))/6-e.grain));
    n.sand=Math.max(0,n.sand+dt*((3*e.works+2*has(n,1)+(n.crafts>=12?2:0))/6-e.dust));
    if(n.upgrade&&!(n.upgrade=decay(n.upgrade,dt))){
      n.crafts=Math.min(15,n.crafts+2);
      if(i===0)note(s,'军械改进完成，分晶术 '+n.crafts+'/15。');
    }
    for(const l of n.labs){
      // 每项研究记住开工的据点。旧档缺少这一列时，沿用档案驻地或本国议会。
      const lab=l.site??l.guard??caps[i];
      const rate=i===0&&s.owners[lab]===0?window.MuMagic.factor(s,2,points[lab]):1;
      if(l.guard!==undefined&&s.owners[l.guard]!==i){
        l.left=0; note(s,lands[l.guard]+'失守，'+l.name+'档案遗失。');
      }else if(!(l.left=decay(l.left,dt*rate))){
        const list=endings.includes(l.name)?n.projects:n.tech;
        if(!list.includes(l.name))list.push(l.name);
        note(s,n.name+'完成'+l.name+'。');
      }
    }
    n.labs=n.labs.filter(l=>l.left);
  }
  // 停战判定与外交面板共用同一时长，避免仍受保护时倒计时已归零。
  const truceSeconds=65;
  const aided=(s,n)=>s.elapsed-n.lastAid<truceSeconds?n.aid:0;
  const peaceful=(s,n)=>n.ally||n.sign||aided(s,n);
  function hostile(s,a,b){
    if(a===b)return false;
    if(a&&b)return true;
    return !peaceful(s,s.nations[a||b]);
  }
  function revoke(s,i){
    const n=s.nations[i];
    if(peaceful(s,n))note(s,'与'+n.name+'的停战协议已撤销。');
    n.ally=false;n.aid=0;n.sign=0;n.hostile=s.elapsed+10;
    n.attackAt=Math.min(n.attackAt,s.elapsed+2);
  }
  function train(s,k){
    const n=s.nations[s.owners[k]];
    n.food-=6;n.sand-=2;s.training[k]=5;
  }
  function march(s,k,target,count){
    const owner=s.owners[k],hp=count*100;
    // 留在城内的部队保留此前伤势，不能靠反复派兵抹去伤害。
    s.troops[k]-=count;
    // 限制同一驻地的重复点击。独立据点并行出兵，野外部队可随时改道。
    s.dispatch[k]=0.25;
    s.columns.push({id:s.nextId++,owner,hp,max:hp,x:points[k].x,y:points[k].y,
      target,fireAt:null,retreat:0});
  }
  /* 右键命令。空选择派出一半驻军，选中的行军部队可转向、撤退和原地驻守。 */
  function order(s,ids,target){
    if(s.result||s.choose||!Array.isArray(ids))return false;
    const chase=Number.isInteger(target?.enemy);
    const foe=chase?s.columns.find(c=>c.id===target.enemy&&c.owner!==0):null;
    if(chase&&!foe)return false;
    if(foe)target={enemy:foe.id,x:foe.x,y:foe.y};
    else if(target!==null&&!site(target)){
      if(!Number.isFinite(target?.x)||!Number.isFinite(target?.y))return false;
      target={x:Math.min(1200,Math.max(0,target.x)),y:Math.min(840,Math.max(0,target.y))};
    }
    if(!ids.length){
      const k=s.selected;
      if(!site(k)||s.owners[k]!==0||s.dispatch[k]||s.troops[k]<2||target===null||target===k)return false;
      const count=Math.floor(s.troops[k]/2);
      march(s,k,target,count);
      note(s,lands[k]+'派出 '+count+' 队，前往'+(foe?names[foe.owner]+'军阵':site(target)?lands[target]:'指定位置')+'。');
    }else{
      const chosen=s.columns.filter(c=>!c.owner&&ids.includes(c.id));
      if(!chosen.length)return false;
      for(const c of chosen){c.target=target;c.retreat=target===null?0:1.5;c.fireAt=null;}
    }
    if(foe)revoke(s,foe.owner);
    if(site(target)&&s.owners[target])revoke(s,s.owners[target]);
    s.menu=null;
    return true;
  }
  function occupy(s,k,i){
    s.owners[k]=i;s.troops[k]=0;s.wounds[k]=0;
    s.closed[k]=6;s.fort[k]=0;s.training[k]=0;s.pop[k]=Math.max(0,s.pop[k]-1);
    const j=caps.indexOf(k);
    let detail='';
    if(j>=0&&s.nations[j].alive){
      s.siege[j]=j===i?null:12;
      detail=j===i?'议会获救。':'议会失守，12 秒内可夺回。';
      if(j!==i)s.nations[j].sign=0;
    }
    note(s,names[i]+'夺取'+lands[k]+'。'+detail);
  }
  function garrison(s,c,k){
    // 合并剩余生命值再折算编制，避免两支残部合流凭空恢复成满编。
    const hp=s.troops[k]*100-s.wounds[k]+c.hp;
    s.troops[k]=Math.ceil(hp/100);s.wounds[k]=100*s.troops[k]-hp;
    c.hp=0;
  }
  function closest(s,origin,i,range){
    let result=null;
    for(const c of s.columns){
      if(!hostile(s,i,c.owner))continue;
      const d=dist(origin,c);
      if(d<range){range=d;result=c;}
    }
    return result;
  }
  /* 落雷沿用战争和外交中的敌对判定。驻军编制与伤口折算回实际生命后扣减，
     即使驻军全灭也须地面部队抵达才能接管据点，法术本身不改变领土。 */
  function lightning(s,field){
    let hits=0,damage=0;
    for(const c of s.columns){
      if(!hostile(s,0,c.owner)||!window.MuMagic.inside(field,c))continue;
      const amount=Math.min(c.hp,field.power);
      hits++;damage+=amount;c.hp-=amount;
    }
    s.columns=s.columns.filter(c=>c.hp>0);
    for(let k=0;k<points.length;k++){
      if(!s.troops[k]||!hostile(s,0,s.owners[k])||!window.MuMagic.inside(field,points[k]))continue;
      const hp=s.troops[k]*100-s.wounds[k],amount=Math.min(hp,field.power);
      hits++;damage+=amount;
      s.troops[k]=Math.ceil((hp-amount)/100);
      s.wounds[k]=100*s.troops[k]-(hp-amount);
    }
    return {hits,damage};
  }
  /* 同一时间片先收集双方火力，再统一扣血。开火不锁死移动，临时改道能主动脱离。 */
  function fight(s,dt){
    const hurt=points.map(()=>0), attackers=points.map(()=>[]);
    const mobile=new Map();
    const hit=(c,amount)=>mobile.set(c,(mobile.get(c)||0)+amount*dt);
    for(const c of s.columns){
      // 追击记录敌方番号，每个物理步更新落点。对方入城、被击溃或达成停战后停止追击。
      if(c.target?.enemy!=null){
        const foe=s.columns.find(v=>v.id===c.target.enemy&&hostile(s,c.owner,v.owner));
        c.target=foe?{enemy:foe.id,x:foe.x,y:foe.y}:null;
      }
      const n=s.nations[c.owner], k=site(c.target)?c.target:-1, goal=k>=0?points[k]:c.target;
      const focus=c.target?.enemy!=null?s.columns.find(v=>v.id===c.target.enemy):null;
      const enemy=focus&&dist(c,focus)<67?focus:closest(s,c,c.owner,67);
      const siege=k>=0&&hostile(s,c.owner,s.owners[k]);
      c.retreat=decay(c.retreat,dt);
      if(goal&&(!enemy||c.retreat)){
        const d=dist(c,goal), stop=siege?42:0;
        const rate=c.owner===0?window.MuMagic.factor(s,2,c):1;
        const step=Math.min(Math.max(0,d-stop),60*(1+0.15*has(n,5))*dt*rate);
        if(d>0){c.x+=(goal.x-c.x)*step/d;c.y+=(goal.y-c.y)*step/d;}
        if(d-step<1&&k<0)c.target=null;
      }
      c.fireAt=null;
      const power=(9+10*units(c))*(1+0.15*has(n,3)+(n.crafts>=10 ? .1 : 0)+(n.crafts>=15 ? .1 : 0))*(n.food>0?1:.55);
      if(enemy&&dist(c,enemy)<70){
        hit(enemy,power); c.fireAt={x:enemy.x,y:enemy.y};
      }else if(siege&&dist(c,goal)<=53){
        hurt[k]+=power*dt;attackers[k].push(c);c.fireAt={x:goal.x,y:goal.y};
      }
    }
    // 保存本步防守方锁定的部队编号，画面即可按真实交战关系绘制还击。
    s.defenders??=points.map(()=>0);
    for(let k=0;k<points.length;k++){
      const i=s.owners[k], n=s.nations[i];
      const enemy=closest(s,points[k],i,70+12*has(n,2));
      s.defenders[k]=s.troops[k]&&enemy?enemy.id:0;
      if(enemy&&s.troops[k]>0)hit(enemy,(5+6*s.troops[k]+(s.fort[k]?7:0))*(n.food>0?1:.6));
    }
    for(const [c,damage] of mobile)c.hp-=damage*(c.owner===0?window.MuMagic.factor(s,0,c):1);
    for(let k=0;k<hurt.length;k++){
      if(!hurt[k])continue;
      const n=s.nations[s.owners[k]];
      const armor=s.fort[k]?1.6+.2*has(n,4)+(n.crafts>=11 ? .2 : 0):1;
      const ward=s.owners[k]===0?window.MuMagic.factor(s,0,points[k]):1;
      const hp=Math.max(0,s.troops[k]*100-s.wounds[k]-hurt[k]*ward/armor);
      s.troops[k]=Math.ceil(hp/100);s.wounds[k]=s.troops[k]*100-hp;
      const lead=attackers[k].find(c=>c.hp>0);
      if(!hp&&lead){occupy(s,k,lead.owner);garrison(s,lead,k);}
    }
    for(const c of s.columns){
      if(c.hp<=0)continue;
      if(site(c.target)&&s.owners[c.target]===c.owner&&dist(c,points[c.target])<9)garrison(s,c,c.target);
      else if(c.target===null){
        // 仅静止且同阵营的部队合并，行军中仍能分别改道。
        const leader=s.columns.find(x=>x.id<c.id&&x.hp>0&&x.owner===c.owner&&x.target===null&&dist(x,c)<16);
        if(leader){leader.hp+=c.hp;leader.max+=c.max;c.hp=0;}
      }
    }
    s.columns=s.columns.filter(c=>c.hp>0);
  }
  /* 电脑与玩家共用征募、训练、行军、伤害与科研。被围后优先救援首府。 */
  function computer(s,i){
    const n=s.nations[i], ids=owned(s,i), now=s.elapsed;
    if(!ids.length)return;
    const options=missing(n);
    if(options.length&&!n.labs.length&&n.sand>=4){
      n.sand-=4;n.labs.push({name:options[((s.seed>>>0)+i+n.orders)%options.length],left:18});
    }
    if(peaceful(s,n))return;
    const home=caps[i], defend=s.owners[home]!==i||s.columns.some(c=>c.owner!==i&&dist(c,points[home])<210);
    if(now>=n.muster){
      const posts=ids.filter(k=>!s.training[k]&&!s.closed[k]&&s.troops[k]<9);
      if(posts.length&&n.food>=6&&n.sand>=2){
        const k=defend&&posts.includes(home)?home:posts[(i+n.orders)%posts.length];
        train(s,k);
      }
      n.muster=now+14;
    }
    if(now<n.attackAt)return;
    const from=ids.filter(k=>s.troops[k]>=3&&(!defend||k!==home)).sort((a,b)=>s.troops[b]-s.troops[a])[0];
    if(from===undefined){n.attackAt=now+2;return;}
    const targets=owned(s,0);
    if(!targets.length)return;
    const score=k=>dist(points[k],points[from])/140+s.troops[k]+(s.fort[k]?3:0)-(k===3?2:0);
    targets.sort((a,b)=>score(a)-score(b));
    // 初次接敌先争夺外围产地；被主动宣战或家园受威胁时优先反击。
    const probe=now<76&&n.hostile<=now;
    const target=defend?home:(probe?targets.find(k=>k!==3):null)??targets[0];
    march(s,from,target,s.troops[from]-1);
    n.orders++;n.attackAt=now+(defend?5:21+i);
    note(s,n.name+'从'+lands[from]+'出兵，目标'+lands[target]+'。');
  }
  function mergeBlock(s,i){
    const n=s.nations[i];
    if(n.sign)return '已签约，'+secs(n.sign)+'后合并';
    if(s.siege[0]!==null||s.siege[i]!==null)return '议会失守，先收复议会';
    if(aided(s,n)<2)return '先援粮两次，当前 '+aided(s,n)+'/2';
    if(s.countdown===null&&!s.nations[0].tech.some(t=>!n.tech.includes(t)))return '需补足对方一项前沿，倒计时内免除';
    return '';
  }
  function absorb(s,i,j,peace){
    const old=s.nations[i],n=s.nations[j];
    old.alive=false;s.siege[i]=null;
    for(const k of owned(s,i)){
      s.owners[k]=j;
      // 兼并也能解围。原占领军消失后，本国议会当场恢复；第三国领土则由新占领者重新计时。
      const seat=caps.indexOf(k);
      if(seat>=0&&s.nations[seat].alive){
        s.siege[seat]=seat===j?null:12;
        if(seat===j)note(s,lands[k]+'随领土交接收复，议会获救。');
      }
    }
    for(const c of s.columns)if(c.owner===i){c.owner=j;c.target=null;c.fireAt=null;}
    n.food+=old.food;n.sand+=old.sand;
    if(peace){
      n.tech=union(n.tech,old.tech);n.crafts=Math.max(n.crafts,old.crafts);
      n.labs=n.labs.filter(l=>!n.tech.includes(l.name));
    }else n.archives=union(n.archives,old.tech);
    note(s,old.name+(peace?'通过共同宪章，携成果并入':'议会陷落，领地并入')+n.name+'。');
  }
  function lose(s,title,reason){
    s.result={won:false,title,reason};note(s,title+'。'+reason);
  }
  function rank(score){
    return score===10000?'满分':score>=8500?'优良':score>=7000?'及格':'勉强及格';
  }
  function supplied(s,i){
    const n=s.nations[i],e=economy(s,i);
    if(!n.food||!n.sand){e.army=0;e.people=0;}
    return e;
  }
  /* 同一秒只采一次全境兵力，合并前后保持连续。达成两条路线也只计一次分。 */
  function win(s,title){
    const n=s.nations[0],e=supplied(s,0);
    const count=s.armyHistory.length;
    const troops=count?Math.min(e.army,sum(s.armyHistory)/count):e.army;
    const nodes=n.crafts+n.tech.length+1;
    const stock=Math.min(n.food/e.grain,n.sand/e.dust);
    const show=x=>Number(x.toFixed(2));
    const parts=[
      ['部队 '+show(troops)+'/20',1000*clamp(troops/20)],
      ['科技 '+nodes+'/22',1000*clamp(nodes/22)],
      ['人口 '+e.people+'/108',500*clamp(e.people/108)],
      ['工业 '+e.works+'/10',500*clamp(e.works/10)],
      ['储备 '+show(stock)+'/30 秒',500*clamp(stock/30)],
      ['速度 '+secs(s.elapsed),500*clamp(1-(s.elapsed-180)/150)]
    ];
    const raw=Math.floor(6000+sum(parts.map(p=>p[1]))+1e-7);
    const limited=troops<10||e.people<54,score=Math.min(raw,limited?8499:10000);
    s.choose=false;
    s.result={won:true,title,score,rank:rank(score),lines:['达成结局 +6000',
      ...parts.map(([key,v])=>key+'  +'+show(v)),
      '原始 '+raw+' 分'+(limited?'，'+(troops<10?'军力':'人口')+'不足目标一半，最高 8499 分。':'。')+'实得 '+score+' 分。'],
      reason:title===endings[0]?'轨道补给与人员返航成功，穆大陆开启了稳定的太空往返。':'议会完成碎晶威慑验证。技术封存，世界不必经历第二次玉碎。'};
    note(s,title+'，实得 '+score+' 分。');
  }
  function resolve(s,dt){
    for(const i of living(s)){
      if(s.siege[i]!==null)s.siege[i]=decay(s.siege[i],dt);
      if(s.siege[i]!==null||s.siege[0]!==null)s.nations[i].sign=0;
    }
    if(s.siege[0]===0){lose(s,'河谷议会陷落','河西营失守 12 秒。及时派出援军，或先巩固首府。');return;}
    for(const i of living(s).slice(1)){
      const n=s.nations[i];
      if(s.siege[i]===0)absorb(s,i,s.owners[caps[i]],false);
      else if(n.sign&&!(n.sign=decay(n.sign,dt)))absorb(s,i,0,true);
    }
    const alive=living(s);
    if(s.elapsed+1e-7>=s.sampleAt){
      s.sampleAt++;
      s.armyHistory.push(sum(alive.map(i=>supplied(s,i).army)));
      if(s.armyHistory.length>18)s.armyHistory.shift();
    }
    // 同帧完成合并或征服优先于归零。统一可先于科研，期间没有独立对手。
    if(alive.length===1){
      s.countdown=null;
      const routes=s.nations[0].projects;
      if(routes.length===2){s.choose=true;note(s,'两项工程均已完成，请选择文明尾声。');}
      else if(routes.length===1)win(s,routes[0]);
    }else if(s.countdown!==null){
      if(!(s.countdown=decay(s.countdown,dt)))lose(s,'行星毁灭','倒计时结束时仍有独立政体。同盟无法替代统一。');
    }else if(alive.every(i=>s.nations[i].tech.length===6)){
      s.countdown=180;note(s,'各国前沿全部到顶！统一可停止 180 秒毁灭倒计时。');
    }
  }
  function tick(s,dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    // 限制单步位移以免加速播放或卡顿时穿过射程。拆分不改变总游戏时长。
    while(dt>1e-9&&!s.result&&!s.choose){
      const d=Math.min(1/30,dt);dt-=d;s.elapsed+=d;
      for(const i of living(s)){
        if(i)computer(s,i);
        production(s,i,d);
      }
      for(let k=0;k<points.length;k++){
        s.dispatch[k]=decay(s.dispatch[k],d);s.fort[k]=decay(s.fort[k],d);s.closed[k]=decay(s.closed[k],d);
        const rate=s.training[k]&&s.owners[k]===0?window.MuMagic.factor(s,2,points[k]):1;
        if(s.training[k]&&!(s.training[k]=decay(s.training[k],d*rate))){
          s.troops[k]+=3;
          if(!s.owners[k])note(s,lands[k]+'训练完成，驻军 +3。');
        }
      }
      fight(s,d);resolve(s,d);
      window.MuMagic.tick(s,d);
    }
  }
  const labText=n=>n.labs.map(l=>l.name+' '+secs(l.left)).join('、')||'两院空闲';
  function options(s,k){
    const list=[],i=s.owners[k],n=s.nations[0],other=s.nations[i];
    const add=(key,label,hint,blocked,run)=>list.push({key,label,hint:blocked||hint,disabled:!!blocked,run});
    if(s.result)return list;
    if(s.choose){
      endings.forEach((name,j)=>add('ending'+j,name,'选定尾声，结算评分','',()=>win(s,name)));
      return list;
    }
    if(i===0&&s.menu===k){
      for(const t of n.tech.length===6?endings:missing(n)){
        const idx=fields.indexOf(t),archived=n.archives.includes(t);
        const cost=idx===-1?8:archived?1:4,time=idx===-1?39:archived?6:18;
        const desc=idx>=0?effects[idx]:t===endings[0]?'轨道补给与返航':'完成技术验证，无需使用';
        const blocked=n.projects.includes(t)?'工程已完成':n.labs.some(l=>l.name===t)?'正在研究':
          n.labs.length>=2?'两院均忙':n.sand<cost?'需要 '+cost+' 砂':'';
        add(idx<0?'project'+endings.indexOf(t):'field'+idx,(archived?'复核':'')+t,
          cost+' 砂 · '+time+' 秒 · '+desc,blocked,()=>{
            n.sand-=cost;n.labs.push({name:t,left:time,site:k});note(s,t+'立项，需 '+time+' 秒。');
          });
      }
      add('back','返回领地','查看军备与驻防','',()=>{});
      return list;
    }
    if(!i){
      add('lab','研究院',labText(n)+' · 选择研究','',()=>{s.menu=k;});
      add('recruit','征召三队','6 粮、2 砂 · 5 秒',s.training[k]?'训练剩 '+secs(s.training[k]):s.closed[k]?'工坊复工还需 '+secs(s.closed[k]):
        n.food<6||n.sand<2?'需要 6 粮、2 砂':'',()=>{train(s,k);note(s,lands[k]+'开始训练。');});
      add('fort','加固驻防','4 砂 · 20 秒内增强城防与反击',s.fort[k]?'加固剩 '+secs(s.fort[k]):n.sand<4?'需要 4 砂':'',()=>{
        n.sand-=4;s.fort[k]=20;note(s,lands[k]+'架起盾车。');
      });
      const next=crafts.slice(n.crafts-7,n.crafts-5);
      add('craft','改进军械','6 砂 · 6 秒 · '+next.join('、'),n.upgrade?'改进剩 '+secs(n.upgrade):!next.length?'分晶术 15 项齐备':n.sand<6?'需要 6 砂':'',()=>{
        n.upgrade=6;n.sand-=6;note(s,'开始改进'+next.join('、')+'。');
      });
      return list;
    }
    const from=near[k].filter(a=>!s.owners[a]&&s.troops[a]>1).sort((a,b)=>s.troops[b]-s.troops[a])[0];
    const far='相邻己方驻军至少需要 2 队';
    add('attack','邻军进攻',from===undefined?far:lands[from]+'派 '+Math.floor(s.troops[from]/2)+' 队，立即断交',from===undefined?far:s.dispatch[from]?'正在出兵':'',()=>{
      revoke(s,i);march(s,from,k,Math.floor(s.troops[from]/2));note(s,lands[from]+'进军'+lands[k]+'。');
    });
    add('aid','援助粮食','6 粮 · 已送 '+aided(s,other)+'/2 批，停战 65 秒',
      other.sign?'正在办理合并':other.hostile>s.elapsed?'交战冷却 '+secs(other.hostile-s.elapsed):other.lastAid+24>s.elapsed+1e-7?'下批可送 '+secs(other.lastAid+24-s.elapsed):n.food<6?'需要 6 粮':'',()=>{
        n.food-=6;other.food+=6;other.aid=Math.min(2,aided(s,other)+1);other.lastAid=s.elapsed;
        note(s,'援助'+other.name+' '+other.aid+'/2 批。'+(other.aid===2?'可查看合并条件。':'24 秒后可再援。'));
      });
    const left=living(s).filter(j=>j&&j!==i&&!s.nations[j].sign);
    const tech=new Set(living(s).filter(j=>!left.includes(j)).flatMap(j=>s.nations[j].tech));
    const risk=!left.length?'统一停表':s.countdown!==null?'倒计时继续':tech.size===6&&left.every(j=>s.nations[j].tech.length===6)?'启动倒计时':'保留独立议会';
    add('merge','签署合并书','12 秒后余 '+(left.length+1)+' 国，前沿 '+tech.size+'/6，'+risk,mergeBlock(s,i),()=>{
      other.sign=12;note(s,other.name+'同意合并，12 秒内守住双方议会。');
    });
    add('ally','缔结同盟','长期停战，保留独立议会',other.sign?'正在办理合并':other.ally?'已经结盟':!aided(s,other)?'须先援助一批粮食':'',()=>{
      other.ally=true;note(s,'与'+other.name+'结盟，两国仍保留独立议会。');
    });
    const t=missing(n).find(x=>other.tech.includes(x));
    add('steal','夺取档案','2 砂 · '+t+'复核 6 秒，须守住'+lands[from]+'。断交',
      !t?'没有新成果':from===undefined?far:n.labs.length>=2?'两院均忙':n.sand<2?'需要 2 砂':'',()=>{
        n.sand-=2;n.labs.push({name:t,left:6,guard:from});revoke(s,i);
        note(s,'取得'+t+'档案，守住'+lands[from]+' 6 秒。');
      });
    return list;
  }
  function act(s,k,key){
    if(!site(k))return false;
    const opt=options(s,k).find(a=>a.key===key);
    if(!opt||opt.disabled)return false;
    s.menu=null;opt.run();return true;
  }
  function view(s,k){
    if(!site(k))k=s.selected;
    const n=s.nations[0],i=s.owners[k],alive=living(s),seat=caps.indexOf(k);
    const council=seat>=0&&s.nations[seat].alive?(s.siege[seat]===null?' · 议会':' · 易主 '+secs(s.siege[seat])):'';
    const goal=s.choose?'两项工程已成，选择文明尾声。':s.siege[0]!==null?'议会告急！'+secs(s.siege[0])+'内夺回河西营。':
      alive.length===1?'政体统一，'+(n.tech.length<6?'研究院补齐六项前沿。':'研究院完成任一终局工程。'):
      (s.countdown!==null?'行星毁灭剩 '+secs(s.countdown)+'。':'')+'余 '+alive.length+' 国，合并或占领议会 12 秒。'+(n.projects.length?'工程已成。':'');
    return {
      objective:goal,progress:s.result?.won?1:(3-alive.length)*.3+(n.tech.length-2)*.05+(n.projects.length ? .2 : 0),
      stats:[['部队',economy(s,0).army],['粮食',Math.floor(n.food)],['晶砂',Math.floor(n.sand)],['前沿',n.tech.length+'/6'],['工艺',n.crafts+'/15'],['倒计时',s.countdown===null?'未启动':secs(s.countdown)]],
      title:s.choose?'选择尾声':s.menu===k?'研究院 · '+n.labs.length+'/2':lands[k]+' · '+names[i]+council,
      info:(s.menu===k?'已掌握 '+n.tech.join('、'):'驻军 '+s.troops[k]+' · 人口 '+s.pop[k]+(s.fort[k]?' · 驻防 '+secs(s.fort[k]):''))+'。'+labText(n),
      actions:options(s,k).map(({key,label,hint,disabled})=>({key,label,hint,disabled})),
      nations:alive.map(j=>{
        const a=s.nations[j],e=economy(s,j);
        const status=!j?'我方':a.sign?'合并 '+secs(a.sign):a.ally?'同盟':aided(s,a)?'停战 '+secs(a.lastAid+truceSeconds-s.elapsed):'独立';
        return a.name+' · '+status+' · '+e.army+' 队 · '+a.tech.length+'/6 前沿 · 议会在'+lands[caps[j]];
      }),
      brief:[
        '选己方据点后右键目标派一半驻军。在途部队右键敌军可追击，右键地面可改道或合兵，进入友方据点自动增援。靠近敌军自动交火，进攻据点须指定目标。',
        '工坊持续产粮产砂。可同时在多城征召，每 5 秒训练 3 队。敌军在 30 秒后主动出兵，先夺外围；受到挑衅会立即回击。夺城会使工坊停产 6 秒。守住河西营，议会连续失守 12 秒即被征服。',
        '点外国两次援粮，间隔至少 24 秒，停战期 65 秒。签署合并书 12 秒后统一，需补足对方新技术，毁灭倒计时内免除该条件。同盟仅停战。派兵进攻和夺档会断交。',
        '两院各容纳一项 18 秒研究，档案复核需 6 秒。六项前沿齐全后可用 39 秒完成星辰大海或终极威慑。各国均达上限时启动 180 秒毁灭倒计时，统一停表。',
        '统一并完成工程计 6000 分。20 队及 22 项科技各值 1000；108 人、10 工坊、30 秒储备、180 秒内完成各值 500。军力取近 18 秒均值与当前较低者，军力或人口不足目标一半最高 8499。'
      ]
    };
  }
  window.MuFinal={create,view,act,order,tick,lightning};
})();
