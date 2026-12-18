import { getApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, ref, get, set } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const $ = id => document.getElementById(id);
let db, auth, adminUser = null, adminReady = false;

function addAdminPage() {
  const nav = document.querySelector("#appShell nav");
  const container = document.querySelector("#appShell .container");
  if (!nav || !container || $("adminDashboardPage")) return;
  const button = document.createElement("button");
  button.id = "adminDashboardNav";
  button.type = "button";
  button.textContent = "Admin Dashboard";
  button.hidden = true;
  button.addEventListener("click", () => {
    if (typeof window.showPage === "function") window.showPage("adminDashboardPage", button);
    loadUsers().catch(showAdminError);\n    loadFeedback().catch(showAdminError);
  });
  nav.appendChild(button);

  const page = document.createElement("section");
  page.id = "adminDashboardPage";
  page.className = "page";
  page.innerHTML = `
    <h3 class="section-title">Super Admin Dashboard</h3>
    <div class="card">
      <h3>User & Subscription Management</h3>
      <p class="muted">এখানে নিবন্ধিত Shop, Owner এবং Subscription-এর অবস্থা দেখা ও পরিবর্তন করা যাবে। Free/ Paid মেয়াদ দিন হিসেবে নির্ধারণ করুন।</p>
      <p id="adminDashboardMessage" class="muted" role="status">Admin permission যাচাই হচ্ছে...</p>
      <div id="adminUsersList" style="overflow-x:auto"></div>
    </div>
    <div class="card"><h3>User Feedback</h3><p class="muted">ব্যবহারকারীদের পাঠানো মতামত এখানে দেখা যাবে।</p><div id="adminFeedbackList">Loading...</div></div>`;
  container.appendChild(page);
}

function showAdminError(error) {
  console.error("Admin dashboard:", error);
  const target = $("adminDashboardMessage");
  if (target) target.textContent = "তথ্য লোড করা যায়নি। Admin permission এবং Firebase Rules পরীক্ষা করুন।";
}

