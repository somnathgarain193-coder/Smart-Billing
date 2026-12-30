(function () {
"use strict";
const $ = id => document.getElementById(id);
const PREF_KEY = "counterstock.dashboard.widgets.v1";
const state = { range:"30", start:"", end:"" };
const defaults = { summary:true, chart:true, recent:true };
let preferences = { ...defaults };
try { const saved=JSON.parse(localStorage.getItem(PREF_KEY)||"null"); if(saved&&typeof saved==="object") preferences={...defaults,...saved}; } catch (_) {}

function safeDate(value) {
  if(value===null||value===undefined||value==="") return null;
  if(typeof value==="string" && /^\\d{4}-\\d{2}-\\d{2}$/.test(value)) {
    const parts=value.split("-").map(Number);
    const localDate=new Date(parts[0],parts[1]-1,parts[2],12,0,0,0);
    return Number.isNaN(localDate.getTime())?null:localDate;
  }
  const d=new Date(value); return Number.isNaN(d.getTime())?null:d;
}
function dateKey(d) { return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function money(v) { return "₹"+(Number(v)||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}); }
function esc(v) { return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function getData() { try { return typeof window.getCounterStockDashboardData==="function"?window.getCounterStockDashboardData():{}; } catch(e) { console.error(e); return {}; } }
function getRange() {
  const now=new Date(), end=new Date(now.getFullYear(),now.getMonth(),now.getDate(),23,59,59,999);
  if(state.range==="custom") {
    const start=state.start?new Date(state.start+"T00:00:00"):null;
    const customEnd=state.end?new Date(state.end+"T23:59:59"):null;
    return {start:start,end:customEnd,valid:!!(start&&customEnd&&start<=customEnd)};
  }
  const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  start.setDate(start.getDate()-(Number(state.range)||30)+1);
  return {start:start,end:end,valid:true};
}
function inRange(item,r) {
  const d=safeDate(item.date||item.createdAt||item.timestamp);
  return !!(d&&r.valid&&d>=r.start&&d<=r.end);
}
function purchaseAmount(x) { return Number(x.grandTotal??x.total??x.amount??x.purchaseTotal??0)||0; }

function insertUI() {
  const dashboard=$("reports");
  if(!dashboard||$("csDashboardEnhancements")) return;
  const panel=document.createElement("section");
  panel.id="csDashboardEnhancements"; panel.className="card";
  panel.innerHTML=
    '<div class="cs-dash-head"><div><h3>Dashboard Insights</h3><p class="cs-dash-muted">Filter sales, purchases and expenses by date.</p></div><button type="button" class="btn btn-light" id="csDashCustomize" aria-expanded="false">Customize</button></div>'+
    '<div class="cs-dash-filters"><label for="csDashRange">Date range</label><select id="csDashRange"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option><option value="custom">Custom range</option></select><div id="csDashCustomDates" hidden><label for="csDashStart">From</label><input type="date" id="csDashStart"><label for="csDashEnd">To</label><input type="date" id="csDashEnd"></div></div>'+
    '<div id="csDashCustomizePanel" class="cs-dash-custom" hidden><strong>Show dashboard widgets</strong><label><input type="checkbox" data-widget="summary"> Summary cards</label><label><input type="checkbox" data-widget="chart"> Sales trend chart</label><label><input type="checkbox" data-widget="recent"> Recent transactions</label></div>'+
    '<div id="csDashSummary" class="cs-dash-summary"><div><span>Sales</span><strong id="csDashSalesTotal">₹0.00</strong></div><div><span>Purchases</span><strong id="csDashPurchaseTotal">₹0.00</strong></div><div><span>Expenses</span><strong id="csDashExpenseTotal">₹0.00</strong></div><div><span>Net after purchases & expenses*</span><strong id="csDashNetTotal">₹0.00</strong></div></div>'+
    '<div id="csDashChartWrap" class="cs-dash-chart-wrap"><h4>Sales trend</h4><canvas id="csDashSalesChart" height="180" aria-label="Sales trend chart"></canvas></div>'+
    '<div id="csDashRecentWrap" class="cs-dash-recent"><h4>Recent transactions</h4><div id="csDashRecentList"><p class="cs-dash-muted">No transactions in this date range.</p></div></div>'+
    '<p class="cs-dash-footnote">*Indicative amount: sales minus recorded purchases and expenses. It is not an audited accounting profit.</p>';
  const title=dashboard.querySelector(".cs-page-heading");
  if(title&&title.nextSibling) dashboard.insertBefore(panel,title.nextSibling); else dashboard.prepend(panel);

  const style=document.createElement("style");
  style.textContent=
    '#csDashboardEnhancements{margin-top:12px}'+
    '#csDashboardEnhancements .cs-dash-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}'+
    '#csDashboardEnhancements .cs-dash-head h3{margin:0 0 4px}'+
    '#csDashboardEnhancements .cs-dash-muted,#csDashboardEnhancements .cs-dash-footnote{color:#64748b;font-size:12px}'+
    '#csDashboardEnhancements .cs-dash-filters{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:14px}'+
    '#csDashboardEnhancements .cs-dash-filters label{font-size:12px}'+
    '#csDashboardEnhancements .cs-dash-filters select{width:auto;min-width:145px}'+
    '#csDashCustomDates{display:flex;align-items:center;gap:7px;flex-wrap:wrap}'+
    '#csDashCustomDates input{width:auto;min-width:135px}'+
    '#csDashboardEnhancements .cs-dash-custom{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;margin-top:12px;background:#f1f5f9;border-radius:8px}'+
    '#csDashboardEnhancements .cs-dash-custom label{display:flex;align-items:center;gap:5px;font-weight:normal}'+
    '#csDashboardEnhancements .cs-dash-custom input{width:auto}'+
    '#csDashboardEnhancements .cs-dash-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:14px}'+
    '#csDashboardEnhancements .cs-dash-summary>div{min-width:0;background:#f1f5f9;border-radius:8px;padding:12px}'+
    '#csDashboardEnhancements .cs-dash-summary span{display:block;color:#64748b;font-size:11px;margin-bottom:6px}'+
    '#csDashboardEnhancements .cs-dash-summary strong{display:block;color:#173b67;font-size:16px;overflow-wrap:anywhere}'+
    '#csDashboardEnhancements .cs-dash-chart-wrap,#csDashboardEnhancements .cs-dash-recent{margin-top:18px}'+
    '#csDashboardEnhancements h4{color:#173b67;margin-bottom:8px}'+
    '#csDashSalesChart{width:100%;height:180px;display:block}'+
    '#csDashRecentList{display:grid;gap:7px}'+
    '#csDashRecentList .cs-dash-row{display:flex;justify-content:space-between;gap:10px;padding:9px;background:#f8fafc;border-radius:7px;font-size:12px}'+
    '#csDashboardEnhancements .cs-dash-footnote{margin-top:12px}'+
    '@media(max-width:700px){#csDashboardEnhancements .cs-dash-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}'+
    '@media(max-width:380px){#csDashboardEnhancements .cs-dash-summary strong{font-size:14px}}';
  document.head.appendChild(style);

  $("csDashRange").value=state.range;
  $("csDashRange").addEventListener("change",e=>{state.range=e.target.value;$("csDashCustomDates").hidden=state.range!=="custom";render();});
  $("csDashStart").addEventListener("change",e=>{state.start=e.target.value;render();});
  $("csDashEnd").addEventListener("change",e=>{state.end=e.target.value;render();});
  $("csDashCustomize").addEventListener("click",()=>{const box=$("csDashCustomizePanel");box.hidden=!box.hidden;$("csDashCustomize").setAttribute("aria-expanded",String(!box.hidden));});
  panel.querySelectorAll("[data-widget]").forEach(input=>{
    input.checked=preferences[input.dataset.widget]!==false;
    input.addEventListener("change",()=>{preferences[input.dataset.widget]=input.checked;try{localStorage.setItem(PREF_KEY,JSON.stringify(preferences));}catch(_){}applyVisibility();});
  });
  applyVisibility();
}
function applyVisibility() {
  if(!$("csDashSummary")) return;
  $("csDashSummary").hidden=!preferences.summary;
  $("csDashChartWrap").hidden=!preferences.chart;
  $("csDashRecentWrap").hidden=!preferences.recent;
  document.querySelectorAll("#csDashCustomizePanel [data-widget]").forEach(input=>input.checked=preferences[input.dataset.widget]!==false);
}
function drawChart(sales,r) {
  const canvas=$("csDashSalesChart");
  if(!canvas||$("csDashChartWrap").hidden) return;
  const ctx=canvas.getContext("2d"),width=Math.max(280,canvas.clientWidth||300),height=180,ratio=Math.max(1,window.devicePixelRatio||1);
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  const span=Math.max(1,Math.ceil((r.end-r.start)/86400000)+1),count=Math.min(14,span),buckets=Array.from({length:count},()=>0);
  sales.forEach(item=>{const d=safeDate(item.date);if(!d)return;const idx=Math.min(count-1,Math.floor((d-r.start)/86400000/Math.max(1,span/count)));if(idx>=0)buckets[idx]+=Number(item.grandTotal)||0;});
  const max=Math.max(1,...buckets),left=8,right=width-8,top=12,bottom=height-25,slot=(right-left)/count;
  ctx.strokeStyle="#cbd5e1";ctx.beginPath();ctx.moveTo(left,bottom);ctx.lineTo(right,bottom);ctx.stroke();
  buckets.forEach((v,i)=>{const bw=Math.max(4,slot*.58),bh=v/max*(bottom-top),x=left+i*slot+(slot-bw)/2;ctx.fillStyle="#2563eb";ctx.fillRect(x,bottom-bh,bw,Math.max(1,bh));});
  ctx.fillStyle="#475569";ctx.font="10px Arial";ctx.textAlign="left";ctx.fillText(money(max),left,10);ctx.textAlign="right";ctx.fillText(dateKey(r.start),right,height-6);
}
function render() {
  if(!$("csDashboardEnhancements"))return;
  const data=getData(),salesAll=Array.isArray(data.salesHistory)?data.salesHistory:[],purchasesAll=Array.isArray(data.csPurchases)?data.csPurchases:[],expensesAll=Array.isArray(data.csExpenses)?data.csExpenses:[];
  const range=getRange();
  if(!range.valid){$("csDashRecentList").innerHTML='<p class="cs-dash-muted">Choose a valid date range.</p>';return;}
  const sales=salesAll.filter(x=>inRange(x,range)),purchases=purchasesAll.filter(x=>inRange(x,range)),expenses=expensesAll.filter(x=>inRange(x,range));
  const st=sales.reduce((n,x)=>n+(Number(x.grandTotal)||0),0),pt=purchases.reduce((n,x)=>n+purchaseAmount(x),0),et=expenses.reduce((n,x)=>n+(Number(x.amount)||0),0);
  $("csDashSalesTotal").textContent=money(st);$("csDashPurchaseTotal").textContent=money(pt);$("csDashExpenseTotal").textContent=money(et);$("csDashNetTotal").textContent=money(st-pt-et);
  const rows=[
    ...sales.map(x=>({date:safeDate(x.date),title:"Sale "+(x.id||""),amount:Number(x.grandTotal)||0,type:"Sale"})),
    ...purchases.map(x=>({date:safeDate(x.date||x.createdAt),title:"Purchase "+(x.id||""),amount:purchaseAmount(x),type:"Purchase"})),
    ...expenses.map(x=>({date:safeDate(x.date),title:x.title||"Expense",amount:Number(x.amount)||0,type:"Expense"}))
  ].filter(x=>x.date).sort((a,b)=>b.date-a.date).slice(0,8);
  $("csDashRecentList").innerHTML=rows.length?rows.map(x=>'<div class="cs-dash-row"><span><strong>'+esc(x.type)+'</strong> · '+esc(x.title)+'<br><small>'+esc(x.date.toLocaleString())+'</small></span><strong>'+(x.type==="Sale"?"+":"−")+money(x.amount)+'</strong></div>').join(""):'<p class="cs-dash-muted">No transactions in this date range.</p>';
  drawChart(sales,range);applyVisibility();
}
function init() {
  insertUI();
  const original=window.showPage;
  if(typeof original==="function"&&!original.__csReportsEnhanced){
    const enhanced=function(pageId){const result=original.apply(this,arguments);if(pageId==="reports")render();return result;};
    enhanced.__csReportsEnhanced=true;window.showPage=enhanced;
  }
  window.addEventListener("resize",()=>{if($("reports")?.classList.contains("active"))render();});
  window.addEventListener("counterstock-data-refreshed",render);
  render();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();