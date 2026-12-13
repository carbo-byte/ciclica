// Fogli per registrare la giornata e gli eventi del metodo contraccettivo.
import * as store from './store.js';
import { h, sheet, sheetHead, toast, confirmSheet, haptic } from './ui.js';
import { fmtDay, fmtTime, toLocalInput, dayKey, fromKey, todayKey, relDays } from './dates.js';
import { METHODS } from './methods.js';
import { reminderPlan, openIcs } from './ics.js';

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
  const m = METHODS[e.method];
  return (m && m.ev && m.ev[e.type]) || e.type;
}

// Classe CSS del segno nel calendario per ogni tipo di evento
export const MARK = { insert: 'ins', pack: 'ins', dose: 'ins', change: 'chg', remove: 'rem', break: 'rem', out: 'warn', back: 'chg', pill: 'pill' };

function drops(n) {
  if (n === 0) return h('div', { class: 'drops' }, h('span', { class: 'muted' }, '–'));
  if (n < 0) return h('div', { class: 'drops' }, h('i', { class: 'drop ring-o' }));
  return h('div', { class: 'drops' }, Array.from({ length: n }, () => h('i', { class: 'drop' })));
}

function toggleChips(list, selected, onToggle) {
  return h('div', { class: 'chips' }, list.map((label) => h('button', {
    class: 'chip', 'aria-pressed': String(selected.includes(label)),
    onclick: (e) => { haptic(); const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); onToggle(label, on); },
  }, label)));
}

function radio(box, btn) {
  box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  btn.setAttribute('aria-pressed', 'true');
}

// Pulsanti degli eventi disponibili per il metodo attuale
export function methodActions(method) {
  const m = METHODS[method];
  if (!m) return [];
  if (m.kind === 'device') {
    const list = [['insert', m.ev.insert], ['remove', m.ev.remove]];
    if (m.defaults.changeEvery) list.splice(1, 0, ['change', m.ev.change]);
    list.push(['out', m.ev.out], ['back', m.ev.back]);
    return list;
  }
  if (m.kind === 'pill') return [['pill', 'Pillola presa'], ['pack', 'Nuovo blister']];
  if (m.kind === 'interval') return [['dose', m.ev.dose]];
  return [];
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
      onclick: (e) => { haptic(); d.flow = f.id; radio(flowBox, e.currentTarget); },
    }, drops(f.drops), f.label)));

    const painBox = h('div', { class: 'painbar' }, Array.from({ length: 11 }, (_, i) => h('button', {
      'aria-pressed': String((d.pain || 0) === i),
      onclick: (e) => { haptic(); d.pain = i; radio(painBox, e.currentTarget); },
    }, i)));

    const sexBox = h('div', { class: 'seg-ctl' }, SEX.map((x) => h('button', {
      'aria-pressed': String((d.sex || '') === x.id),
      onclick: (e) => { d.sex = x.id; radio(sexBox, e.currentTarget); },
    }, x.label)));

    const symBox = toggleChips(symptomList, d.symptoms, (l, on) => toggleIn(d.symptoms, l, on));
    symBox.append(h('button', { class: 'chip add', onclick: () => {
      const name = (prompt('Nuovo sintomo') || '').trim();
      if (!name) return;
      store.update((x) => { if (!x.customSymptoms.includes(name)) x.customSymptoms.push(name); });
      if (!d.symptoms.includes(name)) d.symptoms.push(name);
      symBox.insertBefore(h('button', { class: 'chip', 'aria-pressed': 'true', onclick: (e) => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); toggleIn(d.symptoms, name, on); } }, name), symBox.lastChild);
    } }, '+ Altro'));

    const note = h('textarea', { rows: 3, placeholder: 'Note' });
    note.value = d.note || '';

    const evBox = h('div');
    const drawEv = () => evBox.replaceChildren(eventsForDay(key, () => { drawEv(); onSaved && onSaved(); }));
    drawEv();

    const save = () => {
      d.note = note.value.trim();
      if (!d.sex) delete d.sex;
      if (!d.pain) delete d.pain;
      store.setDay(key, d);
      s.close();
      toast('Salvato');
      onSaved && onSaved();
    };

    const hasMethod = METHODS[st.settings.method].kind !== 'none';
    return h('div', {},
      sheetHead(isToday ? 'Oggi' : fmtDay(key), s.close, h('button', { class: 'btn small', onclick: save }, 'Salva')),
      hasMethod ? [h('div', { class: 'sub', style: { marginTop: '4px' } }, METHODS[st.settings.method].label), evBox] : null,
      h('div', { class: 'sub' }, 'Sanguinamento'), flowBox,
      h('div', { class: 'sub' }, 'Sintomi'), symBox,
      h('div', { class: 'sub' }, 'Umore'), toggleChips(MOODS, d.moods, (l, on) => toggleIn(d.moods, l, on)),
      h('div', { class: 'sub' }, 'Dolore (0–10)'), painBox,
      h('div', { class: 'sub' }, 'Antidolorifici'), toggleChips(MEDS, d.meds, (l, on) => toggleIn(d.meds, l, on)),
      h('div', { class: 'sub' }, 'Rapporti'), sexBox,
      h('div', { class: 'sub' }, 'Note'), note,
      h('div', { style: { height: '16px' } }),
      h('button', { class: 'btn', onclick: save }, 'Salva'),
    );
  });
}

