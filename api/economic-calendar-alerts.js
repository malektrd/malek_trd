"use strict";
const API_BASE="https://biquote.io/api/calendar/upcoming?limit=80&countries=US";
const TZ="Asia/Riyadh";
const num=v=>v===null||v===undefined||v===""?null:(Number.isFinite(Number(String(v).replace(/,/g,"").replace(/%/g,"").trim()))?Number(String(v).replace(/,/g,"").replace(/%/g,"").trim()):null);
const esc=v=>String(v??"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
const fmt=(v,u)=>{const n=num(v);if(n===null)return"غير متاح";const s=new Intl.NumberFormat("en-US",{maximumFractionDigits:3}).format(n);return u==="percent"?s+"%":u==="thousands"?s+" ألف":s;};
const time=v=>new Intl.DateTimeFormat("ar-SA",{timeZone:TZ,weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",hour12:true}).format(new Date(v));
function bias(e,d){const n=String(e.name||"").toLowerCase(),up=d>0;
 const inflation=/cpi|pce|inflation|price index|ppi|التضخم|أسعار المستهلك/.test(n),rates=/interest rate|fed funds|policy rate|rate decision|الفائدة/.test(n),unemp=/unemployment|jobless rate|initial jobless|continuing claims|البطالة|إعانة/.test(n),pay=/nonfarm|payroll|employment change|jobs report|وظائف|التوظيف/.test(n),growth=/gdp|retail sales|pmi|ism|industrial production|مبيعات التجزئة|الناتج المحلي/.test(n),wages=/average hourly earnings|wages|الأجور/.test(n);
 if(inflation||rates||wages)return{gold:[up?"ضغط محتمل":"دعم محتمل",up?"قراءة أعلى قد تعزز توقعات التشدد وارتفاع العوائد.":"قراءة أقل قد تخفف توقعات التشدد."],nasdaq:[up?"ضغط محتمل":"دعم محتمل",up?"قد ترتفع العوائد وتضغط على أسهم النمو.":"قد تنخفض العوائد فتدعم أسهم التقنية."]};
 if(unemp)return{gold:[up?"دعم محتمل":"ضغط محتمل",up?"ضعف سوق العمل قد يضغط على الدولار والعوائد.":"قوة سوق العمل قد تدعم الدولار والعوائد."],nasdaq:[up?"مختلط يميل للضغط":"دعم محتمل",up?"ضعف الوظائف يثير مخاوف النمو رغم احتمال دعم توقعات خفض الفائدة.":"تحسن الوظائف قد يدعم النمو مع مراقبة العوائد."]};
 if(pay)return{gold:[up?"ضغط محتمل":"دعم محتمل",up?"قوة الوظائف قد ترفع الدولار والعوائد.":"ضعف الوظائف قد يخفض الدولار والعوائد."],nasdaq:["تأثير مختلط","قوة الوظائف تدعم النمو لكنها قد ترفع العوائد؛ راقب السندات."]};
 if(growth)return{gold:[up?"ضغط محتمل":"دعم محتمل",up?"تحسن النمو قد يرفع العوائد والدولار.":"ضعف النمو قد يعزز توقعات التيسير."],nasdaq:[up?"دعم محتمل":"ضغط محتمل",up?"تحسن النشاط قد يدعم أرباح الشركات.":"ضعف النشاط قد يزيد مخاوف تباطؤ النمو."]};
 return{gold:["غير محسوم","نوع المؤشر لا يعطي اتجاهاً موثوقاً بمفرده."],nasdaq:["غير محسوم","نوع المؤشر لا يعطي اتجاهاً موثوقاً بمفرده."]};
}
function expected(e){const f=num(e.forecast),p=num(e.revisedPrevious??e.previous);return f===null||p===null?bias(e,0):bias(e,f-p);}
function surprise(e){const a=num(e.actual),f=num(e.forecast);if(a===null||f===null)return"لا يمكن حساب المفاجأة لغياب الفعلي أو التوقع.";const d=a-f;return(d>0?"أعلى من المتوقع":d<0?"أقل من المتوقع":"مطابق للتوقع")+(d===0?"":" بفارق "+fmt(Math.abs(d),e.unit));}
function pre(e){const b=expected(e);const imp=String(e.importance||"").toLowerCase();const label=imp==="high"?"مرتفعة":imp==="medium"?"متوسطة":imp==="low"?"منخفضة":"غير مصنفة";return[
"⏳ <b>MALEK TRD | ECONOMIC INTELLIGENCE</b>",
"",
"🇺🇸 <b>تنبيه اقتصادي — باقي شوي على صدور الخبر</b>",
"📌 <b>"+esc(e.name)+"</b>",
"🕒 وقت الخبر: "+esc(time(e.time)),
"⚡ الأهمية: <b>"+label+"</b>",
"",
"📊 <b>وش متوقع السوق؟</b>",
"• السابق: "+esc(fmt(e.revisedPrevious??e.previous,e.unit)),
"• المتوقع: <b>"+esc(fmt(e.forecast,e.unit))+"</b>",
"",
"🟡 <b>GOLD · XAUUSD</b>",
"التأثير المتوقع: "+esc(b.gold[0])+" — "+esc(b.gold[1]),
"",
"📈 <b>NASDAQ</b>",
"التأثير المحتمل: "+esc(b.nasdaq[0])+" — "+esc(b.nasdaq[1]),
"",
"💵 <b>US DOLLAR</b>",
"خل عينك على مؤشر الدولار DXY وعوائد السندات الأمريكية عشان تتأكد من ردة فعل السوق.",
"",
"🎯 <b>وش نتابع؟</b>",
"ننتظر الرقم الفعلي، ونقارنه بالتوقعات، وبعدها نراقب حركة السعر والسيولة قبل أي قرار.",
"",
"⚠️ هذي سيناريوهات محتملة وليست توصية دخول. لا تدخل اعتماداً على الخبر لحاله."
].join("\n");}
function actual(e){const a=num(e.actual),f=num(e.forecast),p=num(e.revisedPrevious??e.previous),d=a===null||f===null?null:a-f;const b=d===null?{gold:["غير محسوم","لا تتوفر مقارنة فعلية كافية."],nasdaq:["غير محسوم","لا تتوفر مقارنة فعلية كافية."]}:bias(e,d);const imp=String(e.importance||"").toLowerCase();const label=imp==="high"?"مرتفعة":imp==="medium"?"متوسطة":imp==="low"?"منخفضة":"غير مصنفة";const diff=d===null?"غير متاح":(d>0?"+":"")+fmt(d,e.unit);return[
"🚨 <b>MALEK TRD | ECONOMIC INTELLIGENCE</b>",
"",
"🇺🇸 <b>صدرت البيانات الاقتصادية الآن</b>",
"📌 <b>"+esc(e.name)+"</b>",
"🕒 موعد الإصدار: "+esc(time(e.time)),
"⚡ الأهمية: <b>"+label+"</b>",
"",
"📊 <b>نتائج الخبر</b>",
"• السابق: "+esc(fmt(p,e.unit)),
"• المتوقع: "+esc(fmt(f,e.unit)),
"• الفعلي: <b>"+esc(fmt(a,e.unit))+"</b>",
"• النتيجة مقارنة بالتوقع: <b>"+esc(surprise(e))+"</b>",
"• الفرق عن التوقع: "+esc(diff),
"",
"🟡 <b>GOLD · XAUUSD</b>",
"التأثير المحتمل: <b>"+esc(b.gold[0])+"</b>",
esc(b.gold[1]),
"",
"📈 <b>NASDAQ</b>",
"التأثير المحتمل: <b>"+esc(b.nasdaq[0])+"</b>",
esc(b.nasdaq[1]),
"",
"💵 <b>US DOLLAR</b>",
d===null?"الرقم لحاله ما يكفي؛ تابع مؤشر الدولار DXY والعوائد.":d>0?"القراءة أعلى من المتوقع وقد تدعم الدولار إذا عززت توقعات التشدد النقدي.":d<0?"القراءة أقل من المتوقع وقد تضغط على الدولار إذا خففت توقعات التشدد النقدي.":"القراءة مطابقة للتوقع؛ راقب التفاصيل ورد فعل العوائد.",
"",
"🎯 <b>زبدة التحليل</b>",
d===null?"لا يمكن تحديد اتجاه واضح دون مقارنة فعلية مكتملة.":d>0?"المفاجأة إيجابية مقارنة بالتوقع؛ قد تدعم الدولار وتضغط على الذهب وناسداك، بحسب نوع المؤشر ورد فعل العوائد.":d<0?"المفاجأة سلبية مقارنة بالتوقع؛ قد تضغط على الدولار وتدعم الذهب وناسداك، بحسب نوع المؤشر ورد فعل العوائد.":"النتيجة مطابقة للتوقع؛ قد يعتمد رد الفعل على التفاصيل وتوقعات السوق.",
"",
"⚠️ <b>تنبيه تداول:</b> لا تستعجل بالدخول بسبب الخبر لحاله. انتظر تأكيد حركة السعر والسيولة حسب استراتيجية MALEK TRD.",
"",
"MALEK TRD © | Economic Intelligence"
].join("\n");}
async function fetchWithRetry(url,options={},attempts=3){let last;for(let i=0;i<attempts;i++){try{const response=await fetch(url,{...options,signal:AbortSignal.timeout(7000)});if(!response.ok)throw Error("Calendar source HTTP "+response.status);return response;}catch(err){last=err;if(i<attempts-1)await new Promise(resolve=>setTimeout(resolve,500*(i+1)));}}throw last;}
async function sb(path,options={}){const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!base||!key)throw Error("Supabase server configuration missing");return fetch(base.replace(/\/$/,"")+"/rest/v1/"+path,{...options,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...(options.headers||{})},signal:AbortSignal.timeout(10000)});}
async function claim(e,type){const r=await sb("economic_alert_deliveries?on_conflict=event_id,alert_type",{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify([{event_id:String(e.eventId),alert_type:type,event_time:e.time,status:"pending",payload:e}])});if(!r.ok)throw Error("Alert claim failed: "+r.status);return(await r.json()).length>0;}
async function release(id,type){await sb("economic_alert_deliveries?event_id=eq."+encodeURIComponent(id)+"&alert_type=eq."+type+"&status=eq.pending",{method:"DELETE"});}
async function sent(id,type,messageId){const r=await sb("economic_alert_deliveries?event_id=eq."+encodeURIComponent(id)+"&alert_type=eq."+type,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"sent",telegram_message_id:messageId,sent_at:new Date().toISOString()})});if(!r.ok)throw Error("Alert status update failed: "+r.status);}
async function telegramPoll(question,options){const token=process.env.TELEGRAM_BOT_TOKEN,chat=process.env.TELEGRAM_CHANNEL_ID;if(!token||!chat)throw Error("Telegram configuration missing");const r=await fetch("https://api.telegram.org/bot"+token+"/sendPoll",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,question,options,is_anonymous:true,type:"regular",allows_multiple_answers:false}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||!j.ok)throw Error("Telegram poll failed: "+(j.description||r.status));return j.result.message_id;}
async function telegram(text){const token=process.env.TELEGRAM_BOT_TOKEN,chat=process.env.TELEGRAM_CHANNEL_ID;if(!token||!chat)throw Error("Telegram configuration missing");const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text,parse_mode:"HTML",disable_web_page_preview:true}),signal:AbortSignal.timeout(10000)});const j=await r.json();if(!r.ok||!j.ok)throw Error("Telegram send failed: "+(j.description||r.status));return j.result.message_id;}
module.exports=async function handler(req,res){if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({ok:false,error:"Method not allowed"});}const secret=process.env.CRON_SECRET;if(!secret||req.headers.authorization!=="Bearer "+secret)return res.status(401).json({ok:false,error:"Unauthorized"});
 try{if(req.query&&req.query.rates==="1"){const id=await telegram("🏦 <b>MALEK TRD | قراءة الفيدرالي</b>\n━━━━━━━━━━━━━━\n🇺🇸 <b>محضر اجتماع الفيدرالي — اليوم</b>\n🕙 موعد النشر: 10:00 مساءً بتوقيت السعودية\n\n📌 <b>أولاً: وش الخبر؟</b>\nاللي يصدر اليوم هو محضر اجتماع الفيدرالي بتاريخ 8–9 ديسمبر، وليس قرار فائدة جديد.\nفي الاجتماع الأخير رفع الفيدرالي الفائدة 0.25% إلى نطاق 4.00%–4.25%.\n\n🔍 <b>وش يترقب السوق من المحضر؟</b>\n• هل الأعضاء قلقون من استمرار التضخم؟\n• هل فيه توافق على زيادات إضافية خلال 2027؟\n• هل ظهرت خلافات حول توقيت وحجم التشديد القادم؟\n\n🟡 <b>الذهب | XAUUSD</b>\nإذا كشف المحضر عن نبرة متشددة وتمسك بالفائدة المرتفعة، فقد يرتفع الدولار والعائد، وهذا يضغط على الذهب.\nأما إذا ظهرت نبرة أهدأ أو تحفظ على مزيد من الرفع، فقد يحصل الذهب على دعم.\n\n📈 <b>ناسداك | NASDAQ</b>\nارتفاع العوائد عادةً يشكل ضغطاً على أسهم التقنية، بينما تراجعها قد يدعم ناسداك. لكن قوة النمو وتفاصيل المحضر قد تغيّر رد الفعل.\n\n💵 <b>الدولار والعوائد</b>\nراقب مؤشر الدولار DXY وعائد السندات الأمريكية، خصوصاً عائد السنتين والعشر سنوات؛ فهي تساعدنا نفهم كيف السوق يسعّر مسار الفائدة.\n\n🎯 <b>قراءتنا وخطة التعامل</b>\nالسيناريو الأهم الليلة هو نبرة المحضر، مو مجرد تكرار قرار الرفع السابق. لا نفترض اتجاه الذهب قبل صدور التفاصيل؛ ننتظر رد فعل الدولار والعوائد، ثم تأكيد السعر والسيولة على الشارت.\n\n⚠️ <b>الخلاصة:</b> محضر متشدد = ضغط محتمل على الذهب وناسداك. محضر أقل تشدداً = دعم محتمل لهما. التأثير مو مضمون وقد يكون السوق سعّر جزءاً من التوقعات مسبقاً.\n\n<i>تحليل سيناريوهات وليس توصية تداول. التزم بإدارة المخاطر.</i>\n━━━━━━━━━━━━━━\n<b>MALEK TRD</b> | خلك مع الحركة، لا تسبقها. 🚀");return res.status(200).json({ok:true,rates_message_sent:true,telegram_message_id:id});}if(req.query&&req.query.restored==="1"){const id=await telegram("📣 <b>MALEK TRD</b>\nتحديث مهم\n\n✅ <b>التنبيهات الاقتصادية رجعت</b>\nتم تحديث النظام وإصلاح مسار إرسال التنبيهات.\n\n━━━━━━━━━━━━━━\n<b>وش راح يوصلك؟</b>\n⏳ تنبيه قبل الأخبار الاقتصادية المهمة\n📊 مقارنة الرقم الفعلي بالتوقعات\n🟡 متابعة الذهب XAUUSD\n📈 متابعة ناسداك والدولار\n\n━━━━━━━━━━━━━━\n<b>هدفنا</b>\nمعلومة واضحة، مرتبة، وتحليل يشرح السيناريوهات المحتملة بدون تهويل أو وعود بأرباح.\n\n⚠️ <b>تنبيه:</b> المحتوى للتحليل والمتابعة، وليس توصية دخول. انتظر تأكيد السعر والتزم بإدارة المخاطر.\n\n<b>MALEK TRD</b>\nخلك مع الحركة، لا تسبقها. 🚀");return res.status(200).json({ok:true,restored_message_sent:true,telegram_message_id:id});}if(req.query&&req.query.fed==="1"){const message=["🏦 <b>MALEK TRD</b> | متابعة الفيدرالي","","━━━━━━━━━━━━━━━━━━","⏳ <b>محضر الفيدرالي تحت المجهر</b>","🕙 <b>موعد الصدور:</b> 10:00 مساءً بتوقيت السعودية","📌 محضر اجتماع ديسمبر — مو قرار فائدة جديد.","","<b>1 | وش يترقّب السوق؟</b>","• نبرة أعضاء الفيدرالي تجاه التضخم والفائدة.","• هل فيه توجه لمزيد من التشديد، أو تفضيل التريّث؟","• أي إشارات تخص مسار الفائدة في 2027.","• تسعير السوق لاحتمالات اجتماع يناير متغيّر؛ لا نعتمد نسبة ثابتة بدون تحديث لحظي.","","<b>2 | التأثير المحتمل على الأسواق</b>","🟡 <b>الذهب XAUUSD</b>","نبرة متشددة قد تدعم الدولار والعوائد وتضغط على الذهب. نبرة أهدأ قد تعطي الذهب مجالاً للصعود.","","📈 <b>ناسداك NASDAQ</b>","ارتفاع العوائد قد يضغط على أسهم التقنية. تراجع توقعات التشديد قد يدعم ناسداك.","","💵 <b>الدولار DXY</b>","التشدد قد يدعم الدولار، بينما التلميح للتريّث قد يخفف الدعم عنه.","","<b>3 | خطة المتابعة</b>","① نقرأ نبرة المحضر، مو العنوان فقط.","② نراقب عوائد السندات والدولار.","③ ننتظر تأكيد حركة الذهب وناسداك على الشارت.","","<b>الخلاصة</b>","الأهم مو التوقع المسبق؛ الأهم كيف السوق يفسّر المحضر وكيف ينعكس على السعر. لا تستعجل الدخول وقت التذبذب.","","⚠️ <i>تحليل سيناريوهات، وليس توصية تداول.</i>","━━━━━━━━━━━━━━━━━━","<b>MALEK TRD</b> | خلك مع الحركة، لا تسبقها."].join("\n");const id=await telegram(message);return res.status(200).json({ok:true,fed_message_sent:true,telegram_message_id:id});}if(req.query&&req.query.launch==="1"){const announcement=["🚀 <b>خبر سار من MALEK TRD</b>","","حاب أشارككم إني صرت جاهز لإطلاق موقع <b>MALEK TRD</b>!","اشتغلنا عليه وجهزناه، وبإذن الله قريب نعلن موعد الإطلاق الرسمي ونشارككم التفاصيل.","","","😄 مين ودّه يكون من أول الناس اللي يجرّبون الموقع؟"].join("\n");const messageId=await telegram(announcement);let pollId=null;try{pollId=await telegramPoll("ودّك تكون من أوّل اللي يجرّبون موقع MALEK TRD؟",["أكيد! علّمونا أول ما يطلق 🚀","مهتم، أبي أعرف التفاصيل 👀","حالياً لا، الله يوفقكم ❤️"]);}catch(pollError){console.error("Launch poll failed:",pollError);return res.status(502).json({ok:false,announcement_sent:true,message_id:messageId,poll_sent:false,error:"Poll could not be sent"});}return res.status(200).json({ok:true,announcement_sent:true,message_id:messageId,poll_sent:true,poll_message_id:pollId});}if(req.query&&req.query.discipline==="1"){const id=await telegram(["🧠 <b>MALEK TRD | الانضباط قبل الربح</b>","","الانضباط في التداول مو إنك تدخل كل فرصة؛ الانضباط الحقيقي إنك تنتظر فرصتك حسب الخطة، وتقبل إن بعض الأيام ما فيها صفقة تستحق الدخول.","","🎯 <b>تذكّر القواعد:</b>","1️⃣ لا تدخل بدون اكتمال شروط الاستراتيجية.","2️⃣ حدّد وقف الخسارة قبل الدخول ولا توسّعه بعده.","3️⃣ لا تضاعف المخاطرة لتعويض خسارة.","4️⃣ لا تطارد السعر إذا فاتتك الحركة.","5️⃣ إذا انتهت فرصتك أو وصلت حدّك اليومي، اقفل المنصة.","","💡 <b>قاعدة اليوم:</b> قيّم نفسك على جودة تنفيذك للخطة، مو على ربح أو خسارة صفقة واحدة.","","<i>المتداول المنضبط يحمي رأس ماله أولاً، ويترك النتائج تتراكم مع الوقت.</i>","","🚀 <b>MALEK TRD</b> | خلك مع الحركة، لا تسبقها."].join("\\n"));return res.status(200).json({ok:true,discipline_message_sent:true,telegram_message_id:id});}if(req.query&&req.query.test==="1"){const id=await telegram(["🧪 <b>MALEK TRD | اختبار إرسال التنبيهات</b>","","📌 <b>خبر تجريبي: مؤشر مديري المشتريات الأمريكي (PMI)</b>","🕒 هذا مثال للتجربة فقط، مو خبر حقيقي ولا أرقام فعلية.","📊 السابق: 51.0","📊 المتوقع: 51.5","📊 الفعلي: بانتظار صدور البيانات","","🟡 <b>الذهب:</b> قد يتعرض لضغط إذا جاءت القراءة أعلى من المتوقع وارتفع الدولار والعائد.","📈 <b>ناسداك:</b> قد يتأثر سلباً بارتفاع العوائد، مع مراعاة تفاصيل البيانات.","💵 <b>الدولار:</b> راقب رد فعل السوق والعوائد.","","✅ إذا وصلتك الرسالة، معناته الربط بين MALEK TRD وتيليغرام شغّال."].join("\n"));return res.status(200).json({ok:true,test:true,telegram_message_id:id});}const r=await fetchWithRetry(API_BASE,{headers:{Accept:"application/json"}},3);const data=await r.json(),events=Array.isArray(data)?data:Array.isArray(data.events)?data.events:[],now=Date.now();let preSent=0,actualSent=0,skipped=0;
 for(const e of events){if(!e||!e.eventId||!e.name||!e.time||String(e.timeMode||"exact").toLowerCase()!=="exact"){skipped++;continue;}if(String(e.countryCode||"").toUpperCase()!=="US"&&String(e.currency||"").toUpperCase()!=="USD")continue;const t=Date.parse(e.time);if(!Number.isFinite(t)){skipped++;continue;}const m=(t-now)/60000;let type,msg;if(m>0&&m<=10.25){type="pre10";msg=pre(e);}else if(m<=0&&m>=-120&&num(e.actual)!==null){type="actual";msg=actual(e);}else continue;
 const fresh=await claim(e,type);if(!fresh)continue;try{const id=await telegram(msg);await sent(String(e.eventId),type,id);if(type==="pre10")preSent++;else actualSent++;}catch(err){await release(String(e.eventId),type);throw err;}}
 return res.status(200).json({ok:true,source:"BiQuote",checked:events.length,preSent,actualSent,skipped});
 }catch(err){console.error("Economic calendar alerts failed:",err);return res.status(502).json({ok:false,error:"Economic alert run failed"});}};