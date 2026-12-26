/* Real browser check for the test case recorder (161) and the rest of PRISM.
   Loads a copy of the extension with site access for the local demo app, records a flow,
   exports the package, replays it, then opens every extension page and runs a few other
   features. Screenshots go to docs/screenshots/, the example output to examples/.

   Run it with a display:
     xvfb-run -a node tests/e2e/run.mjs          (Linux without a desktop)
     node tests/e2e/run.mjs                      (with a desktop)
   Chrome path: set CHROME_PATH. Chrome for Testing or Chromium is required: branded Chrome
   no longer accepts --load-extension. The harness looks in a few usual places.
*/
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CHROME = [
  process.env.CHROME_PATH,
  '/workspace/browsers/chrome-linux64/chrome',
  path.join(os.homedir(), '.cache/chrome-for-testing/chrome-linux64/chrome'),
  '/usr/bin/chromium',
  '/usr/bin/google-chrome'
].filter(Boolean).find((p) => fs.existsSync(p)) || '/usr/bin/google-chrome';
const PORT = Number(process.env.PORT || 8123);
const BASE = 'http://127.0.0.1:' + PORT;
const APP = BASE + '/tests/fixtures/app.html';
const SHOTS = path.join(ROOT, 'docs/screenshots');
const EXAMPLE = path.join(ROOT, 'examples/sign-in-flow');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, extra) => { results.push({ name, pass: true, extra }); console.log('  ok   ' + name + (extra ? ' — ' + extra : '')); };
const bad = (name, why) => { results.push({ name, pass: false, why }); console.log('  FAIL ' + name + ' — ' + why); };
const check = (name, cond, extra) => (cond ? ok(name, extra) : bad(name, extra || 'assertion failed'));

/* ------------------------------------------------------------------ server */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.md': 'text/markdown' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/favicon.ico') { res.writeHead(204); return res.end(); }
  const file = path.join(ROOT, url === '/' ? '/tests/fixtures/app.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

/* Stage a copy of the extension with site access for the demo app. The repo's own manifest
   keeps optional host permissions; this copy only changes that one field. */
function stage() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-e2e-'));
  const skip = new Set(['node_modules', '.git', 'examples']);
  fs.cpSync(ROOT, dir, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(ROOT, src);
      return !rel || !skip.has(rel.split(path.sep)[0]);
    }
  });
  const mf = path.join(dir, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
  m.host_permissions = ['<all_urls>'];   // captureVisibleTab needs <all_urls> or activeTab
  fs.writeFileSync(mf, JSON.stringify(m, null, 2));
  return dir;
}

const errors = [];
const watch = (page, label) => {
  page.on('pageerror', (e) => errors.push(label + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(label + ' console: ' + m.text()); });
};

