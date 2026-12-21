// Logica: stato del metodo, eventi pianificati, previsioni del ciclo, statistiche.
import { DAY_MS, dayKey, fromKey, addDays, diffDays, addKey, withTime } from './dates.js';
import { METHODS, cfgOf, eventsOf, plannedOf, eventName } from './methods.js';

const BLEED = new Set(['light', 'medium', 'heavy']);
const HOUR = 3600000;

// ---------------- statistica ----------------
export function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function mad(arr) {
  const c = median(arr);
  return median(arr.map((x) => Math.abs(x - c)));
}
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

// ---------------- sanguinamenti ----------------
export function bleedEpisodes(days) {
  const keys = Object.keys(days).filter((k) => BLEED.has(days[k].flow)).sort();
  const eps = [];
  for (const k of keys) {
    const last = eps[eps.length - 1];
    if (last && diffDays(last.end, k) <= 2) { last.end = k; last.days.push(k); }
    else eps.push({ start: k, end: k, days: [k] });
  }
  eps.forEach((e) => { e.length = diffDays(e.start, e.end) + 1; });
  return eps;
}

function ongoingBleed(state, today) {
  const eps = bleedEpisodes(state.days);
  const last = eps[eps.length - 1];
  // In corso solo se oggi è segnato: un giorno non segnato dopo il ciclo non conta come mestruazioni
  if (last && last.end === today) return last;
  return null;
}

// ---------------- anello / cerotto ----------------
export function deviceCycles(state, id = state.settings.method) {
  const cycles = [];
  let cur = null;
  for (const e of eventsOf(state, id)) {
    const at = new Date(e.at);
    if (e.type === 'insert') {
      if (cur && !cur.removedAt) { cur.removedAt = at; cur.swapped = true; }
      cur = { insertedAt: at, insertId: e.id, lastChange: at, changes: [], removedAt: null, removeId: null, outs: [] };
      cycles.push(cur);
    } else if (e.type === 'change') {
      if (cur && !cur.removedAt) { cur.changes.push(at); cur.lastChange = at; }
    } else if (e.type === 'remove') {
      if (cur && !cur.removedAt) { cur.removedAt = at; cur.removeId = e.id; }
    } else if (e.type === 'out') {
      if (cur && !cur.removedAt) cur.outs.push({ at, back: null });
    } else if (e.type === 'back') {
      const o = cur && cur.outs[cur.outs.length - 1];
      if (o && !o.back) o.back = at;
    }
  }
  const now = new Date();
  cycles.forEach((c, i) => {
    const next = cycles[i + 1];
    c.nextInsertAt = next ? next.insertedAt : null;
    c.breakMs = c.removedAt && next && !c.swapped ? next.insertedAt - c.removedAt : null;
    c.inMs = c.removedAt ? c.removedAt - c.insertedAt : null;
    c.outMs = c.outs.reduce((s, o) => s + ((o.back || c.removedAt || now) - o.at), 0);
    c.maxOutMs = c.outs.reduce((m, o) => Math.max(m, (o.back || c.removedAt || now) - o.at), 0);
  });
  return cycles;
}

// Eventi pianificati dall'utente come coda {type, at, planned, id, reminded}
function pendingPlanned(state, id, now) {
  return plannedOf(state, id, now).map((e) => ({ type: e.type, at: new Date(e.at), planned: true, id: e.id, reminded: !!e.reminded }));
}
// Un evento pianificato prende il posto di quello calcolato dello stesso tipo, o viene prima se è precedente
function takePlanned(next, pending) {
  const p = pending[0];
  const t = next.type === 'change-cycle' ? 'change' : next.type;
  if (p && (p.type === t || p.at <= next.at)) return pending.shift();
  return next;
}

