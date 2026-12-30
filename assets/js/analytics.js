// Performance calculations
// MALEK TRD — centralized trading calculation engine
function isClosedTrade(trade){
  if(!trade)return false;
  const status=String(trade.status||"").toLowerCase();
  return status==="closed" || Boolean(trade.closed_at && trade.exit_price!==null && trade.exit_price!==undefined && trade.exit_price!=="");
}
function getClosedTrades(rows=trades){
  return (Array.isArray(rows)?rows:[]).filter(isClosedTrade);
}
function getTradeMetrics(rows=trades){
  const closed=getClosedTrades(rows);
  const wins=closed.filter(t=>Number(t.profit_loss)>0);
  const losses=closed.filter(t=>Number(t.profit_loss)<0);
  const flats=closed.length-wins.length-losses.length;
  const grossProfit=wins.reduce((sum,t)=>sum+Number(t.profit_loss||0),0);
  const grossLoss=Math.abs(losses.reduce((sum,t)=>sum+Number(t.profit_loss||0),0));
  const net=grossProfit-grossLoss;
  return {
    total:closed.length,wins:wins.length,losses:losses.length,flats,
    grossProfit,grossLoss,net,
    winRate:closed.length?wins.length/closed.length*100:0,
    profitFactor:grossLoss>0?grossProfit/grossLoss:(grossProfit>0?Infinity:0),
    averageWin:wins.length?grossProfit/wins.length:0,
    averageLoss:losses.length?grossLoss/losses.length:0,
    expectancy:closed.length?net/closed.length:0
  };
}
function getAccountMetrics(account,rows=trades,excludeTradeId=null){
  const accountTrades=(Array.isArray(rows)?rows:[]).filter(t=>t.account_id===account?.id);
  const closed=accountTrades.filter(isClosedTrade).filter(t=>t.id!==excludeTradeId);
  const metrics=getTradeMetrics(closed);
  const initial=Number(account?.initial_balance)||0;
  const net=metrics.net;
  const balanceAvailable=accountTransactionsLoaded===true;
  const movements=balanceAvailable?(Array.isArray(accountTransactions)?accountTransactions:[]).filter(t=>t.account_id===account?.id):[];
  const deposits=movements.filter(t=>t.transaction_type==="deposit").reduce((sum,t)=>sum+Number(t.amount||0),0);
  const withdrawals=movements.filter(t=>t.transaction_type==="withdrawal").reduce((sum,t)=>sum+Number(t.amount||0),0);
  return {
    ...metrics,
    openTrades:accountTrades.filter(t=>!isClosedTrade(t)).length,
    initialBalance:initial,
    deposits,withdrawals,
    currentBalance:balanceAvailable?initial+net+deposits-withdrawals:null,
    balanceAvailable,
    returnPercent:initial>0?net/initial*100:0
  };
}
function tradingMoney(value,currency="USD"){
  const amount=Number(value);
  if(!Number.isFinite(amount))return "—";
  try{return new Intl.NumberFormat(document.documentElement.lang==="en"?"en-US":"ar-SA-u-nu-latn",{style:"currency",currency,maximumFractionDigits:2}).format(amount)}
  catch(_){return amount.toFixed(2)+" "+currency}
}
function tradingPercent(value){
  return Number.isFinite(Number(value))?Number(value).toFixed(2)+"%":"—";
}

