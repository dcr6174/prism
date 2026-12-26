/* Test case studio. Shows the recorded steps next to their screenshots and locators, lets the
   tester fix the expected result and the data, exports the handover package, and replays the
   case with the current dataset. */
const { $, h, toast } = UI;
const QA = PrismQA;
let C = null, sel = 0, reveal = false, pending = null, saveTimer = null, replaying = false, baseline = '';
const caseId = decodeURIComponent((location.hash || '').replace(/^#/, '')) || new URLSearchParams(location.search).get('id') || '';
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return undefined; } })();

(async () => {
  UI.icons();
  await UI.theme();
  if (!caseId) return gone();
  try { C = await UI.send({ type: 'caserec:get', id: caseId }); } catch (e) { C = null; }
  if (!C) return gone();
  if (!C.dataset || !C.dataset.vars) C.dataset = QA.buildDataset(C.steps || []);
  syncUsedIn();
  baseline = JSON.stringify(C.dataset.vars || []);
  const firstShot = (C.steps || []).findIndex((s) => s.shot);
  if (firstShot > 0) sel = firstShot;   // open on a step with a screenshot, not the page step
  document.title = (C.code || 'Test case') + ' · PRISM';
  $('#code').textContent = C.code || 'TC';
  $('#host').textContent = C.host || '';
  $('#main').hidden = false;
  $('#cards').hidden = false;
  $('#replay').addEventListener('click', replay);
  $('#pkg').addEventListener('click', () => exportAs('package'));
  $('#lightbox').addEventListener('click', () => { $('#lightbox').hidden = true; });
  $('#title').addEventListener('input', () => { C.title = $('#title').value; queue({ title: C.title }); });
  $('#title').addEventListener('blur', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  render();
})();

function gone() {
  $('#gone').hidden = false;
  $('#main').hidden = true;
  $('#cards').hidden = true;
  $('#title').value = '';
  $('#sub').textContent = '';
}

/* ----------------------------------------------------------------- saving */

function queue(patch) {
  pending = Object.assign(pending || {}, patch);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 500);
}

async function flush() {
  clearTimeout(saveTimer);
  if (!pending || !C) return;
  const patch = pending;
  pending = null;
  const r = await UI.send({ type: 'caserec:save', id: C.id, patch }).catch(() => null);
  if (r && r.error) toast(r.error);
}

function syncUsedIn() {
  const vars = (C.dataset && C.dataset.vars) || [];
  for (const v of vars) v.usedIn = [];
  (C.steps || []).forEach((s, i) => {
    if (!s.value || !s.value.var) return;
    const v = vars.find((x) => x.name === s.value.var);
    if (v && !v.usedIn.includes(i + 1)) v.usedIn.push(i + 1);
  });
}

/* --------------------------------------------------------------- rendering */

function render() {
  $('#title').value = C.title || '';
  const n = (C.steps || []).length;
  $('#sub').textContent = [C.code, n + (n === 1 ? ' step' : ' steps'), C.browser, QA.when(C.at, TZ)].filter(Boolean).join(' · ');
  $('#stepCount').textContent = n ? n + ' recorded' : '';
  renderNotice();
  renderRun();
  renderSteps();
  renderDetail();
  renderData();
  renderMeta();
  renderExport();
}

function renderNotice() {
  const box = $('#notice');
  const steps = C.steps || [];
  const shots = steps.filter((s) => s.shot).length;
  if (!steps.length || shots) { box.hidden = true; return; }
  box.hidden = false;
  box.textContent = C.shotError === 'permission'
    ? 'No screenshots in this case. PRISM needs All sites access to capture them: turn it on in Settings > Site access, or start the recording from the PRISM toolbar button, then record again.'
    : 'No screenshots were captured for this case. Chrome can miss one while a page is loading or the tab is in the background.';
}

function renderRun() {
  const bar = $('#runbar');
  const r = C.lastRun;
  if (!r || !r.results) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.className = 'cr-run ' + (r.passed === r.total ? 'ok' : 'bad');
  bar.innerHTML = '';
  bar.append(h('div', { class: 'row wrap' },
    h('strong', {}, r.passed + ' of ' + r.total + ' steps passed'),
    h('span', { class: 'muted small' }, 'last replay ' + UI.ago(r.at))));
  const fails = r.results.filter((x) => !x.ok);
  if (fails.length) {
    bar.append(h('ul', { class: 'cr-fails' }, ...fails.map((x) => h('li', {}, 'Step ' + (x.i + 1) + ' (' + (x.action || '') + '): ' + (x.reason || 'failed')))));
  }
  if (r.stopped && !fails.length) bar.append(h('p', { class: 'muted small' }, 'The run stopped before the last step.'));
}

