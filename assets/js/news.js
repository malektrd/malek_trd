"use strict";

(function(){
 const state={articles:[],updatedAt:null,loading:false,lastFetch:0,filter:"all",error:""};
 const labels={
  all:"الكل",gold:"الذهب",nasdaq:"ناسداك",macro:"الدولار والاقتصاد",
  high:"عالي التأثير",medium:"متوسط التأثير",low:"متابعة"
 };
 const categoryLabels={gold:"الذهب",nasdaq:"ناسداك",macro:"الاقتصاد الأمريكي",saudi:"السوق السعودي"};
 const impactLabels={high:"تأثير مرتفع",medium:"تأثير متوسط",low:"متابعة"};
 const impactClass={high:"is-high",medium:"is-medium",low:"is-low"};
 const $=id=>document.getElementById(id);

 function dateLabel(value){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return "وقت النشر غير متاح";
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn",{calendar:"gregory",timeZone:"Asia/Riyadh",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:true}).format(date)+" · الرياض";
 }
 function relativeLabel(value){
  const minutes=Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/60000));
  if(!Number.isFinite(minutes))return "";
  if(minutes<60)return "قبل "+minutes+" دقيقة";
  const hours=Math.floor(minutes/60);
  if(hours<24)return "قبل "+hours+" ساعة";
  return "قبل "+Math.floor(hours/24)+" يوم";
 }
 function el(tag,className,text){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
 }
 function makeArticle(article,compact){
  const card=el("article","news-item"+(compact?" news-item-compact":""));
  const top=el("div","news-item-meta");
  top.append(el("span","news-category",categoryLabels[article.category]||"أسواق"));
  top.append(el("span","news-impact "+(impactClass[article.impact]||"is-low"),impactLabels[article.impact]||"متابعة"));
  const sentiment=article.sentiment||{};
  const sentimentRow=el("div","news-sentiment");
  [["gold","الذهب"],["nasdaq","ناسداك"]].forEach(([asset,label])=>{
   const view=sentiment[asset]||{direction:"neutral",label:"محايد / غير واضح",reason:"لا توجد دلالة اتجاهية كافية."};
   const direction=["positive","negative","neutral"].includes(view.direction)?view.direction:"neutral";
   const symbol=direction==="positive"?"↑":direction==="negative"?"↓":"↔";
   const chip=el("span","news-bias is-"+direction+(direction==="neutral"?"":" is-blinking"),label+" "+symbol+" "+view.label);
   chip.title=view.reason||"تقييم آلي لاتجاه الخبر المحتمل";
   chip.setAttribute("aria-label",label+": "+view.label+". "+(view.reason||""));
   sentimentRow.append(chip);
  });
  const title=el("a","news-item-title",article.title);
  title.href=article.url;
  title.target="_blank";
  title.rel="noopener noreferrer";
  title.setAttribute("aria-label",article.title+" — فتح المصدر في تبويب جديد");
  const foot=el("div","news-item-foot");
  foot.append(el("span","news-source",article.source||"المصدر"));
  foot.append(el("time","news-date",relativeLabel(article.publishedAt)));
  if((article.market||"global")==="global")card.append(top,sentimentRow,title,foot);
   else card.append(top,title,foot);
  return card;
 }
 function renderList(host,articles,compact){
  if(!host)return;
  host.replaceChildren();
  if(!articles.length){
   host.append(el("div","news-empty",state.error||"لا توجد أخبار مطابقة حالياً. جرّب تحديث القائمة بعد قليل."));
   return;
  }
  articles.forEach(article=>host.append(makeArticle(article,compact)));
 }
 function filteredArticles(market){
  return state.articles.filter(item=>(item.market||"global")===market&&(market==="saudi"||state.filter==="all"||item.category===state.filter));
 }
 function render(){
  const globalList=$("globalNewsFeed");
  const saudiList=$("saudiNewsFeed");
  const updated=$("marketNewsUpdated");
  const articles=filteredArticles("global");
  const saudiArticles=filteredArticles("saudi");
  if(globalList)renderList(globalList,articles,false);
  if(saudiList)renderList(saudiList,saudiArticles,false);
  if(updated)updated.textContent=state.updatedAt?"آخر تحديث: "+dateLabel(state.updatedAt):"بانتظار التحديث";
  document.querySelectorAll("[data-news-filter]").forEach(button=>{
   const active=button.dataset.newsFilter===state.filter;
   button.classList.toggle("is-active",active);
   button.setAttribute("aria-pressed",String(active));
  });
  const count=$("marketNewsCount");
  if(count)count.textContent=articles.length+" خبر";
  const saudiCount=$("saudiNewsCount");
  if(saudiCount)saudiCount.textContent=saudiArticles.length+" خبر";
 }
 async function loadMarketNews(options={}){
  const force=Boolean(options.force);
  if(state.loading)return;
  if(!force&&state.articles.length&&Date.now()-state.lastFetch<240000){render();return;}
  state.loading=true;state.error="";render();
  try{
   const response=await fetch("/api/market-news",{method:"GET",headers:{Accept:"application/json"},cache:"no-store"});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"News request failed");
   state.articles=Array.isArray(data.articles)?data.articles:[];
   state.updatedAt=data.updatedAt||new Date().toISOString();
   state.lastFetch=Date.now();
   if(!state.articles.length)state.error="لم تصل عناوين من المصادر حالياً.";
  }catch(error){
   console.error("MALEK TRD news:",error);
   state.error="تعذر جلب الأخبار حالياً. تحقق من الاتصال وحاول مجدداً.";
  }finally{
   state.loading=false;render();
  }
 }

 const eventState={items:[],updatedAt:null,loading:false,error:""};
 function numericValue(value){
  if(value===null||value===undefined||value==="")return null;
  const parsed=Number(String(value).replace(/,/g,"").replace(/%/g,"").trim());
  return Number.isFinite(parsed)?parsed:null;
 }
 function expectedBias(event){
  const name=String(event.name||event.event||"").toLowerCase();
  const forecast=numericValue(event.forecast),previous=numericValue(event.previous);
  if(forecast===null||previous===null||forecast===previous)return {
   gold:{direction:"neutral",label:"غير محدد",reason:"لا تتوفر مقارنة واضحة بين التوقع والسابق."},
   nasdaq:{direction:"neutral",label:"غير محدد",reason:"لا تتوفر مقارنة واضحة بين التوقع والسابق."}
  };
  const higher=forecast>previous;
  const inflation=/cpi|pce|inflation|price index|ppi|التضخم|أسعار المستهلك/.test(name);
  const rates=/interest rate|fed funds|policy rate|rate decision|الفائدة|سعر الفائدة/.test(name);
  const unemployment=/unemployment rate|jobless rate|معدل البطالة/.test(name);
  const payroll=/nonfarm|payroll|employment change|jobs report|وظائف|التوظيف/.test(name);
  const growth=/gdp|retail sales|pmi|ism|industrial production|مبيعات التجزئة|الناتج المحلي|مؤشر مديري/.test(name);
  let gold="neutral",nasdaq="neutral",reason="";
  if(inflation||rates){
   gold=higher?"negative":"positive";nasdaq=gold;
   reason=inflation?"ارتفاع التضخم المتوقع مقارنة بالسابق قد يدعم توقعات التشدد النقدي؛ والعكس عند تراجعه.":"ارتفاع الفائدة المتوقعة قد يضغط على الأصول؛ وانخفاضها قد يدعمها.";
  }else if(unemployment){
   gold=higher?"positive":"negative";nasdaq=higher?"negative":"positive";
   reason="ارتفاع البطالة المتوقع قد يضغط على شهية المخاطرة ويدعم طلب الملاذات؛ والعكس عند انخفاضها.";
  }else if(payroll){
   gold=higher?"negative":"positive";nasdaq="neutral";
   reason="قوة الوظائف قد ترفع توقعات العوائد فتضغط على الذهب؛ أثرها على ناسداك مختلط ويعتمد على العوائد والنمو.";
  }else if(growth){
   gold=higher?"negative":"positive";nasdaq=higher?"positive":"negative";
   reason="تحسن النمو المتوقع قد يدعم الأسهم ويزيد ضغط العوائد على الذهب؛ والضعف قد يعكس هذه القراءة.";
  }else{
   return {
    gold:{direction:"neutral",label:"غير محدد",reason:"نوع المؤشر لا يسمح باستنتاج اتجاه موثوق من مقارنة التوقع بالسابق."},
    nasdaq:{direction:"neutral",label:"غير محدد",reason:"نوع المؤشر لا يسمح باستنتاج اتجاه موثوق من مقارنة التوقع بالسابق."}
   };
  }
  const make=(direction)=>({direction,label:direction==="positive"?"إيجابي محتمل":direction==="negative"?"سلبي محتمل":"مختلط",reason});
  return {gold:make(gold),nasdaq:make(nasdaq)};
 }
 function eventTimeLabel(event){
  const raw=event.time||event.datetime||event.date||event.releaseDate;
  if(!raw)return "الوقت غير محدد";
  const date=new Date(raw);
  if(!Number.isFinite(date.getTime()))return "موعد غير متاح";
  const dateText=new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn",{calendar:"gregory",timeZone:"Asia/Riyadh",weekday:"short",day:"numeric",month:"short"}).format(date);
  const mode=String(event.timeMode||"").toLowerCase();
  if(["date","notime","tentative"].includes(mode))return dateText+" · الوقت غير مؤكد";
  return dateText+" · "+new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn",{calendar:"gregory",timeZone:"Asia/Riyadh",hour:"2-digit",minute:"2-digit",hour12:true}).format(date)+" الرياض";
 }
 function eventChip(asset,label,bias){
  const direction=["positive","negative","neutral"].includes(bias.direction)?bias.direction:"neutral";
  const symbol=direction==="positive"?"↑":direction==="negative"?"↓":"↔";
  const chip=el("span","news-bias is-"+direction+(direction==="neutral"?"":" is-blinking"),label+" "+symbol+" "+bias.label);
  chip.title=bias.reason||"تقدير مشروط بمقارنة التوقع مع القراءة السابقة";
  chip.setAttribute("aria-label",label+": "+bias.label+". "+chip.title);
  return chip;
 }
 function makeEventCard(event){
  const card=el("article","news-item upcoming-event-item");
  const top=el("div","news-item-meta");
  const impact=String(event.importance||event.impact||"").toLowerCase();
  const impactText=({high:"تأثير مرتفع",medium:"تأثير متوسط",low:"تأثير منخفض"})[impact]||"الأهمية غير محددة";
  top.append(el("span","news-category",String(event.countryCode||event.country||"US")+" · USD"));
  top.append(el("span","news-impact "+(impact==="high"?"is-high":impact==="medium"?"is-medium":"is-low"),impactText));
  const title=el("strong","news-item-title",String(event.name||event.event||"إصدار اقتصادي"));
  const time=el("div","upcoming-event-time","◷ "+eventTimeLabel(event));
  const values=el("div","upcoming-event-values");
  [["السابق",event.previous],["المتوقع",event.forecast]].forEach(([label,value])=>{
   const item=el("span","upcoming-event-value");
   item.append(el("small","",label),el("b","",value===null||value===undefined||value===""?"—":String(value)+(event.unit==="percent"?"%":"")));
   values.append(item);
  });
  const sentiment=expectedBias(event);
  const biases=el("div","news-sentiment");
  biases.append(eventChip("gold","الذهب",sentiment.gold),eventChip("nasdaq","ناسداك",sentiment.nasdaq));
  card.append(top,title,time,values,biases);
  return card;
 }
 function renderUpcomingEvents(){
  const host=$("upcomingEventsFeed");
  if(!host)return;
  host.replaceChildren();
  const now=Date.now();
  const items=eventState.items.filter(item=>{
   const raw=item.time||item.datetime||item.date||item.releaseDate;
   const date=new Date(raw);
   return !Number.isFinite(date.getTime())||date.getTime()>=now;
  }).slice(0,24);
  if(!items.length){
   host.append(el("div","news-empty",eventState.error||"لا توجد إصدارات قادمة متاحة حالياً."));
   return;
  }
  items.forEach(item=>host.append(makeEventCard(item)));
  const stamp=$("upcomingEventsUpdated");
  if(stamp)stamp.textContent=eventState.updatedAt?"تحديث "+dateLabel(eventState.updatedAt):"";
 }
 async function loadUpcomingEvents(){
  if(eventState.loading)return;
  eventState.loading=true;eventState.error="";
  const host=$("upcomingEventsFeed");
  if(host)host.replaceChildren(el("div","news-empty","جارٍ تحميل جدول الإصدارات..."));
  try{
   const response=await fetch("https://biquote.io/api/calendar/upcoming?limit=40&countries=US&importance=medium",{headers:{Accept:"application/json"},cache:"no-store"});
   if(!response.ok)throw new Error("Calendar provider returned "+response.status);
   const data=await response.json();
   eventState.items=Array.isArray(data)?data:(Array.isArray(data.events)?data.events:[]);
   eventState.updatedAt=new Date().toISOString();
   if(!eventState.items.length)eventState.error="لم يعرض المصدر إصدارات أمريكية قادمة حالياً.";
  }catch(error){
   console.error("MALEK TRD economic calendar:",error);
   eventState.error="تعذر تحميل جدول الأخبار القادمة. حاول التحديث لاحقاً.";
  }finally{
   eventState.loading=false;renderUpcomingEvents();
  }
 }

 document.addEventListener("click",event=>{
  const filter=event.target.closest("[data-news-filter]");
  if(filter){state.filter=filter.dataset.newsFilter;render();}
  const refresh=event.target.closest("[data-news-refresh]");
  if(refresh){loadMarketNews({force:true});loadUpcomingEvents();}
 });
 document.addEventListener("DOMContentLoaded",()=>{loadMarketNews();loadUpcomingEvents();},{once:true});
 window.loadMarketNews=loadMarketNews;
})();