function dashboardDemoUsdAccounts(){
 return (Array.isArray(accounts)?accounts:[]).filter(account=>{
  const type=String(account.account_type||"").trim().toLowerCase();
  const currency=String(account.currency||"USD").trim().toUpperCase();
  return (type.includes("demo")||type.includes("تجريبي"))&&currency==="USD";
 });
}
function dashboardSelectedAccounts(){
 const eligible=dashboardDemoUsdAccounts();
 const selector=$("dashboardAccountFilter");
 const selected=selector?.value||"all";
 return selected==="all"?eligible:eligible.filter(account=>account.id===selected);
}
function dashboardPeriodRows(rows){
 const selector=$("dashboardPeriodFilter");
 const days=Number(selector?.value||0);
 if(!days)return rows;
 const cutoff=Date.now()-days*86400000;
 return rows.filter(trade=>{
  const stamp=new Date(trade.closed_at||trade.opened_at||trade.created_at||0).getTime();
  return Number.isFinite(stamp)&&stamp>=cutoff;
 });
}
function dashboardMoney(value){
 return tradingMoney(value,"USD");
}
function dashboardDrawdown(accountsInScope,rows){
 const ids=new Set(accountsInScope.map(account=>account.id));
 const events=getClosedTrades(rows).filter(t=>ids.has(t.account_id)).map(t=>({
  date:new Date(t.closed_at||t.opened_at||t.created_at||0).getTime(),
  value:Number(t.profit_loss)||0
 })).filter(event=>Number.isFinite(event.date)).sort((a,b)=>a.date-b.date);
 let equity=accountsInScope.reduce((sum,account)=>sum+(Number(account.initial_balance)||0),0);
 let peak=equity,maxAmount=0,maxPercent=0;
 for(const event of events){
  equity+=event.value;
  peak=Math.max(peak,equity);
  const amount=Math.max(0,peak-equity);
  maxAmount=Math.max(maxAmount,amount);
  if(peak>0)maxPercent=Math.max(maxPercent,amount/peak*100);
 }
 return {amount:maxAmount,percent:maxPercent};
}
function refreshDashboardAccountOptions(){
 const selector=$("dashboardAccountFilter");
 if(!selector)return;
 const previous=selector.value||"all";
 const eligible=dashboardDemoUsdAccounts();
 selector.replaceChildren();
 const all=document.createElement("option");
 all.value="all";
 all.textContent="جميع الحسابات التجريبية";
 selector.appendChild(all);
 eligible.forEach(account=>{
  const option=document.createElement("option");
  option.value=account.id;
  option.textContent=account.account_name||account.broker||"حساب تداول";
  selector.appendChild(option);
 });
 selector.value=eligible.some(account=>account.id===previous)?previous:"all";
}
function updateDashboard(){
 refreshDashboardAccountOptions();
 const scopedAccounts=dashboardSelectedAccounts();
 const accountIds=new Set(scopedAccounts.map(account=>account.id));
 const scopedRows=(Array.isArray(trades)?trades:[]).filter(trade=>accountIds.has(trade.account_id));
 const allClosed=getClosedTrades(scopedRows);
 const periodClosed=dashboardPeriodRows(allClosed);
 const metrics=getTradeMetrics(periodClosed);
 const allMetrics=getTradeMetrics(allClosed);
 const initialCapital=scopedAccounts.reduce((sum,account)=>sum+(Number(account.initial_balance)||0),0);
 const gains=allMetrics.grossProfit;
 const losses=allMetrics.grossLoss;
 const returnPercent=initialCapital>0?allMetrics.net/initialCapital*100:0;
 const transactions=(Array.isArray(accountTransactions)?accountTransactions:[]).filter(tx=>accountIds.has(tx.account_id));
 const deposits=transactions.filter(tx=>tx.transaction_type==="deposit").reduce((sum,tx)=>sum+Math.abs(Number(tx.amount)||0),0);
 const withdrawals=transactions.filter(tx=>tx.transaction_type==="withdrawal").reduce((sum,tx)=>sum+Math.abs(Number(tx.amount)||0),0);
 const balanceReady=accountTransactionsLoaded===true;
 const currentBalance=balanceReady?initialCapital+allMetrics.net+deposits-withdrawals:null;
 const drawdown=dashboardDrawdown(scopedAccounts,scopedRows);
 const setText=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 const setMoneyClass=(id,value)=>{const el=$(id);if(!el)return;el.classList.toggle("positive",value>0);el.classList.toggle("negative",value<0);el.classList.toggle("neutral",value===0);};
 setText("dashboardInitialCapital",dashboardMoney(initialCapital));
 setText("dashboardCurrentBalance",balanceReady?dashboardMoney(currentBalance):"—");
 setText("dashboardBalanceCaption",balanceReady?"يشمل نتائج التداول والإيداعات والسحوبات":"تعذر تأكيد سجل الحركات المالية");
 setText("totalProfit",dashboardMoney(metrics.net));
 setMoneyClass("totalProfit",metrics.net);
 setText("dashboardReturn",tradingPercent(returnPercent));
 setMoneyClass("dashboardReturn",returnPercent);
 setText("winRate",tradingPercent(metrics.winRate));
 setText("winRateDetail",metrics.wins+" صفقة");
 setText("lossRate",metrics.losses+" صفقة");
 setText("totalTrades",String(metrics.total));
 setText("profitFactor",losses>0?(metrics.grossProfit/losses).toFixed(2):(gains>0?"∞":"—"));
 setText("dashboardDrawdown",scopedAccounts.length?dashboardMoney(drawdown.amount):"—");
 setText("dashboardDrawdownCaption",scopedAccounts.length?tradingPercent(drawdown.percent)+" من رأس المال":"لا توجد حسابات تجريبية بالدولار");
 const status=$("dashboardDataStatus");
 if(status){
  if(!scopedAccounts.length)status.textContent="لا توجد حسابات Demo بعملة USD في قاعدة البيانات.";
  else if(!accountTransactionsLoaded)status.textContent="تم تحميل الحسابات والصفقات؛ بيانات الحركات المالية غير مكتملة.";
  else status.textContent=scopedAccounts.length+" حساب تجريبي · "+scopedRows.length+" صفقة مسجلة";
 }
 renderAnalyticsCharts(periodClosed);
 renderTradeTimePerformance(periodClosed);
 renderTradingScore(periodClosed,scopedAccounts);
 if(typeof renderCalendar==="function")renderCalendar();
}
document.addEventListener("DOMContentLoaded",()=>{
 $("dashboardAccountFilter")?.addEventListener("change",updateDashboard);
 $("dashboardPeriodFilter")?.addEventListener("change",updateDashboard);
},{once:true});

