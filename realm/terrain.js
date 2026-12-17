/* 地形数据由寻路、战斗、视野和预览共用。倍率均以平原为 1，远程系数取受击者脚下的格子。 */
(() => {
  'use strict';
  const define=(name,color,speed=1,ranged=1,vision=1)=>({name,color,speed,ranged,vision});
  const rules={
    road:define('道路与桥梁','#efbc74',1.30),
    grass:define('平原','#a2d463'),
    forest:define('疏林','#3aa477',.85,.75),
    marsh:define('沼泽','#63c9d6',.65),
    hill:define('高地','#d6af63',.90,1,1.25),
    water:define('深水','#367fbc',0),
    rock:define('山岩与密林','#828e9c',0)
  };
  const percent=n=>(n>1?'+':'−')+Math.round(Math.abs(n-1)*100)+'%';
  for(const r of Object.values(rules)){
    const parts=[];
    if(!r.speed)parts.push('不可通行');
    else if(r.speed!==1)parts.push('移速 '+percent(r.speed));
    if(r.ranged!==1)parts.push('所受远程伤害 '+percent(r.ranged));
    if(r.vision!==1)parts.push('视野 '+percent(r.vision));
    r.info=parts.join(' · ')||'无额外效果';
    Object.freeze(r);
  }
  Object.freeze(rules);
  const get=(world,x,y)=>rules[world.terrainAt?.(x,y)]||rules.grass;
  window.RealmTerrain={rules,get};
})();