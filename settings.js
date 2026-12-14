import * as store from './store.js';
import { h, sheet, sheetHead, toast, undoToast, confirmSheet } from './ui.js';
import * as luna from './mascot.js';
import { openIcs, reminderPlan } from './ics.js';
import { openEditEvent, eventLabel } from './log.js';
import { EVENT_ICON } from './icons.js';
import { fmtDay, fmtTime, todayKey, dayKey } from './dates.js';
import { METHODS, METHOD_ORDER, cfgOf } from './methods.js';
import { icon, METHOD_ICON } from './icons.js';

const rerender = () => import('./app.js').then((m) => m.render());

function item({ t, s, right, onclick, ic, tone = '', sub = false }) {
  // i campi a destra prendono il nome dall'etichetta della riga
  if (right && /^(INPUT|SELECT)$/.test(right.tagName) && !right.getAttribute('aria-label')) right.setAttribute('aria-label', t);
  return h(onclick ? 'button' : 'div', { class: 'item' + (sub ? ' sub' : ''), onclick },
    ic ? h('span', { class: 'badge sm ' + tone }, icon(ic, 'sm')) : null,
    h('span', { class: 'txt' }, h('div', { class: 't' }, t), s ? h('div', { class: 's' }, s) : null),
    right ?? (onclick ? h('span', { class: 'chev' }, icon('chevR')) : null));
}

function numberInput(value, min, max, onChange, placeholder) {
  const i = h('input', { type: 'number', value: value ?? '', min, max, inputmode: 'numeric', placeholder: placeholder || '', style: { width: '76px', textAlign: 'right' } });
  i.addEventListener('change', () => {
    if (i.value === '') { onChange(null); return; }
    const n = Math.min(max, Math.max(min, Math.round(Number(i.value))));
    i.value = n; onChange(n);
  });
  return i;
}

function select(options, value, onChange) {
  const el = h('select', {}, options.map(([v, l]) => h('option', { value: v, selected: String(value) === String(v) }, l)));
  el.addEventListener('change', () => onChange(el.value));
  return el;
}

// ---------------- Righe della schermata Altro ----------------
// Una riga: icona in riquadro tenue (sempre lo stesso tono), titolo, valore grigio, chevron o controllo.
function row({ ic, t, value, right, onclick, danger = false, label }) {
  if (right && /^(INPUT|SELECT)$/.test(right.tagName) && !right.getAttribute('aria-label')) right.setAttribute('aria-label', label || t);
  const tag = onclick ? 'button' : right && right.tagName === 'INPUT' && right.type === 'checkbox' ? 'label' : 'div';
  return h(tag, { class: 'set-row' + (danger ? ' danger' : ''), onclick },
    ic ? h('span', { class: 'set-ic' }, icon(ic, 'sm')) : null,
    h('span', { class: 't' }, t),
    value != null && value !== '' ? h('span', { class: 'v' }, value) : null,
    right || null,
    onclick && !danger ? h('span', { class: 'chev', 'aria-hidden': 'true' }, icon('chevR', 'sm')) : null);
}
const group = (title, ...rows) => {
  const list = rows.flat().filter(Boolean);
  if (!list.length) return null;
  return h('section', { class: 'set-group' }, title ? h('h2', { class: 'set-label' }, title) : null, h('div', { class: 'set-list' }, list));
};

// Riassunto breve dello schema del metodo (valore della riga)
function schemeText(m, cfg) {
  if (m.kind === 'device') return cfg.mode === 'continuous' ? 'Continuo' : `${cfg.inDays} + ${cfg.breakDays}`;
  if (m.kind === 'pill') return cfg.breakDays > 0 ? `${cfg.activeDays} + ${cfg.breakDays}` : 'Senza pausa';
  if (m.kind === 'interval') return cfg.everyDays > 180 ? `${Math.round(cfg.everyDays / 365)} anni` : `${Math.round(cfg.everyDays / 7)} settimane`;
  return '';
}

