// Logica: ricostruzione dei cicli dell'anello, stato attuale, previsioni, statistiche.
import { DAY_MS, dayKey, fromKey, addDays, diffDays, addKey } from './dates.js';

const BLEED = new Set(['light', 'medium', 'heavy']);
const HOUR = 3600000;

// ---------- Anello ----------

export function ringCycles(events) {
  const cycles = [];
  let cur = null;
  for (const e of events) {
    const at = new Date(e.at);
    if (e.type === 'insert') {
      if (cur && !cur.removedAt) { cur.removedAt = at; cur.swapped = true; cur.removeId = null; }
      cur = { insertedAt: at, insertId: e.id, removedAt: null, removeId: null, outs: [] };
      cycles.push(cur);
    } else if (e.type === 'remove') {
      if (cur && !cur.removedAt) { cur.removedAt = at; cur.removeId = e.id; }
    } else if (e.type === 'out') {
      if (cur && !cur.removedAt) cur.outs.push({ at, back: null, id: e.id });
    } else if (e.type === 'back') {
      const last = cur && cur.outs[cur.outs.length - 1];
      if (last && !last.back) { last.back = at; last.backId = e.id; }
    }
  }
  // intervallo di pausa = da rimozione al successivo inserimento
  for (let i = 0; i < cycles.length; i++) {
    const c = cycles[i];
    const next = cycles[i + 1];
    c.nextInsertAt = next ? next.insertedAt : null;
    c.breakMs = c.removedAt && next && !c.swapped ? next.insertedAt - c.removedAt : null;
    c.inMs = c.removedAt ? c.removedAt - c.insertedAt : null;
    c.outMs = c.outs.reduce((sum, o) => sum + ((o.back || (c.removedAt || new Date())) - o.at), 0);
    c.maxOutMs = c.outs.reduce((m, o) => Math.max(m, (o.back || (c.removedAt || new Date())) - o.at), 0);
  }
  return cycles;
}

export function ringStatus(state, now = new Date()) {
  const cfg = state.settings.ring;
  const cycles = ringCycles(state.ringEvents);
  const last = cycles[cycles.length - 1];
  if (!last) return { kind: 'empty', cycles };

  if (!last.removedAt) {
    const inserted = last.insertedAt;
    const planned = addDays(inserted, cfg.inDays);
    const limit = addDays(inserted, cfg.maxDays);
    const day = Math.floor((now - inserted) / DAY_MS) + 1;
    const openOut = last.outs.find((o) => !o.back);
    const week = Math.min(Math.ceil(day / 7), 4);
    const base = { cycles, cycle: last, inserted, planned, limit, day, week, continuous: cfg.mode === 'continuous' };
    if (openOut) {
      const outFor = now - openOut.at;
      return { ...base, kind: 'out', outSince: openOut.at, outFor, outLimit: cfg.outLimitHours * HOUR, outOver: outFor > cfg.outLimitHours * HOUR };
    }
    let urgency = 'ok';
    if (now > limit) urgency = 'danger';
    else if (now > planned) urgency = 'late';
    else if (planned - now < DAY_MS) urgency = 'soon';
    return { ...base, kind: 'in', urgency };
  }

  const removed = last.removedAt;
  // stesso giorno della settimana, all'ora abituale di inserimento
  const planned = addDays(removed, cfg.breakDays);
  planned.setHours(last.insertedAt.getHours(), last.insertedAt.getMinutes(), 0, 0);
  const day = Math.floor((now - removed) / DAY_MS) + 1;
  let urgency = 'ok';
  if (now > planned) urgency = 'late';
  else if (planned - now < DAY_MS) urgency = 'soon';
  return { cycles, cycle: last, kind: 'break', removed, planned, day, urgency };
}

// Prossimi eventi pianificati (rimozione/inserimento/cambio) a partire dallo stato attuale
export function upcomingRingEvents(state, count = 12, now = new Date()) {
  const cfg = state.settings.ring;
  const st = ringStatus(state, now);
  const out = [];
  if (st.kind === 'empty') return out;
  const continuous = cfg.mode === 'continuous';
  let t; let next;
  if (st.kind === 'in' || st.kind === 'out') { t = st.planned; next = continuous ? 'change' : 'remove'; }
  else { t = st.planned; next = 'insert'; }
  while (out.length < count) {
    out.push({ type: next, at: new Date(t) });
    if (next === 'remove') { t = addDays(t, cfg.breakDays); next = 'insert'; }
    else { t = addDays(t, cfg.inDays); next = continuous ? 'change' : 'remove'; }
  }
  return out;
}

