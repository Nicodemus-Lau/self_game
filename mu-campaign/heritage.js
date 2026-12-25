/* 前文明遗址按地图种子固定，考察队、证物与史册随政体存档。
   使用独立的伪随机序列，派队与否不会改变同一局的战斗和天气抽样。 */
(() => {
'use strict';
const count=9;
function init(s,w){
 if(!s.sites){
  const ids=w.cells.map(c=>c.id);let seed=w.seed;
  s.sites=Array.from({length:count},()=>{
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return ids.splice(seed%ids.length,1)[0];
  });
 }
 for(const n of s.nations)n.heritage??={expedition:null,finds:Array(count).fill(null),
  chronicle:[],blueprint:false,insight:0};
}
function record(s,n,title,text,site=-1){
 const entries=n.heritage.chronicle;
 entries.unshift({at:s.time,stage:n.stage,title,text,site});
 if(entries.length>90)entries.pop();
}
function decision(s,n,e,k,automatic){
 const o=e.options[k];
 record(s,n,e.title+' · '+o.name,(automatic?'议会代决。':'亲自裁决。')+e.desc+'　'+o.desc);
}
/* 已控制的地块补给最便宜。出发时固定代价与归期，途中跨代不重复收费。 */
function quote(s,n,i){
 const owner=s.owners[s.sites[i]],tier=owner===n.id?0:owner<0?1:2,state=n.stage===2;
 const amount=state?16+4*tier:6+2*tier;
 return {key:state?'funds':'food',amount,label:amount+(state?' 金':' 粮'),duration:12+6*tier};
}
function options(n){
 return [['入藏拓印','保留原件，研究速度永久 +3%。'],
  n.heritage.blueprint?['试制构件','工匠拆解样品，生产力 +3。']:['复原底纹','提取旧式机件的制图规律，取得失落织机图纸。'],
  ['巡回展出','民心 +6，'+(n.stage===2?'国库 +42 金。':'各聚落送来 20 粮。')]];
}
function reason(s,w,id,cmd){
 const n=s.nations[id],h=n.heritage,excavate=cmd.type==='dig';
 const i=excavate?cmd.value:Math.floor(cmd.value/3);
 if(!Number.isInteger(cmd.value)||i<0||i>=count||!w.cells[s.sites[i]])return '无此遗址';
 if(excavate){
  if(h.finds[i])return '已发掘';
  if(h.expedition)return '考察队尚未返回';
  const q=quote(s,n,i);
  return n[q.key]<q.amount?'需备齐 '+q.label:'';
 }
 if(!h.finds[i])return '尚未出土';
 return h.finds[i].choice===-1?'':'已定处置';
}
function act(s,w,id,cmd){
 const n=s.nations[id],h=n.heritage;
 if(cmd.type==='dig'){
  const site=cmd.value,q=quote(s,n,site);
  n[q.key]=Math.round(10*(n[q.key]-q.amount))/10;
  h.expedition={site,until:s.time+q.duration};
 }else{
  const site=Math.floor(cmd.value/3),k=cmd.value%3,f=h.finds[site];
  const [title,detail]=options(n)[k];
  f.choice=k;f.atDecision=s.time;f.title=title;f.detail=detail;
  if(!k)h.insight+=3;
  if(k===1){
   if(h.blueprint)n.industry=Math.min(100,n.industry+3);
   h.blueprint=true;
  }
  if(k===2){
   n.support=Math.min(100,n.support+6);
   if(n.stage===2)n.funds+=42;else n.food+=20;
  }
  record(s,n,w.cells[s.sites[site]].name+' · '+title,detail,site);
 }
}
function tick(s,w){
 for(const n of s.nations){
  const h=n.heritage,e=h.expedition;
  if(n.land&&e&&e.until<=s.time){
   h.finds[e.site]={at:s.time,choice:-1};
   record(s,n,'考察队归来','在'+w.cells[s.sites[e.site]].name+'发现前文明遗物，等待鉴定。',e.site);
   h.expedition=null;
  }
 }
}
globalThis.MuHeritage={count,init,decision,quote,options,reason,act,tick};
})();