let equityChartInstance = null;
let outcomeChartInstance = null;
let tradeTimePerformanceChartInstance = null;
let tradingScoreChartInstance = null;
let analyticsEquityInstance = null;
let analyticsOutcomeInstance = null;

function dashboardChartTheme(){
 const light=document.documentElement.dataset.theme==="light";
 return light?{
  text:"#526b73",muted:"#71868c",grid:"rgba(37,75,82,.12)",tooltip:"#ffffff",tooltipText:"#193943",border:"#ffffff",
  green:"#079b75",greenFill:"rgba(7,155,117,.18)"
 }:{
  text:"#91aab5",muted:"#c5d5dd",grid:"rgba(145,170,181,.12)",tooltip:"#071923",tooltipText:"#d7e4e9",border:"#081923",
  green:"#00d6a0",greenFill:"rgba(0,214,160,.30)"
 };
}
function buildChartsForPair(equityCanvasId, outcomeCanvasId, prevEquity, prevOutcome, sourceRows=getClosedTrades()) {
  const chartTheme=dashboardChartTheme();
  const equityCanvas = document.getElementById(equityCanvasId);
  const outcomeCanvas = document.getElementById(outcomeCanvasId);

  if (!equityCanvas || !outcomeCanvas || typeof Chart === "undefined") {
    return { equity: prevEquity, outcome: prevOutcome };
  }

  if (prevEquity) {
    prevEquity.destroy();
  }
  if (prevOutcome) {
    prevOutcome.destroy();
  }

  const sortedTrades = getClosedTrades(sourceRows).slice().sort((a, b) => {
    const da = new Date(a.closed_at || a.created_at || 0).getTime();
    const dbTime = new Date(b.closed_at || b.created_at || 0).getTime();
    return da - dbTime;
  });

  let cumulative = 0;
  const equityValues = sortedTrades.length
    ? sortedTrades.map(trade => {
        cumulative += Number(trade.profit_loss || 0);
        return Number(cumulative.toFixed(2));
      })
    : [0];

  const equityLabels = sortedTrades.length
    ? sortedTrades.map((trade, index) => {
        const rawDate = trade.closed_at || trade.created_at;
        if (rawDate) {
          const date = new Date(rawDate);
          if (!isNaN(date.getTime())) {
            return date.toLocaleDateString("ar-SA-u-nu-latn", {
              day: "2-digit",
              month: "short"
            });
          }
        }
        return "صفقة " + (index + 1);
      })
    : ["البداية"];

  const completed=getClosedTrades(sourceRows);
  const winners = completed.filter(t => Number(t.profit_loss) > 0).length;
  const losers = completed.filter(t => Number(t.profit_loss) < 0).length;
  const breakeven = completed.filter(t => Number(t.profit_loss) === 0).length;
  const hasAnyOutcome = (winners + losers + breakeven) > 0;

  const ctx = equityCanvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 280);
  gradient.addColorStop(0, chartTheme.greenFill);
  gradient.addColorStop(1, "rgba(7,155,117,0)");

  const equityChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: equityLabels,
      datasets: [{
        label: "صافي الربح التراكمي",
        data: equityValues,
        borderColor: chartTheme.green,
        backgroundColor: gradient,
        fill: true,
        tension: 0.35,
        borderWidth: 3,
        pointRadius: sortedTrades.length > 25 ? 0 : 4,
        pointHoverRadius: 7,
        pointBackgroundColor: chartTheme.green
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      interaction: {
        intersect: false,
        mode: "index"
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: chartTheme.tooltip,
          titleColor: chartTheme.tooltipText,
          bodyColor: chartTheme.green,
          padding: 12,
          callbacks: {
            label: context =>
              " صافي النتيجة: " + Number(context.parsed.y).toFixed(2)
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: chartTheme.text }
        },
        y: {
          grid: { color: chartTheme.grid },
          ticks: { color: chartTheme.text }
        }
      }
    }
  });

  const outcomeChart = new Chart(outcomeCanvas, {
    type: "doughnut",
    data: {
      labels: hasAnyOutcome ? ["رابحة", "خاسرة", "متعادلة"] : ["لا توجد صفقات بعد"],
      datasets: [{
        data: hasAnyOutcome ? [winners, losers, breakeven] : [1],
        backgroundColor: hasAnyOutcome
          ? ["#00d6a0", "#ff647c", "#8ba2b0"]
          : ["rgba(139,162,176,0.22)"],
        borderColor: chartTheme.border,
        borderWidth: 5,
        hoverOffset: hasAnyOutcome ? 8 : 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      cutout: "72%",
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: chartTheme.text,
            usePointStyle: true,
            pointStyle: "circle",
            padding: 20
          }
        },
        tooltip: {
          enabled: hasAnyOutcome
        }
      }
    }
  });

  return { equity: equityChart, outcome: outcomeChart };
}

