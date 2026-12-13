import * as store from './store.js';
import { h } from './ui.js';
import { ringReport, symptomStats, naturalStats, bleedEpisodes } from './engine.js';
import { fmtShort, fmtDay, fmtTime, dayKey } from './dates.js';

const fmt1 = (n) => (n == null ? '–' : (Math.round(n * 10) / 10).toString().replace('.', ','));

function stat(k, v, unit) {
  return h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v, unit ? h('small', {}, ' ' + unit) : null));
}

function bars(entries, max, cls = '') {
  return h('div', { class: 'bars' }, entries.map(([label, val, txt]) => h('div', { class: 'bar' },
    h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, label),
    h('span', { class: 'track' }, h('span', { class: 'fill ' + cls, style: { width: `${max ? Math.max(4, (val / max) * 100) : 0}%`, display: 'block' } })),
    h('span', { class: 'val' }, txt ?? val))));
}

function delayTxt(hrs) {
  if (hrs == null) return h('span', { class: 'muted' }, '–');
  const a = Math.abs(hrs);
  if (a <= 12) return h('span', { class: 'tag-ok' }, 'puntuale');
  const t = a >= 36 ? `${fmt1(a / 24)} gg` : `${Math.round(a)} h`;
  return h('span', { class: a > 24 ? 'tag-bad' : 'tag-warn' }, (hrs > 0 ? '+' : '−') + t);
}

