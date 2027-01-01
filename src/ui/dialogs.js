import { abilityNumber, abilityText, daysBonus, offlineRate } from '../abilities.js';
import { LEVEL, PRESTIGE, SKILL_PRICES, SPECIAL_RANK, SUPPORT } from '../config.js';
import { canImprove, foreverTeam, skillLevel, skillPrice } from '../forever.js';
import { dailyWeek, pendingDays, rewardOf } from '../daily.js';
import {
  achievementMultiplier, affordableLevels, characterById, characterIncome, clickInterval, clickPower, ingotMultiplier,
  levelCost, levelGain, levelMultiplier, prestigeLuck,
} from '../game.js';
import { unlockFor } from '../prestige.js';
import { formatDuration, formatNumber, formatPercent, plural } from '../format.js';
import { isAway } from '../trips.js';
import { lookById, looksOf, lookStatus, wornLook } from '../looks.js';
import { $, FRAGMENT, pinUrl } from './dom.js';

const dialog = $('#info');
const body = $('#info-body');

export { show as showInfo };

function show(html, dismissible = true) {
  body.innerHTML = html;
  dialog.oncancel = (e) => { if (!dismissible) e.preventDefault(); };
  if (!dialog.open) dialog.showModal();
  else body.querySelector('[autofocus]')?.focus(); // содержимое сменилось в открытом окне
  dialog.scrollTop = 0;
}

dialog.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) dialog.close();
});

/** Вызывает fn, когда закроется открытое окно, или сразу, если окна нет. */
export function whenClosed(fn) {
  if (dialog.open) dialog.addEventListener('close', fn, { once: true });
  else fn();
}

const dayWord = (n) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
const tokenWord = (n) => `${n} ${plural(n, 'жетон', 'жетона', 'жетонов')}`;
export const ingotWord = (n) => plural(n, 'слиток', 'слитка', 'слитков');
export const fragmentWord = (n) => `${formatNumber(n)} ${plural(n, 'фрагмент', 'фрагмента', 'фрагментов')}`;

function abilityBlock(id, state) {
  const { name, text } = abilityText(id, state);
  const level = skillLevel(state, id);
  const now = id === 'turtle' ? `<p class="ability-now">Ты в игре ${dayWord(state.days)}: +${formatPercent(daysBonus(state))}</p>` : '';
  return `<div class="ability"><h3>${name}</h3><p>${text}</p>${now}
    ${state.team[id] ? `<p class="skill">
      <span class="pips" role="img" aria-label="Улучшена ${level} из ${SKILL_PRICES.length}">${SKILL_PRICES.map((_, i) => `<i ${i < level ? 'class="on"' : ''}></i>`).join('')}</span>
      ${level < SKILL_PRICES.length ? `Дальше ${abilityNumber(state, id)} → ${abilityNumber(state, id, 1)}` : 'Улучшена полностью'}</p>` : ''}</div>`;
}

/** Прокачка уровня за монеты и улучшение способности: что сейчас можно сделать с персонажем. */
function levelBlock(state, id) {
  const level = state.team[id] ?? 0;
  if (!level) return '<p class="deal">Ещё не выпадал. Найдётся в капсуле — и останется в команде навсегда.</p>';
  if (level >= LEVEL.max) {
    return `<p class="level-note">Уровень ${formatNumber(LEVEL.max)} — это максимум. Дальше растят только способность и облики.</p>`;
  }
  const price1 = levelCost(state, id, 1);
  const price10 = levelCost(state, id, 10) ?? 0;
  const many = affordableLevels(state, id);
  const cheap = `${formatNumber(price1)}`;
  return `<div class="level-box">
    <p class="level-note">Уровень <b>${formatNumber(level)}</b> из ${formatNumber(LEVEL.max)}: сила ×${formatNumber(levelMultiplier(level))}, каждый новый уровень +${formatPercent(levelGain())}.</p>
    <div class="bar" aria-hidden="true" style="--fill:${(level / LEVEL.max).toFixed(3)}"></div>
    <div class="row">
      <button type="button" class="buy" id="level-1" ${state.coins < price1 ? 'disabled' : ''}>+1<small>${cheap}</small></button>
      <button type="button" class="buy" id="level-10" ${state.coins < price10 ? 'disabled' : ''}>+10<small>${formatNumber(price10)}</small></button>
      <button type="button" class="buy" id="level-max" ${many.levels < 1 ? 'disabled' : ''}>На все монеты<small>${many.levels ? `${many.levels} ур. за ${formatNumber(many.price)}` : 'мало монет'}</small></button>
    </div>
    <p class="muted">Уровни покупаются за монеты. У тебя ${formatNumber(state.coins)}.</p>
  </div>`;
}

