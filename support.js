
const WA_NUMBER = "919239604178";
const SUPPORT_EMAIL = "support.counterstock@gmail.com";
const WA_URL = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent("Hello, I need help with CounterStock.");
const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateText = value => value ? new Date(Number(value)).toLocaleString() : "—";
let database, auth, currentUser, isAdmin = false;
let ref, get, push, set, update, ADMIN_UID;

function addSupportUI() {
 const container = document.querySelector("#appShell .container");
 if (!container || $("supportPage")) return;
 const button = $("supportShortcut");
 if (button) button.dataset.lockAllowed = "true";
 const page = document.createElement("section");
 page.id = "supportPage";
 page.className = "page";
 page.innerHTML = `
  <h3 class="section-title">Help & Support</h3>
  <div class="card">
   <h3>Contact Support</h3>
   <p class="muted">দ্রুত সহায়তার জন্য WhatsApp-এ যোগাযোগ করুন অথবা In-App Support Ticket তৈরি করুন।</p>
   <div class="button-row"><a class="btn btn-success" style="display:inline-block;text-decoration:none" href="${WA_URL}" target="_blank" rel="noopener">WhatsApp Support</a></div>
   <p class="muted mt-10">WhatsApp: +91 9239604178</p>
   <p class="muted mt-10">Email: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></p>
  </div>
  <div class="card">
   <h3>Create Support Ticket</h3>
   <div class="form-grid">
    <div class="form-group"><label for="supportCategory">Category</label><select id="supportCategory"><option>Technical Issue</option><option>Billing / Invoice</option><option>Subscription / Payment</option><option>Account / Login</option><option>Feature Request</option><option>Other</option></select></div>
    <div class="form-group"><label for="supportSubject">Subject</label><input id="supportSubject" maxlength="100" placeholder="সমস্যার সংক্ষিপ্ত শিরোনাম"></div>
    <div class="form-group full"><label for="supportDescription">Description</label><textarea id="supportDescription" maxlength="3000" placeholder="সমস্যাটি বিস্তারিত লিখুন..." rows="5"></textarea></div>
    <div class="form-group full"><label for="supportScreenshots">Screenshot (সর্বোচ্চ 3টি, প্রতিটি Compress করে 200 KB-এর মধ্যে)</label><input id="supportScreenshots" type="file" accept="image/*" multiple><small class="muted">সমস্যার Screenshot নির্বাচন করুন। শুধু Image ফাইল গ্রহণ করা হবে। Screenshot স্বয়ংক্রিয়ভাবে ছোট করে সংরক্ষণ করা হবে।</small><p id="supportFileList" class="muted"></p></div>
   </div>
   <p class="muted">নিরাপত্তার জন্য Password, OTP বা Payment PIN লিখবেন না।</p>
   <div class="button-row"><button id="createSupportTicket" class="btn btn-success" type="button">Submit Ticket</button></div>
   <p id="supportMessage" class="muted" role="status"></p>
  </div>
  <div class="card">
   <h3>My Support Tickets</h3>
   <div id="mySupportTickets"><p class="muted">Loading...</p></div>
  </div>
  <div id="adminSupportPanel" class="card" hidden>
   <h3>Admin Support Dashboard</h3>
   <p class="muted">সব ব্যবহারকারীর Support Ticket এবং Shop/Owner তথ্য এখানে দেখা যাবে।</p>
   <div id="allSupportTickets"><p class="muted">Loading...</p></div>
  </div>`;
 container.appendChild(page);
 $("createSupportTicket").addEventListener("click", createTicket);
 $("supportScreenshots").addEventListener("change", () => {
  const files = Array.from($("supportScreenshots").files || []);
  $("supportFileList").textContent = files.length ? files.map(f => f.name).join(" · ") : "কোনো Screenshot নির্বাচন করা হয়নি।";
 });
}

function showSupportPage(button) {
 if (typeof window.showPage === "function") window.showPage("supportPage", button);
 else {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  $("supportPage").classList.add("active");
 }
 loadMyTickets().catch(showError);
 if (isAdmin) loadAllTickets().catch(showError);
}

window.loadSupportPage = () => { if (!currentUser) return; loadMyTickets().catch(showError); if (isAdmin) loadAllTickets().catch(showError); };

function showError(error) {
 console.error("Support error:", error);
 const target = $("supportMessage");
 if (target) target.textContent = "A support request could not be completed. Check your connection and Firebase permissions.";
 const mine = $("mySupportTickets");
 if (mine && mine.textContent.includes("Loading")) mine.innerHTML = '<p class="muted">Support tickets could not be loaded. Please retry.</p>';
 const all = $("allSupportTickets");
 if (all && all.textContent.includes("Loading")) all.innerHTML = '<p class="muted">Support tickets could not be loaded. Please retry.</p>';
}


