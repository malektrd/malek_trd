"use strict";
module.exports = async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).json({ok:false}); }
  const token=process.env.TELEGRAM_BOT_TOKEN, chatId=process.env.TELEGRAM_CHANNEL_ID;
  if(!token||!chatId) return res.status(500).json({ok:false,error:"Missing Telegram configuration"});
  try {
    const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chatId,text:"✅ MALEK TRD | اختبار الاتصال\nتم إرسال هذه الرسالة للتأكد من ربط البوت بالقناة بنجاح. ليست توصية تداول."})});
    const j=await r.json();
    if(!r.ok||!j.ok) return res.status(502).json({ok:false,error:j.description||"Telegram rejected request"});
    return res.status(200).json({ok:true,message:"Test message sent",message_id:j.result.message_id});
  } catch(e) { return res.status(502).json({ok:false,error:"Telegram request failed"}); }
};