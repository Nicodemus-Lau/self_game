/* 生成可通过 file:// 直接运行的试玩版。每次打包复核源脚本语法和落盘字节。 */
'use strict';
const path=require('node:path'), fs=require('node:fs'), vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const targets=['穆大陆三大战役-RTS.html','穆大陆三大战役-试玩版.html'];
function material(file){
 const bytes=fs.readFileSync(path.join(__dirname,file));
 if(bytes.toString('ascii',8,12)!=='WEBP')throw Error(file+' 纹理格式不符');
 return 'data:image/webp;base64,'+bytes.toString('base64');
}
const single=read('index.html')
 .replace(/src="([a-z]+\.webp)"/g,(_,file)=>'src="'+material(file)+'"')
 /* 原画和纹理各内嵌一次。目录版使用相对路径，离线版与联机主机无需额外请求。 */
 .replace(/<link rel="stylesheet" href="([a-z]+\.css)">/g,(_,sheet)=>{
   const css=read(sheet).replace(/url\("([a-z]+\.webp)"\)/g,(_,file)=>'url("'+material(file)+'")');
   return '<style>\n'+css+'\n</style>';
 })
 .replace(/<script src="([a-z0-9-]+\.js)"><\/script>/g,(_,name)=>{
   const code=read(name);
   new vm.Script(code,{filename:name});
   if(/<\/script/i.test(code))throw Error(name+' 包含会截断页面的结束标签');
   return '<script>\n'+code+'\n</script>';
 });
if(single.includes('script src=')||single.includes('rel="stylesheet"')||single.split('<script>').length!==34||single.split('data:image/webp;base64,').length!==8)
 throw Error('未能内嵌全部脚本与样式。');
/* 两个入口输出相同内容，已经收藏试玩版路径的玩家也能玩到即时版本。 */
for(const name of targets){
const target=path.join(__dirname,'..',name);
fs.writeFileSync(target,single,'utf8');
if(fs.readFileSync(target,'utf8')!==single)throw Error('输出文件内容校验失败');
console.log(target,fs.statSync(target).size);
}
