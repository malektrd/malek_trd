"use strict";
(function(){
 const STORAGE_KEY="malektrd_advanced_journal_preview_v1";
 let initialized=false;
 const $j=id=>document.getElementById(id);
 const read=()=>{try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'{"days":[],"reviews":[]}')}catch(e){return {days:[],reviews:[]}}};
 const write=data=>localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
 const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
 function stats(data){
  const days=data.days.length, reviews=data.reviews.length;
  const avg=reviews? (data.reviews.reduce((n,r)=>n+Number(r.score),0)/reviews).toFixed(1):"—";
  $j("journalStats").innerHTML='<div class="journal-stat"><small>أيام موثّقة</small><strong>'+days+'</strong></div><div class="journal-stat"><small>مراجعات الصفقات</small><strong>'+reviews+'</strong></div><div class="journal-stat"><small>متوسط تقييم التنفيذ</small><strong>'+avg+'</strong><small>من 5</small></div>';
 }
 function render(data){
  stats(data);
  const days=[...data.days].sort((a,b)=>b.date.localeCompare(a.date));
  $j("dailyJournalList").innerHTML=days.length?days.map(d=>'<article class="journal-entry"><div class="journal-entry-top"><strong>'+esc(d.date)+'</strong><span>'+esc(d.bias||"دون انحياز")+'</span></div><p>'+esc(d.plan||"لم تُكتب خطة.")+'</p><small>'+esc(d.markets||"")+'</small><div class="journal-entry-actions"><button type="button" data-edit-day="'+esc(d.date)+'">فتح للتعديل</button><button type="button" class="journal-delete" data-delete-day="'+esc(d.date)+'">حذف</button></div></article>').join(""):'<div class="journal-empty">لا توجد أيام موثّقة بعد. ابدأ بخطة اليوم.</div>';
  const trades=typeof trades !== "undefined" ? trades : [];
  $j("journalTradeSelect").innerHTML='<option value="">اختر صفقة من السجل</option>'+trades.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.symbol)+' · '+esc(t.direction)+' · '+esc(t.opened_at||t.created_at||"")+'</option>').join("");
  $j("tradeReviewList").innerHTML=data.reviews.length?[...data.reviews].reverse().map(r=>'<article class="journal-entry"><div class="journal-entry-top"><strong>'+esc(r.symbol)+'</strong><span>التقييم '+esc(r.score)+'/5</span></div><p>'+esc(r.wins||"")+'</p><small>الالتزام: '+esc(r.adherence||"—")+'</small><p>'+esc(r.lesson||"")+'</p></article>').join(""):'<div class="journal-empty">لا توجد مراجعات حتى الآن.</div>';
 }
 function init(){
  if(initialized)return; initialized=true;
  $j("journalDate").value=today();
  document.querySelectorAll("[data-journal-tab]").forEach(btn=>btn.addEventListener("click",()=>{
   const daily=btn.dataset.journalTab==="daily";
   document.querySelectorAll("[data-journal-tab]").forEach(b=>b.classList.toggle("active",b===btn));
   $j("journalDaily").hidden=!daily;$j("journalReviews").hidden=daily;
  }));
  $j("dailyJournalForm").addEventListener("submit",e=>{
   e.preventDefault();const form=new FormData(e.currentTarget),data=read(),date=form.get("journalDate");
   const entry={date,markets:form.get("markets"),bias:form.get("bias"),mood:form.get("mood"),energy:form.get("energy"),plan:form.get("plan"),rules:form.get("rules"),reflection:form.get("reflection"),lesson:form.get("lesson")};
   data.days=data.days.filter(x=>x.date!==date);data.days.push(entry);write(data);render(data);
   $j("dailyJournalStatus").textContent="حُفظ السجل محلياً في وضع المعاينة.";
  });
  $j("tradeReviewForm").addEventListener("submit",e=>{
   e.preventDefault();const form=new FormData(e.currentTarget),trade=(typeof trades !== "undefined" ? trades : []).find(t=>String(t.id)===String(form.get("tradeId")));
   if(!trade){$j("tradeReviewStatus").textContent="اختر صفقة صحيحة من سجل الصفقات.";return;}
   const data=read();data.reviews.push({tradeId:String(trade.id),symbol:trade.symbol,score:form.get("score"),adherence:form.get("adherence"),wins:form.get("wins"),mistakes:form.get("mistakes"),lesson:form.get("lesson")});write(data);render(data);e.currentTarget.reset();$j("tradeReviewStatus").textContent="حُفظت المراجعة محلياً في وضع المعاينة.";
  });
  $j("dailyJournalList").addEventListener("click",e=>{
   const edit=e.target.closest("[data-edit-day]"),del=e.target.closest("[data-delete-day]"),data=read();
   if(del){write({...data,days:data.days.filter(d=>d.date!==del.dataset.deleteDay)});render(read());return;}
   if(edit){const d=data.days.find(x=>x.date===edit.dataset.editDay),form=$j("dailyJournalForm");Object.entries(d||{}).forEach(([k,v])=>{if(form.elements[k])form.elements[k].value=v});$j("dailyJournalStatus").textContent="تم تحميل السجل للتعديل.";}
  });
  render(read());
 }
 window.initTradingJournal=init;
})();