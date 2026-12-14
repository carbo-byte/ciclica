// Fogli per registrare la giornata e gli eventi del metodo contraccettivo.
import * as store from './store.js';
import { h, sheet, sheetHead, toast, undoToast, haptic } from './ui.js';
import { fmtDay, fmtTime, dayKey, fromKey, todayKey, withTime } from './dates.js';
import { METHODS, eventTypes, eventName, cfgOf } from './methods.js';
import { reminderPlan, openIcs, openEventsIcs } from './ics.js';
import { icon, EVENT_ICON, SYMPTOM_ICON, MOOD_ICON } from './icons.js';

export const FLOWS = [
  { id: 'none', label: 'Niente', drops: 0 },
  { id: 'spotting', label: 'Spotting', drops: -1 },
  { id: 'light', label: 'Leggero', drops: 1 },
  { id: 'medium', label: 'Medio', drops: 2 },
  { id: 'heavy', label: 'Abbond.', drops: 3 },
];
export const FLOW_LABEL = { spotting: 'Spotting', light: 'Leggero', medium: 'Medio', heavy: 'Abbondante' };

export const SYMPTOMS = [
  'Crampi', 'Mal di testa', 'Emicrania', 'Seno dolente', 'Gonfiore', 'Mal di schiena', 'Nausea', 'Acne',
  'Stanchezza', 'Insonnia', 'Fame/voglie', 'Intestino irregolare', 'Libido bassa', 'Libido alta',
  'Perdite', 'Secchezza vaginale', 'Prurito/irritazione', 'Fastidio anello', 'Dolore nei rapporti', 'Vertigini',
];
export const MOODS = ['Serena', 'Felice', 'Energica', 'Sensibile', 'Irritabile', 'Ansiosa', 'Triste', 'Sbalzi d\'umore', 'Stressata', 'Apatica'];
export const MEDS = ['Ibuprofene', 'Paracetamolo', 'Ketoprofene', 'Antispastico'];
export const SEX = [{ id: '', label: 'No' }, { id: 'protected', label: 'Protetto' }, { id: 'unprotected', label: 'Non protetto' }];

export function eventLabel(e) {
  return eventName(e.method, e.type, !!e.planned && new Date(e.at) > new Date());
}

// Classe CSS del segno nel calendario per ogni tipo di evento
export const MARK = { insert: 'ins', pack: 'ins', dose: 'ins', change: 'chg', remove: 'rem', break: 'rem', out: 'warn', back: 'chg', pill: 'pill' };

function drops(n) {
  if (n === 0) return h('div', { class: 'drops faint' }, icon('close', 'xs'));
  if (n < 0) return h('div', { class: 'drops' }, icon('drop', 'xs'));
  return h('div', { class: 'drops' }, Array.from({ length: n }, () => icon('dropFill', 'xs')));
}

// Griglia di scelte con icona (sintomi, umori, farmaci, rapporti)
function iconGrid(list, selected, { kind, iconOf, multi = true, onChange }) {
  const box = h('div', { class: 'symgrid' });
  const make = (it) => {
    const id = typeof it === 'string' ? it : it.id;
    const label = typeof it === 'string' ? it : it.label;
    const isOn = () => (multi ? selected.includes(id) : selected[0] === id);
    return h('button', {
      class: 'sym ' + kind, 'aria-pressed': String(isOn()),
      onclick: (e) => {
        haptic();
        if (multi) { const i = selected.indexOf(id); if (i >= 0) selected.splice(i, 1); else selected.push(id); }
        else { const was = selected[0] === id; selected.length = 0; if (!was) selected.push(id); box.querySelectorAll('.sym').forEach((x) => x.setAttribute('aria-pressed', 'false')); }
        e.currentTarget.setAttribute('aria-pressed', String(isOn()));
        onChange && onChange();
      },
    }, icon(iconOf(id), ''), label);
  };
  for (const it of list) box.append(make(it));
  box.make = make;
  return box;
}

function radio(box, btn) {
  box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  btn.setAttribute('aria-pressed', 'true');
}

const SEX_OPTS = [{ id: 'protected', label: 'Protetto' }, { id: 'unprotected', label: 'Non protetto' }];

