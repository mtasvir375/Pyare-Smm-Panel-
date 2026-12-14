export interface VirtualLandingPageConfig {
  slug: string;
  title: string;
  metaDesc: string;
  keywords: string[];
  h1: string;
  mainKeyword: string;
  secondaryKeyword: string;
  focusTopic: string;
  category: string;
  introText: string;
  isHinglish?: boolean;
}

interface SvcSpec {
  key: string;
  label: string;
  short: string;
  category: string;
  rateHint: string;
  kw: string;
}

const SERVICES_125: SvcSpec[] = [
  // Instagram (25)
  { key: "ig-followers", label: "Instagram Followers", short: "IG Followers", category: "Instagram", rateHint: "₹12/1k", kw: "instagram followers" },
  { key: "ig-indian-followers", label: "Indian Instagram Followers", short: "Indian IG Followers", category: "Instagram", rateHint: "₹22/1k", kw: "indian instagram followers" },
  { key: "ig-real-followers", label: "Real Instagram Followers", short: "Real IG Followers", category: "Instagram", rateHint: "₹28/1k", kw: "real instagram followers" },
  { key: "ig-nondrop-followers", label: "Non-Drop Instagram Followers", short: "Non-Drop IG Followers", category: "Instagram", rateHint: "₹25/1k", kw: "non drop instagram followers" },
  { key: "ig-girls-followers", label: "Instagram Girls Followers", short: "IG Girls Followers", category: "Instagram", rateHint: "₹35/1k", kw: "instagram girls followers" },
  { key: "ig-vip-followers", label: "Instagram VIP HQ Followers", short: "IG VIP Followers", category: "Instagram", rateHint: "₹45/1k", kw: "instagram vip followers" },
  { key: "ig-reels-views", label: "Instagram Reels Views", short: "IG Reels Views", category: "Instagram", rateHint: "₹1/1k", kw: "instagram reels views" },
  { key: "ig-reels-likes", label: "Instagram Reels Likes", short: "IG Reels Likes", category: "Instagram", rateHint: "₹4/1k", kw: "instagram reels likes" },
  { key: "ig-reels-shares", label: "Instagram Reels Shares", short: "IG Reels Shares", category: "Instagram", rateHint: "₹8/1k", kw: "instagram reels shares" },
  { key: "ig-reels-saves", label: "Instagram Reels Saves", short: "IG Reels Saves", category: "Instagram", rateHint: "₹10/1k", kw: "instagram reels saves" },
  { key: "ig-post-likes", label: "Instagram Post Likes", short: "IG Likes", category: "Instagram", rateHint: "₹4/1k", kw: "instagram likes" },
  { key: "ig-indian-likes", label: "Indian Instagram Likes", short: "Indian IG Likes", category: "Instagram", rateHint: "₹9/1k", kw: "indian instagram likes" },
  { key: "ig-auto-likes", label: "Instagram Auto Likes", short: "IG Auto Likes", category: "Instagram", rateHint: "₹6/1k", kw: "instagram auto likes" },
  { key: "ig-story-views", label: "Instagram Story Views", short: "IG Story Views", category: "Instagram", rateHint: "₹5/1k", kw: "instagram story views" },
  { key: "ig-live-views", label: "Instagram Live Video Views", short: "IG Live Views", category: "Instagram", rateHint: "₹40/1k", kw: "instagram live views" },
  { key: "ig-custom-comments", label: "Instagram Custom Comments", short: "IG Comments", category: "Instagram", rateHint: "₹25/1k", kw: "instagram comments" },
  { key: "ig-indian-comments", label: "Indian Instagram Comments", short: "Indian IG Comments", category: "Instagram", rateHint: "₹35/1k", kw: "indian instagram comments" },
  { key: "ig-profile-visits", label: "Instagram Profile Visits", short: "IG Profile Visits", category: "Instagram", rateHint: "₹6/1k", kw: "instagram profile visits" },
  { key: "ig-reach-impressions", label: "Instagram Reach & Impressions", short: "IG Reach", category: "Instagram", rateHint: "₹4/1k", kw: "instagram reach impressions" },
  { key: "ig-channel-members", label: "Instagram Broadcast Channel Members", short: "IG Channel Members", category: "Instagram", rateHint: "₹32/1k", kw: "instagram broadcast channel members" },
  { key: "ig-reposts", label: "Instagram Post Reposts", short: "IG Reposts", category: "Instagram", rateHint: "₹15/1k", kw: "instagram reposts" },
  { key: "ig-monetization-pack", label: "Instagram Creator Growth Pack", short: "IG Creator Pack", category: "Instagram", rateHint: "₹20/1k", kw: "instagram creator pack" },
  { key: "ig-blue-tick-boost", label: "Instagram Verified Trust Followers", short: "IG Brand Trust", category: "Instagram", rateHint: "₹26/1k", kw: "instagram followers for blue tick" },
  { key: "ig-collab-reels", label: "Instagram Collab Reel Viral Views", short: "IG Collab Reels", category: "Instagram", rateHint: "₹2/1k", kw: "instagram collab reels views" },
  { key: "ig-story-poll-votes", label: "Instagram Story Poll & Contest Votes", short: "IG Story Votes", category: "Instagram", rateHint: "₹18/1k", kw: "instagram story poll votes" },

  // YouTube (18)
  { key: "yt-subscribers", label: "YouTube Subscribers", short: "YT Subscribers", category: "YouTube", rateHint: "₹180/1k", kw: "youtube subscribers" },
  { key: "yt-nondrop-subscribers", label: "Non-Drop YouTube Subscribers", short: "Non-Drop YT Subs", category: "YouTube", rateHint: "₹240/1k", kw: "non drop youtube subscribers" },
  { key: "yt-watch-time", label: "YouTube 4000 Hours Watch Time", short: "YT Watch Time", category: "YouTube", rateHint: "Wholesale", kw: "youtube 4000 hours watch time" },
  { key: "yt-monetization", label: "YouTube Channel Monetization Pack", short: "YT Monetization", category: "YouTube", rateHint: "Wholesale", kw: "youtube monetization pack" },
  { key: "yt-video-views", label: "YouTube Video Views", short: "YT Views", category: "YouTube", rateHint: "₹45/1k", kw: "youtube views" },
  { key: "yt-high-retention-views", label: "YouTube High Retention Views", short: "YT Retention Views", category: "YouTube", rateHint: "₹65/1k", kw: "high retention youtube views" },
  { key: "yt-indian-views", label: "Indian YouTube Views", short: "Indian YT Views", category: "YouTube", rateHint: "₹55/1k", kw: "indian youtube views" },
  { key: "yt-shorts-views", label: "YouTube Shorts Views", short: "YT Shorts Views", category: "YouTube", rateHint: "₹15/1k", kw: "youtube shorts views" },
  { key: "yt-shorts-likes", label: "YouTube Shorts Likes", short: "YT Shorts Likes", category: "YouTube", rateHint: "₹18/1k", kw: "youtube shorts likes" },
  { key: "yt-video-likes", label: "YouTube Video Likes", short: "YT Likes", category: "YouTube", rateHint: "₹20/1k", kw: "youtube likes" },
  { key: "yt-live-viewers", label: "YouTube Live Stream Viewers", short: "YT Live Viewers", category: "YouTube", rateHint: "₹60/1k", kw: "youtube live viewers" },
  { key: "yt-premiere-views", label: "YouTube Premiere Waiting Views", short: "YT Premiere Views", category: "YouTube", rateHint: "₹50/1k", kw: "youtube premiere views" },
  { key: "yt-comments", label: "YouTube Custom Comments", short: "YT Comments", category: "YouTube", rateHint: "₹90/1k", kw: "youtube comments" },
  { key: "yt-shares", label: "YouTube Video Shares", short: "YT Shares", category: "YouTube", rateHint: "₹25/1k", kw: "youtube shares" },
  { key: "yt-adwords-views", label: "YouTube Ads Discovery Views", short: "YT Ad Views", category: "YouTube", rateHint: "₹75/1k", kw: "youtube ads views" },
  { key: "yt-gaming-views", label: "YouTube Gaming & BGMI Views", short: "YT Gaming Views", category: "YouTube", rateHint: "₹42/1k", kw: "youtube gaming views india" },
  { key: "yt-podcast-views", label: "YouTube Podcast Video Views", short: "YT Podcast Views", category: "YouTube", rateHint: "₹55/1k", kw: "youtube podcast views" },
  { key: "yt-community-votes", label: "YouTube Community Poll Votes", short: "YT Poll Votes", category: "YouTube", rateHint: "₹24/1k", kw: "youtube poll votes" },

  // Facebook (15)
  { key: "fb-page-followers", label: "Facebook Page Followers", short: "FB Page Followers", category: "Facebook", rateHint: "₹25/1k", kw: "facebook page followers" },
  { key: "fb-profile-followers", label: "Facebook Profile Followers", short: "FB Profile Followers", category: "Facebook", rateHint: "₹22/1k", kw: "facebook profile followers" },
  { key: "fb-page-likes", label: "Facebook Page Likes", short: "FB Page Likes", category: "Facebook", rateHint: "₹32/1k", kw: "facebook page likes" },
  { key: "fb-reels-views", label: "Facebook Reels Views", short: "FB Reels Views", category: "Facebook", rateHint: "₹4/1k", kw: "facebook reels views" },
  { key: "fb-reels-likes", label: "Facebook Reels Likes", short: "FB Reels Likes", category: "Facebook", rateHint: "₹10/1k", kw: "facebook reels likes" },
  { key: "fb-video-views", label: "Facebook Video Views", short: "FB Video Views", category: "Facebook", rateHint: "₹8/1k", kw: "facebook video views" },
  { key: "fb-60k-watchtime", label: "Facebook 60k Watch Time Minutes", short: "FB 60k Minutes", category: "Facebook", rateHint: "Wholesale", kw: "facebook 60k watch time" },
  { key: "fb-post-likes", label: "Facebook Post Likes", short: "FB Post Likes", category: "Facebook", rateHint: "₹12/1k", kw: "facebook post likes" },
  { key: "fb-emoji-reactions", label: "Facebook Post Emoji Reactions", short: "FB Emoji Reactions", category: "Facebook", rateHint: "₹18/1k", kw: "facebook reactions" },
  { key: "fb-live-viewers", label: "Facebook Live Stream Viewers", short: "FB Live Viewers", category: "Facebook", rateHint: "₹55/1k", kw: "facebook live viewers" },
  { key: "fb-group-members", label: "Facebook Group Members", short: "FB Group Members", category: "Facebook", rateHint: "₹38/1k", kw: "facebook group members" },
  { key: "fb-post-shares", label: "Facebook Post & Video Shares", short: "FB Shares", category: "Facebook", rateHint: "₹20/1k", kw: "facebook post shares" },
  { key: "fb-comments", label: "Facebook Custom Comments", short: "FB Comments", category: "Facebook", rateHint: "₹45/1k", kw: "facebook comments" },
  { key: "fb-indian-followers", label: "Indian Facebook Followers", short: "Indian FB Followers", category: "Facebook", rateHint: "₹35/1k", kw: "indian facebook followers" },
  { key: "fb-reels-monetization", label: "Facebook Reels Bonus Reach Boost", short: "FB Reels Bonus", category: "Facebook", rateHint: "₹6/1k", kw: "facebook reels monetization boost" },

  // WhatsApp (11)
  { key: "wa-channel-followers", label: "WhatsApp Channel Followers", short: "WA Channel Followers", category: "WhatsApp", rateHint: "₹42/1k", kw: "whatsapp channel followers" },
  { key: "wa-indian-followers", label: "Indian WhatsApp Channel Followers", short: "Indian WA Followers", category: "WhatsApp", rateHint: "₹55/1k", kw: "indian whatsapp channel followers" },
  { key: "wa-nondrop-members", label: "Non-Drop WhatsApp Channel Members", short: "Non-Drop WA Members", category: "WhatsApp", rateHint: "₹60/1k", kw: "non drop whatsapp channel members" },
  { key: "wa-emoji-reactions", label: "WhatsApp Channel Emoji Reactions", short: "WA Reactions", category: "WhatsApp", rateHint: "₹18/1k", kw: "whatsapp channel reactions" },
  { key: "wa-heart-reactions", label: "WhatsApp Channel Heart Reactions", short: "WA Heart Reactions", category: "WhatsApp", rateHint: "₹20/1k", kw: "whatsapp heart reactions" },
  { key: "wa-fire-reactions", label: "WhatsApp Channel Fire & Like Reactions", short: "WA Fire Reactions", category: "WhatsApp", rateHint: "₹20/1k", kw: "whatsapp fire reactions" },
  { key: "wa-channel-subscribers", label: "WhatsApp Channel Subscribers", short: "WA Subscribers", category: "WhatsApp", rateHint: "₹45/1k", kw: "whatsapp channel subscribers" },
  { key: "wa-business-growth", label: "WhatsApp Business Channel Followers", short: "WA Business Growth", category: "WhatsApp", rateHint: "₹50/1k", kw: "whatsapp business channel followers" },
  { key: "wa-post-boost", label: "WhatsApp Channel Post Boost", short: "WA Post Boost", category: "WhatsApp", rateHint: "₹22/1k", kw: "whatsapp channel post boost" },
  { key: "wa-verified-look", label: "WhatsApp Channel Authority Pack", short: "WA Authority Pack", category: "WhatsApp", rateHint: "₹48/1k", kw: "whatsapp channel authority" },
  { key: "wa-status-business-boost", label: "WhatsApp Channel Daily Updates Boost", short: "WA Updates Boost", category: "WhatsApp", rateHint: "₹38/1k", kw: "whatsapp channel updates followers" },

  // Telegram (13)
  { key: "tg-channel-members", label: "Telegram Channel Members", short: "TG Channel Members", category: "Telegram", rateHint: "₹28/1k", kw: "telegram channel members" },
  { key: "tg-nondrop-members", label: "Non-Drop Telegram Channel Members", short: "Non-Drop TG Members", category: "Telegram", rateHint: "₹38/1k", kw: "non drop telegram members" },
  { key: "tg-indian-subscribers", label: "Indian Telegram Subscribers", short: "Indian TG Subs", category: "Telegram", rateHint: "₹42/1k", kw: "indian telegram subscribers" },
  { key: "tg-group-members", label: "Telegram Group Members", short: "TG Group Members", category: "Telegram", rateHint: "₹34/1k", kw: "telegram group members" },
  { key: "tg-post-views", label: "Telegram Post Views", short: "TG Post Views", category: "Telegram", rateHint: "₹2/1k", kw: "telegram post views" },
  { key: "tg-auto-views", label: "Telegram Auto Post Views", short: "TG Auto Views", category: "Telegram", rateHint: "₹3/1k", kw: "telegram auto post views" },
  { key: "tg-positive-reactions", label: "Telegram Positive Reactions", short: "TG Reactions", category: "Telegram", rateHint: "₹8/1k", kw: "telegram post reactions" },
  { key: "tg-custom-reactions", label: "Telegram Heart & Fire Reactions", short: "TG Emoji Reactions", category: "Telegram", rateHint: "₹10/1k", kw: "telegram emoji reactions" },
  { key: "tg-story-views", label: "Telegram Channel Story Views", short: "TG Story Views", category: "Telegram", rateHint: "₹6/1k", kw: "telegram story views" },
  { key: "tg-poll-votes", label: "Telegram Channel Poll Votes", short: "TG Poll Votes", category: "Telegram", rateHint: "₹12/1k", kw: "telegram poll votes" },
  { key: "tg-bot-start", label: "Telegram Bot Start Users", short: "TG Bot Users", category: "Telegram", rateHint: "₹30/1k", kw: "telegram bot start users" },
  { key: "tg-channel-boost", label: "Telegram Channel Premium Boosts", short: "TG Premium Boosts", category: "Telegram", rateHint: "Wholesale", kw: "telegram channel boost" },
  { key: "tg-giveaway-votes", label: "Telegram Giveaway & Contest Votes", short: "TG Contest Votes", category: "Telegram", rateHint: "₹15/1k", kw: "telegram contest votes" },

  // Twitter / X (10)
  { key: "tw-followers", label: "Twitter (X) Followers", short: "Twitter Followers", category: "Twitter", rateHint: "₹55/1k", kw: "twitter followers" },
  { key: "tw-indian-followers", label: "Indian Twitter (X) Followers", short: "Indian X Followers", category: "Twitter", rateHint: "₹75/1k", kw: "indian twitter followers" },
  { key: "tw-likes", label: "Twitter (X) Post Likes", short: "Twitter Likes", category: "Twitter", rateHint: "₹22/1k", kw: "twitter likes" },
  { key: "tw-retweets", label: "Twitter (X) Retweets", short: "Twitter Retweets", category: "Twitter", rateHint: "₹28/1k", kw: "twitter retweets" },
  { key: "tw-impressions", label: "Twitter (X) Tweet Impressions", short: "X Impressions", category: "Twitter", rateHint: "₹6/1k", kw: "twitter impressions" },
  { key: "tw-bookmarks", label: "Twitter (X) Tweet Bookmarks", short: "X Bookmarks", category: "Twitter", rateHint: "₹18/1k", kw: "twitter bookmarks" },
  { key: "tw-video-views", label: "Twitter (X) Video Views", short: "X Video Views", category: "Twitter", rateHint: "₹8/1k", kw: "twitter video views" },
  { key: "tw-poll-votes", label: "Twitter (X) Poll Votes", short: "X Poll Votes", category: "Twitter", rateHint: "₹25/1k", kw: "twitter poll votes" },
  { key: "tw-spaces-listeners", label: "Twitter (X) Spaces Listeners", short: "X Spaces Listeners", category: "Twitter", rateHint: "₹65/1k", kw: "twitter spaces listeners" },
  { key: "tw-comments", label: "Twitter (X) Custom Replies", short: "X Replies", category: "Twitter", rateHint: "₹70/1k", kw: "twitter comments replies" },

  // TikTok (12)
  { key: "tt-followers", label: "TikTok Followers", short: "TikTok Followers", category: "TikTok", rateHint: "₹35/1k", kw: "tiktok followers" },
  { key: "tt-nondrop-followers", label: "Non-Drop TikTok Followers", short: "Non-Drop TT Followers", category: "TikTok", rateHint: "₹48/1k", kw: "non drop tiktok followers" },
  { key: "tt-video-views", label: "TikTok Video Views", short: "TikTok Views", category: "TikTok", rateHint: "₹1/1k", kw: "tiktok views" },
  { key: "tt-fyp-views", label: "TikTok Viral FYP Views", short: "TT Viral Views", category: "TikTok", rateHint: "₹3/1k", kw: "tiktok fyp views" },
  { key: "tt-likes", label: "TikTok Video Likes", short: "TikTok Likes", category: "TikTok", rateHint: "₹8/1k", kw: "tiktok likes" },
  { key: "tt-shares", label: "TikTok Video Shares", short: "TikTok Shares", category: "TikTok", rateHint: "₹10/1k", kw: "tiktok shares" },
  { key: "tt-saves", label: "TikTok Favorites & Saves", short: "TikTok Saves", category: "TikTok", rateHint: "₹12/1k", kw: "tiktok saves favorites" },
  { key: "tt-live-viewers", label: "TikTok Live Stream Viewers", short: "TT Live Viewers", category: "TikTok", rateHint: "₹45/1k", kw: "tiktok live viewers" },
  { key: "tt-comments", label: "TikTok Custom Comments", short: "TikTok Comments", category: "TikTok", rateHint: "₹55/1k", kw: "tiktok comments" },
  { key: "tt-story-views", label: "TikTok Story Views", short: "TT Story Views", category: "TikTok", rateHint: "₹6/1k", kw: "tiktok story views" },
  { key: "tt-1k-live-pack", label: "TikTok 1k Live Unlock Followers", short: "TT 1k Live Pack", category: "TikTok", rateHint: "₹38/1k", kw: "tiktok 1000 followers live" },
  { key: "tt-10k-creator-pack", label: "TikTok 10k Creator Fund Followers", short: "TT 10k Pack", category: "TikTok", rateHint: "Wholesale", kw: "tiktok 10k followers" },

  // Resellers & Other (21)
  { key: "reseller-main-api", label: "Main Direct SMM Provider API", short: "Main SMM API", category: "Resellers", rateHint: "Wholesale", kw: "main smm provider api" },
  { key: "reseller-child-panel", label: "Wholesale SMM Child Panel", short: "SMM Child Panel", category: "Resellers", rateHint: "Wholesale", kw: "smm child panel india" },
  { key: "reseller-bulk-orders", label: "Bulk Agency SMM Panel", short: "Agency Bulk Panel", category: "Resellers", rateHint: "₹1+/1k", kw: "bulk smm panel india" },
  { key: "reseller-upi-panel", label: "24/7 Auto UPI SMM Reseller Panel", short: "UPI Reseller Panel", category: "Resellers", rateHint: "Wholesale", kw: "upi smm reseller panel" },
  { key: "smm-reseller-api-panel", label: "Cheapest Wholesale SMM Reseller India", short: "Wholesale SMM India", category: "Resellers", rateHint: "Wholesale", kw: "wholesale smm panel india" },
  { key: "website-seo-traffic", label: "Social Signal & Brand Discovery", short: "Brand Signals", category: "Resellers", rateHint: "Wholesale", kw: "social media marketing india" },
  { key: "snap-spotlight-views", label: "Snapchat Spotlight Views", short: "Snapchat Views", category: "Other", rateHint: "₹18/1k", kw: "snapchat spotlight views" },
  { key: "snap-subscribers", label: "Snapchat Public Profile Subscribers", short: "Snapchat Subs", category: "Other", rateHint: "₹85/1k", kw: "snapchat followers subscribers" },
  { key: "threads-followers", label: "Meta Threads Followers", short: "Threads Followers", category: "Other", rateHint: "₹28/1k", kw: "threads followers" },
  { key: "threads-likes", label: "Meta Threads Likes & Reposts", short: "Threads Likes", category: "Other", rateHint: "₹15/1k", kw: "threads likes" },
  { key: "moj-followers", label: "Moj App Followers & Views", short: "Moj Followers", category: "Other", rateHint: "₹25/1k", kw: "moj followers views" },
  { key: "sharechat-followers", label: "ShareChat Followers & Likes", short: "ShareChat Growth", category: "Other", rateHint: "₹25/1k", kw: "sharechat followers" },
  { key: "josh-app-views", label: "Josh App Video Views & Followers", short: "Josh App Growth", category: "Other", rateHint: "₹22/1k", kw: "josh app followers views" },
  { key: "linkedin-followers", label: "LinkedIn Page & Profile Followers", short: "LinkedIn Followers", category: "Other", rateHint: "₹95/1k", kw: "linkedin followers" },
  { key: "linkedin-connections", label: "LinkedIn Profile Connections", short: "LinkedIn Connections", category: "Other", rateHint: "₹110/1k", kw: "linkedin connections" },
  { key: "spotify-plays", label: "Spotify Track & Album Plays", short: "Spotify Plays", category: "Other", rateHint: "₹35/1k", kw: "spotify plays" },
  { key: "spotify-followers", label: "Spotify Artist & Playlist Followers", short: "Spotify Followers", category: "Other", rateHint: "₹45/1k", kw: "spotify followers" },
  { key: "discord-members", label: "Discord Server Members", short: "Discord Members", category: "Other", rateHint: "₹65/1k", kw: "discord server members" },
  { key: "twitch-followers", label: "Twitch Channel Followers & Live Views", short: "Twitch Followers", category: "Other", rateHint: "₹40/1k", kw: "twitch followers" },
  { key: "pinterest-followers", label: "Pinterest Followers & Pin Saves", short: "Pinterest Growth", category: "Other", rateHint: "₹55/1k", kw: "pinterest followers" },
  { key: "kick-live-viewers", label: "Kick Stream Followers & Viewers", short: "Kick Stream Growth", category: "Other", rateHint: "₹45/1k", kw: "kick live viewers" }
];

