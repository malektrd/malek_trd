"use strict";

const FEEDS = [
  { market: "saudi", category: "saudi", query: '(Saudi Arabia economy OR Saudi budget OR Saudi Vision 2030 OR SAMA OR Saudi Central Bank)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "saudi", category: "saudi", query: '(Saudi Aramco OR Saudi oil OR Tadawul OR Saudi stocks)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "saudi", category: "saudi", query: '(الاقتصاد السعودي OR البنك المركزي السعودي OR ساما OR ميزانية السعودية OR رؤية 2030)', locale: "ar", region: "SA", edition: "SA:ar" },
  { market: "saudi", category: "saudi", query: '(أرامكو OR النفط السعودي OR تداول السعودية OR سوق الأسهم السعودي)', locale: "ar", region: "SA", edition: "SA:ar" },
  { market: "global", category: "macro", query: '(Trump OR White House) (tariffs OR trade OR China OR Japan OR Federal Reserve OR markets)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "global", category: "macro", query: '(China economy OR China trade OR PBOC OR Chinese stimulus OR US China relations)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "global", category: "macro", query: '(Japan economy OR Bank of Japan OR BOJ OR yen OR Japanese yields)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "global", category: "gold", query: '(US Federal Reserve OR FOMC OR US inflation OR CPI OR PCE OR nonfarm payrolls OR gold)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "global", category: "nasdaq-usd", query: '(Nasdaq OR US stocks OR US Treasury yields OR US technology stocks)', locale: "en-US", region: "US", edition: "US:en" },
  { market: "global", category: "macro", query: '(ترامب OR الصين OR اليابان OR الفيدرالي الأمريكي OR الاقتصاد الأمريكي OR الرسوم الجمركية)', locale: "ar", region: "SA", edition: "SA:ar" }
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
  if (/fomc|federal reserve|fed rate|interest rate decision|cpi|pce|nonfarm|payrolls|inflation report|central bank decision|الحرب|تصعيد عسكري|قرار الفائدة|الفيدرالي|التضخم|الوظائف الأمريكية|بيانات الوظائف|محضر الفيدرالي/.test(text)) return "high";
  if (/jobs|unemployment|retail sales|gdp|pmi|ism|treasury yield|bond yield|dollar|nasdaq|gold|الذهب|ناسداك|الدولار|البطالة|الناتج المحلي/.test(text)) return "medium";
  return "low";
}

function classifyAsset(title, fallback) {
  const text = String(title || "").toLowerCase();
  if (/gold|xauusd|bullion|الذهب/.test(text)) return "gold";
  if (/nasdaq|nas100|technology stocks|ناسداك/.test(text)) return "nasdaq";
  if (/dollar|dxy|treasury|fed|fomc|cpi|pce|nfp|inflation|الاحتياطي|الفيدرالي|التضخم|الدولار/.test(text)) return "macro";
  if (fallback === "central-banks" || fallback === "us-data") return "macro";
  if (fallback === "nasdaq-usd") return "nasdaq";
  return fallback;
}


