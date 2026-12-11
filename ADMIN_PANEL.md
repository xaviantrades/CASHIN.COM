# Admin panel: data format

All requests go to the Worker with header `x-api-key`.

## users/{uid}
```json
{ "id":"uid", "name":"", "email":"", "photoURL":"", "provider":"password", "country":"UG", "dob":"YYYY-MM-DD",
  "createdAt":"ISO", "lastLoginAt":"ISO", "updatedAt":"ISO",
  "kyc": { "status":"unverified", "fileName":"", "submittedAt":"" },
  "settings": { "theme":"light", "currency":"USD", "phone":"", "twoFA":false,
    "notify": { "inApp":true, "email":true, "sms":false, "whatsapp":true },
    "payoutMethod":"mtn", "payoutDetail":"", "leaderboardOptIn":true } }
```

## challenges/{uid}__{challengeId}  (purchase requests, you approve these)
```json
{ "id":"chl_x", "userId":"uid", "userName":"", "userEmail":"", "userPhone":"", "userCountry":"UG",
  "program":"prime|rapid|lite|instant", "programName":"Prime", "size":10000,
  "kind":"purchase|reset", "resetAccountId":"",
  "currency":"USD", "fee":64.99, "coupon":"LAUNCH20", "discount":13, "total":51.99, "ugxRate":0, "totalUGX":0,
  "paymentMethod":"mtn", "paymentMethodName":"MTN MoMo", "paymentPhone":"", "paymentReference":"",
  "paymentId":"pay_chl_x",
  "status":"pending|approved|rejected",
  "adminNote":"", "reviewedBy":"", "reviewedAt":"", "createdAt":"ISO", "updatedAt":"ISO" }
```
Change only: status, adminNote, reviewedBy, reviewedAt, updatedAt.

## userChallenges/{uid}__{challengeId}  (built by the app after approval, read only)
`id, userId, challengeId, accountId, program, programName, size, phases, profitTargets[], minDays[],
dailyLossLimit, maxLossType, maxLossPct, rewardShare, status:"active", approvedAt, builtAt, createdAt`

## accounts/{uid}__{accountId}  (accountId = "acc_" + challengeId)
`id, userId, challengeId, program, size, status, phase, initialBalance, balance, equity, floating,
highWatermark, dayHigh, trailingFloor, startDate, daysTraded, rewardsTaken, lastRewardAt, couponUsed, demo, createdAt`

## List pending and approve
```js
const call = (method, path, body) => fetch(WORKER_URL + path, { method,
  headers: { "content-type": "application/json", "x-api-key": WORKER_KEY },
  body: body && JSON.stringify(body) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

const pending = await call("POST", "/query/challenges", { where: [["status","==","pending"]], limit: 1000 });

// docId is documents[i].id. PUT replaces the document, so send everything back.
async function review(docId, status, note = "") {   // "approved" | "rejected"
  const path = "/docs/challenges/" + encodeURIComponent(docId);
  const { data } = await call("GET", path);
  const now = new Date().toISOString();
  await call("PUT", path, { ...data, status, adminNote: note, reviewedBy: "admin", reviewedAt: now, updatedAt: now });
}
```
