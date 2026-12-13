import * as store from './store.js';
import { h, toast } from './ui.js';
import { ringStatus, upcomingRingEvents, predictions, nextNaturalPeriod, withdrawalStats, bleedEpisodes } from './engine.js';
import { fmtDay, fmtTime, fmtDateTime, relDays, fmtDuration, todayKey, dayKey, addDays, addKey, diffDays, fromKey, WD_SHORT, toLocalInput, withTime, fmtShort } from './dates.js';
import { openDay, openRingAction, FLOW_LABEL } from './log.js';
import { renderCalendar } from './calendar.js';
import { renderInsights } from './insights.js';
import { renderSettings, checkLock, applyTheme } from './settings.js';

const view = document.getElementById('view');
let current = 'today';
let tick = null;

export function go(tab) {
  current = tab;
  render();
  window.scrollTo(0, 0);
}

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

// ---------------------------------------------------------------- OGGI
function greeting(name) {
  const hr = new Date().getHours();
  const g = hr < 6 ? 'Buonanotte' : hr < 13 ? 'Buongiorno' : hr < 18 ? 'Buon pomeriggio' : 'Buonasera';
  return name ? `${g}, ${name}` : g;
}

function dial({ value, total, color = 'var(--ring)', big, label, sub, segments = 0 }) {
  const r = 100; const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, value / total));
  const segs = [];
  for (let i = 1; i < segments; i++) {
    const a = (i / segments) * c;
    segs.push(`<circle cx="118" cy="118" r="${r}" fill="none" class="seg" stroke-width="20" stroke-dasharray="3 ${c - 3}" stroke-dashoffset="${-a + 1.5}"/>`);
  }
  const wrap = h('div', { class: 'dial' });
  wrap.innerHTML = `<svg viewBox="0 0 236 236" aria-hidden="true">
    <circle cx="118" cy="118" r="${r}" fill="none" class="track" stroke-width="18"/>
    <circle cx="118" cy="118" r="${r}" fill="none" class="prog" style="stroke:${color}" stroke-width="18" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}"/>
    ${segs.join('')}
  </svg>`;
  wrap.append(h('div', { class: 'dial-center' },
    h('div', { class: 'dial-big' }, big),
    h('div', { class: 'dial-label' }, label),
    sub ? h('div', { class: 'dial-sub' }, sub) : null));
  return wrap;
}

