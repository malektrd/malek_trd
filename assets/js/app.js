"use strict";

// Supabase configuration
const SUPABASE_URL="https://zguyqqbjanpxxhellyly.supabase.co";
const SUPABASE_KEY="sb_publishable_9-S4XCBbJm0Rf2oyOsm6gQ_P5N174sz";

const db=window.supabase.createClient(
 SUPABASE_URL,
 SUPABASE_KEY
);

const $=id=>document.getElementById(id);

let currentLanguage=(function(){try{return localStorage.getItem("malektrd-language")==="en"?"en":"ar"}catch(_){return "ar"}})();
let currentTheme=(function(){try{return localStorage.getItem("malektrd-theme")==="light"?"light":"dark"}catch(_){return "dark"}})();
function applyTheme(theme){
 currentTheme=theme==="light"?"light":"dark";
 document.documentElement.dataset.theme=currentTheme;
 try{localStorage.setItem("malektrd-theme",currentTheme)}catch(_){}
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta)meta.setAttribute("content",currentTheme==="light"?"#edf4f5":"#07131a");
 const button=$("themeToggle");
 if(button){
  const light=currentTheme==="light";
  const label=currentLanguage==="en"?(light?"Dark theme":"Light theme"):(light?"المظهر الداكن":"المظهر الفاتح");
  const icon=button.querySelector(".theme-toggle-icon");
  const text=button.querySelector(".theme-toggle-label");
  if(icon)icon.textContent=light?"☾":"☼";
  if(text)text.textContent=label;
  button.setAttribute("aria-label",label);
  button.setAttribute("aria-pressed",String(light));
 }
}

let trades=[];
let accounts=[];
let accountTransactions=[];
let accountTransactionsLoaded=false;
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

 const titles=publicCopy[currentLanguage].pageTitles;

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
  $("loginTitle").textContent=currentLanguage==="en"?(mode==="signup"?"Create your MALEK TRD account":"Log in to MALEK TRD"):(mode==="signup"?"إنشاء حساب جديد في MALEK TRD":"تسجيل الدخول إلى MALEK TRD");
  $("loginBtn").style.display=mode==="signup"?"none":"block";
  $("signupBtn").style.display=mode==="signup"?"block":"none";
  const captchaSection=$("signupCaptcha");
  if(captchaSection)captchaSection.hidden=false;
  $("message").textContent="";
  window.scrollTo({top:0,behavior:"smooth"});
  prepareSignupCaptcha();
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