function renderSteps() {
  const list = $('#steplist');
  list.innerHTML = '';
  const results = (C.lastRun && C.lastRun.results) || [];
  (C.steps || []).forEach((s, i) => {
    const res = results.find((x) => x.i === i);
    const btn = h('button', { class: 'cr-step' + (i === sel ? ' on' : ''), type: 'button', 'aria-current': i === sel ? 'true' : null, onclick: () => select(i) },
      h('span', { class: 'cr-n' }, String(i + 1)),
      s.shot ? h('img', { class: 'cr-thumb', src: s.shot, alt: '' }) : h('span', { class: 'cr-thumb empty', title: 'No screenshot' }, '—'),
      h('span', { class: 'cr-stxt' }, h('span', { class: 'cr-sdot' + (res ? (res.ok ? ' ok' : ' bad') : '') }), QA.actionText(s)));
    list.append(h('li', {}, btn));
  });
}

function select(i) {
  sel = Math.max(0, Math.min(i, (C.steps || []).length - 1));
  renderSteps();
  renderDetail();
  if (innerWidth <= 900) $('#detail').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function renderDetail() {
  const box = $('#detail');
  box.innerHTML = '';
  const steps = C.steps || [];
  if (!steps.length) {
    box.append(h('p', { class: 'cr-empty' }, 'This case has no steps. Record again and click through the flow once.'));
    return;
  }
  const s = steps[Math.min(sel, steps.length - 1)];
  const loc = s.locator || null;
  box.append(h('div', { class: 'cr-dhead' },
    h('span', { class: 'pill' }, 'Step ' + (sel + 1)),
    h('h2', {}, QA.actionText(s)),
    loc ? h('span', { class: 'cr-badge ' + (loc.confidence || 'low') }, (loc.confidence || 'low') + ' confidence') : null));

  if (s.shot) {
    const img = h('img', { class: 'cr-shot', src: s.shot, alt: 'Screenshot of step ' + (sel + 1) });
    img.addEventListener('click', () => { const lb = $('#lightbox'); lb.querySelector('img').src = s.shot; lb.hidden = false; });
    box.append(h('figure', { class: 'cr-shotwrap' }, img));
  } else {
    box.append(h('div', { class: 'cr-noshot' }, s.action === 'navigate'
      ? 'A page step has no screenshot. The page itself is the evidence for this one.'
      : 'No screenshot for this step. Chrome can miss one while a page is loading or the tab is in the background.'));
  }

  const exp = h('textarea', { id: 'exp', placeholder: 'What should happen here? The recorder fills this in from what the page actually did.' });
  exp.value = s.expected || '';
  exp.addEventListener('input', () => { s.expected = exp.value; queue({ steps: C.steps }); });
  exp.addEventListener('blur', flush);
  box.append(h('div', { class: 'cr-field' }, h('label', { for: 'exp' }, 'Expected result'), exp));

  if (s.value) {
    const v = C.dataset.vars.find((x) => x.name === s.value.var);
    const shown = v ? (v.sensitive && !reveal ? QA.mask(v.value) + ' (hidden)' : v.value) : s.value.raw;
    box.append(h('div', { class: 'cr-field' },
      h('label', {}, 'Test data used'),
      h('div', { class: 'row wrap' }, h('code', {}, s.value.var || 'value'), h('span', { class: 'small muted' }, '= ' + shown))));
  }

  if (loc && loc.candidates && loc.candidates.length) {
    box.append(h('div', { class: 'cr-sub-h' }, 'Locator ladder, most stable first'));
    const ul = h('ol', { class: 'cr-ladder' });
    loc.candidates.slice(0, 5).forEach((c) => {
      const isPrimary = loc.primary && c.strategy === loc.primary.strategy && c.selector === loc.primary.selector;
      ul.append(h('li', { class: isPrimary ? 'primary' : '' },
        h('span', { class: 'cr-tag' }, c.strategy + (c.unique ? '' : ' · not unique')),
        h('code', {}, 'page.' + c.playwright),
        h('button', { class: 'btn small ghost', type: 'button', onclick: () => UI.copy('page.' + c.playwright, 'Locator copied') }, 'Copy')));
    });
    box.append(ul);
    box.append(h('div', { class: 'row wrap', style: { marginTop: '8px' } },
      h('code', {}, loc.css || ''),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => UI.copy(loc.css || '', 'CSS copied') }, 'Copy CSS'),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => UI.copy(loc.xpath || '', 'XPath copied') }, 'Copy XPath')));
  }

  const warns = (s.warnings || []).slice();
  if (loc && loc.confidence === 'low') warns.push('This locator is a structural path. It breaks when the layout changes, so ask for a data-testid on this element before the case goes into automation.');
  if (warns.length) {
    box.append(h('div', { class: 'cr-sub-h' }, 'What to check'));
    box.append(h('ul', { class: 'cr-warn' }, ...Array.from(new Set(warns)).map((w) => h('li', {}, w))));
  }

  box.append(h('div', { class: 'cr-nav' },
    h('button', { class: 'btn small', type: 'button', disabled: sel === 0, onclick: () => select(sel - 1) }, '← Previous'),
    h('button', { class: 'btn small ghost danger', type: 'button', onclick: removeStep }, 'Remove step'),
    h('button', { class: 'btn small', type: 'button', disabled: sel >= steps.length - 1, onclick: () => select(sel + 1) }, 'Next →')));
}

