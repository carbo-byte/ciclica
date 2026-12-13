import * as store from './store.js';
import { h, sheet, sheetHead, toast, confirmSheet } from './ui.js';
import { openIcs } from './ics.js';
import { openEditEvent, RING_LABEL, RING_ICON } from './log.js';
import { fmtDay, fmtTime, todayKey, dayKey } from './dates.js';
import { upcomingRingEvents } from './engine.js';

const rerender = () => import('./app.js').then((m) => m.render());

function item({ ico, t, s, right, onclick }) {
  return h(onclick ? 'button' : 'div', { class: 'item', onclick },
    ico ? h('span', { class: 'ico' }, ico) : null,
    h('span', { class: 'txt' }, h('div', { class: 't' }, t), s ? h('div', { class: 's' }, s) : null),
    right ?? (onclick ? h('span', { class: 'chev' }, '›') : null));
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

export function renderSettings() {
  const st = store.get();
  const r = st.settings.ring;
  const isRing = st.settings.method === 'ring';
  const set = (fn, msg) => { store.update(fn); if (msg) toast(msg); };

  const timeIn = h('input', { type: 'time', value: st.settings.reminderTime });
  timeIn.addEventListener('change', () => set((s) => { s.settings.reminderTime = timeIn.value; }, 'Orario salvato'));

  const methodSel = h('select', {}, [['ring', 'Anello'], ['none', 'Nessuno'], ['other', 'Altro ormonale']].map(([v, l]) => h('option', { value: v, selected: st.settings.method === v }, l)));
  methodSel.addEventListener('change', () => { set((s) => { s.settings.method = methodSel.value; s.methodHistory.push({ method: methodSel.value, from: todayKey() }); }, 'Metodo aggiornato'); rerender(); });

  const modeSel = h('select', {}, h('option', { value: 'standard', selected: r.mode === 'standard' }, '3 sett. + pausa'), h('option', { value: 'continuous', selected: r.mode === 'continuous' }, 'Continuo'));
  modeSel.addEventListener('change', () => set((s) => { s.settings.ring.mode = modeSel.value; }, 'Schema aggiornato'));

  const themeSel = h('select', {}, [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([v, l]) => h('option', { value: v, selected: st.settings.theme === v }, l)));
  themeSel.addEventListener('change', () => { set((s) => { s.settings.theme = themeSel.value; }); applyTheme(); });

  const nameIn = h('input', { type: 'text', value: st.profile.name, placeholder: 'Nome', style: { maxWidth: '150px', textAlign: 'right', background: 'var(--surface-2)', border: 0, borderRadius: '10px', padding: '7px 10px' } });
  nameIn.addEventListener('change', () => set((s) => { s.profile.name = nameIn.value.trim(); }, 'Salvato'));

  const fertile = h('input', { type: 'checkbox', checked: st.settings.showFertile, style: { width: '22px', height: '22px', accentColor: 'var(--primary)' } });
  fertile.addEventListener('change', () => set((s) => { s.settings.showFertile = fertile.checked; }));

  return h('div', {},
    h('h1', { class: 'title' }, 'Altro'),

    isRing ? [
      h('div', { class: 'section-title' }, 'Promemoria anello'),
      h('div', { class: 'list' },
        item({ ico: '📅', t: 'Aggiungi al Calendario di iPhone', s: 'Crea gli eventi "togli" e "inserisci" dei prossimi 12 mesi, con avviso all\'ora giusta e 1 ora prima', onclick: () => remindersSheet() }),
        item({ ico: '⏰', t: 'Orario promemoria', s: 'Usato come orario predefinito', right: timeIn })),
      h('p', { class: 'muted tiny', style: { margin: '8px 6px 0' } }, 'Gli orari seguono quelli reali di inserimento: se cambi giorno o orario, ricrea i promemoria (prima elimina i vecchi dal Calendario).'),

      h('div', { class: 'section-title' }, 'Anello'),
      h('div', { class: 'list' },
        item({ ico: '🔁', t: 'Schema', right: modeSel }),
        item({ ico: '📆', t: 'Giorni con l\'anello', right: numberInput(r.inDays, 14, 35, (n) => set((s) => { s.settings.ring.inDays = n || 21; })) }),
        item({ ico: '⏸️', t: 'Giorni di pausa', right: numberInput(r.breakDays, 0, 7, (n) => set((s) => { s.settings.ring.breakDays = n ?? 7; })) }),
        item({ ico: '⏱️', t: 'Limite fuori (ore)', s: 'Foglietto italiano: 3 ore', right: numberInput(r.outLimitHours, 1, 48, (n) => set((s) => { s.settings.ring.outLimitHours = n || 3; })) }),
        item({ ico: '📦', t: 'Anelli nella confezione', s: 'Scende a ogni inserimento; avviso quando ne resta 1', right: numberInput(r.ringsLeft, 0, 13, (n) => set((s) => { s.settings.ring.ringsLeft = n; }), '–') }),
        item({ ico: '🗂️', t: 'Storico eventi anello', s: `${st.ringEvents.length} eventi — modifica o elimina`, onclick: eventsSheet })),
    ] : null,

    h('div', { class: 'section-title' }, 'Profilo'),
    h('div', { class: 'list' },
      item({ ico: '🙂', t: 'Nome', right: nameIn }),
      item({ ico: '💊', t: 'Metodo', right: methodSel }),
      st.settings.method === 'none' ? item({ ico: '✨', t: 'Mostra finestra fertile', s: 'Solo una stima, non è contraccezione', right: fertile }) : null,
      item({ ico: '🌗', t: 'Tema', right: themeSel })),

    h('div', { class: 'section-title' }, 'Privacy e dati'),
    h('div', { class: 'list' },
      item({ ico: '🔒', t: st.settings.pinHash ? 'Blocco con codice: attivo' : 'Blocco con codice', s: st.settings.pinHash ? 'Tocca per cambiare o disattivare' : 'Chiede un PIN all\'apertura', onclick: pinSheet }),
      item({ ico: '💾', t: 'Backup', s: st.lastBackup ? `Ultimo: ${fmtDay(st.lastBackup)}` : 'Mai fatto — consigliato', onclick: exportBackup }),
      item({ ico: '📥', t: 'Ripristina da backup', onclick: importBackup }),
      item({ ico: '📊', t: 'Esporta CSV', s: 'Per Excel / Numbers', onclick: exportCsv })),
    h('p', { class: 'muted tiny', style: { margin: '8px 6px 0', lineHeight: 1.5 } }, 'Ciclica non ha server, account o statistiche d\'uso: i dati sono salvati solo nella memoria di questo iPhone. Se elimini l\'app dalla schermata Home o cancelli i dati di Safari, i dati vanno persi: per questo serve il backup (salvalo in File / iCloud Drive).'),

    h('div', { class: 'section-title' }, 'Info'),
    h('div', { class: 'list' },
      item({ ico: '📲', t: 'Come installarla sulla Home', onclick: installSheet }),
      item({ ico: '🗑️', t: 'Cancella tutti i dati', onclick: async () => {
        if (await confirmSheet({ title: 'Cancellare tutto?', text: 'Tutti i dati registrati verranno eliminati da questo telefono. Non si può annullare: fai prima un backup se ti serve.', ok: 'Cancella tutto', danger: true })) {
          store.resetAll(); toast('Dati cancellati'); rerender();
        }
      } })),
    h('p', { class: 'muted tiny', style: { textAlign: 'center', margin: '22px 0 0' } }, 'Ciclica 1.0 · non sostituisce il parere medico'),
  );
}

// ---------------- Promemoria ----------------
function remindersSheet() {
  const st = store.get();
  const next = upcomingRingEvents(st, 4);
  sheet((s) => h('div', { class: 'stack' },
    sheetHead('Promemoria nel Calendario', s.close),
    next.length ? h('div', { class: 'list' }, next.map((e) => h('div', { class: 'item' },
      h('span', { class: 'ico' }, e.type === 'remove' ? '⭕️' : '💍'),
      h('span', { class: 'txt' }, h('div', { class: 't' }, e.type === 'remove' ? 'Togli l\'anello' : e.type === 'insert' ? 'Inserisci anello nuovo' : 'Cambia anello'), h('div', { class: 's' }, `${fmtDay(e.at)} alle ${fmtTime(e.at)}`))))) :
      h('div', { class: 'alert' }, 'Registra prima un inserimento o una rimozione dell\'anello.'),
    h('p', { class: 'muted small' }, 'Tocca il pulsante: iPhone aprirà il file con tutti gli eventi. Scegli "Aggiungi tutti" e il calendario. Riceverai la notifica all\'ora esatta e 1 ora prima.'),
    h('p', { class: 'muted tiny' }, 'Se dall\'icona sulla Home non si apre nulla, apri lo stesso indirizzo in Safari e ripeti da lì.'),
    h('button', { class: 'btn', disabled: !next.length, onclick: async () => { s.close(); try { await openIcs(st, { count: 26, early: 60 }); } catch (e) { toast('Impossibile creare il file'); } } }, 'Crea promemoria (12 mesi)'),
  ));
}

// ---------------- Storico eventi ----------------
function eventsSheet() {
  sheet((s) => {
    const listBox = h('div');
    const draw = () => {
      const evs = [...store.get().ringEvents].reverse();
      listBox.replaceChildren(evs.length ? h('div', { class: 'list' }, evs.map((e) => h('button', { class: 'item', onclick: () => openEditEvent(e, () => { draw(); rerender(); }) },
        h('span', { class: 'ico' }, RING_ICON[e.type]),
        h('span', { class: 'txt' }, h('div', { class: 't' }, RING_LABEL[e.type]), h('div', { class: 's' }, `${fmtDay(e.at, { year: true })} alle ${fmtTime(e.at)}`)),
        h('span', { class: 'chev' }, '›')))) : h('p', { class: 'muted' }, 'Nessun evento.'));
    };
    draw();
    return h('div', {}, sheetHead('Storico anello', s.close),
      h('p', { class: 'muted small', style: { marginBottom: '12px' } }, 'Per aggiungere eventi passati, apri il giorno dal Calendario.'), listBox);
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
  const rows = [['data', 'sanguinamento', 'sintomi', 'umore', 'dolore', 'antidolorifici', 'rapporti', 'note', 'eventi_anello']];
  const evByDay = {};
  for (const e of st.ringEvents) {
    const key = dayKey(e.at);
    (evByDay[key] = evByDay[key] || []).push(`${RING_LABEL[e.type]} ${fmtTime(e.at)}`);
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
