export interface CtrLandingPageConfig {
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
  preserveTitle: true;
}

interface CtrTopic {
  slug: string;
  label: string;
  category: "Instagram" | "Facebook" | "YouTube" | "Telegram" | "WhatsApp";
  kw: string;
  hinglish: boolean;
}

// 200 hand-crafted, high-CTR topics (100 Instagram + 70 Facebook + 15 YouTube + 9 Telegram + 6 WhatsApp)
const CTR_TOPICS_200: CtrTopic[] = [
  // ── INSTAGRAM (100) ──
  { slug: "instagram-followers-kaise-badhaye", label: "Instagram Followers Kaise Badhaye", category: "Instagram", kw: "instagram followers kaise badhaye", hinglish: true },
  { slug: "how-to-increase-instagram-followers", label: "How to Increase Instagram Followers", category: "Instagram", kw: "how to increase instagram followers", hinglish: false },
  { slug: "instagram-reels-views-kaise-badhaye", label: "Instagram Reels Views Kaise Badhaye", category: "Instagram", kw: "instagram reels views kaise badhaye", hinglish: true },
  { slug: "instagram-real-likes-kaise-badhaye", label: "Instagram Real Likes Kaise Badhaye", category: "Instagram", kw: "instagram real likes kaise badhaye", hinglish: true },
  { slug: "how-to-increase-post-likes-instagram", label: "How to Increase Instagram Post Likes", category: "Instagram", kw: "how to increase instagram post likes", hinglish: false },
  { slug: "instagram-followers-badhane-wali-website", label: "Instagram Followers Badhane Wali Website", category: "Instagram", kw: "instagram followers badhane wali website", hinglish: true },
  { slug: "1k-instagram-followers-kaise-badhaye", label: "1K Instagram Followers Kaise Badhaye", category: "Instagram", kw: "1k instagram followers kaise badhaye", hinglish: true },
  { slug: "5k-instagram-followers-kaise-badhaye", label: "5K Instagram Followers Kaise Badhaye", category: "Instagram", kw: "5k instagram followers kaise badhaye", hinglish: true },
  { slug: "10k-instagram-followers-kaise-badhaye", label: "10K Instagram Followers Kaise Badhaye", category: "Instagram", kw: "10k instagram followers kaise badhaye", hinglish: true },
  { slug: "1m-reels-views-instagram", label: "1M Reels Views Instagram", category: "Instagram", kw: "1m reels views instagram", hinglish: false },
  { slug: "real-views-kaise-badhaye-instagram", label: "Real Views Kaise Badhaye Instagram", category: "Instagram", kw: "real views kaise badhaye", hinglish: true },
  { slug: "instagram-likes-badhane-wali-website", label: "Instagram Likes Badhane Wali Website", category: "Instagram", kw: "instagram likes badhane wali website", hinglish: true },
  { slug: "instagram-views-badhane-wali-website", label: "Instagram Views Badhane Wali Website", category: "Instagram", kw: "instagram views badhane wali website", hinglish: true },
  { slug: "instagram-par-follower-kaise-badhaye", label: "Instagram Par Follower Kaise Badhaye", category: "Instagram", kw: "instagram par follower kaise badhaye", hinglish: true },
  { slug: "instagram-par-like-kaise-badhaye", label: "Instagram Par Like Kaise Badhaye", category: "Instagram", kw: "instagram par like kaise badhaye", hinglish: true },
  { slug: "instagram-par-reels-viral-kaise-kare", label: "Instagram Par Reels Viral Kaise Kare", category: "Instagram", kw: "instagram reels viral kaise kare", hinglish: true },
  { slug: "how-to-get-1k-followers-on-instagram", label: "How to Get 1K Followers on Instagram", category: "Instagram", kw: "how to get 1k followers on instagram", hinglish: false },
  { slug: "how-to-get-5k-followers-on-instagram", label: "How to Get 5K Followers on Instagram", category: "Instagram", kw: "how to get 5k followers on instagram", hinglish: false },
  { slug: "how-to-get-10k-followers-on-instagram", label: "How to Get 10K Followers on Instagram", category: "Instagram", kw: "how to get 10k followers on instagram", hinglish: false },
  { slug: "how-to-get-1m-views-on-instagram-reels", label: "How to Get 1M Views on Reels", category: "Instagram", kw: "how to get 1m views on instagram reels", hinglish: false },
  { slug: "instagram-story-views-kaise-badhaye", label: "Instagram Story Views Kaise Badhaye", category: "Instagram", kw: "instagram story views kaise badhaye", hinglish: true },
  { slug: "how-to-increase-instagram-story-views", label: "How to Increase Instagram Story Views", category: "Instagram", kw: "how to increase instagram story views", hinglish: false },
  { slug: "instagram-reels-likes-kaise-badhaye", label: "Instagram Reels Likes Kaise Badhaye", category: "Instagram", kw: "instagram reels likes kaise badhaye", hinglish: true },
  { slug: "how-to-increase-instagram-reels-views", label: "How to Increase Instagram Reels Views", category: "Instagram", kw: "how to increase instagram reels views", hinglish: false },
  { slug: "how-to-increase-instagram-reels-likes", label: "How to Increase Instagram Reels Likes", category: "Instagram", kw: "how to increase instagram reels likes", hinglish: false },
  { slug: "500-instagram-followers-kaise-badhaye", label: "500 Instagram Followers Kaise Badhaye", category: "Instagram", kw: "500 instagram followers", hinglish: true },
  { slug: "2k-instagram-followers-kaise-badhaye", label: "2K Instagram Followers Kaise Badhaye", category: "Instagram", kw: "2k instagram followers", hinglish: true },
  { slug: "20k-instagram-followers-growth-guide", label: "20K Instagram Followers Growth Guide", category: "Instagram", kw: "20k instagram followers", hinglish: false },
  { slug: "50k-instagram-followers-growth-guide", label: "50K Instagram Followers Growth Guide", category: "Instagram", kw: "50k instagram followers", hinglish: false },
  { slug: "100k-instagram-followers-guide", label: "100K Instagram Followers Growth Guide", category: "Instagram", kw: "100k instagram followers", hinglish: false },
  { slug: "100k-reels-views-instagram", label: "100K Reels Views Instagram", category: "Instagram", kw: "100k reels views instagram", hinglish: false },
  { slug: "500k-reels-views-instagram", label: "500K Reels Views Instagram", category: "Instagram", kw: "500k reels views instagram", hinglish: false },
  { slug: "10k-reels-views-kaise-badhaye", label: "10K Reels Views Kaise Badhaye", category: "Instagram", kw: "10k reels views kaise badhaye", hinglish: true },
  { slug: "1k-instagram-likes-kaise-badhaye", label: "1K Instagram Likes Kaise Badhaye", category: "Instagram", kw: "1k instagram likes kaise badhaye", hinglish: true },
  { slug: "5k-instagram-likes-kaise-badhaye", label: "5K Instagram Likes Kaise Badhaye", category: "Instagram", kw: "5k instagram likes kaise badhaye", hinglish: true },
  { slug: "10k-instagram-likes-fast-growth", label: "10K Instagram Likes Fast Growth", category: "Instagram", kw: "10k instagram likes", hinglish: false },
  { slug: "indian-instagram-followers-kaise-badhaye", label: "Indian Instagram Followers Kaise Badhaye", category: "Instagram", kw: "indian instagram followers kaise badhaye", hinglish: true },
  { slug: "real-active-instagram-followers-india", label: "Real Active Instagram Followers India", category: "Instagram", kw: "real active instagram followers india", hinglish: false },
  { slug: "non-drop-instagram-followers-india", label: "Non-Drop Instagram Followers India", category: "Instagram", kw: "non drop instagram followers india", hinglish: false },
  { slug: "instagram-followers-without-password", label: "Instagram Followers Without Password", category: "Instagram", kw: "instagram followers without password", hinglish: false },
  { slug: "instagram-followers-bina-login-ke", label: "Instagram Followers Bina Login Ke", category: "Instagram", kw: "instagram followers bina login ke", hinglish: true },
  { slug: "instagram-followers-bina-app-ke", label: "Instagram Followers Bina App Ke", category: "Instagram", kw: "instagram followers bina app ke", hinglish: true },
  { slug: "instagram-likes-bina-login-ke", label: "Instagram Likes Bina Login Ke", category: "Instagram", kw: "instagram likes bina login ke", hinglish: true },
  { slug: "instagram-reels-views-bina-login-ke", label: "Instagram Reels Views Bina Login Ke", category: "Instagram", kw: "instagram reels views bina login ke", hinglish: true },
  { slug: "instagram-comments-kaise-badhaye", label: "Instagram Comments Kaise Badhaye", category: "Instagram", kw: "instagram comments kaise badhaye", hinglish: true },
  { slug: "instagram-shares-kaise-badhaye", label: "Instagram Reels Shares Kaise Badhaye", category: "Instagram", kw: "instagram reels shares kaise badhaye", hinglish: true },
  { slug: "instagram-saves-kaise-badhaye", label: "Instagram Saves Kaise Badhaye", category: "Instagram", kw: "instagram saves kaise badhaye", hinglish: true },
  { slug: "instagram-reach-kaise-badhaye", label: "Instagram Reach Kaise Badhaye", category: "Instagram", kw: "instagram reach kaise badhaye", hinglish: true },
  { slug: "instagram-profile-visits-kaise-badhaye", label: "Instagram Profile Visits Kaise Badhaye", category: "Instagram", kw: "instagram profile visits kaise badhaye", hinglish: true },
  { slug: "instagram-engagement-kaise-badhaye", label: "Instagram Engagement Kaise Badhaye", category: "Instagram", kw: "instagram engagement kaise badhaye", hinglish: true },
  { slug: "how-to-grow-instagram-account-fast", label: "How to Grow Instagram Account Fast", category: "Instagram", kw: "how to grow instagram account fast", hinglish: false },
  { slug: "how-to-make-instagram-reels-go-viral", label: "How to Make Instagram Reels Go Viral", category: "Instagram", kw: "how to make instagram reels go viral", hinglish: false },
  { slug: "how-to-increase-instagram-reach-fast", label: "How to Increase Instagram Reach Fast", category: "Instagram", kw: "how to increase instagram reach fast", hinglish: false },
  { slug: "how-to-get-real-instagram-likes", label: "How to Get Real Instagram Likes", category: "Instagram", kw: "how to get real instagram likes", hinglish: false },
  { slug: "how-to-boost-instagram-posts-fast", label: "How to Boost Instagram Posts Fast", category: "Instagram", kw: "how to boost instagram posts fast", hinglish: false },
  { slug: "instagram-auto-likes-kaise-badhaye", label: "Instagram Auto Likes Kaise Badhaye", category: "Instagram", kw: "instagram auto likes kaise badhaye", hinglish: true },
  { slug: "instagram-live-views-kaise-badhaye", label: "Instagram Live Views Kaise Badhaye", category: "Instagram", kw: "instagram live views kaise badhaye", hinglish: true },
  { slug: "instagram-video-views-kaise-badhaye", label: "Instagram Video Views Kaise Badhaye", category: "Instagram", kw: "instagram video views kaise badhaye", hinglish: true },
  { slug: "instagram-girls-followers-india", label: "Instagram Girls Followers India", category: "Instagram", kw: "instagram girls followers india", hinglish: false },
  { slug: "instagram-vip-followers-website", label: "Instagram VIP Followers Website", category: "Instagram", kw: "instagram vip followers website", hinglish: false },
  { slug: "best-website-for-instagram-followers", label: "Best Website for Instagram Followers", category: "Instagram", kw: "best website for instagram followers", hinglish: false },
  { slug: "best-website-for-instagram-likes", label: "Best Website for Instagram Likes", category: "Instagram", kw: "best website for instagram likes", hinglish: false },
  { slug: "best-website-for-instagram-reels-views", label: "Best Website for Instagram Reels Views", category: "Instagram", kw: "best website for instagram reels views", hinglish: false },
  { slug: "cheapest-instagram-followers-website", label: "Cheapest Instagram Followers Website", category: "Instagram", kw: "cheapest instagram followers website", hinglish: false },
  { slug: "saste-instagram-followers-india", label: "Saste Instagram Followers India", category: "Instagram", kw: "saste instagram followers india", hinglish: true },
  { slug: "1-rupee-me-instagram-reels-views", label: "₹1 Me Instagram Reels Views", category: "Instagram", kw: "1 rupee instagram reels views", hinglish: true },
  { slug: "10-rupee-me-instagram-followers", label: "₹10 Me Instagram Followers India", category: "Instagram", kw: "10 rupee instagram followers", hinglish: true },
  { slug: "20-rupee-me-instagram-followers", label: "₹20 Me Instagram Followers India", category: "Instagram", kw: "20 rupee instagram followers", hinglish: true },
  { slug: "50-rupee-me-instagram-followers", label: "₹50 Me Instagram Followers India", category: "Instagram", kw: "50 rupee instagram followers", hinglish: true },
  { slug: "instagram-page-grow-kaise-kare", label: "Instagram Page Grow Kaise Kare", category: "Instagram", kw: "instagram page grow kaise kare", hinglish: true },
  { slug: "new-instagram-account-grow-kaise-kare", label: "New Instagram Account Grow Kaise Kare", category: "Instagram", kw: "new instagram account grow kaise kare", hinglish: true },
  { slug: "instagram-creator-account-growth", label: "Instagram Creator Account Growth Tips", category: "Instagram", kw: "instagram creator account growth", hinglish: false },
  { slug: "instagram-business-page-followers", label: "Instagram Business Page Followers", category: "Instagram", kw: "instagram business page followers", hinglish: false },
  { slug: "instagram-reels-explore-page-tips", label: "Instagram Reels Explore Page Tips", category: "Instagram", kw: "instagram reels explore page tips", hinglish: false },
  { slug: "instagram-hashtag-reach-kaise-badhaye", label: "Instagram Hashtag Reach Kaise Badhaye", category: "Instagram", kw: "instagram hashtag reach kaise badhaye", hinglish: true },
  { slug: "instagram-broadcast-channel-members", label: "Instagram Broadcast Channel Members", category: "Instagram", kw: "instagram broadcast channel members", hinglish: false },
  { slug: "instagram-poll-votes-kaise-badhaye", label: "Instagram Story Poll Votes Kaise Badhaye", category: "Instagram", kw: "instagram poll votes kaise badhaye", hinglish: true },
  { slug: "instagram-reposts-kaise-badhaye", label: "Instagram Post Reposts Kaise Badhaye", category: "Instagram", kw: "instagram reposts kaise badhaye", hinglish: true },
  { slug: "instagram-indian-likes-kaise-badhaye", label: "Indian Instagram Likes Kaise Badhaye", category: "Instagram", kw: "indian instagram likes kaise badhaye", hinglish: true },
  { slug: "instagram-indian-comments-india", label: "Indian Instagram Comments Guide", category: "Instagram", kw: "indian instagram comments", hinglish: false },
  { slug: "instagram-collab-reels-views-boost", label: "Instagram Collab Reels Views Boost", category: "Instagram", kw: "instagram collab reels views", hinglish: false },
  { slug: "instagram-followers-increase-fast", label: "Instagram Followers Increase Fast", category: "Instagram", kw: "instagram followers increase fast", hinglish: false },
  { slug: "instagram-followers-increase-website", label: "Instagram Followers Increase Website", category: "Instagram", kw: "instagram followers increase website", hinglish: false },
  { slug: "instagram-real-followers-increase", label: "Instagram Real Followers Increase", category: "Instagram", kw: "instagram real followers increase", hinglish: false },
  { slug: "instagram-reel-views-increase-fast", label: "Instagram Reel Views Increase Fast", category: "Instagram", kw: "instagram reel views increase fast", hinglish: false },
  { slug: "instagram-likes-increase-fast", label: "Instagram Likes Increase Fast", category: "Instagram", kw: "instagram likes increase fast", hinglish: false },
  { slug: "how-to-get-followers-on-instagram-fast", label: "How to Get Followers on Instagram Fast", category: "Instagram", kw: "how to get followers on instagram fast", hinglish: false },
  { slug: "instagram-par-daily-followers-kaise-badhaye", label: "Instagram Daily Followers Kaise Badhaye", category: "Instagram", kw: "instagram daily followers kaise badhaye", hinglish: true },
  { slug: "instagram-1k-followers-in-1-day", label: "1K Instagram Followers in 1 Day", category: "Instagram", kw: "1k instagram followers in 1 day", hinglish: false },
  { slug: "instagram-5k-followers-real-growth", label: "5K Instagram Followers Real Growth", category: "Instagram", kw: "5k instagram followers real growth", hinglish: false },
  { slug: "instagram-10k-followers-fast-india", label: "10K Instagram Followers Fast India", category: "Instagram", kw: "10k instagram followers fast india", hinglish: false },
  { slug: "instagram-followers-upi-payment", label: "Instagram Followers With UPI Payment", category: "Instagram", kw: "instagram followers upi payment", hinglish: false },
  { slug: "instagram-followers-paytm-payment", label: "Instagram Followers With Paytm QR", category: "Instagram", kw: "instagram followers paytm", hinglish: false },
  { slug: "instagram-followers-phonepe-payment", label: "Instagram Followers With PhonePe UPI", category: "Instagram", kw: "instagram followers phonepe", hinglish: false },
  { slug: "instagram-reels-views-upi-panel", label: "Instagram Reels Views Instant UPI", category: "Instagram", kw: "instagram reels views upi", hinglish: false },
  { slug: "instagram-likes-panel-india", label: "Instagram Likes Panel India", category: "Instagram", kw: "instagram likes panel india", hinglish: false },
  { slug: "instagram-followers-panel-india", label: "Instagram Followers Panel India", category: "Instagram", kw: "instagram followers panel india", hinglish: false },
  { slug: "instagram-smm-panel-india-guide", label: "Instagram SMM Panel India Guide", category: "Instagram", kw: "instagram smm panel india", hinglish: false },
  { slug: "instagram-influencer-growth-pack", label: "Instagram Influencer Growth Pack", category: "Instagram", kw: "instagram influencer growth pack", hinglish: false },
  { slug: "instagram-brand-page-growth-india", label: "Instagram Brand Page Growth India", category: "Instagram", kw: "instagram brand page growth india", hinglish: false },

  // ── FACEBOOK (70) ──
  { slug: "facebook-followers-kaise-badhaye", label: "Facebook Followers Kaise Badhaye", category: "Facebook", kw: "facebook followers kaise badhaye", hinglish: true },
  { slug: "how-to-increase-facebook-followers", label: "How to Increase Facebook Followers", category: "Facebook", kw: "how to increase facebook followers", hinglish: false },
  { slug: "facebook-followers-badhane-wali-website", label: "Facebook Followers Badhane Wali Website", category: "Facebook", kw: "facebook followers badhane wali website", hinglish: true },
  { slug: "facebook-page-followers-kaise-badhaye", label: "Facebook Page Followers Kaise Badhaye", category: "Facebook", kw: "facebook page followers kaise badhaye", hinglish: true },
  { slug: "how-to-increase-facebook-page-followers", label: "How to Increase Facebook Page Followers", category: "Facebook", kw: "how to increase facebook page followers", hinglish: false },
  { slug: "1k-facebook-followers-kaise-badhaye", label: "1K Facebook Followers Kaise Badhaye", category: "Facebook", kw: "1k facebook followers kaise badhaye", hinglish: true },
  { slug: "5k-facebook-followers-kaise-badhaye", label: "5K Facebook Followers Kaise Badhaye", category: "Facebook", kw: "5k facebook followers kaise badhaye", hinglish: true },
  { slug: "10k-facebook-followers-kaise-badhaye", label: "10K Facebook Followers Kaise Badhaye", category: "Facebook", kw: "10k facebook followers kaise badhaye", hinglish: true },
  { slug: "facebook-likes-kaise-badhaye", label: "Facebook Likes Kaise Badhaye", category: "Facebook", kw: "facebook likes kaise badhaye", hinglish: true },
  { slug: "how-to-increase-facebook-likes", label: "How to Increase Facebook Post Likes", category: "Facebook", kw: "how to increase facebook likes", hinglish: false },
  { slug: "facebook-post-likes-kaise-badhaye", label: "Facebook Post Likes Kaise Badhaye", category: "Facebook", kw: "facebook post likes kaise badhaye", hinglish: true },
  { slug: "facebook-page-likes-kaise-badhaye", label: "Facebook Page Likes Kaise Badhaye", category: "Facebook", kw: "facebook page likes kaise badhaye", hinglish: true },
  { slug: "facebook-reels-views-kaise-badhaye", label: "Facebook Reels Views Kaise Badhaye", category: "Facebook", kw: "facebook reels views kaise badhaye", hinglish: true },
  { slug: "how-to-increase-facebook-reels-views", label: "How to Increase Facebook Reels Views", category: "Facebook", kw: "how to increase facebook reels views", hinglish: false },
  { slug: "facebook-video-views-kaise-badhaye", label: "Facebook Video Views Kaise Badhaye", category: "Facebook", kw: "facebook video views kaise badhaye", hinglish: true },
  { slug: "how-to-increase-facebook-video-views", label: "How to Increase Facebook Video Views", category: "Facebook", kw: "how to increase facebook video views", hinglish: false },
  { slug: "facebook-reels-viral-kaise-kare", label: "Facebook Reels Viral Kaise Kare", category: "Facebook", kw: "facebook reels viral kaise kare", hinglish: true },
  { slug: "facebook-profile-followers-kaise-badhaye", label: "Facebook Profile Followers Kaise Badhaye", category: "Facebook", kw: "facebook profile followers kaise badhaye", hinglish: true },
  { slug: "facebook-monetization-kaise-complete-kare", label: "Facebook Monetization Kaise Complete Kare", category: "Facebook", kw: "facebook monetization kaise complete kare", hinglish: true },
  { slug: "facebook-5k-followers-monetization", label: "5K Facebook Followers for Monetization", category: "Facebook", kw: "5k facebook followers monetization", hinglish: false },
  { slug: "facebook-60k-minutes-watch-time", label: "Facebook 60K Watch Time Kaise Badhaye", category: "Facebook", kw: "facebook 60k minutes watch time", hinglish: true },
  { slug: "facebook-likes-badhane-wali-website", label: "Facebook Likes Badhane Wali Website", category: "Facebook", kw: "facebook likes badhane wali website", hinglish: true },
  { slug: "facebook-views-badhane-wali-website", label: "Facebook Views Badhane Wali Website", category: "Facebook", kw: "facebook views badhane wali website", hinglish: true },
  { slug: "facebook-par-follower-kaise-badhaye", label: "Facebook Par Follower Kaise Badhaye", category: "Facebook", kw: "facebook par follower kaise badhaye", hinglish: true },
  { slug: "facebook-par-like-kaise-badhaye", label: "Facebook Par Like Kaise Badhaye", category: "Facebook", kw: "facebook par like kaise badhaye", hinglish: true },
  { slug: "facebook-par-view-kaise-badhaye", label: "Facebook Par Views Kaise Badhaye", category: "Facebook", kw: "facebook par views kaise badhaye", hinglish: true },
  { slug: "best-website-for-facebook-followers", label: "Best Website for Facebook Followers", category: "Facebook", kw: "best website for facebook followers", hinglish: false },
  { slug: "best-website-for-facebook-likes", label: "Best Website for Facebook Likes", category: "Facebook", kw: "best website for facebook likes", hinglish: false },
  { slug: "best-website-for-facebook-views", label: "Best Website for Facebook Views", category: "Facebook", kw: "best website for facebook views", hinglish: false },
  { slug: "facebook-followers-without-password", label: "Facebook Followers Without Password", category: "Facebook", kw: "facebook followers without password", hinglish: false },
  { slug: "facebook-followers-bina-login-ke", label: "Facebook Followers Bina Login Ke", category: "Facebook", kw: "facebook followers bina login ke", hinglish: true },
  { slug: "facebook-followers-bina-app-ke", label: "Facebook Followers Bina App Ke", category: "Facebook", kw: "facebook followers bina app ke", hinglish: true },
  { slug: "real-indian-facebook-followers", label: "Real Indian Facebook Followers", category: "Facebook", kw: "real indian facebook followers", hinglish: false },
  { slug: "non-drop-facebook-followers-india", label: "Non-Drop Facebook Followers India", category: "Facebook", kw: "non drop facebook followers india", hinglish: false },
  { slug: "facebook-comments-kaise-badhaye", label: "Facebook Comments Kaise Badhaye", category: "Facebook", kw: "facebook comments kaise badhaye", hinglish: true },
  { slug: "facebook-shares-kaise-badhaye", label: "Facebook Post Shares Kaise Badhaye", category: "Facebook", kw: "facebook shares kaise badhaye", hinglish: true },
  { slug: "facebook-group-members-kaise-badhaye", label: "Facebook Group Members Kaise Badhaye", category: "Facebook", kw: "facebook group members kaise badhaye", hinglish: true },
  { slug: "facebook-live-views-kaise-badhaye", label: "Facebook Live Views Kaise Badhaye", category: "Facebook", kw: "facebook live views kaise badhaye", hinglish: true },
  { slug: "facebook-story-views-kaise-badhaye", label: "Facebook Story Views Kaise Badhaye", category: "Facebook", kw: "facebook story views kaise badhaye", hinglish: true },
  { slug: "facebook-photo-likes-kaise-badhaye", label: "Facebook Photo Likes Kaise Badhaye", category: "Facebook", kw: "facebook photo likes kaise badhaye", hinglish: true },
  { slug: "how-to-get-1k-followers-on-facebook", label: "How to Get 1K Followers on Facebook", category: "Facebook", kw: "how to get 1k followers on facebook", hinglish: false },
  { slug: "how-to-get-5k-followers-on-facebook", label: "How to Get 5K Followers on Facebook", category: "Facebook", kw: "how to get 5k followers on facebook", hinglish: false },
  { slug: "how-to-get-10k-followers-on-facebook", label: "How to Get 10K Followers on Facebook", category: "Facebook", kw: "how to get 10k followers on facebook", hinglish: false },
  { slug: "1m-facebook-reels-views-guide", label: "1M Facebook Reels Views Guide", category: "Facebook", kw: "1m facebook reels views", hinglish: false },
  { slug: "100k-facebook-video-views-guide", label: "100K Facebook Video Views Guide", category: "Facebook", kw: "100k facebook video views", hinglish: false },
  { slug: "10k-facebook-reels-views-fast", label: "10K Facebook Reels Views Fast", category: "Facebook", kw: "10k facebook reels views", hinglish: false },
  { slug: "1k-facebook-page-likes-fast", label: "1K Facebook Page Likes Fast", category: "Facebook", kw: "1k facebook page likes", hinglish: false },
  { slug: "5k-facebook-page-likes-fast", label: "5K Facebook Page Likes Fast", category: "Facebook", kw: "5k facebook page likes", hinglish: false },
  { slug: "facebook-professional-mode-followers", label: "Facebook Professional Mode Followers", category: "Facebook", kw: "facebook professional mode followers", hinglish: false },
  { slug: "facebook-page-grow-kaise-kare", label: "Facebook Page Grow Kaise Kare", category: "Facebook", kw: "facebook page grow kaise kare", hinglish: true },
  { slug: "facebook-reach-kaise-badhaye", label: "Facebook Reach Kaise Badhaye", category: "Facebook", kw: "facebook reach kaise badhaye", hinglish: true },
  { slug: "facebook-engagement-kaise-badhaye", label: "Facebook Engagement Kaise Badhaye", category: "Facebook", kw: "facebook engagement kaise badhaye", hinglish: true },
  { slug: "facebook-reactions-kaise-badhaye", label: "Facebook Post Reactions Kaise Badhaye", category: "Facebook", kw: "facebook reactions kaise badhaye", hinglish: true },
  { slug: "facebook-page-reviews-kaise-badhaye", label: "Facebook Page Reviews Kaise Badhaye", category: "Facebook", kw: "facebook page reviews kaise badhaye", hinglish: true },
  { slug: "facebook-watch-time-kaise-badhaye", label: "Facebook Watch Time Kaise Badhaye", category: "Facebook", kw: "facebook watch time kaise badhaye", hinglish: true },
  { slug: "facebook-stars-monetization-guide", label: "Facebook Stars Monetization Guide", category: "Facebook", kw: "facebook stars monetization", hinglish: false },
  { slug: "facebook-in-stream-ads-followers", label: "Facebook In-Stream Ads Followers", category: "Facebook", kw: "facebook in stream ads followers", hinglish: false },
  { slug: "cheapest-facebook-followers-india", label: "Cheapest Facebook Followers India", category: "Facebook", kw: "cheapest facebook followers india", hinglish: false },
  { slug: "saste-facebook-followers-india", label: "Saste Facebook Followers India", category: "Facebook", kw: "saste facebook followers india", hinglish: true },
  { slug: "facebook-followers-increase-fast", label: "Facebook Followers Increase Fast", category: "Facebook", kw: "facebook followers increase fast", hinglish: false },
  { slug: "facebook-followers-increase-website", label: "Facebook Followers Increase Website", category: "Facebook", kw: "facebook followers increase website", hinglish: false },
  { slug: "facebook-page-likes-increase-fast", label: "Facebook Page Likes Increase Fast", category: "Facebook", kw: "facebook page likes increase fast", hinglish: false },
  { slug: "facebook-reels-likes-kaise-badhaye", label: "Facebook Reels Likes Kaise Badhaye", category: "Facebook", kw: "facebook reels likes kaise badhaye", hinglish: true },
  { slug: "facebook-business-page-growth", label: "Facebook Business Page Growth India", category: "Facebook", kw: "facebook business page growth", hinglish: false },
  { slug: "facebook-followers-upi-payment", label: "Facebook Followers With UPI Payment", category: "Facebook", kw: "facebook followers upi payment", hinglish: false },
  { slug: "facebook-page-likes-panel-india", label: "Facebook Page Likes Panel India", category: "Facebook", kw: "facebook page likes panel india", hinglish: false },
  { slug: "facebook-followers-panel-india", label: "Facebook Followers Panel India", category: "Facebook", kw: "facebook followers panel india", hinglish: false },
  { slug: "facebook-video-views-panel-india", label: "Facebook Video Views Panel India", category: "Facebook", kw: "facebook video views panel india", hinglish: false },
  { slug: "facebook-smm-panel-india-guide", label: "Facebook SMM Panel India Guide", category: "Facebook", kw: "facebook smm panel india", hinglish: false },
  { slug: "facebook-page-viral-kaise-kare", label: "Facebook Page Viral Kaise Kare", category: "Facebook", kw: "facebook page viral kaise kare", hinglish: true },

  // ── YOUTUBE (15) ──
  { slug: "youtube-subscribers-kaise-badhaye", label: "YouTube Subscribers Kaise Badhaye", category: "YouTube", kw: "youtube subscribers kaise badhaye", hinglish: true },
  { slug: "how-to-increase-youtube-subscribers", label: "How to Increase YouTube Subscribers", category: "YouTube", kw: "how to increase youtube subscribers", hinglish: false },
  { slug: "1k-youtube-subscribers-kaise-badhaye", label: "1K YouTube Subscribers Kaise Badhaye", category: "YouTube", kw: "1k youtube subscribers kaise badhaye", hinglish: true },
  { slug: "youtube-4000-watch-hours-kaise-badhaye", label: "4000 Hours Watch Time Kaise Badhaye", category: "YouTube", kw: "4000 hours watch time kaise badhaye", hinglish: true },
  { slug: "youtube-views-kaise-badhaye", label: "YouTube Views Kaise Badhaye", category: "YouTube", kw: "youtube views kaise badhaye", hinglish: true },
  { slug: "youtube-shorts-views-kaise-badhaye", label: "YouTube Shorts Views Kaise Badhaye", category: "YouTube", kw: "youtube shorts views kaise badhaye", hinglish: true },
  { slug: "youtube-likes-kaise-badhaye", label: "YouTube Video Likes Kaise Badhaye", category: "YouTube", kw: "youtube likes kaise badhaye", hinglish: true },
  { slug: "youtube-monetization-pack-india", label: "YouTube Monetization Pack India", category: "YouTube", kw: "youtube monetization pack india", hinglish: false },
  { slug: "how-to-increase-youtube-views-fast", label: "How to Increase YouTube Views Fast", category: "YouTube", kw: "how to increase youtube views fast", hinglish: false },
  { slug: "youtube-channel-grow-kaise-kare", label: "YouTube Channel Grow Kaise Kare", category: "YouTube", kw: "youtube channel grow kaise kare", hinglish: true },
  { slug: "youtube-subscribers-badhane-wali-website", label: "YouTube Subscribers Badhane Wali Website", category: "YouTube", kw: "youtube subscribers badhane wali website", hinglish: true },
  { slug: "youtube-shorts-viral-kaise-kare", label: "YouTube Shorts Viral Kaise Kare", category: "YouTube", kw: "youtube shorts viral kaise kare", hinglish: true },
  { slug: "10k-youtube-views-fast-india", label: "10K YouTube Views Fast India", category: "YouTube", kw: "10k youtube views fast", hinglish: false },
  { slug: "1m-youtube-shorts-views-guide", label: "1M YouTube Shorts Views Guide", category: "YouTube", kw: "1m youtube shorts views", hinglish: false },
  { slug: "youtube-live-views-kaise-badhaye", label: "YouTube Live Views Kaise Badhaye", category: "YouTube", kw: "youtube live views kaise badhaye", hinglish: true },

  // ── TELEGRAM (9) ──
  { slug: "telegram-members-kaise-badhaye", label: "Telegram Members Kaise Badhaye", category: "Telegram", kw: "telegram members kaise badhaye", hinglish: true },
  { slug: "how-to-increase-telegram-members", label: "How to Increase Telegram Members", category: "Telegram", kw: "how to increase telegram members", hinglish: false },
  { slug: "telegram-channel-grow-kaise-kare", label: "Telegram Channel Grow Kaise Kare", category: "Telegram", kw: "telegram channel grow kaise kare", hinglish: true },
  { slug: "telegram-post-views-kaise-badhaye", label: "Telegram Post Views Kaise Badhaye", category: "Telegram", kw: "telegram post views kaise badhaye", hinglish: true },
  { slug: "1k-telegram-members-kaise-badhaye", label: "1K Telegram Members Kaise Badhaye", category: "Telegram", kw: "1k telegram members kaise badhaye", hinglish: true },
  { slug: "5k-telegram-channel-members-india", label: "5K Telegram Channel Members India", category: "Telegram", kw: "5k telegram channel members", hinglish: false },
  { slug: "telegram-reactions-kaise-badhaye", label: "Telegram Post Reactions Kaise Badhaye", category: "Telegram", kw: "telegram reactions kaise badhaye", hinglish: true },
  { slug: "telegram-group-members-india", label: "Telegram Group Members India", category: "Telegram", kw: "telegram group members india", hinglish: false },
  { slug: "telegram-members-badhane-wali-website", label: "Telegram Members Badhane Wali Website", category: "Telegram", kw: "telegram members badhane wali website", hinglish: true },

  // ── WHATSAPP (6) ──
  { slug: "whatsapp-channel-followers-kaise-badhaye", label: "WhatsApp Channel Followers Kaise Badhaye", category: "WhatsApp", kw: "whatsapp channel followers kaise badhaye", hinglish: true },
  { slug: "how-to-increase-whatsapp-followers", label: "How to Increase WhatsApp Followers", category: "WhatsApp", kw: "how to increase whatsapp followers", hinglish: false },
  { slug: "1k-whatsapp-channel-followers", label: "1K WhatsApp Channel Followers Fast", category: "WhatsApp", kw: "1k whatsapp channel followers", hinglish: false },
  { slug: "5k-whatsapp-channel-followers", label: "5K WhatsApp Channel Followers India", category: "WhatsApp", kw: "5k whatsapp channel followers", hinglish: false },
  { slug: "whatsapp-channel-reactions-kaise-badhaye", label: "WhatsApp Channel Reactions Kaise Badhaye", category: "WhatsApp", kw: "whatsapp channel reactions kaise badhaye", hinglish: true },
  { slug: "whatsapp-followers-badhane-wali-website", label: "WhatsApp Followers Badhane Wali Website", category: "WhatsApp", kw: "whatsapp followers badhane wali website", hinglish: true }
];

