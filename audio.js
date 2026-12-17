// 轻量程序化音效：不依赖音频文件，第一次点击/按键后解锁 WebAudio。
const AudioFX = (() => {
  let ac = null, master = null, muted = false;
  const now = () => (ac ? ac.currentTime : 0);

  function ensure() {
    if (muted) return null;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = .22;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }

  function env(node, peak, attack, decay) {
    const t = ac.currentTime;
    node.gain.setValueAtTime(.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + attack);
    node.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
  }

  function tone(freq, endFreq, dur, type, peak) {
    const a = ensure(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, a.currentTime);
    if (endFreq && endFreq !== freq)
      o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), a.currentTime + dur);
    env(g, peak || .25, .008, dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(a.currentTime + dur + .02);
  }

  function noise(dur, freq, peak, q) {
    const a = ensure(); if (!a) return;
    const len = Math.max(1, Math.floor(a.sampleRate * dur));
    const buf = a.createBuffer(1, len, a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = freq || 900; f.Q.value = q || .8;
    const g = a.createGain(); env(g, peak || .18, .004, dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(a.currentTime + dur + .02);
  }

  return {
    ensure,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      if (ac) {
        if (muted) ac.suspend().catch(() => {});
        else ac.resume().catch(() => {});
      }
      return muted;
    },
    swing(kind) {
      const a = ensure(); if (!a) return;
      noise(.075, kind === 'hammer' || kind === 'axe' ? 460 : 1100, .10, 1.1);
      tone(kind === 'hammer' ? 150 : 240, 90, .11, 'triangle', .08);
    },
    hit(heavy) {
      const a = ensure(); if (!a) return;
      noise(heavy ? .13 : .075, heavy ? 240 : 640, heavy ? .28 : .16, .7);
      tone(heavy ? 105 : 190, heavy ? 42 : 80, heavy ? .16 : .09, 'sine', heavy ? .32 : .18);
    },
    hurt() {
      const a = ensure(); if (!a) return;
      tone(260, 110, .16, 'sawtooth', .13);
      noise(.09, 500, .10, .7);
    },
    cast(ult) {
      const a = ensure(); if (!a) return;
      const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
      o.type = ult ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(ult ? 150 : 260, t);
      o.frequency.exponentialRampToValueAtTime(ult ? 720 : 520, t + (ult ? .34 : .18));
      env(g, ult ? .20 : .12, .01, ult ? .42 : .22);
      o.connect(g); g.connect(master); o.start(); o.stop(t + .6);
      if (ult) noise(.3, 300, .18, .5);
    },
    pickup(good) {
      const a = ensure(); if (!a) return;
      tone(good ? 620 : 380, good ? 980 : 280, .10, 'sine', .12);
      setTimeout(() => { if (!muted) tone(good ? 940 : 300, good ? 1240 : 220, .09, 'sine', .08); }, 55);
    },
    kill() {
      const a = ensure(); if (!a) return;
      tone(330, 660, .18, 'triangle', .18);
      setTimeout(() => { if (!muted) tone(660, 990, .22, 'triangle', .14); }, 90);
    },
    win() {
      const a = ensure(); if (!a) return;
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => { if (!muted) tone(f, f, .18, 'triangle', .14); }, i * 120);
      });
    }
  };
})();
export {AudioFX};
