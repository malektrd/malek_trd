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
   '<tr><td colspan="7">تعذر تحميل الصفقات: '+
   escapeHTML(error.message)+'</td></tr>';
  return;
 }

 trades=data||[];
 renderTrades();
 updateDashboard();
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

function renderTrades(){
 const tbody=$("tradesTable");
 tbody.innerHTML="";

 $("recentTrades").innerHTML="";

 if(!trades.length){
  tbody.innerHTML='<tr><td colspan="7">لا توجد صفقات مسجلة.</td></tr>';
  $("recentTrades").textContent="لا توجد صفقات حتى الآن.";
  return;
 }

 trades.forEach((trade,index)=>{
  const tr=document.createElement("tr");

  [
   trade.symbol,
   trade.direction,
   trade.entry_price,
   trade.exit_price,
   trade.volume,
   trade.profit_loss
  ].forEach(value=>{
   const td=document.createElement("td");
   td.textContent=value??"-";
   tr.appendChild(td);
  });

  const actions=document.createElement("td");
  const edit=document.createElement("button");
  edit.type="button";
  edit.className="secondary";
  edit.textContent="تعديل";
  edit.addEventListener("click",()=>openTradeForm(trade));
  const remove=document.createElement("button");
  remove.type="button";
  remove.className="secondary";
  remove.textContent="حذف";
  remove.style.marginInlineStart="6px";
  remove.addEventListener("click",()=>deleteTrade(trade));
  actions.append(edit,remove);
  tr.appendChild(actions);
  tbody.appendChild(tr);

  if(index<5){
   const card=document.createElement("div");
   card.className="account-item";
   card.textContent=
    trade.symbol+" | "+trade.direction+
    " | "+trade.profit_loss;
   $("recentTrades").appendChild(card);
  }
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
    .select("id,account_name")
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
          <label>تاريخ ووقت الدخول (توقيت الرياض)</label>
          <input name="opened_at" type="datetime-local" required>
        </div>

        <div>
          <label>يوم الأسبوع</label>
          <input id="tradeWeekday" type="text" readonly aria-readonly="true" placeholder="يُحدد تلقائياً">
        </div>

        <div>
          <label>سعر الدخول</label>
          <input name="entry_price" type="number" step="any" min="0.00000001" required value="${existingTrade?.entry_price??""}">
        </div>

        <div>
          <label>سعر وقف الخسارة SL</label>
          <input name="stop_loss" type="number" step="any" value="${existingTrade?.stop_loss??""}">
        </div>

        <div>
          <label>سعر الهدف TP</label>
          <input name="take_profit" type="number" step="any" value="${existingTrade?.take_profit??""}">
        </div>

        <div>
          <label>سعر الخروج</label>
          <input name="exit_price" type="number" step="any" min="0.00000001" required value="${existingTrade?.exit_price??""}">
        </div>

        <div>
          <label>حجم العقد</label>
          <input name="volume" type="number" step="any" min="0.00000001" required value="${existingTrade?.volume??""}">
        </div>

        <div>
          <label>صافي الربح أو الخسارة بعد التكاليف</label>
          <small class="field-hint">أدخل النتيجة الصافية كما تظهر في سجل الوسيط؛ العمولة والسواب للتوثيق ولا يُخصمان تلقائياً.</small>
          <input name="profit_loss" type="number" step="any" required value="${existingTrade?.profit_loss??""}">
        </div>

        <div>
          <label>العمولة (للتوثيق فقط)</label>
          <input name="commission" type="number" step="any" min="0" value="${existingTrade?.commission??0}">
        </div>

        <div>
          <label>السواب (للتوثيق فقط)</label>
          <input name="swap" type="number" step="any" value="${existingTrade?.swap??0}">
        </div>

      </div>

      <h4 class="accent">إدارة المخاطر</h4>
      <div class="form-grid">

        <div>
          <label>مبلغ المخاطرة</label>
          <input name="risk_amount" type="number" step="any" min="0" value="${existingTrade?.risk_amount??""}">
        </div>

        <div>
          <label>نسبة المخاطرة %</label>
          <input name="risk_percent" type="number" step="any" min="0" max="100" value="${existingTrade?.risk_percent??""}">
        </div>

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
    $("tradeWeekday").value=new Intl.DateTimeFormat("ar-SA",{
      weekday:"long",timeZone:"UTC"
    }).format(date);
  };

  if(existingTrade){
    const opened=existingTrade.opened_at ? new Date(existingTrade.opened_at) : null;
    form.elements.opened_at.value=opened && !Number.isNaN(opened.getTime())
      ? formatRiyadhDateTime(opened)
      : formatRiyadhDateTime(new Date());
    ["setup_type","liquidity_type","trading_session","plan_adherence","emotional_state"].forEach(name=>setSelect(name,existingTrade[name]));
  } else {
    form.elements.opened_at.value=formatRiyadhDateTime(new Date());
  }

  updateTradeWeekday();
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
      exit_price:Number(fd.get("exit_price")),
      volume:Number(fd.get("volume")),
      profit_loss:Number(fd.get("profit_loss")),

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

      closed_at:new Date().toISOString()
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
      !Number.isFinite(payload.exit_price)||
      payload.exit_price<=0||
      !Number.isFinite(payload.volume)||
      payload.volume<=0||
      !Number.isFinite(payload.profit_loss)||
      invalidNumber||
      (payload.risk_percent!==null&&
       (payload.risk_percent<0||payload.risk_percent>100))||
      (payload.risk_amount!==null&&payload.risk_amount<0)||
      (payload.commission<0)||
      (payload.swap<0)||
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


// Interactive trading calendar — derives every figure from the authenticated user's trades.
let calendarViewDate=new Date();
let calendarSelectedDate=calendarDateKey(new Date());

function calendarDateKey(value){
 const date=value instanceof Date?value:new Date(value);
 if(Number.isNaN(date.getTime()))return "";
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
 const get=type=>parts.find(part=>part.type===type)?.value||"";
 return get("year")+"-"+get("month")+"-"+get("day");
}
function calendarMoney(value){
 const number=Number(value)||0;
 return new Intl.NumberFormat(document.documentElement.lang==="en"?"en-US":"ar-SA",{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"}).format(number);
}
function calendarMonthName(date){
 return new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US":"ar-SA",{month:"long",year:"numeric",timeZone:"Asia/Riyadh"}).format(date);
}
function calendarDayName(key){
 const [y,m,d]=key.split("-").map(Number);
 return new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US":"ar-SA",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Riyadh"}).format(new Date(Date.UTC(y,m-1,d,9)));
}
function calendarTradesForView(){
 const market=$("calendarMarketFilter")?.value||"all";
 return (trades||[]).filter(trade=>{
  if(market!=="all"&&String(trade.symbol||"").toUpperCase()!==market)return false;
  return Boolean(trade.opened_at);
 });
}
function renderTradingCalendar(){
 const root=$("tradingCalendar");
 if(!root)return;
 const lang=document.documentElement.lang==="en"?"en":"ar";
 const words=lang==="en"?{
  title:"Trading Calendar",subtitle:"Explore your trading activity and results day by day",market:"Market",all:"All markets",gold:"Gold · XAUUSD",nas:"Nasdaq · NASDAQ",silver:"Silver · XAGUSD",dxy:"Dollar Index · DXY",today:"Today",net:"Net P&L",count:"Trades",win:"Win rate",best:"Best day",profit:"Profitable",loss:"Losing",flat:"Break-even",none:"No trades",detail:"Day details",daily:"DAILY BREAKDOWN",wins:"Wins",losses:"Losses",choose:"Select a day to view its trades.",noTrades:"No trades recorded for this day.",buy:"Buy",sell:"Sell",prev:"Previous month",next:"Next month"
 }:{
  title:"تقويم التداول التفاعلي",subtitle:"استكشف نشاطك ونتائج صفقاتك يوماً بيوم",market:"السوق",all:"جميع الأسواق",gold:"الذهب · XAUUSD",nas:"ناسداك · NASDAQ",silver:"الفضة · XAGUSD",dxy:"مؤشر الدولار · DXY",today:"اليوم",net:"صافي الشهر",count:"الصفقات",win:"نسبة الفوز",best:"أفضل يوم",profit:"يوم رابح",loss:"يوم خاسر",flat:"تعادل",none:"دون تداول",detail:"تفاصيل اليوم",daily:"ملخص اليوم",wins:"الرابحة",losses:"الخاسرة",choose:"اختر يوماً من التقويم لعرض تفاصيل صفقاته.",noTrades:"لا توجد صفقات مسجلة في هذا اليوم.",buy:"شراء",sell:"بيع",prev:"الشهر السابق",next:"الشهر التالي"
 };
 $("calendarTitle").textContent=words.title;
 root.querySelector(".calendar-heading p").textContent=words.subtitle;
 root.querySelector(".calendar-filter-label").firstChild.textContent=words.market+" ";
 const marketSelect=$("calendarMarketFilter");
 const options=[words.all,words.gold,words.nas,words.silver,words.dxy];
 marketSelect.querySelectorAll("option").forEach((option,index)=>option.textContent=options[index]||option.textContent);
 $("calendarToday").textContent=words.today;
 $("calendarPrev").setAttribute("aria-label",words.prev);
 $("calendarNext").setAttribute("aria-label",words.next);
 const weekdayLabels=lang==="en"?["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]:["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
 root.querySelectorAll(".calendar-weekdays span").forEach((el,i)=>el.textContent=weekdayLabels[i]);
 const statLabels=root.querySelectorAll(".calendar-stat span");
 [words.net,words.count,words.win,words.best].forEach((label,i)=>{if(statLabels[i])statLabels[i].textContent=label});
 const legend=root.querySelectorAll(".calendar-legend span");
 [words.profit,words.loss,words.flat,words.none].forEach((label,i)=>{if(legend[i])legend[i].lastChild.textContent=label});
 root.querySelector(".calendar-eyebrow").textContent="TRADING ACTIVITY";
 root.querySelector(".calendar-detail-heading .calendar-eyebrow").textContent=words.daily;
 const selectedTrades=root.querySelector("#calendarSelectedTrades");
 const all=calendarTradesForView();
 const y=calendarViewDate.getFullYear(),m=calendarViewDate.getMonth();
 $("calendarMonthLabel").textContent=calendarMonthName(calendarViewDate);
 const monthTrades=all.filter(trade=>{const key=calendarDateKey(trade.opened_at);return key.startsWith(y+"-"+String(m+1).padStart(2,"0")+"-")});
 const monthPnl=monthTrades.reduce((sum,trade)=>sum+(Number(trade.profit_loss)||0),0);
 const wins=monthTrades.filter(trade=>(Number(trade.profit_loss)||0)>0).length;
 const bestByDay={};
 monthTrades.forEach(trade=>{const key=calendarDateKey(trade.opened_at);bestByDay[key]=(bestByDay[key]||0)+(Number(trade.profit_loss)||0)});
 const best=Object.entries(bestByDay).sort((a,b)=>b[1]-a[1])[0];
 $("calendarMonthPnl").textContent=calendarMoney(monthPnl);
 $("calendarMonthPnl").className=monthPnl>0?"positive":monthPnl<0?"negative":"";
 $("calendarMonthTrades").textContent=String(monthTrades.length);
 $("calendarMonthWinRate").textContent=monthTrades.length?((wins/monthTrades.length)*100).toFixed(1)+"%":"—";
 $("calendarBestDay").textContent=best&&best[1]>0?best[0].slice(-2)+" · "+calendarMoney(best[1]):"—";
 const dayMap={};
 monthTrades.forEach(trade=>{const key=calendarDateKey(trade.opened_at);(dayMap[key]||(dayMap[key]=[])).push(trade)});
 const firstDay=new Date(y,m,1).getDay();
 const daysInMonth=new Date(y,m+1,0).getDate();
 const cells=[];
 for(let i=0;i<firstDay;i++)cells.push('<div class="calendar-day-cell is-blank" aria-hidden="true"></div>');
 for(let day=1;day<=daysInMonth;day++){
  const key=y+"-"+String(m+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
  const dayRows=dayMap[key]||[];
  const pnl=dayRows.reduce((sum,trade)=>sum+(Number(trade.profit_loss)||0),0);
  const state=!dayRows.length?"empty":pnl>0?"profit":pnl<0?"loss":"neutral";
  const selected=calendarSelectedDate===key;
  const today=calendarDateKey(new Date())===key;
  const stateLabel=state==="profit"?words.profit:state==="loss"?words.loss:state==="neutral"?words.flat:words.none;
  cells.push('<button type="button" class="calendar-day-cell '+state+(selected?" selected":"")+(today?" is-today":"")+'" data-calendar-date="'+key+'" aria-label="'+escapeHTML(calendarDayName(key)+" — "+stateLabel)+'" aria-pressed="'+selected+'"><span class="calendar-day-number">'+day+'</span>'+(dayRows.length?'<span class="calendar-day-pnl">'+calendarMoney(pnl)+'</span><span class="calendar-day-count">'+dayRows.length+' '+(lang==="en"?"trades":"صفقة")+'</span>':'<span class="calendar-day-empty">—</span>')+'</button>');
 }
 $("calendarDays").innerHTML=cells.join("");
 const detailKey=calendarSelectedDate&&calendarSelectedDate.startsWith(y+"-"+String(m+1).padStart(2,"0")+"-")?calendarSelectedDate:null;
 if(!detailKey){
  $("calendarSelectedDate").textContent=words.detail;
  $("calendarSelectedPnl").textContent="—";
  $("calendarSelectedCount").textContent="0";
  $("calendarSelectedWins").textContent="0";
  $("calendarSelectedLosses").textContent="0";
  selectedTrades.innerHTML='<p class="calendar-empty-state">'+words.choose+'</p>';
  return;
 }
 const rows=dayMap[detailKey]||[];
 const pnl=rows.reduce((sum,trade)=>sum+(Number(trade.profit_loss)||0),0);
 $("calendarSelectedDate").textContent=calendarDayName(detailKey);
 $("calendarSelectedPnl").textContent=calendarMoney(pnl);
 $("calendarSelectedPnl").className=pnl>0?"positive":pnl<0?"negative":"";
 $("calendarSelectedCount").textContent=String(rows.length);
 $("calendarSelectedWins").textContent=String(rows.filter(trade=>(Number(trade.profit_loss)||0)>0).length);
 $("calendarSelectedLosses").textContent=String(rows.filter(trade=>(Number(trade.profit_loss)||0)<0).length);
 selectedTrades.innerHTML=rows.length?rows.map(trade=>'<div class="calendar-trade-row"><div><strong>'+escapeHTML(trade.symbol||"—")+'</strong><span>'+escapeHTML(String(trade.direction||"").toLowerCase()==="buy"?words.buy:words.sell)+' · '+escapeHTML(trade.trading_session||"")+'</span></div><strong class="'+((Number(trade.profit_loss)||0)>0?"positive":(Number(trade.profit_loss)||0)<0?"negative":"")+'">'+calendarMoney(trade.profit_loss)+'</strong></div>').join(""):'<p class="calendar-empty-state">'+words.noTrades+'</p>';
}

$("calendarPrev")?.addEventListener("click",()=>{calendarViewDate=new Date(calendarViewDate.getFullYear(),calendarViewDate.getMonth()-1,1);renderTradingCalendar()});
$("calendarNext")?.addEventListener("click",()=>{calendarViewDate=new Date(calendarViewDate.getFullYear(),calendarViewDate.getMonth()+1,1);renderTradingCalendar()});
$("calendarToday")?.addEventListener("click",()=>{calendarViewDate=new Date();calendarSelectedDate=calendarDateKey(new Date());renderTradingCalendar()});
$("calendarMarketFilter")?.addEventListener("change",()=>renderTradingCalendar());
$("calendarDays")?.addEventListener("click",event=>{
 const button=event.target.closest("[data-calendar-date]");
 if(!button)return;
 calendarSelectedDate=button.dataset.calendarDate;
 renderTradingCalendar();
});
document.addEventListener("app-language-change",()=>renderTradingCalendar());
