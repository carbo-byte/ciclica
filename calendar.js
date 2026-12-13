// Calendario: mese + pannello del giorno selezionato (eventi fatti, pianificati, previsti, diario).
import * as store from './store.js';
import { h } from './ui.js';
import { predictions, deviceCycles, devicePhaseOn, upcomingEvents, pillStatus } from './engine.js';
import { dayKey, todayKey, MONTHS, WD_SHORT, WEEKDAYS as WD_LONG, fromKey, fmtDay, fmtTime, diffDays } from './dates.js';
import { openDay, openEvent, remindEvent, eventLabel, FLOW_LABEL } from './log.js';
import { METHODS, eventName } from './methods.js';
import { icon, EVENT_ICON, MOOD_ICON, SYMPTOM_ICON } from './icons.js';

let month = null;
let selected = null;
let slide = '';
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Apre il calendario su un giorno preciso (dalla schermata Oggi)
export function selectDay(key) {
  selected = key;
  const d = fromKey(key);
  month = new Date(d.getFullYear(), d.getMonth(), 1);
}

const BLEED = ['light', 'medium', 'heavy'];

export function renderCalendar() {
  if (!month) { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); }
  if (!selected) selected = todayKey();
  const wrap = h('div');
  const draw = () => wrap.replaceChildren(build());

  function build() {
    const s = store.get();
    const id = s.settings.method;
    const m = METHODS[id];
    const isDevice = m.kind === 'device';
    const today = todayKey();
    const horizon = Math.max(60, diffDays(new Date(), new Date(month.getFullYear(), month.getMonth() + 2, 1)));
    const preds = predictions(s, horizon);
    const cycles = isDevice ? deviceCycles(s) : [];
    const upcoming = m.kind === 'none' ? [] : upcomingEvents(s, 30);

    // fasi "metodo attivo" (anello/cerotto inserito), anche future secondo il piano
    const inSet = new Set(); const plannedIn = new Set();
    if (isDevice) {
      for (const c of cycles) {
        const end = c.removedAt || (upcoming.find((e) => e.type === 'remove') || {}).at || new Date(Date.now() + 40 * 864e5);
        for (let d = new Date(c.insertedAt); d < end; d.setDate(d.getDate() + 1)) { const k = dayKey(d); inSet.add(k); if (k > today) plannedIn.add(k); }
      }
      // cicli futuri secondo il piano
      let ins = null;
      for (const e of upcoming) {
        if (e.type === 'insert') ins = e.at;
        if (e.type === 'remove' && ins) { for (let d = new Date(ins); d < e.at; d.setDate(d.getDate() + 1)) { inSet.add(dayKey(d)); plannedIn.add(dayKey(d)); } ins = null; }
      }
    }

    const evByDay = {};
    for (const e of s.events) if (e.method === id && e.type !== 'pill') (evByDay[dayKey(e.at)] = evByDay[dayKey(e.at)] || []).push(e);
    const pills = new Set(s.events.filter((e) => e.type === 'pill').map((e) => dayKey(e.at)));

    const start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7));
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      if (i === 35 && d.getMonth() !== month.getMonth()) break;
      const k = dayKey(d);
      const log = s.days[k] || {};
      const p = preds[k] || {};
      const numCls = ['num'];
      if (BLEED.includes(log.flow)) numCls.push('bleed', log.flow === 'light' ? 'light' : '');
      else if (log.flow === 'spotting') numCls.push('spot');
      else if (p.bleed && k >= today) numCls.push('pred', p.bleed);
      else if (p.ovulation) numCls.push('ovu');
      else if (p.fertile) numCls.push('fertile');

      const marks = [];
      const evs = evByDay[k] || [];
      for (const e of evs.slice(0, 2)) marks.push(h('i', { class: 'mk ' + (e.planned && new Date(e.at) > new Date() ? 'planned' : e.type === 'remove' ? 'rem' : e.type === 'out' ? 'warn' : 'method') }));
      if (!evs.length && (p.planned || []).length) marks.push(h('i', { class: 'mk planned', style: { opacity: '.55' } }));
      // simboli del diario
      const ics = [];
      if (log.sex) ics.push(icon('heartFill', 's-sex'));
      if (log.moods?.length) ics.push(icon(MOOD_ICON[log.moods[0]] || 'smile', 's-mood'));
      if (log.symptoms?.length || log.pain) ics.push(icon('boltFill', 's-sym'));
      if (m.kind === 'pill' && pills.has(k)) ics.push(icon('check', 's-pill'));
      if (log.note && ics.length < 3) ics.push(icon('noteFill', 's-note'));

      const cls = ['cal-day'];
      if (d.getMonth() !== month.getMonth()) cls.push('other');
      if (k === today) cls.push('today');
      if (k === selected) cls.push('sel');
      if (inSet.has(k)) {
        cls.push('in');
        const prevK = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
        const nextK = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
        if (!inSet.has(prevK) || d.getDay() === 1) cls.push('first');
        if (!inSet.has(nextK) || d.getDay() === 0) cls.push('last');
        if (plannedIn.has(k)) cls.push('planned');
      }
      const said = [cap(fmtDay(k))];
      if (BLEED.includes(log.flow)) said.push('ciclo'); else if (log.flow === 'spotting') said.push('spotting'); else if (p.bleed && k >= today) said.push('ciclo previsto');
      if (evs.length) said.push(evs.map((e) => eventLabel(e).toLowerCase()).join(', '));
      if (log.sex) said.push('rapporto');
      if (log.moods?.length || log.symptoms?.length) said.push('diario');
      cells.push(h('button', { class: cls.join(' '), onclick: () => { selected = k; draw(); }, 'aria-label': said.join(', '), 'aria-pressed': String(k === selected), 'aria-current': k === today ? 'date' : null },
        h('span', { class: numCls.filter(Boolean).join(' ') }, d.getDate()),
        h('span', { class: 'cal-marks' }, marks),
        h('span', { class: 'cal-ic' }, ics.slice(0, 3))));
    }

    const nav = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); slide = n > 0 ? 'next' : 'prev'; draw(); };
    const grid = h('div', { class: 'cal-grid ' + slide }, WD_SHORT.map((w) => h('div', { class: 'cal-wd' }, w)), cells);
    let sx = null;
    grid.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    grid.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) nav(dx < 0 ? 1 : -1); sx = null; });
    const now = new Date();
    const isCurrent = month.getMonth() === now.getMonth() && month.getFullYear() === now.getFullYear();

    const L = (sw, text) => h('span', {}, sw, text);
    const sl = slide; slide = '';
    return h('div', {},
      h('div', { class: 'cal-head' },
        h('h1', {}, MONTHS[month.getMonth()], ' ', h('span', { class: 'yr' }, month.getFullYear())),
        h('div', { class: 'cal-nav' },
          !isCurrent ? h('button', { class: 'btn ghost small', onclick: () => { month = new Date(now.getFullYear(), now.getMonth(), 1); selected = todayKey(); draw(); } }, 'Oggi') : null,
          h('button', { class: 'icon-btn', 'aria-label': 'Mese precedente', onclick: () => nav(-1) }, icon('chevL')),
          h('button', { class: 'icon-btn', 'aria-label': 'Mese successivo', onclick: () => nav(1) }, icon('chevR')))),
      h('div', { class: 'card', style: { padding: '14px 8px 10px' } }, grid),
      h('div', { class: 'legend' },
        L(h('i', { class: 'sw', style: { background: 'var(--period)' } }), 'Ciclo'),
        L(h('i', { class: 'sw', style: { boxShadow: 'inset 0 0 0 2px var(--period)' } }), 'Previsto'),
        isDevice ? L(h('i', { class: 'sw', style: { background: 'var(--method-soft)', borderRadius: '4px' } }), m.item === 'anello' ? 'Anello inserito' : 'Cerotto applicato') : null,
        m.kind !== 'none' ? L(h('i', { class: 'mk planned' }), 'Pianificato') : null,
        m.kind === 'none' && s.settings.showFertile ? L(h('i', { class: 'sw', style: { background: 'var(--fertile-soft)' } }), 'Fertile') : null,
        L(h('span', { class: 'cal-ic' }, icon('heartFill', 's-sex')), 'Rapporto'),
        L(h('span', { class: 'cal-ic' }, icon('smile', 's-mood')), 'Umore'),
        L(h('span', { class: 'cal-ic' }, icon('boltFill', 's-sym')), 'Sintomi')),
      dayPanel(s, selected, { preds, upcoming, cycles, onChange: draw }),
    );
  }
  draw();
  return wrap;
}

