// 圣巢电台：常驻背景音乐播放器。独立于 WebAudio 音效，支持切歌、暂停、静音与音量调节。
// 曲库为《空洞骑士》官方原声带（Christopher Larkin）26 首，本地 assets/audio 下的 MP3。
// 战况联动：本地玩家残血时电台低通 + 心跳；释放大招时短暂压低电台并敲响战鼓。
const STORE_KEY = 'arena-radio-v2';

// 默认曲库与 config.py 的 MUSIC 一致；服务可用时由 /api/info 的 music 覆盖，
// 这样曲目清单只有一处来源，前端单独打开也有兜底。
const DEFAULT_TRACKS = [
  { title: '进入圣巢', en: 'Enter Hallownest', src: '/assets/audio/hk-01-enter-hallownest.mp3' },
  { title: '德特茅斯', en: 'Dirtmouth', src: '/assets/audio/hk-02-dirtmouth.mp3' },
  { title: '十字路口', en: 'Crossroads', src: '/assets/audio/hk-03-crossroads.mp3' },
  { title: '假骑士', en: 'False Knight', src: '/assets/audio/hk-04-false-knight.mp3' },
  { title: '苍绿之径', en: 'Greenpath', src: '/assets/audio/hk-05-greenpath.mp3' },
  { title: '大黄蜂', en: 'Hornet', src: '/assets/audio/hk-06-hornet.mp3' },
  { title: '倒影', en: 'Reflection', src: '/assets/audio/hk-07-reflection.mp3' },
  { title: '螳螂领主', en: 'Mantis Lords', src: '/assets/audio/hk-08-mantis-lords.mp3' },
  { title: '泪水之城', en: 'City of Tears', src: '/assets/audio/hk-09-city-of-tears.mp3' },
  { title: '粪虫防御者', en: 'Dung Defender', src: '/assets/audio/hk-10-dung-defender.mp3' },
  { title: '水晶山峰', en: 'Crystal Peak', src: '/assets/audio/hk-11-crystal-peak.mp3' },
  { title: '真菌荒地', en: 'Fungal Wastes', src: '/assets/audio/hk-12-fungal-wastes.mp3' },
  { title: '决胜之战', en: 'Decisive Battle', src: '/assets/audio/hk-13-decisive-battle.mp3' },
  { title: '灵魂圣所', en: 'Soul Sanctum', src: '/assets/audio/hk-14-soul-sanctum.mp3' },
  { title: '安息之地', en: 'Resting Grounds', src: '/assets/audio/hk-15-resting-grounds.mp3' },
  { title: '王后花园', en: "Queen's Gardens", src: '/assets/audio/hk-16-queens-gardens.mp3' },
  { title: '白色夫人', en: 'The White Lady', src: '/assets/audio/hk-17-the-white-lady.mp3' },
  { title: '破碎容器', en: 'Broken Vessel', src: '/assets/audio/hk-18-broken-vessel.mp3' },
  { title: '王国边缘', en: "Kingdom's Edge", src: '/assets/audio/hk-19-kingdoms-edge.mp3' },
  { title: '诺斯克', en: 'Nosk', src: '/assets/audio/hk-20-nosk.mp3' },
  { title: '梦境', en: 'Dream', src: '/assets/audio/hk-21-dream.mp3' },
  { title: '梦境之战', en: 'Dream Battle', src: '/assets/audio/hk-22-dream-battle.mp3' },
  { title: '白色宫殿', en: 'White Palace', src: '/assets/audio/hk-23-white-palace.mp3' },
  { title: '封印容器', en: 'Sealed Vessel', src: '/assets/audio/hk-24-sealed-vessel.mp3' },
  { title: '辐光', en: 'Radiance', src: '/assets/audio/hk-25-radiance.mp3' },
  { title: '空洞骑士', en: 'Hollow Knight', src: '/assets/audio/hk-26-hollow-knight.mp3' },
];

// 与 game.js / 服务端保持一致的大招节奏：起手到爆发（windup）与整套大招时长（total）。
const ULT_WINDUP = [.44, .20, .30, .58, .46, .34];
const ULT_TOTAL = [.92, .66, .80, 1.04, .94, .86];
const ULT_DRUM_HZ = [52, 74, 66, 56, 46, 60]; // 六职业战鼓基准音：重、轻、脆、沉、厚、稳

const clamp01 = v => Math.min(1, Math.max(0, Number(v) || 0));
const fmt = s => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return m + ':' + String(r).padStart(2, '0');
};