// 50 clean, complete, high-CTR headline modifiers (zero broken brackets!)
const CTR_ANGLES_50: { slug: string; suffix: string; descTag: string }[] = [
  { slug: "2026-guide", suffix: "2026 Guide", descTag: "step-by-step 2026 guide" },
  { slug: "in-hindi", suffix: "in Hindi", descTag: "easy Hindi guide" },
  { slug: "fast-and-safe", suffix: "Fast & Safe", descTag: "fast and 100% safe method" },
  { slug: "real-and-active", suffix: "Real & Active", descTag: "real active growth tips" },
  { slug: "instant-delivery", suffix: "Instant Start", descTag: "instant automated start" },
  { slug: "without-password", suffix: "Without Password", descTag: "password-free public link method" },
  { slug: "without-app", suffix: "Without App", descTag: "no app download needed" },
  { slug: "without-login", suffix: "No Login Needed", descTag: "zero account login required" },
  { slug: "for-beginners", suffix: "For Beginners", descTag: "beginner-friendly guide" },
  { slug: "for-creators", suffix: "For Creators", descTag: "built for Indian creators" },
  { slug: "on-mobile", suffix: "On Mobile", descTag: "easy mobile phone steps" },
  { slug: "low-price-india", suffix: "Low Price India", descTag: "affordable INR pricing" },
  { slug: "non-drop-refill", suffix: "Non-Drop & Refill", descTag: "non-drop refill support" },
  { slug: "indian-users", suffix: "Indian Audience", descTag: "targeted Indian audience" },
  { slug: "step-by-step", suffix: "Step by Step", descTag: "simple step-by-step process" },
  { slug: "easy-trick-2026", suffix: "Easy Trick 2026", descTag: "working 2026 growth tips" },
  { slug: "best-method", suffix: "Best Method", descTag: "most reliable growth method" },
  { slug: "trusted-website", suffix: "Trusted Website", descTag: "trusted Indian portal" },
  { slug: "viral-tips", suffix: "Viral Tips", descTag: "proven viral reach tips" },
  { slug: "daily-growth", suffix: "Daily Growth", descTag: "consistent daily growth plan" },
  { slug: "upi-instant-pay", suffix: "Instant UPI", descTag: "Paytm, PhonePe & GPay UPI" },
  { slug: "paytm-qr-panel", suffix: "Paytm QR Support", descTag: "instant Paytm QR wallet top-up" },
  { slug: "phonepe-gpay", suffix: "PhonePe & GPay", descTag: "easy PhonePe & GPay payment" },
  { slug: "student-budget", suffix: "Student Budget", descTag: "low budget starting from ₹1" },
  { slug: "agency-rates", suffix: "Agency Rates", descTag: "wholesale reseller pricing" },
  { slug: "reseller-pack", suffix: "Reseller Pack", descTag: "reseller bulk order guide" },
  { slug: "safe-and-organic", suffix: "Safe & Reliable", descTag: "safe public-link fulfillment" },
  { slug: "quick-results", suffix: "Quick Results", descTag: "fast visible order updates" },
  { slug: "zero-drop-tips", suffix: "High Retention", descTag: "high-retention quality guide" },
  { slug: "today-working", suffix: "Working Today", descTag: "live automated 24/7 portal" },
  { slug: "hindi-me-jankari", suffix: "Hindi Me Jankari", descTag: "poori Hindi me jankari" },
  { slug: "bilkul-aasaan", suffix: "Aasaan Tarika", descTag: "bilkul aasaan tarika" },
  { slug: "turant-start", suffix: "Turant Start", descTag: "order lagate hi start" },
  { slug: "fast-boost-india", suffix: "Fast Boost India", descTag: "fast Indian campaign boost" },
  { slug: "small-creators", suffix: "For Small Pages", descTag: "ideal for new small accounts" },
  { slug: "new-account-tips", suffix: "For New Accounts", descTag: "smart tips for new accounts" },
  { slug: "business-growth", suffix: "For Business", descTag: "business brand growth guide" },
  { slug: "influencer-tips", suffix: "Influencer Tips", descTag: "pro influencer growth plan" },
  { slug: "complete-guide", suffix: "Complete Guide", descTag: "complete A-to-Z guide" },
  { slug: "simple-process", suffix: "Simple Process", descTag: "3-step quick ordering" },
  { slug: "24x7-active", suffix: "24/7 Active", descTag: "24/7 automated order system" },
  { slug: "auto-refund-safe", suffix: "Auto-Refund Safe", descTag: "auto-refund on cancel safety" },
  { slug: "delhi-india", suffix: "in Delhi", descTag: "popular in Delhi & NCR" },
  { slug: "mumbai-india", suffix: "in Mumbai", descTag: "popular in Mumbai" },
  { slug: "patna-bihar", suffix: "in Patna Bihar", descTag: "popular across Bihar" },
  { slug: "lucknow-up", suffix: "in Lucknow UP", descTag: "popular across UP" },
  { slug: "jaipur-rajasthan", suffix: "in Jaipur", descTag: "popular in Rajasthan" },
  { slug: "kolkata-india", suffix: "in Kolkata", descTag: "popular in Kolkata" },
  { slug: "hyderabad-india", suffix: "in Hyderabad", descTag: "popular in Hyderabad" },
  { slug: "bengaluru-india", suffix: "in Bengaluru", descTag: "popular in Bengaluru" }
];

