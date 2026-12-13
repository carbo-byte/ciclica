import * as store from './store.js';
import { h } from './ui.js';
import { predictions, ringCycles, ringPhaseOn } from './engine.js';
import { dayKey, todayKey, MONTHS, WD_SHORT, diffDays, addDays } from './dates.js';
import { openDay } from './log.js';

let month = null; // Date al primo del mese visualizzato

export function renderCalendar() {
  const st = store.get();
  if (!month) { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); }
  const wrap = h('div');
  const draw = () => wrap.replaceChildren(build(st));
  function build() {
    const s = store.get();
    const first = new Date(month);
    const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const horizon = Math.max(60, diffDays(new Date(), new Date(month.getFullYear(), month.getMonth() + 2, 1)));
    const preds = predictions(s, horizon);
    const cycles = ringCycles(s.ringEvents);
    const today = todayKey();
    const isRing = s.settings.method === 'ring';

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      if (i === 35 && d.getMonth() !== month.getMonth()) break;
      const k = dayKey(d);
      const log = s.days[k] || {};
      const p = preds[k] || {};
      const evs = s.ringEvents.filter((e) => dayKey(e.at) === k);
      const numCls = ['num'];
      if (['light', 'medium', 'heavy'].includes(log.flow)) numCls.push('bleed', log.flow);
      else if (log.flow === 'spotting') numCls.push('spot');
      else if (p.predBleed && k >= today) numCls.push('pred');
      else if (p.ovulation) numCls.push('ovu');
      else if (p.fertile) numCls.push('fertile');

      let mark = null;
      if (evs.some((e) => e.type === 'insert')) mark = h('span', { class: 'ring-mark ins' }, '💍');
      else if (evs.some((e) => e.type === 'remove')) mark = h('span', { class: 'ring-mark rem' }, '⭕️');
      else if (evs.some((e) => e.type === 'out')) mark = h('span', { class: 'ring-mark' }, '⚠️');
      else if (p.plannedInsert || p.plannedChange) mark = h('span', { class: 'ring-mark ins', style: { opacity: .55 } }, '💍');
      else if (p.plannedRemove) mark = h('span', { class: 'ring-mark rem', style: { opacity: .55 } }, '⭕️');

      const dots = [];
      if (log.symptoms && log.symptoms.length) dots.push(h('i', { class: 'dot sym' }));
      if (log.sex) dots.push(h('i', { class: 'dot sex' }));
      if (log.note) dots.push(h('i', { class: 'dot note' }));

      let phase = isRing ? ringPhaseOn(cycles, k, s.settings.ring) : null;
      let future = false;
      if (phase && k > today) {
        // anello attuale: evidenzia solo fino alla rimozione prevista
        const planned = addDays(phase.cycle.insertedAt, s.settings.ring.inDays);
        if (phase.phase === 'in' && !phase.cycle.removedAt && k < dayKey(planned)) future = true;
        else phase = null;
      }
      const cls = ['cal-day'];
      if (d.getMonth() !== month.getMonth()) cls.push('other');
      if (k === today) cls.push('today');
      if (phase && phase.phase === 'in') cls.push('ringin');
      if (future) cls.push('future');

      cells.push(h('button', { class: cls.join(' '), onclick: () => openDay(k, { onSaved: draw }), 'aria-label': k },
        h('span', { class: numCls.join(' ') }, d.getDate()),
        mark || h('span', { class: 'ring-mark' }),
        h('span', { class: 'cal-dots' }, dots)));
    }

    const nav = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); draw(); };
    const chev = (dir) => `<svg viewBox="0 0 24 24"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
    const navBtn = (dir, label) => { const b = h('button', { class: 'icon-btn', 'aria-label': label, onclick: () => nav(dir) }); b.innerHTML = chev(dir); return b; };

    // swipe orizzontale per cambiare mese
    const grid = h('div', { class: 'cal-grid' }, WD_SHORT.map((w) => h('div', { class: 'cal-wd' }, w)), cells);
    let sx = null;
    grid.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    grid.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) nav(dx < 0 ? 1 : -1); sx = null; });

    const isCurrent = month.getMonth() === new Date().getMonth() && month.getFullYear() === new Date().getFullYear();
    return h('div', {},
      h('div', { class: 'cal-head' },
        h('h2', {}, `${MONTHS[month.getMonth()]} ${month.getFullYear()}`),
        h('div', { class: 'cal-nav' },
          !isCurrent ? h('button', { class: 'btn ghost small', onclick: () => { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); draw(); } }, 'Oggi') : null,
          navBtn(-1, 'Mese precedente'), navBtn(1, 'Mese successivo'))),
      h('div', { class: 'card', style: { padding: '12px 8px' } }, grid),
      h('div', { class: 'legend' },
        h('span', {}, h('i', { class: 'sw', style: { background: 'var(--bleed)' } }), 'Sanguinamento'),
        h('span', {}, h('i', { class: 'sw', style: { boxShadow: 'inset 0 0 0 2px var(--spot)' } }), 'Spotting'),
        h('span', {}, h('i', { class: 'sw', style: { boxShadow: 'inset 0 0 0 2px var(--bleed)', background: 'var(--bleed-soft)' } }), 'Previsto'),
        isRing ? h('span', {}, h('i', { class: 'sw', style: { background: 'var(--ring-soft)', borderRadius: '4px' } }), 'Anello inserito') : null,
        isRing ? h('span', {}, '💍 inserimento') : null,
        isRing ? h('span', {}, '⭕️ rimozione') : null,
        s.settings.method === 'none' && s.settings.showFertile ? h('span', {}, h('i', { class: 'sw', style: { background: 'var(--fertile-soft)' } }), 'Fertile (stima)') : null,
        h('span', {}, h('i', { class: 'dot sym' }), 'sintomi'),
        h('span', {}, h('i', { class: 'dot sex' }), 'rapporti'),
        h('span', {}, h('i', { class: 'dot note' }), 'note')),
      h('p', { class: 'muted tiny', style: { marginTop: '14px' } }, 'Tocca un giorno per registrare o correggere, anche nel passato: puoi ricostruire lo storico degli anelli e dei cicli precedenti.'),
    );
  }
  draw();
  return wrap;
}
