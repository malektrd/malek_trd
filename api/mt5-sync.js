
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = process.env.MT5_WEBHOOK_SECRET;
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secret || !supabaseUrl || !serviceKey) {
    return res.status(500).json({
      error: "Server configuration is incomplete"
    });
  }

  if (req.headers["x-malek-api-key"] !== secret) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const {
    user_id,
    account_id,
    symbol,
    direction,
    entry_price,
    exit_price,
    volume,
    profit_loss,
    closed_at
  } = req.body || {};

  if (
    !user_id || !account_id || !symbol ||
    !["buy", "sell"].includes(String(direction).toLowerCase()) ||
    !Number.isFinite(Number(entry_price)) ||
    !Number.isFinite(Number(exit_price)) ||
    !Number.isFinite(Number(volume)) ||
    !Number.isFinite(Number(profit_loss))
  ) {
    return res.status(400).json({ error: "Invalid trade data" });
  }

  try {
    const accountResponse = await fetch(
      `${supabaseUrl}/rest/v1/trading_accounts?id=eq.${encodeURIComponent(account_id)}&user_id=eq.${encodeURIComponent(user_id)}&select=id`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        }
      }
    );

    if (!accountResponse.ok) {
      return res.status(500).json({ error: "Account verification failed" });
    }

    const accounts = await accountResponse.json();

    if (!accounts.length) {
      return res.status(403).json({ error: "Account not found" });
    }

    const trade = {
      user_id,
      account_id,
      symbol: String(symbol).trim().toUpperCase(),
      direction: String(direction).toLowerCase(),
      entry_price: Number(entry_price),
      exit_price: Number(exit_price),
      volume: Number(volume),
      profit_loss: Number(profit_loss),
      closed_at: closed_at || new Date().toISOString()
    };

    const response = await fetch(
      `${supabaseUrl}/rest/v1/trades`,
      {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "return=representation"
        },
        body: JSON.stringify(trade)
      }
    );

    if (!response.ok) {
      return res.status(500).json({
        error: "Trade save failed",
        details: await response.text()
      });
    }

    return res.status(200).json({
      success: true,
      message: "Trade saved successfully"
    });

  } catch (error) {
    return res.status(500).json({ error: "Internal server error" });
  }
}
