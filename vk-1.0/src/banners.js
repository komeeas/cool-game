// Временные баннеры сменяют друг друга по кругу. Расписание считается от часов, сервер не нужен.
import { BANNER, BANNERS } from './config.js';

const LENGTH = BANNER.days * 24 * 3600 * 1000;

/** Баннер, который идёт в момент now (мс): поля из BANNERS, endsAt и следующий баннер next. */
export function bannerAt(now) {
  const number = Math.floor((now - BANNER.start) / LENGTH);
  const at = (n) => BANNERS[((n % BANNERS.length) + BANNERS.length) % BANNERS.length];
  return { ...at(number), endsAt: BANNER.start + (number + 1) * LENGTH, next: at(number + 1) };
}
