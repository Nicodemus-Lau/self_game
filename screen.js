import {request, watchState} from './net.js';
import {startRenderer} from './render.js';

const $ = id => document.getElementById(id);
const canvas = $('world');
const ctx = canvas.getContext('2d', {alpha:false});
const size = {w:1600, h:806};
const poses = new Map();
const ground = new Image(); ground.src = '/assets/arena.jpg';
const sprites = Array.from({length:6}, (_, i) => {
  const image = new Image(); image.src = '/assets/fighter-' + i + '.png'; return image;
});
let roles = [];
let state = null, players = [], reached = 0;
let matches = [], selected = '', liveMatch = '', stopStream = null;
const score = document.createElement('li');
score.className = 'rank';
$('screen-score').append(score);

function color(index){ return roles[index]?.[2] || '#8cccf7'; }

function unpack(payload){
  if(!payload)return [];
  return payload.players.map(row => {
    const [id,name,role,x,y,hp,score,facing,shield,team,bonus,maxHp,combo,energy,
          stunned,skillActive,boosted,faceX,faceY,skillLeft,barrier,barrierLeft,slowLeft] = row;
    return {id,name,role,x,y,hp,score,facing,shield,team,bonus,maxHp,combo,energy,
            stunned,skillActive,boosted,faceX,faceY,skillLeft,barrier,barrierLeft,slowLeft};
  });
}

function renderTabs(){
  const tabs = $('match-tabs');
  tabs.replaceChildren();
  if(!matches.length){
    const empty = document.createElement('span');
    empty.className = 'quiet';
    empty.textContent = '当前没有进行中的决斗对局。';
    tabs.append(empty);
    return;
  }
  for(const match of matches){
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = (match.custom ? '房间 ' + match.custom : '匹配 ' + match.id) +
                          ' · 第 ' + Math.min(match.round || 1, match.rounds || 7) + ' 回合';
    button.setAttribute('aria-pressed', String(match.id === selected));
    button.onclick = () => { selected = match.id; renderTabs(); updateStream(); };
    tabs.append(button);
  }
}

async function refreshMatches(){
  try {
    const data = await request('/api/matches');
    matches = data.matches || [];
    if(!matches.some(m => m.id === selected)) selected = matches[0]?.id || '';
    renderTabs();
    updateStream();
    $('screen-count').textContent = matches.length;
  } catch {}
}

function updateStream(){
  if(liveMatch === selected)return;
  stopStream?.();
  stopStream = null;
  liveMatch = selected;
  state = null; players = []; poses.clear();
  if(!selected){
    $('screen-stage').textContent = '等待对局';
    $('screen-round').textContent = '—';
    score.textContent = '';
    return;
  }
  stopStream = watchState('/api/live?match=' + encodeURIComponent(selected), payload => {
    state = payload; players = unpack(payload); reached = performance.now();
    const keys = new Set(players.map(p => p.id));
    for(const p of players){
      const pos = poses.get(p.id);
      if(!pos || Math.hypot(p.x-pos.x, p.y-pos.y) > 180) poses.set(p.id, {x:p.x,y:p.y,xv:0});
    }
    for(const id of [...poses.keys()]) if(!keys.has(id)) poses.delete(id);
    const current = matches.find(m => m.id === selected);
    $('screen-stage').textContent = current?.custom ? ('自定义房间 ' + current.custom) : '快速匹配对局';
    const duel = payload.duel || current;
    $('screen-round').textContent = duel ? (duel.round + ' / ' + duel.rounds) : '—';
    score.textContent = '红 ' + (duel?.wins?.['1'] ?? 0) + ' : ' + (duel?.wins?.['2'] ?? 0) + ' 蓝';
  });
}

startRenderer({
  canvas, ctx, size, poses, ground, sprites, color,
  teacher: true, showNames: () => true, onError: () => {},
  frame: () => ({player:null, players, state, reached, predicted:null})
});

(async () => {
  try { roles = (await request('/api/info')).roles || []; } catch {}
  await refreshMatches();
  setInterval(refreshMatches, 1500);
})();
