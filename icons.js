// Ciclica Icons — set originale, griglia 24×24, tratto 1.8 con terminali arrotondati.
// Stile "duotone": contorno + campitura tenue (.d) per un aspetto morbido e allegro.
const D = 'class="d"';
const P = {
  // --- metodi
  ring: `<circle ${D} cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.3" class="hole"/>`,
  pill: `<rect ${D} x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-40 12 12)"/><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-40 12 12)"/><path d="M9.6 9.2l4.8 5.6"/>`,
  patch: `<rect ${D} x="4" y="4" width="16" height="16" rx="5"/><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="9.5" cy="9.5" r=".9" class="f"/><circle cx="14.5" cy="9.5" r=".9" class="f"/><circle cx="9.5" cy="14.5" r=".9" class="f"/><circle cx="14.5" cy="14.5" r=".9" class="f"/>`,
  syringe: `<path ${D} d="M15.5 6l2.5 2.5-8.5 8.5L7 14.5z"/><path d="M17 3l4 4M19 5l-2 2M14 5.5l4.5 4.5M15.5 7l-9 9 2.5 2.5 9-9M6.5 16L3.5 19"/><path d="M10 11.5l1.5 1.5M12 9.5l1.5 1.5"/>`,
  implant: `<rect ${D} x="2.5" y="10" width="19" height="4" rx="2" transform="rotate(-30 12 12)"/><rect x="2.5" y="10" width="19" height="4" rx="2" transform="rotate(-30 12 12)"/>`,
  iud: `<path d="M5 5.5c2.1 1.7 4.5 2.2 7 2.2s4.9-.5 7-2.2M12 7.7V17"/><circle ${D} cx="12" cy="19" r="2"/><circle cx="12" cy="19" r="2"/>`,
  flower: `<path ${D} d="M12 9a3 3 0 113-3 3 3 0 11-3 3 3 3 0 11-3-3 3 3 0 113 3zM12 15a3 3 0 103 3 3 3 0 10-3-3 3 3 0 10-3 3 3 3 0 103-3z"/><path d="M12 9a3 3 0 113-3 3 3 0 11-3 3 3 3 0 11-3-3 3 3 0 113 3zM12 15a3 3 0 103 3 3 3 0 10-3-3 3 3 0 10-3 3 3 3 0 103-3z"/><circle cx="12" cy="12" r="3" class="hole"/>`,

  // --- eventi
  insertEv: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>`,
  removeEv: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/>`,
  swap: '<path d="M7 8h11l-3-3M17 16H6l3 3"/>',
  out: `<path ${D} d="M12 3.5l9 16H3z"/><path d="M12 3.5l9 16H3z"/><path d="M12 10v4M12 16.8v.2"/>`,
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkCircle: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>`,

  // --- ciclo
  drop: `<path ${D} d="M12 3c3.4 4.2 5.8 7.4 5.8 10.6a5.8 5.8 0 01-11.6 0C6.2 10.4 8.6 7.2 12 3z"/><path d="M12 3c3.4 4.2 5.8 7.4 5.8 10.6a5.8 5.8 0 01-11.6 0C6.2 10.4 8.6 7.2 12 3z"/>`,
  dropFill: '<path class="f" d="M12 3c3.4 4.2 5.8 7.4 5.8 10.6a5.8 5.8 0 01-11.6 0C6.2 10.4 8.6 7.2 12 3z"/>',
  spot: '<circle class="f" cx="9" cy="10" r="2"/><circle class="f" cx="15" cy="13" r="1.5"/><circle class="f" cx="10.5" cy="16" r="1.2"/>',
  egg: `<ellipse ${D} cx="12" cy="13" rx="6" ry="7.5"/><ellipse cx="12" cy="13" rx="6" ry="7.5"/>`,

  // --- diario
  heart: `<path ${D} d="M12 20s-8-4.9-8-10.6A4.3 4.3 0 0112 7a4.3 4.3 0 018 2.4C20 15.1 12 20 12 20z"/><path d="M12 20s-8-4.9-8-10.6A4.3 4.3 0 0112 7a4.3 4.3 0 018 2.4C20 15.1 12 20 12 20z"/>`,
  heartFill: '<path class="f" d="M12 20s-8-4.9-8-10.6A4.3 4.3 0 0112 7a4.3 4.3 0 018 2.4C20 15.1 12 20 12 20z"/>',
  shield: `<path ${D} d="M12 3l7.5 2.7v5.8c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V5.7z"/><path d="M12 3l7.5 2.7v5.8c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V5.7z"/>`,
  bolt: `<path ${D} d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/><path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>`,
  boltFill: '<path class="f" d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
  note: `<path ${D} d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h6M9 16h4"/>`,
  med: `<rect ${D} x="4" y="8.5" width="16" height="7" rx="3.5"/><rect x="4" y="8.5" width="16" height="7" rx="3.5"/><path d="M12 8.5v7"/>`,
  gauge: `<path ${D} d="M3.5 16a8.5 8.5 0 0117 0z"/><path d="M3.5 16a8.5 8.5 0 0117 0z"/><path d="M12 16l3.5-4.5"/>`,

  // --- sintomi
  cramp: `<path ${D} d="M5 13c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7z"/><path d="M5 13c0-4 3-7 7-7s7 3 7 7-3 7-7 7-7-3-7-7z"/><path d="M12.5 9l-2 3.5h3l-2 3.5"/>`,
  head: `<path ${D} d="M7 20v-3.5A7 7 0 1119 12l1.5 3H19v2a2 2 0 01-2 2h-2v1"/><path d="M7 20v-3.5A7 7 0 1119 12l1.5 3H19v2a2 2 0 01-2 2h-2v1"/><path d="M10.5 7.5c1 .3 1.6 1 1.8 2"/>`,
  migraine: `<path ${D} d="M7 20v-3.5A7 7 0 1119 12l1.5 3H19v2a2 2 0 01-2 2h-2v1"/><path d="M7 20v-3.5A7 7 0 1119 12l1.5 3H19v2a2 2 0 01-2 2h-2v1"/><path d="M13 6l-2.5 3.5h3L11 13"/>`,
  breast: `<path ${D} d="M3.5 9c1.5 6 7 7 8.5 2 1.5 5 7 4 8.5-2"/><path d="M3.5 9c1.5 6 7 7 8.5 2 1.5 5 7 4 8.5-2"/><circle class="f" cx="8" cy="12.3" r=".9"/><circle class="f" cx="16" cy="12.3" r=".9"/>`,
  bloat: `<circle ${D} cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="7"/><path d="M2.5 12h2M19.5 12h2M12 2.5v2M12 19.5v2"/>`,
  back: `<path d="M12 3v18"/><rect ${D} x="9" y="5" width="6" height="3" rx="1.2"/><rect x="9" y="5" width="6" height="3" rx="1.2"/><rect x="9" y="10.5" width="6" height="3" rx="1.2"/><rect x="9" y="16" width="6" height="3" rx="1.2"/>`,
  nausea: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M8 15.5c1.3-1 2.7 1 4 0s2.7 1 4 0M9 10h.01M15 10h.01"/>`,
  acne: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><circle class="f" cx="9" cy="9.5" r="1"/><circle class="f" cx="14.5" cy="11" r="1.2"/><circle class="f" cx="10.5" cy="15" r=".9"/>`,
  tired: `<rect ${D} x="3" y="7.5" width="16" height="9" rx="2.5"/><rect x="3" y="7.5" width="16" height="9" rx="2.5"/><path d="M21 10.5v3"/><rect class="f" x="5" y="9.5" width="3.5" height="5" rx="1"/>`,
  moon: `<path ${D} d="M19 14.5A7.5 7.5 0 019.5 5a7.5 7.5 0 109.5 9.5z"/><path d="M19 14.5A7.5 7.5 0 019.5 5a7.5 7.5 0 109.5 9.5z"/>`,
  cookie: `<path ${D} d="M20.5 12A8.5 8.5 0 1112 3.5a3 3 0 003.5 3.5 3 3 0 005 5z"/><path d="M20.5 12A8.5 8.5 0 1112 3.5a3 3 0 003.5 3.5 3 3 0 005 5z"/><circle class="f" cx="9" cy="10" r="1"/><circle class="f" cx="14" cy="15" r="1"/><circle class="f" cx="9" cy="15.5" r=".8"/>`,
  gut: `<path d="M7 4h10a3 3 0 010 6H8a3 3 0 000 6h9a3 3 0 010 6"/>`,
  flame: `<path ${D} d="M12 21a6 6 0 006-6c0-4-3-6-4-10-2 2-2.5 4-2.5 5.5C10 9.5 9.5 8.5 9 7.5 7 9.5 6 12 6 15a6 6 0 006 6z"/><path d="M12 21a6 6 0 006-6c0-4-3-6-4-10-2 2-2.5 4-2.5 5.5C10 9.5 9.5 8.5 9 7.5 7 9.5 6 12 6 15a6 6 0 006 6z"/>`,
  flameLow: '<path d="M12 21a6 6 0 006-6c0-4-3-6-4-10-2 2-2.5 4-2.5 5.5C10 9.5 9.5 8.5 9 7.5 7 9.5 6 12 6 15a6 6 0 006 6z" stroke-dasharray="2.5 2.5"/>',
  droplets: `<path ${D} d="M8 4c2 2.6 3.4 4.4 3.4 6.3a3.4 3.4 0 01-6.8 0C4.6 8.4 6 6.6 8 4z"/><path d="M8 4c2 2.6 3.4 4.4 3.4 6.3a3.4 3.4 0 01-6.8 0C4.6 8.4 6 6.6 8 4zM16 11c1.7 2.1 2.8 3.6 2.8 5.2a2.8 2.8 0 01-5.6 0c0-1.6 1.1-3.1 2.8-5.2z"/>`,
  sun: `<circle ${D} cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>`,
  sparkle: `<path ${D} d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>`,
  heartBreak: `<path ${D} d="M12 20s-8-4.9-8-10.6A4.3 4.3 0 0112 7a4.3 4.3 0 018 2.4C20 15.1 12 20 12 20z"/><path d="M12 20s-8-4.9-8-10.6A4.3 4.3 0 0112 7a4.3 4.3 0 018 2.4C20 15.1 12 20 12 20z"/><path d="M12 7l-1.5 4 3 2-1.5 3"/>`,
  spiral: '<path d="M12 12a1.5 1.5 0 11-1.5-1.5A3 3 0 0113.5 13.5 4.5 4.5 0 019 18a6 6 0 01-6-6 7.5 7.5 0 0115-.5"/>',

  // --- umore (volti)
  faceCalm: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8.5 10.5c.5-.6 1.5-.6 2 0M13.5 10.5c.5-.6 1.5-.6 2 0M9 14.5c1.7 1.3 4.3 1.3 6 0"/>`,
  faceHappy: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M9 9.8v.4M15 9.8v.4"/><path d="M7.8 13.2h8.4a4.2 4.2 0 01-8.4 0z"/>`,
  faceEnergy: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8 9.5l2 1-2 1M16 9.5l-2 1 2 1M9 15c1.7 1.5 4.3 1.5 6 0"/>`,
  faceSensitive: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M9 10v.3M15 10v.3M9.5 15.5c1.5-.8 3.5-.8 5 0"/><path class="f" d="M16.5 12.5c.8 1 1.2 1.7 1.2 2.2a1.2 1.2 0 01-2.4 0c0-.5.4-1.2 1.2-2.2z"/>`,
  faceAngry: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8 8.5l2.5 1.5M16 8.5L13.5 10M9.5 11.5v.3M14.5 11.5v.3M9 16c1.7-1.2 4.3-1.2 6 0"/>`,
  faceAnxious: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M9 10v.3M15 10v.3M8.5 15.5l1.2-1 1.2 1 1.1-1 1.1 1 1.2-1 1.2 1"/>`,
  faceSad: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M9 10v.3M15 10v.3M9 16c1.7-1.4 4.3-1.4 6 0"/>`,
  faceSwing: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M9 10v.3M15 10v.3M8.5 15c1.2-1.2 2.3 1.2 3.5 0s2.3 1.2 3.5 0"/>`,
  faceStress: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8 9l2 1.5L8 12M16 9l-2 1.5 2 1.5M9.5 16h5"/>`,
  faceFlat: `<circle ${D} cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M8.5 10.5h2M13.5 10.5h2M9.5 15h5"/>`,

  // --- interfaccia
  calendar: `<rect ${D} x="3.5" y="5" width="17" height="15.5" rx="4"/><rect x="3.5" y="5" width="17" height="15.5" rx="4"/><path d="M3.5 10h17M8 3v4M16 3v4"/>`,
  bell: `<path ${D} d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 004 0"/>`,
  bellOn: '<path class="f" d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
  clock: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>`,
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  home: `<path ${D} d="M4 11l8-7 8 7v9H4z"/><path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>`,
  chart: `<rect ${D} x="4" y="12" width="4" height="8" rx="1.5"/><rect x="4" y="12" width="4" height="8" rx="1.5"/><rect x="10" y="5" width="4" height="15" rx="1.5"/><rect x="16" y="9" width="4" height="11" rx="1.5"/>`,
  gear: `<circle ${D} cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.5M12 18.7v2.5M2.8 12h2.5M18.7 12h2.5M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>`,
  user: `<circle ${D} cx="12" cy="8.5" r="3.8"/><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>`,
  wave: '<path d="M3 12h3.5l2-5 3.5 10 2.5-7 1.5 2H21"/>',
  lock: `<rect ${D} x="5" y="10.5" width="14" height="10" rx="3"/><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>`,
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  table: `<rect ${D} x="4" y="5" width="16" height="14" rx="3"/><rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16M10 10v9"/>`,
  phone: `<rect ${D} x="7" y="3" width="10" height="18" rx="3"/><rect x="7" y="3" width="10" height="18" rx="3"/><path d="M11 17.5h2"/>`,
  alert: `<path ${D} d="M12 3.5l9 16H3z"/><path d="M12 3.5l9 16H3z"/><path d="M12 10v4M12 16.8v.2"/>`,
  info: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 8v.2"/>`,
  book: `<path ${D} d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5zM4 20.5A2.5 2.5 0 006.5 23H20v-5"/>`,
  box: `<path ${D} d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>`,
  smile: `<circle ${D} cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4.5 4.5 0 007 0M9 9.8v.2M15 9.8v.2"/>`,
  smileFill: '<circle class="f" cx="12" cy="12" r="8.5"/><path d="M8.5 13.5a4.5 4.5 0 007 0" stroke="#fff"/>',
  stetho: `<path d="M6 3.5v5a4.5 4.5 0 009 0v-5M6 3.5H4.5M15 3.5h1.5M10.5 13v2a4.5 4.5 0 009 0v-1.5"/><circle ${D} cx="19.5" cy="11.5" r="2"/><circle cx="19.5" cy="11.5" r="2"/>`,
  noteFill: '<path class="f" d="M6 3.5h8.5L19 8v12.5H6z"/>',
};

