import * as store from './store.js';
import { h, sheet, sheetHead, toast, confirmSheet } from './ui.js';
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

export function renderSettings() {
  const st = store.get();
  const id = st.settings.method;
  const m = METHODS[id];
  const cfg = cfgOf(st);
  const set = (fn, msg) => { store.update(fn); if (msg) toast(msg); };
  const setCfg = (k, v) => set((s) => { s.settings.methods[id] = { ...(s.settings.methods[id] || {}), [k]: v }; }, 'Salvato');

  const timeIn = h('input', { type: 'time', value: st.settings.reminderTime });
  timeIn.addEventListener('change', () => set((s) => { s.settings.reminderTime = timeIn.value; }, 'Salvato'));

  const nameIn = h('input', { type: 'text', value: st.profile.name, placeholder: 'Nome', style: { maxWidth: '150px', textAlign: 'right', background: 'var(--surface-2)', border: 0, borderRadius: '10px', padding: '7px 10px' } });
  nameIn.addEventListener('change', () => set((s) => { s.profile.name = nameIn.value.trim(); }, 'Salvato'));

  const fertile = h('input', { type: 'checkbox', class: 'switch', checked: st.settings.showFertile });
  fertile.addEventListener('change', () => set((s) => { s.settings.showFertile = fertile.checked; }));

  const methodRows = [];
  if (m.kind === 'device') {
    if (id === 'ring') methodRows.push(item({ sub: true, t: 'Schema', right: select([['standard', '21 + 7 pausa'], ['continuous', 'Continuo']], cfg.mode, (v) => setCfg('mode', v)) }));
    methodRows.push(
      item({ sub: true, t: 'Giorni di utilizzo', right: numberInput(cfg.inDays, 7, 35, (n) => setCfg('inDays', n || m.defaults.inDays)) }),
      item({ sub: true, t: 'Giorni di pausa', right: numberInput(cfg.breakDays, 0, 7, (n) => setCfg('breakDays', n ?? 7)) }),
      item({ sub: true, t: 'Limite fuori (ore)', right: numberInput(cfg.outLimitHours, 1, 48, (n) => setCfg('outLimitHours', n || m.defaults.outLimitHours)) }));
  } else if (m.kind === 'pill') {
    const ptype = cfg.breakDays > 0 ? 'combined' : cfg.lateHours <= 3 ? 'pop' : 'deso';
    methodRows.push(item({ sub: true, t: 'Tipo', right: select([['combined', 'Combinata'], ['deso', 'Desogestrel'], ['pop', 'Minipillola 3 ore']], ptype, (v) => {
      const presets = { combined: { activeDays: 21, breakDays: 7, lateHours: 12 }, deso: { activeDays: 28, breakDays: 0, lateHours: 12 }, pop: { activeDays: 28, breakDays: 0, lateHours: 3 } };
      set((x) => { x.settings.methods.pill = { ...(x.settings.methods.pill || {}), ...presets[v] }; }, 'Salvato'); rerender();
    }) }));
    methodRows.push(
      item({ sub: true, t: 'Giorni di pillola', right: numberInput(cfg.activeDays, 1, 365, (n) => setCfg('activeDays', n || 21)) }),
      item({ sub: true, t: 'Giorni di pausa', right: numberInput(cfg.breakDays, 0, 7, (n) => setCfg('breakDays', n ?? 7)) }),
      item({ sub: true, t: 'Ritardo massimo (ore)', right: numberInput(cfg.lateHours, 1, 36, (n) => setCfg('lateHours', n || 12)) }));
  } else if (m.kind === 'interval') {
    const long = cfg.everyDays > 180;
    methodRows.push(long
      ? item({ sub: true, t: 'Durata (anni)', right: numberInput(Math.round(cfg.everyDays / 365), 1, 12, (n) => setCfg('everyDays', (n || 5) * 365)) })
      : item({ sub: true, t: 'Ogni (settimane)', right: numberInput(Math.round(cfg.everyDays / 7), 1, 26, (n) => setCfg('everyDays', (n || 12) * 7)) }));
  }
  methodRows.push(item({ ic: 'book', tone: 'fertile', t: 'Guida al metodo', s: 'Cosa fare se…, segnali d\'allarme', onclick: () => import('./app.js').then((x) => x.openGuide()) }));
  if (m.items) methodRows.push(item({ ic: 'box', t: `${m.items[0].toUpperCase() + m.items.slice(1)} rimasti`, right: numberInput(st.settings.supply[id], 0, 30, (n) => set((s) => { s.settings.supply[id] = n; })) }));
  if (m.kind !== 'none') { const n = st.events.filter((e) => e.method === id && e.type !== 'pill').length; methodRows.push(item({ ic: 'table', t: 'Storico', s: n === 1 ? '1 evento' : `${n} eventi`, onclick: eventsSheet })); }

  return h('div', {},
    h('h1', { class: 'title' }, 'Altro'),

    h('div', { class: 'section-title' }, 'Metodo'),
    h('div', { class: 'list' },
      item({ ic: METHOD_ICON[id], tone: 'method', t: 'Metodo', right: select(METHOD_ORDER.map((k) => [k, METHODS[k].label]), id, (v) => { set((s) => { s.settings.method = v; s.methodHistory.push({ method: v, from: todayKey() }); }, 'Metodo aggiornato'); rerender(); }) }),
      methodRows,
      m.kind === 'none' ? item({ ic: 'sparkle', tone: 'fertile', t: 'Finestra fertile', right: fertile }) : null),

    h('div', { class: 'section-title' }, 'Promemoria'),
    h('div', { class: 'list' },
      item({ ic: 'calendar', tone: 'brand', t: 'Aggiungi al Calendario', s: 'Prossimi 12 mesi', onclick: remindersSheet }),
      item({ ic: 'clock', t: 'Orario abituale', right: timeIn })),

    h('div', { class: 'section-title' }, 'Generale'),
    h('div', { class: 'list' },
      item({ ic: 'user', t: 'Nome', right: nameIn }),
      item({ ic: 'moon', t: 'Tema', right: select([['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']], st.settings.theme, (v) => { set((s) => { s.settings.theme = v; }); applyTheme(); }) })),

    h('div', { class: 'section-title' }, 'Dati'),
    h('div', { class: 'list' },
      item({ ic: 'lock', t: 'Codice di blocco', s: st.settings.pinHash ? 'Attivo' : null, onclick: pinSheet }),
      item({ ic: 'download', tone: 'brand', t: 'Backup', s: st.lastBackup ? `Ultimo ${fmtDay(st.lastBackup)}` : 'Mai fatto', onclick: exportBackup }),
      item({ ic: 'upload', t: 'Ripristina backup', onclick: importBackup }),
      item({ ic: 'table', t: 'Esporta CSV', onclick: exportCsv }),
      item({ ic: 'trash', tone: 'period', t: 'Cancella tutti i dati', onclick: async () => {
        if (await confirmSheet({ title: 'Cancellare tutti i dati?', text: 'Eventi, diario e impostazioni spariscono da questo iPhone. Non si può annullare.', ok: 'Cancella tutto', danger: true })) {
          store.resetAll(); toast('Dati cancellati'); rerender();
        }
      } })),
    h('p', { class: 'muted tiny', style: { margin: '8px 6px 0' } }, 'I dati sono solo su questo iPhone.'),

    h('div', { class: 'section-title' }, 'App'),
    h('div', { class: 'list' },
      item({ ic: 'phone', t: 'Installa sulla Home', onclick: installSheet })),
    h('p', { class: 'muted tiny', style: { textAlign: 'center', margin: '22px 0 0' } }, 'Ciclica 3.0 · non sostituisce il parere medico'),
  );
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
