// Trades
async function loadTrades(){
 const {data:auth,error:authError}=await db.auth.getUser();

 if(authError||!auth.user)return;

 const {data,error}=await db
  .from("trades")
  .select("*")
  .eq("user_id",auth.user.id)
  .order("created_at",{ascending:false});

 if(error){
  $("tradesTable").innerHTML=
   '<tr><td colspan="9">تعذر تحميل الصفقات: '+
   escapeHTML(error.message)+'</td></tr>';
  return;
 }

 trades=data||[];
 renderTrades();
 updateDashboard();
 // Always paint the calendar as soon as the user's journal data is ready.
 renderTradingCalendar();
}

function escapeHTML(value){
 return String(value).replace(/[&<>"']/g,c=>({
  "&":"&amp;",
  "<":"&lt;",
  ">":"&gt;",
  '"':"&quot;",
  "'":"&#39;"
 }[c]));
}

let tradeJournalFiltersBound=false;
function tradeJournalText(key){
 const en=document.documentElement.lang==="en";
 const words={
  search:en?"Search":"بحث",noTrades:en?"No trades recorded yet.":"لا توجد صفقات مسجلة حتى الآن.",
  noResults:en?"No trades match these filters.":"لا توجد صفقات تطابق عوامل التصفية.",
  count:en?"Showing":"عرض",of:en?"of":"من",trade:en?"trades":"صفقة",
  win:en?"Win":"رابحة",loss:en?"Loss":"خاسرة",flat:en?"Break-even":"تعادل",
  open:en?"Open":"مفتوحة",closed:en?"Closed":"مغلقة",
  buy:en?"Buy":"شراء",sell:en?"Sell":"بيع",unknown:en?"Unknown":"غير محدد",
  net:en?"Net P/L":"صافي الأرباح والخسائر",avg:en?"Average result":"متوسط النتيجة",
  noWin:en?"0 winning trades":"0 صفقة رابحة",noLoss:en?"0 losing trades":"0 صفقة خاسرة",
  export:en?"Exported CSV":"تم تصدير ملف CSV"
 };
 return words[key]||key;
}
function tradeJournalOutcome(trade){
 if(!isClosedTrade(trade))return "open";
 const pnl=Number(trade.profit_loss)||0;
 return pnl>0?"win":pnl<0?"loss":"flat";
}
function tradeJournalMoney(value){
 const currency=window.displayCurrency||"USD";
 return new Intl.NumberFormat(document.documentElement.lang==="en"?"en-US":"ar-SA-u-nu-latn",{style:"currency",currency,maximumFractionDigits:2,signDisplay:"always"}).format(Number(value)||0);
}
function tradeJournalDate(value){
 if(!value)return "—";
 const date=new Date(value);
 if(Number.isNaN(date.getTime()))return "—";
 return new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US":"ar-SA-u-nu-latn",{year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Riyadh"}).format(date);
}
function filteredJournalTrades(){
 const search=String($("tradeSearch")?.value||"").trim().toLowerCase();
 const outcome=$("tradeOutcomeFilter")?.value||"all";
 const symbol=$("tradeSymbolFilter")?.value||"all";
 const sort=$("tradeSort")?.value||"newest";
 const rows=(trades||[]).filter(trade=>{
  const matchesSearch=!search||[trade.symbol,trade.direction,trade.setup_type,trade.trade_notes].some(value=>String(value||"").toLowerCase().includes(search));
  return matchesSearch&&(outcome==="all"||tradeJournalOutcome(trade)===outcome)&&(symbol==="all"||String(trade.symbol||"")===symbol);
 });
 rows.sort((a,b)=>{
  if(sort==="best")return (Number(b.profit_loss)||0)-(Number(a.profit_loss)||0);
  if(sort==="worst")return (Number(a.profit_loss)||0)-(Number(b.profit_loss)||0);
  const ta=new Date(a.opened_at||a.created_at||0).getTime(),tb=new Date(b.opened_at||b.created_at||0).getTime();
  return sort==="oldest"?ta-tb:tb-ta;
 });
 return rows;
}
function updateTradeJournalOverview(){
 const rows=getClosedTrades(),wins=rows.filter(t=>tradeJournalOutcome(t)==="win"),losses=rows.filter(t=>tradeJournalOutcome(t)==="loss"),flats=rows.length-wins.length-losses.length;
 const net=rows.reduce((sum,t)=>sum+(Number(t.profit_loss)||0),0);
 const set=(id,value)=>{if($(id))$(id).textContent=value};
 set("journalNetPnl",tradeJournalMoney(net));
 $("journalNetPnl")?.classList.toggle("is-negative",net<0);
 $("journalNetPnl")?.classList.toggle("is-positive",net>0);
 set("journalNetCaption",tradeJournalText("net"));
 set("journalWinRate",rows.length?(wins.length/rows.length*100).toFixed(1)+"%":"—");
 set("journalWinCount",wins.length+" "+tradeJournalText("win"));
 set("journalLossCount",String(losses.length));
 set("journalFlatCount",flats+" "+tradeJournalText("flat"));
 set("journalTradeCount",String((trades||[]).length));
 set("journalAvgPnl",tradeJournalText("avg")+": "+(rows.length?tradeJournalMoney(net/rows.length):"—")+" · مفتوحة: "+((trades||[]).filter(t=>!isClosedTrade(t)).length));
 const symbolSelect=$("tradeSymbolFilter");
 if(symbolSelect){
  const current=symbolSelect.value;
  const symbols=[...new Set(rows.map(t=>String(t.symbol||"").trim()).filter(Boolean))].sort();
  symbolSelect.innerHTML='<option value="all">'+(document.documentElement.lang==="en"?"All markets":"جميع الأسواق")+'</option>';
  symbols.forEach(symbol=>{const option=document.createElement("option");option.value=symbol;option.textContent=symbol;symbolSelect.appendChild(option)});
  symbolSelect.value=symbols.includes(current)?current:"all";
 }
}
function bindTradeJournalFilters(){
 if(tradeJournalFiltersBound)return;
 tradeJournalFiltersBound=true;
 ["tradeSearch","tradeOutcomeFilter","tradeSymbolFilter","tradeSort"].forEach(id=>$(id)?.addEventListener(id==="tradeSearch"?"input":"change",renderTrades));
 $("resetTradeFilters")?.addEventListener("click",()=>{
  $("tradeSearch").value="";$("tradeOutcomeFilter").value="all";$("tradeSymbolFilter").value="all";$("tradeSort").value="newest";renderTrades();
 });
 $("exportTradesCsv")?.addEventListener("click",exportTradeJournalCsv);
}
function exportTradeJournalCsv(){
 const rows=filteredJournalTrades();
 if(!rows.length){alert(document.documentElement.lang==="en"?"There are no trades to export.":"لا توجد صفقات لتصديرها.");return;}
 const columns=[["opened_at","Date"],["symbol","Market"],["direction","Direction"],["entry_price","Entry"],["exit_price","Exit"],["volume","Volume"],["profit_loss","Net P/L"],["risk_amount","Risk amount"],["risk_percent","Risk %"],["setup_type","Setup"],["trading_session","Session"],["plan_adherence","Plan adherence"],["emotional_state","Emotional state"],["trade_notes","Notes"]];
 const escape=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
 const csv="\uFEFF"+[columns.map(x=>escape(x[1])).join(","),...rows.map(row=>columns.map(([key])=>escape(row[key])).join(","))].join("\r\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
 const link=document.createElement("a");link.href=url;link.download="malek-trd-journal-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
}
function renderTrades(){
 const tbody=$("tradesTable");
 if(!tbody)return;
 bindTradeJournalFilters();
 updateTradeJournalOverview();
 const rows=filteredJournalTrades();
 tbody.innerHTML="";
 const recent=$("recentTrades");
 if(recent)recent.innerHTML="";
 const total=rows.length;
 $("tradeResultCount").textContent=tradeJournalText("count")+" "+total+" "+tradeJournalText("trade");
 if(!trades.length){
  tbody.innerHTML='<tr><td colspan="9" class="trade-empty-cell">'+tradeJournalText("noTrades")+'</td></tr>';
  if(recent)recent.textContent=tradeJournalText("noTrades");
  return;
 }
 if(!total){
  tbody.innerHTML='<tr><td colspan="9" class="trade-empty-cell">'+tradeJournalText("noResults")+'</td></tr>';
  return;
 }
 rows.forEach((trade,index)=>{
  const result=Number(trade.profit_loss)||0,outcome=tradeJournalOutcome(trade);
  const tr=document.createElement("tr");tr.className="trade-result-"+outcome;
  const date=document.createElement("td");date.className="trade-date-cell";date.textContent=tradeJournalDate(trade.opened_at||trade.created_at);tr.appendChild(date);
  const market=document.createElement("td");market.className="trade-market-cell";market.textContent=trade.symbol||"—";tr.appendChild(market);
  const direction=document.createElement("td");const directionBadge=document.createElement("span");directionBadge.className="trade-direction-badge "+(String(trade.direction||"").toLowerCase()==="buy"?"is-buy":"is-sell");directionBadge.textContent=String(trade.direction||"").toLowerCase()==="buy"?tradeJournalText("buy"):tradeJournalText("sell");direction.appendChild(directionBadge);tr.appendChild(direction);
  [trade.entry_price,trade.exit_price,trade.volume].forEach(value=>{const td=document.createElement("td");td.textContent=value==null?"—":String(value);tr.appendChild(td)});
  const status=document.createElement("td");const statusBadge=document.createElement("span");statusBadge.className="trade-status-badge "+(outcome==="open"?"is-open":"is-closed");statusBadge.textContent=tradeJournalText(outcome==="open"?"open":"closed");status.appendChild(statusBadge);tr.appendChild(status);
  const pnl=document.createElement("td");pnl.className="trade-pnl-cell "+(outcome==="win"?"is-positive":outcome==="loss"?"is-negative":"is-flat");pnl.textContent=outcome==="open"?"—":tradeJournalMoney(result);tr.appendChild(pnl);
  const actions=document.createElement("td");actions.className="trade-actions-cell";
  const edit=document.createElement("button");edit.type="button";edit.className="secondary";edit.textContent=document.documentElement.lang==="en"?"Edit":"تعديل";edit.addEventListener("click",()=>openTradeForm(trade));
  const remove=document.createElement("button");remove.type="button";remove.className="secondary danger";remove.textContent=document.documentElement.lang==="en"?"Delete":"حذف";remove.addEventListener("click",()=>deleteTrade(trade));
  actions.append(edit,remove);tr.appendChild(actions);tbody.appendChild(tr);
  if(index<5&&recent){const card=document.createElement("div");card.className="account-item recent-trade-item "+(outcome==="win"?"is-positive":outcome==="loss"?"is-negative":outcome==="open"?"":"is-flat");card.textContent=(trade.symbol||"—")+" · "+(outcome==="open"?"مفتوحة":tradeJournalMoney(result));recent.appendChild(card)}
 });
}


async function openTradeForm(existingTrade=null){
  const {data:auth,error:authError}=await db.auth.getUser();

  if(authError||!auth.user){
    alert("يرجى تسجيل الدخول.");
    return;
  }

  const {data:accountRows,error:accountError}=await db
    .from("trading_accounts")
    .select("id,account_name,currency,initial_balance")
    .eq("user_id",auth.user.id)
    .order("created_at",{ascending:false});

  if(accountError){
    alert("تعذر تحميل حسابات التداول: "+accountError.message);
    return;
  }

  if(!accountRows||accountRows.length===0){
    alert("أضف حساب تداول أولاً.");
    return;
  }

  accountTransactionsLoaded=false;
  accountTransactions=[];
  const {data:movementRows,error:movementError}=await db
    .from("account_transactions")
    .select("id,account_id,transaction_type,amount,transaction_date,notes,created_at")
    .eq("user_id",auth.user.id)
    .order("transaction_date",{ascending:false});
  if(movementError){
    alert("تعذر تحميل سجل الإيداعات والسحوبات. لن يتم فتح نموذج الصفقة حتى لا تُحسب المخاطرة على رصيد غير مكتمل.");
    return;
  }
  accountTransactions=movementRows||[];
  accountTransactionsLoaded=true;

  if($("tradeForm"))return;

  const panel=document.createElement("div");
  panel.id="tradeForm";
  panel.className="panel section";

  panel.innerHTML=`
    <h3>${existingTrade ? "تعديل الصفقة" : "تسجيل صفقة جديدة"}</h3>

    <form id="tradeEntry">

      <label>حساب التداول</label>
      <select name="account_id" id="tradeAccount" required></select>

      <h4 class="accent">البيانات الأساسية</h4>
      <div class="form-grid">

        <div>
          <label>رمز السوق</label>
          <input name="symbol" placeholder="XAUUSD" required value="${escapeHTML(existingTrade?.symbol||"")}">
        </div>

        <div>
          <label>اتجاه الصفقة</label>
          <select name="direction">
            <option value="Buy">Buy</option>
            <option value="Sell">Sell</option>
          </select>
        </div>

        <div>
          <label>حالة الصفقة</label>
          <select name="status">
            <option value="open">مفتوحة</option>
            <option value="closed">مغلقة</option>
          </select>
          <small class="field-hint">يمكنك حفظ الصفقة مفتوحة ثم تسجيل سعر الخروج والنتيجة عند إغلاقها.</small>
        </div>

        <div>
          <label>تاريخ ووقت الدخول (توقيت الرياض)</label>
          <input name="opened_at" type="datetime-local" required>
        </div>

        <div>
          <label>يوم الأسبوع</label>
          <input id="tradeWeekday" type="text" readonly aria-readonly="true" placeholder="يُحدد تلقائياً">
        </div>

        <div>
          <label>سعر الدخول</label>
          <input name="entry_price" type="number" step="any" min="0.00000001" required value="${escapeHTML(String(existingTrade?.entry_price??""))}">
        </div>

        <div>
          <label>سعر وقف الخسارة SL</label>
          <input name="stop_loss" type="number" step="any" value="${escapeHTML(String(existingTrade?.stop_loss??""))}">
        </div>

        <div>
          <label>سعر الهدف TP</label>
          <input name="take_profit" type="number" step="any" value="${escapeHTML(String(existingTrade?.take_profit??""))}">
        </div>

        <div>
          <label>سعر الخروج</label>
          <input name="exit_price" type="number" step="any" min="0.00000001" value="${escapeHTML(String(existingTrade?.exit_price??""))}">
        </div>

        <div>
          <label>حجم العقد</label>
          <input name="volume" type="number" step="any" min="0.00000001" required value="${escapeHTML(String(existingTrade?.volume??""))}">
        </div>

        <div>
          <label>صافي الربح أو الخسارة بعد التكاليف</label>
          <small class="field-hint">أدخل النتيجة الصافية كما تظهر في سجل الوسيط؛ العمولة والسواب للتوثيق ولا يُخصمان تلقائياً.</small>
          <input name="profit_loss" type="number" step="any" value="${escapeHTML(String(existingTrade?.profit_loss??""))}">
        </div>

        <div>
          <label>العمولة (للتوثيق فقط)</label>
          <input name="commission" type="number" step="any" min="0" value="${escapeHTML(String(existingTrade?.commission??0))}">
        </div>

        <div>
          <label>السواب (للتوثيق فقط)</label>
          <input name="swap" type="number" step="any" value="${escapeHTML(String(existingTrade?.swap??0))}">
        </div>

      </div>

      <h4 class="accent">إدارة المخاطر</h4>
      <div class="form-grid">

        <div>
          <label>مبلغ المخاطرة</label>
          <input name="risk_amount" type="number" step="any" min="0" value="${escapeHTML(String(existingTrade?.risk_amount??""))}">
        </div>

        <div>
          <label>نسبة المخاطرة %</label>
          <input name="risk_percent" type="number" step="any" min="0" max="100" value="${escapeHTML(String(existingTrade?.risk_percent??""))}">
        </div>
        <small class="field-hint risk-capital-hint" id="tradeCapitalHint">سيتم ربط المخاطرة برصيد الحساب المحدد.</small>

      </div>

      <h4 class="accent">تحليل ICT والاستراتيجية</h4>
      <div class="form-grid">

        <div>
          <label>نوع الإعداد</label>
          <select name="setup_type">
            <option value="">اختر الإعداد</option>
            <option value="Liquidity Sweep">Liquidity Sweep</option>
            <option value="MSS">MSS</option>
            <option value="Displacement">Displacement</option>
            <option value="FVG">FVG</option>
            <option value="Other">أخرى</option>
          </select>
        </div>

        <div>
          <label>نوع السيولة</label>
          <select name="liquidity_type">
            <option value="">اختر النوع</option>
            <option value="BSL">BSL</option>
            <option value="SSL">SSL</option>
            <option value="Equal Highs">Equal Highs</option>
            <option value="Equal Lows">Equal Lows</option>
            <option value="Other">أخرى</option>
          </select>
        </div>

        <div>
          <label>جلسة التداول</label>
          <select name="trading_session">
            <option value="">اختر الجلسة</option>
            <option value="Asian">آسيوية</option>
            <option value="London">لندن</option>
            <option value="New York">نيويورك</option>
            <option value="Other">أخرى</option>
          </select>
        </div>

        <div>
          <label>الالتزام بالخطة</label>
          <select name="plan_adherence">
            <option value="">اختر</option>
            <option value="Yes">ملتزم</option>
            <option value="Partial">التزام جزئي</option>
            <option value="No">غير ملتزم</option>
          </select>
        </div>

        <div>
          <label>الحالة النفسية</label>
          <select name="emotional_state">
            <option value="">اختر الحالة</option>
            <option value="Calm">هادئ</option>
            <option value="Confident">واثق</option>
            <option value="Fear">خوف</option>
            <option value="Greed">طمع</option>
            <option value="Revenge">انتقام من السوق</option>
            <option value="FOMO">الخوف من فوات الفرصة</option>
          </select>
        </div>

      </div>

      <h4 class="accent">التوثيق والمراجعة</h4>

      <label>سبب الدخول</label>
      <textarea name="entry_reason" rows="3" style="width:100%;padding:12px;background:#0b1020;color:white;border:1px solid #34425d;border-radius:8px">${escapeHTML(existingTrade?.entry_reason||"")}</textarea>

      <label>ملاحظات الصفقة</label>
      <textarea name="trade_notes" rows="3" style="width:100%;padding:12px;background:#0b1020;color:white;border:1px solid #34425d;border-radius:8px">${escapeHTML(existingTrade?.trade_notes||"")}</textarea>

      <label>رابط صورة الشارت</label>
      <input name="chart_url" type="url" placeholder="https://..." value="${escapeHTML(existingTrade?.chart_url||"")}">

      <div class="actions">
        <button type="submit">حفظ الصفقة</button>
        <button type="button" class="secondary" id="cancelTrade">إلغاء</button>
      </div>

      <p id="tradeMessage" class="message"></p>

    </form>
  `;

  $("page-trades").prepend(panel);

  const selector=$("tradeAccount");

  accountRows.forEach(account=>{
    const option=document.createElement("option");
    option.value=account.id;
    option.textContent=account.account_name;
    selector.appendChild(option);
  });
  if(existingTrade?.account_id) selector.value=existingTrade.account_id;
  const setSelect=(name,value)=>{ if(value) form.elements[name].value=value; };
  const form=$("tradeEntry");
  const initialStatus=existingTrade
    ? ((String(existingTrade.status||"").toLowerCase()==="closed" || (existingTrade.closed_at && existingTrade.exit_price!=null)) ? "closed" : "open")
    : "open";
  form.elements.status.value=initialStatus;
  const syncTradeStatusFields=()=>{
    const isClosed=form.elements.status.value==="closed";
    form.elements.exit_price.required=isClosed;
    form.elements.profit_loss.required=isClosed;
    form.elements.exit_price.disabled=!isClosed;
    form.elements.profit_loss.disabled=!isClosed;
    if(!isClosed){
      form.elements.exit_price.value="";
      form.elements.profit_loss.value="";
    }
  };
  form.elements.status.addEventListener("change",()=>{
    const reopening=existingTrade &&
      (String(existingTrade.status||"").toLowerCase()==="closed" || (existingTrade.closed_at && existingTrade.exit_price!=null)) &&
      form.elements.status.value==="open";
    if(reopening && !confirm(document.documentElement.lang==="en"?"Reopening this trade will clear its recorded exit price and realized P/L. Continue?":"إعادة فتح الصفقة ستمسح سعر الخروج والربح أو الخسارة المسجلين. هل تريد المتابعة؟")){
      form.elements.status.value="closed";
    }
    syncTradeStatusFields();
  });
  syncTradeStatusFields();

  const formatRiyadhDateTime=(date)=>{
    const parts=new Intl.DateTimeFormat("en-GB",{
      timeZone:"Asia/Riyadh",
      year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",hourCycle:"h23"
    }).formatToParts(date);
    const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
    return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
  };

  const updateTradeWeekday=()=>{
    const dateValue=String(form.elements.opened_at.value||"").split("T")[0];
    if(!dateValue){
      $("tradeWeekday").value="";
      return;
    }
    const [year,month,day]=dateValue.split("-").map(Number);
    const date=new Date(Date.UTC(year,month-1,day,12));
    $("tradeWeekday").value=new Intl.DateTimeFormat("ar-SA-u-nu-latn",{
      weekday:"long",timeZone:"UTC"
    }).format(date);
  };

  if(existingTrade){
    const opened=existingTrade.opened_at ? new Date(existingTrade.opened_at) : null;
    form.elements.opened_at.value=opened && !Number.isNaN(opened.getTime())
      ? formatRiyadhDateTime(opened)
      : formatRiyadhDateTime(new Date());
    form.elements.direction.value=String(existingTrade.direction||"buy").toLowerCase()==="sell"?"Sell":"Buy";
    ["setup_type","liquidity_type","trading_session","plan_adherence","emotional_state"].forEach(name=>setSelect(name,existingTrade[name]));
  } else {
    form.elements.opened_at.value=formatRiyadhDateTime(new Date());
  }

  updateTradeWeekday();

  const riskAmountInput=form.elements.risk_amount;
  const riskPercentInput=form.elements.risk_percent;
  const capitalHint=$("tradeCapitalHint");
  const selectedAccount=()=>accountRows.find(row=>row.id===selector.value);
  const balanceForRisk=()=>{
    const account=selectedAccount();
    if(!account)return 0;
    return getAccountMetrics(account,trades,existingTrade?.id||null).currentBalance;
  };
  const syncRisk=(source)=>{
    const balance=balanceForRisk();
    const amount=Number(riskAmountInput.value);
    const percent=Number(riskPercentInput.value);
    if(capitalHint)capitalHint.textContent="الرصيد المرجعي: "+tradingMoney(balance,selectedAccount()?.currency||"USD")+" — تعديل أحد الحقلين سيحدّث الآخر تلقائياً.";
    if(!(balance>0))return;
    if(source==="percent"&&riskPercentInput.value!==""&&Number.isFinite(percent)){
      riskAmountInput.value=(balance*percent/100).toFixed(2);
    }else if(source==="amount"&&riskAmountInput.value!==""&&Number.isFinite(amount)){
      riskPercentInput.value=(amount/balance*100).toFixed(2);
    }
  };
  riskAmountInput.addEventListener("input",()=>syncRisk("amount"));
  riskPercentInput.addEventListener("input",()=>syncRisk("percent"));
  selector.addEventListener("change",()=>syncRisk("percent"));
  if(riskAmountInput.value!=="")syncRisk("amount");
  else if(riskPercentInput.value!=="")syncRisk("percent");
  else syncRisk("");

  form.elements.opened_at.addEventListener("input",updateTradeWeekday);
  form.elements.opened_at.addEventListener("change",updateTradeWeekday);

  $("cancelTrade").onclick=()=>panel.remove();

  $("tradeEntry").onsubmit=async e=>{
    e.preventDefault();

    const form=e.currentTarget;
    const fd=new FormData(form);

    const optionalNumber=name=>{
      const value=fd.get(name);
      return value===""||value===null?null:Number(value);
    };

    const openedValue=fd.get("opened_at");

    let openedAt;
    try {
      // datetime-local has no timezone; interpret it explicitly as Riyadh time (+03:00).
      openedAt=openedValue ? new Date(`${openedValue}:00+03:00`).toISOString() : (existingTrade?.opened_at||new Date().toISOString());
      if(!openedAt || Number.isNaN(new Date(openedAt).getTime())) throw new Error("invalid date");
    } catch (_) {
      $("tradeMessage").textContent="تاريخ الدخول غير صالح.";
      return;
    }

    const payload={
      user_id:auth.user.id,
      account_id:String(fd.get("account_id")),
      symbol:String(fd.get("symbol")).trim().toUpperCase(),
      direction:String(fd.get("direction")).toLowerCase(),

      opened_at:openedAt,

      entry_price:Number(fd.get("entry_price")),
      exit_price:fd.get("status")==="closed" ? optionalNumber("exit_price") : null,
      volume:Number(fd.get("volume")),
      profit_loss:fd.get("status")==="closed" ? optionalNumber("profit_loss") : 0,
      status:String(fd.get("status")),

      stop_loss:optionalNumber("stop_loss"),
      take_profit:optionalNumber("take_profit"),
      risk_amount:optionalNumber("risk_amount"),
      risk_percent:optionalNumber("risk_percent"),

      commission:Number(fd.get("commission")||0),
      swap:Number(fd.get("swap")||0),

      setup_type:fd.get("setup_type")||null,
      liquidity_type:fd.get("liquidity_type")||null,
      trading_session:fd.get("trading_session")||null,
      entry_reason:String(fd.get("entry_reason")).trim()||null,
      plan_adherence:fd.get("plan_adherence")||null,
      emotional_state:fd.get("emotional_state")||null,
      trade_notes:String(fd.get("trade_notes")).trim()||null,
      chart_url:String(fd.get("chart_url")).trim()||null,

      closed_at:fd.get("status")==="closed"
        ? (existingTrade?.closed_at || new Date().toISOString())
        : null
    };

    const numericFields=[
      "entry_price",
      "exit_price",
      "volume",
      "profit_loss",
      "stop_loss",
      "take_profit",
      "risk_amount",
      "risk_percent",
      "commission",
      "swap"
    ];

    const invalidNumber=numericFields.some(name=>
      payload[name]!==null&&!Number.isFinite(payload[name])
    );

    if(
      !payload.account_id||
      !payload.symbol||
      !Number.isFinite(payload.entry_price)||
      payload.entry_price<=0||
      (payload.status==="closed" && (!Number.isFinite(payload.exit_price)||payload.exit_price<=0))||
      !Number.isFinite(payload.volume)||
      payload.volume<=0||
      (payload.status==="closed" && !Number.isFinite(payload.profit_loss))||
      !["open","closed"].includes(payload.status)||
      !["buy","sell"].includes(payload.direction)||
      invalidNumber||
      (payload.risk_percent!==null&&
       (payload.risk_percent<0||payload.risk_percent>100))||
      (payload.risk_amount!==null&&payload.risk_amount<0)||
      (payload.commission<0)||
      (payload.stop_loss!==null&&payload.stop_loss<=0)||
      (payload.take_profit!==null&&payload.take_profit<=0)||
      (payload.direction==="buy"&&payload.stop_loss!==null&&payload.stop_loss>=payload.entry_price)||
      (payload.direction==="buy"&&payload.take_profit!==null&&payload.take_profit<=payload.entry_price)||
      (payload.direction==="sell"&&payload.stop_loss!==null&&payload.stop_loss<=payload.entry_price)||
      (payload.direction==="sell"&&payload.take_profit!==null&&payload.take_profit>=payload.entry_price)
    ){
      $("tradeMessage").textContent="تحقق من صحة جميع البيانات والأرقام.";
      return;
    }

    const submit=form.querySelector('button[type="submit"]');
    submit.disabled=true;
    $("tradeMessage").textContent="جارٍ حفظ الصفقة...";

    const currentUser=(await db.auth.getUser()).data.user;
    const query=existingTrade
      ? db.from("trades").update(payload).eq("id",existingTrade.id).eq("user_id",currentUser.id)
      : db.from("trades").insert(payload);
    const {error}=await query;

    if(error){
      $("tradeMessage").textContent="تعذر حفظ الصفقة: "+error.message;
      submit.disabled=false;
      return;
    }

    alert(existingTrade ? "تم تحديث الصفقة بنجاح." : "تم حفظ الصفقة بنجاح.");
    panel.remove();
    await loadTrades();
  };
}

$("addTrade").onclick=()=>openTradeForm();

async function deleteTrade(trade){
  if(!trade?.id) return alert("لا يمكن حذف هذه الصفقة: معرّف الصفقة غير متوفر.");
  if(!confirm("هل أنت متأكد من حذف الصفقة؟ لا يمكن التراجع عن هذا الإجراء.")) return;
  const {data:auth,error:authError}=await db.auth.getUser();
  if(authError||!auth.user) return alert("انتهت الجلسة. يرجى تسجيل الدخول مجدداً.");
  const {error}=await db.from("trades").delete()
    .eq("id",trade.id)
    .eq("user_id",auth.user.id);
  if(error) return alert("تعذر حذف الصفقة: "+error.message);
  await loadTrades();
}


// TradeZella-inspired calendar: accurate Gregorian / Umm al-Qura Hijri views.
let calendarViewDate=calendarKeyToDate(calendarDateKey(new Date()));
let calendarSelectedDate=calendarDateKey(new Date());
let calendarSystem=(function(){try{return localStorage.getItem("malektrd-calendar-system")==="hijri"?"hijri":"gregorian"}catch(_){return "gregorian"}})();

function calendarDateKey(value){
 const date=value instanceof Date?value:new Date(value);
 if(Number.isNaN(date.getTime()))return "";
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
 const get=type=>parts.find(part=>part.type===type)?.value||"";
 return get("year")+"-"+get("month")+"-"+get("day");
}
function calendarDayName(key){
 const date=calendarKeyToDate(key);
 const locale=document.documentElement.lang==="en"?"en-US":"ar-SA";
 const calendar=calendarSystem==="hijri"?"islamic-umalqura":"gregory";
 return new Intl.DateTimeFormat(locale,{calendar,numberingSystem:"latn",weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Riyadh"}).format(date);
}
function calendarKeyToDate(key){
 const [y,m,d]=key.split("-").map(Number);
 return new Date(Date.UTC(y,m-1,d,12));
}
function calendarAddDays(date,days){
 const result=new Date(date);
 result.setUTCDate(result.getUTCDate()+days);
 return result;
}
function calendarMoney(value){
 return new Intl.NumberFormat(document.documentElement.lang==="en"?"en-US":"ar-SA-u-nu-latn",{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"}).format(Number(value)||0);
}
function calendarHijriParts(date,locale="en-US"){
 const parts=new Intl.DateTimeFormat(locale,{calendar:"islamic-umalqura",numberingSystem:"latn",timeZone:"Asia/Riyadh",year:"numeric",month:"numeric",day:"numeric"}).formatToParts(date);
 const get=type=>parts.find(part=>part.type===type)?.value||"";
 return {year:Number(get("year")),month:Number(get("month")),day:Number(get("day"))};
}
function calendarSameHijriMonth(a,b){
 const x=calendarHijriParts(a),y=calendarHijriParts(b);
 return x.year===y.year&&x.month===y.month;
}
function calendarMonthInfo(){
 if(calendarSystem==="gregorian"){
  const start=new Date(Date.UTC(calendarViewDate.getUTCFullYear(),calendarViewDate.getUTCMonth(),1,12));
  const length=new Date(Date.UTC(calendarViewDate.getUTCFullYear(),calendarViewDate.getUTCMonth()+1,0,12)).getUTCDate();
  return {start,dates:Array.from({length},(_,i)=>calendarAddDays(start,i)),label:new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US":"ar-SA",{calendar:"gregory",numberingSystem:"latn",month:"long",year:"numeric",timeZone:"Asia/Riyadh"}).format(start)};
 }
 let start=new Date(calendarViewDate);
 for(let i=0;i<32&&calendarSameHijriMonth(calendarAddDays(start,-1),calendarViewDate);i++)start=calendarAddDays(start,-1);
 const dates=[];
 for(let i=0;i<31;i++){
  const date=calendarAddDays(start,i);
  if(!calendarSameHijriMonth(date,calendarViewDate))break;
  dates.push(date);
 }
 const locale=document.documentElement.lang==="en"?"en-US":"ar-SA";
 const label=new Intl.DateTimeFormat(locale,{calendar:"islamic-umalqura",numberingSystem:"latn",month:"long",year:"numeric",timeZone:"Asia/Riyadh"}).format(calendarViewDate);
 return {start,dates,label};
}
function calendarTradesForView(){
 const market=$("calendarMarketFilter")?.value||"all";
 return (trades||[]).filter(trade=>(market==="all"||String(trade.symbol||"").toUpperCase()===market)&&Boolean(trade.opened_at));
}
function renderTradingCalendar(){
 const root=$("tradingCalendar");
 if(!root)return;
 const lang=document.documentElement.lang==="en"?"en":"ar";
 const w=lang==="en"?{
  title:"Trading Calendar",subtitle:"A clear view of your trading consistency and daily performance.",market:"Market",markets:["All markets","Gold · XAUUSD","Nasdaq · NASDAQ","Silver · XAGUSD","Dollar Index · DXY"],today:"Today",net:"Net P&L",count:"Trades",win:"Win rate",best:"Best day",profit:"Profit",loss:"Loss",flat:"Break-even",none:"No trades",detail:"Daily breakdown",wins:"Winners",losses:"Losers",choose:"Select a date to inspect its trades.",noTrades:"No trades recorded on this date.",buy:"Long",sell:"Short",prev:"Previous month",next:"Next month",gregorian:"Gregorian",hijri:"Hijri",trade:"trades"
 }:{
  title:"تقويم التداول",subtitle:"نظرة واضحة على انتظامك ونتائج تداولك اليومية.",market:"السوق",markets:["جميع الأسواق","الذهب · XAUUSD","ناسداك · NASDAQ","الفضة · XAGUSD","مؤشر الدولار · DXY"],today:"اليوم",net:"صافي الفترة",count:"الصفقات",win:"نسبة الفوز",best:"أفضل يوم",profit:"ربح",loss:"خسارة",flat:"تعادل",none:"دون تداول",detail:"تفاصيل اليوم",wins:"الرابحة",losses:"الخاسرة",choose:"اختر يوماً لعرض تفاصيل صفقاته.",noTrades:"لا توجد صفقات مسجلة في هذا اليوم.",buy:"شراء",sell:"بيع",prev:"الفترة السابقة",next:"الفترة التالية",gregorian:"ميلادي",hijri:"هجري",trade:"صفقة"
 };
 $("calendarTitle").textContent=w.title;
 root.querySelector(".calendar-heading p").textContent=w.subtitle;
 const marketLabel=root.querySelector(".calendar-filter-label");
 marketLabel.childNodes[0].textContent=w.market+" ";
 $("calendarMarketFilter").querySelectorAll("option").forEach((option,index)=>option.textContent=w.markets[index]||option.textContent);
 $("calendarToday").textContent=w.today;
 $("calendarPrev").setAttribute("aria-label",w.prev);
 $("calendarNext").setAttribute("aria-label",w.next);
 $("calendarGregorian").textContent=w.gregorian;
 $("calendarHijri").textContent=w.hijri;
 $("calendarGregorian").classList.toggle("is-active",calendarSystem==="gregorian");
 $("calendarHijri").classList.toggle("is-active",calendarSystem==="hijri");
 $("calendarGregorian").setAttribute("aria-pressed",String(calendarSystem==="gregorian"));
 $("calendarHijri").setAttribute("aria-pressed",String(calendarSystem==="hijri"));
 const weekdays=lang==="en"?["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]:["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
 root.querySelectorAll(".calendar-weekdays span").forEach((el,index)=>el.textContent=weekdays[index]);
 root.querySelectorAll(".calendar-stat span").forEach((el,index)=>el.textContent=[w.net,w.count,w.win,w.best][index]);
 root.querySelectorAll(".calendar-legend span").forEach((el,index)=>{if(el.lastChild)el.lastChild.textContent=[w.profit,w.loss,w.flat,w.none][index]});
 root.querySelector(".calendar-detail-heading .calendar-eyebrow").textContent="DAILY PERFORMANCE";
 const info=calendarMonthInfo();
 $("calendarMonthLabel").textContent=info.label;
 const dateKeys=info.dates.map(date=>calendarDateKey(date));
 const dateSet=new Set(dateKeys);
 const monthTrades=calendarTradesForView().filter(trade=>isClosedTrade(trade)&&dateSet.has(calendarDateKey(trade.opened_at)));
 const monthPnl=monthTrades.reduce((sum,trade)=>sum+(Number(trade.profit_loss)||0),0);
 const winners=monthTrades.filter(trade=>(Number(trade.profit_loss)||0)>0).length;
 const daily={};
 monthTrades.forEach(trade=>{const key=calendarDateKey(trade.opened_at);(daily[key]||(daily[key]=[])).push(trade)});
 const dayTotals=Object.entries(daily).map(([key,rows])=>({key,pnl:rows.reduce((sum,row)=>sum+(Number(row.profit_loss)||0),0)}));
 const best=dayTotals.filter(day=>day.pnl>0).sort((a,b)=>b.pnl-a.pnl)[0];
 $("calendarMonthPnl").textContent=calendarMoney(monthPnl);
 $("calendarMonthPnl").className=monthPnl>0?"positive":monthPnl<0?"negative":"";
 $("calendarMonthTrades").textContent=String(monthTrades.length);
 $("calendarMonthWinRate").textContent=monthTrades.length?(winners/monthTrades.length*100).toFixed(1)+"%":"—";
 $("calendarBestDay").textContent=best?String(calendarSystem==="hijri"?calendarHijriParts(calendarKeyToDate(best.key)).day:Number(best.key.slice(-2)))+" · "+calendarMoney(best.pnl):"—";
 const cells=[];
 const offset=info.start.getUTCDay();
 for(let i=0;i<offset;i++)cells.push('<div class="tz-day tz-day-blank" aria-hidden="true"></div>');
 info.dates.forEach(date=>{
  const key=calendarDateKey(date),rows=daily[key]||[];
  const pnl=rows.reduce((sum,trade)=>sum+(Number(trade.profit_loss)||0),0);
  const state=!rows.length?"empty":pnl>0?"profit":pnl<0?"loss":"flat";
  const selected=calendarSelectedDate===key;
  const today=calendarDateKey(new Date())===key;
  const number=calendarSystem==="hijri"?calendarHijriParts(date).day:date.getUTCDate();
  const stateLabel=state==="profit"?w.profit:state==="loss"?w.loss:state==="flat"?w.flat:w.none;
  const amount=rows.length?'<span class="tz-day-pnl">'+calendarMoney(pnl)+'</span><span class="tz-day-count">'+rows.length+' '+w.trade+'</span>':'<span class="tz-day-empty">—</span>';
  cells.push('<button type="button" class="tz-day '+state+(selected?" is-selected":"")+(today?" is-today":"")+'" data-calendar-date="'+key+'" aria-pressed="'+selected+'" aria-label="'+escapeHTML(calendarDayName(key)+" · "+stateLabel)+'"><span class="tz-day-number">'+number+'</span>'+amount+'</button>');
 });
 $("calendarDays").innerHTML=cells.join("");
 const selectedKey=dateSet.has(calendarSelectedDate)?calendarSelectedDate:null;
 const detailRows=selectedKey?daily[selectedKey]||[]:[];
 if(!selectedKey){
  $("calendarSelectedDate").textContent=w.detail;
  $("calendarSelectedPnl").textContent="—";
  $("calendarSelectedPnl").className="";
  $("calendarSelectedCount").textContent="0";
  $("calendarSelectedWins").textContent="0";
  $("calendarSelectedLosses").textContent="0";
  $("calendarSelectedTrades").innerHTML='<p class="calendar-empty-state">'+w.choose+'</p>';
  return;
 }
 const pnl=detailRows.reduce((sum,trade)=>sum+(Number(trade.profit_loss)||0),0);
 $("calendarSelectedDate").textContent=calendarDayName(selectedKey);
 $("calendarSelectedPnl").textContent=calendarMoney(pnl);
 $("calendarSelectedPnl").className=pnl>0?"positive":pnl<0?"negative":"";
 $("calendarSelectedCount").textContent=String(detailRows.length);
 $("calendarSelectedWins").textContent=String(detailRows.filter(trade=>(Number(trade.profit_loss)||0)>0).length);
 $("calendarSelectedLosses").textContent=String(detailRows.filter(trade=>(Number(trade.profit_loss)||0)<0).length);
 $("calendarSelectedTrades").innerHTML=detailRows.length?detailRows.map(trade=>{
  const time=trade.opened_at?new Intl.DateTimeFormat(lang==="en"?"en-US":"ar-SA-u-nu-latn",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Riyadh"}).format(new Date(trade.opened_at)):"";
  const side=String(trade.direction||"").toLowerCase()==="buy"?w.buy:w.sell;
  const result=Number(trade.profit_loss)||0;
  return '<div class="tz-trade-row"><div class="tz-trade-symbol"><strong>'+escapeHTML(trade.symbol||"—")+'</strong><span>'+escapeHTML(side)+(time?" · "+escapeHTML(time):"")+'</span></div><strong class="'+(result>0?"positive":result<0?"negative":"")+'">'+calendarMoney(result)+'</strong></div>';
 }).join(""):'<p class="calendar-empty-state">'+w.noTrades+'</p>';
}
function calendarNavigate(direction){
 const info=calendarMonthInfo();
 if(calendarSystem==="gregorian"){
  calendarViewDate=new Date(Date.UTC(calendarViewDate.getUTCFullYear(),calendarViewDate.getUTCMonth()+direction,1,12));
 }else{
  calendarViewDate=calendarAddDays(info.start,direction<0?-1:info.dates.length);
 }
 renderTradingCalendar();
}
$("calendarPrev")?.addEventListener("click",()=>calendarNavigate(-1));
$("calendarNext")?.addEventListener("click",()=>calendarNavigate(1));
$("calendarToday")?.addEventListener("click",()=>{calendarViewDate=calendarKeyToDate(calendarDateKey(new Date()));calendarSelectedDate=calendarDateKey(new Date());renderTradingCalendar()});
$("calendarGregorian")?.addEventListener("click",()=>{calendarSystem="gregorian";try{localStorage.setItem("malektrd-calendar-system",calendarSystem)}catch(_){};renderTradingCalendar()});
$("calendarHijri")?.addEventListener("click",()=>{calendarSystem="hijri";try{localStorage.setItem("malektrd-calendar-system",calendarSystem)}catch(_){};renderTradingCalendar()});
$("calendarMarketFilter")?.addEventListener("change",renderTradingCalendar);
$("calendarDays")?.addEventListener("click",event=>{
 const button=event.target.closest("[data-calendar-date]");
 if(!button)return;
 calendarSelectedDate=button.dataset.calendarDate;
 renderTradingCalendar();
});
document.addEventListener("app-language-change",renderTradingCalendar);

// Render the calendar immediately on page entry; calendar mode buttons only switch calendars.
renderTradingCalendar();
