import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { landingPages, generateLandingPageSEOContent } from "@/data/landingPages";
import { 
  CheckCircle, 
  ShieldCheck, 
  Zap, 
  HelpCircle, 
  ArrowRight, 
  MessageSquare, 
  TrendingUp, 
  Users, 
  Heart, 
  Play,
  CreditCard
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  const { slug } = useParams<{ slug: string }>();
  const [pageConfig, setPageConfig] = useState<any>(null);
  // Interactive Pricing Simulator (Strictly Client-side, no DB reads/writes!)
  const [simQuantity, setSimQuantity] = useState(1000);
  const [dirCategory, setDirCategory] = useState<string>("Recommended");
  const [dirLimit, setDirLimit] = useState<number>(25);

  const isMobileUa =
    typeof navigator !== "undefined" &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  const prefillMessage = encodeURIComponent(
    `Namaste! Mujhe ${pageConfig?.mainKeyword || "SMM Service"} ke baare mein help chahiye. Website kaise use karein aur order kaise lagayein? Please guide karein.`
  );
  const whatsappDirectUrl = isMobileUa
    ? `whatsapp://send?phone=917859002927&text=${prefillMessage}`
    : `https://api.whatsapp.com/send?phone=917859002927&text=${prefillMessage}`;

  // Find landing page config based on slug + save zero-DB-cost attribution
  useEffect(() => {
    const found = landingPages.find(p => p.slug === slug);
    const resolved = found ? generateLandingPageSEOContent(found) : generateLandingPageSEOContent(landingPages[0]);
    setPageConfig(resolved);
    setDirCategory("Recommended");
    setDirLimit(25);

    // Zero-DB-cost customer attribution: remember which SEO page brought this visitor
    try {
      const existingAt = localStorage.getItem("pyare_seo_landed_at");
      const ageMs = existingAt ? Date.now() - new Date(existingAt).getTime() : Infinity;
      if (!localStorage.getItem("pyare_seo_source_slug") || ageMs > 7 * 24 * 60 * 60 * 1000) {
        const rawRef = typeof document !== "undefined" ? (document.referrer || "") : "";
        let refHost = "direct";
        if (rawRef) {
          try {
            refHost = new URL(rawRef).hostname || rawRef;
          } catch {
            refHost = rawRef.slice(0, 80);
          }
        }
        localStorage.setItem("pyare_seo_source_slug", resolved.slug);
        localStorage.setItem("pyare_seo_source_title", resolved.mainKeyword);
        localStorage.setItem("pyare_seo_source_category", resolved.category);
        localStorage.setItem("pyare_seo_referrer", refHost);
        localStorage.setItem("pyare_seo_landed_at", new Date().toISOString());
      }
    } catch {}
  }, [slug]);

  // Update document head & structured data for SEO bots dynamically without extra library dependencies
  useEffect(() => {
    if (!pageConfig) return;

    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.pyaresmmpanel.online";
    const canonicalOrigin = origin.includes("pyaresmmpanel.online") ? "https://www.pyaresmmpanel.online" : origin;
    const pageUrl = `${canonicalOrigin}/p/${pageConfig.slug}`;

    // Update Title
    document.title = pageConfig.title;

    const setMeta = (selector: string, attr: "name" | "property", key: string, content: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta('meta[name="title"]', "name", "title", pageConfig.title);
    setMeta('meta[name="description"]', "name", "description", pageConfig.metaDesc);
    setMeta('meta[name="keywords"]', "name", "keywords", pageConfig.keywords.join(", "));
    setMeta('meta[property="og:title"]', "property", "og:title", pageConfig.title);
    setMeta('meta[property="og:description"]', "property", "og:description", pageConfig.metaDesc);
    setMeta('meta[property="og:url"]', "property", "og:url", pageUrl);
    setMeta('meta[name="twitter:title"]', "name", "twitter:title", pageConfig.title);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", pageConfig.metaDesc);
    setMeta('meta[name="twitter:url"]', "name", "twitter:url", pageUrl);

    // Update Canonical URL
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', pageUrl);

    // Inject dynamic Service + FAQPage Schema.org JSON-LD for this keyword page
    const existingSchema = document.getElementById("landing-page-schema");
    if (existingSchema) existingSchema.remove();
    const schemaScript = document.createElement("script");
    schemaScript.id = "landing-page-schema";
    schemaScript.type = "application/ld+json";
    schemaScript.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Service",
          "name": pageConfig.h1,
          "serviceType": `${pageConfig.category} Social Media Marketing`,
          "description": pageConfig.metaDesc,
          "url": pageUrl,
          "provider": {
            "@type": "Organization",
            "name": "Pyare SMM Panel",
            "url": `${canonicalOrigin}/`
          },
          "areaServed": { "@type": "Country", "name": "India" }
        },
        {
          "@type": "FAQPage",
          "mainEntity": pageConfig.faq.map((f: any) => ({
            "@type": "Question",
            "name": f.q,
            "acceptedAnswer": { "@type": "Answer", "text": f.a }
          }))
        }
      ]
    });
    document.head.appendChild(schemaScript);

    // Scroll to top of the page
    window.scrollTo({ top: 0, behavior: "smooth" });

    return () => {
      const s = document.getElementById("landing-page-schema");
      if (s) s.remove();
    };
  }, [pageConfig]);

  if (!pageConfig) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-64 bg-gray-200 rounded mx-auto" />
          <div className="h-4 w-48 bg-gray-200 rounded mx-auto" />
        </div>
      </div>
    );
  }

  const getEstimatedPrice = () => {
    const baseRatePerThousand = pageConfig.category === "Instagram" ? 18 
                             : pageConfig.category === "YouTube" ? 95 
                             : pageConfig.category === "Telegram" ? 35 
                             : 25;
    return ((simQuantity / 1000) * baseRatePerThousand).toFixed(2);
  };

  return (
    <div id="seo-landing-root" className="bg-white min-h-screen text-gray-800 selection:bg-primary/20">
      
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-primary/20 text-white pt-7 pb-16 sm:pt-9 sm:pb-20 px-4 rounded-3xl mb-12 shadow-xl border border-slate-800">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-4xl mx-auto text-center relative z-10 space-y-5">
          {/* Top WhatsApp Support Bar */}
          <div className="flex justify-center">
            <a
              href={whatsappDirectUrl}
              target={isMobileUa ? undefined : "_blank"}
              rel={isMobileUa ? undefined : "noopener noreferrer"}
              aria-label="WhatsApp message only at 7859002927"
              className="group inline-flex items-center justify-between gap-2.5 sm:gap-3.5 px-3 sm:px-4 py-2 rounded-2xl bg-slate-900/90 hover:bg-slate-800/90 border border-emerald-500/35 transition-colors text-left shadow-sm max-w-full"
            >
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-sm">
                <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 sm:w-5 sm:h-5 fill-current" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                </svg>
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-[10px] sm:text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                  WhatsApp Message Only
                </span>
                <span className="text-sm sm:text-base font-extrabold text-white tracking-wide tabular-nums whitespace-nowrap">
                  7859002927
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-slate-950 bg-[#25D366] group-hover:bg-emerald-400 px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0">
                Message <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              </span>
            </a>
          </div>

          <p className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-primary tracking-wide pt-1">
            <Zap className="w-3.5 h-3.5 fill-primary shrink-0" />
            <span>Verified Original SMM Services · {pageConfig.category}</span>
          </p>
          
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-tight text-balance max-w-3xl mx-auto">
            {pageConfig.h1}
          </h1>

          <p className="text-sm sm:text-lg text-slate-300 font-medium max-w-2xl mx-auto leading-relaxed">
            {pageConfig.introText}
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4">
            <Link to="/courses" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto bg-primary text-white hover:bg-primary/95 text-sm font-bold h-12 px-8 rounded-full shadow-lg shadow-primary/20 gap-2">
                Place Order Now <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/login" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto bg-white/5 border-white/20 text-white hover:bg-white/10 text-sm font-bold h-12 px-8 rounded-full">
                Create Free Account
              </Button>
            </Link>
          </div>

          {/* Quick trust highlights */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-10 border-t border-white/10 text-slate-300 text-xs font-medium">
            <div className="flex items-center justify-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" /> Start: 0-5 Minutes
            </div>
            <div className="flex items-center justify-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Refill Guaranteed
            </div>
            <div className="flex items-center justify-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" /> Automated UPI QR
            </div>
            <div className="flex items-center justify-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-400" /> WhatsApp Support
            </div>
          </div>
        </div>
      </section>

      {/* 2. CORE MARKETING & RICH KEYWORD DENSE CONTENT (For high-retention bot indexing) */}
      <section className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 mb-16 px-2">
        
        {/* Main Content Body */}
        <div className="md:col-span-2 space-y-8">
          <div className="prose prose-slate max-w-none">
            <h2 className="text-2xl font-bold text-slate-900 mb-4">{pageConfig.section1_title}</h2>
            <p className="text-gray-600 leading-relaxed text-sm sm:text-base">
              {pageConfig.section1_text}
            </p>
          </div>

          <div className="prose prose-slate max-w-none pt-4">
            <h2 className="text-2xl font-bold text-slate-900 mb-4">{pageConfig.section2_title}</h2>
            <p className="text-gray-600 leading-relaxed text-sm sm:text-base">
              {pageConfig.section2_text}
            </p>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6">
            {pageConfig.features.map((feat: any, idx: number) => (
              <Card key={idx} className="border border-gray-100 shadow-sm hover:shadow-md transition">
                <CardContent className="p-5 space-y-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                    {idx === 0 && <TrendingUp className="w-4 h-4" />}
                    {idx === 1 && <CreditCard className="w-4 h-4" />}
                    {idx === 2 && <ShieldCheck className="w-4 h-4" />}
                    {idx === 3 && <MessageSquare className="w-4 h-4" />}
                  </div>
                  <h4 className="font-bold text-sm text-slate-900">{feat.title}</h4>
                  <p className="text-xs text-gray-500 leading-relaxed">{feat.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Sidebar Calculator / Pricing Simulator Widget */}
        <div className="space-y-6">
          <Card className="border border-gray-200 bg-slate-50/50 sticky top-24">
            <CardContent className="p-6 space-y-6">
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-base">Cost Calculator</h3>
                <p className="text-xs text-gray-500">Estimate pricing instantly for this service</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 flex justify-between">
                    <span>Select Service Category</span>
                    <span className="text-primary font-extrabold">{pageConfig.category}</span>
                  </label>
                  <div className="text-xs bg-white border border-gray-200 p-2.5 rounded-lg font-semibold text-gray-600">
                    Premium {pageConfig.category} Booster Node
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 flex justify-between">
                    <span>Quantity</span>
                    <span className="text-gray-900 font-extrabold">{simQuantity.toLocaleString()}</span>
                  </label>
                  <input 
                    type="range" 
                    min="100" 
                    max="10000" 
                    step="100"
                    value={simQuantity} 
                    onChange={(e) => setSimQuantity(Number(e.target.value))}
                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                  <div className="flex justify-between text-[10px] text-gray-400 font-semibold">
                    <span>100 Min</span>
                    <span>10,000 Max</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-200 flex justify-between items-center">
                  <div>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Estimated Price</p>
                    <p className="text-2xl font-black text-slate-900">₹{getEstimatedPrice()}</p>
                  </div>
                  <Link to="/courses">
                    <Button size="sm" className="bg-primary text-white hover:bg-primary/95 text-xs font-bold px-4 rounded-full">
                      Buy Now
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Social Proof Stats */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl space-y-4 shadow-md">
            <h4 className="text-xs font-extrabold text-primary tracking-wider uppercase">Live Platform Network</h4>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-lg font-black text-white">4.8M+</p>
                <p className="text-[10px] text-slate-400">Completed Orders</p>
              </div>
              <div>
                <p className="text-lg font-black text-white">0.05s</p>
                <p className="text-[10px] text-slate-400">Avg. API Response</p>
              </div>
              <div>
                <p className="text-lg font-black text-white">99.98%</p>
                <p className="text-[10px] text-slate-400">Server Uptime</p>
              </div>
              <div>
                <p className="text-lg font-black text-white">24/7</p>
                <p className="text-[10px] text-slate-400">Auto Payments</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. DYNAMIC FAQS ACCORDION (Provides deep, high-CTR content for Google Answer Box rankings) */}
      <section className="bg-slate-50 rounded-3xl py-12 px-6 max-w-4xl mx-auto mb-16 border border-slate-100">
        <div className="max-w-2xl mx-auto text-center mb-8 space-y-2">
          <HelpCircle className="w-8 h-8 text-primary mx-auto mb-2" />
          <h2 className="text-2xl font-black text-slate-900">Frequently Asked Questions</h2>
          <p className="text-xs sm:text-sm text-gray-500">Everything you need to know about our {pageConfig.mainKeyword} solutions</p>
        </div>

        <div className="space-y-4 max-w-3xl mx-auto">
          {pageConfig.faq.map((faq: any, idx: number) => (
            <div key={idx} className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-2">
              <h3 className="font-bold text-sm sm:text-base text-slate-900 flex gap-2 items-start">
                <span className="text-primary font-black">Q.</span>
                {faq.q}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 pl-5 leading-relaxed">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. FILTERABLE INTERNAL LINKING DIRECTORY ACROSS ALL 500 SEO PAGES */}
      <section className="max-w-5xl mx-auto px-4 mb-20">
        <div className="border-t border-gray-100 pt-12 text-center mb-6 space-y-2">
          <h2 className="text-xl font-bold text-slate-900">Explore All {landingPages.length} SMM Services &amp; Guides</h2>
          <p className="text-xs text-gray-400">Browse wholesale SMM packages across Instagram, YouTube, Facebook, Telegram, Twitter (X) &amp; Indian cities</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
          {["Recommended", "Hinglish Guides", "Instagram", "YouTube", "Facebook", "Telegram", "Twitter", "Resellers", "All"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setDirCategory(cat);
                setDirLimit(cat === "Recommended" ? 25 : 40);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                dirCategory === cat
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
              }`}
            >
              {cat === "All" ? `All (${landingPages.length})` : cat}
            </button>
          ))}
        </div>

        {(() => {
          const filteredPages =
            dirCategory === "Recommended"
              ? [
                  ...landingPages.slice(0, 8),
                  ...landingPages.filter((lp) => lp.isHinglish && lp.category === pageConfig.category && lp.slug !== pageConfig.slug).slice(0, 12),
                  ...landingPages.filter((lp) => lp.category === pageConfig.category && lp.slug !== pageConfig.slug).slice(0, 15)
                ].filter((lp, i, arr) => arr.findIndex((x) => x.slug === lp.slug) === i)
              : dirCategory === "Hinglish Guides"
                ? landingPages.filter((lp) => lp.isHinglish)
                : dirCategory === "All"
                  ? landingPages
                  : landingPages.filter((lp) => lp.category === dirCategory);

          const visiblePages = filteredPages.slice(0, dirLimit);

          return (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {visiblePages.map((lp) => (
                  <Link
                    key={lp.slug}
                    to={`/p/${lp.slug}`}
                    className={`p-2.5 rounded-lg border text-center transition text-[11px] font-semibold tracking-tight truncate ${
                      lp.slug === slug
                        ? "bg-primary/5 border-primary text-primary"
                        : "bg-white border-gray-100 hover:border-gray-300 text-gray-600 hover:text-slate-900"
                    }`}
                  >
                    {lp.mainKeyword}
                  </Link>
                ))}
              </div>

              {filteredPages.length > visiblePages.length && (
                <div className="mt-6 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDirLimit((prev) => prev + 60)}
                    className="rounded-xl text-xs font-bold px-6"
                  >
                    Show More ({filteredPages.length - visiblePages.length} remaining)
                  </Button>
                </div>
              )}
            </>
          );
        })()}
      </section>

    </div>
  );
}
