/* 161 Test case recorder. Records clicks and typed values on the page, builds a stable locator
   for each element and hands every step to the background half, which takes the screenshot.
   The same file replays a recorded case step by step. Uses shared/qa.js for element identity. */
(() => {
  const P = window.__prism;
  const QA = globalThis.PrismQA;
  if (!P || !QA) return;

  let live = null;        // { on, paused, count } for this tab
  let mounted = false;
  let bar, dot, label, count, pauseBtn, locTip, hl;
  const timers = new WeakMap();
  const lastFill = new WeakMap();
  const SKIP = /^(PRISM-UI)$/;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const path = (u) => QA.pathOf(u);

  /* ---------------------------------------------------------------- overlay */

  const CSS = `
  .cr-bar { position: fixed; left: 18px; bottom: 18px; z-index: 2147483647; display: flex; align-items: center; gap: 7px; padding: 6px 7px 6px 12px; font: 12px/1.2 Inter, system-ui, sans-serif; max-width: calc(100vw - 36px); }
  .cr-bar .cr-dot { width: 8px; height: 8px; border-radius: 50%; background: #E5484D; flex: none; animation: cr-pulse 1.7s ease-out infinite; }
  .cr-bar.cr-paused .cr-dot { background: #C9A227; animation: none; }
  .cr-bar .cr-label { font-weight: 600; letter-spacing: .01em; }
  .cr-bar .cr-n { color: #A2A6AD; font-variant-numeric: tabular-nums; }
  .cr-bar button { border: 0; background: transparent; color: inherit; padding: 4px 9px; border-radius: 999px; cursor: pointer; font: inherit; }
  .cr-bar button:hover { background: rgba(255,255,255,.14); }
  .cr-bar button.cr-stop { background: rgba(229,72,77,.18); color: #FFD9DA; }
  .cr-bar button.cr-stop:hover { background: rgba(229,72,77,.34); }
  .cr-loc { position: fixed; z-index: 2147483646; background: #4F5BD5; color: #fff; font: 11px/1.3 ui-monospace, Menlo, Consolas, monospace; padding: 3px 7px; border-radius: 6px; pointer-events: none; max-width: min(460px, 80vw); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 6px 18px rgba(0,0,0,.22); }
  .cr-loc b { font-weight: 600; }
  @keyframes cr-pulse { 0% { box-shadow: 0 0 0 0 rgba(229,72,77,.55); } 70% { box-shadow: 0 0 0 8px rgba(229,72,77,0); } 100% { box-shadow: 0 0 0 0 rgba(229,72,77,0); } }
  @media (prefers-reduced-motion: reduce) { .cr-bar .cr-dot { animation: none; } }
  @media (max-width: 520px) { .cr-bar { left: 10px; bottom: 10px; padding: 5px 6px 5px 10px; } .cr-bar .cr-n { display: none; } }
  `;

  function mount() {
    const root = P.ui.root();
    if (!root.querySelector('style[data-cr]')) { const st = document.createElement('style'); st.setAttribute('data-cr', ''); st.textContent = CSS; root.append(st); }
    bar = root.querySelector('.cr-bar');
    if (!bar) {
      bar = P.ui.el('div', 'b cr-bar');
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<span class="cr-dot" aria-hidden="true"></span><span class="cr-label">Recording</span><span class="cr-n">0 steps</span><button type="button" data-cr="pause">Pause</button><button type="button" class="cr-stop" data-cr="stop">Stop</button>';
      root.append(bar);
      bar.addEventListener('click', async (e) => {
        const act = e.target && e.target.dataset && e.target.dataset.cr;
        if (!act) return;
        e.preventDefault(); e.stopPropagation();
        if (act === 'pause') await togglePause();
        if (act === 'stop') { const r = await P.send({ type: 'caserec:stop' }); if (r && r.error) P.ui.toast(r.error); unmount(); }
      });
    }
    dot = bar.querySelector('.cr-dot'); label = bar.querySelector('.cr-label'); count = bar.querySelector('.cr-n'); pauseBtn = bar.querySelector('[data-cr=pause]');
    if (!hl) { hl = P.ui.el('div', 'hl', '<span></span>'); root.append(hl); hl.style.display = 'none'; }
    if (!locTip) { locTip = P.ui.el('div', 'cr-loc'); locTip.style.display = 'none'; root.append(locTip); }
    mounted = true;
    paint();
  }

  function unmount() {
    live = null;
    if (bar) { bar.remove(); bar = null; }
    if (hl) { hl.remove(); hl = null; }
    if (locTip) { locTip.remove(); locTip = null; }
    mounted = false;
  }

  function paint() {
    if (!bar) return;
    const n = (live && live.count) || 0;
    bar.classList.toggle('cr-paused', !!(live && live.paused));
    if (label) label.textContent = live && live.paused ? 'Paused' : 'Recording';
    if (count) count.textContent = n + (n === 1 ? ' step' : ' steps');
    if (pauseBtn) pauseBtn.textContent = live && live.paused ? 'Resume' : 'Pause';
  }

  async function togglePause() {
    const r = await P.send({ type: 'caserec:pause' });
    if (r && r.paused != null) { live = Object.assign({}, live, { paused: r.paused }); paint(); }
  }

  /* ----------------------------------------------------------- hover preview */

  let hoverAt = 0;
  function onMove(e) {
    if (!live || live.paused || !hl) return;
    const now = Date.now();
    if (now - hoverAt < 70) return;
    hoverAt = now;
    const raw = e.composedPath ? e.composedPath()[0] : e.target;
    if (!raw || raw.nodeType !== 1 || SKIP.test(raw.tagName) || (raw.closest && raw.closest('prism-ui'))) { hideHover(); return; }
    const r = raw.getBoundingClientRect();
    if (!r.width || !r.height) { hideHover(); return; }
    hl.style.display = '';
    hl.style.left = r.left + 'px'; hl.style.top = r.top + 'px';
    hl.style.width = r.width + 'px'; hl.style.height = r.height + 'px';
    const loc = QA.locator(raw, document);
    const best = loc.primary;
    hl.firstChild.textContent = best ? best.strategy + ' · ' + loc.confidence : '';
    locTip.style.display = '';
    locTip.innerHTML = '';
    const b = document.createElement('b');
    b.textContent = best ? best.strategy : 'no locator';
    locTip.append(b, document.createTextNode('  ' + (best ? QA.oneLine(best.playwright, 70) : '')));
    locTip.style.left = Math.max(8, Math.min(r.left, innerWidth - 260)) + 'px';
    locTip.style.top = Math.max(8, r.top - 26) + 'px';
  }

  function hideHover() {
    if (hl) hl.style.display = 'none';
    if (locTip) locTip.style.display = 'none';
  }

  /* -------------------------------------------------------------- capturing */

  function rawTarget(e) {
    const p = e.composedPath ? e.composedPath() : [];
    return p[0] || e.target;
  }

  /* Elements inside a page's own shadow root cannot be reached by a document query, so record the host. */
  function resolveTarget(raw) {
    if (!raw || raw.nodeType !== 1) return { el: null };
    if (raw.closest && raw.closest('prism-ui')) return { el: null };
    const root = raw.getRootNode ? raw.getRootNode() : document;
    if (root && root !== document && root.host) return { el: root.host, note: 'This element sits inside a shadow root. Casewright recorded the host element instead.' };
    return { el: raw };
  }

  const busy = () => !live || live.paused;

  /* PRISM draws its bar, toast and highlight in a shadow host over the page. Take every host out of
     the picture while a step is captured, then put it back. */
  function hideOwnUi() {
    const saved = [];
    document.querySelectorAll('prism-ui').forEach((host) => {
      saved.push([host, host.style.display]);
      host.style.display = 'none';
    });
    return saved;
  }

  function restoreOwnUi(saved) {
    for (const [host, display] of saved || []) host.style.display = display;
  }

  async function record(el, action, extra) {
    if (busy()) return;
    const before = QA.snapshot(document);
    const loc = QA.locator(el, document);
    const warnings = loc.warnings.slice();
    if (extra && extra.note) warnings.push(extra.note);
    const step = {
      id: PrismU.uid(), action, at: Date.now(),
      url: location.href, title: document.title,
      locator: loc,
      target: { tag: loc.tag, role: loc.role, name: loc.name },
      value: null, expected: '', key: (extra && extra.key) || '',
      bbox: QA.bbox(el), viewport: [innerWidth, innerHeight],
      warnings
    };
    if (action === 'fill' || action === 'select' || action === 'check' || action === 'uncheck') {
      const v = QA.valueOf(el);
      step.value = { raw: v.raw, label: v.label || '', sensitive: QA.isSensitive(el), var: QA.varBase(el, loc) };
      if (action === 'fill' || action === 'select') lastFill.set(el, Date.now());
    }
    live.count = (live.count || 0) + 1;
    paint();
    /* Hide PRISM's own bar and toast while the screenshot is taken, so the step image shows the app,
       not the recorder. The capture happens in the background during this send. */
    const hidden = hideOwnUi();
    await sleep(90);   // one composited frame without the bar, so the capture shows the app only
    const sending = P.send({ type: 'caserec:step', step }).finally(() => restoreOwnUi(hidden));
    /* what the page did next becomes the expected result, unless the page navigates away first.
       The clock starts at the event, not after the screenshot round trip. */
    setTimeout(async () => {
      if (busy()) return;
      let exp = QA.outcome(before, QA.snapshot(document));
      /* No visible change? Then the honest observation is what happened to the value itself. */
      if (!exp && step.value && el.isConnected) {
        const now = QA.valueOf(el);
        if (step.action === 'check' || step.action === 'uncheck') {
          const want = step.action === 'check';
          exp = !!el.checked === want ? (want ? 'The box is checked' : 'The box is cleared') : 'The box does not keep the new state';
        } else if (step.action === 'select') {
          exp = String(now.raw) === String(step.value.raw) ? 'The option "' + (step.value.label || step.value.raw) + '" is selected' : 'The selection does not stick (it shows "' + (now.label || now.raw) + '")';
        } else if (String(now.raw) === String(step.value.raw)) {
          exp = step.value.sensitive ? 'The field keeps the value entered' : 'The field holds "' + QA.oneLine(step.value.raw, 60) + '"';
        } else {
          exp = 'The field does not keep the value (it shows "' + QA.oneLine(now.raw || 'nothing', 40) + '")';
        }
      }
      if (exp) await P.send({ type: 'caserec:outcome', id: step.id, expected: exp });
    }, ['fill', 'select', 'check', 'uncheck'].includes(action) ? 120 : 480);
    const r = await sending;
    if (r && r.n != null) { live.count = r.n; paint(); }
    if (r && r.error && r.error !== 'not recording') P.ui.toast('PRISM: ' + r.error);
  }

  function onClick(e) {
    if (busy()) return;
    const { el, note } = resolveTarget(rawTarget(e));
    if (!el) return;
    if (/^(HTML|BODY)$/.test(el.tagName)) return;
    if (el.tagName === 'SELECT') return;                       // the change event carries the choice
    if (/^(CHECKBOX|RADIO)$/i.test(el.type || '')) return;      // the change event carries checked state
    record(el, 'click', { note });
  }

  function onInput(e) {
    if (busy()) return;
    const { el } = resolveTarget(rawTarget(e));
    if (!el) return;
    if (!/^(INPUT|TEXTAREA)$/.test(el.tagName) && !el.isContentEditable) return;
    if (/^(checkbox|radio|file|range|color)$/i.test(el.type || '')) return;
    const prev = timers.get(el);
    if (prev) clearTimeout(prev);
    timers.set(el, setTimeout(() => { timers.delete(el); record(el, 'fill'); }, 500));
  }

  function onChange(e) {
    if (busy()) return;
    const { el, note } = resolveTarget(rawTarget(e));
    if (!el) return;
    const tag = el.tagName;
    const type = (el.type || '').toLowerCase();
    const pending = timers.get(el);
    if (tag === 'SELECT') { if (pending) { clearTimeout(pending); timers.delete(el); } return void record(el, 'select', { note }); }
    if (type === 'checkbox') return void record(el, el.checked ? 'check' : 'uncheck', { note });
    if (type === 'radio') return void record(el, 'check', { note });
    if (type === 'file') return void record(el, 'fill', { note });
    if (tag !== 'TEXTAREA' && tag !== 'INPUT') return;
    /* A text field fires input (debounced above) and then change when focus leaves it.
       One edit is one step: if the debounce is still waiting, save now; if it already saved
       this edit, do nothing. */
    if (pending) { clearTimeout(pending); timers.delete(el); return void record(el, 'fill', { note }); }
    if (Date.now() - (lastFill.get(el) || 0) < 2500) return;
    record(el, 'fill', { note });
  }

  function onKey(e) {
    if (busy()) return;
    if (!['Enter', 'Escape'].includes(e.key)) return;
    const { el } = resolveTarget(rawTarget(e));
    if (!el) return;
    if (e.key === 'Enter' && el.tagName === 'TEXTAREA') return;
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
    record(el, 'press', { key: e.key });
  }

  function attachListeners() {
    document.addEventListener('click', onClick, true);
    document.addEventListener('input', onInput, true);
    document.addEventListener('change', onChange, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('mousemove', onMove, true);
  }

  function attach() {
    mount();
    if (!attach.done) { attachListeners(); attach.done = true; }
  }

  /* ---------------------------------------------------------------- replay */

  function flash(el) {
    const root = P.ui.root();
    const box = P.ui.el('div', 'hl', '<span>replay</span>');
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    box.style.borderColor = '#2FA36B';
    box.firstChild.style.background = '#2FA36B';
    root.append(box);
    setTimeout(() => box.remove(), 900);
  }

  function pressKey(el, key) {
    const view = el.ownerDocument.defaultView || window;
    const opts = { key, code: key, bubbles: true, cancelable: true };
    el.dispatchEvent(new view.KeyboardEvent('keydown', opts));
    el.dispatchEvent(new view.KeyboardEvent('keypress', opts));
    el.dispatchEvent(new view.KeyboardEvent('keyup', opts));
    if (key === 'Enter' && el.form && el.form.requestSubmit) el.form.requestSubmit();
  }

  async function replayStep(arg) {
    const step = arg && arg.step;
    const values = (arg && arg.values) || {};
    if (!step) return { ok: false, reason: 'No step to replay' };
    if (step.action === 'navigate') { if (step.url && step.url !== location.href) { location.href = step.url; } return { ok: true, navigated: true }; }
    const el = await QA.waitFor(document, step.locator, 6000);
    if (!el) return { ok: false, reason: 'Element not found: ' + QA.describe(step.locator) + ' (' + ((step.locator && step.locator.primary && step.locator.primary.playwright) || 'no locator') + ')' };
    if (!QA.visible(el)) return { ok: false, reason: 'Element is present but not visible: ' + QA.describe(step.locator) };
    try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) { /* older engines */ }
    flash(el);
    await sleep(140);
    const value = step.value ? (values[step.value.var] != null ? values[step.value.var] : step.value.raw) : '';
    try {
      if (step.action === 'click') el.click();
      else if (step.action === 'fill' || step.action === 'select') QA.applyValue(el, value);
      else if (step.action === 'check') QA.applyValue(el, true);
      else if (step.action === 'uncheck') QA.applyValue(el, false);
      else if (step.action === 'press') pressKey(el, step.key || 'Enter');
      else if (step.action === 'submit') { if (el.form && el.form.requestSubmit) el.form.requestSubmit(); else el.click(); }
      else return { ok: false, reason: 'Unknown step type: ' + step.action };
    } catch (e) {
      return { ok: false, reason: String((e && e.message) || e) };
    }
    await sleep(320);
    return { ok: true, value: value == null ? '' : String(value) };
  }

  /* ------------------------------------------------------------------- def */

  P.def('caserec', {
    async run() {
      const stored = await PrismStore.get('caserec:live', null);
      if (!stored) return;                                  // nothing recording: stay out of the way
      const st = await P.send({ type: 'caserec:state' });
      if (!st || !st.on) return;
      live = st;
      attach();
      P.send({ type: 'caserec:page', url: location.href, title: document.title, ua: navigator.userAgent, viewport: [innerWidth, innerHeight] });
    },
    actions: {
      async start() {
        const st = await P.send({ type: 'caserec:state' });
        if (!st || !st.on) return { error: 'Recording did not start. Reload the page and try again.' };
        live = st;
        attach();
        P.send({ type: 'caserec:page', url: location.href, title: document.title, ua: navigator.userAgent, viewport: [innerWidth, innerHeight] });
        P.ui.toast('Recording. Click and type the flow, then press Stop.', 3200);
        return { ok: true, count: st.count || 0 };
      },
      async attach() {
        const st = await P.send({ type: 'caserec:state' });
        if (!st || !st.on) return false;
        live = st;
        attach();
        return true;
      },
      async pause() {
        const r = await P.send({ type: 'caserec:pause' });
        if (r && r.paused != null) { live = Object.assign({}, live, { paused: r.paused }); paint(); }
        return r;
      },
      async stop() {
        const r = await P.send({ type: 'caserec:stop' });
        unmount();
        return r;
      },
      replayStep
    }
  });
})();
