import { getApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, verifyBeforeUpdateEmail } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getDatabase, ref, get, push, set } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let db, auth, activeUser;

function updateProfileMenu() {
 const shop = window.shopDetails || {};
 const owner = window.userProfile || {};
 const shopName = shop.name || "Shop name not set";
 const ownerName = owner.name || "Owner name not set";
 const category = shop.category || "Business category not set";
 if ($("menuShopName")) $("menuShopName").textContent = shopName;
 if ($("menuOwnerName")) $("menuOwnerName").textContent = ownerName;
 if ($("menuBusinessCategory")) $("menuBusinessCategory").textContent = category;
 if ($("headerProfileInitial")) $("headerProfileInitial").textContent = (ownerName[0] || shopName[0] || "U").toUpperCase();
 const img = $("headerProfileImage");
 if (img) {
  if (owner.image) { img.src = owner.image; img.style.display = "block"; if ($("headerProfileInitial")) $("headerProfileInitial").style.display = "none"; }
  else { img.removeAttribute("src"); img.style.display = "none"; if ($("headerProfileInitial")) $("headerProfileInitial").style.display = "inline"; }
 }
}
window.requestProfileEmailChange = async email => {
 if(!activeUser) throw new Error("আবার Login করুন।");
 await verifyBeforeUpdateEmail(activeUser,email);
 if(window.notify) window.notify("নতুন Email-এ verification link পাঠানো হয়েছে। Verify করার পর Email পরিবর্তন হবে।");
};
window.updateProfileMenu = updateProfileMenu;
window.addEventListener("shop-profile-updated", updateProfileMenu);

async function submitFeedback() {
 const message = $("feedbackMessage"), button = $("sendFeedbackButton");
 const content = $("feedbackText")?.value.trim() || "";
 const category = $("feedbackCategory")?.value || "Other";
 if (!content) { message.textContent = "Feedback লিখুন।"; return; }
 if (content.length > 2000) { message.textContent = "Feedback ২০০০ অক্ষরের মধ্যে লিখুন।"; return; }
 if (!activeUser) { message.textContent = "আবার Login করুন।"; return; }
 button.disabled = true; message.textContent = "Feedback পাঠানো হচ্ছে...";
 try {
  const shop = window.shopDetails || {}, owner = window.userProfile || {};
  const itemRef = push(ref(db, "userFeedback/" + activeUser.uid));
  await set(itemRef, { id:itemRef.key, uid:activeUser.uid, email:activeUser.email || "",
   shopName:String(shop.name || "Not provided").slice(0,120),
   ownerName:String(owner.name || "Not provided").slice(0,120),
   category, message:content, status:"New", createdAt:Date.now() });
  $("feedbackText").value = "";
  message.textContent = "ধন্যবাদ! আপনার Feedback Admin-এর কাছে পাঠানো হয়েছে।";
 } catch (error) {
  console.error("Feedback submit failed", error);
  message.textContent = "Feedback পাঠানো যায়নি। Firebase Rules/Internet পরীক্ষা করুন।";
 } finally { button.disabled = false; }
}

(async()=>{
 try {
  await window.firebaseReady;
  const app = getApp(); auth = getAuth(app); db = getDatabase(app, firebaseConfig.databaseURL);
  $("sendFeedbackButton")?.addEventListener("click", submitFeedback);
  auth = getAuth(app);
  onAuthStateChanged(auth, user => { activeUser = user; updateProfileMenu(); });
  const lang = $("languageSelector");
  if (lang) {
   lang.addEventListener("change", () => {
    localStorage.setItem("smartBillingLanguage", lang.value);
    location.reload();
   });
  }
  const originalRefresh = window.refreshAll;
  if (typeof originalRefresh === "function" && !window.__profileRefreshWrapped) {
   window.refreshAll = function(...args) { const result = originalRefresh.apply(this,args); updateProfileMenu(); return result; };
   window.__profileRefreshWrapped = true;
  }
  setTimeout(updateProfileMenu, 0);
 } catch(error) { console.error("Account center initialization failed", error); }
})();