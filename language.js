const translations = {
  bn: {
    "Dashboard":"ড্যাশবোর্ড","Products":"পণ্য","Stock":"স্টক","Billing":"বিল তৈরি","History":"বিলের ইতিহাস","Reports":"রিপোর্ট","Settings":"সেটিংস","Logout":"লগআউট","Admin Dashboard":"অ্যাডমিন ড্যাশবোর্ড","Help & Support":"সহায়তা",
    "Shop Dashboard":"দোকানের ড্যাশবোর্ড","Total Products":"মোট পণ্য","Available Stock":"বর্তমান স্টক","Today's Sales":"আজকের বিক্রি","Total Bills":"মোট বিল","Monthly Revenue (12 Months)":"মাসিক আয় (১২ মাস)","Best Selling Products":"সবচেয়ে বেশি বিক্রি হওয়া পণ্য","Storage Status":"ডেটা সংরক্ষণের অবস্থা",
    "Profile Settings":"প্রোফাইল সেটিংস","Shop Owner":"দোকানের মালিক","Shop Owner Profile":"দোকান মালিকের প্রোফাইল","Owner Name":"মালিকের নাম","Enter owner name":"মালিকের নাম লিখুন","Profile Image":"প্রোফাইল ছবি","Save Profile":"প্রোফাইল সংরক্ষণ করুন","Shop Information":"দোকানের তথ্য","Business Category":"ব্যবসার ধরন","Shop Name":"দোকানের নাম","Shop Address":"দোকানের ঠিকানা","Shop Mobile Number":"দোকানের মোবাইল নম্বর","GST Number":"GST নম্বর","Save Shop Settings":"দোকানের তথ্য সংরক্ষণ করুন","Backup & Restore":"ব্যাকআপ ও পুনরুদ্ধার",
    "Add New Product":"নতুন পণ্য যোগ করুন","Product Name *":"পণ্যের নাম *","Brand":"ব্র্যান্ড","Model":"মডেল","Purchase Price":"ক্রয়মূল্য","Selling Price":"বিক্রয়মূল্য","Quantity":"পরিমাণ","Save Product":"পণ্য সংরক্ষণ করুন","Search Product":"পণ্য খুঁজুন","Customer Name":"ক্রেতার নাম","Customer Phone":"ক্রেতার ফোন","Create Bill":"বিল তৈরি করুন","Print Invoice":"ইনভয়েস প্রিন্ট","New Bill":"নতুন বিল","Close Scanner":"স্ক্যানার বন্ধ করুন",
    "Universal Retail Shop":"ইউনিভার্সাল রিটেইল শপ","Shop Management & Billing Software":"দোকান পরিচালনা ও বিলিং সফটওয়্যার","English":"English","বাংলা":"বাংলা","हिन्दी":"हिन्दी"
  },
  hi: {
    "Dashboard":"डैशबोर्ड","Products":"उत्पाद","Stock":"स्टॉक","Billing":"बिलिंग","History":"बिल इतिहास","Reports":"रिपोर्ट","Settings":"सेटिंग्स","Logout":"लॉगआउट","Admin Dashboard":"एडमिन डैशबोर्ड","Help & Support":"सहायता",
    "Shop Dashboard":"दुकान डैशबोर्ड","Total Products":"कुल उत्पाद","Available Stock":"उपलब्ध स्टॉक","Today's Sales":"आज की बिक्री","Total Bills":"कुल बिल","Monthly Revenue (12 Months)":"मासिक आय (12 महीने)","Best Selling Products":"सबसे अधिक बिकने वाले उत्पाद","Storage Status":"स्टोरेज स्थिति",
    "Profile Settings":"प्रोफ़ाइल सेटिंग्स","Shop Owner":"दुकान मालिक","Shop Owner Profile":"दुकान मालिक प्रोफ़ाइल","Owner Name":"मालिक का नाम","Enter owner name":"मालिक का नाम दर्ज करें","Profile Image":"प्रोफ़ाइल चित्र","Save Profile":"प्रोफ़ाइल सहेजें","Shop Information":"दुकान की जानकारी","Business Category":"व्यवसाय श्रेणी","Shop Name":"दुकान का नाम","Shop Address":"दुकान का पता","Shop Mobile Number":"दुकान का मोबाइल नंबर","GST Number":"GST नंबर","Save Shop Settings":"दुकान की सेटिंग्स सहेजें","Backup & Restore":"बैकअप और पुनर्स्थापना",
    "Add New Product":"नया उत्पाद जोड़ें","Product Name *":"उत्पाद का नाम *","Brand":"ब्रांड","Model":"मॉडल","Purchase Price":"खरीद मूल्य","Selling Price":"बिक्री मूल्य","Quantity":"मात्रा","Save Product":"उत्पाद सहेजें","Search Product":"उत्पाद खोजें","Customer Name":"ग्राहक का नाम","Customer Phone":"ग्राहक का फ़ोन","Create Bill":"बिल बनाएं","Print Invoice":"इनवॉइस प्रिंट करें","New Bill":"नया बिल","Close Scanner":"स्कैनर बंद करें",
    "Universal Retail Shop":"यूनिवर्सल रिटेल शॉप","Shop Management & Billing Software":"दुकान प्रबंधन और बिलिंग सॉफ्टवेयर"
  }
};

const selector = document.getElementById("languageSelector");
const storageKey = "smartBillingLanguage";
let currentLanguage = localStorage.getItem(storageKey) || "en";

function translateNode(root = document.body) {
  const dict = translations[currentLanguage];
  if (!dict) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    const original = node.nodeValue;
    const trimmed = original.trim();
    if (!trimmed || !dict[trimmed]) return;
    node.nodeValue = original.replace(trimmed, dict[trimmed]);
  });
  root.querySelectorAll?.("input[placeholder],textarea[placeholder],img[alt]").forEach(el => {
    const attr = el.hasAttribute("placeholder") ? "placeholder" : "alt";
    const value = el.getAttribute(attr);
    if (dict[value]) el.setAttribute(attr, dict[value]);
  });
}

function applyLanguage(language) {
  currentLanguage = translations[language] ? language : "en";
  localStorage.setItem(storageKey, currentLanguage);
  document.documentElement.lang = currentLanguage;
  if (selector) selector.value = currentLanguage;
  translateNode(document.body);
}

if (selector) {
  selector.value = currentLanguage;
  selector.addEventListener("change", () => {
    // Reloading restores the app's original source labels before applying the new language.
    location.reload();
  });
  selector.addEventListener("change", () => {
    localStorage.setItem(storageKey, selector.value);
  });
}
applyLanguage(currentLanguage);
const observer = new MutationObserver(records => {
  for (const record of records) {
    record.addedNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        const dict = translations[currentLanguage] || {};
        const key = node.nodeValue.trim();
        if (dict[key]) node.nodeValue = node.nodeValue.replace(key, dict[key]);
      } else if (node.nodeType === Node.ELEMENT_NODE) translateNode(node);
    });
  }
});
observer.observe(document.body, {childList:true,subtree:true});