export function renderInsights() {
  const st = store.get();
  const method = st.settings.method;
  const sym = symptomStats(st);
  const parts = [h('h1', { class: 'title' }, 'Analisi')];

  if (method === 'ring') {
    const rep = ringReport(st);
    if (!rep.rows.length) {
      parts.push(h('div', { class: 'card' }, h('h3', {}, 'Ancora nessun dato'), h('p', { class: 'muted small' }, 'Registra inserimenti e rimozioni dell\'anello: qui vedrai puntualità, sanguinamenti e sintomi per fase.')));
    } else {
      parts.push(h('div', { class: 'grid2' },
        stat('Anelli registrati', rep.rows.length),
        stat('Puntualità', rep.adherence == null ? '–' : rep.adherence + '%', rep.closedCount ? `su ${rep.closedCount}` : ''),
        stat('Sanguinamento dopo', rep.ws.samples ? fmt1(rep.ws.offset) : '–', rep.ws.samples ? 'gg dalla rimozione' : ''),
        stat('Durata media', rep.ws.samples ? fmt1(rep.ws.length) : '–', rep.ws.samples ? 'giorni' : '')));
      if (rep.longOut) parts.push(h('div', { class: 'alert', style: { marginTop: '12px' } }, h('b', {}, `${rep.longOut} ${rep.longOut === 1 ? 'volta' : 'volte'} `), `l'anello è rimasto fuori più di ${st.settings.ring.outLimitHours} ore.`));

      parts.push(h('div', { class: 'section-title' }, 'Storico anelli'));
      parts.push(h('div', { class: 'card scroll-x', style: { padding: '8px 10px' } }, h('table', { class: 't' },
        h('thead', {}, h('tr', {}, ['Inserito', 'Giorni', 'Rimozione', 'Pausa', 'Sangue', 'Spotting'].map((x) => h('th', {}, x)))),
        h('tbody', {}, [...rep.rows].reverse().map((r) => h('tr', {},
          h('td', {}, fmtShort(r.cycle.insertedAt)),
          h('td', {}, r.inDays == null ? h('span', { class: 'muted' }, 'in corso') : fmt1(r.inDays)),
          h('td', {}, r.cycle.swapped ? h('span', { class: 'muted' }, 'cambio') : delayTxt(r.removalDelayH)),
          h('td', {}, r.breakDays == null ? h('span', { class: 'muted' }, '–') : h('span', { class: r.breakDelayH > 12 ? 'tag-bad' : '' }, fmt1(r.breakDays) + ' gg')),
          h('td', {}, r.bleedOffset == null ? h('span', { class: 'muted' }, '–') : `+${r.bleedOffset} · ${r.bleedLength} gg`),
          h('td', {}, r.spotDays ? r.spotDays + ' gg' : h('span', { class: 'muted' }, '0'))))))));
      parts.push(h('p', { class: 'muted tiny', style: { margin: '8px 6px 0' } }, '"Sangue": giorni tra rimozione e inizio del sanguinamento · durata. "Spotting": giorni con perdite mentre l\'anello era inserito.'));
    }
  } else if (method === 'none') {
    const ns = naturalStats(st);
    parts.push(h('div', { class: 'grid2' },
      stat('Ciclo medio', ns.samples ? ns.cycle : '–', ns.samples ? 'giorni' : ''),
      stat('Mestruazioni', ns.eps.length ? ns.period : '–', ns.eps.length ? 'giorni' : ''),
      stat('Variabilità', ns.spread == null ? '–' : '±' + Math.round(ns.spread / 2), ns.spread == null ? '' : 'giorni'),
      stat('Cicli registrati', ns.eps.length)));
    if (ns.intervals.length) {
      const last = ns.intervals.slice(-8);
      const max = Math.max(...last);
      parts.push(h('div', { class: 'section-title' }, 'Durata degli ultimi cicli'));
      parts.push(h('div', { class: 'card' }, bars(last.map((n, i) => [fmtShort(ns.eps[ns.eps.length - last.length - 1 + i].start), n, n + ' gg']), max)));
    }
  }

  // sintomi
  const top = Object.entries(sym.total).sort((a, b) => b[1] - a[1]).slice(0, 8);
  parts.push(h('div', { class: 'section-title' }, 'Sintomi più frequenti (6 mesi)'));
  if (!top.length) parts.push(h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'Nessun sintomo registrato per ora.')));
  else parts.push(h('div', { class: 'card' }, bars(top.map(([k, v]) => [k, v, v + ' gg']), top[0][1])));

  // per fase
  const phases = Object.entries(sym.byPhase).filter(([p]) => p !== 'Altro');
  if (phases.length > 1 && top.length) {
    parts.push(h('div', { class: 'section-title' }, method === 'ring' ? 'Sintomi per fase dell\'anello' : 'Sintomi per fase del ciclo'));
    const order = ['Anello sett. 1', 'Anello sett. 2', 'Anello sett. 3', 'Anello oltre 3 sett.', 'Pausa', 'Mestruazioni', 'Prima metà', 'Seconda metà', 'Premestruale'];
    phases.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
    parts.push(h('div', { class: 'stack' }, phases.map(([ph, b]) => {
      const t = Object.entries(b.counts).sort((x, y) => y[1] - x[1]).slice(0, 4);
      return h('div', { class: 'card' },
        h('div', { class: 'row between' }, h('h3', {}, ph), h('span', { class: 'muted tiny' }, `${b.days} giorni registrati`)),
        t.length ? h('div', { style: { marginTop: '10px' } }, bars(t.map(([k, v]) => [k, Math.round((v / b.days) * 100), Math.round((v / b.days) * 100) + '%']), 100, ph === 'Pausa' || ph === 'Mestruazioni' ? 'bleed' : ph.startsWith('Anello') ? 'ring' : ''))
          : h('p', { class: 'muted small' }, 'Nessun sintomo.'));
    })));
    parts.push(h('p', { class: 'muted tiny', style: { margin: '8px 6px 0' } }, 'Percentuale dei giorni registrati in quella fase in cui il sintomo era presente.'));
  }

  const moods = Object.entries(sym.moods).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (moods.length) {
    parts.push(h('div', { class: 'section-title' }, 'Umore'));
    parts.push(h('div', { class: 'card' }, bars(moods.map(([k, v]) => [k, v, v + ' gg']), moods[0][1])));
  }
  if (sym.avgPain != null) {
    parts.push(h('div', { class: 'grid2', style: { marginTop: '12px' } }, stat('Dolore medio', fmt1(sym.avgPain), '/10'), stat('Giorni con dolore', sym.painDays)));
  }

  parts.push(h('div', { style: { height: '20px' } }));
  parts.push(h('button', { class: 'btn secondary', onclick: openReport }, '🩺 Report per il medico'));
  return h('div', {}, parts);
}

