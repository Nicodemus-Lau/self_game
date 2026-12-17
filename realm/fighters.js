/* 原擂台六人的像素立绘与动作。所有图在进场前预载，渲染时直接选择缓存帧。 */
(() => {
  'use strict';
  // 顺序和旧资源 fighter-0 至 fighter-5 一致。各自的头像裁剪中心及边长以原图像素为单位。
  const roster=[
    ['liang',22,42],['adi',25,42],['jaden',22,41],
    ['luna',32,49],['huomian',25,42],['nalin',25,41]
  ];
  const models=new Map();
  const strikeTimes=[0,.06,.12,.22,.30,.38,.46,.54,.62,.72,.84,1];
  const teamColors=[
    ['#0c376c','#328bfa','#89f0ff'],
    ['#642539','#f34d43','#ffba83'],
    ['#573769','#b27add','#ffe491']
  ];
  const palette=team=>teamColors[team]||teamColors[2];
  function image(path){
    return new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error('角色素材加载失败 '+path));
      img.src=window.RealmFighterFiles?.[path]||path;
    });
  }

  /* 旧项目 bake_anim.py 的接触表将每格放大三倍，格间和四边留 4 像素。
     第 0 格是参照站姿，动作从第 1 格开始。一次还原到原始尺寸并移除深色底。 */
  async function frames(root,action,cols,count){
    const sheet=await image(root+action+'_sheet.png');
    const rows=Math.ceil((count+1)/cols),pad=4,zoom=3;
    const dx=(sheet.width-pad)/cols,dy=(sheet.height-pad)/rows;
    const w=(dx-pad)/zoom,h=(dy-pad)/zoom;
    const atlas=document.createElement('canvas');
    atlas.width=w*count;atlas.height=h;
    const ctx=atlas.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingEnabled=false;
    for(let i=0;i<count;i++){
      const x=pad+(i+1)%cols*dx,y=pad+Math.floor((i+1)/cols)*dy;
      ctx.drawImage(sheet,x,y,w*zoom,h*zoom,i*w,0,w,h);
    }
    let pixels;
    try{
      pixels=ctx.getImageData(0,0,atlas.width,h);
    }catch(error){
      // 直接打开源码时浏览器可能禁止读取本地图片像素，改用同批导出的透明单帧。
      if(error.name!=='SecurityError')throw error;
      return Promise.all(Array.from({length:count},async(_,i)=>{
        const img=await image(root+action+'/'+String(i).padStart(2,'0')+'.png');
        return {img,x:0,w:img.width,h:img.height};
      }));
    }
    const rgba=pixels.data;
    for(let i=0;i<rgba.length;i+=4){
      if(rgba[i]===18&&rgba[i+1]===26&&rgba[i+2]===37)rgba[i+3]=0;
    }
    ctx.putImageData(pixels,0,0);
    return Array.from({length:count},(_,i)=>({img:atlas,x:i*w,w,h}));
  }
  const ready=Promise.all(roster.map(async([kind,cx,span],i)=>{
    const root='../assets/anim/'+kind+'/';
    const [img,move,attack]=await Promise.all([
      image('../assets/fighter-'+i+'.png'),frames(root,'move',9,8),frames(root,'attack',7,12)
    ]);
    models.set(kind,{rest:{img,x:0,w:img.width,h:img.height},cx,span,move,attack});
  }));

  /* 沿用旧模型出招关键帧之间的中点切帧。每种动作都以脚底中心为锚，
     帧图上方和两侧增加的留白只用于容纳前冲，统一按站姿 64 像素定标。 */
  function pose(model,time,walk,attack){
    if(attack>0){
      let i=0;
      while(i+1<strikeTimes.length&&attack*2>=strikeTimes[i]+strikeTimes[i+1])i++;
      return model.attack[i];
    }
    return walk?model.move[Math.floor(time*12)%8]:model.rest;
  }
  function render(ctx,frame,scale){
    const {img,x,w,h}=frame;
    ctx.drawImage(img,x,0,w,h,-w*scale/2,-h*scale,w*scale,h*scale);
  }
  function unit(ctx,kind,team,x,y,time,walk,attack,face){
    const model=models.get(kind),colors=palette(team);
    ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(Math.round(x),Math.round(y));
    if(face<0)ctx.scale(-1,1);
    // 阵营色保留在脚底，避免修改角色原本的衣服、发色和肤色。
    ctx.fillStyle='#151d2e80';ctx.fillRect(-15,-3,30,5);ctx.fillRect(-11,-4,22,7);
    ctx.fillStyle=colors[0];ctx.fillRect(-12,0,24,4);ctx.fillRect(-8,3,16,2);
    ctx.fillStyle=colors[1];ctx.fillRect(-10,1,20,2);ctx.fillRect(-7,3,14,1);
    ctx.fillStyle=colors[2];ctx.fillRect(-7,1,14,1);ctx.fillRect(-4,2,8,1);
    render(ctx,pose(model,time,walk,attack),39/model.rest.h);
    ctx.restore();
  }
  function portrait(ctx,kind,team,x,y,size){
    const {rest,cx,span}=models.get(kind),colors=palette(team);
    ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(Math.round(x),Math.round(y));
    ctx.beginPath();ctx.rect(0,0,size,size);ctx.clip();
    ctx.fillStyle='#101b30';ctx.fillRect(0,0,size,size);
    ctx.fillStyle=colors[0];
    for(let i=0;i<5;i++){
      const inset=Math.round((5-i)*size/14),top=Math.round((2+i)*size/13);
      ctx.fillRect(inset,top,size-2*inset,size-top);
    }
    ctx.fillStyle=colors[1];
    for(let i=0;i<5;i++){
      const h=Math.round(size/22),w=Math.round(size/16);
      ctx.fillRect(i*w,size-(5-i)*h,w,(5-i)*h);
      ctx.fillRect(size-(i+1)*w,size-(5-i)*h,w,(5-i)*h);
    }
    // 头像只裁上半身，给高发髻留出两像素的上边距。
    const s=size/span;
    ctx.drawImage(rest.img,Math.round(size/2-cx*s),Math.round(2*s),Math.round(rest.w*s),Math.round(rest.h*s));
    ctx.restore();
  }
  function showcase(ctx,kind,x,y,size,phase=0){
    const model=models.get(kind);
    ctx.save();ctx.imageSmoothingEnabled=false;ctx.translate(x+size/2,y+size*.94);
    // 以出招极点为界给长辫和向前伸出的拳套留白，整段动画保持同一缩放和脚底位置。
    render(ctx,pose(model,0,false,phase),size/(kind==='luna'?87:80));
    ctx.restore();
  }
  window.RealmFighters={ready,unit,portrait,showcase};
})();
