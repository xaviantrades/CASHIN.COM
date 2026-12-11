// api.js
// Database client. Every profile and trading record is read and written through
// your Cloudflare Worker (the firestore-api Worker), never by the browser talking to
// Firestore directly. Firebase Auth (firebase.js) only handles sign-in.
//
// Layout in Firestore, through the Worker:
//   users/{uid}                 -> profile
//   accounts|trades|rewards|payments|tickets|notifications/{uid}__{id}
//                               -> one document per item, tagged with userId

/* ----------------------------- config ----------------------------- */
// Prototype: the key is visible in the browser. Hide it before launch.
const WORKER_URL = "https://wandering-cell-1f58.investinginaionline.workers.dev"; // <-- your Worker URL
const WORKER_KEY = "9a43fe211c34269eb77e8d096b6f39061c0fd2a9089cdee62b0eed3cbf21a410ac9da34b1b91610f9ca12619ccb442152a03e1e7ec5a869876ef8f51214";                                     // <-- your Worker API_KEY
const TIMEOUT_MS = 10000;
const PAGE_SIZE = 1000;   // max items loaded per collection per user

/* ----------------------------- request ----------------------------- */
async function request(method, path, body) {
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(WORKER_URL + path, {
      method,
      headers: { "content-type": "application/json", "x-api-key": WORKER_KEY },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined,
    });
  } catch (e) {
    const err = new Error("Can't reach the database right now.");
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
    if (res.status === 401) err.code = "unauthorized";
    else if (res.status === 403) err.code = "permission-denied";
    else if (res.status >= 500) err.code = "unavailable";
    else err.code = "api-error";
    throw err;
  }
  return json;
}

const enc = encodeURIComponent;
const docPath = (col, id) => "/docs/" + enc(col) + "/" + enc(id);
const itemId = (uid, id) => uid + "__" + String(id);
const clean = (o) => JSON.parse(JSON.stringify(o));   // drops undefined values

async function inBatches(items, size, fn) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

/* ----------------------------- profile ----------------------------- */

// Resolves to the profile object, or null if this user has no profile yet.
export async function getProfile(uid) {
  let r;
  try {
    r = await request("GET", docPath("users", uid));
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
  const data = (r && r.data) || null;
  if (data) delete data.updatedAt;
  return data;
}

// Creates or replaces the profile document users/{uid}.
export function saveProfile(uid, profile) {
  return request("PUT", docPath("users", uid), {
    ...clean(profile),
    updatedAt: new Date().toISOString(),
  });
}

/* ----------------------------- collections ----------------------------- */

async function loadCollection(uid, col) {
  const r = await request("POST", "/query/" + enc(col), {
    where: [["userId", "==", uid]],
    limit: PAGE_SIZE,
  });
  const items = (r.documents || []).map((d) => {
    const x = Object.assign({}, d.data);
    x.userId = uid;                       // the store filters items by userId
    if (!x.id) x.id = d.id.slice(uid.length + 2);
    return x;
  });
  // Restore chronological order.
  items.sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
  return items;
}

// Returns { accounts: [...], trades: [...], ... } for the given collection names.
export async function loadAll(uid, cols) {
  const lists = await Promise.all(cols.map((c) => loadCollection(uid, c)));
  const out = {};
  cols.forEach((c, i) => { out[c] = lists[i]; });
  return out;
}

// upserts: [{col, id, data}]   deletes: [{col, id}]
export async function applyChanges(uid, upserts, deletes) {
  await inBatches(upserts, 8, (u) =>
    request("PUT", docPath(u.col, itemId(uid, u.id)), { ...clean(u.data), userId: uid })
  );
  await inBatches(deletes, 8, async (d) => {
    try {
      await request("DELETE", docPath(d.col, itemId(uid, d.id)));
    } catch (e) {
      if (e.status !== 404) throw e;   // already gone
    }
  });
}

/* ----------------------------- single items ----------------------------- */
export async function getItem(uid, col, id) {
  try {
    const r = await request("GET", docPath(col, itemId(uid, id)));
    return (r && r.data) || null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export function putItem(uid, col, id, data) {
  return request("PUT", docPath(col, itemId(uid, id)), { ...clean(data), userId: uid });
}
