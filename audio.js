// 程序化音效：零素材、离线可响。所有音色由 WebAudio 振荡器 + 噪声缓冲合成。
// 设计依据见 E:\python\ultimate-feedback-design.md。数值均为 [PLACEHOLDER]，待真人 playtest。
// 只负责"听"，不读游戏规则、不改状态。

let ctx = null;
let master = null;
let muted = localStorage.getItem('arena-muted') === '1';
let noiseBuf = null;
const played = new Set();  // 服务端 fx id 去重，防止 poll 重包重复播放。

function ensure(){
  if(ctx)return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC)return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.22;  // [PLACEHOLDER] 主音量，保护听力先压低。
  master.connect(ctx.destination);
  // 1 秒白噪声缓冲，供刀阵/闪避复用；只生成一次。
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  return ctx;
}

// 浏览器自动播放策略：首次用户手势后 unlock，否则 AudioContext 保持 suspended。
export function unlock(){
  const c=ensure();
  if(c && c.state==='suspended')c.resume().catch(()=>{});
}

export function isMuted(){return muted;}
export function toggleMute(){
  muted=!muted;
  try{localStorage.setItem('arena-muted',muted?'1':'0')}catch{}
  if(master)master.gain.value=muted?0:0.22;
  return muted;
}

// 单个包络音：type 波形，f0→f1 扫频，dur 时长，vol 音量，delay 起始延迟。
function tone(type, f0, f1, dur, vol, delay=0){
  const c=ensure(); if(!c||muted)return;
  const t0=c.currentTime+delay, osc=c.createOscillator(), g=c.createGain();
  osc.type=type;
  osc.frequency.setValueAtTime(f0,t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t0+dur);
  g.gain.setValueAtTime(0.0001,t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol),t0+Math.min(0.012,dur*.2));
  g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
  osc.connect(g);g.connect(master);
  osc.start(t0);osc.stop(t0+dur+.02);
}

// 带通噪声：中心频率 f0→f1 扫频，模拟刀锋/气流。
function noise(f0, f1, dur, vol, q=1.2, delay=0){
  const c=ensure(); if(!c||muted)return;
  const t0=c.currentTime+delay, src=c.createBufferSource(), bp=c.createBiquadFilter(), g=c.createGain();
  src.buffer=noiseBuf;
  bp.type='bandpass';bp.Q.value=q;
  bp.frequency.setValueAtTime(f0,t0);
  bp.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t0+dur);
  g.gain.setValueAtTime(0.0001,t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol),t0+Math.min(0.015,dur*.25));
  g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
  src.connect(bp);bp.connect(g);g.connect(master);
  src.start(t0);src.stop(t0+dur+.02);
}

// 六招专属音色。函数名对应 config.py 的 scheme。
const ultimates={
  // 金钟罩·反弹：金属铛 + 下滑尾音，铛是"反应成功了"的确认。
  reflect(){tone('triangle',880,620,.35,.30);tone('sine',1320,900,.22,.10);},
  // 刀阵·留痕：纯噪声下扫，无音高——和其余五招的乐音区分开。
  trail(){noise(2400,600,.28,.26,1.6);},
  // 重拳·破甲：升调蓄力 + 低频爆裂，0.8s 与 charge_full 对齐。
  charge(){tone('sine',110,330,.8,.16);tone('square',90,70,.12,.30,.8);},
  // 翻滚·连踢：三连鼓点，音高逐段升高，间隔跟 roll_gap=.22 对齐。
  roll(){[440,554,659].forEach((f,i)=>tone('square',f,f*.9,.06,.20,i*.22));},
  // 抱摔·投掷：抓(短)→飞(上扫噪声)→落地(低频)。
  // 起手(抓+飞)由 skill scheme 触发，落地由 throw effect 触发，不重复。
  throw(){tone('triangle',300,240,.08,.18);noise(400,1400,.3,.18,2);},
  land(){tone('sine',70,45,.18,.32);},
  // 肘击·标记：升调双音 = 锁定确认，区别于单音命中。
  mark(){tone('square',1046,1046,.06,.16);tone('square',1568,1568,.06,.16,.09);},
};

// 新增 10 人的原创大招音色：每种决策类型一个可分辨的声音轮廓。
const newUlts={
  freeze(){tone('sine',1320,880,.5,.14);tone('triangle',1760,1320,.3,.08,.05);},
  blink(){noise(1800,400,.12,.20,2);tone('triangle',880,1320,.1,.12,.05);},
  vortex(){tone('sine',220,660,.45,.16);noise(600,1400,.35,.10,1.8);},
  quake(){tone('sine',90,45,.35,.30);tone('square',140,70,.18,.16);},
  clone(){tone('triangle',660,990,.12,.12);tone('triangle',990,660,.12,.10,.12);},
  frenzy(){[330,440,554,659].forEach((f,i)=>tone('square',f,f*.95,.08,.16,i*.09));},
  rally(){tone('sine',523,659,.18,.14);tone('sine',784,1046,.22,.12,.14);},
  trap(){tone('triangle',420,300,.1,.12);},
  chain(){[660,880,1046].forEach((f,i)=>tone('square',f,f*.9,.06,.14,i*.08));},
  steal(){tone('sawtooth',520,180,.25,.12);tone('sine',220,660,.2,.10,.12);},
};

// 通用反馈，音量压得比大招低，不抢戏。
const common={
  hit(){tone('sine',180,90,.08,.10);},  // 命中音压低，避免混战里盖过六招。
  dash(){noise(900,1800,.1,.10,2);},
  pickup(){tone('sine',660,660,.07,.12);tone('sine',880,880,.09,.12,.07);},
  guard(){tone('triangle',520,480,.12,.12);},
};

// 服务端 fx → 音效。每帧调用，靠唯一 seq 去重。
// fx 结构：[kind, age, x, y, role, angle, data, seq]
// 起手音只由 skill(scheme) 触发；下列 effect 只负责"结果音"，两者不重复。
const resultSound={
  throw:()=>ultimates.land(),     // 火面落地
  charge_hit:()=>ultimates.land(),// 杰登爆裂（起手已是升调，这里补低频）
  reflect:()=>{},                 // 反弹音已在起手铛声里，不叠加防刺耳
  guard:()=>common.guard(),
  hit:()=>common.hit(),
  dash:()=>common.dash(),
  trap_hit:()=>ultimates.land(),
  clone_miss:()=>newUlts.clone(),
  shockwave:()=>newUlts.quake(),
  combo:()=>tone('triangle',740,980,.08,.12),
  riposte:()=>tone('triangle',880,620,.18,.16),
};

export function playFx(fxList){
  if(!fxList || muted)return;
  for(const fx of fxList){
    const [kind,,,,,,data,seq]=fx;
    if(seq!==undefined){
      if(played.has(seq))continue;
      played.add(seq);
    }
    if(kind==='skill'){
      const scheme=data?.scheme, newKind=data?.kind;
      if(scheme && ultimates[scheme])ultimates[scheme]();
      if(newKind && newUlts[newKind])newUlts[newKind]();
      continue;
    }
    if(resultSound[kind])resultSound[kind]();
    if(kind==='pickup')common.pickup();
  }
  // played 只增不清会缓慢膨胀：fx 每局几千条，一节课几十局才上万，可接受。
  // 保险起见超过 5000 时清空最旧的一半（Set 保序），不影响当前窗口去重。
  if(played.size>5000){
    let n=0;
    for(const id of played){played.delete(id);if(++n>=2500)break;}
  }
}
