const crypto = require("crypto");

function decryptKey() {
  const key = process.env.X_TOKEN_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(key)) throw new Error("X_TOKEN_ENCRYPTION_KEY must be 64 hex characters");
  return Buffer.from(key, "hex");
}
function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", decryptKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
function callbackUri(req) {
  const origin = process.env.X_REDIRECT_URI || (process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "");
  if (!origin) throw new Error("X_REDIRECT_URI is not configured");
  return origin.replace(/\/$/, "") + "/api/x/callback";
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const cookies = Object.fromEntries(String(req.headers.cookie || "").split(";").map(x => {
    const i = x.indexOf("="); return i < 0 ? ["", ""] : [x.slice(0, i).trim(), x.slice(i + 1).trim()];
  }));
  try {
    const raw = cookies.malek_x_oauth || "";
    const [payload, signature] = raw.split(".");
    const secret = process.env.X_OAUTH_STATE_SECRET || "";
    const expected = crypto.createHmac("sha256", secret).update(payload || "").digest("base64url");
    if (!payload || !signature || !secret || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return res.status(400).send("OAuth state validation failed. Start the connection again.");
    }
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    res.setHeader("Set-Cookie", "malek_x_oauth=; HttpOnly; Secure; SameSite=Lax; Path=/api/x; Max-Age=0");
    if (Date.now() - session.created > 600000 || req.query.state !== session.state) return res.status(400).send("OAuth session expired or invalid.");
    if (req.query.error) return res.status(400).send("X authorization was not completed: " + String(req.query.error).slice(0, 100));
    if (!req.query.code) return res.status(400).send("Authorization code is missing.");

    const clientId = process.env.X_CLIENT_ID;
    const clientSecret = process.env.X_CLIENT_SECRET;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!clientId || !clientSecret || !serviceKey || !supabaseUrl) throw new Error("Server OAuth storage configuration is incomplete");

    const tokenResponse = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({ code: String(req.query.code), grant_type: "authorization_code", redirect_uri: callbackUri(req), code_verifier: session.verifier }),
      signal: AbortSignal.timeout(15000)
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token) {
      console.error("X token exchange failed:", tokenResponse.status);
      return res.status(502).send("X token exchange failed. Check the app's OAuth 2.0 settings and callback URL.");
    }

    const meResponse = await fetch("https://api.twitter.com/2/users/me", {
      headers: { Authorization: "Bearer " + tokens.access_token },
      signal: AbortSignal.timeout(10000)
    });
    const me = await meResponse.json();
    if (!meResponse.ok || !me.data?.id) return res.status(502).send("Could not verify the authorized X account.");

    const row = {
      provider: "x", username: me.data.username, user_id: me.data.id,
      access_token_ciphertext: encrypt(tokens.access_token),
      refresh_token_ciphertext: tokens.refresh_token ? encrypt(tokens.refresh_token) : null,
      token_expires_at: new Date(Date.now() + Number(tokens.expires_in || 7200) * 1000).toISOString(),
      scopes: typeof tokens.scope === "string" ? tokens.scope.split(/\\s+/).filter(Boolean) : (Array.isArray(tokens.scope) ? tokens.scope : []), connected_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    const save = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/x_oauth_connections?on_conflict=provider", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(row), signal: AbortSignal.timeout(12000)
    });
    if (!save.ok) {
      console.error("X token storage failed:", save.status);
      return res.status(502).send("X connected, but secure token storage failed. Contact MALEK TRD support.");
    }
    return res.status(200).send("<!doctype html><html lang='ar' dir='rtl'><meta charset='utf-8'><title>تم الربط</title><body style='font-family:Arial;background:#07131b;color:#fff;padding:48px;text-align:center'><h2>تم ربط حساب X بنجاح</h2><p>@" + String(me.data.username).replace(/[^a-zA-Z0-9_]/g, "") + "</p><p>يمكنك إغلاق هذه الصفحة والعودة إلى MALEK TRD.</p></body></html>");
  } catch (error) {
    console.error("X OAuth callback failed:", error.message);
    return res.status(500).send("X connection could not be completed. Please try again.");
  }
};
