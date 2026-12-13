import * as store from './store.js';
import { h, toast } from './ui.js';
import { deviceStatus, pillStatus, intervalStatus, upcomingEvents, eventTitle, nextBleed, predictions } from './engine.js';
import { fmtDay, fmtTime, relDays, fmtDuration, todayKey, dayKey, addDays, addKey, diffDays, fromKey, WD_SHORT, toLocalInput, fmtShort } from './dates.js';
import { openDay, openAction, openReschedule, offerReminders, methodActions, FLOW_LABEL, MARK } from './log.js';
import { METHODS, METHOD_ORDER, cfgOf } from './methods.js';
import { renderCalendar } from './calendar.js';
import { renderInsights } from './insights.js';
import { renderSettings, checkLock, applyTheme } from './settings.js';

const view = document.getElementById('view');
let current = 'today';
let tick = null;

export function go(tab) { current = tab; render(); window.scrollTo(0, 0); }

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

// ---------------------------------------------------------------- componenti
function greeting(name) {
  const hr = new Date().getHours();
  const g = hr < 6 ? 'Buonanotte' : hr < 13 ? 'Buongiorno' : hr < 18 ? 'Buon pomeriggio' : 'Buonasera';
  return name ? `${g}, ${name}` : g;
}

function dial({ value, total, color = 'var(--ring)', big, label, segments = 0 }) {
  const r = 100; const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, value / total));
  let segs = '';
  for (let i = 1; i < segments; i++) segs += `<circle cx="118" cy="118" r="${r}" fill="none" class="seg" stroke-width="20" stroke-dasharray="3 ${c - 3}" stroke-dashoffset="${-(i / segments) * c + 1.5}"/>`;
  const wrap = h('div', { class: 'dial' });
  wrap.innerHTML = `<svg viewBox="0 0 236 236" aria-hidden="true"><circle cx="118" cy="118" r="${r}" fill="none" class="track" stroke-width="18"/><circle cx="118" cy="118" r="${r}" fill="none" class="prog" style="stroke:${color}" stroke-width="18" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}"/>${segs}</svg>`;
  wrap.append(h('div', { class: 'dial-center' }, h('div', { class: 'dial-big' }, big), h('div', { class: 'dial-label' }, label)));
  return wrap;
}

function nextLine(label, at, onEdit) {
  return h('div', { class: 'next' },
    h('div', { class: 'muted small' }, label),
    h('div', { class: 'hero-next' }, `${fmtDay(at)}, ${fmtTime(at)}`),
    h('div', { class: 'muted small' }, relDays(at), onEdit ? [' · ', h('button', { class: 'link small', onclick: onEdit }, 'cambia')] : null));
}

const alert = (cls, bold, text) => h('div', { class: 'alert ' + cls }, h('b', {}, bold), text ? ' ' + text : '');

// ---------------------------------------------------------------- hero per metodo
function emptyHero(st) {
  const m = METHODS[st.settings.method];
  const first = methodActions(st.settings.method)[0];
  const second = m.kind === 'device' ? ['remove', m.ev.remove] : null;
  return h('div', { class: 'card hero' },
    h('h3', {}, m.label),
    h('p', { class: 'muted small', style: { margin: '6px 0 4px' } }, m.kind === 'pill' ? 'Quando hai iniziato il blister attuale?' : m.kind === 'interval' ? 'Registra la data dell\'ultima volta.' : 'Registra l\'ultimo inserimento o rimozione.'),
    h('div', { class: 'hero-actions' },
      h('button', { class: 'btn', onclick: () => openAction(m.kind === 'pill' ? 'pack' : first[0], { onDone: render }) }, m.kind === 'pill' ? 'Registra il blister' : first[1]),
      second ? h('button', { class: 'btn secondary', onclick: () => openAction('remove', { onDone: render }) }, 'Sono in pausa') : null));
}

