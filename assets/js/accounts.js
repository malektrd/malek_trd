// Trading accounts

async function renderCentralMt5Connection(account,container){
  const section=document.createElement("section");
  section.className="panel section mt5-central-connection";
  const heading=document.createElement("h4");
  heading.textContent="الربط المركزي الآمن — Investor Password";
  const description=document.createElement("p");
  description.textContent="الربط المركزي متعدد الوسطاء قيد التجهيز. استخدم حالياً خيار ربط MT5 المحلي للقراءة فقط؛ لا تدخل كلمة مرور المستثمر في هذه المرحلة."
  const status=document.createElement("p");
  status.setAttribute("role","status");
  status.textContent="جارٍ التحقق من حالة الربط...";
  const form=document.createElement("form");
  form.hidden=true;
  form.innerHTML='<label>رقم حساب MT5 (Login)</label><input name="login" inputmode="numeric" autocomplete="off" required pattern="[0-9]{5,16}" maxlength="16"><label>كلمة مرور المستثمر (Investor Password)</label><input name="investor_password" type="password" autocomplete="new-password" required maxlength="256"><label>اسم السيرفر (Server)</label><input name="server" autocomplete="off" required maxlength="100"><small>لا تستخدم كلمة مرور التداول الرئيسية.</small><div class="actions"><button type="submit">حفظ بيانات الربط المشفرة</button><button type="button" class="secondary" data-action="cancel">إلغاء</button></div>';
  const connect=document.createElement("button");
  connect.type="button";
  connect.className="secondary";
  connect.textContent="الربط المركزي قيد التجهيز";
  connect.disabled=true;
  form.hidden=true;
  const revoke=document.createElement("button");
  revoke.type="button";
  revoke.className="secondary";
  revoke.textContent="إلغاء الربط وحذف بيانات الدخول";
  revoke.hidden=true;
  section.append(heading,description,status,connect,form,revoke);
  container.appendChild(section);

  const authHeaders=async()=>{
    const {data,error}=await db.auth.getSession();
    const token=data?.session?.access_token;
    if(error||!token)throw new Error("يرجى تسجيل الدخول مجدداً.");
    return {Authorization:"Bearer "+token,"Content-Type":"application/json"};
  };
  const refresh=async()=>{
    try{
      const response=await fetch("/api/mt5-connection?account_id="+encodeURIComponent(account.id),{headers:await authHeaders(),cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"تعذر قراءة حالة الربط.");
      const c=result.connection;
      if(c&&!c.revoked_at){
        status.textContent="الحالة: "+({pending:"بانتظار تشغيل بوابة MT5 المركزية",queued:"في قائمة الانتظار",connecting:"جارٍ الاتصال",connected:"متصل",error:"تعذر الاتصال",revoked:"ملغى"}[c.status]||c.status)+" — الحساب "+c.login+" — السيرفر "+c.server_name;
        connect.textContent="تحديث بيانات الاتصال";
        revoke.hidden=false;
      }else{
        status.textContent="لم تُضف بيانات ربط مركزية لهذا الحساب بعد.";
        connect.textContent="إعداد الربط المركزي";
        revoke.hidden=true;
      }
    }catch(error){status.textContent=error.message||"تعذر تحميل حالة الربط.";}
  };
  connect.onclick=()=>{form.hidden=!form.hidden;};
  form.querySelector('[data-action="cancel"]').onclick=()=>{form.reset();form.hidden=true;};
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=form.querySelector('button[type="submit"]');
    submit.disabled=true;
    try{
      const data=new FormData(form);
      const payload={account_id:account.id,login:String(data.get("login")||"").trim(),investor_password:String(data.get("investor_password")||""),server:String(data.get("server")||"").trim()};
      const response=await fetch("/api/mt5-connection",{method:"POST",headers:await authHeaders(),body:JSON.stringify(payload)});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"تعذر حفظ بيانات الربط.");
      form.reset();form.hidden=true;
      status.textContent="تم حفظ بيانات المستثمر مشفرة. الاتصال الفعلي ينتظر تشغيل خادم MT5 المركزي.";
      await refresh();
    }catch(error){status.textContent=error.message||"تعذر حفظ بيانات الربط.";}
    finally{submit.disabled=false;}
  };
  revoke.onclick=async()=>{
    if(!window.confirm("سيتم إلغاء الربط وحذف كلمة مرور المستثمر المشفرة. هل تريد المتابعة؟"))return;
    revoke.disabled=true;
    try{
      const response=await fetch("/api/mt5-connection",{method:"DELETE",headers:await authHeaders(),body:JSON.stringify({account_id:account.id})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"تعذر إلغاء الربط.");
      status.textContent="تم إلغاء الربط وحذف بيانات الدخول المشفرة.";
      await refresh();
    }catch(error){status.textContent=error.message||"تعذر إلغاء الربط.";}
    finally{revoke.disabled=false;}
  };
  await refresh();
}


