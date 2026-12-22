import { advance, buyUpgrade, clickCoin, collectOffline, createState, pull } from './game.js';
import { claimTab, loadState, saveState } from './storage.js';
import { setMuted, sound } from './sound.js';
import { confirmReset, showCharacter, showOffline, showTabLost } from './ui/dialogs.js';
import { $ } from './ui/dom.js';
import { createPanel } from './ui/panel.js';
import { createReveal } from './ui/reveal.js';
import { createStage } from './ui/stage.js';

const TICK_MS = 100;
const SAVE_MS = 5000;
const SLEEP_SECONDS = 300; // дольше — считаем, что компьютер спал, и начисляем офлайн-доход

let state = loadState();
let timers = {};
let lastTick = Date.now();
let active = true;

const save = () => {
  if (!active) return;
  state.lastSeen = Date.now();
  saveState(state);
};

const stage = createStage({
  onClick() {
    const value = clickCoin(state);
    sound.coin();
    renderTick();
    return value;
  },
  onPick: (id) => showCharacter(state, id),
});

const panel = createPanel({
  onPull: doPull,
  onUpgrade(id) {
    if (!buyUpgrade(state, id)) return;
    sound.buy();
    save();
    renderAll();
  },
  onPick: (id) => showCharacter(state, id),
});

const reveal = createReveal({ onAgain: doPull });

function doPull(count) {
  const results = pull(state, count);
  if (!results) return;
  save();
  renderAll();
  reveal.show(results, count);
  reveal.renderAffordable(state);
}

function renderTick() {
  stage.renderNumbers(state);
  panel.renderAffordable(state);
  reveal.renderAffordable(state);
}

function renderAll() {
  stage.renderTeam(state);
  panel.render(state);
  renderTick();
}

function renderMute() {
  setMuted(state.muted);
  const button = $('#mute');
  button.setAttribute('aria-pressed', String(state.muted));
  button.setAttribute('aria-label', state.muted ? 'Включить звук' : 'Выключить звук');
}

function offline() {
  const result = collectOffline(state);
  if (result.amount > 0) showOffline(result);
}

function tick() {
  if (!active) return;
  const now = Date.now();
  const seconds = Math.max(0, (now - lastTick) / 1000);
  if (seconds > SLEEP_SECONDS) {
    state.lastSeen = lastTick;
    offline();
  } else {
    const hits = advance(state, timers, seconds);
    if (hits.length && !reveal.isOpen()) stage.showHits(hits);
  }
  lastTick = now;
  renderTick();
}

$('#mute').addEventListener('click', () => {
  state.muted = !state.muted;
  renderMute();
  save();
});

$('#reset').addEventListener('click', () => confirmReset(() => {
  const { muted } = state;
  state = Object.assign(createState(), { muted });
  timers = {};
  save();
  renderAll();
}));

claimTab(() => {
  active = false;
  showTabLost();
});

renderMute();
offline();
renderAll();
save();
setInterval(tick, TICK_MS);
setInterval(save, SAVE_MS);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);