function renderAnalyticsCharts(sourceRows=getClosedTrades()) {
  requestAnimationFrame(() => {
    const res = buildChartsForPair(
      "equityChart",
      "outcomeChart",
      equityChartInstance,
      outcomeChartInstance,
      sourceRows
    );
    equityChartInstance = res.equity;
    outcomeChartInstance = res.outcome;
  });
}

function clampScore(value){return Math.max(0,Math.min(100,Number.isFinite(value)?value:0));}
function tradingScoreMetrics(rows,accountsInScope){
 const closed=getClosedTrades(rows);
 if(!closed.length)return null;
 const metrics=getTradeMetrics(closed);
 const dd=dashboardDrawdown(accountsInScope,closed);
 const winScore=clampScore(metrics.winRate);
 const pf=metrics.grossLoss>0?metrics.grossProfit/metrics.grossLoss:(metrics.grossProfit>0?10:0);
 const profitFactorScore=clampScore(pf/(pf+1)*100);
 const avgRatio=metrics.averageLoss>0?metrics.averageWin/metrics.averageLoss:(metrics.averageWin>0?10:0);
 const avgWinLossScore=clampScore(avgRatio/(avgRatio+1)*100);
 const recovery=dd.amount>0?Math.max(0,metrics.net)/dd.amount:(metrics.net>0?10:0);
 const recoveryScore=clampScore(recovery/(recovery+1)*100);
 const drawdownScore=clampScore(100-Math.min(100,dd.percent*4));
 const dayResults=new Map();
 closed.forEach(trade=>{
  const raw=trade.closed_at||trade.opened_at||trade.created_at;
  const date=new Date(raw);
  if(Number.isNaN(date.getTime()))return;
  const key=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
  dayResults.set(key,(dayResults.get(key)||0)+(Number(trade.profit_loss)||0));
 });
 const activeDays=[...dayResults.values()];
 const consistencyScore=activeDays.length?clampScore(activeDays.filter(value=>value>0).length/activeDays.length*100):0;
 const values=[winScore,profitFactorScore,avgWinLossScore,recoveryScore,drawdownScore,consistencyScore];
 const score=values.reduce((sum,value)=>sum+value,0)/values.length;
 return {score,values,labels:["Win %","Profit factor","Avg win/loss","Recovery factor","Drawdown control","Consistency"],total:closed.length};
}
function renderTradingScore(rows=getClosedTrades(),accountsInScope=[]){
 const chartTheme=dashboardChartTheme();
 const canvas=$("tradingScoreChart");
 const valueEl=$("tradingScoreValue");
 const meter=$("tradingScoreMeter");
 const caption=$("tradingScoreCaption");
 if(!canvas||typeof Chart==="undefined")return;
 if(tradingScoreChartInstance){tradingScoreChartInstance.destroy();tradingScoreChartInstance=null;}
 const result=tradingScoreMetrics(rows,accountsInScope);
 if(!result){
  if(valueEl)valueEl.textContent="—";
  if(meter)meter.style.width="0%";
  if(caption)caption.textContent="لا توجد صفقات مغلقة كافية لاحتساب المؤشر.";
  tradingScoreChartInstance=new Chart(canvas.getContext("2d"),{
   type:"radar",data:{labels:["Win %","Profit factor","Avg win/loss","Recovery factor","Drawdown control","Consistency"],datasets:[{data:[0,0,0,0,0,0],backgroundColor:document.documentElement.dataset.theme==="light"?"rgba(7,126,96,.05)":"rgba(123,145,160,.08)",borderColor:chartTheme.grid,pointBackgroundColor:chartTheme.text,pointRadius:2,borderWidth:2}]},
   options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{enabled:false}},scales:{r:{min:0,max:100,ticks:{display:false,stepSize:20},grid:{color:chartTheme.grid},angleLines:{color:chartTheme.grid},pointLabels:{color:chartTheme.text,font:{size:10}}}}}
  });
  return;
 }
 const score=Math.round(result.score*10)/10;
 if(valueEl)valueEl.textContent=score.toFixed(1);
 if(meter)meter.style.width=score+"%";
 if(caption)caption.textContent=score>=80?"أداء قوي وفق المؤشرات المسجلة.":score>=60?"أداء جيد مع فرص للتحسين.":score>=40?"أداء متوسط؛ راجع نقاط الضعف.":"الأداء يحتاج إلى مراجعة وإدارة مخاطر أكثر انضباطاً.";
 tradingScoreChartInstance=new Chart(canvas.getContext("2d"),{
  type:"radar",
  data:{labels:result.labels,datasets:[{label:"Score",data:result.values,backgroundColor:"rgba(112,91,190,.22)",borderColor:"#8270ce",pointBackgroundColor:"#8270ce",pointBorderColor:"#fff",pointRadius:3,pointHoverRadius:5,borderWidth:2}]},
  options:{responsive:true,maintainAspectRatio:false,animation:{duration:250},plugins:{legend:{display:false},tooltip:{backgroundColor:chartTheme.tooltip,titleColor:chartTheme.tooltipText,bodyColor:chartTheme.text,callbacks:{label:context=>" "+context.label+": "+context.formattedValue+"/100"}}},scales:{r:{min:0,max:100,ticks:{display:false,stepSize:20},grid:{color:chartTheme.grid},angleLines:{color:chartTheme.grid},pointLabels:{color:chartTheme.text,font:{size:10}}}}}
 });
}
function tradeTimeParts(value){
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return null;
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Riyadh",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
 const hour=Number(parts.find(part=>part.type==="hour")?.value);
 const minute=Number(parts.find(part=>part.type==="minute")?.value);
 if(!Number.isFinite(hour)||!Number.isFinite(minute))return null;
 return {x:hour+minute/60,label:String(hour).padStart(2,"0")+":"+String(minute).padStart(2,"0")};
}
function renderTradeTimePerformance(rows=getClosedTrades()){
 const chartTheme=dashboardChartTheme();
 const canvas=$("tradeTimePerformanceChart");
 const empty=$("tradeTimePerformanceEmpty");
 if(!canvas||typeof Chart==="undefined")return;
 if(tradeTimePerformanceChartInstance){tradeTimePerformanceChartInstance.destroy();tradeTimePerformanceChartInstance=null;}
 const points=getClosedTrades(rows).map(trade=>{
  const rawTime=trade.opened_at||trade.entry_time||trade.created_at;
  const time=tradeTimeParts(rawTime);
  if(!time)return null;
  const pnl=Number(trade.profit_loss);
  if(!Number.isFinite(pnl))return null;
  return {x:time.x,y:pnl,time:time.label,date:rawTime,symbol:trade.symbol||"—",id:trade.id};
 }).filter(Boolean);
 const winners=points.filter(point=>point.y>0);
 const losers=points.filter(point=>point.y<0);
 const flats=points.filter(point=>point.y===0);
 if(empty)empty.hidden=points.length>0;
 tradeTimePerformanceChartInstance=new Chart(canvas.getContext("2d"),{
  type:"scatter",
  data:{datasets:[
   {label:"رابحة",data:winners,backgroundColor:"#20bd91",borderColor:"#20bd91",pointRadius:4,pointHoverRadius:7},
   {label:"خاسرة",data:losers,backgroundColor:"#ed6878",borderColor:"#ed6878",pointRadius:4,pointHoverRadius:7},
   {label:"تعادل",data:flats,backgroundColor:"#9aa9b5",borderColor:"#9aa9b5",pointRadius:4,pointHoverRadius:7}
  ]},
  options:{
   responsive:true,maintainAspectRatio:false,animation:{duration:250},
   plugins:{
    legend:{position:"bottom",labels:{color:chartTheme.text,usePointStyle:true,pointStyle:"circle",padding:14,font:{size:10}}},
    tooltip:{backgroundColor:chartTheme.tooltip,titleColor:chartTheme.tooltipText,bodyColor:chartTheme.text,padding:11,callbacks:{
     title:items=>items.length?items[0].raw.time+" · "+items[0].raw.symbol:"",
     label:context=>"صافي النتيجة: "+tradingMoney(context.parsed.y,"USD")
    }}
   },
   scales:{
    x:{type:"linear",min:0,max:24,grid:{color:chartTheme.grid},ticks:{stepSize:4,color:chartTheme.text,callback:value=>String(Math.floor(value)%24).padStart(2,"0")+":00"},title:{display:true,text:"وقت فتح الصفقة · توقيت الرياض",color:chartTheme.text,font:{size:10}}},
    y:{grid:{color:chartTheme.grid},ticks:{color:chartTheme.text,callback:value=>tradingMoney(value,"USD")},title:{display:true,text:"صافي النتيجة (USD)",color:chartTheme.text,font:{size:10}}}
   }
  }
 });
}
function renderDetailedAnalytics(rows=getClosedTrades()) {
  requestAnimationFrame(() => {
    const res = buildChartsForPair(
      "analyticsEquityChart",
      "analyticsOutcomeChart",
      analyticsEquityInstance,
      analyticsOutcomeInstance,
      rows
    );
    analyticsEquityInstance = res.equity;
    analyticsOutcomeInstance = res.outcome;
  });
}