// MATRIX 1: 125 Services × 10 Qty/Budget × 10 Modifiers = 12,500 pages
interface QtySpec {
  key: string;
  label: string;
  short: string;
  isBudget?: boolean;
}

const QTY_TIERS_10: QtySpec[] = [
  { key: "100", label: "100", short: "100 Pack" },
  { key: "500", label: "500", short: "500 Pack" },
  { key: "1000", label: "1,000", short: "1K Pack" },
  { key: "2000", label: "2,000", short: "2K Pack" },
  { key: "5000", label: "5,000", short: "5K Pack" },
  { key: "10000", label: "10,000", short: "10K Pack" },
  { key: "50000", label: "50,000", short: "50K Pack" },
  { key: "under-10-rs", label: "₹10 Budget", short: "₹10 Pack", isBudget: true },
  { key: "under-20-rs", label: "₹20 Budget", short: "₹20 Pack", isBudget: true },
  { key: "under-50-rs", label: "₹50 Budget", short: "₹50 Pack", isBudget: true }
];

interface ModSpec {
  key: string;
  label: string;
  isHinglish: boolean;
  suffixEn: string;
  suffixHi: string;
}

const QTY_MODIFIERS_10: ModSpec[] = [
  { key: "kaise-badhaye-online", label: "Kaise Badhaye Online", isHinglish: true, suffixEn: "Online Growth Guide", suffixHi: "Online Kaise Badhaye" },
  { key: "sabse-sasta-rate", label: "Sabse Sasta Rate", isHinglish: true, suffixEn: "Lowest Wholesale Rate", suffixHi: "Sabse Sasta Rate" },
  { key: "bina-password-safe", label: "Bina Password Safe", isHinglish: true, suffixEn: "Zero Password Safe", suffixHi: "Bina Password 100% Safe" },
  { key: "paytm-phonepe-upi", label: "Paytm & PhonePe UPI", isHinglish: true, suffixEn: "Paytm PhonePe UPI QR", suffixHi: "Paytm & PhonePe UPI Se" },
  { key: "fampay-student-pack", label: "FamPay Student Pack", isHinglish: true, suffixEn: "FamPay UPI Compatible", suffixHi: "FamPay Student Pack" },
  { key: "instant-delivery-india", label: "Instant Delivery India", isHinglish: false, suffixEn: "Instant Delivery India", suffixHi: "Instant Delivery" },
  { key: "non-drop-refill-panel", label: "Non-Drop Refill", isHinglish: false, suffixEn: "Non-Drop Refill Guarantee", suffixHi: "Non-Drop Refill" },
  { key: "cheapest-smm-website", label: "Cheapest Website", isHinglish: false, suffixEn: "Cheapest SMM Website", suffixHi: "Sabse Sasti Website" },
  { key: "real-active-boost-2026", label: "2026 Real Boost", isHinglish: false, suffixEn: "2026 Real Growth Boost", suffixHi: "2026 Real Boost" },
  { key: "wholesale-reseller-rate", label: "Wholesale Rate", isHinglish: false, suffixEn: "Direct Wholesale Rate", suffixHi: "Direct Wholesale Rate" }
];

