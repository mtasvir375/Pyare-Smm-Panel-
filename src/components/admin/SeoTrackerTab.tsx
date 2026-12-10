import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { landingPages } from "@/data/landingPages";
import { formatApiUrl } from "@/lib/apiConfig";
import axios from "axios";
import { toast } from "sonner";
import {
  Search,
  ExternalLink,
  Copy,
  Check,
  Users,
  TrendingUp,
  Globe,
  RefreshCw,
  CheckCircle2,
  BarChart3
} from "lucide-react";

interface SeoTrackerTabProps {
  adminEmail?: string | null;
}

export function SeoTrackerTab({ adminEmail }: SeoTrackerTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [copiedSitemap, setCopiedSitemap] = useState(false);
  const [seoSignups, setSeoSignups] = useState<any[]>([]);
  const [loadingSignups, setLoadingSignups] = useState(false);
  const [hasLoadedSignups, setHasLoadedSignups] = useState(false);

  const sitemapUrl = "https://www.pyaresmmpanel.online/sitemap.xml";
  const searchConsoleUrl = "https://search.google.com/search-console";

  const categoryCounts = useMemo(() => {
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
    for (const lp of landingPages) {
      if (lp.category in counts) {
        counts[lp.category]++;
      } else {
        counts.Other++;
      }
    }
    return counts;
  }, []);

  const filteredPages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return landingPages
      .filter((lp) => {
        if (categoryFilter !== "All") {
          if (categoryFilter === "Other") {
            if (["Instagram", "YouTube", "Facebook", "WhatsApp", "Telegram", "Twitter", "TikTok"].includes(lp.category)) return false;
          } else if (lp.category !== categoryFilter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          lp.slug.toLowerCase().includes(q) ||
          lp.mainKeyword.toLowerCase().includes(q) ||
          lp.title.toLowerCase().includes(q) ||
          lp.keywords.some((k) => k.toLowerCase().includes(q))
        );
      })
      .slice(0, 40);
  }, [searchTerm, categoryFilter]);

  const handleCopySitemap = async () => {
    try {
      await navigator.clipboard.writeText(sitemapUrl);
      setCopiedSitemap(true);
      toast.success("Sitemap URL copied!");
      setTimeout(() => setCopiedSitemap(false), 2000);
    } catch {
      toast.error("Copy failed");
    }
  };

  const handleLoadSeoSignups = async () => {
    if (loadingSignups) return;
    setLoadingSignups(true);
    try {
      const res = await axios.get(formatApiUrl("/api/admin/seo-signups"), {
        headers: {
          "x-admin-email": adminEmail || "mtasvir375@gmail.com"
        },
        timeout: 10000
      });
      if (res.data?.success) {
        setSeoSignups(Array.isArray(res.data.users) ? res.data.users : []);
        setHasLoadedSignups(true);
        toast.success(`${res.data.users?.length || 0} SEO/Google customers loaded`);
      } else {
        toast.error(res.data?.error || "Failed to load SEO signups");
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || "Failed to load SEO customer report");
    } finally {
      setLoadingSignups(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Summary (0 DB reads) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <Card className="border-none shadow-sm bg-slate-900 text-white col-span-2 sm:col-span-1">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-slate-300 font-semibold">Total Live Pages</p>
            <p className="text-2xl font-black mt-1 tabular-nums">{landingPages.length.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-pink-50">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-pink-700 font-semibold">Instagram</p>
            <p className="text-xl font-black text-pink-950 mt-1 tabular-nums">{categoryCounts.Instagram.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-red-50">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-red-700 font-semibold">YouTube</p>
            <p className="text-xl font-black text-red-950 mt-1 tabular-nums">{categoryCounts.YouTube.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-blue-50">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-blue-700 font-semibold">Facebook</p>
            <p className="text-xl font-black text-blue-950 mt-1 tabular-nums">{categoryCounts.Facebook.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-emerald-50">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-emerald-700 font-semibold">WhatsApp</p>
            <p className="text-xl font-black text-emerald-950 mt-1 tabular-nums">{categoryCounts.WhatsApp.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-sky-50">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-sky-700 font-semibold">Telegram</p>
            <p className="text-xl font-black text-sky-950 mt-1 tabular-nums">{categoryCounts.Telegram.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-slate-100">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-slate-700 font-semibold">Twitter (X)</p>
            <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">{categoryCounts.Twitter.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-amber-50">
          <CardContent className="p-3.5">
            <p className="text-[11px] text-amber-800 font-semibold">TikTok &amp; Other</p>
            <p className="text-xl font-black text-amber-950 mt-1 tabular-nums">{(categoryCounts.TikTok + categoryCounts.Other).toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      {/* Google Search Check & Sitemap Submit Card */}
      <Card className="border border-emerald-200 bg-emerald-50/40 shadow-sm rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold flex items-center gap-2 text-emerald-950">
            <Globe className="w-5 h-5 text-emerald-600" />
            Google Search Check &amp; Sitemap (0 DB Quota Impact)
          </CardTitle>
          <CardDescription className="text-xs text-emerald-800">
            Kaunse pages Google Search me dikh rahe hain aur kitne clicks aa rahe hain, yeh aap Google Search Console me live dekh sakte hain:
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white p-3 rounded-xl border border-emerald-100">
            <div className="flex-1 text-xs font-mono text-gray-700 truncate">{sitemapUrl}</div>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={handleCopySitemap} className="rounded-lg gap-1.5 text-xs">
                {copiedSitemap ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSitemap ? "Copied" : "Copy Sitemap"}
              </Button>
              <a href={sitemapUrl} target="_blank" rel="noreferrer">
                <Button type="button" size="sm" variant="outline" className="rounded-lg gap-1.5 text-xs">
                  <ExternalLink className="w-3.5 h-3.5" /> Open XML
                </Button>
              </a>
              <a href={searchConsoleUrl} target="_blank" rel="noreferrer">
                <Button type="button" size="sm" className="rounded-lg gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  <BarChart3 className="w-3.5 h-3.5" /> Google Search Console
                </Button>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-700">
            <div className="bg-white p-3 rounded-xl border border-gray-100 space-y-1">
              <p className="font-bold text-slate-900">1. Google Search me check karne ka shortcut:</p>
              <p className="text-gray-600">Google par jaakar search karein: <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded">site:pyaresmmpanel.online/p/</span> — isse turant dikh jayega Google ne kitne pages index kar liye hain.</p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-gray-100 space-y-1">
              <p className="font-bold text-slate-900">2. Search Console &rarr; Pages &amp; Performance:</p>
              <p className="text-gray-600">Search Console me <b>Performance &rarr; Pages / Queries</b> kholne par exact dikhta hai ki kaunsa keyword #1–#10 par rank kar raha hai aur kitne clicks aaye.</p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-gray-100 space-y-1">
              <p className="font-bold text-slate-900">3. Customer yahan se aaya ya nahi?</p>
              <p className="text-gray-600">Jab koi visitor in {landingPages.length} pages se aakar naya account banata hai, website automatically uska exact keyword page &amp; referrer save karti hai (niche button se dekhen).</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live SEO Customers Attribution Tracker (On-Demand Only) */}
      <Card className="border border-indigo-200 bg-white shadow-sm rounded-2xl">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base font-bold flex items-center gap-2 text-slate-900">
              <Users className="w-5 h-5 text-indigo-600" />
              SEO &amp; Google Customers Tracker
            </CardTitle>
            <CardDescription className="text-xs text-gray-500">
              Yahan un naye customers ki list dikhegi jo aapke {landingPages.length} SEO keyword pages ke zariye register hue hain (Zero background reads — sirf button dabane par load hoga).
            </CardDescription>
          </div>
          <Button
            type="button"
            onClick={handleLoadSeoSignups}
            disabled={loadingSignups}
            className="rounded-xl gap-2 shrink-0 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSignups ? "animate-spin" : ""}`} />
            {loadingSignups ? "Checking..." : hasLoadedSignups ? "Refresh SEO Customers" : "Check SEO Customers"}
          </Button>
        </CardHeader>
        <CardContent>
          {!hasLoadedSignups ? (
            <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <TrendingUp className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">Click "Check SEO Customers" to view signups coming from your {landingPages.length} SEO pages</p>
              <p className="text-[11px] text-gray-400 mt-1">Only loads on click so zero database quota is used automatically.</p>
            </div>
          ) : seoSignups.length === 0 ? (
            <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <CheckCircle2 className="w-7 h-7 text-gray-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">Abhi tak SEO pages se naya signup record nahi mila hai.</p>
              <p className="text-[11px] text-gray-500 mt-1">Deploy karne aur sitemap.xml submit karne ke baad jaise hi naye users Google se aakar login karenge, yahan unka keyword page dikhna shuru ho jayega.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {seoSignups.map((u) => (
                <div key={u.id || u.uid} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-gray-100 bg-slate-50/70">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{u.email || u.displayName || u.id}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-gray-600">
                      <Badge variant="secondary" className="text-[10px] font-bold bg-indigo-100 text-indigo-800">
                        /p/{u.signupSourceSlug}
                      </Badge>
                      {u.signupSourceCategory && (
                        <Badge variant="outline" className="text-[10px]">{u.signupSourceCategory}</Badge>
                      )}
                      <span>Referrer: <b>{u.signupReferrer || "direct"}</b></span>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs">
                    <p className="font-bold text-emerald-700">Wallet: ₹{Number(u.balance || 0).toFixed(2)}</p>
                    <p className="text-[10px] text-gray-400">{u.createdAt ? new Date(u.createdAt).toLocaleDateString() : ""}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Search & Preview All 500 Keyword Pages */}
      <Card className="border-none shadow-sm rounded-2xl">
        <CardHeader className="pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold">Browse &amp; Preview All {landingPages.length} Keyword Pages</CardTitle>
              <CardDescription className="text-xs text-gray-500">Kisi bhi platform, service, city ya keyword ko search karke uska live Google page check karein</CardDescription>
            </div>
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search e.g. Jaipur, Reels, Telegram..."
                className="pl-9 rounded-xl bg-white"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-2">
            {["All", "Instagram", "YouTube", "Facebook", "WhatsApp", "Telegram", "Twitter", "TikTok", "Other"].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
                  categoryFilter === cat
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredPages.map((lp) => (
              <a
                key={lp.slug}
                href={`/p/${lp.slug}`}
                target="_blank"
                rel="noreferrer"
                className="p-3 rounded-xl border border-gray-100 hover:border-indigo-300 hover:bg-indigo-50/30 transition flex items-start justify-between gap-2 group"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate group-hover:text-indigo-700">{lp.title}</p>
                  <p className="text-[11px] font-mono text-gray-400 truncate mt-0.5">/p/{lp.slug}</p>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <Badge variant="outline" className="text-[10px] py-0">{lp.category}</Badge>
                    <span className="text-[10px] text-gray-500 truncate">{lp.keywords[0]}</span>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 group-hover:text-indigo-600 shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
          <p className="text-[11px] text-gray-400 text-center mt-4">
            Showing {filteredPages.length} matching pages (type any keyword above to filter across all {landingPages.length} pages).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
