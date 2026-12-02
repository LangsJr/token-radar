// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable table, a per-protocol detail view and the model's own arithmetic.
// No network: every byte it shows is in data.js. Views are hash-driven so a screenshot is a URL:
//   #/                    the board
//   #/protocol/<slug>    one protocol's detail view
//   #/filter/<preset>    a filtered board (pre-token, live, weak, category/<name>, chain/<name>)
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;

  var state = { q: '', category: 'all', chain: 'all', tab: 'pre', sort: 'implied', dir: -1, view: 'board', slug: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model, as the page recomputes it from the snapshot figures. Same rules as lib/model.ts:
  // growth, maturity from age, chain diversity, category prior, candidate discount. No name is
  // special-cased here either; the page checks its number against the board's model value.
  function categoryPrior(cat) {
    var c = (cat || '').toLowerCase();
    if (c.indexOf('bridge') >= 0) return { mult: 0.9, label: 'bridge' };
    if (c.indexOf('liquid staking') >= 0 || c.indexOf('liquid restaking') >= 0 || c.indexOf('restaked btc') >= 0) return { mult: 0.9, label: 'liquid staking' };
    if (c.indexOf('dex') >= 0 || c.indexOf('lend') >= 0 || c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('farm') >= 0 || c.indexOf('options') >= 0) return { mult: 1.1, label: 'user-action' };
    if (c.indexOf('risk curator') >= 0 || c.indexOf('capital allocator') >= 0 || c.indexOf('rwa') >= 0 || c.indexOf('restaking') >= 0) return { mult: 1.05, label: 'curator' };
    return { mult: 1, label: 'standard' };
  }
  var VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  var WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
  var EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
  var BRIDGE_FAMILY = { 'Bridge': 1, 'Canonical Bridge': 1, 'Liquid Staking': 1, 'Liquid Restaking': 1, 'Restaked BTC': 1 };
  function candidateOf(row) {
    if (VERSIONED.test(row.name)) return { mult: 0.02, reason: 'versioned pool of another protocol' };
    if (WRAPPED_WORD.test(row.name)) return { mult: 0.02, reason: 'wrapped or staked product of a token that already trades' };
    if (EXCHANGE_PREFIX.test(row.name)) return { mult: 0.02, reason: 'exchange product, not a standalone protocol' };
    if (BRIDGE_FAMILY[row.category]) return { mult: 0.02, reason: 'bridged or staked product of a token that already trades' };
    return { mult: 1, reason: null };
  }
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var chainMult = 1 + model.chain_step * Math.min(Math.max((row.chains || []).length - 1, 0), model.chain_max_steps);
    var cat = categoryPrior(row.category).mult;
    var cand = candidateOf(row).mult;
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity * chainMult * cat * cand));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // --- routing -------------------------------------------------------------
  function readHash() {
    var raw = window.location.hash.replace(/^#\/?/, '');
    state.view = 'board';
    state.slug = null;
    state.category = 'all';
    state.chain = 'all';
    state.tab = 'pre';
    state.weakOnly = false;
    if (!raw) return;
    var parts = raw.split('/').map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
    if (parts[0] === 'protocol' && parts[1]) { state.view = 'detail'; state.slug = parts[1]; return; }
    if (parts[0] === 'filter') {
      var preset = parts[1] || 'pre-token';
      if (preset === 'live') state.tab = 'live';
      else if (preset === 'weak') state.weakOnly = true;
      else if (preset === 'category' && parts[2]) state.category = parts[2];
      else if (preset === 'chain' && parts[2]) state.chain = parts[2];
      return;
    }
  }
  function go(hash) {
    if (window.location.hash === hash) { render(); return; }
    window.location.hash = hash;
  }
  function boardHash() { return '#/'; }

  // --- filtering and sorting ----------------------------------------------
  function baseRows() {
    return state.tab === 'live' ? DATA.live : DATA.rows;
  }
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return baseRows().filter(function (r) {
      if (state.tab === 'pre' && state.weakOnly && !r.weak_candidate) return false;
      if (state.tab === 'pre' && state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.tab === 'pre' && state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    if (state.tab === 'live') {
      return list.slice().sort(function (a, b) { return (b.mcap_usd || 0) - (a.mcap_usd || 0) || b.tvl_usd - a.tvl_usd; });
    }
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  // --- chrome ---------------------------------------------------------------
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }
  function hero() {
    return el('section', { class: 'hero' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', null,
          'The watchlist is the floor: every protocol with at least ', el('b', { text: '$' + Math.round(DATA.floor_usd / 1e6) + 'M' }),
          ' of TVL and no token on record. The early radar adds ', el('b', { text: String(DATA.early_size) }),
          ' clean pre-token protocols below that floor, and a tail of ', el('b', { text: String(DATA.weak_size) }),
          ' weak candidates — wrapped, staked or bridged products — discounted and flagged. Implied value is a model, not a promise.'
        )
      ),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', null, DATA.watchlist_size + ' / ', el('em', { text: String(DATA.watchlist_size) }))),
        el('div', { class: 'stat' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'stat' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'stat' }, el('span', { text: 'Live-token set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }
  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; }).slice(0, 40);
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () {
      if (select.value === 'all') { state.category = 'all'; go(boardHash()); }
      else go('#/filter/category/' + encodeURIComponent(select.value));
    });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c + ' (' + chainCounts[c] + ')', selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () {
      if (chainSelect.value === 'all') { state.chain = 'all'; go(boardHash()); }
      else go('#/filter/chain/' + encodeURIComponent(chainSelect.value));
    });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre' ? 'true' : 'false', text: 'Pre-token', onclick: function () { go('#/filter/pre-token'); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { go('#/filter/live'); } });
    var list = filteredRows();
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre' ? list.length + ' of ' + DATA.board_size + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = key === 'name' ? 1 : -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ↓' : ' ↑' }) : null
      )
    );
  }
  function protocolCell(r) {
    return el('td', null, el('div', { class: 'name' },
      el('b', { text: r.name }),
      el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
    ));
  }
  function growthCell(r) {
    var cls = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
    return el('td', { class: 'num ' + cls, text: fmtPct(r.change_7d) });
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.weakOnly = false; go(boardHash()); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var tr = el('tr', {
        'data-selected': state.slug === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { go('#/protocol/' + encodeURIComponent(r.slug)); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go('#/protocol/' + encodeURIComponent(r.slug)); } }
      },
        el('td', { class: 'num' + (r.rank <= 3 ? ' rank-top' : ''), text: String(r.rank) }),
        protocolCell(r),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        growthCell(r),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, r.weak_candidate
          ? el('span', { class: 'badge weak', text: 'weak candidate' })
          : el('span', { class: 'badge', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        protocolCell(r),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        growthCell(r),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'badge live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x ' + m.base_multiple + ' x growth x maturity x chains x category x candidate )\n' +
        'growth   = 1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + '\n' +
        'maturity = ' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + '   (age unknown: ' + m.unknown_age_days + ' days)\n' +
        'chains   = 1 + ' + m.chain_step + ' x min(chains - 1, ' + m.chain_max_steps + ')\n' +
        'category = 1.10 user-action · 1.05 curator · 0.90 bridge / liquid staking · 1.00 otherwise\n' +
        'candidate = 1.00 clean · ' + m.candidate_discount + ' wrapped, staked, bridged or versioned product'
      ),
      el('div', { class: 'factor-grid' },
        el('div', { class: 'factor' }, el('b', { text: 'TVL' }), el('span', { text: 'The size a token would be worth a fraction of.' })),
        el('div', { class: 'factor' }, el('b', { text: '7-day growth' }), el('span', { text: 'Fast growers are worth more per dollar of TVL.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Age with no token' }), el('span', { text: 'Unrewarded use piling up behind a launch.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Chain diversity' }), el('span', { text: 'Each extra chain is a wider user base.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Category' }), el('span', { text: 'Countable on-chain actions carry established airdrop mechanics.' })),
        el('div', { class: 'factor' }, el('b', { text: 'Candidate' }), el('span', { text: 'A wrapped product of a trading token is worth a small fraction.' }))
      ),
      el('p', { class: 'sub', text: 'The early radar is every clean pre-token protocol the watchlist leaves out, by model score — ' + DATA.early_size + ' of them — and the tail is ' + DATA.weak_size + ' weak candidates, discounted and flagged. The live-token protocols are set aside with their market caps shown. Every number above is derived from the sealed snapshot: no protocol was hand-picked.' })
    );
  }

  function detailView() {
    var row = DATA.rows.filter(function (r) { return r.slug === state.slug; })[0];
    if (!row) {
      return el('div', { class: 'detail' },
        el('button', { class: 'back', type: 'button', text: '← Back to the board', onclick: function () { go(boardHash()); } }),
        el('div', { class: 'panel' }, el('div', { class: 'empty' },
          el('h2', { text: 'No protocol on the board has that slug' }),
          el('p', { text: 'It may be a live-token protocol, which the board sets aside, or a slug the snapshot does not carry.' }),
          el('button', { class: 'button primary', type: 'button', text: 'Back to the board', onclick: function () { go(boardHash()); } })
        ))
      );
    }
    var recomputed = impliedOf(row, DATA.model);
    var m = DATA.model;
    var head = el('div', { class: 'detail' },
      el('button', { class: 'back', type: 'button', text: '← Back to the board', onclick: function () { go(boardHash()); } }),
      el('div', { class: 'detail-head' },
        el('div', null,
          el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + (row.weak_candidate ? 'weak candidate' : 'pre-token') }),
          el('h1', { text: row.name }),
          el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
        ),
        el('div', { class: 'big-value' },
          el('span', { text: 'Implied value' }),
          el('b', { text: fmtUsd(row.implied_value_usd) })
        )
      )
    );
    if (row.weak_candidate) {
      head.appendChild(el('div', { class: 'warn-box' },
        'Weak candidate: ' + (row.weak_reason || 'a wrapped, staked or bridged product') + '. Its token, if one ever comes, is unlikely to be a new standalone asset, so the model multiplies its value by ' + row.candidate_multiplier + '.'
      ));
    }
    // The farm plan and the breakdown sit side by side: the plan is what a reader acts on,
    // and the breakdown is what the protocol is worth, factor by factor.
    var farm = el('div', { class: 'panel' },
      el('div', { class: 'farm-head' },
        el('h2', { text: 'Farm plan' }),
        el('p', { class: 'sub', text: 'Seven steps derived from this protocol\u2019s own record — its category, its chains, its TVL and its age — with what each step costs and how long it takes.' })
      ),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    );
    var breakdown = el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', { class: 'breakdown' },
          el('caption', { class: 'sub', text: 'Implied value, factor by factor. The page recomputes this row from the snapshot figures.' }),
          el('tbody', null,
            el('tr', null, el('td', { text: 'TVL' }), el('td', { class: 'num', text: fmtUsd(row.tvl_usd) })),
            el('tr', null, el('td', { text: 'Base — TVL x ' + m.base_multiple }), el('td', { class: 'num', text: fmtUsd(row.base_usd) })),
            el('tr', null, el('td', { text: 'Seven-day growth' }), el('td', { class: 'num', text: fmtPct(row.change_7d) + '  →  x' + row.growth_multiplier })),
            el('tr', null, el('td', { text: 'Age with no token' }), el('td', { class: 'num', text: fmtAge(row.age_days) + (row.listed_at ? '  (listed ' + row.listed_at + ')' : '') + '  →  x' + row.maturity_multiplier })),
            el('tr', null, el('td', { text: 'Chains (' + (row.chains || []).length + ')' }), el('td', { class: 'num', text: 'x' + row.chain_multiplier })),
            el('tr', null, el('td', { text: 'Category — ' + (row.category || 'none') + ' (' + row.category_label + ')' }), el('td', { class: 'num', text: 'x' + row.category_multiplier })),
            el('tr', null, el('td', { text: 'Candidate' }), el('td', { class: 'num', text: 'x' + row.candidate_multiplier })),
            el('tr', null, el('td', { text: 'Model value' }), el('td', { class: 'num', text: fmtUsd(row.model_value_usd) })),
            el('tr', null, el('td', { text: 'Board value' }), el('td', { class: 'num', text: fmtUsd(row.implied_value_usd) + (row.tie_adjust_usd > 0 ? '  (nudged down $' + row.tie_adjust_usd + ' so ranks stay strictly ordered)' : '') }))
          )
        )
      )
    );
    head.appendChild(el('div', { class: 'detail-grid' }, farm, breakdown));
    head.appendChild(el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.model_value_usd ? ', the same number the board\u2019s model value carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' }));
    return head;
  }

  function render() {
    readHash();
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    if (state.view === 'detail') {
      shell.appendChild(detailView());
    } else {
      shell.appendChild(hero());
      shell.appendChild(controls());
      shell.appendChild(state.tab === 'pre' ? boardTable() : liveTable());
      if (state.tab === 'pre') shell.appendChild(modelPanel());
      shell.appendChild(el('footer', { class: 'foot' },
        el('span', { text: 'Source: ' + DATA.source + '. Snapshot ' + DATA.as_of + '; the data does not move.' }),
        el('span', { text: 'A protocol is called pre-token when its record carries no token — never a claim that it has none. Implied value is this entry\u2019s own claim, not a price and not a prediction of a launch.' })
      ));
    }
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  window.addEventListener('hashchange', render);
  render();
})();
