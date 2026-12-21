
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  const contentLength = Number(req.headers["content-length"] || 0);
  if (contentLength > 100_000) {
    return res.status(413).json({ error: "Request is too large" });
  }

  const SUPABASE_URL =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const SUPABASE_KEY =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(500).json({
      error: "Server configuration is incomplete"
    });
  }

  try {
    // Verify the logged-in user's Supabase session
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        error: "Authentication required"
      });
    }

    const accessToken = authorization.slice(7);

    const authResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${accessToken}`
        },
        signal: AbortSignal.timeout(8000)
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

    // Validate the incoming trade
    const {
      account_id,
      symbol,
      direction,
      entry_price,
      exit_price,
      volume,
      profit_loss,
      closed_at
    } = req.body || {};

    const validUUID =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (
      typeof account_id !== "string" ||
      !validUUID.test(account_id) ||
      typeof symbol !== "string" ||
      !symbol.trim() ||
      symbol.trim().length > 32 ||
      !["buy", "sell"].includes(
        String(direction).toLowerCase()
      ) ||
      !Number.isFinite(Number(entry_price)) ||
      Number(entry_price) <= 0 ||
      !Number.isFinite(Number(exit_price)) ||
      Number(exit_price) <= 0 ||
      !Number.isFinite(Number(volume)) ||
      Number(volume) <= 0 ||
      !Number.isFinite(Number(profit_loss))
    ) {
      return res.status(400).json({
        error: "Invalid trade data"
      });
    }

    const trade = {
      user_id: user.id,
      account_id,
      symbol: symbol.trim().toUpperCase(),
      direction: String(direction).toLowerCase(),
      entry_price: Number(entry_price),
      exit_price: Number(exit_price),
      volume: Number(volume),
      profit_loss: Number(profit_loss),
      closed_at: closed_at || new Date().toISOString()
    };

    if (
      Number.isNaN(Date.parse(trade.closed_at))
    ) {
      return res.status(400).json({
        error: "Invalid closing date"
      });
    }

    // Insert using the user's own token.
    // Supabase RLS checks account ownership.
    const insertResponse = await fetch(
      `${SUPABASE_URL}/rest/v1/trades`,
      {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify(trade),
        signal: AbortSignal.timeout(8000)
      }
    );

    if (!insertResponse.ok) {
      console.error("MT5 trade insert failed:", insertResponse.status);
      return res.status(400).json({
        error: "تعذر حفظ الصفقة. تحقق من ملكية الحساب والبيانات ثم حاول مجدداً."
      });
    }

    const savedTrade = await insertResponse.json();

    return res.status(200).json({
      success: true,
      trade: savedTrade[0] || null
    });

  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    console.error("MT5 sync request failed:", error?.name || "UnknownError");
    return res.status(timedOut ? 504 : 500).json({
      error: timedOut ? "The request timed out. Please try again." : "Internal server error"
    });
  }
};
