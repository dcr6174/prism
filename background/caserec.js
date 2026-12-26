/* Background half of 161 test case recorder.
   Keeps the live recording, takes one screenshot per step (highlighted, compressed), turns the
   recording into a saved case, and drives replay in a tab. */
const CR = { maxSteps: 80, maxShotWidth: 1200 };
const crPath = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch (e) { return String(u || ''); } };
const crSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function crLive() { return PrismStore.get('caserec:live', null); }

/* Steps arrive faster than a screenshot takes, so every write to the live recording goes through
   one queue. Without it a quick step (password, then the submit click) can overwrite the step
   that was still being saved. */
let crChain = Promise.resolve();
const crSerial = (fn) => {
  const next = crChain.then(() => fn());
  crChain = next.catch(() => {});
  return next;
};

async function crCode() {
  const n = (await PrismStore.get('caserec:count', 0)) + 1;
  await PrismStore.set('caserec:count', n);
  return 'TC-' + String(n).padStart(3, '0');
}

function crBrowser(ua, viewport) {
  const s = String(ua || '');
  const name = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Chrome\/(\d+)/.test(s) ? 'Chrome' : /Firefox\/(\d+)/.test(s) ? 'Firefox' : 'Browser';
  const ver = (s.match(/(?:Edg|OPR|Chrome|Firefox)\/(\d+)/) || [])[1] || '';
  const os = /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iOS' : /Mac OS X/.test(s) ? 'macOS' : /Windows/.test(s) ? 'Windows' : /Linux/.test(s) ? 'Linux' : '';
  const size = viewport && viewport[0] ? ' · ' + viewport[0] + '×' + viewport[1] : '';
  return [name, ver].filter(Boolean).join(' ') + (os ? ' on ' + os : '') + size;
}

/* One screenshot, with the step's element boxed, scaled down and compressed for storage. */
async function crShot(tabId, step) {
  const cfg = BG.cfg('caserec');
  if (cfg.shot === false) return { data: null, error: 'off' };
  const quality = Math.min(0.9, Math.max(0.3, Number(cfg.quality) || 0.62));
  let data = null;
  let error = '';
  for (let attempt = 0; attempt < 2 && !data; attempt++) {
    try {
      const tab = await chrome.tabs.get(tabId);
      data = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: Math.round(quality * 100) });
    } catch (e) {
      error = String((e && e.message) || e);
      if (attempt === 0) await crSleep(360); // captureVisibleTab allows about two calls a second
    }
  }
  if (!data) return { data: null, error: /permission|activeTab|all_urls/i.test(error) ? 'permission' : (error || 'capture failed') };
  try {
    const bmp = await createImageBitmap(await (await fetch(data)).blob());
    const scale = Math.min(1, CR.maxShotWidth / bmp.width);
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0, w, h);
    if (step.bbox && step.viewport && step.viewport[0]) {
      const k = w / step.viewport[0];
      const [x, y, bw, bh] = step.bbox;
      if (bw > 0 && bh > 0) {
        ctx.fillStyle = 'rgba(79,91,213,0.12)';
        ctx.fillRect(x * k, y * k, bw * k, bh * k);
        ctx.strokeStyle = '#4F5BD5';
        ctx.lineWidth = Math.max(2, Math.round(2 * k));
        ctx.strokeRect(x * k, y * k, bw * k, bh * k);
      }
    }
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
    return { data: 'data:image/jpeg;base64,' + btoa(bin), error: '' };
  } catch (e) {
    return { data, error: '' }; // keep the full shot rather than lose the screenshot
  }
}

async function crSaveIndex(entry) {
  const keep = Math.max(5, Number(BG.cfg('caserec').keep) || 25);
  const idx = await PrismStore.get('caserec:index', []);
  const next = [entry, ...idx.filter((x) => x.id !== entry.id)].slice(0, keep);
  const gone = idx.filter((x) => !next.some((n) => n.id === x.id));
  for (const g of gone) await chrome.storage.local.remove('case:' + g.id);
  await PrismStore.set('caserec:index', next);
  return next;
}

async function crStop() {
  const live = await crLive();
  if (!live) return { error: 'Nothing is recording.' };
  await PrismStore.set('caserec:live', null);
  const steps = live.steps || [];
  if (!steps.length) return { error: 'No steps were recorded. Click or type on the page, then stop.' };
  const keys = steps.filter((s) => s.id).map((s) => 'cr:shot:' + s.id);
  const shots = keys.length ? await chrome.storage.local.get(keys) : {};
  const withShots = steps.map((s) => Object.assign({}, s, { shot: shots['cr:shot:' + s.id] || null }));
  const id = PrismU.uid();
  const code = await crCode();
  const c = {
    id, code,
    title: (PrismQA.oneLine(live.title || 'Recorded flow', 70)) || 'Recorded flow',
    url: live.startUrl || live.url || '',
    host: PrismU.host(live.startUrl || live.url || ''),
    browser: crBrowser(live.ua, live.viewport),
    at: live.startedAt || Date.now(),
    endedAt: Date.now(),
    author: '',
    priority: 'High',
    type: 'Functional',
    objective: '',
    steps: withShots,
    shotError: live.shotError || '',
    dataset: PrismQA.buildDataset(withShots),
    runs: []
  };
  await PrismStore.set('case:' + id, c);
  if (keys.length) await chrome.storage.local.remove(keys);
  await crSaveIndex({ id, code, title: c.title, at: c.at, steps: withShots.length, host: c.host });
  return { ok: true, id, code };
}

