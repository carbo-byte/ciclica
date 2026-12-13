// Piccoli helper per costruire l'interfaccia senza framework.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function svg(markup, cls = '') {
  const span = document.createElement('span');
  span.innerHTML = markup.trim();
  const el = span.firstChild;
  if (cls) el.setAttribute('class', cls);
  return el;
}

let toastTimer;
export function toast(msg, ic = null, ms = 2400) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  if (ic) import('./icons.js').then((m) => t.prepend(m.icon(ic)));
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// Bottom sheet. Restituisce {close, el}
export function sheet(build, { onClose } = {}) {
  const root = document.getElementById('sheet-root');
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'grabber' }));
  let closed = false;
  const api = {
    el: panel,
    close() {
      if (closed) return;
      closed = true;
      panel.classList.remove('open');
      backdrop.classList.remove('open');
      setTimeout(() => { backdrop.remove(); panel.remove(); document.body.style.overflow = ''; }, 260);
      onClose && onClose();
    },
  };
  backdrop.addEventListener('click', api.close);
  const content = build(api);
  append(panel, [content]);
  root.append(backdrop, panel);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => { panel.classList.add('open'); backdrop.classList.add('open'); }));

  // trascina giù per chiudere
  let startY = null; let dy = 0;
  panel.addEventListener('touchstart', (e) => { if (panel.scrollTop <= 0) { startY = e.touches[0].clientY; dy = 0; } }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (startY === null) return;
    dy = e.touches[0].clientY - startY;
    if (dy > 0 && panel.scrollTop <= 0) { panel.style.transition = 'none'; panel.style.transform = `translateY(${dy}px)`; }
  }, { passive: true });
  panel.addEventListener('touchend', () => {
    if (startY === null) return;
    panel.style.transition = ''; panel.style.transform = '';
    if (dy > 110) api.close();
    startY = null;
  });
  return api;
}

export function sheetHead(title, close, extra) {
  return h('div', { class: 'sheet-head' },
    h('h2', {}, title),
    extra || h('button', { class: 'btn ghost small', onclick: close }, 'Chiudi'));
}

export function confirmSheet({ title, text, ok = 'Conferma', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    sheet((s) => h('div', { class: 'stack' },
      h('h2', { style: { fontSize: '21px', fontWeight: 720 } }, title),
      text ? h('p', { class: 'muted' }, text) : null,
      h('button', { class: 'btn ' + (danger ? 'danger' : ''), onclick: () => { result = true; s.close(); } }, ok),
      h('button', { class: 'btn ghost', onclick: () => s.close() }, 'Annulla'),
    ), { onClose: () => resolve(result) });
  });
}

export const haptic = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (_) { /* iOS non supporta */ } };
