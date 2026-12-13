import * as store from './store.js';
import { h, toast, sheet, sheetHead } from './ui.js';
import { deviceStatus, pillStatus, intervalStatus, upcomingEvents, eventTitle, nextBleed, predictions, statPrediction, bleedEpisodes } from './engine.js';
import { fmtDay, fmtTime, relDays, fmtDuration, todayKey, dayKey, addDays, addKey, diffDays, fromKey, WD_SHORT, toLocalInput, fmtShort, MONTHS, WEEKDAYS } from './dates.js';
import { openDay, openEvent, logNow, confirmPlanned, remindEvent, offerReminders, eventLabel, FLOW_LABEL } from './log.js';
import { METHODS, METHOD_ORDER, cfgOf, toConfirm, eventName } from './methods.js';
import { renderCalendar, selectDay } from './calendar.js';
import { renderInsights } from './insights.js';
import { renderSettings, checkLock, applyTheme } from './settings.js';
import { icon, METHOD_ICON, EVENT_ICON, MOOD_ICON, SYMPTOM_ICON } from './icons.js';
import { advice, guideFor } from './guide.js';

const view = document.getElementById('view');
let current = 'today';
let tick = null;

export function go(tab) { current = tab; render(); window.scrollTo(0, 0); view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); setTimeout(() => view.classList.remove('enter'), 900); }

export function render() {
  const st = store.get();
  clearInterval(tick); tick = null;
  if (!st.setupDone) { document.body.classList.add('no-tabs'); view.replaceChildren(onboarding()); return; }
  document.body.classList.remove('no-tabs');
  document.querySelectorAll('#tabs button[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === current));
  const builders = { today, calendar: renderCalendar, insights: renderInsights, settings: renderSettings };
  view.replaceChildren((builders[current] || today)());
}

document.getElementById('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  if (b.dataset.tab === 'log') { openDay(todayKey(), { onSaved: render }); return; }
  go(b.dataset.tab);
});

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const alertBox = (cls, ic, bold, text) => h('div', { class: 'alert ' + cls }, icon(ic), h('div', {}, h('b', {}, bold), text ? ' ' + text : ''));
const openCal = (k) => { selectDay(k); go('calendar'); };

function rangeText(a, b) {
  if (a === b) return fmtShort(a);
  const da = fromKey(a); const db = fromKey(b);
  return da.getMonth() === db.getMonth() ? `${da.getDate()}–${fmtShort(b)}` : `${fmtShort(a)} – ${fmtShort(b)}`;
}

// ---------------------------------------------------------------- striscia settimana
function weekStrip(st, preds) {
  const t = new Date();
  const monday = addDays(t, -((t.getDay() + 6) % 7));
  return h('div', { class: 'weekstrip' }, Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i); const k = dayKey(d);
    const log = st.days[k] || {}; const p = preds[k] || {};
    const cls = ['light', 'medium', 'heavy'].includes(log.flow) ? 'num bleed' : log.flow === 'spotting' ? 'num spot' : p.bleed && k >= todayKey() ? `num pred ${p.bleed}` : p.ovulation ? 'num ovu' : p.fertile ? 'num fertile' : '';
    const evs = st.events.filter((e) => e.method === st.settings.method && dayKey(e.at) === k && e.type !== 'pill');
    const pl = (p.planned || []).length;
    return h('button', { class: 'wd' + (k === todayKey() ? ' today' : ''), onclick: () => openCal(k) },
      h('span', { class: 'l' }, k === todayKey() ? 'Oggi' : WD_SHORT[i]),
      h('span', { class: 'n ' + cls }, d.getDate()),
      h('span', { class: 'pip' }, evs.length ? h('i', { class: 'mk ' + (evs[0].planned && new Date(evs[0].at) > new Date() ? 'planned' : 'method') }) : pl ? h('i', { class: 'mk planned', style: { opacity: '.5' } }) : null));
  }));
}

// ---------------------------------------------------------------- anello del ciclo
// Finestra del ciclo attuale: {start, len, idx, inDays?}
function cycleWindow(st) {
  const m = METHODS[st.settings.method];
  const today = todayKey();
  if (m.kind === 'device') {
    const s = deviceStatus(st);
    if (s.kind === 'empty') return null;
    const start = dayKey(s.cycle.insertedAt);
    const len = s.cfg.mode === 'continuous' ? s.cfg.inDays : s.cfg.inDays + s.cfg.breakDays;
    const idx = diffDays(start, today);
    return { start, len: Math.max(len, idx + 1), idx, inDays: s.cfg.inDays };
  }
  if (m.kind === 'pill') {
    const s = pillStatus(st);
    if (s.kind === 'empty') return null;
    return { start: s.start, len: s.len, idx: s.day - 1, inDays: s.cfg.activeDays };
  }
  const p = statPrediction(st);
  if (!p.lastStart && p.kind !== 'need') return null;
  const eps = bleedEpisodes(st.days).filter((e) => e.start <= today);
  if (!eps.length) return null;
  const start = eps[eps.length - 1].start;
  const len = p.cycleLength || st.settings.typicalCycle || 28;
  const idx = diffDays(start, today);
  return { start, len: Math.max(len, idx + 1), idx };
}

