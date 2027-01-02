// 斗地主 — 界面与输入。渲染层只读取引擎状态与事件，不回写规则数据。
import {
  createGame, nextRound, bid, play, pass, candidates,
  rankOf, suitOf, sortCards, RANK_JOKER_B,
} from './doudizhu-engine.mjs';
import { chooseBid, choosePlay } from './doudizhu-ai.mjs';

const HUMAN = 0;
const BOT_DELAY = 750;

const el = id => document.getElementById(id);
const handBox = el('dd-hand');
const overlay = el('dd-overlay');
const overlayTitle = el('dd-overlay-title');
const overlayText = el('dd-overlay-text');
const overlayButton = el('dd-overlay-button');
const overlayHint = el('dd-overlay-hint');
const toastBox = el('dd-toast');
const statusBox = el('dd-status');

const state = {
  game: null,
  selected: new Set(),
  hintList: [], hintIndex: 0,
  table: {},                 // 座位 → 最近动作（牌数组或 'pass'）
  timer: 0, paused: false, started: false,
};

// ---------------- 音效 ----------------
let audioCtx = null;
let soundOn = localStorage.getItem('doudizhu-sound') !== 'off';

function initAudio() {
  if (audioCtx) { if (audioCtx.state === 'suspended') audioCtx.resume(); return; }
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { audioCtx = null; }
}

// 首次任意交互即初始化音频上下文，绕开自动播放限制
document.addEventListener('pointerdown', initAudio, { once: true, capture: true });
document.addEventListener('keydown', initAudio, { once: true, capture: true });

function beep(freq, dur = .09, type = 'sine', gain = .1, sweepTo = 0) {
  if (!soundOn) return;
  initAudio();
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const amp = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (sweepTo) osc.frequency.exponentialRampToValueAtTime(sweepTo, audioCtx.currentTime + dur);
    amp.gain.setValueAtTime(gain, audioCtx.currentTime);
    amp.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + dur);
    osc.connect(amp).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch { /* 音频不可用时静默 */ }
}

const sfx = {
  deal: () => { beep(520, .05); setTimeout(() => beep(660, .05), 60); setTimeout(() => beep(780, .07), 120); },
  play: () => beep(640, .07, 'triangle'),
  pass: () => beep(240, .09),
  select: () => beep(880, .03, 'sine', .03),
  bomb: () => beep(150, .3, 'sawtooth', .07, 60),
  win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .12, 'triangle'), i * 110)); },
  lose: () => { [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, .14), i * 130)); },
};

// ---------------- 牌面 ----------------
const SUIT_CHAR = ['♠', '♥', '♣', '♦'];
const RANK_TEXT = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' };

function cardFace(id) {
  const rank = rankOf(id);
  const card = document.createElement('div');
  card.className = 'dd-card';
  if (id >= 52) {
    const big = id === 53;
    card.classList.add('dd-joker', big ? 'dd-joker-big' : 'dd-joker-small');
    card.innerHTML =
      `<span class="dd-joker-label">${big ? '大王' : '小王'}</span>` +
      `<svg class="dd-joker-art" viewBox="0 0 48 48" aria-hidden="true">` +
      // 小丑三尖帽 + 铃铛
      `<path class="dd-jk-hat-a" d="M24 16 L10 8 Q8 14 14 18 Z"/>` +
      `<circle class="dd-jk-ball" cx="9" cy="7" r="2.4"/>` +
      `<path class="dd-jk-hat-b" d="M24 16 L38 8 Q40 14 34 18 Z"/>` +
      `<circle class="dd-jk-ball" cx="39" cy="7" r="2.4"/>` +
      `<path class="dd-jk-hat-c" d="M24 14 Q19 3 26 2.5 Q30 8 26 14 Z"/>` +
      `<circle class="dd-jk-ball" cx="26.8" cy="2.6" r="2.4"/>` +
      // 脸
      `<circle class="dd-jk-face" cx="24" cy="28" r="10.5" stroke-width="1.2"/>` +
      `<circle class="dd-jk-eye" cx="20" cy="26" r="1.6"/>` +
      `<circle class="dd-jk-eye" cx="28" cy="26" r="1.6"/>` +
      `<circle class="dd-jk-nose" cx="24" cy="29.4" r="1.7"/>` +
      `<path class="dd-jk-smile" d="M20 32.5 Q24 36.5 28 32.5"/>` +
      // 褶领
      `<path class="dd-jk-ruff" d="M14.5 39.5 L17.5 42.5 L20.5 39.5 L24 43.5 L27.5 39.5 L30.5 42.5 L33.5 39.5"/>` +
      `</svg>`;
    return card;
  }
  const suit = SUIT_CHAR[suitOf(id)];
  card.classList.toggle('dd-red', suit === '♥' || suit === '♦');
  const rankText = RANK_TEXT[rank] || rank;
  card.innerHTML =
    `<span class="dd-corner">${rankText}<br>${suit}</span>` +
    `<span class="dd-watermark" aria-hidden="true">${suit}</span>`;
  return card;
}

