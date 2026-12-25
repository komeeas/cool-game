// Вкладка «Плавка»: престиж.
import { PRESTIGE } from '../config.js';
import { ingotMultiplier, prestigeLuck } from '../game.js';
import { formatNumber, formatPercent } from '../format.js';
import { earnedFor, ingotsFor, remeltGain } from '../prestige.js';
import { ingotWord } from './dialogs.js';
import { $, setText } from './dom.js';

export function createForge({ onRemelt }) {
  const button = $('#remelt');
  button.addEventListener('click', onRemelt);

  return {
    render(state) {
      if ($('#view-forge').hidden) return;
      const gain = ingotsFor(state.earned);
      const total = remeltGain(state);
      setText($('#ingots'), `${formatNumber(state.ingots)} ${ingotWord(state.ingots)}`);
      setText($('#forge-now'), state.remelts
        ? `+${formatPercent(ingotMultiplier(state.ingots) - 1)} к доходу и +${prestigeLuck(state.remelts)} к удаче`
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
