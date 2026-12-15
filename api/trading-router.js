const crypto = require("crypto");

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const expectedSecret = process.env.MALEK_TRD_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!expectedSecret || !supabaseUrl || !serviceKey) {
    return res.status(503).json({
      ok: false,
      error: "Router is not configured. Add the required server environment variables."
    });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  if (!safeEqual(body.secret, expectedSecret)) {
    return res.status(401).json({ ok: false, error: "Unauthorized webhook" });
  }

  const event = String(body.event || "").toLowerCase();
  const source = String(body.source || "");
  const signalId = String(body.signal_id || "");
  const symbol = String(body.symbol || "");
  const direction = String(body.direction || "").toLowerCase();
  const accountKey = String(process.env.MALEK_TRD_ACCOUNT_KEY || "primary");

  const allowedSources = ["NASDAQ Futures (NQ/MNQ)", "NASDAQ CFD (US100/NAS100)"];
  if (!["entry", "close"].includes(event) ||
      !allowedSources.includes(source) ||
      !/^[A-Za-z0-9._:-]{3,160}$/.test(signalId) ||
      !/^[A-Za-z0-9._:/-]{1,80}$/.test(symbol) ||
      (event === "entry" && !["buy", "sell"].includes(direction))) {
    return res.status(400).json({ ok: false, error: "Invalid router payload" });
  }

  try {
    const rpcName = event === "entry" ? "claim_nasdaq_slot" : "release_nasdaq_slot";
    const rpcArgs = event === "entry"
      ? {
          p_account_key: accountKey,
          p_source: source,
          p_signal_id: signalId,
          p_symbol: symbol,
          p_direction: direction
        }
      : {
          p_account_key: accountKey,
          p_source: source,
          p_signal_id: signalId
        };

    const response = await fetch(
      `${supabaseUrl}/rest/v1/rpc/${rpcName}`,
      {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(rpcArgs)
      }
    );

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        error: "Database router operation failed",
        details: result
      });
    }

    const decision = Array.isArray(result) ? result[0] : result;
    return res.status(200).json({
      ok: true,
      event,
      decision
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Router internal error" });
  }
};