function smallFace(id) {
  const s = cardFace(id);
  s.classList.add('dd-small');
  return s;
}

function miniBack() {
  const b = document.createElement('div');
  b.className = 'dd-back';
  return b;
}

function seatName(seat) {
  return seat === HUMAN ? '你' : seat === 1 ? '电脑·东' : '电脑·西';
}

// ---------------- 渲染 ----------------
function isSeatTurn(seat) {
  const g = state.game;
  if (!g) return false;
  return (g.phase === 'bid' && g.bidder === seat) || (g.phase === 'play' && g.turn === seat);
}

function centerNote(g) {
  if (g.phase === 'bid') {
    if (g.bidder === HUMAN) return '轮到你叫分';
    return `${seatName(g.bidder)}正在叫分…`;
  }
  if (g.phase === 'over') return '本局结束';
  if (!g.lastPlay) return isSeatTurn(HUMAN) ? '轮到你自由出牌' : `${seatName(g.turn)}自由出牌…`;
  if (isSeatTurn(HUMAN)) return '轮到你要牌';
  return `等 ${seatName(g.turn)} 行动…`;
}

function render() {
  const g = state.game;
  if (!g) return;

  el('dd-base').textContent = g.base || '–';
  el('dd-multiplier').textContent = `×${g.multiplier}`;
  el('dd-round').textContent = `第 ${g.round} 局`;
  for (const s of [0, 1, 2]) el(`dd-score-${s}`).textContent = g.scores[s];

  for (const seat of [1, 2]) {
    const box = el(`dd-seat-${seat}`);
    box.classList.toggle('dd-landlord', g.landlord === seat);
    box.classList.toggle('dd-active', isSeatTurn(seat));
    el(`dd-count-${seat}`).textContent = g.hands[seat].length;
    el(`dd-role-${seat}`).textContent = g.landlord === seat ? '地主' : '农民';
    const backs = el(`dd-backs-${seat}`);
    const wantBacks = Math.min(10, g.hands[seat].length);
    if (backs.children.length !== wantBacks) {
      backs.innerHTML = '';
      for (let i = 0; i < wantBacks; i++) backs.appendChild(miniBack());
    }
    renderPile(el(`dd-pile-${seat}`), state.table[seat]);
  }
  el('dd-seat-0').classList.toggle('dd-landlord', g.landlord === HUMAN);
  el('dd-seat-0').classList.toggle('dd-active', isSeatTurn(HUMAN));
  el('dd-role-0').textContent = g.landlord === HUMAN ? '地主' : '农民';
  el('dd-hand-count').textContent = `剩 ${g.hands[HUMAN].length} 张`;

  const bottomBox = el('dd-bottom');
  bottomBox.innerHTML = '';
  const reveal = g.landlord >= 0 || g.phase === 'over';
  for (const id of g.bottom) bottomBox.appendChild(reveal ? smallFace(id) : miniBack());
  el('dd-bottom-label').textContent = reveal ? '底牌' : '底牌（未翻）';
  el('dd-center-note').textContent = centerNote(g);

  renderHand(g);
  renderActions(g);
  statusBox.textContent = `你的累计 ${g.scores[HUMAN]} 分 · ${centerNote(g)}`;
}