function evaluateAssetBias(title, asset) {
  const text = String(title || "").toLowerCase();
  const rules = asset === "gold" ? {
    positive: [
      /gold (?:prices? )?(?:rises?|gains?|jumps?|surges?|rallies|climbs?|advances?|hits? (?:a )?record highs?)/,
      /bullion (?:rises?|gains?|jumps?|surges?)/,
      /weaker dollar|dollar falls?|dollar slides?|yields? (?:fall|drop|decline)|treasury yields? (?:fall|drop)/,
      /rate cuts?|cut interest rates?|dovish|easing|lower interest rates?/,
      /safe haven|geopolitical tensions?|war escalat|military escalation|central bank gold buying/,
      /الذهب.{0,30}(?:يرتفع|يصعد|يقفز|يكسب|مكاسب|ارتفاع|صعود|أعلى مستوى|قمة قياسية|مستوى قياسي)/,
      /(?:ارتفاع|صعود|مكاسب|قفزة|أعلى مستوى|قمة قياسية).{0,30}الذهب/,
      /ضعف الدولار|تراجع الدولار|انخفاض العوائد|خفض الفائدة|تيسير نقدي|طلب الملاذ الآمن|تصعيد عسكري|توترات جيوسياسية|شراء البنوك المركزية للذهب/,
/الدولار.{0,30}(?:يتراجع|ينخفض|يهبط|يفقد|أدنى مستوى)/
    ],
    negative: [
      /gold (?:prices? )?(?:falls?|drops?|slides?|declines?|sinks?|retreats?)/,
      /stronger dollar|dollar strengthens?|dollar gains?|yields? (?:rise|jump|climb)|treasury yields? (?:rise|climb)/,
      /rate hikes?|hike interest rates?|hawkish|higher interest rates?/,
      /الذهب.{0,24}(?:يتراجع|يهبط|ينخفض|يخسر|خسائر|هبوط|انخفاض)/,
      /(?:تراجع|هبوط|انخفاض|خسائر).{0,24}الذهب/,
      /قوة الدولار|ارتفاع الدولار|صعود الدولار|ارتفاع العوائد|رفع الفائدة|تشديد نقدي|الدولار.{0,30}(?:أعلى مستوى|يرتفع|يصعد|يقوى|يتعافى|مكاسب)/
    ]
  } : {
    positive: [
      /nasdaq.{0,35}(?:rises?|gains?|jumps?|surges?|rallies|climbs?|hits? (?:a )?record highs?)/,
      /stocks? (?:rally|rise|gain|jump|surge)|tech shares? (?:rise|gain|rally)|wall street (?:rallies|rises?)/,
      /earnings? (?:beat|top estimates)|strong corporate earnings|risk appetite improves/,
      /rate cuts?|dovish|easing|yields? (?:fall|drop|decline)/,
      /ناسداك.{0,30}(?:يرتفع|يصعد|يقفز|مكاسب|ارتفاع|صعود|أعلى مستوى|قمة قياسية)/,
      /(?:ارتفاع|صعود|مكاسب|قفزة|أعلى مستوى|قمة قياسية).{0,30}ناسداك/,
      /الأسهم الأمريكية ترتفع|أسهم التكنولوجيا ترتفع|نتائج الشركات تتجاوز التوقعات|انخفاض العوائد|خفض الفائدة|تحسن شهية المخاطرة/
    ],
    negative: [
      /nasdaq.{0,35}(?:falls?|drops?|slides?|declines?|sinks?|retreats?)/,
      /stocks? (?:sell ?off|fall|drop|decline|sink)|tech shares? (?:fall|drop|slide)/,
      /earnings? (?:miss|disappoint)|recession fears?|trade war|tariffs?|risk aversion/,
      /rate hikes?|hawkish|yields? (?:rise|jump|climb)|higher interest rates?/,
      /war escalat|military escalation|geopolitical tensions?|market uncertainty/,
      /ناسداك.{0,24}(?:يتراجع|يهبط|ينخفض|خسائر|هبوط|انخفاض)/,
      /(?:تراجع|هبوط|انخفاض|خسائر).{0,24}ناسداك/,
      /الأسهم الأمريكية تتراجع|أسهم التكنولوجيا تهبط|مخاوف الركود|حرب تجارية|رسوم جمركية|ارتفاع العوائد|رفع الفائدة|تصعيد عسكري|توترات جيوسياسية|الدولار.{0,30}(?:أعلى مستوى|يرتفع|يصعد|يقوى|يتعافى)/
    ]
  };
  const positiveHits = rules.positive.filter(pattern => pattern.test(text)).length;
  const negativeHits = rules.negative.filter(pattern => pattern.test(text)).length;
  let direction = "neutral";
  if (positiveHits > negativeHits) direction = "positive";
  else if (negativeHits > positiveHits) direction = "negative";
  const reasons = {
    gold: {
      positive: "قد يستفيد الذهب من ضعف الدولار أو تراجع العوائد أو زيادة الطلب على الملاذات.",
      negative: "قد يتعرض الذهب لضغط من قوة الدولار أو ارتفاع العوائد أو تشدد السياسة النقدية.",
      neutral: "العنوان لا يقدم دلالة اتجاهية واضحة للذهب؛ يلزم سياق إضافي."
    },
    nasdaq: {
      positive: "قد تستفيد أسهم التقنية من تحسن شهية المخاطرة أو تراجع العوائد.",
      negative: "قد يتعرض ناسداك لضغط من العزوف عن المخاطرة أو ارتفاع العوائد أو مخاوف النمو.",
      neutral: "العنوان لا يقدم دلالة اتجاهية واضحة لناسداك؛ يلزم سياق إضافي."
    }
  };
  return {
    direction,
    label: direction === "positive" ? "إيجابي محتمل" : direction === "negative" ? "سلبي محتمل" : "محايد / غير واضح",
    reason: reasons[asset][direction],
    confidence: direction === "neutral" ? "low" : (Math.abs(positiveHits - negativeHits) >= 2 ? "medium" : "low")
  };
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch (_) {
    return "";
  }
}

