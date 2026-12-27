const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(503).json({ error: "Pairing service is not configured" });
  const auth = req.headers.authorization || "";
  if (!/^Bearer\s+\S+$/.test(auth)) return res.status(401).json({ error: "Authentication required" });
  try {
    const userResponse = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(8000) });
    if (!userResponse.ok) return res.status(401).json({ error: "Invalid session" });
    const user = await userResponse.json();
    const accountId = req.body?.account_id;
    if (typeof accountId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId)) {
      return res.status(400).json({ error: "Invalid account" });
    }
    const accountResponse = await fetch(url + "/rest/v1/trading_accounts?id=eq." + encodeURIComponent(accountId) + "&select=id,user_id,platform", {
      headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(8000)
    });
    if (!accountResponse.ok) return res.status(503).json({ error: "Unable to verify account" });
    const accounts = await accountResponse.json(), account = accounts[0];
    if (!account || account.user_id !== user.id) return res.status(404).json({ error: "Account not found" });
    const platform = String(account.platform || "").trim().toLowerCase().replace(/[._-]/g, " ").replace(/\s+/g, " ");
    if (!/^(mt5|meta ?trader ?5|metatrader5)$/.test(platform)) return res.status(400).json({ error: "This account is not configured for MT5" });

    const token = "mtrd_" + crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const saveResponse = await fetch(url + "/rest/v1/mt5_device_tokens", {
      method: "POST", headers: { apikey: key, Authorization: auth, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: user.id, account_id: accountId, token_hash: tokenHash, token_prefix: token.slice(0, 10) }),
      signal: AbortSignal.timeout(8000)
    });
    if (!saveResponse.ok) {
      const dbError = await saveResponse.text().catch(() => "");
      console.error("MT5 pairing token insert failed:", JSON.stringify({
        status: saveResponse.status,
        statusText: saveResponse.statusText,
        databaseError: dbError.slice(0, 500)
      }));
      return res.status(500).json({ error: "Could not create secure pairing token" });
    }

    const accountUpdate = await fetch(url + "/rest/v1/trading_accounts?id=eq." + encodeURIComponent(accountId), {
      method: "PATCH", headers: { apikey: key, Authorization: auth, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ mt5_sync_enabled: true }), signal: AbortSignal.timeout(8000)
    });
    if (!accountUpdate.ok) {
      await fetch(url + "/rest/v1/mt5_device_tokens?token_hash=eq." + tokenHash, { method: "DELETE", headers: { apikey: key, Authorization: auth }, signal: AbortSignal.timeout(8000) }).catch(() => {});
      return res.status(500).json({ error: "Could not enable account synchronization" });
    }
    return res.status(200).json({ success: true, token, instructions: "Copy this token into the MALEK TRD MT5 Expert Advisor. It is shown only once." });
  } catch (error) {
    return res.status(error?.name === "TimeoutError" ? 504 : 500).json({ error: "Pairing service unavailable" });
  }
};