export const VIRTUAL_CTR_10K_COUNT = CTR_TOPICS_200.length * CTR_ANGLES_50.length; // 200 * 50 = 10,000

const _ctrSlugToIdx = new Map<string, number>();
for (let i = 0; i < CTR_TOPICS_200.length; i++) {
  const t = CTR_TOPICS_200[i];
  for (let j = 0; j < CTR_ANGLES_50.length; j++) {
    const a = CTR_ANGLES_50[j];
    _ctrSlugToIdx.set(`guide-${t.slug}-${a.slug}`, i * CTR_ANGLES_50.length + j);
  }
}

export function getCtr10kAt(index: number): CtrLandingPageConfig | undefined {
  if (index < 0 || index >= VIRTUAL_CTR_10K_COUNT) return undefined;
  const ti = Math.floor(index / CTR_ANGLES_50.length);
  const ai = index % CTR_ANGLES_50.length;
  const t = CTR_TOPICS_200[ti];
  const a = CTR_ANGLES_50[ai];
  if (!t || !a) return undefined;

  const slug = `guide-${t.slug}-${a.slug}`;
  // Crisp, complete, high-CTR blue Google headline (NO broken brackets, NO prefix clutter)
  const title = `${t.label} — ${a.suffix}`;
  const h1 = `${t.label} (${a.suffix})`;
  const rawDesc = t.hinglish
    ? `${t.label} (${a.suffix}). ${a.descTag} — bina password public link se order, Paytm/PhonePe UPI QR aur fast delivery.`
    : `${t.label} (${a.suffix}). ${a.descTag} — public link only, zero password, instant UPI QR & live tracking.`;
  const metaDesc =
    rawDesc.length <= 158
      ? rawDesc
      : `${rawDesc.slice(0, 155).replace(/\s+\S*$/, "").replace(/[\s,|–—\-:;(]+$/, "")}.`;

  return {
    slug,
    title,
    metaDesc,
    keywords: [t.kw, `${t.kw} ${a.suffix.toLowerCase()}`, `${t.category.toLowerCase()} growth india`, "pyaresmmpanel.com"],
    h1,
    mainKeyword: t.label,
    secondaryKeyword: `${t.label} ${a.suffix}`,
    focusTopic: `${t.label} with ${a.descTag} on PyareSMMPanel.com`,
    category: t.category,
    introText: t.hinglish
      ? `Agar aap "${t.label}" search kar rahe hain, to PyareSMMPanel.com par aapko milta hai ${a.descTag}. Bina kisi password ya OTP ke sirf apna public ${t.category} link paste karein, UPI QR se instant balance add karein, aur live order track karein.`
      : `Looking for ${t.label}? PyareSMMPanel.com offers a ${a.descTag} tailored for Indian ${t.category} creators and agencies. Place password-free public link orders with instant UPI QR deposits, transparent INR pricing, and automatic refund safety.`,
    isHinglish: t.hinglish,
    preserveTitle: true
  };
}