function renderPile(pile, action) {
  pile.innerHTML = '';
  if (!action) return;
  if (action === 'pass') {
    const p = document.createElement('span');
    p.className = 'dd-pass-mark';
    p.textContent = '不要';
    pile.appendChild(p);
    return;
  }
  for (const id of action) pile.appendChild(smallFace(id));
}

function renderHand(g) {
  handBox.innerHTML = '';
  const hand = g.hands[HUMAN];
  if (!hand.length) {
    const empty = document.createElement('p');
    empty.className = 'dd-empty-hand';
    empty.textContent = '手牌已出完';
    handBox.appendChild(empty);
    return;
  }
  hand.forEach(id => {
    const card = cardFace(id);
    card.dataset.id = id;
    if (state.selected.has(id)) card.classList.add('dd-selected');
    // 选牌统一由 pointerdown/move 处理；click 只负责吞掉拖动结束时的多余点击
    card.addEventListener('click', () => { drag.moved = false; });
    handBox.appendChild(card);
  });
  // 自适应重叠：手牌多时压缩间距，保证整手牌在容器内全部可见
  layoutHand();
}

function renderActions(g) {
  const bidBar = el('dd-bid-bar');
  const playBar = el('dd-play-bar');
  if (g.phase === 'bid') {
    bidBar.hidden = g.bidder !== HUMAN;
    playBar.hidden = true;
    if (!bidBar.hidden) {
      for (const v of [1, 2, 3]) el(`dd-bid-${v}`).disabled = v <= g.currentBid;
    }
    return;
  }
  bidBar.hidden = true;
  playBar.hidden = g.phase !== 'play' || g.turn !== HUMAN;
  if (!playBar.hidden) {
    el('dd-pass').disabled = !g.lastPlay;
    el('dd-play-cards').disabled = state.selected.size === 0;
  }
}

function toggleCard(id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  sfx.select();
  const card = handBox.querySelector(`[data-id="${id}"]`);
  if (card) card.classList.toggle('dd-selected', state.selected.has(id));
  el('dd-play-cards').disabled = state.selected.size === 0;
}

// 按当前容器宽计算手牌重叠，保证整手牌都在容器内
function layoutHand() {
  const cards = handBox.querySelectorAll('.dd-card');
  if (cards.length <= 1) return;
  const cardWidth = cards[0].offsetWidth || 96;
  const avail = handBox.clientWidth - 24;
  const overlap = Math.max(6, Math.min(50, (avail - cardWidth) / (cards.length - 1)));
  for (let i = 1; i < cards.length; i++) cards[i].style.marginLeft = `${-overlap}px`;
}

window.addEventListener('resize', layoutHand);

// 按下滑动连续选牌：起手按下即选中/取消，滑过的牌跟着同样处理
const drag = { active: false, mode: null, lastId: null, moved: false };

function applySelect(card, on) {
  const id = Number(card.dataset.id);
  if (!Number.isInteger(id)) return;
  if (on) state.selected.add(id); else state.selected.delete(id);
  card.classList.toggle('dd-selected', on);
  el('dd-play-cards').disabled = state.selected.size === 0;
}

handBox.addEventListener('pointerdown', e => {
  const card = e.target.closest('.dd-card');
  if (!card || !card.dataset.id) return;
  drag.active = true;
  drag.moved = false;
  drag.lastId = Number(card.dataset.id);
  drag.mode = state.selected.has(drag.lastId) ? 'remove' : 'add';
  applySelect(card, drag.mode === 'add');
});

window.addEventListener('pointermove', e => {
  if (!drag.active) return;
  const hit = document.elementFromPoint(e.clientX, e.clientY);
  const card = hit && hit.closest ? hit.closest('#dd-hand .dd-card') : null;
  if (!card || !card.dataset.id || Number(card.dataset.id) === drag.lastId) return;
  drag.moved = true;
  drag.lastId = Number(card.dataset.id);
  applySelect(card, drag.mode === 'add');
});