function isMt5TradingAccount(account){
  const platform=String(account.platform||"").trim().replace(/[._-]/g," ");
  return /^(mt5|meta ?trader ?5|metatrader5)$/i.test(platform) || /\bmt5\b|meta ?trader ?5/i.test(String(account.platform||""));
}

function renderAccountCard(account,target,enableMt5Pairing=false){
  const item=document.createElement("div");
  item.className="account-item";

  const title=document.createElement("h3");
  title.textContent=account.account_name;
  item.appendChild(title);

  const fields=[
    ["الوسيط",account.broker],
    ["المنصة",account.platform],
    ["نوع الحساب",account.account_type],
    ["العملة",account.currency],
    ["الرصيد الأولي",account.initial_balance]
  ];

  const performance=getAccountMetrics(account);
  const currency=String(account.currency||"USD").toUpperCase();
  const summary=document.createElement("div");
  summary.className="account-performance-grid";
  [
    ["الرصيد الحالي",performance.balanceAvailable?tradingMoney(performance.currentBalance,currency):"غير متاح — تعذر تحميل الحركات"],
    ["صافي التداول",tradingMoney(performance.net,currency)],
    ["الإيداعات",tradingMoney(performance.deposits,currency)],
    ["السحوبات",tradingMoney(performance.withdrawals,currency)],
    ["العائد",tradingPercent(performance.returnPercent)],
    ["نسبة الفوز",tradingPercent(performance.winRate)],
    ["الصفقات المغلقة",String(performance.total)],
    ["الصفقات المفتوحة",String(performance.openTrades)]
  ].forEach(([label,value])=>{
    const metric=document.createElement("div");
    metric.className="account-performance-metric";
    const caption=document.createElement("span");caption.textContent=label;
    const strong=document.createElement("strong");strong.textContent=value;
    metric.append(caption,strong);summary.appendChild(metric);
  });
  const note=document.createElement("small");
  note.className="account-balance-note";
  note.textContent=performance.balanceAvailable?"الرصيد المحسوب = الرصيد الأولي + صافي الصفقات المغلقة + الإيداعات − السحوبات.":"لا يمكن تأكيد الرصيد الحالي حتى ينجح تحميل سجل الإيداعات والسحوبات.";
  summary.appendChild(note);
  item.appendChild(summary);

  fields.forEach(([label,value])=>{
    if(value===null||value===undefined||value==="")return;
    const p=document.createElement("p");
    p.textContent=label+": "+value;
    item.appendChild(p);
  });

  const editButton=document.createElement("button");
  editButton.textContent="تعديل الحساب";
  editButton.className="secondary";
  editButton.onclick=()=>openEditAccountForm(account);
  item.appendChild(editButton);

  if(enableMt5Pairing){
    renderCentralMt5Connection(account,item);
  }

  if(enableMt5Pairing){
    const pairButton=document.createElement("button");
    pairButton.textContent="ربط MT5 للمزامنة التلقائية";
    pairButton.className="secondary";
    pairButton.onclick=async()=>{
      pairButton.disabled=true;
      try{
        const {data:sessionData,error:sessionError}=await db.auth.getSession();
        const accessToken=sessionData?.session?.access_token;
        if(sessionError||!accessToken)throw new Error("يرجى تسجيل الدخول مجدداً.");
        const response=await fetch("/api/mt5-pair",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},body:JSON.stringify({account_id:account.id})});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||"تعذر إنشاء رمز الربط.");
        const dialog=document.createElement("div");
        dialog.className="panel section";
        dialog.innerHTML='<h3>رمز ربط MT5 — يظهر مرة واحدة</h3><p>انسخ الرمز وضعه في إعدادات MALEK TRD ReadOnly Sync داخل MT5. لا تشاركه مع أي شخص.</p><textarea readonly rows="3" style="width:100%"></textarea><p>في MT5 أضف رابط المعاينة الحالي إلى قائمة WebRequest المسموحة.</p><button type="button" class="secondary">إغلاق</button>';
        dialog.querySelector("textarea").value=result.token;
        dialog.querySelector("button").onclick=()=>dialog.remove();
        $("mt5IntegrationPanel").prepend(dialog);
        if(navigator.clipboard?.writeText)navigator.clipboard.writeText(result.token).catch(()=>{});
      }catch(error){alert(error.message||"تعذر الربط.");}
      finally{pairButton.disabled=false;}
    };
    item.appendChild(pairButton);
  }
  target.appendChild(item);
}