// ---------------- Diario della giornata ----------------
export function openDay(key = todayKey(), { onSaved } = {}) {
  const st = store.get();
  const d = structuredClone(store.getDay(key));
  d.symptoms = d.symptoms || []; d.moods = d.moods || []; d.meds = d.meds || [];
  const base = SYMPTOMS.filter((x) => x !== 'Fastidio anello' || st.settings.method === 'ring');
  const symptomList = [...base, ...st.customSymptoms.filter((x) => !SYMPTOMS.includes(x))];
  const isToday = key === todayKey();
  const sexSel = d.sex ? [d.sex] : [];
  const before = JSON.stringify(store.getDay(key));
  let note = null; let saved = false;

  // Salva il diario. Chiamato da "Salva" o chiudendo il foglio (nessuna modifica va persa).
  const commit = (auto) => {
    if (saved) return;
    saved = true;
    d.note = note ? note.value.trim() : d.note;
    d.sex = sexSel[0] || '';
    if (!d.sex) delete d.sex;
    if (!d.pain) delete d.pain;
    const snap = store.snapshot();
    store.setDay(key, d);
    if (JSON.stringify(store.getDay(key)) === before) { if (!auto) toast('Nessuna modifica'); return; }
    undoToast(auto ? 'Diario salvato' : 'Salvato', snap, onSaved, { luna: 'felice', ic: 'checkCircle' });
    onSaved && onSaved();
  };

  sheet((s) => {
    const flowBox = h('div', { class: 'flowpick' }, FLOWS.map((f) => h('button', {
      'aria-pressed': String((d.flow || 'none') === f.id),
      onclick: (e) => { haptic(); d.flow = f.id; radio(flowBox, e.currentTarget); },
    }, drops(f.drops), f.label)));

    const painBox = h('div', { class: 'painbar' }, Array.from({ length: 11 }, (_, i) => h('button', {
      'aria-pressed': String((d.pain || 0) === i),
      onclick: (e) => { haptic(); d.pain = i; radio(painBox, e.currentTarget); },
    }, i)));
    painBox.setAttribute('aria-label', 'Dolore da 0 a 10');

    const symBox = iconGrid(symptomList, d.symptoms, { kind: 'symptom', iconOf: (x) => SYMPTOM_ICON[x] || 'bolt' });
    // nuovo sintomo: campo in linea, senza uscire dal foglio
    const addBtn = h('button', { class: 'sym', onclick: () => { addRow.hidden = false; addBtn.hidden = true; addIn.focus(); } }, icon('plus'), 'Altro');
    const addIn = h('input', { class: 'field', placeholder: 'Nome del sintomo', 'aria-label': 'Nome del nuovo sintomo', maxlength: 30, enterkeyhint: 'done' });
    const addCustom = () => {
      const name = addIn.value.trim();
      if (!name) { addRow.hidden = true; addBtn.hidden = false; return; }
      store.update((x) => { if (!x.customSymptoms.includes(name)) x.customSymptoms.push(name); });
      if (!d.symptoms.includes(name)) d.symptoms.push(name);
      if (![...symBox.querySelectorAll('.sym')].some((b) => b.textContent === name)) symBox.insertBefore(symBox.make(name), addBtn);
      addIn.value = ''; addRow.hidden = true; addBtn.hidden = false; haptic();
    };
    addIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } });
    const addRow = h('div', { class: 'add-row', hidden: true }, addIn, h('button', { class: 'btn small', onclick: addCustom }, 'Aggiungi'));
    symBox.append(addBtn);

    // rapporti: scelta singola, controllo a pillola
    const sexBox = h('div', { class: 'seg-ctl pill', role: 'group', 'aria-label': 'Rapporti' }, [{ id: '', label: 'No' }, ...SEX_OPTS].map((o) => h('button', {
      'aria-pressed': String((sexSel[0] || '') === o.id),
      onclick: (e) => { haptic(); sexSel.length = 0; if (o.id) sexSel.push(o.id); radio(sexBox, e.currentTarget); },
    }, o.label)));
    note = h('textarea', { rows: 3, placeholder: 'Scrivi qualcosa…', 'aria-label': 'Note' });
    note.value = d.note || '';

    const save = () => { commit(false); s.close(); };

    const sub = (ic, t, color) => h('div', { class: 'sub', style: color ? { color } : null }, icon(ic), t);
    return h('div', {},
      sheetHead(isToday ? 'Oggi' : fmtDay(key), s.close),
      sub('drop', 'Ciclo', 'var(--period-ink)'), flowBox,
      sub('smile', 'Umore', 'var(--warn-ink)'), iconGrid(MOODS, d.moods, { kind: 'mood', iconOf: (x) => MOOD_ICON[x] }),
      sub('heart', 'Rapporti', 'var(--brand-ink)'), sexBox,
      sub('bolt', 'Sintomi', 'var(--fertile-ink)'), symBox, addRow,
      sub('gauge', 'Dolore'), painBox,
      sub('med', 'Farmaci', 'var(--method-ink)'), iconGrid(MEDS, d.meds, { kind: 'medi', iconOf: () => 'med' }),
      sub('note', 'Note'), note,
      // Salva sempre raggiungibile, anche a metà del foglio
      h('div', { class: 'sheet-foot' }, h('button', { class: 'btn', onclick: save }, icon('check'), 'Salva')),
    );
  }, { onClose: () => commit(true) });
}