function eventsForDay(key, refresh) {
  const st = store.get();
  const evs = st.events.filter((e) => e.method === st.settings.method && dayKey(e.at) === key);
  const actions = methodActions(st.settings.method);
  return h('div', { class: 'stack', style: { gap: '10px' } },
    evs.length ? h('div', { class: 'list' }, evs.map((e) => h('button', { class: 'item', onclick: () => openEditEvent(e, refresh) },
      h('i', { class: 'mk ' + (MARK[e.type] || '') }),
      h('span', { class: 'txt' }, h('div', { class: 't' }, eventLabel(e)), h('div', { class: 's' }, fmtTime(e.at))),
      h('span', { class: 'chev' }, '›')))) : null,
    h('div', { class: 'chips' }, actions.map(([type, label]) => h('button', { class: 'chip', onclick: () => openAction(type, { defaultAt: defaultTimeFor(key), onDone: refresh }) }, '+ ' + label))),
  );
}

function defaultTimeFor(key) {
  if (key === todayKey()) return new Date();
  const d = fromKey(key);
  const [hh, mm] = (store.get().settings.reminderTime || '20:00').split(':').map(Number);
  d.setHours(hh, mm, 0, 0);
  return d;
}

// ---------------- Registrazione di un evento ----------------
export function openAction(type, { defaultAt = new Date(), onDone } = {}) {
  const st = store.get();
  const method = st.settings.method;
  const m = METHODS[method];
  const title = (m.ev && m.ev[type]) || (type === 'pill' ? 'Pillola presa' : type === 'pack' ? 'Nuovo blister' : type);

  // la pillola di oggi si registra con un tocco
  if (type === 'pill' && dayKey(defaultAt) === todayKey() && Date.now() - defaultAt < 60000) {
    store.addEvent('pill', new Date());
    haptic(); toast('Pillola registrata');
    onDone && onDone();
    return;
  }

  sheet((s) => {
    const input = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(defaultAt), max: toLocalInput(new Date(Date.now() + 60000)) });
    const outNote = type === 'out' && m.kind === 'device'
      ? h('p', { class: 'muted small' }, `Sotto le ${st.settings.methods?.[method]?.outLimitHours ?? m.defaults.outLimitHours} ore la protezione non si riduce.`) : null;
    const submit = () => {
      const at = new Date(input.value);
      if (isNaN(at)) { toast('Data non valida'); return; }
      if (at > new Date(Date.now() + 5 * 60000)) { toast('La data è nel futuro'); return; }
      store.addEvent(type, at);
      // scorte: anelli, cerotti, blister
      if (['insert', 'pack'].includes(type) || (type === 'change' && m.kind === 'device')) {
        store.update((x) => { const n = x.settings.supply[method]; if (typeof n === 'number' && n > 0) x.settings.supply[method] = n - 1; });
      }
      haptic(); s.close(); toast('Registrato');
      onDone && onDone();
      if (['insert', 'remove', 'change', 'pack', 'dose'].includes(type) && at > Date.now() - 3 * 86400000) setTimeout(() => offerReminders(), 350);
    };
    const quick = (label, fn) => h('button', { class: 'btn ghost small', style: { flex: 1 }, onclick: fn }, label);
    return h('div', { class: 'stack' },
      sheetHead(title, s.close),
      outNote,
      input,
      h('div', { class: 'row' },
        quick('Adesso', () => { input.value = toLocalInput(new Date()); }),
        quick('1 ora fa', () => { input.value = toLocalInput(new Date(Date.now() - 3600000)); }),
        quick('Ieri', () => { input.value = toLocalInput(new Date(defaultTimeFor(todayKey()).getTime() - 86400000)); })),
      h('button', { class: 'btn', onclick: submit }, 'Registra'),
    );
  });
}