export function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic ' + cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = P[name] || P.info;
  return s;
}

export const METHOD_ICON = { ring: 'ring', pill: 'pill', patch: 'patch', injection: 'syringe', implant: 'implant', iud_h: 'iud', iud_cu: 'iud', none: 'flower' };
export const EVENT_ICON = { insert: 'insertEv', remove: 'removeEv', change: 'swap', out: 'out', back: 'checkCircle', pack: 'pill', pill: 'checkCircle', dose: 'syringe', break: 'drop' };

export const SYMPTOM_ICON = {
  'Crampi': 'cramp', 'Mal di testa': 'head', 'Emicrania': 'migraine', 'Seno dolente': 'breast', 'Gonfiore': 'bloat',
  'Mal di schiena': 'back', 'Nausea': 'nausea', 'Acne': 'acne', 'Stanchezza': 'tired', 'Insonnia': 'moon',
  'Fame/voglie': 'cookie', 'Intestino irregolare': 'gut', 'Libido bassa': 'flameLow', 'Libido alta': 'flame',
  'Perdite': 'droplets', 'Secchezza vaginale': 'sun', 'Prurito/irritazione': 'sparkle', 'Fastidio anello': 'ring',
  'Dolore nei rapporti': 'heartBreak', 'Vertigini': 'spiral',
};
export const MOOD_ICON = {
  'Serena': 'faceCalm', 'Felice': 'faceHappy', 'Energica': 'faceEnergy', 'Sensibile': 'faceSensitive', 'Irritabile': 'faceAngry',
  'Ansiosa': 'faceAnxious', 'Triste': 'faceSad', 'Sbalzi d\'umore': 'faceSwing', 'Stressata': 'faceStress', 'Apatica': 'faceFlat',
};
export const MED_ICON = 'med';