const publicCopy={
 ar:{
  nav:["من نحن","الاشتراكات","التحليلات","الدورات","الأدوات","الاستراتيجية","الرئيسية"],
  eyebrow:"منصة ذكية للمتداول الطموح",heroTitle:"مرحباً بك في",heroSubtitle:"منصة ذكاء وتحليل التداول",
  heroBody:"تحليلات احترافية، استراتيجية واضحة، وأدوات ذكية. طوّر مهاراتك في تداول الذهب وناسداك، وتابع أداءك وقراراتك من مكان واحد.",
  start:"ابدأ الآن مجاناً ↗",discover:"اكتشف المنصة ▷",
  markets:["🟢 DXY · مؤشر الدولار","📈 NASDAQ · ناسداك","🟡 XAUUSD · الذهب","⚪ XAGUSD · الفضة"],
  features:[["دورات احترافية","من الصفر إلى الاحتراف"],["تحليلات يومية","للذهب وناسداك"],["استراتيجية MALEK TRD","ICT + MSS + السيولة"],["أدوات ذكية (AI)","لدعم قراراتك"]],
  aboutEyebrow:"JAMACO • حلول التداول",aboutTitle:"ما هو MALEK TRD؟",
  aboutBody:"إحدى منتجات شركة JAMACO، وهي منصة متكاملة تساعدك على تحليل الأسواق، اتخاذ قرارات تداول احترافية، وتطوير أدائك بخطوات عملية وواضحة.",
  checks:["تحليل احترافي للأسواق","أدوات وإشارات داعمة","تطوير مستمر لمهاراتك"],
  servicesTitle:"خدمات ومنتجات المنصة",
  services:[["الاشتراكات","باقات مرنة لمتابعة التحليلات والفرص المباشرة."],["أدوات التداول","مؤشرات وإضافات احترافية لمنصة TradingView."],["الدورات التدريبية","برنامج متكامل لتطوير مهاراتك في التداول."],["استراتيجية MALEK TRD","شرح الاستراتيجية وقواعد إدارة المخاطر."]],
  stats:[["+15,000","متابع على المنصات"],["+4 سنوات","خبرة في الأسواق"],["متداولون من","العالم العربي والعالمي"],["منهجية واضحة","انضباط وإدارة للمخاطر"]],
  joinTitle:"ابدأ رحلتك في التداول بذكاء",joinBody:"انضم إلى مجتمع MALEK TRD الآن واحصل على تحليلات وأدوات ودعم مستمر.",join:"انضم الآن ↗",
  footer:["من نحن","الخدمات","اتصل بنا","سياسة الخصوصية"],authBack:"← العودة للرئيسية",
  authDesc:"منصة ذكاء وتحليل التداول — إحدى منتجات JAMACO",
  title:"مرحباً بك في MALEK TRD",email:"البريد الإلكتروني",password:"كلمة المرور",signup:"إنشاء حساب جديد",login:"تسجيل الدخول",
  dashboard:"لوحة التحكم",accounts:"حسابات التداول",trades:"سجل الصفقات",analytics:"تحليل الأداء",bot:"MALEK AI BOT",notes:"ملاحظاتي",
  logout:"تسجيل الخروج",profile:"الملف الشخصي",profileShortcut:"حسابي",
  pageTitles:{home:"لوحة التحكم",accounts:"حسابات التداول",trades:"سجل الصفقات",analytics:"تحليل الأداء",bot:"MALEK AI BOT",notes:"ملاحظاتي",profile:"مركز الحساب"}
 },
 en:{
  nav:["About","Subscriptions","Market Analysis","Courses","Tools","Strategy","Home"],
  eyebrow:"A smarter platform for ambitious traders",heroTitle:"Welcome to",heroSubtitle:"Trading intelligence and market analysis",
  heroBody:"Professional market insights, a structured strategy, and smart tools. Build your skills in Gold and Nasdaq trading, and track your performance in one place.",
  start:"Get started for free ↗",discover:"Explore the platform ▷",
  markets:["🟢 DXY · Dollar Index","📈 NASDAQ · Nasdaq","🟡 XAUUSD · Gold","⚪ XAGUSD · Silver"],
  features:[["Professional Courses","From beginner to advanced"],["Daily Market Analysis","Gold and Nasdaq"],["MALEK TRD Strategy","ICT + MSS + Liquidity"],["Smart AI Tools","Support better decisions"]],
  aboutEyebrow:"JAMACO • TRADING SOLUTIONS",aboutTitle:"What is MALEK TRD?",
  aboutBody:"A JAMACO product: an integrated platform built to help you analyze markets, make informed trading decisions, and improve your performance through a clear, practical process.",
  checks:["Professional market analysis","Tools and supporting signals","Continuous skill development"],
  servicesTitle:"Platform Services & Products",
  services:[["Subscriptions","Flexible plans for market analysis and live opportunities."],["Trading Tools","Professional indicators and add-ons for TradingView."],["Training Courses","A structured program to develop your trading skills."],["MALEK TRD Strategy","Learn the strategy and its risk-management rules."]],
  stats:[["+15,000","Social media followers"],["4+ years","Market experience"],["Traders across","The Arab world and beyond"],["Structured process","Focused on discipline and risk management"]],
  joinTitle:"Start trading with greater clarity",joinBody:"Join the MALEK TRD community for market insights, smart tools, and ongoing support.",join:"Join now ↗",
  footer:["About","Services","Contact","Privacy Policy"],authBack:"← Back to home",
  authDesc:"Trading intelligence and market analysis — a JAMACO product",
  title:"Welcome to MALEK TRD",email:"Email address",password:"Password",signup:"Create account",login:"Log in",
  dashboard:"Dashboard",accounts:"Trading accounts",trades:"Trade journal",analytics:"Performance analytics",bot:"MALEK AI BOT",notes:"My notes",
  logout:"Log out",profile:"My profile",profileShortcut:"Profile",
  pageTitles:{home:"Dashboard",accounts:"Trading accounts",trades:"Trade journal",analytics:"Performance analytics",bot:"MALEK AI BOT",notes:"My notes",profile:"Account center"}
 }
};

