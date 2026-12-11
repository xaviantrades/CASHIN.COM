// tradefeed.js
// Read-only client for the TRADES Worker: the second Cloudflare Worker that the trading
// platform's tradelog.js writes every order to. The dashboard reads from it to show the
// live balance, open positions and trade history of a challenge account.
//
// How an account is linked to its trades:
//
//   challengeAccounts/{userId}__{challengeId}   (first Worker, issued by the admin)
//        loginId: "48213"                        <-- the platform login for this account
//                    │
//                    ▼
//   trades/{loginId}__{uuid}                    (this Worker, written by tradelog.js)
//        accountLogin: "48213"
//
// The dashboard never guesses: the loginId comes from the signed-in user's own
// challengeAccounts record, and only trades with a matching accountLogin are used.

/* ----------------------------- config ----------------------------- */
// >>> PUT YOUR SECOND WORKER HERE <<<
// Prototype: the key is visible in the browser. Hide it before launch.
export const TRADES_WORKER_URL = "https://trade-logging.investinginaionline.workers.dev"; // <-- trades Worker URL
export const TRADES_WORKER_KEY = "0772552892SAVIOUR";                    // <-- trades Worker API_KEY
export const TRADES_COLLECTION = "trades";   // must match MT.CONFIG.TRADES.COLLECTION in the platform
const TIMEOUT_MS = 10000;
const PAGE_SIZE = 1000;                      // max orders loaded per account

export function isConfigured() {
  return /^https?:\/\//i.test(TRADES_WORKER_URL) &&
    TRADES_WORKER_URL.indexOf("YOUR-TRADES-WORKER") === -1 &&
    !!TRADES_WORKER_KEY && TRADES_WORKER_KEY !== "YOUR_TRADES_API_KEY";
}

/* ----------------------------- request ----------------------------- */
async function query(where) {
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(TRADES_WORKER_URL.replace(/\/+$/, "") + "/query/" + encodeURIComponent(TRADES_COLLECTION), {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": TRADES_WORKER_KEY },
      body: JSON.stringify({ where: where, limit: PAGE_SIZE }),
      signal: ctrl ? ctrl.signal : undefined,
    });
  } catch (e) {
    const err = new Error("Can't reach the trade feed right now.");
    err.code = "unavailable";
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  let json = null;
  try { json = await res.json(); } catch (e) { /* empty or non-JSON body */ }
  if (!res.ok) {
    const err = new Error((json && json.error && json.error.message) || res.statusText || "Request failed");
    err.status = res.status;
    err.code = res.status === 401 ? "unauthorized" : res.status === 403 ? "permission-denied" : res.status >= 500 ? "unavailable" : "api-error";
    throw err;
  }
  return json;
}

/* ----------------------------- load + map ----------------------------- */
const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
const round2 = (n) => Math.round(n * 100) / 100;

// All orders written by the platform for one login. Returns raw trade-log documents.
export async function loadOrders(loginId) {
  const login = String(loginId || "").trim();
  if (!login || !isConfigured()) return [];
  const r = await query([["accountLogin", "==", login]]);
  return (r.documents || [])
    .map((d) => Object.assign({}, d.data, { _docId: d.id }))
    .filter((o) => String(o.accountLogin) === login);   // belt and braces
}

function sideOf(o) {
  const s = String(o.side || "").toLowerCase();
  return s === "sell" || s === "short" ? "sell" : "buy";
}

// Trade-log document -> the shape the dashboard already uses for a closed trade.
function toTrade(o, acc) {
  const pnl = round2(num(o.profit));
  return {
    id: o.id || o._docId,
    accountId: acc.id,
    ticket: o.ticket,
    symbol: String(o.symbol || ""),
    side: sideOf(o),
    lots: num(o.volume),
    openPrice: num(o.openPrice),
    closePrice: num(o.closePrice),
    openTime: o.openTime,
    closeTime: o.closeTime || o.updatedAt,
    closeReason: o.closeReason || "",
    pnl: pnl,
    r: round2(pnl / ((acc.initialBalance || 1) * 0.01)),
    live: true,
  };
}

function toPosition(o, acc) {
  return {
    id: o.id || o._docId,
    accountId: acc.id,
    ticket: o.ticket,
    symbol: String(o.symbol || ""),
    side: sideOf(o),
    lots: num(o.volume),
    openPrice: num(o.openPrice),
    sl: num(o.sl),
    tp: num(o.tp),
    openTime: o.openTime,
    live: true,
  };
}

// Splits raw documents into { trades (closed), positions (open) } for one account.
export function mapOrders(orders, acc) {
  const trades = [], positions = [];
  orders.forEach((o) => {
    if (o.status === "closed") trades.push(toTrade(o, acc));
    else if (o.status === "open") positions.push(toPosition(o, acc));
  });
  trades.sort((a, b) => String(b.closeTime || "").localeCompare(String(a.closeTime || "")));
  positions.sort((a, b) => String(b.openTime || "").localeCompare(String(a.openTime || "")));
  return { trades: trades, positions: positions };
}