let ctx;
try {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const extDir = stage();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-profile-'));
  console.log('Chrome: ' + CHROME);
  ctx = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME,
    headless: false,
    viewport: { width: 1440, height: 900 },
    args: [
      '--disable-extensions-except=' + extDir,
      '--load-extension=' + extDir,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-features=DialMediaRouteProvider,OptimizationHints',
      '--window-size=1440,940'
    ]
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const extId = new URL(sw.url()).host;
  ok('extension loads', 'id ' + extId);
  sw.on('console', (m) => { if (m.type() === 'error') errors.push('service worker: ' + m.text()); });

  const perms = await sw.evaluate(async () => (await chrome.permissions.getAll()).origins);
  check('site access is registered for the demo app', perms.some((o) => /127\.0\.0\.1|<all_urls>/.test(o)), perms.join(', '));

  /* ------------------------------------------------------- record a flow */
  const app = await ctx.newPage();
  watch(app, 'demo app');
  await app.goto(APP);
  await app.waitForTimeout(400);
  await app.reload();                       // content scripts register right after install
  await app.waitForTimeout(500);

  const ext = await ctx.newPage();
  watch(ext, 'tools page');
  await ext.goto('chrome-extension://' + extId + '/pages/tools/tools.html#cases');
  await ext.waitForTimeout(600);

  const tabId = await ext.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({});
    const t = tabs.find((x) => x.url === url) || tabs.find((x) => (x.url || '').startsWith(url));
    return t ? t.id : null;
  }, APP);
  check('demo tab found for recording', !!tabId, 'tab ' + tabId);

  const start = await ext.evaluate((id) => chrome.runtime.sendMessage({ type: 'caserec:start', tabId: id }), tabId);
  check('recording starts on the demo app', start && start.ok, JSON.stringify(start));

  await app.bringToFront();
  await app.waitForTimeout(400);
  const bar = await app.evaluate(() => { const h = document.querySelector('prism-ui'); return !!(h && h.shadowRoot && h.shadowRoot.querySelector('.cr-bar')); });
  check('recorder bar is on the page', bar);

  await app.fill('#email', 'qa.tester@example.com');
  await sleep(900);
  await app.fill('#password', 'Test@1234x');
  await sleep(900);
  await app.click('[data-testid=signin-submit]');
  await sleep(900);
  await app.click('#new-ticket');
  await sleep(900);
  await app.fill('#react-1x9f2k', 'Printer jams on the third page');
  await sleep(900);
  await app.selectOption('#priority', 'high');
  await sleep(900);
  await app.fill('#details', 'Reproduced twice on the office printer, paper tray two.');
  await sleep(900);
  await app.click('#create-ticket');
  await sleep(1300);

  // a shot of the recorder running, with the locator preview under the cursor
  await app.click('h1').catch(() => {});        // drop the selection so no other overlay sits in the shot
  await sleep(600);
  await app.hover('[data-testid=new-ticket]').catch(() => {});
  await sleep(300);
  fs.mkdirSync(SHOTS, { recursive: true });
  await app.screenshot({ path: path.join(SHOTS, 'caserec-recording.png') });
  ok('screenshot: recorder bar and locator preview');

  const studioPromise = ctx.waitForEvent('page');
  const stop = await ext.evaluate(() => chrome.runtime.sendMessage({ type: 'caserec:stop' }));
  check('recording stops and the case is saved', !!(stop && stop.id), stop && stop.code);
  const studio = await studioPromise;
  watch(studio, 'studio');
  await studio.waitForLoadState('domcontentloaded');
  await studio.waitForTimeout(900);
  const caseId = stop.id;

  const summary = await studio.evaluate(async (id) => {
    const c = await PrismStore.get('case:' + id, null);
    return {
      steps: c.steps.length,
      actions: c.steps.map((s) => s.action),
      conf: c.steps.map((s) => (s.locator && s.locator.confidence) || 'none'),
      strategies: c.steps.map((s) => (s.locator && s.locator.primary && s.locator.primary.strategy) || 'none'),
      shots: c.steps.filter((s) => s.shot).length,
      vars: c.dataset.vars.map((v) => v.name),
      expected: c.steps.map((s) => s.expected),
      title: c.title,
      code: c.code,
      size: JSON.stringify(c).length
    };
  }, caseId);
  check('case has the recorded steps', summary.steps >= 8, summary.steps + ' steps: ' + summary.actions.join(', '));
  const navSteps = summary.actions.filter((a) => a === 'navigate').length;
  check('every action step has a screenshot', summary.shots >= summary.steps - navSteps - 1, summary.shots + ' of ' + summary.steps + ' (' + navSteps + ' page steps need none)');
  check('locators use stable strategies', summary.strategies.filter((s) => ['test id', 'id', 'label', 'name attribute', 'role + name'].includes(s)).length >= summary.steps - 2, summary.strategies.join(', '));
  check('the data used is captured as variables', summary.vars.length >= 4, summary.vars.join(', '));
  check('expected results were filled in from the page', summary.expected.filter(Boolean).length >= summary.steps - 1, summary.expected.filter(Boolean).length + ' of ' + summary.steps);
  console.log('  case size: ' + Math.round(summary.size / 1024) + ' KB');

  /* ------------------------------------------------------------- exports */
  const ex = await studio.evaluate(async (id) => {
    const c = await PrismStore.get('case:' + id, null);
    const pkg = PrismQA.package(c, { reveal: false, tz: 'Asia/Calcutta' });
    return {
      md: PrismQA.markdown(c, { reveal: false, tz: 'Asia/Calcutta' }),
      csv: PrismQA.csv(c, {}),
      tdc: PrismQA.testdataCsv(c, {}),
      json: PrismQA.stepsJson(c, {}),
      zipBytes: pkg.bytes.length,
      zipName: pkg.name,
      shots: c.steps.map((s) => s.shot)
    };
  }, caseId);
  check('markdown export has a header, steps and locators', /# TC-\d+/.test(ex.md) && /## Steps/.test(ex.md) && /getByTestId|getByRole|getByLabel/.test(ex.md));
  check('markdown hides the password', !ex.md.includes('Test@1234x') && /•+/.test(ex.md));
  check('csv export has one row per step', ex.csv.trim().split('\n').length === summary.steps + 1, ex.csv.trim().split('\n').length - 1 + ' rows');
  check('test data csv lists the variables', /variable,value,sensitive,used_in_steps/.test(ex.tdc));
  check('steps json parses', (() => { try { return JSON.parse(ex.json).steps.length === summary.steps; } catch (e) { return false; } })());
  check('package zip builds', ex.zipBytes > 10000, ex.zipName + ' ' + Math.round(ex.zipBytes / 1024) + ' KB');

  fs.rmSync(path.join(EXAMPLE, 'screenshots'), { recursive: true, force: true });
  fs.mkdirSync(path.join(EXAMPLE, 'screenshots'), { recursive: true });
  fs.writeFileSync(path.join(EXAMPLE, 'testcase.md'), ex.md);
  fs.writeFileSync(path.join(EXAMPLE, 'testcase.csv'), ex.csv);
  fs.writeFileSync(path.join(EXAMPLE, 'testdata.csv'), ex.tdc);
  fs.writeFileSync(path.join(EXAMPLE, 'steps.json'), ex.json);
  ex.shots.forEach((s, i) => {
    if (!s) return;
    fs.writeFileSync(path.join(EXAMPLE, 'screenshots', 'step-' + String(i + 1).padStart(2, '0') + '.jpg'), Buffer.from(String(s).split(',')[1], 'base64'));
  });
  ok('example output written', 'examples/sign-in-flow (' + ex.shots.filter(Boolean).length + ' screenshots)');

  /* ------------------------------------------------------- studio screens */
  await studio.bringToFront();
  await studio.setViewportSize({ width: 1440, height: 900 });
  await studio.waitForTimeout(500);
  await studio.screenshot({ path: path.join(SHOTS, 'caserec-studio.png') });
  ok('screenshot: studio on desktop');
  await studio.setViewportSize({ width: 390, height: 844 });
  await studio.waitForTimeout(500);
  const fit = await studio.evaluate(() => {
    const vw = window.innerWidth;
    const wide = [...document.querySelectorAll('body *')].map((el) => {
      const r = el.getBoundingClientRect();
      return { sel: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''), w: Math.round(r.width), right: Math.round(r.right) };
    }).filter((x) => x.right > vw + 1).sort((a, b) => b.right - a.right).slice(0, 6);
    return { vw, docW: document.documentElement.scrollWidth, wide };
  });
  check('studio fits a 390px phone screen', fit.docW - fit.vw <= 1, 'viewport ' + fit.vw + ', page ' + fit.docW + ' — ' + JSON.stringify(fit.wide));
  await studio.screenshot({ path: path.join(SHOTS, 'caserec-studio-mobile.png') });
  ok('screenshot: studio at 390px');
  await studio.setViewportSize({ width: 1440, height: 900 });

  await ext.bringToFront();
  await ext.goto('chrome-extension://' + extId + '/pages/tools/tools.html#cases');
  await ext.reload();                       // a hash-only goto does not re-render the page
  await ext.waitForTimeout(1000);
  const toolsText = await ext.evaluate(() => document.querySelector('#body').innerText);
  check('Tools page lists the saved case', /TC-001/.test(toolsText) && /saved case/.test(toolsText), toolsText.replace(/\n+/g, ' / ').slice(0, 160));
  await ext.screenshot({ path: path.join(SHOTS, 'caserec-tools.png') });
  ok('screenshot: Tools > Test cases');

  /* -------------------------------------------------------------- replay */
  await ext.evaluate(() => chrome.tabs.query({}).then((t) => t.filter((x) => /app\.html/.test(x.url || '')).length));
  const run = await ext.evaluate((id) => chrome.runtime.sendMessage({ type: 'caserec:replay', id }), caseId);
  check('replay passes every step', run && run.passed === run.total && run.total === summary.steps, run ? run.passed + ' of ' + run.total + (run.results.find((r) => !r.ok) ? ' — ' + run.results.find((r) => !r.ok).reason : '') : 'no result');

  await studio.bringToFront();
  await studio.reload();
  await studio.waitForTimeout(900);
  const runbar = await studio.evaluate(() => { const b = document.querySelector('#runbar'); return b && !b.hidden ? b.innerText : ''; });
  check('studio shows the replay result', /passed/.test(runbar), runbar.split('\n')[0]);
  await studio.screenshot({ path: path.join(SHOTS, 'caserec-replay.png') });
  ok('screenshot: replay result in the studio');

  /* -------------------------------------- the rest of PRISM still works */
  await app.bringToFront();
  await app.goto(APP);
  await app.waitForTimeout(600);

  const pick = ext.evaluate((id) => chrome.runtime.sendMessage({ type: 'tab:run', tabId: id, id: 'locator', act: 'pick' }), tabId);
  await app.waitForTimeout(700);
  await app.click('h1');
  await pick.catch(() => null);
  await app.waitForTimeout(300);
  const locatorPanel = await app.evaluate(() => {
    const host = document.querySelector('prism-ui');
    const root = host && host.shadowRoot;
    const p = root && root.querySelector('.p');
    return p ? p.innerText : '';
  });
  check('locator picker still works and shows the ladder', /getByTestId|getByRole|getByLabel/.test(locatorPanel) && /confidence|stable/.test(locatorPanel), locatorPanel.split('\n').slice(0, 8).join(' / '));

  const filled = await ext.evaluate((id) => chrome.runtime.sendMessage({ type: 'tab:run', tabId: id, id: 'formfill', act: 'fill' }), tabId);
  check('form filler still works after sharing the field typing', typeof filled === 'string' && /fields filled/.test(filled), String(filled));

  const a11y = await ext.evaluate((id) => chrome.runtime.sendMessage({ type: 'tab:run', tabId: id, id: 'a11y', act: 'check' }).then(() => 'ran', (e) => 'error: ' + e.message), tabId);
  check('accessibility check still runs', a11y === 'ran', String(a11y));

  const bug = await ext.evaluate((id) => chrome.runtime.sendMessage({ type: 'tab:run', tabId: id, id: 'bugreport', act: 'copy' }), tabId);
  check('bug-report grabber still runs', bug !== undefined && bug !== null, typeof bug);

  /* every extension page loads without an error */
  for (const p of ['pages/newtab/newtab.html', 'pages/popup/popup.html', 'pages/options/options.html', 'pages/tools/tools.html', 'pages/caserec/caserec.html', 'pages/pdf-studio/index.html']) {
    const page = await ctx.newPage();
    watch(page, p);
    const resp = await page.goto('chrome-extension://' + extId + '/' + p).catch(() => null);
    await page.waitForTimeout(500);
    const text = await page.evaluate(() => (document.body && document.body.innerText || '').trim().length);
    check('page loads: ' + p, !!resp && resp.status() < 400 && text > 20, text + ' chars');
    await page.close();
  }

  check('no console or page errors anywhere', errors.length === 0, errors.slice(0, 4).join(' | '));
} catch (e) {
  bad('harness', (e && e.stack) || String(e));
} finally {
  if (ctx) await ctx.close().catch(() => {});
  server.close();
}

const failed = results.filter((r) => !r.pass);
console.log('\n' + (results.length - failed.length) + ' of ' + results.length + ' checks passed');
if (failed.length) { console.log('failed: ' + failed.map((f) => f.name).join('; ')); process.exit(1); }
