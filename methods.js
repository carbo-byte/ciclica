// Metodi contraccettivi supportati e loro regole di base.
// kind: device (anello, cerotto) · pill · interval (iniezione, impianto, spirali) · none
export const METHODS = {
  ring: {
    label: 'Anello vaginale', kind: 'device', hint: 'NuvaRing, Ornibel…',
    defaults: { mode: 'standard', inDays: 21, breakDays: 7, changeEvery: 0, outLimitHours: 3, lateHours: 7 * 24 },
    ev: { insert: 'Anello inserito', remove: 'Anello tolto', change: 'Anello nuovo', out: 'Anello uscito', back: 'Anello rimesso' },
    act: { insert: 'Ho inserito l\'anello', remove: 'Ho tolto l\'anello', change: 'Ho messo un anello nuovo', out: 'È uscito / tolto per poco', back: 'L\'ho rimesso' },
    todo: { insert: 'Inserisci l\'anello', remove: 'Togli l\'anello', change: 'Cambia anello' },
    item: 'anello', items: 'anelli',
    outMsg: (h) => `Oltre ${h} ore fuori la protezione può ridursi. Rimettilo subito e usa il preservativo per 7 giorni. In dubbio, chiedi al farmacista.`,
    lateMsg: 'Dentro da più di 4 settimane: la protezione può ridursi. Senti medico o farmacista prima del prossimo anello.',
  },
  patch: {
    label: 'Cerotto', kind: 'device', hint: 'Evra e simili',
    defaults: { mode: 'standard', inDays: 21, breakDays: 7, changeEvery: 7, outLimitHours: 24, lateHours: 48 },
    ev: { insert: 'Cerotto applicato', remove: 'Cerotto tolto', change: 'Cerotto cambiato', out: 'Cerotto staccato', back: 'Cerotto riattaccato' },
    act: { insert: 'Ho applicato il cerotto', remove: 'Ho tolto il cerotto', change: 'Ho cambiato il cerotto', out: 'Si è staccato', back: 'L\'ho riattaccato' },
    todo: { insert: 'Applica il cerotto', remove: 'Togli il cerotto', change: 'Cambia il cerotto' },
    item: 'cerotto', items: 'cerotti',
    outMsg: (h) => `Staccato da più di ${h} ore: applica un cerotto nuovo (nuovo ciclo) e usa il preservativo per 7 giorni.`,
    lateMsg: 'Cambio in ritardo di oltre 48 ore: usa il preservativo per 7 giorni e chiedi al farmacista.',
  },
  pill: {
    label: 'Pillola', kind: 'pill', hint: 'Combinata o minipillola',
    defaults: { activeDays: 21, breakDays: 7, lateHours: 12 },
    ev: { pack: 'Nuovo blister', pill: 'Pillola presa' },
    item: 'blister', items: 'blister',
  },
  injection: {
    label: 'Iniezione', kind: 'interval', hint: 'Ogni 12 settimane',
    defaults: { everyDays: 84, warnDays: 7 },
    ev: { dose: 'Iniezione fatta' }, act: { dose: 'Ho fatto l\'iniezione' }, todo: { dose: 'Fai l\'iniezione' },
  },
  implant: {
    label: 'Impianto', kind: 'interval', hint: 'Nexplanon',
    defaults: { everyDays: 3 * 365, warnDays: 30 },
    ev: { dose: 'Impianto inserito' }, act: { dose: 'Registra inserimento' }, todo: { dose: 'Sostituisci l\'impianto' },
  },
  iud_h: {
    label: 'Spirale ormonale', kind: 'interval', hint: 'Mirena, Kyleena, Jaydess',
    defaults: { everyDays: 5 * 365, warnDays: 30 },
    ev: { dose: 'Spirale inserita' }, act: { dose: 'Registra inserimento' }, todo: { dose: 'Sostituisci la spirale' },
  },
  iud_cu: {
    label: 'Spirale al rame', kind: 'interval', hint: 'Non ormonale', natural: true,
    defaults: { everyDays: 5 * 365, warnDays: 30 },
    ev: { dose: 'Spirale inserita' }, act: { dose: 'Registra inserimento' }, todo: { dose: 'Sostituisci la spirale' },
  },
  none: { label: 'Nessun metodo', kind: 'none', hint: 'Ciclo naturale, preservativo', natural: true, defaults: {}, ev: {} },
};

export const METHOD_ORDER = ['ring', 'pill', 'patch', 'injection', 'implant', 'iud_h', 'iud_cu', 'none'];

export function methodOf(state) {
  return METHODS[state.settings.method] || METHODS.none;
}

// Configurazione effettiva del metodo (default + scelte dell'utente)
export function cfgOf(state, id = state.settings.method) {
  return { ...(METHODS[id] || METHODS.none).defaults, ...((state.settings.methods || {})[id] || {}) };
}

// Eventi avvenuti: quelli registrati più quelli pianificati la cui ora è già passata
export function eventsOf(state, id = state.settings.method, now = new Date()) {
  return state.events.filter((e) => e.method === id && (!e.planned || new Date(e.at) <= now));
}
// Eventi pianificati nel futuro
export function plannedOf(state, id = state.settings.method, now = new Date()) {
  return state.events.filter((e) => e.method === id && e.planned && new Date(e.at) > now);
}
// Pianificati già scaduti da confermare
export function toConfirm(state, now = new Date()) {
  return state.events.filter((e) => e.method === state.settings.method && e.planned && new Date(e.at) <= now);
}

// Tipi di evento: quelli registrabili (passato) e quelli pianificabili (futuro)
export function eventTypes(id, future) {
  const m = METHODS[id];
  if (!m) return [];
  if (m.kind === 'device') {
    if (future) return m.defaults.changeEvery ? ['insert', 'change', 'remove'] : ['insert', 'remove'];
    return m.defaults.changeEvery ? ['insert', 'change', 'remove', 'out', 'back'] : ['insert', 'remove', 'out', 'back'];
  }
  if (m.kind === 'pill') return future ? ['pack'] : ['pack', 'pill'];
  if (m.kind === 'interval') return ['dose'];
  return [];
}
// Etichetta di un evento: al passato se avvenuto, all'infinito se da fare
export function eventName(id, type, future) {
  const m = METHODS[id] || {};
  if (future) {
    if (m.kind === 'pill') return { pack: 'Inizia un nuovo blister', break: 'Inizia la pausa', pill: 'Prendi la pillola' }[type] || type;
    return (m.todo && m.todo[type]) || (m.ev && m.ev[type]) || type;
  }
  return (m.ev && m.ev[type]) || type;
}
