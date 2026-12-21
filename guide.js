// Regole pratiche dei metodi (dai foglietti illustrativi e dalle linee guida FSRH/OMS) e consigli contestuali.
// Non sostituisce il parere di medico o farmacista: i testi lo dicono sempre quando serve.
import { deviceStatus, deviceCycles, pillStatus, intervalStatus, nextBleed } from './engine.js';
import { METHODS, cfgOf } from './methods.js';
import { addDays, fmtDay, DAY_MS } from './dates.js';

const HOUR = 3600000;

const CHC_ALARM = [
  'Dolore forte al petto o fiato corto improvviso',
  'Dolore, gonfiore o calore a un polpaccio',
  'Mal di testa forte e insolito, disturbi della vista o della parola',
  'Forte dolore alla pancia',
  'Pelle o occhi gialli',
];
const CHC_LESS = [
  'Alcuni antiepilettici (es. carbamazepina, fenitoina, topiramato)',
  'Rifampicina e rifabutina; alcuni antiretrovirali',
  'Iperico (erba di San Giovanni)',
  'I comuni antibiotici non riducono l\'efficacia',
];
const CHC_CONTRA = [
  'Fumo dopo i 35 anni',
  'Emicrania con aura',
  'Trombosi passate o forte familiarità',
  'Pressione alta non controllata',
  'Alcune malattie del fegato o tumori ormono-dipendenti',
];

export const GUIDE = {
  ring: {
    how: ['3 settimane dentro, 1 settimana di pausa. Nella pausa arriva il sanguinamento, di solito dopo 2–3 giorni.', 'Il nuovo anello va messo lo stesso giorno della settimana, anche se sanguini ancora.'],
    miss: [
      'Fuori meno di 3 ore: sciacqualo e rimettilo, la protezione resta.',
      'Fuori più di 3 ore in settimana 1 o 2: rimettilo subito e usa il preservativo per 7 giorni.',
      'Settimana 1 con rapporti nei 7 giorni prima: senti medico o farmacista.',
      'Fuori più di 3 ore in settimana 3: metti subito un anello nuovo saltando la pausa, oppure fai la pausa e metti il nuovo entro 7 giorni da quando è uscito.',
      'Anello nuovo messo in ritardo: entro 48 ore dalla fine della pausa non serve altro; oltre 48 ore (pausa di 9 giorni o più) mettilo subito e usa il preservativo per 7 giorni.',
      'Dentro fino a 4 settimane: va bene, poi pausa normale. Oltre: preservativo e senti il medico.',
    ],
    alarm: CHC_ALARM, less: CHC_LESS, contra: CHC_CONTRA,
  },
  patch: {
    how: ['Un cerotto a settimana per 3 settimane, sempre lo stesso giorno, poi 1 settimana senza.', 'Pelle pulita e asciutta: glutei, pancia, parte alta del braccio o della schiena. Mai sul seno.'],
    miss: [
      'Staccato da meno di 24 ore: riattaccalo o mettine uno nuovo, nessuna protezione extra.',
      'Staccato da più di 24 ore: cerotto nuovo subito, nuovo ciclo e preservativo per 7 giorni.',
      'Primo cerotto in ritardo: preservativo per 7 giorni.',
      'Cambio in settimana 2 o 3 in ritardo fino a 48 ore: cambialo, protezione mantenuta. Oltre 48 ore: nuovo ciclo e preservativo per 7 giorni.',
    ],
    alarm: CHC_ALARM, less: CHC_LESS, contra: [...CHC_CONTRA, 'Efficacia ridotta sopra i 90 kg'],
  },
  pill: {
    how: ['Una pillola al giorno alla stessa ora. Nella pausa (o con le pillole placebo) arriva il sanguinamento.'],
    miss: [
      'Ritardo sotto le 12 ore: prendila subito, protezione mantenuta.',
      'Oltre 12 ore in settimana 1: prendila, preservativo per 7 giorni. Rapporti nei 7 giorni prima: senti il medico.',
      'Oltre 12 ore in settimana 2: prendila; se le 7 precedenti erano regolari, niente protezione extra.',
      'Oltre 12 ore in settimana 3: finisci il blister e inizia il nuovo senza pausa.',
      'Vomito o diarrea forte entro 3–4 ore: conta come dimenticata.',
    ],
    alarm: CHC_ALARM, less: CHC_LESS, contra: CHC_CONTRA,
  },
  pill_pop: {
    how: ['Pillola solo progestinica: si prende ogni giorno senza pausa.'],
    miss: [
      'Desogestrel: ritardo sotto le 12 ore va bene. Oltre: prendila e preservativo per 7 giorni.',
      'Minipillola tradizionale: margine di sole 3 ore. Oltre: prendila e preservativo per 2 giorni.',
      'Vomito o diarrea forte entro 3–4 ore: conta come dimenticata.',
    ],
    alarm: ['Forte dolore alla pancia (rara gravidanza extrauterina)', 'Pelle o occhi gialli'],
    less: CHC_LESS, contra: ['Tumori ormono-dipendenti', 'Malattie gravi del fegato'],
  },
  injection: {
    how: ['Un\'iniezione ogni 12 settimane.', 'Il ciclo spesso diventa irregolare o scompare: è normale.', 'Dopo lo stop la fertilità può tornare anche dopo alcuni mesi.'],
    miss: ['Fino a 13 settimane dalla precedente: fai l\'iniezione, nessuna protezione extra.', 'Oltre: preservativo e senti il medico, potrebbe servire un test.'],
    alarm: ['Mal di testa forte e insolito', 'Dolore o gonfiore a una gamba', 'Pelle o occhi gialli'],
    less: [], contra: ['Uso lungo: il medico valuta la salute delle ossa'],
  },
  implant: {
    how: ['Dura 3 anni. Sanguinamenti irregolari sono comuni, soprattutto i primi mesi.'],
    miss: ['Se non lo senti più sotto la pelle: preservativo e senti il medico.'],
    alarm: ['Dolore o arrossamento forte nel punto dell\'impianto', 'Forte dolore alla pancia'],
    less: CHC_LESS.slice(0, 3), contra: [],
  },
  iud_h: {
    how: ['Durata: Mirena 8 anni, Kyleena 5, Jaydess 3. Imposta la tua in Altro.', 'Il ciclo spesso diventa più leggero o scompare.'],
    miss: ['Se non senti più i fili o li senti più lunghi: preservativo e senti il ginecologo.'],
    alarm: ['Dolore forte al basso ventre o febbre', 'Perdite maleodoranti', 'Dolore durante i rapporti nuovo e persistente'],
    less: [], contra: [],
  },
  iud_cu: {
    how: ['Senza ormoni: il ciclo resta naturale, a volte più abbondante e doloroso.', 'Dura 5–10 anni secondo il modello.'],
    miss: ['Se non senti più i fili: preservativo e senti il ginecologo.'],
    alarm: ['Dolore forte al basso ventre o febbre', 'Perdite maleodoranti', 'Ciclo in ritardo: fai un test'],
    less: [], contra: [],
  },
  none: {
    how: ['Il ciclo dura in media 28 giorni, ma da 21 a 35 è normale.', 'L\'ovulazione avviene circa 14 giorni prima del ciclo successivo.', 'La finestra fertile è di circa 6 giorni: i 5 prima dell\'ovulazione e il giorno stesso.', 'Le previsioni non sono un metodo contraccettivo.'],
    miss: [],
    alarm: ['Ciclo che dura più di 7 giorni o molto abbondante', 'Ciclo assente per più di 3 mesi', 'Dolore forte che non passa con gli antidolorifici'],
    less: [], contra: [],
  },
};