// MATRIX 2: 25 Niches × 20 Core Services × 20 Search Intents = 10,000 pages
interface NicheSpec {
  key: string;
  label: string;
  short: string;
  audience: string;
}

const NICHES_25: NicheSpec[] = [
  { key: "gaming-channel", label: "Gaming Channel", short: "Gaming", audience: "gaming creators aur streamers" },
  { key: "bgmi-freefire", label: "BGMI & Free Fire", short: "BGMI/FreeFire", audience: "BGMI aur Free Fire gamers" },
  { key: "reels-creator", label: "Reels Creator", short: "Reels Creator", audience: "short-video aur Reels creators" },
  { key: "comedy-vines", label: "Comedy & Vines", short: "Comedy", audience: "comedy aur skit influencers" },
  { key: "shayari-quotes", label: "Shayari & Status", short: "Shayari", audience: "Shayari, quote aur status pages" },
  { key: "motivation-speaker", label: "Motivation & Mindset", short: "Motivation", audience: "motivational speakers aur coaches" },
  { key: "cooking-food", label: "Cooking & Food Vlog", short: "Food/Cooking", audience: "home chefs aur food vloggers" },
  { key: "tech-unboxing", label: "Tech & Unboxing", short: "Tech Review", audience: "tech reviewers aur gadget channels" },
  { key: "cricket-sports", label: "Cricket & Sports", short: "Cricket", audience: "cricket highlights aur fantasy channels" },
  { key: "news-media", label: "News & Local Updates", short: "News Media", audience: "digital news portals aur local reporters" },
  { key: "coaching-education", label: "Coaching & Study", short: "Education", audience: "teachers, tutors aur coaching institutes" },
  { key: "upsc-ssc-study", label: "UPSC & SSC Study", short: "Govt Exam", audience: "competitive exam study channels" },
  { key: "fashion-boutique", label: "Fashion & Boutique", short: "Fashion", audience: "clothing brands, boutiques aur models" },
  { key: "meesho-seller", label: "Meesho & Online Store", short: "E-Commerce", audience: "Meesho, Amazon aur Instagram shop sellers" },
  { key: "beauty-salon", label: "Makeup & Salon", short: "Beauty/Makeup", audience: "makeup artists aur beauty parlours" },
  { key: "gym-fitness", label: "Gym & Fitness", short: "Fitness", audience: "fitness trainers aur gym influencers" },
  { key: "music-singer", label: "Music & Singer", short: "Music/Singer", audience: "independent singers, rappers aur DJs" },
  { key: "bhojpuri-creator", label: "Bhojpuri Creator", short: "Bhojpuri", audience: "Bhojpuri singers aur regional creators" },
  { key: "punjabi-artist", label: "Punjabi Music & Reels", short: "Punjabi", audience: "Punjabi artists aur song promoters" },
  { key: "marathi-creator", label: "Marathi Creator", short: "Marathi", audience: "Marathi creators aur local brands" },
  { key: "tamil-creator", label: "Tamil Creator", short: "Tamil", audience: "Tamil YouTubers aur Reels influencers" },
  { key: "telugu-creator", label: "Telugu Creator", short: "Telugu", audience: "Telugu creators aur entertainment pages" },
  { key: "bengali-creator", label: "Bengali Creator", short: "Bengali", audience: "Bengali vloggers aur artists" },
  { key: "gujarati-business", label: "Gujarati Business", short: "Gujarati", audience: "Gujarati D2C brands aur traders" },
  { key: "real-estate-property", label: "Real Estate & Property", short: "Real Estate", audience: "property dealers, builders aur agents" }
];

