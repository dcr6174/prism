(function () {
  const { h } = UI;
  const icons = { Tabs: 'tabs', Focus: 'focus', Writing: 'pen', Reading: 'page', QA: 'code', Career: 'briefcase', Shopping: 'bag', Files: 'folder', Capture: 'record', Privacy: 'shield' };
  T.sec('home', { group: 'Overview', title: 'All tools', sub: 'Every PRISM tool in one place. Search, or star the ones you use most.', async render(b) {
    let favorites = await PrismStore.get('tools:favorites', []);
    const recent = await PrismStore.get('tools:recent', []);
    let filter = 'All tools', query = '';
    const keys = T.order.filter(k => k !== 'home' && !T.secs[k].hidden);
    const groups = [...new Set(keys.map(k => T.secs[k].group))];
    const grid = h('div', { class: 'tool-grid' });
    const count = h('span', { class: 'muted small', role: 'status' });
    const search = h('input', { type: 'search', class: 'tool-search', placeholder: 'Search tools, e.g. jobs, notes, PDF', 'aria-label': 'Search all tools', oninput: e => { query = e.target.value.toLowerCase().trim(); draw(); } });
    const filters = h('div', { class: 'tool-filters', 'aria-label': 'Tool categories' });
    const draw = () => {
      filters.replaceChildren(...['All tools', 'Favourites', ...groups].map(group => h('button', { class: 'btn small' + (filter === group ? ' primary' : ''), 'aria-pressed': filter === group, onclick: () => { filter = group; draw(); } }, group)));
      const shown = keys.filter(k => { const s = T.secs[k]; return (filter === 'All tools' || (filter === 'Favourites' ? favorites.includes(k) : s.group === filter)) && (!query || (s.title + ' ' + s.sub + ' ' + s.group).toLowerCase().includes(query)); });
      count.textContent = shown.length + ' tools';
      grid.replaceChildren(...shown.map(k => {
        const s = T.secs[k], off = s.feature && T.settings.on[s.feature] === false;
        const fav = favorites.includes(k);
        return h('article', { class: 'tool-card' },
          h('div', { class: 'row' }, h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, UI.icon(icons[s.group] || 'grid', 18)), h('span', { class: 'grow' }), h('button', { class: 'favorite', title: fav ? 'Remove from favourites' : 'Add to favourites', 'aria-label': (fav ? 'Unstar ' : 'Star ') + s.title, 'aria-pressed': fav, onclick: async () => { favorites = fav ? favorites.filter(x => x !== k) : [...favorites, k]; await PrismStore.set('tools:favorites', favorites); draw(); } }, UI.icon('star', 18))),
          h('a', { class: 'tool-card-link', href: '#' + k }, h('h3', {}, s.title), h('p', {}, s.sub || 'Open this tool.')),
          h('span', { class: 'tool-meta' }, off ? 'Off in settings' : s.group));
      }));
      if (!shown.length) grid.append(h('div', { class: 'empty' }, filter === 'Favourites' && !query ? 'No favourites yet. Star a tool to keep it here.' : 'No tools match. Try a shorter search or another category.'));
    };
    const quick = h('div', { class: 'quick-start' }, h('span', { class: 'qs-ic', 'aria-hidden': 'true' }, UI.icon('file', 22)), h('div', { class: 'hero-copy' }, h('h2', {}, 'PDF Studio'), h('p', {}, 'Merge, split, sign and tidy PDFs. Files never leave your device.')), h('a', { class: 'btn primary', href: '#pdf' }, 'Open PDF Studio'));
    const recentKeys = recent.filter(k => T.secs[k] && !T.secs[k].hidden).slice(0, 4);
    b.append(quick);
    if (recentKeys.length) b.append(h('div', { class: 'recent-tools row wrap' }, h('span', { class: 'muted small' }, 'Recent'), ...recentKeys.map(k => h('a', { class: 'btn small', href: '#' + k }, T.secs[k].title))));
    b.append(h('div', { class: 'directory-heading row wrap' }, h('h2', { class: 'grow' }, 'Browse'), count), search, filters, grid);
    draw();
  } });
})();
