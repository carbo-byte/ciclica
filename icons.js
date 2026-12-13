// Set di icone lineari (24×24, tratto 1.8) disegnate per Ciclica. Niente emoji.
const P = {
  ring: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/>',
  pill: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.7 8.8l4.6 6.4"/>',
  patch: '<rect x="4.5" y="4.5" width="15" height="15" rx="4"/><circle cx="9.5" cy="9.5" r=".9" class="f"/><circle cx="14.5" cy="9.5" r=".9" class="f"/><circle cx="9.5" cy="14.5" r=".9" class="f"/><circle cx="14.5" cy="14.5" r=".9" class="f"/>',
  syringe: '<path d="M17 3l4 4M19 5l-9.5 9.5M14 6l4 4M7.5 12.5l4 4M8.5 15.5L4 20"/><path d="M15.5 7.5L6 17l-1.5-1.5L14 6"/>',
  implant: '<rect x="3" y="10.5" width="18" height="3" rx="1.5" transform="rotate(-30 12 12)"/>',
  iud: '<path d="M5 5.5c2 1.6 4.5 2 7 2s5-.4 7-2M12 7.5V18"/><circle cx="12" cy="19.5" r="1.5"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/>',
  drop: '<path d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 01-11 0c0-3 2.3-6.2 5.5-10.2z"/>',
  dropFill: '<path class="f" d="M12 3.5c3.2 4 5.5 7.2 5.5 10.2a5.5 5.5 0 01-11 0c0-3 2.3-6.2 5.5-10.2z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
  bellOn: '<path class="f" d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 004 0"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chart: '<path d="M5 19V11M12 19V5M19 19v-6"/>',
  home: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" class="f"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>',
  heart: '<path d="M12 19.5s-7.5-4.6-7.5-10A4 4 0 0112 7a4 4 0 017.5 2.5c0 5.4-7.5 10-7.5 10z"/>',
  wave: '<path d="M3 12h3.5l2-5 3.5 10 2.5-7 1.5 2H21"/>',
  note: '<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h6M9 16h4"/>',
  shield: '<path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  table: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 10h16M10 10v9"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 019.5 5a7.5 7.5 0 109.5 9.5z"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
  sparkle: '<path d="M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5v.2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 8v.2"/>',
  box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
  med: '<rect x="5" y="9" width="14" height="6" rx="3"/><path d="M12 9v6"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4.5 4.5 0 007 0M9 9.8v.2M15 9.8v.2"/>',
  swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
  out: '<path d="M14 4h4.5A1.5 1.5 0 0120 5.5v13a1.5 1.5 0 01-1.5 1.5H14M10 16l-4-4 4-4M6 12h9"/>',
};

export function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic ' + cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = P[name] || P.info;
  return s;
}

export const METHOD_ICON = { ring: 'ring', pill: 'pill', patch: 'patch', injection: 'syringe', implant: 'implant', iud_h: 'iud', iud_cu: 'iud', none: 'leaf' };
export const EVENT_ICON = { insert: 'ring', remove: 'out', change: 'swap', out: 'alert', back: 'check', pack: 'pill', pill: 'check', dose: 'syringe' };
