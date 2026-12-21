module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Reject unusually large JSON bodies before doing any paid work.
  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > 4_500_000) {
    return res.status(413).json({ error: "Request is too large" });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!supabaseUrl || !supabaseKey || !geminiKey) {
      console.error("MALEK AI configuration missing");
      return res.status(500).json({ error: "Server configuration is incomplete" });
    }

    // Verify the caller's Supabase access token.
    const authHeader = req.headers.authorization || "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!accessToken) {
      return res.status(401).json({ error: "Please sign in first" });
    }

    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${accessToken}`
      },
      signal: AbortSignal.timeout(8000)
    });

    if (!authResponse.ok) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }

    const user = await authResponse.json();
    if (!user || !user.id) {
      return res.status(401).json({ error: "User verification failed" });
    }

    const attachment = req.body?.attachment && typeof req.body.attachment === "object"
      ? req.body.attachment
      : null;
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";

    if (!message && !attachment) {
      return res.status(400).json({ error: "Please enter a message or attach a file" });
    }
    if (message.length > 4000) {
      return res.status(400).json({ error: "Message is too long" });
    }

    const parts = [];
    if (message) parts.push({ text: message });

    if (attachment) {
      const allowedTypes = [
        "image/jpeg", "image/png", "image/webp", "image/gif",
        "application/pdf", "text/plain", "text/csv"
      ];
      if (
        !allowedTypes.includes(attachment.mimeType) ||
        typeof attachment.data !== "string" ||
        attachment.data.length > 4_200_000 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(attachment.data)
      ) {
        return res.status(400).json({
          error: "Unsupported or oversized attachment. Use an image, PDF, TXT or CSV up to 3 MB."
        });
      }

      const decodedSize = Buffer.from(attachment.data, "base64").length;
      if (decodedSize > 3 * 1024 * 1024) {
        return res.status(400).json({
          error: "Attachment must be 3 MB or smaller."
        });
      }

      parts.push({
        inline_data: {
          mime_type: attachment.mimeType,
          data: attachment.data
        }
      });
      if (!message) {
        parts.unshift({ text: "Please inspect the attached file and explain its relevant contents." });
      }
    }

    // Atomic, server-side quota. The RPC derives the user from auth.uid(),
    // so clients cannot spend another user's quota or choose a user id.
    const quotaResponse = await fetch(
      `${supabaseUrl}/rest/v1/rpc/consume_ai_chat_quota`,
      {
        method: "POST",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: "{}",
        signal: AbortSignal.timeout(8000)
      }
    );

    if (!quotaResponse.ok) {
      console.error("MALEK AI quota check failed:", quotaResponse.status);
      return res.status(503).json({ error: "AI service is temporarily unavailable. Please try again shortly." });
    }

    const quota = await quotaResponse.json();
    if (!quota || quota.allowed !== true) {
      const retryAfter = Math.max(1, Math.min(86400, Number(quota?.retry_after_seconds) || 60));
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({
        error: "You have reached the MALEK AI usage limit. Please try again later."
      });
    }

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
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1000
          }
        }),
        signal: AbortSignal.timeout(25000)
      }
    );

    if (!geminiResponse.ok) {
      // Do not log provider response bodies: they may contain user content.
      console.error("Gemini API returned status:", geminiResponse.status);
      return res.status(502).json({ error: "Gemini service error. Please try again." });
    }

    const geminiData = await geminiResponse.json();
    const answer = (geminiData.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("\\n")
      .trim();

    if (!answer) {
      console.error("Gemini returned an empty response");
      return res.status(502).json({ error: "The AI returned an empty response" });
    }

    return res.status(200).json({ answer });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("MALEK AI request failed:", error?.name || "UnknownError");
    return res.status(timedOut ? 504 : 500).json({
      error: timedOut
        ? "The AI request timed out. Please try again."
        : "An unexpected server error occurred"
    });
  }
};
