// Связь с ВКонтакте: запуск, облако, реклама, сворачивание. Вне ВКонтакте игра работает без этого файла.
const params = new URLSearchParams(location.search);

const TIMEOUT = 5000; // мс; без сети ответа может не быть совсем
const AD_TIMEOUT = 180000;
const AD_RETRY = 60000;

const late = (promise, ms) => Promise.race([
  promise, new Promise((_, reject) => { setTimeout(() => reject(new Error('ВКонтакте не отвечает')), ms); }),
]);

/** Возвращает null, если игру открыли не из ВКонтакте. */
export async function connectVk() {
  if (!params.has('vk_app_id')) return null;
  await import('./vendor/vk-bridge.js');
  const bridge = window.vkBridge;
  const send = (method, props = {}, ms = TIMEOUT) => late(bridge.send(method, props), ms);
  const ignore = () => {}; // без этого играть можно

  const listeners = { hide: ignore, show: ignore };
  bridge.subscribe(({ detail: { type, data } }) => {
    if (type === 'VKWebAppViewHide') listeners.hide();
    if (type === 'VKWebAppViewRestore') listeners.show();
    if ((type === 'VKWebAppUpdateConfig' || type === 'VKWebAppUpdateInsets') && data?.insets) {
      const { top = 0, bottom = 0 } = data.insets;
      document.documentElement.style.setProperty('--vk-top', `${top}px`);
      document.documentElement.style.setProperty('--vk-bottom', `${bottom}px`);
    }
  });

  send('VKWebAppInit').catch(ignore);
  if (/^mobile_(android|iphone|ipad)/.test(params.get('vk_platform'))) {
    send('VKWebAppSetViewSettings', { status_bar_style: 'light', action_bar_color: '#2458E6' }).catch(ignore);
  }

  let adReady = false;
  function prepareAd() {
    send('VKWebAppCheckNativeAds', { ad_format: 'reward' }, AD_RETRY / 2).then(({ result }) => { adReady = result; }, ignore);
  }
  prepareAd();
  setInterval(() => { if (!adReady) prepareAd(); }, AD_RETRY);

  return {
    /** Сохранения разных людей на одном устройстве не должны смешиваться. */
    userId: (params.get('vk_user_id') ?? '').replace(/\D/g, ''),
    storage: {
      async get(keys) {
        const data = await send('VKWebAppStorageGet', { keys });
        return Object.fromEntries(data.keys.map(({ key, value }) => [key, value]));
      },
      async set(key, value) {
        const { result } = await send('VKWebAppStorageSet', { key, value });
        if (!result) throw new Error('Облако не сохранило данные');
      },
    },
    isAdReady: () => adReady,
    /** Показывает рекламу за награду. true — игрок её посмотрел. */
    async showAd() {
      adReady = false;
      try {
        const { result } = await send('VKWebAppShowNativeAds', { ad_format: 'reward' }, AD_TIMEOUT);
        return Boolean(result);
      } catch {
        return false;
      } finally {
        prepareAd();
      }
    },
    onHide(fn) { listeners.hide = fn; },
    onShow(fn) { listeners.show = fn; },
  };
}