function selectedAnalyticsAccount(){
  const selector=$("analyticsAccountFilter");
  return accounts.find(account=>account.id===selector?.value)||null;
}
function analyticsAccountRows(){
  const account=selectedAnalyticsAccount();
  return account?trades.filter(t=>t.account_id===account.id):[];
}
function calculateDrawdown(account,rows){
  if(!account)return {amount:null,percent:null,available:false};
  if(accountTransactionsLoaded!==true)return {amount:null,percent:null,available:false};
  const events=[];
  getClosedTrades(rows).forEach(t=>{
    const date=new Date(t.closed_at||t.created_at||t.opened_at||0).getTime();
    if(Number.isFinite(date))events.push({date,kind:"trade",value:Number(t.profit_loss)||0});
  });
  (accountTransactions||[]).filter(t=>t.account_id===account.id).forEach(t=>{
    const date=new Date(t.transaction_date||t.created_at||0).getTime();
    if(Number.isFinite(date))events.push({date,kind:t.transaction_type,value:Number(t.amount)||0});
  });
  events.sort((a,b)=>a.date-b.date);
  let balance=Number(account.initial_balance)||0,peak=balance,maxAmount=0,maxPercent=0;
  events.forEach(event=>{
    if(event.kind==="trade")balance+=event.value;
    else if(event.kind==="deposit")balance+=Math.abs(event.value);
    else if(event.kind==="withdrawal")balance-=Math.abs(event.value);
    peak=Math.max(peak,balance);
    const dd=Math.max(0,peak-balance);
    maxAmount=Math.max(maxAmount,dd);
    if(peak>0)maxPercent=Math.max(maxPercent,dd/peak*100);
  });
  return {amount:maxAmount,percent:maxPercent,available:true};
}
function analyticsGroup(rows,key){
  const map=new Map();
  getClosedTrades(rows).forEach(trade=>{
    const label=String(trade[key]||"غير محدد").trim()||"غير محدد";
    if(!map.has(label))map.set(label,{label,total:0,wins:0,net:0});
    const item=map.get(label);item.total++;const pnl=Number(trade.profit_loss)||0;
    if(pnl>0)item.wins++;item.net+=pnl;
  });
  return [...map.values()].sort((a,b)=>b.net-a.net);
}
function renderAnalyticsBreakdown(containerId,groups,currency){
  const host=$(containerId);if(!host)return;host.innerHTML="";
  if(!groups.length){host.innerHTML='<div class="empty">لا توجد بيانات كافية بعد.</div>';return;}
  groups.forEach(group=>{
    const row=document.createElement("div");row.className="analytics-breakdown-row";
    const name=document.createElement("strong");name.textContent=group.label;
    const stats=document.createElement("span");stats.textContent=group.total+" صفقة · فوز "+(group.total?group.wins/group.total*100:0).toFixed(1)+"%";
    const net=document.createElement("b");net.textContent=tradingMoney(group.net,currency);net.className=group.net>0?"positive":group.net<0?"negative":"neutral";
    row.append(name,stats,net);host.appendChild(row);
  });
}

