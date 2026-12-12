import { t, type Lang } from '../i18n';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** How long ago, in short words: "just now", "5 min ago", "3 h ago", "2 days ago". */
export function relTime(ms: number, lang?: Lang): string {
  if (!(ms >= MIN)) return t('time.now', {}, lang);
  if (ms < HOUR) return t('time.min', { n: Math.floor(ms / MIN) }, lang);
  if (ms < DAY) return t('time.hour', { n: Math.floor(ms / HOUR) }, lang);
  const n = Math.floor(ms / DAY);
  return t(n === 1 ? 'time.day' : 'time.days', { n }, lang);
}