// In che fase dell'anello era un certo giorno
export function ringPhaseOn(cycles, key, cfg) {
  const d = fromKey(key);
  const dEnd = addDays(d, 1);
  for (let i = cycles.length - 1; i >= 0; i--) {
    const c = cycles[i];
    if (c.insertedAt < dEnd) {
      const end = c.removedAt || new Date(8640000000000000);
      if (d < end) {
        const day = diffDays(c.insertedAt, d) + 1;
        return { phase: 'in', day, week: Math.min(Math.ceil(day / 7), 4), cycle: c };
      }
      if (c.nextInsertAt ? d < c.nextInsertAt : true) {
        const day = diffDays(c.removedAt, d) + 1;
        if (!c.nextInsertAt && day > (cfg ? cfg.breakDays + 7 : 14)) return null;
        return { phase: 'break', day, cycle: c };
      }
      return null;
    }
  }
  return null;
}

// ---------- Sanguinamenti ----------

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

function avg(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null; }
function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Abbina ogni sanguinamento "da sospensione" alla rimozione dell'anello che lo precede
export function withdrawalStats(state) {
  const cycles = ringCycles(state.ringEvents).filter((c) => c.removedAt && !c.swapped);
  const eps = bleedEpisodes(state.days);
  const matched = [];
  for (const c of cycles) {
    const rk = dayKey(c.removedAt);
    const ep = eps.find((e) => { const o = diffDays(rk, e.start); return o >= -1 && o <= 7; });
    if (ep) matched.push({ cycle: c, ep, offset: diffDays(rk, ep.start), length: ep.length });
  }
  const offsets = matched.map((m) => m.offset);
  const lengths = matched.map((m) => m.length);
  return {
    matched,
    offset: offsets.length ? Math.round(median(offsets)) : 2,
    length: lengths.length ? Math.round(median(lengths)) : 4,
    samples: matched.length,
  };
}

// Statistiche del ciclo naturale (metodo "nessuno")
export function naturalStats(state) {
  const eps = bleedEpisodes(state.days);
  const intervals = [];
  for (let i = 1; i < eps.length; i++) {
    const n = diffDays(eps[i - 1].start, eps[i].start);
    if (n >= 15 && n <= 60) intervals.push(n);
  }
  const recent = intervals.slice(-6);
  const cycle = recent.length ? Math.round(avg(recent)) : state.settings.typicalCycle;
  const lens = eps.slice(-6).map((e) => e.length).filter((n) => n <= 12);
  const period = lens.length ? Math.round(avg(lens)) : state.settings.typicalPeriod;
  const spread = recent.length >= 2 ? Math.max(...recent) - Math.min(...recent) : null;
  return { eps, intervals, cycle, period, spread, samples: recent.length, lastStart: eps.length ? eps[eps.length - 1].start : null };
}

// ---------- Previsioni per il calendario ----------
// Restituisce mappa key -> {predBleed, fertile, ovulation, plannedInsert, plannedRemove, plannedChange}
export function predictions(state, horizonDays = 120, now = new Date()) {
  const map = {};
  const mark = (k, prop, val = true) => { (map[k] = map[k] || {})[prop] = val; };
  const today = dayKey(now);
  const method = state.settings.method;

  if (method === 'ring') {
    const ws = withdrawalStats(state);
    const st = ringStatus(state, now);
    const events = upcomingRingEvents(state, Math.ceil(horizonDays / 14) + 2, now);
    for (const e of events) {
      const k = dayKey(e.at);
      if (diffDays(today, k) > horizonDays) break;
      mark(k, e.type === 'insert' ? 'plannedInsert' : e.type === 'remove' ? 'plannedRemove' : 'plannedChange', e.at);
      if (e.type === 'remove') {
        for (let i = 0; i < ws.length; i++) mark(addKey(k, ws.offset + i), 'predBleed');
      }
    }
    // pausa in corso e sanguinamento non ancora registrato
    if (st.kind === 'break') {
      const rk = dayKey(st.removed);
      const started = bleedEpisodes(state.days).some((e) => diffDays(rk, e.start) >= -1);
      if (!started) for (let i = 0; i < ws.length; i++) { const k = addKey(rk, ws.offset + i); if (k >= today) mark(k, 'predBleed'); }
    }
  } else if (method === 'none') {
    const ns = naturalStats(state);
    if (ns.lastStart) {
      let start = addKey(ns.lastStart, ns.cycle);
      // se in ritardo, la previsione resta su oggi
      while (diffDays(today, start) <= horizonDays) {
        if (start >= today || diffDays(start, today) < ns.period) {
          for (let i = 0; i < ns.period; i++) mark(addKey(start, i), 'predBleed');
        }
        if (state.settings.showFertile) {
          const ov = addKey(start, -14);
          if (ov >= today) {
            mark(ov, 'ovulation');
            for (let i = -5; i <= 1; i++) mark(addKey(ov, i), 'fertile');
          }
        }
        start = addKey(start, ns.cycle);
      }
    }
  }
  return map;
}

