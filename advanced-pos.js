(function(){
"use strict";
const $=id=>document.getElementById(id);
let initialized=false;
function cfg(){return shopDetails.posConfig||{}}
async function saveCfg(){
 if(!window.isUserAuthenticated)return;
 shopDetails.posConfig={...cfg(),gstMode:$("posGstMode").value,taxMode:$("posTaxMode").value,supplyType:$("posSupplyType").value,counterMode:$("posCounterMode").value,lastCounter:$("posCounter").value,paymentMethod:$("posPayment").value,paperWidth:$("posPaperWidth").value};
 await saveData("shopDetails",shopDetails);
}
function heldStatus(){
 const n=(shopDetails.posHeldBills||[]).length;
 if($("posHeldStatus"))$("posHeldStatus").textContent=n+"টি Bill Hold করা আছে।";
}
function init(){
 if(initialized||!$("posGstMode"))return;
 initialized=true;
 const c=cfg();
 const values={posGstMode:c.gstMode,posTaxMode:c.taxMode,posSupplyType:c.supplyType,posCounterMode:c.counterMode,posCounter:c.lastCounter,posPayment:c.paymentMethod,posPaperWidth:c.paperWidth};
 Object.entries(values).forEach(([id,value])=>{if(value&&$(id))$(id).value=value});
 function applyCounterMode(){$("posCounter").disabled=$("posCounterMode").value==="single";}
 function applyPaperWidth(){document.body.dataset.posPaperWidth=$("posPaperWidth").value||"80";}
 applyCounterMode();applyPaperWidth();
 ["posGstMode","posTaxMode","posSupplyType","posCounter","posPayment","posCounterMode","posPaperWidth"].forEach(id=>$(id).addEventListener("change",()=>{
  applyCounterMode();applyPaperWidth();saveCfg().catch(err=>notify("POS settings save হয়নি: "+err.message,"error"));
  if(typeof renderCart==="function")renderCart();
 }));
 window.cartTotals=function(){
  const gross=cart.reduce((s,x)=>s+(Number(x.price)||0)*(Number(x.qty)||0),0);
  const itemDiscount=cart.reduce((s,x)=>s+(Number(x.discountAmount)||0),0);
  const afterItem=Math.max(0,gross-itemDiscount),v=Math.max(0,Number($("billLevelDiscount").value)||0);
  const billDiscount=$("billDiscountType").value==="percent"?Math.min(afterItem,afterItem*v/100):Math.min(afterItem,v);
  const net=Math.max(0,afterItem-billDiscount),enabled=$("posGstMode").value==="gst";
  const rate=enabled?Math.max(0,Number($("gstRate").value)||0):0;
  const inclusive=enabled&&$("posTaxMode").value==="inclusive";
  const gst=inclusive?net-net/(1+rate/100):net*rate/100;
  const subtotal=inclusive?net-gst:net;
  return{gross,itemDiscount,billDiscount,subtotal,gst,grandTotal:inclusive?net:net+gst};
 };
 const oldGenerate=window.generateBill;
 window.generateBill=async function(){
  const t=window.cartTotals(),raw=$("posReceived").value;
  const method=$("posPayment").value;
  const received=raw===""?t.grandTotal:Math.max(0,Number(raw)||0);
  if(method!=="Credit"&&received+0.001<t.grandTotal){
   notify("প্রাপ্ত টাকা Grand Total-এর কম। Credit অথবা Partial Payment নির্বাচন করুন।","error");return;
  }
  if(method==="Partial Payment"&&received<=0){notify("প্রাপ্ত টাকার পরিমাণ লিখুন।","error");return;}
  await oldGenerate();
  if(!currentInvoice)return;
  const inv=currentInvoice;
  inv.gstMode=$("posGstMode").value;inv.taxMode=$("posTaxMode").value;
  inv.supplyType=$("posSupplyType").value;
  inv.counter=$("posCounterMode").value==="single"?"Counter 1":$("posCounter").value;
  inv.counterMode=$("posCounterMode").value;inv.paymentMethod=method;
  inv.amountPaid=method==="Credit"?0:Math.min(received,Number(inv.grandTotal)||0);
  inv.balanceDue=Math.max(0,(Number(inv.grandTotal)||0)-inv.amountPaid);
  inv.change=method==="Credit"?0:Math.max(0,received-(Number(inv.grandTotal)||0));
  inv.taxBreakup=inv.gstMode==="gst"?($("posSupplyType").value==="inter"?{igst:Number(inv.gst)||0}:{cgst:(Number(inv.gst)||0)/2,sgst:(Number(inv.gst)||0)/2}):{};
  const i=salesHistory.findIndex(x=>x.id===inv.id);
  if(i>=0)salesHistory[i]={...inv};
  await saveData("salesHistory",salesHistory);
  renderInvoice(inv);$("posReceived").value="";
  saveCfg().catch(err=>console.warn("POS config save failed",err));
 };
 const oldInvoice=window.renderInvoice;
 window.renderInvoice=function(inv){
  oldInvoice(inv);if(!inv)return;
  const lines=[];
  if(inv.counter)lines.push("Counter: "+inv.counter);
  if(inv.paymentMethod)lines.push("Payment: "+inv.paymentMethod);
  if(inv.amountPaid!==undefined)lines.push("Paid: ₹"+Number(inv.amountPaid).toFixed(2));
  if(inv.balanceDue>0)lines.push("Due: ₹"+Number(inv.balanceDue).toFixed(2));
  if(inv.change>0)lines.push("Change: ₹"+Number(inv.change).toFixed(2));
  if(inv.taxBreakup?.igst>0)lines.push("IGST: ₹"+Number(inv.taxBreakup.igst).toFixed(2));
  if(inv.taxBreakup?.cgst!==undefined)lines.push("CGST: ₹"+Number(inv.taxBreakup.cgst).toFixed(2),"SGST: ₹"+Number(inv.taxBreakup.sgst).toFixed(2));
  if(lines.length)$("invoiceTotals").insertAdjacentHTML("beforeend","<p>"+lines.map(escapeHTML).join("</p><p>")+"</p>");
 };
 heldStatus();
}
window.holdPosBill=async function(){
 if(!cart.length){notify("Cart-এ পণ্য যোগ করুন।","error");return;}
 shopDetails.posHeldBills=shopDetails.posHeldBills||[];
 shopDetails.posHeldBills.push({id:"HOLD-"+Date.now(),cart:cart.map(x=>({...x})),customerName:$("customerName").value,customerMobile:$("customerMobile").value,billDiscountType:$("billDiscountType").value,billLevelDiscount:$("billLevelDiscount").value,gstRate:$("gstRate").value,counter:$("posCounter").value,gstMode:$("posGstMode").value,taxMode:$("posTaxMode").value,supplyType:$("posSupplyType").value,paymentMethod:$("posPayment").value,paperWidth:$("posPaperWidth").value,received:$("posReceived").value,heldAt:new Date().toISOString()});
 cart=[];renderCart();$("customerName").value="";$("customerMobile").value="";$("posReceived").value="";
 await saveData("shopDetails",shopDetails);heldStatus();notify("Bill Hold করা হয়েছে।");
};
window.resumePosBill=async function(){
 const a=shopDetails.posHeldBills||[];
 if(!a.length){notify("কোনো Held Bill নেই।","error");return;}
 const b=a[a.length-1];cart=b.cart||[];
 $("customerName").value=b.customerName||"";$("customerMobile").value=b.customerMobile||"";
 $("billDiscountType").value=b.billDiscountType||"amount";$("billLevelDiscount").value=b.billLevelDiscount||0;
 $("gstRate").value=b.gstRate||0;
 if(b.counter)$("posCounter").value=b.counter;
 if(b.gstMode)$("posGstMode").value=b.gstMode;
 if(b.taxMode)$("posTaxMode").value=b.taxMode;
 if(b.supplyType)$("posSupplyType").value=b.supplyType;
 if(b.paymentMethod)$("posPayment").value=b.paymentMethod;
 if(b.paperWidth)$("posPaperWidth").value=b.paperWidth;
 $("posReceived").value=b.received||"";
 a.pop();document.body.dataset.posPaperWidth=$("posPaperWidth").value||"80";
 await saveData("shopDetails",shopDetails);renderCart();heldStatus();notify("Held Bill Resume হয়েছে।");
};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();