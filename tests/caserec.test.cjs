/* Checks for shared/qa.js: element identity, the locator ladder, the dataset, and the exports
   (markdown, CSV, JSON and the zip package) that the test case recorder produces. */
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const QA = require('../shared/qa.js');

const page = (body) => new JSDOM('<!doctype html><html><head><title>Demo app</title></head><body>' + body + '</body></html>', { url: 'https://app.example.com/signin' }).window.document;

const step = (over) => Object.assign({
  id: 's1', action: 'click', at: Date.parse('2026-12-26T11:24:00+05:30'),
  url: 'https://app.example.com/signin', expected: 'The form is shown',
  locator: { tag: 'button', role: 'button', name: 'Sign in', candidates: [{ strategy: 'role + name', label: 'button "Sign in"', selector: 'button:Sign in', playwright: "getByRole('button', { name: 'Sign in' })", confidence: 'high', unique: true }], primary: { strategy: 'role + name', playwright: "getByRole('button', { name: 'Sign in' })", confidence: 'high', unique: true }, css: 'form > button', xpath: '/html/body/form/button', confidence: 'high', warnings: [] },
  value: null, shot: null, warnings: []
}, over || {});

const testCase = (over) => Object.assign({
  id: 'c1', code: 'TC-001', title: 'Sign in and create a ticket',
  url: 'https://app.example.com/signin', browser: 'Chrome 159 · 1440x900',
  at: Date.parse('2026-12-26T11:24:00+05:30'), author: 'QA Tester', priority: 'High', type: 'Functional',
  host: 'app.example.com',
  steps: [step({}), step({ id: 's2', action: 'fill', expected: 'The email appears in the field', value: { raw: 'qa.tester@example.com', var: 'email', sensitive: false, label: '' } })],
  dataset: { vars: [{ name: 'email', value: 'qa.tester@example.com', sensitive: false, usedIn: [2] }] }
}, over || {});

test('role: native elements and explicit roles', () => {
  const d = page('<button id="b">Go</button><a id="a" href="/x">Link</a><a id="a2">No href</a><input id="t" type="email"><input id="c" type="checkbox"><select id="s"></select><h2 id="h">Title</h2><div id="r" role="tab">Tab</div>');
  assert.equal(QA.role(d.getElementById('b')), 'button');
  assert.equal(QA.role(d.getElementById('a')), 'link');
  assert.equal(QA.role(d.getElementById('a2')), '');
  assert.equal(QA.role(d.getElementById('t')), 'textbox');
  assert.equal(QA.role(d.getElementById('c')), 'checkbox');
  assert.equal(QA.role(d.getElementById('s')), 'combobox');
  assert.equal(QA.role(d.getElementById('h')), 'heading');
  assert.equal(QA.role(d.getElementById('r')), 'tab');
});

test('accessible name: label, aria, text, alt, placeholder', () => {
  const d = page('<label for="e">Email address</label><input id="e" type="email">'
    + '<label>Password <input id="p" type="password"></label>'
    + '<button id="b" aria-label="Close dialog">x</button>'
    + '<a id="l" href="/help">Need help?</a>'
    + '<img id="i" alt="Company logo" src="x.png">'
    + '<input id="ph" placeholder="Search tickets">'
    + '<span id="ref">Account name</span><input id="lb" aria-labelledby="ref">');
  assert.deepEqual(QA.accName(d.getElementById('e')), { name: 'Email address', source: 'label' });
  assert.equal(QA.accName(d.getElementById('p')).name, 'Password');
  assert.equal(QA.accName(d.getElementById('b')).name, 'Close dialog');
  assert.equal(QA.accName(d.getElementById('l')).name, 'Need help?');
  assert.equal(QA.accName(d.getElementById('i')).name, 'Company logo');
  assert.equal(QA.accName(d.getElementById('ph')).name, 'Search tickets');
  assert.equal(QA.accName(d.getElementById('lb')).name, 'Account name');
});

test('locator: data-testid is chosen over everything else', () => {
  const d = page('<div><label for="e">Email</label><input id="email" name="email" data-testid="signup-email" type="email"></div>');
  const loc = QA.locator(d.querySelector('input'), d);
  assert.equal(loc.primary.strategy, 'test id');
  assert.equal(loc.primary.playwright, "getByTestId('signup-email')");
  assert.equal(loc.confidence, 'high');
  assert.ok(loc.candidates.length >= 3);
});