// Prossimo evento previsto (cambio settimanale, rimozione, inserimento) per anello/cerotto
function deviceNext(state, c, cfg) {
  if (!c.removedAt) {
    const removeAt = addDays(c.insertedAt, cfg.inDays);
    if (cfg.changeEvery) {
      const nextChange = addDays(c.lastChange, cfg.changeEvery);
      if (nextChange < addDays(removeAt, -1)) return { type: 'change', at: nextChange };
    }
    return { type: cfg.mode === 'continuous' ? 'change-cycle' : 'remove', at: removeAt };
  }
  const ins = addDays(c.removedAt, cfg.breakDays);
  ins.setHours(c.insertedAt.getHours(), c.insertedAt.getMinutes(), 0, 0);
  return { type: 'insert', at: ins };
}

export function deviceStatus(state, now = new Date()) {
  const cfg = cfgOf(state);
  const cycles = deviceCycles(state);
  const c = cycles[cycles.length - 1];
  const pending = pendingPlanned(state, state.settings.method, now);
  if (!c) return { kind: 'empty', cycles, cfg, next: pending[0] || null };
  const next = takePlanned(deviceNext(state, c, cfg), pending);
  if (!c.removedAt) {
    // giorni di calendario, come nel Calendario e nell'anello del ciclo
    const day = diffDays(c.insertedAt, now) + 1;
    const week = Math.min(Math.ceil(day / 7), 4);
    const base = { cycles, cycle: c, cfg, next, day, week, inserted: c.insertedAt };
    const open = c.outs.find((o) => !o.back);
    if (open) {
      const outFor = now - open.at;
      return { ...base, kind: 'out', outSince: open.at, outFor, outLimit: cfg.outLimitHours * HOUR, outOver: outFor > cfg.outLimitHours * HOUR };
    }
    let urgency = 'ok';
    if (now > new Date(next.at.getTime() + cfg.lateHours * HOUR)) urgency = 'danger';
    else if (now > next.at) urgency = 'late';
    else if (next.at - now < DAY_MS) urgency = 'soon';
    return { ...base, kind: 'in', urgency };
  }
  const day = diffDays(c.removedAt, now) + 1;
  let urgency = 'ok';
  if (now > next.at) urgency = 'late';
  else if (next.at - now < DAY_MS) urgency = 'soon';
  return { cycles, cycle: c, cfg, next, kind: 'break', removed: c.removedAt, day, urgency };
}

export function devicePhaseOn(cycles, key) {
  const d = fromKey(key);
  const dEnd = addDays(d, 1);
  for (let i = cycles.length - 1; i >= 0; i--) {
    const c = cycles[i];
    if (c.insertedAt >= dEnd) continue;
    const end = c.removedAt || new Date(8.64e15);
    if (d < end) { const day = diffDays(c.insertedAt, d) + 1; return { phase: 'in', day, week: Math.min(Math.ceil(day / 7), 4), cycle: c }; }
    if (!c.nextInsertAt || d < c.nextInsertAt) {
      const day = diffDays(c.removedAt, d) + 1;
      if (!c.nextInsertAt && day > 14) return null;
      return { phase: 'break', day, cycle: c };
    }
    return null;
  }
  return null;
}

// ---------------- pillola ----------------
export function pillStatus(state, now = new Date()) {
  const cfg = cfgOf(state, 'pill');
  const evs = eventsOf(state, 'pill');
  const today = dayKey(now);
  const packs = evs.filter((e) => e.type === 'pack' && dayKey(e.at) <= today);
  if (!packs.length) return { kind: 'empty', cfg };
  const len = cfg.activeDays + cfg.breakDays;
  let start = dayKey(packs[packs.length - 1].at);
  // se il blister è finito senza registrarne uno nuovo, si assume la ripartenza puntuale
  while (diffDays(start, today) >= len) start = addKey(start, len);
  const day = diffDays(start, today) + 1;
  const takenKeys = new Set(evs.filter((e) => e.type === 'pill').map((e) => dayKey(e.at)));
  const takenToday = evs.filter((e) => e.type === 'pill' && dayKey(e.at) === today).pop();
  const active = day <= cfg.activeDays;
  // si contano solo i giorni da quando si registrano le pillole nell'app
  const firstPill = [...takenKeys].sort()[0];
  let missed = 0;
  for (let i = 0; i < Math.min(day - 1, cfg.activeDays); i++) {
    const k = addKey(start, i);
    if (firstPill && k > firstPill && !takenKeys.has(k)) missed++;
  }
  const due = withTime(now, state.settings.reminderTime);
  const late = active && !takenToday && now - due > cfg.lateHours * HOUR;
  const breakStart = cfg.breakDays ? addKey(start, cfg.activeDays) : null;
  const nextPack = withTime(fromKey(addKey(start, len)), state.settings.reminderTime);
  return { kind: active ? 'active' : 'break', cfg, start, day, len, active, takenToday, takenKeys, missed, late, due, breakStart, nextPack };
}

