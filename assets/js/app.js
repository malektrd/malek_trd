"use strict";

// Supabase configuration
const SUPABASE_URL="https://zguyqqbjanpxxhellyly.supabase.co";
const SUPABASE_KEY="sb_publishable_9-S4XCBbJm0Rf2oyOsm6gQ_P5N174sz";

const db=window.supabase.createClient(
 SUPABASE_URL,
 SUPABASE_KEY
);

const $=id=>document.getElementById(id);

let currentLanguage="ar";
let trades=[];
let accounts=[];
let currentPage="home";
let authMode="login";

function showMessage(message,success=false){
 $("message").textContent=message;
 $("message").style.color=success?"#36d6a5":"#ff8585";
}

function goPage(page){
 currentPage=page;

 document.querySelectorAll(".page").forEach(el=>{
  el.classList.remove("active");
 });

 $("page-"+page).classList.add("active");

 document.querySelectorAll("aside button[data-page]").forEach(btn=>{
  btn.classList.toggle("active",btn.dataset.page===page);
 });

 const titles={
  home:"لوحة التحكم",
  accounts:"حسابات التداول",
  trades:"سجل الصفقات",
  analytics:"تحليل الأداء", notes:"ملاحظاتي"
 };

 $("welcome").textContent=titles[page];

 if(page==="home"){updateDashboard();}
 if(page==="accounts")loadTradingAccounts();
 if(page==="trades")loadTrades();
 if(page==="analytics")calculateAnalytics();
 if(page==="notes")loadNotes();
}

document.querySelectorAll("aside button[data-page]").forEach(btn=>{
 btn.onclick=()=>goPage(btn.dataset.page);
});

function showLanding(){
  $("landingPage").style.display="block";
  $("authBox").style.display="none";
  $("publicFooter").style.display="flex";
  window.scrollTo({top:0,behavior:"smooth"});
}
function showAuth(mode="login"){
  authMode=mode;
  $("landingPage").style.display="none";
  $("publicFooter").style.display="none";
  $("authBox").style.display="block";
  $("loginTitle").textContent=mode==="signup"?"إنشاء حساب جديد في MALEK TRD":"تسجيل الدخول إلى MALEK TRD";
  $("loginBtn").style.display=mode==="signup"?"none":"block";
  $("signupBtn").style.display=mode==="signup"?"block":"none";
  $("message").textContent="";
  window.scrollTo({top:0,behavior:"smooth"});
}

// Language
const translations={
 ar:{
  title:"مرحباً بك في MALEK TRD",
  email:"البريد الإلكتروني",
  password:"كلمة المرور",
  signup:"إنشاء حساب جديد",
  login:"تسجيل الدخول",
  dashboard:"لوحة التحكم",
  accounts:"حسابات التداول",
  trades:"سجل الصفقات",
  analytics:"تحليل الأداء", notes:"ملاحظاتي",
  logout:"تسجيل الخروج"
 },
 en:{
  title:"Welcome to MALEK TRD",
  email:"Email address",
  password:"Password",
  signup:"Create Account",
  login:"Login",
  dashboard:"Dashboard",
  accounts:"Trading Accounts",
  trades:"Trade Journal",
  analytics:"Performance Analytics",
  notes:"My Notes",
  logout:"Logout"
 }
};

function translate(){
 const t=translations[currentLanguage];

 document.documentElement.lang=currentLanguage;
 document.documentElement.dir=currentLanguage==="ar"?"rtl":"ltr";

 $("loginTitle").textContent=t.title;
 $("email").placeholder=t.email;
 $("password").placeholder=t.password;
 $("signupBtn").textContent=t.signup;
 $("loginBtn").textContent=t.login;
 $("languageBtn").textContent=currentLanguage==="ar"?"English":"العربية";

 const pageLabels={home:t.dashboard,accounts:t.accounts,trades:t.trades,analytics:t.analytics,notes:t.notes};
 document.querySelectorAll("aside button[data-page]").forEach(btn=>{
  const label=pageLabels[btn.dataset.page];
  if(label) btn.querySelector(".notes-nav-label") ? btn.querySelector(".notes-nav-label").textContent=label : btn.textContent=label;
 });

 $("logoutBtn").textContent=t.logout;
}

$("languageBtn").onclick=()=>{
 currentLanguage=currentLanguage==="ar"?"en":"ar";
 translate();
};

