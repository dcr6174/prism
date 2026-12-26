/* 55 Form filler with fake-data profiles (Tools > Test data edits profiles).
   Field typing and the profile generator live in shared/qa.js, so a filled form and a recorded
   test case (161) name the same fields the same way. */
(() => { const P = window.__prism; const QA = globalThis.PrismQA;
  P.setVal = P.setVal || QA.setNativeValue;
  P.def('formfill', { actions: { async fill() {
    const profiles = await PrismStore.get('formProfiles', []); const d = Object.assign(QA.fakeProfile(), profiles[0] ? profiles[0].data : {});
    let n = 0;
    document.querySelectorAll('input, textarea, select').forEach(el => {
      if (el.disabled || el.readOnly || el.type === 'hidden' || el.type === 'file' || el.type === 'submit' || el.type === 'button' || !el.offsetParent) return;
      if (el.type === 'checkbox') { if (!el.checked) el.click(); n++; return; }
      if (el.type === 'radio') { if (!document.querySelector('input[type=radio][name="' + CSS.escape(el.name) + '"]:checked')) { el.click(); n++; } return; }
      if (el.tagName === 'SELECT') { const opts = [...el.options].filter(o => o.value && !o.disabled); if (opts.length) { P.setVal(el, opts[Math.min(1, opts.length - 1)].value); n++; } return; }
      if (el.value) return;
      P.setVal(el, d[QA.guessField(el)] || d.text); n++;
    });
    P.ui.toast('Filled ' + n + ' fields with test data'); return n + ' fields filled';
  } } });
})();