const NICHE_CORE_SERVICES_20: SvcSpec[] = [
  SERVICES_125[0],  // ig-followers
  SERVICES_125[1],  // ig-indian-followers
  SERVICES_125[3],  // ig-nondrop-followers
  SERVICES_125[6],  // ig-reels-views
  SERVICES_125[7],  // ig-reels-likes
  SERVICES_125[10], // ig-post-likes
  SERVICES_125[15], // ig-custom-comments
  SERVICES_125[25], // yt-subscribers
  SERVICES_125[27], // yt-watch-time
  SERVICES_125[29], // yt-video-views
  SERVICES_125[32], // yt-shorts-views
  SERVICES_125[34], // yt-video-likes
  SERVICES_125[43], // fb-page-followers
  SERVICES_125[46], // fb-reels-views
  SERVICES_125[49], // fb-60k-watchtime
  SERVICES_125[58], // wa-channel-followers
  SERVICES_125[61], // wa-emoji-reactions
  SERVICES_125[69], // tg-channel-members
  SERVICES_125[73], // tg-post-views
  SERVICES_125[92]  // tt-followers
];

interface NicheIntentSpec {
  key: string;
  label: string;
  isHinglish: boolean;
}

const NICHE_INTENTS_20: NicheIntentSpec[] = [
  { key: "grow-fast", label: "Fast Growth", isHinglish: false },
  { key: "viral-boost", label: "Viral Boost", isHinglish: false },
  { key: "followers-kaise-badhaye", label: "Kaise Badhaye", isHinglish: true },
  { key: "views-kaise-laye", label: "Views Kaise Laye", isHinglish: true },
  { key: "non-drop-pack", label: "Non-Drop Pack", isHinglish: false },
  { key: "upi-qr-order", label: "UPI QR Order", isHinglish: false },
  { key: "bina-password", label: "Bina Password", isHinglish: true },
  { key: "sasta-rate-india", label: "Sasta Rate India", isHinglish: true },
  { key: "1k-milestone", label: "1K Milestone", isHinglish: false },
  { key: "10k-boost", label: "10K Boost", isHinglish: false },
  { key: "monetize-fast", label: "Monetize Fast", isHinglish: false },
  { key: "sponsor-ready", label: "Sponsor Ready", isHinglish: false },
  { key: "explore-reach", label: "Explore Reach", isHinglish: false },
  { key: "real-engagement", label: "Real Engagement", isHinglish: false },
  { key: "2026-strategy", label: "2026 Strategy", isHinglish: false },
  { key: "daily-growth", label: "Daily Growth", isHinglish: false },
  { key: "new-page-start", label: "New Page Boost", isHinglish: true },
  { key: "instant-start", label: "Instant Start", isHinglish: false },
  { key: "reseller-pack", label: "Reseller Pack", isHinglish: false },
  { key: "best-website", label: "Best Website", isHinglish: true }
];

