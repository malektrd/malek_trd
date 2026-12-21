// Performance calculations
function getClosedTrades(){
 return trades.filter(trade=>Boolean(trade.closed_at || trade.exit_price != null));
}

function updateDashboard(){
 const closedTrades=getClosedTrades();
 const total=closedTrades.reduce(
  (sum,t)=>sum+Number(t.profit_loss||0),0
 );

 const winners=closedTrades.filter(t=>Number(t.profit_loss)>0);
 const losers=closedTrades.filter(t=>Number(t.profit_loss)<0);

 const losses=Math.abs(losers.reduce(
  (sum,t)=>sum+Number(t.profit_loss),0
 ));

 const gains=winners.reduce(
  (sum,t)=>sum+Number(t.profit_loss),0
 );

 const rate=closedTrades.length?
  winners.length/closedTrades.length*100:0;

 const factor=losses===0?
  (gains>0?"∞":"0"):(gains/losses).toFixed(2);

 $("totalProfit").textContent=total.toFixed(2);
 $("winRate").textContent=rate.toFixed(1)+"%";
 $("totalTrades").textContent=closedTrades.length;
 $("profitFactor").textContent=factor;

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

  const closedTrades = getClosedTrades();
  const sortedTrades = [...closedTrades].sort((a, b) => {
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

  const winners = closedTrades.filter(t => Number(t.profit_loss) > 0).length;
  const losers = closedTrades.filter(t => Number(t.profit_loss) < 0).length;
  const breakeven = closedTrades.filter(t => Number(t.profit_loss) === 0).length;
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
 const closedTrades=getClosedTrades();
 const winners=closedTrades.filter(t=>Number(t.profit_loss)>0);
 const losers=closedTrades.filter(t=>Number(t.profit_loss)<0);

 const averageWin=winners.length?
  winners.reduce((s,t)=>s+Number(t.profit_loss),0)/winners.length:0;

 const averageLoss=losers.length?
  losers.reduce((s,t)=>s+Math.abs(Number(t.profit_loss)),0)/losers.length:0;

 $("winningTrades").textContent=winners.length;
 $("losingTrades").textContent=losers.length;
 $("averageWin").textContent=averageWin.toFixed(2);
 $("averageLoss").textContent=averageLoss.toFixed(2);

 renderDetailedAnalytics();
 $("analyticsSummary").textContent=
  "إجمالي الصفقات المغلقة: "+closedTrades.length+
  " | الرابحة: "+winners.length+
  " | الخاسرة: "+losers.length+
  " | صافي النتيجة: "+
  closedTrades.reduce((s,t)=>s+Number(t.profit_loss||0),0).toFixed(2);
}
