/* ==========================================================================
   CashIn — app.js
   Hash router + boot. Routes:
     #/                      home
     #/programs              programs page
     #/pricing               pricing page (optionally ?program=prime)
     #/legal                 legal page
     #/login, #/register     auth
     #/dashboard/<tab>       Trader Hub (guard: requires a session)
   ========================================================================== */
(function () {
  'use strict';

  var S = window.CI_STORE;

  function parseHash() {
    var raw = location.hash || '#/';
    // Support in-page anchors like #/#how on the home page.
    var path = raw.replace(/^#/, '');
    if (path.indexOf('/') !== 0) path = '/' + path; // e.g. "#how" → "/how"
    var qi = path.indexOf('?');
    var query = '';
    if (qi > -1) { query = path.slice(qi + 1); path = path.slice(0, qi); }
    var parts = path.split('/').filter(Boolean);
    return {
      page: parts[0] || 'home',
      sub: parts[1] || '',
      params: new URLSearchParams(query)
    };
  }

  function render() {
    var root = document.getElementById('app');
    if (!root) return;
    var r = parseHash();

    // Apply saved theme before first paint of each page.
    document.documentElement.setAttribute('data-theme', S.getTheme());

    switch (r.page) {
      case 'login':
        if (S.currentUser()) { location.hash = '#/dashboard'; return; }
        window.CI_AUTH.loginPage(root);
        break;
      case 'register':
        if (S.currentUser()) { location.hash = '#/dashboard'; return; }
        window.CI_AUTH.registerPage(root);
        // If arriving from a "Choose Program" CTA, remember it for checkout.
        if (r.params.get('program')) {
          sessionStorage.setItem('cashin_next',
            JSON.stringify({ program: r.params.get('program'), size: r.params.get('size') || '10000' }));
        }
        break;
      case 'programs':
        window.CI_HOME.renderPrograms(root);
        break;
      case 'pricing':
        window.CI_HOME.renderPricing(root, r.params);
        break;
      case 'legal':
        window.CI_HOME.renderLegal(root);
        break;
      case 'dashboard':
        if (!S.currentUser()) {
          window.CI_UI.toast('Please log in to open the Trader Hub.', 'bad');
          location.hash = '#/login';
          return;
        }
        var tab = r.sub || 'overview';
        window.CI_DASH.mount(tab);
        break;
      default:
        window.CI_HOME.renderHome(root);
    }
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* Try to refresh the USD/UGX rate when online; fall back to the constant. */
  function refreshRate() {
    if (typeof fetch !== 'function') return; // offline / non-browser env
    fetch(window.CI_DATA.CURRENCY.rateApi)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (json) {
        if (json && json.rates && json.rates.UGX && isFinite(json.rates.UGX)) {
          S.getState().settings.ugxRate = json.rates.UGX;
        }
      })
      .catch(function () { /* offline — keep the fallback rate */ });
  }

  function bootLoader(root) {
    if (!root) return;
    root.innerHTML = '<div class="boot-loader" role="status" aria-live="polite">' +
      '<div class="boot-spinner" aria-hidden="true"></div><p class="muted">Loading…</p></div>';
  }

  function boot() {
    var root = document.getElementById('app');
    var ready = S.init();                       // async: Firebase restores the session first
    document.documentElement.setAttribute('data-theme', S.getTheme());
    bootLoader(root);

    // Sign-in/out elsewhere (another tab, expired session) while a page is open.
    S.onSessionChange(function (user) {
      var page = parseHash().page;
      if (!user && page === 'dashboard') { location.hash = '#/'; }
      else if (user && (page === 'login' || page === 'register')) { location.hash = '#/dashboard'; }
    });

    function start() {
      window.addEventListener('hashchange', render);
      render();
      refreshRate();
    }
    ready.then(start, function (e) {
      console.error('[app] init failed:', e);
      start();                                  // still show the public site
    });
  }

  window.CI_APP = { render: render };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