// ---------------- metodi a scadenza (iniezione, impianto, spirale) ----------------
export function intervalStatus(state, now = new Date()) {
  const cfg = cfgOf(state);
  const doses = eventsOf(state, state.settings.method, now).filter((e) => e.type === 'dose');
  const planned = pendingPlanned(state, state.settings.method, now)[0];
  if (!doses.length) return { kind: 'empty', cfg, next: planned || null };
  const last = new Date(doses[doses.length - 1].at);
  let due = withTime(addDays(last, cfg.everyDays), state.settings.reminderTime);
  if (planned) due = planned.at;
  const daysLeft = diffDays(now, due);
  let urgency = 'ok';
  if (daysLeft < 0) urgency = 'late';
  else if (daysLeft <= cfg.warnDays) urgency = 'soon';
  return { kind: 'active', cfg, last, due, daysLeft, urgency, planned: planned || null };
}

// ---------------- eventi futuri (per Oggi, calendario, promemoria) ----------------
export function upcomingEvents(state, count = 12, now = new Date()) {
  const id = state.settings.method;
  const m = METHODS[id];
  const out = [];
  if (!m) return out;
  const pending = pendingPlanned(state, id, now);
  if (m.kind === 'device') {
    const cfg = cfgOf(state);
    const st = deviceStatus(state, now);
    let c = st.cycle ? { insertedAt: st.cycle.insertedAt, lastChange: st.cycle.lastChange, removedAt: st.cycle.removedAt } : null;
    while (out.length < count) {
      const ev = c ? takePlanned(deviceNext(state, c, cfg), pending) : pending.shift();
      if (!ev) break;
      const type = ev.type === 'change-cycle' ? 'change' : ev.type;
      out.push({ ...ev, type, at: new Date(ev.at) });
      if (type === 'change' && c && !(ev.type === 'change-cycle')) c = { ...c, lastChange: ev.at };
      else if (type === 'remove') c = { ...(c || { insertedAt: addDays(ev.at, -cfg.inDays), lastChange: ev.at }), removedAt: ev.at };
      else c = { insertedAt: ev.at, lastChange: ev.at, removedAt: null };
    }
    return out;
  }
  if (m.kind === 'pill') {
    const cfg = cfgOf(state, 'pill');
    const st = pillStatus(state, now);
    const len = cfg.activeDays + cfg.breakDays;
    const plannedPack = pending.find((e) => e.type === 'pack');
    const first = plannedPack ? plannedPack.at : st.kind !== 'empty' ? st.nextPack : null;
    if (!first) return out;
    if (st.kind !== 'empty' && cfg.breakDays && (!plannedPack || fromKey(st.breakStart) < plannedPack.at)) out.push({ type: 'break', at: withTime(fromKey(st.breakStart), state.settings.reminderTime) });
    for (let i = 0; i < count; i++) {
      const packAt = addDays(first, i * len);
      out.push(i === 0 && plannedPack ? plannedPack : { type: 'pack', at: packAt });
      if (cfg.breakDays) out.push({ type: 'break', at: addDays(packAt, cfg.activeDays) });
    }
    return out.filter((e) => e.at > now).sort((a, b) => a.at - b.at).slice(0, count);
  }
  if (m.kind === 'interval') {
    const st = intervalStatus(state, now);
    if (st.kind === 'active') out.push(st.planned || { type: 'dose', at: st.due });
    else if (st.next) out.push(st.next);
  }
  return out;
}