export function nextNaturalPeriod(state, now = new Date()) {
  const ns = naturalStats(state);
  if (!ns.lastStart) return null;
  const today = dayKey(now);
  const next = addKey(ns.lastStart, ns.cycle);
  const late = diffDays(next, today);
  const cycleDay = diffDays(ns.lastStart, today) + 1;
  return { ...ns, next, late: late > 0 ? late : 0, cycleDay, ovulation: addKey(next, -14) };
}

// ---------- Analisi ----------

export function ringReport(state) {
  const cfg = state.settings.ring;
  const cycles = ringCycles(state.ringEvents);
  const ws = withdrawalStats(state);
  const rows = cycles.map((c, i) => {
    const plannedRemoval = addDays(c.insertedAt, cfg.inDays);
    const removalDelayH = c.removedAt && !c.swapped ? (c.removedAt - plannedRemoval) / HOUR : null;
    const breakDelayH = c.breakMs != null ? (c.nextInsertAt - addDays(c.removedAt, cfg.breakDays)) / HOUR : null;
    const m = ws.matched.find((x) => x.cycle.insertId === c.insertId);
    // spotting/sanguinamento durante l'anello
    let spotDays = 0;
    {
      const end = c.removedAt || new Date();
      for (let d = new Date(c.insertedAt); d < end; d = addDays(d, 1)) {
        const f = (state.days[dayKey(d)] || {}).flow;
        if (f && f !== 'none' && dayKey(d) !== dayKey(c.insertedAt)) spotDays++;
      }
    }
    return {
      n: i + 1, cycle: c,
      inDays: c.inMs != null ? c.inMs / DAY_MS : null,
      breakDays: c.breakMs != null ? c.breakMs / DAY_MS : null,
      removalDelayH, breakDelayH,
      outs: c.outs.length, outHours: c.outMs / HOUR, maxOutHours: c.maxOutMs / HOUR,
      bleedOffset: m ? m.offset : null, bleedLength: m ? m.length : null,
      spotDays,
    };
  });
  const closed = rows.filter((r) => r.removalDelayH != null);
  const onTime = closed.filter((r) => Math.abs(r.removalDelayH) <= 12 && (r.breakDelayH == null || r.breakDelayH <= 12));
  const longOut = rows.filter((r) => r.maxOutHours > cfg.outLimitHours).length;
  return {
    rows, ws,
    adherence: closed.length ? Math.round((onTime.length / closed.length) * 100) : null,
    closedCount: closed.length,
    longOut,
    avgSpot: rows.length ? avg(rows.map((r) => r.spotDays)) : null,
  };
}

export function phaseOfDay(state, key, cycles) {
  if (state.settings.method === 'ring') {
    const p = ringPhaseOn(cycles, key, state.settings.ring);
    if (!p) return null;
    return p.phase === 'in' ? (p.week >= 4 ? 'Anello oltre 3 sett.' : `Anello sett. ${p.week}`) : 'Pausa';
  }
  if (state.settings.method === 'none') {
    const f = (state.days[key] || {}).flow;
    if (BLEED.has(f)) return 'Mestruazioni';
    const eps = bleedEpisodes(state.days);
    const nextEp = eps.find((e) => e.start > key);
    if (nextEp && diffDays(key, nextEp.start) <= 7) return 'Premestruale';
    const prev = [...eps].reverse().find((e) => e.start <= key);
    if (prev && diffDays(prev.start, key) < 14) return 'Prima metà';
    if (prev) return 'Seconda metà';
  }
  return null;
}

export function symptomStats(state, sinceDays = 180, now = new Date()) {
  const cycles = ringCycles(state.ringEvents);
  const since = dayKey(addDays(now, -sinceDays));
  const byPhase = {}; // phase -> {days, counts:{}}
  const total = {};
  const moods = {};
  let painSum = 0; let painN = 0;
  for (const [k, d] of Object.entries(state.days)) {
    if (k < since) continue;
    const ph = phaseOfDay(state, k, cycles) || 'Altro';
    const bucket = (byPhase[ph] = byPhase[ph] || { days: 0, counts: {} });
    bucket.days++;
    for (const s of d.symptoms || []) { bucket.counts[s] = (bucket.counts[s] || 0) + 1; total[s] = (total[s] || 0) + 1; }
    for (const m of d.moods || []) moods[m] = (moods[m] || 0) + 1;
    if (typeof d.pain === 'number' && d.pain > 0) { painSum += d.pain; painN++; }
  }
  return { byPhase, total, moods, avgPain: painN ? painSum / painN : null, painDays: painN };
}
