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
  const movements=(Array.isArray(accountTransactions)?accountTransactions:[]).filter(t=>t.account_id===account?.id);
  const deposits=movements.filter(t=>t.transaction_type==="deposit").reduce((sum,t)=>sum+Number(t.amount||0),0);
  const withdrawals=movements.filter(t=>t.transaction_type==="withdrawal").reduce((sum,t)=>sum+Number(t.amount||0),0);
  return {
    ...metrics,
    openTrades:accountTrades.filter(t=>!isClosedTrade(t)).length,
    initialBalance:initial,
    deposits,withdrawals,
    currentBalance:initial+net+deposits-withdrawals,
    returnPercent:initial>0?net/initial*100:0
  };
}
function tradingMoney(value,currency="USD"){
  const amount=Number(value);
  if(!Number.isFinite(amount))return "—";
  try{return new Intl.NumberFormat(document.documentElement.lang==="en"?"en-US":"ar-SA",{style:"currency",currency,maximumFractionDigits:2}).format(amount)}
  catch(_){return amount.toFixed(2)+" "+currency}
}
function tradingPercent(value){
  return Number.isFinite(Number(value))?Number(value).toFixed(2)+"%":"—";
}

function updateDashboard(){
 const metrics=getTradeMetrics();
 const closed=getClosedTrades();
 const total=metrics.net;
 const winners=closed.filter(t=>Number(t.profit_loss)>0);
 const losers=closed.filter(t=>Number(t.profit_loss)<0);

 const losses=Math.abs(losers.reduce(
  (sum,t)=>sum+Number(t.profit_loss),0
 ));

 const gains=winners.reduce(
  (sum,t)=>sum+Number(t.profit_loss),0
 );

 const rate=metrics.winRate;

 const factor=losses===0?
  (gains>0?"∞":"0"):(gains/losses).toFixed(2);

 const lossRate=metrics.total?losers.length/metrics.total*100:0;
 const totalProfitEl=$("totalProfit");
 const winRateEl=$("winRate");
 const factorEl=$("profitFactor");
 totalProfitEl.textContent=total.toFixed(2);
 totalProfitEl.classList.toggle("positive",total>0);
 totalProfitEl.classList.toggle("negative",total<0);
 totalProfitEl.classList.toggle("neutral",total===0);
 winRateEl.textContent=rate.toFixed(1)+"%";
 winRateEl.classList.toggle("positive",metrics.total>0&&rate>50);
 winRateEl.classList.toggle("negative",metrics.total>0&&rate<50);
 winRateEl.classList.toggle("neutral",!metrics.total||rate===50);
 $("winRateDetail").textContent=rate.toFixed(1)+"%";
 $("lossRate").textContent=lossRate.toFixed(1)+"%";
 $("totalTrades").textContent=metrics.total;
 factorEl.textContent=factor;
 factorEl.classList.toggle("positive",gains>losses);
 factorEl.classList.toggle("negative",gains<losses);
 factorEl.classList.toggle("neutral",gains===losses);

 renderAnalyticsCharts();
}

let equityChartInstance = null;
let outcomeChartInstance = null;
let analyticsEquityInstance = null;
let analyticsOutcomeInstance = null;

function buildChartsForPair(equityCanvasId, outcomeCanvasId, prevEquity, prevOutcome, sourceRows=getClosedTrades()) {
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
            return date.toLocaleDateString("ar-SA", {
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
  gradient.addColorStop(0, "rgba(0,214,160,0.30)");
  gradient.addColorStop(1, "rgba(0,214,160,0)");

  const equityChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: equityLabels,
      datasets: [{
        label: "صافي الربح التراكمي",
        data: equityValues,
        borderColor: "#00d6a0",
        backgroundColor: gradient,
        fill: true,
        tension: 0.35,
        borderWidth: 3,
        pointRadius: sortedTrades.length > 25 ? 0 : 4,
        pointHoverRadius: 7,
        pointBackgroundColor: "#00d6a0"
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
          backgroundColor: "#071923",
          titleColor: "#ffffff",
          bodyColor: "#00d6a0",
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
          ticks: { color: "#91aab5" }
        },
        y: {
          grid: { color: "rgba(145,170,181,0.12)" },
          ticks: { color: "#91aab5" }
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
        borderColor: "#081923",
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
            color: "#d4e4e8",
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

function renderAnalyticsCharts() {
  requestAnimationFrame(() => {
    const res = buildChartsForPair(
      "equityChart",
      "outcomeChart",
      equityChartInstance,
      outcomeChartInstance
    );
    equityChartInstance = res.equity;
    outcomeChartInstance = res.outcome;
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
  if(!account)return {amount:0,percent:0};
  const events=[];
  getClosedTrades(rows).forEach(t=>events.push({date:new Date(t.closed_at||t.created_at||t.opened_at||0).getTime(),kind:"trade",value:Number(t.profit_loss)||0}));
  (accountTransactions||[]).filter(t=>t.account_id===account.id).forEach(t=>events.push({date:new Date(t.transaction_date||t.created_at||0).getTime(),kind:t.transaction_type,value:Number(t.amount)||0}));
  events.sort((a,b)=>a.date-b.date);
  let balance=Number(account.initial_balance)||0,peak=balance,maxAmount=0,maxPercent=0;
  events.forEach(event=>{
    balance+=event.kind==="trade"?event.value:event.kind==="deposit"?event.value:-event.value;
    peak=Math.max(peak,balance);
    const dd=Math.max(0,peak-balance);
    maxAmount=Math.max(maxAmount,dd);
    if(peak>0)maxPercent=Math.max(maxPercent,dd/peak*100);
  });
  return {amount:maxAmount,percent:maxPercent};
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
  const auth=await db.auth.getUser();
  if(auth.data.user){
    const result=await db.from("account_transactions").select("id,account_id,transaction_type,amount,transaction_date,created_at").eq("user_id",auth.data.user.id);
    if(!result.error)accountTransactions=result.data||[];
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
 $("maxDrawdown").textContent=tradingMoney(drawdown.amount,currency);
 $("maxDrawdownPercent").textContent=tradingPercent(drawdown.percent);
 $("averageRMultiple").textContent=rValues.length?averageR.toFixed(2)+"R":"—";
 $("analyticsTradeCount").textContent=String(metrics.total);
 $("analyticsNet").textContent=tradingMoney(metrics.net,currency);
 renderDetailedAnalytics(rows);
 renderAnalyticsBreakdown("analyticsMarketBreakdown",analyticsGroup(rows,"symbol"),currency);
 renderAnalyticsBreakdown("analyticsSessionBreakdown",analyticsGroup(rows,"trading_session"),currency);
 $("analyticsSummary").textContent=account
  ?"الحساب: "+account.account_name+" · الصفقات المغلقة: "+metrics.total+" · صافي النتيجة: "+tradingMoney(metrics.net,currency)+" · معامل الربحية: "+(Number.isFinite(metrics.profitFactor)?metrics.profitFactor.toFixed(2):"∞")+" · متوسط التوقع: "+tradingMoney(metrics.expectancy,currency)
  :"أضف حساب تداول وصفقات لعرض التحليلات التفصيلية.";
}