async function crWaitComplete(tabId, ms) {
  const end = Date.now() + (ms || 15000);
  while (Date.now() < end) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (tab && tab.status === 'complete') return tab;
    await crSleep(150);
  }
  return chrome.tabs.get(tabId).catch(() => null);
}

async function crReplay(caseId, tabId) {
  const c = await PrismStore.get('case:' + caseId, null);
  if (!c) return { error: 'That case is not saved any more.' };
  let tab = tabId ? await chrome.tabs.get(tabId).catch(() => null) : null;
  if (!tab) {
    const tabs = await chrome.tabs.query({});
    tab = tabs.find((t) => t.url && /^https?:/.test(t.url) && PrismU.host(t.url) === c.host) || null;
  }
  if (!tab) {
    if (!c.url) return { error: 'This case has no start URL, so there is nothing to replay against.' };
    tab = await chrome.tabs.create({ url: c.url, active: true });
    await crWaitComplete(tab.id);
  } else {
    await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
  }
  if (!/^https?:/.test(tab.url || '')) return { error: 'Open a normal web page tab first, then replay.' };
  const values = PrismQA.valueMap(c);
  const results = [];
  let navigated = false;
  try {
    /* Always start from the recorded entry point: the tab may be left in a later state. */
    if (c.url) { await chrome.tabs.update(tab.id, { url: c.url }); navigated = true; await crWaitComplete(tab.id); }
    for (let i = 0; i < c.steps.length; i++) {
      const s = c.steps[i];
      const before = (await chrome.tabs.get(tab.id)).url;
      let r = null;
      try {
        r = await BG.runInTab(tab.id, 'caserec', 'replayStep', { step: s, values });
      } catch (e) {
        r = { ok: false, reason: String((e && e.message) || e) };
      }
      await crSleep(120);
      const after = (await chrome.tabs.get(tab.id)).url;
      if (after !== before) { r = { ok: true, navigated: true }; navigated = true; await crWaitComplete(tab.id); }
      results.push({ i, ok: !!(r && r.ok), reason: (r && r.reason) || '', action: PrismQA.actionText(s) });
      if (!r || !r.ok) break;
      await crSleep(280);
    }
  } catch (e) {
    results.push({ i: results.length, ok: false, reason: String((e && e.message) || e) });
  }
  const run = {
    at: Date.now(),
    passed: results.filter((x) => x.ok).length,
    total: c.steps.length,
    results,
    stopped: results.length < c.steps.length
  };
  c.lastRun = run;
  await PrismStore.set('case:' + c.id, c);
  return run;
}

async function crStep(m, s) {
  const live = await crLive();
  if (!live || !s.tab || live.tabId !== s.tab.id) return { error: 'not recording' };
  if (live.paused) return { error: 'not recording' };
  const step = m.step;
  if (!step || !step.id) return { error: 'That step was not saved.' };
  if (live.steps.length >= CR.maxSteps) return { error: 'This case has reached ' + CR.maxSteps + ' steps. Stop it and record the rest as a second case.' };
  const shot = await crShot(s.tab.id, step);
  if (shot && shot.data) await PrismStore.set('cr:shot:' + step.id, shot.data);
  if (shot && shot.error && !live.shotError) live.shotError = shot.error;
  live.steps.push(Object.assign({}, step, { shot: shot && shot.data ? true : null }));
  live.lastStepAt = Date.now();
  live.url = step.url || live.url;
  if (step.viewport) live.viewport = step.viewport;
  await PrismStore.set('caserec:live', live);
  return { ok: true, n: live.steps.length, shot: !!(shot && shot.data) };
}

async function crOutcome(m) {
  const live = await crLive();
  if (!live) return { ok: false };
  const step = (live.steps || []).find((x) => x.id === m.id);
  if (!step) return { ok: false };
  if (!step.expected && m.expected) { step.expected = m.expected; await PrismStore.set('caserec:live', live); }
  return { ok: true };
}