function renderAccounts(){
  const manualList=$("accountsList");
  const mt5List=$("mt5AccountsList");
  manualList.innerHTML="";
  mt5List.innerHTML="";

  const mt5Accounts=accounts.filter(isMt5TradingAccount);
  const manualAccounts=accounts.filter(account=>!isMt5TradingAccount(account));

  if(!mt5Accounts.length){
    mt5List.innerHTML='<div class="empty">لا توجد حسابات MT5 مرتبطة بعد. أضف حساباً جديداً واختر MT5 في خانة المنصة ليظهر هنا.</div>';
  }else{
    mt5Accounts.forEach(account=>renderAccountCard(account,mt5List,true));
  }

  if(!manualAccounts.length){
    manualList.innerHTML='<div class="empty">لا توجد حسابات يدوية حالياً.</div>';
  }else{
    manualAccounts.forEach(account=>renderAccountCard(account,manualList,false));
  }
}

function openEditAccountForm(account){
  if($("accountForm"))return;

  const panel=document.createElement("div");
  panel.id="accountForm";
  panel.className="panel section";

  panel.innerHTML=`
    <h3>تعديل حساب التداول</h3>
    <form id="editAccountEntry">
      <label>اسم الحساب</label>
      <input name="account_name" required maxlength="100">

      <label>الوسيط</label>
      <input name="broker">

      <label>المنصة</label>
      <input name="platform">

      <label>نوع الحساب</label>
      <input name="account_type">

      <label>العملة</label>
      <input name="currency">

      <label>الرصيد الأولي</label>
      <input name="initial_balance" type="number" min="0" step="0.01" required>

      <div class="actions">
        <button type="submit">حفظ التعديلات</button>
        <button type="button" class="secondary" id="cancelEditAccount">إلغاء</button>
      </div>

      <p id="editAccountMessage" class="message"></p>
    </form>
  `;

  $("page-accounts").prepend(panel);

  const form=$("editAccountEntry");

  form.elements.account_name.value=account.account_name||"";
  form.elements.broker.value=account.broker||"";
  form.elements.platform.value=account.platform||"";
  form.elements.account_type.value=account.account_type||"Live";
  form.elements.currency.value=account.currency||"USD";
  form.elements.initial_balance.value=account.initial_balance??0;

  $("cancelEditAccount").onclick=()=>panel.remove();

  form.onsubmit=async e=>{
    e.preventDefault();

    const fd=new FormData(form);

    const payload={
      account_name:String(fd.get("account_name")).trim(),
      broker:String(fd.get("broker")).trim(),
      platform:String(fd.get("platform")).trim(),
      account_type:String(fd.get("account_type")).trim(),
      currency:String(fd.get("currency")).trim().toUpperCase(),
      initial_balance:Number(fd.get("initial_balance"))
    };

    if(!payload.account_name||
       !Number.isFinite(payload.initial_balance)||
       payload.initial_balance<0){
      $("editAccountMessage").textContent="تحقق من البيانات.";
      return;
    }

    const button=form.querySelector('button[type="submit"]');
    button.disabled=true;

    const {error}=await db
      .from("trading_accounts")
      .update(payload)
      .eq("id",account.id)
      .eq("user_id",(await db.auth.getUser()).data.user.id);

    if(error){
      $("editAccountMessage").textContent="تعذر التعديل: "+error.message;
      button.disabled=false;
      return;
    }

    panel.remove();
    await loadTradingAccounts();
    alert("تم تعديل الحساب بنجاح.");
  };
}