// MATRIX 3: 125 Indian Cities & Towns × 22 Top Services × 10 City Intents = 27,500 pages
const CITIES_125: { slug: string; name: string }[] = [
  { slug: "delhi", name: "Delhi" },
  { slug: "mumbai", name: "Mumbai" },
  { slug: "patna", name: "Patna" },
  { slug: "katihar", name: "Katihar" },
  { slug: "purnia", name: "Purnia" },
  { slug: "bhagalpur", name: "Bhagalpur" },
  { slug: "muzaffarpur", name: "Muzaffarpur" },
  { slug: "darbhanga", name: "Darbhanga" },
  { slug: "gaya", name: "Gaya" },
  { slug: "begusarai", name: "Begusarai" },
  { slug: "saharsa", name: "Saharsa" },
  { slug: "siwan", name: "Siwan" },
  { slug: "chhapra", name: "Chhapra" },
  { slug: "samastipur", name: "Samastipur" },
  { slug: "motihari", name: "Motihari" },
  { slug: "bettiah", name: "Bettiah" },
  { slug: "lucknow", name: "Lucknow" },
  { slug: "kanpur", name: "Kanpur" },
  { slug: "varanasi", name: "Varanasi" },
  { slug: "prayagraj", name: "Prayagraj" },
  { slug: "gorakhpur", name: "Gorakhpur" },
  { slug: "agra", name: "Agra" },
  { slug: "meerut", name: "Meerut" },
  { slug: "bareilly", name: "Bareilly" },
  { slug: "aligarh", name: "Aligarh" },
  { slug: "moradabad", name: "Moradabad" },
  { slug: "saharanpur", name: "Saharanpur" },
  { slug: "jhansi", name: "Jhansi" },
  { slug: "mathura", name: "Mathura" },
  { slug: "firozabad", name: "Firozabad" },
  { slug: "noida", name: "Noida" },
  { slug: "ghaziabad", name: "Ghaziabad" },
  { slug: "gurugram", name: "Gurugram" },
  { slug: "faridabad", name: "Faridabad" },
  { slug: "rohtak", name: "Rohtak" },
  { slug: "hisar", name: "Hisar" },
  { slug: "panipat", name: "Panipat" },
  { slug: "karnal", name: "Karnal" },
  { slug: "jaipur", name: "Jaipur" },
  { slug: "jodhpur", name: "Jodhpur" },
  { slug: "udaipur", name: "Udaipur" },
  { slug: "kota", name: "Kota" },
  { slug: "bikaner", name: "Bikaner" },
  { slug: "ajmer", name: "Ajmer" },
  { slug: "sikar", name: "Sikar" },
  { slug: "alwar", name: "Alwar" },
  { slug: "bhilwara", name: "Bhilwara" },
  { slug: "bhopal", name: "Bhopal" },
  { slug: "indore", name: "Indore" },
  { slug: "gwalior", name: "Gwalior" },
  { slug: "jabalpur", name: "Jabalpur" },
  { slug: "ujjain", name: "Ujjain" },
  { slug: "rewa", name: "Rewa" },
  { slug: "sagar", name: "Sagar" },
  { slug: "satna", name: "Satna" },
  { slug: "pune", name: "Pune" },
  { slug: "nagpur", name: "Nagpur" },
  { slug: "nashik", name: "Nashik" },
  { slug: "thane", name: "Thane" },
  { slug: "navi-mumbai", name: "Navi Mumbai" },
  { slug: "aurangabad", name: "Aurangabad" },
  { slug: "solapur", name: "Solapur" },
  { slug: "kolhapur", name: "Kolhapur" },
  { slug: "amravati", name: "Amravati" },
  { slug: "ahmedabad", name: "Ahmedabad" },
  { slug: "surat", name: "Surat" },
  { slug: "vadodara", name: "Vadodara" },
  { slug: "rajkot", name: "Rajkot" },
  { slug: "bhavnagar", name: "Bhavnagar" },
  { slug: "jamnagar", name: "Jamnagar" },
  { slug: "chandigarh", name: "Chandigarh" },
  { slug: "ludhiana", name: "Ludhiana" },
  { slug: "amritsar", name: "Amritsar" },
  { slug: "jalandhar", name: "Jalandhar" },
  { slug: "patiala", name: "Patiala" },
  { slug: "bathinda", name: "Bathinda" },
  { slug: "mohali", name: "Mohali" },
  { slug: "ranchi", name: "Ranchi" },
  { slug: "dhanbad", name: "Dhanbad" },
  { slug: "jamshedpur", name: "Jamshedpur" },
  { slug: "bokaro", name: "Bokaro" },
  { slug: "hazaribagh", name: "Hazaribagh" },
  { slug: "deoghar", name: "Deoghar" },
  { slug: "raipur", name: "Raipur" },
  { slug: "bilaspur", name: "Bilaspur" },
  { slug: "bhilai", name: "Bhilai" },
  { slug: "kolkata", name: "Kolkata" },
  { slug: "siliguri", name: "Siliguri" },
  { slug: "howrah", name: "Howrah" },
  { slug: "durgapur", name: "Durgapur" },
  { slug: "asansol", name: "Asansol" },
  { slug: "malda", name: "Malda" },
  { slug: "bhubaneswar", name: "Bhubaneswar" },
  { slug: "cuttack", name: "Cuttack" },
  { slug: "rourkela", name: "Rourkela" },
  { slug: "sambalpur", name: "Sambalpur" },
  { slug: "guwahati", name: "Guwahati" },
  { slug: "dibrugarh", name: "Dibrugarh" },
  { slug: "silchar", name: "Silchar" },
  { slug: "hyderabad", name: "Hyderabad" },
  { slug: "warangal", name: "Warangal" },
  { slug: "vijayawada", name: "Vijayawada" },
  { slug: "visakhapatnam", name: "Visakhapatnam" },
  { slug: "tirupati", name: "Tirupati" },
  { slug: "guntur", name: "Guntur" },
  { slug: "bengaluru", name: "Bengaluru" },
  { slug: "mysore", name: "Mysore" },
  { slug: "mangalore", name: "Mangalore" },
  { slug: "hubli", name: "Hubli" },
  { slug: "belagavi", name: "Belagavi" },
  { slug: "chennai", name: "Chennai" },
  { slug: "coimbatore", name: "Coimbatore" },
  { slug: "madurai", name: "Madurai" },
  { slug: "trichy", name: "Trichy" },
  { slug: "salem", name: "Salem" },
  { slug: "kochi", name: "Kochi" },
  { slug: "thiruvananthapuram", name: "Thiruvananthapuram" },
  { slug: "kozhikode", name: "Kozhikode" },
  { slug: "dehradun", name: "Dehradun" },
  { slug: "haridwar", name: "Haridwar" },
  { slug: "haldwani", name: "Haldwani" },
  { slug: "shimla", name: "Shimla" },
  { slug: "jammu", name: "Jammu" },
  { slug: "srinagar", name: "Srinagar" },
  { slug: "kishanganj", name: "Kishanganj" }
];