function applyPublicLanguage(language){
 const t=publicCopy[language]||publicCopy.ar;
 const set=(selector,value)=>{const el=document.querySelector(selector);if(el)el.textContent=value};
 document.querySelectorAll("#publicHeader .site-nav a").forEach((el,i)=>{if(t.nav[i])el.textContent=t.nav[i]});
 set("#publicHeader .brand small",language==="en"?"TRADING GROUP":"جماكو");
 set(".hero-copy .eyebrow",t.eyebrow);
 const heroTitle=document.querySelector(".hero-copy h1");if(heroTitle)heroTitle.innerHTML=t.heroTitle+"<br><span>MALEK TRD</span>";
 set(".hero-copy h2",t.heroSubtitle);set(".hero-copy p",t.heroBody);
 const heroButtons=document.querySelectorAll(".hero-actions > *");if(heroButtons[0])heroButtons[0].textContent=t.start;if(heroButtons[1])heroButtons[1].textContent=t.discover;
 document.querySelectorAll(".market-pill").forEach((el,i)=>{if(t.markets[i])el.textContent=t.markets[i]});
 document.querySelectorAll(".feature-strip:not(.stats) .feature").forEach((el,i)=>{const pair=t.features[i];if(pair){const strong=el.querySelector("strong"),small=el.querySelector("small");if(strong)strong.textContent=pair[0];if(small)small.textContent=pair[1]}});
 set(".about .eyebrow",t.aboutEyebrow);set(".about h2",t.aboutTitle);set(".about p",t.aboutBody);
 document.querySelectorAll(".check-list li").forEach((el,i)=>{if(t.checks[i])el.textContent=t.checks[i]});
 set(".section-heading",t.servicesTitle);
 document.querySelectorAll(".services .service-card").forEach((el,i)=>{const pair=t.services[i];if(pair){const h=el.querySelector("h3"),p=el.querySelector("p");if(h)h.textContent=pair[0];if(p)p.textContent=pair[1]}});
 document.querySelectorAll(".stats .stat").forEach((el,i)=>{const pair=t.stats[i];if(pair){const strong=el.querySelector("strong"),small=el.querySelector("small");if(strong)strong.textContent=pair[0];if(small)small.textContent=pair[1]}});
 set(".join-banner h2",t.joinTitle);set(".join-banner p",t.joinBody);set(".join-banner button",t.join);
 document.querySelectorAll(".footer-links a").forEach((el,i)=>{if(t.footer[i])el.textContent=t.footer[i]});
 set(".auth-back",t.authBack);set("#authBox > p",t.authDesc);
 const join=document.querySelector(".join-banner button");if(join)join.setAttribute("aria-label",t.join);
}

function translate(){
 const t=translations[currentLanguage];

 document.documentElement.lang=currentLanguage;
 document.documentElement.dir=currentLanguage==="ar"?"rtl":"ltr";
 try{localStorage.setItem("malektrd-language",currentLanguage)}catch(_){}
 applyPublicLanguage(currentLanguage);
 document.documentElement.dir=currentLanguage==="ar"?"rtl":"ltr";

 $("loginTitle").textContent=authMode==="signup"?(currentLanguage==="en"?"Create your MALEK TRD account":"إنشاء حساب جديد في MALEK TRD"):t.title;
 $("email").placeholder=t.email;
 $("password").placeholder=t.password;
 $("signupBtn").textContent=t.signup;
 $("loginBtn").textContent=t.login;
 $("languageBtn").textContent=currentLanguage==="ar"?"English":"العربية";
 $("languageBtn").setAttribute("aria-label",currentLanguage==="ar"?"Switch to English":"التبديل إلى العربية");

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
 if($("welcome")&&publicCopy[currentLanguage].pageTitles[currentPage])$("welcome").textContent=publicCopy[currentLanguage].pageTitles[currentPage];
 document.dispatchEvent(new CustomEvent("app-language-change",{detail:{language:currentLanguage}}));
 applyTheme(currentTheme);
}

