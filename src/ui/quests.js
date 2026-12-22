// Вкладка «Задания». Строки создаются один раз и обновляются на месте, чтобы не терять фокус.
import { ACHIEVEMENTS, ACTIVE_ORDERS } from '../config.js';
import { formatNumber, plural } from '../format.js';
import { achievementView, orderView, readyCount } from '../quests.js';
import { $, setText } from './dom.js';

const tokenWord = (n) => `${n} ${plural(n, 'жетон', 'жетона', 'жетонов')}`;

function createRow(list, onClaim) {
  const el = document.createElement('li');
  el.innerHTML = `
    <div class="quest-text"><h3></h3><p></p><div class="bar" aria-hidden="true"></div></div>
    <button type="button" class="buy"></button>`;
  const button = $('button', el);
  button.addEventListener('click', onClaim);
  list.append(el);
  const parts = { title: $('h3', el), progress: $('p', el), bar: $('.bar', el), button };

  return (view) => {
    el.hidden = !view; // цепочка достижений пройдена до конца
    if (!view) return;
    setText(parts.title, view.title);
    const step = view.tiers ? ` · ступень ${view.tier + 1} из ${view.tiers}` : '';
    setText(parts.progress, `${formatNumber(view.value)} из ${formatNumber(view.target)}${step}`);
    parts.bar.style.setProperty('--fill', (view.value / view.target).toFixed(3));
    button.disabled = !view.done;
    setText(button, view.done ? `Забрать ${view.reward}` : tokenWord(view.reward));
    button.setAttribute('aria-label', `${view.done ? 'Забрать' : 'Награда:'} ${tokenWord(view.reward)}. ${view.title}`);
  };
}

export function createQuests({ onOrder, onAchievement, onAll }) {
  const orders = Array.from({ length: ACTIVE_ORDERS }, (_, i) => createRow($('#orders'), () => onOrder(i)));
  const achievements = ACHIEVEMENTS.map(({ id }) => [id, createRow($('#achievements'), () => onAchievement(id))]);
  const badge = $('#quest-badge');
  const claimAll = $('#claim-all');
  claimAll.addEventListener('click', onAll);

  return {
    render(state) {
      const ready = readyCount(state);
      badge.hidden = ready === 0;
      setText(badge, String(ready));
      if ($('#view-quests').hidden) return;
      claimAll.disabled = ready === 0;
      orders.forEach((update, i) => update(orderView(state, state.orders[i])));
      for (const [id, update] of achievements) update(achievementView(state, id));
      $('#achievements-done').hidden = achievements.some(([id]) => achievementView(state, id));
    },
  };
}
