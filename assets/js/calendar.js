/* MALEK TRD — interactive trading calendar */
(function(){
  const $cal=id=>document.getElementById(id);
  let calendarAnchor=new Date();
  let calendarMode="gregorian";
  let selectedCalendarDate=null;
  let calendarBound=false;
  const riyadhParts=value=>{
    const date=new Date(value);
    if(Number.isNaN(date.getTime()))return null;
    const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
    const get=type=>Number(parts.find(p=>p.type===type)?.value);
    return {year:get("year"),month:get("month"),day:get("day"),key:get("year")+"-"+String(get("month")).padStart(2,"0")+"-"+String(get("day")).padStart(2,"0")};
  };
  const dayKey=(year,month,day)=>year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
  const money=value=>{
    const currency=window.displayCurrency||"USD";
    try{return new Intl.NumberFormat(document.documentElement.lang==="en"?"en-US":"ar-SA-u-nu-latn",{style:"currency",currency,maximumFractionDigits:2,signDisplay:"always"}).format(value)}
    catch(_){return (value>=0?"+":"")+value.toFixed(2)+" "+currency}
  };
  const words=(ar,en)=>document.documentElement.lang==="en"?en:ar;
  const tradeDate=t=>t.closed_at||t.opened_at||t.created_at;
  function calendarRows(){
    const market=$cal("calendarMarketFilter")?.value||"all";
    const source=typeof window.dashboardScopedTradeRows==="function"?window.dashboardScopedTradeRows():(trades||[]);
    return getClosedTrades(source).filter(t=>market==="all"||String(t.symbol||"").toUpperCase()===market);
  }
  function hijriParts(date){
    const parts=new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura-nu-latn",{year:"numeric",month:"numeric",day:"numeric"}).formatToParts(date);
    const val=type=>Number(parts.find(p=>p.type===type)?.value);
    return {year:val("year"),month:val("month"),day:val("day")};
  }
  function hijriMonthName(date){
    return new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US":"ar-SA-u-ca-islamic-umalqura-nu-latn",{calendar:"islamic-umalqura",month:"long",year:"numeric"}).format(date);
  }
  function monthStart(){
    const d=new Date(calendarAnchor);d.setHours(12,0,0,0);
    if(calendarMode==="gregorian")return new Date(d.getFullYear(),d.getMonth(),1,12);
    for(let i=0;i<40;i++){const p=hijriParts(d);if(p.day===1)return d;d.setDate(d.getDate()-1)}
    return d;
  }
  function monthDays(start){
    const out=[];const firstKey=calendarMode==="gregorian"?start.getFullYear()+"-"+start.getMonth():hijriParts(start).year+"-"+hijriParts(start).month;
    for(let i=0;i<32;i++){
      const d=new Date(start);d.setDate(start.getDate()+i);
      const p=calendarMode==="gregorian"?{year:d.getFullYear(),month:d.getMonth()+1,day:d.getDate()}:hijriParts(d);
      const key=calendarMode==="gregorian"?p.year+"-"+(p.month-1):p.year+"-"+p.month;
      if(i>0&&key!==firstKey)break;
      out.push({date:d,day:p.day,greg:riyaDateFromLocal(d)});
    }
    return out;
  }
  function riyaDateFromLocal(d){
    return dayKey(d.getFullYear(),d.getMonth()+1,d.getDate());
  }
  function shiftMonth(direction){
    const start=monthStart();
    if(calendarMode==="gregorian")calendarAnchor=new Date(start.getFullYear(),start.getMonth()+direction,15,12);
    else{
      const target=new Date(start);target.setDate(start.getDate()+direction*29);
      const current=hijriParts(start);
      for(let i=0;i<4;i++){const p=hijriParts(target);if(p.year!==current.year||p.month!==current.month)break;target.setDate(target.getDate()+direction)}
      calendarAnchor=target;
    }
    renderTradingCalendar();
  }
  function renderTradingCalendar(){
    const host=$cal("calendarDays");if(!host)return;
    const rows=calendarRows();
    const byDay=new Map();
    rows.forEach(t=>{
      const parts=riyadhParts(tradeDate(t));if(!parts)return;
      if(!byDay.has(parts.key))byDay.set(parts.key,[]);
      byDay.get(parts.key).push(t);
    });
    const start=monthStart(),days=monthDays(start);
    const offset=calendarMode==="gregorian"?new Date(start.getFullYear(),start.getMonth(),1).getDay():new Date(start.getFullYear(),start.getMonth(),start.getDate()).getDay();
    const label=$cal("calendarMonthLabel");
    label.textContent=calendarMode==="gregorian"
      ?new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US-u-ca-gregory-nu-latn":"ar-SA-u-ca-gregory-nu-latn",{calendar:"gregory",month:"long",year:"numeric"}).format(start)
      :hijriMonthName(start);
    $cal("calendarPrev").setAttribute("aria-label",words("الشهر السابق","Previous month"));
    $cal("calendarNext").setAttribute("aria-label",words("الشهر التالي","Next month"));
    const today=riyadhParts(new Date())?.key;
    host.innerHTML="";
    for(let i=0;i<offset;i++){const blank=document.createElement("div");blank.className="tz-day is-empty";blank.setAttribute("aria-hidden","true");host.appendChild(blank)}
    let monthTotal=0,monthWins=0,monthCount=0,best=null;
    days.forEach(item=>{
      const key=item.greg,dayTrades=byDay.get(key)||[];
      const pnl=dayTrades.reduce((s,t)=>s+(Number(t.profit_loss)||0),0);
      const wins=dayTrades.filter(t=>Number(t.profit_loss)>0).length;
      monthTotal+=pnl;monthCount+=dayTrades.length;monthWins+=wins;
      if(dayTrades.length&&(!best||pnl>best.pnl))best={pnl,day:item.day};
      const button=document.createElement("button");button.type="button";button.className="tz-day";
      if(dayTrades.length)button.classList.add(pnl>0?"profit":pnl<0?"loss":"flat");
      if(key===today)button.classList.add("is-today");
      if(key===selectedCalendarDate)button.classList.add("is-selected");
      button.setAttribute("aria-label",key+" · "+dayTrades.length+" "+words("صفقة","trades")+" · "+money(pnl));
      const number=document.createElement("span");number.className="tz-day-number";number.textContent=String(item.day);button.appendChild(number);
      if(dayTrades.length){
        const value=document.createElement("span");value.className="tz-day-pnl";value.textContent=(pnl>0?"+":"")+pnl.toFixed(2);button.appendChild(value);
        const count=document.createElement("span");count.className="tz-day-count";count.textContent=dayTrades.length+" "+words("صفقة","trades");button.appendChild(count);
      }
      button.addEventListener("click",()=>{selectedCalendarDate=key;renderTradingCalendar();renderCalendarDetail(key,byDay.get(key)||[])});
      host.appendChild(button);
    });
    $cal("calendarMonthPnl").textContent=money(monthTotal);
    $cal("calendarMonthPnl").className=monthTotal>0?"positive":monthTotal<0?"negative":"neutral";
    $cal("calendarMonthTrades").textContent=String(monthCount);
    $cal("calendarMonthWinRate").textContent=monthCount?(monthWins/monthCount*100).toFixed(1)+"%":"—";
    $cal("calendarBestDay").textContent=best?words("يوم ","Day ")+best.day+" · "+money(best.pnl):"—";
    if(selectedCalendarDate&&byDay.has(selectedCalendarDate))renderCalendarDetail(selectedCalendarDate,byDay.get(selectedCalendarDate));
    else if(!selectedCalendarDate||!days.some(d=>d.greg===selectedCalendarDate)){
      selectedCalendarDate=today;renderCalendarDetail(today,byDay.get(today)||[]);
    }
  }
  function renderCalendarDetail(key,rows){
    const date=$cal("calendarSelectedDate"),pnlEl=$cal("calendarSelectedPnl"),host=$cal("calendarSelectedTrades");
    if(!date||!host)return;
    const d=new Date(key+"T12:00:00");
    date.textContent=new Intl.DateTimeFormat(document.documentElement.lang==="en"?"en-US-u-ca-gregory-nu-latn":"ar-SA-u-ca-gregory-nu-latn",{calendar:"gregory",dateStyle:"full",timeZone:"Asia/Riyadh"}).format(d);
    const pnl=rows.reduce((s,t)=>s+(Number(t.profit_loss)||0),0);
    pnlEl.textContent=money(pnl);pnlEl.className=pnl>0?"positive":pnl<0?"negative":"neutral";
    $cal("calendarSelectedCount").textContent=rows.length;
    $cal("calendarSelectedWins").textContent=rows.filter(t=>Number(t.profit_loss)>0).length;
    $cal("calendarSelectedLosses").textContent=rows.filter(t=>Number(t.profit_loss)<0).length;
    host.innerHTML="";
    if(!rows.length){const p=document.createElement("p");p.className="calendar-empty-state";p.textContent=words("لا توجد صفقات مغلقة في هذا اليوم.","No closed trades on this day.");host.appendChild(p);return}
    rows.slice().sort((a,b)=>new Date(tradeDate(a))-new Date(tradeDate(b))).forEach(t=>{
      const row=document.createElement("div");row.className="calendar-trade-row";
      const main=document.createElement("div");main.className="calendar-trade-main";
      const symbol=document.createElement("strong");symbol.textContent=t.symbol||"—";
      const meta=document.createElement("span");meta.textContent=(t.direction||"—")+" · "+(t.trading_session||words("جلسة غير محددة","Session not set"));
      main.append(symbol,meta);
      const result=document.createElement("b");const value=Number(t.profit_loss)||0;result.textContent=money(value);result.className=value>0?"positive":value<0?"negative":"neutral";
      row.append(main,result);host.appendChild(row);
    });
  }
  function bindCalendar(){
    if(calendarBound)return;calendarBound=true;
    $cal("calendarPrev")?.addEventListener("click",()=>shiftMonth(-1));
    $cal("calendarNext")?.addEventListener("click",()=>shiftMonth(1));
    $cal("calendarToday")?.addEventListener("click",()=>{calendarAnchor=new Date();selectedCalendarDate=riyadhParts(new Date())?.key;renderTradingCalendar()});
    $cal("calendarMarketFilter")?.addEventListener("change",()=>{selectedCalendarDate=null;renderTradingCalendar()});
    [["calendarGregorian","gregorian"],["calendarHijri","hijri"]].forEach(([id,mode])=>$cal(id)?.addEventListener("click",()=>{
      calendarMode=mode;
      $cal("calendarGregorian").classList.toggle("is-active",mode==="gregorian");
      $cal("calendarHijri").classList.toggle("is-active",mode==="hijri");
      $cal("calendarGregorian").setAttribute("aria-pressed",String(mode==="gregorian"));
      $cal("calendarHijri").setAttribute("aria-pressed",String(mode==="hijri"));
      selectedCalendarDate=null;renderTradingCalendar();
    }));
    document.addEventListener("app-language-change",()=>renderTradingCalendar());
  }
  window.renderTradingCalendar=function(){bindCalendar();renderTradingCalendar()};
  document.addEventListener("DOMContentLoaded",()=>{bindCalendar();renderTradingCalendar()},{once:true});
})();