// Utility date: tutto in ora locale. Le chiavi dei giorni sono 'YYYY-MM-DD'.
export const DAY_MS = 86400000;

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(d) {
  d = d instanceof Date ? d : new Date(d);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayKey() {
  return dayKey(new Date());
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function addKey(key, n) {
  return dayKey(addDays(fromKey(key), n));
}

// Differenza in giorni di calendario (b - a), indipendente dall'ora.
export function diffDays(a, b) {
  const da = a instanceof Date ? a : fromKey(a);
  const db = b instanceof Date ? b : fromKey(b);
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ub - ua) / DAY_MS);
}

export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const WEEKDAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
export const WD_SHORT = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];

export function fmtDay(d, opts = {}) {
  d = d instanceof Date ? d : (typeof d === 'string' && d.length === 10 ? fromKey(d) : new Date(d));
  const wd = opts.weekday === false ? '' : WEEKDAYS[d.getDay()] + ' ';
  const year = opts.year ? ' ' + d.getFullYear() : '';
  return `${wd}${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

export function fmtShort(d) {
  d = d instanceof Date ? d : (typeof d === 'string' && d.length === 10 ? fromKey(d) : new Date(d));
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

export function fmtTime(d) {
  d = d instanceof Date ? d : new Date(d);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtDateTime(d) {
  return `${fmtDay(d)} alle ${fmtTime(d)}`;
}

// "oggi", "domani", "tra 3 giorni", "ieri", "2 giorni fa"
export function relDays(target, from = new Date()) {
  const n = diffDays(from, target);
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n === -1) return 'ieri';
  if (n > 1) return `tra ${n} giorni`;
  return `${-n} giorni fa`;
}

export function fmtDuration(ms) {
  const neg = ms < 0;
  ms = Math.abs(ms);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = h > 0 ? `${h}h ${pad(m)}m` : `${m} min`;
  return neg ? '-' + s : s;
}

// Valore per <input type="datetime-local">
export function toLocalInput(d) {
  d = d instanceof Date ? d : new Date(d);
  return `${dayKey(d)}T${fmtTime(d)}`;
}

export function withTime(date, hhmm) {
  const [h, m] = (hhmm || '20:00').split(':').map(Number);
  const d = new Date(date);
  d.setHours(h, m, 0, 0);
  return d;
}
