"use strict";

(function(){
 const state={articles:[],updatedAt:null,loading:false,lastFetch:0,filter:"all",error:""};
 const labels={
  all:"الكل",gold:"الذهب",nasdaq:"ناسداك",macro:"الدولار والاقتصاد",
  high:"عالي التأثير",medium:"متوسط التأثير",low:"متابعة"
 };
 const categoryLabels={gold:"الذهب",nasdaq:"ناسداك",macro:"الاقتصاد الأمريكي"};
 const impactLabels={high:"تأثير مرتفع",medium:"تأثير متوسط",low:"متابعة"};
 const impactClass={high:"is-high",medium:"is-medium",low:"is-low"};
 const $=id=>document.getElementById(id);

 function dateLabel(value){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return "وقت النشر غير متاح";
  return new Intl.DateTimeFormat("ar-SA",{timeZone:"Asia/Riyadh",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:true}).format(date)+" · الرياض";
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
   const chip=el("span","news-bias is-"+direction,label+" "+symbol+" "+view.label);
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
  card.append(top,sentimentRow,title,foot);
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
 function filteredArticles(){
  if(state.filter==="all")return state.articles;
  return state.articles.filter(item=>item.category===state.filter);
 }
 function render(){
  const dashboardList=$("dashboardNewsFeed");
  const fullList=$("marketNewsFeed");
  const updated=$("marketNewsUpdated");
  const status=$("marketNewsStatus");
  const articles=filteredArticles();
  if(dashboardList)renderList(dashboardList,state.articles.slice(0,4),true);
  if(fullList)renderList(fullList,articles,false);
  if(updated)updated.textContent=state.updatedAt?"آخر تحديث: "+dateLabel(state.updatedAt):"بانتظار التحديث";
  if(status)status.textContent=state.loading?"جارٍ تحديث الأخبار…":state.error?"تعذر تحديث المصدر":"مصادر الأخبار";
  document.querySelectorAll("[data-news-filter]").forEach(button=>{
   const active=button.dataset.newsFilter===state.filter;
   button.classList.toggle("is-active",active);
   button.setAttribute("aria-pressed",String(active));
  });
  const count=$("marketNewsCount");
  if(count)count.textContent=articles.length+" خبر";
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
 document.addEventListener("click",event=>{
  const filter=event.target.closest("[data-news-filter]");
  if(filter){state.filter=filter.dataset.newsFilter;render();}
  const refresh=event.target.closest("[data-news-refresh]");
  if(refresh){loadMarketNews({force:true});}
 });
 document.addEventListener("DOMContentLoaded",()=>{loadMarketNews();},{once:true});
 window.loadMarketNews=loadMarketNews;
})();