const CITY_SERVICES_22: SvcSpec[] = [
  SERVICES_125[0],  // ig-followers
  SERVICES_125[1],  // ig-indian-followers
  SERVICES_125[3],  // ig-nondrop-followers
  SERVICES_125[6],  // ig-reels-views
  SERVICES_125[7],  // ig-reels-likes
  SERVICES_125[10], // ig-post-likes
  SERVICES_125[11], // ig-indian-likes
  SERVICES_125[15], // ig-custom-comments
  SERVICES_125[25], // yt-subscribers
  SERVICES_125[27], // yt-watch-time
  SERVICES_125[29], // yt-video-views
  SERVICES_125[31], // yt-indian-views
  SERVICES_125[32], // yt-shorts-views
  SERVICES_125[43], // fb-page-followers
  SERVICES_125[46], // fb-reels-views
  SERVICES_125[49], // fb-60k-watchtime
  SERVICES_125[58], // wa-channel-followers
  SERVICES_125[61], // wa-emoji-reactions
  SERVICES_125[69], // tg-channel-members
  SERVICES_125[73], // tg-post-views
  SERVICES_125[82], // tw-followers
  SERVICES_125[92]  // tt-followers
];

interface CityIntentSpec {
  key: string;
  label: string;
  isHinglish: boolean;
}

const CITY_INTENTS_10: CityIntentSpec[] = [
  { key: "kaise-badhaye-in", label: "Kaise Badhaye", isHinglish: true },
  { key: "cheapest-panel-in", label: "Cheapest Panel", isHinglish: false },
  { key: "upi-order-in", label: "UPI Order", isHinglish: false },
  { key: "non-drop-in", label: "Non-Drop", isHinglish: false },
  { key: "best-website-in", label: "Best Website", isHinglish: false },
  { key: "instant-delivery-in", label: "Instant Delivery", isHinglish: false },
  { key: "sasta-rate-in", label: "Sabse Sasta Rate", isHinglish: true },
  { key: "reseller-in", label: "Reseller Panel", isHinglish: false },
  { key: "bina-password-in", label: "Bina Password", isHinglish: true },
  { key: "under-50-rs-in", label: "Under ₹50", isHinglish: true }
];

// Counts: 12,500 + 10,000 + 27,500 = 50,000 pages
export const MATRIX1_COUNT = SERVICES_125.length * QTY_TIERS_10.length * QTY_MODIFIERS_10.length; // 125 * 10 * 10 = 12,500
export const MATRIX2_COUNT = NICHES_25.length * NICHE_CORE_SERVICES_20.length * NICHE_INTENTS_20.length; // 25 * 20 * 20 = 10,000
export const MATRIX3_COUNT = CITIES_125.length * CITY_SERVICES_22.length * CITY_INTENTS_10.length; // 125 * 22 * 10 = 27,500
export const VIRTUAL_50K_COUNT = MATRIX1_COUNT + MATRIX2_COUNT + MATRIX3_COUNT; // 50,000

// Fast O(1) lookup indexes
const svcByKey = new Map<string, number>();
SERVICES_125.forEach((s, i) => svcByKey.set(s.key, i));

const qtyByKey = new Map<string, number>();
QTY_TIERS_10.forEach((q, i) => qtyByKey.set(q.key, i));

const modByKey = new Map<string, number>();
QTY_MODIFIERS_10.forEach((m, i) => modByKey.set(m.key, i));

const nicheByKey = new Map<string, number>();
NICHES_25.forEach((n, i) => nicheByKey.set(n.key, i));

const nicheSvcByKey = new Map<string, number>();
NICHE_CORE_SERVICES_20.forEach((s, i) => nicheSvcByKey.set(s.key, i));

const nicheIntentByKey = new Map<string, number>();
NICHE_INTENTS_20.forEach((it, i) => nicheIntentByKey.set(it.key, i));

const cityBySlug = new Map<string, number>();
CITIES_125.forEach((c, i) => cityBySlug.set(c.slug, i));

const citySvcByKey = new Map<string, number>();
CITY_SERVICES_22.forEach((s, i) => citySvcByKey.set(s.key, i));

const cityIntentByKey = new Map<string, number>();
CITY_INTENTS_10.forEach((it, i) => cityIntentByKey.set(it.key, i));

function buildMatrix1Config(sIdx: number, qIdx: number, mIdx: number): VirtualLandingPageConfig {
  const svc = SERVICES_125[sIdx];
  const qty = QTY_TIERS_10[qIdx];
  const mod = QTY_MODIFIERS_10[mIdx];
  const slug = `${svc.key}-${qty.key}-${mod.key}`;

  const rawTitle = mod.isHinglish
    ? qty.isBudget
      ? `${qty.label} Me ${svc.label} — ${mod.suffixHi} | Pyare SMM`
      : `${qty.label} ${svc.label} ${mod.suffixHi} (${svc.rateHint})`
    : qty.isBudget
      ? `Buy ${svc.label} ${qty.label} | ${mod.suffixEn}`
      : `Buy ${qty.label} ${svc.label} | ${mod.suffixEn} (${svc.rateHint})`;

  const title = rawTitle.length <= 72 ? rawTitle : `${qty.short} ${svc.short} ${mod.label} – Pyare SMM`;

  const metaDesc = mod.isHinglish
    ? `${qty.label} ${svc.label} ${mod.suffixHi} — sirf ${svc.rateHint} rate se shuru. Bina password public link delivery, Paytm/PhonePe/FamPay UPI QR aur 1-click Refill.`
    : `Get ${qty.label} ${svc.label} (${mod.suffixEn}) starting near ${svc.rateHint}. Safe password-free link processing, instant UPI QR deposit & auto-refund guarantee.`;

  const h1 = mod.isHinglish
    ? `${qty.label} ${svc.label} — ${mod.suffixHi} (2026)`
    : `${qty.label} ${svc.label} — ${mod.suffixEn}`;

  const introText = mod.isHinglish
    ? `${qty.label} ${svc.label} paane ka sabse safe aur sasta tarika Pyare SMM Panel par uplabdh hai. Bina password diye sirf apni public ${svc.category} link paste karein, PhonePe/Paytm/FamPay UPI QR se ₹10+ add karein aur 0-5 minute me fast start paayen.`
    : `Launch ${qty.label} ${svc.label} cleanly in seconds without sharing passwords. Our automated Indian network delivers ${mod.suffixEn.toLowerCase()} starting near ${svc.rateHint} with instant UPI QR deposits and live order tracking.`;

  return {
    slug,
    title,
    metaDesc,
    keywords: [
      `${qty.label.toLowerCase()} ${svc.kw}`,
      `${svc.kw} ${mod.label.toLowerCase()}`,
      `${svc.category.toLowerCase()} smm panel india`,
      `${qty.short.toLowerCase()} ${svc.short.toLowerCase()}`,
      "pyare smm panel"
    ],
    h1,
    mainKeyword: `${qty.label} ${svc.short} (${mod.label})`,
    secondaryKeyword: `${qty.label} ${svc.label}`,
    focusTopic: `${qty.label} ${svc.label} with ${mod.suffixEn.toLowerCase()} and instant UPI support`,
    category: svc.category,
    introText,
    isHinglish: mod.isHinglish
  };
}

function buildMatrix2Config(nIdx: number, sIdx: number, iIdx: number): VirtualLandingPageConfig {
  const niche = NICHES_25[nIdx];
  const svc = NICHE_CORE_SERVICES_20[sIdx];
  const intent = NICHE_INTENTS_20[iIdx];
  const slug = `${niche.key}-${svc.key}-${intent.key}`;

  const rawTitle = intent.isHinglish
    ? `${niche.label} Par ${svc.label} ${intent.label} (${svc.rateHint})`
    : `${svc.label} for ${niche.label} | ${intent.label} India`;

  const title = rawTitle.length <= 72 ? rawTitle : `${niche.short} ${svc.short} ${intent.label} – Pyare SMM`;

  const metaDesc = intent.isHinglish
    ? `${niche.audience} ke liye ${svc.label} ${intent.label} bina password ke. Wholesale rate ${svc.rateHint}, instant PhonePe/Paytm UPI aur 1-click Refill button.`
    : `Boost ${niche.label} with ${svc.label} (${intent.label}) starting near ${svc.rateHint}. Built for Indian ${niche.short} creators with safe public-link delivery & UPI QR.`;

  const h1 = intent.isHinglish
    ? `${niche.label} Ke Liye ${svc.label} — ${intent.label}`
    : `${svc.label} for ${niche.label} Creators — ${intent.label}`;

  const introText = intent.isHinglish
    ? `India ke ${niche.audience} apne channel aur page ko jaldi grow karne ke liye Pyare SMM Panel par ${svc.label} (${intent.label}) use karte hain. Sirf public URL daalein aur ₹10+ UPI QR se instant order shuru karein.`
    : `Tailored for ${niche.label} creators in India, our ${svc.label} (${intent.label}) packages build strong social proof and early algorithm velocity starting near ${svc.rateHint} with zero password risk.`;

  return {
    slug,
    title,
    metaDesc,
    keywords: [
      `${svc.kw} for ${niche.label.toLowerCase()}`,
      `${niche.short.toLowerCase()} ${svc.short.toLowerCase()}`,
      `${svc.category.toLowerCase()} ${niche.key.replace(/-/g, " ")} growth`,
      "pyare smm panel"
    ],
    h1,
    mainKeyword: `${niche.short} ${svc.short} (${intent.label})`,
    secondaryKeyword: `${svc.label} for ${niche.label}`,
    focusTopic: `${niche.audience} ke liye ${svc.label} aur ${intent.label}`,
    category: svc.category,
    introText,
    isHinglish: intent.isHinglish
  };
}

