import type { VirtualLandingPageConfig } from "./landingPages50k";

interface OnlineSvcSpec {
  key: string;
  label: string;
  short: string;
  category: string;
  rateHint: string;
  kw: string;
}

const ONLINE_SERVICES_50: OnlineSvcSpec[] = [
  // Instagram (14)
  { key: "ig-ind-active-foll", label: "Indian Active Instagram Followers", short: "Active IG Followers", category: "Instagram", rateHint: "₹22/1k", kw: "indian active instagram followers" },
  { key: "ig-hq-refill-foll", label: "HQ Refill Instagram Followers", short: "HQ IG Followers", category: "Instagram", rateHint: "₹24/1k", kw: "hq refill instagram followers" },
  { key: "ig-reel-explore-views", label: "Instagram Reels Explore Views", short: "Reels Explore Views", category: "Instagram", rateHint: "₹1/1k", kw: "instagram reels explore views" },
  { key: "ig-reel-fast-likes", label: "Instagram Reels Instant Likes", short: "Reels Fast Likes", category: "Instagram", rateHint: "₹4/1k", kw: "instagram reels instant likes" },
  { key: "ig-reel-viral-shares", label: "Instagram Reels Viral Shares", short: "Reels Shares", category: "Instagram", rateHint: "₹7/1k", kw: "instagram reels shares" },
  { key: "ig-reel-save-boost", label: "Instagram Reels Saves Boost", short: "Reels Saves", category: "Instagram", rateHint: "₹9/1k", kw: "instagram reels saves" },
  { key: "ig-post-ind-likes", label: "Indian Real Instagram Likes", short: "Indian IG Likes", category: "Instagram", rateHint: "₹8/1k", kw: "indian real instagram likes" },
  { key: "ig-story-fast-views", label: "Instagram Story Instant Views", short: "IG Story Views", category: "Instagram", rateHint: "₹5/1k", kw: "instagram story views india" },
  { key: "ig-live-stream-views", label: "Instagram Live Stream Viewers", short: "IG Live Viewers", category: "Instagram", rateHint: "₹38/1k", kw: "instagram live viewers" },
  { key: "ig-custom-hindi-cmts", label: "Instagram Hindi Custom Comments", short: "IG Hindi Comments", category: "Instagram", rateHint: "₹28/1k", kw: "instagram custom comments india" },
  { key: "ig-profile-reach-boost", label: "Instagram Profile Visits & Reach", short: "IG Profile Reach", category: "Instagram", rateHint: "₹5/1k", kw: "instagram profile visits reach" },
  { key: "ig-broadcast-joiners", label: "Instagram Broadcast Channel Joiners", short: "IG Channel Joiners", category: "Instagram", rateHint: "₹30/1k", kw: "instagram broadcast channel members" },
  { key: "ig-auto-future-likes", label: "Instagram Auto Future Post Likes", short: "IG Auto Likes", category: "Instagram", rateHint: "₹6/1k", kw: "instagram auto likes panel" },
  { key: "ig-creator-combo-pack", label: "Instagram Creator Growth Combo", short: "IG Growth Combo", category: "Instagram", rateHint: "₹19/1k", kw: "instagram creator growth package" },

  // YouTube (10)
  { key: "yt-real-sub-pack", label: "YouTube Non-Drop Subscribers", short: "YT Non-Drop Subs", category: "YouTube", rateHint: "₹185/1k", kw: "youtube non drop subscribers" },
  { key: "yt-4k-watch-hours", label: "YouTube 4000 Watch Hours Pack", short: "YT 4000h Watch Time", category: "YouTube", rateHint: "Wholesale", kw: "youtube 4000 watch hours india" },
  { key: "yt-shorts-viral-views", label: "YouTube Shorts Viral Views", short: "YT Shorts Views", category: "YouTube", rateHint: "₹14/1k", kw: "youtube shorts viral views" },
  { key: "yt-shorts-instant-likes", label: "YouTube Shorts Fast Likes", short: "YT Shorts Likes", category: "YouTube", rateHint: "₹17/1k", kw: "youtube shorts likes" },
  { key: "yt-hr-video-views", label: "YouTube High Retention Views", short: "YT Retention Views", category: "YouTube", rateHint: "₹58/1k", kw: "youtube high retention views india" },
  { key: "yt-ind-audience-views", label: "YouTube Indian Audience Views", short: "Indian YT Views", category: "YouTube", rateHint: "₹52/1k", kw: "indian youtube video views" },
  { key: "yt-live-concurrent", label: "YouTube Live Concurrent Viewers", short: "YT Live Viewers", category: "YouTube", rateHint: "₹55/1k", kw: "youtube live stream viewers" },
  { key: "yt-video-fast-likes", label: "YouTube Video Instant Likes", short: "YT Video Likes", category: "YouTube", rateHint: "₹19/1k", kw: "youtube video likes cheap" },
  { key: "yt-monetize-bundle", label: "YouTube Full Monetization Bundle", short: "YT Monetize Pack", category: "YouTube", rateHint: "Wholesale", kw: "youtube monetization bundle india" },
  { key: "yt-custom-comments-in", label: "YouTube Indian Custom Comments", short: "YT Comments", category: "YouTube", rateHint: "₹85/1k", kw: "youtube custom comments india" },

  // Facebook (8)
  { key: "fb-page-monetize-foll", label: "Facebook Page Monetization Followers", short: "FB Page Followers", category: "Facebook", rateHint: "₹24/1k", kw: "facebook page followers india" },
  { key: "fb-60k-min-watchtime", label: "Facebook 60k Minutes Watch Time", short: "FB 60k Watch Time", category: "Facebook", rateHint: "Wholesale", kw: "facebook 60000 minutes watch time" },
  { key: "fb-profile-pro-foll", label: "Facebook Professional Mode Followers", short: "FB Pro Followers", category: "Facebook", rateHint: "₹21/1k", kw: "facebook professional mode followers" },
  { key: "fb-reels-reach-views", label: "Facebook Reels Viral Reach Views", short: "FB Reels Views", category: "Facebook", rateHint: "₹4/1k", kw: "facebook reels views india" },
  { key: "fb-reels-fast-likes", label: "Facebook Reels Fast Likes", short: "FB Reels Likes", category: "Facebook", rateHint: "₹9/1k", kw: "facebook reels likes" },
  { key: "fb-page-likes-boost", label: "Facebook Page Likes & Trust", short: "FB Page Likes", category: "Facebook", rateHint: "₹30/1k", kw: "facebook page likes panel" },
  { key: "fb-group-active-mem", label: "Facebook Group Members Boost", short: "FB Group Members", category: "Facebook", rateHint: "₹36/1k", kw: "facebook group members india" },
  { key: "fb-post-emoji-react", label: "Facebook Post Emoji Reactions", short: "FB Reactions", category: "Facebook", rateHint: "₹16/1k", kw: "facebook post emoji reactions" },

  // Telegram (6)
  { key: "tg-ch-real-members", label: "Telegram Channel Real Members", short: "TG Channel Members", category: "Telegram", rateHint: "₹27/1k", kw: "telegram channel members india" },
  { key: "tg-grp-active-mem", label: "Telegram Group Active Members", short: "TG Group Members", category: "Telegram", rateHint: "₹33/1k", kw: "telegram group members" },
  { key: "tg-post-auto-views", label: "Telegram Auto Post Views", short: "TG Auto Views", category: "Telegram", rateHint: "₹2/1k", kw: "telegram auto post views" },
  { key: "tg-emoji-post-react", label: "Telegram Heart & Fire Reactions", short: "TG Reactions", category: "Telegram", rateHint: "₹8/1k", kw: "telegram post reactions" },
  { key: "tg-poll-vote-boost", label: "Telegram Contest Poll Votes", short: "TG Poll Votes", category: "Telegram", rateHint: "₹11/1k", kw: "telegram poll votes cheap" },
  { key: "tg-bot-start-boost", label: "Telegram Bot Start Users", short: "TG Bot Users", category: "Telegram", rateHint: "₹29/1k", kw: "telegram bot start users" },

  // WhatsApp (4)
  { key: "wa-ch-ind-followers", label: "WhatsApp Channel Indian Followers", short: "WA Channel Followers", category: "WhatsApp", rateHint: "₹40/1k", kw: "whatsapp channel followers india" },
  { key: "wa-ch-nondrop-mem", label: "WhatsApp Channel Non-Drop Members", short: "WA Non-Drop Members", category: "WhatsApp", rateHint: "₹55/1k", kw: "whatsapp channel non drop members" },
  { key: "wa-ch-emoji-react", label: "WhatsApp Channel Emoji Reactions", short: "WA Reactions", category: "WhatsApp", rateHint: "₹17/1k", kw: "whatsapp channel emoji reactions" },
  { key: "wa-biz-authority-pack", label: "WhatsApp Business Channel Growth", short: "WA Business Pack", category: "WhatsApp", rateHint: "₹44/1k", kw: "whatsapp business channel growth" },

  // Twitter, TikTok, Other & Resellers (8)
  { key: "x-ind-real-followers", label: "Twitter (X) Real Followers", short: "X Followers", category: "Twitter", rateHint: "₹52/1k", kw: "twitter x followers india" },
  { key: "x-post-viral-reach", label: "Twitter (X) Likes & Retweets", short: "X Likes & RT", category: "Twitter", rateHint: "₹22/1k", kw: "twitter likes retweets panel" },
  { key: "tt-fyp-viral-views", label: "TikTok FYP Viral Views", short: "TikTok FYP Views", category: "TikTok", rateHint: "₹1/1k", kw: "tiktok viral fyp views" },
  { key: "tt-hq-followers-pack", label: "TikTok HQ Non-Drop Followers", short: "TikTok Followers", category: "TikTok", rateHint: "₹36/1k", kw: "tiktok non drop followers" },
  { key: "snap-spotlight-boost", label: "Snapchat Spotlight Views", short: "Snapchat Views", category: "Other", rateHint: "₹18/1k", kw: "snapchat spotlight views india" },
  { key: "threads-growth-pack", label: "Meta Threads Followers & Likes", short: "Threads Growth", category: "Other", rateHint: "₹26/1k", kw: "threads followers likes india" },
  { key: "spotify-artist-plays", label: "Spotify Track Plays & Followers", short: "Spotify Plays", category: "Other", rateHint: "₹34/1k", kw: "spotify plays followers india" },
  { key: "smm-reseller-api-ind", label: "Direct SMM Reseller API Panel", short: "SMM Reseller API", category: "Resellers", rateHint: "Wholesale", kw: "direct smm reseller api india" }
];

