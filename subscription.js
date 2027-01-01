
const $ = id => document.getElementById(id);
const escapeHtml = value => String(value ?? "").replace(/[&<>\"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'\"':"&quot;","'":"&#39;"}[c]));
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
  <div class="cs-page-heading"><span class="cs-page-icon icon-subscription">💳</span><div><h2>Subscription</h2><p>Manage your CounterStock plan and renewal</p></div></div>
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
     <p style="font-size:28px;font-weight:bold;color:#173b67">₹499</p>
     <p class="muted">Special price for your first annual subscription. Admin confirmation required.</p>
     <button type="button" class="btn btn-success mt-10" id="firstYearOfferButton" data-upi-amount="499">Pay ₹499 with UPI</button><p id="firstYearOfferUsed" class="muted mt-10" hidden>✓ First-year offer ইতিমধ্যে ব্যবহার করা হয়েছে। এই অফার আবার নেওয়া যাবে না।</p>
    </div>
    <div class="card" style="border:1px solid #cbd5e1;box-shadow:none;margin:0">
     <h3>Annual Subscription / Renewal</h3>
     <p style="font-size:28px;font-weight:bold;color:#173b67">₹599 <span class="muted" style="font-size:14px">/ year</span></p>
     <p class="muted">Standard annual subscription price.</p>
     <button type="button" class="btn btn-success mt-10" data-upi-amount="599">Pay ₹599 with UPI</button>
    </div>
   </div>
   <div class="card mt-15" style="border:1px solid #16a34a;box-shadow:none">
    <h3>Pay by UPI</h3>
    <p style="font-weight:bold;color:#173b67;font-size:16px">Paytm UPI ID</p><p style="display:block!important;visibility:visible!important;color:#111827!important;background:#f0fdf4;padding:12px;border-radius:8px;font-size:19px;font-weight:bold;letter-spacing:.3px"><strong id="counterStockUpiId">somnath.09@ptyes</strong></p>
    <button type="button" class="btn btn-light mt-10" id="copyCounterStockUpi">Copy UPI ID</button>
    <p class="muted mt-10">Paytm, PhonePe, Google Pay অথবা সমর্থিত Bank UPI App থেকে পেমেন্ট করতে পারবেন। টাকা পাঠানোর আগে Admin-এর কাছ থেকে সঠিক Plan ও Amount নিশ্চিত করুন।</p>
    <p class="muted">পেমেন্টের পর Transaction ID / UTR নম্বরটি User Support-এ পাঠান। Admin পেমেন্ট যাচাই করে Subscription চালু করবেন।</p>
   </div>
   <button type="button" class="btn btn-success" id="purchasePaidPlan">Purchase Subscription / Send Payment Details</button>
   <p class="muted mt-10">Automatic payment verification বা auto-activation এখন চালু নেই। Admin manually payment verify করবেন।</p>
  </div>
  <div class="card"><h3>Previous Subscriptions</h3><div id="previousSubscriptions"><p class="muted">লোড হচ্ছে...</p></div></div>`;
 container.appendChild(page);
 window.translateAppLanguage?.(page);
 button.dataset.lockAllowed="true";
 const openPurchaseSupport = () => {
  window.showPage("supportPage");
  if (typeof window.loadSupportPage === "function") window.loadSupportPage();
  const category = $("supportCategory");
  const subject = $("supportSubject");
  const description = $("supportDescription");
  if (category) category.value = "Subscription / Payment";
  if (subject) subject.value = "Annual Subscription Purchase Request";
  if (description) description.value = "I would like to purchase a CounterStock annual subscription. I understand the first-subscription offer is ₹499/year and the standard annual subscription/renewal price is ₹599/year. Please verify my eligibility for the first-subscription offer and confirm the final amount and payment method before I make payment.";
  $("supportMessage")?.scrollIntoView({behavior:"smooth",block:"center"});
 };
 $("subscriptionSupportButton").addEventListener("click",openPurchaseSupport);
 $("purchasePaidPlan").addEventListener("click",openPurchaseSupport);
 $("copyCounterStockUpi").addEventListener("click",async()=>{
  try{
   await navigator.clipboard.writeText("somnath.09@ptyes");
   $("copyCounterStockUpi").textContent="UPI ID Copied";
  }catch(error){
   window.prompt("Copy this Paytm UPI ID:", "somnath.09@ptyes");
  }
 });
 page.querySelectorAll("[data-upi-amount]").forEach(button=>button.addEventListener("click",()=>{
  const amount=button.dataset.upiAmount;
  const note=encodeURIComponent("CounterStock annual subscription");
  const uri="upi://pay?pa=somnath.09%40ptyes&pn=CounterStock&am="+amount+"&cu=INR&tn="+note;
  window.location.href=uri;
 }));
}
function applyLockState() {
 const locked=!!window.isSubscriptionLocked;
 document.querySelectorAll("#appShell .page").forEach(page=>{
  page.inert=locked && !["subscriptionPage","supportPage","settings","profilePage"].includes(page.id);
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
 const rawHistory = Array.isArray(state.history) ? state.history : [];
 const firstOfferUsed = String(state.status || "").toUpperCase() === "PAID" || rawHistory.some(item => String(item?.status || "").toUpperCase() === "PAID");
 const firstOfferButton = $("firstYearOfferButton");
 const firstOfferUsedNote = $("firstYearOfferUsed");
 if (firstOfferButton) { firstOfferButton.disabled = firstOfferUsed; firstOfferButton.textContent = firstOfferUsed ? "First-year offer already used" : "Pay ₹499 with UPI"; firstOfferButton.style.opacity = firstOfferUsed ? ".55" : "1"; firstOfferButton.style.textDecoration = firstOfferUsed ? "line-through" : "none"; }
 if (firstOfferUsedNote) firstOfferUsedNote.hidden = !firstOfferUsed;
 const history = rawHistory.slice().reverse();
 const target = $("previousSubscriptions");
 if (target) target.innerHTML = history.length ? history.map(item => `<div style="padding:10px 0;border-bottom:1px solid #e2e8f0"><strong>${escapeHtml(item.status || "Plan")}</strong><p class="muted">Started: ${dateLabel(item.startsAt)} · Expired: ${dateLabel(item.expiresAt)}</p></div>`).join("") : '<p class="muted">এখনও কোনো Previous Subscription History নেই।</p>';

 scheduleSubscriptionReminders(state);
}
const SUBSCRIPTION_REMINDER_OFFSETS=[30,15,1,0];
const subscriptionReminderTimers=new Map();
const subscriptionReminderRuns=new Map();
const SUBSCRIPTION_MAX_TIMEOUT=2147480000;
function subscriptionReminderId(uid,expiresAt,offset){
 let value=String(uid)+"|"+String(expiresAt)+"|"+offset,hash=2166136261;
 for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}
 return ((hash>>>0)%0x77359400)+1;
}
function subscriptionReminderCopy(offset){
 const lang=window.getAppLanguage?.()||localStorage.getItem("smartBillingLanguage")||"en";
 const text={
  en:{title:"CounterStock subscription reminder",soon:d=>"Your CounterStock subscription expires in "+d+" day"+(d===1?"":"s")+".",today:"Your CounterStock subscription expires today."},
  bn:{title:"CounterStock সাবস্ক্রিপশন সতর্কতা",soon:d=>"আপনার CounterStock সাবস্ক্রিপশনের মেয়াদ "+d+" দিনের মধ্যে শেষ হবে।",today:"আপনার CounterStock সাবস্ক্রিপশনের মেয়াদ আজ শেষ হবে।"},
  hi:{title:"CounterStock सदस्यता सूचना",soon:d=>"आपकी CounterStock सदस्यता "+d+" दिन में समाप्त होगी।",today:"आपकी CounterStock सदस्यता आज समाप्त होगी।"}
 };
 const dict=text[lang]||text.en;
 return {title:dict.title,body:offset===0?dict.today:dict.soon(offset)};
}
function clearSubscriptionReminderTimers(ids){
 for(const id of ids||[]){const timer=subscriptionReminderTimers.get(Number(id));if(timer)clearTimeout(timer);subscriptionReminderTimers.delete(Number(id));}
}
function scheduleSubscriptionReminders(state){
 const uid=currentUser?.uid;
 if(!uid)return Promise.resolve();
 const previousRun=subscriptionReminderRuns.get(uid)||Promise.resolve();
 const run=previousRun.catch(()=>{}).then(()=>syncSubscriptionReminders(state,uid));
 subscriptionReminderRuns.set(uid,run);
 return run.finally(()=>{if(subscriptionReminderRuns.get(uid)===run)subscriptionReminderRuns.delete(uid);});
}
async function syncSubscriptionReminders(state,uid){
 const expiresAt=Number(state?.expiresAt)||0;
 const storageKey="counterstock:subscription-reminders:v2:"+uid;
 const legacyStorageKey="counterstock:subscription-reminders:v1:"+uid;
 let previous={};
 try{previous=JSON.parse(localStorage.getItem(storageKey)||"{}")||{};}catch(_){}
 let legacy={};
 try{legacy=JSON.parse(localStorage.getItem(legacyStorageKey)||"{}")||{};}catch(_){}
 const native=!!window.CounterStockNativeAuth?.Capacitor?.isNativePlatform?.();
 const api=native?window.CounterStockNativeAuth?.LocalNotifications:null;
 const isPaid=String(state?.status||"").toUpperCase()==="PAID"&&state?.subscriptionRequired!==false&&Number.isFinite(expiresAt)&&expiresAt>0;
 const previousExpiry=Number(previous.expiresAt||legacy.expiresAt)||0;
 const oldIds=[...(Array.isArray(previous.nativeIds)?previous.nativeIds:[]),...(Array.isArray(legacy.ids)?legacy.ids:[])].map(Number).filter(Number.isFinite);
 if(!isPaid|| (previousExpiry&&previousExpiry!==expiresAt)){
  if(api&&oldIds.length){try{await api.cancel({notifications:oldIds.map(id=>({id}))});}catch(error){console.warn("Could not cancel obsolete subscription reminders:",error);}}
  clearSubscriptionReminderTimers(oldIds);
  try{localStorage.removeItem(storageKey);localStorage.removeItem(legacyStorageKey);}catch(_){}
  if(!isPaid)return;
  previous={};legacy={};
 }
 const sentOffsets=Array.isArray(previous.sentOffsets)?previous.sentOffsets.map(Number):[];
 const nativeIds=Array.isArray(previous.nativeIds)?previous.nativeIds.map(Number):[];
 const legacyIds=Array.isArray(legacy.ids)?legacy.ids.map(Number):[];
 let allowed=false;
 try{
  if(api){let permission=await api.checkPermissions();if(permission.display!=="granted")permission=await api.requestPermissions();allowed=permission.display==="granted";}
  else if(window.counterStockDesktop?.showNotification)allowed=true;
  else if("Notification" in window){if(Notification.permission==="granted")allowed=true;else if(Notification.permission==="default")allowed=(await Notification.requestPermission())==="granted";}
 }catch(error){console.warn("Subscription notification permission:",error);}
 if(!allowed)return;
 const expiry=new Date(expiresAt);if(Number.isNaN(expiry.getTime()))return;
 const remainingDays=Math.ceil((expiresAt-Date.now())/86400000);
 let pendingNative=[];
 if(api){try{const pending=await api.getPending();pendingNative=(pending.notifications||[]).map(item=>Number(item.id));}catch(error){console.warn("Could not inspect pending subscription reminders:",error);}}
 for(const offset of SUBSCRIPTION_REMINDER_OFFSETS){
  if((expiresAt<=Date.now()&&offset!==0)||(expiresAt>Date.now()&&remainingDays<offset))continue;
  const trigger=new Date(expiry);trigger.setDate(trigger.getDate()-offset);trigger.setHours(9,0,0,0);
  const id=subscriptionReminderId(uid,expiresAt,offset),copy=subscriptionReminderCopy(offset);
  if(legacyIds.includes(id)&&trigger.getTime()<=Date.now()){sentOffsets.push(offset);continue;}
  if(sentOffsets.includes(offset))continue;
  if(api){
   if(pendingNative.includes(id)){if(!nativeIds.includes(id))nativeIds.push(id);continue;}
   try{
    const at=trigger.getTime()<=Date.now()?new Date(Date.now()+1500):trigger;
    await api.schedule({notifications:[{id,title:copy.title,body:copy.body,schedule:{at},extra:{type:"subscription-expiry",uid,expiresAt,offset}}]});
    if(!nativeIds.includes(id))nativeIds.push(id);
   }catch(error){console.warn("Could not schedule subscription reminder:",error);}
   continue;
  }
  // Desktop/browser timers are intentionally not persisted as "scheduled":
  // they disappear when the app closes, so the next launch must recreate them.
  if(subscriptionReminderTimers.has(id))continue;
  const notifyAndMarkSent=async()=>{
   const remaining=trigger.getTime()-Date.now();
   if(remaining>0){
    const timer=setTimeout(notifyAndMarkSent,Math.min(remaining,SUBSCRIPTION_MAX_TIMEOUT));
    subscriptionReminderTimers.set(id,timer);
    return;
   }
   try{
    if(window.counterStockDesktop?.showNotification)await window.counterStockDesktop.showNotification(copy);
    else if("Notification" in window&&Notification.permission==="granted")new Notification(copy.title,{body:copy.body,tag:"subscription-"+uid+"-"+offset});
    const current=JSON.parse(localStorage.getItem(storageKey)||"{}");
    if(Number(current.expiresAt)===expiresAt){
     const sent=Array.isArray(current.sentOffsets)?current.sentOffsets.map(Number):[];
     if(!sent.includes(offset))sent.push(offset);
     localStorage.setItem(storageKey,JSON.stringify({version:2,expiresAt,nativeIds:Array.isArray(current.nativeIds)?current.nativeIds:[],sentOffsets:sent}));
    }
   }catch(error){console.warn("Subscription notification failed:",error);}
   finally{subscriptionReminderTimers.delete(id);}
  };
  const timer=setTimeout(notifyAndMarkSent,Math.max(1500,Math.min(trigger.getTime()-Date.now(),SUBSCRIPTION_MAX_TIMEOUT)));
  subscriptionReminderTimers.set(id,timer);
 }
 try{
  localStorage.setItem(storageKey,JSON.stringify({version:2,expiresAt,nativeIds,sentOffsets:[...new Set(sentOffsets)]}));
  localStorage.removeItem(legacyStorageKey);
 }catch(error){console.warn("Could not save subscription reminder state:",error);}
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
     const [snap,controlSnap]=await Promise.all([get(ref(db,"subscriptions/"+user.uid)),get(ref(db,"accountControls/"+user.uid))]);
     const sub=snap.val()||{},control=controlSnap.val()||{};
     const expiresAt=Number(sub.expiresAt)||0;
     const expired=(expiresAt>0&&expiresAt<=Date.now())||String(sub.status||"").toUpperCase()==="EXPIRED";
     const required=control.subscriptionRequired!==false;
     state={status:required?(expired?"EXPIRED":(sub.status||"FREE")):"FREE ACCESS",expiresAt:expiresAt||null,history:Array.isArray(sub.history)?sub.history:[],subscriptionRequired:required};
     window.subscriptionState=state;
     window.isSubscriptionLocked=required&&(expired||String(sub.status||"").toUpperCase()!=="PAID"||expiresAt<=Date.now()||String(sub.status||"").toUpperCase()==="SUSPENDED");
     document.body.classList.toggle("subscription-locked",!!window.isSubscriptionLocked);
    }
    render(state);
   }catch(error){console.error("Subscription page data load failed:",error);if($("subscriptionStatus"))$("subscriptionStatus").textContent="Could not load subscription information. Check your connection and Firebase permissions.";if($("previousSubscriptions"))$("previousSubscriptions").innerHTML="<p class=\"muted\">Subscription history could not be loaded.</p>";}
  });
  window.addEventListener("subscription-state-changed",()=>{render(window.subscriptionState||{});applyLockState();});
 }catch(error){console.error("Subscription initialization failed:",error);const status=$("subscriptionStatus");if(status)status.textContent="Could not initialize the subscription page. Check the app connection and Firebase setup.";const history=$("previousSubscriptions");if(history)history.innerHTML="<p class=\"muted\">Subscription history is unavailable.</p>";}
})();
