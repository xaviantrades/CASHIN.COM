/* ==========================================================================
   CashIn — data.js
   Single source of truth for every rule, price and copy line in the build.
   Numbers come straight from the CashIn Master Build Brief (v1) — do not edit
   unless the brief changes. Owner decisions marked [confirm] in the brief are
   implemented as stated and flagged in code comments.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Brand ---------- */
  var BRAND = {
    name: 'CashIn',
    fullName: 'CashInFX',
    domain: 'cashinfx.com',
    tagline: 'Prove your edge. Get rewarded.',
    taglinesAlt: ['Trade smart. Cash in.', 'Where discipline pays.'],
    entity: 'Xavian-Trades Limited (Ajman Free Zone, UAE)', // brief §15: typo "Xavian-Trdas" fixed
    voice: 'Confident, clear, numbers over adjectives, no get-rich language.'
  };

  /* ---------- Currency (display-only USD/UGX toggle) ----------
     Fallback rate updated 7 Dec 2026 (~4,288 UGX/USD). app.js tries to fetch
     a live rate on boot and falls back to this constant (offline / preview). */
  var CURRENCY = {
    fallbackRate: 4288,
    rateApi: 'https://open.er-api.com/v6/latest/USD',
    label: 'Indicative rate'
  };

  /* ---------- Hero / marketing copy (brief §8.2, §13) ---------- */
  var HERO = {
    h1: 'Prove your edge. Get rewarded.',
    sub: 'Four ways to a CashIn account. Rewards up to 95%. Pay with MTN MoMo, Airtel Money, USDT or card.',
    ctaPrimary: 'Choose your program',
    ctaSecondary: 'See how it works',
    trustChips: ['Rewards up to 95%', 'Mobile money accepted', 'No time limits', 'News trading allowed']
  };

  var HOW_IT_WORKS = [
    { step: 1, title: 'Choose your program and size', text: 'Pick Prime, Rapid, Lite or Instant and the account size that fits you.' },
    { step: 2, title: 'Pass the evaluation (or skip it with Instant)', text: 'Hit the profit target inside the risk rules. No time limits.' },
    { step: 3, title: 'Get your CashIn account', text: 'Trade your CashIn account under the same transparent rules.' },
    { step: 4, title: 'Request your rewards', text: 'Keep your share of net simulated profit — paid by MoMo, Airtel Money, USDT or bank.' }
  ];

  /* ---------- Programs & rules (brief §3 — treat every number as final) ---------- */
  var PROGRAMS = {
    prime: {
      id: 'prime', name: 'Prime', kind: 'Two-step evaluation',
      line: 'Best value. Two phases, fee refunded with your first reward.',
      phases: 2,
      profitTargets: [8, 5],            // % — phase 1 then phase 2
      dailyLossLimit: 5,                // % of initial balance
      maxLoss: { type: 'static', value: 10 }, // %
      minDays: [5, 5],                  // per phase
      timeLimit: null,
      maxOpenRisk: 3,                   // % of balance, total SL exposure
      newsTrading: true,
      rewardShare: { base: 80, max: 90 },
      firstReward: '21 days after going live',
      rewardCycle: 'Every 14 days',
      rewardCycleDays: 14,
      feeRefund: 'With 1st reward', feeRefundCount: 1,
      leverage: 'FX 1:100 · Metals & indices 1:50 · Crypto 1:10',
      resetPct: 70,
      highlight: 'Best value'
    },
    rapid: {
      id: 'rapid', name: 'Rapid', kind: 'One-step evaluation',
      line: 'One phase. Fastest path. Rewards up to 95%.',
      phases: 1,
      profitTargets: [10],
      dailyLossLimit: 3,
      maxLoss: { type: 'static', value: 6 },
      minDays: [2],
      timeLimit: null,
      maxOpenRisk: 3,
      newsTrading: true,
      rewardShare: { base: 80, max: 95 },
      firstReward: '5 business days',
      rewardCycle: 'Every 5 business days',
      rewardCycleDays: 5,
      feeRefund: 'With 3rd reward', feeRefundCount: 3,
      leverage: 'FX 1:100 · Metals & indices 1:50 · Crypto 1:10',
      resetPct: 70,
      highlight: 'Fastest path'
    },
    lite: {
      id: 'lite', name: 'Lite', kind: 'Budget two-phase',
      line: 'Low cost, two phases, start from $12.99.',
      phases: 2,
      profitTargets: [8, 4],
      dailyLossLimit: 4,
      maxLoss: { type: 'static', value: 8 },
      minDays: [2, 2],
      timeLimit: null,
      maxOpenRisk: 3,
      newsTrading: true,
      rewardShare: { base: 80, max: 80 },
      firstReward: '10 business days',
      rewardCycle: 'Every 10 business days',
      rewardCycleDays: 10,
      feeRefund: 'With 3rd reward', feeRefundCount: 3,
      leverage: 'FX 1:100 · Metals & indices 1:50 · Crypto 1:10',
      resetPct: 70,
      highlight: 'Lowest entry'
    },
    instant: {
      id: 'instant', name: 'Instant', kind: 'No challenge',
      line: 'No challenge. Start earning day one.',
      phases: 0,
      profitTargets: [],
      dailyLossLimit: null,
      maxLoss: { type: 'trailing', value: 6, note: '6% trailing (locks at start balance once equity reaches +6%)' },
      minDays: [],
      timeLimit: null,
      maxOpenRisk: 3,
      newsTrading: true,
      rewardShare: { base: 70, max: 80 },
      firstReward: 'On demand once eligible',
      rewardCycle: 'Every 14 days',
      rewardCycleDays: 14,
      feeRefund: 'None', feeRefundCount: 0,
      leverage: 'FX 1:50 · Metals & indices 1:30 · Crypto 1:5',
      resetPct: 85,
      highlight: 'Day one',
      minDaysBeforeFirstReward: 5 // "None (5 needed before first reward)"
    }
  };

  var PROGRAM_ORDER = ['prime', 'rapid', 'lite', 'instant'];

  /* Shared rule notes (brief §3 Notes) */
  var RULE_NOTES = {
    maxOpenRisk: 'Max open risk means the total stop-loss exposure of all open positions must stay at or below 3% of balance. First violation is a warning; a repeat is a breach (Instant: breach at once).',
    // [confirm] in the brief — implemented exactly as written:
    newsWindow: 'On live accounts, profit from trades opened or closed within 2 minutes of a tier-1 news release is rewarded at 40% of the normal share.',
    inactivity: 'Any account with no trade for 30 days is closed (reset allowed).'
  };

  /* ---------- Pricing (brief §4 — USD, one-time) ----------
     Price order rule: at the same size, Lite < Prime < Rapid < Instant. */
  var PRICES = {
    500:    { lite: 12.99 },
    2000:   { lite: 19.99, prime: 24.99, rapid: 29.99, instant: 44.99 },
    5000:   { lite: 29.99, prime: 39.99, rapid: 49.99, instant: 109.99 },
    10000:  { lite: 49.99, prime: 64.99, rapid: 89.99, instant: 219.99 },
    20000:  { instant: 429.99 },
    25000:  { lite: 109.99, prime: 149.99, rapid: 209.99 },
    50000:  { lite: 189.99, prime: 269.99, rapid: 349.99 },
    100000: { prime: 479.99, rapid: 599.99 }
  };
  var SIZE_ORDER = [500, 2000, 5000, 10000, 20000, 25000, 50000, 100000];

  var PAY_METHODS = [
    { id: 'mtn',    name: 'MTN MoMo',        hint: 'Mobile money' },
    { id: 'airtel', name: 'Airtel Money',    hint: 'Mobile money' },
    { id: 'usdt',   name: 'USDT (TRC20)',    hint: 'Crypto' },
    { id: 'card',   name: 'Visa / Mastercard', hint: 'Card' },
    { id: 'paypal', name: 'PayPal',          hint: 'Wallet' },
    { id: 'mpesa',  name: 'M-Pesa',          hint: 'Mobile money' }
  ];

  var COUPONS = {
    LAUNCH20: {
      code: 'LAUNCH20',
      pct: 20,
      applies: ['lite', 'prime', 'rapid'],
      note: '20% off the first purchase on Lite, Prime and Rapid.'
    }
  };

  var PARTNER = {
    commissionPct: 10,
    commissionPctHigh: 15,
    highThreshold: 20, // sales per month
    teaser: 'CashIn Partners: earn 10% on every sale.',
    teaserSub: '15% above 20 sales a month.'
  };

  /* ---------- Rewards (brief §5) ---------- */
  var REWARDS = {
    definition: 'A reward is a share of net simulated profit made since the last reward.',
    minRequest: 50,
    methods: ['MTN MoMo', 'Airtel Money', 'USDT (TRC20)', 'Bank transfer'],
    targetTime: '24 to 48 hours',
    kycRequired: 'KYC (ID plus selfie, name must match the payout method) is required before the first reward.',
    scaling: 'After 3 rewards and at least 10% cumulative profit within 4 months, balance rises 25% and reward share rises 5 points (up to the program maximum). Max combined balance per trader: $200,000.',
    instantProtections: [
      'First three reward cycles capped at 10% of starting balance.',
      'At least 5 trading days required.',
      'At least 3% net profit required.',
      'Best single day must be 35% or less of total profit.'
    ]
  };

  /* ---------- Fair play (brief §6) ---------- */
  var FAIR_PLAY = {
    prohibited: [
      'Latency arbitrage and high-frequency trading',
      'Exploiting price-feed errors',
      'Martingale or grid strategies without stop-loss',
      'Hedging across accounts',
      'Account sharing or stacking',
      'Copying another trader’s signals',
      'Using someone else to pass'
    ],
    allowed: [
      'EAs that are not high-frequency',
      'News trading',
      'Weekend holding',
      'Any strategy inside the risk rules'
    ],
    penalties: ['Warning', 'Reward voided', 'Account closed']
  };

  /* ---------- Compare table rows (brief §3) ---------- */
  var COMPARE_ROWS = [
    { label: 'Phases', get: function (p) { return p.phases === 0 ? 'None' : String(p.phases); } },
    { label: 'Profit target', get: function (p) { return p.profitTargets.length ? p.profitTargets.map(function (t) { return t + '%'; }).join(' then ') : 'None'; } },
    { label: 'Daily loss limit', get: function (p) { return p.dailyLossLimit ? p.dailyLossLimit + '%' : 'None'; } },
    {
      label: 'Max loss limit', get: function (p) {
        return p.maxLoss.type === 'static'
          ? p.maxLoss.value + '% static'
          : p.maxLoss.value + '% trailing (locks at start balance once equity reaches +6%)';
      }
    },
    {
      label: 'Min trading days', get: function (p) {
        if (p.id === 'instant') return 'None (5 needed before first reward)';
        return p.minDays.join(' per phase, ') + (p.phases > 1 ? ' per phase' : '');
      }
    },
    { label: 'Time limit', get: function () { return 'None'; } },
    { label: 'Max open risk', get: function (p) { return p.maxOpenRisk + '%'; } },
    { label: 'News trading', get: function () { return 'Allowed'; } },
    {
      label: 'Reward share (base to max)', get: function (p) {
        return p.rewardShare.base === p.rewardShare.max
          ? p.rewardShare.base + '%'
          : p.rewardShare.base + '% to ' + p.rewardShare.max + '%';
      }
    },
    { label: 'First reward', get: function (p) { return p.firstReward; } },
    { label: 'Later rewards', get: function (p) { return p.rewardCycle; } },
    { label: 'Fee refund', get: function (p) { return p.feeRefund; } },
    { label: 'Leverage (suggested)', get: function (p) { return p.leverage; } },
    { label: 'Reset', get: function (p) { return p.resetPct + '% of fee'; } }
  ];

  /* ---------- Why CashIn (brief §8.9) ---------- */
  var WHY = [
    { icon: 'mobile', title: 'Mobile money first', text: 'Pay and get rewarded with MTN MoMo, Airtel Money, M-Pesa, USDT or card.' },
    { icon: 'bolt', title: 'Fast rewards', text: 'Target time from request to payment: 24 to 48 hours.' },
    { icon: 'clock', title: 'No time limits', text: 'Take the time you need on every program. No deadlines.' },
    { icon: 'news', title: 'News trading allowed', text: 'Trade the news on every program, inside the risk rules.' },
    { icon: 'doc', title: 'Transparent rules', text: 'Every target, limit and reward share is published before you pay.' },
    { icon: 'support', title: 'Human support', text: 'Real people on WhatsApp and tickets when you need help.' }
  ];

  var MARKETS = ['Forex', 'Metals', 'Indices', 'Crypto CFDs'];

  /* ---------- FAQ (brief §13 — the 8 questions, verbatim) ---------- */
  var FAQ = [
    { q: 'Is this real trading?', a: 'No. Trading is simulated with virtual funds. Rewards are based on performance in the simulation.' },
    { q: 'How do I get a CashIn account?', a: 'Complete the evaluation phases, or choose Instant.' },
    { q: 'Is there a time limit?', a: 'No time limit on any program.' },
    { q: 'Can I trade news?', a: 'Yes. On live accounts, news-window profit is rewarded at 40% of the normal share.' },
    { q: 'How do rewards work?', a: 'You earn a share of net simulated profit (70% to 95% depending on program) and request it when eligible.' },
    { q: 'How do I get paid?', a: 'MTN MoMo, Airtel Money, USDT or bank transfer, after KYC.' },
    { q: 'Is my fee refundable?', a: 'Yes on Prime (first reward), Rapid and Lite (third reward). Not on Instant.' },
    { q: 'What happens if I break a rule?', a: 'The account is breached. You can reset at 70% of the fee (Instant 85%).' }
  ];

  /* ---------- Button labels (brief §13) ---------- */
  var BUTTONS = {
    startChallenge: 'Start Challenge',
    chooseProgram: 'Choose Program',
    requestReward: 'Request Reward',
    resetAccount: 'Reset Account',
    comparePrograms: 'Compare Programs',
    payWithMomo: 'Pay with MoMo'
  };

  /* ---------- Rule engine (brief §11) — used by the dashboard ---------- */
  var RULE_ENGINE = {
    serverDay: 'Server day starts 00:00 server time (UTC+2, UTC+3 in summer).',
    equity: 'Equity = balance + floating P/L, evaluated at least every second and on every trade event.',
    dailyBreach: 'Daily loss breach: equity falls to or below the higher of start-of-day balance or start-of-day equity, minus daily % of initial balance.',
    staticBreach: 'Static max loss breach: equity at or below initial balance × (1 − max loss %).',
    trailing: 'Instant trailing: floor = highest equity − 6% of initial balance. The floor never rises above the initial balance.',
    target: 'Profit target: closed-trade balance reaches the target, minimum trading days are met and no trades are open.',
    tradingDay: 'Trading day: a server day with at least one trade opened.',
    alerts: 'Alerts: notify at 80% and 90% of daily and max loss usage.',
    phaseChange: 'Phase change: on passing phase 1, create the phase 2 account at the same balance and reset the day counter.'
  };

  /* ---------- Legal block (brief §8 footer) ----------
     The original Cashingfx.txt was not supplied with the brief, so the five
     required elements are written out faithfully: simulated-trading disclosure,
     CFTC 4.41 hypothetical performance notice, jurisdiction restrictions, risk
     warning, and fees & refunds. Entity name uses the corrected spelling. */
  var LEGAL = {
    disclosure: 'Simulated-trading disclosure: all trading on CashIn is simulated with virtual funds in a demo environment. CashIn is not a broker-dealer, futures commission merchant or investment adviser and does not provide real capital, execute real trades or hold client funds for trading. Performance rewards are paid from programme fee revenue as a share of simulated profit — they are not investment returns, and no real-market profit is generated on your behalf.',
    cftc: 'CFTC Rule 4.41 — Hypothetical or simulated performance results have certain inherent limitations. Unlike an actual performance record, simulated results do not represent actual trading. Also, since the trades have not been executed, the results may have under- or over-compensated for the impact, if any, of certain market factors, such as lack of liquidity. Simulated trading programmes in general are also subject to the fact that they are designed with the benefit of hindsight. No representation is being made that any account will or is likely to achieve profits or losses similar to those shown.',
    jurisdiction: 'Jurisdiction restrictions: CashIn services are not directed at, and must not be accessed by, any person in a jurisdiction where such distribution would be contrary to local law or regulation. The programmes are not available to residents of the United States or other restricted jurisdictions. It is your responsibility to ensure that participation is lawful in your jurisdiction before registering or paying any fee.',
    risk: 'Risk warning: trading forex, CFDs and crypto instruments involves substantial risk and is not suitable for every person. Simulated performance does not guarantee future results. Never trade with funds you cannot afford to lose. CashIn does not provide investment advice and nothing on this site constitutes a recommendation to enter into any transaction.',
    fees: 'Fees and refunds: programme fees are one-time payments per account purchase. Fee refunds occur only as described in the programme terms — Prime with your 1st reward, Rapid and Lite with your 3rd reward, Instant none. Reset fees are 70% of the original fee (Instant 85%). Launch codes apply as advertised at checkout. Rewards are paid from programme fee revenue; reliable and fast payment is the core of our reputation.'
  };

  /* ---------- Dashboard content ---------- */
  var ANNOUNCEMENTS = [
    { date: '2 days ago', title: 'Reward queue moving fast', text: 'Average request-to-payment time this week is inside the 24–48h target.' },
    { date: '5 days ago', title: 'Trading hours unchanged', text: 'All markets open as normal. News-window rule applies on live accounts.' },
    { date: '1 week ago', title: 'New payout option', text: 'USDT (TRC20) payouts are live alongside MTN MoMo, Airtel Money and bank transfer.' }
  ];

  window.CI_DATA = {
    BRAND: BRAND,
    CURRENCY: CURRENCY,
    HERO: HERO,
    HOW_IT_WORKS: HOW_IT_WORKS,
    PROGRAMS: PROGRAMS,
    PROGRAM_ORDER: PROGRAM_ORDER,
    RULE_NOTES: RULE_NOTES,
    PRICES: PRICES,
    SIZE_ORDER: SIZE_ORDER,
    PAY_METHODS: PAY_METHODS,
    COUPONS: COUPONS,
    PARTNER: PARTNER,
    REWARDS: REWARDS,
    FAIR_PLAY: FAIR_PLAY,
    COMPARE_ROWS: COMPARE_ROWS,
    WHY: WHY,
    MARKETS: MARKETS,
    FAQ: FAQ,
    BUTTONS: BUTTONS,
    RULE_ENGINE: RULE_ENGINE,
    LEGAL: LEGAL,
    ANNOUNCEMENTS: ANNOUNCEMENTS,
      };
})();
