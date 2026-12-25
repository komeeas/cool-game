// Переключение разделов внутри «Активностей» на вкладке «Команда»: плашки и возврат назад.
import { $ } from './dom.js';

const SECTIONS = ['home', 'squad', 'bosses', 'trips'];

export function createActivities({ onShow }) {
  const view = $('#team-acts');
  let current = 'home';

  function show(name) {
    if (!SECTIONS.includes(name)) return;
    current = name;
    for (const id of SECTIONS) {
      const section = $(`#act-${id}`);
      if (section) section.hidden = id !== name;
    }
    view.dataset.section = name;
    // Сверху всегда видно, что это активности: со страницы боссов возвращаемся к плашкам.
    onShow?.(name);
  }

  // Вкладку «Активности» открываем всегда с плашек.
  $('#mode-acts').addEventListener('click', () => show('home'));

  view.addEventListener('click', (e) => {
    const link = e.target.closest('[data-section]');
    if (!link || !view.contains(link)) return;
    show(link.dataset.section);
  });

  return {
    show,
    get current() { return current; },
    /** Открыта ли страница активностей целиком. */
    get visible() { return !$('#view-team').hidden && !view.hidden; },
    render() {
      if (!this.visible) return;
      if (!$(`#act-${current}`)) show('home');
    },
  };
}