export function renderSettings() {
  const st = store.get();
  const id = st.settings.method;
  const m = METHODS[id];
  const cfg = cfgOf(st);
  const set = (fn, msg) => { store.update(fn); if (msg) toast(msg); };

  const timeIn = h('input', { type: 'time', class: 'set-field', value: st.settings.reminderTime });
  timeIn.addEventListener('change', () => set((s) => { s.settings.reminderTime = timeIn.value; }, 'Salvato'));

  const fertile = h('input', { type: 'checkbox', class: 'switch', checked: st.settings.showFertile });
  fertile.addEventListener('change', () => set((s) => { s.settings.showFertile = fertile.checked; }));

  const mascot = h('input', { type: 'checkbox', class: 'switch', checked: luna.isOn(st) });
  mascot.addEventListener('change', () => set((s) => { s.settings.mascot = mascot.checked; }, mascot.checked ? 'Luna è tornata' : 'Luna si riposa'));

  const theme = select([['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']], st.settings.theme, (v) => { set((s) => { s.settings.theme = v; }); applyTheme(); });
  theme.classList.add('set-field');

  const nEv = st.events.filter((e) => e.method === id && e.type !== 'pill').length;
  const supply = st.settings.supply[id];
  const hasCfg = m.kind !== 'none';

  return h('div', { class: 'settings' },
    h('h1', { class: 'title' }, 'Altro'),

    // profilo e metodo: l'unico elemento in evidenza
    h('button', { class: 'set-profile', onclick: profileSheet, 'aria-label': `${st.profile.name || 'Profilo'}, ${m.label}. Modifica nome e metodo` },
      h('span', { class: 'set-avatar' }, icon(METHOD_ICON[id], 'lg')),
      h('span', { class: 'txt' },
        h('span', { class: 'name' }, st.profile.name || 'Il tuo profilo'),
        h('span', { class: 'meta' }, m.label)),
      h('span', { class: 'chev', 'aria-hidden': 'true' }, icon('chevR', 'sm'))),

    group('Metodo e promemoria',
      hasCfg ? row({ ic: 'gear', t: 'Schema e scorte', value: schemeText(m, cfg), onclick: methodSheet }) : null,
      hasCfg ? row({ ic: 'book', t: 'Guida al metodo', onclick: () => import('./app.js').then((x) => x.openGuide()) }) : null,
      hasCfg ? row({ ic: 'calendar', t: 'Storico', value: String(nEv), onclick: eventsSheet }) : null,
      row({ ic: 'bell', t: 'Promemoria nel Calendario', onclick: remindersSheet }),
      row({ ic: 'clock', t: 'Orario abituale', right: timeIn })),

    m.kind === 'none' ? group('Previsioni', row({ ic: 'sparkle', t: 'Mostra finestra fertile', right: fertile })) : null,

    group('Dati e backup',
      row({ ic: 'download', t: 'Fai un backup', value: st.lastBackup ? fmtShortDay(st.lastBackup) : 'Mai', onclick: exportBackup }),
      row({ ic: 'upload', t: 'Ripristina backup', onclick: importBackup }),
      row({ ic: 'table', t: 'Esporta CSV', onclick: exportCsv }),
      row({ ic: 'lock', t: 'Codice di blocco', value: st.settings.pinHash ? 'Attivo' : 'No', onclick: pinSheet })),

    group('App',
      row({ ic: 'moon', t: 'Tema', right: theme }),
      row({ ic: 'smile', t: 'Mostra Luna, la mascotte', right: mascot }),
      row({ ic: 'phone', t: 'Installa sulla Home', onclick: installSheet })),

    h('div', { class: 'set-list set-danger' },
      row({ t: 'Cancella tutti i dati', danger: true, onclick: async () => {
        if (await confirmSheet({ title: 'Cancellare tutti i dati?', text: 'Eventi, diario e impostazioni spariscono da questo iPhone. Non si può annullare.', ok: 'Cancella tutto', danger: true })) {
          store.resetAll(); toast('Dati cancellati'); rerender();
        }
      } })),

    h('p', { class: 'set-foot' }, 'I dati restano solo su questo iPhone.', h('br'), 'Ciclica 3.0 · non sostituisce il parere medico'),
  );
}

const fmtShortDay = (d) => { const n = Math.round((Date.now() - new Date(d)) / 864e5); return n <= 0 ? 'Oggi' : n === 1 ? 'Ieri' : n < 30 ? `${n} giorni fa` : fmtDay(d); };

