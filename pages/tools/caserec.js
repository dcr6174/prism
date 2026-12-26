/* Test cases (161): recorded flows, their steps, locators and data. */
(function () {
  const { h, toast, send } = UI;
  const { sec, card, empty, fmtDate } = T;
  const btn = (label, fn, cls) => h('button', { class: 'btn small ' + (cls || ''), onclick: fn }, label);

  sec('cases', {
    group: 'QA',
    title: 'Test cases',
    sub: 'Flows you recorded, with a screenshot, a locator and the data used at each step. Open one to review, export or replay.',
    feature: 'caserec',
    async render(b) {
      const tab = await T.lastWebTab();
      const host = tab ? PrismU.host(tab.url) : '';
      const start = async () => {
        if (!tab) return toast('Open the page you want to record first.');
        const r = await send({ type: 'caserec:start', tabId: tab.id, url: tab.url });
        if (r && r.error) return toast(r.error);
        await chrome.tabs.update(tab.id, { active: true });
        toast('Recording. Click and type the flow, then press Stop in the bar.');
      };
      b.append(card(
        h('h3', {}, 'Record a flow'),
        h('p', { class: 'muted small' }, tab
          ? 'Records on ' + host + '. PRISM saves a screenshot, the most stable locator and the data used at every step, then opens the case.'
          : 'Open the page you want to record in another tab first. Chrome does not let extensions record its own pages.'),
        h('div', { class: 'row wrap' }, btn(tab ? 'Start recording on ' + host : 'No web page open', start, 'primary'))));

      const list = (await send({ type: 'caserec:list' })) || [];
      if (!Array.isArray(list) || !list.length) {
        b.append(empty('No cases yet. Record a flow above; press Stop when you have walked through it once.'));
        return;
      }
      b.append(card(
        h('h3', {}, list.length + (list.length === 1 ? ' saved case' : ' saved cases')),
        h('ul', { class: 'list' }, list.map((c) => h('li', {},
          h('div', { class: 'li-main' },
            h('div', { class: 'ell' }, h('b', {}, (c.code || 'TC') + ' · ' + (c.title || 'Recorded flow'))),
            h('div', { class: 'muted' }, (c.steps || 0) + ' steps · ' + fmtDate(c.at) + (c.host ? ' · ' + c.host : ''))),
          btn('Open', () => chrome.tabs.create({ url: chrome.runtime.getURL('pages/caserec/caserec.html#' + c.id) }), 'primary'),
          btn('Delete', async () => {
            if (!confirm('Delete ' + (c.code || 'this case') + '? Screenshots go with it.')) return;
            await send({ type: 'caserec:delete', id: c.id });
            T.render();
          }, 'danger'))))));
    }
  });
})();