// ---------------- Evento del metodo: registrato (passato) o pianificato (futuro) ----------------
// opts: {key, type, at, event (per modificare), onDone}
export function openEvent({ key = todayKey(), type = null, at = null, event = null, onDone } = {}) {
  const st = store.get();
  const method = event ? event.method : st.settings.method;
  const m = METHODS[method];
  const draft = {
    type: event ? event.type : type,
    date: event ? dayKey(event.at) : key,
    time: fmtTime(event ? event.at : at || defaultTimeFor(key)),
    remind: event ? !event.reminded : true,
  };

  sheet((s) => {
    const body = h('div', { class: 'stack' });
    const when = () => { const d = fromKey(draft.date); const [hh, mm] = draft.time.split(':').map(Number); d.setHours(hh, mm, 0, 0); return d; };
    const draw = () => {
      const at = when();
      const future = at > new Date(Date.now() + 60000);
      const types = eventTypes(method, future);
      if (draft.type && !types.includes(draft.type)) types.push(draft.type);
      if (!draft.type) draft.type = types[0];

      const dateIn = h('input', { type: 'date', class: 'field', value: draft.date });
      dateIn.addEventListener('change', () => { if (dateIn.value) { draft.date = dateIn.value; draw(); } });
      const timeIn = h('input', { type: 'time', class: 'field', value: draft.time });
      timeIn.addEventListener('change', () => { if (timeIn.value) { draft.time = timeIn.value; draw(); } });

      const toggle = h('input', { type: 'checkbox', class: 'switch', checked: draft.remind });
      toggle.addEventListener('change', () => { draft.remind = toggle.checked; });

      const save = () => {
        const at2 = when();
        if (isNaN(at2)) { toast('Data non valida'); return; }
        const fut = at2 > new Date(Date.now() + 60000);
        const snap = store.snapshot();
        let saved;
        if (event) {
          store.patchEvent(event.id, { type: draft.type, at: at2, planned: fut ? true : false });
          saved = store.get().events.find((e) => e.id === event.id);
        } else {
          saved = store.addEvent(draft.type, at2, method, { planned: fut });
          if (!fut && (['insert', 'pack'].includes(draft.type) || (draft.type === 'change' && m.kind === 'device'))) {
            store.update((x) => { const n = x.settings.supply[method]; if (typeof n === 'number' && n > 0) x.settings.supply[method] = n - 1; });
          }
        }
        haptic(); s.close();
        onDone && onDone();
        if (fut && draft.remind) {
          store.patchEvent(saved.id, { reminded: true });
          toast('Salvato. Aggiungi l\'avviso al Calendario');
          setTimeout(() => openEventsIcs(store.get(), [saved]).catch(() => toast('Impossibile creare l\'avviso')), 300);
        } else undoToast(event ? 'Modificato' : fut ? `Pianificato: ${fmtDay(at2)}, ${fmtTime(at2)}` : `${eventName(method, draft.type)}: registrato`, snap, onDone, { luna: fut ? null : 'felice', ic: 'checkCircle' });
      };

      body.replaceChildren(...[
        sheetHead(event ? 'Modifica evento' : future ? 'Pianifica' : 'Registra', s.close),
        h('div', { class: 'typegrid' }, types.map((t) => h('button', {
          class: 'typebtn', 'aria-pressed': String(draft.type === t),
          onclick: () => { draft.type = t; draw(); },
        }, h('span', { class: 'badge sm method' + (future ? ' planned' : '') }, icon(EVENT_ICON[t] || 'ring', 'sm')), eventName(method, t, future)))),
        h('div', { class: 'grid2' },
          h('div', {}, h('label', { class: 'lbl' }, 'Giorno'), dateIn),
          h('div', {}, h('label', { class: 'lbl' }, 'Ora'), timeIn)),
        future ? h('label', { class: 'card row', style: { padding: '14px 16px' } },
          h('span', { class: 'badge sm brand' }, icon('bell', 'sm')),
          h('span', { class: 'txt', style: { flex: 1 } }, h('div', { style: { fontWeight: 600 } }, 'Avviso nel Calendario'), h('div', { class: 'muted tiny' }, 'All\'ora indicata e un\'ora prima')),
          toggle) : null,
        draft.type === 'out' ? h('p', { class: 'muted small' }, `Sotto le ${cfgOf(st, method).outLimitHours} ore la protezione non si riduce.`) : null,
        h('button', { class: 'btn', onclick: save }, icon(future ? 'calendar' : 'check'), future ? 'Pianifica' : 'Registra'),
        event ? h('button', { class: 'btn danger', onclick: () => {
          const snap = store.snapshot();
          s.close();
          store.removeEvent(event.id); onDone && onDone();
          undoToast(`Eliminato: ${eventLabel(event).toLowerCase()}`, snap, onDone, { ic: 'trash' });
        } }, icon('trash'), 'Elimina evento') : null,
      ].filter(Boolean));
    };
    draw();
    return body;
  });
}

