const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const length = Number(req.headers["content-length"] || 0);
  if (Number.isFinite(length) && length > 100000) return res.status(413).json({ error: "Request too large" });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) {
    console.error("MT5 sync configuration missing:", JSON.stringify({ supabaseUrlPresent: Boolean(url), serviceRoleKeyPresent: Boolean(service) }));
    return res.status(503).json({ error: "MT5 sync service is not configured" });
  }
  const token = req.headers["x-malek-device-token"];
  if (typeof token !== "string" || !/^mtrd_[A-Za-z0-9_-]{40,60}$/.test(token)) return res.status(401).json({ error: "Device authentication required" });
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  const headers = { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" };
  const finite = (v, min = -1e12, max = 1e12) => v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max;
  const fail = (message, status = 500) => res.status(status).json({ error: message });
  try {
    const dr = await fetch(url + "/rest/v1/mt5_device_tokens?token_hash=eq." + hash + "&revoked_at=is.null&select=id,user_id,account_id", { headers, signal: AbortSignal.timeout(8000) });
    if (!dr.ok) {
      const databaseError = await dr.text().catch(() => "");
      console.error("MT5 device verification query failed:", JSON.stringify({
        status: dr.status,
        databaseError: databaseError.slice(0, 500)
      }));
      return fail("Device verification failed", 503);
    }
    const devices = await dr.json(), device = devices[0];
    if (!device) return fail("Invalid or revoked device", 401);

    const body = req.body || {};
    if (!finite(body.balance, 0) || !finite(body.equity, 0) || !finite(body.margin, 0) || !finite(body.free_margin, 0) ||
        !Array.isArray(body.deals) || body.deals.length > 100 || !Array.isArray(body.positions) || body.positions.length > 100) {
      return fail("Invalid snapshot", 400);
    }
    for (const p of body.positions) {
      if (!p || typeof p.symbol !== "string" || !p.symbol.trim() || !finite(p.volume, 0.00000001)) return fail("Invalid position data", 400);
    }
    const rows = [];
    for (const deal of body.deals) {
      if (!deal || !/^[0-9]{1,30}$/.test(String(deal.ticket || "")) || typeof deal.symbol !== "string" || !deal.symbol.trim() ||
          !["buy", "sell"].includes(String(deal.direction).toLowerCase()) || !finite(deal.entry_price, 0.00000001) ||
          !finite(deal.exit_price, 0.00000001) || !finite(deal.volume, 0.00000001) || !finite(deal.profit_loss) ||
          !Number.isFinite(Date.parse(deal.closed_at))) return fail("Invalid deal data; no records were saved", 400);
      rows.push({
        user_id: device.user_id, account_id: device.account_id, broker_ticket: String(deal.ticket), sync_source: "mt5",
        symbol: deal.symbol.trim().toUpperCase().slice(0, 32), direction: String(deal.direction).toLowerCase(),
        entry_price: Number(deal.entry_price), exit_price: Number(deal.exit_price), volume: Number(deal.volume),
        profit_loss: Number(deal.profit_loss), commission: finite(deal.commission) ? Number(deal.commission) : 0,
        swap: finite(deal.swap) ? Number(deal.swap) : 0, status: "closed", closed_at: new Date(deal.closed_at).toISOString()
      });
    }

    const now = new Date().toISOString();
    const snapshot = {
      account_id: device.account_id, user_id: device.user_id, balance: Number(body.balance), equity: Number(body.equity),
      margin: Number(body.margin), free_margin: Number(body.free_margin),
      margin_level: finite(body.margin_level, 0) ? Number(body.margin_level) : null,
      currency: String(body.currency || "USD").slice(0, 8), server_name: String(body.server || "").slice(0, 80),
      account_login_masked: String(body.login_masked || "").slice(0, 32), open_positions_count: body.positions.length,
      last_sync_at: now, updated_at: now
    };
    const snapshotResponse = await fetch(url + "/rest/v1/mt5_account_snapshots?on_conflict=account_id", {
      method: "POST", headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(snapshot), signal: AbortSignal.timeout(8000)
    });
    if (!snapshotResponse.ok) return fail("Snapshot save failed");

    if (rows.length) {
      const tradesResponse = await fetch(url + "/rest/v1/trades?on_conflict=user_id,account_id,broker_ticket", {
        method: "POST", headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(rows), signal: AbortSignal.timeout(15000)
      });
      if (!tradesResponse.ok) return fail("One or more deals could not be saved");
    }

    const updates = await Promise.all([
      fetch(url + "/rest/v1/mt5_device_tokens?id=eq." + device.id, { method: "PATCH", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify({ last_used_at: now }), signal: AbortSignal.timeout(8000) }),
      fetch(url + "/rest/v1/trading_accounts?id=eq." + device.account_id, { method: "PATCH", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify({ mt5_last_sync_at: now }), signal: AbortSignal.timeout(8000) })
    ]);
    if (updates.some(response => !response.ok)) return fail("Sync saved but account status update failed");
    return res.status(200).json({ success: true, deals_received: rows.length, deals_saved: rows.length, positions_received: body.positions.length, last_sync_at: now });
  } catch (error) {
    return fail(error?.name === "TimeoutError" ? "Sync request timed out" : "MT5 sync failed", error?.name === "TimeoutError" ? 504 : 500);
  }
};