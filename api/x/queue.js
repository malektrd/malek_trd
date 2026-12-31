module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const secret = process.env.CRON_SECRET;
  if (!secret || String(req.headers.authorization || "") !== "Bearer " + secret) return res.status(401).json({ error: "Unauthorized" });
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) return res.status(503).json({ error: "Queue storage is not configured" });
  const items = Array.isArray(req.body) ? req.body : [req.body];
  if (!items.length || items.length > 20) return res.status(400).json({ error: "Submit between 1 and 20 posts" });
  const now = Date.now();
  const rows = [];
  for (const item of items) {
    const text = typeof item?.text === "string" ? item.text.trim() : "";
    const imageUrl = typeof item?.image_url === "string" ? item.image_url.trim() : null;
    let parsedImageUrl = null;
    if (imageUrl) {
      try { parsedImageUrl = new URL(imageUrl); } catch (_) { return res.status(400).json({ error: "image_url must be a valid HTTPS URL" }); }
      if (parsedImageUrl.protocol !== "https:") return res.status(400).json({ error: "image_url must use HTTPS" });
    }
    const scheduled = Date.parse(item?.scheduled_at);
    if (!text || [...text].length > 160 || !Number.isFinite(scheduled) || scheduled < now - 60000) {
      return res.status(400).json({ error: "Each post needs text (1-160 characters), optional HTTPS image_url, and a valid future scheduled_at timestamp" });
    }
    rows.push({ text, image_url: imageUrl, scheduled_at: new Date(scheduled).toISOString(), status: "queued" });
  }
  try {
    const response = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/x_post_queue", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(12000)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("X queue insert failed:", response.status);
      return res.status(502).json({ error: "Could not save scheduled posts" });
    }
    return res.status(201).json({ ok: true, queued: Array.isArray(result) ? result.length : rows.length, posts: result });
  } catch (error) {
    console.error("X queue request failed:", error.message);
    return res.status(500).json({ error: "Queue request failed" });
  }
};
