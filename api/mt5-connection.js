const crypto = require("crypto");

const json = (res, status, body) => res.status(status).json(body);
const b64 = value => Buffer.from(value).toString("base64url");

function encryptionKey() {
  const raw = process.env.MT5_CREDENTIALS_ENCRYPTION_KEY || "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("MT5_CREDENTIALS_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  return key;
}

function encryptSecret(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [b64(iv), b64(cipher.getAuthTag()), b64(encrypted)].join(".");
}

async function readUser(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = req.headers.authorization || "";
  if (!url || !anon || !/^Bearer\s+\S+$/.test(auth)) return null;
  const response = await fetch(url + "/auth/v1/user", {
    headers: { apikey: anon, Authorization: auth },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) return null;
  return response.json();
}

async function accountOwned(url, anon, auth, accountId, userId) {
  const response = await fetch(url + "/rest/v1/trading_accounts?id=eq." + encodeURIComponent(accountId) + "&select=id,user_id,platform", {
    headers: { apikey: anon, Authorization: auth },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) return false;
  const rows = await response.json();
  const row = rows[0];
  const platform = String(row?.platform || "").trim().toLowerCase().replace(/[._-]/g, " ").replace(/\s+/g, " ");
  return Boolean(row && row.user_id === userId && /^(mt5|meta ?trader ?5|metatrader5)$/.test(platform));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "POST", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, DELETE");
    return json(res, 405, { error: "Method not allowed" });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return json(res, 503, { error: "MT5 connection service is not configured" });

  try {
    const user = await readUser(req);
    if (!user?.id) return json(res, 401, { error: "Authentication required" });
    const accountId = String(req.method === "GET" ? req.query?.account_id || "" : req.body?.account_id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId)) {
      return json(res, 400, { error: "Invalid trading account" });
    }
    if (!(await accountOwned(url, anon, req.headers.authorization, accountId, user.id))) {
      return json(res, 404, { error: "MT5 trading account not found" });
    }

    const headers = { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" };
    const endpoint = url + "/rest/v1/mt5_broker_connections";
    if (req.method === "GET") {
      const response = await fetch(endpoint + "?account_id=eq." + encodeURIComponent(accountId) +
        "&user_id=eq." + encodeURIComponent(user.id) +
        "&select=id,account_id,login,server_name,status,last_error_code,last_connected_at,last_sync_at,created_at,updated_at,revoked_at",
        { headers, signal: AbortSignal.timeout(8000) });
      if (!response.ok) return json(res, 503, { error: "Unable to load MT5 connection status" });
      const rows = await response.json();
      return json(res, 200, { connection: rows[0] || null });
    }

    if (req.method === "DELETE") {
      const response = await fetch(endpoint + "?account_id=eq." + encodeURIComponent(accountId) +
        "&user_id=eq." + encodeURIComponent(user.id) + "&revoked_at=is.null", {
          method: "PATCH", headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify({ investor_password_ciphertext: null, status: "revoked", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
          signal: AbortSignal.timeout(8000)
        });
      if (!response.ok) return json(res, 503, { error: "Unable to revoke MT5 connection" });
      return json(res, 200, { success: true });
    }

    if (process.env.MT5_CENTRAL_GATEWAY_ENABLED !== "true") {
      return json(res, 503, { error: "Central MT5 gateway is not enabled; use the local read-only MT5 pairing flow for now" });
    }

    const login = String(req.body?.login || "").trim();
    const server = String(req.body?.server || "").trim();
    const investorPassword = req.body?.investor_password;
    if (!/^[0-9]{5,16}$/.test(login) || server.length < 2 || server.length > 100 ||
        typeof investorPassword !== "string" || investorPassword.length < 1 || investorPassword.length > 256) {
      return json(res, 400, { error: "Enter a valid MT5 login, server and investor password" });
    }
    if (req.body?.password || req.body?.trading_password) {
      return json(res, 400, { error: "Only the read-only investor password is accepted" });
    }

    let ciphertext;
    try { ciphertext = encryptSecret(investorPassword); }
    catch (error) {
      console.error("MT5 encryption configuration invalid:", error.message);
      return json(res, 503, { error: "Secure credential storage is not configured" });
    }

    const now = new Date().toISOString();
    const payload = {
      user_id: user.id, account_id: accountId, login, server_name: server,
      investor_password_ciphertext: ciphertext, encryption_version: 1,
      status: "pending", last_error_code: null, revoked_at: null, updated_at: now
    };
    const response = await fetch(endpoint + "?on_conflict=account_id", {
      method: "POST", headers: { ...headers, Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      console.error("MT5 encrypted connection save failed:", JSON.stringify({ status: response.status }));
      return json(res, 503, { error: "Unable to save secure MT5 connection" });
    }
    const rows = await response.json();
    const saved = rows[0];
    return json(res, 201, {
      connection: saved ? {
        id: saved.id, account_id: saved.account_id, login: saved.login,
        server_name: saved.server_name, status: saved.status, created_at: saved.created_at
      } : null
    });
  } catch (error) {
    console.error("MT5 connection request failed:", error?.name || "Error");
    return json(res, error?.name === "TimeoutError" ? 504 : 500, { error: "MT5 connection request failed" });
  }
};
