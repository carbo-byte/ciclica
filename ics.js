// Promemoria tramite il Calendario di iPhone (una web app non può programmare notifiche).
import { upcomingEvents, eventTitle, nextBleed, pillStatus } from './engine.js';
import { METHODS } from './methods.js';
import { fromKey, addDays, withTime, dayKey } from './dates.js';

const pad = (n) => String(n).padStart(2, '0');
const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
const utc = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const dateOnly = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

function alarm(text, minutesBefore) {
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(text)}`, `TRIGGER:${minutesBefore > 0 ? '-' : ''}PT${Math.abs(minutesBefore)}M`, 'END:VALARM'];
}

function vevent({ uid, start, title, early = 60, rrule, allDay }) {
  const lines = ['BEGIN:VEVENT', `UID:${uid}@ciclica`, `DTSTAMP:${utc(new Date())}`];
  if (allDay) {
    lines.push(`DTSTART;VALUE=DATE:${dateOnly(start)}`, `DTEND;VALUE=DATE:${dateOnly(addDays(start, 1))}`);
  } else {
    lines.push(`DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + 15 * 60000))}`);
  }
  lines.push(`SUMMARY:${esc(title)}`, 'TRANSP:TRANSPARENT');
  if (rrule) lines.push(`RRULE:${rrule}`);
  lines.push(...alarm(title, allDay ? early : 0));
  if (!allDay && early > 0) lines.push(...alarm(title + ' tra poco', early));
  lines.push('END:VEVENT');
  return lines;
}

// Elenco degli eventi che finiranno nel calendario (anche per mostrarli prima di confermare)
export function reminderPlan(state, { months = 12, includePeriod = true } = {}) {
  const m = METHODS[state.settings.method];
  const until = addDays(new Date(), months * 30.5);
  const items = [];
  if (m.kind !== 'none') {
    for (const e of upcomingEvents(state, 60)) {
      if (e.at > until) break;
      items.push({ kind: 'event', type: e.type, at: e.at, title: eventTitle(state, e.type), id: e.id });
    }
  }
  if (m.kind === 'pill') {
    const st = pillStatus(state);
    if (st.kind !== 'empty') items.unshift({ kind: 'daily', title: 'Prendi la pillola', time: state.settings.reminderTime, st, until });
  }
  if (includePeriod) {
    const nb = nextBleed(state);
    if (nb.kind === 'range') items.push({ kind: 'period', at: fromKey(nb.earliest), title: 'Ciclo previsto' });
  }
  return items.sort((a, b) => (a.kind === 'daily' ? -1 : b.kind === 'daily' ? 1 : a.at - b.at));
}

export function buildIcs(state, opts = {}, items = reminderPlan(state, opts)) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ciclica//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const it of items) {
    if (it.kind === 'event') {
      lines.push(...vevent({ uid: it.id || `${state.settings.method}-${it.type}-${it.at.getTime()}`, start: it.at, title: it.title, early: 60 }));
    } else if (it.kind === 'period') {
      // evento di tutto il giorno, avviso la sera prima
      lines.push(...vevent({ uid: `period-${dayKey(it.at)}`, start: it.at, title: it.title, allDay: true, early: 4 * 60 }));
    } else if (it.kind === 'daily') {
      // un evento ripetuto per ogni blister, solo nei giorni attivi
      const { st } = it;
      let packStart = fromKey(st.start);
      while (packStart < it.until) {
        const first = new Date(Math.max(withTime(packStart, it.time), withTime(new Date(), it.time)));
        const activeEnd = addDays(packStart, st.cfg.activeDays);
        const count = Math.round((activeEnd - withTime(first, '00:00')) / 86400000);
        if (count > 0) lines.push(...vevent({ uid: `pill-${dayKey(packStart)}`, start: first, title: it.title, early: 0, rrule: `FREQ=DAILY;COUNT=${count}` }));
        packStart = addDays(packStart, st.len);
      }
    }
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// Su iOS si apre un URL servito come text/calendar: iPhone propone "Aggiungi tutti".
export async function openIcs(state, opts, items) {
  const body = buildIcs(state, opts, items);
  const url = new URL('promemoria.ics', location.href).href;
  if ('caches' in window && navigator.serviceWorker && navigator.serviceWorker.controller) {
    const cache = await caches.open('ciclica-dynamic');
    await cache.put(url, new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } }));
    location.href = url + '?t=' + Date.now();
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  a.download = 'promemoria.ics';
  document.body.appendChild(a); a.click(); a.remove();
}

// Avviso per uno o più eventi precisi (es. appena pianificati)
export function openEventsIcs(state, events, { period = false } = {}) {
  const items = events.map((e) => ({ kind: 'event', type: e.type, at: new Date(e.at), title: eventTitle(state, e.type), id: e.id }));
  if (period) {
    const nb = nextBleed(state);
    if (nb.kind === 'range') items.push({ kind: 'period', at: fromKey(nb.earliest), title: 'Ciclo previsto' });
  }
  return openIcs(state, {}, items);
}
