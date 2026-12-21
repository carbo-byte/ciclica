import * as store from './store.js';
import { h, toast, undoToast, haptic, sheet, sheetHead } from './ui.js';
import * as luna from './mascot.js';
import { deviceStatus, pillStatus, intervalStatus, upcomingEvents, eventTitle, nextBleed, predictions, statPrediction, bleedEpisodes, cycleLengths } from './engine.js';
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
    return h('button', { class: 'wd' + (k === todayKey() ? ' today' : ''), onclick: () => openCal(k), 'aria-label': cap(fmtDay(k)) + (k === todayKey() ? ', oggi' : ''), 'aria-current': k === todayKey() ? 'date' : null },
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

// Anello grande (modello di riferimento): traccia tenue, giorni di ciclo e metodo sulla traccia,
// arco di avanzamento fino a oggi con pallino. Al centro la fase attuale.
function cycleRing(st, preds, win, center) {
  const C = 150; const R = 118; const W = 24;
  const parts = [];
  const arc = (a0, a1) => {
    const r0 = (a0 - 90) * Math.PI / 180; const r1 = (a1 - 90) * Math.PI / 180;
    return `M${(C + R * Math.cos(r0)).toFixed(2)} ${(C + R * Math.sin(r0)).toFixed(2)} A${R} ${R} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${(C + R * Math.cos(r1)).toFixed(2)} ${(C + R * Math.sin(r1)).toFixed(2)}`;
  };
  parts.push(`<defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--ring-a)"/><stop offset="1" stop-color="var(--ring-b)"/></linearGradient></defs>`);
  parts.push(`<circle cx="${C}" cy="${C}" r="${R}" stroke="var(--ring-track)" stroke-width="${W}" fill="none"/>`);
  if (win) {
    const step = 360 / win.len;
    const today = todayKey();
    for (let i = 0; i < win.len; i++) {
      const k = addKey(win.start, i);
      const log = st.days[k] || {}; const p = preds[k] || {};
      let color = null;
      if (win.inDays && i < win.inDays) color = 'var(--ring-method)';
      if (p.fertile) color = 'var(--ring-fertile)';
      if (p.bleed && k >= today) color = p.bleed === 'likely' ? 'var(--ring-pred)' : 'var(--ring-pred-2)';
      if (['light', 'medium', 'heavy'].includes(log.flow)) color = 'var(--ring-period)';
      if (color) parts.push(`<path d="${arc(i * step, (i + 1) * step - 0.01)}" stroke="${color}" stroke-width="${W}" fill="none"/>`);
    }
    const end = Math.min(359.5, (win.idx + 1) * step);
    parts.push(`<path class="prog" pathLength="100" d="${arc(0, end)}" stroke="url(#rg)" stroke-width="${W}" stroke-linecap="round" fill="none"/>`);
    const a = (end - 90) * Math.PI / 180;
    parts.push(`<circle class="knob" cx="${(C + R * Math.cos(a)).toFixed(2)}" cy="${(C + R * Math.sin(a)).toFixed(2)}" r="15" fill="#fff" stroke="var(--ring-b)" stroke-width="5"/>`);
  } else {
    parts.push(`<circle cx="${C}" cy="${C}" r="${R}" stroke="var(--ring-b)" stroke-opacity=".35" stroke-width="3" fill="none" stroke-dasharray="3 9"/>`);
  }
  const el = h('div', { class: 'bigring' });
  el.innerHTML = `<svg viewBox="0 0 300 300" aria-hidden="true">${parts.join('')}</svg>`;
  el.append(center);
  return el;
}

const periodNear = (nb) => nb.kind === 'ongoing' || nb.kind === 'late' || (nb.kind === 'range' && diffDays(todayKey(), nb.earliest) <= 2);
const bleedingToday = (st) => ['spotting', 'light', 'medium', 'heavy'].includes((st.days[todayKey()] || {}).flow);

// Fase attuale da mostrare al centro dell'anello
function phaseOf(st, nb, win, preds) {
  const m = METHODS[st.settings.method];
  const p = preds[todayKey()] || {};
  if (bleedingToday(st) || nb.kind === 'ongoing') return { kicker: 'Fase attuale', name: 'Mestruazioni' };
  if (m.kind === 'device') {
    const s = deviceStatus(st);
    if (s.kind === 'in') return { kicker: m.item === 'anello' ? 'Anello inserito' : 'Cerotto applicato', name: `Settimana ${s.week}` };
    if (s.kind === 'out') return { kicker: 'Attenzione', name: m.item === 'anello' ? 'Anello fuori' : 'Cerotto staccato' };
    if (s.kind === 'break') return { kicker: `Giorno ${s.day} di ${s.cfg.breakDays}`, name: 'Pausa' };
  }
  if (m.kind === 'pill') {
    const s = pillStatus(st);
    if (s.kind !== 'empty') return s.active ? { kicker: 'Pillole attive', name: `Giorno ${s.day}` } : { kicker: 'Settimana senza pillole', name: 'Pausa' };
  }
  if (m.kind === 'interval' && !m.natural) return { kicker: 'Metodo attivo', name: m.label };
  if (p.ovulation) return { kicker: 'Fase attuale', name: 'Ovulazione' };
  if (p.fertile && st.settings.showFertile) return { kicker: 'Fase attuale', name: 'Fertile' };
  if (win) return { kicker: 'Fase attuale', name: win.idx < win.len - 14 ? 'Follicolare' : 'Luteale' };
  return { kicker: 'Fase attuale', name: 'Da scoprire' };
}

// Prossimo ciclo in parole brevi: {value, said}
function nextText(nb) {
  const n = nb.kind === 'range' ? diffDays(todayKey(), nb.earliest) : null;
  switch (nb.kind) {
    case 'ongoing': return { label: 'Ciclo in corso', value: `Giorno ${nb.day}` };
    case 'range': return { label: 'Prossimo ciclo', value: n <= 0 ? 'Da oggi' : n === 1 ? 'Domani' : `Tra ${n} giorni` };
    case 'late': return { label: 'Ciclo in ritardo', value: `${nb.daysLate} ${nb.daysLate === 1 ? 'giorno' : 'giorni'}` };
    case 'varies': return { label: 'Prossimo ciclo', value: 'Irregolare' };
    case 'continuous': return { label: 'Prossimo ciclo', value: 'Nessuna pausa' };
    default: return { label: 'Prossimo ciclo', value: 'Da stimare' };
  }
}

function ringBlock(st, preds, nb, win) {
  const ph = phaseOf(st, nb, win, preds);
  const nx = nextText(nb);
  const center = h('div', { class: 'ring-center' },
    h('span', { class: 'rc-k' }, ph.kicker),
    h('strong', { class: 'rc-phase' }, ph.name),
    h('span', { class: 'rc-sep', 'aria-hidden': 'true' }),
    h('span', { class: 'rc-k' }, nx.label),
    h('span', { class: 'rc-v' }, nx.value));
  return h('section', { class: 'ring-wrap', 'aria-label': `${ph.kicker}: ${ph.name}. ${nx.label}: ${nx.value}` }, cycleRing(st, preds, win, center));
}

// Tre cerchi-statistica sfalsati: giorno del ciclo, prossimo ciclo, metodo
function statCircles(st, nb, win) {
  const m = METHODS[st.settings.method];
  const today = todayKey();
  const c1 = { ic: 'calendar', label: 'Giorno', value: win ? String(win.idx + 1) : '–', cap: 'del ciclo', go: () => openCal(today) };
  let c2;
  if (nb.kind === 'range') { const n = diffDays(today, nb.earliest); c2 = { value: n <= 0 ? 'Oggi' : n === 1 ? '1' : String(n), cap: n <= 0 ? 'ciclo previsto' : n === 1 ? 'giorno al ciclo' : 'giorni al ciclo' }; }
  else if (nb.kind === 'ongoing') { const pm = cycleLengths(st).periodMedian; c2 = pm ? { value: String(pm), cap: 'giorni di solito' } : { value: `${nb.day}°`, cap: 'giorno di ciclo' }; }
  else if (nb.kind === 'late') c2 = { value: `+${nb.daysLate}`, cap: 'giorni di ritardo' };
  else c2 = { value: '–', cap: nb.kind === 'varies' ? 'ciclo irregolare' : 'ciclo da stimare' };
  c2 = { ic: 'drop', label: 'Ciclo', ...c2, go: () => openCal(nb.earliest || today) };
  let c3 = { ic: METHOD_ICON[st.settings.method], label: 'Media', value: String(statPrediction(st).cycleLength || st.settings.typicalCycle || 28), cap: 'giorni di ciclo', go: () => go('insights') };
  const inDays = (at) => { const n = diffDays(new Date(), at); return n <= 0 ? { value: fmtTime(at), unit: 'oggi' } : { value: String(n), unit: n === 1 ? 'giorno' : 'giorni' }; };
  if (m.kind === 'device') {
    const s = deviceStatus(st);
    if (s.kind === 'out') c3 = { ic: 'alert', label: 'Fuori da', value: fmtDuration(s.outFor), cap: 'controlla il limite' };
    else if (s.kind !== 'empty') { const r = inDays(s.next.at); const what = s.next.type === 'remove' ? 'a toglierlo' : s.next.type === 'insert' ? 'a metterlo' : 'al cambio'; c3 = { ic: METHOD_ICON[st.settings.method], label: cap(m.item), value: r.value, cap: r.unit === 'oggi' ? (s.next.type === 'remove' ? 'da togliere oggi' : 'da mettere oggi') : `${r.unit} ${what}` }; }
    c3.go = () => openCal(s.next ? dayKey(s.next.at) : today);
  } else if (m.kind === 'pill') {
    const s = pillStatus(st);
    if (s.kind !== 'empty') c3 = s.active ? { ic: 'pill', label: 'Pillola', value: `${s.day}/${s.cfg.activeDays}`, cap: s.takenToday ? 'presa oggi' : 'da prendere' } : { ic: 'pill', label: 'Blister', value: String(Math.max(0, diffDays(new Date(), s.nextPack))), cap: 'giorni al nuovo' };
    c3.go = () => openCal(today);
  } else if (m.kind === 'interval') {
    const s = intervalStatus(st);
    if (s.kind === 'active') { const d = s.daysLeft; c3 = { ic: METHOD_ICON[st.settings.method], label: m.label, value: d > 120 ? String(Math.round(d / 30)) : String(Math.max(0, d)), cap: d > 120 ? 'mesi al rinnovo' : d < 0 ? 'in ritardo' : 'giorni al rinnovo', go: () => openCal(dayKey(s.due)) }; }
  }
  const circ = (c, i) => h('button', { class: 'stat-c c' + i, onclick: c.go, 'aria-label': `${c.label}: ${c.value} ${c.cap}` },
    h('span', { class: 'sc-ic', 'aria-hidden': 'true' }, icon(c.ic, 'sm')),
    h('span', { class: 'sc-v', 'aria-hidden': 'true' }, c.value),
    h('span', { class: 'sc-c', 'aria-hidden': 'true' }, c.cap));
  return h('div', { class: 'stat-circles' }, circ(c1, 1), circ(c2, 2), circ(c3, 3));
}

// Un tocco: segna il ciclo di oggi (flusso medio, modificabile), con Annulla
function quickPeriod() {
  const k = todayKey();
  const snap = store.snapshot();
  store.setDay(k, { ...store.getDay(k), flow: 'medium' });
  haptic();
  render();
  undoToast('Ciclo segnato oggi', snap, render, { luna: 'felice', ic: 'dropFill' });
}

// Ieri c'era il ciclo e oggi non c'è niente: chiedi se continua
const BLEEDS = ['light', 'medium', 'heavy'];
function askContinue(st) {
  const k = todayKey(); const d = st.days[k] || {};
  const y = (st.days[addKey(k, -1)] || {}).flow;
  return BLEEDS.includes(y) && !d.flow && !d.ended ? y : null;
}
function answerContinue(yes, yFlow) {
  const k = todayKey();
  const snap = store.snapshot();
  const cur = store.getDay(k);
  store.setDay(k, yes ? { ...cur, flow: yFlow === 'heavy' ? 'medium' : yFlow, ended: null } : { ...cur, ended: true });
  haptic();
  render();
  undoToast(yes ? 'Ciclo segnato oggi' : 'Ciclo finito ieri', snap, render, { luna: 'felice', ic: yes ? 'dropFill' : 'check' });
}

// Card "Come stai oggi?": cosa è registrato + azioni rapide (ciclo, diario)
function todayCard(st) {
  const d = st.days[todayKey()] || {};
  const chips = [];
  const T = (cls, ic, t) => h('span', { class: 'tag ' + cls }, icon(ic), t);
  if (['light', 'medium', 'heavy', 'spotting'].includes(d.flow)) chips.push(T('period', 'dropFill', FLOW_LABEL[d.flow]));
  for (const x of d.moods || []) chips.push(T('mood-t', MOOD_ICON[x] || 'smile', x));
  for (const x of d.symptoms || []) chips.push(T('sym-t', SYMPTOM_ICON[x] || 'bolt', x));
  if (d.pain) chips.push(T('sym-t', 'gauge', `Dolore ${d.pain}/10`));
  if (d.sex) chips.push(T('sex-t', d.sex === 'protected' ? 'shield' : 'heart', 'Rapporto'));
  const open = () => openDay(todayKey(), { onSaved: render });
  const yAsk = askContinue(st);
  return h('section', { class: 'card today-card' },
    h('div', { class: 'tc-head' }, h('h2', {}, chips.length ? 'Oggi hai segnato' : 'Come stai oggi?'), chips.length ? h('button', { class: 'link small', onclick: open }, 'Modifica') : null),
    chips.length ? h('div', { class: 'loglines' }, chips) : h('p', { class: 'muted small' }, 'Umore, sintomi, dolore: bastano pochi tocchi.'),
    yAsk ? h('div', { class: 'tc-ask' },
      h('p', {}, h('strong', {}, 'Il ciclo continua oggi?'), h('span', { class: 'muted small' }, ` Ieri: ${FLOW_LABEL[yAsk].toLowerCase()}.`)),
      h('div', { class: 'tc-actions' },
        h('button', { class: 'btn period', onclick: () => answerContinue(true, yAsk) }, icon('dropFill'), 'Continua'),
        h('button', { class: 'btn secondary', onclick: () => answerContinue(false) }, icon('check'), 'È finito'))) : null,
    h('div', { class: 'tc-actions' + (bleedingToday(st) || yAsk ? ' one' : '') },
      bleedingToday(st) || yAsk ? null : h('button', { class: 'btn period', onclick: quickPeriod }, icon('dropFill'), 'Ciclo oggi'),
      h('button', { class: 'btn secondary', onclick: open }, icon(chips.length ? 'edit' : 'plus'), 'Diario')));
}

// ---------------------------------------------------------------- prossima azione del metodo
// Stile "biglietto": orario grande, data, chip di stato, perforazione, azioni.
function actionCard({ st, ic, tone = 'method', eyebrow, title, when, at, late = false, urgent = false, ev, buttons = [], extra }) {
  const bell = ev && ev.at > new Date()
    ? (ev.reminded
      ? h('span', { class: 'tag method' }, icon('bellOn'), 'Avviso')
      : h('button', { class: 'tag brand tap', onclick: () => remindEvent(ev, render) }, icon('bell'), 'Avvisami'))
    : late ? h('span', { class: 'tag warn' }, icon('alert'), 'In ritardo') : null;
  let timeBlock = null;
  if (at) {
    const n = diffDays(new Date(), at);
    const d = new Date(at);
    const day = n === 0 ? 'Oggi' : n === 1 ? 'Domani' : n === -1 ? 'Ieri' : cap(WEEKDAYS[d.getDay()]);
    const rel = n < -1 ? `${-n} giorni fa` : n > 1 ? `tra ${n} giorni` : null;
    timeBlock = h('div', { class: 'tk-time' },
      h('span', { class: 'tk-hour' }, fmtTime(at)),
      h('span', { class: 'tk-date' }, h('b', {}, day), h('span', {}, `${d.getDate()} ${MONTHS[d.getMonth()]}`), rel ? h('span', {}, rel) : null));
  }
  const soon = at && new Date(at) - Date.now() < 18 * 3600000;
  return h('div', { class: 'ticket tk-' + tone, 'data-urgent': urgent || late || tone === 'warn' || soon ? '1' : '0' },
    h('div', { class: 'tk-head' },
      h('span', { class: 'badge sm ' + tone + (ev && ev.planned ? ' planned' : '') }, icon(ic, 'sm')),
      eyebrow ? h('span', { class: 'tk-eyebrow' }, eyebrow) : null,
      h('span', { class: 'spacer' }),
      bell),
    h('h3', { class: 'tk-title' }, title),
    timeBlock,
    !timeBlock && when ? h('div', { class: 'muted small', style: { marginTop: '4px' } }, when) : null,
    extra || null,
    buttons.length ? h('div', { class: 'tk-actions' + (buttons.length === 1 ? ' one' : '') }, buttons) : null);
}

function methodCards(st) {
  const id = st.settings.method;
  const m = METHODS[id];
  const out = [];
  const editPlanned = (ev, label = 'Sposta') => h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => (ev.planned ? openEvent({ event: st.events.find((e) => e.id === ev.id), onDone: render }) : openEvent({ key: dayKey(ev.at), type: ev.type, at: ev.at, onDone: render })) }, icon('calendar', 'sm'), label);
  const otherTime = (type) => h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => openEvent({ type, at: new Date(), onDone: render }) }, icon('clock', 'sm'), 'Altro orario');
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
      if (s.next) out.push(actionCard({ st, ic: EVENT_ICON[s.next.type], title: eventTitle(st, s.next.type), at: s.next.at, ev: s.next, buttons: [editPlanned(s.next)] }));
      else out.push(actionCard({ st, ic: METHOD_ICON[id], eyebrow: m.label, title: 'Da dove partiamo?', when: 'Registra l\'ultimo inserimento o rimozione',
        buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => openEvent({ type: 'insert', onDone: render }) }, eventName(id, 'insert')),
          h('button', { class: 'btn ghost small', style: { width: '100%' }, onclick: () => openEvent({ type: 'remove', onDone: render }) }, eventName(id, 'remove'))] }));
      return out;
    }
    if (s.kind === 'out') {
      const timer = h('div', { style: { fontSize: '34px', fontWeight: 760, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums' } }, fmtDuration(s.outFor));
      tick = setInterval(() => { timer.textContent = fmtDuration(Date.now() - s.outSince); }, 15000);
      const pct = Math.min(100, (s.outFor / s.outLimit) * 100);
      out.push(actionCard({ st, ic: 'alert', tone: s.outOver ? 'period' : 'warn', urgent: true, eyebrow: m.ev.out, title: 'Fuori da', when: `dalle ${fmtTime(s.outSince)} · limite ${cfg.outLimitHours} ore`,
        extra: h('div', { style: { marginTop: '12px' } }, timer, h('div', { class: 'bar', style: { gridTemplateColumns: '1fr', marginTop: '8px' } }, h('div', { class: 'track' }, h('span', { class: 'fill ' + (s.outOver ? 'period' : ''), style: { width: pct + '%', background: s.outOver ? '' : 'var(--warn)' } })))),
        buttons: [doneBtn('back', m.act.back)] }));
      return out;
    }
    const nt = s.next.type === 'change-cycle' ? 'change' : s.next.type;
    const eyebrow = s.kind === 'in' ? `${m.item === 'anello' ? 'Anello' : 'Cerotto'}, settimana ${s.week}` : `Pausa, giorno ${s.day} di ${cfg.breakDays}`;
    const late = s.urgency === 'late' || s.urgency === 'danger';
    const logType = nt === 'change' && cfg.mode === 'continuous' && !cfg.changeEvery ? 'insert' : nt;
    const near = s.next.at - Date.now() < 12 * 3600000;
    out.push(actionCard({ st, ic: EVENT_ICON[nt], tone: late ? 'warn' : nt === 'remove' ? 'period' : 'method', eyebrow, title: eventTitle(st, nt), at: s.next.at, late, ev: s.next,
      buttons: [doneBtn(logType, 'Fatto ora'), near ? otherTime(logType) : editPlanned(s.next, s.next.planned ? 'Sposta' : 'Pianifica')],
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
      out.push(actionCard({ st, ic: taken ? 'check' : 'pill', tone: taken ? 'method' : s.late ? 'warn' : 'brand', eyebrow: `Blister, giorno ${s.day} di ${s.cfg.activeDays}`, title: taken ? 'Pillola presa' : 'Pillola di oggi', at: taken ? null : s.due, late: s.late, when: taken ? `Alle ${fmtTime(taken.at)}` : `Entro le ${st.settings.reminderTime}`,
        buttons: taken ? [] : [doneBtn('pill', 'Presa ora'), otherTime('pill')] }));
    } else {
      const nx = upcomingEvents(st, 3).find((e) => e.type === 'pack') || { type: 'pack', at: s.nextPack };
      out.push(actionCard({ st, ic: 'pill', eyebrow: `Pausa, giorno ${s.day - s.cfg.activeDays} di ${s.cfg.breakDays}`, title: 'Nuovo blister', at: nx.at, ev: nx, buttons: [doneBtn('pack', 'Iniziato ora'), nx.at - Date.now() < 12 * 3600000 ? otherTime('pack') : editPlanned(nx, nx.planned ? 'Sposta' : 'Pianifica')] }));
    }
    return out;
  }

  if (m.kind === 'interval') {
    const s = intervalStatus(st);
    if (s.kind === 'empty') {
      if (s.next) out.push(actionCard({ st, ic: METHOD_ICON[id], title: eventTitle(st, 'dose'), at: s.next.at, ev: s.next, buttons: [editPlanned(s.next)] }));
      else out.push(actionCard({ st, ic: METHOD_ICON[id], eyebrow: m.label, title: 'Quando l\'ultima volta?', buttons: [h('button', { class: 'btn method small', style: { width: '100%' }, onclick: () => openEvent({ type: 'dose', onDone: render }) }, m.act.dose)] }));
      return out;
    }
    const ev = s.planned || { type: 'dose', at: s.due };
    const long = s.cfg.everyDays > 180;
    out.push(actionCard({ st, ic: METHOD_ICON[id], tone: s.urgency === 'late' ? 'warn' : 'method', eyebrow: m.label, title: eventTitle(st, 'dose'),
      when: long ? `${cap(fmtDay(s.due, { year: true, weekday: false }))} · ${relDays(s.due)}` : null, at: long ? null : s.due, late: s.urgency === 'late', ev,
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
      it.reminded ? h('span', { style: { color: 'var(--brand-ink)' }, 'aria-label': 'Avviso attivo' }, icon('bellOn', 'sm')) : null,
      h('span', { class: 'muted small' }, relDays(it.at))))),
  ];
}

// ---------------------------------------------------------------- oggi
// Avvisi seri (pericolo e protezione extra): in alto, testo sobrio, senza mascotte
function seriousAlerts(adv) {
  const list = adv.filter((a) => a.level === 'danger' || (a.level === 'warn' && a.ic === 'shield'));
  if (!list.length) return null;
  return h('div', { class: 'stack serious' }, list.map((a) => h('button', { onclick: openGuide, class: 'alert ' + (a.level === 'danger' ? 'danger' : '') },
    icon(a.ic), h('div', {}, h('b', {}, a.title), a.text ? h('div', { style: { marginTop: '2px' } }, a.text) : null, h('span', { class: 'alert-more' }, 'Apri la guida')))));
}

// Consiglio della fase (testi generali e prudenti)
function phaseTip(st, nb, preds) {
  const m = METHODS[st.settings.method];
  const p = preds[todayKey()] || {};
  if (bleedingToday(st) || nb.kind === 'ongoing') return { ic: 'flame', title: 'Contro i crampi', text: 'Calore sulla pancia, acqua e movimento leggero. Se il dolore è forte, senti il medico.' };
  if (m.kind === 'device') {
    const s = deviceStatus(st);
    if (s.kind === 'break') return { ic: 'drop', title: 'Settimana di pausa', text: `Il sanguinamento arriva di solito dopo 2–3 giorni. ${m.item === 'anello' ? 'L\'anello nuovo' : 'Il cerotto nuovo'} va messo dopo ${s.cfg.breakDays} giorni esatti.` };
    if (s.kind === 'in' && s.week >= 3) return { ic: 'box', title: 'Prepara il prossimo', text: `Controlla di avere ${m.item === 'anello' ? 'un anello' : 'un cerotto'} per dopo la pausa.` };
    if (s.kind === 'in') return { ic: 'shield', title: 'Protezione attiva', text: m.item === 'anello' ? 'Se esce, rimettilo entro 3 ore: la protezione resta.' : 'Se si stacca, riattaccalo entro 24 ore: la protezione resta.' };
  }
  if (m.kind === 'pill') return { ic: 'clock', title: 'Sempre alla stessa ora', text: 'Un orario fisso aiuta a non dimenticarla. Con vomito entro 3–4 ore conta come dimenticata.' };
  if (p.fertile && st.settings.showFertile) return { ic: 'sparkle', title: 'Finestra fertile', text: 'È una stima: le previsioni non sono un metodo contraccettivo.' };
  if (nb.kind === 'range' && diffDays(todayKey(), nb.earliest) <= 7) return { ic: 'moon', title: 'Prima del ciclo', text: 'Gonfiore, seno dolente e sbalzi d\'umore sono frequenti in questi giorni.' };
  return null;
}

// Card orizzontali scorrevoli: consigli e azioni utili, colori tenui
function tipCards(st, nb, preds, adv) {
  const m = METHODS[st.settings.method];
  const cards = [];
  const card = (tone, ic, title, text, onclick, cta) => h('button', { class: 'tip tip-' + tone, onclick },
    h('span', { class: 'tip-ic' }, icon(ic, 'sm')), h('b', {}, title), h('span', { class: 'tip-t' }, text), cta ? h('span', { class: 'tip-cta' }, cta) : null);
  for (const a of adv.filter((x) => x.level === 'info' || (x.level === 'warn' && x.ic !== 'shield'))) cards.push(card('sand', a.ic, a.title, a.text, openGuide, 'Apri la guida'));
  const pt = phaseTip(st, nb, preds);
  if (pt) cards.push(card('rose', pt.ic, pt.title, pt.text, openGuide, m.kind !== 'none' ? 'Guida al metodo' : 'Scopri di più'));
  const n = st.settings.supply[st.settings.method];
  if (typeof n === 'number' && n <= 1 && m.items) cards.push(card('sand', 'box', n === 0 ? `${cap(m.items)} finiti` : `Ultimo ${m.item}`, 'Ricordati la ricetta in tempo.', () => go('settings'), 'Aggiorna le scorte'));
  if (m.kind !== 'none' && !st.events.some((e) => e.reminded && new Date(e.at) > new Date())) cards.push(card('plum', 'bell', 'Promemoria nel Calendario', 'Gli avvisi arrivano anche ad app chiusa.', offerReminders, 'Aggiungi'));
  const last = st.lastBackup ? new Date(st.lastBackup) : null;
  if (Object.keys(st.days).length + st.events.length > 10 && (!last || Date.now() - last > 30 * 86400000)) cards.push(card('plum', 'download', 'Fai un backup', 'I dati sono solo su questo iPhone.', () => go('settings'), 'Vai ad Altro'));
  if (m.kind !== 'none' && !pt) cards.push(card('rose', 'book', 'Guida al metodo', 'Cosa fare se dimentichi o hai un dubbio.', openGuide, 'Apri'));
  if (!cards.length) return null;
  return [h('div', { class: 'section' }, h('h2', {}, 'Per te')), h('div', { class: 'tips', role: 'list' }, cards.map((c) => { c.setAttribute('role', 'listitem'); return c; }))];
}

// Stato della mascotte per oggi
function lunaKey(st, nb, adv) {
  const m = METHODS[st.settings.method];
  const today = todayKey();
  if (m.kind === 'device') { const s = deviceStatus(st); if (s.kind === 'out' && s.outOver) return ['outOver']; }
  if (m.kind === 'pill') { const s = pillStatus(st); if (s.kind !== 'empty' && s.late) return ['pillLate']; }
  if (adv.some((a) => a.level === 'danger')) return null; // avviso serio: Luna si fa da parte
  if (toConfirm(st).length) return ['confirm'];
  let next = null;
  if (m.kind === 'device') { const s = deviceStatus(st); if (s.kind === 'empty') return ['welcome']; if (s.next && s.kind !== 'out') next = { at: s.next.at, action: eventTitle(st, s.next.type === 'change-cycle' ? 'change' : s.next.type), late: s.urgency === 'late' || s.urgency === 'danger' }; }
  if (m.kind === 'pill') { const s = pillStatus(st); if (s.kind === 'empty') return ['welcome']; if (!s.active && s.nextPack) next = { at: s.nextPack, action: 'Inizia il nuovo blister', late: false }; }
  if (m.kind === 'interval') { const s = intervalStatus(st); if (s.kind === 'empty') return ['welcome']; }
  if (next && next.late) return ['overdue', { action: next.action.charAt(0).toLowerCase() + next.action.slice(1) }];
  const d = st.days[today] || {};
  const pain = Math.max(d.pain || 0, (st.days[addKey(today, -1)] || {}).pain || 0);
  if (nb.kind === 'ongoing') return pain >= 6 ? ['periodPain'] : nb.day === 1 ? ['periodDay1'] : ['period', { day: nb.day }];
  if (nb.kind === 'late') return ['late'];
  if (nb.kind === 'range') { const n = diffDays(today, nb.earliest); if (n <= 2) return ['periodSoon', { when: n <= 0 ? 'da oggi' : n === 1 ? 'domani' : `tra ${n} giorni` }]; }
  if (next) {
    const n = diffDays(new Date(), next.at);
    const v = { time: fmtTime(next.at), action: next.action.charAt(0).toLowerCase() + next.action.slice(1) };
    if (n === 0) return ['dueToday', v];
    if (n === 1) return ['dueSoon', v];
  }
  if (m.kind === 'device' && deviceStatus(st).kind === 'break') return ['pause'];
  if (d.moods?.length || d.symptoms?.length || d.flow) return ['logged'];
  if (!bleedEpisodes(st.days).length && m.kind === 'none') return ['welcome'];
  return ['ok'];
}

function greetingWord(now = new Date()) {
  const hr = now.getHours();
  return hr < 5 ? 'Ciao' : hr < 13 ? 'Buongiorno' : hr < 18 ? 'Buon pomeriggio' : 'Buonasera';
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
  const nb = nextBleed(st);
  const win = cycleWindow(st);
  const adv = advice(st);
  const lk = luna.isOn(st) ? lunaKey(st, nb, adv) : null;
  const g = lk ? luna.greeter(...lk) : null;
  const date = `${WEEKDAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  const actions = methodCards(st);
  // l'azione del metodo sale sopra l'anello quando è di oggi, in ritardo o da confermare
  const urgent = actions.some((a) => a.dataset.urgent === '1');
  return h('div', { class: 'today' },
    h('header', { class: 'greet' + (g ? ' with-luna mood-' + g.mood : '') },
      h('div', { class: 'greet-t' },
        h('h1', { class: 'title' }, greetingWord(now)),
        h('p', { class: 'greet-s' }, st.profile.name ? `${st.profile.name}, oggi è ${date}.` : `Oggi è ${date}.`)),
      g ? g.pic : null),
    g ? g.bubble : null,
    weekStrip(st, preds),
    seriousAlerts(adv),
    urgent ? h('div', { class: 'stack actions-top' }, actions) : null,
    ringBlock(st, preds, nb, win),
    statCircles(st, nb, win),
    !urgent && actions.length ? h('div', { class: 'stack' }, actions) : null,
    todayCard(st),
    tipCards(st, nb, preds, adv),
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
    const i = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(draft[key]), max: toLocalInput(new Date()), 'aria-label': label });
    i.addEventListener('change', () => { draft[key] = new Date(i.value); });
    return h('div', {}, h('label', { class: 'lbl' }, label), i);
  };

  function draw() {
    const m = METHODS[draft.method];
    let content;
    if (step === 0) {
      const name = h('input', { class: 'field', placeholder: 'Il tuo nome (facoltativo)', value: draft.name, autocomplete: 'given-name', 'aria-label': 'Il tuo nome (facoltativo)' });
      name.addEventListener('input', () => { draft.name = name.value.trim(); });
      content = [
        h('div', { class: 'onb-luna' }, luna.img('felice', 'luna-onb'),
          h('div', { class: 'bubble up' }, h('p', { class: 'bubble-t' }, 'Ciao! Sono Luna. Ti aiuto a ricordare il metodo e a capire il tuo ciclo.'))),
        h('h1', {}, 'Benvenuta in Ciclica'),
        h('p', { class: 'muted' }, 'Ciclo e metodo in un posto solo. Niente account: i dati restano su questo iPhone.'),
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
      const time = h('input', { type: 'time', class: 'field', value: draft.reminderTime, 'aria-label': 'Orario dei promemoria' });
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
        const lp = h('input', { type: 'date', class: 'field', value: draft.lastPeriod, max: todayKey(), 'aria-label': 'Inizio dell\'ultimo ciclo' });
        lp.addEventListener('change', () => { draft.lastPeriod = lp.value; });
        const cyc = h('input', { type: 'number', class: 'field', value: draft.cycle, min: 18, max: 60, inputmode: 'numeric', 'aria-label': 'Durata tipica del ciclo in giorni' });
        cyc.addEventListener('change', () => { draft.cycle = Math.min(60, Math.max(18, Number(cyc.value) || 28)); });
        content = [steps(), h('h1', {}, 'Il tuo ciclo'),
          h('div', {}, h('label', { class: 'lbl' }, 'Inizio dell\'ultimo ciclo'), lp),
          h('div', {}, h('label', { class: 'lbl' }, 'Durata tipica (giorni)'), cyc)];
      }
      if (m.kind !== 'none' && METHODS[draft.method].kind !== 'none') {
        // per tutti i metodi: ultimo ciclo facoltativo, migliora la previsione
        const lp = h('input', { type: 'date', class: 'field', value: draft.lastPeriod, max: todayKey(), 'aria-label': 'Inizio dell\'ultimo ciclo (facoltativo)' });
        lp.addEventListener('change', () => { draft.lastPeriod = lp.value; });
        content.push(h('div', {}, h('label', { class: 'lbl' }, 'Inizio dell\'ultimo ciclo (facoltativo)'), lp));
      }
      content.push(...nav(() => { step = 3; draw(); }, () => { step = 1; draw(); }));
    } else {
      content = [steps(),
        h('div', { class: 'onb-luna small' }, luna.img('sorpresa', 'luna-onb'),
          h('div', { class: 'bubble up' }, h('p', { class: 'bubble-t' }, 'Tutto pronto! Ci vediamo ogni giorno nella schermata Oggi.'))),
        h('h1', {}, 'Pronta'),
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
