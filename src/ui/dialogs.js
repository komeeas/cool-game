import { characterById, characterIncome, clickPower, nextMilestone } from '../game.js';
import { formatDuration, formatNumber } from '../format.js';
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

export function showCharacter(state, id) {
  const c = characterById[id];
  const level = state.team[id];
  const next = nextMilestone(level);
  show(`
    <div class="profile" data-rank="${c.rank}"><span class="card-rank">${c.rank}</span><img src="${pinUrl(id)}" alt=""></div>
    <h2>${c.name}</h2>
    <p>${c.note}</p>
    <dl>
      <div><dt>Уровень</dt><dd>${level}</dd></div>
      <div><dt>За клик</dt><dd>${formatNumber(clickPower(id, level))}</dd></div>
      <div><dt>Клик раз в</dt><dd>${formatNumber(c.interval)} с</dd></div>
      <div><dt>Доход</dt><dd>${formatNumber(characterIncome(id, level))}/с</dd></div>
    </dl>
    <p class="muted">${next ? `На ${next} уровне доход удвоится. Уровень растёт за дубли.` : 'Все удвоения дохода получены.'}</p>
    <button type="button" class="main-button" data-close>Закрыть</button>`);
}

export function showOffline({ seconds, amount }) {
  show(`
    <h2>Команда накликала ${formatNumber(amount)}</h2>
    <p>Тебя не было ${formatDuration(seconds)}. Без присмотра персонажи работают вполсилы и не дольше 8 часов.</p>
    <button type="button" class="main-button" data-close>Продолжить</button>`);
}

export function confirmReset(onConfirm) {
  show(`
    <h2>Начать заново?</h2>
    <p>Монеты, персонажи и улучшения пропадут. Вернуть их не получится.</p>
    <div class="row">
      <button type="button" class="main-button" data-close autofocus>Оставить</button>
      <button type="button" class="danger-button" id="confirm-reset" data-close>Стереть прогресс</button>
    </div>`);
  $('#confirm-reset').addEventListener('click', onConfirm);
}

export function showTabLost() {
  show(`
    <h2>Игра открыта в другой вкладке</h2>
    <p>Здесь она остановлена, чтобы сохранения не перепутались.</p>
    <button type="button" class="main-button" id="play-here">Играть здесь</button>`, false);
  $('#play-here').addEventListener('click', () => location.reload());
}