interface OnlineQuerySpec {
  key: string;
  label: string;
  isHinglish: boolean;
}

const ONLINE_QUERIES_40: OnlineQuerySpec[] = [
  { key: "kaise-khareede", label: "Kaise Khareede", isHinglish: true },
  { key: "sabse-sasta-panel", label: "Sabse Sasta Panel", isHinglish: true },
  { key: "top-trusted-site", label: "Top Trusted Site", isHinglish: false },
  { key: "real-active-le", label: "Real Active Kaise Le", isHinglish: true },
  { key: "bina-drop-guarantee", label: "Non-Drop Guarantee", isHinglish: false },
  { key: "instant-start-trick", label: "Instant Start Method", isHinglish: true },
  { key: "hindi-full-guide", label: "Hindi Full Guide", isHinglish: true },
  { key: "wholesale-rate-list", label: "Wholesale Rate List", isHinglish: false },
  { key: "direct-provider-in", label: "Direct Provider India", isHinglish: false },
  { key: "paytm-qr-order", label: "Paytm QR Order", isHinglish: true },
  { key: "phonepe-auto-add", label: "PhonePe Auto Add", isHinglish: true },
  { key: "gpay-upi-panel", label: "GPay UPI Panel", isHinglish: true },
  { key: "fampay-easy-order", label: "FamPay Easy Order", isHinglish: true },
  { key: "zero-password-buy", label: "Zero Password Order", isHinglish: false },
  { key: "safe-growth-plan", label: "Safe Growth Plan", isHinglish: false },
  { key: "bulk-order-discount", label: "Bulk Order Discount", isHinglish: false },
  { key: "reseller-profit-hub", label: "Reseller Profit Rates", isHinglish: false },
  { key: "fast-creator-boost", label: "Fast Creator Boost", isHinglish: false },
  { key: "viral-reach-setup", label: "Viral Reach Setup", isHinglish: false },
  { key: "monetize-fast-track", label: "Monetize Fast Track", isHinglish: false },
  { key: "new-channel-start", label: "New Channel Start", isHinglish: true },
  { key: "10-rs-starter-pack", label: "₹10 Starter Pack", isHinglish: true },
  { key: "20-rs-budget-pack", label: "₹20 Budget Pack", isHinglish: true },
  { key: "50-rs-power-pack", label: "₹50 Power Pack", isHinglish: true },
  { key: "100-rs-combo-deal", label: "₹100 Combo Deal", isHinglish: true },
  { key: "1k-fast-target", label: "1K Fast Target", isHinglish: false },
  { key: "5k-growth-target", label: "5K Growth Target", isHinglish: false },
  { key: "10k-authority-pack", label: "10K Authority Pack", isHinglish: false },
  { key: "daily-auto-delivery", label: "Daily Auto Delivery", isHinglish: false },
  { key: "no-app-download", label: "Bina App Download", isHinglish: true },
  { key: "no-coin-collect", label: "Bina Coin Collect", isHinglish: true },
  { key: "mobile-se-order", label: "Mobile Se Order", isHinglish: true },
  { key: "refill-safe-panel", label: "Refill Safe Panel", isHinglish: false },
  { key: "cancel-auto-refund", label: "Auto Refund Safe", isHinglish: false },
  { key: "asli-indian-panel", label: "Asli Indian Panel", isHinglish: true },
  { key: "best-rate-2026", label: "Best Rate 2026", isHinglish: false },
  { key: "24x7-upi-service", label: "24x7 UPI Service", isHinglish: false },
  { key: "cheap-smm-online", label: "Cheapest Online", isHinglish: false },
  { key: "organic-look-boost", label: "Organic Look Boost", isHinglish: false },
  { key: "verified-smm-site", label: "Verified SMM Site", isHinglish: false }
];

