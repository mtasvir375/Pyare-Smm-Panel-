import axios from "axios";
import apiIndexHandler from "./api/index";
import seoHandler from "./api/seo";
import telegramWebhookHandler from "./api/telegram-webhook";
import smsForwarderHandler from "./api/sms-forwarder";
import proxyProviderHandler from "./api/proxy-provider";
import testProviderHandler from "./api/test-provider";

// Force Axios to use the Web Fetch API on Cloudflare Workers
axios.defaults.adapter = "fetch";

interface CloudflareEnv {
  ASSETS: {
    fetch(request: Request | string): Promise<Response>;
  };
  [key: string]: unknown;
}

interface CloudflareExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

type NodeHandler = (req: any, res: any) => Promise<any> | any;

const FIREBASE_AUTH_ORIGIN = "https://gen-lang-client-0629912823.firebaseapp.com";
const SCRAPER_UA_REGEX =
  /(bytespider|gptbot|chatgpt-user|claudebot|anthropic-ai|ccbot|perplexitybot|amazonbot|ahrefsbot|semrushbot|mj12bot|dotbot|blexbot|dataforseobot|petalbot|meta-externalagent|yandexbot|scrapy|python-requests|go-http-client|curl\/|wget\/)/i;
const ALLOWED_BOT_UA_REGEX =
  /(googlebot|google-inspectiontool|bingbot|duckduckbot|applebot|whatsapp|telegrambot|facebookexternalhit|twitterbot)/i;

function syncEnvToProcess(env: CloudflareEnv): void {
  const proc = (globalThis as any).process;
  if (!proc) return;
  if (!proc.env) proc.env = {};
  for (const key of Object.keys(env)) {
    const val = env[key];
    if (typeof val === "string") {
      proc.env[key] = val;
    }
  }
}

function getEdgeCache(): any | null {
  try {
    const c = (globalThis as any).caches;
    return c && c.default ? c.default : null;
  } catch {
    return null;
  }
}

function parseQuery(searchParams: URLSearchParams): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  for (const [k, v] of searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, k)) {
      const existing = query[k];
      query[k] = Array.isArray(existing) ? [...existing, v] : [existing, v];
    } else {
      query[k] = v;
    }
  }
  return query;
}

async function parseRequestBody(request: Request): Promise<any> {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD") return undefined;

  const contentType = String(request.headers.get("content-type") || "").toLowerCase();
  try {
    if (contentType.includes("application/json")) {
      const text = await request.text();
      if (!text) return {};
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const text = await request.text();
      const params = new URLSearchParams(text);
      const obj: Record<string, string> = {};
      for (const [k, v] of params.entries()) obj[k] = v;
      return obj;
    }
    const text = await request.text();
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } catch {
    return {};
  }
}

