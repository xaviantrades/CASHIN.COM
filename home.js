/* ==========================================================================
   CashIn — home.js
   Marketing homepage rendered by JavaScript, section order per brief §8.
   1 Nav · 2 Hero · 3 Stats (hidden until real data) · 4 How it works ·
   5 Program cards + compare · 6 Pricing configurator · 7 Reward calculator ·
   8 Rules accordion · 9 Why CashIn · 10 Markets · 11 Reward proof wall (hidden) ·
   12 Testimonials (hidden — no real ones) · 13 Partner teaser · 14 FAQ ·
   15 Final CTA · 16 Footer.
   ========================================================================== */
(function () {
  'use strict';

  var U = window.CI_UI;
  var S = window.CI_STORE;
  var D = window.CI_DATA;

  /* ---------- shared nav / footer (also used by legal page) ---------- */

  function navHtml(active) {
    var user = S.currentUser();
    var links = [
      ['#/programs', 'Programs'], ['#/pricing', 'Pricing'], ['#/#how', 'How it works'],
      ['#/#rules', 'Rules'], ['#/#calculator', 'Calculator'], ['#/#faq', 'FAQ']
    ];
    return '' +
      '<header class="site-nav"><div class="container nav-inner">' +
      '  <a href="#/" class="logo" aria-label="CashIn home">' + U.logoSvg() + '</a>' +
      '  <nav class="nav-links" aria-label="Primary">' +
      links.map(function (l) {
        return '<a href="' + l[0] + '"' + (active === l[1] ? ' class="active"' : '') + '>' + l[1] + '</a>';
      }).join('') +
      '  </nav>' +
      '  <div class="nav-actions">' +
      '    <button class="currency-toggle" id="cur-toggle" title="Display currency">' +
             (S.getCurrency() === 'USD' ? 'USD' : 'UGX') + ' <span class="muted">▾</span></button>' +
      (user
        ? '<a href="#/dashboard" class="btn btn-ink btn-sm">Trader Hub</a>'
        : '<a href="#/login" class="nav-login">Login</a><a href="#/register" class="btn btn-primary btn-sm">' + D.BUTTONS.startChallenge + '</a>') +
      '    <button class="icon-btn nav-burger" id="nav-burger" aria-label="Menu">' + U.icon('menu', 22) + '</button>' +
      '  </div>' +
      '</div>' +
      '<div class="mobile-menu" id="mobile-menu" hidden>' +
      links.map(function (l) { return '<a href="' + l[0] + '">' + l[1] + '</a>'; }).join('') +
      (user ? '<a href="#/dashboard">Trader Hub</a>' : '<a href="#/login">Login</a><a href="#/register">' + D.BUTTONS.startChallenge + '</a>') +
      '</div>' +
      '</header>';
  }

  function footerHtml() {
    var L = D.LEGAL;
    return '' +
    '<footer class="site-footer">' +
    '  <div class="container footer-grid">' +
    '    <div class="footer-brand">' +
    '      <a href="#/" class="logo">' + U.logoSvg() + '</a>' +
    '      <p class="muted">' + D.BRAND.tagline + '</p>' +
    '      <p class="muted small">' + D.BRAND.fullName + ' · ' + D.BRAND.domain + '</p>' +
    '    </div>' +
    '    <div><h4>Programs</h4>' +
    '      <a href="#/programs">Prime</a><a href="#/programs">Rapid</a><a href="#/programs">Lite</a><a href="#/programs">Instant</a>' +
    '    </div>' +
    '    <div><h4>Company</h4>' +
    '      <a href="#/#how">How it works</a><a href="#/pricing">Pricing</a><a href="#/legal#partners">Partners</a><a href="#/legal#contact">Contact</a>' +
    '    </div>' +
    '    <div><h4>Legal</h4>' +
    '      <a href="#/legal">Terms</a><a href="#/legal#risk">Risk disclosure</a><a href="#/legal#privacy">Privacy</a><a href="#/legal#cookies">Cookies</a><a href="#/legal#aml">AML</a>' +
    '    </div>' +
    '  </div>' +
    '  <div class="container footer-legal">' +
    '    <div class="pay-chips">' + D.PAY_METHODS.map(function (m) { return '<span class="pay-chip">' + U.esc(m.name) + '</span>'; }).join('') + '</div>' +
    '    <details class="legal-details"><summary>Legal information</summary>' +
    '      <p>' + U.esc(L.disclosure) + '</p>' +
    '      <p>' + U.esc(L.cftc) + '</p>' +
    '      <p>' + U.esc(L.jurisdiction) + '</p>' +
    '      <p><strong>Risk warning.</strong> ' + U.esc(L.risk) + '</p>' +
    '      <p>' + U.esc(L.fees) + '</p>' +
    '    </details>' +
    '    <p class="muted small">Services are run under the CashIn brand by ' + U.esc(D.BRAND.entity) + '. Trading is simulated with virtual funds. Rewards are performance-based shares of simulated profit paid from programme fee revenue — never investment returns. © ' + new Date().getFullYear() + ' ' + U.esc(D.BRAND.fullName) + '.</p>' +
    '  </div>' +
    '</footer>';
  }

  /* ---------- section 2: hero ---------- */

  function heroHtml() {
    var H = D.HERO;
    var spark = [10, 12, 11, 15, 14, 18, 17, 21, 20, 25, 24, 29, 33, 31, 38];
    return '' +
    '<section class="hero">' +
    '  <div class="container hero-grid">' +
    '    <div class="hero-copy">' +
    '      <span class="overline">Evaluation programme · Simulated trading</span>' +
    '      <h1>' + U.esc(H.h1) + '</h1>' +
    '      <p class="hero-sub">' + U.esc(H.sub) + '</p>' +
    '      <div class="hero-cta">' +
    '        <a class="btn btn-primary" href="#/#programs">' + D.BUTTONS.chooseProgram + '</a>' +
    '        <a class="btn btn-ghost" href="#/#how">' + H.ctaSecondary + '</a>' +
    '      </div>' +
    '      <div class="trust-chips">' + H.trustChips.map(function (c) {
          return '<span class="trust-chip">' + U.icon('check', 15) + U.esc(c) + '</span>';
        }).join('') + '</div>' +
    '    </div>' +
    '    <div class="hero-visual" aria-hidden="true">' +
    '      <div class="mock-card card">' +
    '        <div class="mock-top">' +
    '          <span class="mock-dot"></span><span class="mock-dot"></span><span class="mock-dot"></span>' +
    '          <span class="mock-title">Trader Hub' + U.demoBadge() + '</span>' +
    '        </div>' +
    '        <div class="mock-body">' +
    '          <div class="mock-ring">' + U.ringSvg(0.62, {
                size: 118, stroke: 10,
                center: '<text x="59" y="55" text-anchor="middle" font-size="20" font-weight="700" fill="var(--text)" font-family="JetBrains Mono, monospace">62%</text>' +
                        '<text x="59" y="72" text-anchor="middle" font-size="10" fill="var(--text-soft)">to target</text>'
              }) + '</div>' +
    '          <div class="mock-stats">' +
    '            <div class="mock-stat"><span class="muted small">Balance</span><b class="mono">$10,428</b></div>' +
    '            <div class="mock-stat"><span class="muted small">Net P/L</span><b class="mono up">+$428</b></div>' +
    '            <div class="mock-stat"><span class="muted small">Reward share</span><b class="mono">80–90%</b></div>' +
    '          </div>' +
    '        </div>' +
    '        <div class="mock-spark">' + U.sparkline(spark) + '</div>' +
    '      </div>' +
    '      <div class="mock-float card mono">' + U.icon('reward', 18) + ' Reward paid · $312</div>' +
    '    </div>' +
    '  </div>' +
    '</section>';
  }

  /* ---------- section 3: stats strip (hidden until real data — brief §8.3) ---------- */
  function statsHtml() {
    return '<!-- Stats strip hidden on purpose: the brief says show real numbers only. ' +
      'Unhide once live trader / reward data exists. -->' +
      '<section class="stats-strip" hidden><div class="container" id="stats-row"></div></section>';
  }

  /* ---------- section 4: how it works ---------- */
  function howHtml() {
    return '' +
    '<section class="section" id="how"><div class="container">' +
    '  <span class="overline">How it works</span>' +
    '  <h2>Four steps to your rewards</h2>' +
    '  <div class="steps-grid">' +
    D.HOW_IT_WORKS.map(function (s) {
      return '<div class="step card"><div class="step-num mono">' + s.step + '</div>' +
        '<h3>' + U.esc(s.title) + '</h3><p class="muted">' + U.esc(s.text) + '</p></div>';
    }).join('') +
    '  </div>' +
    '</div></section>';
  }

  /* ---------- section 5: program cards + compare toggle ---------- */
  function programCardHtml(p) {
    var share = p.rewardShare.base === p.rewardShare.max
      ? p.rewardShare.base + '%'
      : p.rewardShare.base + '–' + p.rewardShare.max + '%';
    var target = p.profitTargets.length
      ? p.profitTargets.map(function (t) { return t + '%'; }).join(' → ')
      : 'None';
    return '' +
    '<article class="program-card card" id="prog-' + p.id + '">' +
    '  <div class="program-head">' +
    '    <span class="overline">' + U.esc(p.kind) + '</span>' +
    '    <h3>' + U.esc(p.name) + '</h3>' +
    '    <span class="chip chip--accent">' + U.esc(p.highlight) + '</span>' +
    '  </div>' +
    '  <p class="program-line">' + U.esc(p.line) + '</p>' +
    '  <dl class="program-stats">' +
    '    <div><dt>Phases</dt><dd class="mono">' + (p.phases || 'None') + '</dd></div>' +
    '    <div><dt>Profit target</dt><dd class="mono">' + target + '</dd></div>' +
    '    <div><dt>Daily loss</dt><dd class="mono">' + (p.dailyLossLimit ? p.dailyLossLimit + '%' : 'None') + '</dd></div>' +
    '    <div><dt>Max loss</dt><dd class="mono">' + p.maxLoss.value + '% ' + p.maxLoss.type + '</dd></div>' +
    '    <div><dt>Reward share</dt><dd class="mono">' + share + '</dd></div>' +
    '    <div><dt>First reward</dt><dd class="mono">' + U.esc(p.firstReward) + '</dd></div>' +
    '  </dl>' +
    '  <a class="btn btn-primary btn-block" href="#/pricing?program=' + p.id + '">' + D.BUTTONS.chooseProgram + '</a>' +
    '</article>';
  }

  function compareTableHtml() {
    return '' +
    '<div class="compare-wrap card" id="compare-wrap" hidden>' +
    '  <div class="table-scroll"><table class="compare-table">' +
    '    <thead><tr><th>Rule</th>' + D.PROGRAM_ORDER.map(function (id) {
          return '<th>' + D.PROGRAMS[id].name + '</th>';
        }).join('') + '</tr></thead>' +
    '    <tbody>' + D.COMPARE_ROWS.map(function (row) {
        return '<tr><td>' + U.esc(row.label) + '</td>' + D.PROGRAM_ORDER.map(function (id) {
          return '<td class="mono">' + U.esc(row.get(D.PROGRAMS[id])) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>' +
    '  </table></div>' +
    '  <p class="muted small">' + U.esc(D.RULE_NOTES.maxOpenRisk) + '</p>' +
    '  <p class="muted small">' + U.esc(D.RULE_NOTES.newsWindow) + '</p>' +
    '  <p class="muted small">' + U.esc(D.RULE_NOTES.inactivity) + '</p>' +
    '</div>';
  }

  function programsHtml() {
    return '' +
    '<section class="section section--tint" id="programs"><div class="container">' +
    '  <span class="overline">Programs</span>' +
    '  <h2>Four ways to a CashIn account</h2>' +
    '  <p class="section-sub muted">Same rules published up front. Pick the path that fits your style.</p>' +
    '  <div class="programs-grid">' +
    D.PROGRAM_ORDER.map(function (id) { return programCardHtml(D.PROGRAMS[id]); }).join('') +
    '  </div>' +
    '  <div class="center"><button class="btn btn-ghost" id="compare-btn" aria-expanded="false">' + D.BUTTONS.comparePrograms + '</button></div>' +
    compareTableHtml() +
    '</div></section>';
  }

  /* ---------- section 6: pricing configurator ---------- */

  function priceRow(program, size) {
    return D.PRICES[size] && D.PRICES[size][program] != null ? D.PRICES[size][program] : null;
  }

  function configuratorHtml(idPrefix, opts) {
    opts = opts || {};
    var program = opts.program || 'prime';
    return '' +
    '<div class="config" id="' + idPrefix + '-config" data-program="' + program + '">' +
    '  <div class="config-main">' +
    '    <div class="pill-row" role="tablist" data-role="programs">' +
    D.PROGRAM_ORDER.map(function (id) {
      return '<button class="pill' + (id === program ? ' pill--on' : '') + '" data-program="' + id + '" role="tab">' + D.PROGRAMS[id].name + '</button>';
    }).join('') +
    '    </div>' +
    '    <div class="pill-row" data-role="sizes">' +
    D.SIZE_ORDER.map(function (sz) {
      var available = priceRow(program, sz) != null;
      var on = sz === (opts.size || 10000);
      return '<button class="pill pill--size' + (on && available ? ' pill--on' : '') + '" data-size="' + sz + '"' +
        (available ? '' : ' disabled title="Not available for ' + D.PROGRAMS[program].name + '"') + '>$' + sz.toLocaleString('en-US') + '</button>';
    }).join('') +
    '    </div>' +
    '    <div class="config-facts" data-role="facts"></div>' +
    '  </div>' +
    '  <aside class="config-summary card" data-role="summary"></aside>' +
    '</div>';
  }

  function renderConfigSummary(root, prefix, opts) {
    opts = opts || {};
    var cfg = document.getElementById(prefix + '-config');
    if (!cfg) return;
    var program = cfg.dataset.program;
    var p = D.PROGRAMS[program];
    var sizeBtn = cfg.querySelector('[data-role="sizes"] .pill--on:not([disabled])');
    var size = sizeBtn ? Number(sizeBtn.dataset.size) : 10000;
    var fee = priceRow(program, size);
    if (fee == null) {
      // fall back to the first available size for this program
      for (var i = 0; i < D.SIZE_ORDER.length; i++) {
        if (priceRow(program, D.SIZE_ORDER[i]) != null) {
          size = D.SIZE_ORDER[i];
          fee = priceRow(program, size);
          break;
        }
      }
      // keep the pill selection visually in sync
      cfg.querySelectorAll('[data-role="sizes"] .pill').forEach(function (b) {
        b.classList.toggle('pill--on', Number(b.dataset.size) === size);
      });
    }

    // Facts: targets and limits in dollars (brief §8.6).
    var facts = cfg.querySelector('[data-role="facts"]');
    facts.innerHTML = '' +
      '<div class="fact"><span class="muted">Profit target</span><b class="mono">' +
      (p.profitTargets.length
        ? p.profitTargets.map(function (t, idx) {
            return (p.profitTargets.length > 1 ? 'Phase ' + (idx + 1) + ': ' : '') + '$' + Math.round(size * t / 100).toLocaleString('en-US') + ' (' + t + '%)';
          }).join(' · ')
        : 'None') + '</b></div>' +
      '<div class="fact"><span class="muted">Daily loss limit</span><b class="mono">' +
      (p.dailyLossLimit ? '$' + Math.round(size * p.dailyLossLimit / 100).toLocaleString('en-US') + ' (' + p.dailyLossLimit + '%)' : 'None') + '</b></div>' +
      '<div class="fact"><span class="muted">Max loss limit</span><b class="mono">$' +
      Math.round(size * p.maxLoss.value / 100).toLocaleString('en-US') + ' (' + p.maxLoss.value + '% ' + p.maxLoss.type + ')</b></div>' +
      '<div class="fact"><span class="muted">Reward share</span><b class="mono">' +
      (p.rewardShare.base === p.rewardShare.max ? p.rewardShare.base + '%' : p.rewardShare.base + '% to ' + p.rewardShare.max + '%') + '</b></div>' +
      '<div class="fact"><span class="muted">Reset fee</span><b class="mono">' + p.resetPct + '% of fee</b></div>' +
      '<div class="fact"><span class="muted">Leverage</span><b>' + U.esc(p.leverage) + '</b></div>';

    // Order summary.
    var summary = cfg.querySelector('[data-role="summary"]');
    var ugx = S.getState().settings.ugxRate;
    var buyHref = S.currentUser()
      ? '#/dashboard/buy'
      : '#/register?program=' + program + '&size=' + size;
    summary.innerHTML = '' +
      '<span class="overline">Order summary</span>' +
      '<h3 class="summary-title">' + p.name + ' · $' + size.toLocaleString('en-US') + '</h3>' +
      '<div class="summary-price mono" data-role="price">' + U.fmtMoney(fee, { currency: 'USD' }) + '</div>' +
      '<div class="muted small mono">≈ UGX ' + Math.round(fee * ugx).toLocaleString('en-US') + '</div>' +
      '<dl class="summary-list">' +
      '  <div><dt>One-time fee</dt><dd class="mono">' + U.fmtMoney(fee, { currency: 'USD' }) + '</dd></div>' +
      '  <div><dt>Fee refund</dt><dd>' + U.esc(p.feeRefund) + '</dd></div>' +
      '  <div><dt>First reward</dt><dd>' + U.esc(p.firstReward) + '</dd></div>' +
      '  <div><dt>Rewards after</dt><dd>' + U.esc(p.rewardCycle) + '</dd></div>' +
      '</dl>' +
      (opts.coupon
        ? '<label class="field"><span>Coupon</span><input data-role="coupon" placeholder="LAUNCH20" maxlength="12"></label>' +
          '<p class="muted small" data-role="coupon-note">' + U.esc(D.COUPONS.LAUNCH20.note) + '</p>'
        : '') +
      (opts.methods ? payMethodsHtml() : '') +
      '<a class="btn btn-primary btn-block" data-role="buy" href="' + buyHref + '">' +
      (opts.buyLabel || D.BUTTONS.startChallenge) + '</a>' +
      '<p class="muted small center">One-time fee · Simulated trading · ' + U.esc(D.BRAND.entity) + '</p>';

    if (opts.onSummary) opts.onSummary(cfg, { program: program, size: size, fee: fee });
  }

  function payMethodsHtml() {
    return '<div class="pay-methods" data-role="methods">' + D.PAY_METHODS.map(function (m, i) {
      return '<label class="pay-method"><input type="radio" name="pay-method" value="' + m.id + '"' + (i === 0 ? ' checked' : '') + '>' +
        '<span>' + U.esc(m.name) + '</span></label>';
    }).join('') + '</div>';
  }

  function pricingHtml() {
    return '' +
    '<section class="section" id="pricing"><div class="container">' +
    '  <span class="overline">Pricing</span>' +
    '  <h2>One fee. No subscriptions.</h2>' +
    '  <p class="section-sub muted">Prices in USD with a display-only USD/UGX toggle. Use code <b>LAUNCH20</b> for 20% off your first purchase on Lite, Prime and Rapid.</p>' +
    configuratorHtml('home', { coupon: true }) +
    '</div></section>';
  }

  /* ---------- section 7: reward calculator ---------- */

  function calculatorHtml() {
    return '' +
    '<section class="section section--tint" id="calculator"><div class="container">' +
    '  <span class="overline">Reward calculator</span>' +
    '  <h2>See what your edge could pay</h2>' +
    '  <p class="section-sub muted">Illustrative only. A reward is a share of net simulated profit made since the last reward.</p>' +
    '  <div class="calc-grid">' +
    '    <div class="card calc-form">' +
    '      <label class="field"><span>Program</span>' +
    '        <select id="calc-program">' + D.PROGRAM_ORDER.map(function (id) {
            return '<option value="' + id + '">' + D.PROGRAMS[id].name + '</option>';
          }).join('') + '</select></label>' +
    '      <label class="field"><span>Account size</span>' +
    '        <select id="calc-size">' + D.SIZE_ORDER.map(function (sz) {
            return '<option value="' + sz + '"' + (sz === 10000 ? ' selected' : '') + '>$' + sz.toLocaleString('en-US') + '</option>';
          }).join('') + '</select></label>' +
    '      <label class="field"><span>Monthly return on simulated profit — <b class="mono" id="calc-return-label">5%</b></span>' +
    '        <input type="range" id="calc-return" min="1" max="20" step="0.5" value="5"></label>' +
    '      <p class="muted small">Minimum reward request: $50. Rewards on live accounts: news-window profit is rewarded at 40% of the normal share.</p>' +
    '    </div>' +
    '    <div class="card calc-out" id="calc-out"></div>' +
    '  </div>' +
    '</div></section>';
  }

  function renderCalc() {
    var out = document.getElementById('calc-out');
    if (!out) return;
    var program = document.getElementById('calc-program').value;
    var size = Number(document.getElementById('calc-size').value);
    var ret = Number(document.getElementById('calc-return').value);
    var p = D.PROGRAMS[program];
    var fee = priceRow(program, size);

    // Only show sizes the program actually sells.
    var sizeSel = document.getElementById('calc-size');
    Array.prototype.forEach.call(sizeSel.options, function (o) {
      o.disabled = priceRow(program, Number(o.value)) == null;
    });
    if (priceRow(program, size) == null) {
      for (var i = 0; i < D.SIZE_ORDER.length; i++) {
        if (priceRow(program, D.SIZE_ORDER[i]) != null) { sizeSel.value = String(D.SIZE_ORDER[i]); size = D.SIZE_ORDER[i]; fee = priceRow(program, size); break; }
      }
    }

    document.getElementById('calc-return-label').textContent = ret + '%';
    var profit = size * ret / 100;
    var share = p.rewardShare.base;
    var reward = profit * share / 100;

    out.innerHTML = '' +
      '<span class="overline">Estimated reward (this cycle)</span>' +
      '<div class="calc-big mono">' + U.fmtMoney(S.round2(reward), { currency: 'USD' }) + '</div>' +
      '<dl class="summary-list">' +
      '  <div><dt>Simulated profit</dt><dd class="mono">' + U.fmtMoney(S.round2(profit), { currency: 'USD' }) + '</dd></div>' +
      '  <div><dt>Trader share</dt><dd class="mono">' + share + '%</dd></div>' +
      '  <div><dt>Fee refund</dt><dd>' + (p.feeRefundCount
            ? U.fmtMoney(fee, { currency: 'USD' }) + ' · ' + U.esc(p.feeRefund)
            : 'None on Instant') + '</dd></div>' +
      '  <div><dt>Program max share</dt><dd class="mono">' + p.rewardShare.max + '%</dd></div>' +
      '</dl>' +
      '<p class="muted small">' + (program === 'instant'
          ? U.esc(D.REWARDS.instantProtections[0])
          : 'Share rises with scaling: after 3 rewards and 10% cumulative profit in 4 months, balance +25% and share +5 points.') + '</p>';
  }

  /* ---------- section 8: rules at a glance ---------- */

  function rulesHtml() {
    var items = [
      ['Profit targets', D.PROGRAM_ORDER.map(function (id) {
        var p = D.PROGRAMS[id];
        return p.name + ': ' + (p.profitTargets.length ? p.profitTargets.join('% then ') + '%' : 'none');
      }).join(' · ')],
      ['Loss limits', 'Daily loss limits of 3–5% and max loss limits of 6–10% depending on program. Instant uses a 6% trailing floor that locks at start balance once equity reaches +6%.'],
      ['Max open risk', D.RULE_NOTES.maxOpenRisk],
      ['News trading', 'Allowed on every program. ' + D.RULE_NOTES.newsWindow],
      ['Trading days', 'A trading day is a server day with at least one trade opened. Minimums: Prime 5 per phase, Rapid 2, Lite 2 per phase, Instant none (5 needed before first reward).'],
      ['Rewards', D.REWARDS.definition + ' Minimum request $50, paid in 24 to 48 hours by MTN MoMo, Airtel Money, USDT (TRC20) or bank transfer.'],
      ['Scaling', D.REWARDS.scaling],
      ['Inactivity', D.RULE_NOTES.inactivity]
    ];
    return '' +
    '<section class="section" id="rules"><div class="container narrow">' +
    '  <span class="overline">Rules at a glance</span>' +
    '  <h2>Everything published before you pay</h2>' +
    '  <div class="accordion">' +
    items.map(function (it, i) {
      return '<details class="acc-item card"' + (i === 0 ? ' open' : '') + '><summary>' + U.esc(it[0]) + '</summary>' +
        '<p class="muted">' + U.esc(it[1]) + '</p></details>';
    }).join('') +
    '  </div>' +
    '  <div class="fairplay card">' +
    '    <h3>Fair play</h3>' +
    '    <div class="fairplay-cols">' +
    '      <div><h4 class="bad-text">Prohibited</h4><ul class="tick-list">' +
    D.FAIR_PLAY.prohibited.map(function (x) { return '<li class="cross">' + U.esc(x) + '</li>'; }).join('') +
    '      </ul></div>' +
    '      <div><h4 class="ok-text">Allowed</h4><ul class="tick-list">' +
    D.FAIR_PLAY.allowed.map(function (x) { return '<li class="ok">' + U.esc(x) + '</li>'; }).join('') +
    '      </ul></div>' +
    '    </div>' +
    '    <p class="muted small">Penalties: ' + D.FAIR_PLAY.penalties.join(' → ') + '.</p>' +
    '  </div>' +
    '</div></section>';
  }

  /* ---------- section 9: why CashIn ---------- */
  function whyHtml() {
    return '' +
    '<section class="section section--tint"><div class="container">' +
    '  <span class="overline">Why CashIn</span>' +
    '  <h2>Built for disciplined traders</h2>' +
    '  <div class="why-grid">' +
    D.WHY.map(function (w) {
      return '<div class="card why-card">' + U.icon(w.icon, 26, 'accent-icon') +
        '<h3>' + U.esc(w.title) + '</h3><p class="muted">' + U.esc(w.text) + '</p></div>';
    }).join('') +
    '  </div>' +
    '</div></section>';
  }

  /* ---------- section 10: markets ---------- */
  function marketsHtml() {
    return '' +
    '<section class="section"><div class="container">' +
    '  <span class="overline">Markets</span>' +
    '  <h2>Trade what you know</h2>' +
    '  <div class="market-chips">' + D.MARKETS.map(function (m) {
        return '<span class="market-chip">' + U.esc(m) + '</span>';
      }).join('') + '</div>' +
    '  <p class="muted center">All trading is simulated with virtual funds. Platform suite announced at launch.</p>' +
    '</div></section>';
  }

  /* ---------- section 11: reward proof wall — hidden ----------
     Previously showed hard-coded test records. It stays off until it is fed
     real reward records from the cloud. */
  function proofHtml() {
    return '<!-- Reward proof wall hidden: no hard-coded records. Will load real rewards from the cloud. -->';
  }

  /* ---------- section 12: testimonials — hidden (no real ones, brief §8.12) ---------- */
  function testimonialsHtml() {
    return '<!-- Testimonials hidden on purpose: the brief says show real ones only. -->' +
      '<section class="section" id="testimonials" hidden></section>';
  }

  /* ---------- section 13: partner teaser ---------- */
  function partnerHtml() {
    return '' +
    '<section class="partner-band"><div class="container partner-inner">' +
    '  <div>' +
    '    <span class="overline overline--light">Partners</span>' +
    '    <h2>' + U.esc(D.PARTNER.teaser) + '</h2>' +
    '    <p class="muted">' + U.esc(D.PARTNER.teaserSub) + ' Get your link and track every click in the Trader Hub.</p>' +
    '  </div>' +
    '  <a class="btn btn-primary" href="#/register">Become a partner</a>' +
    '</div></section>';
  }

  /* ---------- section 14: FAQ ---------- */
  function faqHtml() {
    return '' +
    '<section class="section" id="faq"><div class="container narrow">' +
    '  <span class="overline">FAQ</span>' +
    '  <h2>Questions, answered straight</h2>' +
    '  <div class="accordion">' +
    D.FAQ.map(function (f) {
      return '<details class="acc-item card"><summary>' + U.esc(f.q) + '</summary><p class="muted">' + U.esc(f.a) + '</p></details>';
    }).join('') +
    '  </div>' +
    '</div></section>';
  }

  /* ---------- section 15: final CTA ---------- */
  function ctaHtml() {
    return '' +
    '<section class="final-cta"><div class="container center">' +
    '  <h2>' + U.esc(D.BRAND.tagline) + '</h2>' +
    '  <p class="muted">Four programmes. Rewards up to 95%. No time limits.</p>' +
    '  <a class="btn btn-primary btn-lg" href="#/register">' + D.BUTTONS.startChallenge + '</a>' +
    '</div></section>';
  }

  /* ---------- page assembly & interactions ---------- */

  function renderHome(root) {
    root.innerHTML = navHtml('Home') +
      '<main>' +
      heroHtml() + statsHtml() + howHtml() + programsHtml() + pricingHtml() +
      calculatorHtml() + rulesHtml() + whyHtml() + marketsHtml() + proofHtml() +
      testimonialsHtml() + partnerHtml() + faqHtml() + ctaHtml() +
      '</main>' + footerHtml();

    bindCommon(root);

    // Hero ring animation
    U.animateRings(root);

    // Compare toggle
    var cmpBtn = root.querySelector('#compare-btn');
    var cmpWrap = root.querySelector('#compare-wrap');
    if (cmpBtn && cmpWrap) {
      cmpBtn.addEventListener('click', function () {
        var open = !cmpWrap.hidden;
        cmpWrap.hidden = open;
        cmpBtn.setAttribute('aria-expanded', String(!open));
        cmpBtn.textContent = open ? D.BUTTONS.comparePrograms : 'Hide comparison';
      });
    }

    // Pricing configurator
    renderConfigSummary(root, 'home', { coupon: true, buyLabel: D.BUTTONS.startChallenge });
    bindConfig(root, 'home', { coupon: true });

    // Reward calculator
    ['calc-program', 'calc-size', 'calc-return'].forEach(function (id) {
      var node = root.querySelector('#' + id);
      if (node) node.addEventListener('input', renderCalc);
      if (node) node.addEventListener('change', renderCalc);
    });
    renderCalc();

    // Scroll to hash anchors like #how after render.
    var h = location.hash;
    var anchor = h.indexOf('#/#') === 0 ? h.slice(3) : '';
    if (anchor) {
      var target = root.querySelector('#' + anchor);
      if (target) setTimeout(function () { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    }
  }

  /* Configurator behaviour shared by home + dashboard buy tab */
  function bindConfig(root, prefix, opts) {
    var cfg = root.querySelector('#' + prefix + '-config');
    if (!cfg) return;

    cfg.querySelector('[data-role="programs"]').addEventListener('click', function (e) {
      var btn = e.target.closest('.pill');
      if (!btn || btn.disabled) return;
      cfg.querySelectorAll('[data-role="programs"] .pill').forEach(function (b) { b.classList.remove('pill--on'); });
      btn.classList.add('pill--on');
      cfg.dataset.program = btn.dataset.program;

      // Update size availability
      cfg.querySelectorAll('[data-role="sizes"] .pill').forEach(function (b) {
        var sz = Number(b.dataset.size);
        var ok = priceRow(btn.dataset.program, sz) != null;
        b.disabled = !ok;
        b.title = ok ? '' : 'Not available for ' + D.PROGRAMS[btn.dataset.program].name;
        if (!ok) b.classList.remove('pill--on');
      });
      var anyOn = cfg.querySelector('[data-role="sizes"] .pill--on:not([disabled])');
      if (!anyOn) {
        var first = cfg.querySelector('[data-role="sizes"] .pill:not([disabled])');
        if (first) first.classList.add('pill--on');
      }
      renderConfigSummary(root, prefix, opts);
    });

    cfg.querySelector('[data-role="sizes"]').addEventListener('click', function (e) {
      var btn = e.target.closest('.pill');
      if (!btn || btn.disabled) return;
      cfg.querySelectorAll('[data-role="sizes"] .pill').forEach(function (b) { b.classList.remove('pill--on'); });
      btn.classList.add('pill--on');
      renderConfigSummary(root, prefix, opts);
    });

    // Coupon + live summary hooks
    cfg.addEventListener('input', function (e) {
      if (e.target.matches('[data-role="coupon"]')) {
        var note = cfg.querySelector('[data-role="coupon-note"]');
        if (note) {
          var code = e.target.value.trim().toUpperCase();
          note.textContent = code && D.COUPONS[code]
            ? D.COUPONS[code].note
            : code ? 'Code will be checked at checkout.' : D.COUPONS.LAUNCH20.note;
        }
        if (opts.onCoupon) opts.onCoupon(cfg, e.target.value.trim().toUpperCase());
      }
    });

    // Delegated "buy" click — survives summary re-renders. Call opts.onBuy to
    // take over (checkout modal); otherwise the anchor href does the routing.
    cfg.addEventListener('click', function (e) {
      var buy = e.target.closest('[data-role="buy"]');
      if (!buy) return;
      if (opts.onBuy) {
        e.preventDefault();
        opts.onBuy(cfg);
      }
    });

    if (opts.bind) opts.bind(cfg);
  }

  /* Shared nav bindings (currency toggle, mobile menu) */
  function bindCommon(root) {
    var curBtn = root.querySelector('#cur-toggle');
    if (curBtn) {
      curBtn.addEventListener('click', function () {
        var next = S.getCurrency() === 'USD' ? 'UGX' : 'USD';
        S.setCurrency(next);
        U.toast('Prices now displayed in ' + next);
        window.CI_APP.render();
      });
    }
    var burger = root.querySelector('#nav-burger');
    var menu = root.querySelector('#mobile-menu');
    if (burger && menu) {
      burger.addEventListener('click', function () { menu.hidden = !menu.hidden; });
      menu.addEventListener('click', function (e) {
        if (e.target.tagName === 'A') menu.hidden = true;
      });
    }
    // Sticky nav shadow on scroll
    var nav = root.querySelector('.site-nav');
    if (nav) {
      var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 8); };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
  }

  /* ---------- Programs page (route) ---------- */
  function renderPrograms(root) {
    root.innerHTML = navHtml('Programs') +
      '<main>' +
      '<section class="section"><div class="container">' +
      '  <span class="overline">Programs</span><h2>Four ways to a CashIn account</h2>' +
      '  <div class="programs-grid">' +
      D.PROGRAM_ORDER.map(function (id) { return programCardHtml(D.PROGRAMS[id]); }).join('') +
      '  </div>' +
      '  <h3 class="mt-2">Full rule table</h3>' +
      compareTableHtml().replace('id="compare-wrap" hidden', 'id="compare-wrap"') +
      '</div></section>' + ctaHtml() + '</main>' + footerHtml();
    bindCommon(root);
  }

  /* ---------- Pricing page (route) ---------- */
  function renderPricing(root, params) {
    var program = (params && params.get('program')) || 'prime';
    if (!D.PROGRAMS[program]) program = 'prime';
    root.innerHTML = navHtml('Pricing') +
      '<main>' +
      '<section class="section"><div class="container">' +
      '  <span class="overline">Pricing</span><h2>One fee. No subscriptions.</h2>' +
      '  <p class="section-sub muted">Use code <b>LAUNCH20</b> for 20% off your first purchase on Lite, Prime and Rapid.</p>' +
      configuratorHtml('page', { program: program, coupon: true }) +
      '</div></section>' + ctaHtml() + '</main>' + footerHtml();
    bindCommon(root);
    renderConfigSummary(root, 'page', { coupon: true });
    bindConfig(root, 'page', { coupon: true });
  }

  /* ---------- Legal page (route) ---------- */
  function renderLegal(root) {
    var L = D.LEGAL;
    root.innerHTML = navHtml('') +
      '<main>' +
      '<section class="section"><div class="container narrow">' +
      '  <span class="overline">Legal</span><h2>Terms, risk and disclosures</h2>' +
      '  <div class="legal-block">' +
      '    <h3 id="disclosure">Simulated-trading disclosure</h3><p>' + U.esc(L.disclosure) + '</p>' +
      '    <h3 id="cftc">CFTC Rule 4.41 notice</h3><p>' + U.esc(L.cftc) + '</p>' +
      '    <h3 id="jurisdiction">Jurisdiction restrictions</h3><p>' + U.esc(L.jurisdiction) + '</p>' +
      '    <h3 id="risk">Risk warning</h3><p>' + U.esc(L.risk) + '</p>' +
      '    <h3 id="fees">Fees and refunds</h3><p>' + U.esc(L.fees) + '</p>' +
      '    <h3 id="terms">Terms</h3><p class="muted">Programme terms follow the rules published in Sections 3–6 of the build: evaluation rules, reward rules, fair-play rules and reset pricing. Full terms to be reviewed by counsel for the UAE and Uganda before launch.</p>' +
      '    <h3 id="instant">Instant terms</h3><p class="muted">Instant accounts use a 6% trailing max-loss floor that locks at start balance once equity reaches +6%. First three reward cycles are capped at 10% of starting balance, with at least 5 trading days, at least 3% net profit and a best-day share of 35% or less. Reset costs 85% of the fee.</p>' +
      '    <h3 id="privacy">Privacy</h3><p class="muted">We collect only what is needed to run your account: identity for KYC, contact details, payout details and trading records. KYC files are stored privately. Your profile and trading records are stored in our cloud database (Google Firestore), reached through our secure API.</p>' +
      '    <h3 id="cookies">Cookies</h3><p class="muted">This test build keeps only your theme and currency preferences in localStorage. No tracking cookies are set.</p>' +
      '    <h3 id="aml">AML</h3><p class="muted">Identity verification (ID plus selfie) is required before the first reward. Payout names must match the payout method. Suspicious activity leads to warnings, voided rewards and account closure.</p>' +
      '    <h3 id="partners">Partner terms</h3><p class="muted">Partners earn ' + D.PARTNER.commissionPct + '% commission on every sale, and ' + D.PARTNER.commissionPctHigh + '% above ' + D.PARTNER.highThreshold + ' sales a month. Self-referrals and misleading marketing are not allowed.</p>' +
      '    <h3 id="contact">Contact</h3><p class="muted">Support via the Trader Hub, WhatsApp and email at ' + D.BRAND.domain + '. Entity: ' + U.esc(D.BRAND.entity) + '.</p>' +
      '  </div>' +
      '</div></section>' +
      '</main>' + footerHtml();
    bindCommon(root);
  }

  window.CI_HOME = {
    renderHome: renderHome,
    renderPrograms: renderPrograms,
    renderPricing: renderPricing,
    renderLegal: renderLegal,
    navHtml: navHtml,
    footerHtml: footerHtml,
    configuratorHtml: configuratorHtml,
    renderConfigSummary: renderConfigSummary,
    bindConfig: bindConfig,
    bindCommon: bindCommon
  };
})();
