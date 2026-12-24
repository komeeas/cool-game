export const $ = (selector, root = document) => root.querySelector(selector);

/** Меняет текст, только если он изменился: метод вызывается на каждом тике. */
export function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

export const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Картинка персонажа, в облике look или обычная. */
export const pinUrl = (id, look = null) => (look ? `assets/looks/${look}.webp` : `assets/pins/${id}.webp`);
export const FRAGMENT = '<img class="fragment" src="assets/fragment.webp" alt="">';
export const findUrl = (id) => `assets/finds/${id}.webp`;
export const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
