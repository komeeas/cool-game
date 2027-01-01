// Вкладка «Плавка»: переплавка монеты за слитки.
import { PRESTIGE } from '../config.js';
import { foreverTeam } from '../forever.js';
import { ingotMultiplier, prestigeLuck } from '../game.js';
import { formatNumber, formatPercent, plural } from '../format.js';
import { earnedFor, ingotsFor, remeltGain, unlockFor } from '../prestige.js';
import { ingotWord } from './dialogs.js';
import { $, setText } from './dom.js';

export function createForge({ onRemelt }) {
  const button = $('#remelt');
  button.addEventListener('click', onRemelt);

  return {
    render(state) {
      if ($('#view-forge').hidden) return;
      const gain = ingotsFor(state.earned, state.remelts);
      const total = remeltGain(state);
      const team = foreverTeam(state).length;
      setText($('#ingots'), `${formatNumber(state.ingots)} ${ingotWord(state.ingots)}`);
      setText($('#forge-team'), team
        ? `В команде ${team} ${plural(team, 'персонаж', 'персонажа', 'персонажей')} с уровнями: переплавка их не тронет.`
        : 'Команды пока нет: персонажи выпадают из капсул и остаются навсегда.');
      setText($('#forge-now'), state.remelts
        ? `+${formatPercent(ingotMultiplier(state.ingots) - 1)} к доходу и +${prestigeLuck(state.remelts)} к удаче`
        : `Каждый слиток навсегда даёт +${formatPercent(PRESTIGE.incomePerIngot)} к доходу, каждая переплавка +1 к удаче`);

      const unlock = unlockFor(state.remelts);
      const from = gain ? earnedFor(gain, state.remelts) : 0;
      const to = gain ? earnedFor(gain + 1, state.remelts) : unlock;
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