window.addEventListener('pointerup', () => { drag.active = false; setTimeout(() => { drag.moved = false; }, 0); });
window.addEventListener('pointercancel', () => { drag.active = false; setTimeout(() => { drag.moved = false; }, 0); });

// 出牌区状态：新的一手出现时清掉旧牌，pass 各自保留
const bubbleTimers = {};

function setBubble(seat, text, sticky) {
  const b = el(`dd-bubble-${seat}`);
  if (!b) return;
  clearTimeout(bubbleTimers[seat]);
  b.textContent = text;
  b.classList.add('dd-show');
  if (sticky) {
    b.classList.add('dd-stick');
  } else {
    b.classList.remove('dd-stick');
    bubbleTimers[seat] = setTimeout(() => b.classList.remove('dd-show'), 1500);
  }
}

function clearBubble(seat) {
  clearTimeout(bubbleTimers[seat]);
  const b = el(`dd-bubble-${seat}`);
  if (b) b.classList.remove('dd-show', 'dd-stick');
}

function clearAllBubbles() {
  for (const seat of [0, 1, 2]) clearBubble(seat);
}

function syncTable() {
  const g = state.game;
  const last = g.events.at(-1);
  if (!last) return;
  if (last.type === 'play') {
    state.table = { [last.seat]: last.cards };
    clearAllBubbles();
    if (last.combo.type === 'rocket') setBubble(last.seat, '王炸！');
    else if (last.combo.type === 'bomb') setBubble(last.seat, '炸弹！');
  } else if (last.type === 'pass') {
    state.table[last.seat] = 'pass';
    setBubble(last.seat, '不要', true);
  } else if (last.type === 'finish') {
    // 保留牌面供结算参考
  } else {
    state.table = {};
    clearAllBubbles();
  }
}

// ---------------- 流程推进 ----------------
function schedule() {
  clearTimeout(state.timer);
  const g = state.game;
  if (!g || state.paused || g.phase === 'over') return;
  if (g.phase === 'bid' && g.bidder !== HUMAN) {
    state.timer = setTimeout(() => {
      try { bid(g, g.bidder, chooseBid(g, g.bidder)); } catch (err) { showToast(err.message); }
      afterAction();
    }, BOT_DELAY);
  } else if (g.phase === 'play' && g.turn !== HUMAN) {
    state.timer = setTimeout(() => {
      try {
        const move = choosePlay(g, g.turn);
        if (move) play(g, g.turn, move.cards);
        else pass(g, g.turn);
      } catch (err) { showToast(err.message); }
      afterAction();
    }, BOT_DELAY);
  }
}

function afterAction() {
  const g = state.game;
  if (!g) return;
  const last = g.events.at(-1);
  if (last && last.type === 'play') {
    const isBomb = last.combo.type === 'bomb' || last.combo.type === 'rocket';
    if (isBomb) { sfx.bomb(); showToast(last.combo.type === 'rocket' ? '火箭！倍数翻倍' : '炸弹！倍数翻倍'); }
    else sfx.play();
  } else if (last && last.type === 'pass') {
    sfx.pass();
  } else if (last && last.type === 'landlord') {
    sfx.deal();
    showToast(`${seatName(last.seat)}成为地主，底分 ${last.base}`);
  }
  syncTable();
  if (g.phase === 'over') { render(); showResult(); }
  else { render(); schedule(); }
}

function humanAct(fn) {
  const g = state.game;
  if (!g || state.paused) return;
  try {
    fn(g);
    state.selected.clear();
    state.hintList = [];
    afterAction();
  } catch (err) {
    showToast(err.message);
  }
}

const fmtDelta = d => `${d >= 0 ? '+' : ''}${d}`;

function deltaPill(name, d) {
  const cls = d >= 0 ? 'dd-up' : 'dd-down';
  return `<span class="dd-delta-pill ${cls}"><b>${name}</b>${fmtDelta(d)}</span>`;
}

