import {
  buyUpgrade, clickCoin, collectOffline, createState, priceFactor, pull, pullPrice, pullWithTokens,
} from './game.js';
import { isNight } from './abilities.js';
import { EVENTS } from './config.js';
import { bannerAt } from './banners.js';
import { catchEvent, play } from './events.js';
import { claimDay, pendingDays, visit } from './daily.js';
import { formatNumber } from './format.js';
import { guideStep, isOpen, learn } from './guide.js';
import { buyLook, wearLook, wornLook } from './looks.js';
import { remelt, remeltGain } from './prestige.js';
import { claimAchievement, claimAll, claimOrder, fillOrders } from './quests.js';
import { claimTab, loadState, saveState } from './storage.js';
import { setMusic, wakeMusic } from './music.js';
import { pauseAudio, setMuted, sound } from './sound.js';
import { exportCode, readCode } from './transfer.js';
import {
  confirmRemelt, confirmReset, showAbout, showCharacter, showDaily, showLoaded, showLooks, showOffline, showRemelted, showTabLost, showTransfer,
  whenClosed,
} from './ui/dialogs.js';
import { $, pinUrl, setText } from './ui/dom.js';
import { createEvents } from './ui/events.js';
import { createForge } from './ui/forge.js';
import { createGuide } from './ui/guide.js';
import { createMenu, loadAssets } from './ui/menu.js';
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

const guide = createGuide({
  getState: () => state,
  onLearn(id) {
    learn(state, id);
    save();
    guide.render();
  },
});

const menu = createMenu({ onAbout: showAbout });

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
  showCharacter(state, id, isOpen(state, 'looks') ? () => openLooks(id) : null);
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
  guide.render();
}

function renderAll() {
  stage.renderTeam(state);
  stage.renderMetal(state);
  panel.render(state);
  menu.render(state);
  renderTick();
}

function renderSound() {
  setMuted(state.muted);
  setMusic(state.music);
  for (const button of document.querySelectorAll('[data-sound]')) {
    const effects = button.dataset.sound === 'muted';
    const off = effects ? state.muted : !state.music;
    button.setAttribute('aria-pressed', String(off));
    button.setAttribute('aria-label', `${off ? 'Включить' : 'Выключить'} ${effects ? 'звуки' : 'музыку'}`);
  }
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

// Те же кнопки есть и в меню, значки берём со сцены.
for (const button of document.querySelectorAll('[data-sound]')) {
  const key = button.dataset.sound;
  if (!button.childElementCount) button.innerHTML = $(`.stage-sound [data-sound=${key}]`).innerHTML;
  button.addEventListener('click', () => {
    state[key] = !state[key];
    renderSound();
    save();
  });
}

// Браузер разрешает звук только после нажатия, поэтому музыка вступает с первым кликом.
for (const type of ['click', 'keydown']) document.addEventListener(type, () => { if (active) wakeMusic(); });

/** Начинает играть с другого состояния. Звук и музыка остаются как были. Возвращает офлайн-доход. */
function replaceState(next) {
  state = Object.assign(next, { muted: state.muted, music: state.music });
  fillOrders(state);
  visit(state);
  timers = {};
  events.clear();
  away = null; // приветствие для прежнего прогресса уже не нужно
  const earned = collectOffline(state);
  save();
  renderAll();
  return earned;
}

$('#daily').addEventListener('click', openDaily);
$('#open-menu').addEventListener('click', () => menu.open());

$('#reset').addEventListener('click', () => confirmReset(() => replaceState(createState())));

$('#transfer').addEventListener('click', () => showTransfer({
  getState: () => state,
  getCode: () => exportCode(state),
  readCode,
  onLoad(next) {
    const earned = replaceState(next);
    menu.close();
    // Окно подтверждения закрывается этим же кликом, итог показываем после него.
    setTimeout(() => { if (active) (earned.amount > 0 ? showOffline(state, earned) : showLoaded()); });
  },
}));

claimTab(() => {
  active = false;
  setMusic(false);
  showTabLost();
});

/** Всё, что видно сразу после загрузки. Остальные картинки браузер догрузит сам. */
const firstImages = () => [
  'assets/hero.webp', 'assets/coin.webp',
  ...Object.keys(state.team).map((id) => pinUrl(id, wornLook(state, id))),
  ...EVENTS.kinds.map((e) => `assets/events/${e.id}.webp`),
];

/** Что показать, когда игрок в первый раз выйдет из меню. */
let away = collectOffline(state);
function welcome() {
  if (!active || !away) return;
  if (away.amount > 0) showOffline(state, away);
  if (pendingDays(state) && isOpen(state, 'daily') && guideStep(state) !== 'daily') whenClosed(() => { if (active) openDaily(); });
}

fillOrders(state);
visit(state);
renderSound();
renderAll();
save();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  pauseAudio(document.hidden);
});
window.addEventListener('pagehide', save);

await loadAssets(firstImages());
if (active) menu.open(welcome);
else $('#loading').hidden = true;
lastTick = Date.now();
setInterval(tick, TICK_MS);
setInterval(save, SAVE_MS);
