/* 运行 node pack.js 即可把试玩版与多人预览分别打包成可离线双击的单文件。
   从相同源码读取地图、地形、角色和寻路，避免多人预览沿用旧版本规则。 */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
// 发布用离线包统一放在仓库内部，避免覆盖工作区上层的其他试玩版本。
const out=path.join(__dirname,'..','dist');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
// 明确列出本次回归的六位角色，只嵌入对应立绘、移动和攻击图集，不复制整个旧资源目录。
const fighters=['liang','adi','jaden','luna','huomian','nalin'];
const files={};
fighters.forEach((kind,i)=>{
  const dir='../assets/anim/'+kind+'/';
  for(const name of ['../assets/fighter-'+i+'.png',dir+'move_sheet.png',dir+'attack_sheet.png']){
    files[name]='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,name)).toString('base64');
  }
});
const images='window.RealmFighterFiles='+JSON.stringify(files)+';\n';
const inputs=[['index.html','雾境战旗-试玩版.html'],['atlas.html','雾境战旗-多人地图.html']];
const outputs=inputs.map(([page,name])=>{
  const doc=read(page)
    .replace('<link rel="stylesheet" href="style.css">',()=>'<style>\n'+read('style.css')+'\n</style>')
    .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,file)=>'<script>\n'+(file==='fighters.js'?images:'')+read(file)+'\n</script>');
  if((doc.match(/data:image\/png;base64,/g)||[]).length!==18)throw Error('Missing hero assets');
  if(doc.includes('<script src=')||doc.includes('rel="stylesheet"'))throw Error('Unexpected external assets');
  for(const m of doc.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);
  return [path.join(out,name),doc];
});
fs.mkdirSync(out,{recursive:true});
for(const [file,doc] of outputs){
  fs.writeFileSync(file,doc,'utf8');
  if(fs.readFileSync(file,'utf8')!==doc)throw Error('Verification failed: '+file);
  console.log(path.basename(file),fs.statSync(file).size);
}