function skillBlock(state, id) {
  const price = skillPrice(state, id);
  if (price === null || !(state.fragments || skillLevel(state, id) || state.stats.trips)) return '';
  const lack = price - state.fragments;
  return `<button type="button" class="main-button with-icon" id="improve" ${canImprove(state, id) ? '' : 'disabled'}>${FRAGMENT}Улучшить за ${fragmentWord(price)}</button>
    <p class="muted">${lack > 0 ? `Не хватает ${lack} ${plural(lack, 'фрагмента', 'фрагментов', 'фрагментов')}. Их приносят из походов.` : `У тебя ${fragmentWord(state.fragments)}`}</p>`;
}

/**
 * onLooks открывает облики персонажа, null — облики ещё не открылись. onImprove улучшает способность,
 * onLevel(count) покупает уровни за монеты. count = LEVEL.max — «до предела».
 * Если персонажа пока нет в команде, показывает, как он выглядит и где его искать.
 */
export function showCharacter(state, id, { onLooks, onImprove, onLevel }) {
  const c = characterById[id];
  const owned = (state.team[id] ?? 0) > 0;
  // Не выпавшего показываем так, как он выглядел бы с первого уровня.
  const shown = owned ? state : { ...state, team: { ...state.team, [id]: 1 } };
  const special = c.rank === SPECIAL_RANK;
  show(`
    <div class="profile" data-rank="${c.rank}"><span class="card-rank">${c.rank}</span><img src="${pinUrl(id, wornLook(state, id))}" alt=""></div>
    <h2>${c.name}</h2>
    <p>${c.note}</p>
    ${isAway(state, id) ? '<p class="away-note">Сейчас в походе: не кликает, способность не работает.</p>' : ''}
    ${owned ? '<p class="away-note">В команде навсегда: переплавка его не забирает.</p>' : ''}
    ${abilityBlock(id, state)}
    ${onLevel ? levelBlock(state, id) : ''}
    ${skillBlock(state, id)}
    <dl>
      ${owned ? `<div><dt>Уровень</dt><dd>${formatNumber(state.team[id])} из ${formatNumber(LEVEL.max)}</dd></div>` : ''}
      ${special ? `<div><dt>Дней в игре</dt><dd>${state.days}</dd></div>` : ''}
      <div><dt>За клик</dt><dd>${formatNumber(clickPower(shown, id))}</dd></div>
      <div><dt>Клик раз в</dt><dd>${String(Number(clickInterval(shown, id).toFixed(2))).replace('.', ',')} с</dd></div>
      <div><dt>Доход</dt><dd>${formatNumber(characterIncome(shown, id))}/с</dd></div>
    </dl>
    ${owned ? '' : '<p class="muted">Цифры — какими они будут с первого уровня.</p>'}
    ${onLooks && looksOf(id).length ? '<button type="button" class="quiet-button wide" id="open-looks">Сменить облик</button>' : ''}
    <button type="button" class="quiet-button wide" data-close>Закрыть</button>`);
  $('#open-looks')?.addEventListener('click', onLooks);
  $('#improve')?.addEventListener('click', onImprove);
  for (const count of [1, 10, LEVEL.max]) {
    const button = $(`#level-${count === LEVEL.max ? 'max' : count}`);
    button?.addEventListener('click', () => onLevel(count));
  }
}