interface OnlineAngleSpec {
  key: string;
  label: string;
}

const ONLINE_ANGLES_25: OnlineAngleSpec[] = [
  { key: "new-indian-creators", label: "New Indian Creators" },
  { key: "small-business-brands", label: "Small Business Brands" },
  { key: "yt-monetize-goal", label: "Monetization Goal" },
  { key: "ig-brand-deals", label: "Brand Sponsorships" },
  { key: "local-shop-promo", label: "Local Shop Promo" },
  { key: "agency-resellers", label: "Agency Resellers" },
  { key: "daily-reels-makers", label: "Daily Reels Makers" },
  { key: "gaming-streamers-in", label: "Gaming Streamers" },
  { key: "music-artists-promo", label: "Music Artists" },
  { key: "students-low-budget", label: "Students Low Budget" },
  { key: "women-entrepreneurs", label: "Women Entrepreneurs" },
  { key: "fashion-sellers-in", label: "Fashion Sellers" },
  { key: "coaching-teachers-in", label: "Coaching & Teachers" },
  { key: "hindi-audience-pages", label: "Hindi Audience Pages" },
  { key: "trusted-profile-look", label: "Trusted Profile Look" },
  { key: "fast-24x7-delivery", label: "24x7 Fast Delivery" },
  { key: "refill-protected-on", label: "Refill Protected" },
  { key: "no-otp-safe-online", label: "No OTP Required" },
  { key: "auto-refund-secure", label: "Auto Refund Secure" },
  { key: "direct-api-rates", label: "Direct API Rates" },
  { key: "first-time-buyers", label: "First-Time Buyers" },
  { key: "starter-100-to-1k", label: "100 to 1K Starter" },
  { key: "influencer-10k-goal", label: "10K Influencer Goal" },
  { key: "brand-50k-authority", label: "50K Brand Authority" },
  { key: "viral-100k-scale", label: "100K Viral Scale" }
];