function deviceHero(st) {
  const s = deviceStatus(st);
  if (s.kind === 'empty') return emptyHero(st);
  const m = METHODS[st.settings.method];
  const cfg = s.cfg;
  const parts = [];
  const resched = () => openReschedule(s.next.at, eventTitle(st, s.next.type === 'change-cycle' ? 'change' : s.next.type), render);

  if (s.kind === 'out') {
    const timer = h('div', { class: 'dial-big', style: { fontSize: '40px' } }, fmtDuration(s.outFor));
    const d = dial({ value: s.outFor, total: s.outLimit, color: s.outOver ? 'var(--danger)' : 'var(--warn)', big: '', label: '' });
    d.querySelector('.dial-center').replaceChildren(timer, h('div', { class: 'dial-label' }, `fuori · limite ${cfg.outLimitHours} h`));
    tick = setInterval(() => { timer.textContent = fmtDuration(Date.now() - s.outSince); }, 15000);
    parts.push(h('div', { class: 'card hero' },
      h('span', { class: 'pill ' + (s.outOver ? 'danger' : 'warn') }, m.ev.out),
      d,
      h('div', { class: 'hero-actions' }, h('button', { class: 'btn ring', onclick: () => openAction('back', { onDone: render }) }, m.act.back))));
    if (s.outOver) parts.push(alert('danger', 'Oltre il limite.', m.outMsg(cfg.outLimitHours)));
    return parts;
  }

  if (s.kind === 'in') {
    const late = s.urgency === 'late' || s.urgency === 'danger';
    const nt = s.next.type === 'change-cycle' ? 'change' : s.next.type;
    parts.push(h('div', { class: 'card hero' },
      h('span', { class: 'pill ' + (s.urgency === 'danger' ? 'danger' : late ? 'warn' : '') }, late ? eventTitle(st, nt) : `Settimana ${s.week}`),
      dial({ value: s.day, total: cfg.inDays, big: String(s.day), label: `di ${cfg.inDays} giorni`, segments: Math.round(cfg.inDays / 7) }),
      nextLine(eventTitle(st, nt), s.next.at, resched),
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn ' + (late || s.urgency === 'soon' ? '' : 'secondary'), onclick: () => openAction(nt === 'change' && cfg.mode === 'continuous' && m.kind === 'device' && !cfg.changeEvery ? 'insert' : nt, { onDone: render }) },
          nt === 'remove' ? m.act.remove : m.act.change),
        h('button', { class: 'btn ghost', onclick: () => openAction('out', { onDone: render }) }, m.act.out))));
    if (s.urgency === 'danger') parts.push(alert('danger', 'Attenzione.', m.lateMsg));
    return parts;
  }

  parts.push(h('div', { class: 'card hero' },
    h('span', { class: 'pill ' + (s.urgency === 'late' ? 'danger' : 'break') }, 'Pausa'),
    dial({ value: Math.min(s.day, cfg.breakDays), total: cfg.breakDays, color: 'var(--bleed)', big: String(s.day), label: `di ${cfg.breakDays} giorni` }),
    nextLine(eventTitle(st, 'insert'), s.next.at, resched),
    h('div', { class: 'hero-actions' }, h('button', { class: 'btn ring', onclick: () => openAction('insert', { onDone: render }) }, m.act.insert))));
  if (s.urgency === 'late') parts.push(alert('danger', `Pausa oltre ${cfg.breakDays} giorni.`, 'Ricomincia subito e usa il preservativo per 7 giorni.'));
  return parts;
}

function pillHero(st) {
  const s = pillStatus(st);
  if (s.kind === 'empty') return emptyHero(st);
  const cfg = s.cfg;
  const parts = [];
  const taken = s.takenToday;
  parts.push(h('div', { class: 'card hero' },
    h('span', { class: 'pill ' + (s.active ? '' : 'break') }, s.active ? `Blister, giorno ${s.day}` : 'Pausa'),
    dial({ value: s.day, total: s.len, color: s.active ? 'var(--ring)' : 'var(--bleed)', big: String(s.day), label: `di ${s.len} giorni`, segments: Math.round(s.len / 7) }),
    s.active
      ? h('div', { class: 'next' }, h('div', { class: 'hero-next' }, taken ? `Presa alle ${fmtTime(taken.at)}` : 'Pillola di oggi da prendere'))
      : nextLine('Nuovo blister', s.nextPack),
    h('div', { class: 'hero-actions' },
      s.active && !taken ? h('button', { class: 'btn', onclick: () => openAction('pill', { defaultAt: new Date(), onDone: render }) }, 'Ho preso la pillola') : null,
      !s.active ? h('button', { class: 'btn ring', onclick: () => openAction('pack', { onDone: render }) }, 'Ho iniziato il blister') : null)));
  if (s.late) parts.push(alert('danger', `Oltre ${cfg.lateHours} ore di ritardo.`, 'Prendila subito e controlla il foglietto.'));
  if (s.missed) parts.push(alert('', `${s.missed} ${s.missed === 1 ? 'giorno' : 'giorni'} senza pillola registrata`, 'in questo blister.'));
  return parts;
}