export function eventTitle(state, type) {
  return eventName(state.settings.method, type, true);
}

// ---------------- previsione del ciclo ----------------
// Sanguinamento da sospensione: a partire da una data "trigger" (rimozione o inizio pausa)
function withdrawalTriggers(state) {
  const m = METHODS[state.settings.method];
  if (m.kind === 'device') {
    return deviceCycles(state).filter((c) => c.removedAt && !c.swapped).map((c) => dayKey(c.removedAt));
  }
  if (m.kind === 'pill') {
    const cfg = cfgOf(state, 'pill');
    if (!cfg.breakDays) return [];
    return eventsOf(state, 'pill').filter((e) => e.type === 'pack').map((e) => addKey(dayKey(e.at), cfg.activeDays));
  }
  return [];
}

export function withdrawalStats(state) {
  const eps = bleedEpisodes(state.days);
  const matched = [];
  for (const t of withdrawalTriggers(state)) {
    const ep = eps.find((e) => { const o = diffDays(t, e.start); return o >= -1 && o <= 7; });
    if (ep) matched.push({ trigger: t, ep, offset: diffDays(t, ep.start), length: ep.length });
  }
  const offs = matched.map((x) => x.offset);
  const lens = matched.map((x) => x.length);
  return {
    matched,
    offset: offs.length ? Math.round(median(offs)) : 2,
    length: lens.length ? Math.round(median(lens)) : 4,
    half: offs.length >= 3 ? Math.max(1, Math.ceil(mad(offs) * 1.5)) : 1,
    samples: matched.length,
  };
}

// Algoritmo statistico (ispirato a freeperiod): mediana degli ultimi 6 cicli validi,
// fascia di incertezza da MAD (deviazione assoluta mediana).
export function statPrediction(state, now = new Date()) {
  const today = dayKey(now);
  const eps = bleedEpisodes(state.days).filter((e) => e.start <= today);
  const natural = !!METHODS[state.settings.method]?.natural;
  if (!eps.length) return { kind: 'nodata' };
  const last = eps[eps.length - 1];
  const cycleDay = diffDays(last.start, today) + 1;
  const lengths = [];
  for (let i = 1; i < eps.length; i++) {
    const n = diffDays(eps[i - 1].start, eps[i].start);
    if (n >= 15 && n <= 90) lengths.push(n);
  }
  // ultimi 12 cicli; con almeno 4 si scartano i valori anomali (es. un ciclo saltato o uno doppio)
  let recent = lengths.slice(-12);
  if (recent.length >= 4) {
    const md = median(recent); const dv = Math.max(4, 3 * 1.4826 * mad(recent));
    const kept = recent.filter((x) => Math.abs(x - md) <= dv);
    if (kept.length >= 3) recent = kept;
  }
  const plen = eps.slice(-12).map((e) => e.length).filter((n) => n <= 12);
  const periodLength = plen.length ? Math.round(median(plen)) : 5;
  let centre; let half; let spread; let basis;
  if (!recent.length) {
    if (!natural) return { kind: 'need', cycleDay, samples: 0 };
    centre = state.settings.typicalCycle || 28; half = 3; spread = 2.5; basis = 'user';
  } else {
    centre = Math.round(median(recent.slice(-6)));
    const mn = Math.min(...recent); const mx = Math.max(...recent);
    if (recent.length <= 2) { half = Math.max(2, Math.ceil((mx - mn) / 2)); spread = Math.max(1.5, (mx - mn) / 2); basis = 'early'; }
    else { const d = mad(recent); half = Math.max(1, Math.ceil(d * 1.5)); spread = Math.max(1, d * 1.4826); basis = 'history'; }
    if (half > 7) return { kind: 'varies', min: mn, max: mx, samples: recent.length, cycleDay };
  }
  const centreKey = addKey(last.start, centre);
  const earliest = addKey(centreKey, -half);
  const latest = addKey(centreKey, half);
  const base = { centre: centreKey, earliest, latest, half, spread, periodLength, cycleLength: centre, basis, samples: recent.length, cycleDay, lastStart: last.start };
  if (today > latest) return { ...base, kind: 'late', daysLate: diffDays(centreKey, today) };
  return { ...base, kind: 'range' };
}

