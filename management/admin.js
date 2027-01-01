import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, linkWithPopup, signInWithCredential, linkWithCredential, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, ref, get, set, update, push, runTransaction } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
import { retainRecentActivity } from "./activity-log.js";
import { firebaseConfig, ADMIN_UID } from "../firebase-config.js";
import { csvCell } from "./csv-export.js";
import { safeImageSource } from "./media-url.js";
import { isOpenSupportTicketStatus } from "./ticket-status.js";

const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig, "CounterStockManagement");
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
const db = getDatabase(app, firebaseConfig.databaseURL);
let admin = null, users = [], subscriptions = {}, accountControls = {}, tickets = [], feedback = [], appSettings = {}, announcements = {}, paymentRequests = {};
const ACTIVITY_KEY="counterstock_admin_activity_v1";
let activityLog=[];try{activityLog=JSON.parse(localStorage.getItem(ACTIVITY_KEY)||"[]");if(!Array.isArray(activityLog))activityLog=[];}catch{activityLog=[];}
function logActivity(action,details){const entry={at:Date.now(),action,details:details||"",admin:admin?.email||admin?.uid||"admin"};activityLog.unshift(entry);activityLog=activityLog.slice(0,200);try{localStorage.setItem(ACTIVITY_KEY,JSON.stringify(activityLog));}catch(e){console.warn(e);}if(admin){const logRef=ref(db,"admins/"+admin.uid+"/activityLogs"),entryRef=push(logRef);runTransaction(logRef,current=>retainRecentActivity(current,entryRef.key,entry,200),{applyLocally:false}).catch(e=>console.warn("Server activity log unavailable; local log retained.",e));}renderActivity();}
function getFilteredActivity(){const q=($("activitySearch")?.value||"").trim().toLowerCase(),filter=$("activityTypeFilter")?.value||"all",range=$("activityDateFilter")?.value||"all";const now=Date.now(),today=new Date();today.setHours(0,0,0,0);const cutoff=range==="today"?today.getTime():range==="7"?now-7*86400000:range==="30"?now-30*86400000:0;return activityLog.filter(x=>{const action=String(x.action||"").toLowerCase(),haystack=[x.action,x.details,x.admin].join(" ").toLowerCase();const type=action.includes("support")?"support":action.includes("payment")?"payment":action.includes("subscription")||action.includes("plan")?"subscription":action.includes("user")||action.includes("account")?"account":action.includes("announcement")?"announcement":"other";return(!q||haystack.includes(q))&&(filter==="all"||type===filter)&&(range==="all"||(Number(x.at)||0)>=cutoff);}).sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0));}
let activityDisplayLimit=25;
function renderActivity(){const el=$("activityList");if(!el)return;const visible=getFilteredActivity(),shown=visible.slice(0,activityDisplayLimit);el.innerHTML=visible.length?shown.map(x=>`<article class="ticket"><strong>${esc(x.action)}</strong><p class="muted">${esc(date(x.at))} · ${esc(x.admin)}</p><p>${esc(x.details)}</p></article>`).join(""):`<p class="empty">No activity matches the current search, type or date filter.</p>`;if(visible.length>shown.length)el.insertAdjacentHTML("beforeend",`<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="activityLoadMore" class="secondary">Load 25 more (${visible.length-shown.length} remaining)</button></div>`);const more=$("activityLoadMore");if(more)more.addEventListener("click",()=>{activityDisplayLimit+=25;renderActivity();});}
function exportActivityCSV(){const rows=getFilteredActivity();if(!rows.length){setNotice("No activity records match the current search and filters.",true);return;}const cell=csvCell;const csv=["Timestamp,Action,Details,Administrator",...rows.map(x=>[date(x.at),x.action,x.details,x.admin].map(cell).join(","))].join("\r\n");const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="counterstock-admin-activity-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);setNotice("Exported "+rows.length+" filtered activity record(s) as CSV.");}

function getAdminNotifications(){const notes=[],now=Date.now(),soon=now+7*86400000;for(const u of users){const sub=subscriptions[u.uid]||{},shop=u.data?.shopDetails?.name||u.uid;if(sub.status==="PAID"&&expiry(sub)<=now)notes.push({type:"expired",label:"Expired subscription",message:"Expired subscription: "+shop});else if(sub.status==="PAID"&&expiry(sub)<=soon)notes.push({type:"expiring",label:"Expiring soon",message:"Subscription expiring soon: "+shop});if(accountControls[u.uid]?.blocked)notes.push({type:"blocked",label:"Blocked account",message:"Blocked account: "+shop});}for(const t of tickets)if(isOpenSupportTicketStatus(t.status))notes.push({type:"ticket",label:"Open support ticket",message:"Open support ticket: "+(t.subject||t.ticketId||t.uid)});for(const [uid,items] of Object.entries(paymentRequests))for(const [id,p] of Object.entries(items||{}))if(String(p?.status||"PENDING").toUpperCase()==="PENDING"){const shop=users.find(u=>u.uid===uid)?.data?.shopDetails?.name||p.shopName||uid,amount=Number(String(p.amount??"").replace(/[^\d.-]/g,""));notes.push({type:"payment",label:"Pending payment verification",message:"Payment review pending: "+shop+" · "+(Number.isFinite(amount)&&amount>0?"₹"+amount.toLocaleString("en-IN"):"Amount not provided")+" · Request "+id});}return notes;}
let notificationDisplayLimit=25;
function getFilteredAdminNotifications(){const filter=$("notificationFilter")?.value||"all",q=($("notificationSearch")?.value||"").trim().toLowerCase();return getAdminNotifications().filter(x=>(filter==="all"||x.type===filter)&&(!q||[x.label,x.message].join(" ").toLowerCase().includes(q)));}
function exportAdminNotificationsCSV(){const rows=getFilteredAdminNotifications();if(!rows.length){setNotice("No notifications match the current search and category.",true);return;}const cell=csvCell;const csv=["Category,Notification,Details",...rows.map(x=>[x.type,x.label,x.message].map(cell).join(","))].join("\r\n");const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="counterstock-admin-notifications-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);setNotice("Exported "+rows.length+" filtered notification(s) as CSV.");}
function openNotificationTarget(type){if(type==="expired"||type==="expiring"){$("subscriptionSearch").value="";$("subscriptionFilter").value=type==="expired"?"expired":"expiring-7";tab("subscriptions");renderSubscriptions();return;}if(type==="blocked"){$("userSearch").value="";$("userStatusFilter").value="blocked";userDisplayLimit=25;tab("users");renderUsers();return;}if(type==="ticket"){$("ticketsSearch").value="";$("ticketsStatusFilter").value="open";ticketDisplayLimit=25;tab("tickets");renderTickets();return;}if(type==="payment"){$("paymentRequestSearch").value="";$("paymentRequestFilter").value="PENDING";paymentRequestDisplayLimit=25;tab("verifyPayments");renderPaymentRequests();}}
function renderNotifications(){const notes=getAdminNotifications(),filtered=getFilteredAdminNotifications(),visible=filtered.slice(0,notificationDisplayLimit),counts={expired:0,expiring:0,blocked:0,ticket:0,payment:0};notes.forEach(x=>counts[x.type]++);$("notificationCount").textContent="("+notes.length+" total · "+filtered.length+" matching · "+visible.length+" shown)";$("notificationSummary").textContent="Expired: "+counts.expired+" · Expiring soon: "+counts.expiring+" · Blocked: "+counts.blocked+" · Open tickets: "+counts.ticket+" · Pending payments: "+counts.payment;$("adminNotifications").innerHTML=filtered.length?visible.map(x=>'<article class="ticket"><strong>'+esc(x.label)+'</strong><p>'+esc(x.message)+'</p><div class="actions"><button type="button" class="secondary" data-notification-target="'+esc(x.type)+'" aria-label="Open '+esc(x.label)+'">Open</button></div></article>').join(""):'<p class="empty">No alerts match the current search or category.</p>';$("adminNotifications").querySelectorAll("[data-notification-target]").forEach(button=>button.addEventListener("click",()=>openNotificationTarget(button.dataset.notificationTarget)));if(filtered.length>visible.length)$("adminNotifications").insertAdjacentHTML("beforeend",'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="notificationLoadMore" class="secondary">Load 25 more ('+(filtered.length-visible.length)+' remaining)</button></div>');const more=$("notificationLoadMore");if(more)more.addEventListener("click",()=>{notificationDisplayLimit+=25;renderNotifications();});}
$("notificationFilter").addEventListener("change",()=>{notificationDisplayLimit=25;renderNotifications();});
$("notificationSearch").addEventListener("input",()=>{notificationDisplayLimit=25;renderNotifications();});
$("resetNotificationFilters").addEventListener("click",()=>{$("notificationSearch").value="";$("notificationFilter").value="all";notificationDisplayLimit=25;renderNotifications();});
function renderDashboardMetrics(){const active=users.filter(u=>isPaidActive(subscriptions[u.uid])).length;const expired=users.filter(u=>{const x=subscriptions[u.uid];return x&&(x.status==="EXPIRED"||(x.status==="PAID"&&expiry(x)<=Date.now()));}).length;const paid=Object.values(subscriptions).filter(x=>x&&x.paymentStatus==="VERIFIED_BY_ADMIN");$("dashTotalUsers").textContent=users.length;$("dashActiveSubs").textContent=active;$("dashExpiredSubs").textContent=expired;$("dashOpenTickets").textContent=tickets.filter(t=>isOpenSupportTicketStatus(t.status)).length;$("dashRevenue").textContent="₹"+paid.reduce((n,x)=>n+(Number(x.amount)||0),0).toLocaleString("en-IN");$("dashPaymentCount").textContent=paid.length;}
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date = v => { if(v===null||v===undefined||v==="") return "Not set"; const n=(typeof v==="number"||/^\d+$/.test(String(v).trim()))?Number(v):NaN; const d=Number.isFinite(n)?new Date(n>0&&n<1e12?n*1000:n):new Date(v); return Number.isNaN(d.getTime())?"Not set":d.toLocaleString(); };
const setNotice = (msg, bad=false) => { $("notice").textContent=msg; $("notice").classList.toggle("error",bad); };
function showAdmin(user) {
  $("loginPanel").classList.toggle("hidden",!!user);
  $("adminApp").classList.toggle("hidden",!user);
  $("signOut").classList.toggle("hidden",!user);
  $("linkGoogleBtn").classList.toggle("hidden",!user);
}
function expiry(sub) { return Number(sub?.expiresAt)||0; }
function isPaidActive(sub) { return sub?.status==="PAID" && expiry(sub)>Date.now(); }
function tab(name) {
  for (const n of ["users","subscriptions","tickets","feedback","settings","about","activity","announcements","payments","verifyPayments"]) {
    $(n+"Tab").classList.toggle("hidden",n!==name);
    document.querySelector('[data-tab="'+n+'"]').classList.toggle("active",n===name);
  }
}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>tab(b.dataset.tab)));
$("loginForm").addEventListener("submit",async e=>{
 e.preventDefault(); $("loginBtn").disabled=true; $("loginMessage").textContent="Signing in…";
 try { await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value); }
 catch(err){ $("loginMessage").textContent="Sign-in failed. Check your email, password and Firebase Authentication settings."; console.error(err); }
 finally{$("loginBtn").disabled=false;}
});
$("googleLoginBtn").addEventListener("click",async()=>{
 const btn=$("googleLoginBtn");btn.disabled=true;$("loginMessage").textContent="Opening Google sign-in…";
 try{
  if(window.CounterStockNativeAuth?.Capacitor?.isNativePlatform?.()===true){
   const nativeAuth=window.CounterStockNativeAuth.FirebaseAuthentication;
   if(!nativeAuth?.signInWithGoogle)throw new Error("Native Google sign-in module is unavailable. Install the updated Management APK.");
   const result=await nativeAuth.signInWithGoogle();
   const idToken=result?.credential?.idToken;
   if(!idToken)throw new Error("Google ID token was not returned. Check Firebase Android SHA fingerprints and Google provider settings.");
   await signInWithCredential(auth,GoogleAuthProvider.credential(idToken));
  }else{
   await signInWithPopup(auth,googleProvider);
  }
 }
 catch(err){console.error(err);$("loginMessage").textContent=err.code==="auth/unauthorized-domain"?"This website domain is not authorized in Firebase Authentication.":err.code==="auth/operation-not-allowed"?"Google sign-in is not enabled in Firebase Console yet.":(err.message||"Google sign-in failed. Please try again.");}
 finally{btn.disabled=false;}
});
$("linkGoogleBtn").addEventListener("click",async()=>{
 const btn=$("linkGoogleBtn");btn.disabled=true;
 try{
  if(window.CounterStockNativeAuth?.Capacitor?.isNativePlatform?.()===true){
   const nativeAuth=window.CounterStockNativeAuth.FirebaseAuthentication;
   const result=await nativeAuth.signInWithGoogle();
   const idToken=result?.credential?.idToken;
   if(!idToken)throw new Error("Google ID token was not returned.");
   await linkWithCredential(auth.currentUser,GoogleAuthProvider.credential(idToken));
  }else await linkWithPopup(auth.currentUser,googleProvider);
  $("loginMessage").textContent="Google account linked to this Admin account successfully.";
 }
 catch(err){console.error(err);$("loginMessage").textContent=err.code==="auth/provider-already-linked"?"A Google account is already linked.":err.code==="auth/credential-already-in-use"?"This Google account is linked to a different Firebase user. Contact support before changing admin access.":"Could not link Google account. Please try again.";}
 finally{btn.disabled=false;}
});
$("signOut").addEventListener("click",()=>signOut(auth));
onAuthStateChanged(auth,async user=>{
 if(!user){admin=null;showAdmin(null);return;}
 if(user.uid!==ADMIN_UID){await signOut(auth);$("loginMessage").textContent="Access denied. This account is not an authorized administrator.";showAdmin(null);return;}
 admin=user;showAdmin(user);await refreshAll();
});
async function refreshAll(){
 setNotice("Loading shared CounterStock data…");
 try{
  const [u,s,c,t,f,settingsSnap,annSnap,serverLogSnap,paymentSnap]=await Promise.all([
   get(ref(db,"users")),get(ref(db,"subscriptions")),get(ref(db,"accountControls")),get(ref(db,"supportTickets")),get(ref(db,"userFeedback")),get(ref(db,"appSettings")),get(ref(db,"announcements")),get(ref(db,"admins/"+admin.uid+"/activityLogs")),get(ref(db,"paymentRequests"))
  ]);
  users=[];u.forEach(n=>users.push({uid:n.key,data:n.val()||{}}));
  subscriptions=s.val()||{};accountControls=c.val()||{};tickets=[];t.forEach(un=>un.forEach(tn=>tickets.push({...tn.val(),uid:un.key})));
  feedback=[];f.forEach(un=>un.forEach(fn=>feedback.push({...fn.val(),uid:un.key})));appSettings=settingsSnap.val()||{};announcements=annSnap.val()||{};paymentRequests=paymentSnap.val()||{};const serverLogs=[];serverLogSnap.forEach(n=>serverLogs.push(n.val()));if(serverLogs.length)activityLog=serverLogs.sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,200);
  renderStats();renderUsers();renderSubscriptions();renderTickets();renderFeedback();renderDashboardMetrics();renderNotifications();renderActivity();renderAnnouncements();renderPaymentHistory();renderPaymentRequests();renderAdvancedAnalytics();renderDatabaseHealth(true);$("firstYearPrice").value=Number(appSettings.firstYearPrice)||499;$("renewalPrice").value=Number(appSettings.renewalPrice)||599;setNotice("Connected to the CounterStock Firebase project. Data refreshed.");
 }catch(err){console.error(err);renderDatabaseHealth(false);setNotice("Could not load data. Check Firebase Realtime Database rules and network connection.",true);}
}
function renderStats(){
 $("totalUsers").textContent=users.length;
 $("activePaid").textContent=users.filter(u=>isPaidActive(subscriptions[u.uid])).length;
 $("expiredUsers").textContent=users.filter(u=>{const s=subscriptions[u.uid];return s&&(s.status==="EXPIRED"||(s.status==="PAID"&&expiry(s)<=Date.now()));}).length;
 $("openTickets").textContent=tickets.filter(t=>!["Resolved","Closed"].includes(t.status)).length;
}
function openUserDetails(uid){
 const item=users.find(x=>x.uid===uid);if(!item)return;
 const d=item.data||{},shop=d.shopDetails||{},owner=d.userProfile||{},plan=subscriptions[uid]||{},control=accountControls[uid]||{};
 const blocked=control.blocked===true,required=control.subscriptionRequired!==false,modal=$("userDetailsModal"),body=$("userDetailsBody"),avatar=safeImageSource(owner.image);
 const fields=[["Shop name",shop.name],["Business category",shop.category||shop.businessCategory],["Shop address",shop.address||shop.shopAddress],["Shop phone",shop.phone],["Owner name",owner.name],["Registration date",date(owner.createdAt||owner.registeredAt||d.createdAt||d.registeredAt||d.registrationDate)],["Login Gmail / Email",owner.email||d.email],["Phone number",owner.phone||owner.mobile||owner.mobileNumber||owner.phoneNumber],["Country",((owner.countryFlag||d.countryFlag||"")+" "+(owner.country||d.country||"")).trim()],["Country code",owner.countryCode||d.countryCode||""],["Country ISO",owner.countryISO||owner.countryIso||d.countryISO||d.countryIso||""],["User UID",uid],["Subscription status",plan.status||"NO PLAN"],["Plan",plan.plan],["Amount",plan.amount!=null?"₹"+plan.amount:""],["Start date",date(plan.startsAt)],["Expiry date",date(plan.expiresAt)],["Account status",blocked?"BLOCKED":"Active"],["Access mode",required?"Subscription required":"Free access"]];
 body.innerHTML='<div class="detail-page-banner">' + (avatar?'<img class="detail-avatar" src="'+esc(avatar)+'" alt="User profile picture" style="width:64px;height:64px;object-fit:cover;border-radius:50%">' : '<span class="detail-avatar">👤</span>') + '<div><strong style="font-size:18px">'+esc(shop.name||"User details")+'</strong><div class="muted">'+esc(owner.name||"Owner name not provided")+'</div><div class="muted">Complete account profile</div></div></div><div class="detail-section-title"><span class="detail-heading-icon">🪪</span><div>User Information</div></div><div class="detail-grid">'+fields.map(([k,v])=>'<div class="detail-item"><small>'+esc(k)+'</small><strong>'+esc(v||"Not provided")+'</strong></div>').join("")+'</div><div class="detail-section-title"><span class="detail-heading-icon" style="background:#e1f7eb;color:#07965b">🛠️</span><div>Admin Options</div></div><p class="muted">Manage this user&#39;s access and subscription.</p><div class="actions"><button type="button" data-modal-block class="'+(blocked?"success":"danger")+'">'+(blocked?"Unblock user":"Block user")+'</button><button type="button" data-modal-sub class="'+(required?"success":"secondary")+'">'+(required?"Turn OFF subscription requirement":"Turn ON subscription requirement")+'</button><button type="button" data-modal-plan>'+(plan.status||plan.startsAt||plan.expiresAt?"Renew ₹599/year":"Activate ₹499 first year")+'</button><button type="button" class="secondary" data-modal-refresh>Refresh details</button></div>';
 modal.classList.remove("hidden");
 body.querySelector("[data-modal-block]").addEventListener("click",async e=>{const b=e.currentTarget,next=!blocked;if(!confirm((next?"Block":"Unblock")+" this user?"))return;b.disabled=true;try{await update(ref(db,"accountControls/"+uid),{blocked:next,updatedAt:Date.now(),updatedBy:admin.uid});logActivity(next?"User blocked":"User unblocked",uid);await refreshAll();openUserDetails(uid);}catch(err){console.error(err);setNotice("Block status update failed. Check Firebase Rules.",true);}finally{b.disabled=false;}});
 body.querySelector("[data-modal-sub]").addEventListener("click",async e=>{const b=e.currentTarget,nextRequired=!required;if(!confirm(nextRequired?"Turn ON subscription requirement for this user?":"Turn OFF subscription requirement and allow free app access?"))return;b.disabled=true;try{await update(ref(db,"accountControls/"+uid),{subscriptionRequired:nextRequired,updatedAt:Date.now(),updatedBy:admin.uid});logActivity("Subscription requirement changed",uid+" · "+(nextRequired?"required":"not required"));await refreshAll();openUserDetails(uid);}catch(err){console.error(err);setNotice("Subscription access setting failed. Check Firebase Rules.",true);}finally{b.disabled=false;}});
 body.querySelector("[data-modal-plan]").addEventListener("click",async e=>{const b=e.currentTarget;await activatePlan(uid,(plan.status||plan.startsAt||plan.expiresAt)?"renew":"first",b);openUserDetails(uid);});
 body.querySelector("[data-modal-refresh]").addEventListener("click",async()=>{await refreshAll();openUserDetails(uid);});
}
let userDisplayLimit=25;
function getFilteredUsers(){
 const q=$("userSearch").value.trim().toLowerCase(),filter=$("userStatusFilter").value;
 return users.filter(({uid,data})=>{const shop=data.shopDetails||{},owner=data.userProfile||{},sub=subscriptions[uid]||{},blocked=accountControls[uid]?.blocked===true;const match=[uid,shop.name,owner.name,owner.email,owner.phone,owner.phoneNumber,owner.mobile,owner.mobileNumber,owner.country,owner.countryCode,owner.countryISO,owner.countryIso,data.email,data.phone,data.mobile,data.country,data.countryCode,data.countryISO,data.countryIso].join(" ").toLowerCase().includes(q);const ok=filter==="blocked"?blocked:filter==="active"?isPaidActive(sub):filter==="expired"?(sub.status==="EXPIRED"||(sub.status==="PAID"&&expiry(sub)<=Date.now())):filter==="no-plan"?!sub.status:true;return match&&ok;});
}
function exportUsersCSV(){
 const rows=getFilteredUsers();
 if(!rows.length){setNotice("No users match the current search and filters.",true);return;}
 const cell=csvCell;
 const csv=["User ID,Shop name,Owner name,Email,Phone,Country,Country code,Country ISO,Registration date,Subscription status,Subscription expiry,Account status,Subscription required",...rows.map(({uid,data})=>{const shop=data.shopDetails||{},owner=data.userProfile||{},sub=subscriptions[uid]||{},control=accountControls[uid]||{};return [uid,shop.name,owner.name,owner.email||data.email,owner.phone||owner.phoneNumber||owner.mobile||owner.mobileNumber||data.phone||data.mobile,owner.country||data.country,owner.countryCode||data.countryCode,owner.countryISO||owner.countryIso||data.countryISO||data.countryIso,date(owner.createdAt||owner.registeredAt||data.createdAt||data.registeredAt||data.registrationDate),sub.status||"No plan",sub.expiresAt?date(sub.expiresAt):"",control.blocked===true?"Blocked":"Active",control.subscriptionRequired===false?"No":"Yes"].map(cell).join(",");})].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="counterstock-users-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);setNotice("Exported "+rows.length+" filtered user record(s) as CSV.");
}

