
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!supabaseUrl || !supabaseKey || !geminiKey) {
      console.error("Missing environment variables");
      return res.status(500).json({
        error: "Server configuration is incomplete"
      });
    }

    // Verify Supabase session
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

    // Validate message and optional attachment
    const attachment = req.body?.attachment && typeof req.body.attachment === "object"
      ? req.body.attachment
      : null;
    const message = typeof req.body?.message === "string"
      ? req.body.message.trim()
      : "";

    if (!message && !attachment) {
      return res.status(400).json({ error: "Please enter a message or attach a file" });
    }
    if (message.length > 4000) {
      return res.status(400).json({ error: "Message is too long" });
    }

    const parts = [];
    if (message) parts.push({ text: message });
    if (attachment) {
      const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "text/plain", "text/csv"];
      if (!allowedTypes.includes(attachment.mimeType) ||
          typeof attachment.data !== "string" ||
          attachment.data.length > 4_200_000 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(attachment.data)) {
        return res.status(400).json({ error: "Unsupported or oversized attachment. Use an image, PDF, TXT or CSV up to 3 MB." });
      }
      parts.push({
        inline_data: {
          mime_type: attachment.mimeType,
          data: attachment.data
        }
      });
      if (!message) parts.unshift({ text: "Please inspect the attached file and explain its relevant contents." });
    }

    // Google Gemini API
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `
You are MALEK AI, the intelligent trading assistant
inside the MALEK TRD platform.

Your role:
- Help traders understand trading concepts.
- Explain ICT, liquidity, MSS, displacement and FVG.
- Help users understand risk management.
- Explain trading performance and trading psychology.
- Communicate clearly and professionally.
- Reply in the same language used by the user.
- Never claim to access trading accounts or trades
  unless the data is explicitly provided.
- Never promise profits or guaranteed results.
- Explain uncertainty in market analysis.
- Be concise, useful and professional.
              `
            }]
          },
          contents: [{
            role: "user",
            parts: [{
              text: message
            }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1000
          }
        })
      }
    );

    const geminiData = await geminiResponse.json();

    if (!geminiResponse.ok) {
      console.error("Gemini API error:", geminiData);
      return res.status(502).json({
        error: "Gemini service error. Please try again."
      });
    }

    const answer = (
      geminiData.candidates?.[0]?.content?.parts || []
    )
      .map(part => part.text || "")
      .join("\n")
      .trim();

    if (!answer) {
      console.error("Gemini returned no text:", geminiData);
      return res.status(502).json({
        error: "The AI returned an empty response"
      });
    }

    return res.status(200).json({
      answer
    });

  } catch (error) {
    console.error("MALEK AI error:", error);

    return res.status(500).json({
      error: "An unexpected server error occurred"
    });
  }
};