// Probabilità giorno per giorno (distribuzione normale dell'inizio): 'likely' ≥60%, 'possible' ≥30%
function chances(centreKey, spread, length, possibleFrom = 0.3) {
  const reach = Math.ceil(spread * 4);
  const w = []; for (let i = -reach; i <= reach; i++) w.push(Math.exp(-(i * i) / (2 * spread * spread)));
  const tot = w.reduce((a, b) => a + b, 0);
  const out = {};
  for (let off = -reach; off < reach + length; off++) {
    let p = 0; for (let j = off - length + 1; j <= off; j++) p += w[j + reach] || 0;
    p /= tot;
    if (p >= 0.6) out[addKey(centreKey, off)] = 'likely';
    else if (p >= possibleFrom) out[addKey(centreKey, off)] = 'possible';
  }
  return out;
}

// Prossimo ciclo per la schermata Oggi
export function nextBleed(state, now = new Date()) {
  const today = dayKey(now);
  const m = METHODS[state.settings.method];
  const ongoing = ongoingBleed(state, today);
  if (ongoing) return { kind: 'ongoing', day: diffDays(ongoing.start, today) + 1, start: ongoing.start };

  if (m.kind === 'device' || m.kind === 'pill') {
    const ws = withdrawalStats(state);
    let trigger = null;
    if (m.kind === 'device') {
      const st = deviceStatus(state, now);
      if (st.kind === 'empty') return { kind: 'none' };
      if (st.kind === 'break') {
        const t = dayKey(st.removed);
        const startedAfter = bleedEpisodes(state.days).some((e) => diffDays(t, e.start) >= -1);
        if (!startedAfter) trigger = t;
      }
      if (!trigger) {
        const rem = upcomingEvents(state, 6, now).find((e) => e.type === 'remove');
        if (!rem) return { kind: 'continuous' };
        trigger = dayKey(rem.at);
      }
    } else {
      const st = pillStatus(state, now);
      if (st.kind === 'empty') return { kind: 'none' };
      if (!st.cfg.breakDays) return { kind: 'continuous' };
      trigger = st.breakStart;
      const startedAfter = bleedEpisodes(state.days).some((e) => diffDays(trigger, e.start) >= -1);
      if (trigger < addKey(today, -7) || startedAfter) trigger = addKey(st.breakStart, st.len);
    }
    const centre = addKey(trigger, ws.offset);
    const earliest = addKey(centre, -ws.half);
    const latest = addKey(centre, ws.half);
    if (today > latest) return { kind: 'late', daysLate: diffDays(centre, today), centre, earliest, latest, periodLength: ws.length, samples: ws.samples, withdrawal: true };
    return { kind: 'range', centre, earliest, latest, periodLength: ws.length, samples: ws.samples, withdrawal: true };
  }
  const p = statPrediction(state, now);
  if (!m.natural && p.kind === 'range' && p.samples < 2) return { kind: 'need' };
  return p;
}

