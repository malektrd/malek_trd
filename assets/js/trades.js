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
  tbody.innerHTML='<tr><td colspan="8">لا توجد صفقات مسجلة.</td></tr>';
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
   trade.profit_loss,
   trade.status==="open" ? "مفتوحة" : "مغلقة"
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
    .select("id,account_name,initial_balance,currency")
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
          <label>حالة الصفقة</label>
          <select name="status" id="tradeStatus">
            <option value="open">مفتوحة</option>
            <option value="closed">مغلقة</option>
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
          <input name="exit_price" type="number" step="any" min="0.00000001" value="${existingTrade?.exit_price??""}">
        </div>

        <div>
          <label>حجم العقد</label>
          <input name="volume" type="number" step="any" min="0.00000001" required value="${existingTrade?.volume??""}">
        </div>

        <div>
          <label>قيمة رأس المال قبل الصفقة</label>
          <input name="capital_before" id="tradeCapitalBefore" type="number" step="any" readonly>
          <small class="field-hint">يُحسب تلقائياً من الرصيد الأولي ونتائج الصفقات المغلقة في هذا الحساب.</small>
        </div>

        <div>
          <label>رأس المال بعد الربح أو الخسارة</label>
          <input id="tradeCapitalAfter" type="number" step="any" readonly>
          <small class="field-hint">يتحدث تلقائياً عند إدخال صافي نتيجة الصفقة.</small>
        </div>

        <div>
          <label>صافي الربح أو الخسارة بعد التكاليف</label>
          <small class="field-hint">أدخل النتيجة الصافية كما تظهر في سجل الوسيط؛ العمولة والسواب للتوثيق ولا يُخصمان تلقائياً.</small>
          <input name="profit_loss" type="number" step="any" value="${existingTrade?.profit_loss??""}">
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
  const form=$("tradeEntry");
  const setSelect=(name,value)=>{ if(value) form.elements[name].value=value; };

  let accountClosedProfit=0;
  const refreshCapitalPreview=async()=>{
    const selectedAccount=accountRows.find(account=>account.id===selector.value);
    if(!selectedAccount)return;
    const {data:accountTrades,error:historyError}=await db
      .from("trades")
      .select("id,profit_loss,status")
      .eq("account_id",selectedAccount.id)
      .eq("user_id",auth.user.id);
    if(historyError){
      $("tradeMessage").textContent="تعذر احتساب رأس المال: "+historyError.message;
      return;
    }
    accountClosedProfit=(accountTrades||[])
      .filter(trade=>trade.status==="closed" && trade.id!==existingTrade?.id)
      .reduce((total,trade)=>total+(Number(trade.profit_loss)||0),0);
    const capitalBefore=(Number(selectedAccount.initial_balance)||0)+accountClosedProfit;
    $("tradeCapitalBefore").value=capitalBefore.toFixed(2);
    updateCapitalAfter();
  };
  const updateCapitalAfter=()=>{
    const capitalBefore=Number($("tradeCapitalBefore").value)||0;
    const isClosed=form.elements.status.value==="closed";
    const result=isClosed && form.elements.profit_loss.value!==""
      ? Number(form.elements.profit_loss.value)
      : 0;
    $("tradeCapitalAfter").value=(capitalBefore+(Number.isFinite(result)?result:0)).toFixed(2);
  };
  selector.addEventListener("change",refreshCapitalPreview);
  form.elements.profit_loss.addEventListener("input",updateCapitalAfter);
  form.elements.status.addEventListener("change",updateCapitalAfter);
  refreshCapitalPreview();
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

  const initialStatus=existingTrade
    ? ((existingTrade.closed_at || existingTrade.exit_price != null) ? "closed" : "open")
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
  form.elements.status.addEventListener("change",syncTradeStatusFields);
  syncTradeStatusFields();
  updateCapitalAfter();

  if(existingTrade){
    form.elements.direction.value=existingTrade.direction==="sell" ? "Sell" : "Buy";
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