// 50 × 40 × 25 = 50,000 exclusive pages for pyaresmmpanel.online!
export const ONLINE_50K_COUNT =
  ONLINE_SERVICES_50.length * ONLINE_QUERIES_40.length * ONLINE_ANGLES_25.length; // 50,000

const onlineSvcByKey = new Map<string, number>();
ONLINE_SERVICES_50.forEach((s, i) => onlineSvcByKey.set(s.key, i));

const onlineQueryByKey = new Map<string, number>();
ONLINE_QUERIES_40.forEach((q, i) => onlineQueryByKey.set(q.key, i));

const onlineAngleByKey = new Map<string, number>();
ONLINE_ANGLES_25.forEach((a, i) => onlineAngleByKey.set(a.key, i));

function buildOnline50kConfig(sIdx: number, qIdx: number, aIdx: number): VirtualLandingPageConfig {
  const svc = ONLINE_SERVICES_50[sIdx];
  const qry = ONLINE_QUERIES_40[qIdx];
  const ang = ONLINE_ANGLES_25[aIdx];
  const slug = `${svc.key}-${qry.key}-${ang.key}`;

  const rawTitle = qry.isHinglish
    ? `${svc.short} ${qry.label} (${ang.label}) | Pyare SMM`
    : `${svc.label} — ${qry.label} for ${ang.label}`;
  const title =
    rawTitle.length <= 64
      ? rawTitle
      : `${svc.short} ${qry.label} – Pyare SMM Online`;

  const h1 = qry.isHinglish
    ? `${svc.label} ${qry.label} — ${ang.label} (PyareSMMPanel.online)`
    : `${svc.label}: ${qry.label} for ${ang.label}`;

  const metaDesc = qry.isHinglish
    ? `${ang.label} ke liye ${svc.label} (${qry.label}) sirf ${svc.rateHint} se shuru on PyareSMMPanel.online. Bina password public link, PhonePe/Paytm UPI QR aur fast refill.`
    : `Get ${svc.label} (${qry.label}) built for ${ang.label} starting near ${svc.rateHint} on PyareSMMPanel.online. Zero password needed, instant UPI QR & auto-refund.`;

  const introText = qry.isHinglish
    ? `PyareSMMPanel.online par ${ang.label} ke liye ${svc.label} (${qry.label}) bina kisi risky app ya password ke sidha wholesale rate ${svc.rateHint} par uplabdh hai. Apna public ${svc.category} link paste karein, PhonePe/Paytm/GPay/FamPay QR se ₹10+ add karein aur 0–5 minute mein order shuru karein.`
    : `Built for ${ang.label}, PyareSMMPanel.online offers ${svc.label} (${qry.label}) starting near ${svc.rateHint} with automated fulfillment, public-link safety, and 24/7 UPI QR wallet deposits.`;

  return {
    slug,
    title,
    metaDesc: metaDesc.slice(0, 160),
    keywords: [
      `${svc.kw} ${qry.label.toLowerCase()}`,
      `${svc.kw} ${ang.label.toLowerCase()}`,
      `${svc.category.toLowerCase()} smm panel online`,
      "pyaresmmpanel.online",
      "pyare smm panel"
    ],
    h1,
    mainKeyword: `${svc.short} — ${qry.label}`,
    secondaryKeyword: `${svc.label} (${ang.label})`,
    focusTopic: `${svc.label} ${qry.label} specially tailored for ${ang.label} on pyaresmmpanel.online`,
    category: svc.category,
    introText,
    isHinglish: qry.isHinglish
  };
}