export function guideFor(state) {
  const id = state.settings.method;
  if (id === 'pill' && cfgOf(state, 'pill').breakDays === 0) return GUIDE.pill_pop;
  return GUIDE[id] || GUIDE.none;
}

const weekOf = (start, at) => Math.min(4, Math.floor((at - start) / (7 * DAY_MS)) + 1);

// Consigli attivi oggi: [{level: 'danger'|'warn'|'info', ic, title, text}]
export function advice(state, now = new Date()) {
  const id = state.settings.method;
  const m = METHODS[id];
  const out = [];
  if (!m) return out;

  if (m.kind === 'device') {
    const s = deviceStatus(state, now);
    const cfg = cfgOf(state);
    const ring = id === 'ring';
    if (s.kind === 'out' && s.outOver) {
      const w = weekOf(s.cycle.insertedAt, s.outSince);
      if (!ring) out.push({ level: 'danger', ic: 'out', title: 'Staccato da più di 24 ore', text: 'Metti subito un cerotto nuovo: inizia un nuovo ciclo. Preservativo per 7 giorni.' });
      else if (w <= 2) out.push({ level: 'danger', ic: 'out', title: `Fuori da più di ${cfg.outLimitHours} ore`, text: `Rimettilo subito e usa il preservativo per 7 giorni.${w === 1 ? ' Se hai avuto rapporti nei 7 giorni prima, senti medico o farmacista.' : ''}` });
      else out.push({ level: 'danger', ic: 'out', title: `Fuori da più di ${cfg.outLimitHours} ore (settimana 3)`, text: 'Metti subito un anello nuovo saltando la pausa, oppure fai ora la pausa e metti il nuovo entro 7 giorni.' });
    }
    // protezione extra in corso
    let until = null; let why = '';
    const cycles = deviceCycles(state);
    const c = cycles[cycles.length - 1]; const prev = cycles[cycles.length - 2];
    if (c) {
      for (const o of c.outs) {
        if (!o.back || o.back - o.at <= cfg.outLimitHours * HOUR) continue;
        if (ring && weekOf(c.insertedAt, o.at) >= 3) continue;
        const u = addDays(o.back, 7); if (!until || u > until) { until = u; why = ring ? 'L\'anello è rimasto fuori troppo a lungo.' : 'Il cerotto è rimasto staccato troppo a lungo.'; }
      }
      if (prev && prev.removedAt && !prev.swapped && c.insertedAt - prev.removedAt >= cfg.breakDays * DAY_MS + 48 * HOUR) {
        const u = addDays(c.insertedAt, 7); if (!until || u > until) { until = u; why = `Il nuovo ${ring ? 'anello' : 'cerotto'} è stato messo con 48 ore o più di ritardo.`; }
      }
      if (!ring && cfg.changeEvery) {
        let exp = new Date(c.insertedAt);
        for (const ch of c.changes) {
          exp = addDays(exp, cfg.changeEvery);
          if (ch - exp > 48 * HOUR) { const u = addDays(ch, 7); if (!until || u > until) { until = u; why = 'Il cambio è avvenuto con più di 48 ore di ritardo.'; } }
          exp = new Date(ch);
        }
      }
    }
    if (until && until > now) out.push({ level: 'warn', ic: 'shield', title: `Preservativo fino a ${fmtDay(until)}`, text: why });
    if (s.kind === 'in' && ring && now - s.cycle.insertedAt > 28 * DAY_MS) out.push({ level: 'danger', ic: 'alert', title: 'Dentro da più di 4 settimane', text: 'La protezione può ridursi: preservativo e senti medico o farmacista prima del prossimo anello.' });
    if (s.kind === 'in' && !ring && s.urgency === 'danger') out.push({ level: 'danger', ic: 'alert', title: 'Cambio in ritardo di oltre 48 ore', text: 'Metti un cerotto nuovo: inizia un nuovo ciclo. Preservativo per 7 giorni.' });
    if (s.kind === 'break') {
      const lateMs = now - s.removed - cfg.breakDays * DAY_MS;
      const what = ring ? 'l\'anello' : 'il cerotto';
      if (lateMs >= 48 * HOUR) out.push({ level: 'danger', ic: 'alert', title: 'Pausa oltre 48 ore il previsto', text: `Metti subito ${what} nuovo e usa il preservativo per 7 giorni. Rapporti durante la pausa: senti il medico.` });
      else if (lateMs > 0) out.push({ level: 'info', ic: 'clock', title: `Metti ${what} appena puoi`, text: 'Con meno di 48 ore di ritardo la protezione resta: non serve il preservativo.' });
    }
  }

  if (m.kind === 'pill') {
    const s = pillStatus(state, now);
    if (s.kind !== 'empty' && s.late) {
      const pop = s.cfg.breakDays === 0;
      const w = Math.ceil(s.day / 7);
      let text;
      if (pop) text = s.cfg.lateHours <= 3 ? 'Prendila subito e usa il preservativo per 2 giorni.' : 'Prendila subito e usa il preservativo per 7 giorni.';
      else if (w === 1) text = 'Prendila subito e usa il preservativo per 7 giorni. Rapporti nei 7 giorni prima: senti il medico.';
      else if (w === 2) text = 'Prendila subito. Se le 7 pillole precedenti erano regolari, niente protezione extra.';
      else text = 'Prendila subito, finisci il blister e inizia il nuovo senza pausa.';
      out.push({ level: 'danger', ic: 'pill', title: `Oltre ${s.cfg.lateHours} ore di ritardo`, text });
    }
    if (s.kind !== 'empty' && s.missed) out.push({ level: 'info', ic: 'info', title: `${s.missed} ${s.missed === 1 ? 'giorno' : 'giorni'} senza pillola registrata`, text: 'Se l\'hai davvero dimenticata, controlla la Guida al metodo.' });
  }

  if (m.kind === 'interval') {
    const s = intervalStatus(state, now);
    if (s.kind === 'active' && s.daysLeft < 0) {
      if (id === 'injection') out.push({ level: s.daysLeft < -7 ? 'danger' : 'warn', ic: 'syringe', title: 'Iniezione in ritardo', text: s.daysLeft < -7 ? 'Oltre le 13 settimane: preservativo e senti il medico.' : 'Falla al più presto: fino a 13 settimane la protezione resta.' });
      else out.push({ level: 'warn', ic: 'stetho', title: 'È ora di sostituirlo', text: 'Prenota dal medico o dal ginecologo. Fino ad allora usa anche il preservativo.' });
    }
  }

  // ritardo del ciclo
  const nb = nextBleed(state, now);
  if (nb.kind === 'late') {
    if (m.kind === 'device' || m.kind === 'pill') {
      if (nb.daysLate >= 3) out.push({ level: 'info', ic: 'drop', title: 'Nessun sanguinamento nella pausa', text: 'Con l\'uso corretto può succedere. Se hai saltato dosi o avuto vomito, fai un test di gravidanza prima di ricominciare.' });
    } else if (nb.daysLate >= 7) {
      out.push({ level: 'info', ic: 'drop', title: `Ciclo in ritardo di ${nb.daysLate} giorni`, text: 'Stress, viaggi o malattia possono spostarlo. Dopo rapporti non protetti, un test toglie ogni dubbio.' });
    }
  }
  return out;
}
