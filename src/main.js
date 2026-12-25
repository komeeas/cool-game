import {
  buyUpgrade, clickCoin, collectOffline, createState, priceFactor, pull, pullPrice, pullWithTokens, redeemPromo,
} from './game.js';
import { isNight } from './abilities.js';
import { COMBO, EVENTS } from './config.js';
import { bannerAt } from './banners.js';
import { catchEvent, play } from './events.js';
import { claimDay, pendingDays, visit } from './daily.js';
import { formatNumber } from './format.js';
import { guideStep, isOpen, learn } from './guide.js';
import { buyLook, wearLook, wornLook } from './looks.js';
import { remelt, remeltGain } from './prestige.js';
import { claimAchievement, claimAll, claimOrder, fillOrders } from './quests.js';
import { claimTab, loadRev, loadState, saveRev, saveState, useSlot } from './storage.js';
import { connectVk } from './vk.js';
import { createCloud } from './cloud.js';
import { rewardAd } from './ads.js';
import { setMusic, wakeMusic } from './music.js';
import { pauseAudio, setMuted, sound } from './sound.js';
import { exportCode, readCode } from './transfer.js';
import {
  confirmRemelt, confirmReset, showAbout, showAdFailed, showAdReward, showCharacter, showDaily, showLoaded, showLooks, showOffline, showPromo, showRemelted, showTabLost, showTransfer,
  whenClosed,
} from './ui/dialogs.js';
import { createActivities } from './ui/activities.js';
import { createAds } from './ui/ads.js';
import { createBosses } from './ui/bosses.js';
import { createFight } from './ui/fight.js';
import { $, pinUrl, setText } from './ui/dom.js';
import { createEvents } from './ui/events.js';
import { createForge } from './ui/forge.js';
import { createGuide } from './ui/guide.js';
import { createMenu, loadAssets } from './ui/menu.js';
import { createPanel } from './ui/panel.js';
import { createQuests } from './ui/quests.js';
import { createReveal } from './ui/reveal.js';
import { createStage } from './ui/stage.js';
import { createTrips } from './ui/trips.js';
import { autoSquad, buySigilUpgrade, startFight, toggleSquad } from './bosses.js';
import { improve, keep } from './forever.js';
import { arrive, claimTrip, recallTrip, startTrip } from './trips.js';

const TICK_MS = 100;
const SAVE_MS = 5000;
const TOKEN_BATCH = 10; // капсул за одно открытие
const SLEEP_SECONDS = 300; // дольше — считаем, что компьютер спал, и начисляем офлайн-доход

// Облако ВКонтакте: 1000 обращений в час на игрока, одно сохранение — до четырёх.
const CLOUD_IDLE = 40000; // мс между сохранениями, если ничего важного не случилось
const CLOUD_SOON = 20000; // после покупки, награды или переплавки

const vk = await connectVk().catch(() => {
  window.loadingFailed();
  return new Promise(() => {}); // без библиотеки ВКонтакте прогресс не загрузить, ждём кнопку «Попробовать ещё раз»
});
if (vk) useSlot(`vk:${vk.userId}`);

let state = loadState();
const cloud = vk && createCloud({ storage: vk.storage, rev: loadRev(), onRev: saveRev });
if (cloud) {
  const newer = await cloud.check().catch(() => null); // без связи играем с тем, что есть на устройстве
  if (newer) state = Object.assign(newer, { muted: state.muted, music: state.music });
}
let lastCloud = Date.now();
let urgent = false;
let timers = {};
let lastTick = Date.now();
let active = true;

function saveLocal() {
  if (!active) return;
  state.lastSeen = Date.now();
  saveState(state);
}

/** Сохраняет после действия игрока: в облако это уйдёт раньше обычного. */
function save() {
  saveLocal();
  urgent = true;
}

