const crypto = require("crypto");

function b64url(value) { return Buffer.from(value).toString("base64url"); }
function callbackUri(req) {
  const origin = process.env.X_REDIRECT_URI || (process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "");
  if (!origin) throw new Error("X_REDIRECT_URI is not configured");
  return origin.replace(/\/$/, "") + "/api/x/callback";
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const clientId = process.env.X_CLIENT_ID;
  const stateSecret = process.env.X_OAUTH_STATE_SECRET;
  if (!clientId || !stateSecret) return res.status(503).send("X OAuth is not configured yet.");
  try {
    const state = b64url(crypto.randomBytes(32));
    const verifier = b64url(crypto.randomBytes(48));
    const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());
    const payload = b64url(JSON.stringify({ state, verifier, created: Date.now() }));
    const signature = crypto.createHmac("sha256", stateSecret).update(payload).digest("base64url");
    res.setHeader("Set-Cookie", "malek_x_oauth=" + payload + "." + signature + "; HttpOnly; Secure; SameSite=Lax; Path=/api/x; Max-Age=600");
    const url = new URL("https://twitter.com/i/oauth2/authorize");
    url.search = new URLSearchParams({
      response_type: "code", client_id: clientId, redirect_uri: callbackUri(req),
      scope: "tweet.read tweet.write users.read media.write offline.access",
      state, code_challenge: challenge, code_challenge_method: "S256"
    }).toString();
    return res.redirect(302, url.toString());
  } catch (error) {
    console.error("X OAuth start failed:", error.message);
    return res.status(500).send("Unable to start X authorization.");
  }
};