// Mappa per il calendario: key -> {bleed: 'likely'|'possible', fertile, ovulation, planned: [{type, at}]}
export function predictions(state, horizonDays = 120, now = new Date()) {
  const map = {};
  const mark = (k, prop, v = true) => { (map[k] = map[k] || {})[prop] = v; };
  const today = dayKey(now);
  const m = METHODS[state.settings.method];

  for (const e of upcomingEvents(state, 40, now)) {
    const k = dayKey(e.at);
    if (diffDays(today, k) > horizonDays) break;
    (map[k] = map[k] || {}).planned = [...(map[k]?.planned || []), e];
  }

  if (m.kind === 'device' || m.kind === 'pill') {
    const ws = withdrawalStats(state);
    const nb = nextBleed(state, now);
    const triggers = [];
    if (nb.kind === 'range' || nb.kind === 'late') triggers.push(addKey(nb.centre, -ws.offset));
    if (m.kind === 'device') {
      for (const e of upcomingEvents(state, 40, now)) if (e.type === 'remove') triggers.push(dayKey(e.at));
    } else {
      const st = pillStatus(state, now);
      if (st.kind !== 'empty' && st.cfg.breakDays) for (let i = 1; i < 6; i++) triggers.push(addKey(st.breakStart, i * st.len));
    }
    for (const t of new Set(triggers)) {
      const c = addKey(t, ws.offset);
      for (let i = -ws.half; i < ws.length + ws.half; i++) {
        const k = addKey(c, i);
        if (k < today || diffDays(today, k) > horizonDays) continue;
        mark(k, 'bleed', i >= 0 && i < ws.length ? 'likely' : 'possible');
      }
    }
  } else {
    const p = statPrediction(state, now);
    if ((p.kind === 'range' || p.kind === 'late') && (m.natural || p.samples >= 2)) {
      let centre = p.kind === 'late' ? today : p.centre;
      const first = chances(centre, p.spread, p.periodLength);
      const second = p.basis === 'user' ? {} : chances(addKey(centre, p.cycleLength), p.spread * Math.SQRT2, p.periodLength, 0.2);
      for (const [k, v] of Object.entries({ ...second, ...first })) if (k >= today) mark(k, 'bleed', v);
      if (m.kind === 'none' && state.settings.showFertile && p.kind === 'range') {
        for (const c of [p.centre, addKey(p.centre, p.cycleLength)]) {
          const ov = addKey(c, -14);
          if (ov < today) continue;
          mark(ov, 'ovulation');
          for (let i = -5; i <= 1; i++) mark(addKey(ov, i), 'fertile');
        }
      }
    }
  }
  return map;
}

// ---------------- analisi ----------------
export function deviceReport(state) {
  const cfg = cfgOf(state);
  const cycles = deviceCycles(state);
  const ws = withdrawalStats(state);
  const rows = cycles.map((c, i) => {
    const plannedRemoval = addDays(c.insertedAt, cfg.inDays);
    const removalDelayH = c.removedAt && !c.swapped ? (c.removedAt - plannedRemoval) / HOUR : null;
    const breakDelayH = c.breakMs != null ? (c.nextInsertAt - addDays(c.removedAt, cfg.breakDays)) / HOUR : null;
    const mt = c.removedAt ? ws.matched.find((x) => x.trigger === dayKey(c.removedAt)) : null;
    let spotDays = 0;
    const end = c.removedAt || new Date();
    for (let d = addDays(c.insertedAt, 1); d < end; d = addDays(d, 1)) {
      const f = (state.days[dayKey(d)] || {}).flow;
      if (f && f !== 'none') spotDays++;
    }
    return {
      n: i + 1, cycle: c,
      inDays: c.inMs != null ? c.inMs / DAY_MS : null,
      breakDays: c.breakMs != null ? c.breakMs / DAY_MS : null,
      removalDelayH, breakDelayH,
      outs: c.outs.length, outHours: c.outMs / HOUR, maxOutHours: c.maxOutMs / HOUR,
      bleedOffset: mt ? mt.offset : null, bleedLength: mt ? mt.length : null, spotDays,
    };
  });
  const closed = rows.filter((r) => r.removalDelayH != null);
  const onTime = closed.filter((r) => Math.abs(r.removalDelayH) <= 12 && (r.breakDelayH == null || r.breakDelayH <= 12));
  return {
    rows, ws, cfg,
    adherence: closed.length ? Math.round((onTime.length / closed.length) * 100) : null,
    closedCount: closed.length,
    longOut: rows.filter((r) => r.maxOutHours > cfg.outLimitHours).length,
  };
}