function renderUsers(){
 const list=getFilteredUsers(),shown=list.slice(0,userDisplayLimit);
 $("usersTable").innerHTML=list.length?'<p class="muted" aria-live="polite">Showing '+shown.length+' of '+list.length+' matching users</p>'+shown.map(({uid,data})=>{const shop=data.shopDetails||{},owner=data.userProfile||{};return '<article class="users-table-card"><div class="users-card-main"><span class="users-card-icon">🏪</span><div class="users-card-copy"><strong>'+esc(shop.name||"Shop name not set")+'</strong><div class="owner-line"><span>👤</span><span>Owner: '+esc(owner.name||"Not provided")+'</span></div></div></div><button type="button" data-open-user="'+esc(uid)+'">👁️ User Details</button></article>';}).join("")+(list.length>shown.length?'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="usersLoadMore" class="secondary">Load 25 more ('+(list.length-shown.length)+' remaining)</button></div>':''):'<p class="empty">No matching users.</p>';
 $("usersTable").querySelectorAll("[data-open-user]").forEach(b=>b.addEventListener("click",()=>openUserDetails(b.dataset.openUser)));
 const more=$("usersLoadMore");if(more)more.addEventListener("click",()=>{userDisplayLimit+=25;renderUsers();});
}
async function activatePlan(uid,kind,button){
 const amount=kind==="first"?(Number(appSettings.firstYearPrice)||499):(Number(appSettings.renewalPrice)||599), label=kind==="first"?"First annual subscription":"Annual renewal";
 if(!confirm("Confirm that ₹"+amount+" payment has been received from this customer, then activate "+label+"?"))return;
 button.disabled=true;
 try{
  const now=Date.now(),old=subscriptions[uid]||{},oldExpiry=expiry(old);
  const startsAt=kind==="renew"&&oldExpiry>now?oldExpiry:now;
  const nextExpiry=startsAt+365*86400000;
  const history=Array.isArray(old.history)?old.history.slice():[];
  if(old.status||old.startsAt||old.expiresAt)history.push({status:old.status||"UNKNOWN",startsAt:old.startsAt||null,expiresAt:old.expiresAt||null,amount:old.amount||null,archivedAt:now});
  const value={...old,status:"PAID",plan:"ANNUAL",amount,currency:"INR",durationDays:365,startsAt,expiresAt:nextExpiry,paymentStatus:"VERIFIED_BY_ADMIN",updatedAt:now,updatedBy:admin.uid,history:history.slice(-50)};
  await set(ref(db,"subscriptions/"+uid),value);logActivity("Subscription activated or renewed",uid+" · ₹"+amount);await refreshAll();
 }catch(err){console.error(err);setNotice("Subscription update failed. Verify admin database permissions.",true);}
 finally{button.disabled=false;}
}
function getFilteredSubscriptions(){
 const q=$("subscriptionSearch").value.trim().toLowerCase(),filter=$("subscriptionFilter").value,now=Date.now();
 return users.map(({uid,data})=>{const s=subscriptions[uid]||{},shop=data.shopDetails||{},owner=data.userProfile||{},control=accountControls[uid]||{},expires=expiry(s),active=isPaidActive(s);return {uid,data,shop:shop.name||"Shop name not set",owner:owner.name||"Not provided",status:s.status||"NO PLAN",expires,active,blocked:control.blocked===true,updatedAt:Number(s.updatedAt)||Number(s.startsAt)||0};})
 .filter(r=>[r.uid,r.shop,r.owner].join(" ").toLowerCase().includes(q))
 .filter(r=>filter==="active"?r.active:filter==="expired"?(r.status==="EXPIRED"||(r.status==="PAID"&&r.expires<=now)):filter==="pending"?!r.active:filter==="expiring-7"?r.active&&r.expires<=now+7*86400000:filter==="expiring-30"?r.active&&r.expires<=now+30*86400000:true)
 .sort((a,b)=>{const mode=$("subscriptionSortFilter")?.value||"expiry-soon";if(mode==="shop-az")return a.shop.localeCompare(b.shop)||a.owner.localeCompare(b.owner);if(mode==="owner-az")return a.owner.localeCompare(b.owner)||a.shop.localeCompare(b.shop);if(mode==="updated-newest")return b.updatedAt-a.updatedAt;const ae=a.expires>0?a.expires:Infinity,be=b.expires>0?b.expires:Infinity;return mode==="expiry-late"?be-ae:ae-be;});
}
function exportSubscriptionsCSV(){
 const rows=getFilteredSubscriptions();if(!rows.length){setNotice("No subscriptions match the current search and filters.",true);return;}
 const cell=csvCell;
 const csv=["User ID,Shop name,Owner name,Subscription status,Expiry date,Days remaining,Account status,Subscription required",...rows.map(r=>{const control=accountControls[r.uid]||{},remaining=r.expires?Math.ceil((r.expires-Date.now())/86400000):"";return [r.uid,r.shop,r.owner,r.status,r.expires?date(r.expires):"",remaining,r.blocked?"Blocked":"Active",control.subscriptionRequired===false?"No":"Yes"].map(cell).join(",");})].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="counterstock-subscriptions-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);setNotice("Exported "+rows.length+" filtered subscription record(s) as CSV.");
}
let subscriptionDisplayLimit=25;
function renderSubscriptions(){
 const rows=getFilteredSubscriptions(),shown=rows.slice(0,subscriptionDisplayLimit),now=Date.now();
 const counts={active:0,expired:0,expiring:0,noPlan:0};
 users.forEach(({uid})=>{const s=subscriptions[uid]||{},expires=expiry(s);if(isPaidActive(s)){counts.active++;if(expires<=now+30*86400000)counts.expiring++;}else if(!s.status)counts.noPlan++;else if(s.status==="EXPIRED"||(s.status==="PAID"&&expires<=now))counts.expired++;});
 const filteredCounts={active:rows.filter(r=>r.active).length,expired:rows.filter(r=>r.status==="EXPIRED"||(r.status==="PAID"&&r.expires<=now)).length,noPlan:rows.filter(r=>!r.status||r.status==="NO PLAN").length};
 $("subscriptionSummary").innerHTML=[["All active",counts.active],["Expiring in 30 days",counts.expiring],["All expired",counts.expired],["No plan",counts.noPlan],["Filtered matches",rows.length],["Filtered active",filteredCounts.active],["Filtered expired",filteredCounts.expired],["Filtered no plan",filteredCounts.noPlan]].map(([label,count])=>'<div class="stat"><small>'+label+'</small><strong>'+count+'</strong></div>').join("");
 $("subscriptionsList").innerHTML=rows.length?'<p class="muted" aria-live="polite">Showing '+shown.length+' of '+rows.length+' matching subscriptions</p><div class="tablewrap"><table><thead><tr><th>Shop / Owner</th><th>Status</th><th>Expiry</th><th>Action</th></tr></thead><tbody>'+shown.map(r=>'<tr><td><strong>'+esc(r.shop)+'</strong><br>'+esc(r.owner)+'</td><td>'+esc(r.status)+'</td><td>'+esc(r.expires?date(r.expires):"Not set")+'</td><td><button type="button" data-sub-user="'+esc(r.uid)+'">User Details</button></td></tr>').join("")+'</tbody></table></div>'+(rows.length>shown.length?'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="subscriptionsLoadMore" class="secondary">Load 25 more ('+(rows.length-shown.length)+' remaining)</button></div>':''):'<p class="empty">No subscriptions match the current search or filter.</p>';
 $("subscriptionsList").querySelectorAll("[data-sub-user]").forEach(b=>b.addEventListener("click",()=>openUserDetails(b.dataset.subUser)));const more=$("subscriptionsLoadMore");if(more)more.addEventListener("click",()=>{subscriptionDisplayLimit+=25;renderSubscriptions();});
}
function exportTicketsCSV(){
 const rows=getFilteredTickets();
 if(!rows.length){setNotice("No support tickets match the current search and filters.",true);return;}
 const cell=csvCell;
 const headers=["Ticket ID","User ID","Shop name","Owner name","Owner email","Subject","Category","Status","Description","Created","Last activity","Ticket age (hours)","Ticket age band","Message count","Conversation"];
 const csv=[headers.map(cell).join(","),...rows.map(t=>{
  const messages=Object.values(t.messages||{}).sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
  const createdAt=ticketTimestamp(t),now=Date.now(),status=String(t.status||"Pending").trim().toLowerCase();
  const lastMessageAt=messages.length?Number(messages[messages.length-1].createdAt)||0:0;
  const updatedAt=Number(t.updatedAt)||0;
  const lastActivityAt=Math.max(updatedAt,lastMessageAt,createdAt);
  const ageHours=createdAt>0?Math.max(0,(now-createdAt)/3600000):null;
  const ageBand=[ "resolved","closed" ].includes(status)?"Closed":ageHours===null?"Unknown":ageHours>=72?"72+ hours":ageHours>=24?"24–72 hours":"Under 24 hours";
  const conversation=messages.map(m=>(m.senderRole==="admin"?"Support Team":"User")+" ["+date(m.createdAt)+"]: "+String(m.text||"")).join("\n");
  return [t.ticketId,t.uid,t.shopName,t.ownerName,t.ownerEmail,t.subject,t.category,t.status||"Pending",t.description,date(createdAt),date(lastActivityAt),ageHours===null?"":ageHours.toFixed(1),ageBand,messages.length,conversation].map(cell).join(",");
 })].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="counterstock-support-tickets-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 setNotice("Exported "+rows.length+" filtered support ticket(s), including ticket age and conversation history, as CSV.");
}

