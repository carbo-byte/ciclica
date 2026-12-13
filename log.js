// Fogli (bottom sheet) per registrare la giornata e gli eventi dell'anello.
import * as store from './store.js';
import { h, sheet, sheetHead, toast, confirmSheet, haptic } from './ui.js';
import { fmtDay, fmtTime, toLocalInput, dayKey, fromKey, todayKey } from './dates.js';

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
export const SEX = [
  { id: '', label: 'No' },
  { id: 'protected', label: 'Protetto' },
  { id: 'unprotected', label: 'Non protetto' },
];

export const RING_LABEL = {
  insert: 'Anello inserito', remove: 'Anello tolto', out: 'Anello uscito/tolto', back: 'Anello rimesso',
};
export const RING_ICON = { insert: '💍', remove: '⭕️', out: '⚠️', back: '↩️' };

function drops(n) {
  if (n === 0) return h('div', { class: 'drops' }, h('span', { class: 'muted' }, '–'));
  if (n < 0) return h('div', { class: 'drops' }, h('i', { class: 'drop ring-o' }));
  return h('div', { class: 'drops' }, Array.from({ length: n }, () => h('i', { class: 'drop' })));
}

function toggleChips(list, selected, onToggle, cls = '') {
  return h('div', { class: 'chips' }, list.map((label) => h('button', {
    class: 'chip ' + cls, 'aria-pressed': String(selected.includes(label)),
    onclick: (e) => { haptic(); const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); onToggle(label, on); },
  }, label)));
}

// ---------------- Diario della giornata ----------------
export function openDay(key = todayKey(), { onSaved } = {}) {
  const st = store.get();
  const d = structuredClone(store.getDay(key));
  d.symptoms = d.symptoms || []; d.moods = d.moods || []; d.meds = d.meds || [];
  const symptomList = [...SYMPTOMS, ...st.customSymptoms.filter((s) => !SYMPTOMS.includes(s))];
  const isToday = key === todayKey();

  const toggleIn = (arr, label, on) => { const i = arr.indexOf(label); if (on && i < 0) arr.push(label); if (!on && i >= 0) arr.splice(i, 1); };

  sheet((s) => {
    const flowBox = h('div', { class: 'flowpick' }, FLOWS.map((f) => h('button', {
      'aria-pressed': String((d.flow || 'none') === f.id),
      onclick: (e) => { haptic(); d.flow = f.id; flowBox.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); },
    }, drops(f.drops), f.label)));

    const painBox = h('div', { class: 'painbar' }, Array.from({ length: 11 }, (_, i) => h('button', {
      'aria-pressed': String((d.pain || 0) === i),
      onclick: (e) => { haptic(); d.pain = i; painBox.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); },
    }, i)));

    const sexBox = h('div', { class: 'seg-ctl' }, SEX.map((x) => h('button', {
      'aria-pressed': String((d.sex || '') === x.id),
      onclick: (e) => { d.sex = x.id; sexBox.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); },
    }, x.label)));

    const symBox = toggleChips(symptomList, d.symptoms, (l, on) => toggleIn(d.symptoms, l, on));
    const addSym = h('button', { class: 'chip add', onclick: () => {
      const name = (prompt('Nome del sintomo da aggiungere') || '').trim();
      if (!name) return;
      store.update((x) => { if (!x.customSymptoms.includes(name)) x.customSymptoms.push(name); });
      if (!d.symptoms.includes(name)) d.symptoms.push(name);
      symBox.append(h('button', { class: 'chip', 'aria-pressed': 'true', onclick: (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); toggleIn(d.symptoms, name, on); } }, name));
    } }, '+ Altro');
    symBox.append(addSym);

    const note = h('textarea', { rows: 3, placeholder: 'Come ti senti? Qualcosa da ricordare per il medico?' });
    note.value = d.note || '';

    const ringBox = h('div');
    const drawRing = () => {
      ringBox.replaceChildren(ringEventsForDay(key, () => { drawRing(); onSaved && onSaved(); }));
    };
    drawRing();

    const save = () => {
      d.note = note.value.trim();
      if (!d.sex) delete d.sex;
      if (!d.pain) delete d.pain;
      store.setDay(key, d);
      s.close();
      toast('Salvato');
      onSaved && onSaved();
    };

    return h('div', {},
      sheetHead(isToday ? 'Oggi' : fmtDay(key), s.close, h('button', { class: 'btn small', onclick: save }, 'Salva')),
      h('div', { class: 'sub' }, 'Sanguinamento'), flowBox,
      h('div', { class: 'sub' }, 'Sintomi'), symBox,
      h('div', { class: 'sub' }, 'Umore'), toggleChips(MOODS, d.moods, (l, on) => toggleIn(d.moods, l, on)),
      h('div', { class: 'sub' }, 'Dolore (0–10)'), painBox,
      h('div', { class: 'sub' }, 'Antidolorifici'), toggleChips(MEDS, d.meds, (l, on) => toggleIn(d.meds, l, on)),
      h('div', { class: 'sub' }, 'Rapporti'), sexBox,
      h('div', { class: 'sub' }, 'Note'), note,
      st.settings.method === 'ring' ? [h('div', { class: 'sub' }, 'Anello in questo giorno'), ringBox] : null,
      h('div', { style: { height: '16px' } }),
      h('button', { class: 'btn', onclick: save }, 'Salva'),
    );
  });
}

