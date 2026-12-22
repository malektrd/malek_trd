(function initMarketTicker(){
  const container=document.querySelector("#marketTicker .tradingview-widget-container__widget");
  if(!container || container.dataset.loaded==="true") return;
  container.dataset.loaded="true";
  const script=document.createElement("script");
  script.src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js";
  script.async=true;
  script.innerHTML=JSON.stringify({
    symbols:[
      {proName:"OANDA:XAUUSD",title:document.documentElement.lang==="en"?"Gold":"الذهب"},
      {proName:"CAPITALCOM:NAS100",title:"NASDAQ 100"},
      {proName:"CAPITALCOM:DXY",title:document.documentElement.lang==="en"?"Dollar Index":"مؤشر الدولار"},
      {proName:"OANDA:XAGUSD",title:document.documentElement.lang==="en"?"Silver":"الفضة"},
      {proName:"FX:EURUSD",title:"EUR/USD"},
      {proName:"TVC:USOIL",title:document.documentElement.lang==="en"?"WTI Oil":"النفط WTI"}
    ],
    showSymbolLogo:true,
    colorTheme:"dark",
    isTransparent:true,
    displayMode:"adaptive",
    locale:document.documentElement.lang==="en"?"en":"ar"
  });
  container.appendChild(script);
  document.addEventListener("app-language-change", event => {
    const nextLocale=event.detail?.language==="en"?"en":"ar";
    if(container.dataset.locale===nextLocale) return;
    container.dataset.locale=nextLocale;
    container.replaceChildren();
    const nextScript=document.createElement("script");
    nextScript.src=script.src;
    nextScript.async=true;
    nextScript.innerHTML=JSON.stringify({
      symbols:[
        {proName:"OANDA:XAUUSD",title:nextLocale==="en"?"Gold":"الذهب"},
        {proName:"CAPITALCOM:NAS100",title:"NASDAQ 100"},
        {proName:"CAPITALCOM:DXY",title:nextLocale==="en"?"Dollar Index":"مؤشر الدولار"},
        {proName:"OANDA:XAGUSD",title:nextLocale==="en"?"Silver":"الفضة"},
        {proName:"FX:EURUSD",title:"EUR/USD"},
        {proName:"TVC:USOIL",title:nextLocale==="en"?"WTI Oil":"النفط WTI"}
      ],showSymbolLogo:true,colorTheme:"dark",isTransparent:true,displayMode:"adaptive",locale:nextLocale
    });
    container.appendChild(nextScript);
  });
  container.dataset.locale=document.documentElement.lang==="en"?"en":"ar";
})();