async function compressScreenshot(file) {
 const bitmap = await createImageBitmap(file);
 const maxSide = 1280;
 let scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
 const canvas = document.createElement("canvas");
 const ctx = canvas.getContext("2d");
 let blob = null;
 for (let attempt = 0; attempt < 8; attempt++) {
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  let quality = 0.78;
  for (let q = 0; q < 5; q++) {
   blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
   if (blob && blob.size <= 200 * 1024) break;
   quality -= 0.1;
  }
  if (blob && blob.size <= 200 * 1024) break;
  scale *= 0.8;
 }
 bitmap.close();
 if (!blob || blob.size > 200 * 1024) throw new Error("Screenshot 200 KB-এর মধ্যে compress করা যায়নি।");
 return await new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve({ data: reader.result, size: blob.size });
  reader.onerror = () => reject(new Error("Screenshot পড়া যায়নি।"));
  reader.readAsDataURL(blob);
 });
}

async function createTicket() {
 const subject = $("supportSubject").value.trim();
 const description = $("supportDescription").value.trim();
 const category = $("supportCategory").value;
 const message = $("supportMessage");
 if (!subject || !description) { message.textContent = "Subject এবং Description পূরণ করুন।"; return; }
 if (subject.length > 100 || description.length > 3000) { message.textContent = "লেখার সীমা অতিক্রম হয়েছে।"; return; }
 const files = Array.from($("supportScreenshots").files || []);
 if (files.length > 3) { message.textContent = "সর্বোচ্চ 3টি Screenshot যোগ করতে পারবেন।"; return; }
 if (files.some(file => !file.type.startsWith("image/") || file.size > 10 * 1024 * 1024)) {
  message.textContent = "শুধু Image ফাইল দিন এবং প্রতিটি Screenshot 10 MB-এর মধ্যে রাখুন।"; return;
 }
 const button = $("createSupportTicket");
 button.disabled = true;
 message.textContent = "Ticket জমা হচ্ছে...";
 try {
  const uid = currentUser.uid;
  const [shopSnap, ownerSnap] = await Promise.all([
   get(ref(database, `users/${uid}/shopDetails`)),
   get(ref(database, `users/${uid}/userProfile`))
  ]);
  const shop = shopSnap.val() || {};
  const owner = ownerSnap.val() || {};
  const ticketRef = push(ref(database, `supportTickets/${uid}`));
  const attachments = [];
  for (let i = 0; i < files.length; i++) {
   message.textContent = "Screenshot compress হচ্ছে... (" + (i + 1) + "/" + files.length + ")";
   const compressed = await compressScreenshot(files[i]);
   attachments.push({
    name: files[i].name.slice(0,120),
    data: compressed.data,
    contentType: "image/jpeg",
    size: compressed.size
   });
  }
  const ticket = {
   ticketId: ticketRef.key, ownerUid: uid, ownerEmail: currentUser.email || "",
   shopName: String(shop.name || "Not provided").slice(0,120),
   ownerName: String(owner.name || "Not provided").slice(0,120),
   category, subject, description, status: "Pending",
   createdAt: Date.now(), updatedAt: Date.now(), attachments, messages: {}
  };
  await set(ticketRef, ticket);
  $("supportSubject").value = "";
  $("supportDescription").value = "";
  $("supportScreenshots").value = "";
  $("supportFileList").textContent = "";
  message.textContent = "Ticket সফলভাবে জমা হয়েছে। Ticket ID: " + ticket.ticketId;
  await loadMyTickets();
  if (isAdmin) await loadAllTickets();
 } catch (error) { console.error(error); message.textContent = "Ticket জমা হয়নি। Firebase Rules ও Internet পরীক্ষা করুন।"; }
 finally { button.disabled = false; }
}

function statusLabel(status) {
 const s = String(status || "Pending");
 return esc(s);
}

async function loadMyTickets() {
 const snap = await get(ref(database, `supportTickets/${currentUser.uid}`));
 const tickets = [];
 snap.forEach(child => tickets.push(child.val()));
 tickets.sort((a,b) => (Number(b.createdAt)||0) - (Number(a.createdAt)||0));
 $("mySupportTickets").innerHTML = tickets.length ? tickets.map(ticket => ticketCard(ticket, false)).join("") : '<p class="muted">এখনও কোনো Ticket তৈরি করা হয়নি।</p>';
 bindTicketActions(false);
}

async function loadAllTickets() {
 if (!isAdmin) return;
 $("adminSupportPanel").hidden = false;
 const snap = await get(ref(database, "supportTickets"));
 const tickets = [];
 snap.forEach(userNode => userNode.forEach(child => tickets.push(child.val())));
 tickets.sort((a,b) => (Number(b.updatedAt)||0) - (Number(a.updatedAt)||0));
 $("allSupportTickets").innerHTML = tickets.length ? tickets.map(ticket => ticketCard(ticket, true)).join("") : '<p class="muted">কোনো Ticket নেই।</p>';
 bindTicketActions(true);
}