function buildMatrix3Config(cIdx: number, sIdx: number, iIdx: number): VirtualLandingPageConfig {
  const city = CITIES_125[cIdx];
  const svc = CITY_SERVICES_22[sIdx];
  const intent = CITY_INTENTS_10[iIdx];
  const slug = `${svc.key}-${intent.key}-${city.slug}`;

  const rawTitle = intent.isHinglish
    ? `${city.name} Me ${svc.label} ${intent.label} | Rate ${svc.rateHint}`
    : `${svc.label} in ${city.name} | ${intent.label} (${svc.rateHint})`;

  const title = rawTitle.length <= 72 ? rawTitle : `${svc.short} ${intent.label} ${city.name} – Pyare SMM`;

  const metaDesc = intent.isHinglish
    ? `${city.name} ke creators aur businesses ke liye ${svc.label} (${intent.label}) sabse saste rate ${svc.rateHint} me. PhonePe, Paytm, GPay UPI QR aur bina password safe delivery.`
    : `Order ${svc.label} in ${city.name} (${intent.label}) starting near ${svc.rateHint}. Safe password-free link processing, 24/7 UPI QR wallet recharge & auto-refund safety.`;

  const h1 = intent.isHinglish
    ? `${city.name} Me ${svc.label} — ${intent.label} (2026)`
    : `${svc.label} in ${city.name} — ${intent.label}`;

  const introText = intent.isHinglish
    ? `${city.name} ke influencers, local dukaan, coaching aur digital resellers Pyare SMM Panel par ${svc.label} (${intent.label}) direct wholesale rate (${svc.rateHint}) me order karte hain — bina kisi password ya OTP ke.`
    : `Creators, local businesses, and SMM resellers in ${city.name} rely on Pyare SMM Panel for fast ${svc.label} (${intent.label}) starting near ${svc.rateHint} with automated UPI QR deposits and refill protection.`;

  return {
    slug,
    title,
    metaDesc,
    keywords: [
      `${svc.kw} in ${city.name.toLowerCase()}`,
      `${svc.kw} ${intent.label.toLowerCase()} ${city.name.toLowerCase()}`,
      `smm panel ${city.name.toLowerCase()}`,
      "pyare smm panel"
    ],
    h1,
    mainKeyword: `${svc.short} ${intent.label} (${city.name})`,
    secondaryKeyword: `${svc.label} in ${city.name}`,
    focusTopic: `${city.name} creators & brands ke liye ${svc.label} (${intent.label})`,
    category: svc.category,
    introText,
    isHinglish: intent.isHinglish
  };
}

// Parse slug in O(1) across all 50,000 virtual combinations
interface ParsedVirtualCoords {
  matrix: 1 | 2 | 3;
  i: number;
  j: number;
  k: number;
  offset: number;
}

function parseVirtual50kSlug(slug: string): ParsedVirtualCoords | null {
  if (!slug) return null;

  // Try Matrix 3: {svc.key}-{intent.key}-{city.slug}
  for (let cIntentIdx = 0; cIntentIdx < CITY_INTENTS_10.length; cIntentIdx++) {
    const marker = `-${CITY_INTENTS_10[cIntentIdx].key}-`;
    const pos = slug.indexOf(marker);
    if (pos > 0) {
      const sPart = slug.slice(0, pos);
      const cPart = slug.slice(pos + marker.length);
      const sIdx = citySvcByKey.get(sPart);
      const cIdx = cityBySlug.get(cPart);
      if (sIdx !== undefined && cIdx !== undefined) {
        const offset =
          MATRIX1_COUNT +
          MATRIX2_COUNT +
          (cIdx * CITY_SERVICES_22.length + sIdx) * CITY_INTENTS_10.length +
          cIntentIdx;
        return { matrix: 3, i: cIdx, j: sIdx, k: cIntentIdx, offset };
      }
    }
  }

  // Try Matrix 1: {svc.key}-{qty.key}-{mod.key}
  for (let mIdx = 0; mIdx < QTY_MODIFIERS_10.length; mIdx++) {
    const modSuffix = `-${QTY_MODIFIERS_10[mIdx].key}`;
    if (slug.endsWith(modSuffix)) {
      const rest = slug.slice(0, slug.length - modSuffix.length);
      for (let qIdx = 0; qIdx < QTY_TIERS_10.length; qIdx++) {
        const qtySuffix = `-${QTY_TIERS_10[qIdx].key}`;
        if (rest.endsWith(qtySuffix)) {
          const svcPart = rest.slice(0, rest.length - qtySuffix.length);
          const sIdx = svcByKey.get(svcPart);
          if (sIdx !== undefined) {
            const offset = (sIdx * QTY_TIERS_10.length + qIdx) * QTY_MODIFIERS_10.length + mIdx;
            return { matrix: 1, i: sIdx, j: qIdx, k: mIdx, offset };
          }
        }
      }
    }
  }

  // Try Matrix 2: {niche.key}-{svc.key}-{intent.key}
  for (let iIdx = 0; iIdx < NICHE_INTENTS_20.length; iIdx++) {
    const iSuffix = `-${NICHE_INTENTS_20[iIdx].key}`;
    if (slug.endsWith(iSuffix)) {
      const rest = slug.slice(0, slug.length - iSuffix.length);
      for (let nIdx = 0; nIdx < NICHES_25.length; nIdx++) {
        const nPrefix = `${NICHES_25[nIdx].key}-`;
        if (rest.startsWith(nPrefix)) {
          const svcPart = rest.slice(nPrefix.length);
          const sIdx = nicheSvcByKey.get(svcPart);
          if (sIdx !== undefined) {
            const offset =
              MATRIX1_COUNT +
              (nIdx * NICHE_CORE_SERVICES_20.length + sIdx) * NICHE_INTENTS_20.length +
              iIdx;
            return { matrix: 2, i: nIdx, j: sIdx, k: iIdx, offset };
          }
        }
      }
    }
  }

  return null;
}

export function getVirtual50kBySlug(slug: string): VirtualLandingPageConfig | null {
  const coords = parseVirtual50kSlug(slug);
  if (!coords) return null;
  if (coords.matrix === 1) return buildMatrix1Config(coords.i, coords.j, coords.k);
  if (coords.matrix === 2) return buildMatrix2Config(coords.i, coords.j, coords.k);
  return buildMatrix3Config(coords.i, coords.j, coords.k);
}

export function getVirtual50kIndexBySlug(slug: string): number {
  const coords = parseVirtual50kSlug(slug);
  return coords ? coords.offset : -1;
}