function defaultTimeFor(key) {
  if (key === todayKey()) return new Date();
  return withTime(fromKey(key), store.get().settings.reminderTime || '20:00');
}

// Registrazione rapida "adesso" (pulsanti della schermata Oggi)
export function logNow(type, onDone) {
  const st = store.get();
  const method = st.settings.method;
  const m = METHODS[method];
  const snap = store.snapshot();
  const at = new Date();
  store.addEvent(type, at, method);
  if (['insert', 'pack'].includes(type) || (type === 'change' && m.kind === 'device')) {
    store.update((x) => { const n = x.settings.supply[method]; if (typeof n === 'number' && n > 0) x.settings.supply[method] = n - 1; });
  }
  haptic();
  onDone && onDone();
  undoToast(`${eventName(method, type)} alle ${fmtTime(at)}`, snap, onDone, { luna: 'felice', ic: 'checkCircle' });
}

// Conferma di un evento pianificato già scaduto
export function confirmPlanned(e, done, onDone) {
  const snap = store.snapshot();
  if (done) store.patchEvent(e.id, { planned: false });
  else store.removeEvent(e.id);
  onDone && onDone();
  undoToast(done ? 'Confermato' : 'Tolto dal piano', snap, onDone, { luna: done ? 'felice' : null, ic: 'checkCircle' });
}

// Avviso per l'evento previsto o pianificato
export function remindEvent(e, onDone) {
  const st = store.get();
  let ev = e;
  if (!e.id || !st.events.some((x) => x.id === e.id)) ev = store.addEvent(e.type, e.at, st.settings.method, { planned: true });
  store.patchEvent(ev.id, { reminded: true });
  onDone && onDone();
  openEventsIcs(store.get(), [store.get().events.find((x) => x.id === ev.id)]).catch(() => toast('Impossibile creare l\'avviso'));
}

// Tutti i prossimi promemoria in una volta
export function offerReminders() {
  const st = store.get();
  const plan = reminderPlan(st, { months: 2 });
  const shown = plan.filter((p) => p.kind !== 'daily').slice(0, 4);
  if (!plan.length) return;
  sheet((s) => h('div', { class: 'stack' },
    sheetHead('Promemoria', s.close),
    h('div', { class: 'list' },
      plan.some((p) => p.kind === 'daily') ? h('div', { class: 'item' }, h('span', { class: 'badge sm method' }, icon('pill', 'sm')), h('span', { class: 'txt' }, h('div', { class: 't' }, 'Prendi la pillola'), h('div', { class: 's' }, `Ogni giorno alle ${st.settings.reminderTime}`))) : null,
      shown.map((p) => h('div', { class: 'item' },
        h('span', { class: 'badge sm ' + (p.kind === 'period' ? 'period' : 'method') }, icon(p.kind === 'period' ? 'drop' : EVENT_ICON[p.type] || 'calendar', 'sm')),
        h('span', { class: 'txt' },
          h('div', { class: 't' }, p.title),
          h('div', { class: 's' }, p.kind === 'period' ? `Da ${fmtDay(p.at)}` : `${fmtDay(p.at)}, ${fmtTime(p.at)}`))))),
    h('button', { class: 'btn', onclick: () => { s.close(); openIcs(st, { months: 2 }).catch(() => toast('Impossibile creare il file')); } }, icon('calendar'), 'Aggiungi al Calendario'),
    h('button', { class: 'btn ghost', onclick: s.close }, 'Non ora'),
  ));
}

export function openEditEvent(e, onDone) { openEvent({ event: e, onDone }); }