function cycleRing(st, preds, win) {
  const R = 108; const C = 125; const W = 16;
  const parts = [];
  if (win) {
    const gap = win.len > 40 ? 0.8 : 2.2; // gradi tra i segmenti
    const step = 360 / win.len;
    for (let i = 0; i < win.len; i++) {
      const k = addKey(win.start, i);
      const log = st.days[k] || {}; const p = preds[k] || {};
      let color = 'var(--surface-3)';
      if (win.inDays && i < win.inDays) color = 'var(--method-soft)';
      if (p.fertile) color = 'var(--fertile-soft)';
      if (p.ovulation) color = 'var(--fertile)';
      if (p.bleed === 'possible' && k >= todayKey()) color = 'var(--period-soft)';
      if (p.bleed === 'likely' && k >= todayKey()) color = 'var(--period-mid)';
      if (['light', 'medium', 'heavy'].includes(log.flow)) color = 'var(--period)';
      const a0 = (i * step + gap / 2 - 90) * Math.PI / 180; const a1 = ((i + 1) * step - gap / 2 - 90) * Math.PI / 180;
      const x0 = C + R * Math.cos(a0); const y0 = C + R * Math.sin(a0); const x1 = C + R * Math.cos(a1); const y1 = C + R * Math.sin(a1);
      parts.push(`<path style="animation-delay:${Math.round(i * (500 / win.len))}ms" d="M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${step - gap > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}" stroke="${color}" stroke-width="${W}" fill="none"/>`);
    }
    const a = ((win.idx + 0.5) * step - 90) * Math.PI / 180;
    parts.push(`<circle class="marker" cx="${(C + R * Math.cos(a)).toFixed(2)}" cy="${(C + R * Math.sin(a)).toFixed(2)}" r="13" fill="var(--surface)" stroke="var(--brand)" stroke-width="4"/>`);
  } else {
    parts.push(`<circle cx="${C}" cy="${C}" r="${R}" stroke="var(--surface-3)" stroke-width="${W}" fill="none" stroke-dasharray="2 6"/>`);
  }
  const el = h('div', { class: 'cyclering' });
  el.innerHTML = `<svg viewBox="0 0 250 250" aria-hidden="true">${parts.join('')}</svg>`;
  return el;
}

function heroCard(st, preds) {
  const m = METHODS[st.settings.method];
  const nb = nextBleed(st);
  const win = cycleWindow(st);
  const today = todayKey();
  let kicker = 'Prossimo ciclo'; let big; let sub = null; let color = 'var(--text)';
  switch (nb.kind) {
    case 'ongoing': kicker = 'Ciclo'; big = `Giorno ${nb.day}`; color = 'var(--period)'; sub = 'Registra com\'è oggi'; break;
    case 'range': {
      const n = diffDays(today, nb.earliest);
      big = n <= 0 ? 'Da oggi' : n === 1 ? 'Domani' : `Tra ${n} giorni`;
      sub = rangeText(nb.earliest, nb.latest); color = 'var(--period)';
      break;
    }
    case 'late': big = 'In ritardo'; sub = `di ${nb.daysLate} ${nb.daysLate === 1 ? 'giorno' : 'giorni'}`; color = 'var(--warn)'; break;
    case 'varies': big = 'Irregolare'; sub = `Cicli tra ${nb.min} e ${nb.max} giorni`; break;
    case 'continuous': kicker = m.label; big = win ? `Giorno ${win.idx + 1}` : '—'; sub = 'Nessuna pausa prevista'; break;
    case 'none': kicker = 'Prossimo ciclo'; big = 'Pochi dati'; sub = 'Registra il metodo qui sotto'; break;
    default: kicker = 'Previsioni'; big = win ? `Giorno ${win.idx + 1}` : 'Pochi dati'; sub = 'Segna i giorni di ciclo';
  }
  const basis = (nb.kind === 'range' || nb.kind === 'late') && nb.samples != null ? (nb.samples ? `Stima su ${nb.samples} ${nb.samples === 1 ? 'ciclo' : 'cicli'}` : 'Prima stima') : null;
  const ring = cycleRing(st, preds, win);
  ring.append(h('div', { class: 'center' },
    h('div', { class: 'hero-kicker' }, kicker),
    h('div', { class: 'hero-msg', style: { color } }, big),
    sub ? h('div', { class: 'hero-sub' }, sub) : null,
    basis ? h('div', { class: 'tiny faint', style: { marginTop: '6px' } }, basis) : null));
  const legend = [];
  if (win) {
    legend.push(h('span', {}, h('i', { style: { background: 'var(--period)' } }), 'Ciclo'));
    if (win.inDays) legend.push(h('span', {}, h('i', { style: { background: 'var(--method-soft)', boxShadow: 'inset 0 0 0 1px var(--method)' } }), m.kind === 'pill' ? 'Pillole attive' : m.item === 'anello' ? 'Anello' : 'Cerotto'));
    if (m.kind === 'none' && st.settings.showFertile) legend.push(h('span', {}, h('i', { style: { background: 'var(--fertile-soft)', boxShadow: 'inset 0 0 0 1px var(--fertile)' } }), 'Fertile'));
  }
  return h('div', { class: 'card hero' },
    ring,
    legend.length ? h('div', { class: 'ring-legend' }, legend) : null,
    todayLog(st),
    bleedingToday(st) ? null : h('div', { class: 'hero-actions' },
      h('button', { class: 'btn period', onclick: quickPeriod }, icon('dropFill'), nb.kind === 'ongoing' ? 'Ciclo anche oggi' : 'Segna il ciclo oggi')));
}

