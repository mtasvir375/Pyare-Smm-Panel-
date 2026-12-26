import {
  landingPages,
  resolveLandingPageBySlug,
  getLandingPageIndexBySlug,
  getLandingPageAt,
  getLandingPageSlugAndPriorityAt,
  ONLINE_SITEMAP_CAP,
  TOTAL_BASE_PAGES_COUNT,
  TOTAL_LANDING_PAGES_COUNT,
  generateLandingPageSEOContent
} from "../src/data/landingPages";
import { applyDomainSeoVariant, isDotComOrigin } from "../src/lib/seoDomainVariant";

function escapeHtmlAttr(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function getSeoPageBySlug(slug?: string) {
  const clean = String(slug || "").trim().replace(/^\/+|\/+$/g, "");
  const found = resolveLandingPageBySlug(clean) || landingPages[0];
  return generateLandingPageSEOContent(found);
}

export function resolveSeoOrigin(hostHeader?: string, protoHeader?: string): string {
  const host = String(hostHeader || "").split(",")[0].trim().toLowerCase();
  const proto = String(protoHeader || "https").split(",")[0].trim().toLowerCase() || "https";
  if (host.includes("pyaresmmpanel.com")) return "https://www.pyaresmmpanel.com";
  if (host.includes("pyaresmmpanel.online")) return "https://www.pyaresmmpanel.online";
  if (host) return `${proto}://${host}`;
  return "https://www.pyaresmmpanel.com";
}

export function isRemovedOnlineSlug(slug?: string, origin?: string): boolean {
  const cleanOrigin = String(origin || "").toLowerCase();
  if (isDotComOrigin(cleanOrigin) || !cleanOrigin.includes("pyaresmmpanel.online")) {
    return false;
  }
  const clean = String(slug || "").trim().replace(/^\/+|\/+$/g, "");
  if (!clean) return false;
  const found = resolveLandingPageBySlug(clean);
  if (!found) return true;
  return getLandingPageIndexBySlug(found.slug) >= ONLINE_SITEMAP_CAP;
}

export function renderRemovedOnlinePageHtml(baseHtml: string): string {
  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>Page Removed</title>`);
  if (/<meta\s+name="robots"[^>]*>/i.test(html)) {
    html = html.replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, `<meta name="robots" content="noindex, nofollow" />`);
  } else {
    html = html.replace(/<\/head>/i, `    <meta name="robots" content="noindex, nofollow" />\n  </head>`);
  }
  html = html.replace(
    /<div\s+id="root"\s*><\/div>/i,
    `<div id="root"><main style="max-width:640px;margin:80px auto;padding:24px;text-align:center;font-family:system-ui,-apple-system,sans-serif;color:#111827;"><h1>410 — Page Removed</h1><p>This page has been permanently removed from pyaresmmpanel.online.</p><p><a href="/" style="color:#4f46e5;font-weight:700;">Go to Homepage</a></p></main></div>`
  );
  return html;
}

export function renderLandingPageHtml(baseHtml: string, slug?: string, origin = "https://www.pyaresmmpanel.com"): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const isDotCom = isDotComOrigin(cleanOrigin);
  const page = applyDomainSeoVariant(getSeoPageBySlug(slug), cleanOrigin);
  const canonicalUrl = `${cleanOrigin}/p/${page.slug}`;
  const titleEsc = escapeHtmlText(page.title);
  const titleAttr = escapeHtmlAttr(page.title);
  const descAttr = escapeHtmlAttr(page.metaDesc);
  const kwAttr = escapeHtmlAttr(page.keywords.join(", "));
  const urlAttr = escapeHtmlAttr(canonicalUrl);
  const imageAttr = escapeHtmlAttr(`${cleanOrigin}/favicon.png`);

  let html = baseHtml;

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`);
  html = html.replace(/<meta\s+name="title"\s+content="[^"]*"\s*\/?>/i, `<meta name="title" content="${titleAttr}" />`);
  html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${descAttr}" />`);
  html = html.replace(/<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i, `<meta name="keywords" content="${kwAttr}" />`);
  if (/<link\s+rel="canonical"[^>]*>/i.test(html)) {
    html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${urlAttr}" />`);
  } else {
    html = html.replace(/<\/head>/i, `    <link rel="canonical" href="${urlAttr}" />\n  </head>`);
  }

  html = html.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${urlAttr}" />`);
  html = html.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${titleAttr}" />`);
  html = html.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${descAttr}" />`);
  html = html.replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${imageAttr}" />`);

  html = html.replace(/<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:url" content="${urlAttr}" />`);
  html = html.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${titleAttr}" />`);
  html = html.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${descAttr}" />`);
  html = html.replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${imageAttr}" />`);

  const isRoadRoller = page.category === "Road Roller";

  // Always strip homepage JSON-LD blocks (Product/FAQPage) so /p/ pages never emit duplicate FAQPage schema
  html = html.replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi, "");

  if (isRoadRoller) {
    html = html.replace(/<meta\s+name="application-name"\s+content="[^"]*"\s*\/?>/i, `<meta name="application-name" content="Katihar Road Roller Service" />`);
    html = html.replace(/<meta\s+name="author"\s+content="[^"]*"\s*\/?>/i, `<meta name="author" content="Katihar Road Roller Rental Service" />`);
    html = html.replace(/<meta\s+name="publisher"\s+content="[^"]*"\s*\/?>/i, `<meta name="publisher" content="Katihar Road Roller Rental Service" />`);
    html = html.replace(/<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:site_name" content="Katihar Road Roller Service" />`);
    html = html.replace(/<meta\s+name="geo\.region"\s+content="[^"]*"\s*\/?>/i, `<meta name="geo.region" content="IN-BR" />`);
    html = html.replace(/<meta\s+name="geo\.placename"\s+content="[^"]*"\s*\/?>/i, `<meta name="geo.placename" content="Katihar, Bihar" />`);
  }

  const localBusinessJsonLd = isRoadRoller
    ? {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "name": "Katihar Road Roller Rental Service",
        "description": page.metaDesc,
        "url": canonicalUrl,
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
      }
    : null;

  const serviceJsonLd = isRoadRoller
    ? {
        "@context": "https://schema.org",
        "@type": "Service",
        "name": page.h1,
        "serviceType": "Road Roller Rental & Compaction Service",
        "provider": {
          "@type": "LocalBusiness",
          "name": "Katihar Road Roller Rental Service",
          "telephone": "+919263387819"
        },
        "areaServed": {
          "@type": "AdministrativeArea",
          "name": "Katihar District, Bihar"
        },
        "description": page.metaDesc,
        "url": canonicalUrl
      }
    : {
        "@context": "https://schema.org",
        "@type": "Service",
        "name": page.h1,
        "serviceType": `${page.category} Social Media Marketing`,
        "provider": {
          "@type": "Organization",
          "name": "Pyare SMM Panel",
          "url": `${cleanOrigin}/`,
          "sameAs": [
            "https://www.pyaresmmpanel.com/"
          ]
        },
        "areaServed": {
          "@type": "Country",
          "name": "India"
        },
        "description": page.metaDesc,
        "url": canonicalUrl
      };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": isRoadRoller ? "Katihar Road Roller Service" : "Pyare SMM Panel",
        "item": isRoadRoller ? `${cleanOrigin}/p/road-roller-rent-in-katihar` : `${cleanOrigin}/`
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": page.mainKeyword,
        "item": canonicalUrl
      }
    ]
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": page.faq.map((item: any) => ({
      "@type": "Question",
      "name": item.q,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": item.a
      }
    }))
  };

  const structuredDataBlock = [
    ...(localBusinessJsonLd ? [`<script type="application/ld+json">${JSON.stringify(localBusinessJsonLd)}</script>`] : []),
    `<script type="application/ld+json">${JSON.stringify(serviceJsonLd)}</script>`,
    `<script type="application/ld+json">${JSON.stringify(breadcrumbJsonLd)}</script>`,
    `<script type="application/ld+json">${JSON.stringify(faqJsonLd)}</script>`
  ].join("\n    ");

  html = html.replace(/<\/head>/i, `    ${structuredDataBlock}\n  </head>`);

  const currentIndex = getLandingPageIndexBySlug(page.slug);
  const relatedMap = new Map<string, typeof landingPages[number]>();
  const addRel = (lp?: typeof landingPages[number]) => {
    if (!lp || lp.slug === page.slug || relatedMap.has(lp.slug)) return;
    if (isRoadRoller && lp.category !== "Road Roller") return;
    if (!isRoadRoller && lp.category === "Road Roller") return;
    relatedMap.set(lp.slug, lp);
  };

  if (isRoadRoller) {
    landingPages.filter((lp) => lp.category === "Road Roller").forEach(addRel);
  } else {
    landingPages.slice(0, 6).forEach(addRel);
    const poolSize = isDotCom ? TOTAL_BASE_PAGES_COUNT : Math.min(ONLINE_SITEMAP_CAP, TOTAL_BASE_PAGES_COUNT);
    const strides = isDotCom
      ? [1, 2, 3, 7, 17, 73, 353, 1499, 5003, 12503, 22507, 37511, 49999, 61001, 75007, 89999]
      : [1, 2, 3, 7, 17, 73, 353, 787, 1499, 2503, 3511, 4999, 6101, 7499, 8713, 9973];
    for (const step of strides) {
      addRel(getLandingPageAt((currentIndex + step) % poolSize));
    }
    for (let i = 1; i <= 5; i++) {
      addRel(getLandingPageAt((currentIndex - i + poolSize) % poolSize));
    }
    for (let i = 0; i < landingPages.length && relatedMap.size < 32; i++) {
      if (landingPages[i].category === page.category) addRel(landingPages[i]);
    }
  }

  const relatedLinksHtml = Array.from(relatedMap.values())
    .map((lp) => `<a href="/p/${escapeHtmlAttr(lp.slug)}">${escapeHtmlText(lp.mainKeyword)}</a>`)
    .join(" | ");

  const faqHtml = page.faq
    .map(
      (item: any) =>
        `<article><h3>${escapeHtmlText(item.q)}</h3><p>${escapeHtmlText(item.a)}</p></article>`
    )
    .join("");

  const ssrFallbackBody = isRoadRoller
    ? `
      <main id="seo-ssr-preview" style="max-width:860px;margin:0 auto;padding:32px 16px;font-family:system-ui,-apple-system,sans-serif;color:#111827;line-height:1.6;">
        <header>
          <p style="font-size:12px;font-weight:700;color:#b45309;text-transform:uppercase;letter-spacing:.06em;">Katihar Road Roller Rental Service — Bihar (All 16 Blocks)</p>
          <h1 style="font-size:32px;font-weight:800;margin:8px 0 12px;">${escapeHtmlText(page.h1)}</h1>
          <p style="font-size:16px;color:#374151;">${escapeHtmlText(page.introText)}</p>
          <p style="margin-top:16px;"><a href="tel:+919263387819" style="font-weight:800;color:#b45309;">Call Now: +91 9263387819</a> &middot; <a href="https://api.whatsapp.com/send?phone=919263387819" style="font-weight:700;color:#15803d;">WhatsApp: 9263387819</a></p>
        </header>
        <section style="margin-top:28px;">
          <h2>${escapeHtmlText(page.section1_title)}</h2>
          <p>${escapeHtmlText(page.section1_text)}</p>
          <h2>${escapeHtmlText(page.section2_title)}</h2>
          <p>${escapeHtmlText(page.section2_text)}</p>
        </section>
        <section style="margin-top:28px;">
          <h2>Frequently Asked Questions</h2>
          ${faqHtml}
        </section>
        <nav aria-label="Katihar Road Roller Services" style="margin-top:28px;font-size:13px;color:#4b5563;">
          ${relatedLinksHtml}
        </nav>
      </main>`
    : `
      <main id="seo-ssr-preview" style="max-width:860px;margin:0 auto;padding:32px 16px;font-family:system-ui,-apple-system,sans-serif;color:#111827;line-height:1.6;">
        <header>
          <p style="font-size:12px;font-weight:700;color:${isDotCom ? "#059669" : "#6366f1"};text-transform:uppercase;letter-spacing:.06em;">${isDotCom ? "PyareSMMPanel.com — Wholesale Creator & Reseller Portal" : "Pyare SMM Panel"} — ${escapeHtmlText(page.category)}</p>
          <h1 style="font-size:32px;font-weight:800;margin:8px 0 12px;">${escapeHtmlText(page.h1)}</h1>
          <p style="font-size:16px;color:#374151;">${escapeHtmlText(page.introText)}</p>
          <p style="margin-top:16px;"><a href="/courses" style="font-weight:700;color:#4f46e5;">${isDotCom ? "Start Order on .com" : "Place Order Now"}</a> &middot; <a href="/services" style="font-weight:700;color:#4f46e5;">All Services</a> &middot; <a href="/login" style="font-weight:700;color:#4f46e5;">Create Free Account</a></p>
        </header>
        <section style="margin-top:20px;">
          <h2>${isDotCom ? `Why Order ${escapeHtmlText(page.mainKeyword)} on PyareSMMPanel.com` : `Key Highlights — ${escapeHtmlText(page.mainKeyword)}`}</h2>
          <ul>
            ${isDotCom
              ? `<li><strong>Reseller Pricing:</strong> Direct INR wholesale rates tailored for creators &amp; agencies</li>
            <li><strong>No Credentials:</strong> Only public ${escapeHtmlText(page.category)} links required — zero password asked</li>
            <li><strong>Instant Wallet:</strong> Automated Paytm, PhonePe, Google Pay &amp; FamPay QR credit</li>
            <li><strong>Protected Orders:</strong> Live tracking, refill support &amp; automatic cancel refunds</li>`
              : `<li><strong>Start Time:</strong> Instant 0–5 Minutes Automated Processing</li>
            <li><strong>Safety:</strong> 100% Password-Free Public Link Ordering</li>
            <li><strong>Payments:</strong> 24/7 Paytm, PhonePe, Google Pay &amp; FamPay UPI QR</li>
            <li><strong>Guarantee:</strong> 1-Click Refill Support &amp; Auto-Refund on Cancel</li>`
            }
          </ul>
        </section>
        <section style="margin-top:28px;">
          <h2>${escapeHtmlText(page.section1_title)}</h2>
          <p>${escapeHtmlText(page.section1_text)}</p>
          <h2>${escapeHtmlText(page.section2_title)}</h2>
          <p>${escapeHtmlText(page.section2_text)}</p>
        </section>
        <section style="margin-top:28px;">
          <h2>Frequently Asked Questions</h2>
          ${faqHtml}
        </section>
        <nav aria-label="Popular SMM Services" style="margin-top:28px;font-size:13px;color:#4b5563;">
          ${relatedLinksHtml}
        </nav>
      </main>`;

  html = html.replace(/<div\s+id="root"\s*><\/div>/i, `<div id="root">${ssrFallbackBody}\n    </div>`);

  return html;
}

