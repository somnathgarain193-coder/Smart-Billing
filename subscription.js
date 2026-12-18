import { getApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, ref, get } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const $ = id => document.getElementById(id);
let auth, db, currentUser;
const dateLabel = value => value ? new Date(Number(value)).toLocaleString() : "No expiry date set";

function addSubscriptionPage() {
 const nav=document.querySelector("#appShell nav");
 const container=document.querySelector("#appShell .container");
 if(!nav||!container||$("subscriptionPage")) return;
 const button=$("subscriptionNavButton") || document.createElement("button");
 button.type="button"; button.id="subscriptionNavButton"; button.dataset.lockAllowed="true";
 button.textContent="Subscription";
 button.addEventListener("click",()=>window.showPage("subscriptionPage",button));
 if(!button.isConnected) nav.appendChild(button);
 const page=document.createElement("section");
 page.id="subscriptionPage"; page.className="page";
 page.innerHTML=`
  <h3 class="section-title">Subscription</h3>
  <div id="subscriptionLockNotice" class="card" role="status" style="border:1px solid #d97706;background:#fff7ed">
   <h3>Subscription expired</h3>
   <p>আপনার Subscription-এর মেয়াদ শেষ হয়েছে। সব পেজ দেখা যাবে, কিন্তু Subscription নবায়ন না হওয়া পর্যন্ত ব্যবসায়িক কাজের Button ও Option বন্ধ থাকবে।</p>
   <p>Subscription নবায়নের জন্য User Support Page-এ Ticket তৈরি করুন অথবা WhatsApp Support-এ যোগাযোগ করুন।</p>
  </div>
  <div class="card">
   <h3>Current Plan</h3>
   <p id="subscriptionStatus" role="status">লোড হচ্ছে...</p>
   <p>Expiry: <strong id="subscriptionExpiry">—</strong></p>
   <p class="muted">Free/Paid Subscription চালু বা নবায়ন করার জন্য Admin-এর সঙ্গে যোগাযোগ করুন।</p>
   <button type="button" class="btn btn-success" id="subscriptionSupportButton">Open User Support</button>
  </div>
  <div class="card"><h3>Previous Subscriptions</h3><div id="previousSubscriptions"><p class="muted">লোড হচ্ছে...</p></div></div>`;
 container.appendChild(page);
 button.dataset.lockAllowed="true";
 $("subscriptionSupportButton").addEventListener("click",()=>{
  const supportNav=[...document.querySelectorAll("#appShell nav button")].find(b=>b.textContent.trim()==="Help & Support");
  if(supportNav) supportNav.click();
  else window.showPage("supportPage");
 });
}
function applyLockState() {
 const locked=!!window.isSubscriptionLocked;
 document.querySelectorAll("#appShell .page").forEach(page=>{
  page.inert=locked && !["subscriptionPage","supportPage"].includes(page.id);
 });
 const invoiceCard=$("invoiceCard");
 if(invoiceCard) invoiceCard.inert=locked;
 if(locked && typeof window.closeBarcodeScanner==="function") window.closeBarcodeScanner();
 document.querySelectorAll("#appShell header button, #appShell header select").forEach(control=>{
  const allowed=control.dataset.lockAllowed==="true" || control.id==="adminLogoutButton";
  if(!("disabled" in control)) return;
  if(control.dataset.subscriptionOriginalDisabled===undefined) control.dataset.subscriptionOriginalDisabled=control.disabled?"true":"false";
  control.disabled=locked ? !allowed : control.dataset.subscriptionOriginalDisabled==="true";
 });
}
function render(state) {
 const status=$("subscriptionStatus"), expiry=$("subscriptionExpiry");
 if(!status||!expiry) return;
 const locked=!!window.isSubscriptionLocked;
 status.textContent=state.status==="ADMIN"?"Administrator — unrestricted":locked?"EXPIRED / SUSPENDED":(state.status||"FREE")+" — Active";
 expiry.textContent=dateLabel(state.expiresAt);
 const history = Array.isArray(state.history) ? state.history.slice().reverse() : [];
 const target = $("previousSubscriptions");
 if (target) target.innerHTML = history.length ? history.map(item => `<div style="padding:10px 0;border-bottom:1px solid #e2e8f0"><strong>${String(item.status || "Plan")}</strong><p class="muted">Started: ${dateLabel(item.startsAt)} · Expired: ${dateLabel(item.expiresAt)}</p></div>`).join("") : '<p class="muted">এখনও কোনো Previous Subscription History নেই।</p>';
}
(async()=>{
 try {
  await window.firebaseReady;
  const app=getApp(); auth=getAuth(app); db=getDatabase(app,firebaseConfig.databaseURL);
  addSubscriptionPage();
  applyLockState();
  onAuthStateChanged(auth,async user=>{
   currentUser=user;
   if(!user) return;
   try {
    let state=window.subscriptionState||{};
    if(user.uid!==ADMIN_UID){
     const snap=await get(ref(db,"subscriptions/"+user.uid));
     const sub=snap.val()||{};
     const expiresAt=Number(sub.expiresAt)||0;
     const expired=(expiresAt>0&&expiresAt<=Date.now())||String(sub.status||"").toUpperCase()==="EXPIRED";
     state={status:expired?"EXPIRED":(sub.status||"FREE"),expiresAt:expiresAt||null,history:Array.isArray(sub.history)?sub.history:[]};
     window.subscriptionState=state;
     window.isSubscriptionLocked=expired||String(sub.status||"").toUpperCase()==="SUSPENDED";
     document.body.classList.toggle("subscription-locked",!!window.isSubscriptionLocked);
    }
    render(state);
   }catch(error){console.error("Subscription page:",error);if($("subscriptionStatus"))$("subscriptionStatus").textContent="Subscription তথ্য লোড করা যায়নি। Internet/Firebase Rules পরীক্ষা করুন।";}
  });
  window.addEventListener("subscription-state-changed",()=>{render(window.subscriptionState||{});applyLockState();});
 }catch(error){console.error("Subscription initialization failed:",error);}
})();
