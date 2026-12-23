const NB = '\u00a0';
const UNITS = [[1e12, 'трлн'], [1e9, 'млрд'], [1e6, 'млн'], [1e3, 'тыс.']];

/** Три значащие цифры с округлением вниз: не показываем больше, чем есть. */
function short(value) {
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  const floored = Math.floor(value * 10 ** digits + 1e-9) / 10 ** digits;
  return String(floored).replace('.', ',');
}

export function formatNumber(value) {
  if (value >= 1e15) {
    const power = Math.floor(Math.log10(value));
    return `${short(value / 10 ** power)}e${power}`;
  }
  if (value >= 1e4) {
    const [size, unit] = UNITS.find(([s]) => value >= s);
    return `${short(value / size)}${NB}${unit}`;
  }
  if (value < 100 && !Number.isInteger(value)) return String(Math.floor(value * 10) / 10).replace('.', ',');
  return String(Math.floor(value)).replace(/\B(?=(\d{3})+$)/g, NB);
}

export function formatPercent(share) {
  const p = share * 100;
  return `${p.toFixed(p < 1 ? 2 : p < 10 ? 1 : 0).replace(/\.?0+$/, (m) => (m.startsWith('.') ? '' : m)).replace(/(\.\d)0$/, '$1').replace('.', ',')}${NB}%`;
}

export function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}${NB}д${hours % 24 ? ` ${hours % 24}${NB}ч` : ''}`;
  if (hours === 0) return `${minutes}${NB}мин`;
  return `${hours}${NB}ч${minutes % 60 ? ` ${minutes % 60}${NB}мин` : ''}`;
}

/** Обратный отсчёт: 9:41. */
export function formatClock(seconds) {
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function plural(n, one, few, many) {
  const tail = n % 100;
  if (tail >= 11 && tail <= 14) return many;
  if (n % 10 === 1) return one;
  return n % 10 >= 2 && n % 10 <= 4 ? few : many;
}
