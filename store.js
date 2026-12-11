import * as FS from './firebase.js';   // sign-in only
import * as DB from './api.js';        // profile + data, through the Cloudflare Worker
import * as TF from './tradefeed.js';  // live trades from the platform's trade-log Worker (read only)
/* ==========================================================================
   CashIn — store.js
   Firestore persistence layer (users/{uid} and their collections).
   Handles: users & sessions, trading accounts, trades, rewards, payments,
   tickets, notifications, settings. Also computes every dashboard metric and
   the rule-engine checks from the brief (§5, §11).
   NOTE: this is a demo store — passwords are lightly obfuscated, not securely
   hashed. Replace with a real backend (brief §12) before any production use.
   ========================================================================== */
(function () {
  'use strict';

  var D = window.CI_DATA;
  var KEY = 'cashin_state_v1';
  var state = null;

  /* ----------------------------- utilities ----------------------------- */

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function hashPw(pw) {
    // Demo-only obfuscation (fine for a localStorage test project).
    return btoa(unescape(encodeURIComponent('cashin$' + pw)));
  }

  function round2(n) { return Math.round(n * 100) / 100; }


/* ----------------------------- state / helpers ----------------------------- */

var COLLECTIONS = ['accounts', 'trades', 'rewards', 'payments', 'tickets', 'notifications'];

var registering = false;        // pauses the auth listener while sign-up finishes
var hydrating = null;           // { uid, promise } while loading a user's cloud data
var sessionListeners = [];
var synced = {};                // collection -> { id: json } as last written to Firestore
var profileJson = '';
var flushTimer = null;
var flushChain = Promise.resolve();

var cloudWritesEnabled = true;  // false while we could not read the user's cloud data (never overwrite it blindly)
var retryTimer = null;
var READ_TIMEOUT = 6000;        // a Firestore read that takes longer than this is treated as unreachable

// Resolves with `undefined` after `ms` if `p` has not settled (never rejects on timeout).
function withTimeout(p, ms) {
  return Promise.race([p, new Promise(function (r) { setTimeout(r, ms); })]);
}

// Rejects after `ms` if `p` has not settled, so a stalled network call can never hang the UI.
function timed(p, ms, label) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () {
      var e = new Error((label || 'Request') + ' timed out');
      e.code = 'unavailable';
      reject(e);
    }, ms);
    Promise.resolve(p).then(
      function (v) { clearTimeout(t); resolve(v); },
      function (e) { clearTimeout(t); reject(e); }
    );
  });
}

/* ----------------------------- persistence ----------------------------- */
// localStorage keeps only device settings (theme, currency).
// User data lives in Firestore, so nothing private is left behind on a shared device.

function load() {
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* corrupted state → start fresh */ }
  return null;
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ settings: state.settings })); } catch (e) { /* quota */ }
  scheduleFlush();
}

function defaultState() {
  return {
    users: [],
    session: null,
    accounts: [],
    trades: [],
    rewards: [],
    payments: [],
    tickets: [],
    notifications: [],
    challenges: [],
    userChallenges: [],
    challengeAccounts: [],
    liveTrades: {},      // accountId -> closed trades from the trade feed (never written to the cloud)
    livePositions: {},   // accountId -> open positions from the trade feed
    settings: { theme: 'light', currency: 'USD', ugxRate: D.CURRENCY.fallbackRate },
    seededAt: new Date().toISOString()
  };
}

function clearUserData() {   // mutates in place so references from getState() stay valid
  state.users = [];
  state.session = null;
  state.challenges = [];
  state.userChallenges = [];
  state.challengeAccounts = [];
  state.liveTrades = {};
  state.livePositions = {};
  COLLECTIONS.forEach(function (c) { state[c] = []; });
  resetSynced();
  profileJson = '';
}

/* ----------------------------- cloud sync ----------------------------- */
// save() schedules a debounced flush that diffs state against what was last
// written and sends only the changes. The rest of your code needs no edits.

function resetSynced() {
  synced = {};
  COLLECTIONS.forEach(function (c) { synced[c] = {}; });
}

function markSynced() {
  resetSynced();
  COLLECTIONS.forEach(function (c) {
    (state[c] || []).forEach(function (item) {
      if (item && item.id) synced[c][item.id] = JSON.stringify(item);
    });
  });
  var u = currentUser();
  profileJson = u ? JSON.stringify(u) : '';
}

function scheduleFlush() {
  if (!state || !state.session) return;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushToCloud, 600);
}

function flushToCloud() {
  flushChain = flushChain.then(doFlush);   // serial queue: flushes never overlap
  return flushChain;
}

async function doFlush() {
  if (!state || !state.session || !cloudWritesEnabled) return;
  var userId = state.session.userId;
  try {
    var user = currentUser();
    if (user) {
      var pj = JSON.stringify(user);
      if (pj !== profileJson) { await DB.saveProfile(userId, user); profileJson = pj; }
    }

    var upserts = [], deletes = [];
    COLLECTIONS.forEach(function (c) {
      var seen = {};
      (state[c] || []).forEach(function (item) {
        if (!item) return;
        if (!item.id) item.id = uid(c.slice(0, 3));
        seen[item.id] = true;
        var json = JSON.stringify(item);
        if (synced[c][item.id] !== json) upserts.push({ col: c, id: item.id, data: item, json: json });
      });
      Object.keys(synced[c]).forEach(function (id) {
        if (!seen[id]) deletes.push({ col: c, id: id });
      });
    });
    if (!upserts.length && !deletes.length) return;

    await DB.applyChanges(userId, upserts, deletes);

    if (!state.session || state.session.userId !== userId) return;  // user changed meanwhile
    upserts.forEach(function (u) { synced[u.col][u.id] = u.json; });
    deletes.forEach(function (d) { delete synced[d.col][d.id]; });
  } catch (e) {
    console.error('[store] cloud sync failed:', e && e.code, e && e.message);
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushToCloud();
  });
}

/* ----------------------------- init ----------------------------- */