function ticketTimestamp(t){let n=Number(t?.createdAt)||Date.parse(t?.createdAt)||0;if(n>0&&n<1e12)n*=1000;return n;}
function ticketDateCutoff(range){if(range==="today"){const d=new Date();d.setHours(0,0,0,0);return d.getTime();}return range==="7"?Date.now()-7*86400000:range==="30"?Date.now()-30*86400000:0;}
function ticketCategory(t){return String(t.category||"Other").trim()||"Other";}
function renderTicketCategoryOptions(){
 const select=$("ticketsCategoryFilter"),selected=select.value;
 const categories=[...new Set(tickets.map(ticketCategory))].sort((a,b)=>a.localeCompare(b));
 select.innerHTML='<option value="all">All categories</option>'+categories.map(category=>'<option value="'+esc(category)+'">'+esc(category)+'</option>').join("");
 select.value=categories.includes(selected)?selected:"all";
}
function getFilteredTickets(){
 const q=($("ticketsSearch")?.value||"").trim().toLowerCase(),filter=$("ticketsStatusFilter")?.value||"all",range=$("ticketsDateFilter")?.value||"all",category=$("ticketsCategoryFilter")?.value||"all",ageFilter=$("ticketsAgeFilter")?.value||"all",cutoff=ticketDateCutoff(range),now=Date.now();
 return tickets.filter(t=>{
  const status=String(t.status||"Pending").trim().toLowerCase();
  const searchable=[t.ticketId,t.subject,t.shopName,t.ownerName,t.ownerEmail,t.category,t.description,...Object.values(t.messages||{}).map(m=>m?.text)].join(" ").toLowerCase();
  const matchesText=!q||searchable.includes(q);
  const matchesStatus=filter==="all"||(filter==="open"&&!["resolved","closed"].includes(status))||(filter==="pending"&&status==="pending")||(filter==="in-progress"&&status==="in progress")||(filter==="resolved"&&["resolved","closed"].includes(status));
  const created=ticketTimestamp(t),isOpen=!["resolved","closed"].includes(status),ageHours=created>0?Math.max(0,(now-created)/3600000):0;
  const matchesAge=ageFilter==="all"||(isOpen&&ageHours>=(ageFilter==="72"?72:24));
  return matchesText&&matchesStatus&&(category==="all"||ticketCategory(t)===category)&&(!cutoff||(created>=cutoff&&created<=now))&&matchesAge;
 }).sort((a,b)=>{const mode=$("ticketsSortFilter")?.value||"recent";const createdA=ticketTimestamp(a),createdB=ticketTimestamp(b),messagesA=Object.values(a.messages||{}),messagesB=Object.values(b.messages||{}),lastMessageA=messagesA.reduce((latest,m)=>Math.max(latest,Number(m?.createdAt)||0),0),lastMessageB=messagesB.reduce((latest,m)=>Math.max(latest,Number(m?.createdAt)||0),0),activityA=Math.max(Number(a.updatedAt)||0,createdA,lastMessageA),activityB=Math.max(Number(b.updatedAt)||0,createdB,lastMessageB);return mode==="oldest"?createdA-createdB:mode==="newest"?createdB-createdA:activityB-activityA;});
}
const TICKET_DRAFT_PREFIX="counterstock_admin_ticket_reply_draft_v1:";
function ticketDraftKey(uid,id){return TICKET_DRAFT_PREFIX+encodeURIComponent(String(uid||""))+":"+encodeURIComponent(String(id||""));}
function readTicketDraft(uid,id){try{return sessionStorage.getItem(ticketDraftKey(uid,id))||"";}catch(e){console.warn("Ticket reply draft storage unavailable.",e);return "";}}
function saveTicketDraft(uid,id,value){try{if(value)sessionStorage.setItem(ticketDraftKey(uid,id),value);else sessionStorage.removeItem(ticketDraftKey(uid,id));}catch(e){console.warn("Could not save ticket reply draft for this session.",e);}}
let ticketDisplayLimit=25;
function renderTickets(){
 const summary=$("ticketStatusSummary");
 if(summary){const now=Date.now(),counts={all:tickets.length,open:0,pending:0,inProgress:0,resolved:0,over24:0,over72:0};tickets.forEach(t=>{const status=String(t.status||"Pending").trim().toLowerCase(),created=ticketTimestamp(t),ageHours=created>0?Math.max(0,(now-created)/3600000):0;if(["resolved","closed"].includes(status))counts.resolved++;else{counts.open++;if(ageHours>=24)counts.over24++;if(ageHours>=72)counts.over72++;}if(status==="pending")counts.pending++;if(status==="in progress")counts.inProgress++;});summary.innerHTML=[["All tickets",counts.all],["Open",counts.open],["Pending",counts.pending],["In progress",counts.inProgress],["Open >24h",counts.over24],["Open >72h",counts.over72],["Resolved / Closed",counts.resolved]].map(([label,count])=>`<div class="stat"><small>${label}</small><strong>${count}</strong></div>`).join("");}
 renderTicketCategoryOptions();
 const filtered=getFilteredTickets();
 const visible=filtered.slice(0,ticketDisplayLimit);
 $("ticketsList").innerHTML=visible.length?visible.map(t=>{
  const messages=Object.values(t.messages||{}).sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
  const attachments=Array.isArray(t.attachments)?t.attachments:[];
  const lastMessageAt=messages.length?Number(messages[messages.length-1].createdAt)||0:0;
  const lastActivityAt=Math.max(Number(t.updatedAt)||0,lastMessageAt,Number(t.createdAt)||0);
  return '<article class="ticket"><strong>'+esc(t.subject||"Support request")+'</strong><p class="muted">'+esc(t.shopName||"Shop")+' · '+esc(t.ownerName||"Owner")+' · '+esc(t.ownerEmail||"")+' · Created: '+esc(date(t.createdAt))+' · Last activity: '+esc(date(lastActivityAt))+'</p><p><strong>Category:</strong> '+esc(t.category||"Other")+'</p><p style="white-space:pre-wrap">'+esc(t.description||"")+'</p>'+
   (attachments.length?'<div><strong>Attached Screenshots</strong><div class="actions" style="display:flex;flex-wrap:wrap;gap:12px;margin-top:10px">'+attachments.map((f,i)=>{const data=typeof f.data==="string"&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f.data)&&f.data.length<=280000?f.data:"";return data?'<a href="'+esc(data)+'" target="_blank" rel="noopener" style="display:inline-flex;flex-direction:column;gap:5px;max-width:180px"><img src="'+esc(data)+'" alt="Support screenshot '+(i+1)+'" loading="lazy" style="width:160px;max-width:100%;height:auto;object-fit:contain;border:1px solid #cbd5e1;border-radius:8px"><span>Screenshot '+(i+1)+' — '+esc(f.name||"View image")+'</span></a>':'<span class="muted">Screenshot '+(i+1)+' unavailable or invalid.</span>';}).join("")+'</div></div>':'')+
   '<p>Status: <strong>'+esc(t.status||"Pending")+'</strong> · Ticket: <strong>'+esc(t.ticketId||"")+'</strong> · Conversation messages: '+messages.length+'</p>'+
   '<div class="actions" style="margin:8px 0"><button type="button" class="secondary" data-copy-ticket="'+esc(t.ticketId||"")+'" aria-label="Copy ticket ID '+esc(t.ticketId||"")+'">Copy Ticket ID</button><button type="button" class="secondary" data-copy-ticket-details="'+esc(t.ticketId||"")+'" data-copy-ticket-uid="'+esc(t.uid||"")+'">Copy Ticket Details</button></div>'+
   '<div class="ticket"><strong>Conversation</strong>'+(messages.length?messages.map(msg=>'<p style="white-space:pre-wrap"><strong>'+esc(msg.senderRole==="admin"?"Support Team":"User")+'</strong> · '+esc(date(msg.createdAt))+'<br>'+esc(msg.text||"")+'</p>').join(""):'<p class="muted">No replies yet.</p>')+'</div>'+
   ([ "resolved", "closed" ].includes(String(t.status||"Pending").trim().toLowerCase()) ? '<p class="muted">This ticket is closed. Reopen it before sending another reply.</p>' : '<textarea data-reply-text="'+esc(t.ticketId)+'" data-uid="'+esc(t.uid)+'" rows="3" maxlength="2000" placeholder="Write a reply to the user…" aria-label="Reply to '+esc(t.subject||"support ticket")+'"></textarea><small class="muted" data-reply-count="'+esc(t.ticketId)+'" data-uid="'+esc(t.uid)+'" aria-live="polite">0/2000 characters</small><small class="muted">Draft is kept in this browser tab until sent or the tab is closed.</small><p class="muted" data-reply-feedback="'+esc(t.ticketId)+'" data-uid="'+esc(t.uid)+'" role="status" aria-live="polite"></p>')+
   '<div class="actions">'+([ "resolved", "closed" ].includes(String(t.status||"Pending").trim().toLowerCase()) ? '' : '<button data-send-reply="'+esc(t.ticketId)+'" data-uid="'+esc(t.uid)+'">Send Reply</button>')+'<button data-ticket-status="In Progress" data-uid="'+esc(t.uid)+'" data-id="'+esc(t.ticketId)+'">In Progress</button><button class="success" data-ticket-status="Resolved" data-uid="'+esc(t.uid)+'" data-id="'+esc(t.ticketId)+'">Resolve</button><button class="secondary" data-ticket-status="Pending" data-uid="'+esc(t.uid)+'" data-id="'+esc(t.ticketId)+'">Reopen</button></div></article>';
 }).join(""):'<p class="empty">No support tickets match the current search and filters.</p>';
 $("ticketsList").querySelectorAll("[data-reply-text]").forEach(field=>{const uid=field.dataset.uid||"",id=field.dataset.replyText||"",counter=$("ticketsList").querySelector('[data-reply-count="'+CSS.escape(id)+'"][data-uid="'+CSS.escape(uid)+'"]');field.value=readTicketDraft(uid,id);const updateCount=()=>{if(counter)counter.textContent=field.value.length+"/2000 characters";saveTicketDraft(uid,id,field.value);};field.addEventListener("input",updateCount);updateCount();});
 if(filtered.length>visible.length)$("ticketsList").insertAdjacentHTML("beforeend",'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="ticketsLoadMore" class="secondary">Load 25 more ('+(filtered.length-visible.length)+' remaining)</button></div>');
 const more=$("ticketsLoadMore");if(more)more.addEventListener("click",()=>{ticketDisplayLimit+=25;renderTickets();});
 $("ticketsList").querySelectorAll("[data-copy-ticket]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.copyTicket||"";if(!id)return;try{if(!navigator.clipboard?.writeText)throw new Error("Clipboard access is unavailable in this browser.");await navigator.clipboard.writeText(id);setNotice("Ticket ID copied: "+id);}catch(e){console.warn("Could not copy support ticket ID.",e);setNotice("Could not copy the ticket ID automatically. Select and copy it from the ticket details.",true);}}));
 $("ticketsList").querySelectorAll("[data-copy-ticket-details]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.copyTicketDetails||"",uid=b.dataset.copyTicketUid||"",ticket=tickets.find(t=>String(t.ticketId||"")===id&&String(t.uid||"")===uid);if(!ticket){setNotice("Ticket details are no longer available. Refresh the ticket list.",true);return;}const messages=Object.values(ticket.messages||{}).sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));const details=["Ticket ID: "+(ticket.ticketId||""),"Subject: "+(ticket.subject||"Support request"),"Status: "+(ticket.status||"Pending"),"Category: "+(ticket.category||"Other"),"Shop: "+(ticket.shopName||"Shop"),"Owner: "+(ticket.ownerName||"Owner"),"Email: "+(ticket.ownerEmail||""),"Created: "+date(ticket.createdAt),"Description:",ticket.description||"", "Conversation:",...(messages.length?messages.map(m=>"["+date(m.createdAt)+"] "+(m.senderRole||"user")+": "+(m.text||"")):["No replies yet."])].join("\n");try{if(!navigator.clipboard?.writeText)throw new Error("Clipboard access is unavailable in this browser.");await navigator.clipboard.writeText(details);setNotice("Support ticket details copied.");}catch(e){console.warn("Could not copy support ticket details.",e);setNotice("Could not copy ticket details automatically. Please use Copy Ticket ID or select the details manually.",true);}}));
 $("ticketsList").querySelectorAll("[data-ticket-status]").forEach(b=>b.addEventListener("click",async()=>{const nextStatus=b.dataset.ticketStatus,uid=b.dataset.uid,id=b.dataset.id,current=tickets.find(t=>t.uid===uid&&t.ticketId===id);if(!current){setNotice("Ticket data is no longer available. Refresh the list and try again.",true);return;}const currentStatus=String(current.status||"Pending");if(currentStatus===nextStatus){setNotice("This ticket is already "+nextStatus+".");return;}const prompts={"Resolved":"Resolve this support ticket? You can reopen it later if needed.","In Progress":"Move this support ticket to In Progress?","Pending":"Reopen this support ticket and return it to Pending?"};if(!confirm(prompts[nextStatus]||("Change ticket status to "+nextStatus+"?")))return;const card=b.closest(".ticket"),controls=card?.querySelectorAll("button")||[b];controls.forEach(control=>control.disabled=true);const originalText=b.textContent;b.textContent="Updating…";try{await update(ref(db,"supportTickets/"+uid+"/"+id),{status:nextStatus,updatedAt:Date.now(),updatedBy:admin.uid});logActivity("Support ticket status changed",id+" · "+currentStatus+" → "+nextStatus);await refreshAll();}catch(e){console.error(e);setNotice("Ticket update failed. Check database permissions.",true);}finally{controls.forEach(control=>control.disabled=false);b.textContent=originalText;}}));
 $("ticketsList").querySelectorAll("[data-send-reply]").forEach(b=>b.addEventListener("click",async()=>{
  const uid=b.dataset.uid,id=b.dataset.sendReply,current=tickets.find(t=>t.uid===uid&&t.ticketId===id),field=$("ticketsList").querySelector('[data-reply-text="'+CSS.escape(id)+'"][data-uid="'+CSS.escape(uid)+'"]'),feedback=$("ticketsList").querySelector('[data-reply-feedback="'+CSS.escape(id)+'"][data-uid="'+CSS.escape(uid)+'"]'),message=field?.value.trim();
  if(!current||["resolved","closed"].includes(String(current.status||"Pending").trim().toLowerCase())){if(feedback)feedback.textContent="Reopen this ticket before sending a reply.";setNotice("This ticket is closed. Reopen it before sending a reply.",true);return;}
  if(!message){if(feedback)feedback.textContent="Please write a reply before sending.";field?.focus();return;}
  b.disabled=true;if(field)field.disabled=true;if(feedback)feedback.textContent="Sending reply…";
  try{const msgRef=push(ref(db,"supportTickets/"+uid+"/"+id+"/messages"));if(!msgRef.key)throw new Error("Could not allocate a support message key.");const sentAt=Date.now();await update(ref(db),{["supportTickets/"+uid+"/"+id+"/messages/"+msgRef.key]:{text:message.slice(0,2000),senderUid:admin.uid,senderRole:"admin",createdAt:sentAt},["supportTickets/"+uid+"/"+id+"/updatedAt"]:sentAt,["supportTickets/"+uid+"/"+id+"/updatedBy"]:admin.uid});saveTicketDraft(uid,id,"");logActivity("Support reply sent",id);await refreshAll();}
  catch(e){console.error(e);if(feedback)feedback.textContent="Reply could not be sent. Your text is still available; please try again.";setNotice("Reply could not be sent. Check database permissions.",true);}
  finally{b.disabled=false;if(field)field.disabled=false;}
 }));
}

function renderAdvancedAnalytics(){
 const noPlan=users.filter(u=>!subscriptions[u.uid]?.status).length;
 const blocked=users.filter(u=>accountControls[u.uid]?.blocked===true).length;
 const pending=Object.values(paymentRequests).reduce((n,byUid)=>n+Object.values(byUid||{}).filter(p=>(p.status||"PENDING")==="PENDING").length,0);
 $("dashNoPlan").textContent=noPlan;$("dashBlocked").textContent=blocked;$("dashPendingPayments").textContent=pending;
 $("dashResolvedTickets").textContent=tickets.filter(t=>["Resolved","Closed"].includes(t.status)).length;
}
function renderDatabaseHealth(ok){
 const el=$("dbHealthStatus");if(!el)return;
 el.textContent=ok?"🟢 Firebase Realtime Database: Connected · Admin data read successful":"🔴 Firebase connection/read check failed";
 el.className=ok?"muted":"error";$("dbHealthTime").textContent="Last successful check: "+new Date().toLocaleString();
}
let paymentRequestDisplayLimit=25;
function paymentRequestTimestamp(p){let n=Number(p?.createdAt)||Date.parse(p?.createdAt)||0;if(n>0&&n<1e12)n*=1000;return n;}
function getFilteredPaymentRequests(){
 const q=($("paymentRequestSearch")?.value||"").trim().toLowerCase(),filter=$("paymentRequestFilter")?.value||"PENDING",range=$("paymentRequestDateFilter")?.value||"all",now=Date.now();
 const cutoff=range==="today"?(()=>{const d=new Date();d.setHours(0,0,0,0);return d.getTime();})():range==="7"?now-7*86400000:range==="30"?now-30*86400000:0;
 const rows=[];
 for(const [uid,items] of Object.entries(paymentRequests))for(const [id,p] of Object.entries(items||{})){
  const shop=users.find(u=>u.uid===uid)?.data?.shopDetails?.name||p.shopName||"Shop";
  rows.push({uid,id,...p,shopName:shop});
 }
 return rows.filter(p=>{
  const status=String(p.status||"PENDING").toUpperCase(),created=paymentRequestTimestamp(p);
  const searchable=[p.uid,p.id,p.shopName,p.ownerName,p.email,p.amount,p.transactionId,p.reference,p.note,p.message,status].join(" ").toLowerCase();
  return (filter==="ALL"||status===filter)&&(!q||searchable.includes(q))&&(!cutoff||(created>=cutoff&&created<=now));
 }).sort((a,b)=>{const mode=$("paymentRequestSortFilter")?.value||"recent";if(mode==="oldest")return paymentRequestTimestamp(a)-paymentRequestTimestamp(b);if(mode==="amount-high"||mode==="amount-low"){const av=Number(String(a.amount||"").replace(/[^\d.-]/g,""))||0,bv=Number(String(b.amount||"").replace(/[^\d.-]/g,""))||0;return mode==="amount-high"?bv-av:av-bv;}return paymentRequestTimestamp(b)-paymentRequestTimestamp(a);});
}
function renderPaymentRequestSummary(){
 const rows=getFilteredPaymentRequests(),all=[];for(const items of Object.values(paymentRequests))for(const p of Object.values(items||{}))all.push(p);
 const now=Date.now(),today=new Date();today.setHours(0,0,0,0);
 const filteredAmount=rows.reduce((sum,p)=>sum+(Number(String(p.amount||"").replace(/[^\d.-]/g,""))||0),0);
 const metrics=[["Total requests",all.length],["Pending",all.filter(p=>String(p.status||"PENDING").toUpperCase()==="PENDING").length],["Approved",all.filter(p=>String(p.status||"").toUpperCase()==="APPROVED").length],["Rejected",all.filter(p=>String(p.status||"").toUpperCase()==="REJECTED").length],["Received today",all.filter(p=>{const at=paymentRequestTimestamp(p);return at>=today.getTime()&&at<=now;}).length],["Filtered requests",rows.length],["Filtered amount","₹"+filteredAmount.toLocaleString("en-IN",{maximumFractionDigits:2})]];
 $("paymentRequestSummary").innerHTML=metrics.map(([label,value])=>'<div class="stat"><small>'+label+'</small><strong>'+value+'</strong></div>').join("");
 return rows;
}
function exportPaymentRequestsCSV(){
 const rows=getFilteredPaymentRequests();if(!rows.length){setNotice("No payment requests match the current search and filters.",true);return;}
 const cell=csvCell;
 const headers=["Request ID","User ID","Shop name","Owner name","Email","Amount","Status","Transaction reference","Note","Submitted","Reviewed at","Reviewed by"];
 const csv=[headers.map(cell).join(","),...rows.map(p=>[p.id,p.uid,p.shopName,p.ownerName,p.email,p.amount,p.status||"PENDING",p.transactionId||p.reference,p.note||p.message,date(paymentRequestTimestamp(p)),date(p.reviewedAt),p.reviewedBy].map(cell).join(","))].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="counterstock-payment-requests-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 setNotice("Exported "+rows.length+" filtered payment request(s) as CSV.");
}
function renderPaymentRequests(){
 const shown=getFilteredPaymentRequests(),visible=shown.slice(0,paymentRequestDisplayLimit);
 renderPaymentRequestSummary();
 $("paymentRequestsList").innerHTML=visible.length?visible.map(p=>{
  const status=String(p.status||"PENDING").toUpperCase(),owner=users.find(u=>u.uid===p.uid)?.data?.userProfile||{};
  const reviewMeta=status!=="PENDING"?'<p class="muted">Reviewed: '+esc(p.reviewedAt?date(p.reviewedAt):"Date not recorded")+' · By: '+esc(p.reviewedBy||"Not recorded")+'</p>':"";
  return '<article class="ticket"><strong>'+esc(p.shopName||"Shop")+'</strong><p class="muted">Request ID: '+esc(p.id)+' · UID: '+esc(p.uid)+' · '+esc(date(paymentRequestTimestamp(p)))+'</p><p>Owner: '+esc(p.ownerName||owner.name||"Not provided")+' · Email: '+esc(p.email||owner.email||"Not provided")+'</p><p>Amount: ₹'+esc(p.amount||"—")+' · Status: <strong>'+esc(status)+'</strong></p><p>Transaction reference: '+esc(p.transactionId||p.reference||"Not provided")+'</p>'+reviewMeta+'<p style="white-space:pre-wrap">'+esc(p.note||p.message||"")+'</p><div class="actions"><button type="button" class="secondary" data-copy-payment-details="'+esc(p.id)+'" data-payment-uid="'+esc(p.uid)+'">Copy details</button>'+(status==="PENDING"?'<button class="success" data-payment-action="APPROVED" data-payment-uid="'+esc(p.uid)+'" data-payment-id="'+esc(p.id)+'">Approve</button><button class="danger" data-payment-action="REJECTED" data-payment-uid="'+esc(p.uid)+'" data-payment-id="'+esc(p.id)+'">Reject</button>':"")+'</div></article>';
 }).join(""):'<p class="empty">No matching payment requests. Requests will appear here after a user submits one.</p>';
 if(shown.length>visible.length)$("paymentRequestsList").insertAdjacentHTML("beforeend",'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="paymentRequestsLoadMore" class="secondary">Load 25 more ('+(shown.length-visible.length)+' remaining)</button></div>');
 const more=$("paymentRequestsLoadMore");if(more)more.addEventListener("click",()=>{paymentRequestDisplayLimit+=25;renderPaymentRequests();});
 $("paymentRequestsList").querySelectorAll("[data-copy-payment-details]").forEach(b=>b.addEventListener("click",async()=>{const uid=b.dataset.paymentUid,id=b.dataset.copyPaymentDetails,request=paymentRequests[uid]?.[id];if(!request){setNotice("Payment request details are no longer available. Refresh the list.",true);return;}const shop=users.find(u=>u.uid===uid)?.data?.shopDetails?.name||request.shopName||"Shop";const owner=users.find(u=>u.uid===uid)?.data?.userProfile||{};const details=["Payment request ID: "+id,"Shop: "+shop,"Owner: "+(request.ownerName||owner.name||"Not provided"),"Email: "+(request.email||owner.email||"Not provided"),"User UID: "+uid,"Amount: ₹"+(request.amount??"Not provided"),"Status: "+(request.status||"PENDING"),"Transaction reference: "+(request.transactionId||request.reference||"Not provided"),"Submitted: "+date(paymentRequestTimestamp(request)),"Note: "+(request.note||request.message||"Not provided"),"Reviewed at: "+(request.reviewedAt?date(request.reviewedAt):"Not reviewed"),"Reviewed by: "+(request.reviewedBy||"Not provided")].join("\n");try{if(!navigator.clipboard?.writeText)throw new Error("Clipboard access is unavailable.");await navigator.clipboard.writeText(details);setNotice("Payment request details copied.");}catch(e){console.warn("Could not copy payment request details.",e);setNotice("Could not copy details automatically. Select the payment request details manually.",true);}}));
 $("paymentRequestsList").querySelectorAll("[data-payment-action]").forEach(b=>b.addEventListener("click",async()=>{const status=b.dataset.paymentAction,uid=b.dataset.paymentUid,id=b.dataset.paymentId,request=paymentRequests[uid]?.[id];if(!request){setNotice("Payment request is no longer available. Refresh the list before reviewing it.",true);return;}if(String(request.status||"PENDING").toUpperCase()!=="PENDING"){setNotice("This payment request has already been reviewed. Refresh the list to see its latest status.",true);return;}if(!confirm("Mark this payment request as "+status+"? Verify the payment outside the app first."))return;const card=b.closest(".ticket"),controls=card?.querySelectorAll("button")||[b];controls.forEach(control=>control.disabled=true);const originalText=b.textContent;b.textContent=status==="APPROVED"?"Approving…":"Rejecting…";try{await update(ref(db,"paymentRequests/"+uid+"/"+id),{status,reviewedAt:Date.now(),reviewedBy:admin.uid});logActivity("Payment request "+status,uid+" · "+id);await refreshAll();}catch(e){console.error(e);setNotice("Payment verification update failed. Check Firebase Rules.",true);}finally{controls.forEach(control=>control.disabled=false);b.textContent=originalText;}}));
}

function getPaymentHistoryRows(){
 const rows=[];
 for(const [uid,s] of Object.entries(subscriptions)){
  const u=users.find(x=>x.uid===uid),shop=u?.data?.shopDetails?.name||uid,history=Array.isArray(s.history)?s.history:[];
  if(s.paymentStatus==="VERIFIED_BY_ADMIN"||history.length)rows.push({uid,shop,recordType:"Current",status:s.paymentStatus||s.status||"—",amount:s.amount||"",recordedAt:s.updatedAt||s.startsAt||0,expiresAt:s.expiresAt||"",reference:s.transactionId||s.reference||""});
  history.forEach(item=>rows.push({uid,shop,recordType:"Previous",status:item.status||"—",amount:item.amount||"",recordedAt:item.updatedAt||item.createdAt||item.startsAt||item.expiresAt||0,expiresAt:item.expiresAt||"",reference:item.transactionId||item.reference||""}));
 }
 return rows;
}
function paymentHistoryTimestamp(row){let at=Number(row.recordedAt)||Date.parse(row.recordedAt)||0;if(at>0&&at<1e12)at*=1000;return at;}
function getFilteredPaymentHistory(){
 const q=($("paymentHistorySearch")?.value||"").trim().toLowerCase(),range=$("paymentHistoryDateFilter")?.value||"all",type=$("paymentHistoryTypeFilter")?.value||"all",status=$("paymentHistoryStatusFilter")?.value||"all",now=Date.now();
 const cutoff=range==="today"?new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()).getTime():range==="7"?now-7*86400000:range==="30"?now-30*86400000:0;
 return getPaymentHistoryRows().filter(row=>{
  const searchable=[row.uid,row.shop,row.recordType,row.status,row.amount,row.reference].join(" ").toLowerCase(),at=paymentHistoryTimestamp(row),normalized=String(row.status||"").toLowerCase().replace(/[ _-]+/g,"");
  const statusMatch=status==="all"||(status==="verified"&&normalized==="verifiedbyadmin")||(status==="paid"&&normalized==="paid")||(status==="expired"&&normalized==="expired")||(status==="pending"&&normalized.includes("pending"))||(status==="rejected"&&normalized==="rejected");
  return (!q||searchable.includes(q))&&(type==="all"||row.recordType.toLowerCase()===type)&&statusMatch&&(!cutoff||(at>=cutoff&&at<=now));
 }).sort((a,b)=>paymentHistoryTimestamp(b)-paymentHistoryTimestamp(a));
}
let paymentHistoryDisplayLimit=25;
function renderPaymentHistory(){
 const rows=getFilteredPaymentHistory(),visible=rows.slice(0,paymentHistoryDisplayLimit);
 const totalAmount=rows.reduce((sum,row)=>sum+(Number(row.amount)||0),0);$("paymentHistorySummary").innerHTML=[["Matching records",rows.length],["Current records",rows.filter(x=>x.recordType==="Current").length],["Previous records",rows.filter(x=>x.recordType==="Previous").length],["Filtered amount","₹"+totalAmount.toLocaleString("en-IN")]].map(([label,value])=>'<div class="stat"><small>'+label+'</small><strong>'+value+'</strong></div>').join("");
 $("paymentHistoryList").innerHTML=visible.length?visible.map(row=>'<article class="ticket"><strong>'+esc(row.shop)+'</strong><p class="muted">'+esc(row.recordType)+' · UID: '+esc(row.uid)+' · '+esc(date(row.recordedAt))+'</p><p>₹'+esc(row.amount||"—")+' · '+esc(row.status)+'</p><p class="muted">Expiry: '+esc(date(row.expiresAt)||"—")+(row.reference?' · Reference: '+esc(row.reference):"")+'</p></article>').join(""):'<p class="empty">No payment history matches the current search or date filter.</p>';
 if(rows.length>visible.length)$("paymentHistoryList").insertAdjacentHTML("beforeend",'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="paymentHistoryLoadMore" class="secondary">Load 25 more ('+(rows.length-visible.length)+' remaining)</button></div>');
 const more=$("paymentHistoryLoadMore");if(more)more.addEventListener("click",()=>{paymentHistoryDisplayLimit+=25;renderPaymentHistory();});
}
function exportPaymentHistoryCSV(){
 const rows=getFilteredPaymentHistory();if(!rows.length){setNotice("No payment history matches the current filters.",true);return;}
 const cell=csvCell;
 const csv=["Record type,Shop name,User ID,Status,Amount,Recorded,Expiry,Transaction reference",...rows.map(row=>[row.recordType,row.shop,row.uid,row.status,row.amount,date(row.recordedAt),date(row.expiresAt),row.reference].map(cell).join(","))].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="counterstock-payment-history-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);setNotice("Exported "+rows.length+" payment history record(s) as CSV.");
}
function announcementTimestamp(a){let at=Number(a.createdAt)||Date.parse(a.createdAt)||0;if(at>0&&at<1e12)at*=1000;return at;}
let announcementDisplayLimit=25;
function getFilteredAnnouncements(){
 const q=($("announcementSearch")?.value||"").trim().toLowerCase(),status=$("announcementStatusFilter")?.value||"all",range=$("announcementDateFilter")?.value||"all",sort=$("announcementSortFilter")?.value||"newest",now=Date.now();
 const cutoff=range==="today"?new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()).getTime():range==="7"?now-7*86400000:range==="30"?now-30*86400000:0;
 const rows=Object.entries(announcements).map(([id,a])=>({id,...a})).filter(a=>{
  const searchable=[a.title,a.message].join(" ").toLowerCase(),at=announcementTimestamp(a);
  return (!q||searchable.includes(q))&&(status==="all"||(status==="active"&&a.active)||(status==="inactive"&&!a.active))&&(!cutoff||(at>=cutoff&&at<=now));
 });
 return rows.sort((a,b)=>sort==="oldest"?announcementTimestamp(a)-announcementTimestamp(b):sort==="title"?String(a.title||"").localeCompare(String(b.title||""),undefined,{sensitivity:"base"}):announcementTimestamp(b)-announcementTimestamp(a));
}
function renderAnnouncements(){
 const all=Object.values(announcements),rows=getFilteredAnnouncements(),visible=rows.slice(0,announcementDisplayLimit);
 $("announcementSummary").innerHTML=[["Total announcements",all.length],["Active",all.filter(a=>a.active).length],["Inactive",all.filter(a=>!a.active).length],["Matching filters",rows.length]].map(([label,value])=>'<div class="stat"><small>'+label+'</small><strong>'+value+'</strong></div>').join("");
 $("announcementList").innerHTML=visible.length?visible.map(a=>'<article class="ticket"><strong>'+esc(a.title)+'</strong><p>'+esc(a.message)+'</p><p class="muted">'+esc(date(a.createdAt))+' · '+(a.active?"Active":"Inactive")+'</p><button data-ann-id="'+esc(a.id)+'" class="secondary">'+(a.active?"Deactivate":"Activate")+'</button></article>').join(""):'<p class="empty">No announcements match the current filters.</p>';
 if(rows.length>visible.length)$("announcementList").insertAdjacentHTML("beforeend",'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="announcementLoadMore" class="secondary">Load 25 more ('+(rows.length-visible.length)+' remaining)</button></div>');
 $("announcementList").querySelectorAll("[data-ann-id]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.annId,a=announcements[id];if(!a||b.disabled)return;const next=!a.active;if(!next&&!confirm("Deactivate this announcement? It will remain saved and can be activated again."))return;b.disabled=true;const original=b.textContent;b.textContent=next?"Activating…":"Deactivating…";try{await update(ref(db,"announcements/"+id),{active:next,updatedAt:Date.now()});logActivity(next?"Announcement activated":"Announcement deactivated",String(a.title||id).slice(0,100));await refreshAll();setNotice(next?"Announcement activated successfully.":"Announcement deactivated successfully.");}catch(e){console.error(e);setNotice("Could not update announcement status. Check the connection and Firebase permissions.",true);}finally{b.disabled=false;b.textContent=original;}}));
 const more=$("announcementLoadMore");if(more)more.addEventListener("click",()=>{announcementDisplayLimit+=25;renderAnnouncements();});
}
function exportAnnouncementsCSV(){
 const rows=getFilteredAnnouncements();if(!rows.length){setNotice("No announcements match the current filters.",true);return;}
 const cell=csvCell;
 const csv=["Title,Message,Status,Created,Last updated",...rows.map(a=>[a.title,a.message,a.active?"Active":"Inactive",date(a.createdAt),date(a.updatedAt)].map(cell).join(","))].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download="counterstock-announcements-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
 setNotice("Exported "+rows.length+" matching announcement(s) as CSV.");
}
function getFilteredFeedback(){
 const q=($("feedbackSearch")?.value||"").trim().toLowerCase(),range=$("feedbackDateFilter")?.value||"all",category=$("feedbackCategoryFilter")?.value||"all",now=Date.now();
 const cutoff=range==="today"?new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()).getTime():range==="7"?now-7*86400000:range==="30"?now-30*86400000:0;
 return feedback.filter(f=>{
  const searchable=[f.category,f.shopName,f.ownerName,f.email,f.message,f.uid].join(" ").toLowerCase();
  let at=Number(f.createdAt)||Date.parse(f.createdAt)||0;if(at>0&&at<1e12)at*=1000;
  const itemCategory=String(f.category||"Other").trim()||"Other";
  return (!q||searchable.includes(q))&&(category==="all"||itemCategory===category)&&(!cutoff||(at>=cutoff&&at<=now));
 }).sort((a,b)=>(Number(b.createdAt)||Date.parse(b.createdAt)||0)-(Number(a.createdAt)||Date.parse(a.createdAt)||0));
}
function exportFeedbackCSV(){
 const rows=getFilteredFeedback();
 if(!rows.length){setNotice("No feedback matches the current search and date filter.",true);return;}
 const cell=csvCell;
 const csv=["Category,Shop name,Owner name,Email,User ID,Created,Message",...rows.map(f=>[f.category||"Feedback",f.shopName,f.ownerName,f.email,f.uid,date(f.createdAt),f.message].map(cell).join(","))].join("\r\n");
 const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="counterstock-user-feedback-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
 setNotice("Exported "+rows.length+" matching feedback record(s) as CSV.");
}
function feedbackTimestamp(f){let at=Number(f.createdAt)||Date.parse(f.createdAt)||0;if(at>0&&at<1e12)at*=1000;return at;}
function renderFeedbackSummary(){
 const now=Date.now(),today=new Date();today.setHours(0,0,0,0);const valid=feedback.map(feedbackTimestamp).filter(at=>at>0&&at<=now);
 const uniqueUsers=new Set(feedback.map(f=>String(f.uid||"").trim()).filter(Boolean)).size;
 const metrics=[["Total feedback",feedback.length],["Received today",valid.filter(at=>at>=today.getTime()).length],["Last 7 days",valid.filter(at=>at>=now-7*86400000).length],["Unique users",uniqueUsers]];
 $("feedbackSummary").innerHTML=metrics.map(([label,value])=>'<div class="stat"><small>'+label+'</small><strong>'+value+'</strong></div>').join("");
 const categoryCounts=new Map();
 feedback.forEach(f=>{const label=String(f.category||"Other").trim()||"Other";categoryCounts.set(label,(categoryCounts.get(label)||0)+1);});
 const categories=[...categoryCounts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 $("feedbackCategorySummary").innerHTML=categories.length?categories.map(([label,count])=>{const percent=feedback.length?Math.round(count/feedback.length*100):0;return '<div class="stat"><small>'+esc(label)+' · '+percent+'%</small><strong>'+count+'</strong></div>';}).join(""):'<p class="empty">No feedback categories available.</p>';
}
let feedbackDisplayLimit=25;
function renderFeedbackCategoryOptions(){
 const select=$("feedbackCategoryFilter"),selected=select.value,labels=[...new Set(feedback.map(f=>String(f.category||"Other").trim()||"Other"))].sort((a,b)=>a.localeCompare(b));
 select.innerHTML='<option value="all">All categories</option>'+labels.map(label=>'<option value="'+esc(label)+'">'+esc(label)+'</option>').join("");
 select.value=labels.includes(selected)?selected:"all";
}
function renderFeedback(){
 renderFeedbackCategoryOptions();
 renderFeedbackSummary();
 const rows=getFilteredFeedback(),visible=rows.slice(0,feedbackDisplayLimit);
 $("feedbackList").innerHTML=visible.length?visible.map(f=>'<article class="feedback"><strong>'+esc(f.category||"Feedback")+'</strong><p class="muted">Shop: '+esc(f.shopName||"—")+' · Owner: '+esc(f.ownerName||"—")+' · '+esc(f.email||"")+' · '+esc(date(f.createdAt))+'</p><p>'+esc(f.message||"")+'</p><small class="muted">UID: '+esc(f.uid)+'</small></article>').join(""):'<p class="empty">No feedback matches the current search or date filter.</p>';
 if(rows.length>visible.length)$("feedbackList").insertAdjacentHTML("beforeend",'<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" id="feedbackLoadMore" class="secondary">Load 25 more ('+(rows.length-visible.length)+' remaining)</button></div>');
 const more=$("feedbackLoadMore");if(more)more.addEventListener("click",()=>{feedbackDisplayLimit+=25;renderFeedback();});
}

$("openUsersDashboard").addEventListener("click",()=>{$("dashboardHome").classList.add("hidden");$("adminWorkspace").classList.remove("hidden");tab("users");});
document.querySelectorAll("[data-go-tab]").forEach(b=>b.addEventListener("click",()=>{$("dashboardHome").classList.add("hidden");$("adminWorkspace").classList.remove("hidden");tab(b.dataset.goTab);}));
$("settingsRefresh").addEventListener("click",refreshAll);
$("saveSubscriptionSettings").addEventListener("click",async()=>{const first=Number($("firstYearPrice").value),renewal=Number($("renewalPrice").value);if(!Number.isInteger(first)||!Number.isInteger(renewal)||first<1||renewal<1||first>100000||renewal>100000){alert("Enter valid prices.");return;}try{await update(ref(db,"appSettings"),{firstYearPrice:first,renewalPrice:renewal,updatedAt:Date.now(),updatedBy:admin.uid});appSettings={firstYearPrice:first,renewalPrice:renewal};logActivity("Subscription pricing updated","₹"+first+" / ₹"+renewal);setNotice("Pricing saved.");}catch(e){setNotice("Save failed. Publish updated Firebase Rules first.",true);}});
function updateAnnouncementComposerCounts(){const title=$("announcementTitle"),body=$("announcementBody"),previewTitle=$("announcementPreviewTitle"),previewBody=$("announcementPreviewBody");$("announcementTitleCount").textContent=title.value.length+"/100 characters";$("announcementBodyCount").textContent=body.value.length+"/1500 characters";if(previewTitle)previewTitle.textContent=title.value.trim()||"Your announcement title";if(previewBody)previewBody.textContent=body.value.trim()||"Your announcement message will appear here."; }
$("announcementTitle").addEventListener("input",updateAnnouncementComposerCounts);
$("announcementBody").addEventListener("input",updateAnnouncementComposerCounts);
updateAnnouncementComposerCounts();
$("publishAnnouncement").addEventListener("click",async()=>{const button=$("publishAnnouncement"),title=$("announcementTitle").value.trim(),message=$("announcementBody").value.trim();if(!title||!message){setNotice("Enter both an announcement title and message.",true);return;}if(button.disabled)return;button.disabled=true;button.textContent="Publishing…";try{const item=push(ref(db,"announcements"));await set(item,{title:title.slice(0,100),message:message.slice(0,1500),active:true,createdAt:Date.now(),createdBy:admin.uid});$("announcementTitle").value="";$("announcementBody").value="";logActivity("Announcement published",title.slice(0,100));await refreshAll();setNotice("Announcement published successfully.");}catch(e){console.error(e);setNotice("Publish failed. Check the connection and Firebase permissions; your text has been retained.",true);}finally{button.disabled=false;button.textContent="Publish";}});
$("clearAnnouncement").addEventListener("click",async()=>{const button=$("clearAnnouncement");if(button.disabled)return;const active=Object.entries(announcements).filter(([,a])=>a.active);if(!active.length){setNotice("There are no active announcements to deactivate.");return;}if(!confirm("Deactivate all "+active.length+" active announcement(s)? This will not delete them."))return;button.disabled=true;button.textContent="Deactivating…";try{const changes={};for(const [id] of active){changes[id+"/active"]=false;changes[id+"/updatedAt"]=Date.now();}await update(ref(db,"announcements"),changes);logActivity("Announcements deactivated",active.length+" announcement(s)");await refreshAll();setNotice("Deactivated "+active.length+" announcement(s).");}catch(e){console.error(e);setNotice("Could not deactivate announcements. Check Firebase permissions.",true);}finally{button.disabled=false;button.textContent="Deactivate all";}});
$("announcementSearch").addEventListener("input",()=>{announcementDisplayLimit=25;renderAnnouncements();});
$("announcementStatusFilter").addEventListener("change",()=>{announcementDisplayLimit=25;renderAnnouncements();});
$("announcementDateFilter").addEventListener("change",()=>{announcementDisplayLimit=25;renderAnnouncements();});
$("announcementSortFilter").addEventListener("change",()=>{announcementDisplayLimit=25;renderAnnouncements();});
$("resetAnnouncementFilters").addEventListener("click",()=>{$("announcementSearch").value="";$("announcementStatusFilter").value="all";$("announcementDateFilter").value="all";$("announcementSortFilter").value="newest";announcementDisplayLimit=25;renderAnnouncements();setNotice("Announcement filters reset.");});
$("exportAnnouncements").addEventListener("click",exportAnnouncementsCSV);
$("backToDashboard").addEventListener("click",()=>{$("adminWorkspace").classList.add("hidden");$("dashboardHome").classList.remove("hidden");$("userDetailsModal").classList.add("hidden");});
$("closeUserDetails").addEventListener("click",()=>$("userDetailsModal").classList.add("hidden"));
$("userDetailsModal").addEventListener("click",e=>{if(e.target.id==="userDetailsModal")e.currentTarget.classList.add("hidden");});
$("userSearch").addEventListener("input",()=>{userDisplayLimit=25;renderUsers();});
$("userStatusFilter").addEventListener("change",()=>{userDisplayLimit=25;renderUsers();});
$("exportUsers").addEventListener("click",exportUsersCSV);
$("subscriptionSearch").addEventListener("input",()=>{subscriptionDisplayLimit=25;renderSubscriptions();});
$("subscriptionFilter").addEventListener("change",()=>{subscriptionDisplayLimit=25;renderSubscriptions();});$("subscriptionSortFilter").addEventListener("change",()=>{subscriptionDisplayLimit=25;renderSubscriptions();});$("resetSubscriptionFilters").addEventListener("click",()=>{$("subscriptionSearch").value="";$("subscriptionFilter").value="all";$("subscriptionSortFilter").value="expiry-soon";subscriptionDisplayLimit=25;renderSubscriptions();setNotice("Subscription filters reset.");});
$("exportSubscriptions").addEventListener("click",exportSubscriptionsCSV);
$("ticketsSearch").addEventListener("input",()=>{ticketDisplayLimit=25;renderTickets();});
$("ticketsStatusFilter").addEventListener("change",()=>{ticketDisplayLimit=25;renderTickets();});
$("ticketsDateFilter").addEventListener("change",()=>{ticketDisplayLimit=25;renderTickets();});
$("ticketsCategoryFilter").addEventListener("change",()=>{ticketDisplayLimit=25;renderTickets();});
$("ticketsAgeFilter").addEventListener("change",()=>{ticketDisplayLimit=25;renderTickets();});
$("ticketsSortFilter").addEventListener("change",()=>{ticketDisplayLimit=25;renderTickets();});
$("resetTicketFilters").addEventListener("click",()=>{$("ticketsSearch").value="";$("ticketsStatusFilter").value="all";$("ticketsDateFilter").value="all";$("ticketsCategoryFilter").value="all";$("ticketsAgeFilter").value="all";$("ticketsSortFilter").value="recent";ticketDisplayLimit=25;renderTickets();setNotice("Support ticket filters reset.");});
$("exportTickets").addEventListener("click",exportTicketsCSV);
$("feedbackSearch").addEventListener("input",()=>{feedbackDisplayLimit=25;renderFeedback();});$("feedbackDateFilter").addEventListener("change",()=>{feedbackDisplayLimit=25;renderFeedback();});$("feedbackCategoryFilter").addEventListener("change",()=>{feedbackDisplayLimit=25;renderFeedback();});$("resetFeedbackFilters").addEventListener("click",()=>{$("feedbackSearch").value="";$("feedbackDateFilter").value="all";$("feedbackCategoryFilter").value="all";feedbackDisplayLimit=25;renderFeedback();setNotice("Feedback filters reset.");});$("exportFeedback").addEventListener("click",exportFeedbackCSV);
$("paymentHistorySearch").addEventListener("input",()=>{paymentHistoryDisplayLimit=25;renderPaymentHistory();});["paymentHistoryDateFilter","paymentHistoryTypeFilter","paymentHistoryStatusFilter"].forEach(id=>$(id).addEventListener("change",()=>{paymentHistoryDisplayLimit=25;renderPaymentHistory();}));$("resetPaymentHistoryFilters").addEventListener("click",()=>{$("paymentHistorySearch").value="";$("paymentHistoryDateFilter").value="all";$("paymentHistoryTypeFilter").value="all";$("paymentHistoryStatusFilter").value="all";paymentHistoryDisplayLimit=25;renderPaymentHistory();setNotice("Payment history filters reset.");});$("exportPaymentHistory").addEventListener("click",exportPaymentHistoryCSV);
$("paymentRequestSearch").addEventListener("input",()=>{paymentRequestDisplayLimit=25;renderPaymentRequests();});$("paymentRequestFilter").addEventListener("change",()=>{paymentRequestDisplayLimit=25;renderPaymentRequests();});$("paymentRequestDateFilter").addEventListener("change",()=>{paymentRequestDisplayLimit=25;renderPaymentRequests();});$("paymentRequestSortFilter").addEventListener("change",()=>{paymentRequestDisplayLimit=25;renderPaymentRequests();});$("resetPaymentRequestFilters").addEventListener("click",()=>{$("paymentRequestSearch").value="";$("paymentRequestFilter").value="PENDING";$("paymentRequestDateFilter").value="all";$("paymentRequestSortFilter").value="recent";paymentRequestDisplayLimit=25;renderPaymentRequests();setNotice("Payment request filters reset.");});$("exportPaymentRequests").addEventListener("click",exportPaymentRequestsCSV);
$("activitySearch").addEventListener("input",()=>{activityDisplayLimit=25;renderActivity();});$("activityTypeFilter").addEventListener("change",()=>{activityDisplayLimit=25;renderActivity();});$("activityDateFilter").addEventListener("change",()=>{activityDisplayLimit=25;renderActivity();});$("exportActivity").addEventListener("click",exportActivityCSV);$("resetActivityFilters").addEventListener("click",()=>{activityDisplayLimit=25;$("activitySearch").value="";$("activityTypeFilter").value="all";$("activityDateFilter").value="all";renderActivity();setNotice("Activity filters reset.");});
$("clearActivity").addEventListener("click",()=>{if(!confirm("Clear the activity log stored on this device?"))return;activityLog=[];try{localStorage.removeItem(ACTIVITY_KEY);}catch{}renderActivity();});