function ringHero(st) {
  const s = ringStatus(st);
  const cfg = st.settings.ring;
  const parts = [];

  if (s.kind === 'empty') {
    return h('div', { class: 'card hero' },
      h('div', { style: { fontSize: '44px' } }, '💍'),
      h('h3', { style: { marginTop: '10px' } }, 'Iniziamo dall\'anello'),
      h('p', { class: 'muted small', style: { margin: '6px 0 16px' } }, 'Registra quando hai inserito l\'anello attuale (o quando l\'hai tolto, se sei nella settimana di pausa).'),
      h('div', { class: 'hero-actions' },
        h('button', { class: 'btn ring', onclick: () => openRingAction('insert', { onDone: render }) }, 'Ho inserito l\'anello'),
        h('button', { class: 'btn secondary', onclick: () => openRingAction('remove', { onDone: render }) }, 'Sono in pausa: l\'ho tolto')));
  }

  if (s.kind === 'out') {
    const over = s.outOver;
    const timer = h('div', { class: 'dial-big', style: { fontSize: '40px' } }, fmtDuration(s.outFor));
    const d = dial({ value: s.outFor, total: s.outLimit, color: over ? 'var(--danger)' : 'var(--warn)', big: '', label: '' });
    d.querySelector('.dial-center').replaceChildren(timer, h('div', { class: 'dial-label' }, 'fuori dalla vagina'), h('div', { class: 'dial-sub' }, `limite ${cfg.outLimitHours} h`));
    tick = setInterval(() => { timer.textContent = fmtDuration(Date.now() - s.outSince); }, 15000);
    parts.push(h('div', { class: 'card hero' },
      h('span', { class: 'pill ' + (over ? 'danger' : 'warn') }, over ? 'Oltre il limite' : 'Anello fuori'),
      d,
      h('p', { class: 'muted small' }, `Uscito ${relDays(s.outSince)} alle ${fmtTime(s.outSince)}`),
      h('div', { class: 'hero-actions' }, h('button', { class: 'btn ring', onclick: () => openRingAction('back', { onDone: render }) }, 'L\'ho rimesso'))));
    if (over) {
      parts.push(h('div', { class: 'alert danger' }, h('b', {}, `Fuori da più di ${cfg.outLimitHours} ore. `),
        `La protezione potrebbe essere ridotta. Rimettilo appena possibile e usa il preservativo per i 7 giorni successivi. Cosa fare esattamente dipende dalla settimana (ora sei nella ${s.week}ª): controlla il foglietto illustrativo o chiedi a medico/farmacista, soprattutto se ci sono stati rapporti nei giorni precedenti.`));
    }
    return parts;
  }

  if (s.kind === 'in') {
    const pillCls = s.urgency === 'danger' ? 'danger' : s.urgency === 'late' ? 'warn' : '';
    const label = s.day > cfg.inDays ? `giorno ${s.day} · oltre i ${cfg.inDays}` : `di ${cfg.inDays} con l'anello`;
    const what = s.continuous ? 'Cambio anello' : 'Da togliere';
    parts.push(h('div', { class: 'card hero' },
      h('span', { class: 'pill ' + pillCls }, s.urgency === 'late' || s.urgency === 'danger' ? (s.continuous ? 'Anello da cambiare' : 'Anello da togliere') : `Settimana ${s.week} con l'anello`),
      dial({ value: s.day, total: cfg.inDays, big: String(s.day), label, segments: Math.round(cfg.inDays / 7) }),
      h('div', { class: 'muted small' }, what),
      h('div', { class: 'hero-next', style: { marginTop: '2px' } }, `${fmtDay(s.planned)} alle ${fmtTime(s.planned)}`),
      h('div', { class: 'muted small' }, relDays(s.planned)),
      h('div', { class: 'hero-actions' },
        s.continuous
          ? h('button', { class: 'btn ' + (s.urgency === 'ok' ? 'secondary' : 'ring'), onclick: () => openRingAction('change', { onDone: render }) }, 'Ho messo un anello nuovo')
          : h('button', { class: 'btn ' + (s.urgency === 'ok' ? 'secondary' : ''), onclick: () => openRingAction('remove', { onDone: render }) }, 'Ho tolto l\'anello'),
        h('button', { class: 'btn ghost', onclick: () => openRingAction('out', { onDone: render }) }, 'L\'anello è uscito / l\'ho tolto per poco'))));
    if (s.urgency === 'late') {
      parts.push(h('div', { class: 'alert' }, h('b', {}, 'Sono passati più di ' + cfg.inDays + ' giorni. '),
        s.continuous ? 'Cambia l\'anello appena puoi.' : `Il foglietto indica che fino a 4 settimane la protezione resta: togli l'anello appena puoi e poi fai la settimana di pausa normale. Limite: ${fmtDay(s.limit)} alle ${fmtTime(s.limit)}.`));
    }
    if (s.urgency === 'danger') {
      parts.push(h('div', { class: 'alert danger' }, h('b', {}, 'L\'anello è dentro da più di 4 settimane. '),
        'La protezione potrebbe essere ridotta. Prima di inserire un nuovo anello senti medico o farmacista (potrebbe servire un test di gravidanza) e usa il preservativo.'));
    }
    return parts;
  }

  // pausa
  const ws = withdrawalStats(st);
  const bleedStart = addKey(dayKey(s.removed), ws.offset);
  const hasBleed = bleedEpisodes(st.days).some((e) => diffDays(dayKey(s.removed), e.start) >= -1);
  parts.push(h('div', { class: 'card hero' },
    h('span', { class: 'pill ' + (s.urgency === 'late' ? 'danger' : 'break') }, s.urgency === 'late' ? 'Pausa oltre ' + cfg.breakDays + ' giorni' : 'Settimana di pausa'),
    dial({ value: Math.min(s.day, cfg.breakDays), total: cfg.breakDays, color: 'var(--bleed)', big: String(s.day), label: `di ${cfg.breakDays} di pausa` }),
    h('div', { class: 'muted small' }, 'Nuovo anello'),
    h('div', { class: 'hero-next', style: { marginTop: '2px' } }, `${fmtDay(s.planned)} alle ${fmtTime(s.planned)}`),
    h('div', { class: 'muted small' }, relDays(s.planned)),
    !hasBleed ? h('p', { class: 'small', style: { marginTop: '10px' } }, `🩸 Sanguinamento atteso da ${relDays(fromKey(bleedStart))}` + (ws.samples ? ` (in media ${ws.offset} gg dopo la rimozione)` : '')) : null,
    h('div', { class: 'hero-actions' }, h('button', { class: 'btn ring', onclick: () => openRingAction('insert', { onDone: render }) }, 'Ho inserito il nuovo anello'))));
  if (s.urgency === 'late') {
    parts.push(h('div', { class: 'alert danger' }, h('b', {}, 'La pausa ha superato i ' + cfg.breakDays + ' giorni. '),
      'Inserisci un nuovo anello il prima possibile e usa il preservativo per i 7 giorni successivi. Se ci sono stati rapporti durante la pausa, chiedi consiglio a medico o farmacista.'));
  }
  return parts;
}

