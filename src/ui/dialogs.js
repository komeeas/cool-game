import { ABILITY_TEXT, offlineRate } from '../abilities.js';
import { PRESTIGE } from '../config.js';
import { characterById, characterIncome, clickInterval, clickPower, ingotMultiplier, nextMilestone, prestigeLuck } from '../game.js';
import { formatDuration, formatNumber, formatPercent, plural } from '../format.js';
import { $, pinUrl } from './dom.js';

const dialog = $('#info');
const body = $('#info-body');

function show(html, dismissible = true) {
  body.innerHTML = html;
  dialog.oncancel = (e) => { if (!dismissible) e.preventDefault(); };
  if (!dialog.open) dialog.showModal();
}

dialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) dialog.close();
});

export const abilityBlock = (id) => `<div class="ability"><h3>${ABILITY_TEXT[id][0]}</h3><p>${ABILITY_TEXT[id][1]}</p></div>`;

export function showCharacter(state, id) {
  const c = characterById[id];
  const level = state.team[id];
  const next = nextMilestone(level);
  show(`
    <div class="profile" data-rank="${c.rank}"><span class="card-rank">${c.rank}</span><img src="${pinUrl(id)}" alt=""></div>
    <h2>${c.name}</h2>
    <p>${c.note}</p>
    ${abilityBlock(id)}
    <dl>
      <div><dt>Уровень</dt><dd>${level}</dd></div>
      <div><dt>За клик</dt><dd>${formatNumber(clickPower(state, id))}</dd></div>
      <div><dt>Клик раз в</dt><dd>${String(Number(clickInterval(state, id).toFixed(2))).replace('.', ',')} с</dd></div>
      <div><dt>Доход</dt><dd>${formatNumber(characterIncome(state, id))}/с</dd></div>
    </dl>
    <p class="muted">${next ? `На ${next} уровне доход удвоится. Уровень растёт за дубли.` : 'Все удвоения дохода получены.'}</p>
    <button type="button" class="main-button" data-close>Закрыть</button>`);
}

export function showOffline(state, { seconds, amount }) {
  show(`
    <h2>Команда накликала ${formatNumber(amount)}</h2>
    <p>Тебя не было ${formatDuration(seconds)}. Без присмотра команда приносит ${formatPercent(offlineRate(state))} дохода, и не дольше 8 часов.</p>
    <button type="button" class="main-button" data-close>Продолжить</button>`);
}

export function confirmReset(onConfirm) {
  show(`
    <h2>Начать заново?</h2>
    <p>Пропадёт всё: монеты, персонажи, улучшения, жетоны, достижения и слитки. Вернуть их не получится.</p>
    <div class="row">
      <button type="button" class="main-button" data-close autofocus>Оставить</button>
      <button type="button" class="danger-button" id="confirm-reset" data-close>Стереть прогресс</button>
    </div>`);
  $('#confirm-reset').addEventListener('click', onConfirm);
}

export const ingotWord = (n) => plural(n, 'слиток', 'слитка', 'слитков');

export function confirmRemelt(gained, onConfirm) {
  show(`
    <h2>Переплавить монету?</h2>
    <p>Монеты, команда и улучшения сгорят. Персонажи SS останутся, но с 1 уровня. Взамен навсегда: ${formatNumber(gained)} ${ingotWord(gained)}, это +${formatPercent(gained * PRESTIGE.incomePerIngot)} к доходу.</p>
    <div class="row">
      <button type="button" class="quiet-button" data-close autofocus>Пока нет</button>
      <button type="button" class="main-button" id="confirm-remelt" data-close>Переплавить</button>
    </div>`);
  $('#confirm-remelt').addEventListener('click', onConfirm);
}

export function showRemelted(state, gained) {
  const luck = prestigeLuck(state.remelts);
  show(`
    <h2>+${formatNumber(gained)} ${ingotWord(gained)}</h2>
    <p>Монета отлита заново. Теперь слитки дают +${formatPercent(ingotMultiplier(state.ingots) - 1)} к доходу, а переплавки +${luck} к удаче.</p>
    ${state.tokens ? `<p>Жетоны на месте: ${formatNumber(state.tokens)}. С них удобно начать новую команду.</p>` : ''}
    <button type="button" class="main-button" data-close>Начать новый заход</button>`);
}

export function showTabLost() {
  show(`
    <h2>Игра открыта в другой вкладке</h2>
    <p>Здесь она остановлена, чтобы сохранения не перепутались.</p>
    <button type="button" class="main-button" id="play-here">Играть здесь</button>`, false);
  $('#play-here').addEventListener('click', () => location.reload());
}
