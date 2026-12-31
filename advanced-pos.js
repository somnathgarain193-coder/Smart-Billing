(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  let initialized = false;

  function posConfig() {
    if (!shopDetails.posConfig || typeof shopDetails.posConfig !== "object") {
      shopDetails.posConfig = {};
    }
    return shopDetails.posConfig;
  }

  function round2(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function currentTotals() {
    const gross = cart.reduce((sum, item) =>
      sum + (Number(item.price) || 0) * (Number(item.qty) || 0), 0);
    const itemDiscount = cart.reduce((sum, item) =>
      sum + (Number(item.discountAmount) || 0), 0);
    const afterItemDiscount = Math.max(0, gross - itemDiscount);
    const discountValue = Math.max(0, Number(byId("billLevelDiscount").value) || 0);
    const discountType = byId("billDiscountType").value;
    const billDiscount = discountType === "percent"
      ? Math.min(afterItemDiscount, afterItemDiscount * Math.min(100, discountValue) / 100)
      : Math.min(afterItemDiscount, discountValue);
    const amountAfterDiscount = Math.max(0, afterItemDiscount - billDiscount);
    const gstEnabled = byId("posGstMode").value === "gst";
    const rate = gstEnabled ? Math.max(0, Number(byId("gstRate").value) || 0) : 0;
    const inclusive = gstEnabled && byId("posTaxMode").value === "inclusive";
    const gst = inclusive
      ? amountAfterDiscount - amountAfterDiscount / (1 + rate / 100)
      : amountAfterDiscount * rate / 100;
    const subtotal = inclusive ? amountAfterDiscount - gst : amountAfterDiscount;
    return {
      gross: round2(gross),
      itemDiscount: round2(itemDiscount),
      billDiscount: round2(billDiscount),
      subtotal: round2(subtotal),
      gst: round2(gst),
      grandTotal: round2(inclusive ? amountAfterDiscount : amountAfterDiscount + gst)
    };
  }

  // The main billing screen calls cartTotals() for both the cart and invoice.
  window.cartTotals = currentTotals;

  const originalGenerateBill = window.generateBill;
  if (typeof originalGenerateBill === "function") {
    window.generateBill = async function () {
      if (!cart.length) {
        notify("প্রথমে Cart-এ পণ্য যোগ করুন।", "error");
        return;
      }

      const totals = currentTotals();
      const method = byId("posPayment").value;
      const entered = byId("posReceived").value.trim();
      const received = method === "Credit"
        ? 0
        : (entered === "" ? totals.grandTotal : Number(entered));

      if (!Number.isFinite(received) || received < 0) {
        notify("প্রাপ্ত টাকার পরিমাণ সঠিক নয়।", "error");
        return;
      }
      if (method !== "Credit" && method !== "Partial Payment" &&
          received + 0.001 < totals.grandTotal) {
        notify("সম্পূর্ণ টাকা না পেলে Partial Payment অথবা Credit নির্বাচন করুন।", "error");
        return;
      }
      if (method === "Partial Payment" && received <= 0) {
        notify("Partial Payment-এর জন্য প্রাপ্ত টাকার পরিমাণ লিখুন।", "error");
        return;
      }

      const previousInvoiceId = currentInvoice && currentInvoice.id;
      await originalGenerateBill();

      // The original function returns normally even after cancellation or save failure.
      // Never attach payment data to an old invoice in those cases.
      if (!currentInvoice || currentInvoice.id === previousInvoiceId) return;

      const invoice = currentInvoice;
      invoice.gstMode = byId("posGstMode").value;
      invoice.taxMode = byId("posTaxMode").value;
      invoice.supplyType = byId("posSupplyType").value;
      invoice.counterMode = byId("posCounterMode").value;
      invoice.counter = invoice.counterMode === "single"
        ? "Counter 1"
        : byId("posCounter").value;
      invoice.paymentMethod = method;
      invoice.amountPaid = method === "Credit"
        ? 0
        : round2(Math.min(received, Number(invoice.grandTotal) || 0));
      invoice.balanceDue = round2(Math.max(0,
        (Number(invoice.grandTotal) || 0) - invoice.amountPaid));
      invoice.change = method === "Credit"
        ? 0
        : round2(Math.max(0, received - (Number(invoice.grandTotal) || 0)));

      const tax = round2(Number(invoice.gst) || 0);
      invoice.taxBreakup = invoice.gstMode !== "gst" || tax === 0
        ? { cgst: 0, sgst: 0, igst: 0 }
        : (invoice.supplyType === "inter"
          ? { cgst: 0, sgst: 0, igst: tax }
          : { cgst: round2(tax / 2), sgst: round2(tax - round2(tax / 2)), igst: 0 });

      const index = salesHistory.findIndex(item => item.id === invoice.id);
      if (index >= 0) salesHistory[index] = invoice;

      try {
        await saveData("salesHistory", salesHistory);
        renderInvoice(invoice);
        byId("posReceived").value = "";
      } catch (error) {
        console.error("Could not save POS payment details", error);
        notify("Bill তৈরি হয়েছে, কিন্তু Payment Details সংরক্ষণ হয়নি। আবার Sync করুন।", "error");
      }
    };
  }

  const originalRenderInvoice = window.renderInvoice;
  if (typeof originalRenderInvoice === "function") {
    window.renderInvoice = function (invoice) {
      originalRenderInvoice(invoice);
      if (!invoice) return;

      const lines = [];
      if (invoice.counter) lines.push("Counter: " + invoice.counter);
      if (invoice.paymentMethod) lines.push("Payment: " + invoice.paymentMethod);
      if (invoice.amountPaid !== undefined) lines.push("Paid: ₹" + Number(invoice.amountPaid).toFixed(2));
      if (Number(invoice.balanceDue) > 0) lines.push("Due: ₹" + Number(invoice.balanceDue).toFixed(2));
      if (Number(invoice.change) > 0) lines.push("Change: ₹" + Number(invoice.change).toFixed(2));

      const tax = invoice.taxBreakup || {};
      if (Number(tax.igst) > 0) lines.push("IGST: ₹" + Number(tax.igst).toFixed(2));
      if (tax.cgst !== undefined && Number(tax.cgst) > 0) {
        lines.push("CGST: ₹" + Number(tax.cgst).toFixed(2));
        lines.push("SGST: ₹" + Number(tax.sgst || 0).toFixed(2));
      }
      if (lines.length) {
        const totals = byId("invoiceTotals");
        const extra = document.createElement("div");
        extra.className = "pos-invoice-meta";
        lines.forEach(line => {
          const p = document.createElement("p");
          p.textContent = line;
          extra.appendChild(p);
        });
        totals.appendChild(extra);
      }
    };
  }

  async function persistPosSettings() {
    if (!window.isUserAuthenticated) return;
    const config = posConfig();
    config.gstMode = byId("posGstMode").value;
    config.taxMode = byId("posTaxMode").value;
    config.supplyType = byId("posSupplyType").value;
    config.counterMode = byId("posCounterMode").value;
    config.lastCounter = byId("posCounter").value;
    config.paymentMethod = byId("posPayment").value;
    config.paperWidth = byId("posPaperWidth").value;
    await saveData("shopDetails", shopDetails);
  }

  function updateCounterMode() {
    byId("posCounter").disabled = byId("posCounterMode").value === "single";
  }

  function updatePaperWidth() {
    const width = byId("posPaperWidth").value || "80";
    document.body.dataset.posPaperWidth = width;
    document.body.classList.add("pos-thermal");
    document.documentElement.style.setProperty("--pos-paper-width", width + "mm");
  }

  function updateHeldStatus() {
    const status = byId("posHeldStatus");
    if (status) status.textContent =
      (shopDetails.posHeldBills || []).length + " bills are on hold.";
    renderHeldBillsManager();
  }

  window.initAdvancedPOS = function () {
    if (initialized || !byId("posGstMode")) return;
    initialized = true;

    const config = posConfig();
    const values = {
      posGstMode: config.gstMode,
      posTaxMode: config.taxMode,
      posSupplyType: config.supplyType,
      posCounterMode: config.counterMode,
      posCounter: config.lastCounter,
      posPayment: config.paymentMethod,
      posPaperWidth: config.paperWidth
    };
    Object.entries(values).forEach(([id, value]) => {
      if (value && byId(id)) byId(id).value = value;
    });

    updateCounterMode();
    updatePaperWidth();
    [
      "posGstMode", "posTaxMode", "posSupplyType", "posCounter",
      "posPayment", "posCounterMode", "posPaperWidth"
    ].forEach(id => byId(id).addEventListener("change", () => {
      updateCounterMode();
      updatePaperWidth();
      persistPosSettings().catch(error =>
        notify("POS Settings সংরক্ষণ হয়নি: " + error.message, "error"));
      if (typeof renderCart === "function") renderCart();
    }));
    initOfflineDraftBilling();
    updateHeldStatus();
  };

  window.holdPosBill = async function () {
    if (!cart.length) {
      notify("Cart-এ পণ্য যোগ করুন।", "error");
      return;
    }
    const held = shopDetails.posHeldBills || [];
    const bill = {
      id: "HOLD-" + Date.now(),
      cart: cart.map(item => ({ ...item })),
      customerName: byId("customerName").value,
      customerMobile: byId("customerMobile").value,
      billDiscountType: byId("billDiscountType").value,
      billLevelDiscount: byId("billLevelDiscount").value,
      gstRate: byId("gstRate").value,
      counter: byId("posCounter").value,
      counterMode: byId("posCounterMode").value,
      gstMode: byId("posGstMode").value,
      taxMode: byId("posTaxMode").value,
      supplyType: byId("posSupplyType").value,
      paymentMethod: byId("posPayment").value,
      paperWidth: byId("posPaperWidth").value,
      received: byId("posReceived").value,
      heldAt: new Date().toISOString()
    };
    shopDetails.posHeldBills = [...held, bill];
    try {
      await saveData("shopDetails", shopDetails);
      cart = [];
      renderCart();
      byId("customerName").value = "";
      byId("customerMobile").value = "";
      byId("posReceived").value = "";
      updateHeldStatus();
      notify("Bill Hold করা হয়েছে।");
    } catch (error) {
      shopDetails.posHeldBills = held;
      notify("Bill Hold করা যায়নি: " + error.message, "error");
    }
  };

  window.resumePosBill = async function () {
    const held = shopDetails.posHeldBills || [];
    if (!held.length) {
      notify("কোনো Held Bill নেই।", "error");
      return;
    }
    if (cart.length && !await askConfirm("বর্তমান Cart বাদ দিয়ে Held Bill Resume করবেন?")) return;

    const bill = held[held.length - 1];
    const previousCart = cart;
    cart = (bill.cart || []).map(item => ({ ...item }));
    byId("customerName").value = bill.customerName || "";
    byId("customerMobile").value = bill.customerMobile || "";
    byId("billDiscountType").value = bill.billDiscountType || "amount";
    byId("billLevelDiscount").value = bill.billLevelDiscount || 0;
    byId("gstRate").value = bill.gstRate || 0;
    byId("posCounter").value = bill.counter || "Counter 1";
    byId("posCounterMode").value = bill.counterMode || "multi";
    byId("posGstMode").value = bill.gstMode || "gst";
    byId("posTaxMode").value = bill.taxMode || "exclusive";
    byId("posSupplyType").value = bill.supplyType || "intra";
    byId("posPayment").value = bill.paymentMethod || "Cash";
    byId("posPaperWidth").value = bill.paperWidth || "80";
    byId("posReceived").value = bill.received || "";
    shopDetails.posHeldBills = held.slice(0, -1);
    try {
      await saveData("shopDetails", shopDetails);
      updateCounterMode();
      updatePaperWidth();
      renderCart();
      updateHeldStatus();
      notify("Held Bill Resume হয়েছে।");
    } catch (error) {
      cart = previousCart;
      shopDetails.posHeldBills = held;
      notify("Held Bill Resume করা যায়নি: " + error.message, "error");
    }
  };

  function renderHeldBillsManager() {
    const status = byId("posHeldStatus");
    if (!status) return;
    let panel = byId("csHeldBillsManager");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "csHeldBillsManager";
      panel.className = "cs-held-manager";
      panel.style.cssText = "margin-top:10px;padding:10px;border:1px solid #dbe3ee;border-radius:9px;";
      status.insertAdjacentElement("afterend", panel);
    }
    const held = Array.isArray(shopDetails.posHeldBills) ? shopDetails.posHeldBills : [];
    panel.replaceChildren();
    if (held.length < 2) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    const heading = document.createElement("strong");
    heading.textContent = "Merge held bills";
    panel.appendChild(heading);
    const help = document.createElement("p");
    help.className = "muted";
    help.textContent = "Select at least two held bills to combine their cart items into one held bill.";
    panel.appendChild(help);
    held.forEach((bill, index) => {
      const label = document.createElement("label");
      label.style.cssText = "display:flex;align-items:center;gap:8px;padding:6px 0;font-weight:normal;";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = String(bill.id || index);
      input.dataset.heldIndex = String(index);
      input.style.width = "auto";
      const detail = document.createElement("span");
      const itemCount = (bill.cart || []).reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
      detail.textContent = (bill.customerName || "Walk-in") + " · " + itemCount + " item(s) · " + new Date(bill.heldAt || Date.now()).toLocaleString();
      label.append(input, detail);
      panel.appendChild(label);
    });
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-light";
    button.textContent = "Merge Selected Bills";
    button.addEventListener("click", window.mergePosHeldBills);
    panel.appendChild(button);
  }

  window.mergePosHeldBills = async function () {
    const panel = byId("csHeldBillsManager");
    const selected = panel
      ? Array.from(panel.querySelectorAll('input[type="checkbox"]:checked'))
          .map(input => Number(input.dataset.heldIndex))
          .filter(Number.isInteger)
      : [];
    if (selected.length < 2) {
      notify("Merge করার জন্য কমপক্ষে ২টি Held Bill নির্বাচন করুন।", "error");
      return;
    }
    const held = Array.isArray(shopDetails.posHeldBills) ? shopDetails.posHeldBills : [];
    if (selected.some(index => !held[index])) {
      notify("Held Bill list বদলে গেছে। আবার নির্বাচন করুন।", "error");
      return;
    }
    const chosen = selected.map(index => held[index]);
    const base = { ...chosen[0], cart: [] };
    const mergedItems = new Map();
    chosen.forEach(bill => {
      (bill.cart || []).forEach(item => {
        const key = String(item.productId || item.name || "");
        const existing = mergedItems.get(key);
        if (existing) {
          existing.qty = (Number(existing.qty) || 0) + (Number(item.qty) || 0);
          existing.discountAmount = (Number(existing.discountAmount) || 0) + (Number(item.discountAmount) || 0);
          existing.total = (Number(existing.price) || 0) * existing.qty - existing.discountAmount;
        } else {
          mergedItems.set(key, { ...item });
        }
      });
    });
    base.id = "HOLD-MERGED-" + Date.now();
    base.cart = Array.from(mergedItems.values());
    base.heldAt = new Date().toISOString();
    base.mergedFrom = chosen.map(bill => bill.id).filter(Boolean);
    const selectedSet = new Set(selected);
    const nextHeld = held.filter((_, index) => !selectedSet.has(index));
    nextHeld.push(base);
    try {
      shopDetails.posHeldBills = nextHeld;
      await saveData("shopDetails", shopDetails);
      updateHeldStatus();
      notify("Selected held bills merged successfully.");
    } catch (error) {
      shopDetails.posHeldBills = held;
      updateHeldStatus();
      notify("Held bills merge failed: " + (error.message || "Save error"), "error");
    }
  };


  // Keep an in-progress POS cart on this device so a brief network loss or
  // accidental reload does not discard the draft. This is not a completed sale:
  // stock and Firebase records are changed only by the existing online bill flow.
  const OFFLINE_DRAFT_PREFIX = "counterstock:billing-draft:v1:";
  // Billing drafts may contain customer contact details; expire abandoned
  // device-local copies after seven days instead of retaining them indefinitely.
  const OFFLINE_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  function billingDraftKey() {
    const uid = window.authIdentity && window.authIdentity.uid;
    return uid ? OFFLINE_DRAFT_PREFIX + uid : null;
  }

  function billingDraftFields() {
    const ids = [
      "customerName", "customerMobile", "billDiscountType", "billLevelDiscount",
      "gstRate", "posCounter", "posCounterMode", "posGstMode", "posTaxMode",
      "posSupplyType", "posPayment", "posPaperWidth", "posReceived"
    ];
    const fields = {};
    ids.forEach(id => {
      const element = byId(id);
      if (element) fields[id] = element.value;
    });
    return fields;
  }

  function saveBillingDraft() {
    const key = billingDraftKey();
    if (!key) return;
    const fields = billingDraftFields();
    const hasCart = Array.isArray(cart) && cart.length > 0;
    const hasFields = ["customerName", "customerMobile"].some(id =>
      String(fields[id] || "").trim() !== ""
    ) || ["billLevelDiscount", "gstRate", "posReceived"].some(id =>
      Number(fields[id]) > 0
    );
    if (!hasCart && !hasFields) {
      try { localStorage.removeItem(key); } catch (error) {
        console.warn("Could not clear local billing draft", error);
      }
      updateOfflineDraftStatus();
      return;
    }
    const draft = {
      version: 1,
      savedAt: new Date().toISOString(),
      cart: cart.map(item => ({ ...item })),
      fields
    };
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch (error) {
      console.warn("Could not save local billing draft", error);
      notify("এই ডিভাইসে Billing Draft সংরক্ষণ করা যায়নি।", "error");
    }
    updateOfflineDraftStatus();
  }

  function restoreBillingDraft() {
    const key = billingDraftKey();
    if (!key || cart.length) return;
    let draft;
    try {
      draft = JSON.parse(localStorage.getItem(key) || "null");
    } catch (error) {
      console.warn("Invalid local billing draft", error);
      return;
    }
    if (!draft || draft.version !== 1 || !Array.isArray(draft.cart)) {
      try { localStorage.removeItem(key); } catch (_) {}
      return;
    }
    const savedAt = Date.parse(draft.savedAt || "");
    if (!Number.isFinite(savedAt) || savedAt > Date.now() + 5 * 60 * 1000 ||
        Date.now() - savedAt > OFFLINE_DRAFT_MAX_AGE_MS) {
      try { localStorage.removeItem(key); } catch (_) {}
      return;
    }
    cart = draft.cart
      .filter(item => item && typeof item === "object" &&
        typeof item.productId === "string" && item.productId.length <= 200 &&
        Number.isFinite(Number(item.qty)) && Number(item.qty) > 0 &&
        Number(item.qty) <= 1000000 &&
        Number.isFinite(Number(item.price)) && Number(item.price) >= 0)
      .map(item => ({ ...item, qty: Number(item.qty), price: Number(item.price) }));
    const allowedFields = new Set([
      "customerName", "customerMobile", "billDiscountType", "billLevelDiscount",
      "gstRate", "posCounter", "posCounterMode", "posGstMode", "posTaxMode",
      "posSupplyType", "posPayment", "posPaperWidth", "posReceived"
    ]);
    const fields = draft.fields && typeof draft.fields === "object" ? draft.fields : {};
    Object.entries(fields).forEach(([id, value]) => {
      const element = allowedFields.has(id) ? byId(id) : null;
      if (element && typeof value === "string" && value.length <= 500) element.value = value;
    });
    updateCounterMode();
    updatePaperWidth();
    renderCart();
    if (cart.length) {
      notify("আগের Billing Draft এই ডিভাইস থেকে ফিরিয়ে আনা হয়েছে।");
    }
  }

  function updateOfflineDraftStatus() {
    const status = byId("csOfflineDraftStatus");
    if (!status) return;
    const key = billingDraftKey();
    let hasDraft = false;
    try {
      const saved = key && JSON.parse(localStorage.getItem(key) || "null");
      hasDraft = !!(saved && ((Array.isArray(saved.cart) && saved.cart.length) ||
        (saved.fields && typeof saved.fields === "object" &&
          Object.values(saved.fields).some(value => String(value || "").trim() !== ""))));
    } catch (_) {}
    status.textContent = navigator.onLine
      ? (hasDraft
        ? "Online · Cart draft auto-saved on this device. Final billing still needs Firebase connection."
        : "Online · Billing draft auto-save is ready.")
      : "Offline · Cart draft is auto-saved on this device. Do not treat it as a completed sale.";
    status.dataset.offline = navigator.onLine ? "false" : "true";
    const discardButton = byId("csDiscardOfflineDraftButton");
    if (discardButton) discardButton.hidden = !hasDraft;
  }

  function discardBillingDraft() {
    const key = billingDraftKey();
    if (!key) return;
    try {
      localStorage.removeItem(key);
      updateOfflineDraftStatus();
      notify("Saved Billing Draft এই ডিভাইস থেকে মুছে ফেলা হয়েছে।");
    } catch (error) {
      console.warn("Could not discard local billing draft", error);
      notify("Saved Billing Draft মুছে ফেলা যায়নি।", "error");
    }
  }

  function initOfflineDraftBilling() {
    const billing = byId("billing");
    if (billing && !byId("csOfflineDraftStatus")) {
      const status = document.createElement("div");
      status.id = "csOfflineDraftStatus";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      status.style.cssText = "margin:0 0 12px;padding:10px 12px;border:1px solid #c4b5fd;border-radius:10px;background:#f5f0ff;color:#4520a9;font-size:13px;font-weight:600;";
      billing.insertBefore(status, billing.firstChild);
    }
    if (billing && !byId("csDiscardOfflineDraftButton")) {
      const discardButton = document.createElement("button");
      discardButton.id = "csDiscardOfflineDraftButton";
      discardButton.type = "button";
      discardButton.className = "btn btn-light";
      discardButton.textContent = "Discard saved draft";
      discardButton.hidden = true;
      discardButton.style.cssText = "margin:0 0 12px;";
      discardButton.addEventListener("click", () => {
        if (window.confirm("এই ডিভাইসে সংরক্ষিত Billing Draft মুছে ফেলবেন?")) {
          discardBillingDraft();
        }
      });
      const status = byId("csOfflineDraftStatus");
      if (status) status.insertAdjacentElement("afterend", discardButton);
    }
    ["customerName", "customerMobile", "billDiscountType", "billLevelDiscount",
      "gstRate", "posCounter", "posCounterMode", "posGstMode", "posTaxMode",
      "posSupplyType", "posPayment", "posPaperWidth", "posReceived"
    ].forEach(id => {
      const element = byId(id);
      if (element && !element.dataset.csDraftBound) {
        element.dataset.csDraftBound = "true";
        element.addEventListener("input", saveBillingDraft);
        element.addEventListener("change", saveBillingDraft);
      }
    });
    window.addEventListener("online", updateOfflineDraftStatus);
    window.addEventListener("offline", updateOfflineDraftStatus);
    restoreBillingDraft();
    updateOfflineDraftStatus();
  }

  const originalRenderCartForDraft = window.renderCart;
  if (typeof originalRenderCartForDraft === "function") {
    window.renderCart = function () {
      const result = originalRenderCartForDraft.apply(this, arguments);
      saveBillingDraft();
      return result;
    };
  }

})();