function removeStep() {
  if (!confirm('Remove step ' + (sel + 1) + ' from this case?')) return;
  C.steps.splice(sel, 1);
  sel = Math.max(0, Math.min(sel, C.steps.length - 1));
  syncUsedIn();
  queue({ steps: C.steps });
  render();
  toast('Step removed');
}

function renderData() {
  const box = $('#dataCard');
  box.innerHTML = '';
  box.append(h('h2', {}, 'Test data'));
  box.append(h('p', { class: 'muted small' }, 'Replay fills these values. Change one, replay again, and the same steps run with the new data.'));
  const vars = C.dataset.vars || [];
  if (!vars.length) {
    box.append(h('p', { class: 'cr-empty' }, 'This flow typed no data. Steps that only click and navigate still replay.'));
    return;
  }
  const table = h('table', { class: 'cr-ds' });
  table.append(h('thead', {}, h('tr', {}, h('th', {}, 'Variable'), h('th', {}, 'Value'), h('th', {}, 'Hidden'), h('th', {}, 'Used in'))));
  const tbody = h('tbody');
  vars.forEach((v) => {
    const name = h('input', { type: 'text', class: 'cr-var', value: v.name, 'aria-label': 'Variable name for ' + v.name });
    name.addEventListener('change', () => {
      const old = v.name;
      const next = QA.slug(name.value) || old;
      v.name = next;
      name.value = next;
      (C.steps || []).forEach((s) => { if (s.value && s.value.var === old) s.value.var = next; });
      queue({ dataset: C.dataset, steps: C.steps });
      render();
    });
    const input = h('input', { type: v.sensitive ? 'password' : 'text', value: v.value, 'aria-label': 'Value for ' + v.name, autocomplete: 'off' });
    input.addEventListener('change', () => { v.value = input.value; queue({ dataset: C.dataset }); });
    const hide = h('input', { type: 'checkbox', 'aria-label': 'Hide ' + v.name + ' in exports' });
    hide.checked = !!v.sensitive;
    hide.addEventListener('change', () => { v.sensitive = hide.checked; queue({ dataset: C.dataset }); render(); });
    tbody.append(h('tr', {},
      h('td', {}, name),
      h('td', {}, input),
      h('td', {}, hide),
      h('td', { class: 'cr-used' }, v.usedIn.length ? v.usedIn.map((n) => 'step ' + n).join(', ') : '—')));
  });
  table.append(tbody);
  box.append(table);
  box.append(h('div', { class: 'row wrap', style: { marginTop: '12px' } },
    h('button', { class: 'btn small', type: 'button', onclick: newRow }, 'New data row'),
    h('button', { class: 'btn small ghost', type: 'button', onclick: resetRow }, 'Back to recorded values')));
}

function newRow() {
  const p = QA.fakeProfile();
  for (const v of C.dataset.vars) v.value = QA.profileValueFor(v.name, p);
  queue({ dataset: C.dataset });
  render();
  toast('Synthetic data filled in');
}

function resetRow() {
  try { C.dataset.vars = JSON.parse(baseline); } catch (e) { return toast('Could not restore the recorded values'); }
  syncUsedIn();
  queue({ dataset: C.dataset });
  render();
  toast('Recorded values restored');
}

