// Genera un file .ics con i promemoria dell'anello (le web app su iPhone non possono
// programmare notifiche locali: il Calendario di iOS le fa arrivare comunque).
import { upcomingRingEvents } from './engine.js';

const pad = (n) => String(n).padStart(2, '0');
const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
function utc(d) {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
}

const TEXT = {
  remove: ['Togli l\'anello', 'Sono passate 3 settimane: togli l\'anello e inizia la settimana di pausa. Registralo in Ciclica.'],
  insert: ['Inserisci un nuovo anello', 'La settimana di pausa è finita: inserisci un anello nuovo oggi. Registralo in Ciclica.'],
  change: ['Cambia l\'anello', 'Togli l\'anello e inseriscine subito uno nuovo (uso continuato). Registralo in Ciclica.'],
};

export function buildIcs(state, { count = 26, early = 60 } = {}) {
  const events = upcomingRingEvents(state, count);
  const now = utc(new Date());
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ciclica//Promemoria anello//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
  ];
  for (const e of events) {
    const [title, desc] = TEXT[e.type];
    const start = e.at;
    const end = new Date(start.getTime() + 15 * 60000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:ciclica-${e.type}-${start.getTime()}@ciclica.app`,
      `DTSTAMP:${now}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:💍 ${esc(title)}`,
      `DESCRIPTION:${esc(desc)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM',
    );
    if (early > 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title} tra poco`, `TRIGGER:-PT${early}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// Su iOS il modo più affidabile è aprire un URL "vero" servito come text/calendar:
// mettiamo il file nella cache del service worker e lo apriamo.
export async function openIcs(state, opts) {
  const body = buildIcs(state, opts);
  const url = new URL('promemoria-anello.ics', location.href).href;
  if ('caches' in window && navigator.serviceWorker && navigator.serviceWorker.controller) {
    const cache = await caches.open('ciclica-dynamic');
    await cache.put(url, new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } }));
    location.href = url + '?t=' + Date.now();
    return;
  }
  const blob = new Blob([body], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'promemoria-anello.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
