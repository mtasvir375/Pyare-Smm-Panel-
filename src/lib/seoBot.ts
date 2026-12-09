const SEARCH_BOT_UA_REGEX =
  /bot|crawl|spider|googlebot|google-inspectiontool|adsbot-google|mediapartners-google|apis-google|bingbot|slurp|duckduckbot|baiduspider|yandex|sogou|exabot|facebot|facebookexternalhit|ia_archiver|whatsapp|telegrambot|twitterbot|linkedinbot|applebot|pinterest|lighthouse|pagespeed|headlesschrome|phantomjs|puppeteer/i;

export function isSearchCrawlerClient(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return true;
  const ua = navigator.userAgent || "";
  if (!ua || SEARCH_BOT_UA_REGEX.test(ua)) return true;
  if ((navigator as any).webdriver === true) return true;
  return false;
}