const bleedingToday = (st) => ['spotting', 'light', 'medium', 'heavy'].includes((st.days[todayKey()] || {}).flow);

// Un tocco: segna il ciclo di oggi (flusso medio, modificabile)
function quickPeriod() {
  const k = todayKey();
  store.setDay(k, { ...store.getDay(k), flow: 'medium' });
  toast('Ciclo segnato', 'dropFill');
  render();
}

// Cosa è stato registrato oggi, come chip con icona (tocca per modificare)
function todayLog(st) {
  const d = st.days[todayKey()] || {};
  const chips = [];
  const T = (cls, ic, t) => h('span', { class: 'tag ' + cls }, icon(ic), t);
  if (['light', 'medium', 'heavy', 'spotting'].includes(d.flow)) chips.push(T('period', 'dropFill', FLOW_LABEL[d.flow]));
  for (const x of d.moods || []) chips.push(T('mood-t', MOOD_ICON[x] || 'smile', x));
  for (const x of d.symptoms || []) chips.push(T('sym-t', SYMPTOM_ICON[x] || 'bolt', x));
  if (d.sex) chips.push(T('sex-t', d.sex === 'protected' ? 'shield' : 'heart', 'Rapporto'));
  const open = () => openDay(todayKey(), { onSaved: render });
  if (!chips.length) return h('button', { class: 'link small', style: { marginTop: '12px' }, onclick: open }, icon('smile', 'sm'), 'Come ti senti oggi?');
  return h('button', { class: 'today-log', onclick: open }, chips.slice(0, 5), chips.length > 5 ? T('', 'plus', String(chips.length - 5)) : null, h('span', { class: 'tag' }, icon('edit')));
}

// ---------------------------------------------------------------- prossima azione del metodo
function actionCard({ st, ic, tone = 'method', eyebrow, title, when, ev, buttons = [], extra }) {
  const bell = ev && ev.at > new Date()
    ? (ev.reminded
      ? h('span', { class: 'tag method' }, icon('bellOn'), 'Avviso')
      : h('button', { class: 'tag', style: { background: 'var(--brand-soft)', color: 'var(--brand)' }, onclick: () => remindEvent(ev, render) }, icon('bell'), 'Avvisami'))
    : null;
  return h('div', { class: 'card' },
    h('div', { class: 'row', style: { alignItems: 'flex-start' } },
      h('span', { class: 'badge ' + tone + (ev && ev.planned ? ' planned' : '') }, icon(ic)),
      h('div', { style: { flex: 1, minWidth: 0 } },
        eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null,
        h('h3', { style: { marginTop: '2px' } }, title),
        when ? h('div', { class: 'muted small', style: { marginTop: '2px' } }, when) : null),
      bell),
    extra || null,
    buttons.length ? h('div', { class: 'grid2', style: { marginTop: '14px', gridTemplateColumns: buttons.length === 1 ? '1fr' : '1fr 1fr' } }, buttons) : null);
}

function whenText(at) {
  const n = diffDays(new Date(), at);
  const d = n === 0 ? 'Oggi' : n === 1 ? 'Domani' : cap(fmtDay(at));
  return `${d} alle ${fmtTime(at)}${n > 1 ? ` · tra ${n} giorni` : ''}`;
}