function analyzeTradingBehavior(rows){
 const closed=getClosedTrades(rows);
 const known=closed.filter(t=>["Yes","Partial","No"].includes(String(t.plan_adherence||"")));
 const yes=known.filter(t=>t.plan_adherence==="Yes");
 const partial=known.filter(t=>t.plan_adherence==="Partial");
 const no=known.filter(t=>t.plan_adherence==="No");
 const flagged=closed.filter(t=>["Revenge","Fear","Greed","FOMO"].includes(String(t.emotional_state||"")));
 const missing=closed.filter(t=>!t.plan_adherence||!t.emotional_state);
 const violations=closed.filter(t=>t.plan_adherence==="No");
 const losses=closed.filter(t=>Number(t.profit_loss)<0);
 const net=items=>items.reduce((sum,t)=>sum+(Number(t.profit_loss)||0),0);
 const emotionMap=new Map();
 flagged.forEach(t=>{const key=String(t.emotional_state);if(!emotionMap.has(key))emotionMap.set(key,{label:key,count:0,net:0,losses:0});const x=emotionMap.get(key);x.count++;x.net+=Number(t.profit_loss)||0;if(Number(t.profit_loss)<0)x.losses++});
 const labels={Revenge:"انتقام من السوق",Fear:"خوف",Greed:"طمع",FOMO:"الخوف من فوات الفرصة",Calm:"هادئ",Confident:"واثق"};
 return {total:closed.length,known:known.length,yes,partial,no,compliance:known.length?yes.length/known.length*100:0,flagged,missing,violations,losses,net,emotionGroups:[...emotionMap.values()].sort((a,b)=>a.net-b.net).map(x=>({...x,label:labels[x.label]||x.label})),labels};
}
function renderBehaviorAnalysis(rows){
 const host=$("behaviorAnalysis");if(!host)return;
 const data=analyzeTradingBehavior(rows);
 const currency=String(selectedAnalyticsAccount()?.currency||"USD").toUpperCase();
 const metric=(id,value)=>{const el=$(id);if(el)el.textContent=value};
 metric("behaviorCompliance",data.known?data.compliance.toFixed(1)+"%":"—");
 metric("behaviorKnownCount",data.known+" من "+data.total+" صفقة");
 metric("behaviorViolations",String(data.no.length));
 metric("behaviorEmotionalCount",String(data.flagged.length));
 metric("behaviorMissingCount",String(data.missing.length));
 metric("behaviorViolationNet",tradingMoney(data.net(data.violations),currency));
 metric("behaviorViolationLosses",data.violations.filter(t=>Number(t.profit_loss)<0).length+" خسائر");
 const status=$("behaviorSummary");
 if(status){
  if(!data.total)status.textContent="سجّل صفقاتك مع تحديد الالتزام والحالة النفسية لتبدأ قراءة سلوكك.";
  else if(!data.known.length)status.textContent="بيانات الالتزام غير مكتملة. حدّد الالتزام بالخطة في الصفقات الجديدة أو عند تعديل الصفقات السابقة.";
  else status.textContent="تم تقييم "+data.known.length+" صفقة من أصل "+data.total+". الالتزام الكامل "+data.yes.length+"، الجزئي "+data.partial.length+"، وعدم الالتزام "+data.no.length+".";
 }
 const emotionHost=$("behaviorEmotionBreakdown");emotionHost.innerHTML="";
 if(!data.emotionGroups.length){emotionHost.innerHTML='<p class="behavior-empty">لا توجد صفقات موثقة بمشاعر سلبية حتى الآن.</p>';}
 else data.emotionGroups.forEach(item=>{
  const row=document.createElement("div");row.className="analytics-breakdown-row";
  const name=document.createElement("strong");name.textContent=item.label;
  const details=document.createElement("span");details.textContent=item.count+" صفقة · "+item.losses+" خسائر";
  const result=document.createElement("b");result.textContent=tradingMoney(item.net,currency);result.className=item.net>0?"positive":item.net<0?"negative":"neutral";
  row.append(name,details,result);emotionHost.appendChild(row);
 });
 const recommendations=[];
 if(data.no.length)recommendations.push("لديك "+data.no.length+" صفقة غير ملتزمة بالخطة؛ راجع أسبابها قبل زيادة عدد الصفقات.");
 if(data.partial.length)recommendations.push("راجع الصفقات ذات الالتزام الجزئي وحدد الشرط الذي لم يكتمل.");
 if(data.flagged.length)recommendations.push("ظهرت حالات نفسية سلبية في "+data.flagged.length+" صفقة؛ قارن نتائجها بنتائج التداول الهادئ.");
 if(data.missing.length)recommendations.push("أكمل حقلي الالتزام والحالة النفسية في "+data.missing.length+" صفقة لتحسين دقة التحليل.");
 if(!recommendations.length&&data.total)recommendations.push("البيانات المسجلة لا تظهر مخالفات أو حالات نفسية سلبية؛ استمر في توثيق كل صفقة.");
 const rec=$("behaviorRecommendations");rec.innerHTML="";
 recommendations.forEach(item=>{const li=document.createElement("li");li.textContent=item;rec.appendChild(li)});
}