// ---------------- Profilo: nome e metodo ----------------
function profileSheet() {
  const st = store.get();
  sheet((s) => {
    const nameIn = h('input', { type: 'text', class: 'set-field wide', value: st.profile.name, placeholder: 'Facoltativo', autocomplete: 'given-name' });
    nameIn.addEventListener('change', () => { store.update((x) => { x.profile.name = nameIn.value.trim(); }); rerender(); });
    const method = select(METHOD_ORDER.map((k) => [k, METHODS[k].label]), st.settings.method, (v) => {
      const snap = store.snapshot();
      store.update((x) => { x.settings.method = v; x.methodHistory.push({ method: v, from: todayKey() }); });
      s.close();
      rerender();
      undoToast(`Metodo: ${METHODS[v].label}`, snap, rerender, { ic: 'checkCircle' });
    });
    method.classList.add('set-field');
    return h('div', {},
      sheetHead('Profilo', s.close),
      h('div', { class: 'set-list' },
        row({ ic: 'user', t: 'Nome', right: nameIn }),
        row({ ic: METHOD_ICON[st.settings.method], t: 'Metodo', right: method })),
      h('p', { class: 'set-note' }, 'Cambiare metodo non cancella lo storico del precedente.'));
  });
}

// ---------------- Impostazioni del metodo ----------------
function methodSheet() {
  const st = store.get();
  const id = st.settings.method;
  const m = METHODS[id];
  const cfg = cfgOf(st);
  const setCfg = (k, v) => { store.update((s) => { s.settings.methods[id] = { ...(s.settings.methods[id] || {}), [k]: v }; }); toast('Salvato'); rerender(); };
  const num = (value, min, max, fn) => { const i = numberInput(value, min, max, fn); i.classList.add('set-field', 'num'); i.removeAttribute('style'); return i; };
  const sel = (opts, v, fn) => { const e = select(opts, v, fn); e.classList.add('set-field'); return e; };
  const rows = [];
  if (m.kind === 'device') {
    if (id === 'ring') rows.push(row({ t: 'Schema', right: sel([['standard', '21 + 7 pausa'], ['continuous', 'Continuo']], cfg.mode, (v) => setCfg('mode', v)) }));
    rows.push(
      row({ t: 'Giorni di utilizzo', right: num(cfg.inDays, 7, 35, (n) => setCfg('inDays', n || m.defaults.inDays)) }),
      row({ t: 'Giorni di pausa', right: num(cfg.breakDays, 0, 7, (n) => setCfg('breakDays', n ?? 7)) }),
      row({ t: 'Limite fuori (ore)', right: num(cfg.outLimitHours, 1, 48, (n) => setCfg('outLimitHours', n || m.defaults.outLimitHours)) }));
  } else if (m.kind === 'pill') {
    const ptype = cfg.breakDays > 0 ? 'combined' : cfg.lateHours <= 3 ? 'pop' : 'deso';
    rows.push(row({ t: 'Tipo', right: sel([['combined', 'Combinata'], ['deso', 'Desogestrel'], ['pop', 'Minipillola 3 ore']], ptype, (v) => {
      const presets = { combined: { activeDays: 21, breakDays: 7, lateHours: 12 }, deso: { activeDays: 28, breakDays: 0, lateHours: 12 }, pop: { activeDays: 28, breakDays: 0, lateHours: 3 } };
      store.update((x) => { x.settings.methods.pill = { ...(x.settings.methods.pill || {}), ...presets[v] }; }); toast('Salvato'); rerender();
    }) }));
    rows.push(
      row({ t: 'Giorni di pillola', right: num(cfg.activeDays, 1, 365, (n) => setCfg('activeDays', n || 21)) }),
      row({ t: 'Giorni di pausa', right: num(cfg.breakDays, 0, 7, (n) => setCfg('breakDays', n ?? 7)) }),
      row({ t: 'Ritardo massimo (ore)', right: num(cfg.lateHours, 1, 36, (n) => setCfg('lateHours', n || 12)) }));
  } else if (m.kind === 'interval') {
    rows.push(cfg.everyDays > 180
      ? row({ t: 'Durata (anni)', right: num(Math.round(cfg.everyDays / 365), 1, 12, (n) => setCfg('everyDays', (n || 5) * 365)) })
      : row({ t: 'Ogni (settimane)', right: num(Math.round(cfg.everyDays / 7), 1, 26, (n) => setCfg('everyDays', (n || 12) * 7)) }));
  }
  const supplyRow = m.items ? row({ t: `${m.items[0].toUpperCase() + m.items.slice(1)} rimasti`, right: num(st.settings.supply[id], 0, 30, (n) => { store.update((s) => { s.settings.supply[id] = n; }); toast('Salvato'); rerender(); }) }) : null;
  sheet((s) => h('div', {},
    sheetHead(m.label, s.close),
    h('div', { class: 'set-list' }, rows),
    h('p', { class: 'set-note' }, 'Cambiali solo se il medico ti ha dato uno schema diverso.'),
    supplyRow ? h('section', { class: 'set-group' }, h('h2', { class: 'set-label' }, 'Scorte'), h('div', { class: 'set-list' }, supplyRow), h('p', { class: 'set-note' }, 'Quando ne resta uno, Oggi ti ricorda la ricetta.')) : null));
}

