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
  analytics:"تحليل الأداء", notes:"ملاحظاتي", journal:"مفكرة التداول", profile:"الصفحة الشخصية"
 };

 $("welcome").textContent=(currentLanguage==="en"?({home:"Dashboard",accounts:"Trading Accounts",trades:"Trade History",analytics:"Performance Analytics",notes:"My Notes",journal:"Trading Journal",profile:"My Profile"}[page]):titles[page]);

 if(page==="home"){updateDashboard();}
 if(page==="accounts")loadTradingAccounts();
 if(page==="trades")loadTrades();
 if(page==="analytics")calculateAnalytics();
 if(page==="notes")loadNotes();
  if(page==="journal"&&typeof initTradingJournal==="function")initTradingJournal();
  if(page==="profile"&&typeof loadPersonalProfile==="function")loadPersonalProfile();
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
  journal:"مفكرة التداول",
  profile:"الصفحة الشخصية",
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
  journal:"Trading Journal",
  profile:"My Profile",
  logout:"Logout"
 }
};

const uiEnglish={
 "لوحة التحكم":"Dashboard","حسابات التداول":"Trading Accounts","سجل الصفقات":"Trade History","تحليل الأداء":"Performance Analytics","مفكرة التداول":"Trading Journal","الصفحة الشخصية":"My Profile","ملاحظاتي":"My Notes","تسجيل الخروج":"Sign Out","● متصل":"● Online",
 "ملخص الأداء":"Performance Summary","صافي الأرباح والخسائر":"Net P&L","نسبة الفوز":"Win Rate","عدد الصفقات":"Number of Trades","معامل الربحية":"Profit Factor","آخر الصفقات":"Recent Trades",
 "إضافة حساب تداول":"Add Trading Account","إضافة صفقة":"Add Trade","تحليل الأداء":"Performance Analytics","إجمالي الصفقات الرابحة":"Winning Trades","إجمالي الصفقات الخاسرة":"Losing Trades","متوسط الربح":"Average Win","متوسط الخسارة":"Average Loss","ملخص النتائج":"Results Summary",
 "مساحتك الشخصية":"Your Personal Space","كل ما يخص حسابك وعضويتك في MALEK TRD، في مكان واحد.":"Your account and membership details, all in one place.","مرحباً بك في MALEK TRD":"Welcome to MALEK TRD","عضو في المنصة":"Platform Member","تعديل بياناتي":"Edit Profile","تحديث بياناتك الشخصية":"Update Your Profile","عدّل اسم العرض والبريد والصورة الشخصية.":"Edit your display name, email, and profile photo.","الاسم الكامل":"Full Name","البريد الإلكتروني":"Email Address","الصورة الشخصية":"Profile Photo","حفظ التعديلات":"Save Changes","بيانات الحساب":"Account Details","حسابك الشخصي":"Your Account","الاسم المسجل":"Registered Name","تاريخ الانضمام":"Join Date","حالة الحساب":"Account Status","● نشط":"● Active","اشتراكي وباقتي":"My Subscription & Plan","العضوية":"Membership","لم يتم تحديد باقة":"No Plan Selected","بيانات الاشتراك غير متاحة حالياً":"Subscription details are not available yet","حالة الاشتراك":"Subscription Status","غير مربوط":"Not Connected","تاريخ الانتهاء":"Expiry Date","التجديد":"Renewal","عبر إدارة الاشتراكات":"Via Subscription Management","استفسر عن الباقات والتفعيل ↗":"Ask About Plans & Activation ↗","سيظهر اسم باقتك وتاريخ انتهائها وحالة الدفع هنا تلقائياً بعد ربط نظام الاشتراكات بالمنصة.":"Your plan, expiry date, and payment status will appear here once subscriptions are connected.","نشاطك في المنصة":"Your Platform Activity","حسابات التداول":"Trading Accounts","الصفقات المسجلة":"Recorded Trades","عضويتك منذ":"Member For","نحن هنا لمساعدتك":"We Are Here to Help","تحتاج مساعدة في حسابك أو تفعيل اشتراكك؟ تواصل مع فريق MALEK TRD.":"Need help with your account or subscription? Contact the MALEK TRD team.","تواصل مع الدعم ↗":"Contact Support ↗",
 "جارٍ التحميل...":"Loading...","جارٍ حفظ التعديلات...":"Saving changes...","لا توجد بيانات حتى الآن.":"No data yet.","اختر":"Select","ملاحظة جديدة":"New Note","إرفاق ملف":"Attach File","حفظ الملاحظة":"Save Note","دفتر الملاحظات":"Notes Notebook","مساحتك الخاصة للأفكار والملاحظات والملفات":"Your private space for ideas, notes, and files"
};
function translate(){
 const t=translations[currentLanguage];
 document.documentElement.lang=currentLanguage;
 document.documentElement.dir=currentLanguage==="ar"?"rtl":"ltr";
 $("loginTitle").textContent=t.title;$("email").placeholder=t.email;$("password").placeholder=t.password;
 $("signupBtn").textContent=t.signup;$("loginBtn").textContent=t.login;
 const languageLabel=currentLanguage==="ar"?"EN":"العربية";
 $("languageBtn").textContent=languageLabel;
 const dashboardLanguage=$("dashboardLanguageBtn");if(dashboardLanguage)dashboardLanguage.textContent=languageLabel;
 const pageLabels={home:t.dashboard,accounts:t.accounts,trades:t.trades,analytics:t.analytics,notes:t.notes,journal:t.journal,profile:t.profile};
 document.querySelectorAll("aside button[data-page]").forEach(btn=>{const label=pageLabels[btn.dataset.page];const span=btn.querySelector("span");if(label&&span)span.textContent=label;});
 const logoutSpan=$("logoutBtn").querySelector("span");if(logoutSpan)logoutSpan.textContent=t.logout;
 const title=pageLabels[currentPage]||t.dashboard;if($("welcome"))$("welcome").textContent=title;
 const walker=document.createTreeWalker($("dashboard"),NodeFilter.SHOW_TEXT);
 let node;while((node=walker.nextNode())){const raw=node.nodeValue,trimmed=raw.trim();if(!trimmed)continue;const arabic=Object.keys(uiEnglish).find(k=>uiEnglish[k]===trimmed);const translated=currentLanguage==="en"?(uiEnglish[trimmed]||trimmed):(arabic||trimmed);if(translated!==trimmed)node.nodeValue=raw.replace(trimmed,translated);}
 const avatar=$("dashboardProfileShortcut");if(avatar){avatar.setAttribute("aria-label",currentLanguage==="ar"?"الصفحة الشخصية":"My Profile");avatar.title=currentLanguage==="ar"?"الصفحة الشخصية":"My Profile";}
}
function setLanguage(language){currentLanguage=language;translate();}
use strict";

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
  analytics:"تحليل الأداء", notes:"ملاحظاتي", journal:"مفكرة التداول", profile:"الصفحة الشخصية"
 };

 $("welcome").textContent=titles[page];

 if(page==="home"){updateDashboard();}
 if(page==="accounts")loadTradingAccounts();
 if(page==="trades")loadTrades();
 if(page==="analytics")calculateAnalytics();
 if(page==="notes")loadNotes();
  if(page==="journal"&&typeof initTradingJournal==="function")initTradingJournal();
  if(page==="profile"&&typeof loadPersonalProfile==="function")loadPersonalProfile();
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
  journal:"مفكرة التداول",
  profile:"الصفحة الشخصية",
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
  journal:"Trading Journal",
  profile:"My Profile",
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

 const pageLabels={home:t.dashboard,accounts:t.accounts,trades:t.trades,analytics:t.analytics,notes:t.notes,journal:t.journal,profile:t.profile};
 document.querySelectorAll("aside button[data-page]").forEach(btn=>{
  const label=pageLabels[btn.dataset.page];
  if(label) btn.querySelector("span") ? btn.querySelector("span").textContent=label : btn.textContent=label;
 });

 $("logoutBtn").textContent=t.logout;
}

const toggleLanguage=()=>setLanguage(currentLanguage==="ar"?"en":"ar");
$("languageBtn").onclick=toggleLanguage;
$("dashboardLanguageBtn")?.addEventListener("click",toggleLanguage);
$("dashboardProfileShortcut")?.addEventListener("click",()=>goPage("profile"));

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