function parseOnline50kSlug(slug: string): { sIdx: number; qIdx: number; aIdx: number; offset: number } | null {
  if (!slug) return null;
  for (let aIdx = 0; aIdx < ONLINE_ANGLES_25.length; aIdx++) {
    const aSuffix = `-${ONLINE_ANGLES_25[aIdx].key}`;
    if (!slug.endsWith(aSuffix)) continue;
    const rest = slug.slice(0, slug.length - aSuffix.length);
    for (let sIdx = 0; sIdx < ONLINE_SERVICES_50.length; sIdx++) {
      const sPrefix = `${ONLINE_SERVICES_50[sIdx].key}-`;
      if (!rest.startsWith(sPrefix)) continue;
      const qPart = rest.slice(sPrefix.length);
      const qIdx = onlineQueryByKey.get(qPart);
      if (qIdx !== undefined) {
        const offset = (sIdx * ONLINE_QUERIES_40.length + qIdx) * ONLINE_ANGLES_25.length + aIdx;
        return { sIdx, qIdx, aIdx, offset };
      }
    }
  }
  return null;
}

export function getOnline50kBySlug(slug: string): VirtualLandingPageConfig | null {
  const coords = parseOnline50kSlug(slug);
  if (!coords) return null;
  return buildOnline50kConfig(coords.sIdx, coords.qIdx, coords.aIdx);
}

