/* ==========================================================================
   CashIn — auth.js
   Login and register pages. Accounts live in Firebase Auth (email/password,
   Google, Facebook); user data is synced to Firestore by store.js.
   ========================================================================== */
(function () {
  'use strict';

  var U = window.CI_UI;
  var S = window.CI_STORE;
  var D = window.CI_DATA;

  function authShell(inner, title, sub) {
    return '' +
      '<div class="auth-page">' +
      '  <header class="site-nav"><div class="container nav-inner">' +
      '    <a href="#/" class="logo" aria-label="CashIn home">' + U.logoSvg() + '</a>' +
      '    <a href="#/" class="btn btn-ghost btn-sm">Back to home</a>' +
      '  </div></header>' +
      '  <main class="auth-main container">' +
      '    <div class="auth-card card">' +
      '      <h1 class="auth-title">' + title + '</h1>' +
      '      <p class="muted auth-sub">' + sub + '</p>' +
      inner +
      '    </div>' +
      '  </main>' +
      '</div>';
  }

  /* ---------- small helpers ---------- */

  function showError(root, sel, msg) {
    var err = root.querySelector(sel);
    if (!err) return;
    err.textContent = msg || '';
    err.hidden = !msg;
  }

  // Disables every button in the card and labels the one that was pressed.
  function setBusy(root, busy, btn, label) {
    root.querySelectorAll('.auth-card button').forEach(function (b) {
      if (busy) { b.disabled = true; }
      else { b.disabled = false; }
    });
    if (!btn) return;
    if (busy) {
      btn.dataset.label = btn.innerHTML;
      btn.classList.add('is-loading');
      if (label) btn.textContent = label;
    } else {
      btn.classList.remove('is-loading');
      if (btn.dataset.label) { btn.innerHTML = btn.dataset.label; delete btn.dataset.label; }
    }
  }

  // Last-resort safety net: if a sign-in call has not answered after `ms`, stop waiting.
  // If a session exists by then (the sign-in actually worked) we carry on to the dashboard;
  // otherwise the form is freed up with a clear message instead of spinning forever.
  function guard(promise, ms) {
    var timer;
    var timeout = new Promise(function (resolve) {
      timer = setTimeout(function () {
        var u = S.currentUser();
        resolve(u ? { ok: true, user: u }
                  : { ok: false, error: 'This is taking too long. Check your connection and try again.' });
      }, ms);
    });
    return Promise.race([promise, timeout]).then(
      function (v) { clearTimeout(timer); return v; },
      function (e) { clearTimeout(timer); throw e; }
    );
  }

  // Always lands on the dashboard, even if the hash is already #/dashboard.
  function goDashboard() {
    if (location.hash === '#/dashboard') { if (window.CI_APP) window.CI_APP.render(); }
    else location.hash = '#/dashboard';
  }

  function firstName(user) {
    return String((user && user.name) || 'trader').split(' ')[0];
  }

  // Wires the Google / Facebook buttons. `errSel` is where problems are shown.
  function bindSocial(root, errSel, welcome) {
    root.querySelectorAll('[data-provider]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        showError(root, errSel, '');
        setBusy(root, true, btn, 'Connecting…');
        var res;
        try {
          res = await guard(S.loginWithProvider(btn.dataset.provider), 45000);
        } catch (e) {
          res = { ok: false, error: (e && e.message) || 'Sign-in failed. Please try again.' };
        }
        if (res.redirected) return;           // the page is navigating to the provider
        setBusy(root, false, btn);
        if (!res.ok) {
          // Closing the popup is not an error worth shouting about.
          if (res.code === 'auth/popup-closed-by-user' || res.code === 'auth/cancelled-popup-request') return;
          showError(root, errSel, res.error);
          return;
        }
        U.toast(welcome + firstName(res.user) + '!');
        goDashboard();
      });
    });
  }

  /* ---------- login ---------- */

  function loginPage(root) {
    root.innerHTML = authShell(
      '<form id="login-form" class="form" novalidate>' +
      '  <label class="field"><span>Email</span>' +
      '    <input type="email" name="email" autocomplete="email" placeholder="you@example.com" required></label>' +
      '  <label class="field"><span>Password</span>' +
      '    <input type="password" name="password" autocomplete="current-password" placeholder="••••••••" required></label>' +
      '  <div class="auth-row"><button type="button" class="link-btn" id="forgot-pw">Forgot password?</button></div>' +
      '  <p class="form-error" id="login-error" role="alert" hidden></p>' +
      '  <button class="btn btn-primary btn-block" type="submit">Log in</button>' +
      '</form>' +
      U.socialButtons() +
      '<p class="auth-alt muted">New to CashIn? <a href="#/register">Create an account</a></p>' +
      '',
      'Welcome back', 'Log in to your Trader Hub.'
    );

    var form = root.querySelector('#login-form');
    var submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = form.elements;
      showError(root, '#login-error', '');
      setBusy(root, true, submitBtn, 'Logging in…');
      var res = await guard(S.login({ email: f.email.value, password: f.password.value }), 30000);
      setBusy(root, false, submitBtn);
      if (!res.ok) { showError(root, '#login-error', res.error); return; }
      U.toast('Welcome back, ' + firstName(res.user) + '!');
      goDashboard();
    });

    root.querySelector('#forgot-pw').addEventListener('click', async function () {
      var email = form.elements.email.value;
      showError(root, '#login-error', '');
      if (!String(email).trim()) {
        showError(root, '#login-error', 'Type your email above, then press “Forgot password?”.');
        return;
      }
      var res = await S.resetPassword(email);
      if (!res.ok) { showError(root, '#login-error', res.error); return; }
      U.toast('Password reset link sent. Check your inbox.');
    });

    bindSocial(root, '#login-error', 'Welcome back, ');
  }

  /* ---------- register ---------- */

  function registerPage(root) {
    root.innerHTML = authShell(
      '<form id="reg-form" class="form" novalidate>' +
      '  <label class="field"><span>Full name</span>' +
      '    <input type="text" name="name" autocomplete="name" placeholder="Your name" required></label>' +
      '  <label class="field"><span>Email</span>' +
      '    <input type="email" name="email" autocomplete="email" placeholder="you@example.com" required></label>' +
      '  <label class="field"><span>Password</span>' +
      '    <input type="password" name="password" autocomplete="new-password" placeholder="At least 6 characters" required></label>' +
      '  <label class="check-row"><input type="checkbox" name="terms" required>' +
      '    <span>I understand that all trading is simulated with virtual funds and rewards are based on simulated performance.</span></label>' +
      '  <p class="form-error" id="reg-error" role="alert" hidden></p>' +
      '  <button class="btn btn-primary btn-block" type="submit">' + D.BUTTONS.startChallenge + '</button>' +
      '</form>' +
      U.socialButtons() +
      '<p class="auth-alt muted">Already registered? <a href="#/login">Log in</a></p>',
      'Create your CashIn account', 'Free to register — pick your program next.'
    );

    var form = root.querySelector('#reg-form');
    var submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var f = form.elements;
      showError(root, '#reg-error', '');
      if (!f.terms.checked) {
        showError(root, '#reg-error', 'Please accept the simulated-trading disclosure.');
        return;
      }
      setBusy(root, true, submitBtn, 'Creating account…');
      var res = await guard(S.register({ name: f.name.value, email: f.email.value, password: f.password.value }), 30000);
      setBusy(root, false, submitBtn);
      if (!res.ok) { showError(root, '#reg-error', res.error); return; }
      U.toast('Account created.');
      goDashboard();
    });

    // Social buttons sign existing users in and create a profile for new ones.
    bindSocial(root, '#reg-error', 'Welcome, ');
  }

  window.CI_AUTH = { loginPage: loginPage, registerPage: registerPage };
})();