$("themeToggle")?.addEventListener("click",()=>applyTheme(currentTheme==="dark"?"light":"dark"));
applyTheme(currentTheme);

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

// Signup CAPTCHA — Cloudflare Turnstile verified by Supabase Auth.
const TURNSTILE_SITE_KEY = "0x4AAAAAAHCsqY9529HkDevy";
const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let turnstileWidgetId = null, turnstileToken = "", turnstileScriptPromise = null;

function loadTurnstileApi(){
 if(window.turnstile)return Promise.resolve(window.turnstile);
 if(turnstileScriptPromise)return turnstileScriptPromise;

 turnstileScriptPromise=new Promise((resolve,reject)=>{
  let settled=false;
  const script=document.createElement("script");
  const finish=(error)=>{
   if(settled)return;
   settled=true;
   clearTimeout(loadTimeout);
   if(error){
    turnstileScriptPromise=null;
    script.remove();
    reject(error);
    return;
   }
   if(window.turnstile)resolve(window.turnstile);
   else{
    turnstileScriptPromise=null;
    script.remove();
    reject(new Error("Turnstile API unavailable after script load"));
   }
  };
  const loadTimeout=window.setTimeout(()=>finish(new Error("Turnstile load timed out")),15000);
  script.src=TURNSTILE_SCRIPT_URL;
  script.async=true;
  script.defer=true;
  script.onload=()=>finish(null);
  script.onerror=()=>finish(new Error("Could not load human verification"));
  document.head.appendChild(script);
 });
 return turnstileScriptPromise;
}

function setCaptchaHint(message){
 const hint=$("captchaHint");
 if(hint)hint.textContent=message;
}
function clearCaptchaToken(){
 turnstileToken="";
 setCaptchaHint(currentLanguage==="en"?"Complete the human check to continue.":"أكمل التحقق للمتابعة.");
}
function resetSignupCaptcha(){
 clearCaptchaToken();
 if(turnstileWidgetId!==null&&window.turnstile){
  try{window.turnstile.reset(turnstileWidgetId);}
  catch(error){console.warn("Turnstile reset failed:",error);turnstileWidgetId=null;}
 }
}
async function prepareSignupCaptcha(){
 const section=$("signupCaptcha");
 if(!section)return;
 section.hidden=false;
 clearCaptchaToken();

 if(!TURNSTILE_SITE_KEY){
  setCaptchaHint(currentLanguage==="en"?"Human verification is not configured. Authentication is temporarily unavailable.":"إعداد التحقق البشري غير مكتمل؛ تسجيل الدخول وإنشاء الحساب متوقفان مؤقتاً.");
  return;
 }
 try{
  const api=await loadTurnstileApi();
  if(turnstileWidgetId!==null){
   try{api.reset(turnstileWidgetId);return;}
   catch(_){turnstileWidgetId=null;}
  }
  const container=$("turnstileWidget");
  if(!container)throw new Error("Turnstile container #turnstileWidget not found");
  container.replaceChildren();
  turnstileWidgetId=api.render(container,{
   sitekey:TURNSTILE_SITE_KEY,
   theme:"auto",
   callback:token=>{
    turnstileToken=token;
    setCaptchaHint(currentLanguage==="en"?"Verification complete.":"تم التحقق بنجاح.");
   },
   "expired-callback":clearCaptchaToken,
   "timeout-callback":()=>{
    clearCaptchaToken();
    setCaptchaHint(currentLanguage==="en"?"Verification timed out. Please retry.":"انتهت مهلة التحقق؛ حاول مرة أخرى.");
   },
   "error-callback":(errorCode)=>{
    clearCaptchaToken();
    const code=String(errorCode||"unknown");
    console.error("Cloudflare Turnstile widget error:",code);
    setCaptchaHint(currentLanguage==="en"
     ? "Cloudflare verification failed (code: "+code+"). Check the widget hostname settings and retry."
     : "فشل تحقق Cloudflare (رمز الخطأ: "+code+"). نحتاج مراجعة النطاقات المسموح بها في إعدادات Widget.");
    return true;
   }
  });
 }catch(error){
  console.error("Turnstile initialization failed:",error);
  turnstileWidgetId=null;
  turnstileScriptPromise=null;
  setCaptchaHint(currentLanguage==="en"?"Could not load human verification. Use Retry or check your connection.":"تعذر تحميل التحقق البشري. أعد المحاولة أو تحقق من الاتصال.");
 }
}
function getCredentials(){
 const email=$("email").value.trim();
 const password=$("password").value;

 if(!email||!password){
  showMessage(currentLanguage==="en"?"Enter your email and password.":"يرجى إدخال البريد وكلمة المرور.");
  return null;
 }

 if(password.length<6){
  showMessage(currentLanguage==="en"?"Password must be at least 6 characters.":"كلمة المرور يجب أن تكون 6 أحرف على الأقل.");
  return null;
 }

 return {email,password};
}