// Authentication
function getCredentials(){
 const email=$("email").value.trim();
 const password=$("password").value;

 if(!email||!password){
  showMessage("يرجى إدخال البريد وكلمة المرور.");
  return null;
 }

 if(password.length<6){
  showMessage("كلمة المرور يجب أن تكون 6 أحرف على الأقل.");
  return null;
 }

 return {email,password};
}

$("signupBtn").onclick=async()=>{
 try {
 const credentials=getCredentials();
 if(!credentials)return;

 showMessage("جارٍ إنشاء الحساب...",true);

 const {data,error}=await db.auth.signUp(credentials);

 if(error){
  showMessage(error.message);
  return;
 }

 showMessage(
  data.session?
  "تم إنشاء الحساب بنجاح.":
  "تحقق من بريدك الإلكتروني لتأكيد الحساب.",
  true
 );

 if(data.session)await refreshInterface();
 } catch(error){ showMessage("تعذر إنشاء الحساب: "+(error?.message||"خطأ غير متوقع")); }
};

$("loginBtn").onclick=async()=>{
 try {
 const credentials=getCredentials();
 if(!credentials)return;

 showMessage("جارٍ تسجيل الدخول...",true);

 const {error}=await db.auth.signInWithPassword(credentials);

 if(error){
  showMessage(error.message);
  return;
 }

 showMessage("تم تسجيل الدخول بنجاح.",true);
 await refreshInterface();
 } catch(error){ showMessage("تعذر تسجيل الدخول: "+(error?.message||"خطأ غير متوقع")); }
};



$("logoutBtn").onclick=async()=>{
 try {
 const {error}=await db.auth.signOut();

 if(error){
  showMessage(error.message);
  return;
 }

 await refreshInterface();
 showMessage("تم تسجيل الخروج.",true);
 } catch(error){ showMessage("تعذر تسجيل الخروج: "+(error?.message||"خطأ غير متوقع")); }
};

// Refresh application
async function refreshInterface(){
 const {data,error}=await db.auth.getSession();

 if(error){
  showMessage(error.message);
  return;
 }

 const session=data.session;

 $("dashboard").style.display=session?"block":"none";
 if(session){
  $("landingPage").style.display="none";
  $("publicHeader").style.display="none";
  $("publicFooter").style.display="none";
  $("authBox").style.display="none";
  $("userEmail").textContent=session.user.email;
  await loadTradingAccounts();
  await loadTrades();
  goPage("home");
 }else{
  trades=[];
  accounts=[];
  $("publicHeader").style.display="flex";
  showLanding();
 }
}


