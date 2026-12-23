// Случайные события на сцене: полёт, ловля и плашки действующих усилений.
import { eventById, nextDelay, pickEvent } from '../events.js';
import { formatNumber, plural } from '../format.js';
import { sound } from '../sound.js';
import { $, calmMotion, setText } from './dom.js';

const TEXT = {
  gold: { name: 'Золотая монета', effect: `Доход ×${eventById.gold.income}` },
  purse: { name: 'Кошелёк' },
  energy: { name: 'Энергетик', effect: `Клики ×${eventById.energy.click}` },
  thief: { name: 'Гусь-воришка' },
};

/** onCatch(id) выдаёт награду и возвращает { coins, tokens }. */
export function createEvents({ onCatch }) {
  const layer = $('#events');
  const pills = $('#effects');
  const live = $('#event-live');
  let visitor = null;
  let countdown = null;

  function float(text, el) {
    const box = layer.getBoundingClientRect();
    const at = el.getBoundingClientRect();
    const span = document.createElement('span');
    span.className = 'float float-caught';
    span.textContent = text;
    // У края экрана надпись сдвигается внутрь, чтобы её было видно целиком.
    span.style.left = `${Math.min(box.width - 90, Math.max(90, at.left + at.width / 2 - box.left))}px`;
    span.style.top = `${at.top + at.height / 2 - box.top}px`;
    span.addEventListener('animationend', () => span.remove());
    layer.append(span);
  }

  function leave() {
    visitor?.remove();
    visitor = null;
    countdown = null;
  }

  function spawn(state) {
    const { id, flight, taps = 1 } = pickEvent();
    let left = taps;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'visitor';
    el.dataset.event = id;
    el.style.setProperty('--flight', `${flight}s`);
    el.style.setProperty('--y', (0.12 + Math.random() * 0.6).toFixed(3));
    el.style.setProperty('--x', (0.1 + Math.random() * 0.65).toFixed(3));
    el.setAttribute('aria-label', `Поймать: ${TEXT[id].name}`);
    const tag = taps > 1 ? `Ещё ${taps}` : state.stats.events === 0 ? 'Лови!' : '';
    el.innerHTML = `<img src="assets/events/${id}.webp" alt="" draggable="false">${tag ? `<b>${tag}</b>` : ''}`;

    function hit() {
      if (visitor !== el) return;
      left -= 1;
      if (left > 0) {
        setText($('b', el), `Ещё ${left}`);
        sound.coin(false);
        if (!calmMotion()) el.firstElementChild.animate([{ scale: 0.82 }, { scale: 1 }], { duration: 160, easing: 'ease-out' });
        return;
      }
      const { coins, tokens } = onCatch(id);
      const prize = coins ? `+${formatNumber(coins)}` : tokens ? `+${tokens} ${plural(tokens, 'жетон', 'жетона', 'жетонов')}` : TEXT[id].effect;
      float(prize, el);
      live.textContent = `${TEXT[id].name}: ${prize}`;
      leave();
    }
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) hit(); });
    el.addEventListener('click', (e) => { if (e.detail === 0) hit(); }); // клавиатура
    el.addEventListener('animationend', (e) => {
      if (e.target !== el || visitor !== el) return;
      if (id === 'thief') sound.escape();
      leave();
    });
    visitor = el;
    layer.append(el);
    live.textContent = `На сцене ${TEXT[id].name}`;
    sound.visitor();
  }

  function renderEffects(state) {
    const active = Object.keys(state.effects);
    $('#arena').dataset.effect = active.at(-1) ?? '';
    for (const pill of [...pills.children]) if (!state.effects[pill.dataset.event]) pill.remove();
    for (const id of active) {
      let pill = $(`[data-event=${id}]`, pills);
      if (!pill) {
        pill = document.createElement('p');
        pill.dataset.event = id;
        pills.append(pill);
      }
      setText(pill, `${TEXT[id].effect}, ${Math.ceil(state.effects[id])} с`);
      pill.style.setProperty('--fill', (state.effects[id] / eventById[id].lasts).toFixed(3));
    }
  }

  return {
    renderEffects,
    clear: leave,
    /** Время до события идёт, только пока игрок видит сцену. */
    tick(state, seconds) {
      if (visitor || document.hidden || $('dialog[open]')) return;
      countdown ??= nextDelay(state);
      countdown -= seconds;
      if (countdown <= 0) spawn(state);
    },
  };
}