$("signupBtn").onclick=async()=>{
 try {
 const credentials=getCredentials();
 if(!credentials)return;

 showMessage(currentLanguage==="en"?"Creating your account...":"جارٍ إنشاء الحساب...",true);

 if(!TURNSTILE_SITE_KEY){showMessage(currentLanguage==="en"?"Human verification is not configured yet. Please try again later.":"لم يتم إعداد التحقق البشري بعد. يرجى المحاولة لاحقاً.");return;}
 if(!turnstileToken){showMessage(currentLanguage==="en"?"Complete the human verification first.":"أكمل التحقق البشري أولاً.");return;}
 const {data,error}=await db.auth.signUp({...credentials,options:{captchaToken:turnstileToken}});
 resetSignupCaptcha();

 if(error){
  showMessage(error.message);
  return;
 }

 if(data.session){
  showMessage(currentLanguage==="en"?"Account created successfully.":"تم إنشاء الحساب بنجاح.",true);
  await refreshInterface();
 }else{
  // Supabase intentionally avoids revealing whether an email is already registered.
  // Use neutral wording and expose the existing login action without claiming an email was sent.
  showMessage(
   currentLanguage==="en"
    ?"If you have an account with this email, you can log in. If you are signing up for the first time, check your inbox for next steps."
    :"إذا كان لديك حساب بهذا البريد، يمكنك تسجيل الدخول مباشرة. وإذا كنت تسجل لأول مرة، فتحقق من بريدك الإلكتروني لمعرفة الخطوة التالية.",
   true
  );
  $("loginTitle").textContent=currentLanguage==="en"?"Continue to MALEK TRD":"متابعة إلى MALEK TRD";
  $("loginBtn").style.display="block";
  $("signupBtn").style.display="none";
 }
 } catch(error){ showMessage("تعذر إنشاء الحساب: "+(error?.message||"خطأ غير متوقع")); }
};

$("loginBtn").onclick=async()=>{
 try {
 const credentials=getCredentials();
 if(!credentials)return;

 showMessage(currentLanguage==="en"?"Signing in...":"جارٍ تسجيل الدخول...",true);

 if(!TURNSTILE_SITE_KEY){showMessage(currentLanguage==="en"?"Human verification is not configured yet. Please try again later.":"لم يتم إعداد التحقق البشري بعد. يرجى المحاولة لاحقاً.");return;}
 if(!turnstileToken){showMessage(currentLanguage==="en"?"Complete the human verification first.":"أكمل التحقق البشري أولاً.");return;}
 const {error}=await db.auth.signInWithPassword({...credentials,options:{captchaToken:turnstileToken}});
 resetSignupCaptcha();

 if(error){
  showMessage(error.message);
  return;
 }

 showMessage(currentLanguage==="en"?"Signed in successfully.":"تم تسجيل الدخول بنجاح.",true);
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