// Private notes workspace
let notesCache=[];
async function loadNotes(){
 const {data:auth,error:authError}=await db.auth.getUser();
 if(authError||!auth.user)return;
 const {data,error}=await db.from("trading_notes").select("id,content,file_name,file_path,file_type,created_at").eq("user_id",auth.user.id).order("created_at",{ascending:false});
 if(error){$("notesMessages").textContent="تعذر تحميل الملاحظات: "+error.message;return;}
 notesCache=data||[];renderNotes();
}
function renderNotes(){
 const list=$("notesMessages");if(!list)return;
 $("notesCount").textContent=notesCache.length+" ملاحظة";list.replaceChildren();
 if(!notesCache.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="لا توجد ملاحظات بعد. اكتب أول ملاحظة واحفظها هنا.";list.appendChild(empty);return;}
 notesCache.forEach(note=>{
  const card=document.createElement("article");card.className="note-card";
  const top=document.createElement("div");top.className="note-card-top";
  const date=document.createElement("time");date.className="note-date";date.textContent=new Date(note.created_at).toLocaleString("ar-SA",{dateStyle:"medium",timeStyle:"short"});
  const remove=document.createElement("button");remove.type="button";remove.className="note-delete";remove.textContent="حذف";remove.addEventListener("click",()=>deleteNote(note));top.append(date,remove);
  const content=document.createElement("div");content.className="note-content";content.textContent=note.content;card.append(top,content);
  if(note.file_path){const link=document.createElement("a");link.className="note-file-link";link.href="#";link.textContent="📎 "+(note.file_name||"ملف مرفق");link.addEventListener("click",async e=>{e.preventDefault();const {data,error}=await db.storage.from("trading-notes").createSignedUrl(note.file_path,60);if(error){alert("تعذر فتح الملف: "+error.message);return;}window.open(data.signedUrl,"_blank","noopener");});card.appendChild(link);}
  list.appendChild(card);
 });
}
$("noteFile").addEventListener("change",()=>{$("noteFileName").textContent=$("noteFile").files[0]?.name||"لا يوجد ملف مرفق";});
$("saveNoteBtn").addEventListener("click",async()=>{
 const content=$("noteInput").value.trim(),file=$("noteFile").files[0];
 if(!content&&!file){alert("اكتب ملاحظة أو اختر ملفاً لإرفاقه.");return;}
 const btn=$("saveNoteBtn");btn.disabled=true;btn.textContent="جارٍ الحفظ...";let uploadedPath=null;
 try{
  const {data:auth,error:authError}=await db.auth.getUser();if(authError||!auth.user)throw new Error("يرجى تسجيل الدخول مجدداً.");
  if(file){if(file.size>10*1024*1024)throw new Error("حجم الملف يتجاوز 10MB.");const safeName=file.name.replace(/[^\w.\-]/g,"_");uploadedPath=auth.user.id+"/"+Date.now()+"-"+safeName;const {error}=await db.storage.from("trading-notes").upload(uploadedPath,file,{upsert:false});if(error)throw error;}
  const {error}=await db.from("trading_notes").insert({user_id:auth.user.id,content:content||("ملف مرفق: "+file.name),file_name:file?.name||null,file_path:uploadedPath,file_type:file?.type||null});if(error)throw error;
  $("noteInput").value="";$("noteFile").value="";$("noteFileName").textContent="لا يوجد ملف مرفق";await loadNotes();
 }catch(error){if(uploadedPath)await db.storage.from("trading-notes").remove([uploadedPath]);alert("تعذر حفظ الملاحظة: "+(error?.message||"خطأ غير معروف"));}
 finally{btn.disabled=false;btn.textContent="حفظ الملاحظة";}
});
async function deleteNote(note){
 if(!confirm("هل تريد حذف هذه الملاحظة؟"))return;
 const {error}=await db.from("trading_notes").delete().eq("id",note.id);if(error){alert("تعذر حذف الملاحظة: "+error.message);return;}
 if(note.file_path)await db.storage.from("trading-notes").remove([note.file_path]);await loadNotes();
}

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

 const {data,error}=await db
  .from("trading_accounts")
  .select("id,account_name,broker,platform,account_type,currency,initial_balance,created_at")
  .eq("user_id",auth.user.id)
  .order("created_at",{ascending:false});

 if(error){
  $("accountsList").textContent="تعذر تحميل الحسابات: "+error.message;
  return;
 }

 accounts=data||[];
 renderAccounts();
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

// Performance calculations
function updateDashboard(){
 const total=trades.reduce(
  (sum,t)=>sum+Number(t.profit_loss||0),0
 );

 const winners=trades.filter(t=>Number(t.profit_loss)>0);
 const losers=trades.filter(t=>Number(t.profit_loss)<0);

 const losses=Math.abs(losers.reduce(
  (sum,t)=>sum+Number(t.profit_loss),0
 ));

 const gains=winners.reduce(
  (sum,t)=>sum+Number(t.profit_loss),0
 );

 const rate=trades.length?
  winners.length/trades.length*100:0;

 const factor=losses===0?
  (gains>0?"∞":"0"):(gains/losses).toFixed(2);

 $("totalProfit").textContent=total.toFixed(2);
 $("winRate").textContent=rate.toFixed(1)+"%";
 $("totalTrades").textContent=trades.length;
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

  const sortedTrades = [...trades].sort((a, b) => {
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

  const winners = trades.filter(t => Number(t.profit_loss) > 0).length;
  const losers = trades.filter(t => Number(t.profit_loss) < 0).length;
  const breakeven = trades.filter(t => Number(t.profit_loss) === 0).length;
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
 const winners=trades.filter(t=>Number(t.profit_loss)>0);
 const losers=trades.filter(t=>Number(t.profit_loss)<0);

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
  "إجمالي الصفقات: "+trades.length+
  " | الرابحة: "+winners.length+
  " | الخاسرة: "+losers.length+
  " | صافي النتيجة: "+
  trades.reduce((s,t)=>s+Number(t.profit_loss||0),0).toFixed(2);
}

// Initial startup
$("landingPage").style.display="block";
$("authBox").style.display="none";
translate();

refreshInterface();

let authRefreshQueued=false;
db.auth.onAuthStateChange((event)=>{
 if((event==="SIGNED_IN"||event==="SIGNED_OUT")&&!authRefreshQueued){
  authRefreshQueued=true;
  window.setTimeout(async()=>{
    authRefreshQueued=false;
    try { await refreshInterface(); }
    catch(error){ console.error("Auth refresh failed:",error); }
  },0);
 }
});
