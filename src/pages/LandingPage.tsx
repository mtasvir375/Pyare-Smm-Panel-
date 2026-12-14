import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  landingPages,
  resolveLandingPageBySlug,
  generateLandingPageSEOContent,
  TOTAL_SMM_PAGES_COUNT,
  TOTAL_LANDING_PAGES_COUNT,
  getLandingPageAt,
  getLandingPageIndexBySlug,
  getTotalCategoryCounts,
  searchAllLandingPages
} from "@/data/landingPages";
import { toast } from "sonner";
import { auth, googleProvider } from "@/lib/firebase";
import { signInWithPopup } from "firebase/auth";
import { useAuth } from "@/context/AuthContext";
import pLogo from "@/assets/images/p_logo_icon_1788523129432.jpg";
import Courses from "@/pages/Courses";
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
  CreditCard,
  Loader2,
  Phone,
  MapPin,
  Truck,
  Clock
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, loading: authLoading } = useAuth();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [pageConfig, setPageConfig] = useState<any>(null);
  // Interactive Pricing Simulator (Strictly Client-side, no DB reads/writes!)
  const [simQuantity, setSimQuantity] = useState(1000);
  const [dirCategory, setDirCategory] = useState<string>("Recommended");
  const [dirLimit, setDirLimit] = useState<number>(25);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success("Logged in successfully! Now you can place your order below.");
    } catch (error: any) {
      console.error("Landing login error:", error);
      if (error.code === "auth/popup-blocked") {
        toast.error("Popup blocked by browser. Please allow popups for this site.");
      } else {
        toast.error(error.message || "Failed to sign in with Google");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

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
    const found = slug ? resolveLandingPageBySlug(slug) : undefined;
    const resolved = found ? generateLandingPageSEOContent(found) : generateLandingPageSEOContent(landingPages[0]);
    setPageConfig(resolved);
    setDirCategory("Recommended");
    setDirLimit(25);

    // Zero-DB-cost customer attribution for SMM pages only (skip on Road Roller pages)
    if (resolved.category !== "Road Roller") {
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
    }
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
    setMeta('meta[property="og:site_name"]', "property", "og:site_name", pageConfig.category === "Road Roller" ? "Katihar Road Roller Service" : "Pyare SMM Panel");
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

    // Inject dynamic Schema.org JSON-LD (LocalBusiness for Katihar Road Roller, Service + FAQPage for SMM)
    const existingSchema = document.getElementById("landing-page-schema");
    if (existingSchema) existingSchema.remove();
    const schemaScript = document.createElement("script");
    schemaScript.id = "landing-page-schema";
    schemaScript.type = "application/ld+json";
    const isRoadRollerSchema = pageConfig.category === "Road Roller";
    schemaScript.textContent = JSON.stringify(
      isRoadRollerSchema
        ? {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "LocalBusiness",
                "name": "Katihar Road Roller Rental Service",
                "description": pageConfig.metaDesc,
                "url": pageUrl,
                "telephone": "+919263387819",
                "address": {
                  "@type": "PostalAddress",
                  "addressLocality": "Katihar",
                  "addressRegion": "Bihar",
                  "addressCountry": "IN"
                },
                "areaServed": {
                  "@type": "AdministrativeArea",
                  "name": "Katihar District, Bihar"
                }
              },
              {
                "@type": "Service",
                "name": pageConfig.h1,
                "serviceType": "Road Roller Rental & Compaction Service",
                "description": pageConfig.metaDesc,
                "url": pageUrl,
                "provider": {
                  "@type": "LocalBusiness",
                  "name": "Katihar Road Roller Rental Service",
                  "telephone": "+919263387819"
                },
                "areaServed": {
                  "@type": "AdministrativeArea",
                  "name": "Katihar District, Bihar"
                }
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
          }
        : {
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
          }
    );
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
    const rateMap: Record<string, number> = {
      Instagram: 15,
      YouTube: 95,
      Facebook: 25,
      WhatsApp: 42,
      Telegram: 28,
      Twitter: 48,
      TikTok: 15,
      Resellers: 20
    };
    const baseRatePerThousand = rateMap[pageConfig.category] || 25;
    return ((simQuantity / 1000) * baseRatePerThousand).toFixed(2);
  };

  if (pageConfig.category === "Road Roller") {
    const roadRollerPrefill = encodeURIComponent(
      `Namaste! Mujhe Katihar me Road Roller rent par chahiye (${pageConfig.mainKeyword}). Kripya rate aur availability batayein.`
    );
    const roadRollerWaUrl = isMobileUa
      ? `whatsapp://send?phone=919263387819&text=${roadRollerPrefill}`
      : `https://api.whatsapp.com/send?phone=919263387819&text=${roadRollerPrefill}`;
    const katiharBlocks = [
      "Katihar Sadar",
      "Korha",
      "Barsoi",
      "Manihari",
      "Kadwa",
      "Barari",
      "Kursela",
      "Falka",
      "Sameli",
      "Pranpur",
      "Azamnagar",
      "Balrampur",
      "Amdabad",
      "Mansahi",
      "Dandkhora",
      "Hasanganj"
    ];
    const roadRollerPages = landingPages.filter((lp) => lp.category === "Road Roller");

    return (
      <div id="road-roller-landing-root" className="min-h-screen text-gray-800 selection:bg-amber-500/20 space-y-10">
        {/* Top Direct Call & WhatsApp Action Bar */}
        <section className="max-w-3xl mx-auto">
          <div className="bg-slate-950 border border-amber-500/35 rounded-2xl p-3 sm:p-4 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                  Katihar District · Direct Road Roller Booking
                </p>
                <p className="text-lg sm:text-xl font-black text-white tracking-wide tabular-nums">
                  +91 9263387819
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <a
                href="tel:+919263387819"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm transition shadow-sm"
              >
                <Phone className="w-4 h-4 shrink-0" /> Call Now
              </a>
              <a
                href={roadRollerWaUrl}
                target={isMobileUa ? undefined : "_blank"}
                rel={isMobileUa ? undefined : "noopener noreferrer"}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm transition shadow-sm"
              >
                <MessageSquare className="w-4 h-4 shrink-0" /> WhatsApp
              </a>
            </div>
          </div>
        </section>

        {/* Industrial Hero Card */}
        <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950/50 text-white py-10 sm:py-12 px-5 sm:px-8 rounded-3xl shadow-xl border border-slate-800 max-w-5xl mx-auto">
          <div className="max-w-4xl mx-auto text-center relative z-10 space-y-5">
            <p className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-amber-400 tracking-wide">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>Katihar District, Bihar · All 16 Blocks Covered</span>
            </p>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight text-balance max-w-3xl mx-auto">
              {pageConfig.h1}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 font-medium max-w-2xl mx-auto leading-relaxed">
              {pageConfig.introText}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <a
                href="tel:+919263387819"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm sm:text-base transition shadow-md tabular-nums"
              >
                <Phone className="w-4 h-4" /> Call: 9263387819
              </a>
              <a
                href={roadRollerWaUrl}
                target={isMobileUa ? undefined : "_blank"}
                rel={isMobileUa ? undefined : "noopener noreferrer"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-sm sm:text-base transition"
              >
                <MessageSquare className="w-4 h-4 text-emerald-400" /> WhatsApp Rate Quote
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-8 border-t border-white/10 text-slate-300 text-xs font-semibold">
              <div className="flex items-center justify-center gap-2">
                <MapPin className="w-4 h-4 text-amber-400 shrink-0" /> All 16 Katihar Blocks
              </div>
              <div className="flex items-center justify-center gap-2">
                <Truck className="w-4 h-4 text-amber-400 shrink-0" /> 8–10 Ton / Vibratory / Tandem
              </div>
              <div className="flex items-center justify-center gap-2">
                <Clock className="w-4 h-4 text-amber-400 shrink-0" /> Daily &amp; Monthly Rent
              </div>
              <div className="flex items-center justify-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" /> Skilled Operator
              </div>
            </div>
          </div>
        </section>

        {/* Main Content + 16 Blocks Sidebar */}
        <section className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 px-1">
          <div className="md:col-span-2 space-y-8">
            <div className="prose prose-slate max-w-none">
              <h2 className="text-2xl font-bold text-slate-900 mb-3">{pageConfig.section1_title}</h2>
              <p className="text-gray-600 leading-relaxed text-sm sm:text-base">
                {pageConfig.section1_text}
              </p>
            </div>

            <div className="prose prose-slate max-w-none pt-2">
              <h2 className="text-2xl font-bold text-slate-900 mb-3">{pageConfig.section2_title}</h2>
              <p className="text-gray-600 leading-relaxed text-sm sm:text-base">
                {pageConfig.section2_text}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
              {pageConfig.features.map((feat: any, idx: number) => (
                <Card key={idx} className="border border-gray-100 shadow-sm hover:shadow-md transition">
                  <CardContent className="p-5 space-y-2">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-700">
                      {idx === 0 && <Phone className="w-4 h-4" />}
                      {idx === 1 && <MapPin className="w-4 h-4" />}
                      {idx === 2 && <Truck className="w-4 h-4" />}
                      {idx === 3 && <ShieldCheck className="w-4 h-4" />}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900">{feat.title}</h4>
                    <p className="text-xs text-gray-500 leading-relaxed">{feat.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {/* Direct Booking Sidebar Card */}
            <Card className="border border-amber-200 bg-amber-50/40 sticky top-20">
              <CardContent className="p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-[11px] font-extrabold text-amber-700 uppercase tracking-wider">
                    Direct Owner Number
                  </p>
                  <h3 className="text-2xl font-black text-slate-950 tabular-nums">
                    9263387819
                  </h3>
                  <p className="text-xs text-gray-600">
                    Site ka naam aur prakhand batakar turant kiraya aur machine availability jaanein.
                  </p>
                </div>

                <div className="space-y-2 text-xs text-slate-700 bg-white p-3.5 rounded-xl border border-amber-100">
                  <div className="flex justify-between font-semibold">
                    <span>8–10 Ton Static Roller</span>
                    <span className="text-emerald-700 font-bold">Available</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Vibratory Soil Compactor</span>
                    <span className="text-emerald-700 font-bold">Available</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Tandem Asphalt Roller</span>
                    <span className="text-emerald-700 font-bold">Available</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 pt-1">
                  <a
                    href="tel:+919263387819"
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-white font-black text-xs sm:text-sm transition"
                  >
                    <Phone className="w-4 h-4 text-amber-400" /> Call 9263387819
                  </a>
                  <a
                    href={roadRollerWaUrl}
                    target={isMobileUa ? undefined : "_blank"}
                    rel={isMobileUa ? undefined : "noopener noreferrer"}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#25D366] hover:bg-emerald-500 text-slate-950 font-black text-xs sm:text-sm transition"
                  >
                    <MessageSquare className="w-4 h-4" /> WhatsApp Enquiry
                  </a>
                </div>
              </CardContent>
            </Card>

            {/* All 16 Katihar Blocks Covered */}
            <div className="bg-slate-900 text-white p-5 rounded-2xl space-y-3 shadow-md">
              <h4 className="text-xs font-extrabold text-amber-400 tracking-wider uppercase flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> All 16 Katihar Blocks Covered
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-200">
                {katiharBlocks.map((block) => (
                  <div key={block} className="bg-slate-800/80 px-2.5 py-1.5 rounded-lg border border-slate-700/70 truncate">
                    {block}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Road Roller FAQs */}
        <section className="bg-slate-50 rounded-3xl py-10 px-6 max-w-5xl mx-auto border border-slate-100">
          <div className="max-w-2xl mx-auto text-center mb-8 space-y-2">
            <HelpCircle className="w-8 h-8 text-amber-600 mx-auto mb-2" />
            <h2 className="text-2xl font-black text-slate-900">Frequently Asked Questions</h2>
            <p className="text-xs sm:text-sm text-gray-500">
              {pageConfig.mainKeyword} booking, rates aur delivery ki poori jaankari
            </p>
          </div>

          <div className="space-y-4 max-w-3xl mx-auto">
            {pageConfig.faq.map((faq: any, idx: number) => (
              <div key={idx} className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm space-y-2">
                <h3 className="font-bold text-sm sm:text-base text-slate-900 flex gap-2 items-start">
                  <span className="text-amber-600 font-black">Q.</span>
                  {faq.q}
                </h3>
                <p className="text-xs sm:text-sm text-gray-600 pl-5 leading-relaxed">
                  {faq.a}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Road Roller Only Internal Links Directory */}
        <section className="max-w-5xl mx-auto px-2 pb-12">
          <div className="border-t border-gray-100 pt-10 text-center mb-6 space-y-2">
            <h2 className="text-xl font-bold text-slate-900">
              Katihar District Road Roller Services — All Areas &amp; Guides
            </h2>
            <p className="text-xs text-gray-500">
              Apne prakhand ya kaam ke hisab se page dekhein — Direct Call: 9263387819
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {roadRollerPages.map((lp) => (
              <Link
                key={lp.slug}
                to={`/p/${lp.slug}`}
                className={`p-3 rounded-xl border text-center transition text-xs font-bold truncate ${
                  lp.slug === pageConfig.slug
                    ? "bg-amber-50 border-amber-500 text-amber-900"
                    : "bg-white border-gray-200 hover:border-amber-400 text-gray-700 hover:text-slate-950"
                }`}
              >
                {lp.mainKeyword}
              </Link>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div id="seo-landing-root" className="min-h-screen text-gray-800 selection:bg-primary/20 space-y-10">

      {/* 1. TOP LIVE WEBSITE PANEL (WhatsApp Bar + Direct Login when logged out, Full New Order Panel when logged in) */}
      <section className="max-w-xl mx-auto space-y-2">
        {/* Compact Top WhatsApp Support Bar */}
        <div className="flex justify-center">
          <a
            href={whatsappDirectUrl}
            target={isMobileUa ? undefined : "_blank"}
            rel={isMobileUa ? undefined : "noopener noreferrer"}
            aria-label="WhatsApp message only at 7859002927"
            className="group inline-flex items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-emerald-500/35 transition-colors text-left shadow-sm max-w-full"
          >
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-sm">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
              </svg>
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[9px] sm:text-[10px] font-medium text-emerald-300 whitespace-nowrap">
                WhatsApp Message Only
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-white tracking-wide tabular-nums whitespace-nowrap mt-0.5">
                7859002927
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-bold text-slate-950 bg-[#25D366] group-hover:bg-emerald-400 px-2 sm:px-2.5 py-1 rounded-md transition-colors whitespace-nowrap shrink-0">
              Message <ArrowRight className="w-3 h-3" />
            </span>
          </a>
        </div>

        {/* Live Website Experience: Full Order Panel when logged in, Direct Google Login when logged out */}
        {!authLoading && user ? (
          <Courses preserveDocumentTitle={true} />
        ) : (
          <div className="w-full max-w-md mx-auto pt-1 pb-2">
            <Card className="border border-gray-100 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.08)] bg-white rounded-[2.5rem]">
              <CardHeader className="p-7 pt-8 text-center space-y-4 flex flex-col items-center">
                <div className="w-18 h-18 rounded-2xl overflow-hidden shadow-lg border-2 border-white bg-slate-950 flex items-center justify-center">
                  <img
                    src={pLogo}
                    alt="Pyare SMM Panel"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "/logo.png";
                    }}
                  />
                </div>
                <CardTitle className="text-2xl font-bold tracking-tight text-gray-900">
                  Welcome Back
                </CardTitle>
                <CardDescription className="text-gray-500 font-medium text-xs sm:text-sm">
                  Continue with Google to access {pageConfig.mainKeyword} &amp; instant UPI panel.
                </CardDescription>
              </CardHeader>

              <CardContent className="p-7 pt-0 space-y-5">
                <div className="py-1">
                  <Button
                    variant="outline"
                    type="button"
                    className="w-full h-14 rounded-2xl border-2 border-gray-200 hover:border-primary/25 hover:bg-primary/5 transition-all duration-200 flex items-center justify-center gap-3 group shadow-sm active:scale-95 bg-white"
                    onClick={handleGoogleLogin}
                    disabled={isLoggingIn || authLoading}
                  >
                    {isLoggingIn ? (
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    ) : (
                      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.08H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.92l2.85-2.22c-.22-.67-.35-1.37-.35-2.1z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.08l3.66 2.84c.87-2.6 3.3-4.54 6.16-4.54z" fill="#EA4335" />
                      </svg>
                    )}
                    <span className="text-base font-bold text-gray-700 group-hover:text-primary transition-colors">
                      {isLoggingIn ? "Connecting..." : "Continue with Google"}
                    </span>
                  </Button>
                </div>

                <p className="text-center text-[11px] text-gray-400 font-medium px-2">
                  By continuing, you agree to our Terms of Service and Privacy Policy. All logins are safely routed through secure SSL.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      {/* 2. SEO HERO & FULL LANDING PAGE ARTICLE CONTENT BELOW */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-primary/20 text-white py-12 px-5 rounded-3xl shadow-xl border border-slate-800">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-4xl mx-auto text-center relative z-10 space-y-5">
          <p className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-primary tracking-wide">
            <Zap className="w-3.5 h-3.5 fill-primary shrink-0" />
            <span>Verified Original SMM Services · {pageConfig.category}</span>
          </p>
          
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight text-balance max-w-3xl mx-auto">
            {pageConfig.h1}
          </h1>

          <p className="text-sm sm:text-base text-slate-300 font-medium max-w-2xl mx-auto leading-relaxed">
            {pageConfig.introText}
          </p>

          {/* Quick trust highlights */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-8 border-t border-white/10 text-slate-300 text-xs font-medium">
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

      {/* 3. CORE MARKETING & RICH KEYWORD DENSE CONTENT (For high-retention bot indexing) */}
      <section className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 px-2">
        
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

      {/* 4. FILTERABLE INTERNAL LINKING DIRECTORY ACROSS ALL 60,000+ SMM SEO PAGES */}
      <section className="max-w-5xl mx-auto px-4 mb-20">
        {(() => {
          const totalCounts = getTotalCategoryCounts();
          let visiblePages: typeof landingPages = [];
          let totalMatchingCount = TOTAL_SMM_PAGES_COUNT;

          if (dirCategory === "Recommended") {
            const curIdx = getLandingPageIndexBySlug(pageConfig.slug);
            const recMap = new Map<string, typeof landingPages[number]>();
            const addRec = (lp?: typeof landingPages[number]) => {
              if (!lp || lp.category === "Road Roller" || lp.slug === pageConfig.slug || recMap.has(lp.slug)) return;
              recMap.set(lp.slug, lp);
            };
            landingPages.slice(0, 8).forEach(addRec);
            [7, 43, 353, 1999, 10015, 12505, 22515, 32515, 45005, 62003, 78007, 92009].forEach((step) => {
              addRec(getLandingPageAt((curIdx + step) % TOTAL_LANDING_PAGES_COUNT));
            });
            searchAllLandingPages("", pageConfig.category, 25).forEach(addRec);
            const recList = Array.from(recMap.values());
            totalMatchingCount = recList.length;
            visiblePages = recList.slice(0, dirLimit);
          } else {
            visiblePages = searchAllLandingPages("", dirCategory, dirLimit);
            if (dirCategory === "All") {
              totalMatchingCount = TOTAL_SMM_PAGES_COUNT;
            } else if (dirCategory === "Hinglish Guides") {
              totalMatchingCount = Math.floor(TOTAL_SMM_PAGES_COUNT * 0.55);
            } else if (dirCategory === "Resellers") {
              totalMatchingCount = 1500;
            } else {
              totalMatchingCount = totalCounts[dirCategory] || visiblePages.length;
            }
          }

          return (
            <>
              <div className="border-t border-gray-100 pt-12 text-center mb-6 space-y-2">
                <h2 className="text-xl font-bold text-slate-900">Explore All {TOTAL_SMM_PAGES_COUNT.toLocaleString()} SMM Services &amp; Guides</h2>
                <p className="text-xs text-gray-400">Browse wholesale SMM packages, How-To growth guides &amp; monetization across Instagram, YouTube, Facebook, WhatsApp, Telegram, Twitter (X) &amp; TikTok</p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
                {["Recommended", "Hinglish Guides", "Instagram", "YouTube", "Facebook", "WhatsApp", "Telegram", "Twitter", "TikTok", "Resellers", "All"].map((cat) => (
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
                    {cat === "All" ? `All (${TOTAL_SMM_PAGES_COUNT.toLocaleString()})` : cat}
                  </button>
                ))}
              </div>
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

              {visiblePages.length >= dirLimit && totalMatchingCount > visiblePages.length && (
                <div className="mt-6 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDirLimit((prev) => prev + 60)}
                    className="rounded-xl text-xs font-bold px-6"
                  >
                    Show More ({(totalMatchingCount - visiblePages.length).toLocaleString()} remaining)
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