function dateLabel(ms) {
  return ms ? new Date(Number(ms)).toLocaleDateString() : "Not set";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

async function loadFeedback() {\n  if (!adminReady || !adminUser) return;\n  const target = $("adminFeedbackList"); if (!target) return;\n  target.textContent = "Feedback লোড হচ্ছে...";\n  const snap = await get(ref(db, "userFeedback")); const items = [];\n  snap.forEach(userNode => userNode.forEach(child => items.push(child.val() || {})));\n  items.sort((a,b) => (Number(b.createdAt)||0) - (Number(a.createdAt)||0));\n  target.innerHTML = items.length ? items.map(item => `<div class="card" style="border:1px solid #e2e8f0;box-shadow:none"><strong>${escapeHtml(item.category || "Feedback")}</strong><p class="muted">${escapeHtml(item.shopName || "Shop")} · ${escapeHtml(item.ownerName || "Owner")} · ${escapeHtml(item.email || "")} · ${item.createdAt ? new Date(item.createdAt).toLocaleString() : ""}</p><p style="white-space:pre-wrap">${escapeHtml(item.message || "")}</p></div>`).join("") : "<p class=muted>এখনও কোনো Feedback আসেনি।</p>";\n}\n\nasync function loadUsers() {
  if (!adminReady || !adminUser) return;
  const target = $("adminUsersList");
  const message = $("adminDashboardMessage");
  target.innerHTML = "<p>Loading users...</p>";
  message.textContent = "User list লোড হচ্ছে...";
  const [usersSnap, subsSnap] = await Promise.all([
    get(ref(db, "users")),
    get(ref(db, "subscriptions"))
  ]);
  const users = [];
  usersSnap.forEach(child => {
    const data = child.val() || {};
    const shop = data.shopDetails || {};
    const owner = data.userProfile || {};
    const sub = (subsSnap.child(child.key).val() || {});
    const expired = sub.expiresAt && Number(sub.expiresAt) <= Date.now();
    const status = expired ? "EXPIRED" : (sub.status || "FREE");
    users.push({uid:child.key, shop:shop.name || "Shop name not set", owner:owner.name || "Owner name not set", status, expiresAt:sub.expiresAt || 0});
  });
  if (!users.length) {
    target.innerHTML = "<p class='muted'>কোনো User পাওয়া যায়নি।</p>";
    message.textContent = "মোট User: 0";
    return;
  }
  target.innerHTML = `
    <table style="width:100%;border-collapse:collapse;min-width:720px">
      <thead><tr><th style="text-align:left;padding:9px">Shop / Owner</th><th style="text-align:left;padding:9px">User UID</th><th style="text-align:left;padding:9px">Subscription</th><th style="text-align:left;padding:9px">মেয়াদ (দিন)</th><th style="padding:9px">Action</th></tr></thead>
      <tbody>${users.map(u => `
        <tr style="border-top:1px solid #e2e8f0">
          <td style="padding:9px"><strong>${escapeHtml(u.shop)}</strong><br><span class="muted">${escapeHtml(u.owner)}</span></td>
          <td style="padding:9px;font-size:11px;word-break:break-all">${escapeHtml(u.uid)}</td>
          <td style="padding:9px"><strong>${escapeHtml(u.status)}</strong><br><span class="muted">Expiry: ${dateLabel(u.expiresAt)}</span></td>
          <td style="padding:9px"><input id="days-${escapeHtml(u.uid)}" type="number" min="1" max="3650" value="365" style="width:90px"></td>
          <td style="padding:9px"><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-success" type="button" data-substatus="PAID" data-uid="${escapeHtml(u.uid)}">Set Paid</button><button class="btn btn-warning" type="button" data-substatus="FREE" data-uid="${escapeHtml(u.uid)}">Grant Free</button></div></td>
        </tr>`).join("")}</tbody>
    </table>`;
  target.querySelectorAll("[data-substatus]").forEach(button => {
    button.addEventListener("click", async () => {
      const uid = button.dataset.uid;
      const days = Number($("days-" + uid).value);
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        message.textContent = "মেয়াদ 1 থেকে 3650 দিনের মধ্যে দিন।";
        return;
      }
      button.disabled = true;
      try {
        const now = Date.now();
        const subscriptionRef = ref(db, "subscriptions/" + uid);
        const previousSnap = await get(subscriptionRef);
        const previous = previousSnap.val() || {};
        const history = Array.isArray(previous.history) ? previous.history.slice() : [];
        if (previous.status || previous.startsAt || previous.expiresAt) {
          history.push({status:previous.status || "UNKNOWN", startsAt:previous.startsAt || null,
            expiresAt:previous.expiresAt || null, durationDays:previous.durationDays || null,
            archivedAt:now});
        }
        await set(subscriptionRef, {
          status: button.dataset.substatus,
          durationDays: days,
          startsAt: now,
          expiresAt: now + days * 86400000,
          updatedAt: now,
          updatedBy: adminUser.uid,
          history: history.slice(-50)
        });
        message.textContent = (button.dataset.substatus === "FREE" ? "Free" : "Paid") + " subscription " + days + " দিনের জন্য সংরক্ষিত হয়েছে।";
        await loadUsers();
      } catch (error) {
        showAdminError(error);
      } finally {
        button.disabled = false;
      }
    });
  });
  message.textContent = "মোট User: " + users.length + " · Paid/Free মেয়াদ পরিবর্তন করতে দিনের সংখ্যা লিখে সংশ্লিষ্ট Button চাপুন।";
}

(async function initAdminDashboard() {
  try {
    await window.firebaseReady;
    const app = getApp();
    auth = getAuth(app);
    db = getDatabase(app, firebaseConfig.databaseURL);
    addAdminPage();
    onAuthStateChanged(auth, async user => {
      adminUser = user;
      adminReady = false;
      const button = $("adminDashboardNav");
      if (button) button.hidden = true;
      if (!user) return;
      try {
        adminReady = user.uid === ADMIN_UID;
        if (button) button.hidden = !adminReady;
        if (adminReady && $("adminDashboardPage")?.classList.contains("active")) { await loadUsers(); await loadFeedback(); }
      } catch (error) {
        adminReady = false;
        if (button) button.hidden = true;
        console.error("Admin claim verification failed:", error);
      }
    });
  } catch (error) {
    console.error("Admin dashboard initialization failed:", error);
  }
})();