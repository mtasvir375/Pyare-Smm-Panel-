import fs from "fs";
import path from "path";
import {
  renderLandingPageHtml,
  generateSitemapIndexXml,
  generateSitemapChunkXml
} from "./seoRenderer";

export default async function handler(req: any, res: any) {
  try {
    const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim() || "https";
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "www.pyaresmmpanel.online").split(",")[0].trim();
    const requestOrigin = host.includes("pyaresmmpanel.online") ? "https://www.pyaresmmpanel.online" : `${proto}://${host}`;

    const sitemapParam = req.query?.sitemap;
    if (sitemapParam) {
      const val = Array.isArray(sitemapParam) ? sitemapParam[0] : String(sitemapParam);
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
      if (val === "index") {
        return res.status(200).send(generateSitemapIndexXml(requestOrigin));
      }
      const partNum = parseInt(val, 10);
      if (Number.isFinite(partNum) && partNum >= 1) {
        return res.status(200).send(generateSitemapChunkXml(partNum, requestOrigin));
      }
    }

    const rawSlug = req.query?.slug ?? req.query?.seoSlug ?? "";
    const slug = Array.isArray(rawSlug) ? rawSlug[0] : String(rawSlug || "");

    let baseHtml = (globalThis as any).__memSeoBaseHtml as string | undefined;
    const cachedAt = Number((globalThis as any).__memSeoBaseHtmlAt || 0);
    if (!baseHtml || Date.now() - cachedAt > 10 * 60 * 1000) {
      const localPaths = [
        path.join(process.cwd(), "dist", "index.html"),
        path.join(process.cwd(), "index.html")
      ];
      for (const p of localPaths) {
        try {
          if (fs.existsSync(p)) {
            const content = fs.readFileSync(p, "utf-8");
            if (content && content.includes("<div id=\"root\"")) {
              baseHtml = content;
              break;
            }
          }
        } catch (e) {}
      }
      if (!baseHtml) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4500);
          const idxRes = await fetch(`${proto}://${host}/index.html`, { signal: controller.signal });
          clearTimeout(timer);
          if (idxRes.ok) {
            const txt = await idxRes.text();
            if (txt && txt.includes("<head")) {
              baseHtml = txt;
            }
          }
        } catch (e) {}
      }
      if (baseHtml) {
        (globalThis as any).__memSeoBaseHtml = baseHtml;
        (globalThis as any).__memSeoBaseHtmlAt = Date.now();
      }
    }

    if (!baseHtml) {
      baseHtml = `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><meta name="robots" content="index, follow" /><title>Pyare SMM Panel</title><meta name="title" content="Pyare SMM Panel" /><meta name="description" content="" /><meta name="keywords" content="" /><link rel="canonical" href="https://www.pyaresmmpanel.online/" /><meta property="og:type" content="website" /><meta property="og:url" content="https://www.pyaresmmpanel.online/" /><meta property="og:title" content="Pyare SMM Panel" /><meta property="og:description" content="" /><meta property="og:image" content="https://www.pyaresmmpanel.online/favicon.png" /><meta name="twitter:url" content="https://www.pyaresmmpanel.online/" /><meta name="twitter:title" content="Pyare SMM Panel" /><meta name="twitter:description" content="" /><meta name="twitter:image" content="https://www.pyaresmmpanel.online/favicon.png" /></head><body><div id="root"></div></body></html>`;
    }

    const renderedHtml = renderLandingPageHtml(baseHtml, slug, requestOrigin);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).send(renderedHtml);
  } catch (err: any) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(`<!doctype html><html><head><title>Pyare SMM Panel</title></head><body><main><h1>Pyare SMM Panel India</h1><p>Cheapest Indian SMM Panel for Instagram, YouTube, Facebook &amp; Telegram.</p></main></body></html>`);
  }
}