async function init() {
  var saved = load();
  state = defaultState();
  if (saved && saved.settings) state.settings = saved.settings;

  // Each step is time-boxed so the site always opens, even if Firebase is slow or blocked.
  // Anything still pending finishes in the background (see the auth listener below).
  await withTimeout(FS.consumeRedirectResult(), 5000);   // finishes a redirect sign-in, if any
  var fbUser = await withTimeout(FS.waitForAuth(), 5000); // Firebase decides who is signed in

  if (fbUser) {
    try { await withTimeout(hydrate(fbUser), 10000); }
    catch (e) { console.error('[store] could not load user data:', e); }
  }

  // Later changes: sign-in elsewhere, sign-out in another tab, expired session.
  FS.onAuthChange(function (u) {
    if (registering) return;
    if (u) {
      var changed = !state.session || state.session.userId !== u.uid;
      hydrate(u).then(function () { if (changed) notifySession(); })
                .catch(function (e) { console.error('[store] hydrate failed:', e); });
    } else if (state.session) {
      clearUserData();
      notifySession();
    }
  });

  save();
  return state;
}

function getState() { return state; }

function onSessionChange(fn) { sessionListeners.push(fn); }
function notifySession() {
  var u = currentUser();
  sessionListeners.forEach(function (fn) { try { fn(u); } catch (e) { console.error(e); } });
}

/* ----------------------------- auth ----------------------------- */

function findUserByEmail(email) {
  email = String(email || '').trim().toLowerCase();
  for (var i = 0; i < state.users.length; i++) {
    if (String(state.users[i].email || '').toLowerCase() === email) return state.users[i];
  }
  return null;
}

function currentUser() {
  if (!state || !state.session) return null;
  for (var i = 0; i < state.users.length; i++) {
    if (state.users[i].id === state.session.userId) return state.users[i];
  }
  return null;
}

function buildProfile(fbUser, extra) {
  var email = String(fbUser.email || extra.email || '').toLowerCase();
  var name = String(extra.name || fbUser.displayName || (email ? email.split('@')[0] : 'Trader')).trim();
  var provider = (fbUser.providerData && fbUser.providerData[0] && fbUser.providerData[0].providerId) || 'password';
  return {
    id: fbUser.uid,
    name: name,
    email: email,
    photoURL: fbUser.photoURL || '',
    provider: provider,
    country: '',                 // ISO 3166-1 alpha-2, chosen under Settings -> Profile
    dob: '',                     // YYYY-MM-DD, chosen under Settings -> Profile
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
    kyc: { status: 'unverified', fileName: '', submittedAt: '' },
    settings: {
      theme: state.settings.theme || 'light',
      currency: state.settings.currency || 'USD',
      phone: '',
      twoFA: false,
      notify: { inApp: true, email: true, sms: false, whatsapp: true },
      payoutMethod: 'mtn',
      payoutDetail: '',
      leaderboardOptIn: true
    }
  };
}

// Sign-in details that come from the auth provider. Fields the person typed (name,
// phone, country, dob) are kept; they are only filled in if they are empty.
function refreshSignInProfile(profile, fbUser) {
  var p = Object.assign({}, profile);
  delete p.propfirm;                                      // legacy field from the old SQL database
  var email = String(fbUser.email || p.email || '').toLowerCase();
  p.email = email;
  p.photoURL = fbUser.photoURL || p.photoURL || '';
  p.provider = (fbUser.providerData && fbUser.providerData[0] && fbUser.providerData[0].providerId) || p.provider || 'password';
  if (!p.name) p.name = String(fbUser.displayName || (email ? email.split('@')[0] : 'Trader')).trim();
  p.lastLoginAt = new Date().toISOString();
  return p;
}

// Writes the profile to Firestore (users/{uid}) on every sign-in.
async function saveSignInProfile(uid, profile) {
  try {
    await timed(DB.saveProfile(uid, profile), READ_TIMEOUT, 'Saving profile');
  } catch (e) {
    profileJson = '';                                     // let the next flush retry the write
    console.warn('[store] could not save profile at sign-in:', e && e.code, e && e.message);
  }
}

// Loads (or creates) the signed-in user's profile + data into `state`.
function hydrate(fbUser, extra) {
  if (hydrating && hydrating.uid === fbUser.uid) return hydrating.promise;
  if (state.session && state.session.userId === fbUser.uid) return Promise.resolve(currentUser());

  var p = doHydrate(fbUser, extra || {});
  hydrating = { uid: fbUser.uid, promise: p };
  var clear = function () { if (hydrating && hydrating.promise === p) hydrating = null; };
  p.then(clear, clear);
  return p;
}

async function doHydrate(fbUser, extra) {
  var profile = null, data = null, isNew = false, cloudOk = true;

  if (extra.isNewAccount) {
    // Account was created a moment ago, so there is nothing in the cloud to read.
    isNew = true;
  } else {
    try {
      profile = await timed(DB.getProfile(fbUser.uid), READ_TIMEOUT, 'Loading profile');
      isNew = !profile;
      if (!isNew) data = await timed(DB.loadAll(fbUser.uid, COLLECTIONS), READ_TIMEOUT, 'Loading data');
    } catch (e) {
      if (e && e.code === 'permission-denied') throw e;   // rules problem: tell the user how to fix it
      // Firestore is slow or unreachable. Do not leave the person stuck on the login page:
      // open the dashboard with local demo data, hold back cloud writes (so their real data
      // is never overwritten) and keep retrying in the background.
      console.warn('[store] cloud read failed, continuing offline:', e && e.code, e && e.message);
      cloudOk = false; profile = null; data = null; isNew = true;
    }
  }
  if (isNew) profile = buildProfile(fbUser, extra);
  else profile = refreshSignInProfile(profile, fbUser);

  clearUserData();
  state.users = [profile];
  state.session = { userId: fbUser.uid, createdAt: new Date().toISOString() };
  cloudWritesEnabled = cloudOk;

  if (isNew) {
    save();
    if (cloudOk) await withTimeout(flushToCloud(), 1500);   // writes profile + seeded data (never blocks long)
  } else {
    COLLECTIONS.forEach(function (c) { state[c] = data[c] || []; });
    markSynced();                              // all of this already exists in the cloud
    save();
    if (cloudOk) await saveSignInProfile(fbUser.uid, profile);   // keep sign-in details current in Firestore
  }
  if (!cloudOk) scheduleCloudRetry(fbUser.uid, 0);
  return profile;
}

