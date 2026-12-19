import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, linkWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, ref, get, set, update, push } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
import { firebaseConfig, ADMIN_UID } from "../firebase-config.js";

const $ = id => document.getElementById(id);
const app = initializeApp(firebaseConfig, "CounterStockManagement");
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
const db = getDatabase(app, firebaseConfig.databaseURL);
let admin = null, users = [], subscriptions = {}, accountControls = {}, tickets = [], feedback = [];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date = v => v ? new Date(Number(v)).toLocaleString() : "Not set";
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
  for (const n of ["users","tickets","feedback"]) {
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
 try{await signInWithPopup(auth,googleProvider);}
 catch(err){console.error(err);$("loginMessage").textContent=err.code==="auth/unauthorized-domain"?"This website domain is not authorized in Firebase Authentication.":err.code==="auth/operation-not-allowed"?"Google sign-in is not enabled in Firebase Console yet.": "Google sign-in failed. Please try again.";}
 finally{btn.disabled=false;}
});
$("linkGoogleBtn").addEventListener("click",async()=>{
 const btn=$("linkGoogleBtn");btn.disabled=true;
 try{await linkWithPopup(auth.currentUser,googleProvider);$("loginMessage").textContent="Google account linked to this Admin account successfully.";}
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
  const [u,s,c,t,f]=await Promise.all([
   get(ref(db,"users")),get(ref(db,"subscriptions")),get(ref(db,"accountControls")),get(ref(db,"supportTickets")),get(ref(db,"userFeedback"))
  ]);
  users=[];u.forEach(n=>users.push({uid:n.key,data:n.val()||{}}));
  subscriptions=s.val()||{};accountControls=c.val()||{};tickets=[];t.forEach(un=>un.forEach(tn=>tickets.push({...tn.val(),uid:un.key})));
  feedback=[];f.forEach(un=>un.forEach(fn=>feedback.push({...fn.val(),uid:un.key})));
  renderStats();renderUsers();renderTickets();renderFeedback();setNotice("Connected to the CounterStock Firebase project. Data refreshed.");
 }catch(err){console.error(err);setNotice("Could not load data. Check Firebase Realtime Database rules and network connection.",true);}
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
 const blocked=control.blocked===true,required=control.subscriptionRequired!==false;
 const modal=$("userDetailsModal"),body=$("userDetailsBody");
 const fields=[
  ["Shop name",shop.name],["Business category",shop.category||shop.businessCategory],["Owner name",owner.name],["Email",owner.email||d.email],["Mobile",owner.mobile||owner.mobileNumber||owner.phone],["Address",shop.address||shop.shopAddress],["User UID",uid],["Subscription status",plan.status||"NO PLAN"],["Plan",plan.plan],["Amount",plan.amount!=null?"₹"+plan.amount:""],["Start date",date(plan.startsAt)],["Expiry date",date(plan.expiresAt)],["Account status",blocked?"BLOCKED":"Active"],["Access mode",required?"Subscription required":"Free access"]
 ];
 body.innerHTML='<div class="detail-grid">'+fields.map(([k,v])=>'<div class="detail-item"><small>'+esc(k)+'</small><strong>'+esc(v||"Not provided")+'</strong></div>').join("")+'</div><h3>Admin options</h3><div class="actions"><button type="button" data-modal-block="'+esc(uid)+'" class="'+(blocked?"success":"danger")+'">'+(blocked?"Unblock user":"Block user")+'</button><button type="button" data-modal-sub="'+esc(uid)+'" class="'+(required?"success":"secondary")+'">'+(required?"Turn OFF subscription requirement":"Turn ON subscription requirement")+'</button><button type="button" data-modal-plan="'+esc(uid)+'" data-kind="'+(plan.status||plan.startsAt||plan.expiresAt?"renew":"first")+'">'+(plan.status||plan.startsAt||plan.expiresAt?"Renew ₹599/year":"Activate ₹449 first year")+'</button></div>';
 modal.classList.remove("hidden");
 body.querySelector("[data-modal-block]").addEventListener("click",()=>{modal.classList.add("hidden");$("usersTable").querySelector('[data-user-block="'+CSS.escape(uid)+'"]')?.click();});
 body.querySelector("[data-modal-sub]").addEventListener("click",()=>{modal.classList.add("hidden");$("usersTable").querySelector('[data-subscription-mode="'+CSS.escape(uid)+'"]')?.click();});
 body.querySelector("[data-modal-plan]").addEventListener("click",()=>{modal.classList.add("hidden");$("usersTable").querySelector('[data-plan][data-uid="'+CSS.escape(uid)+'"]')?.click();});
}
function renderUsers(){
 const q=$("userSearch").value.trim().toLowerCase();
 const list=users.filter(({uid,data})=>{const shop=data.shopDetails||{},owner=data.userProfile||{};return [uid,shop.name,owner.name,owner.email,owner.mobile,owner.mobileNumber,owner.phone,data.email].join(" ").toLowerCase().includes(q);});
 $("usersTable").innerHTML=list.length?'<table><thead><tr><th>Shop / Owner</th><th>User UID</th><th>Subscription</th><th>Admin actions</th></tr></thead><tbody>'+list.map(({uid,data})=>{
 const s=subscriptions[uid]||{},shop=data.shopDetails||{},owner=data.userProfile||{},control=accountControls[uid]||{},blocked=control.blocked===true,required=control.subscriptionRequired!==false;
 const status=s.status||"NO PLAN";
 const hasPriorSubscription=Boolean(s.history?.length||s.startsAt||s.expiresAt||s.status);
 const planAction=hasPriorSubscription?'<button data-plan="renew" data-uid="'+esc(uid)+'">Renew ₹599/year</button>':'<button class="success" data-plan="first" data-uid="'+esc(uid)+'">Activate ₹449 first year</button>';
 return '<tr><td><button type="button" class="shop-link" data-open-user="'+esc(uid)+'">'+esc(shop.name||"Shop not named")+'</button><br>'+esc(owner.name||"Owner not named")+'<br><span class="muted">'+esc(owner.email||data.email||"") + '</span><br><span class="muted">'+(blocked?'<strong style="color:#b42318">BLOCKED</strong>':'Active')+' · '+(required?'Subscription required':'Free access')+'</span></td><td>'+esc(uid)+'</td><td><strong>'+esc(status)+'</strong><br><span class="muted">Expires: '+esc(date(s.expiresAt))+'</span></td><td><div class="actions"><button class="secondary" data-user-details="'+esc(uid)+'">View Details</button><button class="'+(blocked?'success':'danger')+'" data-user-block="'+esc(uid)+'">'+(blocked?'Unblock':'Block')+'</button><button class="'+(required?'success':'secondary')+'" data-subscription-mode="'+esc(uid)+'">'+(required?'Subscription Required: ON':'Free Access: ON')+'</button>'+planAction+'<button class="secondary" data-refresh="1">Refresh</button></div></td></tr>';
 }).join("")+'</tbody></table>':'<p class="empty">No matching users.</p>';
 $("usersTable").querySelectorAll("[data-open-user]").forEach(b=>b.addEventListener("click",()=>openUserDetails(b.dataset.openUser)));
 $("usersTable").querySelectorAll("[data-plan]").forEach(b=>b.addEventListener("click",()=>activatePlan(b.dataset.uid,b.dataset.plan,b)));
 $("usersTable").querySelectorAll("[data-refresh]").forEach(b=>b.addEventListener("click",refreshAll));
 $("usersTable").querySelectorAll("[data-user-details]").forEach(b=>b.addEventListener("click",()=>{const item=users.find(x=>x.uid===b.dataset.userDetails);if(!item)return;const d=item.data||{},shop=d.shopDetails||{},owner=d.userProfile||{},plan=subscriptions[item.uid]||{};alert("USER DETAILS\n\nShop: "+(shop.name||"Not provided")+"\nBusiness category: "+(shop.category||shop.businessCategory||"Not provided")+"\nOwner: "+(owner.name||"Not provided")+"\nEmail: "+(owner.email||d.email||"Not provided")+"\nMobile: "+(owner.mobile||owner.mobileNumber||owner.phone||"Not provided")+"\nUID: "+item.uid+"\nSubscription: "+(plan.status||"NO PLAN")+"\nExpiry: "+date(plan.expiresAt));}));
 $("usersTable").querySelectorAll("[data-user-block]").forEach(b=>b.addEventListener("click",async()=>{const uid=b.dataset.userBlock,next=accountControls[uid]?.blocked!==true;if(!confirm((next?"Block":"Unblock")+" this user?"))return;b.disabled=true;try{await update(ref(db,"accountControls/"+uid),{blocked:next,updatedAt:Date.now(),updatedBy:admin.uid});await refreshAll();}catch(e){console.error(e);setNotice("Block status update failed. Check Firebase Rules.",true);}finally{b.disabled=false;}}));
 $("usersTable").querySelectorAll("[data-subscription-mode]").forEach(b=>b.addEventListener("click",async()=>{const uid=b.dataset.subscriptionMode,nextRequired=accountControls[uid]?.subscriptionRequired===false;if(!confirm(nextRequired?"Turn ON subscription requirement for this user?":"Turn OFF subscription requirement and allow free app access?"))return;b.disabled=true;try{await update(ref(db,"accountControls/"+uid),{subscriptionRequired:nextRequired,updatedAt:Date.now(),updatedBy:admin.uid});await refreshAll();}catch(e){console.error(e);setNotice("Subscription access setting failed. Check Firebase Rules.",true);}finally{b.disabled=false;}}));
}
async function activatePlan(uid,kind,button){
 const amount=kind==="first"?449:599, label=kind==="first"?"First annual subscription":"Annual renewal";
 if(!confirm("Confirm that ₹"+amount+" payment has been received from this customer, then activate "+label+"?"))return;
 button.disabled=true;
 try{
  const now=Date.now(),old=subscriptions[uid]||{},oldExpiry=expiry(old);
  const startsAt=kind==="renew"&&oldExpiry>now?oldExpiry:now;
  const nextExpiry=startsAt+365*86400000;
  const history=Array.isArray(old.history)?old.history.slice():[];
  if(old.status||old.startsAt||old.expiresAt)history.push({status:old.status||"UNKNOWN",startsAt:old.startsAt||null,expiresAt:old.expiresAt||null,amount:old.amount||null,archivedAt:now});
  const value={...old,status:"PAID",plan:"ANNUAL",amount,currency:"INR",durationDays:365,startsAt,expiresAt:nextExpiry,paymentStatus:"VERIFIED_BY_ADMIN",updatedAt:now,updatedBy:admin.uid,history:history.slice(-50)};
  await set(ref(db,"subscriptions/"+uid),value);await refreshAll();
 }catch(err){console.error(err);setNotice("Subscription update failed. Verify admin database permissions.",true);}
 finally{button.disabled=false;}
}
function renderTickets(){
 tickets.sort((a,b)=>(Number(b.updatedAt)||0)-(Number(a.updatedAt)||0));
 $("ticketsList").innerHTML=tickets.length?tickets.map(t=>{
  const messages=Object.values(t.messages||{}).sort((a,b)=>(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
  const attachments=Array.isArray(t.attachments)?t.attachments:[];
  return '<article class="ticket"><strong>'+esc(t.subject||"Support request")+'</strong><p class="muted">'+esc(t.shopName||"Shop")+' · '+esc(t.ownerName||"Owner")+' · '+esc(t.ownerEmail||"")+' · '+esc(date(t.createdAt))+'</p><p><strong>Category:</strong> '+esc(t.category||"Other")+'</p><p style="white-space:pre-wrap">'+esc(t.description||"")+'</p>'+
   (attachments.length?'<div><strong>Attached Screenshots</strong><div class="actions">'+attachments.map((f,i)=>'<a href="'+esc(f.data||"")+'" target="_blank" rel="noopener">Screenshot '+(i+1)+' — '+esc(f.name||"View")+'</a>').join(" ")+'</div></div>':'')+
   '<p>Status: <strong>'+esc(t.status||"Pending")+'</strong> · Ticket: '+esc(t.ticketId||"")+'</p>'+
   '<div class="ticket"><strong>Conversation</strong>'+(messages.length?messages.map(msg=>'<p style="white-space:pre-wrap"><strong>'+esc(msg.senderRole==="admin"?"Support Team":"User")+'</strong> · '+esc(date(msg.createdAt))+'<br>'+esc(msg.text||"")+'</p>').join(""):'<p class="muted">No replies yet.</p>')+'</div>'+
   '<textarea data-reply-text="'+esc(t.ticketId)+'" data-uid="'+esc(t.uid)+'" rows="3" maxlength="2000" placeholder="Write a reply to the user…"></textarea>'+
   '<div class="actions"><button data-send-reply="'+esc(t.ticketId)+'" data-uid="'+esc(t.uid)+'">Send Reply</button><button data-ticket-status="In Progress" data-uid="'+esc(t.uid)+'" data-id="'+esc(t.ticketId)+'">In Progress</button><button class="success" data-ticket-status="Resolved" data-uid="'+esc(t.uid)+'" data-id="'+esc(t.ticketId)+'">Resolve</button><button class="secondary" data-ticket-status="Pending" data-uid="'+esc(t.uid)+'" data-id="'+esc(t.ticketId)+'">Reopen</button></div></article>';
 }).join(""):'<p class="empty">No support tickets found.</p>';
 $("ticketsList").querySelectorAll("[data-ticket-status]").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;try{await update(ref(db,"supportTickets/"+b.dataset.uid+"/"+b.dataset.id),{status:b.dataset.ticketStatus,updatedAt:Date.now(),updatedBy:admin.uid});await refreshAll();}catch(e){console.error(e);setNotice("Ticket update failed. Check database permissions.",true);}finally{b.disabled=false;}}));
 $("ticketsList").querySelectorAll("[data-send-reply]").forEach(b=>b.addEventListener("click",async()=>{
  const uid=b.dataset.uid,id=b.dataset.sendReply,field=$("ticketsList").querySelector('[data-reply-text="'+CSS.escape(id)+'"][data-uid="'+CSS.escape(uid)+'"]'),message=field?.value.trim();
  if(!message)return;
  b.disabled=true;
  try{const msgRef=push(ref(db,"supportTickets/"+uid+"/"+id+"/messages"));await set(msgRef,{text:message.slice(0,2000),senderUid:admin.uid,senderRole:"admin",createdAt:Date.now()});await update(ref(db,"supportTickets/"+uid+"/"+id),{updatedAt:Date.now(),updatedBy:admin.uid});await refreshAll();}
  catch(e){console.error(e);setNotice("Reply could not be sent. Check database permissions.",true);}
  finally{b.disabled=false;}
 }));
}
function renderFeedback(){
 feedback.sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0));
 $("feedbackList").innerHTML=feedback.length?feedback.map(f=>'<article class="feedback"><strong>'+esc(f.category||"Feedback")+'</strong><p class="muted">Shop: '+esc(f.shopName||"—")+' · Owner: '+esc(f.ownerName||"—")+' · '+esc(f.email||"")+' · '+esc(date(f.createdAt))+'</p><p>'+esc(f.message||"")+'</p><small class="muted">UID: '+esc(f.uid)+'</small></article>').join(""):'<p class="empty">No feedback received yet.</p>';
}
$("closeUserDetails").addEventListener("click",()=>$("userDetailsModal").classList.add("hidden"));
$("userDetailsModal").addEventListener("click",e=>{if(e.target.id==="userDetailsModal")e.currentTarget.classList.add("hidden");});
$("userSearch").addEventListener("input",renderUsers);
