
module.exports = async function handler(req, res) {
  // السماح بطلبات POST فقط
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (!supabaseUrl || !supabaseKey || !openaiKey) {
      return res.status(500).json({
        error: "Server configuration is incomplete"
      });
    }

    // التحقق من جلسة المستخدم
    const authHeader = req.headers.authorization || "";
    const accessToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : "";

    if (!accessToken) {
      return res.status(401).json({
        error: "Please sign in first"
      });
    }

    const authResponse = await fetch(
      `${supabaseUrl}/auth/v1/user`,
      {
        method: "GET",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    if (!authResponse.ok) {
      return res.status(401).json({
        error: "Invalid or expired session"
      });
    }

    const user = await authResponse.json();

    if (!user || !user.id) {
      return res.status(401).json({
        error: "User verification failed"
      });
    }

    // التحقق من رسالة المستخدم
    const message =
      typeof req.body?.message === "string"
        ? req.body.message.trim()
        : "";

    if (!message) {
      return res.status(400).json({
        error: "Please enter a message"
      });
    }

    if (message.length > 4000) {
      return res.status(400).json({
        error: "Message is too long"
      });
    }

    // إرسال الطلب إلى OpenAI
    const aiResponse = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "gpt-6.2-astra",
          instructions: `
You are MALEK AI, the intelligent trading assistant
inside the MALEK TRD platform.

Your role:
- Help traders understand trading concepts.
- Explain ICT, liquidity, MSS, displacement and FVG.
- Help users understand risk management.
- Explain trading performance and trading psychology.
- Communicate clearly and professionally.
- Reply in the same language used by the user.
- Never claim to have access to account data or trades
  unless that data is explicitly provided in the conversation.
- Never promise profits or guaranteed trading results.
- Explain uncertainty when discussing market scenarios.
          `,
          input: message,
          max_output_tokens: 1000
        })
      }
    );

    const aiData = await aiResponse.json();

    if (!aiResponse.ok) {
      console.error("OpenAI API error:", aiData);

      return res.status(502).json({
        error: "AI service is temporarily unavailable"
      });
    }

    // استخراج نص إجابة الذكاء الاصطناعي
    const answer = (aiData.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(part => part.type === "output_text")
      .map(part => part.text)
      .join("\n")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "The AI returned an empty response"
      });
    }

    return res.status(200).json({
      answer: answer
    });

  } catch (error) {
    console.error("MALEK AI error:", error);

    return res.status(500).json({
      error: "An unexpected server error occurred"
    });
  }
};
