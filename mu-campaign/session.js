/* 单机存档与联机席位隔离。地图几何永不写入存档或通过网络传送。 */
(()=>{
'use strict';
const soloKey='mu.state.solo.2',legacyKey='mu.state.solo.1',roomKey='mu.state.room.1';
const read=(key,session=false)=>{
 try{return JSON.parse((session?sessionStorage:localStorage).getItem(key))}catch{return null}
};
const write=(key,data,session=false)=>{
 try{(session?sessionStorage:localStorage).setItem(key,JSON.stringify(data));return true}catch{return false}
};
async function fetchData(route,body){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),4500);
 let data,response;
 try{
  response=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:abort.signal,cache:'no-store'});
  data=await response.json();
 }catch{throw Error('无法连接主机，请检查局域网和主机窗口。')}
 finally{clearTimeout(timer)}
 if(!data.ok)throw Object.assign(Error(data.error||'请求未完成'),{status:response.status});
 return data;
}
function create(refresh,warn){
 let generation=0,waiting=false,carry=0,changedAt=0;
 /* 结算记录属于模拟，已读位置属于自己的客户端。联机时其他人确认或
    断线都不影响本机的阅读进度，单人游戏的强制暂停与手动暂停分开。 */
 let reportsRead=0,newsRead=0,manualPause=false;
 const api={
  preview:true,net:null,world:null,s:null,me:0,speed:1,offline:false,
  save,load,open,leave,frame,act,connect,request,fetchData,ackEra,ackNews,
  get linked(){return /^https?:$/.test(location.protocol)},
  seat(){const seat=read(roomKey,true);return seat?{code:seat.code,token:seat.token}:null},
  get live(){return !api.preview&&(!api.net||api.net.started)},
  get n(){return api.s.nations[api.me]},
  get eraEvent(){return api.live&&!api.s.end?api.n.reports?.[reportsRead]??null:null},
  get eraNews(){return api.live&&api.net?api.s.firsts?.[newsRead]??null:null},
  get paused(){return !api.net&&(manualPause||!!api.eraEvent)},
  set paused(value){if(!api.net&&!api.eraEvent)manualPause=!!value},
  get locked(){return !api.live||!!api.s.end||!api.n.land||api.offline},
  get time(){return api.s.time+(api.live&&!api.s.end?(api.net?Math.min(.99,(performance.now()-changedAt)/1000):carry):0)}
 };
 function load(){
  /* 旧世界先按原样读取，继续时再迁移到独立的新存档。 */
  const a=read(soloKey)||read(legacyKey);
  if(!a?.s?.nations?.[a.me]||a.s.owners?.length!==150||!Number.isInteger(a.seed))return null;
  return a;
 }
 function save(){
  if(api.preview||api.net)return;
  /* 仅在存在未读事件时附加本地标记。延用已有 open(seed,me,false,s)
     入口，读档时先剥离标记，保证相同局面始终交给同一份模拟。 */
  const s=api.eraEvent?{...api.s,pendingEra:{reportsRead,speed:api.speed,manualPause}}:api.s;
  if(!write(soloKey,{s,me:api.me,seed:api.world.seed})&&!api.notified){api.notified=true;warn('本机不允许存档，进度仅保留至页面关闭。')}
 }
 function cursor(saved,records){
  const limit=records?.length??0;
  return Number.isInteger(saved)&&saved>=0&&saved<=limit?saved:limit;
 }
 function rememberSeat(){
  const {code,token}=api.net;
  write(roomKey,{code,token,reportsRead,newsRead},true);
 }
 function ackEra(){
  if(!api.eraEvent)return;
  reportsRead++;
  if(api.net)rememberSeat();else save();
  refresh(false);
 }
 function ackNews(){
  if(!api.eraNews)return;
  newsRead++;
  rememberSeat();
 }
 function open(seed,me,preview=false,state=null){
  generation++;api.preview=preview;api.net=null;api.offline=false;
  if(api.world?.seed!==seed)api.world=MuAtlas.generate(seed);
  const {pendingEra,...saved}=state||{};
  api.s=state?MuNation.migrate(saved,api.world):MuNation.create(api.world);api.me=me;
  reportsRead=cursor(pendingEra?.reportsRead,api.n.reports);newsRead=0;
  api.speed=[1,2,4].includes(pendingEra?.speed)?pendingEra.speed:1;
  manualPause=pendingEra?.manualPause===true;carry=0;
  for(const country of api.s.nations)country.cpu=country.id!==me;
  save();refresh(true);
 }
 function frame(dt){
  if(!api.live||api.net||api.paused||document.hidden||api.s.end)return;
  carry+=dt*api.speed;
  while(carry>=1&&!api.s.end&&!api.paused){
   carry--;MuNation.tick(api.s,api.world,[api.me]);
   /* 加速或低帧率下本帧可能横跨数秒。时代切换当秒清掉余量并强制保存，
      阅读完才从该秒继续，不能越过里程碑后再倒回。 */
   if(api.eraEvent)carry=0;
   if(api.eraEvent||api.s.end||api.s.time%4===0)save();
   refresh(false);
  }
 }
 function apply(data,first=false){
  if(!first&&api.net&&api.net.rev>data.rev)return;
  const same=!first&&api.net?.rev===data.rev&&!api.offline;
  const start=first||!api.net?.started&&data.started;
  api.offline=false;
  if(same)return;
  if(first||api.s.time!==data.s.time)changedAt=performance.now();
  if(api.world?.seed!==data.seed)api.world=MuAtlas.generate(data.seed);
  api.preview=false;api.speed=1;manualPause=false;api.me=data.me;
  api.net=data;api.s=data.s;
  if(first){
   /* 凭证相同才补读原席位在短暂失联时错过的消息。中途接管从当前
      快照末尾开始，避免把前任或电脑创造的历史纪录再次全屏提示。 */
   const old=read(roomKey,true),sameSeat=old?.code===data.code&&old?.token===data.token;
   reportsRead=cursor(sameSeat?old.reportsRead:null,api.n.reports);
   newsRead=cursor(sameSeat?old.newsRead:null,api.s.firsts);
   rememberSeat();
  }
  refresh(start);
 }
 async function connect(action,payload){
  const id=++generation;
  try{
   const data=await fetchData(action,payload);
   if(generation===id)apply(data,true);
  }catch(e){
   if(action==='state'&&[403,404].includes(e.status))write(roomKey,null,true);
   throw e;
  }
 }
 async function request(action,params={}){
  const id=generation;
  if(!api.net)return;
  const {code,token}=api.net;
  try{
   const data=await fetchData(action,{code,token,...params});
   if(generation===id){apply(data);return true}
   return false;
  }catch(e){
   if(generation!==id)return;
   if(e.status===404||action==='state'&&e.status===403){
    write(roomKey,null,true);open(api.world.seed,api.me,true);
   }else if(action==='state'){
    if(api.offline)return;
    api.offline=true;refresh(false);
   }
   warn(e.message);return false;
  }
 }
 async function act(cmd){
  if(api.locked)return;
  if(api.net)return request('act',{cmd});
  const error=MuNation.act(api.s,api.world,api.me,cmd);
  if(error)return warn(error);
  save();refresh(false);
 }
 function leave(){
  save();
  if(api.net){
   const {code,token}=api.net;
   write(roomKey,null,true);
   fetchData('leave',{code,token}).catch(()=>warn('未能通知主机，席位将由主机超时释放。'));
  }
  open(api.world.seed,api.me,true);
 }
 /* 拒绝旧轮询覆盖刚下达的指令，重连凭证只留在当前标签页。 */
 setInterval(async()=>{
  if(waiting||!api.net)return;
  waiting=true;
  try{await request('state')}finally{waiting=false}
 },850);
 addEventListener('pagehide',save);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
 return api;
}
window.MuSession={create};
})();
