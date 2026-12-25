// Только для Android-сборки: esbuild сворачивает этот файл в native.js отдельно от веб-игры.
// В веб-версии window.KapsulmonNative нет, игра проверяет его через ?. и работает как раньше.
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar } from '@capacitor/status-bar';

const TRIP_ALERT = 1001; // одно уведомление: о самом ближайшем возвращении из похода

async function notifyTrip(endsAtMs) {
  try {
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display !== 'granted') return false;
    await LocalNotifications.cancel({ notifications: [{ id: TRIP_ALERT }] });
    await LocalNotifications.schedule({
      notifications: [{
        id: TRIP_ALERT,
        title: 'Капсулмон',
        body: 'Твои персонажи вернулись из похода — забери добычу!',
        schedule: { at: new Date(endsAtMs), allowWhileIdle: true },
      }],
    });
    return true;
  } catch { return false; }
}

async function cancelTrip() {
  try { await LocalNotifications.cancel({ notifications: [{ id: TRIP_ALERT }] }); } catch { /* не страшно */ }
}

window.KapsulmonNative = {
  tap() { Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); },
  thump() { Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {}); },
  notifyTrip,
  cancelTrip,
};

StatusBar.setBackgroundColor({ color: '#2458e6' }).catch(() => {});

// Заставку прячем, когда страница и картинки загрузились; на всякий случай — через 4 секунды.
let splashHidden = false;
const hideSplash = () => {
  if (splashHidden) return;
  splashHidden = true;
  SplashScreen.hide().catch(() => {});
};
if (document.readyState === 'complete') hideSplash();
else window.addEventListener('load', hideSplash);
setTimeout(hideSplash, 4000);
