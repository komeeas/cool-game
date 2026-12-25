// Подсказки обучения и скрытые до поры части игры (в разметке у них data-open="<id>").
import { PRESTIGE } from '../config.js';
import { formatNumber } from '../format.js';
import { guideStep, isOpen } from '../guide.js';
import { $, calmMotion, setText } from './dom.js';

/**
 * target — что подсветить: последний видимый элемент списка. Нажатие на последний элемент
 * засчитывает подсказку. action — подпись кнопки, которая ведёт туда сама.
 */
const STEPS = {
  click: { target: ['#coin'] },
  pull: { text: 'На первую капсулу хватает. Открой её: внутри тот, кто будет кликать за тебя.', target: ['[data-pull="1"]'] },
  team: {
    text: 'Персонаж в команде и уже кликает сам. У каждого своя способность.',
    action: 'Посмотреть команду', target: ['#tab-team'],
  },
  upgrades: {
    text: 'Открылись улучшения: за монеты меняют гачу, а за печати с боссов усиливают боевой отряд. Переключатель — на вкладке «Гача».',
    action: 'Показать улучшения', target: ['#tab-gacha', '#mode-coins'],
  },
  quests: {
    text: 'Открылись задания. За них дают жетоны, а жетон открывает капсулу без монет.',
    action: 'Открыть задания', target: ['#tab-quests'],
  },
  daily: {
    text: 'За каждый новый день в игре положен подарок. Он ждёт под значком с коробкой.',
    action: 'Посмотреть подарки', target: ['#daily'],
  },
  banner: {
    text: 'Открылся баннер. Только с него выпадает ранг SS, а капсулы там вдвое дороже.',
    action: 'Показать баннер', target: ['#tab-gacha', '#mode-banner'],
  },
  looks: {
    text: 'Открылись облики. За жетоны можно переодеть персонажей, которых ты уже нашёл.',
    action: 'Показать облики', target: ['#tab-team', '#mode-looks'],
  },
  keep: {
    text: 'У тебя появились слитки. За них можно оставить персонажа навсегда, и переплавка его не заберёт.',
    action: 'Выбрать персонажа', target: ['#tab-forge', '#keep-part'],
  },
  trips: {
    text: 'С тобой уже трое навсегда, и для них открылись походы. Они теперь на вкладке «Активности»: отправь отряд перед выходом из игры, и он принесёт жетоны и фрагменты.',
    action: 'Показать походы', target: ['#tab-team', '#mode-acts', '#act-trips-card'],
  },
  boss: {
    text: 'Открылись боссы. Собери боевой отряд из пяти персонажей и выйди на арену: урон зависит от ранга и способности, а на бой даётся время.',
    action: 'Показать боссов', target: ['#tab-team', '#mode-acts', '#act-bosses-card'],
  },
  sigils: {
    text: 'С боссов падают печати. Это новая валюта: за неё усиливается весь боевой отряд — урон, темп, время боя и добыча.',
    action: 'Показать печати', target: ['#tab-gacha', '#mode-sigils'],
  },
  forge: {
    text: `Открылась плавка. Когда заработаешь ${formatNumber(PRESTIGE.unlock)}, монету можно переплавить и начать заново с постоянной прибавкой к доходу.`,
    action: 'Открыть плавку', target: ['#tab-forge'],
  },
};

const visible = (el) => el.offsetParent !== null;

/** getState() возвращает текущее состояние, onLearn(id) отмечает подсказку прочитанной. */
export function createGuide({ getState, onLearn }) {
  const card = $('#guide');
  const go = $('#guide-go');
  const close = $('#guide-close');
  const parts = [...document.querySelectorAll('[data-open]')];
  let step = null;
  let lit = null;

  function light(el) {
    if (el === lit) return;
    lit?.classList.remove('guided');
    el?.classList.add('guided');
    lit = el;
  }

  close.addEventListener('click', () => onLearn(step));
  go.addEventListener('click', () => {
    const { target } = STEPS[step];
    for (const selector of target) $(selector).click();
    if ($('dialog[open]')) return;
    // На телефоне панель ниже сцены: без прокрутки игрок увидел бы только вкладки.
    const place = $(target.at(-1)).matches('#upgrades-part, #sigil-part, #keep-part, #upgrade-modes') ? $(target.at(-1)) : $('.tabs');
    place.scrollIntoView({ block: 'start', behavior: calmMotion() ? 'auto' : 'smooth' });
  });
  // Игрок может нажать нужное и сам, без кнопки в подсказке.
  document.addEventListener('click', (e) => {
    const target = step && STEPS[step].target.at(-1);
    if (target && e.target.closest(target)) onLearn(step);
  });

  /** Вызывается на каждом тике. */
  function render(state) {
    for (const el of parts) {
      const hidden = !isOpen(state, el.dataset.open);
      if (el.hidden !== hidden) el.hidden = hidden;
    }
    // После «Начать заново» выбранная часть могла закрыться.
    if ($('[role=tab][aria-selected=true]').hidden) $('#tab-gacha').click();
    // Закрываем только то, что действительно закрылось: «Активности» могут быть открыты ради боссов.
    for (const [part, own, first] of [['banner', '#mode-banner', '#mode-usual'], ['looks', '#mode-looks', '#mode-pins']]) {
      if (!isOpen(state, part) && $(own).getAttribute('aria-pressed') === 'true') $(first).click();
    }

    const next = guideStep(state);
    $('#hint').hidden = next !== 'click';
    if (next !== step) {
      step = next;
      const { text = '', action = '' } = STEPS[step] ?? {};
      card.hidden = !text;
      setText($('#guide-text'), text);
      go.hidden = !action;
      close.hidden = !action;
      setText(go, action);
    }
    light(step ? STEPS[step].target.map((s) => $(s)).filter(visible).at(-1) ?? null : null);
  }

  return { render: () => render(getState()) };
}