// ---------------- Pannello del giorno ----------------
function dayPanel(s, key, { preds, upcoming, cycles, onChange }) {
  const id = s.settings.method;
  const m = METHODS[id];
  const today = todayKey();
  const isFuture = key > today;
  const p = preds[key] || {};
  const log = s.days[key] || {};

  // stato del giorno
  const tags = [];
  if (BLEED.includes(log.flow)) tags.push(h('span', { class: 'tag period' }, icon('dropFill'), 'Ciclo'));
  else if (log.flow === 'spotting') tags.push(h('span', { class: 'tag period' }, icon('drop'), 'Spotting'));
  else if (p.bleed && key >= today) tags.push(h('span', { class: 'tag period' }, icon('drop'), p.bleed === 'likely' ? 'Ciclo probabile' : 'Ciclo possibile'));
  if (p.ovulation) tags.push(h('span', { class: 'tag fertile' }, 'Ovulazione stimata'));
  else if (p.fertile) tags.push(h('span', { class: 'tag fertile' }, 'Finestra fertile'));
  if (m.kind === 'device') {
    const ph = devicePhaseOn(cycles, key);
    if (ph && key <= today) tags.push(h('span', { class: 'tag method' }, icon(m.item === 'anello' ? 'ring' : 'patch'), ph.phase === 'in' ? `Settimana ${ph.week}` : `Pausa, giorno ${ph.day}`));
  } else if (m.kind === 'pill' && key <= today) {
    const ps = pillStatus(s, fromKey(key));
    if (ps.kind !== 'empty') tags.push(h('span', { class: 'tag method' }, icon('pill'), ps.active ? `Blister, giorno ${ps.day}` : 'Pausa'));
  }

  // eventi
  const rows = [];
  const evs = s.events.filter((e) => e.method === id && dayKey(e.at) === key && e.type !== 'pill');
  for (const e of evs) {
    const future = e.planned && new Date(e.at) > new Date();
    const pending = e.planned && !future;
    rows.push(h('button', { class: 'evrow', onclick: () => openEvent({ event: e, onDone: onChange }) },
      h('span', { class: 'badge sm ' + (e.type === 'remove' ? 'period' : 'method') + (future ? ' planned' : '') }, icon(EVENT_ICON[e.type] || 'ring', 'sm')),
      h('span', { class: 'txt' },
        h('div', { class: 't' }, eventLabel(e)),
        h('div', { class: 's' }, fmtTime(e.at),
          future ? [' · ', e.reminded ? [icon('bellOn', 'xs'), 'avviso'] : 'nessun avviso'] : null,
          pending ? ' · da confermare' : null)),
      icon('chevR', 'sm faint')));
  }
  const pills = s.events.filter((e) => e.method === id && e.type === 'pill' && dayKey(e.at) === key);
  if (pills.length) rows.push(h('button', { class: 'evrow', onclick: () => openEvent({ event: pills[0], onDone: onChange }) },
    h('span', { class: 'badge sm method' }, icon('check', 'sm')),
    h('span', { class: 'txt' }, h('div', { class: 't' }, 'Pillola presa'), h('div', { class: 's' }, fmtTime(pills[0].at))),
    icon('chevR', 'sm faint')));
  // previsti dal calcolo (non ancora pianificati)
  if (!evs.some((e) => e.planned)) {
    for (const e of upcoming.filter((x) => !x.planned && dayKey(x.at) === key)) {
      rows.push(h('div', { class: 'evrow' },
        h('span', { class: 'badge sm planned', style: { color: 'var(--text-3)' } }, icon(e.type === 'break' ? 'drop' : EVENT_ICON[e.type] || 'ring', 'sm')),
        h('span', { class: 'txt' }, h('div', { class: 't' }, eventName(id, e.type, true)), h('div', { class: 's' }, `Previsto alle ${fmtTime(e.at)}`)),
        e.type !== 'break' ? h('button', { class: 'btn secondary small', onclick: () => remindEvent(e, onChange) }, icon('bell', 'xs'), 'Avvisami') : null));
    }
  }

  // diario
  const bits = [];
  const T = (cls, ic, t) => h('span', { class: 'tag ' + cls }, icon(ic), t);
  for (const x of log.moods || []) bits.push(T('mood-t', MOOD_ICON[x] || 'smile', x));
  for (const x of log.symptoms || []) bits.push(T('sym-t', SYMPTOM_ICON[x] || 'bolt', x));
  if (log.pain) bits.push(T('sym-t', 'gauge', `Dolore ${log.pain}/10`));
  if (log.sex) bits.push(T('sex-t', log.sex === 'protected' ? 'shield' : 'heart', log.sex === 'protected' ? 'Rapporto protetto' : 'Rapporto non protetto'));
  for (const x of log.meds || []) bits.push(T('med-t', 'med', x));

  const label = key === today ? 'Oggi' : cap(fmtDay(key));
  return h('div', { class: 'card daypanel' },
    h('div', { class: 'head' },
      h('h2', { class: 'dp-date', 'aria-label': label },
        h('span', { class: 'dp-n', 'aria-hidden': 'true' }, fromKey(key).getDate()),
        h('span', { class: 'dp-l', 'aria-hidden': 'true' }, h('b', {}, key === today ? 'Oggi' : cap(WD_LONG[fromKey(key).getDay()])), MONTHS[fromKey(key).getMonth()])),
      isFuture ? h('span', { class: 'tag' }, diffDays(today, key) === 1 ? 'domani' : `tra ${diffDays(today, key)} giorni`) : key < today ? h('span', { class: 'tag' }, diffDays(key, today) === 1 ? 'ieri' : `${diffDays(key, today)} giorni fa`) : null),
    tags.length ? h('div', { class: 'loglines', style: { marginBottom: '10px' } }, tags) : null,
    m.kind !== 'none' ? h('div', {}, rows.length ? rows : h('p', { class: 'empty' }, isFuture ? 'Nessun evento pianificato.' : 'Nessun evento del metodo.')) : null,
    bits.length ? h('div', { style: { marginTop: '12px' } },
      h('div', { class: 'eyebrow', style: { marginBottom: '8px' } }, 'Diario'),
      h('div', { class: 'loglines' }, bits),
      log.note ? h('p', { class: 'muted small', style: { marginTop: '8px' } }, log.note) : null) : null,
    h('div', { class: 'actions' + (m.kind === 'none' || isFuture ? ' one' : '') },
      m.kind !== 'none' ? h('button', { class: 'btn method', onclick: () => openEvent({ key, onDone: onChange }) }, icon(isFuture ? 'calendar' : 'plus'), isFuture ? 'Pianifica evento' : 'Registra') : null,
      !isFuture ? h('button', { class: 'btn secondary', onclick: () => openDay(key, { onSaved: onChange }) }, icon('drop'), 'Diario') : null),
  );
}
