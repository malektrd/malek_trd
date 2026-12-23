// Account capital ledger — deposits and withdrawals
function accountLedgerMoney(value,currency){
  return tradingMoney(value,currency);
}
function renderAccountTransactions(){
  const host=$("accountTransactionsList");
  if(!host)return;
  host.innerHTML="";
  if(!accountTransactions.length){
    host.innerHTML='<div class="empty">لا توجد حركات مالية مسجلة حتى الآن.</div>';
    return;
  }
  const table=document.createElement("div");
  table.className="account-ledger-list";
  accountTransactions.slice().sort((a,b)=>new Date(b.transaction_date)-new Date(a.transaction_date)).forEach(tx=>{
    const account=accounts.find(a=>a.id===tx.account_id);
    const currency=String(account?.currency||"USD").toUpperCase();
    const row=document.createElement("article");
    row.className="account-ledger-row";
    const details=document.createElement("div");
    details.className="account-ledger-details";
    const title=document.createElement("strong");
    title.textContent=(tx.transaction_type==="deposit"?"إيداع":"سحب")+" · "+(account?.account_name||"حساب محذوف");
    const meta=document.createElement("small");
    const date=new Date(tx.transaction_date);
    meta.textContent=(Number.isNaN(date.getTime())?"":new Intl.DateTimeFormat("ar-SA-u-nu-latn",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Riyadh"}).format(date))+(tx.notes?" · "+tx.notes:"");
    details.append(title,meta);
    const amount=document.createElement("strong");
    amount.className="account-ledger-amount "+(tx.transaction_type==="deposit"?"is-deposit":"is-withdrawal");
    amount.textContent=(tx.transaction_type==="deposit"?"+":"−")+accountLedgerMoney(tx.amount,currency);
    const remove=document.createElement("button");
    remove.type="button";remove.className="secondary danger";remove.textContent="حذف";
    remove.addEventListener("click",()=>deleteAccountTransaction(tx));
    row.append(details,amount,remove);table.appendChild(row);
  });
  host.appendChild(table);
}
function openAccountTransactionForm(){
  const host=$("accountTransactionFormHost");
  if(!host||$("accountTransactionEntry"))return;
  if(!accounts.length){alert("أضف حساب تداول أولاً.");return;}
  const panel=document.createElement("form");
  panel.id="accountTransactionEntry";
  panel.className="account-ledger-form";
  panel.innerHTML=`
    <label>حساب التداول<select name="account_id" required></select></label>
    <label>نوع الحركة<select name="transaction_type"><option value="deposit">إيداع</option><option value="withdrawal">سحب</option></select></label>
    <label>المبلغ<input name="amount" type="number" min="0.01" step="0.01" required></label>
    <label>التاريخ<input name="transaction_date" type="datetime-local" required></label>
    <label class="ledger-notes-field">ملاحظة<input name="notes" maxlength="240" placeholder="اختياري"></label>
    <div class="actions"><button type="submit">حفظ الحركة</button><button type="button" class="secondary" id="cancelAccountTransaction">إلغاء</button></div>
    <p class="message" id="accountTransactionMessage" role="status"></p>`;
  const select=panel.elements.account_id;
  accounts.forEach(account=>{const option=document.createElement("option");option.value=account.id;option.textContent=account.account_name+" ("+(account.currency||"USD")+")";select.appendChild(option)});
  const now=new Date(Date.now()-new Date().getTimezoneOffset()*60000);
  panel.elements.transaction_date.value=now.toISOString().slice(0,16);
  $("cancelAccountTransaction").onclick=()=>panel.remove();
  panel.onsubmit=async event=>{
    event.preventDefault();
    const auth=await db.auth.getUser();
    if(auth.error||!auth.data.user){$("accountTransactionMessage").textContent="يرجى تسجيل الدخول.";return;}
    const amount=Number(panel.elements.amount.value);
    if(!Number.isFinite(amount)||amount<=0){$("accountTransactionMessage").textContent="أدخل مبلغاً صحيحاً أكبر من صفر.";return;}
    const payload={
      user_id:auth.data.user.id,
      account_id:panel.elements.account_id.value,
      transaction_type:panel.elements.transaction_type.value,
      amount,
      transaction_date:new Date(panel.elements.transaction_date.value).toISOString(),
      notes:panel.elements.notes.value.trim()||null
    };
    const button=panel.querySelector('button[type="submit"]');button.disabled=true;
    const {error}=await db.from("account_transactions").insert(payload);
    if(error){$("accountTransactionMessage").textContent="تعذر الحفظ: "+error.message;button.disabled=false;return;}
    panel.remove();
    await loadTradingAccounts();
  };
  host.appendChild(panel);
}
async function deleteAccountTransaction(tx){
  if(!confirm("هل تريد حذف هذه الحركة؟ سيُعاد احتساب رصيد الحساب."))return;
  const {error}=await db.from("account_transactions").delete().eq("id",tx.id);
  if(error){alert("تعذر حذف الحركة: "+error.message);return;}
  await loadTradingAccounts();
}
$("addAccountTransaction")?.addEventListener("click",openAccountTransactionForm);
