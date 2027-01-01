// Открытие капсул. Результат уже сохранён до анимации — закрыть окно безопасно.
import { RANKS } from '../config.js';
import { abilityText } from '../abilities.js';
import { characterById } from '../game.js';
import { plural } from '../format.js';
import { wornLook } from '../looks.js';
import { sound } from '../sound.js';
import { $, calmMotion, pinUrl, setText, wait } from './dom.js';

const rankIndex = Object.fromEntries(RANKS.map((r, i) => [r.id, i]));

function capsule(result, index, state) {
  const c = characterById[result.id];
  const ability = abilityText(result.id, state);
  const tokens = result.tokens ?? 0;
  const status = result.isNew ? 'Новый' : `Дубль: +${tokens} ${plural(tokens, 'жетон', 'жетона', 'жетонов')}`;
  const extra = result.guaranteed ? 'Гарант' : result.bonus ? 'Бесплатно' : '';
  return `<li class="drop" data-rank="${result.rank}" style="--i:${index}">
    <div class="shell"><i class="top"></i><i class="bottom"></i></div>
    <div class="prize">
      <span class="prize-rank">${result.rank}</span>
      <img src="${pinUrl(result.id, wornLook(state, result.id))}" alt="">
      <strong>${c.name}</strong>
      <span class="${result.isNew ? 'new' : ''}">${status}</span>
      <p class="prize-ability"><b>${ability.name}.</b> ${ability.text}</p>
      ${extra ? `<em>${extra}</em>` : ''}
    </div></li>`;
}

/**
 * again(state) описывает кнопку повтора: { label, price, enabled, run } или null, если повторить нельзя.
 */
export function createReveal() {
  const dialog = $('#reveal');
  const list = $('#drops');
  const actions = $('#reveal-actions');
  const again = $('#again');
  const skip = $('#skip');
  let run = 0;
  let last = null;

  function open(el, result, loud) {
    if (el.classList.contains('open')) return;
    el.classList.add('open');
    if (loud) sound.open(rankIndex[result.rank]);
  }

  function finish() {
    run += 1; // останавливает идущую анимацию
    const best = last.results.reduce((a, b) => (rankIndex[b.rank] > rankIndex[a.rank] ? b : a));
    const closed = [...list.children].some((el) => !el.classList.contains('open'));
    [...list.children].forEach((el, i) => open(el, last.results[i], false));
    if (closed) sound.open(rankIndex[best.rank]);
    list.classList.add('landed'); // без анимации падения прокрутка считается по итоговым местам
    if (rankIndex[best.rank] >= rankIndex.A) list.children[last.results.indexOf(best)].scrollIntoView({ block: 'center' });
    skip.hidden = true;
    actions.hidden = false;
    $('#reveal-live').textContent = `Выпало: ${last.results.map((r) => `${characterById[r.id].name}, ранг ${r.rank}`).join('; ')}`;
    $('#take').focus({ preventScroll: true });
  }

  $('#take').addEventListener('click', () => dialog.close());
  again.addEventListener('click', () => last.next?.run());
  skip.addEventListener('click', finish);
  list.addEventListener('click', () => { if (!skip.hidden) finish(); });
  dialog.addEventListener('close', () => { run += 1; });

  return {
    isOpen: () => dialog.open,
    renderAffordable(state) {
      if (!dialog.open) return;
      last.next = last.again(state);
      again.hidden = !last.next;
      if (!last.next) return;
      again.disabled = !last.next.enabled;
      setText($('#again-label'), last.next.label);
      setText($('.price', again), last.next.price);
    },
    async show(state, results, repeat) {
      run += 1;
      const current = run;
      last = { results, again: repeat, next: null };
      list.className = results.length === 1 ? 'single' : '';
      list.innerHTML = results.map((r, i) => capsule(r, i, state)).join('');
      actions.hidden = true;
      skip.hidden = false;
      if (!dialog.open) dialog.showModal();
      skip.focus({ preventScroll: true });
      sound.crank();
      if (calmMotion()) { finish(); return; }

      await wait(results.length === 1 ? 500 : 650);
      for (let i = 0; i < results.length; i += 1) {
        if (run !== current) return;
        const el = list.children[i];
        const rank = rankIndex[results[i].rank];
        el.classList.add('shake');
        el.scrollIntoView({ block: 'nearest' });
        await wait(results.length === 1 ? 450 + rank * 90 : rank >= rankIndex.A ? 800 : 130);
        if (run !== current) return;
        open(el, results[i], true);
        await wait(results.length > 1 && rank >= rankIndex.A ? 700 : 110);
      }
      if (run !== current) return;
      await wait(250);
      if (run === current) finish();
    },
  };
}