export const SITEMAP_CHUNK_SIZE = 21000;

export function getSitemapPartCount(origin?: string): number {
  const count =
    origin && !isDotComOrigin(origin)
      ? Math.min(ONLINE_SITEMAP_CAP, TOTAL_LANDING_PAGES_COUNT)
      : TOTAL_BASE_PAGES_COUNT;
  return Math.ceil(count / SITEMAP_CHUNK_SIZE);
}

export function generateSitemapIndexXml(origin = "https://www.pyaresmmpanel.com"): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const today = new Date().toISOString().slice(0, 10);
  const parts = getSitemapPartCount(cleanOrigin);
  const entries: string[] = [];
  for (let i = 1; i <= parts; i++) {
    entries.push(`  <sitemap><loc>${escapeHtmlText(`${cleanOrigin}/sitemap-${i}.xml`)}</loc><lastmod>${today}</lastmod></sitemap>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</sitemapindex>\n`;
}

export function generateSitemapChunkXml(part: number, origin = "https://www.pyaresmmpanel.com"): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const today = new Date().toISOString().slice(0, 10);
  const isDotCom = isDotComOrigin(cleanOrigin);
  const totalCount = isDotCom
    ? TOTAL_BASE_PAGES_COUNT
    : Math.min(ONLINE_SITEMAP_CAP, TOTAL_LANDING_PAGES_COUNT);
  const partsCount = getSitemapPartCount(cleanOrigin);
  const safePart = Math.max(1, Math.min(partsCount, Math.floor(part || 1)));
  const start = (safePart - 1) * SITEMAP_CHUNK_SIZE;
  const end = Math.min(totalCount, start + SITEMAP_CHUNK_SIZE);

  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`
  ];

  if (safePart === 1) {
    lines.push(
      `<url><loc>${escapeHtmlText(`${cleanOrigin}/`)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`,
      `<url><loc>${escapeHtmlText(`${cleanOrigin}/services`)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
      `<url><loc>${escapeHtmlText(`${cleanOrigin}/login`)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
      `<url><loc>${escapeHtmlText(`${cleanOrigin}/courses`)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.9</priority></url>`
    );
  }

  for (let idx = start; idx < end; idx++) {
    const info = getLandingPageSlugAndPriorityAt(idx);
    if (!info) continue;
    if (isDotCom && info.slug.includes("road-roller")) continue;
    lines.push(
      `<url><loc>${escapeHtmlText(`${cleanOrigin}/p/${info.slug}`)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${info.priority}</priority></url>`
    );
  }

  lines.push(`</urlset>`);
  return lines.join("\n") + "\n";
}

export function generateDynamicSitemapXml(origin = "https://www.pyaresmmpanel.com"): string {
  return generateSitemapIndexXml(origin);
}
