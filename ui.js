/* ==========================================================================
   CashIn — ui.js
   Shared UI helpers: DOM building, formatting, icons, toasts, modals,
   animated numbers, SVG charts (equity curve, progress rings, meters).
   ========================================================================== */
(function () {
  'use strict';

  var D = window.CI_DATA;

  /* ----------------------------- DOM & formatting ----------------------------- */

  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtMoney(n, opts) {
    opts = opts || {};
    var cur = opts.currency || window.CI_STORE.getCurrency();
    var rate = (window.CI_STORE.getState().settings.ugxRate) || D.CURRENCY.fallbackRate;
    if (cur === 'UGX') {
      return 'UGX ' + Math.round(n * rate).toLocaleString('en-US');
    }
    return '$' + (Math.abs(n) >= 1000
      ? Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
      : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }

  function fmtSigned(n) {
    var s = (n > 0 ? '+' : n < 0 ? '−' : '') + fmtMoney(Math.abs(n));
    return s;
  }

  function pct(n, digits) {
    return (n == null ? '—' : Number(n).toFixed(digits == null ? 1 : digits) + '%');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function relTime(iso) {
    var diff = Date.now() - new Date(iso).getTime();
    var mins = Math.round(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + ' min ago';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    var days = Math.round(hrs / 24);
    if (days < 30) return days + 'd ago';
    return fmtDate(iso);
  }

  /* ----------------------------- icons (inline SVG) ----------------------------- */

  var PATHS = {
    logo: '<path d="M6 20V6a2 2 0 0 1 2-2h6a6 6 0 0 1 0 12H9"/><path d="M17 12l3-3-3-3"/>' , // stylised C + up arrow
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12.5h3"/><path d="M3 9h18"/>',
    reward: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13 7 21l5-2.5L17 21l-1.5-8"/>',
    cart: '<circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M3 4h2l2.2 11h10.3l2-7H7"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.6-3.4 2.8-5 5.5-5s4.9 1.6 5.5 5"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.6c2.3.2 4 1.7 4.5 4.4"/>',
    chart: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M7 15l4-5 3 3 5-7"/>',
    support: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.8.4-1.4.9-1.4 1.9"/><circle cx="11.5" cy="16.5" r=".6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.6 7.5l2 1.2M17.4 15.3l2 1.2M4.6 16.5l2-1.2M17.4 8.7l2-1.2"/>',
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 13.5A8 8 0 1 1 10.5 4 6.5 6.5 0 0 0 20 13.5z"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16 9.5"/>',
    cross: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    alert: '<path d="M12 3l10 17H2z"/><path d="M12 9.5v5"/><circle cx="12" cy="17" r=".6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    bolt: '<path d="M13 2 5 13h6l-1 9 8-11h-6z"/>',
    mobile: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    news: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h6M7 12h6M7 15h4"/><path d="M16 9h2v6h-2z"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 7l5 5-5 5"/><path d="M21 12H9"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3"/><path d="M10 14h4l-.5 4h-3z"/><path d="M8 21h8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3"/>',
    file: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>'
  };

  function icon(name, size, cls) {
    var p = PATHS[name] || PATHS.arrow;
    return '<svg class="icon ' + (cls || '') + '" width="' + (size || 20) + '" height="' + (size || 20) +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }

  function logoSvg() {
    return '<svg width="132" height="28" viewBox="0 0 132 28" fill="none" aria-label="CashIn">' +
      '<text x="0" y="21" font-family="Space Grotesk, Archivo, sans-serif" font-size="22" font-weight="700" fill="currentColor">Cash</text>' +
      '<text x="58" y="21" font-family="Space Grotesk, Archivo, sans-serif" font-size="22" font-weight="700" fill="#CC5500">In</text>' +
      '<path d="M67 4.5v-3.5l3.4 2.2" stroke="#CC5500" stroke-width="2.2" stroke-linecap="round" fill="none"/>' +
      '</svg>';
  }
  
  /* ----------------------------- social sign-in buttons ----------------------------- */

  function googleIn() {
    return '' +
      '<button type="button" class="social-btn google-login-btn" data-provider="google" aria-label="Continue with Google">' +
      '  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">' +
      '    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>' +
      '    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>' +
      '    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>' +
      '    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>' +
      '  </svg>' +
      '  <span>Google</span>' +
      '</button>';
  }

  function facebookIn() {
    return '' +
      '<button type="button" class="social-btn facebook-login-btn" data-provider="facebook" aria-label="Continue with Facebook">' +
      '  <svg width="18" height="18" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden="true">' +
      '    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>' +
      '  </svg>' +
      '  <span>Facebook</span>' +
      '</button>';
  }

  /* "or continue with" divider + two equal-width buttons (login and register pages). */
  function socialButtons() {
    return '' +
      '<div class="social-auth">' +
      '  <div class="social-divider"><span>or continue with</span></div>' +
      '  <div class="social-row">' + googleIn() + facebookIn() + '</div>' +
      '</div>';
  }

  /* ----------------------------- toast & modal ----------------------------- */

  var MAX_TOASTS = 3;

  function dismissToast(t) {
    if (!t || t.__gone) return;
    t.__gone = true;
    clearTimeout(t.__timer);
    t.classList.remove('show');
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
  }

  function toast(msg, kind) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    kind = kind || 'info';
    msg = String(msg == null ? '' : msg);

    // Same message already on screen? Restart its timer instead of stacking a copy.
    var existing = Array.prototype.filter.call(root.children, function (n) {
      return !n.__gone && n.textContent === msg && n.classList.contains('toast--' + kind);
    })[0];
    var life = kind === 'bad' ? 5200 : 3400;
    if (existing) {
      clearTimeout(existing.__timer);
      existing.__timer = setTimeout(function () { dismissToast(existing); }, life);
      return;
    }

    // Never let more than a few pile up: the oldest goes first.
    var live = Array.prototype.filter.call(root.children, function (n) { return !n.__gone; });
    while (live.length >= MAX_TOASTS) dismissToast(live.shift());

    var t = el('<div class="toast toast--' + kind + '" role="status">' + esc(msg) + '</div>');
    t.title = 'Click to dismiss';
    t.addEventListener('click', function () { dismissToast(t); });
    root.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('show'); });
    t.__timer = setTimeout(function () { dismissToast(t); }, life);
  }

  function modal(opts) {
    var root = document.getElementById('modal-root');
    if (!root) return;
    root.innerHTML = '';
    var wrap = el(
      '<div class="modal-backdrop" role="dialog" aria-modal="true">' +
      '  <div class="modal card">' +
      '    <button class="modal-close" aria-label="Close">&times;</button>' +
      '    <h3 class="modal-title">' + (opts.title || '') + '</h3>' +
      '    <div class="modal-body">' + (opts.body || '') + '</div>' +
      '  </div>' +
      '</div>'
    );
    root.appendChild(wrap);
    requestAnimationFrame(function () { wrap.classList.add('show'); });

    function close() {
      wrap.classList.remove('show');
      setTimeout(function () { wrap.remove(); }, 220);
    }
    wrap.querySelector('.modal-close').addEventListener('click', close);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    if (opts.onMount) opts.onMount(wrap, close);
    return { close: close, el: wrap };
  }

  /* ----------------------------- animated numbers ----------------------------- */

  function countUp(node, target, opts) {
    opts = opts || {};
    var dur = opts.duration || 900;
    var start = performance.now();
    var from = 0;
    function frame(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      var v = from + (target - from) * eased;
      node.textContent = opts.format ? opts.format(v) : Math.round(v).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ----------------------------- SVG widgets ----------------------------- */

  /* Animated progress ring. value 0..1 */
  function ringSvg(value, opts) {
    opts = opts || {};
    var size = opts.size || 148;
    var stroke = opts.stroke || 12;
    var r = (size - stroke) / 2;
    var c = 2 * Math.PI * r;
    var v = Math.max(0, Math.min(1, value || 0));
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke="var(--line)" stroke-width="' + stroke + '" fill="none"/>' +
      '<circle class="ring-progress" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke="' + (opts.color || 'var(--accent)') + '" stroke-width="' + stroke + '" fill="none" ' +
      'stroke-linecap="round" stroke-dasharray="' + c + '" stroke-dashoffset="' + c + '" data-target="' + (c * (1 - v)) + '" ' +
      'transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
      (opts.center || '') +
      '</svg>';
  }

  function animateRings(scope) {
    (scope || document).querySelectorAll('.ring-progress').forEach(function (c) {
      var target = c.getAttribute('data-target');
      // Force layout then transition to target offset.
      c.getBoundingClientRect();
      c.style.transition = 'stroke-dashoffset 1.1s cubic-bezier(.2,.7,.3,1)';
      c.setAttribute('stroke-dashoffset', target);
    });
  }

  /* Loss-usage meter with 80% / 90% markers (brief §11 alerts). */
  function meterSvg(usedPct, opts) {
    opts = opts || {};
    var w = 100;
    var used = Math.max(0, Math.min(100, usedPct || 0));
    var color = used >= 90 ? 'var(--bad)' : used >= 80 ? 'var(--accent)' : 'var(--ok)';
    return '<div class="meter">' +
      '<div class="meter-track">' +
      '<div class="meter-fill" style="width:' + used + '%;background:' + color + '"></div>' +
      '<div class="meter-mark" style="left:80%" title="80% alert"></div>' +
      '<div class="meter-mark" style="left:90%" title="90% alert"></div>' +
      '</div>' +
      '<div class="meter-legend"><span>' + used.toFixed(0) + '% used</span>' +
      '<span class="muted">' + (opts.note || '') + '</span></div>' +
      '</div>';
  }

  /* Equity curve chart with optional dashed limit lines. */
  function lineChart(points, opts) {
    opts = opts || {};
    var w = 640, h = opts.height || 220, pad = 28;
    if (!points || points.length < 2) {
      return '<div class="chart-empty muted">Not enough data to draw a curve yet.</div>';
    }
    var vals = points.map(function (p) { return p.v; });
    (opts.lines || []).forEach(function (l) { if (l.v != null) vals.push(l.v); });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    min -= span * 0.12; max += span * 0.12; span = max - min;

    function X(i) { return pad + i * (w - pad * 2) / (points.length - 1); }
    function Y(v) { return pad + (1 - (v - min) / span) * (h - pad * 2); }

    var path = points.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
    var area = path + ' L' + X(points.length - 1).toFixed(1) + ' ' + (h - pad) + ' L' + X(0).toFixed(1) + ' ' + (h - pad) + ' Z';

    var linesSvg = (opts.lines || []).map(function (l) {
      if (l.v == null) return '';
      return '<line x1="' + pad + '" x2="' + (w - pad) + '" y1="' + Y(l.v).toFixed(1) + '" y2="' + Y(l.v).toFixed(1) +
        '" stroke="' + (l.color || 'var(--accent)') + '" stroke-dasharray="5 5" stroke-width="1.2" opacity=".7"/>' +
        '<text x="' + (w - pad) + '" y="' + (Y(l.v) - 6).toFixed(1) + '" text-anchor="end" font-size="11" fill="' + (l.color || 'var(--accent)') + '">' + esc(l.label || '') + '</text>';
    }).join('');

    var up = points[points.length - 1].v >= points[0].v;
    var color = up ? 'var(--ok)' : 'var(--bad)';

    return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="Equity curve">' +
      '<defs><linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + color + '" stop-opacity=".22"/>' +
      '<stop offset="100%" stop-color="' + color + '" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      linesSvg +
      '<path d="' + area + '" fill="url(#areaFill)"/>' +
      '<path class="chart-line" d="' + path + '" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + X(points.length - 1).toFixed(1) + '" cy="' + Y(points[points.length - 1].v).toFixed(1) + '" r="4" fill="' + color + '"/>' +
      '</svg>';
  }

  /* Mini sparkline for hero mockup */
  function sparkline(vals, color) {
    var w = 220, h = 64, pad = 4;
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    var path = vals.map(function (v, i) {
      var x = pad + i * (w - pad * 2) / (vals.length - 1);
      var y = pad + (1 - (v - min) / span) * (h - pad * 2);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="sparkline"><path d="' + path + '" fill="none" stroke="' + (color || '#CC5500') + '" stroke-width="2.4" stroke-linecap="round"/></svg>';
  }

  /* Trading-day calendar heatmap (Analytics tab). */
  function heatmap(trades) {
    var days = {};
    trades.forEach(function (t) {
      var d = new Date(t.closeTime).toISOString().slice(0, 10);
      days[d] = (days[d] || 0) + t.pnl;
    });
    var cells = '';
    var today = new Date();
    for (var i = 83; i >= 0; i--) {
      var d2 = new Date(today);
      d2.setDate(d2.getDate() - i);
      var key = d2.toISOString().slice(0, 10);
      var v = days[key];
      var cls = v == null ? 'hm-none' : v > 0 ? 'hm-up' : 'hm-down';
      var opacity = v == null ? 1 : Math.min(1, 0.35 + Math.abs(v) / 250);
      cells += '<div class="hm-cell ' + cls + '" style="opacity:' + opacity + '" title="' + key + (v == null ? ' — no trades' : ' — ' + fmtSigned(v)) + '"></div>';
    }
    return '<div class="heatmap">' + cells + '</div>' +
      '<div class="meter-legend"><span class="muted">Last 12 weeks · green = profitable day</span></div>';
  }

  /* Skeleton loader block */
  function skeleton(lines) {
    var out = '<div class="skeleton-wrap">';
    for (var i = 0; i < (lines || 3); i++) out += '<div class="skeleton" style="width:' + (100 - i * 12) + '%"></div>';
    return out + '</div>';
  }

  /* Status chip colours for account / reward states */
  var STATUS_CLASS = {
    'Active': 'chip--ok', 'Phase 1': 'chip--accent', 'Phase 2': 'chip--accent',
    'Passed': 'chip--ok', 'Live': 'chip--ok', 'Breached': 'chip--bad', 'Closed': 'chip--muted',
    'active': 'chip--ok', 'inactive': 'chip--muted', 'phase1': 'chip--accent', 'phase2': 'chip--accent', 'passed': 'chip--ok', 'live': 'chip--ok',
    'breached': 'chip--bad', 'closed': 'chip--muted',
    'Requested': 'chip--accent', 'Under review': 'chip--accent', 'Approved': 'chip--ok',
    'Paid': 'chip--ok', 'Rejected': 'chip--bad', 'Pending': 'chip--accent', 'Open': 'chip--accent'
  };

  function statusLabel(status) {
    return { phase1: 'Phase 1', phase2: 'Phase 2', passed: 'Passed', live: 'Live', breached: 'Breached', closed: 'Closed', active: 'Active', inactive: 'Inactive' }[status] || status;
  }

  function chip(status) {
    return '<span class="chip ' + (STATUS_CLASS[status] || 'chip--muted') + '">' + esc(statusLabel(status)) + '</span>';
  }

  function demoBadge() {
    return '<span class="demo-badge" title="Demo data — not real trading records">DEMO</span>';
  }

  window.CI_UI = {
    el: el, esc: esc, fmtMoney: fmtMoney, fmtSigned: fmtSigned, pct: pct,
    fmtDate: fmtDate, relTime: relTime,
    icon: icon, logoSvg: logoSvg,  googleIn: googleIn, facebookIn: facebookIn, socialButtons: socialButtons,
    toast: toast, modal: modal, countUp: countUp,
    ringSvg: ringSvg, animateRings: animateRings, meterSvg: meterSvg,
    lineChart: lineChart, sparkline: sparkline, heatmap: heatmap,
    skeleton: skeleton, chip: chip, demoBadge: demoBadge, statusLabel: statusLabel
  };
})();
