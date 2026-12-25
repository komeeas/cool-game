// Арена боя: босс, здоровье, таймер и удары отряда.
import { autoStrikes, bossById, endFight, squadDamage, squadMembers, tapBoss } from '../bosses.js';
import { formatClock, formatNumber, plural } from '../format.js';
import { characterById } from '../game.js';
import { wornLook } from '../looks.js';
import { $, calmMotion, pinUrl, setText } from './dom.js';

const FRAGMENT = '<img class="fragment" src="assets/fragment.webp" alt="">';

const tokenWord = (n) => `${n} ${plural(n, 'жетон', 'жетона', 'жетонов')}`;
const sigilWord = (n) => `${n} ${plural(n, 'печать', 'печати', 'печатей')}`;

/** getState() — текущее состояние, onEnd(result) — бой закончился, его уже можно сохранять. */
export function createFight({ getState, onEnd, onHit }) {
  const dialog = $('#fight');
  const img = $('#fight-img');
  const target = $('#fight-target');
  const ring = $('#fight-ring');
  const fill = $('#fight-fill');
  const bar = $('#fight-bar');
  const hpText = $('#fight-hp');
  const timeText = $('#fight-time');
  const floats = $('#fight-floats');
  const resultBox = $('#fight-result');
  const squadList = $('#fight-squad');
  const quit = $('#fight-quit');
  let fight = null;
  let result = null;
  let shownSquad = '';
  let aborted = false;

  function float(text, big) {
    if (document.hidden) return;
    const el = document.createElement('span');
    el.className = big ? 'fight-float fight-float-big' : 'fight-float';
    el.textContent = text;
    el.style.left = `${38 + Math.random() * 24}%`;
    el.addEventListener('animationend', () => el.remove());
    floats.append(el);
  }

  function renderSquad() {
    const state = getState();
    const members = squadMembers(state);
    const key = members.join(',');
    if (key === shownSquad) return;
    shownSquad = key;
    squadList.innerHTML = members.map((id) => (
      `<li><img src="${pinUrl(id, wornLook(state, id))}" alt="${characterById[id].name}"><span>${characterById[id].name}</span></li>`
    )).join('');
  }

  function paint() {
    const now = Date.now();
    const left = Math.max(0, (fight.endsAt - now) / 1000);
    const share = Math.max(0, Math.min(1, fight.hp / fight.total));
    fill.style.width = `${(share * 100).toFixed(2)}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    setText(hpText, `${formatNumber(Math.ceil(fight.hp))} из ${formatNumber(fight.total)}`);
    setText(timeText, formatClock(left));
    bar.classList.toggle('low', left <= 10);
    renderSquad();
  }

  function finish(ended) {
    result = ended;
    setText(quit, 'Закрыть');
    target.disabled = true;
    dialog.classList.add('done');
    setText(hpText, `−${formatNumber(ended.damage)}`);
    setText(timeText, ended.won ? 'Победа' : 'Время вышло');
    if (ended.won) fill.style.width = '0%';
    resultBox.hidden = false;
    const { boss } = ended;
    const reward = ended.rewards;
    if (ended.won) {
      resultBox.innerHTML = `
        <h2>${boss.name} повержен</h2>
        <p class="fight-loot"><img src="assets/sigil.webp" alt="">+${sigilWord(reward.sigils)}</p>
        <p class="fight-loot">+${tokenWord(reward.tokens)} · ${FRAGMENT}+${reward.fragments} ${plural(reward.fragments, 'фрагмент', 'фрагмента', 'фрагментов')}</p>
        <p class="fight-crown">Корона: +0,5 % к доходу навсегда. Побед всего: ${getState().bossKills}.</p>
        <button type="button" class="main-button" id="fight-take" autofocus>Забрать</button>`;
      resultBox.querySelector('#fight-take').addEventListener('click', () => dialog.close());
      onHit?.('win');
    } else {
      const rest = Math.max(0, Math.ceil((getState().bossAt[boss.id] - Date.now()) / 1000));
      resultBox.innerHTML = `
        <h2>Не успел</h2>
        <p>Босс выстоял: снято ${formatNumber(ended.damage)} из ${formatNumber(boss.hp)} здоровья.</p>
        <p>Он отойдёт через ${formatClock(rest)}. Пока можно усилить отряд печатями.</p>
        <button type="button" class="main-button" data-close-fight autofocus>Понятно</button>`;
      resultBox.querySelector('[data-close-fight]').addEventListener('click', () => dialog.close());
      onHit?.('lose');
    }
    onEnd?.(ended);
  }

  /** Один шаг боя: удары отряда, проверка конца, отрисовка. */
  function step() {
    const state = getState();
    if (!fight || result) return;
    const now = Date.now();
    if (autoStrikes(state, fight, now) > 0) float(`−${formatNumber(squadDamage(state))}`, false);
    const ended = endFight(state, fight, now);
    if (ended) {
      finish(ended);
      return;
    }
    paint();
  }

  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const state = getState();
    if (!fight || result) return;
    const hit = tapBoss(state, fight, Date.now());
    if (!hit) return;
    float(`−${formatNumber(hit.dealt)}`, true);
    if (!calmMotion()) {
      img.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-8px) scale(1.04)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
      ring.animate([{ transform: 'scale(.7)', opacity: .8 }, { transform: 'scale(1.25)', opacity: 0 }], { duration: 420, easing: 'ease-out' });
    }
    onHit?.('tap');
    step();
  });

  /** Общее убранство арены: победа, поражение и отмена закрывают её одинаково. */
  function reset() {
    fight = null;
    result = null;
    target.disabled = false;
    dialog.classList.remove('done');
    resultBox.hidden = true;
    resultBox.innerHTML = '';
    floats.innerHTML = '';
    fill.style.width = '100%';
    bar.classList.remove('low');
  }

  quit.addEventListener('click', () => dialog.close());
  // Esc и закрытие без победы — то же, что «Сдаться»: босс отдыхает недолго, награды не будет.
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); dialog.close(); });
  dialog.addEventListener('close', () => {
    if (!fight) return;
    // Игру перезапустили или подменили сохранение: бой просто пропадает, босс ждать не должен.
    if (aborted) {
      aborted = false;
      reset();
      return;
    }
    if (!result) {
      fight.endsAt = Date.now();
      const ended = endFight(getState(), fight, Date.now());
      if (ended) onEnd?.(ended);
    }
    reset();
  });

  return {
    open(next) {
      if (!next) return false;
      const state = getState();
      const boss = bossById[next.bossId];
      fight = next;
      result = null;
      shownSquad = '';
      img.src = `assets/bosses/${boss.id}.webp`;
      img.alt = boss.name;
      setText($('#fight-title'), boss.name);
      setText(quit, 'Сдаться');
      target.disabled = false;
      dialog.classList.remove('done');
      resultBox.hidden = true;
      resultBox.innerHTML = '';
      floats.innerHTML = '';
      setText($('#fight-hint'), `Удар отряда: ${formatNumber(squadDamage(state))}. Бей по боссу — отряд бьёт и сам.`);
      paint();
      if (!dialog.open) dialog.showModal();
      return true;
    },
    /** Вызывается на каждом тике игры. */
    tick() {
      step();
    },
    render() {
      if (fight && !result) paint();
    },
    /** Закрывает арену без последствий: нужно, когда сохранение заменили целиком. */
    abort() {
      if (!dialog.open) return;
      aborted = true;
      dialog.close();
      reset();
    },
    get isOpen() {
      return Boolean(fight);
    },
  };
}
