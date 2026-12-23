// Экран загрузки и стартовое меню. Выглядят одинаково, поэтому одно сменяет другое без рывка.
import { $, setText } from './dom.js';

const LOADING_LIMIT = 5000; // мс; на медленной сети играть можно и без части картинок

function loadImage(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = resolve; // без одной картинки играть можно
    image.src = url;
  });
}

/** Ждёт картинки и шрифты, показывая ход загрузки. */
export async function loadAssets(urls) {
  const bar = $('#loading-bar');
  const tasks = [
    ...urls.map(loadImage),
    document.fonts.load('400 16px "Dela Gothic One"', 'К').catch(() => {}),
    document.fonts.load('500 16px "Golos Text"', 'К').catch(() => {}),
  ];
  let done = 0;
  for (const task of tasks) {
    task.then(() => {
      done += 1;
      bar.style.setProperty('--fill', (done / tasks.length).toFixed(3));
      bar.setAttribute('aria-valuenow', String(Math.round((done / tasks.length) * 100)));
    });
  }
  await Promise.race([Promise.all(tasks), new Promise((resolve) => { setTimeout(resolve, LOADING_LIMIT); })]);
}

export function createMenu({ onAbout }) {
  const dialog = $('#menu');
  const play = $('#play');
  play.addEventListener('click', () => dialog.close());
  $('#about').addEventListener('click', onAbout);

  return {
    render(state) {
      const started = state.stats.clicks > 0;
      setText(play, started ? 'Продолжить' : 'Играть');
      $('#reset').hidden = !started;
    },
    close: () => dialog.close(),
    /** onClose вызывается, когда игрок вернулся в игру. */
    open(onClose) {
      $('#loading').hidden = true;
      dialog.showModal();
      if (onClose) dialog.addEventListener('close', onClose, { once: true });
    },
  };
}