function methodCards(st) {
  const id = st.settings.method;
  const m = METHODS[id];
  const out = [];
  const planBtn = (type, at, label = 'Sposta') => h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => openEvent(at ? { key: dayKey(at), type, at, onDone: render, ...(at.id ? {} : {}) } : { onDone: render }) }, icon('calendar', 'sm'), label);
  const editPlanned = (ev, label = 'Sposta') => h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => (ev.planned ? openEvent({ event: st.events.find((e) => e.id === ev.id), onDone: render }) : openEvent({ key: dayKey(ev.at), type: ev.type, at: ev.at, onDone: render })) }, icon('calendar', 'sm'), label);
  const doneBtn = (type, label) => h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => logNow(type, render) }, icon('check', 'sm'), label);

  // pianificati scaduti da confermare
  for (const e of toConfirm(st)) {
    out.push(actionCard({ st, ic: EVENT_ICON[e.type] || 'ring', tone: 'warn', eyebrow: 'Da confermare', title: `${eventName(id, e.type, false)}?`, when: `Pianificato ${['oggi', 'ieri'].includes(relDays(new Date(e.at))) ? relDays(new Date(e.at)) : fmtDay(e.at)} alle ${fmtTime(e.at)}`,
      buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => confirmPlanned(e, true, render) }, icon('check', 'sm'), 'Sì, fatto'),
        h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => openEvent({ event: e, onDone: render }) }, 'Cambia ora')] }));
  }

  if (m.kind === 'device') {
    const s = deviceStatus(st);
    const cfg = s.cfg;
    if (s.kind === 'empty') {
      if (s.next) out.push(actionCard({ st, ic: EVENT_ICON[s.next.type], title: eventTitle(st, s.next.type), when: whenText(s.next.at), ev: s.next, buttons: [editPlanned(s.next)] }));
      else out.push(actionCard({ st, ic: METHOD_ICON[id], eyebrow: m.label, title: 'Da dove partiamo?', when: 'Registra l\'ultimo inserimento o rimozione',
        buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => openEvent({ type: 'insert', onDone: render }) }, eventName(id, 'insert')),
          h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => openEvent({ type: 'remove', onDone: render }) }, eventName(id, 'remove'))] }));
      return out;
    }
    if (s.kind === 'out') {
      const timer = h('div', { style: { fontSize: '34px', fontWeight: 760, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' } }, fmtDuration(s.outFor));
      tick = setInterval(() => { timer.textContent = fmtDuration(Date.now() - s.outSince); }, 15000);
      const pct = Math.min(100, (s.outFor / s.outLimit) * 100);
      out.push(actionCard({ st, ic: 'alert', tone: s.outOver ? 'period' : 'warn', eyebrow: m.ev.out, title: 'Fuori da', when: `dalle ${fmtTime(s.outSince)} · limite ${cfg.outLimitHours} ore`,
        extra: h('div', { style: { marginTop: '12px' } }, timer, h('div', { class: 'bar', style: { gridTemplateColumns: '1fr', marginTop: '8px' } }, h('div', { class: 'track' }, h('span', { class: 'fill ' + (s.outOver ? 'period' : ''), style: { width: pct + '%', background: s.outOver ? '' : 'var(--warn)' } })))),
        buttons: [doneBtn('back', m.act.back)] }));
      return out;
    }
    const nt = s.next.type === 'change-cycle' ? 'change' : s.next.type;
    const eyebrow = s.kind === 'in' ? `${m.item === 'anello' ? 'Anello' : 'Cerotto'} · settimana ${s.week}` : `Pausa · giorno ${s.day} di ${cfg.breakDays}`;
    const late = s.urgency === 'late' || s.urgency === 'danger';
    out.push(actionCard({ st, ic: EVENT_ICON[nt], tone: late ? 'warn' : nt === 'remove' ? 'period' : 'method', eyebrow, title: eventTitle(st, nt), when: (late ? 'Era previsto ' : '') + whenText(s.next.at), ev: s.next,
      buttons: [doneBtn(nt === 'change' && cfg.mode === 'continuous' && !cfg.changeEvery ? 'insert' : nt, 'Fatto ora'), editPlanned(s.next, s.next.planned ? 'Sposta' : 'Pianifica')],
      extra: s.kind === 'in' ? h('button', { class: 'link small', style: { marginTop: '12px', color: 'var(--text-2)' }, onclick: () => logNow('out', render) }, icon('out', 'xs'), m.act.out) : null }));
    return out;
  }

  if (m.kind === 'pill') {
    const s = pillStatus(st);
    if (s.kind === 'empty') {
      out.push(actionCard({ st, ic: 'pill', eyebrow: m.label, title: 'Quando hai iniziato il blister?', buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => openEvent({ type: 'pack', onDone: render }) }, 'Registra il blister')] }));
      return out;
    }
    if (s.active) {
      const taken = s.takenToday;
      out.push(actionCard({ st, ic: taken ? 'check' : 'pill', tone: taken ? 'method' : s.late ? 'warn' : 'brand', eyebrow: `Blister · giorno ${s.day} di ${s.cfg.activeDays}`, title: taken ? 'Pillola presa' : 'Pillola di oggi', when: taken ? `Alle ${fmtTime(taken.at)}` : `Entro le ${st.settings.reminderTime}`,
        buttons: taken ? [] : [doneBtn('pill', 'Presa')] }));
    } else {
      const nx = upcomingEvents(st, 3).find((e) => e.type === 'pack') || { type: 'pack', at: s.nextPack };
      out.push(actionCard({ st, ic: 'pill', eyebrow: `Pausa · giorno ${s.day - s.cfg.activeDays} di ${s.cfg.breakDays}`, title: 'Nuovo blister', when: whenText(nx.at), ev: nx, buttons: [doneBtn('pack', 'Iniziato ora'), editPlanned(nx, nx.planned ? 'Sposta' : 'Pianifica')] }));
    }
    return out;
  }

  if (m.kind === 'interval') {
    const s = intervalStatus(st);
    if (s.kind === 'empty') {
      if (s.next) out.push(actionCard({ st, ic: METHOD_ICON[id], title: eventTitle(st, 'dose'), when: whenText(s.next.at), ev: s.next, buttons: [editPlanned(s.next)] }));
      else out.push(actionCard({ st, ic: METHOD_ICON[id], eyebrow: m.label, title: 'Quando l\'ultima volta?', buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => openEvent({ type: 'dose', onDone: render }) }, m.act.dose)] }));
      return out;
    }
    const ev = s.planned || { type: 'dose', at: s.due };
    const long = s.cfg.everyDays > 180;
    out.push(actionCard({ st, ic: METHOD_ICON[id], tone: s.urgency === 'late' ? 'warn' : 'method', eyebrow: m.label, title: eventTitle(st, 'dose'),
      when: long ? `${cap(fmtDay(s.due, { year: true, weekday: false }))} · ${relDays(s.due)}` : whenText(s.due), ev,
      buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => openEvent({ type: 'dose', onDone: render }) }, icon('check', 'sm'), 'Fatta'), editPlanned(ev, ev.planned ? 'Sposta' : 'Pianifica')] }));
  }
  return out;
}

