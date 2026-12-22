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
  analytics:"تحليل الأداء", bot:"MALEK AI BOT", notes:"ملاحظاتي", profile:"مركز الحساب"
 };

 $("welcome").textContent=titles[page];

 if(page==="home"){updateDashboard();}
 if(page==="accounts")loadTradingAccounts();
 if(page==="trades")loadTrades();
 if(page==="analytics")calculateAnalytics();
 if(page==="bot" && typeof loadBotDashboard==="function")loadBotDashboard();
 if(page==="notes")loadNotes();
 if(page==="profile" && typeof loadProfileCenter==="function")loadProfileCenter();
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
  analytics:"تحليل الأداء", bot:"MALEK AI BOT", notes:"ملاحظاتي",
  logout:"تسجيل الخروج", profile:"الملف الشخصي", profileShortcut:"حسابي"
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
  bot:"MALEK AI BOT",
  notes:"My Notes",
  logout:"Logout", profile:"My Profile", profileShortcut:"Profile"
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

 const pageLabels={home:t.dashboard,accounts:t.accounts,trades:t.trades,analytics:t.analytics,bot:t.bot,notes:t.notes};
 document.querySelectorAll("aside button[data-page]").forEach(btn=>{
  const label=pageLabels[btn.dataset.page];
  if(label){const target=btn.querySelector(".notes-nav-label, .nav-label");if(target)target.textContent=label;else btn.textContent=label;}
 });

 const logoutLabel=$("logoutBtn").querySelector(".logout-label");
 if(logoutLabel)logoutLabel.textContent=t.logout;else $("logoutBtn").textContent=t.logout;
 $("profileTitle").textContent=t.profile;
 $("profileToggleLabel").textContent=t.profileShortcut;
 $("profileToggle").setAttribute("aria-label",t.profile);
 document.dispatchEvent(new CustomEvent("app-language-change",{detail:{language:currentLanguage}}));
}

$("languageBtn").onclick=()=>{
 currentLanguage=currentLanguage==="ar"?"en":"ar";
 translate();
};

$("profileToggle").addEventListener("click",()=>{
 const menu=$("profileMenu");
 const opening=menu.hidden;
 menu.hidden=!opening;
 $("profileToggle").setAttribute("aria-expanded",String(opening));
});
document.addEventListener("click",(event)=>{
 if(!$("profileMenu").contains(event.target)&&!$("profileToggle").contains(event.target)){
  $("profileMenu").hidden=true;
  $("profileToggle").setAttribute("aria-expanded","false");
 }
});
document.addEventListener("keydown",(event)=>{
 if(event.key==="Escape"){
  $("profileMenu").hidden=true;
  $("profileToggle").setAttribute("aria-expanded","false");
 }
});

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
  $("profileEmail").textContent=session.user.email;
  const profileToggle=$("profileToggle");
  const profileWrap=profileToggle?.closest(".profile-wrap");
  if(profileToggle){profileToggle.hidden=false;profileToggle.style.setProperty("display","flex","important");}
  if(profileWrap){profileWrap.hidden=false;profileWrap.style.setProperty("display","block","important");}
  $("profileMenu").hidden=true;
  $("profileToggle").setAttribute("aria-expanded","false");
  await loadTradingAccounts();
  await loadTrades();
  goPage("home");
 }else{
  trades=[];
  accounts=[];
  $("profileEmail").textContent="";
  $("profileMenu").hidden=true;
  $("profileToggle").setAttribute("aria-expanded","false");
  $("publicHeader").style.display="flex";
  showLanding();
 }
}


// Initial startup. Wait until every dashboard script has loaded before the first session refresh.
$("landingPage").style.display="block";
$("authBox").style.display="none";
translate();

document.addEventListener("DOMContentLoaded",()=>{
 refreshInterface().catch(error=>{
  console.error("Application startup failed:",error);
  showMessage("تعذر تحميل لوحة التحكم. حدّث الصفحة وحاول مجدداً.");
 });
},{once:true});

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
