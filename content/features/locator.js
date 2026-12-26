/* 53 Locator picker: click an element -> ranked Playwright locators, CSS and XPath.
   The ladder (test id, id, label, name, role + name, text, path) lives in shared/qa.js, so the
   picker and the test case recorder (161) always agree on what is stable. */
(() => { const P = window.__prism; const QA = globalThis.PrismQA;
  P.def('locator', { actions: { async pick() {
    const el = await P.ui.pick('Click the element you want a locator for. Esc cancels.'); if (!el) return;
    const loc = QA.locator(el, document);
    const list = loc.candidates.slice(0, 5).map(c => ({ code: 'page.' + c.playwright, note: c.strategy + ' · ' + c.confidence + (c.unique ? '' : ' · not unique, check it') }));
    const html = '<p class="m">Most stable first. Click a line to copy it.</p>'
      + list.map((l, i) => '<div class="m" style="margin:7px 0 2px">' + P.esc(l.note) + '</div><pre data-i="' + i + '" style="cursor:pointer"></pre>').join('')
      + '<p class="m">CSS, for any tool</p><pre data-k="css" style="cursor:pointer"></pre>'
      + '<p class="m">XPath, last resort</p><pre data-k="x" style="cursor:pointer"></pre>'
      + (loc.warnings.length ? '<p class="m">' + loc.warnings.map(w => P.esc(w)).join('<br>') + '</p>' : '')
      + '<button class="pr" data-k="again">Pick another</button>';
    const p = P.ui.panel('Locator', html, { id: 'loc' });
    list.forEach((l, i) => p.querySelector('[data-i="' + i + '"]').textContent = l.code);
    p.querySelector('[data-k=css]').textContent = loc.css;
    p.querySelector('[data-k=x]').textContent = loc.xpath;
    p.onclick = (e) => { const t = e.target; if (t.dataset.k === 'again') { p.remove(); this.pick(); } else if (t.tagName === 'PRE') P.copy(t.textContent, 'Locator copied'); };
  } } });
})();
