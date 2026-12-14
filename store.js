// Archivio locale: tutti i dati restano sul telefono (localStorage).
const KEY = 'ciclica.v1';

export const SCHEMA_VERSION = 2;

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    setupDone: false,
    profile: { name: '' },
    settings: {
      method: 'ring', // vedi methods.js
      methods: {}, // impostazioni per metodo (sovrascrivono i default)
      supply: {}, // scorte per metodo: anelli, cerotti, blister rimasti
      reminderTime: '20:00',
      typicalCycle: 28,
      showFertile: true,
      theme: 'auto',
      pinHash: null,
    },
    events: [], // {id, method, type, at, planned?, reminded?}
    days: {}, // 'YYYY-MM-DD' -> {flow, symptoms:[], moods:[], pain, meds:[], sex, note}
    methodHistory: [],
    customSymptoms: [],
    lastBackup: null,
  };
}

let state = null;
const listeners = new Set();

function merge(base, data) {
  const s = { ...base, ...data };
  const ds = data.settings || {};
  s.settings = { ...base.settings, ...ds, methods: { ...(ds.methods || {}) }, supply: { ...(ds.supply || {}) } };
  s.profile = { ...base.profile, ...(data.profile || {}) };
  s.days = data.days || {};
  s.events = Array.isArray(data.events) ? data.events : [];
  s.methodHistory = Array.isArray(data.methodHistory) ? data.methodHistory : [];
  s.customSymptoms = Array.isArray(data.customSymptoms) ? data.customSymptoms : [];
  // migrazione dalla versione 1 (solo anello)
  if (Array.isArray(data.ringEvents)) {
    for (const e of data.ringEvents) s.events.push({ ...e, method: 'ring' });
    delete s.ringEvents;
  }
  if (ds.ring) {
    const r = ds.ring;
    s.settings.methods.ring = { mode: r.mode, inDays: r.inDays, breakDays: r.breakDays, outLimitHours: r.outLimitHours };
    if (typeof r.ringsLeft === 'number') s.settings.supply.ring = r.ringsLeft;
    delete s.settings.ring;
  }
  delete s.settings.typicalPeriod;
  delete s.settings.nextOverride;
  s.version = SCHEMA_VERSION;
  return s;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? merge(defaultState(), JSON.parse(raw)) : defaultState();
  } catch (e) {
    console.error('Lettura dati fallita', e);
    state = defaultState();
  }
  sortEvents();
  return state;
}

export function get() {
  return state || load();
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((fn) => fn(state));
}

export function update(fn) {
  fn(state);
  sortEvents();
  save();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function sortEvents() {
  state.events.sort((a, b) => new Date(a.at) - new Date(b.at));
}

// Annulla: fotografia dello stato prima di un'azione, ripristinabile dal toast
export function snapshot() { return structuredClone(get()); }
export function restore(snap) { state = snap; sortEvents(); save(); }

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

// opts: {planned, reminded}
export function addEvent(type, at, method = get().settings.method, opts = {}) {
  const e = { id: uid(), method, type, at: new Date(at).toISOString() };
  if (opts.planned) e.planned = true;
  if (opts.reminded) e.reminded = true;
  update((s) => {
    // un evento registrato sostituisce il pianificato dello stesso tipo nei giorni vicini
    if (!opts.planned) s.events = s.events.filter((x) => !(x.planned && x.method === method && x.type === type && Math.abs(new Date(x.at) - new Date(at)) < 4 * 86400000));
    s.events.push(e);
  });
  return e;
}

export function patchEvent(id, patch) {
  update((s) => {
    const e = s.events.find((x) => x.id === id);
    if (!e) return;
    Object.assign(e, patch);
    if (patch.at) e.at = new Date(patch.at).toISOString();
    if (e.planned === false) delete e.planned;
  });
}

export function removeEvent(id) {
  update((s) => { s.events = s.events.filter((e) => e.id !== id); });
}

export function editEvent(id, at) {
  update((s) => {
    const e = s.events.find((x) => x.id === id);
    if (e) e.at = new Date(at).toISOString();
  });
}

export function getDay(key) {
  return get().days[key] || {};
}

export function setDay(key, data) {
  update((s) => {
    const clean = {};
    for (const [k, v] of Object.entries(data)) {
      if (v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) continue;
      if (k === 'flow' && v === 'none') continue;
      clean[k] = v;
    }
    if (Object.keys(clean).length) s.days[key] = clean;
    else delete s.days[key];
  });
}

export function exportJSON() {
  return JSON.stringify({ app: 'ciclica', exportedAt: new Date().toISOString(), ...get() }, null, 2);
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || typeof data !== 'object' || (!data.days && !data.events && !data.ringEvents)) {
    throw new Error('Il file non sembra un backup di Ciclica.');
  }
  delete data.app; delete data.exportedAt;
  state = merge(defaultState(), data);
  state.setupDone = true;
  sortEvents();
  save();
}

export function resetAll() {
  state = defaultState();
  save();
}

export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch (_) { /* ignora */ }
  return false;
}