test('locator: a generated id is skipped and the label is used', () => {
  const d = page('<label for="react-1x9f2k">Work email</label><input id="react-1x9f2k" type="email">');
  const loc = QA.locator(d.querySelector('input'), d);
  assert.equal(loc.primary.strategy, 'label');
  assert.match(loc.primary.playwright, /getByLabel\('Work email'\)/);
  assert.ok(loc.warnings.some((w) => /generated/.test(w)));
});

test('locator: buttons get role + name, and duplicates are downgraded', () => {
  const d = page('<button>Save</button><button>Save</button>');
  const loc = QA.locator(d.querySelectorAll('button')[0], d);
  const role = loc.candidates.find((c) => c.strategy === 'role + name');
  assert.equal(role.unique, false);
  assert.equal(role.confidence, 'medium');
  assert.equal(loc.primary.strategy, 'css path');
  assert.equal(loc.confidence, 'low');
});

test('locator: structural path climbs only as far as it must and stays unique', () => {
  const d = page('<section><div class="row"><span>a</span><span id="target">b</span></div></section>');
  const loc = QA.locator(d.getElementById('target'), d);
  assert.equal(d.querySelectorAll(loc.css).length, 1);
  assert.match(loc.css, /span/);
  assert.ok(loc.xpath.startsWith('/html/body'));
});

test('locator: a leaf with only text falls back to getByText, a bare container to a path with a warning', () => {
  const d = page('<div class="css-1a2b3c"><div><div><p>Hello</p></div></div></div>');
  const leaf = QA.locator(d.querySelector('p'), d);
  assert.equal(leaf.primary.strategy, 'text');
  assert.equal(leaf.confidence, 'medium');
  const box = page('<div class="css-1a2b3c"><div><div class="wrap"><span>a</span><b>b</b></div></div></div>');
  const loc = QA.locator(box.querySelector('.wrap'), box);
  assert.equal(loc.confidence, 'low');
  assert.ok(loc.warnings.some((w) => /structural path|data-testid/.test(w)));
});

test('find: resolves by test id, role + name, label and css', () => {
  const d = page('<label for="e">Email</label><input id="e" data-testid="email" type="email"><button>Send</button>');
  const byId = QA.locator(d.querySelector('input'), d);
  assert.equal(QA.find(d, byId), d.querySelector('input'));
  const byRole = QA.locator(d.querySelector('button'), d);
  assert.equal(QA.find(d, byRole), d.querySelector('button'));
  const broken = { primary: { strategy: 'css path', selector: '#nope', confidence: 'low' }, candidates: [{ strategy: 'css path', selector: '#nope' }] };
  assert.equal(QA.find(d, broken), null);
  const fallback = { primary: { strategy: 'css path', selector: '#nope', confidence: 'low' }, candidates: [{ strategy: 'css path', selector: '#nope' }, { strategy: 'test id', selector: '[data-testid="email"]' }] };
  assert.equal(QA.find(d, fallback), d.querySelector('input'));
});

test('values: read and write inputs, checkboxes and selects', () => {
  const d = page('<input id="t" type="text"><input id="c" type="checkbox"><select id="s"><option value="a">Alpha</option><option value="b">Beta</option></select><input id="p" type="password">');
  const t = d.getElementById('t');
  QA.applyValue(t, 'hello');
  assert.equal(t.value, 'hello');
  assert.deepEqual(QA.valueOf(t).raw, 'hello');
  const c = d.getElementById('c');
  QA.applyValue(c, 'true');
  assert.equal(c.checked, true);
  assert.equal(QA.valueOf(c).raw, 'true');
  const s = d.getElementById('s');
  QA.applyValue(s, 'b');
  assert.equal(s.value, 'b');
  assert.equal(QA.valueOf(s).label, 'Beta');
  assert.equal(QA.isSensitive(d.getElementById('p')), true);
  assert.equal(QA.isSensitive(t), false);
});

test('field typing and variable names', () => {
  const d = page('<label for="e">Email address</label><input id="e" type="email"><label for="pw">Password</label><input id="pw" type="password"><input id="ph" placeholder="Company name">');
  assert.equal(QA.guessField(d.getElementById('e')), 'email');
  assert.equal(QA.guessField(d.getElementById('pw')), 'password');
  assert.equal(QA.slug('Email address'), 'emailAddress');
  assert.equal(QA.varBase(d.getElementById('e'), QA.locator(d.getElementById('e'), d)), 'emailAddress');
  assert.equal(QA.varBase(d.getElementById('ph'), QA.locator(d.getElementById('ph'), d)), 'companyName');
});

