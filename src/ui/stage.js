// Сцена: монета в центре, команда вокруг неё.
import { ABILITIES, AD, CHARACTERS, COMBO } from '../config.js';
import { achievementMultiplier, comboState, ingotMultiplier, playerClickValue, teamIncome } from '../game.js';
import { formatClock, formatNumber, formatPercent } from '../format.js';
import { wornLook } from '../looks.js';
import { activeTeam } from '../trips.js';
import { $, calmMotion, pinUrl, setText } from './dom.js';

const RING = 40.5; // радиус кольца, % от размера арены
const MAX_FLOATS = 40;

export function createStage({ onClick, onPick }) {
  const arena = $('#arena');
  const coin = $('#coin');
  const team = $('#team');
  const floats = $('#floats');
  const pins = new Map();
  const comboEl = $('#combo');
  const comboText = $('#combo-text');
  const comboFill = $('#combo-fill');
  const ring = $('#coin-ring');

  function float(text, x, y, kind = '') {
    if (document.hidden || floats.childElementCount >= MAX_FLOATS) return;
    const el = document.createElement('span');
    el.className = `float ${kind}`;
    el.textContent = text;
    el.style.left = `${x}%`;
    el.style.top = `${y}%`;
    el.addEventListener('animationend', () => el.remove());
    floats.append(el);
  }

  function hitCoin(event) {
    const { value, big, combo, mult } = onClick();
    const box = arena.getBoundingClientRect();
    const byPointer = event.type === 'pointerdown';
    const x = byPointer ? ((event.clientX - box.left) / box.width) * 100 : 50;
    const y = byPointer ? ((event.clientY - box.top) / box.height) * 100 : 42;
    float(`+${formatNumber(value)}`, x + (Math.random() * 6 - 3), y - 3, big || mult >= 2 ? 'float-own float-big' : 'float-own');
    if (!calmMotion()) {
      // Монетка не прыгает и не отдаляется: от неё расходится золотое кольцо,
      // а на отметках серии вспыхивает сам индикатор комбо.
      ring.animate(
        [{ transform: 'scale(.92)', opacity: .85 }, { transform: 'scale(1.3)', opacity: 0 }],
        { duration: combo >= 25 ? 420 : 300, easing: 'ease-out' },
      );
      if ([COMBO.start, 25, 50, 100].includes(combo)) {
        comboEl.animate(
          [{ transform: 'scale(1.22)' }, { transform: 'none' }],
          { duration: 260, easing: 'ease-out' },
        );
      }
    }
  }

  // pointerdown засчитывает и несколько пальцев сразу; click нужен для клавиатуры.
  coin.addEventListener('pointerdown', (e) => { if (e.button === 0) hitCoin(e); });
  coin.addEventListener('click', (e) => { if (e.detail === 0) hitCoin(e); });
  coin.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); });
  team.addEventListener('click', (e) => {
    const pin = e.target.closest('.pin');
    if (pin) onPick(pin.dataset.id);
  });

  function renderCombo(state) {
    const { count, mult, leftMs } = comboState(state);
    // Свечение монеты растёт с серией (см. --combo в styles.css).
    arena.style.setProperty('--combo', String(count / COMBO.max));
    comboEl.hidden = count < 3 || leftMs <= 0;
    if (comboEl.hidden) return;
    setText(comboText, `Комбо ${count} · клик ×${mult.toFixed(1).replace('.', ',')}`);
    comboFill.style.width = `${(leftMs / COMBO.windowMs) * 100}%`;
  }

  return {
    renderTeam(state) {
      // Кто в походе, того у монеты нет.
      const active = activeTeam(state);
      const owned = CHARACTERS.filter((c) => active.includes(c.id));
      for (const [id, pin] of pins) if (!active.includes(id)) { pin.el.remove(); pins.delete(id); }
      const size = Math.min(19, (2 * Math.PI * RING * 0.92) / Math.max(1, owned.length));
      team.style.setProperty('--pin', `${size}%`);
      owned.forEach((c, i) => {
        const angle = (i / owned.length) * 2 * Math.PI;
        let pin = pins.get(c.id);
        if (!pin) {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'pin';
          el.dataset.id = c.id;
          el.setAttribute('aria-label', `${c.name}, ранг ${c.rank}`);
          el.innerHTML = `<img alt="" draggable="false">`;
          team.append(el);
          pin = { el };
          pins.set(c.id, pin);
        }
        const src = pinUrl(c.id, wornLook(state, c.id));
        if (pin.src !== src) pin.el.firstElementChild.src = src;
        pin.src = src;
        pin.dx = Math.sin(angle);
        pin.dy = -Math.cos(angle);
        pin.el.style.left = `${50 + RING * pin.dx}%`;
        pin.el.style.top = `${50 + RING * pin.dy}%`;
      });
    },

    renderNumbers(state) {
      setText($('#coins'), formatNumber(Math.floor(state.coins)));
      setText($('#income'), `${formatNumber(teamIncome(state))} в секунду`);
      setText($('#click-value'), `+${formatNumber(playerClickValue(state))} за клик`);
      setText($('#ad-bonus'), state.adBoost > 0 ? `Доход ×${AD.income}, ${formatClock(state.adBoost)}` : '');
      setText($('#ingot-bonus'), state.ingots ? `+${formatPercent(ingotMultiplier(state.ingots) - 1)} от слитков` : '');
      const achievements = achievementMultiplier(state) - 1;
      setText($('#achievement-bonus'), achievements ? `+${formatPercent(achievements)} за достижения` : '');
      renderCombo(state);
      const night = state.night && state.team.owl;
      setText($('#night-bonus'), night ? `+${formatPercent(ABILITIES.owl.boost)} ночью` : '');
    },

    /** После каждой переплавки монета из другого металла. */
    renderMetal(state) {
      document.documentElement.dataset.metal = String(state.remelts % 6);
    },

    recast() {
      if (calmMotion()) return;
      coin.firstElementChild.animate(
        [{ transform: 'translateY(-120%) rotate(-220deg) scale(.4)' }, { transform: 'none' }],
        { duration: 800, easing: 'cubic-bezier(.3, 1.4, .5, 1)' },
      );
    },

    showHits(hits) {
      if (document.hidden) return;
      const calm = calmMotion();
      for (const { id, amount, big } of hits) {
        const pin = pins.get(id);
        if (!pin) continue;
        if (!calm) {
          const reach = arena.clientWidth * 0.07;
          pin.el.firstElementChild.animate(
            [{ transform: 'none' }, { transform: `translate(${-pin.dx * reach}px, ${-pin.dy * reach}px) scale(1.08)`, offset: 0.35 }, { transform: 'none' }],
            { duration: 240, easing: 'ease-out' },
          );
        }
        float(`+${formatNumber(amount)}`, 50 + 25 * pin.dx, 50 + 25 * pin.dy, big ? 'float-big' : '');
      }
    },
  };
}
