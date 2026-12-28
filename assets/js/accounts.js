// Trading accounts

function renderAccounts(){
  const list=$("accountsList");
  list.innerHTML="";

  if(!accounts.length){
    list.innerHTML='<div class="empty">لم تتم إضافة حساب تداول بعد.</div>';
    return;
  }

  accounts.forEach(account=>{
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
    list.appendChild(item);
  });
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
        <button type="button" class="danger" id="deleteEditAccount">حذف الحساب</button>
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

  $("deleteEditAccount").onclick=async()=>{
    if(!account?.id)return;
    const confirmed=confirm(
      "هل أنت متأكد من حذف حساب التداول «"+(account.account_name||"")+"»؟\\n\\nسيتم حذف الحساب نهائياً. وإذا كانت هناك صفقات أو حركات إيداع وسحب مرتبطة به، فقد تُحذف معها. لا يمكن التراجع عن هذا الإجراء."
    );
    if(!confirmed)return;

    const deleteButton=$("deleteEditAccount");
    deleteButton.disabled=true;
    deleteButton.textContent="جارٍ الحذف...";

    const {data:auth,error:authError}=await db.auth.getUser();
    if(authError||!auth.user){
      $("editAccountMessage").textContent="انتهت الجلسة. يرجى تسجيل الدخول مجدداً.";
      deleteButton.disabled=false;
      deleteButton.textContent="حذف الحساب";
      return;
    }

    const accountDelete=await db.from("trading_accounts")
      .delete()
      .eq("id",account.id)
      .eq("user_id",auth.user.id);

    if(accountDelete.error){
      // If related rows prevent deletion, remove only this user's records for this account, then retry.
      if(accountDelete.error.code!=="23503"){
        $("editAccountMessage").textContent="تعذر حذف الحساب: "+accountDelete.error.message;
        deleteButton.disabled=false;
        deleteButton.textContent="حذف الحساب";
        return;
      }

      const tradesDelete=await db.from("trades").delete()
        .eq("account_id",account.id)
        .eq("user_id",auth.user.id);
      if(tradesDelete.error){
        $("editAccountMessage").textContent="تعذر حذف صفقات الحساب: "+tradesDelete.error.message;
        deleteButton.disabled=false;
        deleteButton.textContent="حذف الحساب";
        return;
      }

      const ledgerDelete=await db.from("account_transactions").delete()
        .eq("account_id",account.id)
        .eq("user_id",auth.user.id);
      if(ledgerDelete.error){
        $("editAccountMessage").textContent="تعذر حذف حركات الحساب: "+ledgerDelete.error.message;
        deleteButton.disabled=false;
        deleteButton.textContent="حذف الحساب";
        return;
      }

      const retry=await db.from("trading_accounts").delete()
        .eq("id",account.id)
        .eq("user_id",auth.user.id);
      if(retry.error){
        $("editAccountMessage").textContent="حُذفت السجلات المرتبطة، لكن تعذر حذف الحساب نفسه: "+retry.error.message;
        deleteButton.disabled=false;
        deleteButton.textContent="حذف الحساب";
        return;
      }
    }

    panel.remove();
    await loadTradingAccounts();
    alert("تم حذف الحساب بنجاح.");
  };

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