async function runNodeStyleHandler(
  handler: NodeHandler,
  request: Request,
  extraQuery: Record<string, string> = {},
  defaultCacheControl = "no-store"
): Promise<Response> {
  const url = new URL(request.url);
  const query: Record<string, string | string[]> = {
    ...parseQuery(url.searchParams),
    ...extraQuery
  };

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  if (!headers["x-forwarded-host"]) {
    headers["x-forwarded-host"] = url.host;
  }
  if (!headers["x-forwarded-proto"]) {
    headers["x-forwarded-proto"] = url.protocol.replace(":", "") || "https";
  }

  const body = await parseRequestBody(request);

  const reqObj: any = {
    method: request.method.toUpperCase(),
    url: `${url.pathname}${url.search}`,
    originalUrl: `${url.pathname}${url.search}`,
    path: url.pathname,
    headers,
    query,
    body,
    protocol: url.protocol.replace(":", "") || "https",
    socket: { remoteAddress: headers["cf-connecting-ip"] || headers["x-forwarded-for"] || "" },
    get: (name: string) => headers[String(name || "").toLowerCase()]
  };

  let statusCode = 200;
  const resHeaders = new Headers();
  let ended = false;
  let responseBody: BodyInit | null = null;
  let resolveDone!: (res: Response) => void;
  const donePromise = new Promise<Response>((resolve) => {
    resolveDone = resolve;
  });

  const finalize = (data?: any) => {
    if (ended) return;
    ended = true;
    if (data !== undefined) {
      if (data instanceof Uint8Array || data instanceof ArrayBuffer) {
        responseBody = data as BodyInit;
      } else if (typeof data === "string") {
        responseBody = data;
      } else {
        if (!resHeaders.has("content-type")) {
          resHeaders.set("content-type", "application/json; charset=utf-8");
        }
        responseBody = JSON.stringify(data);
      }
    }
    if (!resHeaders.has("cache-control") && defaultCacheControl) {
      resHeaders.set("cache-control", defaultCacheControl);
    }
    resolveDone(new Response(request.method.toUpperCase() === "HEAD" ? null : responseBody, {
      status: statusCode,
      headers: resHeaders
    }));
  };

  const resObj: any = {
    statusCode: 200,
    headersSent: false,
    status(code: number) {
      statusCode = Number(code) || 200;
      resObj.statusCode = statusCode;
      return resObj;
    },
    setHeader(name: string, value: string | string[] | number) {
      const key = String(name).toLowerCase();
      if (Array.isArray(value)) {
        resHeaders.delete(key);
        for (const item of value) resHeaders.append(key, String(item));
      } else {
        resHeaders.set(key, String(value));
      }
      return resObj;
    },
    header(name: string, value: string | string[] | number) {
      return resObj.setHeader(name, value);
    },
    set(name: string, value: string | string[] | number) {
      return resObj.setHeader(name, value);
    },
    getHeader(name: string) {
      return resHeaders.get(String(name).toLowerCase());
    },
    removeHeader(name: string) {
      resHeaders.delete(String(name).toLowerCase());
      return resObj;
    },
    json(payload: any) {
      resHeaders.set("content-type", "application/json; charset=utf-8");
      resObj.headersSent = true;
      finalize(JSON.stringify(payload));
      return resObj;
    },
    send(payload: any) {
      resObj.headersSent = true;
      if (payload === null || payload === undefined) {
        finalize("");
      } else if (typeof payload === "string") {
        if (!resHeaders.has("content-type")) {
          resHeaders.set("content-type", "text/html; charset=utf-8");
        }
        finalize(payload);
      } else if (payload instanceof Uint8Array || payload instanceof ArrayBuffer) {
        finalize(payload);
      } else {
        resHeaders.set("content-type", "application/json; charset=utf-8");
        finalize(JSON.stringify(payload));
      }
      return resObj;
    },
    end(payload?: any) {
      resObj.headersSent = true;
      finalize(payload);
      return resObj;
    },
    redirect(codeOrUrl: number | string, maybeUrl?: string) {
      if (typeof codeOrUrl === "number" && maybeUrl) {
        statusCode = codeOrUrl;
        resHeaders.set("location", maybeUrl);
      } else {
        statusCode = 302;
        resHeaders.set("location", String(codeOrUrl));
      }
      resObj.headersSent = true;
      finalize("");
      return resObj;
    }
  };

  try {
    await Promise.resolve(handler(reqObj, resObj));
    if (!ended) {
      finalize("");
    }
  } catch (err: any) {
    if (!ended) {
      statusCode = 500;
      resHeaders.set("content-type", "application/json; charset=utf-8");
      finalize(JSON.stringify({ error: err?.message || "Internal server error" }));
    }
  }

  return donePromise;
}

async function ensureSeoBaseHtml(env: CloudflareEnv, origin: string): Promise<void> {
  const existing = (globalThis as any).__memSeoBaseHtml as string | undefined;
  const cachedAt = Number((globalThis as any).__memSeoBaseHtmlAt || 0);
  if (existing && Date.now() - cachedAt < 10 * 60 * 1000) return;

  try {
    const assetRes = await env.ASSETS.fetch(new Request(`${origin}/index.html`));
    if (assetRes.ok) {
      const html = await assetRes.text();
      if (html && html.includes('<div id="root"')) {
        (globalThis as any).__memSeoBaseHtml = html;
        (globalThis as any).__memSeoBaseHtmlAt = Date.now();
      }
    }
  } catch {
    // Fallback HTML inside api/seo.ts handles missing asset gracefully
  }
}

async function proxyFirebaseAuth(request: Request, url: URL): Promise<Response> {
  const targetUrl = `${FIREBASE_AUTH_ORIGIN}${url.pathname}${url.search}`;
  const fwdHeaders = new Headers(request.headers);
  fwdHeaders.delete("host");
  fwdHeaders.set("x-forwarded-host", url.host);
  fwdHeaders.set("x-forwarded-proto", url.protocol.replace(":", "") || "https");

  const init: RequestInit = {
    method: request.method,
    headers: fwdHeaders,
    redirect: "manual"
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  const upstream = await fetch(targetUrl, init);
  const resHeaders = new Headers(upstream.headers);
  resHeaders.set("cache-control", "no-store");
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: resHeaders
  });
}

