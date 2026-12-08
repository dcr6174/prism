/* Shared helpers for PRISM extension pages (new tab, popup, options, tools). */
(function (g) {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
    return el;
  };
  let toastEl;
  const toast = (msg) => {
    if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastEl._t); toastEl._t = setTimeout(() => toastEl.classList.remove('show'), 1800);
  };
  const copy = async (text, msg) => { await navigator.clipboard.writeText(text); toast(msg || 'Copied'); };
  const theme = async () => { const s = await PrismStore.load(); document.documentElement.dataset.theme = s.theme || 'auto'; return s; };
  const logo = () => { const i = h('img', { src: chrome.runtime.getURL('assets/icons/logo.svg'), class: 'logo', alt: '' }); return i; };
  const send = (msg) => chrome.runtime.sendMessage(msg);
  const download = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
  const switchEl = (checked, onchange, label) => h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked, 'aria-label': label || null, onchange: e => onchange(e.target.checked) }), h('span'));
  const ago = (t) => { const s = (Date.now() - t) / 1000; if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; };
  /* Rolling digits (used by the Tatkal, task timer and Pomodoro clocks). pattern like '00:00:00'; set('012345'). */
  const roll = (pattern, cls) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; const slots = [];
    const el = h('div', { class: 'roll ' + (cls || ''), role: 'timer' });
    for (const c of pattern) { if (c === ':') { el.append(h('span', { class: 'roll-colon' }, ':')); continue; } const s = h('span', { class: 'roll-slot' }, h('span', { class: 'roll-d' }, '0')); s.v = '0'; slots.push(s); el.append(s); }
    const set = (digits, animate = true) => [...digits].forEach((v, i) => { const s = slots[i]; if (!s || s.v === v) return; s.v = v; const old = s.lastChild; const n = h('span', { class: 'roll-d' + (animate && !reduce ? ' in' : '') }, v); if (animate && !reduce) { old.classList.add('out'); setTimeout(() => old.remove(), 520); } else old.remove(); s.append(n); });
    return { el, set };
  };
  const hms = (ms, withHours = true) => { const t = Math.max(0, Math.floor(ms / 1000)); const hh = Math.floor(t / 3600), mm = Math.floor(t % 3600 / 60), ss = t % 60; const p = (x) => String(x).padStart(2, '0'); return withHours ? p(Math.min(99, hh)) + p(mm) + p(ss) : p(Math.min(99, hh * 60 + mm)) + p(ss); };
  const everySecond = (fn) => { let on = true; const loop = () => { if (!on) return; fn(); setTimeout(loop, 1000 - Date.now() % 1000 + 5); }; loop(); return () => { on = false; }; };
  /* One line-icon set for extension pages (24px grid, 2px stroke, round caps; drawn in the Lucide style). */
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    flask: '<path d="M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>',
    record: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    arrow: '<path d="M7 17 17 7M8 7h9v9"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    tabs: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M9 5v5"/>',
    focus: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    page: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>',
    pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
    play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
    bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  };
  const icon = (name, size = 18) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ico'); s.innerHTML = ICONS[name] || ICONS.arrow; return s;
  };
  /* Replace <i data-icon="name"></i> placeholders in static HTML. */
  const icons = (root = document) => $$('i[data-icon]', root).forEach(i => i.replaceWith(icon(i.dataset.icon, +i.dataset.size || 18)));
  g.UI = { $, $$, h, toast, copy, theme, logo, send, download, switchEl, ago, roll, hms, everySecond, icon, icons };
})(self);

