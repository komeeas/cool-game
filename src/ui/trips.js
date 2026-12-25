// Раздел «Походы» на вкладке «Команда»: маршруты, сбор отряда и добыча.
import { CHARACTERS, FIND_INCOME, PARTY_SIZE, SKILL_PRICES, TRIPS } from '../config.js';
import { abilityText } from '../abilities.js';
import { formatClock, formatDuration, formatNumber, formatPercent, plural } from '../format.js';
import { characterById, steadyIncome } from '../game.js';
import { canImprove, foreverTeam, skillLevel } from '../forever.js';
import { isOpen } from '../guide.js';
import { wornLook } from '../looks.js';
import {
  activeTeam, canStart, FINDS, findsLeft, isSuited, readyToGo, readyTrips, secondsLeft, tripById, tripPower, tripReward, tripStatus,
} from '../trips.js';
import { fragmentWord, showInfo } from './dialogs.js';
import { $, findUrl, FRAGMENT, pinUrl, setText } from './dom.js';

const tokenWord = (n) => `${n} ${plural(n, 'жетон', 'жетона', 'жетонов')}`;
const hourWord = (n) => `${n} ${plural(n, 'час', 'часа', 'часов')}`;
const timeLeft = (seconds) => (seconds < 60 ? formatClock(seconds) : formatDuration(seconds));

/**
 * onStart(id, party), onClaim(id) -> добыча, onRecall(id) меняют состояние и возвращают, получилось ли.
 * onPick(id) открывает карточку персонажа.
 */
