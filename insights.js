import * as store from './store.js';
import * as luna from './mascot.js';
import { h } from './ui.js';
import { deviceReport, pillReport, symptomStats, cycleLengths, statPrediction, withdrawalStats } from './engine.js';
import { fmtShort, fmtDay, fmtTime } from './dates.js';
import { METHODS } from './methods.js';

const fmt1 = (n) => (n == null ? '–' : (Math.round(n * 10) / 10).toString().replace('.', ','));

function stat(k, v, unit) {
  return h('div', { class: 'stat' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v, unit ? h('small', {}, ' ' + unit) : null));
}

// Il numero grande in cima a ogni sezione
function lead(n, unit, caption) {
  return h('div', { class: 'lead' }, h('div', { class: 'lead-n' }, n, unit ? h('small', {}, ' ' + unit) : null), h('div', { class: 'lead-c' }, caption));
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
  if (a <= 12) return h('span', { class: 'tag-ok' }, 'ok');
  const t = a >= 36 ? `${fmt1(a / 24)} gg` : `${Math.round(a)} h`;
  return h('span', { class: a > 24 ? 'tag-bad' : 'tag-warn' }, (hrs > 0 ? '+' : '−') + t);
}

export function renderInsights() {
  const st = store.get();
  const m = METHODS[st.settings.method];
  const sym = symptomStats(st);
  const cl = cycleLengths(st);
  const parts = [h('h1', { class: 'title' }, 'Analisi')];
  // stato vuoto: cosa è questa schermata, perché è vuota, come iniziare
  if (Object.keys(st.days).length < 3 && st.events.filter((e) => e.method === st.settings.method).length < 2) {
    parts.push(h('div', { class: 'card empty-card' },
      luna.isOn(st) ? luna.img('sorpresa', 'luna-empty') : null,
      h('h2', {}, 'Qui vedrai come va'),
      h('p', { class: 'muted' }, 'Durata dei cicli, sintomi più frequenti e puntualità del metodo. Bastano poche settimane di dati.'),
      h('button', { class: 'btn', onclick: () => import('./log.js').then((x) => x.openDay(undefined, { onSaved: () => import('./app.js').then((a) => a.render()) })) }, 'Compila il diario di oggi')));
  }

  if (m.kind === 'device') {
    const rep = deviceReport(st);
    if (!rep.rows.length) parts.push(h('div', { class: 'card' }, h('p', { class: 'muted small' }, `Registra quando metti e togli ${m.item === 'anello' ? 'l\'anello' : 'il cerotto'}: qui comparirà la puntualità.`)));
    else {
      parts.push(h('div', { class: 'grid2 stats' },
        stat('Puntualità', rep.adherence == null ? '–' : rep.adherence + '%'),
        stat('Cicli registrati', rep.rows.length),
        stat('Ciclo dopo la rimozione', rep.ws.samples ? '+' + rep.ws.offset : '–', rep.ws.samples ? 'giorni' : ''),
        stat('Giorni di ciclo', rep.ws.samples ? rep.ws.length : '–', rep.ws.samples ? 'giorni' : '')));
      if (rep.longOut) parts.push(h('div', { class: 'alert', style: { marginTop: '12px' } }, h('b', {}, `${rep.longOut} ${rep.longOut === 1 ? 'volta' : 'volte'}`), ` fuori più di ${rep.cfg.outLimitHours} ore.`));
      parts.push(h('div', { class: 'section-title' }, 'Storico'));
      parts.push(h('div', { class: 'card scroll-x', style: { padding: '8px 10px' } }, h('table', { class: 't' },
        h('thead', {}, h('tr', {}, ['Inizio', 'Giorni', 'Tolto', 'Pausa', 'Ciclo', 'Spotting'].map((x) => h('th', {}, x)))),
        h('tbody', {}, [...rep.rows].reverse().map((r) => h('tr', {},
          h('td', {}, fmtShort(r.cycle.insertedAt)),
          h('td', {}, r.inDays == null ? h('span', { class: 'muted' }, 'in corso') : fmt1(r.inDays)),
          h('td', {}, r.cycle.swapped ? h('span', { class: 'muted' }, 'cambio') : delayTxt(r.removalDelayH)),
          h('td', {}, r.breakDays == null ? h('span', { class: 'muted' }, '–') : h('span', { class: r.breakDelayH > 12 ? 'tag-bad' : '' }, fmt1(r.breakDays))),
          h('td', {}, r.bleedOffset == null ? h('span', { class: 'muted' }, '–') : `+${r.bleedOffset}, ${r.bleedLength} gg`),
          h('td', {}, r.spotDays ? r.spotDays + ' gg' : h('span', { class: 'muted' }, '0'))))))));
    }
  } else if (m.kind === 'pill') {
    const rep = pillReport(st);
    const ws = withdrawalStats(st);
    parts.push(h('div', { class: 'grid2 stats' },
      stat('Puntualità', rep && rep.adherence != null ? rep.adherence + '%' : '–'),
      stat('Dimenticate', rep ? rep.missed : '–'),
      stat('In ritardo', rep ? rep.lateDays : '–'),
      stat('Ciclo dopo la pausa', ws.samples ? '+' + ws.offset : '–', ws.samples ? 'giorni' : '')));
  } else {
    const p = statPrediction(st);
    const lens = cl.cycles.map((c) => c.length);
    parts.push(h('div', { class: 'grid2 stats' },
      stat('Ciclo tipico', p.cycleLength && p.samples ? p.cycleLength : '–', p.samples ? 'giorni' : ''),
      stat('Mestruazioni', cl.periodMedian ?? '–', cl.periodMedian ? 'giorni' : ''),
      stat('Variabilità', p.half != null && p.samples >= 3 ? '±' + p.half : '–', p.samples >= 3 ? 'giorni' : ''),
      stat('Cicli registrati', lens.length)));
    if (lens.length) {
      const last = cl.cycles.slice(-8);
      parts.push(h('div', { class: 'section-title' }, 'Ultimi cicli'));
      parts.push(h('div', { class: 'card' }, lead(Math.round(lens.reduce((a, b) => a + b, 0) / lens.length), 'giorni', 'Durata media del ciclo'), bars(last.map((c) => [fmtShort(c.start), c.length, c.length + ' gg']), Math.max(...last.map((c) => c.length)))));
    }
  }

  const top = Object.entries(sym.total).sort((a, b) => b[1] - a[1]).slice(0, 8);
  parts.push(h('div', { class: 'section-title' }, 'Sintomi, ultimi 6 mesi'));
  parts.push(top.length ? h('div', { class: 'card' }, lead(top[0][1], top[0][1] === 1 ? 'giorno' : 'giorni', `${top[0][0]}, il più frequente`), bars(top.map(([k, v]) => [k, v, v + ' gg']), top[0][1])) : h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'Nessun sintomo registrato.')));

  const phases = Object.entries(sym.byPhase).filter(([p]) => p !== 'Altro');
  if (phases.length > 1 && top.length) {
    parts.push(h('div', { class: 'section-title' }, 'Sintomi per fase'));
    const order = ['Settimana 1', 'Settimana 2', 'Settimana 3', 'Settimana 4', 'Oltre 3 settimane', 'Pausa', 'Mestruazioni', 'Prima metà', 'Seconda metà', 'Premestruale'];
    phases.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
    parts.push(h('div', { class: 'stack' }, phases.map(([ph, b]) => {
      const t = Object.entries(b.counts).sort((x, y) => y[1] - x[1]).slice(0, 4);
      return h('div', { class: 'card' },
        h('div', { class: 'row between' }, h('h3', {}, ph), h('span', { class: 'muted tiny' }, `${b.days} gg`)),
        t.length ? h('div', { style: { marginTop: '10px' } }, bars(t.map(([k, v]) => [k, Math.round((v / b.days) * 100), Math.round((v / b.days) * 100) + '%']), 100, ph === 'Pausa' || ph === 'Mestruazioni' ? 'bleed' : ph.startsWith('Settimana') ? 'ring' : ''))
          : h('p', { class: 'muted small' }, 'Nessun sintomo.'));
    })));
  }

  const moods = Object.entries(sym.moods).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (moods.length) {
    parts.push(h('div', { class: 'section-title' }, 'Umore'));
    parts.push(h('div', { class: 'card' }, lead(moods[0][1], moods[0][1] === 1 ? 'giorno' : 'giorni', `${moods[0][0]}, l'umore più frequente`), bars(moods.map(([k, v]) => [k, v, v + ' gg']), moods[0][1])));
  }
  if (sym.avgPain != null) parts.push(h('div', { class: 'grid2', style: { marginTop: '12px' } }, stat('Dolore medio', fmt1(sym.avgPain), '/10'), stat('Giorni con dolore', sym.painDays)));

  parts.push(h('div', { style: { height: '20px' } }));
  parts.push(h('button', { class: 'btn secondary', onclick: openReport }, 'Report per il medico'));
  return h('div', {}, parts);
}

