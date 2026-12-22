import {
  advance, buyUpgrade, clickCoin, collectOffline, createState, pull, pullPrice, pullWithTokens,
} from './game.js';
import { isNight } from './abilities.js';
import { formatNumber } from './format.js';
import { remelt, remeltGain } from './prestige.js';
import { claimAchievement, claimAll, claimOrder, fillOrders } from './quests.js';
import { claimTab, loadState, saveState } from './storage.js';
import { setMuted, sound } from './sound.js';
import {
  confirmRemelt, confirmReset, showCharacter, showOffline, showRemelted, showTabLost,
} from './ui/dialogs.js';
import { $ } from './ui/dom.js';
import { createForge } from './ui/forge.js';
import { createPanel } from './ui/panel.js';
import { createQuests } from './ui/quests.js';
import { createReveal } from './ui/reveal.js';
import { createStage } from './ui/stage.js';

const TICK_MS = 100;
const SAVE_MS = 5000;
const TOKEN_BATCH = 10; // жетонов за одно открытие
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
    const click = clickCoin(state);
    sound.coin(click.big);
    renderTick();
    return click;
  },
  onPick: (id) => showCharacter(state, id),
});

const panel = createPanel({
  onTab: () => renderTick(),
  onPull: doPull,
  onTokens: doTokens,
  onUpgrade(id) {
    if (!buyUpgrade(state, id)) return;
    sound.buy();
    save();
    renderAll();
  },
  onPick: (id) => showCharacter(state, id),
});

const quests = createQuests({
  onOrder: (index) => reward(claimOrder(state, index)),
  onAchievement: (id) => reward(claimAchievement(state, id)),
  onAll: () => reward(claimAll(state)),
});

const forge = createForge({
  onRemelt: () => confirmRemelt(remeltGain(state), () => {
    const gained = remelt(state);
    if (!gained) return;
    timers = {};
    sound.remelt();
    save();
    renderAll();
    stage.recast();
    // Окно подтверждения закрывается этим же кликом, итог показываем после него.
    setTimeout(() => { if (active) showRemelted(state, gained); }, 900);
  }),
});

const reveal = createReveal();

function reward(tokens) {
  if (!tokens) return;
  sound.reward();
  save();
  renderAll();
}

function doPull(count) {
  const results = pull(state, count);
  if (!results) return;
  showCapsules(results, (s) => {
    const price = pullPrice(s, count);
    return { label: 'Ещё раз', price: formatNumber(price), enabled: s.coins >= price, run: () => doPull(count) };
  });
}

function doTokens() {
  const results = pullWithTokens(state, Math.min(TOKEN_BATCH, state.tokens));
  if (!results) return;
  showCapsules(results, (s) => (
    s.tokens ? { label: 'Ещё за жетоны', price: formatNumber(s.tokens), enabled: true, run: doTokens } : null
  ));
}

function showCapsules(results, again) {
  save();
  renderAll();
  reveal.show(results, again);
  reveal.renderAffordable(state);
}

function renderTick() {
  state.night = isNight(new Date().getHours());
  stage.renderNumbers(state);
  panel.renderAffordable(state);
  quests.render(state);
  forge.render(state);
  reveal.renderAffordable(state);
}

function renderAll() {
  stage.renderTeam(state);
  stage.renderMetal(state);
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
  if (result.amount > 0) showOffline(state, result);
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
  fillOrders(state);
  timers = {};
  save();
  renderAll();
}));

claimTab(() => {
  active = false;
  showTabLost();
});

fillOrders(state);
renderMute();
offline();
renderAll();
save();
setInterval(tick, TICK_MS);
setInterval(save, SAVE_MS);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);
