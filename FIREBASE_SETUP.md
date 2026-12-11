# CashIn: Firebase checklist (one-time, in the Firebase console, project `cashin-fx`)

Firebase is used for sign-in only. Profiles and trading data go through the Cloudflare Worker (js/api.js).

Run the site over http(s), not by double-clicking index.html. ES modules do not load from file://.
(Phoenix Code Live Preview, `npx serve`, or your VPS all work.)

1. **Authentication → Sign-in method**: enable **Email/Password**, **Google**, **Facebook**.
2. **Authentication → Settings → Authorized domains**: add every domain you serve from
   (`localhost`, `127.0.0.1`, your live domain). Without this Google/Facebook fail with
   `auth/unauthorized-domain`.
3. **Facebook**: in developers.facebook.com create an app, enable *Facebook Login*, then:
   - paste the App ID + App Secret into Firebase → Facebook provider;
   - copy the OAuth redirect URI Firebase shows (`https://cashin-fx.firebaseapp.com/__/auth/handler`)
     into Facebook → Facebook Login → Settings → Valid OAuth Redirect URIs;
   - switch the app to **Live** (or add test users) or only you will be able to sign in.
4. **Firestore Database → Create database** (Native mode). The Cloudflare Worker reads and writes it with its
   service account, so `firestore.rules` does not apply to the app. Set the Worker's `ALLOWED_COLLECTIONS`
   to `users,accounts,trades,rewards,payments,tickets,notifications,challenges,userChallenges,challengeAccounts`.
5. Same email used with Google and Facebook? Firebase's default is one account per email, so the
   second method returns "account exists with different credential". Sign in with the original method.