async function loadTradingAccounts(){
 const {data:auth,error:authError}=await db.auth.getUser();

 if(authError||!auth.user)return;

 const [accountsResult,transactionsResult]=await Promise.all([
  db
   .from("trading_accounts")
   .select("id,account_name,broker,platform,account_type,currency,initial_balance,created_at")
   .eq("user_id",auth.user.id)
   .order("created_at",{ascending:false}),
  db
   .from("account_transactions")
   .select("id,account_id,transaction_type,amount,transaction_date,notes,created_at")
   .eq("user_id",auth.user.id)
   .order("transaction_date",{ascending:false})
 ]);

 if(accountsResult.error){
  accountTransactionsLoaded=false;
  $("accountsList").textContent="تعذر تحميل الحسابات: "+accountsResult.error.message;
  return;
 }

 accounts=accountsResult.data||[];
 accountTransactionsLoaded=!transactionsResult.error;
 accountTransactions=accountTransactionsLoaded?(transactionsResult.data||[]):[];
 renderAccounts();

 const ledger=$("accountTransactionsList");
 if(transactionsResult.error){
  if(ledger)ledger.textContent="تعذر تحميل الحركات: "+transactionsResult.error.message;
 }else{
  renderAccountTransactions();
 }
}

function openAccountForm(){
 if($("accountForm"))return;

 const panel=document.createElement("div");
 panel.id="accountForm";
 panel.className="panel section";

 panel.innerHTML=`
  <h3>إضافة حساب تداول</h3>
  <form id="accountEntry">
   <label>اسم الحساب</label>
   <input name="account_name" required maxlength="100">
   <label>الوسيط</label>
   <input name="broker">
   <label>المنصة</label>
   <input name="platform" placeholder="MT5 / TradingView">
   <label>نوع الحساب</label>
   <input name="account_type" placeholder="Demo / Live / Funded">
   <label>العملة</label>
   <input name="currency" value="USD">
   <label>الرصيد الأولي</label>
   <input name="initial_balance" type="number" min="0" step="0.01" required>
   <div class="actions">
    <button type="submit">حفظ الحساب</button>
    <button type="button" class="secondary" id="cancelAccount">إلغاء</button>
   </div>
   <p id="accountMessage" class="message"></p>
  </form>
 `;

 $("page-accounts").prepend(panel);

 $("cancelAccount").onclick=()=>panel.remove();

 $("accountEntry").onsubmit=async e=>{
  e.preventDefault();

  const form=e.currentTarget;
  const fd=new FormData(form);
  const balance=Number(fd.get("initial_balance"));

  if(!Number.isFinite(balance)||balance<0)return;

  const {data:auth,error:authError}=await db.auth.getUser();

  if(authError||!auth.user){
   $("accountMessage").textContent="يرجى تسجيل الدخول.";
   return;
  }

  const payload={
   user_id:auth.user.id,
   account_name:String(fd.get("account_name")).trim(),
   broker:String(fd.get("broker")).trim()||null,
   platform:String(fd.get("platform")).trim()||null,
   account_type:String(fd.get("account_type")).trim()||null,
   currency:String(fd.get("currency")).trim().toUpperCase()||"USD",
   initial_balance:balance
  };

  const {error}=await db.from("trading_accounts").insert(payload);

  if(error){
   $("accountMessage").textContent="فشل الحفظ: "+error.message;
   return;
  }

  panel.remove();
  await loadTradingAccounts();
 };
}

$("addAccount").onclick=openAccountForm;