function parseFeed(xml, feed) {
  const items = [];
  const matches = String(xml || "").match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  for (const item of matches) {
    const title = readTag(item, "title");
    const link = safeHttpsUrl(readTag(item, "link"));
    const publishedAt = Date.parse(readTag(item, "pubDate"));
    let source = readTag(item, "source") || "Google News";
    if (source.startsWith("http://") || source.startsWith("https://")) {
      try { source = new URL(source).hostname.replace(/^www\./, ""); } catch (_) { source = "Google News"; }
    }
    let cleanTitle = title.replace(/\s+-\s+https?:\/\/\S+$/i, "").replace(/\s+/g, " ").trim();
    if (source && cleanTitle.toLowerCase().endsWith(" - " + source.toLowerCase())) {
      cleanTitle = cleanTitle.slice(0, -(source.length + 3)).trim();
    }
    if (!cleanTitle || !link || !Number.isFinite(publishedAt)) continue;
    if (/basketball|football|soccer|lottery|casino|video game/i.test(cleanTitle)) continue;
    items.push({
      title: cleanTitle.slice(0, 260),
      url: link,
      source: source.slice(0, 100),
      publishedAt: new Date(publishedAt).toISOString(),
      market: feed.market || "global",
      category: feed.market === "saudi" ? "saudi" : classifyAsset(cleanTitle, feed.category),
      impact: classifyImpact(cleanTitle),
      sentiment: {
        gold: evaluateAssetBias(cleanTitle, "gold"),
        nasdaq: evaluateAssetBias(cleanTitle, "nasdaq")
      }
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
    const results = await Promise.allSettled(FEEDS.map(async feed => {
      const query = encodeURIComponent(feed.query + " when:7d");
      const url = "https://news.google.com/rss/search?q=" + query + "&hl=" + feed.locale + "&gl=" + feed.region + "&ceid=" + feed.edition;
      const response = await fetch(url, {
        headers: { "User-Agent": "MALEK-TRD-NewsCenter/1.0 (+https://malektrd.vercel.app)" },
        signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) throw new Error("News feed unavailable");
      return parseFeed(await response.text(), feed);
    }));
    const successfulFeeds = results.filter(result => result.status === "fulfilled");
    const failedFeeds = results.length - successfulFeeds.length;
    if (!successfulFeeds.length) throw new Error("All market news feeds unavailable");

    const seen = new Set();
    const articles = successfulFeeds.flatMap(result => result.value).filter(article => {
      const key = article.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 100);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 32);

    return res.status(200).json({
      articles,
      updatedAt: new Date().toISOString(),
      source: "Google News RSS",
      feedsAvailable: successfulFeeds.length,
      feedsUnavailable: failedFeeds,
      note: "Saudi market news is separated from global trading news. Global coverage is focused on Trump, China, Japan and the United States. Headline sentiment is a rule-based assessment, not a forecast or trading recommendation."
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