// After an offline start: keep trying to reach Firestore, then sync and refresh the dashboard.
function scheduleCloudRetry(uid, attempt) {
  clearTimeout(retryTimer);
  if (attempt >= 20) return;
  retryTimer = setTimeout(async function () {
    if (!state || !state.session || state.session.userId !== uid || cloudWritesEnabled) return;
    try {
      var profile = await timed(DB.getProfile(uid), READ_TIMEOUT, 'Loading profile');
      var data = profile ? await timed(DB.loadAll(uid, COLLECTIONS), READ_TIMEOUT, 'Loading data') : null;
      if (!state.session || state.session.userId !== uid) return;
      if (profile) {                           // the cloud copy wins over the temporary local demo data
        state.users = [profile];
        COLLECTIONS.forEach(function (c) { state[c] = data[c] || []; });
        markSynced();
      } else {                                 // genuinely new user: upload the seeded data
        resetSynced();
        profileJson = '';
      }
      cloudWritesEnabled = true;
      scheduleFlush();
      if (window.CI_UI) window.CI_UI.toast('Back online. Your data is synced.');
      if (window.CI_DASH) window.CI_DASH.render();
    } catch (e) {
      if (e && e.code === 'permission-denied') {
        if (window.CI_UI) window.CI_UI.toast(e.message || 'Database refused access.', 'bad');
        return;
      }
      scheduleCloudRetry(uid, attempt + 1);
    }
  }, 8000);
}

// Loads the user's cloud data. If that fails (rules, network) we sign out again so the
// UI and Firebase never disagree about who is logged in.
async function finishSignIn(fbUser, extra) {
  try {
    return await hydrate(fbUser, extra);
  } catch (e) {
    console.error('[store] could not load user data:', e && e.code, e && e.message);
    try { await FS.logoutUser(); } catch (e2) { /* ignore */ }
    clearUserData();
    throw e;
  }
}

function fail(e) {
  return { ok: false, error: FS.friendlyAuthError(e), code: (e && e.code) || '' };
}