function ticketCard(ticket, admin) {
 const uid = esc(ticket.ownerUid || "");
 const messages = Object.values(ticket.messages || {}).sort((a,b) => (Number(a.createdAt)||0) - (Number(b.createdAt)||0));
 return `<div class="card" style="border:1px solid #e2e8f0;box-shadow:none">
  <p><strong>${esc(ticket.subject)}</strong> — <span>${statusLabel(ticket.status)}</span></p>
  <p class="muted">Ticket: ${esc(ticket.ticketId)} · ${esc(ticket.category)} · ${dateText(ticket.createdAt)}</p>
  ${admin ? `<p class="muted">Shop: ${esc(ticket.shopName)} | Owner: ${esc(ticket.ownerName)} | Email: ${esc(ticket.ownerEmail)}</p>` : ""}
  <p style="white-space:pre-wrap;margin:10px 0">${esc(ticket.description)}</p>
  ${Array.isArray(ticket.attachments) && ticket.attachments.length ? `<div style="margin:10px 0"><strong>Attached Screenshots</strong><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">${ticket.attachments.map((file, index) => `<a href="${esc(file.data || "")}" target="_blank" rel="noopener"><img src="${esc(file.data || "")}" alt="Screenshot ${index + 1}" style="width:150px;max-width:100%;height:auto;border:1px solid #cbd5e1;border-radius:8px;display:block"><span>Screenshot ${index + 1}: ${esc(file.name || "View image")}</span></a>`).join("")}</div></div>` : ""}
  <div style="background:#f8fafc;padding:10px;border-radius:8px;margin:10px 0">
   <strong>Conversation</strong>
   ${messages.length ? messages.map(m => `<p style="white-space:pre-wrap;margin-top:8px"><strong>${esc(m.senderRole === "admin" ? "Support Team" : "You")}:</strong> ${esc(m.text)}<br><span class="muted">${dateText(m.createdAt)}</span></p>`).join("") : '<p class="muted">কোনো Reply নেই।</p>'}
  </div>
  <div class="form-group"><label>Reply</label><textarea id="reply-${esc(ticket.ticketId)}" rows="2" maxlength="2000" placeholder="আপনার Reply লিখুন..."></textarea></div>
  <div class="button-row">
   <button class="btn" type="button" data-reply="${esc(ticket.ticketId)}" data-uid="${uid}" data-admin="${admin}">Send Reply</button>
   ${admin ? `<select data-status="${esc(ticket.ticketId)}" data-uid="${uid}"><option ${ticket.status==="Pending"?"selected":""}>Pending</option><option ${ticket.status==="In Progress"?"selected":""}>In Progress</option><option ${ticket.status==="Resolved"?"selected":""}>Resolved</option><option ${ticket.status==="Closed"?"selected":""}>Closed</option></select>` : ""}
  </div>
 </div>`;
}

function bindTicketActions(admin) {
 const scope = admin ? $("allSupportTickets") : $("mySupportTickets");
 if (!scope) return;
 scope.querySelectorAll("[data-reply]").forEach(button => {
  button.onclick = async () => {
   const ticketId = button.dataset.reply, uid = button.dataset.uid;
   const text = $("reply-" + ticketId).value.trim();
   if (!text) return;
   button.disabled = true;
   try {
    const msgRef = push(ref(database, `supportTickets/${uid}/${ticketId}/messages`));
    await set(msgRef, { text: text.slice(0,2000), senderUid: currentUser.uid, senderRole: admin ? "admin" : "user", createdAt: Date.now() });
    if (admin) await update(ref(database, `supportTickets/${uid}/${ticketId}`), { updatedAt: Date.now() });
    if (admin) await loadAllTickets(); else await loadMyTickets();
   } catch (error) { showError(error); }
   finally { button.disabled = false; }
  };
 });
 scope.querySelectorAll("[data-status]").forEach(select => {
  select.onchange = async () => {
   try {
    await update(ref(database, `supportTickets/${select.dataset.uid}/${select.dataset.status}`), { status: select.value, updatedAt: Date.now() });
    await loadAllTickets();
   } catch (error) { showError(error); }
  };
 });
}

(async function initSupport() {
 try {
  addSupportUI();
  await window.firebaseReady;
  const [{ getApp }, { getAuth, onAuthStateChanged }, databaseModule, { ADMIN_UID }] = await Promise.all([
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
   import("https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js"),
   import("./firebase-config.js")
  ]);
  ({ ref, get, push, set, update } = databaseModule);
  auth = getAuth(getApp());
  // Use the same default RTDB instance created by index.html; do not initialize a second URL-specific instance.
  database = databaseModule.getDatabase(getApp());
  onAuthStateChanged(auth, user => {
   currentUser = user;
   isAdmin = false;
   if (!user) { if ($("adminSupportPanel")) $("adminSupportPanel").hidden = true; return; }
   Promise.resolve().then(() => {
    isAdmin = user.uid === ADMIN_UID;
    if ($("adminSupportPanel")) $("adminSupportPanel").hidden = !isAdmin;
    if ($("supportPage")?.classList.contains("active")) {
     loadMyTickets().catch(showError);
     if (isAdmin) loadAllTickets().catch(showError);
    }
   }).catch(error => {
    isAdmin = false;
    if ($("adminSupportPanel")) $("adminSupportPanel").hidden = true;
    console.error("Admin claim check failed:", error);
   });
  });
 } catch (error) { console.error("Support initialization failed:", error); showError(error); }
})();
