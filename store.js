// Archivio locale: tutti i dati restano sul telefono (localStorage).
const KEY = 'ciclica.v1';

export const SCHEMA_VERSION = 1;

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    setupDone: false,
    profile: { name: '' },
    settings: {
      method: 'ring', // ring | none | other
      ring: {
        mode: 'standard', // standard (21+7) | continuous (anello nuovo subito, senza pausa)
        inDays: 21,
        breakDays: 7,
        outLimitHours: 3,
        maxDays: 28, // il foglietto indica protezione fino a 4 settimane
        ringsLeft: null, // anelli rimasti nella confezione (opzionale)
        refillAt: 1,
      },
      reminderTime: '20:00',
      typicalCycle: 28,
      typicalPeriod: 5,
      showFertile: true,
      theme: 'auto',
      pinHash: null,
    },
    ringEvents: [], // {id, type: insert|remove|out|back, at: ISO, note?}
    days: {}, // 'YYYY-MM-DD' -> {flow, symptoms:[], moods:[], pain, meds:[], sex, note, discharge}
    methodHistory: [], // {method, from: 'YYYY-MM-DD'}
    customSymptoms: [],
    lastBackup: null,
  };
}

let state = null;
const listeners = new Set();

function merge(base, data) {
  // fusione superficiale + settings/ring per tollerare versioni vecchie
  const s = { ...base, ...data };
  s.settings = { ...base.settings, ...(data.settings || {}) };
  s.settings.ring = { ...base.settings.ring, ...((data.settings || {}).ring || {}) };
  s.profile = { ...base.profile, ...(data.profile || {}) };
  s.days = data.days || {};
  s.ringEvents = Array.isArray(data.ringEvents) ? data.ringEvents : [];
  s.methodHistory = Array.isArray(data.methodHistory) ? data.methodHistory : [];
  s.customSymptoms = Array.isArray(data.customSymptoms) ? data.customSymptoms : [];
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
  state.ringEvents.sort((a, b) => new Date(a.at) - new Date(b.at));
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function addRingEvent(type, at, note) {
  update((s) => s.ringEvents.push({ id: uid(), type, at: new Date(at).toISOString(), ...(note ? { note } : {}) }));
}

export function removeRingEvent(id) {
  update((s) => { s.ringEvents = s.ringEvents.filter((e) => e.id !== id); });
}

export function editRingEvent(id, at) {
  update((s) => {
    const e = s.ringEvents.find((x) => x.id === id);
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
  if (!data || typeof data !== 'object' || (!data.days && !data.ringEvents)) {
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