async function calculateAnalytics(){
  if(!accounts.length){
    const auth=await db.auth.getUser();
    if(auth.data.user){
      const result=await db.from("trading_accounts").select("id,account_name,currency,initial_balance").eq("user_id",auth.data.user.id);
      if(!result.error)accounts=result.data||[];
    }
  }
  const selector=$("analyticsAccountFilter");
  if(selector){
    const previous=selector.value;
    selector.innerHTML="";
    accounts.forEach(account=>{const option=document.createElement("option");option.value=account.id;option.textContent=account.account_name+" · "+(account.currency||"USD");selector.appendChild(option)});
    if(accounts.some(account=>account.id===previous))selector.value=previous;
    else if(accounts.length)selector.value=accounts[0].id;
    selector.disabled=!accounts.length;
    selector.onchange=()=>renderSelectedAnalytics();
  }
  accountTransactionsLoaded=false;
  accountTransactions=[];
  const auth=await db.auth.getUser();
  if(!auth.error&&auth.data.user){
    const result=await db.from("account_transactions").select("id,account_id,transaction_type,amount,transaction_date,created_at").eq("user_id",auth.data.user.id);
    accountTransactionsLoaded=!result.error;
    accountTransactions=accountTransactionsLoaded?(result.data||[]):[];
  }
  renderSelectedAnalytics();
}
function renderSelectedAnalytics(){
 const account=selectedAnalyticsAccount();
 const rows=analyticsAccountRows();
 const closed=getClosedTrades(rows);
 const metrics=getTradeMetrics(closed);
 const winners=closed.filter(t=>Number(t.profit_loss)>0);
 const losers=closed.filter(t=>Number(t.profit_loss)<0);
 const currency=String(account?.currency||"USD").toUpperCase();
 const drawdown=calculateDrawdown(account,rows);
 const rValues=closed.filter(t=>Number(t.risk_amount)>0).map(t=>Number(t.profit_loss)/Number(t.risk_amount));
 const averageR=rValues.length?rValues.reduce((sum,v)=>sum+v,0)/rValues.length:0;
 $("winningTrades").textContent=winners.length;
 $("losingTrades").textContent=losers.length;
 $("averageWin").textContent=tradingMoney(metrics.averageWin,currency);
 $("averageLoss").textContent=tradingMoney(metrics.averageLoss,currency);
 $("maxDrawdown").textContent=drawdown.available?tradingMoney(drawdown.amount,currency):"غير متاح";
 $("maxDrawdownPercent").textContent=drawdown.available?tradingPercent(drawdown.percent):"غير متاح";
 $("averageRMultiple").textContent=rValues.length?averageR.toFixed(2)+"R":"—";
 $("analyticsTradeCount").textContent=String(metrics.total);
 $("analyticsNet").textContent=tradingMoney(metrics.net,currency);
 renderDetailedAnalytics(rows);
 renderAnalyticsBreakdown("analyticsMarketBreakdown",analyticsGroup(rows,"symbol"),currency);
 renderAnalyticsBreakdown("analyticsSessionBreakdown",analyticsGroup(rows,"trading_session"),currency);
 renderBehaviorAnalysis(rows);
 $("analyticsSummary").textContent=account
  ?"الحساب: "+account.account_name+" · الصفقات المغلقة: "+metrics.total+" · صافي النتيجة: "+tradingMoney(metrics.net,currency)+" · معامل الربحية: "+(Number.isFinite(metrics.profitFactor)?metrics.profitFactor.toFixed(2):"∞")+" · متوسط التوقع: "+tradingMoney(metrics.expectancy,currency)
  :"أضف حساب تداول وصفقات لعرض التحليلات التفصيلية.";
}
