// Правая панель: вкладки, гача с улучшениями и команда.
import { CHARACTERS, RANKS, UPGRADES } from '../config.js';
import {
  bonusChance, characterIncome, discountFactor, fusionChance, pityLimit, pullPrice, pullsToPity, rankOdds, upgradeCost,
} from '../game.js';
import { formatNumber, formatPercent, plural } from '../format.js';
import { $, pinUrl, setText } from './dom.js';

/** Как меняется эффект улучшения: [подпись, функция значения от состояния]. */
const EFFECTS = {
  luck: ['Шанс персонажа S', (s) => formatPercent(rankOdds(s).at(-1).chance)],
  discount: ['Скидка на капсулы', (s) => formatPercent(1 - discountFactor(s))],
  pity: ['Капсул до A или S не больше', (s) => String(pityLimit(s))],
  bonus: ['Шанс бесплатной капсулы', (s) => formatPercent(bonusChance(s))],
  fusion: ['Шанс +2 уровней за дубль', (s) => formatPercent(fusionChance(s))],
};

export function createPanel({ onPull, onTokens, onUpgrade, onPick, onTab }) {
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
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next);
      next.focus();
    });
  });

  $('#odds').innerHTML = RANKS.map((r) => `<li data-rank="${r.id}"><b>${r.id}</b><span></span></li>`).join('');
  const oddsCells = [...document.querySelectorAll('#odds span')];

  $('#upgrades').innerHTML = UPGRADES.map((u) => `
    <li data-upgrade="${u.id}">
      <div class="up-text">
        <h3>${u.name} <small></small></h3>
        <p>${EFFECTS[u.id][0]}: <span class="up-now"></span></p>
      </div>
      <button type="button" class="buy"></button>
    </li>`).join('');
  const rows = UPGRADES.map((u) => {
    const row = $(`[data-upgrade=${u.id}]`);
    const button = $('button', row);
    button.addEventListener('click', () => onUpgrade(u.id));
    return { u, button, level: $('small', row), now: $('.up-now', row) };
  });

  const pullButtons = [...document.querySelectorAll('[data-pull]')].map((el) => ({ el, count: Number(el.dataset.pull) }));
  for (const { el, count } of pullButtons) el.addEventListener('click', () => onPull(count));

  const tokenButton = $('#use-tokens');
  tokenButton.addEventListener('click', () => onTokens());

  $('#collection').addEventListener('click', (e) => {
    const card = e.target.closest('button[data-id]');
    if (card) onPick(card.dataset.id);
  });

  let prices = {};
  /** Доступность кнопок зависит от монет, поэтому обновляется на каждом тике. */
  function renderAffordable(state) {
    for (const { el, count } of pullButtons) {
      const share = Math.min(1, state.coins / prices[count]);
      el.disabled = share < 1;
      el.style.setProperty('--ready', share.toFixed(3));
    }
    for (const { u, button } of rows) button.disabled = prices[u.id] === null || state.coins < prices[u.id];
  }

  return {
    renderAffordable,

    render(state) {
      prices = {};
      for (const { el, count } of pullButtons) {
        prices[count] = pullPrice(state, count);
        setText($('.price', el), formatNumber(prices[count]));
      }
      tokenButton.hidden = state.tokens < 1;
      setText($('b', tokenButton), formatNumber(state.tokens));

      const left = pullsToPity(state);
      setText($('#pity'), left === 1
        ? 'Следующая капсула — точно A или S'
        : `A или S точно выпадет за ${left} ${plural(left, 'капсулу', 'капсулы', 'капсул')}`);
      $('#pity-bar').style.setProperty('--fill', String(1 - (left - 1) / pityLimit(state)));
      rankOdds(state).forEach((o, i) => setText(oddsCells[i], formatPercent(o.chance)));

      for (const { u, button, level, now } of rows) {
        const lv = state.upgrades[u.id];
        prices[u.id] = upgradeCost(state, u.id);
        const value = EFFECTS[u.id][1];
        const maxed = prices[u.id] === null;
        setText(level, `${lv}/${u.max}`);
        const next = maxed ? '' : ` → ${value({ ...state, upgrades: { ...state.upgrades, [u.id]: lv + 1 } })}`;
        setText(now, value(state) + next);
        setText(button, maxed ? 'Максимум' : formatNumber(prices[u.id]));
        button.classList.toggle('maxed', maxed);
        button.setAttribute('aria-label', maxed ? `${u.name}: максимум` : `Улучшить «${u.name}» за ${formatNumber(prices[u.id])}`);
      }

      const found = Object.keys(state.team).length;
      setText($('#found'), `${found} из ${CHARACTERS.length}`);
      $('#collection').innerHTML = [...CHARACTERS].reverse().map((c) => {
        const lv = state.team[c.id];
        const body = `<span class="card-rank">${c.rank}</span><img src="${pinUrl(c.id)}" alt="" loading="lazy">`;
        return lv
          ? `<li><button type="button" class="card" data-rank="${c.rank}" data-id="${c.id}">${body}
              <strong>${c.name}</strong><span>Ур. ${lv} · ${formatNumber(characterIncome(state, c.id))}/с</span></button></li>`
          : `<li><div class="card locked" data-rank="${c.rank}">${body}<strong>${state.discovered[c.id] ? c.name : 'Не найден'}</strong><span>${state.discovered[c.id] ? 'Найди снова' : `Ранг ${c.rank}`}</span></div></li>`;
      }).join('');
      renderAffordable(state);
    },
  };
}