function intervalHero(st) {
  const s = intervalStatus(st);
  if (s.kind === 'empty') return emptyHero(st);
  const m = METHODS[st.settings.method];
  const longTerm = s.cfg.everyDays > 180;
  return [h('div', { class: 'card' },
    h('div', { class: 'row between' }, h('h3', {}, m.label), h('span', { class: 'pill ' + (s.urgency === 'late' ? 'danger' : s.urgency === 'soon' ? 'warn' : 'neutral') }, s.urgency === 'late' ? 'Scaduto' : s.urgency === 'soon' ? 'In scadenza' : 'Attivo')),
    h('div', { class: 'next', style: { textAlign: 'left', marginTop: '12px' } },
      h('div', { class: 'muted small' }, m.todo.dose),
      h('div', { class: 'hero-next' }, longTerm ? fmtDay(s.due, { year: true, weekday: false }) : `${fmtDay(s.due)}`),
      h('div', { class: 'muted small' }, relDays(s.due), ' · ', h('button', { class: 'link small', onclick: () => openReschedule(s.due, m.todo.dose, render) }, 'cambia'))),
    !longTerm || s.urgency !== 'ok' ? h('button', { class: 'btn secondary', style: { marginTop: '14px' }, onclick: () => openAction('dose', { onDone: render }) }, m.act.dose) : null)];
}

// ---------------------------------------------------------------- prossimo ciclo
function rangeText(a, b) {
  if (a === b) return fmtDay(a);
  const da = fromKey(a); const db = fromKey(b);
  return da.getMonth() === db.getMonth() ? `${da.getDate()}–${fmtShort(b)}` : `${fmtShort(a)} – ${fmtShort(b)}`;
}

function periodCard(st) {
  const nb = nextBleed(st);
  const m = METHODS[st.settings.method];
  const today = todayKey();
  let big; let sub = null; let extra = null;
  switch (nb.kind) {
    case 'ongoing': big = `In corso, giorno ${nb.day}`; break;
    case 'range':
      big = rangeText(nb.earliest, nb.latest);
      sub = diffDays(today, nb.earliest) > 0 ? relDays(fromKey(nb.earliest)) : 'da oggi';
      if (m.kind === 'none' && st.settings.showFertile && nb.centre) {
        const ov = addKey(nb.centre, -14);
        if (ov >= today) extra = h('div', { class: 'small', style: { color: 'var(--fertile)', marginTop: '6px' } }, `Finestra fertile stimata ${rangeText(addKey(ov, -5), addKey(ov, 1))}`);
      }
      break;
    case 'late': big = `In ritardo di ${nb.daysLate} ${nb.daysLate === 1 ? 'giorno' : 'giorni'}`; break;
    case 'varies': big = 'Cicli irregolari'; sub = `Tra ${nb.min} e ${nb.max} giorni`; break;
    case 'continuous': big = 'Nessuna pausa prevista'; break;
    case 'none': return null;
    default: big = 'Serve qualche dato'; sub = 'Segna i giorni di ciclo nel calendario';
  }
  const basis = nb.kind === 'range' && nb.samples != null ? (nb.samples ? `Stima su ${nb.samples} ${nb.samples === 1 ? 'ciclo' : 'cicli'}` : 'Stima iniziale') : null;
  return h('button', { class: 'card', style: { width: '100%', textAlign: 'left', marginTop: '12px' }, onclick: () => go('calendar') },
    h('div', { class: 'row between' }, h('div', { class: 'muted small' }, 'Prossimo ciclo'), basis ? h('div', { class: 'muted tiny' }, basis) : null),
    h('div', { class: 'hero-next', style: { marginTop: '4px', color: nb.kind === 'late' ? 'var(--warn)' : 'var(--bleed)' } }, big),
    sub ? h('div', { class: 'muted small' }, sub) : null,
    extra);
}

// ---------------------------------------------------------------- settimana e diario
function weekStrip(st) {
  const preds = predictions(st, 14);
  const today = new Date();
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  return h('div', { class: 'card' }, h('div', { class: 'week' }, Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i); const k = dayKey(d);
    const log = st.days[k] || {}; const p = preds[k] || {};
    const ev = st.events.find((e) => e.method === st.settings.method && dayKey(e.at) === k && e.type !== 'pill' && e.type !== 'back');
    const planned = (p.planned || [])[0];
    const mk = ev ? MARK[ev.type] : planned ? MARK[planned.type] + ' planned' : '';
    const numCls = ['light', 'medium', 'heavy'].includes(log.flow) ? `bleed ${log.flow}` : log.flow === 'spotting' ? 'spot' : p.bleed ? `pred ${p.bleed}` : p.ovulation ? 'ovu' : p.fertile ? 'fertile' : '';
    return h('button', { class: 'd' + (k === todayKey() ? ' today' : ''), onclick: () => openDay(k, { onSaved: render }) },
      h('span', {}, WD_SHORT[i]), h('div', { class: 'n num ' + numCls }, d.getDate()), h('i', { class: 'mk ' + mk }));
  })));
}