// --------- Report stampabile / salvabile come PDF ---------
function openReport() {
  const st = store.get();
  const w = document.getElementById('view');
  const method = st.settings.method;
  const rep = method === 'ring' ? ringReport(st) : null;
  const sym = symptomStats(st);
  const eps = bleedEpisodes(st.days).slice(-12).reverse();
  const notes = Object.entries(st.days).filter(([, d]) => d.note).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 15);
  const methodName = { ring: 'Anello vaginale', none: 'Nessun metodo ormonale', other: 'Altro metodo ormonale' }[method];

  document.body.classList.add('no-tabs');
  w.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'row between no-print' },
      h('button', { class: 'btn ghost small', onclick: () => { document.body.classList.remove('no-tabs'); import('./app.js').then((m) => m.render()); } }, '‹ Indietro'),
      h('button', { class: 'btn small', onclick: () => window.print() }, 'Stampa / PDF')),
    h('h1', { class: 'title', style: { marginBottom: 0 } }, 'Riepilogo per il medico'),
    h('p', { class: 'muted small' }, `${st.profile.name ? st.profile.name + ' · ' : ''}${methodName}${method === 'ring' ? ' · schema ' + (st.settings.ring.mode === 'continuous' ? 'continuo' : `${st.settings.ring.inDays}+${st.settings.ring.breakDays}`) : ''} · generato il ${fmtDay(new Date(), { year: true })}`),
    rep && rep.rows.length ? h('div', { class: 'card scroll-x' },
      h('h3', {}, 'Anelli'),
      h('p', { class: 'muted small' }, `Puntualità: ${rep.adherence ?? '–'}% · sanguinamento in media ${rep.ws.offset} gg dopo la rimozione, durata ${rep.ws.length} gg · anello fuori > ${st.settings.ring.outLimitHours} h: ${rep.longOut} volte`),
      h('table', { class: 't', style: { marginTop: '8px' } },
        h('thead', {}, h('tr', {}, ['Inserito', 'Tolto', 'Giorni', 'Pausa', 'Uscite', 'Spotting'].map((x) => h('th', {}, x)))),
        h('tbody', {}, [...rep.rows].reverse().slice(0, 12).map((r) => h('tr', {},
          h('td', {}, `${fmtShort(r.cycle.insertedAt)} ${fmtTime(r.cycle.insertedAt)}`),
          h('td', {}, r.cycle.removedAt ? `${fmtShort(r.cycle.removedAt)} ${fmtTime(r.cycle.removedAt)}` : 'in corso'),
          h('td', {}, r.inDays == null ? '–' : fmt1(r.inDays)),
          h('td', {}, r.breakDays == null ? '–' : fmt1(r.breakDays)),
          h('td', {}, r.outs ? `${r.outs} (${fmt1(r.outHours)} h)` : '0'),
          h('td', {}, r.spotDays)))))) : null,
    h('div', { class: 'card scroll-x' },
      h('h3', {}, 'Sanguinamenti'),
      eps.length ? h('table', { class: 't' },
        h('thead', {}, h('tr', {}, ['Inizio', 'Fine', 'Giorni', 'Intensità max'].map((x) => h('th', {}, x)))),
        h('tbody', {}, eps.map((e) => {
          const order = ['spotting', 'light', 'medium', 'heavy'];
          const maxF = e.days.map((k) => st.days[k].flow).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
          return h('tr', {}, h('td', {}, fmtShort(e.start)), h('td', {}, fmtShort(e.end)), h('td', {}, e.length), h('td', {}, { light: 'leggero', medium: 'medio', heavy: 'abbondante' }[maxF]));
        }))) : h('p', { class: 'muted small' }, 'Nessuno registrato.')),
    h('div', { class: 'card' },
      h('h3', {}, 'Sintomi (ultimi 6 mesi)'),
      Object.keys(sym.total).length ? h('p', { class: 'small' }, Object.entries(sym.total).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v} gg)`).join(' · ')) : h('p', { class: 'muted small' }, 'Nessuno.'),
      sym.avgPain != null ? h('p', { class: 'small', style: { marginTop: '6px' } }, `Dolore medio ${fmt1(sym.avgPain)}/10 su ${sym.painDays} giorni.`) : null),
    notes.length ? h('div', { class: 'card' }, h('h3', {}, 'Note'),
      h('div', { class: 'stack', style: { gap: '8px' } }, notes.map(([k, d]) => h('p', { class: 'small' }, h('b', {}, fmtShort(k) + ': '), d.note)))) : null,
  ));
  window.scrollTo(0, 0);
}