const stage = createStage({
  onClick() {
    const click = clickCoin(state);
    sound.coin(click.big || click.combo >= 25);
    if ([COMBO.start, 25, 50, 100].includes(click.combo)) window.KapsulmonNative?.thump();
    else window.KapsulmonNative?.tap();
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
  onSigil(id) {
    if (!buySigilUpgrade(state, id)) return;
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
  onPick: openCharacter,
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

const tripDone = (result, play) => {
  if (!result) return result;
  play();
  save();
  renderAll();
  return result;
};
// В Android-версии ближайшее возвращение из похода ставим напоминалкой на телефоне.
function scheduleTripAlerts() {
  const native = window.KapsulmonNative;
  if (!native) return;
  const going = Object.values(state.trips).filter((t) => !t.home && t.endsAt > Date.now());
  if (going.length) native.notifyTrip(Math.min(...going.map((t) => t.endsAt)));
  else native.cancelTrip();
}
const withAlerts = (result) => { if (result) scheduleTripAlerts(); return result; };
const trips = createTrips({
  getState: () => state,
  onStart: (id, party) => withAlerts(tripDone(startTrip(state, id, party), sound.buy)),
  onClaim: (id) => withAlerts(tripDone(claimTrip(state, id), sound.reward)),
  onRecall: (id) => withAlerts(tripDone(recallTrip(state, id), sound.buy)),
  onPick: openCharacter,
});
scheduleTripAlerts(); // поход, начатый в прошлый заход, тоже должен напомнить о себе

const fight = createFight({
  getState: () => state,
  onEnd(ended) {
    // Бой закончился: награда уже в состоянии, сохраняем сразу.
    if (ended.won) {
      sound.reward();
      window.KapsulmonNative?.thump();
    }
    save();
    renderAll();
  },
  onHit(kind) {
    if (kind === 'tap') sound.coin(false);
    if (kind === 'win') sound.reward();
  },
});

const bosses = createBosses({
  onToggle(id) {
    if (!toggleSquad(state, id)) return;
    sound.buy();
    save();
    renderAll();
  },
  onAuto() {
    if (!autoSquad(state)) return;
    sound.buy();
    save();
    renderAll();
  },
  onFight(bossId) {
    if (!fight.open(startFight(state, bossId))) return;
    sound.buy();
    window.KapsulmonNative?.tap();
  },
  onPick: openCharacter,
});

const activities = createActivities({
  onShow() { renderTick(); },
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

const menu = createMenu({ onAbout: () => showAbout({ cloud: Boolean(cloud) }) });
// Правила ВКонтакте не разрешают переносить прогресс между версиями игры.
$('#transfer').hidden = Boolean(vk);

const ads = createAds({
  isReady: () => Boolean(vk?.isAdReady()),
  async onWatch() {
    pauseAudio(true);
    const watched = await vk.showAd();
    pauseAudio(asleep);
    if (!active) return;
    const rewarded = watched && rewardAd(state);
    reward(rewarded);
    if (rewarded) showAdReward(state);
    else showAdFailed();
  },
});

const events = createEvents({
  onCatch(id) {
    const prize = catchEvent(state, id);
    sound.reward();
    save();
    renderAll();
    return prize;
  },
});

function reward(got) {
  if (!got) return;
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
  const apply = (done, play) => {
    if (!done) return;
    play();
    save();
    renderAll();
    openCharacter(id); // в том же окне сразу видно новое
  };
  showCharacter(state, id, {
    onLooks: isOpen(state, 'looks') ? () => openLooks(id) : null,
    onKeep: isOpen(state, 'keep') ? () => apply(keep(state, id), sound.reward) : null,
    onImprove: () => apply(improve(state, id), sound.reward),
  });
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
  panel.syncModes();
  quests.render(state);
  ads.render(state);
  trips.render(state);
  activities.render();
  bosses.renderHome(state);
  bosses.render(state);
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
    fight.tick();
    // Бой идёт своим ходом: после его конца успеваем сохранить награду до следующего тика.
    if (!ads.isWatching()) events.tick(state, seconds); // за рекламой событие не поймать
  }
  lastTick = now;
  if (arrive(state, now)) { // кто-то вернулся из похода к монете
    save();
    renderAll();
  }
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
  fight.abort(); // бой шёл со старой командой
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

$('#promo').addEventListener('click', () => showPromo({
  onRedeem(code) {
    const result = redeemPromo(state, code);
    if (result.error) return result;
    sound.reward();
    save();
    renderAll();
    return result;
  },
}));

function stop(where) {
  active = false;
  setMusic(false);
  showTabLost(where);
}

claimTab(() => stop('в другой вкладке'));

/** Продолжает с прогресса, который сделали на другом устройстве. */
function adopt(newer) {
  const earned = replaceState(newer);
  if (earned.amount > 0) showOffline(state, earned);
  else showLoaded();
}

async function saveToCloud(options) {
  if (!cloud || !active) return;
  lastCloud = Date.now();
  urgent = false;
  const known = cloud.isKnown();
  const newer = await cloud.push(() => state, options).catch(() => null); // связь пропала — попробуем в следующий раз
  if (!newer || !active) return;
  if (known) stop('на другом устройстве');
  else adopt(newer); // при запуске не было связи, и облако прочитали только сейчас
}

let asleep = false;
/** Игру свернули или вернули. ВКонтакте сообщает об этом сам, браузер — через видимость вкладки. */
async function setAsleep(value) {
  if (value === asleep) return;
  asleep = value;
  pauseAudio(asleep);
  if (asleep) {
    saveLocal();
    saveToCloud({ trust: true });
  } else if (cloud && active) {
    const newer = await cloud.check().catch(() => null);
    if (newer && active) adopt(newer);
  }
}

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
document.addEventListener('visibilitychange', () => setAsleep(document.hidden));
vk?.onHide(() => setAsleep(true));
vk?.onShow(() => setAsleep(false));
// Если сообщение о возвращении потерялось, игру разбудит первое же нажатие.
document.addEventListener('pointerdown', () => setAsleep(false), true);
window.addEventListener('pagehide', saveLocal);

await loadAssets(firstImages());
if (active) menu.open(welcome);
else $('#loading').hidden = true;
lastTick = Date.now();
setInterval(tick, TICK_MS);
setInterval(saveLocal, SAVE_MS);
if (cloud) setInterval(() => { if (!asleep && Date.now() - lastCloud > (urgent ? CLOUD_SOON : CLOUD_IDLE)) saveToCloud(); }, 1000);