async function handleSeoRoute(
  request: Request,
  url: URL,
  env: CloudflareEnv,
  ctx: CloudflareExecutionContext,
  extraQuery: Record<string, string>
): Promise<Response> {
  const isRobots = Boolean(extraQuery.robots);
  const ua = String(request.headers.get("user-agent") || "").toLowerCase();

  // Reject aggressive AI/SEO scraper bots on non-robots routes before touching cache/compute
  if (!isRobots && ua && SCRAPER_UA_REGEX.test(ua) && !ALLOWED_BOT_UA_REGEX.test(ua)) {
    return new Response("Blocked", {
      status: 403,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "private, max-age=3600"
      }
    });
  }

  const isCacheableMethod = request.method === "GET" || request.method === "HEAD";
  const edgeCache = isCacheableMethod ? getEdgeCache() : null;
  const cacheKey = new Request(`${url.origin}${url.pathname}${url.search}`, { method: "GET" });

  if (edgeCache) {
    const hit = await edgeCache.match(cacheKey);
    if (hit) {
      return request.method === "HEAD"
        ? new Response(null, { status: hit.status, headers: hit.headers })
        : hit;
    }
  }

  if (extraQuery.slug !== undefined) {
    await ensureSeoBaseHtml(env, url.origin);
  }

  const response = await runNodeStyleHandler(
    seoHandler,
    request,
    extraQuery,
    isRobots
      ? "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400"
      : "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800"
  );

  if (edgeCache && (response.status === 200 || response.status === 410) && request.method === "GET") {
    ctx.waitUntil(edgeCache.put(cacheKey, response.clone()).catch(() => {}));
  }

  return response;
}

export default {
  async fetch(request: Request, env: CloudflareEnv, ctx: CloudflareExecutionContext): Promise<Response> {
    syncEnvToProcess(env);
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 0. Canonical 301 redirect: apex pyaresmmpanel.com -> www.pyaresmmpanel.com (skip API/auth/webhooks & POST)
    if (
      url.hostname.toLowerCase() === "pyaresmmpanel.com" &&
      (request.method === "GET" || request.method === "HEAD") &&
      !pathname.startsWith("/api/") &&
      !pathname.startsWith("/__/auth/")
    ) {
      const target = `https://www.pyaresmmpanel.com${pathname}${url.search}`;
      return new Response(null, {
        status: 301,
        headers: {
          location: target,
          "cache-control": "public, max-age=86400"
        }
      });
    }

    // 1. Firebase Auth Proxy (keeps Google Login seamless on both .com and .online)
    if (pathname.startsWith("/__/auth/")) {
      return proxyFirebaseAuth(request, url);
    }

    // 2. Specific Serverless API Routes (matching vercel.json 1:1)
    if (pathname === "/api/test-provider") {
      return runNodeStyleHandler(testProviderHandler, request);
    }
    if (pathname === "/api/proxy-provider") {
      return runNodeStyleHandler(proxyProviderHandler, request);
    }
    if (pathname === "/api/telegram-webhook") {
      return runNodeStyleHandler(telegramWebhookHandler, request);
    }
    if (pathname === "/api/sms-forwarder") {
      return runNodeStyleHandler(smsForwarderHandler, request);
    }
    if (pathname === "/api/seo") {
      return runNodeStyleHandler(seoHandler, request);
    }
    if (pathname.startsWith("/api/")) {
      const endpoint = pathname.slice("/api/".length);
      return runNodeStyleHandler(apiIndexHandler, request, { endpoint });
    }

    // 3. Edge-Cached Dynamic Multi-Domain SEO Routes
    if (pathname === "/robots.txt") {
      return handleSeoRoute(request, url, env, ctx, { robots: "1" });
    }
    if (pathname === "/sitemap.xml") {
      return handleSeoRoute(request, url, env, ctx, { sitemap: "index" });
    }
    const sitemapMatch = pathname.match(/^\/sitemap-(\d+)\.xml$/);
    if (sitemapMatch) {
      return handleSeoRoute(request, url, env, ctx, { sitemap: sitemapMatch[1] });
    }
    if (pathname.startsWith("/p/")) {
      const rawSlug = pathname.slice(3).replace(/\/+$/, "");
      let slug = rawSlug;
      try {
        slug = decodeURIComponent(rawSlug);
      } catch {
        slug = rawSlug;
      }
      return handleSeoRoute(request, url, env, ctx, { slug });
    }

    // 4. Static Vite SPA Assets (unlimited requests & bandwidth on Cloudflare Edge)
    return env.ASSETS.fetch(request);
  }
};