// Dopo un evento: proposta di aggiungere i prossimi promemoria al Calendario
export function offerReminders() {
  const st = store.get();
  const plan = reminderPlan(st, { months: 2 });
  const shown = plan.filter((p) => p.kind !== 'daily').slice(0, 3);
  if (!plan.length) return;
  sheet((s) => h('div', { class: 'stack' },
    sheetHead('Promemoria', s.close),
    h('p', { class: 'muted small' }, 'Aggiungo al Calendario di iPhone, con avviso:'),
    h('div', { class: 'list' },
      plan.some((p) => p.kind === 'daily') ? h('div', { class: 'item' }, h('span', { class: 'txt' }, h('div', { class: 't' }, 'Prendi la pillola'), h('div', { class: 's' }, `Ogni giorno alle ${st.settings.reminderTime}`))) : null,
      shown.map((p) => h('div', { class: 'item' }, h('span', { class: 'txt' },
        h('div', { class: 't' }, p.title),
        h('div', { class: 's' }, p.kind === 'period' ? `Da ${fmtDay(p.at)} · avviso la sera prima` : `${fmtDay(p.at)}, ${fmtTime(p.at)} · ${relDays(p.at)}`))))),
    h('button', { class: 'btn', onclick: () => { s.close(); openIcs(st, { months: 2 }).catch(() => toast('Impossibile creare il file')); } }, 'Aggiungi al Calendario'),
    h('button', { class: 'btn ghost', onclick: s.close }, 'Non ora'),
  ));
}

export function openEditEvent(e, onDone) {
  sheet((s) => {
    const input = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(e.at) });
    return h('div', { class: 'stack' },
      sheetHead(eventLabel(e), s.close),
      input,
      h('button', { class: 'btn', onclick: () => { store.editEvent(e.id, new Date(input.value)); s.close(); toast('Modificato'); onDone && onDone(); } }, 'Salva'),
      h('button', { class: 'btn danger', onclick: async () => {
        s.close();
        if (await confirmSheet({ title: 'Eliminare l\'evento?', text: `${eventLabel(e)}, ${fmtDay(e.at)} ${fmtTime(e.at)}`, ok: 'Elimina', danger: true })) {
          store.removeEvent(e.id); toast('Eliminato'); onDone && onDone();
        }
      } }, 'Elimina'),
    );
  });
}

// Spostare a mano la data del prossimo evento (es. su indicazione del medico)
export function openReschedule(next, title, onDone) {
  const st = store.get();
  const evs = st.events.filter((e) => e.method === st.settings.method);
  const lastId = evs.length ? evs[evs.length - 1].id : null;
  sheet((s) => {
    const input = h('input', { type: 'datetime-local', class: 'field', value: toLocalInput(next) });
    return h('div', { class: 'stack' },
      sheetHead('Cambia data', s.close),
      h('p', { class: 'muted small' }, title),
      input,
      h('button', { class: 'btn', onclick: () => {
        const at = new Date(input.value);
        if (isNaN(at)) return;
        store.update((x) => { x.settings.nextOverride = { afterId: lastId, at: at.toISOString() }; });
        s.close(); toast('Data aggiornata'); onDone && onDone();
        setTimeout(() => offerReminders(), 350);
      } }, 'Salva'),
      st.settings.nextOverride ? h('button', { class: 'btn ghost', onclick: () => { store.update((x) => { x.settings.nextOverride = null; }); s.close(); onDone && onDone(); } }, 'Torna alla data calcolata') : null,
    );
  });
}
