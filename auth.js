import { initializeApp } from "firebase/app";
import { getAuth, setPersistence, browserLocalPersistence, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { getDatabase, ref, get, set } from "firebase/database";
import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const loginScreen = document.getElementById("loginScreen");
const appShell = document.getElementById("appShell");
const loginMessage = document.getElementById("loginMessage");
const loginButton = document.getElementById("loginButton");
const validKeys = new Set(["products", "salesHistory", "shopDetails", "userProfile"]);
let auth = null;
let database = null;
let authMode = "login";
let authReadyResolve;
window.firebaseReady = new Promise(resolve => { authReadyResolve = resolve; });
window.isUserAuthenticated = false;

// Local-first offline store. Each signed-in account gets a separate namespace.
let localDBPromise;
function localDB() {
 if (localDBPromise) return localDBPromise;
 localDBPromise = new Promise((resolve, reject) => {
  const request = indexedDB.open("UniversalRetailOfflineDB", 1);
  request.onupgradeneeded = () => {
   const db = request.result;
   if (!db.objectStoreNames.contains("records")) db.createObjectStore("records", { keyPath: "id" });
   if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "id" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
 });
 return localDBPromise;
}
function scopedId(uid, key) { return `${uid}::${key}`; }
async function localRead(uid, key) {
 const db = await localDB();
 return new Promise((resolve, reject) => {
  const tx = db.transaction("records", "readonly");
  const req = tx.objectStore("records").get(scopedId(uid, key));
  req.onsuccess = () => resolve(req.result ? req.result.value : undefined);
  req.onerror = () => reject(req.error);
 });
}
async function localWrite(uid, key, value) {
 const db = await localDB();
 return new Promise((resolve, reject) => {
  const tx = db.transaction("records", "readwrite");
  tx.objectStore("records").put({ id: scopedId(uid, key), uid, key, value, updatedAt: Date.now() });
  tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
 });
}
async function queueWrite(uid, key, value) {
 const db = await localDB();
 return new Promise((resolve, reject) => {
  const tx = db.transaction("queue", "readwrite");
  tx.objectStore("queue").put({ id: scopedId(uid, key), uid, key, value, updatedAt: Date.now() });
  tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
 });
}
async function queueRemove(uid, key) {
 const db = await localDB();
 return new Promise((resolve, reject) => {
  const tx = db.transaction("queue", "readwrite");
  tx.objectStore("queue").delete(scopedId(uid, key));
  tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
 });
}
async function syncPendingWrites() {
 const user = auth && auth.currentUser;
 if (!user || !database || !navigator.onLine) return;
 const db = await localDB();
 const entries = await new Promise((resolve, reject) => {
  const tx = db.transaction("queue", "readonly");
  const req = tx.objectStore("queue").getAll();
  req.onsuccess = () => resolve((req.result || []).filter(item => item.uid === user.uid));
  req.onerror = () => reject(req.error);
 });
 for (const item of entries) {
  try {
   await set(ref(database, `users/${user.uid}/${item.key}`), item.value);
   await queueRemove(user.uid, item.key);
  } catch (error) {
   console.warn("Offline change remains queued for sync:", item.key, error);
   break;
  }
 }
}
window.addEventListener("online", () => { syncPendingWrites().catch(console.warn); });

function showLogin(message="") {
 window.isUserAuthenticated = false;
 if (typeof window.clearPrivateData === "function") window.clearPrivateData();
 document.body.classList.remove("admin-authenticated");
 appShell.hidden = true;
 loginScreen.hidden = false;
 if (message) loginMessage.textContent = message;
}

function showApp() {
 loginScreen.hidden = true;
 appShell.hidden = false;
 document.body.classList.add("admin-authenticated");
 loginMessage.textContent = "";
}

function validateConfig() {
 return firebaseConfig &&
  firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("YOUR_") &&
  firebaseConfig.authDomain && !firebaseConfig.authDomain.startsWith("YOUR_") &&
  firebaseConfig.databaseURL && !firebaseConfig.databaseURL.startsWith("https://YOUR_") &&
  firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_") &&
  firebaseConfig.appId && !firebaseConfig.appId.startsWith("YOUR_") &&
  true;
}

function openLegacyDatabase() {
 return new Promise((resolve, reject) => {
  const request = indexedDB.open("ElectronicsShopDB", 1);
  request.onupgradeneeded = event => {
   const db = event.target.result;
   if (!db.objectStoreNames.contains("data")) db.createObjectStore("data", { keyPath: "key" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
 });
}

async function migrateLegacyData(uid) {
 if (!navigator.onLine) return; // Existing authenticated sessions can start from the local cache offline.
 const remoteRef = ref(database, `users/${uid}`);
 const remote = await get(remoteRef);
 if (remote.exists()) return;
 // Preserve the previous single-admin cloud data by copying it into the new per-user path.
 if (ADMIN_UID && uid === ADMIN_UID) {
  const oldAdmin = await get(ref(database, `admins/${uid}`));
  if (oldAdmin.exists()) { await set(remoteRef, oldAdmin.val()); return; }
 }

 let legacy;
 try { legacy = await openLegacyDatabase(); }
 catch (error) { console.warn("Legacy local data could not be opened:", error); return; }

 try {
  if (!legacy.objectStoreNames.contains("data")) return;
  const records = await new Promise((resolve, reject) => {
   const tx = legacy.transaction("data", "readonly");
   const req = tx.objectStore("data").getAll();
   req.onsuccess = () => resolve(req.result || []);
   req.onerror = () => reject(req.error);
  });
  const migrated = {};
  for (const item of records) {
   if (validKeys.has(item.key) && item.value !== undefined) migrated[item.key] = item.value;
  }
  if (Object.keys(migrated).length) {
   await set(remoteRef, migrated);
   // Delete the old plaintext local database only after successful cloud migration.
   legacy.close();
   await new Promise(resolve => {
    const del = indexedDB.deleteDatabase("ElectronicsShopDB");
    del.onsuccess = del.onerror = del.onblocked = () => resolve();
   });
  } else {
   legacy.close();
   await new Promise(resolve => {
    const del = indexedDB.deleteDatabase("ElectronicsShopDB");
    del.onsuccess = del.onerror = del.onblocked = () => resolve();
   });
  }
 } catch (error) {
  legacy.close();
  throw error;
 }
}

window.firebaseGetData = async key => {
 if (!validKeys.has(key) || !window.isUserAuthenticated || !auth.currentUser) throw new Error("Unauthorized data request.");
 const uid = auth.currentUser.uid;
 let cached;
 try { cached = await localRead(uid, key); } catch (error) { console.warn("Local cache read failed:", error); }
 if (!navigator.onLine) return cached;
 try {
  const snap = await get(ref(database, `users/${uid}/${key}`));
  const value = snap.exists() ? snap.val() : undefined;
  if (value !== undefined) await localWrite(uid, key, value);
  return value !== undefined ? value : cached;
 } catch (error) {
  console.warn("Cloud read failed; using local cached data:", error);
  return cached;
 }
};

window.firebaseSaveData = async (key, value) => {
 if (!validKeys.has(key) || !window.isUserAuthenticated || !auth.currentUser) throw new Error("Unauthorized data update.");
 const uid = auth.currentUser.uid;
 // Save locally first so billing is not lost when the network drops.
 await localWrite(uid, key, value);
 await queueWrite(uid, key, value);
 if (navigator.onLine) await syncPendingWrites();
 return true;
};

window.toggleAuthMode = () => {
 authMode = authMode === "login" ? "signup" : "login";
 document.getElementById("loginButton").textContent = authMode === "login" ? "Login" : "Create Account";
 document.getElementById("authSwitchText").textContent = authMode === "login" ? "নতুন Account নেই?" : "আগে থেকেই Account আছে?";
 document.getElementById("authSwitchButton").textContent = authMode === "login" ? "Sign Up" : "Login";
 document.getElementById("adminPassword").setAttribute("autocomplete", authMode === "login" ? "current-password" : "new-password");
 document.getElementById("loginMessage").textContent = "";
};

window.accountSubmit = async event => {
 event.preventDefault();
 if (!auth) { loginMessage.textContent = "Firebase configuration সম্পূর্ণ হয়নি।"; return; }
 const email = document.getElementById("adminEmail").value.trim();
 const password = document.getElementById("adminPassword").value;
 loginButton.disabled = true;
 loginMessage.textContent = authMode === "login" ? "Login করা হচ্ছে..." : "নতুন Account তৈরি হচ্ছে...";
 try {
  if (authMode === "signup") {
   await createUserWithEmailAndPassword(auth, email, password);
  } else {
   await signInWithEmailAndPassword(auth, email, password);
  }
 } catch (error) {
  const messages = {
   "auth/email-already-in-use": "এই Email দিয়ে Account আগে থেকেই আছে। Login করুন।",
   "auth/invalid-email": "সঠিক Email Address দিন।",
   "auth/weak-password": "Password কমপক্ষে ৬ অক্ষরের হতে হবে।",
   "auth/invalid-credential": "Email অথবা Password সঠিক নয়।",
   "auth/network-request-failed": "Internet সংযোগ বা Firebase-এর সঙ্গে নেটওয়ার্ক সংযোগ পরীক্ষা করুন।",
   "auth/unauthorized-domain": "এই Website Domain Firebase Authentication-এর Authorized domains-এ যোগ করা নেই।",
   "auth/operation-not-allowed": "Firebase Console-এ Email/Password Sign-in চালু করুন।",
   "auth/too-many-requests": "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন.",
   "auth/invalid-api-key": "Firebase API Key ভুল বা নিষ্ক্রিয়। firebase-config.js পরীক্ষা করুন।",
   "auth/app-not-authorized": "এই Web App Firebase Project-এ অনুমোদিত নয়।",
   "auth/user-disabled": "এই Account নিষ্ক্রিয় করা হয়েছে।",
   "auth/weak-password": "Password কমপক্ষে ৬ অক্ষরের হতে হবে."
  };
  loginMessage.textContent = (messages[error.code] || "সমস্যা হয়েছে: " + (error.message || error.code)) + " [" + (error.code || "unknown") + "]";
 } finally { loginButton.disabled = false; }
};

window.adminLogin = window.accountSubmit;

window.adminLogout = async () => {
 try {
  if (typeof closeBarcodeScanner === "function") closeBarcodeScanner();
  await signOut(auth);
 } catch (error) { loginMessage.textContent = "Logout সমস্যা: " + error.message; }
};

if (!validateConfig()) {
 loginMessage.textContent = "প্রথমে firebase-config.js ফাইলে Firebase Project Configuration এবং Admin UID বসান। SETUP নির্দেশিকা দেখুন।";
 loginButton.disabled = true;
 authReadyResolve();
} else {
 try {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  database = getDatabase(app);
  await setPersistence(auth, browserLocalPersistence);
  authReadyResolve();
  onAuthStateChanged(auth, async user => {
   if (!user) { showLogin(); return; }
   try {
    const controlSnap = await get(ref(database, `accountControls/${user.uid}`));
    const accountControl = controlSnap.val() || {};
    if (accountControl.blocked === true) {
     window.isUserAuthenticated = false;
     showLogin("এই Account Admin দ্বারা Block করা হয়েছে। Support-এর সঙ্গে যোগাযোগ করুন।");
     return;
    }
    window.isUserAuthenticated = true;
    window.authIdentity = { uid:user.uid, email:user.email||"", phoneNumber:user.phoneNumber||"", displayName:user.displayName||"" };
    try { await migrateLegacyData(user.uid); }
    catch (migrationError) { console.warn("Cloud migration deferred:", migrationError); }
    if (navigator.onLine) await syncPendingWrites().catch(console.warn);
    await window.startApp();
    showApp();
   } catch (error) {
    window.isUserAuthenticated = false;
    console.error("Secure app startup failed:", error);
    showLogin("ডেটা লোড করা যায়নি। Internet ও Firebase Rules/Configuration পরীক্ষা করুন।");
   }
  });
 } catch (error) {
  console.error(error);
  loginMessage.textContent = "Firebase চালু করা যায়নি: " + error.message;
  authReadyResolve();
 }
}