async function crPage(m, s) {
  const live = await crLive();
  if (!live || !s.tab || live.tabId !== s.tab.id || live.paused) return { ok: false };
  if (m.ua && !live.ua) live.ua = m.ua;
  if (m.viewport && !live.viewport) live.viewport = m.viewport;
  const last = live.steps[live.steps.length - 1];
  const samePage = last && crPath(last.url) === crPath(m.url);
  if (last && !last.expected && Date.now() - (live.lastStepAt || 0) < 5000 && !samePage) {
    last.expected = 'The page moves to ' + crPath(m.url);
  } else if (!last || !samePage) {
    live.steps.push({ id: 'nav-' + PrismU.uid(), action: 'navigate', at: Date.now(), url: m.url, expected: 'The page opens at ' + crPath(m.url), locator: null, value: null, warnings: [], shot: null, viewport: m.viewport || null });
    live.lastStepAt = Date.now();
  }
  live.url = m.url;
  if (!live.title && m.title) live.title = m.title;
  await PrismStore.set('caserec:live', live);
  return { ok: true, n: live.steps.length };
}

BG.def('caserec', {
  msg: {
    'caserec:state': async (m, s) => {
      const live = await crLive();
      if (!live || !s.tab || live.tabId !== s.tab.id) return { on: false };
      return { on: true, paused: !!live.paused, count: (live.steps || []).length };
    },
    'caserec:start': async (m) => {
      const tab = m.tabId ? await chrome.tabs.get(m.tabId).catch(() => null) : await BG.activeTab();
      if (!tab) return { error: 'No tab to record.' };
      if (!/^https?:/.test(tab.url || '')) return { error: 'Open the page you want to record first. Chrome does not let extensions run on its own pages, the Web Store or PDF viewer.' };
      await PrismStore.set('caserec:live', {
        tabId: tab.id, windowId: tab.windowId, startUrl: tab.url, url: tab.url, title: tab.title || '',
        startedAt: Date.now(), paused: false, steps: [], lastStepAt: 0, ua: '', viewport: null
      });
      const r = await BG.runInTab(tab.id, 'caserec', 'start').catch((e) => ({ error: String((e && e.message) || e) }));
      if (!r || r.error) {
        await PrismStore.set('caserec:live', null);
        const origin = PrismU.host(tab.url || '');
        return { error: 'PRISM could not start on this page. Allow ' + (origin || 'this site') + ' in Settings > Site access, then try again.' };
      }
      return { ok: true, count: 0 };
    },
    'caserec:pause': async () => {
      const live = await crLive();
      if (!live) return { error: 'Nothing is recording.' };
      live.paused = !live.paused;
      await PrismStore.set('caserec:live', live);
      return { paused: live.paused };
    },
    'caserec:page': (m, s) => crSerial(() => crPage(m, s)),
    'caserec:step': (m, s) => crSerial(() => crStep(m, s)),
    'caserec:outcome': (m) => crSerial(() => crOutcome(m)),
    'caserec:stop': async () => {
      const r = await crStop();
      if (r && r.id) chrome.tabs.create({ url: chrome.runtime.getURL('pages/caserec/caserec.html#' + r.id) });
      return r;
    },
    'caserec:get': async (m) => PrismStore.get('case:' + m.id, null),
    'caserec:list': async () => PrismStore.get('caserec:index', []),
    'caserec:save': async (m) => {
      const c = await PrismStore.get('case:' + m.id, null);
      if (!c) return { error: 'That case is not saved any more.' };
      const p = m.patch || {};
      for (const k of ['title', 'priority', 'type', 'objective', 'author', 'preconditions']) if (p[k] !== undefined) c[k] = p[k];
      if (p.steps) c.steps = p.steps;
      if (p.dataset) c.dataset = p.dataset;
      await PrismStore.set('case:' + c.id, c);
      await crSaveIndex({ id: c.id, code: c.code, title: c.title, at: c.at, steps: (c.steps || []).length, host: c.host });
      return { ok: true, saved: JSON.stringify(c).length };
    },
    'caserec:delete': async (m) => {
      await chrome.storage.local.remove('case:' + m.id);
      const idx = await PrismStore.get('caserec:index', []);
      await PrismStore.set('caserec:index', idx.filter((x) => x.id !== m.id));
      return { ok: true };
    },
    'caserec:replay': async (m) => crReplay(m.id, m.tabId),
    'caserec:open': async (m) => { await chrome.tabs.create({ url: chrome.runtime.getURL('pages/caserec/caserec.html#' + m.id) }); return { ok: true }; }
  },

  /* A recorded flow usually changes page. Re-attach on every load of the recorded tab. */
  onTabUpdated: async (id, change, tab) => {
    if (change.status !== 'complete') return;
    const live = await crLive();
    if (!live || live.tabId !== id || live.paused) return;
    const ok = await BG.runInTab(id, 'caserec', 'attach').catch(() => false);
    if (!ok) {
      await PrismStore.set('caserec:live', null);
      BG.notify('PRISM: recording stopped', 'The page changed and PRISM has no access to ' + (PrismU.host(tab.url || '') || 'that site') + '. Turn on site access in Settings, then record again.');
    }
  }
});