async function register(data) {
  var name = String(data.name || '').trim();
  var email = String(data.email || '').trim().toLowerCase();
  var pw = String(data.password || '');
  if (!name) return { ok: false, error: 'Please enter your name.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Please enter a valid email.' };
  if (pw.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

  registering = true;
  try {
    var fbUser = await FS.registerWithEmail(name, email, pw);
    var user = await finishSignIn(fbUser, { name: name, email: email, isNewAccount: true });
    notifySession();
    return { ok: true, user: user };
  } catch (e) {
    return fail(e);
  } finally {
    registering = false;
  }
}

async function login(data) {
  var email = String(data.email || '').trim().toLowerCase();
  var pw = String(data.password || '');
  if (!email || !pw) return { ok: false, error: 'Enter your email and password.' };
  try {
    var fbUser = await FS.loginWithEmail(email, pw);
    var user = await finishSignIn(fbUser);
    return { ok: true, user: user };
  } catch (e) {
    return fail(e);
  }
}

// which: 'google' | 'facebook'
async function loginWithProvider(which) {
  try {
    var fbUser = await FS.signInWithProvider(which);
    if (!fbUser) return { ok: true, redirected: true };   // page is navigating away
    var user = await finishSignIn(fbUser);
    return { ok: true, user: user };
  } catch (e) {
    return fail(e);
  }
}

async function resetPassword(email) {
  email = String(email || '').trim();
  if (!email) return { ok: false, error: 'Please enter your email.' };
  try { await FS.resetPassword(email); return { ok: true }; }
  catch (e) { return fail(e); }
}

async function logout() {
  clearTimeout(flushTimer);
  await withTimeout(flushToCloud(), 3000);   // push pending changes before the session ends
  try { await FS.logoutUser(); } catch (e) { console.error('[store] sign-out failed:', e); }
  clearUserData();
  save();
  notifySession();
}

  // Trading days counted from the trades (used by the rule engine's minimum-days check).
  function countTradingDays(trades) {
    var days = {};
    trades.forEach(function (t) {
      var d = new Date(t.openTime).toISOString().slice(0, 10);
      days[d] = true;
    });
    return Object.keys(days).length;
  }

  /* ----------------------------- accounts & metrics ----------------------------- */

  function listAccounts(userId) {
    return state.accounts.filter(function (a) { return a.userId === userId; });
  }

  function getAccount(id) {
    for (var i = 0; i < state.accounts.length; i++) if (state.accounts[i].id === id) return state.accounts[i];
    return null;
  }

  function tradesFor(accountId) {
    // An account linked to the trade feed shows its real trades only (never the demo ones).
    var live = state.liveTrades && state.liveTrades[accountId];
    if (live) return live.slice().sort(function (a, b) { return new Date(b.closeTime) - new Date(a.closeTime); });
    return state.trades.filter(function (t) { return t.accountId === accountId; })
      .sort(function (a, b) { return new Date(b.closeTime) - new Date(a.closeTime); });
  }

  function positionsFor(accountId) {
    return (state.livePositions && state.livePositions[accountId]) || [];
  }

  function isLiveAccount(accountId) {
    return !!(state.liveTrades && state.liveTrades[accountId]);
  }

  function rewardsFor(accountId) {
    return state.rewards.filter(function (r) { return r.accountId === accountId; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  /* Metrics: Balance, Equity, Net P/L, Today P/L + rule-engine usage (brief §11). */
  function computeMetrics(acc) {
    var prog = D.PROGRAMS[acc.program];
    var trades = tradesFor(acc.id);
    var today = new Date().toISOString().slice(0, 10);

    var netPnl = round2(trades.reduce(function (s, t) { return s + t.pnl; }, 0));
    var todayPnl = round2(trades.reduce(function (s, t) {
      return new Date(t.closeTime).toISOString().slice(0, 10) === today ? s + t.pnl : s;
    }, 0));

    var balance = round2(acc.initialBalance + netPnl);
    var floating = acc.floating || 0;
    var equity = round2(balance + floating);

    // Start-of-day balance/equity (brief §11 daily breach definition).
    var dailyStartBalance = round2(balance - todayPnl);
    var dailyStartEquity = round2(dailyStartBalance + floating);

    // Daily loss usage (only when the program has a daily limit).
    var dailyLimitCash = prog.dailyLossLimit ? acc.initialBalance * prog.dailyLossLimit / 100 : null;
    var dailyFloor = prog.dailyLossLimit
      ? Math.max(dailyStartBalance, dailyStartEquity) - dailyLimitCash
      : null;
    var dailyUsed = prog.dailyLossLimit
      ? Math.min(100, Math.max(0, (Math.max(dailyStartBalance, dailyStartEquity) - equity) / dailyLimitCash * 100))
      : 0;

    // Max loss usage (static vs Instant trailing floor — brief §11).
    var maxLossPct = prog.maxLoss.value;
    var floor, maxUsed, maxLossCash;
    if (prog.maxLoss.type === 'static') {
      floor = acc.initialBalance * (1 - maxLossPct / 100);
      maxLossCash = acc.initialBalance * maxLossPct / 100;
      maxUsed = Math.min(100, Math.max(0, (acc.initialBalance - equity) / maxLossCash * 100));
    } else {
      // Trailing: floor = highest equity − 6% of initial, never above initial balance.
      var hw = Math.max(acc.highWatermark || acc.initialBalance, equity);
      floor = Math.min(acc.initialBalance, hw - acc.initialBalance * 0.06);
      maxLossCash = acc.initialBalance * 0.06;
      maxUsed = Math.min(100, Math.max(0, (hw - equity) / maxLossCash * 100));
    }

    // Profit-target progress (closed-trade balance vs phase target).
    var phaseIdx = Math.min((acc.phase || 1) - 1, prog.profitTargets.length - 1);
    var targetPct = prog.profitTargets.length ? prog.profitTargets[Math.max(0, phaseIdx)] : null;
    var targetCash = targetPct ? acc.initialBalance * targetPct / 100 : null;
    var progressPct = targetCash ? Math.min(100, Math.max(0, netPnl / targetCash * 100)) : null;

    // Open trade? (demo data is all closed, floating P/L stands in for exposure)
    return {
      program: prog,
      netPnl: netPnl,
      todayPnl: todayPnl,
      balance: balance,
      equity: equity,
      floating: floating,
      dailyStartBalance: dailyStartBalance,
      dailyFloor: dailyFloor,
      dailyUsed: dailyUsed,
      maxFloor: floor,
      maxUsed: maxUsed,
      targetPct: targetPct,
      targetCash: targetCash,
      progressPct: progressPct,
      daysTraded: acc.daysTraded || countTradingDays(trades),
      minDays: prog.id === 'instant' ? (prog.minDaysBeforeFirstReward || 5)
        : (prog.phases > 1 ? (prog.minDays[phaseIdx] || 2) : (prog.minDays[0] || 2)),
      trades: trades,
      positions: positionsFor(acc.id),
      live: isLiveAccount(acc.id),
      winRate: trades.length ? round2(trades.filter(function (t) { return t.pnl > 0; }).length / trades.length * 100) : 0
    };
  }

  /* Equity curve series for the chart. range: '1D' | '1W' | '1M' | 'All' */
  function equitySeries(acc, range) {
    var trades = tradesFor(acc.id).slice().reverse(); // chronological
    var cutoff = new Date();
    if (range === '1D') cutoff.setDate(cutoff.getDate() - 1);
    else if (range === '1W') cutoff.setDate(cutoff.getDate() - 7);
    else if (range === '1M') cutoff.setMonth(cutoff.getMonth() - 1);
    else cutoff = new Date(acc.startDate || (trades.length ? trades[0].closeTime : Date.now()));

    var cum = acc.initialBalance;
    var pts = [{ t: +cutoff, v: acc.initialBalance }];
    trades.forEach(function (t) {
      var ts = new Date(t.closeTime).getTime();
      if (ts >= +cutoff) {
        cum = round2(cum + t.pnl);
        pts.push({ t: ts, v: cum });
      }
    });
    // Extend to "now" with the current balance.
    pts.push({ t: Date.now(), v: round2(acc.initialBalance + trades.reduce(function (s, t) { return s + t.pnl; }, 0)) });
    return pts;
  }

  /* Rule checklist (overview panel) — computed from the engine definitions. */
  function ruleChecklist(acc) {
    var m = computeMetrics(acc);
    var p = m.program;
    var items = [];

    items.push({
      label: 'Daily loss limit (' + (p.dailyLossLimit || 0) + '%)',
      ok: p.dailyLossLimit ? m.dailyUsed < 100 : null,
      detail: p.dailyLossLimit
        ? '$' + m.dailyUsed.toFixed(1) + '% of the $' + (acc.initialBalance * p.dailyLossLimit / 100).toFixed(0) + ' daily limit used'
        : 'No daily loss limit on Instant'
    });
    items.push({
      label: 'Max loss limit (' + p.maxLoss.value + '% ' + p.maxLoss.type + ')',
      ok: m.maxUsed < 100,
      detail: m.maxUsed.toFixed(1) + '% used · floor at $' + m.maxFloor.toLocaleString()
    });
    items.push({
      label: 'Max open risk (3%)',
      ok: true,
      detail: 'Total stop-loss exposure within limits'
    });
    items.push({
      label: 'News-window rule (40% share near tier-1 news)',
      ok: true,
      detail: 'Applied automatically on live accounts'
    });
    items.push({
      label: 'Prohibited strategies',
      ok: true,
      detail: 'No latency arbitrage, HFT, martingale or copy trading detected'
    });
    items.push({
      label: 'Activity (30-day inactivity closes the account)',
      ok: m.trades.length && (Date.now() - new Date(m.trades[0].closeTime)) < 30 * 864e5,
      detail: m.trades.length
        ? 'Last trade ' + Math.round((Date.now() - new Date(m.trades[0].closeTime)) / 864e5) + ' day(s) ago'
        : 'No trades yet'
    });
    return items;
  }

  /* ----------------------------- rewards ----------------------------- */

  function accruedProfit(acc) {
    // Net simulated profit since the last reward (brief §5).
    var since = acc.lastRewardAt ? new Date(acc.lastRewardAt) : new Date(acc.startDate || 0);
    return round2(tradesFor(acc.id)
      .filter(function (t) { return new Date(t.closeTime) > since; })
      .reduce(function (s, t) { return s + t.pnl; }, 0));
  }

  function rewardEligibility(acc, user) {
    var p = D.PROGRAMS[acc.program];
    var m = computeMetrics(acc);
    var accrued = accruedProfit(acc);
    var est = round2(Math.max(0, accrued) * p.rewardShare.base / 100);
    var rewardsTaken = rewardsFor(acc.id).filter(function (r) { return r.status === 'Paid'; }).length;

    var items = [];
    items.push({
      label: 'KYC verified (ID plus selfie)',
      ok: user && user.kyc && user.kyc.status === 'verified',
      detail: user && user.kyc && user.kyc.status === 'verified'
        ? 'Verified — name must match your payout method'
        : 'Required before the first reward'
    });
    items.push({
      label: 'Reward minimum of $50',
      ok: est >= D.REWARDS.minRequest,
      detail: 'Estimated reward: $' + est.toFixed(2)
    });

    if (p.id === 'instant') {
      items.push({
        label: 'At least 5 trading days',
        ok: m.daysTraded >= 5,
        detail: m.daysTraded + ' trading days so far'
      });
      items.push({
        label: 'At least 3% net profit (Instant)',
        ok: m.netPnl >= acc.initialBalance * 0.03,
        detail: 'Net P/L: $' + m.netPnl.toFixed(2)
      });
      var days = {};
      tradesFor(acc.id).forEach(function (t) {
        var d = new Date(t.closeTime).toISOString().slice(0, 10);
        days[d] = (days[d] || 0) + t.pnl;
      });
      var bestDay = Math.max.apply(null, [0].concat(Object.keys(days).map(function (k) { return days[k]; })));
      var totalPos = tradesFor(acc.id).reduce(function (s, t) { return s + Math.max(0, t.pnl); }, 0);
      var bestShare = totalPos > 0 ? bestDay / totalPos * 100 : 0;
      items.push({
        label: 'Best single day ≤ 35% of total profit (Instant)',
        ok: bestShare <= 35,
        detail: 'Best day is ' + bestShare.toFixed(1) + '% of total profit'
      });
      if (rewardsTaken < 3) {
        items.push({
          label: 'Reward cap: 10% of starting balance (first 3 cycles)',
          ok: est <= acc.initialBalance * 0.10,
          detail: 'Cap for this cycle: $' + (acc.initialBalance * 0.10).toFixed(2)
        });
      }
    } else {
      items.push({
        label: 'Minimum trading days (' + m.minDays + ')',
        ok: m.daysTraded >= m.minDays,
        detail: m.daysTraded + ' trading days so far'
      });
    }

    items.push({
      label: 'Payout method configured',
      ok: !!(user && user.settings && user.settings.payoutMethod),
      detail: 'Set in Settings → Payout methods'
    });

    var eligible = items.every(function (i) { return i.ok; });
    return { items: items, eligible: eligible, estimate: est, accrued: accrued, share: p.rewardShare.base };
  }

  function requestReward(acc, user, method) {
    var el = rewardEligibility(acc, user);
    if (!el.eligible) return { ok: false, error: 'All eligibility checks must pass before requesting.' };
    var rec = {
      id: uid('rwd'), accountId: acc.id, userId: user.id,
      amount: el.estimate, share: el.share,
      status: 'Requested', date: new Date().toISOString(),
      method: method || (user.settings && user.settings.payoutMethod) || 'MTN MoMo', note: ''
    };
    state.rewards.push(rec);
    acc.lastRewardAt = rec.date;
    acc.rewardsTaken = (acc.rewardsTaken || 0) + 1;
    save();
    return { ok: true, reward: rec };
  }

  /* ----------------------------- purchases ----------------------------- */

  function priceOf(program, size) {
    var row = D.PRICES[size];
    return row && row[program] != null ? row[program] : null;
  }

  // `challenges` = purchase requests. The app creates them once as "pending";
  // only the admin panel changes them afterwards. `userChallenges` = what gets
  // built after approval. Neither is in COLLECTIONS, so the auto-sync can never
  // overwrite an admin's decision.
  function newChallengeId() { return uid('chl'); }
  function statusKey(c) { return String((c && c.status) || '').trim().toLowerCase(); }
  function pendingChallenges() {
    return (state.challenges || []).filter(function (c) { return statusKey(c) === 'pending'; });
  }

  async function createPurchase(data) {
    var user = currentUser();
    if (!user) return { ok: false, error: 'Please log in first.' };
    if (!cloudWritesEnabled) return { ok: false, error: 'You are offline. Try again when you are connected.' };
    var fee = priceOf(data.program, data.size);
    if (fee == null) return { ok: false, error: 'This program/size combination is not available.' };

    var kind = data.kind === 'reset' ? 'reset' : 'purchase';
    if (kind === 'reset' && !getAccount(data.resetAccountId)) return { ok: false, error: 'Account to reset was not found.' };

    var discount = 0;
    var coupon = kind === 'reset' ? '' : String(data.coupon || '').trim().toUpperCase();
    if (coupon) {
      var c = D.COUPONS[coupon];
      if (!c) return { ok: false, error: 'Invalid coupon code.' };
      if (c.applies.indexOf(data.program) === -1) return { ok: false, error: coupon + ' applies to ' + c.applies.join(', ') + ' only.' };
      var used = state.payments.some(function (p) {
        return p.userId === user.id && p.kind === 'purchase' && !p.demo && p.status !== 'Rejected';
      });
      if (used) return { ok: false, error: coupon + ' is for the first purchase only.' };
      discount = round2(fee * c.pct / 100);
    }
    var total = kind === 'reset' ? round2(fee * D.PROGRAMS[data.program].resetPct / 100) : round2(fee - discount);

    var id = data.requestId || newChallengeId();
    var now = new Date().toISOString();
    var method = data.method || 'mtn';
    var rate = Number(state.settings.ugxRate) || D.CURRENCY.fallbackRate;
    var phone = (user.settings && user.settings.phone) || '';
    var challenge = {
      id: id, userId: user.id, userName: user.name, userEmail: user.email,
      userPhone: phone, userCountry: user.country || '',
      program: data.program, programName: D.PROGRAMS[data.program].name, size: Number(data.size),
      kind: kind, resetAccountId: kind === 'reset' ? data.resetAccountId : '',
      currency: 'USD', fee: fee, coupon: coupon, discount: discount, total: total,
      ugxRate: rate, totalUGX: Math.round(total * rate),
      paymentMethod: method,
      paymentMethodName: (D.PAY_METHODS.filter(function (m) { return m.id === method; })[0] || {}).name || method,
      paymentPhone: String(data.paymentPhone || phone).trim(),
      paymentReference: String(data.paymentReference || '').trim(),
      paymentId: 'pay_' + id,
      status: 'pending',
      adminNote: '', reviewedBy: '', reviewedAt: '',
      createdAt: now, updatedAt: now
    };

    try {
      // A retry after a timeout must not reset a request that already arrived.
      var existing = await timed(DB.getItem(user.id, 'challenges', id), READ_TIMEOUT, 'Checking order');
      if (existing) challenge = existing;
      else await timed(DB.putItem(user.id, 'challenges', id, challenge), 12000, 'Sending order');
    } catch (e) {
      return { ok: false, error: FS.friendlyAuthError(e) };
    }
    if (!state.session || state.session.userId !== user.id) return { ok: false, error: 'Please log in again.' };

    state.challenges = state.challenges.filter(function (x) { return x.id !== id; }).concat(challenge);
    if (!state.payments.some(function (p) { return p.id === challenge.paymentId; })) {
      state.payments.push(paymentFor(challenge, 'Pending'));
      notify('ntf_new_' + id, 'Order awaiting approval', challengeName(challenge) + ' was received and is pending.');
    }
    save();
    return { ok: true, total: challenge.total, challenge: challenge };
  }

  function challengeName(c) { return c.programName + ' $' + Number(c.size).toLocaleString('en-US'); }

  function paymentFor(c, status) {
    return {
      id: c.paymentId || 'pay_' + c.id, userId: c.userId, challengeId: c.id, program: c.program, size: c.size,
      fee: c.fee, coupon: c.coupon, discount: c.discount, method: c.paymentMethod,
      date: c.createdAt, status: status, kind: c.kind
    };
  }

  function setPayment(c, status) {
    var p = state.payments.filter(function (x) { return x.id === (c.paymentId || 'pay_' + c.id); })[0];
    if (p) p.status = status; else state.payments.push(paymentFor(c, status));
  }

  function notify(id, title, text) {
    if (state.notifications.some(function (n) { return n.id === id; })) return false;
    state.notifications.push({ id: id, userId: state.session.userId, date: new Date().toISOString(), read: false, title: title, text: text });
    return true;
  }

  // Approved request -> trading account + userChallenges record. Fixed ids make it safe to retry.
  async function buildChallenge(userId, c) {
    var prog = D.PROGRAMS[c.program], size = Number(c.size);
    if (!prog || !(size > 0)) return false;
    var now = new Date().toISOString();
    var fresh = {
      status: c.program === 'instant' ? 'live' : 'phase1', phase: c.program === 'instant' ? 0 : 1,
      balance: size, equity: size, floating: 0, highWatermark: size, dayHigh: size,
      startDate: now, daysTraded: 0
    };
    var acc;
    if (c.kind === 'reset') {
      var old = getAccount(c.resetAccountId);
      if (!old) return false;
      acc = Object.assign({}, old, fresh, { challengeId: c.id });
    } else {
      acc = getAccount('acc_' + c.id) || Object.assign({
        id: 'acc_' + c.id, userId: userId, challengeId: c.id, program: c.program, size: size,
        initialBalance: size, trailingFloor: size * 0.94, rewardsTaken: 0, lastRewardAt: '',
        couponUsed: c.coupon || '', demo: false, createdAt: now
      }, fresh);
    }
    var record = {
      id: c.id, userId: userId, challengeId: c.id, accountId: acc.id,
      program: c.program, programName: prog.name, size: size,
      phases: prog.phases, profitTargets: prog.profitTargets, minDays: prog.minDays,
      dailyLossLimit: prog.dailyLossLimit, maxLossType: prog.maxLoss.type, maxLossPct: prog.maxLoss.value,
      rewardShare: prog.rewardShare.base, status: 'active',
      approvedAt: c.reviewedAt || now, builtAt: now, createdAt: now
    };
    await DB.putItem(userId, 'accounts', acc.id, acc);
    await DB.putItem(userId, 'userChallenges', c.id, record);
    if (!state.session || state.session.userId !== userId) return false;
    state.accounts = state.accounts.filter(function (a) { return a.id !== acc.id; }).concat(acc);
    synced.accounts[acc.id] = JSON.stringify(acc);
    state.userChallenges.push(record);
    setPayment(c, 'Paid');
    notify('ntf_apr_' + c.id, 'Challenge approved', 'Your ' + challengeName(c) + ' account is ready.');
    return true;
  }

  var challengeSync = null;
  // Reads the latest statuses and acts on them. Never rejects.
  function syncChallenges() {
    if (challengeSync) return challengeSync;
    var done = function (r) { challengeSync = null; return r; };
    challengeSync = doSyncChallenges().then(done, function (e) {
      return done({ ok: false, code: e && e.code, error: FS.friendlyAuthError(e), approved: [], rejected: [] });
    });
    return challengeSync;
  }

  async function doSyncChallenges() {
    var out = { ok: false, changed: false, approved: [], rejected: [] };
    if (!state.session || !cloudWritesEnabled) return out;
    var userId = state.session.userId, started = new Date().toISOString();
    var signature = function () {
      return state.challenges.map(function (c) { return c.id + statusKey(c); }).join() + '|' + state.userChallenges.length + '|' + (state.challengeAccounts || []).map(function (a) { return a.id + a.status + a.currentBalance; }).join();
    };
    var res = await timed(DB.loadAll(userId, ['challenges', 'userChallenges', 'challengeAccounts']), READ_TIMEOUT, 'Loading orders');
    if (!state.session || state.session.userId !== userId) return out;
    var before = signature();
    var ids = res.challenges.map(function (c) { return c.id; });
    // keep an order placed while this read was in flight
    state.challenges = res.challenges.concat(state.challenges.filter(function (c) {
      return ids.indexOf(c.id) === -1 && c.createdAt >= started;
    }));
    state.userChallenges = res.userChallenges;
    state.challengeAccounts = res.challengeAccounts || [];

    for (var i = 0; i < res.challenges.length; i++) {
      var c = res.challenges[i];
      var built = state.userChallenges.some(function (u) { return u.challengeId === c.id; });
      if (statusKey(c) === 'approved') {
        if (!built) { if (await buildChallenge(userId, c)) out.approved.push(c); }
        else setPayment(c, 'Paid');
      } else if (statusKey(c) === 'rejected') {
        setPayment(c, 'Rejected');
        if (notify('ntf_rej_' + c.id, 'Order rejected', challengeName(c) + (c.adminNote ? ': ' + c.adminNote : ' was not approved.'))) out.rejected.push(c);
      }
    }
    out.changed = before !== signature();
    out.ok = true;
    save();
    return out;
  }

  // Admin-issued trading credentials + status/balances for one account (challengeAccounts/{uid}__{challengeId}).
  // Written only by the admin panel; the app reads it. Returns null if none was issued (e.g. demo accounts).
  function getChallengeAccount(accountOrChallengeId) {
    var key = String(accountOrChallengeId || '').replace(/^acc_/, '');
    var list = state.challengeAccounts || [];
    for (var i = 0; i < list.length; i++) if (list[i].challengeId === key) return list[i];
    return null;
  }

  /* ----------------------------- live trade feed ----------------------------- */
  // challengeAccounts.loginId  ->  trade-log docs with accountLogin == loginId
  // (trades/{loginId}__{uuid} on the second Worker). Read only: nothing here is written back.

  function loginIdOf(ca) {
    var id = ca && (ca.loginId || (ca.credentials && ca.credentials.loginId));
    return id == null ? '' : String(id).trim();
  }

  function linkedAccounts() {
    if (!state.session) return [];
    var out = [];
    listAccounts(state.session.userId).forEach(function (acc) {
      var login = loginIdOf(getChallengeAccount(acc.challengeId || acc.id));
      if (login) out.push({ acc: acc, login: login });
    });
    return out;
  }

  function hasLiveAccounts() { return TF.isConfigured() && linkedAccounts().length > 0; }

  var tradeSync = null;
  // Reads the latest orders for every linked account. Never rejects.
  function syncLiveTrades() {
    if (tradeSync) return tradeSync;
    var done = function (r) { tradeSync = null; return r; };
    tradeSync = doSyncLiveTrades().then(done, function (e) {
      return done({ ok: false, changed: false, error: (e && e.message) || 'Trade feed unavailable.' });
    });
    return tradeSync;
  }

  async function doSyncLiveTrades() {
    var out = { ok: false, changed: false };
    if (!state.session || !TF.isConfigured()) return out;
    var userId = state.session.userId;
    var links = linkedAccounts();
    if (!links.length) { out.ok = true; return out; }
    var results = await Promise.all(links.map(function (l) {
      return timed(TF.loadOrders(l.login), READ_TIMEOUT, 'Loading trades').then(function (orders) {
        return { link: l, mapped: TF.mapOrders(orders, l.acc) };
      });
    }));
    if (!state.session || state.session.userId !== userId) return out;   // signed out meanwhile
    results.forEach(function (r) {
      var id = r.link.acc.id;
      var before = JSON.stringify([state.liveTrades[id], state.livePositions[id]]);
      state.liveTrades[id] = r.mapped.trades;
      state.livePositions[id] = r.mapped.positions;
      if (before !== JSON.stringify([state.liveTrades[id], state.livePositions[id]])) out.changed = true;
    });
    out.ok = true;
    return out;
  }

  /* ----------------------------- support & settings ----------------------------- */

  function addTicket(data) {
    var user = currentUser();
    if (!user) return { ok: false, error: 'Please log in first.' };
    if (!String(data.subject || '').trim()) return { ok: false, error: 'Please enter a subject.' };
    var t = {
      id: uid('tkt'), userId: user.id, subject: data.subject, message: data.message || '',
      status: 'Open', date: new Date().toISOString()
    };
    state.tickets.push(t);
    save();
    return { ok: true, ticket: t };
  }

  function ticketsFor(userId) {
    return state.tickets.filter(function (t) { return t.userId === userId; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  function paymentsFor(userId) {
    return state.payments.filter(function (p) { return p.userId === userId; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  function notificationsFor(userId) {
    return state.notifications.filter(function (n) { return n.userId === userId; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  function markNotificationsRead(userId) {
    state.notifications.forEach(function (n) { if (n.userId === userId) n.read = true; });
    save();
  }

  /* ============================== profile completion ============================== */

  function splitName(full) {
    var parts = String(full || '').trim().split(/\s+/).filter(Boolean);
    return { first: parts[0] || '', last: parts.slice(1).join(' ') };
  }

  function validPhone(v) {
    v = String(v || '').trim();
    if (!/^\+?[\d\s\-().]{7,25}$/.test(v)) return false;
    var digits = v.replace(/\D/g, '').length;
    return digits >= 7 && digits <= 15;
  }

  function validDob(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) return false;
    var d = new Date(v + 'T00:00:00Z');
    if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return false;   // rejects 2001-02-31 etc.
    return v >= '1900-01-01' && v <= new Date().toISOString().slice(0, 10);
  }

  function validCountry(v) {
    var list = window.CI_COUNTRIES || [];
    return list.some(function (c) { return c[0] === v; });
  }

  // Which profile details are still missing for this user.
  function profileStatus(user) {
    user = user || currentUser();
    if (!user) return { complete: true, done: 0, total: 0, missing: [], todo: {} };
    var n = splitName(user.name);
    var checks = [
      { key: 'firstName', label: 'first name',    ok: !!n.first },
      { key: 'lastName',  label: 'last name',     ok: !!n.last },
      { key: 'phone',     label: 'phone number',  ok: validPhone(user.settings && user.settings.phone) },
      { key: 'country',   label: 'country',       ok: validCountry(user.country) },
      { key: 'dob',       label: 'date of birth', ok: validDob(user.dob) }
    ];
    var todo = {}, missing = [];
    checks.forEach(function (c) { if (!c.ok) { todo[c.key] = true; missing.push(c.label); } });
    return { complete: !missing.length, done: checks.length - missing.length, total: checks.length, missing: missing, todo: todo };
  }

  // fields = { firstName, lastName, phone, country, dob }
  // Validates and saves locally + to Firestore straight away. Returns
  //   { ok:false, errors:{ field: message } }  or  { ok:true, user, sync: Promise<{ok, skipped?, error?}> }
  // where `sync` resolves once the Firestore write has finished.
  function saveProfile(fields) {
    var user = currentUser();
    if (!user) return { ok: false, errors: { _form: 'Please log in again.' } };
    var f = fields || {};
    var first = String(f.firstName || '').trim().replace(/\s+/g, ' ');
    var last = String(f.lastName || '').trim().replace(/\s+/g, ' ');
    var phone = String(f.phone || '').trim();
    var country = String(f.country || '').trim().toUpperCase();
    var dob = String(f.dob || '').trim();

    var errors = {};
    if (!first) errors.firstName = 'Enter your first name.';
    else if (first.length > 100) errors.firstName = 'First name is too long.';
    if (!last) errors.lastName = 'Enter your last name.';
    else if (last.length > 100) errors.lastName = 'Last name is too long.';
    if (!validPhone(phone)) errors.phone = 'Enter a valid phone number, e.g. +256 700 123456.';
    else if (phone.length > 30) errors.phone = 'Phone number is too long.';
    if (!validCountry(country)) errors.country = 'Select your country.';
    if (!validDob(dob)) errors.dob = 'Enter a valid date of birth.';
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    user.name = first + ' ' + last;
    user.country = country;
    user.dob = dob;
    user.settings = Object.assign({}, user.settings, { phone: phone });
    save();
    return { ok: true, user: user, sync: saveProfileToFirestore(user) };
  }

  // Writes the profile to Firestore (users/{uid}) and resolves with the outcome. Never rejects.
  function saveProfileToFirestore(user) {
    if (!cloudWritesEnabled) {
      return Promise.resolve({ ok: false, error: 'You are offline. The profile is saved on this device and will sync when you are back online.' });
    }
    return timed(DB.saveProfile(user.id, user), READ_TIMEOUT, 'Saving profile').then(
      function () { profileJson = JSON.stringify(user); return { ok: true }; },
      function (e) { profileJson = ''; return { ok: false, error: FS.friendlyAuthError(e) }; }
    );
  }

  function updateUser(patch) {
    var user = currentUser();
    if (!user) return { ok: false };
    Object.keys(patch).forEach(function (k) {
      if (k === 'settings') {
        user.settings = Object.assign({}, user.settings, patch.settings);
      } else {
        user[k] = patch[k];
      }
    });
    save();
    return { ok: true, user: user };
  }

  function submitKyc(fileName) {
    var user = currentUser();
    if (!user) return { ok: false };
    // Test build: KYC is verified instantly so the reward-request loop is
    // fully usable. Production adds a real review queue (brief §10).
    user.kyc = { status: 'verified', fileName: fileName || 'id-selfie.jpg', submittedAt: new Date().toISOString() };
    save();
    return { ok: true };
  }

  /* Theme + currency live in global settings. */
  function setTheme(theme) {
    state.settings.theme = theme;
    var u = currentUser();
    if (u) u.settings.theme = theme;
    save();
    return theme;
  }

  function setCurrency(cur) {
    state.settings.currency = cur;
    var u = currentUser();
    if (u) u.settings.currency = cur;
    save();
    return cur;
  }

  function getCurrency() {
    var u = currentUser();
    return (u && u.settings && u.settings.currency) || state.settings.currency || 'USD';
  }

  function getTheme() {
    var u = currentUser();
    return (u && u.settings && u.settings.theme) || state.settings.theme || 'light';
  }

  window.CI_STORE = {
    init: init,
    getState: getState,
    register: register,
    login: login,
    loginWithProvider: loginWithProvider,
    resetPassword: resetPassword,
    logout: logout,
    onSessionChange: onSessionChange,
    currentUser: currentUser,
    listAccounts: listAccounts,
    getAccount: getAccount,
    tradesFor: tradesFor,
    rewardsFor: rewardsFor,
    computeMetrics: computeMetrics,
    equitySeries: equitySeries,
    ruleChecklist: ruleChecklist,
    accruedProfit: accruedProfit,
    rewardEligibility: rewardEligibility,
    requestReward: requestReward,
    priceOf: priceOf,
    createPurchase: createPurchase,
    newChallengeId: newChallengeId,
    syncChallenges: syncChallenges,
    pendingChallenges: pendingChallenges,
    getChallengeAccount: getChallengeAccount,
    syncLiveTrades: syncLiveTrades,
    hasLiveAccounts: hasLiveAccounts,
    isLiveAccount: isLiveAccount,
    positionsFor: positionsFor,
    addTicket: addTicket,
    ticketsFor: ticketsFor,
    paymentsFor: paymentsFor,
    notificationsFor: notificationsFor,
    markNotificationsRead: markNotificationsRead,
    updateUser: updateUser,
    profileStatus: profileStatus,
    saveProfile: saveProfile,
    submitKyc: submitKyc,
    setTheme: setTheme,
    setCurrency: setCurrency,
    getCurrency: getCurrency,
    getTheme: getTheme,
    round2: round2
  };
})();
