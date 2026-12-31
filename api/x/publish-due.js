const crypto = require("crypto");

function key() {
  const raw = process.env.X_TOKEN_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(raw)) throw new Error("X token encryption key is not configured");
  return Buffer.from(raw, "hex");
}
function decrypt(value) {
  if (!value) throw new Error("Missing encrypted token");
  const [iv, tag, data] = value.split(".");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}
function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}
function dbHeaders(serviceKey, extra = {}) {
  return { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json", ...extra };
}
async function db(url, serviceKey, path, options = {}) {
  const response = await fetch(url.replace(/\/$/, "") + "/rest/v1/" + path, {
    ...options, headers: dbHeaders(serviceKey, options.headers || {})
  });
  const raw = response.status === 204 ? "" : await response.text().catch(() => "");
  let body = null;
  try { body = raw ? JSON.parse(raw) : null; } catch (_) { body = null; }
  if (!response.ok) {
    const detail = [body && body.message, body && body.code, body && body.hint].filter(Boolean).join(" | ").slice(0, 220);
    throw new Error("Supabase request failed (" + response.status + ")" + (detail ? ": " + detail : ""));
  }
  return body;
}
async function getAccessToken(connection, serviceKey, supabaseUrl) {
  let access = decrypt(connection.access_token_ciphertext);
  const expires = connection.token_expires_at ? Date.parse(connection.token_expires_at) : 0;
  if (expires > Date.now() + 180000) return access;
  if (!connection.refresh_token_ciphertext) throw new Error("X refresh token is unavailable; reconnect the X account");
  const clientId = process.env.X_CLIENT_ID;
  const clientSecret = process.env.X_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("X OAuth client credentials are not configured");
  const refresh = decrypt(connection.refresh_token_ciphertext);
  const response = await fetch("https://api.twitter.com/2/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
    signal: AbortSignal.timeout(15000)
  });
  const tokens = await response.json().catch(() => ({}));
  if (!response.ok || !tokens.access_token) throw new Error("X token refresh failed (" + response.status + ")");
  const patch = {
    access_token_ciphertext: encrypt(tokens.access_token),
    refresh_token_ciphertext: tokens.refresh_token ? encrypt(tokens.refresh_token) : connection.refresh_token_ciphertext,
    token_expires_at: new Date(Date.now() + Number(tokens.expires_in || 7200) * 1000).toISOString(),
    updated_at: new Date().toISOString()
  };
  await db(supabaseUrl, serviceKey, "x_oauth_connections?provider=eq.x", {
    method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch)
  });
  access = tokens.access_token;
  return access;
}
module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const secret = process.env.X_CRON_SECRET || process.env.CRON_SECRET;
  const auth = String(req.headers.authorization || "");
  if (!secret || auth !== "Bearer " + secret) return res.status(401).json({ error: "Unauthorized" });
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) return res.status(503).json({ error: "Publishing storage is not configured" });
  const summary = { processed: 0, published: 0, failed: 0, skipped: 0 };
  try {
    const connections = await db(supabaseUrl, serviceKey, "x_oauth_connections?provider=eq.x&select=*", {});
    if (!connections?.length) return res.status(409).json({ error: "No X account is connected" });
    const connection = connections[0];
    const due = await db(supabaseUrl, serviceKey,
      "x_post_queue?status=eq.queued&scheduled_at=lte." + encodeURIComponent(new Date().toISOString()) + "&select=id,text,image_url,attempts&order=scheduled_at.asc&limit=10");
    for (const post of (due || [])) {
      summary.processed++;
      const claim = await db(supabaseUrl, serviceKey, "x_post_queue?id=eq." + post.id + "&status=eq.queued", {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "publishing", updated_at: new Date().toISOString(), attempts: Number(post.attempts || 0) + 1 })
      });
      if (!claim?.length) { summary.skipped++; continue; }
      try {
        const access = await getAccessToken(connection, serviceKey, supabaseUrl);
        let mediaIds;
        if (post.image_url) {
          const imageResponse = await fetch(post.image_url, { signal: AbortSignal.timeout(15000) });
          if (!imageResponse.ok) throw new Error("Image download failed (" + imageResponse.status + ")");
          const contentType = (imageResponse.headers.get("content-type") || "").split(";")[0].toLowerCase();
          if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) throw new Error("Image must be JPEG, PNG, or WebP");
          const imageBytes = Buffer.from(await imageResponse.arrayBuffer());
          if (!imageBytes.length || imageBytes.length > 5 * 1024 * 1024) throw new Error("Image must be between 1 byte and 5 MB");
          const upload = await fetch("https://api.x.com/2/media/upload", {
            method: "POST",
            headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
            body: JSON.stringify({ media: imageBytes.toString("base64"), media_category: "tweet_image" }),
            signal: AbortSignal.timeout(30000)
          });
          const uploaded = await upload.json().catch(() => ({}));
          if (!upload.ok || !uploaded.data?.id) throw new Error("X media upload failed (" + upload.status + ")");
          mediaIds = [String(uploaded.data.id)];
        }
        const tweetBody = { text: post.text };
        if (mediaIds) tweetBody.media = { media_ids: mediaIds };
        const published = await fetch("https://api.x.com/2/tweets", {
          method: "POST",
          headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
          body: JSON.stringify(tweetBody),
          signal: AbortSignal.timeout(15000)
        });
        const result = await published.json().catch(() => ({}));
        if (!published.ok || !result.data?.id) throw new Error("X publish failed (" + published.status + ")");
        await db(supabaseUrl, serviceKey, "x_post_queue?id=eq." + post.id, {
          method: "PATCH", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: "published", x_post_id: result.data.id, published_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() })
        });
        summary.published++;
      } catch (error) {
        const attempts = Number(post.attempts || 0) + 1;
        await db(supabaseUrl, serviceKey, "x_post_queue?id=eq." + post.id, {
          method: "PATCH", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: attempts >= 3 ? "failed" : "queued", last_error: String(error.message).slice(0, 500), updated_at: new Date().toISOString() })
        });
        summary.failed++;
      }
    }
    return res.status(200).json({ ok: true, ...summary });
  } catch (error) {
    console.error("X publish cron failed:", error.message);
    return res.status(500).json({ error: "Publishing job failed", diagnostic: String(error.message || "unknown").slice(0, 160), ...summary });
  }
};
