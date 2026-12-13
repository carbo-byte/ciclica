import * as store from './store.js';
import { h } from './ui.js';
import { predictions, deviceCycles, devicePhaseOn } from './engine.js';
import { dayKey, todayKey, MONTHS, WD_SHORT, diffDays, addDays } from './dates.js';
import { openDay, MARK } from './log.js';
import { METHODS } from './methods.js';

let month = null;

export function renderCalendar() {
  if (!month) { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); }
  const wrap = h('div');
  const draw = () => wrap.replaceChildren(build());

  function build() {
    const s = store.get();
    const m = METHODS[s.settings.method];
    const isDevice = m.kind === 'device';
    const start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7));
    const horizon = Math.max(60, diffDays(new Date(), new Date(month.getFullYear(), month.getMonth() + 2, 1)));
    const preds = predictions(s, horizon);
    const cycles = isDevice ? deviceCycles(s) : [];
    const today = todayKey();
    const evByDay = {};
    for (const e of s.events) if (e.method === s.settings.method && e.type !== 'pill' && e.type !== 'back') (evByDay[dayKey(e.at)] = evByDay[dayKey(e.at)] || []).push(e);
    const pills = new Set(s.events.filter((e) => e.type === 'pill').map((e) => dayKey(e.at)));

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      if (i === 35 && d.getMonth() !== month.getMonth()) break;
      const k = dayKey(d);
      const log = s.days[k] || {};
      const p = preds[k] || {};
      const numCls = ['num'];
      if (['light', 'medium', 'heavy'].includes(log.flow)) numCls.push('bleed', log.flow);
      else if (log.flow === 'spotting') numCls.push('spot');
      else if (p.bleed && k >= today) numCls.push('pred', p.bleed);
      else if (p.ovulation) numCls.push('ovu');
      else if (p.fertile) numCls.push('fertile');

      const ev = (evByDay[k] || [])[0];
      const planned = (p.planned || [])[0];
      const mk = ev ? MARK[ev.type] : planned ? `${MARK[planned.type]} planned` : (m.kind === 'pill' && pills.has(k) ? 'pill' : '');

      const dots = [];
      if (log.symptoms && log.symptoms.length) dots.push(h('i', { class: 'dot sym' }));
      if (log.sex) dots.push(h('i', { class: 'dot sex' }));
      if (log.note) dots.push(h('i', { class: 'dot note' }));

      let phase = isDevice ? devicePhaseOn(cycles, k) : null;
      let future = false;
      if (phase && k > today) {
        const planRemove = addDays(phase.cycle.insertedAt, (s.settings.methods[s.settings.method]?.inDays) || m.defaults.inDays);
        if (phase.phase === 'in' && !phase.cycle.removedAt && k < dayKey(planRemove)) future = true;
        else phase = null;
      }
      const cls = ['cal-day'];
      if (d.getMonth() !== month.getMonth()) cls.push('other');
      if (k === today) cls.push('today');
      if (phase && phase.phase === 'in') cls.push('ringin');
      if (future) cls.push('future');

      cells.push(h('button', { class: cls.join(' '), onclick: () => openDay(k, { onSaved: draw }), 'aria-label': k },
        h('span', { class: numCls.join(' ') }, d.getDate()),
        h('i', { class: 'mk ' + mk }),
        h('span', { class: 'cal-dots' }, dots)));
    }

    const nav = (n) => { month = new Date(month.getFullYear(), month.getMonth() + n, 1); draw(); };
    const navBtn = (dir, label) => { const b = h('button', { class: 'icon-btn', 'aria-label': label, onclick: () => nav(dir) }); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`; return b; };
    const grid = h('div', { class: 'cal-grid' }, WD_SHORT.map((w) => h('div', { class: 'cal-wd' }, w)), cells);
    let sx = null;
    grid.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    grid.addEventListener('touchend', (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) nav(dx < 0 ? 1 : -1); sx = null; });
    const isCurrent = month.getMonth() === new Date().getMonth() && month.getFullYear() === new Date().getFullYear();

    const L = (sw, text) => h('span', {}, sw, text);
    return h('div', {},
      h('div', { class: 'cal-head' },
        h('h2', {}, `${MONTHS[month.getMonth()]} ${month.getFullYear()}`),
        h('div', { class: 'cal-nav' },
          !isCurrent ? h('button', { class: 'btn ghost small', onclick: () => { const n = new Date(); month = new Date(n.getFullYear(), n.getMonth(), 1); draw(); } }, 'Oggi') : null,
          navBtn(-1, 'Mese precedente'), navBtn(1, 'Mese successivo'))),
      h('div', { class: 'card', style: { padding: '12px 8px' } }, grid),
      h('div', { class: 'legend' },
        L(h('i', { class: 'sw', style: { background: 'var(--bleed)' } }), 'Ciclo'),
        L(h('i', { class: 'sw pred-sw' }), 'Previsto'),
        L(h('i', { class: 'sw', style: { boxShadow: 'inset 0 0 0 2px var(--spot)' } }), 'Spotting'),
        m.kind !== 'none' ? L(h('i', { class: 'mk ins' }), m.kind === 'pill' ? 'Blister' : 'Inizio') : null,
        m.kind === 'device' ? L(h('i', { class: 'mk rem' }), 'Rimozione') : null,
        m.kind === 'none' && s.settings.showFertile ? L(h('i', { class: 'sw', style: { background: 'var(--fertile-soft)' } }), 'Fertile') : null),
      h('p', { class: 'muted tiny', style: { marginTop: '12px' } }, 'Tocca un giorno per registrare, anche nel passato.'),
    );
  }
  draw();
  return wrap;
}