export function getVirtual50kAt(offset: number): VirtualLandingPageConfig | null {
  if (offset < 0 || offset >= VIRTUAL_50K_COUNT) return null;
  if (offset < MATRIX1_COUNT) {
    const perSvc = QTY_TIERS_10.length * QTY_MODIFIERS_10.length;
    const sIdx = Math.floor(offset / perSvc);
    const rem = offset % perSvc;
    const qIdx = Math.floor(rem / QTY_MODIFIERS_10.length);
    const mIdx = rem % QTY_MODIFIERS_10.length;
    return buildMatrix1Config(sIdx, qIdx, mIdx);
  }
  const m2Offset = offset - MATRIX1_COUNT;
  if (m2Offset < MATRIX2_COUNT) {
    const perNiche = NICHE_CORE_SERVICES_20.length * NICHE_INTENTS_20.length;
    const nIdx = Math.floor(m2Offset / perNiche);
    const rem = m2Offset % perNiche;
    const sIdx = Math.floor(rem / NICHE_INTENTS_20.length);
    const iIdx = rem % NICHE_INTENTS_20.length;
    return buildMatrix2Config(nIdx, sIdx, iIdx);
  }
  const m3Offset = m2Offset - MATRIX2_COUNT;
  const perCity = CITY_SERVICES_22.length * CITY_INTENTS_10.length;
  const cIdx = Math.floor(m3Offset / perCity);
  const rem = m3Offset % perCity;
  const sIdx = Math.floor(rem / CITY_INTENTS_10.length);
  const iIdx = rem % CITY_INTENTS_10.length;
  return buildMatrix3Config(cIdx, sIdx, iIdx);
}

export function getVirtual50kSlugAndPriorityAt(offset: number): { slug: string; priority: string } | null {
  if (offset < 0 || offset >= VIRTUAL_50K_COUNT) return null;
  if (offset < MATRIX1_COUNT) {
    const perSvc = QTY_TIERS_10.length * QTY_MODIFIERS_10.length;
    const sIdx = Math.floor(offset / perSvc);
    const rem = offset % perSvc;
    const qIdx = Math.floor(rem / QTY_MODIFIERS_10.length);
    const mIdx = rem % QTY_MODIFIERS_10.length;
    return {
      slug: `${SERVICES_125[sIdx].key}-${QTY_TIERS_10[qIdx].key}-${QTY_MODIFIERS_10[mIdx].key}`,
      priority: QTY_MODIFIERS_10[mIdx].isHinglish ? "0.9" : "0.8"
    };
  }
  const m2Offset = offset - MATRIX1_COUNT;
  if (m2Offset < MATRIX2_COUNT) {
    const perNiche = NICHE_CORE_SERVICES_20.length * NICHE_INTENTS_20.length;
    const nIdx = Math.floor(m2Offset / perNiche);
    const rem = m2Offset % perNiche;
    const sIdx = Math.floor(rem / NICHE_INTENTS_20.length);
    const iIdx = rem % NICHE_INTENTS_20.length;
    return {
      slug: `${NICHES_25[nIdx].key}-${NICHE_CORE_SERVICES_20[sIdx].key}-${NICHE_INTENTS_20[iIdx].key}`,
      priority: NICHE_INTENTS_20[iIdx].isHinglish ? "0.9" : "0.8"
    };
  }
  const m3Offset = m2Offset - MATRIX2_COUNT;
  const perCity = CITY_SERVICES_22.length * CITY_INTENTS_10.length;
  const cIdx = Math.floor(m3Offset / perCity);
  const rem = m3Offset % perCity;
  const sIdx = Math.floor(rem / CITY_INTENTS_10.length);
  const iIdx = rem % CITY_INTENTS_10.length;
  return {
    slug: `${CITY_SERVICES_22[sIdx].key}-${CITY_INTENTS_10[iIdx].key}-${CITIES_125[cIdx].slug}`,
    priority: CITY_INTENTS_10[iIdx].isHinglish ? "0.9" : "0.8"
  };
}

export function getVirtual50kCategoryCounts(): Record<string, number> {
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
  const addCat = (cat: string, amount: number) => {
    if (cat in counts) counts[cat] += amount;
    else counts.Other += amount;
  };
  for (const s of SERVICES_125) addCat(s.category, QTY_TIERS_10.length * QTY_MODIFIERS_10.length);
  for (const s of NICHE_CORE_SERVICES_20) addCat(s.category, NICHES_25.length * NICHE_INTENTS_20.length);
  for (const s of CITY_SERVICES_22) addCat(s.category, CITIES_125.length * CITY_INTENTS_10.length);
  return counts;
}

const KNOWN_MAIN_CATEGORIES = new Set(["Instagram", "YouTube", "Facebook", "WhatsApp", "Telegram", "Twitter", "TikTok"]);

function categoryMatches(svcCategory: string, filter: string): boolean {
  if (!filter || filter === "All" || filter === "Recommended") return true;
  if (filter === "Hinglish Guides") return true;
  if (filter === "Other") return !KNOWN_MAIN_CATEGORIES.has(svcCategory);
  return svcCategory === filter;
}

export function searchVirtual50k(
  query: string,
  categoryFilter: string,
  limit = 40,
  skipCount = 0
): VirtualLandingPageConfig[] {
  const results: VirtualLandingPageConfig[] = [];
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  let skipped = 0;

  const matchesTokens = (haystack: string) => {
    if (tokens.length === 0) return true;
    for (let i = 0; i < tokens.length; i++) {
      if (!haystack.includes(tokens[i])) return false;
    }
    return true;
  };

  // Search Matrix 1
  for (let sIdx = 0; sIdx < SERVICES_125.length; sIdx++) {
    const svc = SERVICES_125[sIdx];
    if (!categoryMatches(svc.category, categoryFilter)) continue;
    for (let qIdx = 0; qIdx < QTY_TIERS_10.length; qIdx++) {
      const qty = QTY_TIERS_10[qIdx];
      for (let mIdx = 0; mIdx < QTY_MODIFIERS_10.length; mIdx++) {
        const mod = QTY_MODIFIERS_10[mIdx];
        if (categoryFilter === "Hinglish Guides" && !mod.isHinglish) continue;
        const hay = `${svc.key} ${svc.label.toLowerCase()} ${qty.key} ${qty.label.toLowerCase()} ${mod.key} ${mod.label.toLowerCase()}`;
        if (!matchesTokens(hay)) continue;
        if (skipped < skipCount) {
          skipped++;
          continue;
        }
        results.push(buildMatrix1Config(sIdx, qIdx, mIdx));
        if (results.length >= limit) return results;
      }
    }
  }

  // Search Matrix 2
  for (let nIdx = 0; nIdx < NICHES_25.length; nIdx++) {
    const niche = NICHES_25[nIdx];
    for (let sIdx = 0; sIdx < NICHE_CORE_SERVICES_20.length; sIdx++) {
      const svc = NICHE_CORE_SERVICES_20[sIdx];
      if (!categoryMatches(svc.category, categoryFilter)) continue;
      for (let iIdx = 0; iIdx < NICHE_INTENTS_20.length; iIdx++) {
        const intent = NICHE_INTENTS_20[iIdx];
        if (categoryFilter === "Hinglish Guides" && !intent.isHinglish) continue;
        const hay = `${niche.key} ${niche.label.toLowerCase()} ${svc.key} ${svc.label.toLowerCase()} ${intent.key} ${intent.label.toLowerCase()}`;
        if (!matchesTokens(hay)) continue;
        if (skipped < skipCount) {
          skipped++;
          continue;
        }
        results.push(buildMatrix2Config(nIdx, sIdx, iIdx));
        if (results.length >= limit) return results;
      }
    }
  }

  // Search Matrix 3
  for (let cIdx = 0; cIdx < CITIES_125.length; cIdx++) {
    const city = CITIES_125[cIdx];
    for (let sIdx = 0; sIdx < CITY_SERVICES_22.length; sIdx++) {
      const svc = CITY_SERVICES_22[sIdx];
      if (!categoryMatches(svc.category, categoryFilter)) continue;
      for (let iIdx = 0; iIdx < CITY_INTENTS_10.length; iIdx++) {
        const intent = CITY_INTENTS_10[iIdx];
        if (categoryFilter === "Hinglish Guides" && !intent.isHinglish) continue;
        const hay = `${city.slug} ${city.name.toLowerCase()} ${svc.key} ${svc.label.toLowerCase()} ${intent.key} ${intent.label.toLowerCase()}`;
        if (!matchesTokens(hay)) continue;
        if (skipped < skipCount) {
          skipped++;
          continue;
        }
        results.push(buildMatrix3Config(cIdx, sIdx, iIdx));
        if (results.length >= limit) return results;
      }
    }
  }

  return results;
}