export function createTrips({ getState, onStart, onClaim, onRecall, onPick }) {
  const list = $('#trips');
  const badges = [$('#team-badge'), $('#trips-badge')];

  const faces = (state, party) => `<ul class="party">${party.map((id) => (
    `<li><img src="${pinUrl(id, wornLook(state, id))}" alt="${characterById[id].name}"></li>`)).join('')}</ul>`;

  function card(state, trip) {
    const status = tripStatus(state, trip.id);
    const going = state.trips[trip.id];
    const finds = trip.finds.map((f) => (state.finds[f.id]
      ? `<li><button type="button" data-find="${f.id}" aria-label="${f.name}"><img src="${findUrl(f.id)}" alt=""></button></li>`
      : `<li class="unknown"><img src="${findUrl(f.id)}" alt="Ещё не найдено"></li>`)).join('');
    const action = {
      idle: `<button type="button" class="main-button" data-act="gather">Собрать отряд</button>`,
      going: `${going ? faces(state, going.party) : ''}
        <div class="trip-way"><p><span data-left></span></p><div class="bar" aria-hidden="true"></div></div>
        <button type="button" class="trip-recall" data-act="recall">Вернуть</button>`,
      done: `${going ? faces(state, going.party) : ''}<button type="button" class="main-button" data-act="claim">Забрать добычу</button>`,
    }[status];
    return `<li class="trip" data-trip="${trip.id}" data-status="${status}">
      <div class="trip-head"><div><h3>${trip.name}</h3><p>${hourWord(trip.hours)}</p></div><ul class="finds">${finds}</ul></div>
      <div class="trip-act">${action}</div></li>`;
  }

  /** Сбор отряда: нажатие на персонажа добавляет его или убирает. */
  function gather(id) {
    const state = getState();
    const trip = tripById[id];
    const ready = readyToGo(state);
    const working = activeTeam(state).length;
    const order = CHARACTERS.filter((c) => ready.includes(c.id))
      .sort((a, b) => tripPower(id, b.id) - tripPower(id, a.id));
    let party = [];
    const income = steadyIncome(state);
    showInfo(`
      <h2>${trip.name}</h2>
      <p>Выбери до ${PARTY_SIZE} персонажей. Кому здесь привычно, те приносят вдвое больше.</p>
      <ul class="crew">${order.map((c) => `
        <li><button type="button" data-member="${c.id}" data-rank="${c.rank}" aria-pressed="false">
          <b>${c.rank}</b><img src="${pinUrl(c.id, wornLook(state, c.id))}" alt=""><span>${c.name}</span>${isSuited(id, c.id) ? '<em>×2</em>' : ''}
        </button></li>`).join('')}</ul>
      <div class="crew-bottom">
        <p id="crew-text" aria-live="polite"></p>
        <button type="button" class="main-button" id="crew-go">Отправить на ${hourWord(trip.hours)}</button>
        <button type="button" class="text-button" data-close>Закрыть</button>
      </div>`);
    const go = $('#crew-go');
    const buttons = [...document.querySelectorAll('[data-member]')];
    function update() {
      const full = party.length === PARTY_SIZE;
      const last = working - party.length <= 1; // последний остаётся у монеты
      for (const b of buttons) {
        const picked = party.includes(b.dataset.member);
        b.setAttribute('aria-pressed', String(picked));
        b.disabled = !picked && (full || last);
      }
      go.disabled = !canStart(state, id, party);
      if (!party.length) {
        setText($('#crew-text'), !ready.length ? 'Все, кто с тобой навсегда, уже в пути.'
          : working > 1 ? 'В походе персонажи не кликают, а их способности не работают.' : 'Кто-то один должен остаться у монеты. Открой ещё капсул.');
        return;
      }
      const { tokens, fragments, chance } = tripReward(state, id, party);
      const away = steadyIncome({ ...state, trips: { ...state.trips, [id]: { party, endsAt: Infinity, home: false } } });
      $('#crew-text').innerHTML = `<b>${tokenWord(tokens)}</b> и <b>${fragmentWord(fragments)}</b>, ${findsLeft(state, id).length ? 'находка' : `ещё ${tokenWord(trip.extra)}`} с шансом <b>${formatPercent(chance)}</b><br>Доход пока их нет: ${formatNumber(income)} → ${formatNumber(away)}/&NoBreak;с`;
    }
    for (const b of buttons) {
      b.addEventListener('click', () => {
        const { member } = b.dataset;
        party = party.includes(member) ? party.filter((c) => c !== member) : [...party, member];
        update();
      });
    }
    go.addEventListener('click', () => { if (onStart(id, party)) $('#info').close(); });
    update();
  }

  function claim(id) {
    const got = onClaim(id);
    if (!got) return;
    const state = getState();
    const again = canStart(state, id, got.party);
    showInfo(`
      <h2>Отряд вернулся</h2>
      ${got.find ? `<div class="find-big"><img src="${findUrl(got.find.id)}" alt=""></div><h3 class="find-name">${got.find.name}</h3><p>${got.find.note}</p>
        <p><b>+${formatPercent(FIND_INCOME)} к доходу навсегда</b></p>` : ''}
      <p class="trip-loot">+${tokenWord(got.tokens + got.extra)}</p>
      <p class="trip-loot">${FRAGMENT}+${fragmentWord(got.fragments)}</p>
      ${got.find || got.extra ? '' : `<p>${findsLeft(state, id).length ? 'Находка в этот раз не попалась.' : 'Все находки на этом маршруте уже у тебя.'}</p>`}
      <button type="button" class="main-button" data-close autofocus>Забрать</button>
      ${again ? '<button type="button" class="quiet-button wide" id="trip-again">Отправить их снова</button>' : ''}`);
    $('#trip-again')?.addEventListener('click', () => { onStart(id, got.party); $('#info').close(); });
  }

  function recall(id) {
    showInfo(`
      <h2>Вернуть отряд?</h2>
      <p>Персонажи сразу вернутся к монете, но с пустыми руками.</p>
      <div class="row">
        <button type="button" class="main-button" data-close autofocus>Пусть идут</button>
        <button type="button" class="quiet-button" id="confirm-recall" data-close>Вернуть</button>
      </div>`);
    // Пока окно открыто, отряд мог дойти сам: тогда добыча останется.
    $('#confirm-recall').addEventListener('click', () => onRecall(id));
  }

  function showFind(id) {
    const find = FINDS.find((f) => f.id === id);
    showInfo(`
      <div class="find-big"><img src="${findUrl(id)}" alt=""></div>
      <h2>${find.name}</h2>
      <p>${find.note}</p>
      <p><b>+${formatPercent(FIND_INCOME)} к доходу</b></p>
      <button type="button" class="main-button" data-close autofocus>Закрыть</button>`);
  }

  list.addEventListener('click', (e) => {
    const find = e.target.closest('[data-find]');
    if (find) return showFind(find.dataset.find);
    const button = e.target.closest('[data-act]');
    if (!button) return undefined;
    return { gather, claim, recall }[button.dataset.act](button.closest('[data-trip]').dataset.trip);
  });

  $('#skills').addEventListener('click', (e) => {
    const card = e.target.closest('button[data-id]');
    if (card) onPick(card.dataset.id);
  });

  function renderSkills(state) {
    $('#fragments').innerHTML = `${FRAGMENT}${fragmentWord(state.fragments)}`;
    const mine = foreverTeam(state);
    $('#skills').innerHTML = [...CHARACTERS].reverse().filter((c) => mine.includes(c.id)).map((c) => {
      const level = skillLevel(state, c.id);
      const text = level === SKILL_PRICES.length ? 'Максимум' : canImprove(state, c.id) ? 'Улучшить' : '';
      return `<li><button type="button" class="card" data-rank="${c.rank}" data-id="${c.id}"><span class="card-rank">${c.rank}</span>
        <img src="${pinUrl(c.id, wornLook(state, c.id))}" alt=""><strong>${c.name}</strong><span>${abilityText(c.id, state).name}</span>
        <span class="pips" role="img" aria-label="Улучшена ${level} из ${SKILL_PRICES.length}">${SKILL_PRICES.map((_, i) => `<i ${i < level ? 'class="on"' : ''}></i>`).join('')}</span>
        ${text ? `<em>${text}</em>` : ''}</button></li>`;
    }).join('');
  }

  let drawn = '';
  return {
    /** Вызывается на каждом тике. Карточки перерисовываются, только если что-то изменилось. */
    render(state) {
      const ready = isOpen(state, 'trips') ? readyTrips(state) : 0;
      for (const badge of badges) {
        badge.hidden = ready === 0;
        setText(badge, String(ready));
      }
      const done = TRIPS.filter((t) => tripStatus(state, t.id) === 'done').length;
      const away = TRIPS.filter((t) => tripStatus(state, t.id) === 'going').length;
      setText($('#act-trips-status'), done ? `Ждут добычу: ${done}` : away ? `В пути: ${away}` : 'Отряды свободны');
      if ($('#view-team').hidden || $('#act-trips').hidden) return;
      const key = JSON.stringify([state.trips, state.finds, state.worn, state.fragments, state.skills, foreverTeam(state), TRIPS.map((t) => tripStatus(state, t.id))]);
      if (key !== drawn) {
        drawn = key;
        list.innerHTML = TRIPS.map((t) => card(state, t)).join('');
        renderSkills(state);
        const found = Object.keys(state.finds).length;
        setText($('#finds-count'), `Находок ${found} из ${FINDS.length}${found ? `: +${formatPercent(found * FIND_INCOME)} к доходу` : ''}`);
      }
      for (const { id, hours } of TRIPS) {
        if (tripStatus(state, id) !== 'going') continue;
        const left = secondsLeft(state, id);
        const el = $(`[data-trip=${id}]`, list);
        setText($('[data-left]', el), `Ещё ${timeLeft(left)}`);
        $('.bar', el).style.setProperty('--fill', (1 - left / (hours * 3600)).toFixed(3));
      }
    },
  };
}