function renderMeta() {
  const box = $('#metaCard');
  box.innerHTML = '';
  box.append(h('h2', {}, 'Case details'));
  const field = (label, node) => h('div', { class: 'cr-field' }, h('label', {}, label), node);
  const picker = (label, options, current, onPick) => {
    const s = h('select', { 'aria-label': label });
    options.forEach((o) => s.append(h('option', { value: o }, o)));
    s.value = options.includes(current) ? current : options[0];
    s.addEventListener('change', () => onPick(s.value));
    return field(label, s);
  };
  const author = h('input', { type: 'text', value: C.author || '', placeholder: 'Who signs this case off', 'aria-label': 'Author' });
  author.addEventListener('change', () => { C.author = author.value; queue({ author: C.author }); });
  const objective = h('textarea', { placeholder: 'One line on what this case proves', 'aria-label': 'Objective' });
  objective.value = C.objective || '';
  objective.addEventListener('change', () => { C.objective = objective.value; queue({ objective: C.objective }); });
  const pre = h('textarea', { placeholder: 'One precondition per line', 'aria-label': 'Preconditions' });
  pre.value = (C.preconditions || []).join('\n');
  pre.addEventListener('change', () => { C.preconditions = pre.value.split('\n').map((x) => x.trim()).filter(Boolean); queue({ preconditions: C.preconditions }); });
  box.append(h('div', { class: 'cr-grid2' },
    picker('Priority', ['High', 'Medium', 'Low'], C.priority, (v) => { C.priority = v; queue({ priority: v }); }),
    picker('Type', ['Functional', 'Negative', 'Edge case', 'Regression', 'Smoke', 'End to end'], C.type, (v) => { C.type = v; queue({ type: v }); })));
  box.append(field('Author', author), field('Objective', objective), field('Preconditions', pre));
  box.append(h('p', { class: 'faint small' }, 'Environment: ' + (C.url || '—') + ' · recorded ' + (QA.when(C.at, TZ) || '—')));
}

function renderExport() {
  const box = $('#exportCard');
  box.innerHTML = '';
  box.append(h('h2', {}, 'Export'));
  box.append(h('p', { class: 'muted small' }, 'The package holds testcase.md, testcase.csv, testdata.csv, steps.json and one screenshot per step. Markdown and CSV hide sensitive values unless you allow them below.'));
  const chk = h('input', { type: 'checkbox', id: 'reveal' });
  chk.checked = reveal;
  chk.addEventListener('change', () => { reveal = chk.checked; renderDetail(); renderExport(); });
  box.append(h('div', { class: 'row wrap', style: { margin: '10px 0' } },
    h('label', { class: 'row small', for: 'reveal' }, chk, h('span', {}, 'Include hidden values (passwords, codes)')),
    h('span', { class: 'faint small' }, reveal ? 'On. Only for a private copy.' : 'Off. Values stay masked.')));
  box.append(h('div', { class: 'row wrap' },
    h('button', { class: 'btn small', type: 'button', onclick: () => exportAs('md') }, 'Markdown'),
    h('button', { class: 'btn small', type: 'button', onclick: () => exportAs('csv') }, 'CSV'),
    h('button', { class: 'btn small', type: 'button', onclick: () => exportAs('data') }, 'Test data CSV'),
    h('button', { class: 'btn small', type: 'button', onclick: () => exportAs('json') }, 'JSON'),
    h('button', { class: 'btn small ghost', type: 'button', onclick: () => UI.copy(QA.markdown(C, { reveal, tz: TZ }), 'Markdown copied') }, 'Copy Markdown')));
}

function exportAs(kind) {
  const base = QA.fileSafe((C.code || 'TC') + ' ' + (C.title || 'test case'));
  try {
    if (kind === 'package') {
      const pkg = QA.package(C, { reveal, tz: TZ });
      UI.download(new Blob([pkg.bytes], { type: 'application/zip' }), pkg.name);
      toast('Package downloaded');
      return;
    }
    if (kind === 'md') { UI.download(new Blob([QA.markdown(C, { reveal, tz: TZ })], { type: 'text/markdown' }), base + '.md'); return toast('Markdown downloaded'); }
    if (kind === 'csv') { UI.download(new Blob([QA.csv(C, { reveal })], { type: 'text/csv' }), base + '.csv'); return toast('CSV downloaded'); }
    if (kind === 'data') { UI.download(new Blob([QA.testdataCsv(C, { reveal })], { type: 'text/csv' }), base + '-testdata.csv'); return toast('Test data downloaded'); }
    if (kind === 'json') { UI.download(new Blob([QA.stepsJson(C, { reveal })], { type: 'application/json' }), base + '.json'); return toast('JSON downloaded'); }
  } catch (e) {
    toast('Export failed: ' + ((e && e.message) || e));
  }
}

async function replay() {
  if (replaying) return;
  replaying = true;
  const btn = $('#replay');
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Replaying…';
  try {
    const run = await UI.send({ type: 'caserec:replay', id: C.id });
    if (!run || run.error) toast((run && run.error) || 'Replay could not start');
    else {
      C.lastRun = run;
      render();
      toast(run.passed + ' of ' + run.total + ' steps passed');
    }
  } catch (e) {
    toast('Replay failed: ' + ((e && e.message) || e));
  } finally {
    replaying = false;
    btn.disabled = false;
    btn.innerHTML = label;
    UI.icons();
  }
}
