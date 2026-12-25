/* 弥光只读取当前战局。重载、改道和失去据点后重新判断，提示不修改玩家命令。 */
(() => {
  'use strict';
  const hint=(title,text,site=null,cmd=null)=>({title,text,site,cmd});
  const seconds=t=>Math.max(1,Math.ceil(t-1e-7))+'秒';
  const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const place=k=>window.MuFront.lands[k];
  const pos=k=>window.MuFront.points[k];
  const ready=(s,i)=>s.magic?.cd[i]===0&&s.magic.mana>=window.MuMagic.spells[i].cost;
  const cast=(s,i,p)=>s.magic?.fields.some(f=>f.i===i&&f.left>0&&range(f,p)<=f.radius);
  const spell=(i,title,text,k=null)=>hint(title,text,k,'spell:'+i);
  const movingTo=(u,k)=>!u.down&&u.path.length>0&&
    (u.dest===k||range(u.path[u.path.length-1],pos(k))<46);
  const select=(s,i)=>s.selected===i&&s.group?.length===1?null:'team:'+i;

  function combat(s,critical){
    const squad=s.squads.find(u=>!u.down&&u.target!==null&&(!critical||u.hp<u.max*.4));
    if(!squad)return null;
    const enemy=s.enemies[squad.target];
    if(ready(s,0)&&!cast(s,0,squad)&&(critical||!s.castCount?.[0])){
      return spell(0,'保护运输队','按 Q，再左键点'+squad.name+'脚下。晶壁阵能减伤8秒。');
    }
    if(enemy&&!enemy.down&&ready(s,1)){
      return spell(1,'击退追兵','按 W，再左键点'+enemy.name+'，让落雷击中范围内的敌军。');
    }
    if(!critical)return null;
    const j=s.squads.indexOf(squad);
    if(squad.dest===3)return hint('撤回休整',squad.name+'正撤向河西营。脱战4秒后自动恢复。',3);
    if(s.chapter===2&&s.works.some((w,i)=>w.tested&&squad.at===window.MuFront.works[i].to)){
      return hint('支援工坊','保留工坊守军。可派空闲队右键'+place(squad.at)+'增援，别调走其他守军。',squad.at);
    }
    return hint('撤回休整','按 '+(j+1)+' 选'+squad.name+'，右键河西营撤退。脱战后自动回血。',3,select(s,j));
  }

  function front(s){
    const F=window.MuFront, first=s.chapter===1, teams=s.squads, loads=s.cargo;
    const held=k=>F.held(s,k);
    const dock=held(7)?7:held(8)?8:null;
    const guard=u=>!first&&F.works.some((w,i)=>s.cargo[i].done&&u.at===w.to&&
      !teams.some(v=>v!==u&&!v.down&&v.at===w.to));
    const empty=(u,j)=>!u.down&&F.item(s,j)<0;
    /* 工坊只剩一队时不抽人。移动中的接货队同样已经有任务，避免连续改派。 */
    function reserve(k){
      return teams.map((u,j)=>({u,j})).filter(({u,j})=>empty(u,j)&&!guard(u)&&
        !loads.some(c=>!c.done&&c.carrier===null&&movingTo(u,c.at)))
        .sort((a,b)=>range(a.u,pos(k))-range(b.u,pos(k)))[0]?.j;
    }
    function fetchCargo(i,dropped){
      const c=loads[i],k=c.at;
      if(c.done||c.carrier!==null||teams.some((u,j)=>empty(u,j)&&movingTo(u,k)))return null;
      const j=reserve(k);
      if(j===undefined)return null;
      const name=F.label(s,i);
      const msg='按 '+(j+1)+' 选'+teams[j].name+'，右键'+place(k)+'自动取'+name+'。';
      return hint(dropped?'捡回掉落物':i===3?'领取课本':first?'领取南村刻版':'取托架档案',msg,k,
        s.selected===j?'deliver:'+i:'team:'+j);
    }
    function deliver(i){
      const c=loads[i],j=c.carrier;
      if(c.done||j===null)return null;
      const u=teams[j];
      if(movingTo(u,c.to)||(first&&i===3&&movingTo(u,9)))return null;
      if(first&&i===2&&!s.ferry&&s.sand>0&&dock===null){
        if(teams.some(v=>movingTo(v,7)||movingTo(v,8)))return null;
        return hint('顺路开渡','按 '+(j+1)+' 选'+u.name+'，先右键西渡口接应四人，再送南村刻版。',7,
          s.selected===j&&s.group?.length===1?'site:7':'team:'+j);
      }
      const name=F.label(s,i);
      if(first&&i===0)return hint('护送矿车','按 '+(j+1)+' 选'+u.name+'，右键北领城。也可点右侧「矿车」直接派队。',2,'deliver:0');
      if(first&&i===3)return hint('送出课本','按 '+(j+1)+' 选'+u.name+'，右键松桥村或南校，送达任一处即可。',5,'deliver:3');
      return hint(first?'送'+name:'护送档案','按 '+(j+1)+' 选'+u.name+'，右键'+place(c.to)+'送'+name+'。',c.to,'deliver:'+i);
    }
    const down=teams.filter(u=>u.down).sort((a,b)=>a.down-b.down)[0];
    const recover=()=>hint('等待重整',down.name+'将在'+seconds(down.down)+'后回到河西营，恢复后再派队。',3);
    if(teams.every(u=>u.down))return recover();
    if(first&&!s.signal&&F.count(s)===13)return hint('点燃火门','点右侧「点燃十三火门」，河西营就能领取课本。',3,'signal');
    if(first&&!s.ferry&&s.sand&&dock!==null)return hint('接应四人','现在点「接应渡口四人」，花1车晶砂开渡，再去南校。',dock,'boat');
    const rescue=combat(s,true);
    if(rescue)return rescue;
    // 已开始撤退时先让残兵恢复，避免敌人刚离开射程就催同一队回头。
    const tired=teams.find(u=>!u.down&&u.hp<u.max*.6&&(movingTo(u,3)||u.at===3));
    if(tired)return hint('撤回休整',tired.name+'先在河西营恢复。脱战4秒后自动回血，再继续任务。',3);
    for(const [i,c] of loads.entries()){
      const home=first?[0,6,6,3][i]:F.works[i].src;
      if(c.at!==home||down){
        const pickup=fetchCargo(i,true);
        if(pickup)return pickup;
      }
    }
    if(first){
      if(s.signal){
        const book=fetchCargo(3,false)||deliver(3);
        if(book)return book;
      }else{
        const job=deliver(0)||deliver(1)||fetchCargo(2,false)||deliver(2)||fetchCargo(0,false)||fetchCargo(1,false);
        if(job)return job;
        if(!s.ferry){
          if(held(7)&&held(8))return hint('同时守两岸','两队留在东西渡口，再守'+seconds(s.ferryTime-s.ferryProgress)+'即可开渡。',7);
          const k=held(7)?8:7;
          const j=reserve(k);
          if(j!==undefined&&!teams.some(u=>movingTo(u,k))){
            return hint('接应渡口','按 '+(j+1)+' 选'+teams[j].name+'，右键'+place(k)+(s.sand?'。抵达后点接应。':'，两岸各留一队守8秒。'),k,select(s,j));
          }
        }
      }
    }else{
      for(const [i,w] of F.works.entries()){
        const state=F.workshopStatus(s,i);
        if(state==='可公开')return hint('公开工艺','点「'+w.name+'」再点「公开工艺」，留队驻守'+place(w.to)+'。',w.to,'work:'+i);
        if(state==='可试制')return hint('试制'+w.name,'点右侧「'+w.name+'」，根据现场现象选择工艺。队伍留在原地。',w.to,'work:'+i);
      }
      const job=fetchCargo(2,false)||deliver(0)||deliver(1)||deliver(2)||fetchCargo(0,false)||fetchCargo(1,false);
      if(job)return job;
      for(const [i,w] of F.works.entries()){
        if(!loads[i].done||held(w.to)||teams.some(u=>movingTo(u,w.to)))continue;
        const j=reserve(w.to);
        if(j!==undefined)return hint('补回驻军','按 '+(j+1)+' 选'+teams[j].name+'，右键'+place(w.to)+'驻守，别调走其他工坊守军。',w.to,select(s,j));
      }
      if(s.works.every(w=>w.open)&&F.works.every(w=>held(w.to))){
        return combat(s,false)||hint('守住三座工坊','三处各留一队，再守'+seconds(s.holdTime-s.hold)+'即可通关。不要全选调兵。');
      }
      for(const [i,a] of s.works.entries()){
        const w=F.works[i],k=w.to;
        if(!loads[i].done||a.open||!held(k))continue;
        const need=w.need.find(t=>!s.tech.includes(t));
        if(need!==undefined&&![3,4,5,6].includes(s.study)){
          return hint('调整研究','点「营地研究」，选「'+F.tech[need][0]+'」。让守军留在'+place(k)+'。',k,'tech');
        }
        if(a.tested&&ready(s,2)&&!cast(s,2,pos(k)))return spell(2,'加速验收','按 E，再左键点'+place(k)+'。共鸣场加快验收，守军别离开。',k);
      }
    }
    const fight=combat(s,false);
    if(fight)return fight;
    if(down)return recover();
    const runner=teams.find(u=>u.path.length&&!u.down);
    if(runner){
      if(ready(s,2)&&!s.castCount?.[2]&&!cast(s,2,runner))return spell(2,'加速行军','按 E，再左键点'+runner.name+'前方的路面。穿过共鸣场可加速。');
      return hint('护送途中',runner.name+'正在行军。靠近目标自动交接，途中可右键改道。',runner.dest);
    }
    if(!first){
      const i=s.works.findIndex(a=>a.tested&&!a.open);
      if(i>=0)return hint('保持驻守',place(F.works[i].to)+'还需验收'+seconds(s.acceptTime-s.works[i].age)+'。别离开，完成后点工坊公开。',F.works[i].to);
      const lock=s.works.findIndex(a=>a.lock);
      if(lock>=0)return hint('准备再试',seconds(s.works[lock].lock)+'后再点「'+F.works[lock].name+'」试制。请留队驻守。',F.works[lock].to);
      if(s.study!==null)return hint('等待研究','本营正研究「'+F.tech[s.study][0]+'」。留队守工坊，完成后点试制。',null,'tech');
    }
    return hint('检查运输','点右侧尚未送达的任务。空队先取件，接货后再点一次送出。');
  }

  /* 第三战只高亮当前面板真正可点的命令。外交意图通过已援粮或正在交战判断。 */
  function final(s){
    const home=s.nations[0],here=s.selected,cap=[3,2,9];
    const foreign=[1,2].filter(i=>s.nations[i].alive);
    const options=k=>window.MuFinal.view(s,k).actions;
    const usable=(k,key)=>options(k).some(a=>a.key===key&&!a.disabled);
    const action=(title,text,k,key)=>hint(title,text,k,k===here&&usable(k,key)?'act:'+key:null);
    const own=s.owners.flatMap((v,k)=>v===0?[k]:[]);
    const forces=s.columns.filter(c=>!c.owner);
    const warning=s.countdown===null?'':'剩'+seconds(s.countdown)+'，';
    const at=own.includes(here)?here:3;
    if(s.choose)return action('选择尾声','两项工程均已完成。点「星辰大海」或「终极威慑」结算。',here,'ending0');
    if(s.siege[0]!==null){
      const source=own.filter(k=>s.troops[k]>1).sort((a,b)=>range(pos(a),pos(3))-range(pos(b),pos(3)))[0];
      const step=source===undefined?'选野战军':'点'+place(source);
      return hint('抢回河西营','还剩'+seconds(s.siege[0])+'！'+step+'，右键河西营反攻，夺回才能保住议会。',3);
    }
    const taken=foreign.find(i=>s.siege[i]!==null&&!s.owners[cap[i]]);
    if(taken){
      const k=cap[taken];
      if(ready(s,0)&&!cast(s,0,pos(k)))return spell(0,'守住议会','按 Q 再左键点'+place(k)+'保护守军。守住'+seconds(s.siege[taken])+'即可接管。',k);
      return action('守住议会','守住'+place(k)+'剩余'+seconds(s.siege[taken])+'。点邻近己方城，右键这里增援。',k,'fort');
    }
    const threat=own.find(k=>s.defenders?.[k]);
    if(threat!==undefined){
      if(ready(s,1))return spell(1,'击退攻城军','按 W，再左键点正在进攻'+place(threat)+'的敌军。',threat);
      if(ready(s,0)&&!cast(s,0,pos(threat)))return spell(0,'保护驻军','按 Q，再左键点'+place(threat)+'，让驻军减伤8秒。',threat);
      if(usable(threat,'fort'))return action('抵御进攻','点'+place(threat)+'，再点「加固驻防」，挡住来敌。',threat,'fort');
    }
    if(s.menu===here){
      const list=options(here);
      const item=list.find(a=>!a.disabled&&a.key!=='back');
      if(item)return item.key.startsWith('project')?
        action('选择工程','点「星辰大海」或「终极威慑」任选其一。'+(foreign.length?'完成后还需统一。':'完成即可通关。'),here,item.key):
        action('选择研究','点「'+item.label+'」。两间研究院可以同时研究两项前沿。',here,item.key);
      return action('返回领地','暂无可立项的工程。点「返回领地」，科研会自行推进。',here,'back');
    }
    if(!foreign.length){
      const job=home.labs.find(l=>l.name==='星辰大海'||l.name==='终极威慑');
      if(job){
        const k=job.site??3;
        if(ready(s,2)&&!cast(s,2,pos(k)))return spell(2,'加速终局工程','按 E，再左键点'+place(k)+'。共鸣场可加速当地工程。',k);
        return hint('完成终局工程','已统一，等待「'+job.name+'」完成即可通关，剩余约'+seconds(job.left)+'。',k);
      }
      if(home.tech.length===6)return action('启动终局工程','点'+place(at)+'的「研究院」，任选航天或威慑工程，完成即可通关。',at,'lab');
    }
    const readyToMerge=foreign.find(i=>usable(cap[i],'merge'));
    if(readyToMerge){
      const k=cap[readyToMerge];
      return action('签署合并书',warning+'点'+place(k)+'再点「签署合并书」。守住双方议会12秒。',k,'merge');
    }
    if(foreign.length&&foreign.every(i=>s.nations[i].sign)){
      const remaining=Math.max(...foreign.map(i=>s.nations[i].sign));
      return hint('等待合并',warning+'再守'+seconds(remaining)+'即可统一。不要进攻已签约的国家。',3);
    }
    const attacked=forces.find(c=>c.fireAt||Number.isInteger(c.target)&&s.owners[c.target]);
    if(attacked){
      if(attacked.fireAt&&ready(s,1))return spell(1,'支援野战军','按 W，再左键点正在交火的敌方单位。派兵进城才能占领。');
      const k=cap[s.owners[attacked.target]]??cap[foreign[0]];
      return hint('攻下议会','选中野战军，右键'+place(k)+'。占领并守住12秒即可征服。',k);
    }
    if(s.elapsed<14&&foreign.length&&s.troops[3]===2&&!s.training[3]&&!forces.length&&here===3&&usable(3,'recruit')){
      return action('训练第一支军队','点「征召三队」。训练需5秒，选城后右键目标能派出一半驻军。',3,'recruit');
    }
    const next=foreign.find(i=>!s.nations[i].sign&&s.owners[cap[i]]===i&&
      (s.nations[i].aid<2||s.elapsed-s.nations[i].lastAid>=65)&&usable(cap[i],'aid'));
    if(next){
      const k=cap[next],a=s.nations[next];
      return action('争取合并',warning+'点'+place(k)+'「援助粮食」'+(a.aid===1&&s.elapsed-a.lastAid<65?'送第二批，再签署合并书。':'。也可选己方城右键敌方议会进攻。'),k,'aid');
    }
    if(s.training[3]&&ready(s,2)&&!s.castCount?.[2]&&!cast(s,2,pos(3)))return spell(2,'加速征兵','按 E，再左键点河西营，给正在训练的部队提速。',3);
    if(home.tech.length<6&&home.labs.length<2&&home.tech.length+home.labs.length<6&&home.sand>=4){
      return action('研究前沿',warning+'点'+place(at)+'的「研究院」补齐前沿。两院可同时开工。',at,'lab');
    }
    const wait=foreign.find(i=>!s.nations[i].sign&&s.nations[i].aid===1&&s.elapsed-s.nations[i].lastAid<24);
    if(wait){
      const k=cap[wait];
      return hint('准备第二批粮',warning+seconds(s.nations[wait].lastAid+24-s.elapsed)+'后再点'+place(k)+'「援助粮食」，然后签署合并书。',k);
    }
    const signing=foreign.find(i=>s.nations[i].sign);
    if(signing)return hint('守住议会',warning+place(cap[signing])+'将在'+seconds(s.nations[signing].sign)+'后合并，别向签约方出兵。',cap[signing]);
    if(home.labs.length){
      const job=home.labs[0],k=job.site??job.guard??3;
      if(ready(s,2)&&!cast(s,2,pos(k)))return spell(2,'提速研究','按 E，再左键点'+place(k)+'，加速当地研究院。',k);
      return hint('研究进行中','守住'+place(k)+'，等待「'+job.name+'」完成。前沿齐备后再开工程。',k);
    }
    if(foreign.length){
      const k=cap[foreign[0]];
      return hint('统一各国',warning+'选己方城，右键'+place(k)+'出兵。攻占后守住12秒。',k);
    }
    return hint('补足晶砂','等待工坊产砂，再点己方城的「研究院」补齐前沿。',at);
  }
  function next(s){
    if(!s)return hint('选择战役','点第一战进入战场。');
    if(s.result)return s.result.won?hint('战役完成','查看结算后选择下一场战役。'):hint('再试一次','点「重试本战」重新出发。',null,'retry');
    return s.chapter===3?final(s):front(s);
  }
  window.MuHints={next};
})();
