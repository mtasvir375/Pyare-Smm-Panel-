import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Search,
  ShieldCheck,
  Zap,
  Wallet,
  RefreshCw,
  ArrowRight,
  ChevronRight,
  HelpCircle,
  Globe
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  TOTAL_LANDING_PAGES_COUNT,
  getTotalCategoryCounts,
  searchAllLandingPages
} from "@/data/landingPages";

const CATEGORIES = [
  "All",
  "Instagram",
  "YouTube",
  "Facebook",
  "Telegram",
  "WhatsApp",
  "Twitter",
  "TikTok",
  "Resellers"
];

const FLAGSHIP_GUIDES = [
  {
    slug: "pyaresmmpanel-com-official",
    title: "PyareSMMPanel.com — Official Website",
    desc: "Direct portal for wholesale SMM services, instant UPI QR top-ups, and automated delivery.",
    category: "Official"
  },
  {
    slug: "smm-panel-india",
    title: "SMM Panel India — Complete Guide",
    desc: "Trusted by creators, brands, and resellers across India for fast social media growth.",
    category: "India"
  },
  {
    slug: "smm-panel-upi-qr-india",
    title: "SMM Panel with 24/7 UPI QR",
    desc: "Instant PhonePe, Paytm, Google Pay, and FamPay wallet balance verification.",
    category: "Payments"
  },
  {
    slug: "instagram-growth-panel-india",
    title: "Instagram Followers & Reels Views",
    desc: "Password-free public link ordering for real followers, likes, and viral Reels reach.",
    category: "Instagram"
  },
  {
    slug: "youtube-monetization-smm-panel",
    title: "YouTube Watch Time & Subscribers",
    desc: "Accelerate monetization milestones safely with high-retention views and subscribers.",
    category: "YouTube"
  },
  {
    slug: "main-smm-provider",
    title: "Main SMM Provider & Wholesale API",
    desc: "Direct reseller rates starting at ₹1/1k with auto-refunds and live status tracking.",
    category: "Resellers"
  }
];

const FAQS = [
  {
    q: "Is pyaresmmpanel.com an official Pyare SMM Panel website?",
    a: "Yes. pyaresmmpanel.com is the permanent official Pyare SMM Panel domain with secure ordering and instant UPI payment verification."
  },
  {
    q: "Do I need to share my Instagram or YouTube password?",
    a: "Never. Every service works with only your public profile, reel, post, channel, or video link."
  },
  {
    q: "How do I add funds on Pyare SMM Panel?",
    a: "Open your wallet, enter any amount, scan the UPI QR code with PhonePe, Paytm, Google Pay, or FamPay, and your balance updates automatically."
  },
  {
    q: "How fast do orders start?",
    a: "Most services start automatically within 0 to 5 minutes with live status updates and 1-click refill support on eligible services."
  }
];

