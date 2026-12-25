"use strict";

const BT_DB_NAME = "malektrd-manual-backtest";
const BT_DB_VERSION = 1;
let btDbPromise = null;
let manualBt = null;
let manualBtBound = false;
let manualBtBusy = false;
let manualBtTimer = null;
let btProfessionalChart = null;
let btProfessionalSeries = null;
let btProfessionalChartKey = "";
let btChartResizeObserver = null;
let btParquetModulePromise = null;
const btRemoteDayCache = new Map();

function btEnglish(){return document.documentElement.lang==="en"}
function btText(ar,en){return btEnglish()?en:ar}
function btStatus(message,kind="info"){
  const host=document.getElementById("btStatus");
  if(!host)return;
  host.textContent=message||"";
  host.className="bt-status"+(kind==="error"?" is-error":kind==="success"?" is-success":"");
}
function btRequest(request){
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error("Storage request failed"));
  });
}
function btOpenDb(){
  if(btDbPromise)return btDbPromise;
  btDbPromise=new Promise((resolve,reject)=>{
    if(!window.indexedDB){reject(new Error("Local browser storage is unavailable"));return}
    const request=indexedDB.open(BT_DB_NAME,BT_DB_VERSION);
    request.onupgradeneeded=()=>{
      const database=request.result;
      if(!database.objectStoreNames.contains("sessions"))database.createObjectStore("sessions",{keyPath:"userId"});
      if(!database.objectStoreNames.contains("sources"))database.createObjectStore("sources",{keyPath:"userId"});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error||new Error("Could not open local storage"));
  });
  return btDbPromise;
}
async function btStoreGet(store,key){
  const database=await btOpenDb();
  return btRequest(database.transaction(store,"readonly").objectStore(store).get(key));
}
async function btStorePut(store,value){
  const database=await btOpenDb();
  const tx=database.transaction(store,"readwrite");
  tx.objectStore(store).put(value);
  return new Promise((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onerror=()=>reject(tx.error||new Error("Could not save the backtest session"));
    tx.onabort=()=>reject(tx.error||new Error("Saving the backtest session was cancelled"));
  });
}
async function btStoreDelete(store,key){
  const database=await btOpenDb();
  const tx=database.transaction(store,"readwrite");
  tx.objectStore(store).delete(key);
  return new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error||new Error("Could not clear local data"));
  });
}
function btSplitCsvLine(line,delimiter){
  const fields=[];let current="",quoted=false;
  for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(ch==='"'&&line[i+1]==='"'&&quoted){current+='"';i++;continue}
    if(ch==='"'){quoted=!quoted;continue}
    if(ch===delimiter&&!quoted){fields.push(current.trim());current="";continue}
    current+=ch;
  }
  fields.push(current.trim());
  return fields;
}
function btColumnKey(value){
  return String(value||"").replace(/^\uFEFF/,"").trim().toLowerCase().replace(/[\s_\-./()\[\]]/g,"");
}
function btParsePrice(value,delimiter){
  let text=String(value??"").trim();
  if(delimiter===";"&&text.includes(",")&&!text.includes("."))text=text.replace(",",".");
  else text=text.replace(/,/g,"");
  const number=Number(text);
  return Number.isFinite(number)?number:NaN;
}
function btTimestamp(value,dateValue,timeValue){
  let text=String(value||"").trim();
  if(!text&&dateValue)text=String(dateValue).trim()+(timeValue?" "+String(timeValue).trim():"");
  if(/^\d{10,13}$/.test(text)){
    const number=Number(text);
    return text.length===10?number*1000:number;
  }
  const time=Date.parse(text);
  return Number.isFinite(time)?time:NaN;
}
function btParseCsv(text){
  const lines=String(text||"").replace(/^\uFEFF/,"").split(/\r?\n/).filter(line=>line.trim());
  if(lines.length<2)throw new Error(btText("الملف لا يحتوي على صفوف بيانات كافية.","The file does not contain enough data rows."));
  if(lines.length>500001)throw new Error(btText("الملف يتجاوز الحد الأقصى البالغ 500,000 شمعة.","The file exceeds the 500,000 candle limit."));
  const delimiter=(lines[0].match(/;/g)||[]).length>(lines[0].match(/,/g)||[]).length?";":",";
  const headers=btSplitCsvLine(lines[0],delimiter).map(btColumnKey);
  const find=aliases=>headers.findIndex(h=>aliases.includes(h));
  const iTime=find(["datetime","timestamp","time","date","utc","التاريخ","الوقت","تاريخ"]);
  const iDate=find(["date","التاريخ","تاريخ"]);
  const iClock=find(["time","الوقت"]);
  const iOpen=find(["open","o","افتتاح","الافتتاح"]);
  const iHigh=find(["high","h","اعلى","الأعلى","اعلىسعر","الأعلىسعر"]);
  const iLow=find(["low","l","ادنى","الأدنى","ادنىسعر","الأدنىسعر"]);
  const iClose=find(["close","c","اغلاق","الإغلاق","الاغلاق"]);
  if([iTime,iOpen,iHigh,iLow,iClose].some(i=>i<0))throw new Error(btText("تعذّر العثور على أعمدة الوقت وOHLC. استخدم datetime, open, high, low, close.","Could not find time and OHLC columns. Use datetime, open, high, low, close."));
  const bars=[];let invalid=0,duplicates=0,previous=-Infinity;
  for(let lineNo=1;lineNo<lines.length;lineNo++){
    const row=btSplitCsvLine(lines[lineNo],delimiter);
    const rawTime=iDate>=0&&iClock>=0?String(row[iDate]||"")+" "+String(row[iClock]||""):row[iTime];
    const stamp=btTimestamp(rawTime,iDate>=0?row[iDate]:"",iClock>=0?row[iClock]:"");
    const open=btParsePrice(row[iOpen],delimiter),high=btParsePrice(row[iHigh],delimiter),low=btParsePrice(row[iLow],delimiter),close=btParsePrice(row[iClose],delimiter);
    if(!Number.isFinite(stamp)||![open,high,low,close].every(Number.isFinite)){invalid++;continue}
    if(high<Math.max(open,close,low)||low>Math.min(open,close,high))throw new Error(btText("قيم OHLC غير متسقة في الصف ","Invalid OHLC values on row ")+(lineNo+1)+".");
    if(stamp===previous){duplicates++;continue}
    if(stamp<previous)throw new Error(btText("الشموع ليست بترتيب زمني تصاعدي. رتّب الملف من الأقدم إلى الأحدث.","Candles are not in ascending time order. Sort the file oldest to newest."));
    bars.push({time:stamp,open,high,low,close});
    previous=stamp;
  }
  if(bars.length<2)throw new Error(btText("لم يعثر الملف على شمعتين صالحتين على الأقل.","The file must contain at least two valid candles."));
  return {bars,invalid,duplicates};
}
function btDateLabel(stamp,options={}){
  const date=new Date(stamp);
  if(!Number.isFinite(date.getTime()))return "—";
  return new Intl.DateTimeFormat(btEnglish()?"en-US":"ar-SA-u-nu-latn",{dateStyle:options.dateStyle||"medium",timeStyle:options.timeStyle||"short",timeZone:"UTC"}).format(date)+" UTC";
}
function btGetCurrentBar(){return manualBt?.bars?.[manualBt.cursor]||null}
function btClosedTrades(){return (manualBt?.trades||[]).filter(trade=>trade.status==="closed")}
function btNet(){return btClosedTrades().reduce((sum,trade)=>sum+Number(trade.pnl||0),0)}
function btEquity(){return Number(manualBt?.capital||0)+btNet()}
function btDrawdown(){
  let balance=Number(manualBt?.capital||0),peak=balance,max=0;
  btClosedTrades().slice().sort((a,b)=>(a.exitTime||0)-(b.exitTime||0)).forEach(trade=>{
    balance+=Number(trade.pnl||0);peak=Math.max(peak,balance);max=Math.max(max,peak-balance);
  });
  return max;
}
function btCurrency(value){
  const amount=Number(value);
  return Number.isFinite(amount)?new Intl.NumberFormat(btEnglish()?"en-US":"ar-SA-u-nu-latn",{maximumFractionDigits:2}).format(amount):"—";
}
function btSave(){
  if(!manualBt?.userId)return Promise.resolve();
  const record={userId:manualBt.userId,fileName:manualBt.fileName,symbol:manualBt.symbol,capital:manualBt.capital,cursor:manualBt.cursor,startIndex:manualBt.startIndex,sourceType:manualBt.sourceType||"csv",marketDate:manualBt.marketDate||"",timeframe:manualBt.timeframe||1,trades:manualBt.trades,updatedAt:Date.now()};
  return btStorePut("sessions",record).catch(error=>btStatus(btText("تعذر حفظ الجلسة على هذا المتصفح: ","Could not save this session in this browser: ")+(error.message||"") ,"error"));
}
function btSaveSource(file){
  if(!manualBt?.userId)return Promise.resolve();
  return btStorePut("sources",{userId:manualBt.userId,fileName:file.name,file,lastModified:file.lastModified,updatedAt:Date.now()});
}
function btSetDisabled(disabled){
  ["btStart","btApplyStart","btNext","btPlay","btSpeed","btSide","btEntry","btQuantity","btStop","btTarget","btFee","btOpen","btExport","btQuickBuy","btQuickSell"].forEach(id=>{const el=document.getElementById(id);if(el)el.disabled=disabled});
}
function btSetLanguage(){
  const root=document.getElementById("page-backtest");
  if(!root)return;
  root.querySelectorAll("[data-bt-en]").forEach(element=>{
    element.textContent=btEnglish()?element.dataset.btEn:element.dataset.btAr;
  });
  const file=document.getElementById("btFile");
  if(file)file.setAttribute("aria-label",btText("رفع ملف بيانات OHLC بصيغة CSV","Upload an OHLC CSV data file"));
  if(manualBt)btRender();
}
function btBind(){
  if(manualBtBound)return;
  manualBtBound=true;
  document.addEventListener("app-language-change",btSetLanguage);
  document.getElementById("btFile").addEventListener("change",btHandleFile);
  document.getElementById("btLoadMarketData").addEventListener("click",btLoadMarketData);
  document.getElementById("btMarket").addEventListener("change",()=>{document.getElementById("btSymbol").value=document.getElementById("btMarket").value==="USTECH"?"USTECH":"XAUUSD";btUpdateMarketDateRange()});
  document.getElementById("btTimeframe").addEventListener("change",btChangeTimeframe);
  document.getElementById("btSide").addEventListener("change",btSyncEntryQuote);
  document.getElementById("btNext").addEventListener("click",()=>btAdvance());
  document.getElementById("btPlay").addEventListener("click",btTogglePlayback);
  document.getElementById("btSpeed").addEventListener("change",()=>{if(manualBtTimer){clearInterval(manualBtTimer);manualBtTimer=null;btStartPlayback()}});
  document.getElementById("btOpen").addEventListener("click",btOpenTrade);
  document.getElementById("btQuickBuy").addEventListener("click",()=>btQuickTrade("long"));
  document.getElementById("btQuickSell").addEventListener("click",()=>btQuickTrade("short"));
  document.getElementById("btApplyStart").addEventListener("click",btApplyStart);
  document.getElementById("btExport").addEventListener("click",btExportCsv);
  document.getElementById("btNewSession").addEventListener("click",btNewSession);
  document.getElementById("btSymbol").addEventListener("change",()=>{if(manualBt){manualBt.symbol=document.getElementById("btSymbol").value.trim()||"XAUUSD";btSave()}});
  document.getElementById("btCapital").addEventListener("change",()=>{if(manualBt){const value=Number(document.getElementById("btCapital").value);if(Number.isFinite(value)&&value>0){manualBt.capital=value;btSave();btRender()}}});
}
async function btLoadBundledSample(){
  const response=await fetch("/assets/data/xauusd_1m_sample.csv.gz.b64",{cache:"force-cache"});
  if(!response.ok)throw new Error(btText("تعذّر تحميل عينة البيانات المدمجة.","Could not load the bundled sample."));
  if(typeof DecompressionStream==="undefined")throw new Error(btText("المتصفح لا يدعم تجهيز العينة المدمجة. حدّث المتصفح.","This browser cannot unpack the bundled sample. Please update it."));
  const encoded=(await response.text()).trim();
  const compressed=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  const csv=await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return new File([csv],"XAUUSD_1m_sample.csv",{type:"text/csv"});
}
async function initializeManualBacktest(){
  btBind();
  if(manualBt?.loaded){btRender();return}
  btStatus(btText("جارٍ تجهيز مساحة الري بلاي...","Preparing your replay workspace..."));
  try{
    const {data,error}=await db.auth.getSession();
    const userId=data?.session?.user?.id;
    if(error||!userId)throw new Error(btText("يلزم تسجيل الدخول لاستخدام محاكي الري بلاي.","Sign in to use the replay workspace."));
    const saved=await btStoreGet("sessions",userId);
    const source=await btStoreGet("sources",userId);
    manualBt={userId,loaded:true,bars:[],ticks:[],fileName:"",symbol:saved?.symbol||"XAUUSD",capital:Number(saved?.capital)||10000,cursor:0,startIndex:0,trades:Array.isArray(saved?.trades)?saved.trades:[],sourceType:saved?.sourceType||"ticks",marketDate:saved?.marketDate||"",timeframe:Number(saved?.timeframe)||1};
    if(source?.file){
      const parsed=btParseCsv(await source.file.text());
      manualBt.bars=parsed.bars;manualBt.fileName=source.fileName||"";
      manualBt.cursor=Math.min(Math.max(0,Number(saved?.cursor)||0),manualBt.bars.length-1);
      manualBt.startIndex=Math.min(Math.max(0,Number(saved?.startIndex)||0),manualBt.bars.length-1);
      manualBt.sourceType="csv";
    }
    document.getElementById("btMarket").value=manualBt.symbol==="USTECH"?"USTECH":"XAUUSD";
    document.getElementById("btMarketDate").value=manualBt.marketDate||"2025-06-02";btUpdateMarketDateRange();
    document.getElementById("btTimeframe").value=String(manualBt.timeframe||1);
    document.getElementById("btSymbol").value=manualBt.symbol;
    btStatus(source?.file?btText("استُعيد ملف CSV من هذا المتصفح.","Restored your CSV from this browser."):btText("اختر السوق والتاريخ ثم حمّل بيانات اليوم لبدء الري بلاي.","Choose a market and date, then load that day to begin replay."),source?.file?"success":"info");
    btRender();
    if(!source?.file&&saved?.sourceType==="ticks"&&saved?.marketDate)await btLoadMarketData();
  }catch(error){btStatus(error?.message||btText("تعذّر تهيئة الري بلاي.","Could not initialize replay."),"error");btSetDisabled(true)}
}
function btUpdateMarketDateRange(){
  const market=document.getElementById("btMarket")?.value||"XAUUSD",date=document.getElementById("btMarketDate");
  if(!date)return;
  date.min=market==="USTECH"?"2021-05-25":"2021-05-24";
  date.max="2026-05-24";
  if(date.value&&((date.min&&date.value<date.min)||(date.max&&date.value>date.max)))date.value="2025-06-02";
}
function btCurrentQuote(){
  if(!manualBt?.ticks?.length||!manualBt?.bars?.length)return null;
  const bar=manualBt.bars[manualBt.cursor],index=Number(bar?.tickEnd);
  const tick=manualBt.ticks[index];
  return tick?{...tick,mid:(tick.bid+tick.ask)/2}:null;
}
function btSetLoadProgress(value,label){
  const host=document.getElementById("btLoadProgress"),bar=host?.querySelector("progress"),text=host?.querySelector("span");
  if(!host||!bar||!text)return;
  host.hidden=false;bar.value=Math.max(0,Math.min(100,value));text.textContent=label||Math.round(bar.value)+"%";
}
function btBuildTickBars(ticks,minutes){
  const duration=Number(minutes)*60000,bars=[];
  ticks.forEach((tick,index)=>{
    const time=Math.floor(tick.time/duration)*duration,mid=(tick.bid+tick.ask)/2;
    let bar=bars.at(-1);
    if(!bar||bar.time!==time){bar={time,open:mid,high:mid,low:mid,close:mid,tickStart:index,tickEnd:index};bars.push(bar)}
    else{bar.high=Math.max(bar.high,mid);bar.low=Math.min(bar.low,mid);bar.close=mid;bar.tickEnd=index}
  });
  return bars;
}
async function btGetParquetModule(){
  if(!btParquetModulePromise)btParquetModulePromise=import("https://cdn.jsdelivr.net/npm/hyparquet@1.35.3/src/hyparquet.min.js");
  return btParquetModulePromise;
}
async function btLoadMarketData(){
  if(!manualBt?.userId)return;
  const market=document.getElementById("btMarket").value;
  const date=document.getElementById("btMarketDate").value;
  const timeframe=Number(document.getElementById("btTimeframe").value)||1;
  if(!date){btStatus(btText("اختر تاريخًا صالحًا.","Choose a valid date."),"error");return}
  const restoring=manualBt.sourceType==="ticks"&&manualBt.marketDate===date&&manualBt.symbol===market;const priorTrades=restoring?(manualBt.trades||[]):[];const priorCursor=restoring?Number(manualBt.cursor)||0:0;if(manualBt.trades?.length&&!restoring&&!confirm(btText("تحميل جلسة أخرى سيمسح سجل الصفقات الحالي. متابعة؟","Loading another replay day will clear the current trade journal. Continue?")))return;
  const cacheKey=market+"|"+date;
  const button=document.getElementById("btLoadMarketData");
  button.disabled=true;btSetLoadProgress(2,btText("الاتصال بمصدر البيانات...","Connecting to data source..."));
  manualBtBusy=true;
  try{
    let ticks=btRemoteDayCache.get(cacheKey);
    if(!ticks){
      const repo=market==="USTECH"?"CarlosSilva1/ustech-ticks":"CarlosSilva1/xauusd-ticks";
      const [year,month]=date.split("-");
      // List only the selected month folder. A recursive listing from the repository
      // root is capped at 1,000 entries and can omit older months entirely.
      const folder="year="+year+"/month="+month;
      const api="https://huggingface.co/api/datasets/"+repo+"/tree/main/"+folder+"?recursive=true&expand=false&limit=1000";
      const listing=await fetch(api,{headers:{Accept:"application/json"},cache:"no-cache"});
      if(!listing.ok)throw new Error("HF_LIST_"+listing.status);
      const entries=await listing.json();
      if(!Array.isArray(entries))throw new Error("HF_BAD_INDEX");
      const files=entries.filter(item=>item.type==="file"&&item.path?.endsWith(".parquet")).sort((a,b)=>a.path.localeCompare(b.path));
      if(!files.length)throw new Error("NO_PARQUET_PARTS");
      const parquet=await btGetParquetModule();
      const wantedDay=Date.parse(date+"T00:00:00Z"),nextDay=wantedDay+86400000,rows=[];
      for(let fileIndex=0;fileIndex<files.length;fileIndex++){
        const item=files[fileIndex],path=item.path.split("/").map(encodeURIComponent).join("/");
        const url="https://huggingface.co/datasets/"+repo+"/resolve/main/"+path;
        const remote=await parquet.asyncBufferFromUrl({url,byteLength:Number(item.size)||undefined});
        const part=await parquet.parquetReadObjects({file:remote,columns:["timestamp","bid_price","ask_price"]});
        for(const row of part){
          let stamp=row.timestamp instanceof Date?row.timestamp.getTime():Number(row.timestamp);
          if(!Number.isFinite(stamp))continue;
          if(stamp>=wantedDay&&stamp<nextDay){
            const bid=Number(row.bid_price),ask=Number(row.ask_price);
            if(Number.isFinite(bid)&&Number.isFinite(ask)&&bid>0&&ask>=bid)rows.push({time:stamp,bid,ask});
          }
        }
        btSetLoadProgress(10+70*((fileIndex+1)/files.length),btText("قراءة جزء "+(fileIndex+1)+" من "+files.length,"Reading part "+(fileIndex+1)+" of "+files.length));
      }
      rows.sort((a,b)=>a.time-b.time);
      if(rows.length<2)throw new Error("NO_TICKS_FOR_DATE");
      ticks=rows;btRemoteDayCache.set(cacheKey,ticks);
    }
    const bars=btBuildTickBars(ticks,timeframe);
    if(bars.length<2)throw new Error("TOO_FEW_BARS");
    manualBt={...manualBt,bars,ticks,fileName:market+" · "+date+" · "+ticks.length.toLocaleString()+" ticks",symbol:market==="USTECH"?"USTECH":"XAUUSD",timeframe,marketDate:date,sourceType:"ticks",cursor:Math.min(priorCursor,bars.length-1),startIndex:0,trades:priorTrades};
    document.getElementById("btSymbol").value=manualBt.symbol;
    const start=document.getElementById("btStart");
    start.min=date;start.max=date;start.value=date;
    document.getElementById("btEntry").value=btCurrency((ticks[0].bid+ticks[0].ask)/2);
    btSetLoadProgress(100,btEnglish()?ticks.length.toLocaleString()+" bid/ask ticks ready":"تم تجهيز "+ticks.length.toLocaleString("ar-SA-u-nu-latn")+" تيك Bid/Ask");
    await btSave();btRender();
    btStatus(btText("تم تحميل جلسة اليوم. التنفيذ يتحقق من تسلسل أسعار Bid/Ask المخفي حتى وقت الري بلاي.","Replay day loaded. Order fills follow the hidden bid/ask tick sequence up to replay time."),"success");
  }catch(error){
    const messages={HF_LIST_401:btText("مصدر البيانات يتطلب صلاحية وصول.","The data source requires access authorization."),HF_LIST_403:btText("مصدر البيانات رفض الطلب. حاول لاحقًا.","The data source rejected the request. Try again later."),HF_LIST_404:btText("لم يُعثر على مجلد بيانات هذا الشهر في المصدر.","The selected month's data folder was not found."),HF_LIST_429:btText("طلبات كثيرة على مصدر البيانات. انتظر قليلًا ثم أعد المحاولة.","The data source is rate-limiting requests. Wait briefly and retry."),HF_BAD_INDEX:btText("أعاد مصدر البيانات فهرسًا غير صالح.","The data source returned an invalid index."),NO_PARQUET_PARTS:btText("لا توجد ملفات لهذا الشهر في المصدر.","No data files were listed for this month."),NO_TICKS_FOR_DATE:btText("لا توجد تيكات متاحة في التاريخ المختار.","No ticks are available for that date."),TOO_FEW_BARS:btText("البيانات لا تكوّن شموعًا كافية.","Not enough data to build candles.")};
    btStatus(messages[error?.message]||btText("تعذر تحميل بيانات التيك. تحقق من الاتصال ثم أعد المحاولة.","Could not load tick data. Check your connection and try again."),"error");
    document.getElementById("btLoadProgress").hidden=true;
  }finally{manualBtBusy=false;button.disabled=false}
}
function btChangeTimeframe(){
  if(!manualBt?.ticks?.length)return;
  if(manualBt.trades?.length&&!confirm(btText("تغيير الإطار يعيد الجلسة إلى بدايتها ويمسح صفقاتها. متابعة؟","Changing timeframe restarts the replay and clears its trades. Continue?"))){document.getElementById("btTimeframe").value=String(manualBt.timeframe||1);return}
  manualBt.timeframe=Number(document.getElementById("btTimeframe").value)||1;
  manualBt.bars=btBuildTickBars(manualBt.ticks,manualBt.timeframe);manualBt.cursor=0;manualBt.startIndex=0;manualBt.trades=[];
  btSave();btRender();
}
function btCheckTick(tick){
  manualBt.trades.filter(trade=>trade.status==="open").forEach(trade=>{
    const isLong=trade.side==="long",exitPrice=isLong?tick.bid:tick.ask;
    const stop=trade.stop===null?false:(isLong?exitPrice<=trade.stop:exitPrice>=trade.stop);
    const target=trade.target===null?false:(isLong?exitPrice>=trade.target:exitPrice<=trade.target);
    if(!stop&&!target)return;
    const reason=stop?btText("وقف الخسارة حسب تيك السعر","Stop loss on bid/ask tick"):btText("الهدف حسب تيك السعر","Target on bid/ask tick");
    btTradeResult(trade,tick,reason,exitPrice);
  });
}
function btSyncEntryQuote(){
  const quote=btCurrentQuote();if(!quote)return;
  const side=document.getElementById("btSide").value;
  document.getElementById("btEntry").value=(side==="long"?quote.ask:quote.bid).toFixed(2);
}
function btRenderProfessionalChart(){
  const container=document.getElementById("btChart");
  if(!manualBt?.bars?.length){if(btProfessionalChart){btProfessionalChart.remove();btProfessionalChart=null;btProfessionalSeries=null;btProfessionalChartKey=""}container.replaceChildren(btBuildChart());return}
  if(!window.LightweightCharts){container.replaceChildren(btBuildChart());return}
  if(!btProfessionalChart||!container.querySelector("canvas")){
    container.replaceChildren();
    btProfessionalChart=LightweightCharts.createChart(container,{autoSize:true,layout:{background:{color:"#0b1220"},textColor:"#a9b5c8",fontFamily:"Inter,Arial,sans-serif"},grid:{vertLines:{color:"rgba(148,163,184,.08)"},horzLines:{color:"rgba(148,163,184,.08)"}},rightPriceScale:{borderColor:"rgba(148,163,184,.18)"},timeScale:{borderColor:"rgba(148,163,184,.18)",timeVisible:true,secondsVisible:false},crosshair:{mode:LightweightCharts.CrosshairMode.Normal}});
    btProfessionalSeries=btProfessionalChart.addCandlestickSeries({upColor:"#16c79a",downColor:"#ff647c",borderUpColor:"#16c79a",borderDownColor:"#ff647c",wickUpColor:"#16c79a",wickDownColor:"#ff647c"});btProfessionalChartKey="";
    if("ResizeObserver"in window){btChartResizeObserver=new ResizeObserver(()=>btProfessionalChart?.applyOptions({width:container.clientWidth,height:Math.max(380,container.clientHeight)}));btChartResizeObserver.observe(container)}
  }
  const visible=manualBt.bars.slice(Math.max(0,manualBt.cursor-299),manualBt.cursor+1).map(bar=>({time:Math.floor(bar.time/1000),open:bar.open,high:bar.high,low:bar.low,close:bar.close}));
  btProfessionalSeries.setData(visible);
  const chartKey=(manualBt.symbol||"")+"|"+(manualBt.marketDate||"")+"|"+(manualBt.timeframe||1);if(btProfessionalChartKey!==chartKey){btProfessionalChart.timeScale().fitContent();btProfessionalChartKey=chartKey}
  btProfessionalSeries.setMarkers((manualBt.trades||[]).filter(t=>t.entryTime&&t.entryIndex<=manualBt.cursor).map(t=>({time:Math.floor(t.entryTime/1000),position:t.side==="long"?"belowBar":"aboveBar",color:t.side==="long"?"#16c79a":"#ff647c",shape:t.side==="long"?"arrowUp":"arrowDown",text:t.status==="open"?btText("دخول","Entry"):btText("منتهي","Closed")})));
  btSyncTradeOverlay();
}
async function btHandleFile(event){
  const file=event.target.files?.[0];
  if(!file)return;
  if(file.size>40*1024*1024){btStatus(btText("حجم الملف أكبر من 40 ميغابايت.","The file is larger than 40 MB."),"error");event.target.value="";return}
  if(manualBt?.trades?.length&&!confirm(btText("رفع ملف جديد سيبدأ جلسة جديدة ويستبدل بيانات الجلسة الحالية المحفوظة في هذا المتصفح. هل تريد المتابعة؟","Uploading a new file starts a new session and replaces this browser's current saved session. Continue?"))){event.target.value="";return}
  btStatus(btText("جارٍ قراءة الشموع والتحقق منها...","Reading and validating candles..."));
  manualBtBusy=true;btSetDisabled(true);
  try{
    const parsed=btParseCsv(await file.text());
    const day=new Date(parsed.bars[Math.min(80,parsed.bars.length-1)].time).toISOString().slice(0,10);
    manualBt.bars=parsed.bars;manualBt.ticks=[];manualBt.sourceType="csv";manualBt.fileName=file.name;manualBt.symbol=document.getElementById("btSymbol").value.trim()||"XAUUSD";manualBt.cursor=Math.min(80,parsed.bars.length-1);manualBt.startIndex=manualBt.cursor;manualBt.capital=Number(document.getElementById("btCapital").value)||10000;manualBt.trades=[];
    const start=document.getElementById("btStart");start.min=new Date(parsed.bars[0].time).toISOString().slice(0,10);start.max=new Date(parsed.bars.at(-1).time).toISOString().slice(0,10);start.value=day;
    await btSaveSource(file);await btSave();
    btStatus(btEnglish()?parsed.bars.length.toLocaleString("en-US")+" candles validated. Bad rows: "+parsed.invalid+"; duplicate times: "+parsed.duplicates+".":"تم التحقق من "+parsed.bars.length.toLocaleString("ar-SA-u-nu-latn")+" شمعة. صفوف غير صالحة: "+parsed.invalid+"؛ طوابع مكررة: "+parsed.duplicates+".","success");
    btRender();
  }catch(error){btStatus(error?.message||btText("تعذّر قراءة الملف.","Could not read the file."),"error")}
  finally{manualBtBusy=false;btSetDisabled(!manualBt?.bars?.length)}
}
function btApplyStart(){
  if(!manualBt?.bars?.length)return;
  const value=document.getElementById("btStart").value;
  const stamp=Date.parse(value+"T00:00:00Z");
  if(!Number.isFinite(stamp)){btStatus(btText("اختر تاريخًا صالحًا ضمن مدى الملف.","Choose a valid date within the file's range."),"error");return}
  const index=manualBt.bars.findIndex(bar=>bar.time>=stamp);
  if(index<0){btStatus(btText("لا توجد شموع في هذا التاريخ أو بعده.","No candles exist on or after this date."),"error");return}
  if(manualBt.trades.length&&!confirm(btText("تغيير بداية الاختبار سيبدأ جلسة جديدة ويمسح صفقات الجلسة الحالية. هل تريد المتابعة؟","Changing the replay start begins a new session and clears its trades. Continue?")))return;
  manualBt.startIndex=index;manualBt.cursor=index;manualBt.trades=[];
  btSave();btRender();btStatus(btText("تم تطبيق نقطة البداية الجديدة.","New replay start applied."),"success");
}
function btTradeResult(trade,bar,reason,fillPrice){
  const direction=trade.side==="long"?1:-1;
  trade.exit=Number(fillPrice);
  trade.exitTime=bar.time;
  trade.exitIndex=manualBt.cursor;
  trade.exitReason=reason;
  trade.pnl=Number(((trade.exit-trade.entry)*direction*trade.quantity-trade.fee).toFixed(2));
  trade.status="closed";
}
function btCheckStops(bar){
  manualBt.trades.filter(trade=>trade.status==="open").forEach(trade=>{
    const isLong=trade.side==="long";
    const stop=trade.stop===null?false:(isLong?bar.low<=trade.stop:bar.high>=trade.stop);
    const target=trade.target===null?false:(isLong?bar.high>=trade.target:bar.low<=trade.target);
    if(!stop&&!target)return;
    let price,reason;
    if(stop&&target){price=trade.stop;reason=btText("وقف أولًا (لُمس الوقف والهدف داخل الشمعة)","Stop first (both stop and target touched in one candle)")}
    else if(stop){const gapped=isLong?bar.open<=trade.stop:bar.open>=trade.stop;price=gapped?bar.open:trade.stop;reason=btText("وقف الخسارة","Stop loss")}
    else {const gapped=isLong?bar.open>=trade.target:bar.open<=trade.target;price=gapped?bar.open:trade.target;reason=btText("الهدف","Target")}
    btTradeResult(trade,bar,reason,price);
  });
}
function btAdvance(){
  if(!manualBt?.bars?.length||manualBtBusy)return;
  if(manualBt.cursor>=manualBt.bars.length-1){btStopPlayback();btStatus(btText("وصلت إلى نهاية بيانات الجلسة.","You reached the end of this replay day."));return}
  const nextIndex=manualBt.cursor+1,nextBar=manualBt.bars[nextIndex];
  if(manualBt.ticks?.length){
    const previous=manualBt.bars[manualBt.cursor];
    const first=Math.max(0,Number(previous.tickEnd)+1),last=Number(nextBar.tickEnd);
    for(let i=first;i<=last;i++){const tick=manualBt.ticks[i];if(tick)btCheckTick(tick)}
  }else btCheckStops(nextBar);
  manualBt.cursor=nextIndex;
  btSave();btRender();
}
function btTogglePlayback(){
  if(manualBtTimer)btStopPlayback();else btStartPlayback();
}
function btStartPlayback(){
  if(!manualBt?.bars?.length)return;
  if(manualBt.cursor>=manualBt.bars.length-1){btStatus(btText("وصلت إلى نهاية البيانات.","You reached the end of the data."));return}
  const speed=Number(document.getElementById("btSpeed").value)||1;
  manualBtTimer=setInterval(()=>{
    if(!manualBt||manualBt.cursor>=manualBt.bars.length-1){btStopPlayback();return}
    manualBt.cursor++;
    btCheckStops(manualBt.bars[manualBt.cursor]);
    btRender();
    if(manualBt.cursor%10===0)btSave();
  },Math.max(80,1000/speed));
  btRender();
}
function btStopPlayback(){
  if(manualBtTimer){clearInterval(manualBtTimer);manualBtTimer=null}
  const play=document.getElementById("btPlay");
  if(play)play.textContent=btText("▶ تشغيل","▶ Play");
}
function btQuickTrade(side){
  if(!manualBt?.bars?.length)return;
  document.getElementById("btSide").value=side;
  btSyncEntryQuote();
  const entry=Number(document.getElementById("btEntry").value);
  const recent=manualBt.bars.slice(Math.max(0,manualBt.cursor-13),manualBt.cursor+1);
  const atr=recent.reduce((sum,candle)=>sum+Math.max(candle.high-candle.low,Math.abs(candle.high-(candle.close||entry)),Math.abs(candle.low-(candle.close||entry))),0)/Math.max(1,recent.length);
  const distance=Math.max(atr,manualBt.symbol==="USTECH"?0.25:0.01);
  document.getElementById("btStop").value=(side==="long"?entry-distance:entry+distance).toFixed(2);
  document.getElementById("btTarget").value=(side==="long"?entry+distance*2:entry-distance*2).toFixed(2);
  btOpenTrade();
}
function btSyncTradeOverlay(){
  const host=document.getElementById("btTradeLines"),stage=document.querySelector(".bt-chart-stage");
  if(!host||!stage)return;
  host.replaceChildren();
  const trade=[...(manualBt?.trades||[])].reverse().find(item=>item.status==="open"&&item.entryIndex<=manualBt.cursor);
  if(!trade||!btProfessionalSeries)return;
  const levels=[{key:"entry",price:trade.entry,label:btText("الدخول","Entry"),kind:"entry"},{key:"stop",price:trade.stop,label:btText("وقف","Stop"),kind:"stop"},{key:"target",price:trade.target,label:btText("هدف","Target"),kind:"target"}];
  for(const level of levels){
    if(!Number.isFinite(Number(level.price)))continue;
    const y=btProfessionalSeries.priceToCoordinate(Number(level.price));
    if(y===null||!Number.isFinite(y))continue;
    const line=document.createElement("div");line.className="bt-trade-line is-"+level.kind;line.style.top=y+"px";
    const label=document.createElement("span");label.className="bt-trade-line-label";label.textContent=level.label+" · "+Number(level.price).toFixed(2);line.appendChild(label);
    if(level.kind!=="entry"){
      const handle=document.createElement("button");handle.type="button";handle.className="bt-trade-line-handle";handle.setAttribute("aria-label",btText("اسحب لتعديل "+level.label,"Drag to adjust "+level.label));
      handle.addEventListener("pointerdown",event=>{
        event.preventDefault();event.stopPropagation();handle.setPointerCapture(event.pointerId);
        const move=e=>{
          const rect=stage.getBoundingClientRect(),price=btProfessionalSeries?.coordinateToPrice(e.clientY-rect.top);
          if(!Number.isFinite(price))return;
          if(trade.side==="long"&&((level.key==="stop"&&price>=trade.entry)||(level.key==="target"&&price<=trade.entry)))return;
          if(trade.side==="short"&&((level.key==="stop"&&price<=trade.entry)||(level.key==="target"&&price>=trade.entry)))return;
          trade[level.key]=price;line.style.top=btProfessionalSeries.priceToCoordinate(price)+"px";label.textContent=level.label+" · "+price.toFixed(2);
          const input=document.getElementById(level.key==="stop"?"btStop":"btTarget");if(input)input.value=price.toFixed(2);
        };
        const done=()=>{handle.removeEventListener("pointermove",move);handle.removeEventListener("pointerup",done);handle.removeEventListener("pointercancel",done);btSave();btRender()};
        handle.addEventListener("pointermove",move);handle.addEventListener("pointerup",done);handle.addEventListener("pointercancel",done);
      });
      line.appendChild(handle);
    }
    host.appendChild(line);
  }
}
function btOpenTrade(){
  if(!manualBt?.bars?.length)return;
  const bar=btGetCurrentBar(),side=document.getElementById("btSide").value;
  const entry=Number(document.getElementById("btEntry").value),quantity=Number(document.getElementById("btQuantity").value);
  const stopText=document.getElementById("btStop").value,targetText=document.getElementById("btTarget").value,fee=Number(document.getElementById("btFee").value)||0;
  const stop=stopText===""?null:Number(stopText),target=targetText===""?null:Number(targetText);
  if(!Number.isFinite(entry)||entry<=0||!Number.isFinite(quantity)||quantity<=0||!Number.isFinite(fee)||fee<0){btStatus(btText("تحقق من سعر الدخول والحجم والتكلفة.","Check the entry price, size, and cost."),"error");return}
  if((stop!==null&&!Number.isFinite(stop))||(target!==null&&!Number.isFinite(target))){btStatus(btText("تحقق من الوقف والهدف.","Check the stop and target."),"error");return}
  if(side==="long"&&((stop!==null&&stop>=entry)||(target!==null&&target<=entry))){btStatus(btText("للشراء يجب أن يكون الوقف دون الدخول والهدف فوقه.","For a long, the stop must be below entry and the target above it."),"error");return}
  if(side==="short"&&((stop!==null&&stop<=entry)||(target!==null&&target>=entry))){btStatus(btText("للبيع يجب أن يكون الوقف فوق الدخول والهدف دونه.","For a short, the stop must be above entry and the target below it."),"error");return}
  const quote=btCurrentQuote();const fill=quote?(side==="long"?quote.ask:quote.bid):entry;manualBt.trades.push({id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random(),side,entry:fill,quantity,stop,target,fee,entryTime:quote?.time||bar.time,entryIndex:manualBt.cursor,status:"open"});
  document.getElementById("btStop").value="";document.getElementById("btTarget").value="";
  btSave();btRender();btStatus(btText("تم تسجيل صفقة محاكاة.","Replay trade recorded."),"success");
}
function btCloseTrade(id){
  const trade=manualBt?.trades?.find(item=>item.id===id&&item.status==="open");
  const bar=btGetCurrentBar();
  if(!trade||!bar)return;
  const quote=btCurrentQuote();const fill=quote?(trade.side==="long"?quote.bid:quote.ask):bar.close;btTradeResult(trade,quote||bar,btText("إغلاق يدوي","Manual close"),fill);
  btSave();btRender();btStatus(btText("تم إغلاق الصفقة على إغلاق الشمعة الظاهرة.","Trade closed at the visible candle's close."),"success");
}
function btRender(){
  const root=document.getElementById("page-backtest");
  if(!root)return;
  const loaded=Boolean(manualBt?.bars?.length);
  btSetDisabled(!loaded);
  if(!loaded){
    document.getElementById("btFileMeta").textContent=manualBt?.fileName||btText("اختر الأداة والتاريخ ثم حمّل بيانات جلسة الري بلاي.","Choose an instrument and date, then load replay data.");
    document.getElementById("btChart").innerHTML='<div class="bt-chart-empty">'+btText("اختر التاريخ وحمّل بيانات التيك لبدء الري بلاي.","Choose a date and load tick data to begin replay.")+"</div>";
    document.getElementById("btTradeRows").replaceChildren();
    document.getElementById("btOpenPositions").replaceChildren();
    document.getElementById("btTradeCount").textContent="0";document.getElementById("btWinRate").textContent="—";document.getElementById("btNet").textContent="—";document.getElementById("btDrawdown").textContent="—";
    return;
  }
  const bar=btGetCurrentBar();
  document.getElementById("btSymbol").value=manualBt.symbol;
  document.getElementById("btCapital").value=manualBt.capital;
  document.getElementById("btFileMeta").textContent=manualBt.fileName+" · "+manualBt.bars.length.toLocaleString()+" "+btText("شمعة","candles")+" · "+btDateLabel(manualBt.bars[0].time)+" — "+btDateLabel(manualBt.bars.at(-1).time);
  document.getElementById("btCurrentTime").textContent=btDateLabel(bar.time);
  document.getElementById("btCurrentPrice").textContent=btCurrency(btCurrentQuote()?.mid??bar.close);const quote=btCurrentQuote();document.getElementById("btSpread").textContent=quote?btCurrency(quote.ask-quote.bid):"—";
  document.getElementById("btEntry").value=(()=>{const q=btCurrentQuote();return(q?(document.getElementById("btSide").value==="long"?q.ask:q.bid):bar.close).toFixed(2)})();
  const progress=manualBt.bars.length>1?Math.round((manualBt.cursor/(manualBt.bars.length-1))*100):0;
  const progressBar=document.getElementById("btProgress");
  progressBar.value=progress;progressBar.textContent=progress+"%";
  document.getElementById("btProgressLabel").textContent=btEnglish()?progress+"% · "+(manualBt.cursor+1).toLocaleString()+" / "+manualBt.bars.length.toLocaleString():progress+"% · "+(manualBt.cursor+1).toLocaleString("ar-SA-u-nu-latn")+" / "+manualBt.bars.length.toLocaleString("ar-SA-u-nu-latn");
  document.getElementById("btPlay").textContent=manualBtTimer?btText("⏸ إيقاف","⏸ Pause"):btText("▶ تشغيل","▶ Play");
  btRenderProfessionalChart();
  btRenderOpenPositions();btRenderSummary();btRenderTrades();
}
function btBuildChart(){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 1000 430");svg.setAttribute("role","img");svg.setAttribute("aria-label",btText("رسم شموع تاريخية حتى الوقت الظاهر فقط","Historical candles visible up to the current replay time"));
  svg.classList.add("bt-candlestick-chart");
  const visible=manualBt.bars.slice(Math.max(0,manualBt.cursor-119),manualBt.cursor+1);
  if(!visible.length)return svg;
  const min=Math.min(...visible.map(x=>x.low)),max=Math.max(...visible.map(x=>x.high));
  const range=Math.max(max-min,0.00001),left=30,right=90,top=18,bottom=28,width=1000-left-right,height=430-top-bottom;
  const y=value=>top+(max-value)/range*height;
  const grid=document.createElementNS(svg.namespaceURI,"g");grid.setAttribute("class","bt-chart-grid");
  for(let i=0;i<=4;i++){const value=max-range*i/4,yy=y(value),line=document.createElementNS(svg.namespaceURI,"line"),label=document.createElementNS(svg.namespaceURI,"text");line.setAttribute("x1",left);line.setAttribute("x2",1000-right);line.setAttribute("y1",yy);line.setAttribute("y2",yy);label.setAttribute("x",1000-right+8);label.setAttribute("y",yy+4);label.textContent=btCurrency(value);grid.append(line,label)}
  svg.appendChild(grid);
  const step=width/visible.length,candleWidth=Math.max(2,Math.min(11,step*.58));
  visible.forEach((candle,index)=>{
    const x=left+step*index+step/2,up=candle.close>=candle.open,color=up?"#22c995":"#ff647c",wick=document.createElementNS(svg.namespaceURI,"line"),body=document.createElementNS(svg.namespaceURI,"rect");
    wick.setAttribute("x1",x);wick.setAttribute("x2",x);wick.setAttribute("y1",y(candle.high));wick.setAttribute("y2",y(candle.low));wick.setAttribute("stroke",color);wick.setAttribute("stroke-width","1.2");
    const bodyTop=y(Math.max(candle.open,candle.close)),bodyBottom=y(Math.min(candle.open,candle.close));
    body.setAttribute("x",x-candleWidth/2);body.setAttribute("y",bodyTop);body.setAttribute("width",candleWidth);body.setAttribute("height",Math.max(1,bodyBottom-bodyTop));body.setAttribute("fill",color);body.setAttribute("rx","1");
    svg.append(wick,body);
  });
  const current=document.createElementNS(svg.namespaceURI,"line");
  current.setAttribute("x1",left);current.setAttribute("x2",1000-right);current.setAttribute("y1",y(btGetCurrentBar().close));current.setAttribute("y2",y(btGetCurrentBar().close));current.setAttribute("class","bt-current-line");svg.appendChild(current);
  manualBt.trades.filter(t=>t.status==="open").forEach(trade=>{
    [[trade.entry,"bt-entry-line"],[trade.stop,"bt-stop-line"],[trade.target,"bt-target-line"]].forEach(([value,className])=>{
      if(value===null||!Number.isFinite(value)||value<min||value>max)return;
      const line=document.createElementNS(svg.namespaceURI,"line");line.setAttribute("x1",left);line.setAttribute("x2",1000-right);line.setAttribute("y1",y(value));line.setAttribute("y2",y(value));line.setAttribute("class",className);svg.appendChild(line);
    });
  });
  const start=document.createElementNS(svg.namespaceURI,"text"),end=document.createElementNS(svg.namespaceURI,"text");
  start.setAttribute("x",left);start.setAttribute("y",420);end.setAttribute("x",1000-right);end.setAttribute("y",420);start.textContent=btDateLabel(visible[0].time,{dateStyle:"short",timeStyle:"short"});end.textContent=btDateLabel(visible.at(-1).time,{dateStyle:"short",timeStyle:"short"});svg.append(start,end);
  return svg;
}
function btRenderOpenPositions(){
  const host=document.getElementById("btOpenPositions");host.replaceChildren();
  const open=manualBt.trades.filter(trade=>trade.status==="open");
  if(!open.length){const empty=document.createElement("p");empty.className="bt-muted";empty.textContent=btText("لا توجد صفقات مفتوحة.","No open positions.");host.appendChild(empty);return}
  const current=btGetCurrentBar(),quote=btCurrentQuote();
  open.forEach(trade=>{
    const row=document.createElement("article");row.className="bt-position";
    const details=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),button=document.createElement("button");
    const mark=quote?(trade.side==="long"?quote.bid:quote.ask):current.close;const unrealized=(mark-trade.entry)*(trade.side==="long"?1:-1)*trade.quantity-trade.fee;
    title.textContent=(trade.side==="long"?btText("شراء","Long"):btText("بيع","Short"))+" · "+btCurrency(trade.quantity)+" "+btText("وحدة","units");
    meta.textContent=btText("دخول ","Entry ")+btCurrency(trade.entry)+(trade.stop!==null?" · "+btText("وقف ","Stop ")+btCurrency(trade.stop):"")+(trade.target!==null?" · "+btText("هدف ","Target ")+btCurrency(trade.target):"")+" · "+btText("عائم ","Open P/L ")+btCurrency(unrealized);
    button.type="button";button.className="secondary";button.textContent=btText("إغلاق يدوي","Close manually");button.addEventListener("click",()=>btCloseTrade(trade.id));
    details.append(title,meta);row.append(details,button);host.appendChild(row);
  });
}
function btRenderSummary(){
  const closed=btClosedTrades(),wins=closed.filter(trade=>trade.pnl>0).length;
  document.getElementById("btTradeCount").textContent=closed.length.toLocaleString();
  document.getElementById("btWinRate").textContent=closed.length?(wins/closed.length*100).toFixed(1)+"%":"—";
  document.getElementById("btNet").textContent=btCurrency(btNet());
  document.getElementById("btDrawdown").textContent=btCurrency(btDrawdown());
  document.getElementById("btBalance").textContent=btCurrency(btEquity());
}
function btRenderTrades(){
  const host=document.getElementById("btTradeRows");host.replaceChildren();
  const rows=manualBt.trades.slice().reverse();
  if(!rows.length){const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=7;cell.className="bt-empty-cell";cell.textContent=btText("سجّل أول صفقة أثناء تحريك الشموع لتظهر هنا.","Record a trade during replay to see it here.");row.appendChild(cell);host.appendChild(row);return}
  rows.forEach(trade=>{
    const row=document.createElement("tr");
    const values=[btDateLabel(trade.entryTime),trade.side==="long"?btText("شراء","Long"):btText("بيع","Short"),btCurrency(trade.entry),trade.status==="closed"?btCurrency(trade.exit):btText("مفتوحة","Open"),btCurrency(trade.quantity),trade.status==="closed"?btCurrency(trade.pnl):"—",trade.status==="open"?btText("مفتوحة","Open"):trade.exitReason];
    values.forEach((value,index)=>{const cell=document.createElement("td");cell.textContent=value;if(index===5&&trade.status==="closed")cell.className=trade.pnl>0?"positive":trade.pnl<0?"negative":"neutral";row.appendChild(cell)});
    host.appendChild(row);
  });
}
function btExportCsv(){
  if(!manualBt?.trades?.length)return;
  const headers=["entry_time_utc","side","entry","exit_time_utc","exit","quantity_units","stop","target","pnl","status","exit_reason"];
  const escape=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
  const rows=manualBt.trades.map(t=>[new Date(t.entryTime).toISOString(),t.side,t.entry,t.exitTime?new Date(t.exitTime).toISOString():"",t.exit??"",t.quantity,t.stop??"",t.target??"",t.pnl??"",t.status,t.exitReason||""].map(escape).join(","));
  const blob=new Blob(["\uFEFF"+headers.join(",")+"\r\n"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),anchor=document.createElement("a");anchor.href=url;anchor.download="malektrd-manual-backtest.csv";anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function btNewSession(){
  if(manualBt?.trades?.length&&!confirm(btText("سيتم مسح صفقات هذه الجلسة المحفوظة في هذا المتصفح. هل تريد بدء جلسة جديدة؟","This clears the trades saved for this session in this browser. Start a new session?")))return;
  btStopPlayback();
  if(manualBt?.userId)await btStoreDelete("sessions",manualBt.userId);
  const firstIndex=manualBt?.sourceType==="ticks"?0:Math.min(80,Math.max(0,(manualBt?.bars?.length||1)-1));
  manualBt={...manualBt,cursor:firstIndex,startIndex:firstIndex,trades:[],loaded:true};
  document.getElementById("btFile").value="";
  const start=document.getElementById("btStart");
  if(manualBt.bars?.length)start.value=new Date(manualBt.bars[firstIndex].time).toISOString().slice(0,10);
  btStatus(btText("الجلسة الجديدة جاهزة باستخدام البيانات الحالية.","New session is ready with the current data."),"success");btRender();
}
document.addEventListener("DOMContentLoaded",()=>{if(document.getElementById("page-backtest"))btBind()},{once:true});
