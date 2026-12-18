
const $ = id => document.getElementById(id);
let auth, db, currentUser;
const dateLabel = value => value ? new Date(Number(value)).toLocaleString() : "No expiry date set";

function addSubscriptionPage() {
 const container=document.querySelector("#appShell .container");
 const button=$("subscriptionShortcut");
 if(!container||!button||$("subscriptionPage")) return;
 button.addEventListener("click",()=>window.showPage("subscriptionPage"));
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
   <p class="muted">Choose Purchase Subscription to request an annual plan. The Admin will confirm whether you qualify for the first-subscription offer.</p>
   <button type="button" class="btn btn-light" id="subscriptionSupportButton">Open User Support</button>
  </div>
  <div class="card">
   <h3>Available Plans</h3>
   <div class="form-grid">
    <div class="card" style="border:1px solid #2563eb;box-shadow:none;margin:0">
     <h3>First Subscription Offer</h3>
     <p style="font-size:28px;font-weight:bold;color:#173b67">₹449 <span class="muted" style="font-size:14px">/ year</span></p>
     <p class="muted">Special price for your first annual subscription.</p>
    </div>
    <div class="card" style="border:1px solid #cbd5e1;box-shadow:none;margin:0">
     <h3>Annual Subscription / Renewal</h3>
     <p style="font-size:28px;font-weight:bold;color:#173b67">₹599 <span class="muted" style="font-size:14px">/ year</span></p>
     <p class="muted">Standard annual subscription price.</p>
    </div>
   </div>
   <button type="button" class="btn btn-success" id="purchasePaidPlan">Purchase Subscription</button>
   <p class="muted mt-10">Online payment checkout is not connected yet. Submit a purchase request through Support. The Admin will verify first-subscription offer eligibility and confirm payment details before payment.</p>
  </div>
  <div class="card"><h3>Previous Subscriptions</h3><div id="previousSubscriptions"><p class="muted">লোড হচ্ছে...</p></div></div>`;
 container.appendChild(page);
 button.dataset.lockAllowed="true";
 const openPurchaseSupport = () => {
  window.showPage("supportPage");
  if (typeof window.loadSupportPage === "function") window.loadSupportPage();
  const category = $("supportCategory");
  const subject = $("supportSubject");
  const description = $("supportDescription");
  if (category) category.value = "Subscription / Payment";
  if (subject) subject.value = "Annual Subscription Purchase Request";
  if (description) description.value = "I would like to purchase a CounterStock annual subscription. I understand the first-subscription offer is ₹449/year and the standard annual subscription/renewal price is ₹599/year. Please verify my eligibility for the first-subscription offer and confirm the final amount and payment method before I make payment.";
  $("supportMessage")?.scrollIntoView({behavior:"smooth",block:"center"});
 };
 $("subscriptionSupportButton").addEventListener("click",openPurchaseSupport);
 $("purchasePaidPlan").addEventListener("click",openPurchaseSupport);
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
  addSubscriptionPage();
  await window.firebaseReady;
  const [{ getApp }, { getAuth, onAuthStateChanged }, { getDatabase, ref, get }, { ADMIN_UID }] = await Promise.all([
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js"),
   import("./firebase-config.js")
  ]);
  const app=getApp(); auth=getAuth(app); db=getDatabase(app); // Reuse the same default RTDB instance as the main app.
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
   }catch(error){console.error("Subscription page data load failed:",error);if($("subscriptionStatus"))$("subscriptionStatus").textContent="Could not load subscription information. Check your connection and Firebase permissions.";if($("previousSubscriptions"))$("previousSubscriptions").innerHTML="<p class=\"muted\">Subscription history could not be loaded.</p>";}
  });
  window.addEventListener("subscription-state-changed",()=>{render(window.subscriptionState||{});applyLockState();});
 }catch(error){console.error("Subscription initialization failed:",error);const status=$("subscriptionStatus");if(status)status.textContent="Could not initialize the subscription page. Check the app connection and Firebase setup.";const history=$("previousSubscriptions");if(history)history.innerHTML="<p class=\"muted\">Subscription history is unavailable.</p>";}
})();