/** Примерка обликов одного персонажа: сначала показывает, потом предлагает купить или надеть. */
export function showLooks(state, character, { look = wornLook(state, character), onBuy, onWear }) {
  const c = characterById[character];
  const worn = wornLook(state, character);
  const again = (next) => showLooks(state, character, { look: next, onBuy, onWear });
  const options = [null, ...looksOf(character).map((l) => l.id)];
  const price = look && lookById[look].price;
  const sale = look !== null && lookStatus(state, look) === 'sale';
  const poor = sale && state.tokens < price;
  const label = look === worn ? 'Надето' : sale ? `Купить за ${tokenWord(price)}` : 'Надеть';
  show(`
    <div class="profile" data-rank="${c.rank}"><span class="card-rank">${c.rank}</span><img src="${pinUrl(character, look)}" alt=""></div>
    <h2>${c.name}</h2>
    <div class="looks" role="group" aria-label="Облики">${options.map((id) => `
      <button type="button" data-look="${id ?? ''}" aria-pressed="${id === look}">
        <img src="${pinUrl(character, id)}" alt=""><strong>${id ? lookById[id].name : 'Обычный'}</strong>
      </button>`).join('')}
    </div>
    <p class="muted">${sale ? `Облик останется навсегда. У тебя ${tokenWord(state.tokens)}${poor ? `, не хватает ${price - state.tokens}` : ''}.` : 'Облик меняет только вид, доход остаётся прежним.'}</p>
    <button type="button" class="main-button" id="use-look" ${look === worn || poor ? 'disabled' : ''}>${label}</button>
    <button type="button" class="text-button" data-close>Закрыть</button>`);
  $(`[data-look="${look ?? ''}"]`, body).focus();
  for (const button of body.querySelectorAll('[data-look]')) button.addEventListener('click', () => again(button.dataset.look || null));
  $('#use-look').addEventListener('click', () => {
    (sale ? onBuy : onWear)(look);
    again(look);
  });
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
    <p>Пропадёт всё: монеты, персонажи, улучшения, жетоны, облики, достижения, слитки, фрагменты и находки. Вернуть их не получится.</p>
    <div class="row">
      <button type="button" class="main-button" data-close autofocus>Оставить</button>
      <button type="button" class="danger-button" id="confirm-reset" data-close>Стереть прогресс</button>
    </div>`);
  $('#confirm-reset').addEventListener('click', onConfirm);
}

/** Календарь наград. onClaim() забирает одну и возвращает её или null. */
export function showDaily(state, onClaim) {
  const ready = pendingDays(state);
  const upcoming = rewardOf(state.daysClaimed + 1);
  const prize = (r) => (r.character ? characterById[r.character].name : tokenWord(r.tokens));
  const cells = dailyWeek(state).map(({ day, reward, status }) => `
    <li data-status="${status}" ${reward.character ? 'class="day-hero"' : ''}>
      <span>День ${day}</span>
      ${reward.character
    ? `<img src="${pinUrl(reward.character)}" alt=""><strong>${prize(reward)}</strong>`
    : `<b>${reward.tokens}</b> <strong>${plural(reward.tokens, 'жетон', 'жетона', 'жетонов')}</strong>`}
      ${status === 'claimed' ? '<em>Получено</em>' : ''}
    </li>`).join('');
  show(`
    <h2>Награда за вход</h2>
    <p>Заходи в разные дни, не обязательно подряд: пропуск ничего не отнимает.</p>
    <ul class="days">${cells}</ul>
    ${ready
    ? `<button type="button" class="main-button" id="claim-day" autofocus>Забрать: ${prize(upcoming)}</button>`
    : `<p class="muted">В следующий день: ${prize(upcoming)}</p><button type="button" class="main-button" data-close autofocus>Закрыть</button>`}`);
  $('#claim-day')?.addEventListener('click', () => {
    const got = onClaim();
    if (got?.character) showSpecial(state, got);
    else showDaily(state, onClaim);
  });
}

function showSpecial(state, { character }) {
  const c = characterById[character];
  show(`
    <div class="profile" data-rank="${c.rank}"><span class="card-rank">${c.rank}</span><img src="${pinUrl(character)}" alt=""></div>
    <h2>${c.name} теперь в команде</h2>
    <p>Её нельзя выбить из капсул, но она остаётся с тобой навсегда. Уровни покупаются за монеты, как у всех.</p>
    ${abilityBlock(character, state)}
    <button type="button" class="main-button" data-close autofocus>Принять в команду</button>`);
}

const CODE_ERRORS = {
  empty: 'Сначала вставь код в поле.',
  unknown: 'Это не код игры. Он начинается с KAPSULMON1.',
  broken: 'Код скопирован не целиком. Скопируй его ещё раз кнопкой в игре.',
  newer: 'Этот код из более новой версии игры. Обнови страницу и попробуй снова.',
};

/** Во встроенных окнах доступ к буферу бывает закрыт, тогда копируем выделенный текст. */
async function copyFrom(field) {
  try {
    await navigator.clipboard.writeText(field.value);
    return true;
  } catch {
    field.focus();
    field.select();
    return document.execCommand('copy');
  }
}

/** getCode() собирает свежий код, readCode(text) его разбирает, onLoad(state) заменяет прогресс. */
export function showTransfer({ getState, getCode, readCode, onLoad }) {
  show(`
    <div class="transfer">
      <h2>Перенести сохранение</h2>
      <h3>Сохранить код</h3>
      <p>В нём весь твой прогресс на эту минуту. Отправь его себе или запиши в заметки.</p>
      <textarea id="code-out" rows="3" readonly aria-label="Код сохранения" spellcheck="false"></textarea>
      <button type="button" class="main-button" id="code-copy" autofocus>Скопировать код</button>
      <h3>Загрузить код</h3>
      <textarea id="code-in" rows="3" placeholder="KAPSULMON1:…" aria-label="Код для загрузки" aria-describedby="code-error" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>
      <p class="error" id="code-error" role="alert" hidden></p>
      <button type="button" class="quiet-button" id="code-load">Загрузить</button>
      <button type="button" class="text-button" data-close>Закрыть</button>
    </div>`);
  const output = $('#code-out');
  const input = $('#code-in');
  const copy = $('#code-copy');
  output.value = getCode();
  output.addEventListener('focus', () => output.select());
  copy.addEventListener('click', async () => {
    output.value = getCode();
    const copied = await copyFrom(output);
    copy.textContent = copied ? 'Скопировано' : 'Код выделен, скопируй его сам';
    setTimeout(() => { copy.textContent = 'Скопировать код'; }, 2500);
  });
  const setError = (error) => {
    $('#code-error').hidden = !error;
    $('#code-error').textContent = error ? CODE_ERRORS[error] : '';
    input.setAttribute('aria-invalid', String(Boolean(error)));
  };
  input.addEventListener('input', () => setError(null));
  $('#code-load').addEventListener('click', () => {
    const { state, error } = readCode(input.value);
    if (error) { setError(error); input.focus(); return; }
    confirmLoad(getState(), state, () => onLoad(state));
  });
}

const PROMO_ERRORS = {
  empty: 'Сначала введи код.',
  unknown: 'Такого промокода нет. Проверь буквы и цифры.',
  used: 'Этот код на этом устройстве уже использован.',
};

function promoText(reward) {
  const parts = [];
  if (reward.coins) parts.push(`+${formatNumber(reward.coins)} монет`);
  if (reward.tokens) parts.push(`+${reward.tokens} ${plural(reward.tokens, 'жетон', 'жетона', 'жетонов')}`);
  if (reward.ingots) parts.push(`+${reward.ingots} ${plural(reward.ingots, 'слиток', 'слитка', 'слитков')}`);
  return parts.join(' и ');
}

/** onRedeem(code) возвращает { reward } или { error } (ключ из PROMO_ERRORS). */
export function showPromo({ onRedeem }) {
  show(`
    <div class="transfer">
      <h2>Промокод</h2>
      <p>Введи код, который получил от разработчика или из группы игры, и получишь бонус. Один код работает один раз.</p>
      <textarea id="promo-in" rows="1" placeholder="KAPSA-…"
        aria-label="Промокод" aria-describedby="promo-error" spellcheck="false"
        autocapitalize="characters" autocomplete="off"></textarea>
      <p class="error" id="promo-error" role="alert" hidden></p>
      <button type="button" class="main-button" id="promo-go" autofocus>Получить бонус</button>
      <button type="button" class="text-button" data-close>Закрыть</button>
    </div>`);
  const input = $('#promo-in');
  const setError = (error) => {
    $('#promo-error').hidden = !error;
    $('#promo-error').textContent = error ? PROMO_ERRORS[error] : '';
    input.setAttribute('aria-invalid', String(Boolean(error)));
  };
  input.addEventListener('input', () => setError(null));
  $('#promo-go').addEventListener('click', () => {
    const result = onRedeem(input.value);
    if (result.error) { setError(result.error); input.focus(); return; }
    show(`
      <h2>Бонус получен</h2>
      <p>${promoText(result.reward)}. Приятной игры!</p>
      <button type="button" class="main-button" data-close autofocus>Продолжить</button>`);
  });
}

function confirmLoad(current, loaded, onConfirm) {
  const row = (title, value) => `<tr><th scope="row">${title}</th><td>${value(current)}</td><td>${value(loaded)}</td></tr>`;
  const saved = new Date(loaded.lastSeen).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  show(`
    <h2>Заменить прогресс?</h2>
    <p>Код создан ${saved}. Прогресс на этом устройстве пропадёт, вместо него загрузится то, что в коде.</p>
    <table class="compare">
      <thead><tr><td></td><th scope="col">Сейчас</th><th scope="col">В коде</th></tr></thead>
      <tbody>
        ${row('Монеты', (s) => formatNumber(Math.floor(s.coins)))}
        ${row('Найдено персонажей', (s) => Object.keys(s.discovered).length)}
        ${row('Слитки', (s) => formatNumber(s.ingots))}
        ${row('Персонажи', (s) => foreverTeam(s).length)}
        ${row('За достижения', (s) => `+${formatPercent(achievementMultiplier(s) - 1)}`)}
      </tbody>
    </table>
    <div class="row">
      <button type="button" class="quiet-button" data-close autofocus>Оставить мой</button>
      <button type="button" class="main-button" id="confirm-load" data-close>Заменить</button>
    </div>`);
  $('#confirm-load').addEventListener('click', onConfirm);
}

export function showLoaded() {
  show(`
    <h2>Прогресс загружен</h2>
    <p>Можно играть дальше на этом устройстве.</p>
    <button type="button" class="main-button" data-close>Продолжить</button>`);
}

export function confirmRemelt(state, gained, onConfirm) {
  const names = foreverTeam(state).map((id) => characterById[id].name);
  const stay = names.length > 4 ? `${names.length} ${plural(names.length, 'персонаж', 'персонажа', 'персонажей')}` : names.join(', ');
  show(`
    <h2>Переплавить монету?</h2>
    <p>Монеты, капсулы и поручения сгорят.${stay ? ` Останутся навсегда и с теми же уровнями: ${stay}.` : ''} Взамен навсегда: ${formatNumber(gained)} ${ingotWord(gained)}, это +${formatPercent(gained * PRESTIGE.incomePerIngot)} к доходу. Следующий заход потребует заработать ${formatNumber(unlockFor(state.remelts + 1))}.</p>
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
    <p>Команда на месте — ${foreverTeam(state).length} ${plural(foreverTeam(state).length, 'персонаж', 'персонажа', 'персонажей')} с теми же уровнями, улучшения гачи тоже остались.</p>
    <p>Следующая переплавка ждёт ${formatNumber(unlockFor(state.remelts))} заработанных монет за заход.</p>
    <button type="button" class="main-button" data-close>Начать новый заход</button>`);
}

/** cloud — прогресс хранится в аккаунте ВКонтакте. */
export function showAbout({ cloud }) {
  const saves = cloud
    ? 'Прогресс хранится в твоём аккаунте ВКонтакте, поэтому на телефоне и компьютере он общий.'
    : 'Прогресс хранится на этом устройстве, игра никуда его не отправляет. Если стереть данные браузера, он пропадёт, поэтому иногда сохраняй код в меню.';
  show(`
    <h2>${$('h1').textContent}</h2>
    <p>Кликай по монете, открывай капсулы и собирай команду, которая кликает за тебя. Собрав команду посильнее, переплавь монету и начни заново с прибавкой.</p>
    <p class="about-note">${saves}</p>
    <p class="about-note">Вопросы и ошибки: <a href="${SUPPORT.url}" target="_blank" rel="noopener">${SUPPORT.text}</a></p>
    <p class="muted about-note">Шрифты Dela Gothic One и Golos Text, лицензия SIL OFL</p>
    <button type="button" class="main-button" data-close autofocus>Закрыть</button>`);
}

export function showAdReward(state) {
  show(`
    <h2>Доход удвоен</h2>
    <p>Осталось ${formatDuration(state.adBoost)}. Пока игра закрыта, время не тратится.</p>
    <button type="button" class="main-button" data-close autofocus>Хорошо</button>`);
}

export function showAdFailed() {
  show(`
    <h2>Реклама не показалась</h2>
    <p>Такое бывает при плохой связи или если ролик закрыли раньше времени. Попробуй чуть позже.</p>
    <button type="button" class="main-button" data-close autofocus>Закрыть</button>`);
}

/** where — где теперь играют: «в другой вкладке» или «на другом устройстве». */
export function showTabLost(where = 'в другой вкладке') {
  show(`
    <h2>Игра открыта ${where}</h2>
    <p>Здесь она остановлена, чтобы сохранения не перепутались.</p>
    <button type="button" class="main-button" id="play-here">Играть здесь</button>`, false);
  $('#play-here').addEventListener('click', () => location.reload());
}