export function getOnline50kIndexBySlug(slug: string): number {
  const coords = parseOnline50kSlug(slug);
  return coords ? coords.offset : -1;
}

export function getOnline50kAt(offset: number): VirtualLandingPageConfig | null {
  if (offset < 0 || offset >= ONLINE_50K_COUNT) return null;
  const perSvc = ONLINE_QUERIES_40.length * ONLINE_ANGLES_25.length;
  const sIdx = Math.floor(offset / perSvc);
  const rem = offset % perSvc;
  const qIdx = Math.floor(rem / ONLINE_ANGLES_25.length);
  const aIdx = rem % ONLINE_ANGLES_25.length;
  return buildOnline50kConfig(sIdx, qIdx, aIdx);
}

export function getOnline50kSlugAndPriorityAt(offset: number): { slug: string; priority: string } | null {
  if (offset < 0 || offset >= ONLINE_50K_COUNT) return null;
  const perSvc = ONLINE_QUERIES_40.length * ONLINE_ANGLES_25.length;
  const sIdx = Math.floor(offset / perSvc);
  const rem = offset % perSvc;
  const qIdx = Math.floor(rem / ONLINE_ANGLES_25.length);
  const aIdx = rem % ONLINE_ANGLES_25.length;
  return {
    slug: `${ONLINE_SERVICES_50[sIdx].key}-${ONLINE_QUERIES_40[qIdx].key}-${ONLINE_ANGLES_25[aIdx].key}`,
    priority: ONLINE_QUERIES_40[qIdx].isHinglish ? "0.9" : "0.85"
  };
}

export function getOnline50kCategoryCounts(): Record<string, number> {
  const counts: Record<string, number> = {
    Instagram: 0,
    YouTube: 0,
    Facebook: 0,
    WhatsApp: 0,
    Telegram: 0,
    Twitter: 0,
    TikTok: 0,
    Other: 0
  };
  const perSvc = ONLINE_QUERIES_40.length * ONLINE_ANGLES_25.length;
  for (const s of ONLINE_SERVICES_50) {
    if (s.category in counts) counts[s.category] += perSvc;
    else counts.Other += perSvc;
  }
  return counts;
}

export function searchOnline50k(
  query: string,
  categoryFilter: string,
  limit = 20
): VirtualLandingPageConfig[] {
  const results: VirtualLandingPageConfig[] = [];
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const known = new Set(["Instagram", "YouTube", "Facebook", "WhatsApp", "Telegram", "Twitter", "TikTok"]);

  for (let sIdx = 0; sIdx < ONLINE_SERVICES_50.length; sIdx++) {
    const svc = ONLINE_SERVICES_50[sIdx];
    if (categoryFilter && categoryFilter !== "All" && categoryFilter !== "Recommended" && categoryFilter !== "Hinglish Guides") {
      if (categoryFilter === "Other" ? known.has(svc.category) : svc.category !== categoryFilter) continue;
    }
    for (let qIdx = 0; qIdx < ONLINE_QUERIES_40.length; qIdx++) {
      const qry = ONLINE_QUERIES_40[qIdx];
      if (categoryFilter === "Hinglish Guides" && !qry.isHinglish) continue;
      for (let aIdx = 0; aIdx < ONLINE_ANGLES_25.length; aIdx++) {
        const ang = ONLINE_ANGLES_25[aIdx];
        if (tokens.length > 0) {
          const hay = `${svc.key} ${svc.label.toLowerCase()} ${qry.key} ${qry.label.toLowerCase()} ${ang.key} ${ang.label.toLowerCase()}`;
          if (!tokens.every((t) => hay.includes(t))) continue;
        }
        results.push(buildOnline50kConfig(sIdx, qIdx, aIdx));
        if (results.length >= limit) return results;
      }
    }
  }
  return results;
}
