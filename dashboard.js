/* ==========================================================================
   CashIn — dashboard.js
   Trader Hub (brief §9): overview, accounts & account detail, rewards, buy or
   reset, billing, partners, leaderboard, support, settings. All state lives in
   localStorage via store.js; every metric is computed, not hardcoded.
   ========================================================================== */
(function () {
  'use strict';

  var U = window.CI_UI;
  var S = window.CI_STORE;
  var D = window.CI_DATA;

  var view = {
    tab: 'overview',
    accountId: null,
    detailOpen: false,
    accTab: 'summary',
    chartRange: 'All',
    loading: true
  };

  /* ============================== shell ============================== */

  var NAV_ITEMS = [
    { id: 'overview', label: 'Overview', icon: 'home' },
    { id: 'accounts', label: 'Accounts', icon: 'wallet' },
    { id: 'rewards', label: 'Rewards', icon: 'reward' },
    { id: 'buy', label: 'Buy or Reset', icon: 'cart' },
    { id: 'billing', label: 'Billing', icon: 'doc' },
    { id: 'partners', label: 'Partners', icon: 'users' },
    { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
    { id: 'support', label: 'Support', icon: 'support' },
    { id: 'settings', label: 'Settings', icon: 'gear' }
  ];

  function statusOf(acc) {
    return acc ? acc.status : null;
  }

  function activeAccounts() {
    var user = S.currentUser();
    return user ? S.listAccounts(user.id) : [];
  }

  function currentAccount() {
    var accs = activeAccounts();
    if (!accs.length) return null;
    var acc = null;
    accs.forEach(function (a) { if (a.id === view.accountId) acc = a; });
    return acc || accs[0];
  }

  /* Top overlay that stays until the profile is complete (see S.profileStatus). */
  function joinList(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  function profileBarHtml() {
    var st = S.profileStatus();
    if (st.complete) return '';
    var onSettings = view.tab === 'settings';
    var pct = Math.round((st.done / st.total) * 100);
    var title = onSettings ? 'Finish your profile below' : 'Complete your profile to get started';
    var text = onSettings
      ? 'Fill in the highlighted fields (' + joinList(st.missing) + ') and press <b>Save profile</b>. This message disappears once everything is done.'
      : 'Go to <b>Settings</b> and add your ' + joinList(st.missing) + '. We use these details to set up your account and process your payouts.';
    return '' +
    '<div class="profile-bar" role="region" aria-label="Profile reminder">' +
    '  <span class="profile-bar-icon">' + U.icon('users', 19) + '</span>' +
    '  <div class="profile-bar-text"><b>' + title + '</b><span>' + text + '</span></div>' +
    '  <div class="profile-bar-progress" aria-label="' + st.done + ' of ' + st.total + ' details done">' +
    '    <span>' + st.done + ' of ' + st.total + ' done</span>' +
    '    <div class="profile-bar-track"><div class="profile-bar-fill" style="width:' + pct + '%"></div></div>' +
    '  </div>' +
    (onSettings ? '' : '  <a class="btn btn-primary btn-sm" href="#/dashboard/settings">Go to Settings ' + U.icon('arrow', 16) + '</a>') +
    '</div>';
  }

  /* ============================== challenge approval ============================== */

  var seenPending = {}, watchTimer = null, warned = false;

  function pendingBannerHtml() {
    var n = S.pendingChallenges().length;
    if (!n) return '';
    return '<div class="banner banner--warn">' + U.icon('alert', 20) +
      '<div><b>Pending approval.</b> ' + n + ' order' + (n > 1 ? 's are' : ' is') + ' waiting for payment approval.</div>' +
      '<button class="btn btn-ghost btn-sm" id="pending-view">View</button></div>';
  }

  function orderDialog(title, list, message, button) {
    U.modal({
      title: title,
      body: '<dl class="summary-list">' + list.map(function (c) {
          return '<div><dt>' + U.esc(c.programName) + ' · $' + Number(c.size).toLocaleString('en-US') +
            '</dt><dd class="mono">' + U.fmtMoney(c.total, { currency: 'USD' }) + '</dd></div>';
        }).join('') + '</dl><p class="muted">' + message + '</p>',
      onMount: function (wrap, close) {
        var b = wrap.querySelector('.modal-body').appendChild(document.createElement('button'));
        b.className = 'btn btn-primary btn-block';
        b.textContent = button;
        b.addEventListener('click', function () {
          close();
          if (button === 'View account') { view.detailOpen = false; location.hash = '#/dashboard/accounts'; }
          if (button === 'Check status') refreshChallenges(true);
        });
      }
    });
  }

  function showPending(list) {
    list.forEach(function (c) { seenPending[c.id] = true; });
    orderDialog('Pending approval', list,
      'We received your order. Your challenge is created automatically once the payment is approved.', 'Check status');
  }

  async function refreshChallenges(manual) {
    clearTimeout(watchTimer);
    if (!S.currentUser() || parseHashPage() !== 'dashboard') return;
    var res = await S.syncChallenges();
    if (!S.currentUser() || parseHashPage() !== 'dashboard') return;
    var feed = await S.syncLiveTrades();          // balance, positions and trades from the trade-log Worker
    if (!S.currentUser() || parseHashPage() !== 'dashboard') return;
    if ((res.changed || feed.changed) && !view.loading) render();

    var pending = S.pendingChallenges();
    var busy = !!document.querySelector('#modal-root .modal-backdrop.show');
    if (!res.ok && res.error && (manual || !warned)) { warned = true; U.toast(res.error, 'bad'); }
    if (res.approved.length) {
      orderDialog('Challenge approved', res.approved, 'Payment approved. Your account is ready.', 'View account');
    } else if (res.rejected.length) {
      orderDialog('Order rejected', res.rejected, U.esc(res.rejected[0].adminNote || 'Contact support for details.'), 'Close');
    } else if (pending.length && !busy && (manual || pending.some(function (c) { return !seenPending[c.id]; }))) {
      showPending(pending);
    }
    clearTimeout(watchTimer);
    if (pending.length) watchTimer = setTimeout(refreshChallenges, 20000);
    else if (S.hasLiveAccounts()) watchTimer = setTimeout(refreshChallenges, 15000);   // keep the live account fresh
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshChallenges();
  });

  function shell(inner) {
    var user = S.currentUser();
    var accs = activeAccounts();
    var acc = currentAccount();
    var notes = S.notificationsFor(user.id);
    var unread = notes.filter(function (n) { return !n.read; }).length;

    return '' +
    '<div class="hub">' +
    '  <aside class="hub-side">' +
    '    <a href="#/" class="logo hub-logo">' + U.logoSvg() + '</a>' +
    '    <nav class="hub-nav">' +
    NAV_ITEMS.map(function (n) {
      return '<a href="#/dashboard/' + n.id + '" class="hub-link' + (view.tab === n.id ? ' on' : '') + '">' +
        U.icon(n.icon, 19) + '<span>' + n.label + '</span></a>';
    }).join('') +
    '    </nav>' +
    '    <a class="hub-link hub-logout" href="#" id="hub-logout">' + U.icon('logout', 19) + '<span>Log out</span></a>' +
    '  </aside>' +

    '  <div class="hub-main">' +
    '  <div class="hub-head">' +
    profileBarHtml() +
    '    <header class="hub-top">' +
    '      <select class="account-switcher" id="account-switcher" aria-label="Switch account">' +
    (accs.length
      ? accs.map(function (a) {
          return '<option value="' + a.id + '"' + (acc && a.id === acc.id ? ' selected' : '') + '>' +
            D.PROGRAMS[a.program].name + ' · $' + a.size.toLocaleString('en-US') + ' · ' + U.statusLabel(a.status) + '</option>';
        }).join('')
      : '<option>No accounts yet</option>') +
    '      </select>' +
    '      <div class="hub-top-right">' +
    '        <button class="icon-btn" id="currency-btn" title="Display currency">' +
    '          <span class="mono small">' + S.getCurrency() + '</span></button>' +
    '        <button class="icon-btn" id="theme-btn" title="Toggle theme">' + U.icon(S.getTheme() === 'light' ? 'moon' : 'sun', 20) + '</button>' +
    '        <div class="bell-wrap">' +
    '          <button class="icon-btn" id="bell-btn" title="Notifications">' + U.icon('bell', 20) +
    (unread ? '<span class="bell-dot"></span>' : '') + '</button>' +
    '          <div class="bell-menu card" id="bell-menu" hidden>' +
    '            <h4>Notifications</h4>' +
    (notes.length ? notes.slice(0, 6).map(function (n) {
        return '<div class="bell-item' + (n.read ? '' : ' unread') + '"><b>' + U.esc(n.title) + '</b>' +
          '<p class="muted small">' + U.esc(n.text) + '</p><span class="muted small">' + U.relTime(n.date) + '</span></div>';
      }).join('') : '<p class="muted small">Nothing yet.</p>') +
    '          </div>' +
    '        </div>' +
    '        <div class="avatar" title="' + U.esc(user.name) + '">' + U.esc(user.name.slice(0, 1).toUpperCase()) + '</div>' +
    '      </div>' +
    '    </header>' +
    '  </div>' +

    '    <main class="hub-content" id="hub-content">' + pendingBannerHtml() + inner + '</main>' +
    '  </div>' +

    '  <nav class="hub-bottom">' +
    ['overview', 'accounts', 'rewards', 'buy', 'settings'].map(function (id) {
      var n = NAV_ITEMS.filter(function (x) { return x.id === id; })[0];
      return '<a href="#/dashboard/' + id + '" class="hub-link' + (view.tab === id ? ' on' : '') + '">' +
        U.icon(n.icon, 20) + '<span>' + n.label + '</span></a>';
    }).join('') +
    '  </nav>' +
    '</div>';
  }

  function bindShell(root) {
    var user = S.currentUser();

    var sw = root.querySelector('#account-switcher');
    if (sw) sw.addEventListener('change', function () {
      view.accountId = sw.value;
      render();
    });

    var themeBtn = root.querySelector('#theme-btn');
    if (themeBtn) themeBtn.addEventListener('click', function () {
      var next = S.getTheme() === 'light' ? 'dark' : 'light';
      S.setTheme(next);
      document.documentElement.setAttribute('data-theme', next);
      render();
    });

    var curBtn = root.querySelector('#currency-btn');
    if (curBtn) curBtn.addEventListener('click', function () {
      S.setCurrency(S.getCurrency() === 'USD' ? 'UGX' : 'USD');
      render();
    });

    var bellBtn = root.querySelector('#bell-btn');
    var bellMenu = root.querySelector('#bell-menu');
    if (bellBtn && bellMenu) {
      bellBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        bellMenu.hidden = !bellMenu.hidden;
        if (!bellMenu.hidden) {
          S.markNotificationsRead(user.id);
          // Clear the unread dot in place; re-rendering here would snap the panel shut.
          var dot = bellBtn.querySelector('.bell-dot');
          if (dot) dot.remove();
        }
      });
      bellMenu.addEventListener('click', function (e) { e.stopPropagation(); });
      // Click anywhere else, or press Esc, to dismiss. Bound once per page load.
      if (!bindShell.dismissBound) {
        bindShell.dismissBound = true;
        document.addEventListener('click', function () {
          var m = document.getElementById('bell-menu');
          if (m) m.hidden = true;
        });
        document.addEventListener('keydown', function (e) {
          if (e.key !== 'Escape') return;
          var m = document.getElementById('bell-menu');
          if (m) m.hidden = true;
        });
      }
    }

    var pv = root.querySelector('#pending-view');
    if (pv) pv.addEventListener('click', function () { showPending(S.pendingChallenges()); });

    var out = root.querySelector('#hub-logout');
    if (out) out.addEventListener('click', async function (e) {
      e.preventDefault();
      await S.logout();            // flushes pending changes, then signs out of Firebase
      U.toast('Logged out.');
      location.hash = '#/';
    });
  }

  /* ============================== overview ============================== */

  function overviewHtml() {
    var user = S.currentUser();
    var acc = currentAccount();
    if (!acc) return emptyStateHtml();
    var m = S.computeMetrics(acc);
    var p = m.program;

    var phaseSteps = p.phases === 0
      ? [{ label: 'CashIn account', done: true, on: true }]
      : p.phases === 1
        ? [{ label: 'Phase 1', done: acc.status !== 'phase1', on: acc.status === 'phase1' }, { label: 'CashIn account', done: acc.status === 'live' || acc.status === 'passed', on: acc.status === 'live' }]
        : [
            { label: 'Phase 1', done: acc.status !== 'phase1', on: acc.status === 'phase1' },
            { label: 'Phase 2', done: acc.status === 'live' || acc.status === 'passed', on: acc.status === 'phase2' },
            { label: 'CashIn account', done: acc.status === 'live', on: acc.status === 'live' }
          ];

    var nextReward = nextRewardText(acc);

    return '' +
    (acc.status === 'breached' ? breachBanner(acc) : '') +
    (acc.status === 'passed' ? passedBanner(acc) : '') +

    '<div class="kpi-grid">' +
    kpiCard('Balance', m.balance, 'balance', '') +
    kpiCard('Equity', m.equity, 'equity', 'Balance + floating P/L') +
    kpiCard('Net P/L', m.netPnl, 'net', 'Since start') +
    kpiCard('Today P/L', m.todayPnl, 'today', 'Server day') +
    '</div>' +

    '<div class="hub-grid">' +
    /* phase tracker */
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Progress</h3>' + U.chip(acc.status) + U.demoBadge() + '</div>' +
    '    <div class="phase-track">' +
    phaseSteps.map(function (s, i) {
      return '<div class="phase-step' + (s.done ? ' done' : '') + (s.on ? ' on' : '') + '">' +
        '<div class="phase-dot">' + (s.done ? '✓' : i + 1) + '</div><span>' + s.label + '</span></div>' +
        (i < phaseSteps.length - 1 ? '<div class="phase-line' + (s.done ? ' done' : '') + '"></div>' : '');
    }).join('') +
    '    </div>' +
    '    <div class="ring-row">' +
    '      <div class="ring-box">' + U.ringSvg((m.progressPct || 0) / 100, {
          size: 140, stroke: 12,
          center: '<text x="70" y="64" text-anchor="middle" font-size="22" font-weight="700" fill="var(--text)" font-family="JetBrains Mono, monospace">' +
            (m.progressPct == null ? '—' : Math.round(m.progressPct) + '%') + '</text>' +
            '<text x="70" y="82" text-anchor="middle" font-size="10" fill="var(--text-soft)">to target</text>'
        }) + '</div>' +
    '      <div class="ring-facts">' +
    '        <div class="fact"><span class="muted">Profit target</span><b class="mono">' +
          (m.targetCash ? U.fmtMoney(m.targetCash) + ' (' + m.targetPct + '%)' : 'None') + '</b></div>' +
    '        <div class="fact"><span class="muted">Days traded</span><b class="mono">' + m.daysTraded + ' / ' + m.minDays + '</b></div>' +
    '        <div class="fact"><span class="muted">Next reward</span><b class="mono">' + nextReward + '</b></div>' +
    '        <div class="fact"><span class="muted">Reward share</span><b class="mono">' +
          (p.rewardShare.base === p.rewardShare.max ? p.rewardShare.base + '%' : p.rewardShare.base + '–' + p.rewardShare.max + '%') + '</b></div>' +
    '      </div>' +
    '    </div>' +
    '  </section>' +

    /* loss meters */
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Risk meters</h3><span class="muted small">Alerts at 80% and 90%</span></div>' +
    '    <div class="meter-block">' +
    '      <div class="meter-label"><b>Daily loss limit</b><span class="mono muted">' +
          (p.dailyLossLimit ? p.dailyLossLimit + '% · ' + U.fmtMoney(acc.initialBalance * p.dailyLossLimit / 100) : 'Not applicable') + '</span></div>' +
    (p.dailyLossLimit
      ? U.meterSvg(m.dailyUsed, { note: 'floor ' + U.fmtMoney(m.dailyFloor) })
      : '<p class="muted small">Instant has no daily loss limit.</p>') +
    '    </div>' +
    '    <div class="meter-block">' +
    '      <div class="meter-label"><b>Max loss limit</b><span class="mono muted">' +
          p.maxLoss.value + '% ' + p.maxLoss.type + ' · ' + U.fmtMoney(acc.initialBalance * p.maxLoss.value / 100) + '</span></div>' +
    U.meterSvg(m.maxUsed, {
      note: p.maxLoss.type === 'trailing'
        ? 'trailing floor ' + U.fmtMoney(m.maxFloor)
        : 'floor ' + U.fmtMoney(m.maxFloor)
    }) +
    '    </div>' +
    '    <p class="muted small">Max open risk 3% of balance — total stop-loss exposure of all open positions.</p>' +
    '  </section>' +

    /* equity curve */
    '  <section class="card panel panel--wide">' +
    '    <div class="panel-head"><h3>Equity curve</h3>' +
    '      <div class="pill-row pill-row--sm" id="range-pills">' +
    ['1D', '1W', '1M', 'All'].map(function (r) {
      return '<button class="pill pill--sm' + (view.chartRange === r ? ' pill--on' : '') + '" data-range="' + r + '">' + r + '</button>';
    }).join('') +
    '      </div></div>' +
    '    <div id="chart-box">' + chartHtml(acc) + '</div>' +
    '  </section>' +

    /* recent trades */
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Recent trades</h3>' + (m.live ? '' : U.demoBadge()) + '</div>' +
    tradesTable(m.trades.slice(0, 6)) +
    '  </section>' +

    /* open positions (live accounts only) */
    (m.live
      ? '  <section class="card panel">' +
        '    <div class="panel-head"><h3>Open positions</h3><span class="muted small">' + m.positions.length + ' open</span></div>' +
        positionsTable(m.positions) +
        '  </section>'
      : '') +

    /* rule checklist */
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Rule checklist</h3></div>' +
    '<ul class="tick-list rules-list">' +
    S.ruleChecklist(acc).map(function (r) {
      return '<li class="' + (r.ok ? 'ok' : 'cross') + '">' + U.icon(r.ok ? 'check' : 'cross', 17) +
        '<div><b>' + U.esc(r.label) + '</b><br><span class="muted small">' + U.esc(r.detail) + '</span></div></li>';
    }).join('') +
    '    </ul>' +
    '  </section>' +

    /* announcements */
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Announcements</h3></div>' +
    D.ANNOUNCEMENTS.map(function (a) {
      return '<div class="announce"><b>' + U.esc(a.title) + '</b><p class="muted small">' + U.esc(a.text) + '</p>' +
        '<span class="muted small">' + U.esc(a.date) + '</span></div>';
    }).join('') +
    '  </section>' +
    '</div>';
  }

  function kpiCard(label, value, key, note) {
    var shown = key === 'plain' ? Number(value).toFixed(1) + '%' : U.fmtMoney(value);
    return '<div class="card kpi">' +
      '<span class="muted small">' + label + '</span>' +
      '<b class="mono kpi-value" data-count="' + value + '" data-kind="' + key + '">' + shown + '</b>' +
      '<span class="kpi-note ' + (key === 'net' || key === 'today' ? (value >= 0 ? 'up' : 'down') : '') + '">' +
      (key === 'net' || key === 'today' ? U.fmtSigned(value) : (note || '')) + '</span>' +
      '</div>';
  }

  function breachBanner(acc) {
    return '<div class="banner banner--bad">' + U.icon('alert', 22) +
      '<div><b>Account breached.</b> This ' + D.PROGRAMS[acc.program].name + ' account broke a rule. ' +
      'You can reset it for ' + D.PROGRAMS[acc.program].resetPct + '% of the fee.' +
      '</div><a class="btn btn-sm btn-ink" href="#/dashboard/buy">Reset Account</a></div>';
  }

  function passedBanner(acc) {
    return '<div class="banner banner--ok celebrate">' + U.icon('trophy', 22) +
      '<div><b>Phase passed. Nice work.</b> Your discipline hit the target inside the risk rules. ' +
      'Get your CashIn account when you are ready.' +
      '</div><a class="btn btn-sm btn-primary" href="#/dashboard/buy">Get CashIn account</a></div>';
  }

  function nextRewardText(acc) {
    if (acc.status !== 'live') return 'After going live';
    var p = D.PROGRAMS[acc.program];
    if (p.id === 'instant') return 'On demand';
    var base = acc.lastRewardAt ? new Date(acc.lastRewardAt) : new Date(acc.startDate);
    var d = new Date(base.getTime() + p.rewardCycleDays * 864e5);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  function chartHtml(acc) {
    var pts = S.equitySeries(acc, view.chartRange);
    var m = S.computeMetrics(acc);
    return U.lineChart(pts, {
      lines: [
        { v: m.targetCash ? acc.initialBalance + m.targetCash : null, label: 'Target', color: 'var(--accent)' },
        { v: m.maxFloor, label: 'Max-loss floor', color: 'var(--bad)' }
      ]
    });
  }

  function tradesTable(trades) {
    if (!trades.length) return '<p class="muted small">No trades yet.</p>';
    return '<div class="table-scroll"><table class="data-table">' +
      '<thead><tr><th>Symbol</th><th>Side</th><th>Lots</th><th>Closed</th><th class="right">P/L</th></tr></thead><tbody>' +
      trades.map(function (t) {
        return '<tr><td class="mono">' + U.esc(t.symbol) + '</td>' +
          '<td><span class="side side--' + t.side + '">' + t.side + '</span></td>' +
          '<td class="mono">' + t.lots.toFixed(2) + '</td>' +
          '<td class="muted small">' + U.relTime(t.closeTime) + '</td>' +
          '<td class="mono right ' + (t.pnl >= 0 ? 'up' : 'down') + '">' + U.fmtSigned(t.pnl) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function positionsTable(list) {
    if (!list.length) return '<p class="muted small">No open positions.</p>';
    return '<div class="table-scroll"><table class="data-table">' +
      '<thead><tr><th>Symbol</th><th>Side</th><th>Lots</th><th>Open price</th><th>SL / TP</th><th>Opened</th></tr></thead><tbody>' +
      list.map(function (p) {
        return '<tr><td class="mono">' + U.esc(p.symbol) + '</td>' +
          '<td><span class="side side--' + p.side + '">' + p.side + '</span></td>' +
          '<td class="mono">' + p.lots.toFixed(2) + '</td>' +
          '<td class="mono">' + p.openPrice + '</td>' +
          '<td class="mono muted small">' + (p.sl || '—') + ' / ' + (p.tp || '—') + '</td>' +
          '<td class="muted small">' + U.relTime(p.openTime) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function emptyStateHtml() {
    return '<div class="card empty-state">' + U.icon('wallet', 42, 'accent-icon') +
      '<h2>No accounts yet</h2>' +
      '<p class="muted">Choose a program and size to get your first CashIn evaluation account. ' +
      'Use code LAUNCH20 for 20% off your first purchase on Lite, Prime and Rapid.</p>' +
      '<a class="btn btn-primary" href="#/dashboard/buy">' + D.BUTTONS.chooseProgram + '</a></div>';
  }

  /* ============================== accounts ============================== */

  function accountsHtml() {
    var accs = activeAccounts();
    if (!accs.length) return emptyStateHtml();

    if (view.detailOpen) {
      var acc = S.getAccount(view.accountId);
      if (acc) return accountDetailHtml(acc);
    }

    return '' +
    '<div class="panel-head"><h2>Accounts</h2>' + U.demoBadge() + '</div>' +
    '<div class="accounts-grid">' +
    accs.map(function (a) {
      var m = S.computeMetrics(a);
      return '<button class="card account-card" data-acc="' + a.id + '">' +
        '<div class="panel-head">' + U.chip(a.status) + '<span class="muted small">' + U.esc(D.PROGRAMS[a.program].name) + '</span></div>' +
        '<div class="account-size mono">$' + a.size.toLocaleString('en-US') + '</div>' +
        '<div class="account-row"><span class="muted">Balance</span><b class="mono">' + U.fmtMoney(m.balance) + '</b></div>' +
        '<div class="account-row"><span class="muted">Net P/L</span><b class="mono ' + (m.netPnl >= 0 ? 'up' : 'down') + '">' + U.fmtSigned(m.netPnl) + '</b></div>' +
        '<div class="account-row"><span class="muted">Win rate</span><b class="mono">' + m.winRate.toFixed(1) + '%</b></div>' +
        '</button>';
    }).join('') +
    '</div>';
  }

  function accountDetailHtml(acc) {
    var m = S.computeMetrics(acc);
    var tabs = ['summary', 'trades', 'analytics', 'rules', 'credentials', 'timeline'];
    var body = '';

    if (view.accTab === 'summary') {
      body = '' +
        '<div class="kpi-grid kpi-grid--4">' +
        kpiCard('Balance', m.balance, 'balance', '') +
        kpiCard('Equity', m.equity, 'equity', '') +
        kpiCard('Net P/L', m.netPnl, 'net', '') +
        kpiCard('Win rate', m.winRate, 'plain', m.trades.length + ' trades') +
        '</div>' +
        '<div class="hub-grid">' +
        '  <section class="card panel panel--wide"><div class="panel-head"><h3>Equity curve</h3>' +
        '    <div class="pill-row pill-row--sm" id="range-pills">' +
        ['1D', '1W', '1M', 'All'].map(function (r) {
          return '<button class="pill pill--sm' + (view.chartRange === r ? ' pill--on' : '') + '" data-range="' + r + '">' + r + '</button>';
        }).join('') + '</div></div>' +
        '    <div id="chart-box">' + chartHtml(acc) + '</div></section>' +
        '  <section class="card panel"><div class="panel-head"><h3>Details</h3></div>' +
        '    <dl class="summary-list">' +
        '      <div><dt>Program</dt><dd>' + D.PROGRAMS[acc.program].name + '</dd></div>' +
        '      <div><dt>Initial balance</dt><dd class="mono">' + U.fmtMoney(acc.initialBalance, { currency: 'USD' }) + '</dd></div>' +
        '      <div><dt>Started</dt><dd>' + U.fmtDate(acc.startDate) + '</dd></div>' +
        '      <div><dt>Days traded</dt><dd class="mono">' + m.daysTraded + '</dd></div>' +
        '      <div><dt>Rewards taken</dt><dd class="mono">' + (acc.rewardsTaken || 0) + '</dd></div>' +
        '      <div><dt>Max loss floor</dt><dd class="mono">' + U.fmtMoney(m.maxFloor) + '</dd></div>' +
        '    </dl></section>' +
        '</div>';
    } else if (view.accTab === 'trades') {
      body = '<section class="card panel">' + tradesTable(m.trades) + '</section>';
    } else if (view.accTab === 'analytics') {
      var wins = m.trades.filter(function (t) { return t.pnl > 0; });
      var losses = m.trades.filter(function (t) { return t.pnl <= 0; });
      var grossWin = wins.reduce(function (s, t) { return s + t.pnl; }, 0);
      var grossLoss = Math.abs(losses.reduce(function (s, t) { return s + t.pnl; }, 0));
      var profitFactor = grossLoss ? (grossWin / grossLoss) : Infinity;
      var avgR = m.trades.length ? m.trades.reduce(function (s, t) { return s + t.r; }, 0) / m.trades.length : 0;

      // best-day share + max drawdown
      var days = {};
      m.trades.forEach(function (t) {
        var d = new Date(t.closeTime).toISOString().slice(0, 10);
        days[d] = (days[d] || 0) + t.pnl;
      });
      var bestDay = Math.max.apply(null, [0].concat(Object.keys(days).map(function (k) { return days[k]; })));
      var cum = acc.initialBalance, peak = acc.initialBalance, maxDD = 0;
      m.trades.forEach(function (t) {
        cum += t.pnl;
        peak = Math.max(peak, cum);
        maxDD = Math.max(maxDD, peak - cum);
      });

      body = '' +
        '<div class="kpi-grid kpi-grid--4">' +
        kpiCard('Win rate', m.winRate, 'plain', wins.length + ' wins · ' + losses.length + ' losses') +
        '<div class="card kpi"><span class="muted small">Profit factor</span><b class="mono kpi-value">' +
        (profitFactor === Infinity ? '∞' : profitFactor.toFixed(2)) + '</b><span class="kpi-note">Gross win / gross loss</span></div>' +
        '<div class="card kpi"><span class="muted small">Average R</span><b class="mono kpi-value">' + avgR.toFixed(2) + 'R</b><span class="kpi-note">Per trade</span></div>' +
        '<div class="card kpi"><span class="muted small">Max drawdown</span><b class="mono kpi-value">' + U.fmtMoney(S.round2(maxDD)) + '</b><span class="kpi-note">Peak to trough</span></div>' +
        '</div>' +
        '<div class="hub-grid">' +
        '  <section class="card panel panel--wide"><div class="panel-head"><h3>Trading calendar</h3>' + U.demoBadge() + '</div>' +
        U.heatmap(m.trades) + '</section>' +
        '  <section class="card panel"><div class="panel-head"><h3>Best-day share</h3></div>' +
        '    <div class="ring-box center">' + U.ringSvg(bestDay / Math.max(1, grossWin), {
            size: 130, stroke: 11,
            center: '<text x="65" y="60" text-anchor="middle" font-size="19" font-weight="700" fill="var(--text)" font-family="JetBrains Mono, monospace">' +
              (grossWin ? (bestDay / grossWin * 100).toFixed(0) : 0) + '%</text>' +
              '<text x="65" y="78" text-anchor="middle" font-size="9.5" fill="var(--text-soft)">of total profit</text>'
          }) + '</div>' +
        '    <p class="muted small center">Instant rule: best single day must be 35% or less of total profit.</p></section>' +
        '</div>';
    } else if (view.accTab === 'rules') {
      var p = m.program;
      body = '<section class="card panel"><div class="panel-head"><h3>Rules — ' + p.name + '</h3></div>' +
        '<dl class="summary-list">' +
        '<div><dt>Phases</dt><dd class="mono">' + (p.phases || 'None') + '</dd></div>' +
        '<div><dt>Profit target</dt><dd class="mono">' + (p.profitTargets.length ? p.profitTargets.join('% then ') + '%' : 'None') + '</dd></div>' +
        '<div><dt>Daily loss limit</dt><dd class="mono">' + (p.dailyLossLimit ? p.dailyLossLimit + '%' : 'None') + '</dd></div>' +
        '<div><dt>Max loss limit</dt><dd class="mono">' + p.maxLoss.value + '% ' + p.maxLoss.type + '</dd></div>' +
        '<div><dt>Min trading days</dt><dd class="mono">' + (p.id === 'instant' ? 'None (5 before first reward)' : p.minDays.join(', ')) + '</dd></div>' +
        '<div><dt>Max open risk</dt><dd class="mono">3%</dd></div>' +
        '<div><dt>News trading</dt><dd>Allowed</dd></div>' +
        '<div><dt>Reward share</dt><dd class="mono">' + p.rewardShare.base + '–' + p.rewardShare.max + '%</dd></div>' +
        '<div><dt>Fee refund</dt><dd>' + p.feeRefund + '</dd></div>' +
        '<div><dt>Reset</dt><dd class="mono">' + p.resetPct + '% of fee</dd></div>' +
        '</dl>' +
        '<h4 class="mt-2">Rule engine</h4><ul class="tick-list rules-list">' +
        Object.keys(D.RULE_ENGINE).map(function (k) {
          return '<li class="ok">' + U.icon('check', 16) + '<div><span class="muted small">' + U.esc(D.RULE_ENGINE[k]) + '</span></div></li>';
        }).join('') + '</ul></section>';
    } else if (view.accTab === 'credentials') {
      var ca = S.getChallengeAccount(acc.challengeId || acc.id);
      if (!ca) {
        body = '<section class="card panel"><div class="panel-head"><h3>Credentials</h3>' + U.demoBadge() + '</div>' +
          '<p class="muted">No trading credentials have been issued for this account yet. They appear here once the admin approves the order.</p></section>';
      } else {
        var cr = ca.credentials || {};
        body = '<section class="card panel"><div class="panel-head"><h3>Credentials</h3>' + U.chip(ca.status) + '</div>' +
          '<dl class="summary-list">' +
          '<div><dt>Username</dt><dd class="mono">' + U.esc(cr.username) + '</dd></div>' +
          '<div><dt>Login ID</dt><dd class="mono">' + U.esc(cr.loginId) + '</dd></div>' +
          '<div><dt>Account number</dt><dd class="mono">' + U.esc(cr.accountNumber) + '</dd></div>' +
          '<div><dt>Server</dt><dd class="mono">' + U.esc(cr.server) + '</dd></div>' +
          '<div><dt>Password</dt><dd class="mono"><span id="cred-pw" data-pw="' + U.esc(cr.password) + '">••••••••</span> ' +
          '<button class="btn btn-ghost btn-sm" id="pw-toggle">Show</button> ' +
          '<button class="btn btn-ghost btn-sm" id="pw-copy">Copy</button></dd></div>' +
          '<div><dt>Initial balance</dt><dd class="mono">' + U.fmtMoney(ca.initialBalance, { currency: 'USD' }) + '</dd></div>' +
          '<div><dt>Current balance</dt><dd class="mono">' + U.fmtMoney(ca.currentBalance, { currency: 'USD' }) + '</dd></div>' +
          '</dl>' +
          '<p class="muted small">Temporary: the password is shown here until email delivery is set up.</p></section>';
      }
    } else if (view.accTab === 'timeline') {
      var events = [
        { date: acc.startDate, title: 'Account created', text: D.PROGRAMS[acc.program].name + ' · $' + acc.size.toLocaleString('en-US') + ' evaluation started.' }
      ];
      if (acc.couponUsed) events.push({ date: acc.startDate, title: 'Coupon applied', text: acc.couponUsed + ' discount at checkout.' });
      S.rewardsFor(acc.id).forEach(function (r) {
        events.push({ date: r.date, title: 'Reward ' + r.status.toLowerCase(), text: U.fmtMoney(r.amount, { currency: 'USD' }) + ' · ' + r.method + (r.note ? ' · ' + r.note : '') });
      });
      events.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
      body = '<section class="card panel"><div class="panel-head"><h3>Timeline</h3></div>' +
        '<div class="timeline">' + events.map(function (e) {
          return '<div class="tl-item"><div class="tl-dot"></div><div><b>' + U.esc(e.title) + '</b>' +
            '<p class="muted small">' + U.esc(e.text) + '</p><span class="muted small">' + U.fmtDate(e.date) + '</span></div></div>';
        }).join('') + '</div></section>';
    }

    return '' +
    '<button class="btn btn-ghost btn-sm" id="back-accounts">← All accounts</button>' +
    '<div class="panel-head mt-1"><h2>' + D.PROGRAMS[acc.program].name + ' · $' + acc.size.toLocaleString('en-US') + '</h2>' +
    U.chip(acc.status) + U.demoBadge() + '</div>' +
    '<div class="pill-row acc-tabs">' +
    tabs.map(function (t) {
      return '<button class="pill pill--sm' + (view.accTab === t ? ' pill--on' : '') + '" data-acctab="' + t + '">' +
        t.charAt(0).toUpperCase() + t.slice(1) + '</button>';
    }).join('') +
    '</div>' + body;
  }

  /* ============================== rewards ============================== */

  function rewardsHtml() {
    var user = S.currentUser();
    var acc = currentAccount();
    if (!acc) return emptyStateHtml();
    var el = S.rewardEligibility(acc, user);
    var history = S.rewardsFor(acc.id);

    return '' +
    '<div class="panel-head"><h2>Rewards</h2>' + U.demoBadge() + '</div>' +
    (user.kyc.status !== 'verified'
      ? '<div class="banner banner--warn">' + U.icon('alert', 20) + '<div><b>KYC required before the first reward.</b> ' +
        U.esc(D.REWARDS.kycRequired) + '</div>' +
        '<button class="btn btn-sm btn-ink" id="kyc-btn">' +
        (user.kyc.status === 'pending' ? 'Under review' : 'Upload KYC') + '</button></div>'
      : '<div class="banner banner--ok">' + U.icon('check', 20) + '<div><b>KYC verified.</b> Payout name must match your payout method.</div></div>') +

    '<div class="hub-grid">' +
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Eligibility</h3>' + U.chip(el.eligible ? 'Approved' : 'Under review') + '</div>' +
    '    <ul class="tick-list rules-list">' +
    el.items.map(function (i) {
      return '<li class="' + (i.ok ? 'ok' : 'cross') + '">' + U.icon(i.ok ? 'check' : 'cross', 17) +
        '<div><b>' + U.esc(i.label) + '</b><br><span class="muted small">' + U.esc(i.detail) + '</span></div></li>';
    }).join('') +
    '    </ul>' +
    '    <p class="muted small">' + U.esc(D.REWARDS.definition) + '</p>' +
    '    <p class="muted small">' + U.esc(D.REWARDS.scaling) + '</p>' +
    '  </section>' +

    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Estimate</h3></div>' +
    '    <div class="calc-big mono">' + U.fmtMoney(el.estimate, { currency: 'USD' }) + '</div>' +
    '    <dl class="summary-list">' +
    '      <div><dt>Accrued since last reward</dt><dd class="mono">' + U.fmtMoney(el.accrued, { currency: 'USD' }) + '</dd></div>' +
    '      <div><dt>Your share</dt><dd class="mono">' + el.share + '%</dd></div>' +
    '      <div><dt>Minimum request</dt><dd class="mono">$50</dd></div>' +
    '      <div><dt>Target payment time</dt><dd>' + U.esc(D.REWARDS.targetTime) + '</dd></div>' +
    '    </dl>' +
    '    <label class="field"><span>Payout method</span><select id="reward-method">' +
    D.REWARDS.methods.map(function (mm) { return '<option>' + mm + '</option>'; }).join('') +
    '    </select></label>' +
    '    <button class="btn btn-primary btn-block" id="request-reward"' + (el.eligible ? '' : ' disabled') + '>' +
    D.BUTTONS.requestReward + '</button>' +
    (el.eligible ? '' : '<p class="muted small center">Complete every eligibility check to unlock.</p>') +
    '    <p class="muted small">Instant protections: ' + U.esc(D.REWARDS.instantProtections.join(' ')) + '</p>' +
    '  </section>' +

    '  <section class="card panel panel--wide">' +
    '    <div class="panel-head"><h3>History</h3></div>' +
    (history.length
      ? '<div class="table-scroll"><table class="data-table"><thead><tr>' +
        '<th>Date</th><th>Amount</th><th>Share</th><th>Method</th><th>Status</th><th>Note</th>' +
        '</tr></thead><tbody>' +
        history.map(function (r) {
          return '<tr><td>' + U.fmtDate(r.date) + '</td>' +
            '<td class="mono">' + U.fmtMoney(r.amount, { currency: 'USD' }) + '</td>' +
            '<td class="mono">' + r.share + '%</td><td>' + U.esc(r.method) + '</td>' +
            '<td>' + U.chip(r.status) + '</td><td class="muted small">' + U.esc(r.note || '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="muted">No reward requests yet.</p>') +
    '  </section>' +
    '</div>';
  }

  /* ============================== buy / reset ============================== */

  function buyHtml() {
    var accs = activeAccounts();
    var breached = accs.filter(function (a) { return a.status === 'breached'; });

    return '' +
    '<div class="panel-head"><h2>Buy or Reset</h2></div>' +
    (breached.length
      ? '<div class="banner banner--warn">' + U.icon('alert', 20) +
        '<div><b>Reset available.</b> ' + breached.map(function (a) {
          return D.PROGRAMS[a.program].name + ' $' + a.size.toLocaleString('en-US') + ' can be reset for ' +
            U.fmtMoney(S.round2(S.priceOf(a.program, a.size) * D.PROGRAMS[a.program].resetPct / 100), { currency: 'USD' }) +
            ' (' + D.PROGRAMS[a.program].resetPct + '% of fee)';
        }).join(' · ') + '</div></div>'
      : '') +
    '<p class="muted">One-time fees. Use code <b>LAUNCH20</b> for 20% off your first purchase on Lite, Prime and Rapid.</p>' +
    window.CI_HOME.configuratorHtml('dash', { coupon: true, methods: true, buyLabel: 'Continue to payment' }) +
    '<section class="card panel mt-2"><div class="panel-head"><h3>How payment works</h3></div>' +
    '<p class="muted small">Submitting an order sends it for approval. The account is created once the payment is approved. ' +
    'At launch, collections run through MarzPay (MTN and Airtel), USDT TRC20, card and PayPal (brief §12).</p></section>';
  }

  /* ============================== billing ============================== */

  function billingHtml() {
    var user = S.currentUser();
    var pays = S.paymentsFor(user.id);
    return '' +
    '<div class="panel-head"><h2>Billing</h2>' + U.demoBadge() + '</div>' +
    (pays.length
      ? '<div class="table-scroll"><table class="data-table"><thead><tr>' +
        '<th>Date</th><th>Item</th><th>Method</th><th>Coupon</th><th class="right">Total</th><th>Status</th><th></th>' +
        '</tr></thead><tbody>' +
        pays.map(function (p) {
          var total = p.kind === 'reset'
            ? S.round2(p.fee * D.PROGRAMS[p.program].resetPct / 100)
            : S.round2(p.fee - (p.discount || 0));
          return '<tr><td>' + U.fmtDate(p.date) + '</td>' +
            '<td>' + D.PROGRAMS[p.program].name + ' · $' + p.size.toLocaleString('en-US') +
            (p.kind === 'reset' ? ' · Reset' : '') + '</td>' +
            '<td>' + U.esc((D.PAY_METHODS.filter(function (m) { return m.id === p.method; })[0] || { name: p.method }).name) + '</td>' +
            '<td class="mono">' + U.esc(p.coupon || '—') + '</td>' +
            '<td class="mono right">' + U.fmtMoney(total, { currency: 'USD' }) + '</td>' +
            '<td>' + U.chip(p.status || 'Paid') + '</td>' +
            '<td class="right"><button class="btn btn-ghost btn-sm invoice-btn" data-pay="' + p.id + '">Invoice</button></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="card empty-state"><p class="muted">No payments yet.</p><a class="btn btn-primary" href="#/dashboard/buy">' + D.BUTTONS.chooseProgram + '</a></div>') +
    '<p class="muted small mt-2">Invoices open a printable summary (use your browser’s “Save as PDF”).</p>';
  }

  /* ============================== partners ============================== */

  function partnersHtml() {
    var user = S.currentUser();
    var refCode = user.id.slice(-6).toUpperCase();
    var link = 'https://cashinfx.com/?ref=' + refCode;
    return '' +
    '<div class="panel-head"><h2>Partners</h2>' + U.demoBadge() + '</div>' +
    '<div class="hub-grid">' +
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Your referral link</h3></div>' +
    '    <div class="copy-row"><code class="mono" id="ref-link">' + link + '</code>' +
    '      <button class="btn btn-ghost btn-sm" id="copy-ref">' + U.icon('copy', 16) + ' Copy</button></div>' +
    '    <div class="qr-box" title="Demo QR pattern">' + qrSvg(link) + '<span class="muted small">QR (demo)</span></div>' +
    '    <p class="muted small">' + U.esc(D.PARTNER.teaser) + ' ' + U.esc(D.PARTNER.teaserSub) + '</p>' +
    '  </section>' +
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Performance</h3></div>' +
    '    <div class="kpi-grid kpi-grid--2">' +
    '      <div class="card kpi"><span class="muted small">Clicks</span><b class="mono kpi-value">1,284</b><span class="kpi-note">Last 30 days</span></div>' +
    '      <div class="card kpi"><span class="muted small">Signups</span><b class="mono kpi-value">96</b><span class="kpi-note">7.5% conversion</span></div>' +
    '      <div class="card kpi"><span class="muted small">Sales</span><b class="mono kpi-value">23</b><span class="kpi-note">This month</span></div>' +
    '      <div class="card kpi"><span class="muted small">Commission</span><b class="mono kpi-value">$184</b><span class="kpi-note">' + D.PARTNER.commissionPct + '% rate</span></div>' +
    '    </div>' +
    '    <button class="btn btn-primary btn-block mt-1" id="partner-payout">Request payout</button>' +
    '    <p class="muted small">' + D.PARTNER.commissionPctHigh + '% commission above ' + D.PARTNER.highThreshold + ' sales a month.</p>' +
    '  </section>' +
    '</div>';
  }

  /* Simple deterministic QR-looking demo pattern (clearly labelled). */
  function qrSvg(seedStr) {
    var cells = '', n = 21, s = 6;
    var h = 0;
    for (var i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
    function rnd() { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var finder = (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
        var on = finder ? ((x % 6 === 0 || y % 6 === 0) ? 1 : (x > 1 && x < 5 && y > 1 && y < 5 ? 1 : (x > n - 6 && x < n - 2 && y > 1 && y < 5 ? 1 : (x > 1 && x < 5 && y > n - 6 && y < n - 2 ? 1 : 0)))) : (rnd() > 0.5 ? 1 : 0);
        if (on) cells += '<rect x="' + x * s + '" y="' + y * s + '" width="' + s + '" height="' + s + '" fill="var(--text)"/>';
      }
    }
    return '<svg width="' + n * s + '" height="' + n * s + '" viewBox="0 0 ' + n * s + ' ' + n * s + '">' + cells + '</svg>';
  }

  /* ============================== leaderboard ============================== */

  function leaderboardHtml() {
    return '' +
    '<div class="panel-head"><h2>Leaderboard</h2></div>' +
    '<p class="muted">Top 20 by monthly percent gain. Opt-in and anonymized — toggle in Settings.</p>' +
    '<div class="card empty-state"><p class="muted">No leaderboard data yet.</p></div>';
  }

  /* ============================== support ============================== */

  function supportHtml() {
    var user = S.currentUser();
    var tickets = S.ticketsFor(user.id);
    return '' +
    '<div class="panel-head"><h2>Support</h2></div>' +
    '<div class="hub-grid">' +
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Open a ticket</h3></div>' +
    '    <form class="form" id="ticket-form">' +
    '      <label class="field"><span>Subject</span><input name="subject" required placeholder="How can we help?"></label>' +
    '      <label class="field"><span>Message</span><textarea name="message" rows="4" placeholder="Describe the issue"></textarea></label>' +
    '      <button class="btn btn-primary btn-block" type="submit">Send ticket</button>' +
    '    </form>' +
    '    <a class="btn btn-ghost btn-block mt-1" href="https://wa.me/" target="_blank" rel="noopener">Chat on WhatsApp</a>' +
    '  </section>' +
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>FAQ search</h3></div>' +
    '    <label class="field"><input id="faq-search" placeholder="Search questions…"></label>' +
    '    <div class="accordion" id="faq-list">' +
    D.FAQ.map(function (f) {
      return '<details class="acc-item"><summary>' + U.esc(f.q) + '</summary><p class="muted small">' + U.esc(f.a) + '</p></details>';
    }).join('') +
    '    </div>' +
    '  </section>' +
    '  <section class="card panel panel--wide">' +
    '    <div class="panel-head"><h3>Your tickets</h3></div>' +
    (tickets.length
      ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Date</th><th>Subject</th><th>Status</th></tr></thead><tbody>' +
        tickets.map(function (t) {
          return '<tr><td>' + U.fmtDate(t.date) + '</td><td>' + U.esc(t.subject) + '</td><td>' + U.chip(t.status) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="muted">No tickets yet.</p>') +
    '  </section>' +
    '</div>';
  }

  /* ============================== settings ============================== */

  function splitName(full) {
    var parts = String(full || '').trim().split(/\s+/).filter(Boolean);
    return { first: parts[0] || '', last: parts.slice(1).join(' ') };
  }

  function settingsHtml() {
    var user = S.currentUser();
    var st = S.profileStatus(user);
    var nm = splitName(user.name);
    function todo(k) { return st.todo[k] ? ' field--todo' : ''; }
    function req(k) { return st.todo[k] ? ' <em class="req">Required</em>' : ''; }
    return '' +
    '<div class="panel-head"><h2>Settings</h2></div>' +
    '<div class="hub-grid">' +
    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Profile</h3></div>' +
    '    <form class="form" id="profile-form" novalidate>' +
    '      <div class="form-row">' +
    '        <label class="field' + todo('firstName') + '"><span>First name' + req('firstName') + '</span><input name="firstName" autocomplete="given-name" maxlength="100" value="' + U.esc(nm.first) + '"><small class="field-error" data-err="firstName"></small></label>' +
    '        <label class="field' + todo('lastName') + '"><span>Last name' + req('lastName') + '</span><input name="lastName" autocomplete="family-name" maxlength="100" value="' + U.esc(nm.last) + '"><small class="field-error" data-err="lastName"></small></label>' +
    '      </div>' +
    '      <label class="field"><span>Email</span><input name="email" type="email" value="' + U.esc(user.email) + '" readonly aria-readonly="true" title="Your email is your login and can\'t be changed here"></label>' +
    '      <label class="field' + todo('phone') + '"><span>Phone (for MoMo payouts)' + req('phone') + '</span><input name="phone" type="tel" autocomplete="tel" maxlength="30" value="' + U.esc(user.settings.phone || '') + '" placeholder="+256 …"><small class="field-error" data-err="phone"></small></label>' +
    '      <label class="field' + todo('country') + '"><span>Country' + req('country') + '</span><select name="country" autocomplete="country">' +
    '        <option value="">Select your country</option>' +
    (window.CI_COUNTRIES || []).map(function (c) {
      return '<option value="' + c[0] + '"' + (user.country === c[0] ? ' selected' : '') + '>' + U.esc(c[1]) + '</option>';
    }).join('') +
    '      </select><small class="field-error" data-err="country"></small></label>' +
    '      <label class="field' + todo('dob') + '"><span>Date of birth' + req('dob') + '</span><input name="dob" type="date" autocomplete="bday" min="1900-01-01" max="' + new Date().toISOString().slice(0, 10) + '" value="' + U.esc(user.dob || '') + '"><small class="field-error" data-err="dob"></small></label>' +
    '      <button class="btn btn-primary btn-block" type="submit">Save profile</button>' +
    '    </form>' +
    '  </section>' +

    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>KYC</h3>' + U.chip(user.kyc.status === 'verified' ? 'Approved' : user.kyc.status === 'pending' ? 'Under review' : 'Requested') + '</div>' +
    '    <p class="muted small">' + U.esc(D.REWARDS.kycRequired) + '</p>' +
    (user.kyc.fileName ? '<p class="muted small">Submitted: ' + U.esc(user.kyc.fileName) + ' · ' + U.fmtDate(user.kyc.submittedAt) + '</p>' : '') +
    '    <label class="btn btn-ghost btn-block">Upload ID + selfie<input type="file" id="kyc-file" hidden accept="image/*,.pdf"></label>' +
    '  </section>' +

    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Security</h3></div>' +
    '    <label class="check-row"><input type="checkbox" id="twofa"' + (user.settings.twoFA ? ' checked' : '') + '>' +
    '      <span>Two-factor authentication (2FA)</span></label>' +
    '    <button class="btn btn-ghost btn-block mt-1" id="pw-change">Change password</button>' +
    '    <p class="muted small">Demo build: accounts are stored in your browser only. Real auth with hashed passwords lands with the backend (brief §12).</p>' +
    '  </section>' +

    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Notifications</h3></div>' +
    ['inApp:In-app', 'email:Email', 'sms:SMS', 'whatsapp:WhatsApp'].map(function (kv) {
      var parts = kv.split(':');
      return '<label class="check-row"><input type="checkbox" data-notify="' + parts[0] + '"' +
        (user.settings.notify[parts[0]] ? ' checked' : '') + '><span>' + parts[1] + '</span></label>';
    }).join('') +
    '  </section>' +

    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Payout methods</h3></div>' +
    '    <label class="field"><span>Preferred method</span><select id="payout-method">' +
    D.REWARDS.methods.map(function (mm, i) {
      return '<option value="' + ['mtn', 'airtel', 'usdt', 'bank'][i] + '"' +
        (user.settings.payoutMethod === ['mtn', 'airtel', 'usdt', 'bank'][i] ? ' selected' : '') + '>' + mm + '</option>';
    }).join('') + '</select></label>' +
    '    <label class="field"><span>Number / address / IBAN</span><input id="payout-detail" value="' + U.esc(user.settings.payoutDetail || '') + '" placeholder="Payout details"></label>' +
    '    <button class="btn btn-primary btn-block" id="payout-save">Save payout method</button>' +
    '  </section>' +

    '  <section class="card panel">' +
    '    <div class="panel-head"><h3>Preferences</h3></div>' +
    '    <label class="field"><span>Theme</span><select id="pref-theme">' +
    '      <option value="light"' + (S.getTheme() === 'light' ? ' selected' : '') + '>Light (cream)</option>' +
    '      <option value="dark"' + (S.getTheme() === 'dark' ? ' selected' : '') + '>Dark (ink)</option>' +
    '    </select></label>' +
    '    <label class="field"><span>Display currency</span><select id="pref-currency">' +
    '      <option value="USD"' + (S.getCurrency() === 'USD' ? ' selected' : '') + '>USD</option>' +
    '      <option value="UGX"' + (S.getCurrency() === 'UGX' ? ' selected' : '') + '>UGX (display only)</option>' +
    '    </select></label>' +
    '    <label class="field"><span>Language</span><select id="pref-lang"><option>English</option></select></label>' +
    '    <label class="check-row"><input type="checkbox" id="lb-optin"' + (user.settings.leaderboardOptIn ? ' checked' : '') + '>' +
    '      <span>Show me on the leaderboard (anonymized)</span></label>' +
    '  </section>' +
    '</div>';
  }

  /* ============================== tab bindings ============================== */

  function bindTab(root) {
    var user = S.currentUser();

    // account cards → detail
    root.querySelectorAll('[data-acc]').forEach(function (b) {
      b.addEventListener('click', function () {
        view.accountId = b.dataset.acc;
        view.detailOpen = true;
        view.accTab = 'summary';
        render();
      });
    });

    var back = root.querySelector('#back-accounts');
    if (back) back.addEventListener('click', function () { view.detailOpen = false; render(); });

    root.querySelectorAll('[data-acctab]').forEach(function (b) {
      b.addEventListener('click', function () { view.accTab = b.dataset.acctab; render(); });
    });

    // chart range pills
    root.querySelectorAll('#range-pills .pill').forEach(function (b) {
      b.addEventListener('click', function () {
        view.chartRange = b.dataset.range;
        root.querySelectorAll('#range-pills .pill').forEach(function (x) { x.classList.remove('pill--on'); });
        b.classList.add('pill--on');
        var acc = currentAccount();
        var box = root.querySelector('#chart-box');
        if (acc && box) {
          box.innerHTML = chartHtml(acc);
          U.animateRings(box);
        }
      });
    });

    // credentials: show / hide / copy the issued password
    var pwT = root.querySelector('#pw-toggle'), pwS = root.querySelector('#cred-pw'), pwC = root.querySelector('#pw-copy');
    if (pwT && pwS) pwT.addEventListener('click', function () {
      var hidden = pwS.textContent.indexOf('•') === 0;
      pwS.textContent = hidden ? pwS.getAttribute('data-pw') : '••••••••';
      pwT.textContent = hidden ? 'Hide' : 'Show';
    });
    if (pwC && pwS) pwC.addEventListener('click', function () {
      var v = pwS.getAttribute('data-pw');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(function () { U.toast('Password copied.'); }, function () { U.toast('Copy failed.', 'bad'); });
      else U.toast('Copy is not available in this browser.', 'bad');
    });

    // rewards
    var kycBtn = root.querySelector('#kyc-btn');
    if (kycBtn) kycBtn.addEventListener('click', function () {
      if (user.kyc.status === 'unverified') {
        S.submitKyc('id-selfie.jpg');
        U.toast('KYC submitted — under review (demo).');
        render();
      }
    });

    var req = root.querySelector('#request-reward');
    if (req) req.addEventListener('click', function () {
      var acc = currentAccount();
      var method = (root.querySelector('#reward-method') || {}).value || 'MTN MoMo';
      var res = S.requestReward(acc, user, method);
      if (!res.ok) { U.toast(res.error, 'bad'); return; }
      U.modal({
        title: 'Reward requested',
        body: '<div class="center">' + U.icon('reward', 40, 'accent-icon') +
          '<div class="calc-big mono">' + U.fmtMoney(res.reward.amount, { currency: 'USD' }) + '</div>' +
          '<p class="muted">' + U.esc(res.reward.method) + ' · target payment time ' + U.esc(D.REWARDS.targetTime) + '</p>' +
          '<p class="muted small">Status: Requested. You can follow it in the history table.</p></div>'
      });
      render();
    });

    // buy configurator
    if (root.querySelector('#dash-config')) {
      var dashOpts = {
        coupon: true, methods: true, buyLabel: 'Continue to payment',
        onBuy: function (cfg) {
          var program = cfg.dataset.program;
          var size = Number((cfg.querySelector('[data-role="sizes"] .pill--on') || {}).dataset.size || 10000);
          var coupon = (cfg.querySelector('[data-role="coupon"]') || {}).value || '';
          var method = (cfg.querySelector('input[name="pay-method"]:checked') || {}).value || 'mtn';
          var fee = S.priceOf(program, size);

          U.modal({
            title: 'Confirm order',
            body:
              '<dl class="summary-list">' +
              '<div><dt>Program</dt><dd>' + D.PROGRAMS[program].name + ' · $' + size.toLocaleString('en-US') + '</dd></div>' +
              '<div><dt>Fee</dt><dd class="mono">' + U.fmtMoney(fee, { currency: 'USD' }) + '</dd></div>' +
              '<div><dt>Coupon</dt><dd class="mono">' + U.esc(coupon || '—') + '</dd></div>' +
              '<div><dt>Payment method</dt><dd>' + U.esc((D.PAY_METHODS.filter(function (m) { return m.id === method; })[0] || {}).name || method) + '</dd></div>' +
              '</dl>' +
              '<label class="field"><span>Paying phone number</span><input id="pay-phone" type="tel" value="' + U.esc((user.settings && user.settings.phone) || '') + '"></label>' +
              '<label class="field"><span>Transaction ID (optional)</span><input id="pay-ref" type="text"></label>' +
              '<p class="muted small">Your order stays pending until the payment is approved. Trading is simulated with virtual funds.</p>',
            onMount: function (wrap, close) {
              var requestId = S.newChallengeId();   // same id if the button is retried
              var ok = wrap.querySelector('.modal-body').appendChild(document.createElement('button'));
              ok.className = 'btn btn-primary btn-block';
              ok.textContent = 'Submit order';
              ok.addEventListener('click', async function () {
                ok.disabled = true;
                ok.textContent = 'Sending…';
                var res = await S.createPurchase({
                  program: program, size: size, coupon: coupon.trim(), method: method, kind: 'purchase', requestId: requestId,
                  paymentPhone: wrap.querySelector('#pay-phone').value, paymentReference: wrap.querySelector('#pay-ref').value
                });
                if (!res.ok) { ok.disabled = false; ok.textContent = 'Submit order'; U.toast(res.error, 'bad'); return; }
                close();
                render();
                showPending([res.challenge]);
                refreshChallenges();
              });
            }
          });
        }
      };
      window.CI_HOME.renderConfigSummary(root, 'dash', dashOpts);
      window.CI_HOME.bindConfig(root, 'dash', dashOpts);
    }

    // billing invoices
    root.querySelectorAll('.invoice-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var pay = S.paymentsFor(user.id).filter(function (p) { return p.id === b.dataset.pay; })[0];
        if (!pay) return;
        var total = pay.kind === 'reset'
          ? S.round2(pay.fee * D.PROGRAMS[pay.program].resetPct / 100)
          : S.round2(pay.fee - (pay.discount || 0));
        U.modal({
          title: 'Invoice ' + pay.id.slice(-6).toUpperCase(),
          body: '<div class="invoice" id="invoice-body">' +
            '<b>' + U.esc(D.BRAND.fullName) + ' · ' + U.esc(D.BRAND.domain) + '</b>' +
            '<p class="muted small">' + U.esc(D.BRAND.entity) + '</p>' +
            '<dl class="summary-list">' +
            '<div><dt>Date</dt><dd>' + U.fmtDate(pay.date) + '</dd></div>' +
            '<div><dt>Item</dt><dd>' + D.PROGRAMS[pay.program].name + ' · $' + pay.size.toLocaleString('en-US') +
            (pay.kind === 'reset' ? ' · Reset' : ' · Evaluation fee') + '</dd></div>' +
            '<div><dt>Fee</dt><dd class="mono">' + U.fmtMoney(pay.fee, { currency: 'USD' }) + '</dd></div>' +
            (pay.discount ? '<div><dt>Discount (' + U.esc(pay.coupon) + ')</dt><dd class="mono">−' + U.fmtMoney(pay.discount, { currency: 'USD' }) + '</dd></div>' : '') +
            '<div><dt>' + (!pay.status || pay.status === 'Paid' ? 'Total paid' : 'Total (' + U.esc(pay.status.toLowerCase()) + ')') + '</dt><dd class="mono"><b>' + U.fmtMoney(total, { currency: 'USD' }) + '</b></dd></div>' +
            '</dl><p class="muted small">All trading is simulated with virtual funds. Rewards are shares of simulated profit paid from programme fee revenue.</p></div>',
          onMount: function (wrap, close) {
            var b2 = wrap.querySelector('.modal-body').appendChild(document.createElement('button'));
            b2.className = 'btn btn-ghost btn-block';
            b2.textContent = 'Print / Save as PDF';
            b2.addEventListener('click', function () {
              var w = window.open('', '_blank');
              if (!w) { U.toast('Allow pop-ups to print invoices.', 'bad'); return; }
              w.document.write('<html><head><title>Invoice</title><style>body{font-family:sans-serif;padding:32px;max-width:640px}</style></head><body>' +
                document.getElementById('invoice-body').innerHTML + '</body></html>');
              w.document.close();
              w.focus();
              w.print();
            });
          }
        });
      });
    });

    // partners
    var copyRef = root.querySelector('#copy-ref');
    if (copyRef) copyRef.addEventListener('click', function () {
      var text = root.querySelector('#ref-link').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { U.toast('Referral link copied.'); });
      else U.toast('Copy: ' + text);
    });
    var pp = root.querySelector('#partner-payout');
    if (pp) pp.addEventListener('click', function () { U.toast('Payout request sent (demo).'); });

    // support
    var tf = root.querySelector('#ticket-form');
    if (tf) tf.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target.elements;
      var res = S.addTicket({ subject: f.subject.value, message: f.message.value });
      if (!res.ok) { U.toast(res.error, 'bad'); return; }
      U.toast('Ticket opened — our team will reply shortly.');
      render();
    });
    var fs = root.querySelector('#faq-search');
    if (fs) fs.addEventListener('input', function () {
      var q = fs.value.toLowerCase();
      root.querySelectorAll('#faq-list .acc-item').forEach(function (item) {
        item.hidden = q && item.textContent.toLowerCase().indexOf(q) === -1;
      });
    });

    // settings
    var pf = root.querySelector('#profile-form');
    if (pf) pf.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = pf.elements;
      var btn = pf.querySelector('button[type="submit"]');
      var wasComplete = S.profileStatus().complete;
      pf.querySelectorAll('.field-error').forEach(function (n) { n.textContent = ''; });
      pf.querySelectorAll('.field--bad').forEach(function (n) { n.classList.remove('field--bad'); });

      var res = S.saveProfile({
        firstName: f.firstName.value, lastName: f.lastName.value, phone: f.phone.value,
        country: f.country.value, dob: f.dob.value
      });
      if (!res.ok) {
        var first = null;
        Object.keys(res.errors).forEach(function (k) {
          var slot = pf.querySelector('[data-err="' + k + '"]');
          if (!slot) return;
          slot.textContent = res.errors[k];
          slot.parentNode.classList.add('field--bad');
          if (!first) first = slot.parentNode.querySelector('input, select');
        });
        if (first) first.focus();
        U.toast(res.errors._form || 'Please check the highlighted fields.', 'bad');
        return;
      }

      // Saved on this device and written to Firestore. Wait for that write before updating the page.
      btn.disabled = true;
      btn.textContent = 'Saving…';
      res.sync.then(function (r) {
        if (!S.currentUser() || parseHashPage() !== 'dashboard') return;
        if (r && r.ok) U.toast(wasComplete ? 'Profile saved.' : 'Profile complete. Thank you!');
        else U.toast('Profile saved on this device. ' + ((r && r.error) || 'It will sync when the connection is back.'));
        render();
      });
    });

    var kf = root.querySelector('#kyc-file');
    if (kf) kf.addEventListener('change', function () {
      if (kf.files && kf.files[0]) {
        S.submitKyc(kf.files[0].name);
        U.toast('KYC uploaded — under review (demo).');
        render();
      }
    });

    var tw = root.querySelector('#twofa');
    if (tw) tw.addEventListener('change', function () {
      S.updateUser({ settings: { twoFA: tw.checked } });
      U.toast('2FA ' + (tw.checked ? 'enabled' : 'disabled') + ' (demo).');
    });

    root.querySelectorAll('[data-notify]').forEach(function (c) {
      c.addEventListener('change', function () {
        var notify = {};
        notify[c.dataset.notify] = c.checked;
        S.updateUser({ settings: { notify: notify } });
      });
    });

    var pm = root.querySelector('#payout-save');
    if (pm) pm.addEventListener('click', function () {
      S.updateUser({
        settings: {
          payoutMethod: root.querySelector('#payout-method').value,
          payoutDetail: root.querySelector('#payout-detail').value
        }
      });
      U.toast('Payout method saved.');
    });

    var pt = root.querySelector('#pref-theme');
    if (pt) pt.addEventListener('change', function () {
      S.setTheme(pt.value);
      document.documentElement.setAttribute('data-theme', pt.value);
      render();
    });
    var pc = root.querySelector('#pref-currency');
    if (pc) pc.addEventListener('change', function () { S.setCurrency(pc.value); render(); });
    var lo = root.querySelector('#lb-optin');
    if (lo) lo.addEventListener('change', function () {
      S.updateUser({ settings: { leaderboardOptIn: lo.checked } });
      U.toast(lo.checked ? 'You are on the leaderboard (anonymized).' : 'You are hidden from the leaderboard.');
    });
  }

  /* ============================== render ============================== */

  function parseHashPage() {
    return String(location.hash || '').replace(/^#\/?/, '').split(/[/?]/)[0];
  }

  function render() {
    var root = document.getElementById('app');
    if (!root) return;
    // A pending timer can fire after logout / session loss; there is nothing to draw then.
    if (!S.currentUser() || parseHashPage() !== 'dashboard') return;

    if (view.loading) {
      root.innerHTML = shell('<div class="hub-grid">' +
        '<section class="card panel panel--wide">' + U.skeleton(3) + '</section>' +
        '<section class="card panel">' + U.skeleton(4) + '</section>' +
        '<section class="card panel">' + U.skeleton(2) + '</section>' +
        '</div>');
      bindShell(root);
      setTimeout(function () {
        view.loading = false;
        render();
        U.animateRings(root);
      }, 420);
      return;
    }

    var inner;
    switch (view.tab) {
      case 'accounts': inner = accountsHtml(); break;
      case 'rewards': inner = rewardsHtml(); break;
      case 'buy': inner = buyHtml(); break;
      case 'billing': inner = billingHtml(); break;
      case 'partners': inner = partnersHtml(); break;
      case 'leaderboard': inner = leaderboardHtml(); break;
      case 'support': inner = supportHtml(); break;
      case 'settings': inner = settingsHtml(); break;
      default: inner = overviewHtml();
    }

    root.innerHTML = shell(inner);
    bindShell(root);
    bindTab(root);
    U.animateRings(root);

    // count-up on KPI values
    root.querySelectorAll('.kpi-value[data-count]').forEach(function (node) {
      var val = Number(node.getAttribute('data-count'));
      var kind = node.getAttribute('data-kind');
      if (kind === 'plain') return;
      U.countUp(node, val, {
        duration: 800,
        format: function (v) {
          return kind === 'net' || kind === 'today' ? U.fmtSigned(S.round2(v)) : U.fmtMoney(S.round2(v));
        }
      });
    });
  }

  function mount(tab) {
    view.tab = tab || 'overview';
    // Skeleton only on the first mount of a session; tab switches stay instant.
    view.loading = !view.booted;
    view.booted = true;
    if (!view.accountId) {
      var accs = activeAccounts();
      if (accs.length) view.accountId = accs[0].id;
    }
    render();
    refreshChallenges();
  }

  window.CI_DASH = {
    mount: mount,
    setTab: function (t) { view.tab = t; },
    render: render
  };
})();
