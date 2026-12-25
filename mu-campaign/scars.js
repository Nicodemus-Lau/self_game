/* 主机只存各地的破坏程度和按时间编组的伤员。所有视角共用这份记录，
   镜头离开、重连和快进都不参与结算，也不消耗国策和地形的随机数。 */
(()=>{
'use strict';
const zero=()=>({wall:0,granary:0,forge:0,homes:0,hall:0});
const grade=v=>!v?0:v<25?1:v<50?2:v<75?3:4;
const severity=r=>Math.max(...Object.values(r.damage));
function roll(x){
 x=Math.imul(x^(x>>>16),0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 return ((x^(x>>>16))>>>0)/4294967296;
}
function breach(r){
 // 仅在真实的城墙缺口形成后削弱本地守备，最高降低 18%。
 const v=r?.damage.wall||0;
 return v<50?0:v>=75?.18:.1;
}
function rescue(n,t){
 return n.cast?.magic===4&&t-n.cast.at<14;
}
function odds(n,t){
 return 44+10*n.tech.includes(5)+8*(n.policy===2)+26*rescue(n,t);
}
/* 一个模型代表同区五秒内的一个伤员组，首名伤员的动作与本人结局相符。
   其余人按各自受伤当秒的救治条件判定。每组最多保留三十秒，绝不重复扣兵。 */
function admit(s,r,n,count){
 if(!count)return;
 let q=r.casualties.at(-1);
 if(!q||s.time-q.at>=5){
  const id=r.next++;
  q={id,at:s.time,slot:id%6,side:n.id,retreat:n.id===r.attack?1:-1,duration:30,magic:rescue(n,s.time),fatal:false,lost:0,saved:{}};
  r.casualties.push(q);
 }
 const chance=odds(n,s.time);
 for(let i=0;i<count;i++){
  const lost=roll(r.seed+Math.imul(++r.wounded,0x9e3779b1))*100>=chance;
  if(q.at===s.time&&q.side===n.id&&i===0)q.fatal=lost;
  if(lost)q.lost++;
  else q.saved[n.id]=(q.saved[n.id]||0)+1;
 }
}
/* 只在进攻目标所在地登记破坏。炮击轮换落点，让同一场仗里的粮仓、工坊、
   民居与中枢呈现不同程度的损毁。晶甲与壁垒可以减少来袭的结构损伤。 */
function strike(s,w,f,a,b,lossA,lossB){
 const id=f.to,t=s.time;
 const r=s.scars[id]??={id,seed:(Math.imul(id+1,31337)^w.seed)>>>0,first:t,last:t,
  clashes:0,damage:zero(),peak:zero(),next:0,casualties:[],wounded:0,dead:0,rescued:0,memorial:false};
 if(r.start!==f.at||r.attack!==a.id||r.defense!==b.id){
  r.clashes++;r.start=f.at;r.attack=a.id;r.defense=b.id;
 }
 r.last=t;
 // 与详细地图采用同一条件，旧都即便换了统治者，仍保有城防且可以再次被攻破。
 const age=t-f.at,fort=b.capital===id||r.peak.wall>0;
 const scale=(a.cast?.magic===3&&t-a.cast.at<12?1.28:1)*(b.cast?.magic===2&&t-b.cast.at<14?.7:1)*(b.tech.includes(4)?.93:1);
 const hit=(part,power)=>{
  const before=r.damage[part];
  const value=Math.min(100,before+Math.max(1,Math.round(power*scale)));
  r.damage[part]=value;
  r.peak[part]=Math.max(value,r.peak[part]);
  // 粮仓每跨过一档受损程度才会损失存粮，同档持续受击不重复扣除。
  if(part==='granary')b.food=Math.max(0,b.food-4*(grade(value)-grade(before)));
 };
 if(fort)hit('wall',7+Math.min(3,lossA+lossB));
 const cycle=['homes','forge','granary','homes','hall','forge','granary','homes'];
 const key=cycle[(age+r.seed%8)%8];
 hit(key,(key==='hall'?9:key==='homes'?5:16)+Math.floor(roll(r.seed+t)*10));
 if(age%3===2)hit('homes',2);
 const reverse=(r.next+(r.casualties.at(-1)?.at>t-5?1:0))%2;
 if(reverse){admit(s,r,b,lossB);admit(s,r,a,lossA)}
 else{admit(s,r,a,lossA);admit(s,r,b,lossB)}
}
/* 伤员离开现役后才进入本表。获救者按原政体归队，和平合并时跟随联合体，
   不为已经消亡的政体生成军队。修复按现任管理者的石作技术推进。 */
function tick(s){
 for(const r of Object.values(s.scars)){
  while(r.casualties.length&&s.time-r.casualties[0].at>=r.casualties[0].duration){
   const q=r.casualties.shift();
   r.dead+=q.lost;
   for(const [side,count] of Object.entries(q.saved)){
    r.rescued+=count;
    const own=s.nations[side],n=own.merged>=0?s.nations[own.merged]:own;
    if(n.land)n.army+=Math.max(0,Math.min(count,n.capacity-n.army));
   }
  }
  if(s.time-r.last<8)continue;
  if(!r.memorial&&r.dead&&s.time-r.last>=30)r.memorial=true;
  if(!severity(r))continue;
  const owner=s.nations[s.owners[r.id]];
  const rate=owner?.skills.includes(8)?3:2;
  for(const k of Object.keys(r.damage))r.damage[k]=Math.max(0,r.damage[k]-rate);
 }
}
globalThis.MuScars={grade,severity,odds,breach,strike,tick};
})();