function todaySummary(st) {
  const d = st.days[todayKey()];
  const bits = [];
  if (d) {
    if (d.flow && d.flow !== 'none') bits.push(FLOW_LABEL[d.flow]);
    if (d.symptoms && d.symptoms.length) bits.push(d.symptoms.slice(0, 3).join(', ') + (d.symptoms.length > 3 ? '…' : ''));
    if (d.moods && d.moods.length) bits.push(d.moods.join(', '));
    if (d.pain) bits.push(`dolore ${d.pain}/10`);
  }
  return h('button', { class: 'card row', style: { width: '100%', textAlign: 'left', marginTop: '12px' }, onclick: () => openDay(todayKey(), { onSaved: render }) },
    h('div', { style: { flex: 1 } }, h('h3', {}, 'Oggi'), h('p', { class: 'muted small' }, bits.length ? bits.join(' · ') : 'Ciclo, sintomi, umore')),
    h('span', { class: 'btn small' }, d ? 'Modifica' : 'Registra'));
}

function tips(st) {
  const out = [];
  const m = METHODS[st.settings.method];
  const n = st.settings.supply[st.settings.method];
  if (typeof n === 'number' && n <= 1 && m.items) out.push(alert('info', n === 0 ? `${m.items[0].toUpperCase() + m.items.slice(1)} finiti.` : `Ultimo ${m.item}.`, 'Ricordati la ricetta.'));
  const last = st.lastBackup ? new Date(st.lastBackup) : null;
  if (Object.keys(st.days).length + st.events.length > 10 && (!last || Date.now() - last > 30 * 86400000)) {
    out.push(h('button', { class: 'alert info', style: { width: '100%', textAlign: 'left' }, onclick: () => go('settings') }, h('b', {}, 'Fai un backup.'), ' Altro → Backup'));
  }
  return out.length ? h('div', { style: { marginTop: '12px' } }, out) : null;
}

function today() {
  const st = store.get();
  const m = METHODS[st.settings.method];
  const upcoming = m.kind === 'device' || m.kind === 'interval' ? upcomingEvents(st, 3) : m.kind === 'pill' ? upcomingEvents(st, 2) : [];
  const hero = m.kind === 'device' ? deviceHero(st) : m.kind === 'pill' ? pillHero(st) : m.kind === 'interval' ? intervalHero(st) : null;
  return h('div', {},
    h('div', { class: 'hello' }, greeting(st.profile.name)),
    h('h1', { class: 'title' }, fmtDay(new Date())),
    hero,
    periodCard(st),
    tips(st),
    todaySummary(st),
    h('div', { class: 'section-title' }, 'Questa settimana'),
    weekStrip(st),
    upcoming.length ? [
      h('div', { class: 'section-title row between' }, h('span', {}, 'In arrivo'), h('button', { class: 'link small', style: { textTransform: 'none', letterSpacing: 0 }, onclick: offerReminders }, 'Promemoria')),
      h('div', { class: 'list' }, upcoming.map((e) => h('div', { class: 'item' },
        h('i', { class: 'mk ' + (MARK[e.type] || '') }),
        h('span', { class: 'txt' }, h('div', { class: 't' }, eventTitle(st, e.type)), h('div', { class: 's' }, `${fmtDay(e.at)}, ${fmtTime(e.at)}`)),
        h('span', { class: 'muted small' }, relDays(e.at))))),
    ] : null,
  );
}

// ---------------------------------------------------------------- ONBOARDING
function onboarding() {
  const st = store.get();
  const draft = { name: st.profile.name || '', method: 'ring', state: 'in', at: new Date(), mode: 'standard', pillDays: '21/7', reminderTime: '20:00', lastPeriod: '', cycle: 28 };
  let step = 0;
  const box = h('div', { class: 'onb' });
  const steps = () => h('div', { class: 'steps' }, [0, 1, 2, 3].map((i) => h('i', { class: i <= step ? 'on' : '' })));
  const choice = (sel, val, t, sub, onPick) => h('button', { class: 'choice', 'aria-pressed': String(sel === val), onclick: () => { onPick(val); draw(); } },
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
        h('div', { class: 'stack', style: { gap: '8px' } }, METHOD_ORDER.map((id) => choice(draft.method, id, METHODS[id].label, METHODS[id].hint, (v) => { draft.method = v; }))),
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
        h('div', { class: 'card' }, h('h3', {}, 'Privacy'), h('p', { class: 'muted small' }, 'Niente account né server. Ogni tanto fai un backup da Altro.')),
        h('div', { class: 'card' }, h('h3', {}, 'Promemoria'), h('p', { class: 'muted small' }, 'Arrivano tramite il Calendario di iPhone: dopo ogni registrazione ti propongo di aggiungerli.')),
        h('div', { class: 'card' }, h('h3', {}, 'Non è un dispositivo medico'), h('p', { class: 'muted small' }, 'Per i dubbi vale il parere di medico o farmacista.')),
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
store.load();
applyTheme();
render();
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
