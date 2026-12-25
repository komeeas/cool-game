// Правая панель: вкладки, гача с улучшениями и команда.
import { abilityText } from '../abilities.js';
import { BANNER, CHARACTERS, DAILY, LOOKS, RANKS, SIGIL_UPGRADES, SPECIAL_RANK, UPGRADES } from '../config.js';
import {
  bonusChance, characterById, characterIncome, discountFactor, fusionChance, pityLimit, priceFactor, pullPrice,
  pullsToPity, pullsToSS, rankOdds, upgradeCost, withoutBoosts,
} from '../game.js';
import { formatDuration, formatNumber, formatPercent, plural } from '../format.js';
import { lookStatus, wornLook } from '../looks.js';
import { isForever } from '../forever.js';
import { isAway } from '../trips.js';
import {
  bossMultiplier, powerBonus, restBonus, sigilCost, speedBonus, squadDamage, squadMembers, timeBonus, trophyBonus,
} from '../bosses.js';
import { $, pinUrl, setText } from './dom.js';

/** Как меняется эффект улучшения: [подпись, функция значения от состояния]. */
const EFFECTS = {
  luck: ['Шанс персонажа S', (s) => formatPercent(rankOdds(s).find((o) => o.rank === 'S').chance)],
  discount: ['Скидка на капсулы', (s) => formatPercent(1 - discountFactor(s))],
  pity: ['Капсул до A или выше не больше', (s) => String(pityLimit(s))],
  bonus: ['Шанс бесплатной капсулы', (s) => formatPercent(bonusChance(s))],
  fusion: ['Шанс +2 уровней за дубль', (s) => formatPercent(fusionChance(s))],
};

const SIGIL_EFFECTS = {
  power: ['Урон отряда', (s) => `+${formatPercent(powerBonus(s))}`],
  speed: ['Техника удара', (s) => `быстрее на ${formatPercent(speedBonus(s))}`],
  time: ['Время боя', (s) => `+${timeBonus(s)} с`],
  trophy: ['Печатей за победу', (s) => `+${trophyBonus(s)}`],
  rest: ['Возрождение босса', (s) => `−${formatPercent(restBonus(s))}`],
};

const HOW_TO_GET = { SS: 'Только с баннера', [SPECIAL_RANK]: `За ${DAILY.rewards.length} дней в игре` };
const capsules = (n) => `${n} ${plural(n, 'капсулу', 'капсулы', 'капсул')}`;