export function pillReport(state, now = new Date()) {
  const cfg = cfgOf(state, 'pill');
  const evs = eventsOf(state, 'pill');
  const packs = evs.filter((e) => e.type === 'pack').map((e) => dayKey(e.at));
  if (!packs.length) return null;
  const taken = new Set(evs.filter((e) => e.type === 'pill').map((e) => dayKey(e.at)));
  const today = dayKey(now);
  let activeDays = 0; let takenDays = 0; let lateDays = 0;
  const lateKeys = new Set();
  for (const e of evs.filter((x) => x.type === 'pill')) {
    const due = withTime(new Date(e.at), state.settings.reminderTime);
    if (new Date(e.at) - due > cfg.lateHours * HOUR) lateKeys.add(dayKey(e.at));
  }
  const len = cfg.activeDays + cfg.breakDays;
  const firstPill = [...taken].sort()[0];
  if (!firstPill) return { activeDays: 0, takenDays: 0, missed: 0, lateDays: 0, adherence: null, packs: packs.length };
  for (let k = firstPill > packs[0] ? firstPill : packs[0]; k < today; k = addKey(k, 1)) {
    const lastPack = packs.filter((p) => p <= k).pop();
    let d = diffDays(lastPack, k) % len;
    if (d < cfg.activeDays) { activeDays++; if (taken.has(k)) takenDays++; if (lateKeys.has(k)) lateDays++; }
  }
  return { activeDays, takenDays, missed: activeDays - takenDays, lateDays, adherence: activeDays ? Math.round((takenDays / activeDays) * 100) : null, packs: packs.length };
}

export function phaseOfDay(state, key, cycles) {
  const m = METHODS[state.settings.method];
  if (m.kind === 'device') {
    const p = devicePhaseOn(cycles, key);
    if (!p) return null;
    return p.phase === 'in' ? (p.week >= 4 ? 'Oltre 3 settimane' : `Settimana ${p.week}`) : 'Pausa';
  }
  if (m.kind === 'pill') {
    const st = pillStatus(state, fromKey(key));
    if (st.kind === 'empty') return null;
    return st.active ? `Settimana ${Math.min(Math.ceil(st.day / 7), 4)}` : 'Pausa';
  }
  const f = (state.days[key] || {}).flow;
  if (BLEED.has(f)) return 'Mestruazioni';
  const eps = bleedEpisodes(state.days);
  const nextEp = eps.find((e) => e.start > key);
  if (nextEp && diffDays(key, nextEp.start) <= 7) return 'Premestruale';
  const prev = [...eps].reverse().find((e) => e.start <= key);
  if (prev && diffDays(prev.start, key) < 14) return 'Prima metà';
  if (prev) return 'Seconda metà';
  return null;
}

export function symptomStats(state, sinceDays = 180, now = new Date()) {
  const cycles = METHODS[state.settings.method].kind === 'device' ? deviceCycles(state) : [];
  const since = dayKey(addDays(now, -sinceDays));
  const byPhase = {}; const total = {}; const moods = {};
  let painSum = 0; let painN = 0;
  for (const [k, d] of Object.entries(state.days)) {
    if (k < since) continue;
    const ph = phaseOfDay(state, k, cycles) || 'Altro';
    const b = (byPhase[ph] = byPhase[ph] || { days: 0, counts: {} });
    b.days++;
    for (const s of d.symptoms || []) { b.counts[s] = (b.counts[s] || 0) + 1; total[s] = (total[s] || 0) + 1; }
    for (const mo of d.moods || []) moods[mo] = (moods[mo] || 0) + 1;
    if (typeof d.pain === 'number' && d.pain > 0) { painSum += d.pain; painN++; }
  }
  return { byPhase, total, moods, avgPain: painN ? painSum / painN : null, painDays: painN };
}

export function cycleLengths(state) {
  const eps = bleedEpisodes(state.days);
  const out = [];
  for (let i = 1; i < eps.length; i++) {
    const n = diffDays(eps[i - 1].start, eps[i].start);
    if (n >= 15 && n <= 90) out.push({ start: eps[i - 1].start, length: n });
  }
  return { eps, cycles: out, periodMedian: eps.length ? Math.round(median(eps.map((e) => e.length))) : null };
}

export { avg };
