"use strict";

const FEEDS = [
  { category: "gold", query: '(gold OR XAUUSD OR bullion OR الذهب OR أسعار الذهب)' },
  { category: "central-banks", query: '("Federal Reserve" OR FOMC OR "interest rates" OR "الاحتياطي الفيدرالي" OR الفائدة)' },
  { category: "us-data", query: '(CPI OR PCE OR NFP OR "US inflation" OR "US jobs" OR التضخم OR الوظائف الأمريكية)' },
  { category: "nasdaq-usd", query: '(Nasdaq OR NAS100 OR "US dollar" OR "Treasury yields" OR ناسداك OR الدولار)' }
];

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .trim();
}

function readTag(xml, tag) {
  const match = xml.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "i"));
  return match ? decodeXml(match[1]) : "";
}

function classifyImpact(title) {
  const text = String(title || "").toLowerCase();
  if (/fomc|federal reserve|fed rate|interest rate decision|cpi|pce|nonfarm|payrolls|inflation report|central bank decision|الحرب|تصعيد عسكري|قرار الفائدة|الفيدرالي|التضخم/.test(text)) return "high";
  if (/jobs|unemployment|retail sales|gdp|pmi|ism|treasury yield|bond yield|dollar|nasdaq|gold|الذهب|ناسداك|البطالة|الناتج المحلي/.test(text)) return "medium";
  return "low";
}

function classifyAsset(title, fallback) {
  const text = String(title || "").toLowerCase();
  if (/gold|xauusd|bullion|الذهب/.test(text)) return "gold";
  if (/nasdaq|nas100|technology stocks|ناسداك/.test(text)) return "nasdaq";
  if (/dollar|dxy|treasury|fed|fomc|cpi|pce|nfp|inflation|الاحتياطي|الفيدرالي|التضخم|الدولار/.test(text)) return "macro";
  return fallback;
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch (_) {
    return "";
  }
}

function parseFeed(xml, category) {
  const items = [];
  const matches = String(xml || "").match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  for (const item of matches) {
    const title = readTag(item, "title");
    const link = safeHttpsUrl(readTag(item, "link"));
    const publishedAt = Date.parse(readTag(item, "pubDate"));
    const source = readTag(item, "source") || "Google News";
    if (!title || !link || !Number.isFinite(publishedAt)) continue;
    items.push({
      title: title.replace(/\\s+/g, " ").slice(0, 260),
      url: link,
      source: source.slice(0, 100),
      publishedAt: new Date(publishedAt).toISOString(),
      category: classifyAsset(title, category),
      impact: classifyImpact(title)
    });
  }
  return items;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  try {
    const results = await Promise.all(FEEDS.map(async feed => {
      const query = encodeURIComponent(feed.query + " when:7d");
      const url = "https://news.google.com/rss/search?q=" + query + "&hl=ar&gl=SA&ceid=SA:ar";
      const response = await fetch(url, {
        headers: { "User-Agent": "MALEK-TRD-NewsCenter/1.0 (+https://malektrd.vercel.app)" },
        signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) throw new Error("News feed unavailable");
      return parseFeed(await response.text(), feed.category);
    }));

    const seen = new Set();
    const articles = results.flat().filter(article => {
      const key = article.title.toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, "").slice(0, 100);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 32);

    return res.status(200).json({
      articles,
      updatedAt: new Date().toISOString(),
      source: "Google News RSS",
      note: "Impact labels are automated topic classifications, not a forecast or trading recommendation."
    });
  } catch (error) {
    console.error("Market news fetch failed:", error);
    return res.status(502).json({
      error: "تعذر جلب الأخبار حالياً. حاول التحديث بعد قليل.",
      articles: [],
      updatedAt: new Date().toISOString()
    });
  }
};