function openReport() {
  const st = store.get();
  const m = METHODS[st.settings.method];
  const w = document.getElementById('view');
  const rep = m.kind === 'device' ? deviceReport(st) : null;
  const prep = m.kind === 'pill' ? pillReport(st) : null;
  const sym = symptomStats(st);
  const eps = cycleLengths(st).eps.slice(-12).reverse();
  const notes = Object.entries(st.days).filter(([, d]) => d.note).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 15);
  const order = ['spotting', 'light', 'medium', 'heavy'];

  document.body.classList.add('no-tabs');
  w.replaceChildren(h('div', { class: 'stack' },
    h('div', { class: 'row between no-print' },
      h('button', { class: 'btn ghost small', onclick: () => { document.body.classList.remove('no-tabs'); import('./app.js').then((x) => x.render()); } }, '‹ Indietro'),
      h('button', { class: 'btn small', onclick: () => window.print() }, 'Stampa / PDF')),
    h('h1', { class: 'title', style: { marginBottom: 0 } }, 'Riepilogo'),
    h('p', { class: 'muted small' }, `${st.profile.name ? st.profile.name + ' · ' : ''}${m.label} · ${fmtDay(new Date(), { year: true })}`),
    rep && rep.rows.length ? h('div', { class: 'card scroll-x' },
      h('h3', {}, m.label),
      h('p', { class: 'muted small' }, `Puntualità ${rep.adherence ?? '–'}% · ciclo ${rep.ws.offset} gg dopo la rimozione, dura ${rep.ws.length} gg · fuori oltre il limite: ${rep.longOut}`),
      h('table', { class: 't', style: { marginTop: '8px' } },
        h('thead', {}, h('tr', {}, ['Inizio', 'Fine', 'Giorni', 'Pausa', 'Uscite', 'Spotting'].map((x) => h('th', {}, x)))),
        h('tbody', {}, [...rep.rows].reverse().slice(0, 12).map((r) => h('tr', {},
          h('td', {}, `${fmtShort(r.cycle.insertedAt)} ${fmtTime(r.cycle.insertedAt)}`),
          h('td', {}, r.cycle.removedAt ? `${fmtShort(r.cycle.removedAt)} ${fmtTime(r.cycle.removedAt)}` : 'in corso'),
          h('td', {}, r.inDays == null ? '–' : fmt1(r.inDays)),
          h('td', {}, r.breakDays == null ? '–' : fmt1(r.breakDays)),
          h('td', {}, r.outs ? `${r.outs} (${fmt1(r.outHours)} h)` : '0'),
          h('td', {}, r.spotDays)))))) : null,
    prep ? h('div', { class: 'card' }, h('h3', {}, 'Pillola'), h('p', { class: 'small' }, `Puntualità ${prep.adherence ?? '–'}% · dimenticate ${prep.missed} · in ritardo ${prep.lateDays} · blister ${prep.packs}`)) : null,
    h('div', { class: 'card scroll-x' },
      h('h3', {}, 'Cicli'),
      eps.length ? h('table', { class: 't' },
        h('thead', {}, h('tr', {}, ['Inizio', 'Fine', 'Giorni', 'Intensità'].map((x) => h('th', {}, x)))),
        h('tbody', {}, eps.map((e) => {
          const mx = e.days.map((k) => st.days[k].flow).sort((a, b) => order.indexOf(b) - order.indexOf(a))[0];
          return h('tr', {}, h('td', {}, fmtShort(e.start)), h('td', {}, fmtShort(e.end)), h('td', {}, e.length), h('td', {}, { light: 'leggero', medium: 'medio', heavy: 'abbondante' }[mx]));
        }))) : h('p', { class: 'muted small' }, 'Nessuno.')),
    h('div', { class: 'card' },
      h('h3', {}, 'Sintomi, ultimi 6 mesi'),
      Object.keys(sym.total).length ? h('p', { class: 'small' }, Object.entries(sym.total).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v})`).join(' · ')) : h('p', { class: 'muted small' }, 'Nessuno.'),
      sym.avgPain != null ? h('p', { class: 'small', style: { marginTop: '6px' } }, `Dolore medio ${fmt1(sym.avgPain)}/10 su ${sym.painDays} giorni.`) : null),
    notes.length ? h('div', { class: 'card' }, h('h3', {}, 'Note'),
      h('div', { class: 'stack', style: { gap: '8px' } }, notes.map(([k, d]) => h('p', { class: 'small' }, h('b', {}, fmtShort(k) + ': '), d.note)))) : null,
  ));
  window.scrollTo(0, 0);
}