function ringEventsForDay(key, refresh) {
  const evs = store.get().ringEvents.filter((e) => dayKey(e.at) === key);
  return h('div', { class: 'stack' },
    evs.length ? h('div', { class: 'list' }, evs.map((e) => h('button', { class: 'item', onclick: () => openEditEvent(e, refresh) },
      h('span', { class: 'ico' }, RING_ICON[e.type]),
      h('span', { class: 'txt' }, h('div', { class: 't' }, RING_LABEL[e.type]), h('div', { class: 's' }, 'alle ' + fmtTime(e.at))),
      h('span', { class: 'chev' }, '›')))) : h('p', { class: 'muted small' }, 'Nessun evento registrato.'),
    h('div', { class: 'grid2' },
      h('button', { class: 'btn secondary small', onclick: () => openRingAction('insert', { defaultAt: atNoonIfPast(key), onDone: refresh }) }, '+ Inserito'),
      h('button', { class: 'btn secondary small', onclick: () => openRingAction('remove', { defaultAt: atNoonIfPast(key), onDone: refresh }) }, '+ Tolto')),
  );
}

function atNoonIfPast(key) {
  if (key === todayKey()) return new Date();
  const d = fromKey(key);
  const t = store.get().settings.reminderTime || '20:00';
  const [hh, mm] = t.split(':').map(Number);
  d.setHours(hh, mm, 0, 0);
  return d;
}

// ---------------- Azioni anello ----------------
const ACTION_TEXT = {
  insert: { title: 'Nuovo anello inserito', q: 'Quando l\'hai inserito?', btn: 'Registra inserimento' },
  remove: { title: 'Anello tolto', q: 'Quando l\'hai tolto?', btn: 'Registra rimozione' },
  out: { title: 'Anello fuori', q: 'Da quando è fuori?', btn: 'Avvia il conteggio' },
  back: { title: 'Anello rimesso', q: 'Quando l\'hai rimesso?', btn: 'Registra' },
  change: { title: 'Anello cambiato', q: 'Quando hai messo quello nuovo?', btn: 'Registra cambio' },
};

export function openRingAction(type, { defaultAt = new Date(), onDone } = {}) {
  const t = ACTION_TEXT[type];
  sheet((s) => {
    const input = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(defaultAt), max: toLocalInput(new Date(Date.now() + 60000)) });
    const info = type === 'out'
      ? h('div', { class: 'alert info' }, h('b', {}, 'Niente panico. '), 'Sciacqua l\'anello con acqua fredda o tiepida (non calda) e rimettilo appena puoi. Se resta fuori meno di ', store.get().settings.ring.outLimitHours, ' ore la protezione non si riduce, secondo il foglietto illustrativo.')
      : type === 'insert' ? h('p', { class: 'muted small' }, 'Se hai una confezione registrata, il contatore degli anelli scende di uno.')
      : null;
    const submit = () => {
      const at = new Date(input.value);
      if (isNaN(at)) { toast('Data non valida'); return; }
      if (at > new Date(Date.now() + 5 * 60000)) { toast('La data è nel futuro'); return; }
      if (type === 'change') {
        store.addRingEvent('insert', at);
      } else {
        store.addRingEvent(type, at);
      }
      if (type === 'insert' || type === 'change') {
        store.update((x) => { const r = x.settings.ring; if (typeof r.ringsLeft === 'number' && r.ringsLeft > 0) r.ringsLeft -= 1; });
      }
      haptic();
      s.close();
      toast(t.title + ' ✓');
      onDone && onDone();
    };
    return h('div', { class: 'stack' },
      sheetHead(t.title, s.close),
      info,
      h('div', {}, h('label', { class: 'lbl' }, t.q), input),
      h('div', { class: 'row' },
        quick('Adesso', () => { input.value = toLocalInput(new Date()); }),
        quick('1 h fa', () => { input.value = toLocalInput(new Date(Date.now() - 3600000)); }),
        quick('Ieri sera', () => { const d = new Date(); d.setDate(d.getDate() - 1); const [hh, mm] = (store.get().settings.reminderTime || '20:00').split(':'); d.setHours(+hh, +mm, 0, 0); input.value = toLocalInput(d); })),
      h('button', { class: 'btn ' + (type === 'insert' || type === 'change' ? 'ring' : ''), onclick: submit }, t.btn),
    );
  });
}

function quick(label, fn) {
  return h('button', { class: 'btn ghost small', style: { flex: 1 }, onclick: fn }, label);
}

export function openEditEvent(e, onDone) {
  sheet((s) => {
    const input = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(e.at) });
    return h('div', { class: 'stack' },
      sheetHead(RING_LABEL[e.type], s.close),
      h('div', {}, h('label', { class: 'lbl' }, 'Data e ora'), input),
      h('button', { class: 'btn', onclick: () => { store.editRingEvent(e.id, new Date(input.value)); s.close(); toast('Modificato'); onDone && onDone(); } }, 'Salva modifica'),
      h('button', { class: 'btn danger', onclick: async () => {
        s.close();
        if (await confirmSheet({ title: 'Eliminare questo evento?', text: `${RING_LABEL[e.type]} — ${fmtDay(e.at)} alle ${fmtTime(e.at)}`, ok: 'Elimina', danger: true })) {
          store.removeRingEvent(e.id); toast('Eliminato'); onDone && onDone();
        }
      } }, 'Elimina evento'),
    );
  });
}
