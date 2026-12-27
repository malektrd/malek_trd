#property strict
#property version "1.01"
#property description "MALEK TRD read-only MT5 synchronizer. No trade operations."
input string PairingToken="";
input string ApiUrl="https://malektrd-git-feature-mt5-readonly-account-sync-malek-trd.vercel.app/api/mt5-sync";
input int SyncIntervalSeconds=60;
input int HistoryDays=30;
datetime lastSync=0;
int timerInterval=60;

string Q(string value) {
   StringReplace(value,"\\","\\\\");
   StringReplace(value,"\"","\\\"");
   StringReplace(value,"\r","\\r");
   StringReplace(value,"\n","\\n");
   StringReplace(value,"\t","\\t");
   return value;
}

// MT5 history timestamps are broker-server time. Convert using the current
// server/GMT offset so the API receives an actual UTC ISO timestamp.
string IsoUTC(datetime serverTime) {
   datetime utcTime=serverTime-(TimeCurrent()-TimeGMT());
   MqlDateTime d; TimeToStruct(utcTime,d);
   return StringFormat("%04d-%02d-%02dT%02d:%02d:%02d.000Z",d.year,d.mon,d.day,d.hour,d.min,d.sec);
}

string Deals() {
   string out="[";
   bool first=true;
   if(!HistorySelect(TimeCurrent()-HistoryDays*86400,TimeCurrent())) return "[]";
   int total=HistoryDealsTotal();
   int sent=0;
   // The current API accepts at most 100 deals per request. Send the newest 100 first.
   for(int i=total-1;i>=0 && sent<100;i--) {
      ulong ticket=HistoryDealGetTicket(i);
      if(!ticket) continue;
      long entry=HistoryDealGetInteger(ticket,DEAL_ENTRY);
      long type=HistoryDealGetInteger(ticket,DEAL_TYPE);
      if((entry!=DEAL_ENTRY_OUT && entry!=DEAL_ENTRY_OUT_BY && entry!=DEAL_ENTRY_INOUT) ||
         (type!=DEAL_TYPE_BUY && type!=DEAL_TYPE_SELL)) continue;
      double exitPrice=HistoryDealGetDouble(ticket,DEAL_PRICE), entryPrice=exitPrice;
      ulong positionId=(ulong)HistoryDealGetInteger(ticket,DEAL_POSITION_ID);
      for(int j=0;j<total;j++) {
         ulong candidate=HistoryDealGetTicket(j);
         if(candidate && HistoryDealGetInteger(candidate,DEAL_POSITION_ID)==(long)positionId &&
            HistoryDealGetInteger(candidate,DEAL_ENTRY)==DEAL_ENTRY_IN) {
            entryPrice=HistoryDealGetDouble(candidate,DEAL_PRICE); break;
         }
      }
      if(!first) out+=",";
      first=false;
      sent++;
      out+=StringFormat("{\"ticket\":\"%I64u\",\"symbol\":\"%s\",\"direction\":\"%s\",\"entry_price\":%.8f,\"exit_price\":%.8f,\"volume\":%.4f,\"profit_loss\":%.2f,\"commission\":%.2f,\"swap\":%.2f,\"closed_at\":\"%s\"}",
         ticket,Q(HistoryDealGetString(ticket,DEAL_SYMBOL)),type==DEAL_TYPE_SELL?"buy":"sell",
         entryPrice,exitPrice,HistoryDealGetDouble(ticket,DEAL_VOLUME),HistoryDealGetDouble(ticket,DEAL_PROFIT),
         HistoryDealGetDouble(ticket,DEAL_COMMISSION),HistoryDealGetDouble(ticket,DEAL_SWAP),
         IsoUTC((datetime)HistoryDealGetInteger(ticket,DEAL_TIME)));
   }
   return out+"]";
}

string Positions() {
   string out="[";
   bool first=true;
   for(int i=0;i<PositionsTotal();i++) {
      ulong ticket=PositionGetTicket(i); if(!ticket) continue;
      if(!first) out+=",";
      first=false;
      out+=StringFormat("{\"ticket\":\"%I64u\",\"symbol\":\"%s\",\"volume\":%.4f}",
         ticket,Q(PositionGetString(POSITION_SYMBOL)),PositionGetDouble(POSITION_VOLUME));
   }
   return out+"]";
}

void Sync() {
   if(StringLen(PairingToken)<20) { Comment("MALEK TRD: configure pairing token."); return; }
   string login=StringFormat("%I64d",AccountInfoInteger(ACCOUNT_LOGIN));
   string masked="****"+StringSubstr(login,MathMax(0,StringLen(login)-4));
   string body=StringFormat("{\"balance\":%.2f,\"equity\":%.2f,\"margin\":%.2f,\"free_margin\":%.2f,\"margin_level\":%.2f,\"currency\":\"%s\",\"server\":\"%s\",\"login_masked\":\"%s\",\"positions\":%s,\"deals\":%s}",
      AccountInfoDouble(ACCOUNT_BALANCE),AccountInfoDouble(ACCOUNT_EQUITY),AccountInfoDouble(ACCOUNT_MARGIN),
      AccountInfoDouble(ACCOUNT_MARGIN_FREE),AccountInfoDouble(ACCOUNT_MARGIN_LEVEL),
      Q(AccountInfoString(ACCOUNT_CURRENCY)),Q(AccountInfoString(ACCOUNT_SERVER)),masked,Positions(),Deals());

   char data[],result[];
   int bytes=StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
   if(bytes>0 && data[bytes-1]==0) ArrayResize(data,bytes-1);
   string requestHeaders="Content-Type: application/json\r\nX-Malek-Device-Token: "+PairingToken+"\r\n",responseHeaders;
   ResetLastError();
   int code=WebRequest("POST",ApiUrl,requestHeaders,10000,data,result,responseHeaders);
   if(code==200) {
      lastSync=TimeCurrent();
      Comment("MALEK TRD read-only sync OK: ",TimeToString(lastSync,TIME_DATE|TIME_SECONDS));
   } else {
      Comment("MALEK TRD sync HTTP ",code," error ",GetLastError(),". Allow API URL in MT5.");
   }
}

int OnInit() {
   timerInterval=(SyncIntervalSeconds<30?30:SyncIntervalSeconds);
   EventSetTimer(timerInterval); Sync(); return INIT_SUCCEEDED;
}
void OnTimer() { Sync(); }
void OnDeinit(const int reason) { EventKillTimer(); Comment(""); }
void OnTick() {}
