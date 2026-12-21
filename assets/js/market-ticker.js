(function initMarketTicker(){
  const container=document.querySelector("#marketTicker .tradingview-widget-container__widget");
  if(!container || container.dataset.loaded==="true") return;
  container.dataset.loaded="true";
  const script=document.createElement("script");
  script.src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js";
  script.async=true;
  script.innerHTML=JSON.stringify({
    symbols:[
      {proName:"OANDA:XAUUSD",title:"الذهب"},
      {proName:"CAPITALCOM:NAS100",title:"NASDAQ 100"},
      {proName:"CAPITALCOM:DXY",title:"مؤشر الدولار"},
      {proName:"OANDA:XAGUSD",title:"الفضة"},
      {proName:"FX:EURUSD",title:"EUR/USD"},
      {proName:"TVC:USOIL",title:"النفط WTI"}
    ],
    showSymbolLogo:true,
    colorTheme:"dark",
    isTransparent:true,
    displayMode:"adaptive",
    locale:"ar"
  });
  container.appendChild(script);
})();