export function initRadio(serverTracks) {
  // 服务端下发优先；字段缺失时回落到内置曲库，页面单独打开也能播放。
  const fromServer = (Array.isArray(serverTracks) ? serverTracks : [])
    .filter(m => m && typeof m.file === 'string' && m.file.endsWith('.mp3'))
    .map(m => ({ title: m.title || m.en || m.file, en: m.en || m.title || '',
                 src: '/assets/audio/' + m.file }));
  const TRACKS = fromServer.length ? fromServer : DEFAULT_TRACKS;
  const root = document.getElementById('radio');
  if (!root) return null;
  const audio = document.getElementById('radio-audio');
  const toggle = document.getElementById('radio-toggle');
  const panel = document.getElementById('radio-panel');
  const mini = document.getElementById('radio-mini');
  const title = document.getElementById('radio-title');
  const sub = document.getElementById('radio-sub');
  const playBtn = document.getElementById('radio-play');
  const prevBtn = document.getElementById('radio-prev');
  const nextBtn = document.getElementById('radio-next');
  const muteBtn = document.getElementById('radio-mute');
  const vol = document.getElementById('radio-volume');
  const volVal = document.getElementById('radio-vol-val');
  const list = document.getElementById('radio-tracks');
  const fill = document.getElementById('radio-fill');
  const curEl = document.getElementById('radio-cur');
  const durEl = document.getElementById('radio-dur');
  const linkBtn = document.getElementById('radio-link');
  const moodState = document.getElementById('radio-mood-state');
  if (!audio || !toggle || !panel || !playBtn) return null;

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { saved = {}; }
  let idx = Number.isInteger(saved.idx) && saved.idx >= 0 && saved.idx < TRACKS.length ? saved.idx : 0;
  let volume = typeof saved.volume === 'number' ? Math.min(1, Math.max(0, saved.volume)) : .45;
  let muted = !!saved.muted;
  let userPaused = !!saved.userPaused;
  let linkage = saved.linkage !== false;
  let started = false, playing = false, open = false, loadError = false;

  // 战况状态
  const mood = { danger: 0, casting: false, role: 0 };
  let dangerLevel = 0, dangerOn = false, duckActive = false, duckTimer = 0, duckUntil = 0;
  let heartTimer = 0, heartCount = 0, drumCount = 0, lastMoodUi = '';

  // 电台 WebAudio 总线：<audio> → 低通 → 主增益 → 输出。
  let ctx = null, mediaSource = null, lpFilter = null, masterGain = null, graphReady = false, graphFailed = false;
  let noiseBuf = null;

  const persist = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ idx, volume, muted, userPaused, linkage })); } catch {}
  };

  // ---------- 战况混音 ----------
  function targetGain() {
    const base = muted ? 0 : clamp01(volume);
    let mul = 1;
    if (linkage) {
      if (dangerOn) mul *= 0.58 - 0.12 * clamp01(dangerLevel);
      if (duckActive) mul *= 0.30;
    }
    return base * mul;
  }

  function targetCutoff() {
    return dangerOn ? 1200 - 720 * clamp01(dangerLevel) : 20000;
  }

  function ensureGraph() {
    if (graphReady) return true;
    if (graphFailed) return false;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { graphFailed = true; return false; }
      ctx = new AC({ latencyHint: 'interactive' });
      mediaSource = ctx.createMediaElementSource(audio);
      lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.value = 20000;
      lpFilter.Q.value = 0.7;
      masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      mediaSource.connect(lpFilter);
      lpFilter.connect(masterGain);
      masterGain.connect(ctx.destination);
      // 接管后音量全部由 masterGain 控制，避免和 audio.volume 乘两次。
      audio.volume = 1;
      graphReady = true;
      const t = ctx.currentTime;
      lpFilter.frequency.setValueAtTime(targetCutoff(), t);
      masterGain.gain.setValueAtTime(0, t);
      masterGain.gain.setTargetAtTime(targetGain(), t, 0.05);
      return true;
    } catch (err) {
      try { if (ctx && ctx.state !== 'closed') ctx.close(); } catch {}
      ctx = null; mediaSource = null; lpFilter = null; masterGain = null; graphReady = false; graphFailed = true;
      return false;
    }
  }

  function resumeCtx() {
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && p.then) p.then(() => { setMoodAttrs(); syncHeartbeat(); }).catch(() => {});
    } else {
      setMoodAttrs();
    }
  }

  function holdParam(param, t) {
    if (!param) return;
    try {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else {
        const v = param.value;
        param.cancelScheduledValues(t);
        param.setValueAtTime(v, t);
      }
    } catch {
      try { param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); } catch {}
    }
  }

  function updateGain(tc = 0.2) {
    const target = targetGain();
    if (graphReady && masterGain && ctx) {
      const t = ctx.currentTime;
      holdParam(masterGain.gain, t);
      masterGain.gain.setTargetAtTime(target, t, tc);
    } else {
      audio.volume = clamp01(target);
    }
  }

  function updateLowpass(cutoff, tc) {
    if (!graphReady || !lpFilter || !ctx) return;
    const t = ctx.currentTime;
    holdParam(lpFilter.frequency, t);
    lpFilter.frequency.setTargetAtTime(cutoff, t, tc);
  }

  function setMoodAttrs() {
    const mood = !linkage ? 'off' : duckActive ? 'duck' : dangerOn ? 'danger' : 'normal';
    root.dataset.mood = mood;
    root.dataset.duck = duckActive ? '1' : '0';
    root.dataset.danger = dangerLevel.toFixed(2);
    root.dataset.linkage = linkage ? '1' : '0';
    root.dataset.gain = targetGain().toFixed(3);
    root.dataset.cutoff = String(Math.round(targetCutoff()));
    root.dataset.heartbeats = String(heartCount);
    root.dataset.drums = String(drumCount);
    root.dataset.playing = playing ? '1' : '0';
    root.dataset.ctx = graphReady && ctx ? ctx.state : 'off';
    if (linkBtn) {
      linkBtn.setAttribute('aria-pressed', linkage ? 'true' : 'false');
      linkBtn.textContent = linkage ? '战况联动 开' : '战况联动 关';
    }
    if (moodState) {
      let key, text, state;
      if (!linkage) { key = 'off'; text = '战况联动已关'; state = 'off'; }
      else if (duckActive) { key = 'duck'; text = '战鼓蓄势'; state = 'duck'; }
      else if (dangerOn) { key = 'danger'; text = '残血警觉 · 低通与心跳'; state = 'danger'; }
      else if (!playing && userPaused) { key = 'paused'; text = '电台已暂停'; state = 'idle'; }
      else { key = 'normal'; text = '常驻播放'; state = 'normal'; }
      if (key !== lastMoodUi) {
        lastMoodUi = key;
        moodState.textContent = text;
        moodState.dataset.state = state;
      }
    }
  }

  function applyMood(tc = 0.24) {
    dangerOn = linkage && dangerLevel > 0;
    updateLowpass(targetCutoff(), tc);
    updateGain(tc);
    setMoodAttrs();
    syncHeartbeat();
  }

  function heartbeatAllowed() {
    return linkage && dangerOn && dangerLevel > 0 && playing && !muted && volume > 0
      && graphReady && ctx && ctx.state === 'running';
  }

  function thump(t, freq, dur, vol) {
    if (!ctx || vol <= 0) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.35, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(24, freq * 0.62), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }

  function playHeartbeat() {
    if (!ctx) return;
    const t = ctx.currentTime + 0.012;
    const lvl = clamp01(dangerLevel);
    const scale = Math.min(1, Math.max(0.15, volume)) * 1.25;
    thump(t, 64 - 4 * lvl, 0.16, 0.105 * scale);        // 第一声：咚
    thump(t + 0.17, 54 - 4 * lvl, 0.14, 0.072 * scale); // 第二声：咚（稍轻）
    heartCount++;
    root.dataset.heartbeats = String(heartCount);
  }

  function syncHeartbeat() {
    if (!heartbeatAllowed()) {
      if (heartTimer) { clearTimeout(heartTimer); heartTimer = 0; }
      return;
    }
    if (heartTimer) return;
    const tick = () => {
      heartTimer = 0;
      if (!heartbeatAllowed()) return;
      playHeartbeat();
      const bpm = 64 + 52 * clamp01(dangerLevel);
      heartTimer = setTimeout(tick, Math.round(60000 / bpm));
    };
    heartTimer = setTimeout(tick, 220);
  }

  function noiseSource(t, dur, vol, cutoff) {
    if (!ctx || vol <= 0) return;
    if (!noiseBuf) {
      const n = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
      noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let seed = (Math.random() * 2147483647) | 0;
      for (let i = 0; i < n; i++) {
        seed = (seed * 1664525 + 1013904223) | 0;
        d[i] = seed / 2147483648;
      }
    }
    const src = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    const len = Math.min(dur, noiseBuf.duration);
    src.buffer = noiseBuf;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(lp).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * Math.max(0, noiseBuf.duration - len), len);
  }

  function drumStrike(t, freq, vol, dur, crash) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq * 1.9, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(26, freq * 0.78), t + dur * 0.55);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.03);
    // 鼓皮敲击的短噪声，让低频冲击有“敲击感”，不只是一声闷响。
    noiseSource(t, crash ? 0.26 : 0.065, vol * (crash ? 0.42 : 0.20), crash ? 1400 : 850);
  }

  function playWarDrums(role, windup) {
    if (!ctx) return;
    const base = ULT_DRUM_HZ[role] || 58;
    const w = Math.max(0.16, windup);
    const scale = Math.min(1, Math.max(0.15, volume)) * 1.35;
    const t = ctx.currentTime + 0.015;
    // 三下由轻到重的蓄势鼓点，最后一下落在职业大招的爆发时刻。
    const hits = [
      [0, 0.11, 1.00, 0.19, false],
      [w * 0.40, 0.105, 0.95, 0.17, false],
      [w * 0.70, 0.125, 1.07, 0.18, false],
      [w, 0.235, 0.80, 0.40, true],
    ];
    for (const [delay, v, pitch, dur, crash] of hits) {
      drumStrike(t + delay, Math.max(30, base * pitch), v * scale, dur, crash);
    }
    drumCount++;
    root.dataset.drums = String(drumCount);
  }

  function clearDuck() {
    if (duckTimer) { clearTimeout(duckTimer); duckTimer = 0; }
    duckActive = false;
  }

  function triggerUlt(role) {
    if (!linkage || muted || volume <= 0 || !playing) return;
    ensureGraph();
    resumeCtx();
    const r = ((role | 0) % 6 + 6) % 6;
    const windup = ULT_WINDUP[r] ?? 0.34;
    const total = ULT_TOTAL[r] ?? 0.86;
    duckActive = true;
    duckUntil = performance.now() + total * 1000 + 140;
    if (duckTimer) clearTimeout(duckTimer);
    duckTimer = setTimeout(() => {
      duckTimer = 0;
      if (duckActive && performance.now() >= duckUntil - 30) {
        duckActive = false;
        applyMood(0.26);
      }
    }, Math.round(total * 1000 + 140));
    applyMood(0.07); // 快速压低电台
    if (graphReady) playWarDrums(r, windup);
  }

  function setBattleMood(next) {
    if (!next) return;
    const d = clamp01(next.danger);
    const casting = !!next.casting;
    const role = Number(next.role) | 0;
    const castEdge = casting && !mood.casting;
    const dangerChanged = (d > 0) !== (dangerLevel > 0) || Math.abs(d - dangerLevel) > 0.035;
    const castingEnded = !casting && mood.casting;
    mood.danger = d;
    mood.casting = casting;
    mood.role = role;
    dangerLevel = d;
    if (castEdge) {
      triggerUlt(role);
      if (!duckActive) applyMood(0.18);
    } else if (dangerChanged || castingEnded) {
      applyMood(0.24);
    }
  }

  // 曲目列表
  TRACKS.forEach((t, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'radio-track';
    b.dataset.idx = String(i);
    b.innerHTML = '<span class="radio-track-no">' + String(i + 1).padStart(2, '0') + '</span>' +
      '<span class="radio-track-name"><b>' + t.title + '</b><small>' + t.en + '</small></span>';
    b.addEventListener('click', () => { switchTrack(i, true); });
    li.append(b);
    list.append(li);
  });

  function applyVolume() {
    if (graphReady) audio.volume = 1;
    updateGain(0.08);
    vol.value = String(Math.round(volume * 100));
    volVal.textContent = Math.round(volume * 100) + '%';
    root.classList.toggle('is-muted', muted || volume <= 0);
    if (muteBtn) muteBtn.textContent = (muted || volume <= 0) ? '取消静音' : '静音';
    setMoodAttrs();
    syncHeartbeat();
  }

  function updateProgress() {
    const d = audio.duration;
    const c = audio.currentTime || 0;
    if (fill) fill.style.width = (Number.isFinite(d) && d > 0 ? Math.min(100, c / d * 100) : 0) + '%';
    if (curEl) curEl.textContent = fmt(c);
    if (durEl) durEl.textContent = fmt(d);
  }

  function render() {
    const t = TRACKS[idx];
    title.textContent = t.title;
    sub.textContent = loadError ? '音频加载失败，请检查 assets/audio' : (t.en + ' · 空洞骑士 OST');
    document.querySelectorAll('.radio-track').forEach((b, i) => {
      b.classList.toggle('is-active', i === idx);
      b.setAttribute('aria-current', i === idx ? 'true' : 'false');
    });
    root.classList.toggle('is-playing', playing);
    root.classList.toggle('is-open', open);
    root.classList.toggle('is-muted', muted || volume <= 0);
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    playBtn.textContent = playing ? '暂停' : '播放';
    playBtn.setAttribute('aria-label', playing ? '暂停背景音乐' : '播放背景音乐');
    if (mini) mini.textContent = loadError ? '音频加载失败' : (playing ? '正在播放 · ' + t.title : (userPaused ? '已暂停 · 点击播放' : '点击播放'));
    applyVolume();
    updateProgress();
  }

  function play() {
    userPaused = false;
    loadError = false;
    ensureGraph();
    resumeCtx();
    const p = audio.play();
    if (p && p.catch) p.catch(() => { playing = false; started = false; render(); });
    persist();
    render();
  }

  function pause() {
    audio.pause();
    userPaused = true;
    playing = false;
    clearDuck();
    persist();
    applyMood(0.18);
    render();
  }

  function switchTrack(i, autoplay = true) {
    idx = (i % TRACKS.length + TRACKS.length) % TRACKS.length;
    loadError = false;
    audio.src = TRACKS[idx].src;
    audio.load();
    applyVolume();
    render();
    if (autoplay) play();
    else persist();
  }

  // 浏览器只在用户手势后允许出声：首次点击/按键时自动作为背景音开始播放。
  function kick(ev) {
    if (ev && ev.target && ev.target.closest && ev.target.closest('#radio-play')) return;
    ensureGraph();
    resumeCtx();
    if (started || userPaused || playing) return;
    started = true;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { started = false; });
  }
  window.addEventListener('pointerdown', kick, { passive: true, capture: true });
  window.addEventListener('keydown', kick, { capture: true });

  toggle.addEventListener('click', () => { open = !open; render(); });
  playBtn.addEventListener('click', () => { if (playing) pause(); else play(); });
  prevBtn.addEventListener('click', () => switchTrack(idx - 1, true));
  nextBtn.addEventListener('click', () => switchTrack(idx + 1, true));
  muteBtn.addEventListener('click', () => {
    if (muted || volume <= 0) {
      muted = false;
      if (volume <= 0) volume = .45;
    } else {
      muted = true;
    }
    applyVolume();
    render();
    persist();
  });
  vol.addEventListener('input', () => {
    volume = Math.min(1, Math.max(0, Number(vol.value) / 100));
    if (volume > 0) muted = false;
    applyVolume();
    persist();
  });
  vol.addEventListener('change', () => render());
  if (linkBtn) {
    linkBtn.addEventListener('click', () => {
      linkage = !linkage;
      if (!linkage) clearDuck();
      persist();
      applyMood(0.2);
    });
  }

  audio.addEventListener('play', () => {
    playing = true; started = true; loadError = false;
    ensureGraph(); resumeCtx();
    render();
    syncHeartbeat();
  });
  audio.addEventListener('playing', () => { playing = true; render(); syncHeartbeat(); });
  audio.addEventListener('pause', () => { playing = false; clearDuck(); applyMood(0.18); render(); });
  audio.addEventListener('ended', () => { playing = false; switchTrack(idx + 1, true); });
  audio.addEventListener('loadedmetadata', updateProgress);
  audio.addEventListener('durationchange', updateProgress);
  audio.addEventListener('timeupdate', updateProgress);
  audio.addEventListener('error', () => { loadError = true; playing = false; render(); });

  audio.src = TRACKS[idx].src;
  render();
  applyMood(0);
  return {
    audio, tracks: TRACKS,
    get index() { return idx; },
    play, pause,
    next: () => switchTrack(idx + 1, true),
    prev: () => switchTrack(idx - 1, true),
    setBattleMood,
    debugState: () => ({
      ready: graphReady,
      ctxState: ctx ? ctx.state : 'none',
      gain: masterGain ? masterGain.gain.value : audio.volume,
      targetGain: targetGain(),
      cutoff: lpFilter ? lpFilter.frequency.value : 20000,
      targetCutoff: targetCutoff(),
      danger: dangerLevel,
      dangerOn,
      duck: duckActive,
      linkage,
      playing,
      heartbeats: heartCount,
      drums: drumCount,
    }),
  };
}