function naturalHero(st) {
  const n = nextNaturalPeriod(st);
  if (!n) {
    return h('div', { class: 'card hero' },
      h('div', { style: { fontSize: '44px' } }, '🩸'),
      h('h3', { style: { marginTop: '10px' } }, 'Registra le mestruazioni'),
      h('p', { class: 'muted small', style: { margin: '6px 0 16px' } }, 'Segna i giorni di sanguinamento dal calendario: le previsioni migliorano con ogni ciclo.'),
      h('button', { class: 'btn', onclick: () => go('calendar') }, 'Apri il calendario'));
  }
  const today = todayKey();
  const inPeriod = (st.days[today] || {}).flow && ['light', 'medium', 'heavy'].includes(st.days[today].flow);
  const toNext = diffDays(today, n.next);
  return h('div', { class: 'card hero' },
    h('span', { class: 'pill ' + (n.late ? 'warn' : inPeriod ? 'break' : 'neutral') }, n.late ? `In ritardo di ${n.late} ${n.late === 1 ? 'giorno' : 'giorni'}` : inPeriod ? 'Mestruazioni' : 'Ciclo naturale'),
    dial({ value: n.cycleDay, total: n.cycle, color: 'var(--primary)', big: String(n.cycleDay), label: `giorno del ciclo (~${n.cycle})` }),
    h('div', { class: 'muted small' }, 'Prossime mestruazioni (stima)'),
    h('div', { class: 'hero-next', style: { marginTop: '2px' } }, fmtDay(n.next)),
    h('div', { class: 'muted small' }, toNext >= 0 ? relDays(fromKey(n.next)) : ''),
    st.settings.showFertile && diffDays(today, n.ovulation) >= -1
      ? h('p', { class: 'small', style: { marginTop: '10px', color: 'var(--fertile)' } }, `Finestra fertile stimata: ${fmtShort(addKey(n.ovulation, -5))} – ${fmtShort(addKey(n.ovulation, 1))}`) : null,
    n.samples < 3 ? h('p', { class: 'muted tiny', style: { marginTop: '8px' } }, 'Stima basata su pochi cicli: diventerà più precisa col tempo. Non è un metodo contraccettivo.') : null);
}

function weekStrip(st) {
  const preds = predictions(st, 14);
  const today = new Date();
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  return h('div', { class: 'card' },
    h('div', { class: 'week' }, Array.from({ length: 7 }, (_, i) => {
      const d = addDays(monday, i); const k = dayKey(d);
      const log = st.days[k] || {}; const p = preds[k] || {};
      const cls = ['n'];
      const evs = st.ringEvents.filter((e) => dayKey(e.at) === k);
      let mark = '';
      if (evs.some((e) => e.type === 'insert') || p.plannedInsert || p.plannedChange) mark = '💍';
      else if (evs.some((e) => e.type === 'remove') || p.plannedRemove) mark = '⭕️';
      const num = h('div', { class: 'num ' + (['light', 'medium', 'heavy'].includes(log.flow) ? `bleed ${log.flow}` : log.flow === 'spotting' ? 'spot' : p.predBleed ? 'pred' : p.ovulation ? 'ovu' : p.fertile ? 'fertile' : '') }, d.getDate());
      num.classList.add(...cls);
      return h('button', { class: 'd' + (k === todayKey() ? ' today' : ''), onclick: () => openDay(k, { onSaved: render }) },
        h('span', {}, WD_SHORT[i]), num, h('span', { class: 'ring-mark' }, mark));
    })));
}

