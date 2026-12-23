import {
  buyUpgrade, clickCoin, collectOffline, createState, priceFactor, pull, pullPrice, pullWithTokens,
} from './game.js';
import { isNight } from './abilities.js';
import { bannerAt } from './banners.js';
import { catchEvent, play } from './events.js';
import { claimDay, pendingDays, visit } from './daily.js';
import { formatNumber } from './format.js';
import { buyLook, wearLook } from './looks.js';
import { remelt, remeltGain } from './prestige.js';
import { claimAchievement, claimAll, claimOrder, fillOrders } from './quests.js';
import { claimTab, loadState, saveState } from './storage.js';
import { setMusic, wakeMusic } from './music.js';
import { pauseAudio, setMuted, sound } from './sound.js';
import { exportCode, readCode } from './transfer.js';
import {
  confirmRemelt, confirmReset, showCharacter, showDaily, showLoaded, showLooks, showOffline, showRemelted, showTabLost, showTransfer,
  whenClosed,
} from './ui/dialogs.js';
import { $, setText } from './ui/dom.js';
import { createEvents } from './ui/events.js';
import { createForge } from './ui/forge.js';
import { createPanel } from './ui/panel.js';
import { createQuests } from './ui/quests.js';
import { createReveal } from './ui/reveal.js';
import { createStage } from './ui/stage.js';

const TICK_MS = 100;
const SAVE_MS = 5000;
const TOKEN_BATCH = 10; // капсул за одно открытие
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
  onPick: openCharacter,
});

const getBanner = () => bannerAt(Date.now());

const panel = createPanel({
  getBanner,
  onTab: () => renderTick(),
  onPull: doPull,
  onTokens: doTokens,
  onUpgrade(id) {
    if (!buyUpgrade(state, id)) return;
    sound.buy();
    save();
    renderAll();
  },
  onPick: openCharacter,
  onLook: openLooks,
});

const quests = createQuests({
  onOrder: (index) => reward(claimOrder(state, index)),
  onAchievement: (id) => reward(claimAchievement(state, id)),
  onAll: () => reward(claimAll(state)),
});

const forge = createForge({
  onRemelt: () => confirmRemelt(state, remeltGain(state), () => {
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

const events = createEvents({
  onCatch(id) {
    const prize = catchEvent(state, id);
    sound.reward();
    save();
    renderAll();
    return prize;
  },
});

function reward(tokens) {
  if (!tokens) return;
  sound.reward();
  save();
  renderAll();
}

function doPull(count, onBanner) {
  const results = pull(state, count, Math.random, onBanner ? getBanner() : null);
  if (!results) return;
  showCapsules(results, (s) => {
    const price = pullPrice(s, count, onBanner ? getBanner() : null);
    return { label: 'Ещё раз', price: formatNumber(price), enabled: s.coins >= price, run: () => doPull(count, onBanner) };
  });
}

function doTokens(onBanner) {
  const banner = onBanner ? getBanner() : null;
  const price = priceFactor(banner);
  const results = pullWithTokens(state, Math.min(TOKEN_BATCH, Math.floor(state.tokens / price)), Math.random, banner);
  if (!results) return;
  showCapsules(results, (s) => (
    s.tokens >= price ? { label: 'Ещё за жетоны', price: formatNumber(s.tokens), enabled: true, run: () => doTokens(onBanner) } : null
  ));
}

function showCapsules(results, again) {
  save();
  renderAll();
  reveal.show(state, results, again);
  reveal.renderAffordable(state);
}

function openCharacter(id) {
  showCharacter(state, id, () => openLooks(id));
}

/** look — какой облик показать сразу, по умолчанию надетый. */
function openLooks(character, look) {
  const apply = (done, play) => {
    if (!done) return;
    play();
    save();
    renderAll();
  };
  showLooks(state, character, {
    look,
    onBuy: (id) => apply(buyLook(state, id), sound.reward),
    onWear: (id) => apply(wearLook(state, character, id), sound.buy),
  });
}

function openDaily() {
  showDaily(state, () => {
    const got = claimDay(state);
    if (got) sound.reward();
    save();
    renderAll();
    return got;
  });
}

function renderDaily() {
  const ready = pendingDays(state);
  $('#daily-badge').hidden = ready === 0;
  setText($('#daily-badge'), String(ready));
  $('#daily').setAttribute('aria-label', ready ? 'Награда за вход: можно забрать' : 'Награда за вход');
}

function renderTick() {
  renderDaily();
  state.night = isNight(new Date().getHours());
  stage.renderNumbers(state);
  events.renderEffects(state);
  panel.renderClock(state);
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

function renderSound() {
  setMuted(state.muted);
  setMusic(state.music);
  $('#mute').setAttribute('aria-pressed', String(state.muted));
  $('#mute').setAttribute('aria-label', state.muted ? 'Включить звуки' : 'Выключить звуки');
  $('#music').setAttribute('aria-pressed', String(!state.music));
  $('#music').setAttribute('aria-label', state.music ? 'Выключить музыку' : 'Включить музыку');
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
    state.effects = {};
    offline();
  } else {
    const hits = play(state, timers, seconds);
    if (hits.length && !reveal.isOpen()) stage.showHits(hits);
    events.tick(state, seconds);
  }
  lastTick = now;
  if (visit(state)) save(); // наступила полночь
  renderTick();
}

$('#mute').addEventListener('click', () => {
  state.muted = !state.muted;
  renderSound();
  save();
});

$('#music').addEventListener('click', () => {
  state.music = !state.music;
  renderSound();
  save();
});

// Браузер разрешает звук только после нажатия, поэтому музыка вступает с первым кликом.
for (const type of ['click', 'keydown']) document.addEventListener(type, () => { if (active) wakeMusic(); });

/** Начинает играть с другого состояния. Звук и музыка остаются как были. Возвращает офлайн-доход. */
function replaceState(next) {
  state = Object.assign(next, { muted: state.muted, music: state.music });
  fillOrders(state);
  visit(state);
  timers = {};
  events.clear();
  const away = collectOffline(state);
  save();
  renderAll();
  return away;
}

$('#daily').addEventListener('click', openDaily);

$('#reset').addEventListener('click', () => confirmReset(() => replaceState(createState())));

$('#transfer').addEventListener('click', () => showTransfer({
  getState: () => state,
  getCode: () => exportCode(state),
  readCode,
  onLoad(next) {
    const away = replaceState(next);
    // Окно подтверждения закрывается этим же кликом, итог показываем после него.
    setTimeout(() => { if (active) (away.amount > 0 ? showOffline(state, away) : showLoaded()); });
  },
}));

claimTab(() => {
  active = false;
  setMusic(false);
  showTabLost();
});

fillOrders(state);
visit(state);
renderSound();
offline();
renderAll();
save();
// Новичку календарь не показываем: сначала пусть увидит саму игру, о награде скажет значок.
if (pendingDays(state) && state.stats.clicks > 0) whenClosed(() => { if (active) openDaily(); });
setInterval(tick, TICK_MS);
setInterval(save, SAVE_MS);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  pauseAudio(document.hidden);
});
window.addEventListener('pagehide', save);
