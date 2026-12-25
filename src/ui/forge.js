// Вкладка «Плавка»: престиж.
import { GUIDE, PRESTIGE } from '../config.js';
import { foreverTeam, freeIngots, KEEPABLE, keepPrice, keepStatus } from '../forever.js';
import { ingotMultiplier, prestigeLuck } from '../game.js';
import { wornLook } from '../looks.js';
import { formatNumber, formatPercent } from '../format.js';
import { earnedFor, ingotsFor, remeltGain } from '../prestige.js';
import { ingotWord } from './dialogs.js';
import { $, pinUrl, setText } from './dom.js';

const TRIPS_FROM = GUIDE.find((g) => g.id === 'trips').from;

export function createForge({ onRemelt, onPick }) {
  const button = $('#remelt');
  button.addEventListener('click', onRemelt);
  $('#keep-list').addEventListener('click', (e) => {
    const card = e.target.closest('button[data-id]');
    if (card) onPick(card.dataset.id);
  });

  let drawn = '';
  /** Кого можно оставить навсегда: сначала дешёвые. Перерисовывается, только если что-то изменилось. */
  function renderKeep(state) {
    const free = freeIngots(state);
    const key = JSON.stringify([free, state.kept, state.discovered, state.worn]);
    const count = foreverTeam(state).length;
    setText($('#keep-count'), count < TRIPS_FROM
      ? `Сейчас таких ${count}. Когда станет ${TRIPS_FROM}, откроются походы.`
      : `Сейчас таких ${count}.`);
    if (key === drawn) return;
    drawn = key;
    $('#keep-list').innerHTML = KEEPABLE.map((c) => {
      const status = keepStatus(state, c.id);
      const price = keepPrice(c.id);
      const image = `<span class="card-rank">${c.rank}</span><img src="${pinUrl(c.id, status === 'locked' ? null : wornLook(state, c.id))}" alt="" loading="lazy">`;
      if (status === 'locked') return `<li><div class="card locked" data-rank="${c.rank}">${image}<strong>Не найден</strong><span>Найди его в капсулах</span></div></li>`;
      const label = status === 'kept' ? 'Навсегда' : `${price} ${ingotWord(price)}`;
      return `<li><button type="button" class="card" data-rank="${c.rank}" data-id="${c.id}">${image}<strong>${c.name}</strong><em data-status="${status === 'kept' ? '' : free >= price ? 'sale' : 'poor'}">${label}</em></button></li>`;
    }).join('');
  }

  return {
    render(state) {
      if ($('#view-forge').hidden) return;
      const gain = ingotsFor(state.earned);
      const total = remeltGain(state);
      setText($('#ingots'), `${formatNumber(freeIngots(state))} ${ingotWord(freeIngots(state))}`);
      renderKeep(state);
      setText($('#forge-now'), state.remelts
        ? `${state.spent ? `Всего отлито ${formatNumber(state.ingots)}: ` : ''}+${formatPercent(ingotMultiplier(state.ingots) - 1)} к доходу и +${prestigeLuck(state.remelts)} к удаче`
        : `Каждый слиток навсегда даёт +${formatPercent(PRESTIGE.incomePerIngot)} к доходу, каждая переплавка +1 к удаче`);

      const from = gain ? earnedFor(gain) : 0;
      const to = gain ? earnedFor(gain + 1) : PRESTIGE.unlock;
      const left = formatNumber(Math.max(1, Math.ceil(to - state.earned)));
      setText($('#forge-status'), gain
        ? `До прибавки заработай ещё ${left}`
        : `Переплавка даст ${PRESTIGE.firstReward} ${ingotWord(PRESTIGE.firstReward)}. Заработай ещё ${left}`);
      $('#forge-bar').style.setProperty('--fill', Math.max(0, Math.min(1, (state.earned - from) / (to - from))).toFixed(3));
      button.disabled = gain === 0;
      setText(button, gain ? `Переплавить: +${formatNumber(total)} ${ingotWord(total)}` : 'Переплавить монету');
    },
  };
}