function todaySummary(st) {
  const d = st.days[todayKey()];
  const bits = [];
  if (d) {
    if (d.flow && d.flow !== 'none') bits.push('🩸 ' + FLOW_LABEL[d.flow]);
    if (d.symptoms && d.symptoms.length) bits.push(d.symptoms.slice(0, 3).join(', ') + (d.symptoms.length > 3 ? '…' : ''));
    if (d.moods && d.moods.length) bits.push(d.moods.join(', '));
    if (d.pain) bits.push(`dolore ${d.pain}/10`);
  }
  return h('button', { class: 'card row', style: { width: '100%', textAlign: 'left' }, onclick: () => openDay(todayKey(), { onSaved: render }) },
    h('div', { style: { flex: 1 } },
      h('h3', {}, d ? 'Il tuo diario di oggi' : 'Come stai oggi?'),
      h('p', { class: 'muted small' }, bits.length ? bits.join(' · ') : 'Sanguinamento, sintomi, umore, note…')),
    h('span', { class: 'btn small' }, d ? 'Modifica' : 'Registra'));
}

function tips(st) {
  const out = [];
  const r = st.settings.ring;
  if (st.settings.method === 'ring' && typeof r.ringsLeft === 'number' && r.ringsLeft <= r.refillAt) {
    out.push(h('div', { class: 'alert info' }, h('b', {}, r.ringsLeft === 0 ? 'Anelli finiti. ' : `Ti ${r.ringsLeft === 1 ? 'resta 1 anello' : `restano ${r.ringsLeft} anelli`}. `), 'Ricordati di chiedere la ricetta e passare in farmacia.'));
  }
  const last = st.lastBackup ? new Date(st.lastBackup) : null;
  const daysLogged = Object.keys(st.days).length + st.ringEvents.length;
  if (daysLogged > 10 && (!last || Date.now() - last > 30 * 86400000)) {
    out.push(h('button', { class: 'alert info', style: { width: '100%', textAlign: 'left' }, onclick: () => go('settings') },
      h('b', {}, 'Fai un backup. '), 'I dati sono solo su questo telefono: esportali ogni tanto (Altro → Backup).'));
  }
  return out;
}

function today() {
  const st = store.get();
  const now = new Date();
  const method = st.settings.method;
  const nextUp = method === 'ring' ? upcomingRingEvents(st, 3) : [];
  return h('div', {},
    h('div', { class: 'hello' }, greeting(st.profile.name)),
    h('h1', { class: 'title' }, fmtDay(now)),
    method === 'ring' ? ringHero(st) : method === 'none' ? naturalHero(st) : h('div', { class: 'card' }, h('h3', {}, 'Diario'), h('p', { class: 'muted small' }, 'Con il tuo metodo le previsioni sono disattivate: registra sanguinamenti e sintomi per avere un quadro chiaro da mostrare al medico.')),
    tips(st),
    h('div', { class: 'section-title' }, 'Questa settimana'),
    weekStrip(st),
    h('div', { style: { height: '12px' } }),
    todaySummary(st),
    nextUp.length ? [
      h('div', { class: 'section-title' }, 'Prossimi appuntamenti con l\'anello'),
      h('div', { class: 'list' }, nextUp.map((e) => h('div', { class: 'item' },
        h('span', { class: 'ico' }, e.type === 'remove' ? '⭕️' : '💍'),
        h('span', { class: 'txt' },
          h('div', { class: 't' }, e.type === 'remove' ? 'Togli l\'anello' : e.type === 'insert' ? 'Inserisci un anello nuovo' : 'Cambia anello'),
          h('div', { class: 's' }, `${fmtDay(e.at)} alle ${fmtTime(e.at)}`)),
        h('span', { class: 'muted small' }, relDays(e.at))))),
    ] : null,
    method === 'ring' ? h('p', { class: 'muted tiny', style: { margin: '18px 6px 0', lineHeight: 1.5 } },
      'Durante la settimana di pausa il sanguinamento è "da sospensione" (non una mestruazione vera): di solito arriva 2–3 giorni dopo aver tolto l\'anello e può essere scarso o assente. Piccole perdite durante le settimane con l\'anello sono frequenti, soprattutto all\'inizio: annotale, sono utili al medico.') : null,
  );
}

