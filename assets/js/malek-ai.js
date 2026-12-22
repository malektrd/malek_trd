// MALEK AI message handler — preserves the authenticated /api/ai-chat integration.
const malekAIBox = document.getElementById("malekAIBox");
const malekAIInput = document.getElementById("malekAIInput");
const malekAISend = document.getElementById("malekAISend");
const malekAIMessages = document.getElementById("malekAIMessages");
const malekAIStatus = document.getElementById("malekAIStatus");
const malekAIToggle = document.getElementById("malekAIToggle");

function setMalekAIState(state, label) {
  malekAIBox.classList.remove("is-thinking", "is-speaking");
  if (state) malekAIBox.classList.add(state);
  malekAIStatus.textContent = label;
}

function openMalekAI() {
  malekAIBox.style.display = "flex";
  malekAIToggle.setAttribute("aria-expanded", "true");
  window.setTimeout(() => malekAIInput.focus(), 80);
}
function closeMalekAI() {
  malekAIBox.style.display = "none";
  malekAIToggle.setAttribute("aria-expanded", "false");
}
let malekAIDragMoved=false;
let malekAIDragStart=null;
let malekAIDragOrigin=null;
const MALEK_AI_POSITION_KEY="malektrd-ai-fab-position-v1";

function clampAIFab(x,y){
  const rect=malekAIToggle.getBoundingClientRect();
  return {
    x:Math.max(8,Math.min(window.innerWidth-rect.width-8,x)),
    y:Math.max(8,Math.min(window.innerHeight-rect.height-8,y))
  };
}
function placeAIFab(x,y,persist=false){
  const point=clampAIFab(x,y);
  malekAIToggle.style.setProperty("position","fixed","important");
  malekAIToggle.style.setProperty("left",point.x+"px","important");
  malekAIToggle.style.setProperty("top",point.y+"px","important");
  malekAIToggle.style.setProperty("right","auto","important");
  malekAIToggle.style.setProperty("bottom","auto","important");
  if(persist){
    try{localStorage.setItem(MALEK_AI_POSITION_KEY,JSON.stringify(point));}catch(_){}
  }
}
function restoreAIFabPosition(){
  try{
    // Keep the floating assistant clear of the trading calendar on compact screens.
    if(window.innerWidth<=700){
      const rect=malekAIToggle.getBoundingClientRect();
      const x=12;
      const y=Math.max(12,window.innerHeight-rect.height-170);
      placeAIFab(x,y,true);
      return;
    }
    const saved=JSON.parse(localStorage.getItem(MALEK_AI_POSITION_KEY)||"null");
    if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)) placeAIFab(saved.x,saved.y);
  }catch(_){}
}
restoreAIFabPosition();
malekAIToggle.setAttribute("aria-label","فتح MALEK AI — اضغط للسحب وتغيير الموضع");
malekAIToggle.title="اسحب الأيقونة لتغيير مكانها";

malekAIToggle.addEventListener("pointerdown",event=>{
  if(event.button!==undefined&&event.button!==0)return;
  const rect=malekAIToggle.getBoundingClientRect();
  malekAIDragStart={x:event.clientX,y:event.clientY};
  malekAIDragOrigin={x:rect.left,y:rect.top};
  malekAIDragMoved=false;
  malekAIToggle.setPointerCapture?.(event.pointerId);
  malekAIToggle.style.cursor="grabbing";
});
malekAIToggle.addEventListener("pointermove",event=>{
  if(!malekAIDragStart||!malekAIDragOrigin)return;
  const dx=event.clientX-malekAIDragStart.x;
  const dy=event.clientY-malekAIDragStart.y;
  if(Math.abs(dx)+Math.abs(dy)>5)malekAIDragMoved=true;
  if(malekAIDragMoved){
    event.preventDefault();
    placeAIFab(malekAIDragOrigin.x+dx,malekAIDragOrigin.y+dy);
  }
});
function finishAIFabDrag(){
  if(malekAIDragMoved){
    const rect=malekAIToggle.getBoundingClientRect();
    placeAIFab(rect.left,rect.top,true);
    window.setTimeout(()=>{malekAIDragMoved=false;},0);
  }
  malekAIDragStart=null;
  malekAIDragOrigin=null;
  malekAIToggle.style.cursor="grab";
}
malekAIToggle.addEventListener("pointerup",finishAIFabDrag);
malekAIToggle.addEventListener("pointercancel",finishAIFabDrag);
malekAIToggle.addEventListener("click",event=>{
  if(malekAIDragMoved){event.preventDefault();event.stopImmediatePropagation();malekAIDragMoved=false;return;}
  if(malekAIBox.style.display==="flex")closeMalekAI();
  else openMalekAI();
});
window.addEventListener("resize",()=>{
  const rect=malekAIToggle.getBoundingClientRect();
  placeAIFab(rect.left,rect.top,true);
});
document.getElementById("malekAIClose").addEventListener("click", closeMalekAI);

const malekAIFile=document.getElementById("malekAIFile");let malekAIAttachment=null;
malekAIFile.addEventListener("change",()=>{const file=malekAIFile.files?.[0]||null;if(!file){malekAIAttachment=null;document.getElementById("malekAIFileName").textContent="";return;}const allowed=["image/jpeg","image/png","image/webp","image/gif","application/pdf","text/plain","text/csv"];if(!allowed.includes(file.type)){malekAIFile.value="";malekAIAttachment=null;alert("نوع الملف غير مدعوم. أرفق صورة أو PDF أو TXT أو CSV.");return;}if(file.size>3*1024*1024){malekAIFile.value="";malekAIAttachment=null;alert("الحد الأقصى لحجم الملف 3 ميغابايت.");return;}malekAIAttachment=file;document.getElementById("malekAIFileName").textContent=file.name;});
document.getElementById("togglePassword").addEventListener("click",()=>{const field=document.getElementById("password"),button=document.getElementById("togglePassword");const visible=field.type==="password";field.type=visible?"text":"password";button.setAttribute("aria-pressed",String(visible));button.setAttribute("aria-label",visible?"إخفاء كلمة المرور":"إظهار كلمة المرور");button.textContent=visible?"◉":"◎";});
function appendAIMessage(text, className) {
  const node = document.createElement("div");
  node.className = className;
  node.textContent = text;
  malekAIMessages.appendChild(node);
  malekAIMessages.scrollTop = malekAIMessages.scrollHeight;
  return node;
}

