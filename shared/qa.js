/* PRISM QA engine. One place for the three QA features:
     53 locator picker, 55 form filler, 161 test case recorder.
   It answers: what is this element (role, accessible name, label), what is the most stable
   locator for it, what value does it hold, what does a recorded step look like as a test case.
   Plain script, no dependencies. Loads in the service worker (importScripts), page scripts,
   extension pages, and Node for the tests (module.exports). */
(function (g) {
  if (g.PrismQA) return;
  const QA = {};

  /* ------------------------------------------------------------------ text */

  QA.norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  QA.oneLine = (s, max) => { const t = QA.norm(s); return t.length > (max || 90) ? t.slice(0, (max || 90) - 1) + '…' : t; };
  QA.cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

  QA.cssEscape = (v) => {
    const s = String(v == null ? '' : v);
    if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(s)) return s;
    return s.replace(/([^A-Za-z0-9_-])/g, '\\$1').replace(/^([0-9])/, (m, d) => '\\3' + d + ' ');
  };
  QA.cssString = (v) => '"' + String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  QA.jsString = (v) => "'" + String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
  QA.pathOf = (url) => { try { const u = new URL(url); return u.pathname + u.search + u.hash; } catch (e) { return String(url || ''); } };

  /* ------------------------------------------------------- element identity */

  const TEST_ATTRS = ['data-testid', 'data-test-id', 'data-test', 'data-qa', 'data-cy', 'data-automation-id', 'data-e2e', 'data-pw'];
  QA.TEST_ATTRS = TEST_ATTRS;

  /* An id or class that a framework regenerates on every build is worse than no id at all. */
  const GENERATED = [
    /^[0-9]+$/,
    /^[a-f0-9]{8,}$/i,
    /[0-9a-f]{8}-[0-9a-f]{4}-/i,
    /^(ember|ext-gen|react-|radix|headlessui|rc-|ant-|el-|mui-|v-|jsx-|css-|sc-|svelte-|ng-|__)/i,
    /^:r[0-9a-z]+:?$/i,
    /[0-9]{4,}/,
    /[A-Za-z0-9]{18,}/
  ];
  QA.isGenerated = (v) => !!v && GENERATED.some((r) => r.test(String(v)));

  QA.stableClasses = (el) => {
    const list = el && el.classList ? Array.from(el.classList) : [];
    return list.filter((c) => c && c.length <= 40 && !/^(css|sc|jsx|svelte|ng|ember)-[a-z0-9]{3,}$/i.test(c) && !QA.isGenerated(c)).slice(0, 3);
  };

  QA.role = (el) => {
    if (!el || el.nodeType !== 1) return '';
    const explicit = el.getAttribute('role');
    if (explicit) return QA.norm(explicit).split(' ')[0];
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'button') return 'button';
    if (tag === 'a' || tag === 'area') return el.hasAttribute('href') ? 'link' : '';
    if (tag === 'select') return el.hasAttribute('multiple') ? 'listbox' : 'combobox';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'input') {
      if (['button', 'submit', 'reset', 'image'].includes(type)) return 'button';
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (type === 'search') return 'searchbox';
      if (type === 'hidden') return '';
      return 'textbox';
    }
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'img') return el.getAttribute('alt') === '' ? 'presentation' : 'img';
    if (tag === 'nav') return 'navigation';
    if (tag === 'main') return 'main';
    if (tag === 'header') return 'banner';
    if (tag === 'footer') return 'contentinfo';
    if (tag === 'form') return 'form';
    if (tag === 'table') return 'table';
    if (tag === 'tr') return 'row';
    if (tag === 'td') return 'cell';
    if (tag === 'th') return 'columnheader';
    if (tag === 'ul' || tag === 'ol') return 'list';
    if (tag === 'li') return 'listitem';
    if (tag === 'dialog') return 'dialog';
    if (tag === 'progress') return 'progressbar';
    return '';
  };

  /* The <label> that names a control: label[for], or a wrapping label. */
  QA.labelText = (el) => {
    if (!el || !el.getAttribute) return '';
    const doc = el.ownerDocument;
    const id = el.getAttribute('id');
    if (id) {
      let lab = null;
      try { lab = doc.querySelector('label[for=' + QA.cssString(id) + ']'); } catch (e) { lab = null; }
      if (lab) { const t = QA.norm(lab.textContent); if (t) return t; }
    }
    const wrap = el.closest ? el.closest('label') : null;
    if (wrap) {
      const clone = wrap.cloneNode(true);
      Array.from(clone.querySelectorAll('input,select,textarea,button')).forEach((n) => n.remove());
      const t = QA.norm(clone.textContent);
      if (t) return t;
    }
    return '';
  };

  /* Accessible name, the subset that matters in a test case: labelledby, label, text, alt, title, placeholder. */
  QA.accName = (el) => {
    if (!el || el.nodeType !== 1) return { name: '', source: 'none' };
    const doc = el.ownerDocument;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = QA.norm(lb.split(/\s+/).map((id) => { const n = doc.getElementById(id); return n ? n.textContent : ''; }).join(' '));
      if (t) return { name: t, source: 'aria-labelledby' };
    }
    const al = el.getAttribute('aria-label');
    if (QA.norm(al)) return { name: QA.norm(al), source: 'aria-label' };
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'input' && ['submit', 'button', 'reset'].includes(type) && QA.norm(el.value)) return { name: QA.norm(el.value), source: 'value' };
    if ((tag === 'input' && type === 'image') || tag === 'img') { const a = QA.norm(el.getAttribute('alt')); if (a) return { name: a, source: 'alt' }; }
    const lab = QA.labelText(el);
    if (lab) return { name: lab, source: 'label' };
    const r = QA.role(el);
    if (['button', 'link', 'heading', 'option', 'tab', 'menuitem', 'cell', 'columnheader', 'checkbox', 'radio', 'switch', 'listitem'].includes(r)) {
      const t = QA.norm(el.textContent);
      if (t) return { name: t, source: 'text' };
    }
    if (/^(input|textarea|select)$/.test(tag)) {
      const ph = QA.norm(el.getAttribute('placeholder'));
      if (ph) return { name: ph, source: 'placeholder' };
      const ti = QA.norm(el.getAttribute('title'));
      if (ti) return { name: ti, source: 'title' };
      return { name: '', source: 'none' };
    }
    const title = QA.norm(el.getAttribute('title'));
    if (title) return { name: title, source: 'title' };
    const t = QA.norm(el.textContent);
    if (t) return { name: t, source: 'text' };
    return { name: '', source: 'none' };
  };

  /* ------------------------------------------------------------- locators */

  const ROLE_SELECTOR = 'button,a[href],area[href],input,select,textarea,summary,h1,h2,h3,h4,h5,h6,[role],[tabindex]';
  QA.ROLE_SELECTOR = ROLE_SELECTOR;

  QA.countByRole = (doc, role, name) => {
    let n = 0;
    const all = doc.querySelectorAll(ROLE_SELECTOR);
    for (let i = 0; i < all.length; i++) { const el = all[i]; if (QA.role(el) === role && QA.norm(QA.accName(el).name) === name) n++; }
    return n;
  };
  QA.findByRole = (doc, role, name) => {
    const all = doc.querySelectorAll(ROLE_SELECTOR);
    for (let i = 0; i < all.length; i++) { const el = all[i]; if (QA.role(el) === role && QA.norm(QA.accName(el).name) === name) return el; }
    return null;
  };
  QA.countByLabel = (doc, label) => {
    let n = 0;
    const all = doc.querySelectorAll('input,select,textarea');
    for (let i = 0; i < all.length; i++) if (QA.norm(QA.labelText(all[i])) === label) n++;
    return n;
  };
  QA.findByLabel = (doc, label) => {
    const all = doc.querySelectorAll('input,select,textarea');
    for (let i = 0; i < all.length; i++) if (QA.norm(QA.labelText(all[i])) === label) return all[i];
    return null;
  };
  QA.findByText = (doc, text) => {
    const all = doc.querySelectorAll('button,a,label,summary,span,div,p,li,td,th');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (el.children.length) continue;
      if (QA.norm(el.textContent) === QA.norm(text)) return el;
    }
    return null;
  };
  QA.querySelectorSafe = (doc, sel) => { try { return doc.querySelector(sel); } catch (e) { return null; } };

  /* CSS path that climbs only as far as it must, and only with classes that look hand-written. */
  QA.cssPath = (el, doc) => {
    doc = doc || el.ownerDocument;
    const parts = [];
    let node = el;
    let guard = 0;
    while (node && node.nodeType === 1 && guard++ < 40) {
      if (node === doc.documentElement) { parts.unshift('html'); break; }
      if (node === doc.body) { parts.unshift('body'); break; }
      const tag = node.tagName.toLowerCase();
      const cls = QA.stableClasses(node);
      let part = tag + cls.map((c) => '.' + QA.cssEscape(c)).join('');
      const parent = node.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
      const sel = parts.join(' > ');
      try { if (doc.querySelectorAll(sel).length === 1) return sel; } catch (e) { /* keep climbing */ }
      node = parent;
    }
    return parts.join(' > ');
  };

  QA.xpath = (el) => {
    const seg = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const same = n.parentElement ? Array.from(n.parentElement.children).filter((c) => c.tagName === n.tagName) : [n];
      seg.unshift(n.tagName.toLowerCase() + (same.length > 1 ? '[' + (same.indexOf(n) + 1) + ']' : ''));
    }
    return '/' + seg.join('/');
  };

  /* The ladder. Stable attributes first, structure last, and every rung is checked for uniqueness. */
  QA.locator = (el, doc) => {
    doc = doc || el.ownerDocument;
    const acc = QA.accName(el);
    const out = {
      tag: el.tagName.toLowerCase(),
      role: QA.role(el) || '',
      name: acc.name,
      nameSource: acc.source,
      type: (el.getAttribute('type') || '').toLowerCase(),
      candidates: [],
      warnings: []
    };
    const push = (c) => { if (c) out.candidates.push(c); };
    const uniqueSel = (sel) => { try { return doc.querySelectorAll(sel).length === 1; } catch (e) { return false; } };

    for (const attr of TEST_ATTRS) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      const sel = '[' + attr + '=' + QA.cssString(v) + ']';
      const u = uniqueSel(sel);
      push({ strategy: 'test id', label: attr + '="' + v + '"', selector: sel, playwright: attr === 'data-testid' ? 'getByTestId(' + QA.jsString(v) + ')' : 'locator(' + QA.jsString(sel) + ')', confidence: u ? 'high' : 'medium', unique: u });
      break;
    }

    const id = el.getAttribute('id');
    if (id && !QA.isGenerated(id)) {
      const sel = '#' + QA.cssEscape(id);
      const u = uniqueSel(sel);
      push({ strategy: 'id', label: '#' + id, selector: sel, playwright: 'locator(' + QA.jsString(sel) + ')', confidence: u ? 'high' : 'medium', unique: u });
    } else if (id) {
      out.warnings.push('The id "' + QA.oneLine(id, 30) + '" looks generated, so it is skipped.');
    }

    const lab = QA.labelText(el);
    if (lab && lab.length <= 60 && /^(input|select|textarea)$/.test(out.tag)) {
      const u = QA.countByLabel(doc, lab) === 1;
      push({ strategy: 'label', label: lab, selector: 'label:' + lab, playwright: 'getByLabel(' + QA.jsString(lab) + ')', confidence: u ? 'high' : 'medium', unique: u });
    }

    const nm = el.getAttribute('name');
    if (nm && !QA.isGenerated(nm)) {
      const sel = out.tag + '[name=' + QA.cssString(nm) + ']';
      const u = uniqueSel(sel);
      push({ strategy: 'name attribute', label: 'name="' + nm + '"', selector: sel, playwright: 'locator(' + QA.jsString(sel) + ')', confidence: u ? 'high' : 'medium', unique: u });
    }

    if (out.role && out.name && out.name.length <= 80) {
      const u = QA.countByRole(doc, out.role, out.name) === 1;
      push({ strategy: 'role + name', label: out.role + ' "' + QA.oneLine(out.name, 40) + '"', selector: out.role + ':' + out.name, playwright: 'getByRole(' + QA.jsString(out.role) + ', { name: ' + QA.jsString(QA.oneLine(out.name, 80)) + ' })', confidence: u ? 'high' : 'medium', unique: u });
    }

    if (!out.role && out.name && out.name.length <= 40 && !el.children.length) {
      const u = doc.querySelectorAll('*').length > 0 && (() => { let n = 0; const all = doc.querySelectorAll('*'); for (let i = 0; i < all.length; i++) { const x = all[i]; if (!x.children.length && QA.norm(x.textContent) === out.name) n++; } return n; })() === 1;
      push({ strategy: 'text', label: out.name, selector: 'text:' + out.name, playwright: 'getByText(' + QA.jsString(out.name) + ')', confidence: 'medium', unique: u });
    }

    const css = QA.cssPath(el, doc);
    push({ strategy: 'css path', label: css, selector: css, playwright: 'locator(' + QA.jsString(css) + ')', confidence: 'low', unique: uniqueSel(css) });

    out.xpath = QA.xpath(el);
    const rank = { high: 0, medium: 1, low: 2 };
    const unique = out.candidates.filter((c) => c.unique);
    out.primary = unique.slice().sort((a, b) => rank[a.confidence] - rank[b.confidence])[0] || out.candidates[0] || null;
    out.confidence = out.primary ? out.primary.confidence : 'low';
    out.css = (out.candidates.find((c) => c.strategy === 'css path') || {}).selector || css;
    if (!out.primary || !out.primary.unique) out.warnings.push('No unique locator found. Check this element before you replay the case.');
    else if (out.primary.confidence === 'low') out.warnings.push('Only a structural path matched. Ask for a data-testid on this element before it goes into automation.');
    return out;
  };

  QA.describe = (loc) => {
    if (!loc) return 'the element';
    const role = loc.role || loc.tag || 'element';
    return loc.name ? role + ' "' + QA.oneLine(loc.name, 60) + '"' : role;
  };

  /* Find the element a recorded locator points at, trying the ladder in order. */
  QA.find = (doc, loc) => {
    if (!loc) return null;
    const tries = [loc.primary].concat(loc.candidates || []).filter(Boolean);
    const seen = new Set();
    for (const c of tries) {
      if (seen.has(c.strategy + c.selector)) continue;
      seen.add(c.strategy + c.selector);
      let el = null;
      if (c.strategy === 'role + name') el = QA.findByRole(doc, loc.role, loc.name);
      else if (c.strategy === 'label') el = QA.findByLabel(doc, c.label);
      else if (c.strategy === 'text') el = QA.findByText(doc, c.label);
      else el = QA.querySelectorSafe(doc, c.selector);
      if (el) return el;
    }
    return null;
  };

  QA.visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const view = el.ownerDocument && el.ownerDocument.defaultView;
    const hasStyle = !!(view && view.getComputedStyle);
    let node = el;
    let guard = 0;
    while (node && node.nodeType === 1 && guard++ < 40) {
      if (node.hidden) return false;
      if (node.getAttribute && node.getAttribute('aria-hidden') === 'true') return false;
      if (hasStyle) {
        const cs = view.getComputedStyle(node);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      }
      node = node.parentElement;
    }
    return true;
  };

  QA.waitFor = (doc, loc, ms) => new Promise((resolve) => {
    const end = Date.now() + (ms || 5000);
    const tick = () => {
      const el = QA.find(doc, loc);
      if (el && QA.visible(el)) return resolve(el);
      if (Date.now() > end) return resolve(el || null);
      setTimeout(tick, 120);
    };
    tick();
  });

  /* --------------------------------------------------------------- values */

  QA.isSensitive = (el) => {
    const type = (el.getAttribute && el.getAttribute('type') || '').toLowerCase();
    if (type === 'password') return true;
    const ac = (el.getAttribute && el.getAttribute('autocomplete') || '').toLowerCase();
    if (/password|one-time-code/.test(ac)) return true;
    const text = [el.getAttribute && el.getAttribute('name'), el.id, el.getAttribute && el.getAttribute('aria-label'), el.getAttribute && el.getAttribute('placeholder'), QA.labelText(el)].join(' ');
    return /pass(word|code)?|otp|pin\b|secret|cvv|cvc|token|api.?key/i.test(text || '');
  };

  QA.valueOf = (el) => {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio') return { raw: el.checked ? 'true' : 'false', label: el.checked ? 'checked' : 'not checked' };
    if (tag === 'select') {
      const o = el.selectedOptions && el.selectedOptions[0];
      return { raw: o ? o.value : '', label: o ? QA.norm(o.textContent) : '' };
    }
    if (type === 'file') return { raw: el.files && el.files[0] ? el.files[0].name : '', label: 'file name' };
    if (el.isContentEditable) return { raw: QA.norm(el.textContent), label: '' };
    return { raw: el.value == null ? '' : String(el.value), label: '' };
  };

  /* Fire events from the element's own window, so this works in a page, in a frame and in a test DOM. */
  QA.event = (el, type) => {
    const view = el.ownerDocument && el.ownerDocument.defaultView;
    const Ctor = (view && view.Event) || g.Event;
    el.dispatchEvent(new Ctor(type, { bubbles: true }));
  };

  QA.setNativeValue = (el, v) => {
    const view = (el.ownerDocument && el.ownerDocument.defaultView) || g;
    const proto = el.tagName === 'TEXTAREA' ? view.HTMLTextAreaElement && view.HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? view.HTMLSelectElement && view.HTMLSelectElement.prototype
        : view.HTMLInputElement && view.HTMLInputElement.prototype;
    const d = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
    if (d && d.set) d.set.call(el, v); else el.value = v;
    QA.event(el, 'input');
    QA.event(el, 'change');
  };

  QA.applyValue = (el, v) => {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'checkbox' || type === 'radio') {
      const want = v === true || v === 'true' || v === 'checked';
      if (!!el.checked !== want) el.click();
      return true;
    }
    if (el.isContentEditable) {
      el.focus(); el.textContent = String(v == null ? '' : v);
      QA.event(el, 'input');
      return true;
    }
    if (tag === 'select') {
      const opts = Array.from(el.options || []);
      const hit = opts.find((o) => o.value === String(v)) || opts.find((o) => QA.norm(o.textContent) === QA.norm(v));
      if (hit) { QA.setNativeValue(el, hit.value); return true; }
      QA.setNativeValue(el, String(v)); return true;
    }
    QA.setNativeValue(el, String(v == null ? '' : v));
    return true;
  };

  /* Field typing, shared with the form filler (55) so a filled form and a recorded case name data the same way. */
  QA.guessField = (el) => {
    const s = [el.name, el.id, el.placeholder, el.getAttribute && el.getAttribute('aria-label'), el.getAttribute && el.getAttribute('autocomplete'), QA.labelText(el)].join(' ').toLowerCase();
    const t = (el.type || '').toLowerCase();
    if (t === 'email' || /e-?mail/.test(s)) return 'email';
    if (t === 'tel' || /phone|mobile|tel/.test(s)) return 'phone';
    if (t === 'password' || /pass/.test(s)) return 'password';
    if (t === 'url' || /website|url|link/.test(s)) return 'url';
    if (t === 'date' || /dob|birth|date/.test(s)) return 'date';
    if (t === 'number' || /age|qty|quantity|years/.test(s)) return 'number';
    if (/first|given|fname/.test(s)) return 'first';
    if (/last|surname|family|lname/.test(s)) return 'last';
    if (/full.?name|^name|your name|\bname\b/.test(s)) return 'name';
    if (/company|org/.test(s)) return 'company';
    if (/zip|postal|pin/.test(s)) return 'zip';
    if (/city|town/.test(s)) return 'city';
    if (/state|region/.test(s)) return 'state';
    if (/country/.test(s)) return 'country';
    if (/address|street/.test(s)) return 'address';
    return 'text';
  };

  /* Synthetic profiles only: example.com mail, no real person's details. */
  QA.fakeProfile = () => {
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const f = pick(['Aarav', 'Diya', 'Rohan', 'Ananya', 'Vikram', 'Priya', 'Arjun', 'Sneha']);
    const l = pick(['Sharma', 'Reddy', 'Iyer', 'Patel', 'Nair', 'Gupta', 'Rao']);
    const n = Math.floor(Math.random() * 9000 + 1000);
    return {
      first: f, last: l, name: f + ' ' + l,
      email: (f + '.' + l + n).toLowerCase() + '@example.com',
      phone: '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'),
      company: pick(['Acme QA Labs', 'Test Corp', 'Demo Pvt Ltd']),
      address: n + ' MG Road', city: pick(['Hyderabad', 'Bengaluru', 'Pune', 'Chennai']),
      state: 'Telangana', zip: '5000' + (n % 90 + 10), country: 'India',
      password: 'Test@' + n + 'x!', url: 'https://example.com', date: '1995-06-1' + (n % 9),
      number: String(n % 100), text: 'Automated test entry ' + n
    };
  };

  /* A fresh value for an existing variable name, used by "new data row" in the recorder studio. */
  QA.profileValueFor = (name, profile) => {
    const p = profile || QA.fakeProfile();
    const s = String(name || '').toLowerCase();
    if (/email/.test(s)) return p.email;
    if (/pass/.test(s)) return p.password;
    if (/phone|mobile|tel/.test(s)) return p.phone;
    if (/first/.test(s)) return p.first;
    if (/last|surname/.test(s)) return p.last;
    if (/name/.test(s)) return p.name;
    if (/company|org/.test(s)) return p.company;
    if (/city/.test(s)) return p.city;
    if (/state/.test(s)) return p.state;
    if (/zip|postal|pin/.test(s)) return p.zip;
    if (/country/.test(s)) return p.country;
    if (/address|street/.test(s)) return p.address;
    if (/date|dob/.test(s)) return p.date;
    if (/number|qty|age/.test(s)) return p.number;
    return p.text;
  };

  QA.slug = (s) => {
    const words = QA.norm(s).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
    if (!words.length) return '';
    const out = words.slice(0, 4).map((w, i) => i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
    return out.slice(0, 32);
  };

  QA.varBase = (el, loc) => {
    const guess = QA.guessField(el);
    const fromLabel = QA.slug(QA.labelText(el) || (el.getAttribute && el.getAttribute('aria-label')) || '');
    const fromAttr = QA.slug((el.getAttribute && el.getAttribute('name')) || (el.getAttribute && el.getAttribute('placeholder')) || el.id || '');
    const named = fromLabel || fromAttr;
    if (named && named.length >= 2) return named;
    if (guess && guess !== 'text') return guess;
    return named || 'value';
  };

  /* ------------------------------------------------------------- snapshots */

  QA.snapshot = (doc) => {
    doc = doc || (g.document || null);
    if (!doc) return { url: '', title: '', alerts: [], headings: [], dialogs: [] };
    const text = (sel) => Array.from(doc.querySelectorAll(sel)).filter(QA.visible).map((n) => QA.oneLine(n.textContent, 120)).filter(Boolean);
    return {
      url: (doc.location && doc.location.href) || '',
      title: doc.title || '',
      alerts: text('[role=alert],[role=status],[aria-live=polite],[aria-live=assertive]'),
      headings: text('h1,h2,h3'),
      dialogs: Array.from(doc.querySelectorAll('[role=dialog],dialog[open]')).filter(QA.visible)
        .map((n) => QA.norm(n.getAttribute('aria-label') || (n.querySelector('h1,h2,h3,legend') && n.querySelector('h1,h2,h3,legend').textContent) || 'dialog'))
        .filter(Boolean)
    };
  };

  QA.outcome = (before, after) => {
    if (!before || !after) return '';
    if (before.url !== after.url) return 'The page moves to ' + QA.pathOf(after.url);
    const alert = (after.alerts || []).find((a) => !(before.alerts || []).includes(a));
    if (alert) return 'Message shown: "' + QA.oneLine(alert, 90) + '"';
    if ((after.dialogs || []).length > (before.dialogs || []).length) return 'A dialog opens: "' + QA.oneLine(after.dialogs[after.dialogs.length - 1], 70) + '"';
    const head = (after.headings || []).find((x) => !(before.headings || []).includes(x));
    if (head) return 'Heading "' + QA.oneLine(head, 70) + '" is displayed';
    if (before.title !== after.title) return 'The page title becomes "' + QA.oneLine(after.title, 70) + '"';
    return '';
  };

  /* --------------------------------------------------------------- dataset */

  QA.mask = (v) => {
    const s = String(v == null ? '' : v);
    if (!s) return '';
    return '•'.repeat(Math.min(Math.max(s.length, 6), 12));
  };

  QA.buildDataset = (steps) => {
    const vars = [];
    const index = new Map();
    (steps || []).forEach((s, i) => {
      const v = s && s.value;
      if (!v || v.raw == null || v.raw === '' || v.raw === 'false') return;
      if (!['fill', 'select', 'check'].includes(s.action)) return;
      const base = v.var || 'value';
      let hit = index.get(base);
      if (hit && hit.value !== v.raw) {
        let n = 2;
        while (index.has(base + n)) n++;
        hit = null;
        v.var = base + n;
      }
      if (!hit) {
        hit = { name: v.var || base, value: v.raw, sensitive: !!v.sensitive, label: v.label || '', usedIn: [] };
        vars.push(hit);
        index.set(hit.name, hit);
      }
      v.var = hit.name;
      if (!hit.usedIn.includes(i + 1)) hit.usedIn.push(i + 1);
    });
    return { vars };
  };

  QA.valueMap = (c) => {
    const map = {};
    for (const v of ((c && c.dataset && c.dataset.vars) || [])) map[v.name] = v.value;
    return map;
  };

  /* --------------------------------------------------------------- exports */

  QA.caseCode = (c) => c.code || 'TC-001';
  QA.when = (t, tz) => {
    if (!t) return '';
    try {
      return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(t));
    } catch (e) { return new Date(t).toISOString().slice(0, 16).replace('T', ' '); }
  };
  QA.cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').replace(/\s+/g, ' ').trim();
  QA.codeSpan = (s) => { const t = String(s == null ? '' : s); return '`' + t.replace(/`/g, "'") + '`'; };
  QA.fileSafe = (s) => QA.norm(s).replace(/[^A-Za-z0-9 ._-]+/g, '').replace(/\s+/g, '-').slice(0, 60) || 'test-case';
  QA.stepFile = (i) => 'step-' + String(i + 1).padStart(2, '0');

  QA.dataText = (step, reveal, plain) => {
    const v = step && step.value;
    if (!v || v.raw == null || v.raw === '') return '—';
    const name = v.var ? (plain ? v.var + ' = ' : QA.codeSpan(v.var) + ' = ') : '';
    if (v.sensitive && !reveal) return name + QA.mask(v.raw) + ' (hidden)';
    const shown = v.label && step.action === 'select' ? v.label : v.raw;
    return name + '"' + shown + '"';
  };

  QA.actionText = (step) => {
    const d = QA.describe(step.locator);
    switch (step.action) {
      case 'click': return 'Click ' + d;
      case 'fill': return 'Enter the test data in ' + d;
      case 'select': return 'Select ' + (step.value && step.value.label ? '"' + step.value.label + '"' : 'an option') + ' in ' + d;
      case 'check': return 'Check ' + d;
      case 'uncheck': return 'Uncheck ' + d;
      case 'press': return 'Press ' + (step.key || 'Enter') + ' in ' + d;
      case 'submit': return 'Submit the form';
      case 'navigate': return 'Open ' + QA.pathOf(step.url || '');
      default: return QA.cap(step.action || 'Act') + ' on ' + d;
    }
  };

  QA.markdown = (c, opts) => {
    opts = opts || {};
    const reveal = !!opts.reveal;
    const steps = (c && c.steps) || [];
    const ds = (c && c.dataset && c.dataset.vars) ? c.dataset : QA.buildDataset(steps);
    const code = QA.caseCode(c);
    const L = [];
    L.push('# ' + code + ' — ' + (c.title || 'Recorded flow'));
    L.push('');
    L.push('| | |');
    L.push('| --- | --- |');
    const row = (k, v) => { if (v != null && v !== '') L.push('| ' + k + ' | ' + QA.cell(v) + ' |'); };
    row('Case ID', code);
    row('Priority', c.priority || 'Medium');
    row('Type', c.type || 'Functional');
    row('Environment', c.url);
    row('Browser', c.browser);
    row('Recorded', QA.when(c.at, opts.tz));
    row('Author', c.author);
    row('Steps', String(steps.length));
    L.push('');
    L.push('## Objective');
    L.push('');
    L.push(c.objective || ('Complete the recorded flow on ' + (c.host || 'the app') + ' and confirm each step behaves as described below.'));
    L.push('');
    L.push('## Preconditions');
    L.push('');
    const pre = (c.preconditions && c.preconditions.length) ? c.preconditions : [
      'The app is open at the environment URL above.',
      'Test data row 1 from `testdata.csv` is loaded (values in the table below).',
      'The account or record the flow needs already exists.'
    ];
    pre.forEach((p, i) => L.push((i + 1) + '. ' + p));
    L.push('');
    L.push('## Test data');
    L.push('');
    if (!ds.vars.length) {
      L.push('_This flow typed no data. It only clicks and navigates._');
    } else {
      L.push('| Variable | Value | Sensitive | Used in |');
      L.push('| --- | --- | --- | --- |');
      for (const v of ds.vars) {
        const val = v.sensitive && !reveal ? QA.mask(v.value) + ' (hidden)' : QA.cell(v.value);
        L.push('| ' + QA.codeSpan(v.name) + ' | ' + val + ' | ' + (v.sensitive ? 'yes' : 'no') + ' | ' + v.usedIn.map((n) => 'step ' + n).join(', ') + ' |');
      }
    }
    L.push('');
    L.push('## Steps');
    L.push('');
    L.push('| # | Action | Test data | Expected result | Locator | Screenshot |');
    L.push('| --- | --- | --- | --- | --- | --- |');
    steps.forEach((s, i) => {
      const shot = s.shot ? '[' + QA.stepFile(i) + '](screenshots/' + QA.stepFile(i) + '.jpg)' : '—';
      const loc = s.locator && s.locator.primary ? QA.codeSpan(s.locator.primary.playwright) : '—';
      L.push('| ' + (i + 1) + ' | ' + QA.cell(QA.actionText(s)) + ' | ' + QA.cell(QA.dataText(s, reveal)) + ' | ' + QA.cell(s.expected || '—') + ' | ' + loc + ' | ' + shot + ' |');
    });
    L.push('');
    L.push('## Locator detail');
    L.push('');
    steps.forEach((s, i) => {
      const loc = s.locator || {};
      if (!loc.candidates || !loc.candidates.length) return;
      L.push('### Step ' + (i + 1) + ' — ' + QA.actionText(s));
      L.push('');
      L.push('| Strategy | Locator | Confidence |');
      L.push('| --- | --- | --- |');
      const list = (loc.candidates || []).slice(0, 4);
      for (const cd of list) {
        const pw = cd.strategy === 'role + name' || cd.strategy === 'label' || cd.strategy === 'test id' || cd.strategy === 'text' ? 'page.' + cd.playwright : 'page.' + cd.playwright;
        L.push('| ' + cd.strategy + ' | ' + QA.codeSpan(pw) + ' | ' + cd.confidence + (cd.unique ? '' : ' (not unique)') + ' |');
      }
      if (loc.css) L.push('| css | ' + QA.codeSpan(loc.css) + ' | any tool |');
      if (loc.xpath) L.push('| xpath | ' + QA.codeSpan(loc.xpath) + ' | last resort |');
      L.push('');
    });
    const risks = [];
    steps.forEach((s, i) => {
      for (const w of (s.warnings || [])) risks.push('Step ' + (i + 1) + ': ' + w);
      if (s.locator && s.locator.confidence === 'low') risks.push('Step ' + (i + 1) + ': locator is a structural path, it will break if the layout changes.');
      if (s.expected === '') risks.push('Step ' + (i + 1) + ': expected result was not filled in. Add it before the case is approved.');
    });
    if (ds.vars.some((v) => v.sensitive) && !reveal) risks.push('Sensitive values are hidden in this document. PRISM keeps them locally so the case can replay; export with values only for a private copy.');
    if (risks.length) {
      L.push('## Risks and notes');
      L.push('');
      Array.from(new Set(risks)).forEach((r) => L.push('- ' + r));
      L.push('');
    }
    L.push('## Replay');
    L.push('');
    L.push('1. Open PRISM > Tools > **Test cases**, pick ' + code + ', and press **Replay in this tab**.');
    L.push('2. Or run the steps by hand with the values in `testdata.csv`.');
    L.push('3. Change a value in the dataset and replay again to check the same flow with different data.');
    L.push('');
    return L.join('\n');
  };

  QA.csvCell = (v) => {
    const s = String(v == null ? '' : v);
    return /[",\n\r]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };

  QA.csv = (c, opts) => {
    opts = opts || {};
    const reveal = !!opts.reveal;
    const steps = (c && c.steps) || [];
    const code = QA.caseCode(c);
    const head = ['Case ID', 'Case Title', 'Priority', 'Type', 'Step #', 'Action', 'Test Data', 'Expected Result', 'Locator', 'Locator Strategy', 'Confidence', 'Screenshot'];
    const rows = [head.map(QA.csvCell).join(',')];
    steps.forEach((s, i) => {
      rows.push([
        code, c.title || '', c.priority || 'Medium', c.type || 'Functional', String(i + 1),
        QA.actionText(s),
        QA.dataText(s, reveal, true),
        s.expected || '',
        s.locator && s.locator.primary ? s.locator.primary.playwright : '',
        s.locator && s.locator.primary ? s.locator.primary.strategy : '',
        s.locator ? s.locator.confidence : '',
        s.shot ? 'screenshots/' + QA.stepFile(i) + '.jpg' : ''
      ].map(QA.csvCell).join(','));
    });
    return rows.join('\n') + '\n';
  };

  QA.testdataCsv = (c, opts) => {
    const reveal = !!(opts && opts.reveal);
    const ds = (c && c.dataset && c.dataset.vars) ? c.dataset : QA.buildDataset((c && c.steps) || []);
    const rows = ['variable,value,sensitive,used_in_steps'];
    for (const v of ds.vars) {
      const val = v.sensitive && !reveal ? '' : v.value;
      rows.push([v.name, val, v.sensitive ? 'yes' : 'no', v.usedIn.join(' ')].map(QA.csvCell).join(','));
    }
    return rows.join('\n') + '\n';
  };

  QA.stepsJson = (c, opts) => {
    const reveal = !!(opts && opts.reveal);
    const steps = ((c && c.steps) || []).map((s, i) => ({
      step: i + 1,
      action: s.action,
      at: s.at,
      url: s.url,
      action_text: QA.actionText(s),
      test_data: s.value ? { variable: s.value.var || '', value: s.value.sensitive && !reveal ? null : s.value.raw, sensitive: !!s.value.sensitive, label: s.value.label || '' } : null,
      expected: s.expected || '',
      locator: s.locator ? { primary: s.locator.primary && s.locator.primary.playwright, strategy: s.locator.primary && s.locator.primary.strategy, confidence: s.locator.confidence, css: s.locator.css, xpath: s.locator.xpath, candidates: s.locator.candidates } : null,
      screenshot: s.shot ? 'screenshots/' + QA.stepFile(i) + '.jpg' : null
    }));
    return JSON.stringify({
      code: QA.caseCode(c),
      title: c.title || '',
      priority: c.priority || 'Medium',
      type: c.type || 'Functional',
      url: c.url,
      browser: c.browser,
      recorded_at: c.at ? new Date(c.at).toISOString() : null,
      author: c.author || '',
      dataset: (c.dataset && c.dataset.vars || []).map((v) => ({ variable: v.name, value: v.sensitive && !reveal ? null : v.value, sensitive: !!v.sensitive, used_in: v.usedIn })),
      steps
    }, null, 2);
  };

  /* ------------------------------------------------------------- zip (store) */

  QA.crc32 = (buf) => {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  };

  QA.dosTime = (d) => ({
    time: ((d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2)) & 0xFFFF,
    date: (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF
  });

  QA.dataUrlToBytes = (url) => {
    const s = String(url || '');
    const i = s.indexOf(',');
    if (i < 0) return new Uint8Array(0);
    const bin = (typeof atob === 'function' ? atob(s.slice(i + 1)) : Buffer.from(s.slice(i + 1), 'base64').toString('binary'));
    const out = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
    return out;
  };

  /* Store-only zip: no compression, no dependencies, opens everywhere. */
  QA.zip = (files, when) => {
    const enc = new TextEncoder();
    const dt = QA.dosTime(when || new Date());
    const locals = [];
    const central = [];
    let offset = 0;
    for (const f of files || []) {
      const name = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : (f.data || new Uint8Array(0));
      const crc = QA.crc32(data);
      const local = new Uint8Array(30 + name.length);
      const dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, dt.time, true);
      dv.setUint16(12, dt.date, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      local.set(name, 30);
      const cen = new Uint8Array(46 + name.length);
      const cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dt.time, true);
      cv.setUint16(14, dt.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cen.set(name, 46);
      locals.push(local, data);
      central.push(cen);
      offset += local.length + data.length;
    }
    const cdSize = central.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, (files || []).length, true);
    ev.setUint16(10, (files || []).length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    const out = new Uint8Array(offset + cdSize + 22);
    let p = 0;
    for (const c of locals) { out.set(c, p); p += c.length; }
    for (const c of central) { out.set(c, p); p += c.length; }
    out.set(end, p);
    return out;
  };

  /* Everything a tester hands over, in one file. */
  QA.package = (c, opts) => {
    const reveal = !!(opts && opts.reveal);
    const code = QA.caseCode(c);
    const files = [
      { name: 'testcase.md', data: QA.markdown(c, { reveal, tz: opts && opts.tz }) },
      { name: 'testcase.csv', data: QA.csv(c, { reveal }) },
      { name: 'testdata.csv', data: QA.testdataCsv(c, { reveal }) },
      { name: 'steps.json', data: QA.stepsJson(c, { reveal }) }
    ];
    ((c && c.steps) || []).forEach((s, i) => { if (s.shot) files.push({ name: 'screenshots/' + QA.stepFile(i) + '.jpg', data: QA.dataUrlToBytes(s.shot) }); });
    return { name: QA.fileSafe(code + ' ' + (c.title || 'test case')) + '.zip', bytes: QA.zip(files, c.at ? new Date(c.at) : new Date()) };
  };

  /* --------------------------------------------------------------- browser */

  QA.bbox = (el) => {
    try {
      const r = el.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    } catch (e) { return null; }
  };

  g.PrismQA = QA;
  if (typeof module !== 'undefined' && module.exports) module.exports = QA;
})(typeof globalThis !== 'undefined' ? globalThis : self);