// ---------------- Promemoria ----------------
function remindersSheet() {
  const st = store.get();
  const plan = reminderPlan(st, { months: 12 });
  const events = plan.filter((p) => p.kind !== 'daily');
  sheet((s) => h('div', { class: 'stack' },
    sheetHead('Promemoria', s.close),
    plan.length ? h('div', { class: 'list' },
      plan.some((p) => p.kind === 'daily') ? item({ t: 'Prendi la pillola', s: `Ogni giorno alle ${st.settings.reminderTime}` }) : null,
      events.slice(0, 4).map((p) => item({ t: p.title, s: p.kind === 'period' ? `Da ${fmtDay(p.at)}` : `${fmtDay(p.at)}, ${fmtTime(p.at)}` })),
      events.length > 4 ? item({ t: `e altri ${events.length - 4}` }) : null)
      : h('div', { class: 'alert' }, 'Registra prima un evento del metodo.'),
    h('p', { class: 'muted small' }, 'iPhone aprirà gli eventi: scegli "Aggiungi tutti". Se hai già aggiunto promemoria vecchi, eliminali dal Calendario.'),
    h('button', { class: 'btn', disabled: !plan.length, onclick: async () => { s.close(); try { await openIcs(st, { months: 12 }); } catch (e) { toast('Impossibile creare il file'); } } }, 'Aggiungi al Calendario'),
  ));
}

// ---------------- Storico eventi ----------------
function eventsSheet() {
  sheet((s) => {
    const listBox = h('div');
    const draw = () => {
      const st = store.get();
      const evs = st.events.filter((e) => e.method === st.settings.method && e.type !== 'pill').reverse();
      listBox.replaceChildren(evs.length ? h('div', { class: 'list' }, evs.map((e) => h('button', { class: 'item', onclick: () => openEditEvent(e, () => { draw(); rerender(); }) },
        h('span', { class: 'badge sm ' + (e.type === 'remove' ? 'period' : 'method') + (e.planned ? ' planned' : '') }, icon(EVENT_ICON[e.type] || 'ring', 'sm')),
        h('span', { class: 'txt' }, h('div', { class: 't' }, eventLabel(e)), h('div', { class: 's' }, `${fmtDay(e.at, { year: true })}, ${fmtTime(e.at)}${e.planned ? ' · pianificato' : ''}`)),
        h('span', { class: 'chev' }, icon('chevR'))))) : h('p', { class: 'muted' }, 'Nessun evento.'));
    };
    draw();
    return h('div', {}, sheetHead('Storico', s.close), listBox);
  });
}

// ---------------- Backup ----------------
async function shareOrDownload(filename, text, type) {
  const file = new File([text], filename, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: filename });
  document.body.append(a); a.click(); a.remove();
  return true;
}

async function exportBackup() {
  const name = `ciclica-backup-${todayKey()}.json`;
  if (await shareOrDownload(name, store.exportJSON(), 'application/json')) {
    store.update((s) => { s.lastBackup = new Date().toISOString(); });
    toast('Backup creato');
    rerender();
  }
}

function importBackup() {
  const input = h('input', { type: 'file', accept: '.json,application/json' });
  input.addEventListener('change', async () => {
    if (!input.files[0]) return;
    const text = await input.files[0].text();
    if (!(await confirmSheet({ title: 'Ripristinare il backup?', text: 'I dati attuali su questo telefono verranno sostituiti da quelli del file.', ok: 'Ripristina' }))) return;
    try { store.importJSON(text); toast('Backup ripristinato'); rerender(); }
    catch (e) { toast(e.message || 'File non valido'); }
  });
  input.click();
}

function exportCsv() {
  const st = store.get();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['data', 'sanguinamento', 'sintomi', 'umore', 'dolore', 'antidolorifici', 'rapporti', 'note', 'eventi_metodo']];
  const evByDay = {};
  for (const e of st.events) {
    const key = dayKey(e.at);
    (evByDay[key] = evByDay[key] || []).push(`${eventLabel(e)} ${fmtTime(e.at)}`);
  }
  const keys = [...new Set([...Object.keys(st.days), ...Object.keys(evByDay)])].sort();
  for (const k of keys) {
    const d = st.days[k] || {};
    rows.push([k, d.flow || '', (d.symptoms || []).join('; '), (d.moods || []).join('; '), d.pain ?? '', (d.meds || []).join('; '), d.sex || '', d.note || '', (evByDay[k] || []).join('; ')]);
  }
  shareOrDownload(`ciclica-${todayKey()}.csv`, '﻿' + rows.map((r) => r.map(esc).join(';')).join('\n'), 'text/csv');
}