async function sendMalekAIMessage(prefilledMessage) {
  const message = String(prefilledMessage || malekAIInput.value).trim();
  if ((!message && !malekAIAttachment) || malekAISend.disabled) return;
  if (message.length > 4000) {
    appendAIMessage("الرسالة طويلة جداً. اختصرها إلى 4000 حرف أو أقل.", "ai-assistant-message");
    return;
  }

  malekAIInput.value = "";
  malekAISend.disabled = true;
  document.querySelectorAll("#malekAIBox [data-ai-prompt]").forEach(button => button.disabled = true);

  appendAIMessage(message + (malekAIAttachment ? "\\n📎 " + malekAIAttachment.name : ""), "ai-user-message");
  const loading = appendAIMessage("أراجع سؤالك وأجهّز الرد...", "ai-assistant-message ai-loading");
  setMalekAIState("is-thinking", "أفكر في سؤالك...");

  try {
    const { data, error } = await db.auth.getSession();
    if (error || !data.session) throw new Error("يرجى تسجيل الدخول أولاً لاستخدام MALEK AI.");

    const response = await fetch("/api/ai-chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + data.session.access_token
      },
      body: JSON.stringify({ message, attachment: malekAIAttachment ? await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:malekAIAttachment.name,mimeType:malekAIAttachment.type,data:String(reader.result).split(",")[1]});reader.onerror=()=>reject(new Error("تعذرت قراءة الملف المرفق."));reader.readAsDataURL(malekAIAttachment);}) : null })
    });

    let result = {};
    try { result = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(result.error || "تعذر الاتصال بالخدمة.");
    if (!result.answer) throw new Error("وصل رد غير مكتمل من المساعد. حاول مرة أخرى.");

    malekAIAttachment=null;malekAIFile.value="";document.getElementById("malekAIFileName").textContent="";
    loading.textContent = result.answer;
    loading.classList.remove("ai-loading");
    setMalekAIState("is-speaking", "اكتمل الرد • جاهز لسؤالك التالي");
    window.setTimeout(() => malekAIBox.classList.remove("is-speaking"), 1200);
  } catch (error) {
    loading.textContent = "تعذر إكمال الطلب: " + error.message;
    loading.classList.remove("ai-loading");
    setMalekAIState("", "جاهز للمساعدة");
  } finally {
    malekAISend.disabled = false;
    document.querySelectorAll("#malekAIBox [data-ai-prompt]").forEach(button => button.disabled = false);
    malekAIMessages.scrollTop = malekAIMessages.scrollHeight;
  }
}

malekAISend.addEventListener("click", () => sendMalekAIMessage());
malekAIInput.addEventListener("keydown", event => {
  if (event.key === "Enter") sendMalekAIMessage();
});
document.querySelectorAll("#malekAIBox [data-ai-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    openMalekAI();
    sendMalekAIMessage(button.dataset.aiPrompt);
  });
});

// Guided product navigation: the assistant can take the user to the relevant workspace.
document.querySelectorAll("#malekAIBox [data-ai-action]").forEach(button => {
  button.addEventListener("click", async () => {
    const action = button.dataset.aiAction;
    openMalekAI();

    if (action === "guide") {
      sendMalekAIMessage(
        "أريد دليلاً عملياً لاستخدام MALEK TRD. اشرح لي التنقل بين لوحة التحكم وحسابات التداول وسجل الصفقات وتحليل الأداء والملاحظات وMALEK AI BOT. وضّح وظيفة كل صفحة، وكيف أبدأ من إضافة حساب تداول ثم تسجيل صفقة ومراجعة النتائج. اجعل الخطوات قصيرة ومرقمة، ولا تفترض وجود ميزة غير ظاهرة في المنصة."
      );
      return;
    }

    if (action === "record") {
      if (typeof goPage === "function") goPage("trades");
      appendAIMessage(
        "نقلتُك إلى سجل الصفقات. اضغط «تسجيل صفقة جديدة» لفتح النموذج. إذا لم يكن لديك حساب تداول مضاف، انتقل أولاً إلى «حسابات التداول» وأضف حسابك.",
        "ai-assistant-message"
      );
      window.setTimeout(() => {
        if (typeof openTradeForm === "function" && !document.getElementById("tradeForm")) {
          openTradeForm().catch(() => {});
        }
      }, 350);
      return;
    }

    if (action === "review") {
      if (typeof goPage === "function") goPage("analytics");
      sendMalekAIMessage(
        "قيّم أدائي في التداول اعتماداً على سجل صفقاتي المسجل في المنصة. أريد تقييماً صريحاً بلا مجاملة: حلّل صافي النتيجة، نسبة الفوز والخسارة، معامل الربحية، متوسط الربح والخسارة، المخاطرة، الالتزام بالخطة، تكرار الأخطاء والحالة النفسية إن توفرت. اذكر الأدلة والأرقام، وافصل بين ما تثبته البيانات وما لا يمكن استنتاجه. إذا كانت العينة صغيرة فقل ذلك بوضوح، ولا تصدر حكماً قاطعاً."
      );
    }
  });
});