test('dataset: one variable per field, reused across steps, secrets flagged', () => {
  const steps = [
    step({ action: 'fill', value: { raw: 'qa.tester@example.com', var: 'email' } }),
    step({ action: 'fill', value: { raw: 'Test@1234x', var: 'password', sensitive: true } }),
    step({ action: 'fill', value: { raw: 'qa.tester@example.com', var: 'email' } }),
    step({ action: 'fill', value: { raw: 'Other@example.com', var: 'email' } })
  ];
  const ds = QA.buildDataset(steps);
  assert.deepEqual(ds.vars.map((v) => v.name), ['email', 'password', 'email2']);
  assert.deepEqual(ds.vars[0].usedIn, [1, 3]);
  assert.equal(ds.vars[1].sensitive, true);
  assert.equal(steps[3].value.var, 'email2');
});

test('markdown: real test case shape, hidden secrets, escaped pipes', () => {
  const c = testCase({ steps: [step({}), step({ action: 'fill', expected: 'Accepted', value: { raw: 'a|b', var: 'note' } }), step({ action: 'fill', value: { raw: 'Test@1234x', var: 'password', sensitive: true } })] });
  QA.buildDataset(c.steps);
  const md = QA.markdown(c, { tz: 'Asia/Calcutta' });
  assert.match(md, /^# TC-001 — Sign in and create a ticket/);
  assert.match(md, /\| Case ID \| TC-001 \|/);
  assert.match(md, /## Steps/);
  assert.match(md, /\| 1 \| Click button "Sign in" \|/);
  assert.match(md, /a\\\|b/);
  assert.match(md, /•+ \(hidden\)/);
  assert.doesNotMatch(md, /Test@1234x/);
  assert.match(md, /## Locator detail/);
  assert.match(md, /## Replay/);
  assert.match(md, /26 Dec 2026/);
});

test('markdown: reveal shows the value, missing expected result is called out', () => {
  const c = testCase({ steps: [step({ expected: '', value: { raw: 'Test@1234x', var: 'password', sensitive: true } })] });
  const md = QA.markdown(c, { reveal: true });
  assert.match(md, /Test@1234x/);
  assert.match(md, /expected result was not filled in/);
});

test('csv: header, one row per step, quoting', () => {
  const c = testCase({ title: 'Sign in, then create a "ticket"' });
  const csv = QA.csv(c);
  const rows = csv.trim().split('\n');
  assert.equal(rows.length, 3);
  assert.match(rows[0], /^Case ID,Case Title,Priority,Type,Step #,Action,Test Data,Expected Result,Locator,Locator Strategy,Confidence,Screenshot$/);
  assert.match(rows[1], /"Sign in, then create a ""ticket"""/);
  assert.match(rows[2], /,2,"Enter the test data in/);
  assert.match(rows[2], /email = ""qa\.tester@example\.com""/);
});

test('test data csv and steps json', () => {
  const c = testCase();
  const tdc = QA.testdataCsv(c);
  assert.equal(tdc.trim().split('\n')[0], 'variable,value,sensitive,used_in_steps');
  assert.match(tdc, /email,qa\.tester@example\.com,no,2/);
  const json = JSON.parse(QA.stepsJson(c));
  assert.equal(json.code, 'TC-001');
  assert.equal(json.steps.length, 2);
  assert.equal(json.steps[1].test_data.variable, 'email');
  assert.equal(json.steps[1].locator.confidence, 'high');
});

test('steps json hides sensitive values unless asked', () => {
  const c = testCase({ steps: [step({ action: 'fill', value: { raw: 'Test@1234x', var: 'password', sensitive: true } })] });
  assert.equal(JSON.parse(QA.stepsJson(c)).steps[0].test_data.value, null);
  assert.equal(JSON.parse(QA.stepsJson(c, { reveal: true })).steps[0].test_data.value, 'Test@1234x');
});

test('outcome: url change, alert, dialog, heading', () => {
  const base = { url: 'https://a/x', title: 'A', alerts: [], headings: ['Sign in'], dialogs: [] };
  assert.equal(QA.outcome(base, Object.assign({}, base, { url: 'https://a/welcome' })), 'The page moves to /welcome');
  assert.match(QA.outcome(base, Object.assign({}, base, { alerts: ['Saved'] })), /Message shown: "Saved"/);
  assert.match(QA.outcome(base, Object.assign({}, base, { dialogs: ['New ticket'] })), /dialog opens: "New ticket"/i);
  assert.match(QA.outcome(base, Object.assign({}, base, { headings: ['Sign in', 'Dashboard'] })), /Heading "Dashboard"/);
  assert.equal(QA.outcome(base, base), '');
});

test('zip: valid archive with the names and bytes that went in', () => {
  const files = [{ name: 'testcase.md', data: '# hi' }, { name: 'screenshots/step-01.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) }];
  const bytes = QA.zip(files, new Date('2026-12-26T11:24:00+05:30'));
  const buf = Buffer.from(bytes);
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  const eocd = buf.length - 22;
  assert.equal(buf.readUInt32LE(eocd), 0x06054b50);
  assert.equal(buf.readUInt16LE(eocd + 10), 2);
  const names = [];
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < 2; i++) {
    assert.equal(buf.readUInt32LE(p), 0x02014b50);
    const nameLen = buf.readUInt16LE(p + 28);
    names.push(buf.slice(p + 46, p + 46 + nameLen).toString('utf8'));
    p += 46 + nameLen;
  }
  assert.deepEqual(names, ['testcase.md', 'screenshots/step-01.jpg']);
  const nameLen = buf.readUInt16LE(26);
  const local = buf.slice(30 + nameLen, 30 + nameLen + buf.readUInt32LE(18));
  assert.equal(local.toString('utf8'), '# hi');
  const tmp = path.join(os.tmpdir(), 'prism-caserec-' + process.pid + '.zip');
  fs.writeFileSync(tmp, buf);
  try {
    const out = execFileSync('unzip', ['-t', tmp], { encoding: 'utf8' });
    assert.match(out, /No errors detected/);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e; // unzip not installed: the header checks above still ran
  } finally { fs.rmSync(tmp, { force: true }); }
});

test('crc32 matches the known value for "123456789"', () => {
  assert.equal(QA.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});

test('package: one zip with the document, both CSVs, the JSON and each screenshot', () => {
  const c = testCase({ steps: [step({ shot: 'data:image/jpeg;base64,/9j/4AAQ' }), step({ id: 's2' })] });
  const pkg = QA.package(c);
  assert.match(pkg.name, /^TC-001-Sign-in-and-create-a-ticket\.zip$/);
  const text = Buffer.from(pkg.bytes).toString('latin1');
  assert.match(text, /testcase\.md/);
  assert.match(text, /testcase\.csv/);
  assert.match(text, /testdata\.csv/);
  assert.match(text, /steps\.json/);
  assert.match(text, /screenshots\/step-01\.jpg/);
  assert.doesNotMatch(text, /screenshots\/step-02\.jpg/);
});

test('mask never shows a short secret as-is', () => {
  assert.equal(QA.mask('abc'), '••••••');
  assert.equal(QA.mask(''), '');
  assert.match(QA.mask('a'.repeat(40)), /^•{12}$/);
});

test('describe and action text read like a test case', () => {
  const d = page('<label for="e">Email</label><input id="e" type="email"><button>Create ticket</button>');
  const fill = { action: 'fill', locator: QA.locator(d.getElementById('e'), d) };
  const click = { action: 'click', locator: QA.locator(d.querySelector('button'), d) };
  assert.equal(QA.actionText(fill), 'Enter the test data in textbox "Email"');
  assert.equal(QA.actionText(click), 'Click button "Create ticket"');
  assert.equal(QA.actionText({ action: 'navigate', url: 'https://a.example.com/x?y=1' }), 'Open /x?y=1');
});

test('new data row keeps the variable names and changes the values', () => {
  const p = { email: 'a@example.com', password: 'Test@1x', name: 'Aarav Sharma', phone: '9000000000', city: 'Pune', text: 't' };
  assert.equal(QA.profileValueFor('emailAddress', p), 'a@example.com');
  assert.equal(QA.profileValueFor('password', p), 'Test@1x');
  assert.equal(QA.profileValueFor('fullName', p), 'Aarav Sharma');
  assert.equal(QA.profileValueFor('mobileNumber', p), '9000000000');
  assert.equal(QA.profileValueFor('notes', p), 't');
});
