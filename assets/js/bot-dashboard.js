"use strict";

// MALEK AI BOT dashboard — intentionally reports the bridge as unconfigured
// until the real v3.17 service API and server-side credentials are connected.
function loadBotDashboard(){
  const status = document.querySelector("#page-bot .bot-connection-pill");
  if(status){
    status.innerHTML = "<i></i> بانتظار ربط الخادم";
    status.setAttribute("aria-label","Bot bridge is not connected");
  }
}
