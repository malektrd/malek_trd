"use strict";

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHANNEL_ID;
  if (!token || !chatId) {
    return res.status(500).json({ ok: false, error: "Telegram environment variables are missing" });
  }

  try {
    const response = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: "✅ MALEK TRD | اختبار اتصال\nتم التأكد من اتصال البوت بالقناة بنجاح. هذه رسالة اختبار وليست توصية تداول."
      })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      return res.status(502).json({ ok: false, error: "Telegram rejected the test message", details: result.description || "Unknown Telegram API error" });
    }
    return res.status(200).json({ ok: true, message: "Test message sent", message_id: result.result.message_id });
  } catch (error) {
    return res.status(502).json({ ok: false, error: "Telegram request failed" });
  }
};
