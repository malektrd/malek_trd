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

function buildChartsForPair(equityCanvasId, outcomeCanvasId, prevEquity, prevOutcome) {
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

  const sortedTrades = getClosedTrades().sort((a, b) => {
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

  const completed=getClosedTrades();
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

function renderDetailedAnalytics() {
  requestAnimationFrame(() => {
    const res = buildChartsForPair(
      "analyticsEquityChart",
      "analyticsOutcomeChart",
      analyticsEquityInstance,
      analyticsOutcomeInstance
    );
    analyticsEquityInstance = res.equity;
    analyticsOutcomeInstance = res.outcome;
  });
}

function calculateAnalytics(){
 const metrics=getTradeMetrics();
 const winners=getClosedTrades().filter(t=>Number(t.profit_loss)>0);
 const losers=getClosedTrades().filter(t=>Number(t.profit_loss)<0);

 const averageWin=metrics.averageWin;
 const averageLoss=metrics.averageLoss;

 $("winningTrades").textContent=winners.length;
 $("losingTrades").textContent=losers.length;
 $("averageWin").textContent=averageWin.toFixed(2);
 $("averageLoss").textContent=averageLoss.toFixed(2);

 renderDetailedAnalytics();
 $("analyticsSummary").textContent=
  "إجمالي الصفقات المغلقة: "+metrics.total+
  " | الرابحة: "+winners.length+
  " | الخاسرة: "+losers.length+
  " | صافي النتيجة: "+
  metrics.net.toFixed(2)+" | معامل الربحية: "+(Number.isFinite(metrics.profitFactor)?metrics.profitFactor.toFixed(2):"∞")+" | متوسط التوقع: "+metrics.expectancy.toFixed(2);
}
