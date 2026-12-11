// firebase.js
// Firebase Auth only (sign-in, sign-up, sign-out). Profile and data go through api.js (Cloudflare Worker).

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  FacebookAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

/* ----------------------------- init ----------------------------- */

const firebaseConfig = {
  apiKey: "AIzaSyDrdFJWfvrHitzvJ5MqW2LJTJWL7pyql2k",
  authDomain: "cashin-fx.firebaseapp.com",
  projectId: "cashin-fx",
  storageBucket: "cashin-fx.firebasestorage.app",
  messagingSenderId: "229940716496",
  appId: "1:229940716496:web:94cea6ba89932475f00fd5",
  measurementId: "G-TCVWQEZV99"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);


const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope("email");

/* ----------------------------- auth ----------------------------- */

export async function registerWithEmail(name, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  return cred.user;
}

export async function loginWithEmail(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

// which: 'google' | 'facebook'. Returns the user, or null if it fell back to a redirect.
export async function signInWithProvider(which) {
  const provider = which === "facebook" ? facebookProvider : googleProvider;
  try {
    const cred = await signInWithPopup(auth, provider);
    return cred.user;
  } catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment" || e.code === "auth/web-storage-unsupported") {
      await signInWithRedirect(auth, provider); // page navigates away
      return null;
    }
    throw e;
  }
}

// Call once on page load: completes a redirect sign-in if one was in progress.
export async function consumeRedirectResult() {
  try { return await getRedirectResult(auth); }
  catch (e) { console.error("[auth] redirect result:", e.code, e.message); return null; }
}

export function resetPassword(email) { return sendPasswordResetEmail(auth, email); }
export function logoutUser() { return signOut(auth); }
export function onAuthChange(cb) { return onAuthStateChanged(auth, cb); }

// Resolves with the first known auth state (user object or null).
export function waitForAuth() {
  return new Promise(function (resolve) {
    let off = null, done = false;
    off = onAuthStateChanged(
      auth,
      function (u) { if (done) return; done = true; if (off) off(); resolve(u); },
      function () { if (done) return; done = true; resolve(null); }
    );
  });
}

export function friendlyAuthError(e) {
  switch (e && e.code) {
    case "auth/email-already-in-use": return "An account with this email already exists. Try logging in instead.";
    case "auth/invalid-email": return "Please enter a valid email.";
    case "auth/weak-password": return "Password must be at least 6 characters.";
    case "auth/missing-password": return "Please enter your password.";
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found": return "Wrong email or password.";
    case "auth/user-disabled": return "This account has been disabled. Please contact support.";
    case "auth/too-many-requests": return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed": return "Network error. Check your connection.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request": return "Sign-in was cancelled.";
    case "auth/popup-blocked": return "Your browser blocked the sign-in window. Allow pop-ups and try again.";
    case "auth/account-exists-with-different-credential": return "An account already exists with this email using a different sign-in method. Use the method you signed up with.";
    case "auth/unauthorized-domain": return "This domain is not authorized. Add it under Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/operation-not-allowed": return "This sign-in method is not enabled yet in the Firebase console.";
    case "auth/internal-error": return "Sign-in failed on the provider side. Check the provider app ID/secret in Firebase and try again.";
    case "unauthorized": return "The database key is wrong. Check WORKER_KEY in js/api.js.";
    case "unavailable":
    case "failed-precondition": return "Can't reach the database right now. Check your connection and try again.";
    default: return (e && e.message) || "Something went wrong. Please try again.";
  }
}