function showResult() {
  const g = state.game;
  const out = g.lastOutcome;
  const iWon = out.winnerSeat === HUMAN || (out.winnerSeat !== out.landlord && out.landlord !== HUMAN);
  overlayTitle.textContent = iWon ? '胜利！' : '惜败';
  overlayTitle.classList.toggle('dd-win', iWon);
  overlayTitle.classList.toggle('dd-lose', !iWon);
  const springNote = out.spring ? (out.landlordWon ? ' · 春天 ×2' : ' · 反春 ×2') : '';
  const bombCount = out.bombCount + out.rocketCount;
  const bombNote = bombCount ? ` · 炸弹/火箭 ×${2 ** bombCount}` : '';
  overlayText.innerHTML =
    `<p class="dd-result-line">${out.landlordWon ? '地主' : '农民'}方胜 · 底分 ${out.base}${bombNote}${springNote} · 总倍数 ×${out.mult}</p>` +
    `<div class="dd-delta-row">${deltaPill('你', out.deltas[HUMAN])}${deltaPill('东', out.deltas[1])}${deltaPill('西', out.deltas[2])}</div>` +
    `<p class="dd-result-sub">累计　你 ${g.scores[HUMAN]} · 东 ${g.scores[1]} · 西 ${g.scores[2]}</p>`;
  overlayHint.textContent = '';
  overlayButton.textContent = '下一局';
  overlay.hidden = false;
  if (iWon) sfx.win(); else sfx.lose();
}

function showToast(text) {
  toastBox.textContent = text;
  toastBox.classList.add('dd-show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastBox.classList.remove('dd-show'), 1600);
}

// ---------------- 输入 ----------------
el('dd-bid-0').addEventListener('click', () => humanAct(g => bid(g, HUMAN, 0)));
el('dd-bid-1').addEventListener('click', () => humanAct(g => bid(g, HUMAN, 1)));
el('dd-bid-2').addEventListener('click', () => humanAct(g => bid(g, HUMAN, 2)));
el('dd-bid-3').addEventListener('click', () => humanAct(g => bid(g, HUMAN, 3)));

el('dd-play-cards').addEventListener('click', () => {
  const cards = sortCards([...state.selected]);
  if (!cards.length) return;
  humanAct(g => play(g, HUMAN, cards));
});

el('dd-pass').addEventListener('click', () => humanAct(g => pass(g, HUMAN)));

el('dd-hint').addEventListener('click', () => {
  const g = state.game;
  if (!g || g.phase !== 'play' || g.turn !== HUMAN) return;
  if (!state.hintList.length) {
    state.hintList = candidates(g, HUMAN).map(m => m.cards);
    state.hintIndex = 0;
  }
  if (!state.hintList.length) {
    showToast('没有能大过的牌，只能不要');
    return;
  }
  state.selected = new Set(state.hintList[state.hintIndex % state.hintList.length]);
  state.hintIndex += 1;
  renderHand(g);
  el('dd-play-cards').disabled = false;
  sfx.select();
});

// ---------------- 全屏 ----------------
const stage = el('dd-stage');
let immersive = false;   // 原生全屏不可用时的页面内铺满
let fsBusy = false;

function syncFullscreenUI() {
  const native = document.fullscreenElement === stage;
  const on = native || immersive;
  stage.classList.toggle('dd-immersive', immersive && !native);
  document.body.classList.toggle('dd-fs-lock', on);
  const btn = el('dd-fullscreen');
  btn.textContent = on ? '退出全屏' : '全屏';
  btn.setAttribute('aria-pressed', String(on));
  requestAnimationFrame(layoutHand);
}

// 原生全屏可能既不用 resolve 也不用 reject（某些内置浏览器 / iframe），给超时兜底
function requestNativeWithTimeout(ms) {
  if (!stage.requestFullscreen || !document.fullscreenEnabled) return Promise.resolve(false);
  return Promise.race([
    stage.requestFullscreen().then(() => document.fullscreenElement === stage).catch(() => false),
    new Promise(resolve => setTimeout(() => resolve(document.fullscreenElement === stage), ms)),
  ]);
}

async function toggleFullscreen() {
  if (fsBusy) return;
  fsBusy = true;
  try {
    if (document.fullscreenElement === stage) {
      try { await document.exitFullscreen(); } catch { /* 已退出 */ }
      immersive = false;
      syncFullscreenUI();
      return;
    }
    if (immersive) {
      immersive = false;
      syncFullscreenUI();
      return;
    }
    const ok = await requestNativeWithTimeout(350);
    immersive = !ok;
    syncFullscreenUI();
  } finally {
    fsBusy = false;
  }
}

document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === stage) immersive = false;
  syncFullscreenUI();
});
el('dd-fullscreen').addEventListener('click', toggleFullscreen);