/** getBanner() возвращает баннер, который идёт сейчас. */
export function createPanel({ getBanner, onPull, onTokens, onUpgrade, onSigil, onPick, onLook, onTab }) {
  const tabs = [...document.querySelectorAll('[role=tab]')];
  function selectTab(tab) {
    for (const t of tabs) {
      const active = t === tab;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      $(`#${t.getAttribute('aria-controls')}`).hidden = !active;
    }
    onTab();
  }
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const open = tabs.filter((t) => !t.hidden);
      const next = open[(open.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : open.length - 1)) % open.length];
      selectTab(next);
      next.focus();
    });
  });

  $('#odds').innerHTML = RANKS.map((r) => `<li data-rank="${r.id}"><b>${r.id}</b><span></span></li>`).join('');
  const oddsCells = [...document.querySelectorAll('#odds span')];

  /** Строки улучшений одинаковые для монет и печатей: отличается только эффект и цена. */
  function buildUpgrades(list, effects, onBuy) {
    return list.map((u) => {
      const row = document.createElement('li');
      row.dataset.upgrade = u.id;
      const [label, value] = effects[u.id];
      row.innerHTML = `
        <div class="up-text">
          <h3>${u.name} <small></small></h3>
          <p>${label}: <span class="up-now"></span></p>
        </div>
        <button type="button" class="buy"></button>`;
      const button = $('button', row);
      button.addEventListener('click', () => onBuy(u.id));
      return { u, button, level: $('small', row), now: $('.up-now', row), value };
    });
  }

  const rows = buildUpgrades(UPGRADES, EFFECTS, onUpgrade);
  $('#upgrades').append(...rows.map((r) => r.button.closest('li')));
  const sigilRows = buildUpgrades(SIGIL_UPGRADES, SIGIL_EFFECTS, onSigil);
  $('#sigil-upgrades').append(...sigilRows.map((r) => r.button.closest('li')));

  // Улучшения живут внутри «Гачи»: сверху «Монеты», справа «Печати».
  let upgradeMode = 'coins';
  const upgradeModes = [[$('#mode-coins'), 'coins'], [$('#mode-sigils'), 'sigils']];
  for (const [button, mode] of upgradeModes) {
    button.addEventListener('click', () => {
      upgradeMode = mode;
      if (latest) render(latest);
      else renderUpgradeModes();
      onTab();
    });
  }

  function renderUpgradeModes() {
    for (const [button, mode] of upgradeModes) button.setAttribute('aria-pressed', String(mode === upgradeMode));
    // Пока улучшения не открылись, плашка спрятана и списков не видно вовсе.
    const shut = $('#upgrade-modes').hidden;
    $('#upgrades-part').hidden = shut || upgradeMode !== 'coins';
    $('#sigil-part').hidden = shut || upgradeMode !== 'sigils';
  }

  const pullButtons = [...document.querySelectorAll('[data-pull]')].map((el) => ({ el, count: Number(el.dataset.pull) }));
  for (const { el, count } of pullButtons) el.addEventListener('click', () => onPull(count, onBanner));

  const tokenButton = $('#use-tokens');
  tokenButton.addEventListener('click', () => onTokens(onBanner));

  let onBanner = false; // какие капсулы выбраны
  let shown = null; // нарисованный баннер
  let latest = null;
  const modes = [[$('#mode-usual'), false], [$('#mode-banner'), true]];
  for (const [button, value] of modes) {
    button.addEventListener('click', () => {
      onBanner = value;
      for (const [other, mode] of modes) other.setAttribute('aria-pressed', String(mode === onBanner));
      render(latest);
      renderClock(latest);
    });
  }

  function renderBanner(banner) {
    shown = banner.id;
    const hero = characterById[banner.ss];
    $('#banner').dataset.banner = banner.id;
    setText($('#banner-shift'), banner.name);
    setText($('#banner-name'), hero.name);
    $('#banner-hero').src = pinUrl(hero.id);
    const ability = abilityText(hero.id);
    $('#banner-ability').innerHTML = `<b>${ability.name}.</b> ${ability.text}`;
    $('#banner-featured').innerHTML = banner.featured.map((id) => {
      const c = characterById[id];
      return `<li data-rank="${c.rank}"><b>${c.rank}</b><img src="${pinUrl(id)}" alt="${c.name}"></li>`;
    }).join('');
    setText($('#banner-next'), `Следующий баннер: ${banner.next.name}, ${characterById[banner.next.ss].name}`);
  }

  /** Часы идут и без действий игрока: баннер может смениться прямо во время игры. */
  function renderClock(state) {
    const banner = getBanner();
    if (banner.id !== shown) { renderBanner(banner); render(state); }
    if (onBanner) setText($('#banner-time'), `Ещё ${formatDuration(Math.max(60, (banner.endsAt - Date.now()) / 1000))}`);
  }

  const teamModes = [[$('#mode-pins'), $('#team-pins')], [$('#mode-looks'), $('#team-looks')], [$('#mode-acts'), $('#team-acts')]];
  for (const [button, part] of teamModes) {
    button.addEventListener('click', () => {
      for (const [other, view] of teamModes) {
        other.setAttribute('aria-pressed', String(view === part));
        view.hidden = view !== part;
      }
      onTab();
    });
  }
  $('#looks').addEventListener('click', (e) => {
    const card = e.target.closest('button[data-look]');
    if (card) onLook(card.dataset.id, card.dataset.look);
  });

  function renderLooks(state) {
    setText($('#looks-count'), `${Object.keys(state.looks).length} из ${LOOKS.length}`);
    setText($('#looks-tokens'), `У тебя ${state.tokens} ${plural(state.tokens, 'жетон', 'жетона', 'жетонов')}`);
    $('#looks').innerHTML = LOOKS.map((l) => {
      const c = characterById[l.character];
      const status = lookStatus(state, l.id);
      const text = { worn: 'Надет', owned: 'Куплен', sale: `${l.price} ${plural(l.price, 'жетон', 'жетона', 'жетонов')}` }[status];
      const image = `<span class="card-rank">${c.rank}</span><img src="${pinUrl(c.id, l.id)}" alt="" loading="lazy">`;
      return status === 'locked'
        ? `<li><div class="card locked" data-rank="${c.rank}">${image}<strong>Нет персонажа</strong><span>Найди его в капсулах</span></div></li>`
        : `<li><button type="button" class="card" data-rank="${c.rank}" data-id="${c.id}" data-look="${l.id}">${image}<strong>${l.name}</strong><span>${c.name}</span><em data-status="${status}">${text}</em></button></li>`;
    }).join('');
  }

  $('#collection').addEventListener('click', (e) => {
    const card = e.target.closest('button[data-id]');
    if (card) onPick(card.dataset.id);
  });

  let prices = {};
  let sigilPrices = {};
  /** Доступность кнопок зависит от монет, поэтому обновляется на каждом тике. */
  function renderAffordable(state) {
    for (const { el, count } of pullButtons) {
      const share = Math.min(1, state.coins / prices[count]);
      el.disabled = share < 1;
      el.style.setProperty('--ready', share.toFixed(3));
    }
    for (const { u, button } of rows) button.disabled = prices[u.id] === null || state.coins < prices[u.id];
    for (const { u, button } of sigilRows) button.disabled = sigilPrices[u.id] === null || state.sigils < sigilPrices[u.id];
  }

  function render(state) {
    latest = state;
    const banner = onBanner ? getBanner() : null;
    $('#banner').hidden = !onBanner;
    $('#machine').toggleAttribute('hidden', onBanner);
    $('#pull').classList.toggle('on-banner', onBanner);
    prices = {};
    for (const { el, count } of pullButtons) {
      prices[count] = pullPrice(state, count, banner);
      setText($('.price', el), formatNumber(prices[count]));
    }
    tokenButton.hidden = state.tokens < 1;
    tokenButton.disabled = state.tokens < priceFactor(banner);
    setText($('span', tokenButton), onBanner ? `За жетоны, по ${BANNER.price} за капсулу` : 'За жетоны');
    setText($('b', tokenButton), formatNumber(state.tokens));

    const left = pullsToPity(state);
    setText($('#pity'), left === 1
      ? 'Следующая капсула — точно A или выше'
      : `A или выше точно выпадет за ${capsules(left)}`);
    $('#pity-bar').style.setProperty('--fill', String(1 - (left - 1) / pityLimit(state)));
    for (const id of ['#ss-pity', '#ss-pity-bar', '#banner-next']) $(id).hidden = !onBanner;
    if (onBanner) {
      const toSS = pullsToSS(state);
      const { name } = characterById[banner.ss];
      setText($('#ss-pity'), toSS === 1 ? `Следующая капсула — точно ${name}` : `${name} точно выпадет за ${capsules(toSS)}`);
      $('#ss-pity-bar').style.setProperty('--fill', String(1 - (toSS - 1) / BANNER.pity));
    }
    rankOdds(state, { banner }).forEach((o, i) => {
      oddsCells[i].parentElement.hidden = o.chance === 0;
      setText(oddsCells[i], formatPercent(o.chance));
    });
    $('#odds').classList.toggle('wide', onBanner);

    for (const { u, button, level, now, value } of rows) {
      const lv = state.upgrades[u.id];
      prices[u.id] = upgradeCost(state, u.id);
      const maxed = prices[u.id] === null;
      setText(level, `${lv}/${u.max}`);
      const next = maxed ? '' : ` → ${value({ ...state, upgrades: { ...state.upgrades, [u.id]: lv + 1 } })}`;
      setText(now, value(state) + next);
      setText(button, maxed ? 'Максимум' : formatNumber(prices[u.id]));
      button.classList.toggle('maxed', maxed);
      button.setAttribute('aria-label', maxed ? `${u.name}: максимум` : `Улучшить «${u.name}» за ${formatNumber(prices[u.id])}`);
    }

    // Печати: та же разметка, но цены в печатях и эффекты боевые.
    for (const { u, button, level, now, value } of sigilRows) {
      const lv = state.sigilUpgrades[u.id];
      sigilPrices[u.id] = sigilCost(state, u.id);
      const maxed = sigilPrices[u.id] === null;
      setText(level, `${lv}/${u.max}`);
      const next = maxed ? '' : ` → ${value({ ...state, sigilUpgrades: { ...state.sigilUpgrades, [u.id]: lv + 1 } })}`;
      setText(now, value(state) + next);
      const label = maxed ? 'Максимум' : `${formatNumber(sigilPrices[u.id])}<small>печатей</small>`;
      if (button.dataset.label !== label) {
        button.dataset.label = label;
        button.innerHTML = label;
      }
      button.classList.toggle('maxed', maxed);
      button.setAttribute('aria-label', maxed ? `${u.name}: максимум` : `Улучшить «${u.name}» за ${formatNumber(sigilPrices[u.id])} ${plural(sigilPrices[u.id], 'печать', 'печати', 'печатей')}`);
    }
    setText($('#sigils-count'), formatNumber(state.sigils));
    const squad = squadMembers(state);
    setText($('#sigils-combat'), squad.length
      ? `Отряд: ${squad.length} из 5, урон ${formatNumber(squadDamage(state))} за удар. Корон: ${state.bossKills} (+${formatPercent(bossMultiplier(state) - 1)} к доходу).`
      : `Боевой отряд не собран: собери его в «Команде», во вкладке «Активности». Корон: ${state.bossKills} (+${formatPercent(bossMultiplier(state) - 1)} к доходу).`);

    renderUpgradeModes();
    renderLooks(state);
    const found = Object.keys(state.team).length;
    setText($('#found'), `${found} из ${CHARACTERS.length}`);
    $('#collection').innerHTML = [...CHARACTERS].reverse().map((c) => {
      const lv = state.team[c.id];
      const body = `<span class="card-rank">${c.rank}</span><img src="${pinUrl(c.id, lv ? wornLook(state, c.id) : null)}" alt="" loading="lazy">`;
      return lv
        ? `<li><button type="button" class="card" data-rank="${c.rank}" data-id="${c.id}">${body}
            <strong>${c.name}</strong><span>${c.rank === SPECIAL_RANK ? `Дней ${state.days}` : `Ур. ${lv}`} · ${isAway(state, c.id) ? 'в походе' : `${formatNumber(characterIncome(withoutBoosts(state), c.id))}/&NoBreak;с`}</span>${isForever(state, c.id) ? '<em>Навсегда</em>' : ''}</button></li>`
        : `<li><div class="card locked" data-rank="${c.rank}">${body}<strong>${state.discovered[c.id] ? c.name : 'Не найден'}</strong><span>${state.discovered[c.id] ? 'Найди снова' : HOW_TO_GET[c.rank] ?? `Ранг ${c.rank}`}</span></div></li>`;
    }).join('');
    renderAffordable(state);
  }

  // Обучение открывает плашку улучшений позже первого показа: сверяем видимость списков на каждом тике.
  return { render, renderAffordable, renderClock, syncModes: renderUpgradeModes };
}