// ---------------------------------------------------------------- in arrivo
function upcomingList(st) {
  const m = METHODS[st.settings.method];
  const evs = m.kind === 'none' ? [] : upcomingEvents(st, 4).slice(1, 4);
  const nb = nextBleed(st);
  const items = evs.map((e) => ({ at: e.at, ic: e.type === 'break' ? 'drop' : EVENT_ICON[e.type] || 'ring', tone: e.type === 'remove' || e.type === 'break' ? 'period' : 'method', title: eventTitle(st, e.type), sub: `${cap(fmtDay(e.at))}, ${fmtTime(e.at)}`, planned: e.planned, reminded: e.reminded, ev: e }));
  if (nb.kind === 'range' && diffDays(todayKey(), nb.earliest) > 0) items.push({ at: fromKey(nb.earliest), ic: 'drop', tone: 'period', title: 'Ciclo previsto', sub: rangeText(nb.earliest, nb.latest) });
  if (!items.length) return null;
  items.sort((a, b) => a.at - b.at);
  return [
    h('div', { class: 'section' }, h('h2', {}, 'In arrivo'), m.kind !== 'none' ? h('button', { class: 'link small', onclick: offerReminders }, icon('bell', 'xs'), 'Promemoria') : null),
    h('div', { class: 'list' }, items.map((it) => h('button', { class: 'item', onclick: () => openCal(dayKey(it.at)) },
      h('span', { class: 'badge sm ' + it.tone + (it.planned ? ' planned' : '') }, icon(it.ic, 'sm')),
      h('span', { class: 'txt' }, h('div', { class: 't' }, it.title), h('div', { class: 's' }, it.sub)),
      it.reminded ? h('span', { style: { color: 'var(--brand)' } }, icon('bellOn', 'sm')) : null,
      h('span', { class: 'muted small' }, relDays(it.at))))),
  ];
}

