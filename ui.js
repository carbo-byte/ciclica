// Piccoli helper per costruire l'interfaccia senza framework.
import * as store from './store.js';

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
// Toast: messaggio breve, con icona o con Luna, e un'azione facoltativa (es. Annulla)
export function toast(msg, ic = null, ms = 2400, { action = null, luna = null } = {}) {
  const t = document.getElementById('toast');
  const hide = () => t.classList.remove('show');
  t.replaceChildren();
  t.classList.toggle('has-action', !!action);
  if (luna && store.get().settings.mascot !== false) t.append(h('img', { src: `mascot/${luna}.webp`, alt: '', class: 'toast-luna' }));
  else if (ic) import('./icons.js').then((m) => { if (t.firstChild && !t.querySelector('.ic')) t.prepend(m.icon(ic)); });
  t.append(h('span', { class: 'toast-t' }, msg));
  if (action) t.append(h('button', { class: 'toast-act', onclick: () => { clearTimeout(toastTimer); hide(); action.fn(); } }, action.label));
  t.classList.remove('show'); void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? Math.max(ms, 5000) : ms);
}

// Toast con "Annulla": ripristina lo stato fotografato prima dell'azione
export function undoToast(msg, snap, after, opts = {}) {
  toast(msg, opts.ic || null, 5000, { luna: opts.luna, action: { label: 'Annulla', fn: () => { store.restore(snap); after && after(); toast('Annullato', 'swap'); } } });
}

// Bottom sheet. Restituisce {close, el}
export function sheet(build, { onClose } = {}) {
  const root = document.getElementById('sheet-root');
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, h('div', { class: 'grabber', 'aria-hidden': 'true' }));
  const opener = document.activeElement;
  let closed = false;
  const onKey = (e) => {
    if (e.key === 'Escape' && root.lastElementChild === panel) { e.preventDefault(); api.close(); }
    if (e.key === 'Tab') trapFocus(e, panel);
  };
  const api = {
    el: panel,
    close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      watch.disconnect();
      panel.classList.remove('open');
      backdrop.classList.remove('open');
      setTimeout(() => {
        backdrop.remove(); panel.remove();
        if (!root.children.length) document.body.style.overflow = '';
        if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus({ preventScroll: true });
      }, 280);
      onClose && onClose();
    },
  };
  backdrop.addEventListener('click', api.close);
  const content = build(api);
  append(panel, [content]);
  // il titolo del foglio dà il nome al dialogo (anche quando il contenuto viene ridisegnato)
  const name = () => { const t = panel.querySelector('h2'); if (t) panel.setAttribute('aria-label', t.textContent); };
  const watch = new MutationObserver(name);
  name(); watch.observe(panel, { childList: true, subtree: true });
  root.append(backdrop, panel);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => requestAnimationFrame(() => { panel.classList.add('open'); backdrop.classList.add('open'); panel.focus({ preventScroll: true }); }));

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

function trapFocus(e, box) {
  const f = [...box.querySelectorAll('button, input, select, textarea, [href], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
  if (!f.length) return;
  const first = f[0]; const last = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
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

export const haptic = () => { try { if (navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(8); } catch (_) { /* iOS non supporta */ } };
