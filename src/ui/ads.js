// Предложение посмотреть рекламу за двойной доход. Видно, только когда ролик уже загружен.
import { adsLeft } from '../ads.js';
import { AD } from '../config.js';
import { isOpen } from '../guide.js';
import { plural } from '../format.js';
import { $, setText } from './dom.js';

/** isReady() — можно ли показать ролик, onWatch() показывает его и возвращает обещание. */
export function createAds({ isReady, onWatch }) {
  const offer = $('#ad-offer');
  const button = $('#watch-ad');
  let watching = false;
  button.addEventListener('click', async () => {
    if (watching) return;
    watching = true;
    await onWatch();
    watching = false;
  });

  return {
    isWatching: () => watching,
    /** Новичку рекламу не предлагаем: сначала он знакомится с игрой. */
    render(state) {
      const left = adsLeft(state);
      offer.hidden = !isOpen(state, 'banner') || (!watching && (!left || !isReady()));
      if (offer.hidden) return;
      button.disabled = watching;
      setText(button, watching ? 'Загружаем' : 'Смотреть');
      const minutes = AD.seconds / 60;
      const time = `${minutes} ${plural(minutes, 'минуту', 'минуты', 'минут')}`;
      setText($('#ad-text'), `${state.adBoost > 0 ? 'Ещё ' : ''}${time} за просмотр рекламы. Сегодня осталось ${left}.`);
    },
  };
}