document.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); return; }
  if (e.key === 'Escape' && immersive) {
    immersive = false;
    syncFullscreenUI();
    return;
  }
  if (!overlay.hidden) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); overlayButton.click(); }
    return;
  }
  const g = state.game;
  if (!g) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!el('dd-play-cards').disabled) el('dd-play-cards').click();
  } else if (e.key === 'Backspace' || e.key === 'Escape') {
    e.preventDefault();
    if (g.phase === 'play' && g.turn === HUMAN && g.lastPlay) el('dd-pass').click();
    else { state.selected.clear(); renderHand(g); el('dd-play-cards').disabled = true; }
  } else if (e.key === 'h' || e.key === 'H') {
    el('dd-hint').click();
  }
});

// ---------------- 工具 ----------------
el('dd-sound').addEventListener('click', () => {
  soundOn = !soundOn;
  localStorage.setItem('doudizhu-sound', soundOn ? 'on' : 'off');
  el('dd-sound').textContent = `声音：${soundOn ? '开' : '关'}`;
  el('dd-sound').setAttribute('aria-pressed', String(soundOn));
});

el('dd-pause').addEventListener('click', () => {
  state.paused = !state.paused;
  el('dd-pause').textContent = state.paused ? '继续' : '暂停';
  if (state.paused) {
    clearTimeout(state.timer);
    overlayTitle.textContent = '已暂停';
    overlayTitle.className = '';
    overlayText.textContent = '电脑与计时都已停住。';
    overlayHint.textContent = '';
    overlayButton.textContent = '继续';
    overlay.hidden = false;
  } else {
    overlay.hidden = true;
    render();
    schedule();
  }
});

overlayButton.addEventListener('click', () => {
  if (state.paused) { el('dd-pause').click(); return; }
  if (!state.started) { startGame(Math.floor(Math.random() * 2 ** 31)); return; }
  const g = state.game;
  if (g && g.phase === 'over') {
    nextRound(g);
    state.selected.clear();
    state.hintList = [];
    state.table = {};
    clearAllBubbles();
    overlay.hidden = true;
    render();
    sfx.deal();
    schedule();
  }
});

el('dd-restart').addEventListener('click', () => {
  clearTimeout(state.timer);
  state.paused = false;
  el('dd-pause').textContent = '暂停';
  state.started = false;
  overlayTitle.textContent = '斗地主';
  overlayTitle.className = '';
  overlay.hidden = true;
  startGame(Math.floor(Math.random() * 2 ** 31));
});

// ---------------- 启动 ----------------
function startGame(seed) {
  state.game = createGame(seed);
  state.selected.clear();
  state.hintList = [];
  state.table = {};
  state.started = true;
  clearAllBubbles();
  overlay.hidden = true;
  render();
  sfx.deal();
  schedule();
}

el('dd-sound').textContent = `声音：${soundOn ? '开' : '关'}`;
el('dd-sound').setAttribute('aria-pressed', String(soundOn));
overlayTitle.textContent = '斗地主';
overlayTitle.className = '';
overlayText.textContent = '叫分定地主，先出完手牌的一方获胜。点牌选中，出牌或不要。';
overlayHint.textContent = 'Enter 出牌 · H 提示 · Backspace 不要 · Esc 暂停选牌';
overlayButton.textContent = '开始对局';
overlay.hidden = false;