// ---------------------------------------------------------------- oggi
function todayTiles(st) {
  const d = st.days[todayKey()];
  const bits = [];
  if (d) {
    if (d.flow && d.flow !== 'none') bits.push(FLOW_LABEL[d.flow]);
    if (d.symptoms?.length) bits.push(...d.symptoms);
    if (d.moods?.length) bits.push(...d.moods);
  }
  return h('button', { class: 'card row', style: { width: '100%', textAlign: 'left', marginTop: '12px' }, onclick: () => openDay(todayKey(), { onSaved: render }) },
    h('span', { class: 'badge brand' }, icon('note')),
    h('div', { style: { flex: 1, minWidth: 0 } }, h('h3', {}, 'Come stai oggi?'), h('p', { class: 'muted small', style: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, bits.length ? bits.join(', ') : 'Sintomi, umore, note')),
    h('span', { class: 'icon-btn', style: { width: '34px', height: '34px', boxShadow: 'none', background: 'var(--brand-soft)', color: 'var(--brand)' } }, icon(d ? 'edit' : 'plus', 'sm')));
}

function tips(st) {
  const out = [];
  const m = METHODS[st.settings.method];
  const n = st.settings.supply[st.settings.method];
  if (typeof n === 'number' && n <= 1 && m.items) out.push(alertBox('info', 'box', n === 0 ? `${cap(m.items)} finiti.` : `Ultimo ${m.item}.`, 'Ricordati la ricetta.'));
  const last = st.lastBackup ? new Date(st.lastBackup) : null;
  if (Object.keys(st.days).length + st.events.length > 10 && (!last || Date.now() - last > 30 * 86400000)) {
    out.push(h('button', { class: 'alert info', onclick: () => go('settings') }, icon('download'), h('div', {}, h('b', {}, 'Fai un backup.'), ' Da Altro')));
  }
  return out.length ? h('div', { style: { marginTop: '12px' } }, out) : null;
}

function adviceCards(st) {
  const list = advice(st);
  return list.map((a) => h('button', { onclick: openGuide, class: 'alert ' + (a.level === 'danger' ? 'danger' : a.level === 'info' ? 'info' : '') }, icon(a.ic), h('div', {}, h('b', {}, a.title), a.text ? h('div', { style: { marginTop: '2px' } }, a.text) : null)));
}

// Guida al metodo
export function openGuide() {
  const st = store.get();
  const g = guideFor(st);
  const m = METHODS[st.settings.method];
  const sec = (ic, title, items, cls = '') => (items && items.length ? h('div', { class: 'info-sec ' + cls }, h('h3', {}, icon(ic, 'sm'), title), h('ul', {}, items.map((x) => h('li', {}, x)))) : null);
  sheet((s) => h('div', {},
    sheetHead(m.label, s.close),
    h('div', { class: 'row', style: { marginBottom: '4px' } }, h('span', { class: 'badge method float' }, icon(METHOD_ICON[st.settings.method])), h('p', { class: 'muted small', style: { flex: 1 } }, 'Dai foglietti illustrativi e dalle linee guida. Per dubbi vale il parere di medico o farmacista.')),
    sec('info', 'Come funziona', g.how),
    sec('alert', 'Cosa fare se…', g.miss),
    sec('stetho', 'Vai subito dal medico se', g.alarm, 'warn'),
    sec('pill', 'Possono ridurre l\'efficacia', g.less),
    sec('shield', 'Da valutare col medico', g.contra),
    h('div', { style: { height: '10px' } })));
}

function today() {
  const st = store.get();
  const preds = predictions(st, 60);
  const now = new Date();
  return h('div', {},
    h('div', { class: 'eyebrow' }, `${WEEKDAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`),
    h('h1', { class: 'title' }, st.profile.name ? `Ciao ${st.profile.name}` : 'Ciao'),
    weekStrip(st, preds),
    heroCard(st, preds),
    h('div', { class: 'stack', style: { marginTop: '12px' } }, adviceCards(st), methodCards(st)),
    tips(st),
    upcomingList(st),
  );
}

// ---------------------------------------------------------------- ONBOARDING
function onboarding() {
  const st = store.get();
  const draft = { name: st.profile.name || '', method: 'ring', state: 'in', at: new Date(), mode: 'standard', pillDays: '21/7', reminderTime: '20:00', lastPeriod: '', cycle: 28 };
  let step = 0;
  const box = h('div', { class: 'onb' });
  const steps = () => h('div', { class: 'steps' }, [0, 1, 2, 3].map((i) => h('i', { class: i <= step ? 'on' : '' })));
  const choice = (sel, val, t, sub, onPick, ic) => h('button', { class: 'choice', 'aria-pressed': String(sel === val), onclick: () => { onPick(val); draw(); } },
    ic ? h('span', { class: 'badge method' }, icon(ic)) : null,
    h('span', {}, h('div', { class: 't' }, t), sub ? h('div', { class: 's' }, sub) : null));
  const nav = (next, back) => [h('div', { class: 'spacer' }), h('button', { class: 'btn', onclick: next }, 'Continua'), back ? h('button', { class: 'btn ghost', onclick: back }, 'Indietro') : null];
  const dt = (label, key) => {
    const i = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(draft[key]), max: toLocalInput(new Date()) });
    i.addEventListener('change', () => { draft[key] = new Date(i.value); });
    return h('div', {}, h('label', { class: 'lbl' }, label), i);
  };

  function draw() {
    const m = METHODS[draft.method];
    let content;
    if (step === 0) {
      const name = h('input', { class: 'field', placeholder: 'Il tuo nome (facoltativo)', value: draft.name, autocomplete: 'given-name' });
      name.addEventListener('input', () => { draft.name = name.value.trim(); });
      content = [
        h('img', { src: 'icon-192.png', class: 'logo', alt: '' }),
        h('h1', {}, 'Ciao, questa è Ciclica.'),
        h('p', { class: 'muted' }, 'Il tuo ciclo e il tuo metodo, in un posto solo. I dati restano su questo iPhone.'),
        name,
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => { step = 1; draw(); } }, 'Iniziamo'),
        h('button', { class: 'btn ghost', onclick: importFromOnboarding }, 'Ripristina un backup'),
      ];
    } else if (step === 1) {
      content = [steps(), h('h1', {}, 'Che metodo usi?'),
        h('div', { class: 'stack', style: { gap: '8px' } }, METHOD_ORDER.map((id) => choice(draft.method, id, METHODS[id].label, METHODS[id].hint, (v) => { draft.method = v; }, METHOD_ICON[id]))),
        ...nav(() => { step = 2; draw(); }, () => { step = 0; draw(); })];
    } else if (step === 2) {
      const time = h('input', { type: 'time', class: 'field', value: draft.reminderTime });
      time.addEventListener('change', () => { draft.reminderTime = time.value; });
      const timeField = h('div', {}, h('label', { class: 'lbl' }, 'Orario dei promemoria'), time);
      if (m.kind === 'device') {
        content = [steps(), h('h1', {}, m.label),
          choice(draft.state, 'in', m.kind === 'device' && draft.method === 'ring' ? 'L\'anello è inserito' : 'Il cerotto è applicato', null, (v) => { draft.state = v; }),
          choice(draft.state, 'break', 'Sono nella settimana di pausa', null, (v) => { draft.state = v; }),
          choice(draft.state, 'later', 'Lo registro dopo', null, (v) => { draft.state = v; }),
          draft.state !== 'later' ? dt(draft.state === 'in' ? (draft.method === 'ring' ? 'Inserito il' : 'Applicato il') : 'Tolto il', 'at') : null,
          draft.method === 'ring' ? h('div', { class: 'seg-ctl' },
            h('button', { 'aria-pressed': String(draft.mode === 'standard'), onclick: () => { draft.mode = 'standard'; draw(); } }, '21 + 7 pausa'),
            h('button', { 'aria-pressed': String(draft.mode === 'continuous'), onclick: () => { draft.mode = 'continuous'; draw(); } }, 'Continuo')) : null,
          timeField];
      } else if (m.kind === 'pill') {
        content = [steps(), h('h1', {}, 'Pillola'),
          h('label', { class: 'lbl' }, 'Schema del blister'),
          h('div', { class: 'seg-ctl' }, ['21/7', '24/4', '28/0'].map((v) => h('button', { 'aria-pressed': String(draft.pillDays === v), onclick: () => { draft.pillDays = v; draw(); } }, v === '28/0' ? 'Senza pausa' : v))),
          dt('Primo giorno del blister attuale', 'at'),
          timeField];
      } else if (m.kind === 'interval') {
        content = [steps(), h('h1', {}, m.label), dt(m.ev.dose, 'at'), timeField];
      } else {
        const lp = h('input', { type: 'date', class: 'field', value: draft.lastPeriod, max: todayKey() });
        lp.addEventListener('change', () => { draft.lastPeriod = lp.value; });
        const cyc = h('input', { type: 'number', class: 'field', value: draft.cycle, min: 18, max: 60, inputmode: 'numeric' });
        cyc.addEventListener('change', () => { draft.cycle = Math.min(60, Math.max(18, Number(cyc.value) || 28)); });
        content = [steps(), h('h1', {}, 'Il tuo ciclo'),
          h('div', {}, h('label', { class: 'lbl' }, 'Inizio dell\'ultimo ciclo'), lp),
          h('div', {}, h('label', { class: 'lbl' }, 'Durata tipica (giorni)'), cyc)];
      }
      if (m.kind !== 'none' && METHODS[draft.method].kind !== 'none') {
        // per tutti i metodi: ultimo ciclo facoltativo, migliora la previsione
        const lp = h('input', { type: 'date', class: 'field', value: draft.lastPeriod, max: todayKey() });
        lp.addEventListener('change', () => { draft.lastPeriod = lp.value; });
        content.push(h('div', {}, h('label', { class: 'lbl' }, 'Inizio dell\'ultimo ciclo (facoltativo)'), lp));
      }
      content.push(...nav(() => { step = 3; draw(); }, () => { step = 1; draw(); }));
    } else {
      content = [steps(), h('h1', {}, 'Pronta'),
        h('div', { class: 'list' },
          h('div', { class: 'item' }, h('span', { class: 'badge brand' }, icon('lock')), h('span', { class: 'txt' }, h('div', { class: 't' }, 'Dati solo sul telefono'), h('div', { class: 's' }, 'Niente account. Fai un backup ogni tanto.'))),
          h('div', { class: 'item' }, h('span', { class: 'badge method' }, icon('calendar')), h('span', { class: 'txt' }, h('div', { class: 't' }, 'Pianifica dal calendario'), h('div', { class: 's' }, 'Ogni evento futuro può avere il suo avviso.'))),
          h('div', { class: 'item' }, h('span', { class: 'badge warn' }, icon('info')), h('span', { class: 'txt' }, h('div', { class: 't' }, 'Non è un dispositivo medico'), h('div', { class: 's' }, 'Per i dubbi senti medico o farmacista.')))),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: finish }, 'Inizia'),
        h('button', { class: 'btn ghost', onclick: () => { step = 2; draw(); } }, 'Indietro')];
    }
    box.replaceChildren(...[content].flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
  }

  function finish() {
    const m = METHODS[draft.method];
    store.update((s) => {
      s.profile.name = draft.name;
      s.settings.method = draft.method;
      s.settings.reminderTime = draft.reminderTime;
      s.settings.typicalCycle = draft.cycle;
      if (draft.method === 'ring') s.settings.methods.ring = { ...(s.settings.methods.ring || {}), mode: draft.mode };
      if (m.kind === 'pill') { const [a, b] = draft.pillDays.split('/').map(Number); s.settings.methods.pill = { ...(s.settings.methods.pill || {}), activeDays: a, breakDays: b }; }
      s.methodHistory.push({ method: draft.method, from: todayKey() });
      const at = new Date(draft.at);
      const push = (type) => s.events.push({ id: store.uid(), method: draft.method, type, at: at.toISOString() });
      if (!isNaN(at)) {
        if (m.kind === 'device' && draft.state !== 'later') push(draft.state === 'in' ? 'insert' : 'remove');
        if (m.kind === 'pill') push('pack');
        if (m.kind === 'interval') push('dose');
      }
      if (draft.lastPeriod) s.days[draft.lastPeriod] = { ...(s.days[draft.lastPeriod] || {}), flow: 'medium' };
      s.setupDone = true;
    });
    store.requestPersistence();
    current = 'today';
    render();
    if (m.kind !== 'none') setTimeout(offerReminders, 500);
  }

  function importFromOnboarding() {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      try { store.importJSON(await input.files[0].text()); toast('Backup ripristinato'); render(); }
      catch (e) { toast(e.message || 'File non valido'); }
    });
    input.click();
  }

  draw();
  return box;
}

// ---------------------------------------------------------------- AVVIO
for (const [tab, ic] of [['today', 'home'], ['calendar', 'calendar'], ['log', 'plus'], ['insights', 'chart'], ['settings', 'gear']]) {
  const b = document.querySelector(`#tabs [data-tab="${tab}"]`);
  if (b) b.querySelector('svg').replaceWith(icon(ic));
}
store.load();
applyTheme();
render();
view.classList.add('enter'); setTimeout(() => view.classList.remove('enter'), 900);
checkLock();

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (Date.now() - hiddenAt > 60000) checkLock();
  if (canRefresh()) render();
});
// aggiorna "Oggi" ogni minuto, ma mai durante l'onboarding o con un foglio aperto
function canRefresh() { return store.get().setupDone && !document.getElementById('sheet-root').children.length && !document.body.classList.contains('no-tabs'); }
setInterval(() => { if (current === 'today' && !document.hidden && canRefresh()) render(); }, 60000);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