// ---------------------------------------------------------------- ONBOARDING
function onboarding() {
  const st = store.get();
  const draft = { name: st.profile.name || '', method: 'ring', ringState: 'in', at: new Date(), mode: 'standard', reminderTime: '20:00', lastPeriod: '', cycle: 28 };
  let step = 0;
  const box = h('div', { class: 'onb' });

  const choice = (sel, val, em, t, sub, onPick) => h('button', { class: 'choice', 'aria-pressed': String(sel === val), onclick: () => { onPick(val); draw(); } },
    h('span', { class: 'em' }, em), h('span', {}, h('div', { class: 't' }, t), sub ? h('div', { class: 's' }, sub) : null));

  const steps = () => h('div', { class: 'steps' }, [0, 1, 2, 3].map((i) => h('i', { class: i <= step ? 'on' : '' })));

  function draw() {
    let content;
    if (step === 0) {
      const name = h('input', { class: 'field', placeholder: 'Il tuo nome (facoltativo)', value: draft.name, autocomplete: 'given-name' });
      name.addEventListener('input', () => { draft.name = name.value.trim(); });
      content = [
        h('img', { src: 'icon-192.png', class: 'logo', alt: '' }),
        h('h1', {}, 'Ciao! Questa è Ciclica.'),
        h('p', { class: 'muted' }, 'Un diario del ciclo costruito attorno a te e al tuo metodo contraccettivo. Niente account, niente pubblicità: i dati restano solo su questo iPhone.'),
        name,
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => { step = 1; draw(); } }, 'Iniziamo'),
        h('button', { class: 'btn ghost', onclick: importFromOnboarding }, 'Ho un backup da ripristinare'),
      ];
    } else if (step === 1) {
      content = [
        steps(),
        h('h1', {}, 'Che metodo usi?'),
        h('p', { class: 'muted' }, 'L\'app si adatta: con un metodo ormonale non ci sono ovulazione né "finestra fertile" da prevedere.'),
        choice(draft.method, 'ring', '💍', 'Anello vaginale', 'NuvaRing, Circlet, Ornibel e simili', (v) => { draft.method = v; }),
        choice(draft.method, 'none', '🌙', 'Nessun metodo ormonale', 'Ciclo naturale, preservativo, spirale al rame', (v) => { draft.method = v; }),
        choice(draft.method, 'other', '📝', 'Altro metodo ormonale', 'Pillola, cerotto, spirale ormonale, impianto: solo diario', (v) => { draft.method = v; }),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => { step = 2; draw(); } }, 'Continua'),
        h('button', { class: 'btn ghost', onclick: () => { step = 0; draw(); } }, 'Indietro'),
      ];
    } else if (step === 2 && draft.method === 'ring') {
      const at = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(draft.at), max: toLocalInput(new Date()) });
      at.addEventListener('change', () => { draft.at = new Date(at.value); });
      const time = h('input', { type: 'time', class: 'field', value: draft.reminderTime });
      time.addEventListener('change', () => { draft.reminderTime = time.value; });
      content = [
        steps(),
        h('h1', {}, 'Il tuo anello'),
        h('label', { class: 'lbl' }, 'In questo momento…'),
        choice(draft.ringState, 'in', '💍', 'L\'anello è inserito', null, (v) => { draft.ringState = v; }),
        choice(draft.ringState, 'break', '⭕️', 'Sono nella settimana di pausa', null, (v) => { draft.ringState = v; }),
        choice(draft.ringState, 'unknown', '🤷‍♀️', 'Lo registro più tardi', null, (v) => { draft.ringState = v; }),
        draft.ringState !== 'unknown' ? h('div', {}, h('label', { class: 'lbl' }, draft.ringState === 'in' ? 'Quando l\'hai inserito?' : 'Quando l\'hai tolto?'), at,
          h('p', { class: 'muted tiny', style: { marginTop: '6px' } }, 'Se non ricordi l\'ora esatta va bene un\'ora indicativa: la puoi modificare dopo.')) : null,
        h('label', { class: 'lbl', style: { marginTop: '6px' } }, 'Schema'),
        h('div', { class: 'seg-ctl' },
          h('button', { 'aria-pressed': String(draft.mode === 'standard'), onclick: () => { draft.mode = 'standard'; draw(); } }, '3 settimane + 1 pausa'),
          h('button', { 'aria-pressed': String(draft.mode === 'continuous'), onclick: () => { draft.mode = 'continuous'; draw(); } }, 'Continuo (no pausa)')),
        draft.mode === 'continuous' ? h('p', { class: 'muted tiny' }, 'Dopo 3 settimane si toglie l\'anello e se ne mette subito uno nuovo. Usalo solo se te l\'ha indicato il medico.') : null,
        h('div', {}, h('label', { class: 'lbl' }, 'Orario preferito per i promemoria'), time),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => { step = 3; draw(); } }, 'Continua'),
        h('button', { class: 'btn ghost', onclick: () => { step = 1; draw(); } }, 'Indietro'),
      ];
    } else if (step === 2) {
      const lp = h('input', { type: 'date', class: 'field', value: draft.lastPeriod, max: todayKey() });
      lp.addEventListener('change', () => { draft.lastPeriod = lp.value; });
      const cyc = h('input', { type: 'number', class: 'field', value: draft.cycle, min: 18, max: 60, inputmode: 'numeric' });
      cyc.addEventListener('change', () => { draft.cycle = Math.min(60, Math.max(18, Number(cyc.value) || 28)); });
      content = [
        steps(),
        h('h1', {}, 'Il tuo ciclo'),
        draft.method === 'none' ? [
          h('div', {}, h('label', { class: 'lbl' }, 'Primo giorno delle ultime mestruazioni (facoltativo)'), lp),
          h('div', {}, h('label', { class: 'lbl' }, 'Durata tipica del ciclo, in giorni'), cyc),
        ] : h('p', { class: 'muted' }, 'Con questo metodo l\'app non fa previsioni: potrai registrare sanguinamenti, sintomi e umore e vedere le tendenze nel tempo.'),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => { step = 3; draw(); } }, 'Continua'),
        h('button', { class: 'btn ghost', onclick: () => { step = 1; draw(); } }, 'Indietro'),
      ];
    } else {
      content = [
        steps(),
        h('h1', {}, 'Due cose importanti'),
        h('div', { class: 'card' }, h('h3', {}, '🔒 Privacy'), h('p', { class: 'muted small' }, 'Tutto resta su questo telefono. Nessun server riceve i tuoi dati. Per non perderli, ogni tanto fai un backup da "Altro".')),
        h('div', { class: 'card' }, h('h3', {}, '⏰ Promemoria'), h('p', { class: 'muted small' }, draft.method === 'ring'
          ? 'Le web app non possono mandare notifiche programmate: per i promemoria dell\'anello l\'app crea gli eventi nel Calendario di iPhone, con avviso. Lo trovi in "Altro → Promemoria".'
          : 'Puoi aggiungere i tuoi promemoria nel Calendario di iPhone.')),
        h('div', { class: 'card' }, h('h3', {}, '🩺 Non è un dispositivo medico'), h('p', { class: 'muted small' }, 'Le indicazioni sull\'anello riprendono il foglietto illustrativo, ma per dubbi vale sempre il parere di medico o farmacista.')),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: finish }, 'Inizia a usare Ciclica'),
        h('button', { class: 'btn ghost', onclick: () => { step = 2; draw(); } }, 'Indietro'),
      ];
    }
    box.replaceChildren(...[content].flat(Infinity).filter(Boolean));
    window.scrollTo(0, 0);
  }

  function finish() {
    store.update((s) => {
      s.profile.name = draft.name;
      s.settings.method = draft.method;
      s.settings.reminderTime = draft.reminderTime;
      s.settings.ring.mode = draft.mode;
      s.settings.typicalCycle = draft.cycle;
      s.methodHistory.push({ method: draft.method, from: todayKey() });
      if (draft.method === 'ring' && draft.ringState !== 'unknown' && !isNaN(draft.at)) {
        s.ringEvents.push({ id: store.uid(), type: draft.ringState === 'in' ? 'insert' : 'remove', at: new Date(draft.at).toISOString() });
      }
      if (draft.method === 'none' && draft.lastPeriod) {
        s.days[draft.lastPeriod] = { ...(s.days[draft.lastPeriod] || {}), flow: 'medium' };
      }
      s.setupDone = true;
    });
    store.requestPersistence();
    current = 'today';
    render();
  }

  function importFromOnboarding() {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      try { store.importJSON(await input.files[0].text()); toast('Backup ripristinato'); render(); }
      catch (e) { toast(e.message || 'Impossibile leggere il file'); }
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

// aggiorna "Oggi" quando si torna sull'app (es. il giorno dopo)
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (Date.now() - hiddenAt > 60000) checkLock();
  if (!document.getElementById('sheet-root').children.length) render();
});
setInterval(() => { if (current === 'today' && !document.hidden && !document.getElementById('sheet-root').children.length) render(); }, 60000);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
}