export function getCtr10kBySlug(slug?: string): CtrLandingPageConfig | undefined {
  const clean = String(slug || "").trim().replace(/^\/+|\/+$/g, "");
  const idx = _ctrSlugToIdx.get(clean);
  return idx !== undefined ? getCtr10kAt(idx) : undefined;
}

export function getCtr10kIndexBySlug(slug?: string): number {
  const clean = String(slug || "").trim().replace(/^\/+|\/+$/g, "");
  const idx = _ctrSlugToIdx.get(clean);
  return idx !== undefined ? idx : -1;
}

export function getCtr10kSlugAndPriorityAt(index: number): { slug: string; priority: string } | null {
  if (index < 0 || index >= VIRTUAL_CTR_10K_COUNT) return null;
  const ti = Math.floor(index / CTR_ANGLES_50.length);
  const ai = index % CTR_ANGLES_50.length;
  const t = CTR_TOPICS_200[ti];
  const a = CTR_ANGLES_50[ai];
  if (!t || !a) return null;
  return { slug: `guide-${t.slug}-${a.slug}`, priority: "0.95" };
}

export function getCtr10kCategoryCounts(): Record<string, number> {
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
  for (const t of CTR_TOPICS_200) {
    counts[t.category] = (counts[t.category] || 0) + CTR_ANGLES_50.length;
  }
  return counts;
}

export function searchCtr10k(query: string, categoryFilter: string, limit = 20): CtrLandingPageConfig[] {
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const results: CtrLandingPageConfig[] = [];
  for (let i = 0; i < CTR_TOPICS_200.length && results.length < limit; i++) {
    const t = CTR_TOPICS_200[i];
    if (categoryFilter && categoryFilter !== "All" && categoryFilter !== "Recommended") {
      if (categoryFilter === "Hinglish Guides") {
        if (!t.hinglish) continue;
      } else if (t.category !== categoryFilter) {
        continue;
      }
    }
    if (tokens.length === 0) {
      const p = getCtr10kAt(i * CTR_ANGLES_50.length);
      if (p) results.push(p);
      continue;
    }
    for (let j = 0; j < CTR_ANGLES_50.length && results.length < limit; j++) {
      const a = CTR_ANGLES_50[j];
      const hay = `${t.label} ${t.kw} ${t.category} ${a.suffix} ${a.slug}`.toLowerCase();
      if (tokens.every((tok) => hay.includes(tok))) {
        const p = getCtr10kAt(i * CTR_ANGLES_50.length + j);
        if (p) results.push(p);
      }
    }
  }
  return results;
}