export default function SeoDirectory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState("All");

  const activeOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://www.pyaresmmpanel.com";
  const activeHost =
    typeof window !== "undefined" ? window.location.hostname.replace(/^www\./, "") : "pyaresmmpanel.com";
  const canonicalOrigin = activeHost.includes("pyaresmmpanel.com")
    ? "https://www.pyaresmmpanel.com"
    : activeHost.includes("pyaresmmpanel.online")
      ? "https://www.pyaresmmpanel.online"
      : activeOrigin;

  const isOnlineHost =
    !activeHost.includes("pyaresmmpanel.com") && activeHost.includes("pyaresmmpanel.online");

  const categoryCounts = useMemo(
    () => (isOnlineHost ? ({ All: 0 } as Record<string, number>) : getTotalCategoryCounts()),
    [isOnlineHost]
  );

  const results = useMemo(() => {
    if (isOnlineHost) return [];
    return searchAllLandingPages(query, activeCategory, 48);
  }, [isOnlineHost, query, activeCategory]);

  useEffect(() => {
    const pageUrl = `${canonicalOrigin}/services`;
    const pageTitle = `All SMM Services & Guides | Pyare SMM Panel (${activeHost})`;
    const pageDesc = `Browse all Instagram, YouTube, Facebook, Telegram, WhatsApp, and reseller SMM services on ${activeHost}. Wholesale rates starting ₹1/1k with 24/7 instant UPI QR.`;

    document.title = pageTitle;

    const setMeta = (selector: string, attr: "name" | "property", key: string, content: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    };

    setMeta('meta[name="description"]', "name", "description", pageDesc);
    setMeta('meta[property="og:title"]', "property", "og:title", pageTitle);
    setMeta('meta[property="og:description"]', "property", "og:description", pageDesc);
    setMeta('meta[property="og:url"]', "property", "og:url", pageUrl);
    setMeta('meta[name="twitter:title"]', "name", "twitter:title", pageTitle);
    setMeta('meta[name="twitter:description"]', "name", "twitter:description", pageDesc);
    setMeta('meta[name="twitter:url"]', "name", "twitter:url", pageUrl);

    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", pageUrl);

    const existingSchema = document.getElementById("seo-directory-schema");
    if (existingSchema) existingSchema.remove();
    const script = document.createElement("script");
    script.id = "seo-directory-schema";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          name: pageTitle,
          description: pageDesc,
          url: pageUrl,
          isPartOf: {
            "@type": "WebSite",
            name: "Pyare SMM Panel",
            url: `${canonicalOrigin}/`
          }
        },
        {
          "@type": "FAQPage",
          mainEntity: FAQS.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a }
          }))
        }
      ]
    });
    document.head.appendChild(script);

    return () => {
      const s = document.getElementById("seo-directory-schema");
      if (s) s.remove();
    };
  }, [canonicalOrigin, activeHost]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (val.trim()) setSearchParams({ q: val }, { replace: true });
    else setSearchParams({}, { replace: true });
  };

  return (
    <div className="max-w-3xl mx-auto px-3 py-5 space-y-6 pb-24">
      <header className="space-y-3 text-center pt-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-3 py-1 rounded-md">
          <Globe className="w-3.5 h-3.5" />
          Official Directory · {activeHost}
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Pyare SMM Panel — All Services &amp; Guides
        </h1>
        <p className="text-sm text-muted-foreground max-w-xl mx-auto leading-relaxed">
          Explore Instagram, YouTube, Facebook, Telegram, WhatsApp, Twitter (X), TikTok, and wholesale reseller services at direct rates starting from ₹1 per 1,000.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Link to="/">
            <Button className="rounded-xl font-bold h-10 px-5 gap-1.5">
              Place Order Now <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
          <Link to="/login">
            <Button variant="outline" className="rounded-xl font-bold h-10 px-5">
              Login / Free Account
            </Button>
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {[
          { icon: Zap, label: "Instant Start", sub: "0–5 min processing" },
          { icon: Wallet, label: "24/7 UPI QR", sub: "Paytm · PhonePe · GPay" },
          { icon: ShieldCheck, label: "Zero Password", sub: "Public links only" },
          { icon: RefreshCw, label: "Auto Refill", sub: "Cancel auto-refund" }
        ].map((item) => (
          <Card key={item.label} className="border border-border/60 shadow-none">
            <CardContent className="p-3 flex flex-col items-center text-center gap-1">
              <item.icon className="w-4 h-4 text-primary" />
              <p className="text-xs font-bold text-foreground">{item.label}</p>
              <p className="text-[10px] text-muted-foreground">{item.sub}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-extrabold text-foreground">Top Official Pages</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {FLAGSHIP_GUIDES.map((guide) => (
            <Link key={guide.slug} to={`/p/${guide.slug}`} className="group block">
              <Card className="h-full border border-border/70 hover:border-primary/50 transition-colors shadow-none">
                <CardContent className="p-3.5 flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {guide.category}
                    </span>
                    <h3 className="text-sm font-bold text-foreground group-hover:text-primary transition-colors leading-snug">
                      {guide.title}
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">{guide.desc}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0 mt-1" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-foreground">
              Browse Service Guides ({TOTAL_LANDING_PAGES_COUNT.toLocaleString()}+ Pages)
            </h2>
            <p className="text-xs text-muted-foreground">
              Instagram ({categoryCounts.Instagram.toLocaleString()}) · YouTube ({categoryCounts.YouTube.toLocaleString()}) · Facebook ({categoryCounts.Facebook.toLocaleString()}) · Telegram ({categoryCounts.Telegram.toLocaleString()})
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Search followers, views, city..."
              className="pl-9 rounded-xl h-9 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                activeCategory === cat
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:border-primary/40"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {results.map((page) => (
            <Link
              key={page.slug}
              to={`/p/${page.slug}`}
              className="p-3 rounded-xl border border-border/70 bg-card hover:border-primary/50 transition-colors flex items-center justify-between gap-2 group"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground group-hover:text-primary truncate">
                  {page.mainKeyword}
                </p>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">{page.category} · {page.title}</p>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary shrink-0" />
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3 pt-2">
        <h2 className="text-base font-extrabold text-foreground flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-primary" />
          Frequently Asked Questions
        </h2>
        <div className="space-y-2">
          {FAQS.map((item) => (
            <Card key={item.q} className="border border-border/60 shadow-none">
              <CardContent className="p-3.5 space-y-1">
                <h3 className="text-xs sm:text-sm font-bold text-foreground">{item.q}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.a}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