// ---------------- Installazione ----------------
function installSheet() {
  sheet((s) => h('div', { class: 'stack' },
    sheetHead('Installa sulla Home', s.close),
    h('ol', { style: { paddingLeft: '20px', margin: 0, lineHeight: 1.7 } },
      h('li', {}, 'Apri questa pagina in ', h('b', {}, 'Safari'), '.'),
      h('li', {}, 'Tocca il pulsante ', h('b', {}, 'Condividi'), ' (il quadrato con la freccia).'),
      h('li', {}, 'Scegli ', h('b', {}, 'Aggiungi alla schermata Home'), '.'),
      h('li', {}, 'Apri Ciclica dall\'icona: funziona anche senza internet.')),
    h('p', { class: 'muted small' }, 'Usa sempre l\'icona sulla Home: i dati salvati da lì sono separati da quelli di Safari.'),
  ));
}

// ---------------- PIN ----------------
async function hashPin(pin) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ciclica:' + pin));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function keypad(onDigit, onDelete) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  return h('div', { class: 'keypad' }, keys.map((k) => k === '' ? h('span') : h('button', { onclick: () => (k === '⌫' ? onDelete() : onDigit(k)), 'aria-label': k === '⌫' ? 'Cancella' : k }, k)));
}

function pinPad({ title, onComplete }) {
  let pin = '';
  const dots = h('div', { class: 'pin-dots' }, [0, 1, 2, 3].map(() => h('i')));
  const titleEl = h('h2', { style: { fontSize: '20px', fontWeight: 650 } }, title);
  const paint = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i < pin.length));
  const api = {
    el: h('div', { class: 'stack', style: { alignItems: 'center', gap: '24px' } }, titleEl, dots,
      keypad((d) => { if (pin.length < 4) { pin += d; paint(); if (pin.length === 4) setTimeout(() => onComplete(pin, api), 120); } }, () => { pin = pin.slice(0, -1); paint(); })),
    reset(msg) { pin = ''; paint(); if (msg) titleEl.textContent = msg; dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); },
    setTitle(t) { titleEl.textContent = t; pin = ''; paint(); },
  };
  return api;
}

function pinSheet() {
  const st = store.get();
  if (st.settings.pinHash) {
    sheet((s) => h('div', { class: 'stack' }, sheetHead('Blocco con codice', s.close),
      h('button', { class: 'btn', onclick: () => { s.close(); setNewPin(); } }, 'Cambia codice'),
      h('button', { class: 'btn danger', onclick: () => { store.update((x) => { x.settings.pinHash = null; }); s.close(); toast('Blocco disattivato'); rerender(); } }, 'Disattiva blocco')));
  } else setNewPin();
}

function setNewPin() {
  let first = null;
  sheet((s) => {
    const pad = pinPad({ title: 'Scegli un codice di 4 cifre', onComplete: async (pin, p) => {
      if (!first) { first = pin; p.setTitle('Ripeti il codice'); return; }
      if (pin !== first) { first = null; p.reset('Non coincidono, riprova'); return; }
      const hash = await hashPin(pin);
      store.update((x) => { x.settings.pinHash = hash; });
      s.close(); toast('Blocco attivato'); rerender();
    } });
    return h('div', {}, sheetHead('Codice', s.close), pad.el,
      h('p', { class: 'muted tiny', style: { textAlign: 'center', marginTop: '18px' } }, 'Il codice protegge dall\'apertura casuale dell\'app. Se lo dimentichi, l\'unico modo è cancellare i dati di Safari: tieni un backup.'));
  });
}

export function checkLock() {
  const st = store.get();
  if (!st.settings.pinHash || document.querySelector('.lock')) return;
  const overlay = h('div', { class: 'lock' });
  const pad = pinPad({ title: 'Inserisci il codice', onComplete: async (pin, p) => {
    if ((await hashPin(pin)) === store.get().settings.pinHash) overlay.remove();
    else p.reset('Codice errato');
  } });
  overlay.append(h('img', { src: 'icon-192.png', alt: '', style: { width: '64px', height: '64px', borderRadius: '18px' } }), pad.el);
  document.body.append(overlay);
}

export function applyTheme() {
  const t = store.get().settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}
