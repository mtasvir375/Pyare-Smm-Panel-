import express from "express";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import path from "path";
import * as fs from "fs";
import axios from "axios";
import dotenv from "dotenv";
import Razorpay from "razorpay";
import crypto from "crypto";
import https from "https";
import http from "http";
import {
  getTursoStatus,
  saveTursoConfig,
  testTursoConnection,
  syncAllLocalDataToTurso,
  tursoSetDoc,
  tursoDeleteDoc,
  tursoGetDoc,
  tursoListDocs,
  isTursoConnected,
  getTursoClient,
  getTursoDoc,
  setTursoDoc,
  listTursoDocs,
  deleteTursoDoc,
  isPaymentClaimedInTurso,
  tryClaimPaymentInTurso
} from "./server/tursoDb";
import {
  getLocalSqliteDb,
  getLocalDoc,
  setLocalDoc,
  updateLocalDoc,
  addLocalDoc,
  listLocalDocs,
  deleteLocalDoc,
  getAllLocalCollections
} from "./api/localDb";
import { migrateAllFromFirebase } from "./api/migrateFromFirebase";
import {
  renderLandingPageHtml,
  isRemovedOnlineSlug,
  renderRemovedOnlinePageHtml,
  generateDynamicSitemapXml,
  generateSitemapIndexXml,
  generateSitemapChunkXml,
  getSitemapPartCount
} from "./api/seoRenderer";

import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import {
  initTelegramBotService,
  getBankAlerts,
  getTelegramStatus,
  getTelegramConfig,
  startTelegramPolling,
  stopTelegramPolling,
  saveTelegramConfig,
  simulateBankSms,
  verifyAndClaimAlert,
  clearTelegramWebhook,
  setTelegramWebhook,
  getTelegramWebhookInfo,
  processTelegramUpdate,
  parseBankSms as parseBankSmsFromService,
  addBankAlert,
  createPaymentIntent,
  getPaymentIntent,
  getAllPaymentIntents,
  cleanupUnverifiedPaymentIntents,
  registerPaymentIntentCallback,
  sendTelegramReply,
  tryMatchAndCompleteIntent,
  reconcilePendingIntentsWithAlerts,
  recordIncomingMessage
} from "./telegramBotService";

dotenv.config();

const ADMIN_EMAILS = new Set(["mtasvir375@gmail.com", "mdsaudalam621@gmail.com"]);
const ADMIN_UIDS = new Set(["c4w6bjFk9leTy9SR2ijM0YyJVfx1", "w1VAF0MJoYducsSTQtMRW907OBX2"]);
const isAdminEmail = (email?: string): boolean => ADMIN_EMAILS.has(String(email || "").trim().toLowerCase());
const isAdminIdentity = (email?: string, uid?: string): boolean =>
  isAdminEmail(email) || ADMIN_UIDS.has(String(uid || "").trim());

// Global process crash guards to ensure dev server remains resilient and never terminates unexpectedly
process.on("uncaughtException", (err) => {
  console.error("[CRITICAL] Uncaught exception:", err);
});
process.on("unhandledRejection", (reason) => {
  console.warn("[WARNING] Unhandled rejection:", reason);
});

// Load Firebase Config globally
let firebaseConfig: any = {};
try {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  }
} catch (e) {
  console.warn("[FIREBASE] Could not read firebase-applet-config.json from cwd, using defaults");
}
const configProjectId = firebaseConfig.projectId || "gen-lang-client-0629912823";
const apiKey = firebaseConfig.apiKey || String(process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || "").trim();
const databaseId = firebaseConfig.firestoreDatabaseId || "ai-studio-f36429fa-50a3-4e58-b960-86b1e1d0141c";
const dbId = databaseId; 
const projectId = configProjectId; 
let realProjectId = "";

// Initialize shared SMM Panel connection agents
const keepAliveAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 100,
  maxFreeSockets: 10,
  keepAliveMsecs: 30000,
  timeout: 15000,
});

const keepAliveHttpAgent = new http.Agent({
  keepAlive: true,
  maxSockets: 100,
  maxFreeSockets: 10,
  keepAliveMsecs: 30000,
  timeout: 15000,
});

// Configure Axios defaults to use keep-alive by default for all requests
axios.defaults.httpsAgent = keepAliveAgent;
axios.defaults.httpAgent = keepAliveHttpAgent;


    // Initialize Firebase Admin safely
    let adminApp: any = null;
    if (!admin.apps.length) {
      try {
        adminApp = admin.initializeApp({
          projectId: configProjectId,
          credential: admin.credential.applicationDefault()
        });
        console.log(`[FIREBASE] Admin SDK initialized with default credentials.`);
      } catch (error) {
        try {
          adminApp = admin.initializeApp();
          console.log(`[FIREBASE] Admin SDK initialized with minimal config.`);
        } catch (e2) {
          console.warn("[FIREBASE] Admin SDK init failed, will use REST API fallback:", e2);
        }
      }
    } else {
      adminApp = admin.apps[0];
    }

// Firestore database fully disconnected per user request: Turso Cloud Database is the sole authoritative database
const fdb: any = {
  collection: (colName: string) => ({
    doc: (docId: string) => ({
      get: async () => ({ exists: false, data: () => null }),
      set: async () => {},
      update: async () => {},
      delete: async () => {}
    }),
    where: () => ({
      limit: () => ({
        get: async () => ({ empty: true, docs: [] })
      }),
      get: async () => ({ empty: true, docs: [] })
    }),
    limit: () => ({
      get: async () => ({ empty: true, docs: [] })
    }),
    orderBy: () => ({
      limit: () => ({
        get: async () => ({ empty: true, docs: [] })
      })
    }),
    get: async () => ({ empty: true, docs: [] })
  })
};

const PORT = 3000;

const app = express();
export default app;

let isInitialized = false;
export async function startServer() {
  if (isInitialized) return;
  isInitialized = true;
  console.log("[STARTUP] Initializing server...");
  
  const getRealProjectId = async () => {
    if (process.env.VERCEL) return null;
    try {
      const res = await axios.get(
        "http://metadata.google.internal/computeMetadata/v1/project/project-id",
        { headers: { "Metadata-Flavor": "Google" }, timeout: 2000 }
      );
      return res.data;
    } catch (err) {
      return null;
    }
  };

  let systemAccessToken = "";
  let tokenExpiryTime = 0;

  const getValidSystemAccessToken = async () => {
    // Return empty string because container compute metadata token belongs to the hosting Cloud Run project,
    // which does not have IAM access to the external Firebase project. Firestore REST calls authenticate
    // directly via ?key=${apiKey} per firestore.rules.
    return "";
  };

  // Try to detect environment identity
  getRealProjectId().then(id => {
    if (id) {
      console.log(`[STARTUP] Detected real project ID: ${id}`);
      realProjectId = id;
    }
  });

  // Perform initial fetch and keep systemAccessToken updated
  const initializeSystemToken = async () => {
    const token = await getValidSystemAccessToken();
    if (token) {
      console.log("[STARTUP] Initialized system access token successfully.");
    }
    // Seed initial orders into memory after we've checked/retrieved the token
    await seedMemoryOrders();
  };
  initializeSystemToken().catch(e => console.warn("[STARTUP] Token init non-blocking warning:", e?.message));
  
  app.use(express.json({
    limit: "50mb",
    verify: (req: any, res, buf) => {
      req.rawBody = buf ? buf.toString() : "";
    }
  }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));
  app.use(express.text({ type: ["text/plain", "text/*"], limit: "50mb" }));
  
  // Guard against malformed JSON from SMS forwarder apps (e.g. unescaped newlines/quotes in SMS)
  app.use((err: any, req: any, res: any, next: any) => {
    if (err instanceof SyntaxError && "body" in err) {
      if (req.url?.includes("sms") || req.url?.includes("forwarder")) {
        console.warn("[SMS-FORWARDER-RAW-RECOVERY] Malformed JSON recovered from raw body for SMS webhook");
        req.body = req.rawBody || "";
        return next();
      }
      return res.status(400).json({ error: "Invalid JSON format" });
    }
    next(err);
  });
  
  // Custom CORS middleware to guarantee all custom domains (e.g. Vercel, custom domains) are permitted
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH");
    res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, Access-Control-Request-Method, Access-Control-Request-Headers");
    
    if (req.method === "OPTIONS") {
      return res.status(200).end();
    }
    next();
  });
  
  // Enable absolute CORS for custom domains calling this Cloud Run backend
  const corsOptions = {
    origin: (origin: any, callback: any) => {
      callback(null, origin || true);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowedHeaders: [
      "Origin",
      "X-Requested-With",
      "Content-Type",
      "Accept",
      "Authorization",
      "Access-Control-Request-Method",
      "Access-Control-Request-Headers"
    ],
    maxAge: 86400
  };

  app.use(cors(corsOptions));
  app.options("*", cors(corsOptions));

  // Global Cache-Control middleware to prevent CDN / Cloudflare / Vercel edge caching on custom domain
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");
    next();
  });
  
  // Storage for basic app config that doesn't change often
  const serverCache = {
    settings: null as any,
    courses: new Map<string, any>(),
    providers: new Map<string, any>(),
    users: new Map<string, any>(),
    orders: new Map<string, any>(),
    deposits: new Map<string, any>(),
    received_gateway_payments: new Map<string, any>(), // Track real-time payments from Paytm/PhonePe/UPIGateway/SMS webhooks
    sms_forwarder_logs: [] as any[], // Real-time logs for SMS forwarder webhook
    pending_user_utrs: new Map<string, { userId: string; userEmail?: string; amount: number; timestamp: number }>(), // Pending UTR claims waiting for SMS
    latestOrders: [] as any[] // Globally tracked latest orders in memory
  };

  const cacheFilePath = path.join(process.cwd(), "persistent_cache.json");

  // Default SMM Providers must be configured via database/Admin (never hardcoded)
  const DEFAULT_PROVIDERS_SEED: [string, any][] = [];



  let firestoreQuotaExceeded = false;
  let firestoreQuotaExceededUntil = 0;

  function checkQuotaCooldown(): boolean {
    if (firestoreQuotaExceeded && Date.now() < firestoreQuotaExceededUntil) {
      return true;
    }
    firestoreQuotaExceeded = false;
    return false;
  }

  function handleFirestoreQuotaError(err: any) {
    const msg = String(err?.message || err?.response?.data?.error?.message || "");
    const code = err?.code || err?.response?.status;
    if (code === 429 || msg.includes("Quota limit exceeded") || msg.includes("RESOURCE_EXHAUSTED")) {
      console.warn("[QUOTA-CIRCUIT-BREAKER] Firestore Quota Exhausted (429)! Activating 15-minute read shield.");
      firestoreQuotaExceeded = true;
      firestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
    }
  }

  // Aggressive backend-side cache to protect database read limits
  let serverCachedCourses: any[] | null = null;
  let serverCachedCoursesTime = 0;
  let serverCachedSettings: any = null;
  let serverCachedSettingsTime = 0;

  // Load persistent cache from disk
  const loadPersistentCache = () => {
    try {
      if (fs.existsSync(cacheFilePath)) {
        const fileContent = fs.readFileSync(cacheFilePath, "utf-8");
        const parsed = JSON.parse(fileContent);
        
        if (parsed.settings) {
          serverCache.settings = parsed.settings;
          console.log("[PERSISTENT-CACHE] Loaded settings from disk.");
        }
        
        if (parsed.providers && Array.isArray(parsed.providers)) {
          serverCache.providers.clear();
          parsed.providers.forEach(([id, cacheObj]: [string, any]) => {
            const pData = cacheObj?.data ? { id, ...cacheObj.data } : { id, ...(cacheObj || {}) };
            serverCache.providers.set(id, { data: pData, time: cacheObj?.time || Date.now() });
          });
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.providers.size} providers from disk.`);
        }

        if (parsed.courses && Array.isArray(parsed.courses)) {
          serverCache.courses.clear();
          parsed.courses.forEach(([id, cacheObj]: [string, any]) => {
            const cData = cacheObj?.data ? { id, ...cacheObj.data } : { id, ...(cacheObj || {}) };
            serverCache.courses.set(id, { data: cData, time: cacheObj?.time || Date.now() });
          });
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.courses.size} courses from disk.`);
          if (serverCache.courses.size > 0) {
            serverCachedCourses = Array.from(serverCache.courses.values()).map(c => c.data);
            serverCachedCoursesTime = Date.now();
            console.log(`[PERSISTENT-CACHE] Populated ${serverCachedCourses.length} in-memory courses (0 Firestore reads required).`);
          }
        }



        if (parsed.users && Array.isArray(parsed.users)) {
          serverCache.users.clear();
          const emailToUid = new Map<string, string>();
          // First pass: identify real UIDs
          parsed.users.forEach(([id, cacheObj]: [string, any]) => {
            const uData = cacheObj?.data ? { id, ...cacheObj.data } : { id, ...(cacheObj || {}) };
            const uid = String(uData.uid || uData.id || id).trim();
            const email = String(uData.email || uData.userEmail || "").trim().toLowerCase();
            if (uid && !uid.includes("@") && email) {
              emailToUid.set(email, uid);
            }
          });
          // Second pass: load deduplicated
          parsed.users.forEach(([id, cacheObj]: [string, any]) => {
            const uData = cacheObj?.data ? { id, ...cacheObj.data } : { id, ...(cacheObj || {}) };
            const email = String(uData.email || uData.userEmail || "").trim().toLowerCase();
            let canonicalId = String(uData.uid || uData.id || id).trim();
            if (canonicalId.includes("@") && email && emailToUid.has(email)) {
              canonicalId = emailToUid.get(email)!;
            }
            if (serverCache.users.has(canonicalId)) {
              const existing = serverCache.users.get(canonicalId);
              const exData = existing?.data || existing || {};
              const exBal = Number(exData.balance ?? exData.walletBalance ?? 0);
              const inBal = Number(uData.balance ?? uData.walletBalance ?? 0);
              const bestBal = (!isNaN(inBal) && inBal > 0) ? inBal : exBal;
              serverCache.users.set(canonicalId, {
                data: { ...exData, ...uData, id: canonicalId, uid: canonicalId, balance: bestBal },
                time: Math.max(cacheObj?.time || 0, existing?.time || 0) || Date.now()
              });
            } else {
              serverCache.users.set(canonicalId, { data: { ...uData, id: canonicalId, uid: canonicalId }, time: cacheObj?.time || Date.now() });
            }
          });
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.users.size} unique users from disk.`);
        }

        if (parsed.deposits && Array.isArray(parsed.deposits)) {
          serverCache.deposits.clear();
          parsed.deposits.forEach(([id, cacheObj]: [string, any]) => {
            const dData = cacheObj?.data ? { id, ...cacheObj.data } : { id, ...(cacheObj || {}) };
            serverCache.deposits.set(id, { data: dData, time: cacheObj?.time || Date.now() });
          });
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.deposits.size} deposits from disk.`);
        }

        if (parsed.orders && Array.isArray(parsed.orders)) {
          serverCache.orders.clear();
          serverCache.latestOrders = [];
          parsed.orders.forEach(([id, cacheObj]: [string, any]) => {
            const oData = cacheObj?.data ? { id, ...cacheObj.data } : { id, ...(cacheObj || {}) };
            serverCache.orders.set(id, { data: oData, time: cacheObj?.time || Date.now() });
            serverCache.latestOrders.push(oData);
          });
          serverCache.latestOrders.sort((a, b) => getTimestampMs(b.createdAt || b.created_at) - getTimestampMs(a.createdAt || a.created_at));
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.orders.size} orders from disk (0 Firestore reads required).`);
        }

        if (parsed.received_gateway_payments && Array.isArray(parsed.received_gateway_payments)) {
          serverCache.received_gateway_payments.clear();
          parsed.received_gateway_payments.forEach(([k, v]: [string, any]) => {
            serverCache.received_gateway_payments.set(k, v);
          });
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.received_gateway_payments.size} gateway/sms payments from disk.`);
        }

        if (parsed.sms_forwarder_logs && Array.isArray(parsed.sms_forwarder_logs)) {
          serverCache.sms_forwarder_logs = parsed.sms_forwarder_logs;
          console.log(`[PERSISTENT-CACHE] Loaded ${serverCache.sms_forwarder_logs.length} SMS forwarder logs from disk.`);
        }
      }
    } catch (err: any) {
      console.error("[PERSISTENT-CACHE-ERR] Failed to load persistent cache:", err.message);
    }

    // Seed defaults if empty
    if (serverCache.courses.size === 0) {
      console.log(`[PERSISTENT-CACHE] No default courses seeded into memory.`);
    }

    if (serverCache.providers.size === 0) {
      console.log(`[PERSISTENT-CACHE] No default providers seeded to allow fetching from DB.`);
    }

    if (!serverCache.settings || !serverCache.settings.data) {
      console.log("[PERSISTENT-CACHE] No default settings seeded to allow fetching from DB.");
    }
  };

  // Save persistent cache to disk
  const savePersistentCache = () => {
    try {
      // CRITICAL SAFETY: If we are in quota-exceeded mode and memory cache is empty,
      // do NOT overwrite the persistent disk cache! This prevents "vanishing data" issues.
      if (firestoreQuotaExceeded && serverCache.courses.size === 0 && serverCache.providers.size === 0) {
        console.warn("[PERSISTENT-CACHE] Quota exceeded and memory cache is empty. Skipping disk save to prevent data loss.");
        return;
      }

      const dataToSave = {
        settings: serverCache.settings,
        providers: Array.from(serverCache.providers.entries()),
        courses: Array.from(serverCache.courses.entries()),
        users: Array.from(serverCache.users.entries()),
        deposits: Array.from(serverCache.deposits.entries()).slice(-100),
        orders: Array.from(serverCache.orders.entries()).slice(-500),
        received_gateway_payments: Array.from(serverCache.received_gateway_payments.entries()).slice(-100),
        sms_forwarder_logs: (serverCache.sms_forwarder_logs || []).slice(-100)
      };

      // Only save if we actually have some settings or courses (basic sanity check)
      // Refuse to overwrite a populated disk cache with an empty memory state unless explicitly intended.
      if (!dataToSave.settings && dataToSave.courses.length === 0 && dataToSave.providers.length === 0) {
        if (fs.existsSync(cacheFilePath) && fs.statSync(cacheFilePath).size > 5000) {
          console.warn("[PERSISTENT-CACHE] Refusing to overwrite populated disk cache with empty memory state.");
          return;
        }
      }

      fs.writeFileSync(cacheFilePath, JSON.stringify(dataToSave, null, 2), "utf-8");
      console.log("[PERSISTENT-CACHE] Saved settings, providers, courses, users, deposits & orders cache to disk.");
    } catch (err: any) {
      console.error("[PERSISTENT-CACHE-ERR] Failed to save persistent cache:", err.message);
    }
  };

  // Run the disk cache loader right away
  loadPersistentCache();
  // Initialize Telegram Bot & local bank alerts service (0 Firestore reads/writes)
  try {
    initTelegramBotService();
    const savedUpi = serverCache.settings?.data?.upiId;
    const savedMerchant = serverCache.settings?.data?.merchantName;
    if (savedUpi && savedUpi !== "paytmqr281005050101111956557626@paytm") {
      saveTelegramConfig({
        upiId: savedUpi,
        ...(savedMerchant ? { payeeName: savedMerchant } : {})
      });
    }
  } catch (tErr: any) {
    console.warn("[TELEGRAM-INIT-FAIL]", tErr.message);
  }

  // Keep track of which users have had their orders synced from DB to memory (prevents double reading)
  const checkedUserOrders = new Set<string>();

  // Helper to parse dates/timestamps robustly in both ISO, Epoch, and DD/MM/YYYY formats
  function getTimestampMs(val: any): number {
    if (!val) return 0;
    if (typeof val === "number") return val;
    if (val instanceof Date) return val.getTime();
    
    // Firestore Timestamp in Admin SDK
    if (typeof val.toDate === "function") {
      try {
        return val.toDate().getTime();
      } catch (e) {}
    }
    // Serialized Timestamp object ({ seconds, nanoseconds } or { _seconds, _nanoseconds })
    if (typeof val.seconds === "number") {
      return val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1000000);
    }
    if (typeof val._seconds === "number") {
      return val._seconds * 1000 + Math.floor((val._nanoseconds || 0) / 1000000);
    }

    const str = String(val).trim();
    
    // Try parsing directly (ISO string, UTC format etc.)
    let parsed = Date.parse(str);
    if (!isNaN(parsed)) return parsed;

    // Handle DD/MM/YYYY or DD-MM-YYYY formats (e.g., "13/07/2026, 01:54:52" or "13-07-2026")
    const dmyRegex = /^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})(?:,\s*(\d{1,2}):(\d{2}):(\d{2}))?/;
    const match = str.match(dmyRegex);
    if (match) {
      const day = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1; // 0-indexed
      const year = parseInt(match[3], 10);
      const hour = match[4] ? parseInt(match[4], 10) : 0;
      const min = match[5] ? parseInt(match[5], 10) : 0;
      const sec = match[6] ? parseInt(match[6], 10) : 0;
      const date = new Date(year, month, day, hour, min, sec);
      if (!isNaN(date.getTime())) return date.getTime();
    }

    return 0;
  }

  // Add order to memory only
  function addOrderToMemory(id: string, data: any) {
    const now = new Date().toISOString();
    const orderData = { 
      id, 
      ...data, 
      createdAt: data.createdAt || now,
      updatedAt: now 
    };
    serverCache.orders.set(id, { data: orderData, time: Date.now() });
    
    // Avoid duplicates if loading from Firestore
    const exists = serverCache.latestOrders.find(o => o.id === id);
    if (!exists) {
      serverCache.latestOrders.unshift(orderData);
    } else {
      // Update existing record
      const idx = serverCache.latestOrders.findIndex(o => o.id === id);
      if (idx !== -1) {
        serverCache.latestOrders[idx] = { ...serverCache.latestOrders[idx], ...orderData };
      }
    }

    // Sort by createdAt just in case they come in out of order
    serverCache.latestOrders.sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt));
    
    if (serverCache.latestOrders.length > 1000) {
      serverCache.latestOrders.pop();
    }

    // Persist to disk cache
    savePersistentCache();
  }

  // Load orders from Firestore on startup only if disk cache has them, else rely on on-demand user loading
  async function seedMemoryOrders() {
    try {
      if (serverCache.orders.size > 0) {
        console.log(`[MEMORY] ${serverCache.orders.size} orders loaded from persistent disk cache - 0 Firestore reads needed.`);
        return;
      }
      console.log("[MEMORY] Zero-read startup mode: skipping global orders query from Firestore to protect 50k daily quota.");
      return;
    } catch (e: any) {
      console.warn("[MEMORY] Notice during seedMemoryOrders:", e?.message);
    }
  }

  let useRestFallback = false; // Try Admin SDK first
  let adminSdkSucceeded = false;

  // Helper to wrap REST values (primitives, arrays, and map objects)
  function wrapRestValue(val: any): any {
    if (val === undefined || val === null) return null;
    if (typeof val === "string") return { stringValue: val };
    if (typeof val === "number") {
      if (Number.isInteger(val)) return { integerValue: String(val) };
      return { doubleValue: val };
    }
    if (typeof val === "boolean") return { booleanValue: val };
    if (val instanceof Date) return { timestampValue: val.toISOString() };
    if (Array.isArray(val)) {
      const values = val.map(wrapRestValue).filter(v => v !== null);
      return { arrayValue: { values } };
    }
    if (typeof val === "object") {
      return { mapValue: { fields: wrapRestFields(val) } };
    }
    return { stringValue: String(val) };
  }

  // Helper to wrap REST fields
  function wrapRestFields(obj: any): any {
    const fields: any = {};
    if (!obj || typeof obj !== "object") return fields;
    for (const key in obj) {
      const val = obj[key];
      if (val === undefined || val === null) continue;
      const wrapped = wrapRestValue(val);
      if (wrapped !== null) {
        fields[key] = wrapped;
      }
    }
    return fields;
  }

  // Helper to unwrap REST values
  function unwrapRestValue(val: any): any {
    if (!val) return null;
    if (val.stringValue !== undefined) return val.stringValue;
    if (val.integerValue !== undefined) return parseInt(val.integerValue, 10);
    if (val.doubleValue !== undefined) return parseFloat(val.doubleValue);
    if (val.booleanValue !== undefined) return val.booleanValue;
    if (val.timestampValue !== undefined) return val.timestampValue;
    if (val.arrayValue !== undefined) {
      const vals = val.arrayValue.values || [];
      return vals.map(unwrapRestValue);
    }
    if (val.mapValue !== undefined) {
      return unwrapRestFields(val.mapValue.fields || {});
    }
    return null;
  }

  // Helper to unwrap REST fields
  function unwrapRestFields(fields: any): any {
    const result: any = {};
    if (!fields) return result;
    for (const key in fields) {
      const val = fields[key];
      if (!val) continue;
      result[key] = unwrapRestValue(val);
    }
    return result;
  }

  // Robust detection for the real project ID (especially in Cloud Run / AI Studio)
  const getTargetProject = () => {
    // 1. Use metadata-detected real project ID if available and valid
    if (realProjectId && 
        !realProjectId.startsWith("ai-studio-") && 
        !realProjectId.startsWith("ais-")) return realProjectId;
    
    // 2. Use config's projectId if available
    if (configProjectId) return configProjectId;

    // 3. Last resort
    return "gen-lang-client-0629912823";
  };

  const getGoogleAuthHeaders = async (token?: string) => {
    const headers: any = {};
    if (token && typeof token === "string" && token.trim().length > 0) {
      const stripped = token.replace(/^Bearer\s+/i, "").trim();
      // Google Cloud Firestore REST API ONLY accepts Google OAuth 2.0 access tokens (which start with 'ya29.')
      // Firebase User ID tokens (JWTs starting with 'eyJ') are rejected by Google API Gateway with 401.
      // Firestore security rules (allow read, write: if true) work seamlessly with apiKey.
      if (stripped.startsWith("ya29.")) {
        headers["Authorization"] = `Bearer ${stripped}`;
      }
    }
    return headers;
  };

  const getDocREST = async (collect: string, id: string, token?: string) => {
    const targetProject = getTargetProject();
    try {
      const isConfigColl = collect === "providers" || collect === "settings" || collect === "courses" || collect === "services";
      const effectiveToken = isConfigColl ? undefined : token;
      const headers = await getGoogleAuthHeaders(effectiveToken);
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/${collect}/${id}?key=${apiKey}`;
      const res = await axios.get(url, { headers, timeout: 10000 });
      if (res.data && res.data.fields) {
        const data = unwrapRestFields(res.data.fields);
        return { exists: true, data: () => data };
      }
    } catch (err: any) {
      if (err.response?.status !== 404) {
        console.warn(`[REST-GET-ERR] Failed REST get for ${collect}/${id} on project ${targetProject} (db: ${dbId}):`, err.response?.data || err.message);
      } else {
        // If 404, maybe we are on the wrong project? Let's try one more fallback if targetProject !== projectId
        if (targetProject !== projectId) {
           try {
             const fallbackUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/${collect}/${id}?key=${apiKey}`;
             const res = await axios.get(fallbackUrl, { timeout: 5000 });
             if (res.data && res.data.fields) {
               console.log(`[REST-GET-FALLBACK] Found ${collect}/${id} on fallback project ${projectId}`);
               const data = unwrapRestFields(res.data.fields);
               return { exists: true, data: () => data };
             }
           } catch (e) {}
        }
      }
    }
    return { exists: false, data: () => null };
  };

  const setDocREST = async (collect: string, id: string, data: any, token?: string) => {
    const targetProject = getTargetProject();
    try {
      const headers = await getGoogleAuthHeaders(token);
      const dataWithTime = { ...data, updatedAt: new Date().toISOString() };
      const keys = Object.keys(dataWithTime);
      const maskParams = keys.map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/${collect}/${id}?key=${apiKey}&${maskParams}`;
      
      const fields = wrapRestFields(dataWithTime);
      const res = await axios.patch(url, { fields }, { headers, timeout: 10000 });
      return !!res.data;
    } catch (err: any) {
      const errorData = err.response?.data;
      console.error(`[REST-SET-ERR] Failed REST set for ${collect}/${id} on project ${targetProject}:`, errorData || err.message);
      
      // Fallback if targetProject !== projectId
      if (targetProject !== projectId) {
        try {
          const dataWithTime = { ...data, updatedAt: new Date().toISOString() };
          const keys = Object.keys(dataWithTime);
          const maskParams = keys.map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
          const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/${collect}/${id}?key=${apiKey}&${maskParams}`;
          const fields = wrapRestFields(dataWithTime);
          const res = await axios.patch(url, { fields }, { timeout: 5000 });
          if (res.data) console.log(`[REST-SET-FALLBACK] Succeeded for ${collect}/${id} on project ${projectId}`);
          return !!res.data;
        } catch (e) {}
      }
      return false;
    }
  };

  const updateDocREST = async (collect: string, id: string, data: any, token?: string) => {
    const targetProject = getTargetProject();
    try {
      const headers = await getGoogleAuthHeaders(token);
      const keys = Object.keys(data);
      if (keys.length === 0) return true;
      
      const maskParams = keys.map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/${collect}/${id}?key=${apiKey}&${maskParams}`;
      
      const fields = wrapRestFields(data);
      const res = await axios.patch(url, { fields }, { headers, timeout: 10000 });
      return !!res.data;
    } catch (err: any) {
      console.error(`[REST-UPDATE-ERR] Failed REST update for ${collect}/${id} on project ${targetProject}:`, err.response?.data || err.message);
      
      // Fallback if targetProject !== projectId
      if (targetProject !== projectId) {
        try {
          const keys = Object.keys(data);
          const maskParams = keys.map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
          const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/${collect}/${id}?key=${apiKey}&${maskParams}`;
          const fields = wrapRestFields(data);
          const res = await axios.patch(url, { fields }, { timeout: 5000 });
          return !!res.data;
        } catch (e) {}
      }
      return false;
    }
  };

  const addDocREST = async (collect: string, data: any, token?: string) => {
    const targetProject = getTargetProject();
    try {
      const headers = await getGoogleAuthHeaders(token);
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/${collect}?key=${apiKey}`;
      const fields = wrapRestFields({
        ...data,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      const res = await axios.post(url, { fields }, { headers, timeout: 10000 });
      if (res.data && res.data.name) {
        return res.data.name.split("/").pop();
      }
    } catch (err: any) {
      console.error(`[REST-ADD-ERR] Failed REST add to ${collect} on project ${targetProject}:`, err.response?.data || err.message);
      
      // Fallback if targetProject !== projectId
      if (targetProject !== projectId) {
        try {
          const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/${collect}?key=${apiKey}`;
          const fields = wrapRestFields({
            ...data,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
          const res = await axios.post(url, { fields }, { timeout: 5000 });
          if (res.data && res.data.name) {
            return res.data.name.split("/").pop();
          }
        } catch (e) {}
      }
    }
    return null;
  };

  const runQueryREST = async (queryPayload: any, token?: string) => {
    try {
      const targetProject = getTargetProject();
      const headers = await getGoogleAuthHeaders(token);
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents:runQuery?key=${apiKey}`;
      const res = await axios.post(url, queryPayload, { headers, timeout: 10000 });
      console.log(`[REST-QUERY] Payload: ${JSON.stringify(queryPayload)} Result count: ${res.data?.length || 0}`);
      if (res.data && Array.isArray(res.data)) {
        const results = res.data
          .filter((item: any) => item.document)
          .map((item: any) => {
            const doc = item.document;
            const id = doc.name.split("/").pop();
            const fields = unwrapRestFields(doc.fields || {});
            return {
              id,
              exists: true,
              data: () => fields
            };
          });
        console.log(`[REST-QUERY] Mapped ${results.length} documents.`);
        return results;
      }
    } catch (err: any) {
      console.error("[REST-QUERY-ERR] Run query failed:", err.response?.data || err.message);
    }
    return [];
  };

  const findDepositByUtrREST = async (utr: string, status?: string) => {
    const filters: any[] = [
      {
        fieldFilter: {
          field: { fieldPath: "utr" },
          op: "EQUAL",
          value: { stringValue: utr }
        }
      }
    ];
    if (status) {
      filters.push({
        fieldFilter: {
          field: { fieldPath: "status" },
          op: "EQUAL",
          value: { stringValue: status }
        }
      });
    }

    const payload = {
      structuredQuery: {
        from: [{ collectionId: "deposits" }],
        where: status ? {
          andFilter: { filters }
        } : filters[0],
        limit: 1
      }
    };
    return runQueryREST(payload);
  };

  const serverUserWalletLockMap = new Map<string, Promise<any>>();
  const withUserWalletLockServer = <T>(uid: string, fn: () => Promise<T>): Promise<T> => {
    const key = String(uid || "").trim();
    if (!key) return fn();
    const prev = serverUserWalletLockMap.get(key) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    const tracked = next.finally(() => {
      if (serverUserWalletLockMap.get(key) === tracked) {
        serverUserWalletLockMap.delete(key);
      }
    });
    serverUserWalletLockMap.set(key, tracked);
    return next;
  };

  const adjustUserBalanceSafe = async (user_id: string, change: number, token?: string) => {
    return withUserWalletLockServer(user_id, async () => {
      console.log(`[BALANCE-SAFE] Adjusting balance for ${user_id} by ${change}`);

      let currentBalance = 0;
      let existingUserData: any = null;
      let newBalance = 0;
      let appliedAtomicSql = false;
      const nowIso = new Date().toISOString();
      const tursoClient = getTursoClient();

      // 1a. Atomic SQL adjustment directly in Turso smm_users if user row exists
      if (tursoClient) {
        try {
          const updRes = await tursoClient.execute({
            sql: `UPDATE smm_users SET balance = MAX(0, ROUND(COALESCE(balance, 0) + ?, 2)), updated_at = ? WHERE id = ?;`,
            args: [Number(change), nowIso, user_id]
          });
          if (updRes && updRes.rowsAffected > 0) {
            const selRes = await tursoClient.execute({
              sql: `SELECT balance, email, role, data FROM smm_users WHERE id = ? LIMIT 1;`,
              args: [user_id]
            });
            if (selRes.rows.length > 0) {
              const row: any = selRes.rows[0];
              newBalance = Number(row.balance || 0);
              let parsed: any = {};
              if (typeof row.data === "string") { try { parsed = JSON.parse(row.data); } catch (e) {} }
              existingUserData = { ...parsed, id: user_id, uid: user_id, email: row.email || parsed.email, role: row.role || parsed.role };
              appliedAtomicSql = true;
              console.log(`[BALANCE-SAFE-TURSO-ATOMIC] User ${user_id}: atomic change ${change} -> ₹${newBalance}`);
            }
          }
        } catch (tursoErr: any) {
          console.warn(`[BALANCE-SAFE-TURSO-ERR]`, tursoErr.message);
        }
      }

      if (!appliedAtomicSql) {
        try {
          const tursoUser = await getTursoDoc("users", user_id);
          if (tursoUser && Object.keys(tursoUser).length > 0) {
            existingUserData = tursoUser;
            currentBalance = Number(existingUserData.balance ?? existingUserData.walletBalance ?? existingUserData.wallet_balance ?? 0);
          }
        } catch (e) {}

        if (!existingUserData) {
          try {
            const userRef = await getDocREST("users", user_id, token);
            if (userRef && userRef.exists) {
              existingUserData = userRef.data();
              currentBalance = Number(existingUserData.balance ?? existingUserData.walletBalance ?? existingUserData.wallet_balance ?? 0);
            }
          } catch (e) {}
        }

        if (!existingUserData && serverCache.users.has(user_id)) {
          const cached = serverCache.users.get(user_id);
          if (cached && (cached.data || cached.balance !== undefined)) {
            existingUserData = cached.data || cached;
            currentBalance = Number(existingUserData.balance ?? existingUserData.walletBalance ?? existingUserData.wallet_balance ?? 0);
          }
        }

        newBalance = Math.max(0, Number((currentBalance + change).toFixed(2)));
        console.log(`[BALANCE-SAFE] User ${user_id}: ₹${currentBalance} -> ₹${newBalance} (change: ${change})`);
      }

      const updatedData = {
        ...(existingUserData || { uid: user_id, role: "student", createdAt: nowIso }),
        balance: newBalance,
        updatedAt: nowIso
      };

      if (appliedAtomicSql && tursoClient) {
        const jsonStr = JSON.stringify(updatedData);
        await tursoClient.execute({
          sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
          args: [jsonStr, nowIso, user_id]
        }).catch(() => {});
        await tursoClient.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('users', ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
          args: [user_id, jsonStr, nowIso]
        }).catch(() => {});
      } else {
        try {
          await setTursoDoc("users", user_id, updatedData);
        } catch (e) {}
      }

      serverCache.users.set(user_id, { data: updatedData, time: Date.now() });
      savePersistentCache();

      setDocREST("users", user_id, { balance: newBalance, updatedAt: nowIso }, token).catch(() => {});
      if (!useRestFallback && adminSdkSucceeded) {
        fdb.collection("users").doc(user_id).set({
          balance: newBalance,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true }).catch(() => {});
      }

      return { success: true, newBalance };
    });
  };

  const adjustUserBalanceREST = async (user_id: string, change: number, token?: string) => {
    return adjustUserBalanceSafe(user_id, change, token);
  };

  async function creditReferralCommissionInTurso(userId: string, depositAmount: number, uniqueTxKey: string) {
    if (!userId || depositAmount <= 0 || !uniqueTxKey) return;
    try {
      const tursoClient = getTursoClient();
      const cleanTxKey = String(uniqueTxKey).trim();
      const cachedDepositor = serverCache.users.get(userId)?.data;
      const depositorDoc = await getTursoDoc("users", userId) || cachedDepositor || (await getDocSafe("users", userId).catch(() => null))?.data();
      let referredBy = depositorDoc?.referredBy;

      // Fallback to referral_regs lock table if referredBy was stripped/missing
      if (!referredBy) {
        const regDoc = await getTursoDoc("referral_regs", userId).catch(() => null);
        if (regDoc?.referrerId) referredBy = regDoc.referrerId;
      }
      if (!referredBy || referredBy === userId) return;

      const cachedReferrer = serverCache.users.get(referredBy)?.data;
      const referrerDoc = await getTursoDoc("users", referredBy) || cachedReferrer || (await getDocSafe("users", referredBy).catch(() => null))?.data();
      if (!referrerDoc) return;

      let commPercent = 10;
      try {
        const sData = await getTursoDoc("settings", "payment") || serverCache.settings?.data || (await getDocSafe("settings", "payment").catch(() => null))?.data() || {};
        if (sData.referralCommissionPercent !== undefined && !isNaN(Number(sData.referralCommissionPercent))) {
          commPercent = Number(sData.referralCommissionPercent);
        }
      } catch (e) {}

      if (commPercent <= 0) return;
      const commAmount = Number(((depositAmount * commPercent) / 100).toFixed(2));
      if (commAmount <= 0) return;

      // Acquire atomic lock ONLY after confirming referredBy, referrerDoc, and commAmount > 0
      const lockId = `ref_comm_${cleanTxKey}`;
      if (tursoClient) {
        const lockRes = await tursoClient.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                VALUES ('referral_claims', ?, ?, ?)
                ON CONFLICT(collection, id) DO NOTHING;`,
          args: [lockId, JSON.stringify({ userId, referredBy, depositAmount, commAmount, commPercent, uniqueTxKey: cleanTxKey, creditedAt: new Date().toISOString() }), new Date().toISOString()]
        }).catch(() => null);
        if (!lockRes || lockRes.rowsAffected === 0) return;
      }

      const refBal = Number((Number(referrerDoc.referralBalance || 0) + commAmount).toFixed(2));
      const refEarnTotal = Number((Number(referrerDoc.referralEarningsTotal || 0) + commAmount).toFixed(2));
      const updatedReferrer = {
        ...referrerDoc,
        id: referredBy,
        uid: referredBy,
        referralBalance: refBal,
        referralEarningsTotal: refEarnTotal,
        updatedAt: new Date().toISOString()
      };

      if (tursoClient) {
        await tursoClient.execute({
          sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                  email = COALESCE(NULLIF(excluded.email, ''), smm_users.email),
                  data = excluded.data,
                  updated_at = CURRENT_TIMESTAMP;`,
          args: [referredBy, updatedReferrer.email || "", updatedReferrer.role || "student", Number(updatedReferrer.balance || 0), JSON.stringify(updatedReferrer)]
        }).catch(() => {});
      }
      await setTursoDoc("users", referredBy, updatedReferrer).catch(() => {});
      await setDocSafe("users", referredBy, updatedReferrer).catch(() => {});
      serverCache.users.set(referredBy, { data: updatedReferrer, time: Date.now() });
      savePersistentCache();
      console.log(`[REFERRAL-COMMISSION] Credited ₹${commAmount} (${commPercent}%) to referrer ${referredBy} for ${userId}'s ₹${depositAmount} deposit`);
    } catch (err: any) {
      console.warn("[REFERRAL-COMMISSION-ERR]", err?.message || err);
    }
  }

  // Register Zero-UTR Automatic Payment Intent Callback
  registerPaymentIntentCallback(async (intent, utr, rawText, alertId) => {
    const cleanUtr = (utr || intent.orderRef || "").trim();
    const orderRef = (intent.orderRef || "").trim();
    const intentId = (intent.intentId || "").trim();

    // 0. Turso SQL Permanent Atomic Lock:
    const atomicClaim = await tryClaimPaymentInTurso(
      [orderRef, cleanUtr, intentId, alertId],
      { orderRef, utr: cleanUtr, intentId, alertId, userId: intent.userId, amount: intent.amount }
    );

    if (!atomicClaim.claimed) {
      console.log(`[ZERO-UTR-DUPLICATE-BLOCKED] Payment ${orderRef} / ${cleanUtr} was already claimed in Turso SQL DB (claimed key: ${atomicClaim.alreadyClaimedKey}). Skipping balance add.`);
      return true;
    }

    // Strict Multi-Level Duplicate Guard (In-memory lock check):
    if ((intent as any).credited || (intent as any).walletCredited) {
      console.log(`[DUPLICATE-PREVENTED] Intent ${intentId} already credited in memory. Skipping.`);
      return true;
    }

    if (
      (cleanUtr && globalClaimedUtrs.has(cleanUtr)) ||
      (orderRef && globalClaimedUtrs.has(orderRef)) ||
      (intentId && globalClaimedUtrs.has(intentId)) ||
      (cleanUtr && globalUtrLocks.has(cleanUtr)) ||
      (orderRef && globalUtrLocks.has(orderRef))
    ) {
      console.log(`[DUPLICATE-PREVENTED] Payment ${orderRef} / ${cleanUtr} already claimed or processing globally. Skipping.`);
      return true;
    }

    // Acquire atomic concurrency lock IMMEDIATELY
    if (cleanUtr) globalUtrLocks.add(cleanUtr);
    if (orderRef) globalUtrLocks.add(orderRef);
    if (cleanUtr) globalClaimedUtrs.add(cleanUtr);
    if (orderRef) globalClaimedUtrs.add(orderRef);
    if (intentId) globalClaimedUtrs.add(intentId);

    console.log(`[ZERO-UTR-INTENT-CALLBACK] Processing wallet credit for intent ${intentId} (Order: ${orderRef}, ₹${intent.amount})`);
    try {
      (intent as any).credited = true;
      (intent as any).walletCredited = true;

      // Check if user document already has this deposit in their history
      let currentBal = 0;
      let existingDeposits: any[] = [];
      try {
        const uDoc = await getDocSafe("users", intent.userId);
        const uData = uDoc?.data ? uDoc.data() : uDoc;
        currentBal = Number(uData?.balance ?? uData?.walletBalance ?? 0);
        if (Array.isArray(uData?.latestDeposits)) {
          existingDeposits = uData.latestDeposits;
        }
      } catch (e) {}

      const alreadyExists = existingDeposits.some((d: any) =>
        (orderRef && d?.orderRef === orderRef) ||
        (cleanUtr && d?.utr === cleanUtr)
      );
      if (alreadyExists) {
        console.log(`[DUPLICATE-PREVENTED] Deposit already approved in user profile for ${orderRef} / ${cleanUtr}. Skipping balance add.`);
        return true;
      }

      // 1. Credit User Balance
      const adjusted = await adjustUserBalanceSafe(intent.userId, intent.amount);
      if (!adjusted) {
        console.error(`[ZERO-UTR-CREDIT-FAIL] Failed to credit wallet for user ${intent.userId}`);
        return false;
      }

      // Mark distributed cross-platform lock in Firestore claimed_payments collection
      if (orderRef) {
        setDocSafe("claimed_payments", orderRef, {
          orderRef,
          utr: cleanUtr,
          userId: intent.userId,
          amount: intent.amount,
          credited: true,
          claimedAt: new Date().toISOString()
        }).catch(() => {});
      }
      if (cleanUtr && cleanUtr !== orderRef) {
        setDocSafe("claimed_payments", cleanUtr, {
          orderRef,
          utr: cleanUtr,
          userId: intent.userId,
          amount: intent.amount,
          credited: true,
          claimedAt: new Date().toISOString()
        }).catch(() => {});
      }

      // 2. Read new balance
      let newBalance = 0;
      try {
        const uDoc = await getDocSafe("users", intent.userId);
        const uData = uDoc?.data ? uDoc.data() : uDoc;
        newBalance = uData?.balance || 0;
        if (Array.isArray(uData?.latestDeposits)) {
          existingDeposits = uData.latestDeposits;
        }
      } catch (e) {}
      (intent as any).newBalance = newBalance;

      // 3. Save approved deposit record
      const depositId = `dep_auto_${intent.orderRef}_${Date.now()}`;
      const depositData = {
        id: depositId,
        userId: intent.userId,
        userEmail: intent.userEmail || "customer",
        amount: intent.amount,
        baseAmount: intent.baseAmount,
        utr: cleanUtr,
        orderRef: intent.orderRef,
        status: "approved",
        type: "auto_zero_utr_upi",
        paymentMethod: "auto_zero_utr_upi",
        provider: intent.senderBank || "UPI Auto QR",
        verifiedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      try {
        await addDocSafe("deposits", depositData);
        serverCache.deposits.set(depositId, { data: depositData, time: Date.now() });
        savePersistentCache();
      } catch (e) {}

      // 4. Maintain rotating latest 10 deposits in user document (0 extra reads on login/refresh!)
      try {
        const updatedLatestDeposits = [
          depositData,
          ...existingDeposits.filter((d: any) => d && d.utr !== cleanUtr && d.orderRef !== intent.orderRef)
        ].slice(0, 10);

        await updateDocSafe("users", intent.userId, {
          latestDeposits: updatedLatestDeposits,
          lastDepositedAt: new Date().toISOString()
        });
      } catch (e) {}

      await creditReferralCommissionInTurso(intent.userId, intent.amount, cleanUtr || orderRef || depositId);
      console.log(`[ZERO-UTR-CREDITED-SUCCESS] Credited ₹${intent.amount} to user ${intent.userId} (New Balance: ₹${newBalance})`);
      return true;
    } catch (err: any) {
      console.error("[ZERO-UTR-CREDIT-EXCEPTION]", err.message);
      return false;
    }
  });

  // Reconcile any existing alerts with uncompleted intents right after callback registration
  setTimeout(() => {
    reconcilePendingIntentsWithAlerts()
      .then((count) => {
        if (count > 0) console.log(`[STARTUP-RECONCILE] Successfully auto-credited ${count} pending intents!`);
      })
      .catch((e) => console.warn("[STARTUP-RECONCILE-WARN]", e.message));
  }, 1000);

  // Startup permissions test to enable automatic Firestore REST fallback before handling requests
  const initAdminSdk = async () => {
    if (process.env.VERCEL) {
      console.warn("[STARTUP] Vercel detected. Forcing REST Fallback.");
      adminSdkSucceeded = false;
      useRestFallback = true;
      return;
    }

    // CACHE-FIRST: If settings and providers are already loaded from persistent disk cache,
    // do NOT perform a test read or sync against Firestore on startup! (0 Firestore reads)
    
    if (serverCache.settings && serverCache.settings.data) {
      console.log("[STARTUP] Cache-first: settings/payment already loaded from persistent disk.");
      // We don't need to force REST fallback here, we can still use the Admin SDK if available
      adminSdkSucceeded = true; 
      useRestFallback = false;
      if (serverCache.providers.size > 0) {
        console.log(`[STARTUP] Cache-first: ${serverCache.providers.size} providers already loaded from disk.`);
      } else {
        syncProvidersToSettingsInternal().catch(console.error);
      }
      return;
    }

    try {
      console.log("[STARTUP] Testing Firebase Admin SDK permissions...");
      await fdb.collection("settings").doc("payment").get();
      console.log("[STARTUP] Firebase Admin SDK permissions checked successfully!");
      adminSdkSucceeded = true;
      useRestFallback = false;
      
      syncProvidersToSettingsInternal().catch(console.error);
    } catch (err: any) {
      if (err.message?.includes("permissions") || err.message?.includes("PERMISSION_DENIED") || err.code === 7) {
        console.warn(`[STARTUP] Firebase Admin SDK is unauthorized (PERMISSION_DENIED).`);
        console.warn("[STARTUP] >>> AUTOMATIC ACTIVE FIRESTORE REST FALLBACK OVERRIDE TURNED ON <<<");
        useRestFallback = true;
      } else {
        console.warn(`[STARTUP] Firebase Admin SDK test returned non-permission warning: ${err.message}`);
      }
    }
  };
  initAdminSdk();

  const syncProvidersToSettingsInternal = async () => {
    try {
      if (serverCache.providers.size > 0) {
        console.log(`[SYNC-PROVIDERS-STARTUP] Cache-first: ${serverCache.providers.size} providers already in persistent cache. Skipping Firestore read.`);
        return;
      }
      console.log(`[SYNC-PROVIDERS-STARTUP] Syncing providers to settings/providers via Admin SDK...`);
      const results: any[] = [];
      const snap = await fdb.collection("providers").get();
      snap.forEach(doc => {
        results.push({ id: doc.id, ...doc.data() });
      });
      
      console.log(`[SYNC-PROVIDERS-STARTUP] Found ${results.length} providers from Firestore.`);
      
      const providersMap: any = {};
      results.forEach(p => {
        if (p.id) {
          providersMap[p.id] = {
            id: p.id,
            name: p.name || p.id,
            apiUrl: p.apiUrl || p.api_url || "",
            apiKey: p.apiKey || p.api_key || ""
          };
          serverCache.providers.set(p.id, { data: p, time: Date.now() });
        }
      });
      savePersistentCache();
      console.log(`[SYNC-PROVIDERS-STARTUP] Providers loaded in memory and saved to persistent cache.`);
    } catch (err: any) {
      console.error(`[SYNC-PROVIDERS-STARTUP-ERROR] Failed to sync on startup:`, err.message);
    }
  };

  // Skip startup write to save Firestore writes

  // Database Access Layer Helper Operations

  // Firebase-Firestore Helpers that replace Supabase ones
  const getDocSafe = async (collect: string, id: string, token?: string, forceFresh?: boolean) => {
    const now = Date.now();
    const CACHE_TTL = 24 * 60 * 60 * 1000;
    if (!forceFresh) {
      if (collect === "settings" && id === "payment" && serverCache.settings?.data) {
        return { exists: true, data: () => serverCache.settings.data };
      }
      if (collect === "providers" && id && serverCache.providers.has(id)) {
        return { exists: true, data: () => serverCache.providers.get(id).data };
      }
      if (collect === "courses" && id && serverCache.courses.has(id)) {
        return { exists: true, data: () => serverCache.courses.get(id).data };
      }
    }

    // Dynamic cache for users (15s TTL if not forceFresh)
    if (collect === "users" && id && serverCache.users.has(id)) {
      const cached = serverCache.users.get(id);
      if (checkQuotaCooldown() || (!forceFresh && (now - cached.time < 15000))) {
        return { exists: true, data: () => cached.data };
      }
    }

    // If quota circuit breaker is active, serve directly from cache to save quota
    if (checkQuotaCooldown() || !forceFresh) {
      if (collect === "orders" && id && serverCache.orders.has(id)) {
        return { exists: true, data: () => serverCache.orders.get(id).data || serverCache.orders.get(id) };
      }
    }

    if (!token && !forceFresh) {
      if (collect === "settings" && id === "payment" && serverCache.settings && (now - (serverCache.settings.time || 0) < CACHE_TTL)) {
        if (serverCache.settings.data) {
          return { exists: true, data: () => serverCache.settings.data };
        }
      }
      if (collect === "providers" && id && serverCache.providers.has(id)) {
        if (!serverCache.providers.has("z9lfdj7ByNCeGNO6WbGZ") || serverCache.providers.size > 10) {
          return { exists: true, data: () => serverCache.providers.get(id).data };
        }
      }
      if (collect === "courses" && id && serverCache.courses.has(id)) {
        if (!serverCache.courses.has("srv_ig_followers_nondrop") || serverCache.courses.size > 20) {
          return { exists: true, data: () => serverCache.courses.get(id).data };
        }
      }
    }

    // Cache lookup for common static/global configurations (always safe to cache regardless of user auth tokens)
    if (!forceFresh) {
      if (collect === "settings" && id === "payment" && serverCache.settings && now - serverCache.settings.time < CACHE_TTL) {
        if (serverCache.settings.data) {
          return { exists: true, data: () => serverCache.settings.data };
        }
      }
      if (collect === "courses" && id && serverCache.courses && serverCache.courses.has(id)) {
        if (!serverCache.courses.has("srv_ig_followers_nondrop") || serverCache.courses.size > 20) {
          const cached = serverCache.courses.get(id);
          if (now - cached.time < CACHE_TTL) {
            return { exists: true, data: () => cached.data };
          }
        }
      }
      if (collect === "providers" && id && serverCache.providers && serverCache.providers.has(id)) {
        if (!serverCache.providers.has("z9lfdj7ByNCeGNO6WbGZ") || serverCache.providers.size > 10) {
          const cached = serverCache.providers.get(id);
          if (now - cached.time < CACHE_TTL) {
            return { exists: true, data: () => cached.data };
          }
        }
      }
    }

    if (!forceFresh) { // Cache user balance within dynamic TTL to avoid redundant reads on rapid orders
      if (collect === "users" && id && serverCache.users && serverCache.users.has(id)) {
        const cached = serverCache.users.get(id);
        if (now - cached.time < 15000) {
          return { exists: true, data: () => cached.data };
        }
      }
    }

    let result = { exists: false, data: () => null as any };

    // 1. Try Turso Database first
    try {
      const tursoData = await getTursoDoc(collect, id);
      if (tursoData) {
        return { exists: true, data: () => tursoData };
      }
    } catch (tursoErr) {}

    const isCoreColl = collect === "providers" || collect === "settings" || collect === "courses" || collect === "services";

    if (!result.exists && (!useRestFallback || (adminSdkSucceeded && isCoreColl))) {
      try {
        const snap = await fdb.collection(collect).doc(id).get();
        if (snap.exists) {
          const data = snap.data();
          result = { exists: true, data: () => data };
        }
      } catch (err: any) {
        console.warn(`[FIREBASE-GET] Failed for ${collect}/${id}: ${err.message}`);
        if (err.message?.includes("permissions") || err.message?.includes("PERMISSION_DENIED") || err.message?.includes("Quota") || err.code === 7 || err.code === 8 || err.code === 429) {
          if (!adminSdkSucceeded || err.message?.includes("Quota")) {
            console.warn("[FIREBASE] Permission denied or Quota exceeded. Engaging REST Fallback.");
            useRestFallback = true;
            handleFirestoreQuotaError(err);
          }
        }
      }
    }

    if ((useRestFallback && !(adminSdkSucceeded && isCoreColl)) || !result.exists) {
      try {
        const effectiveToken = isCoreColl ? undefined : token;
        result = await getDocREST(collect, id, effectiveToken);
      } catch (restErr: any) {
        console.warn(`[FIREBASE-REST-GET] Failed for ${collect}/${id}: ${restErr.message}`);
      }
    }

    // --- SECONDARY FALLBACK: IF FETCH FAILED BUT WE HAVE ANY CACHED COPY (EVEN IF EXPIRED) ---
    if (!result.exists) {
      if (collect === "users" && id && serverCache.users && serverCache.users.has(id)) {
        console.log(`[GET-SAFE-FALLBACK] Live fetch failed for users/${id}. Falling back to cached copy.`);
        const cached = serverCache.users.get(id);
        const uData = cached.data || cached;
        return { exists: true, data: () => uData };
      }
      if (collect === "settings" && id === "payment" && serverCache.settings) {
        console.log(`[GET-SAFE-FALLBACK] Live fetch failed for settings/payment. Falling back to cached copy and updating timestamp.`);
        serverCache.settings.time = now;
        savePersistentCache();
        return { exists: true, data: () => serverCache.settings.data };
      }
      if (collect === "providers" && id && serverCache.providers.has(id)) {
        console.log(`[GET-SAFE-FALLBACK] Live fetch failed for providers/${id}. Falling back to cached copy and updating timestamp.`);
        const cached = serverCache.providers.get(id);
        cached.time = now;
        savePersistentCache();
        return { exists: true, data: () => cached.data };
      }
      if (collect === "courses" && id && serverCache.courses.has(id)) {
        console.log(`[GET-SAFE-FALLBACK] Live fetch failed for courses/${id}. Falling back to cached copy and updating timestamp.`);
        const cached = serverCache.courses.get(id);
        cached.time = now;
        savePersistentCache();
        return { exists: true, data: () => cached.data };
      }

      // --- THIRD LEVEL FALLBACK: RESOLVE FROM PUBLIC BACKUP ON FIRESTORE ---
      if (collect === "providers" && id) {
        console.log(`[GET-SAFE-FALLBACK] Live fetch failed for providers/${id}. Attempting to resolve from public backup (settings/providers)...`);
        try {
          const backupRes = await getDocREST("settings", "providers", token);
          if (backupRes && backupRes.exists) {
            const backupData = backupRes.data() || {};
            const providerData = backupData[id];
            if (providerData) {
              console.log(`[GET-SAFE-FALLBACK] Successfully resolved providers/${id} from public backup!`);
              // Cache it so we have it
              serverCache.providers.set(id, { data: providerData, time: now });
              savePersistentCache();
              return { exists: true, data: () => providerData };
            } else {
              console.warn(`[GET-SAFE-FALLBACK] Provider ${id} not found in public settings/providers backup.`);
            }
          } else {
            console.warn(`[GET-SAFE-FALLBACK] Public settings/providers backup document does not exist.`);
          }
        } catch (backupErr: any) {
          console.warn(`[GET-SAFE-FALLBACK] Failed to resolve from settings/providers backup:`, backupErr.message);
        }
      }
    }

    // Cache the successful read result
    if (result.exists) {
      const data = result.data();
      
      // Auto-sync back to Turso Database to populate missing items and prevent future Firestore reads
      try {
        setTursoDoc(collect, id, data).catch(() => {});
      } catch (e) {}

      try {
        setLocalDoc(collect, id, data);
      } catch (e) {}

      if (collect === "settings" && id === "payment") {
        serverCache.settings = { data, time: now };
        savePersistentCache();
      } else if (collect === "courses" && id) {
        serverCache.courses.set(id, { data, time: now });
        savePersistentCache();
      } else if (collect === "providers" && id) {
        serverCache.providers.set(id, { data, time: now });
        savePersistentCache();
      } else if (collect === "users" && id) {
        let uData = data;
        const currentBal = Number(uData?.balance ?? uData?.walletBalance ?? 0);
        // Automatic balance recovery from approved deposits if balance is zero or missing
        if (currentBal <= 0) {
          let totalApproved = 0;
          serverCache.deposits.forEach((dep: any) => {
            const d = dep?.data || dep;
            if ((d.userId === id || d.user_id === id) && d.status === "approved") {
              totalApproved += Number(d.amount || 0);
            }
          });
          let totalOrdersPrice = 0;
          serverCache.orders.forEach((ord: any) => {
            const o = ord?.data || ord;
            if ((o.userId === id || o.user_id === id) && o.status !== "Failed" && o.status !== "Cancelled") {
              totalOrdersPrice += Number(o.totalPrice || o.total_price || 0);
            }
          });
          const calculatedBal = Math.max(0, Number((totalApproved - totalOrdersPrice).toFixed(2)));
          if (calculatedBal > 0) {
            console.log(`[BALANCE-AUTO-RESTORE] Restoring ₹${calculatedBal} balance for user ${id} (Approved deposits: ₹${totalApproved}, Orders: ₹${totalOrdersPrice})`);
            uData = { ...uData, balance: calculatedBal };
            result = { exists: true, data: () => uData };
            if (!useRestFallback) {
              fdb.collection("users").doc(id).set({ balance: calculatedBal }, { merge: true }).catch(() => {});
            }
          }
        }
        serverCache.users.set(id, { data: uData, time: now });
        savePersistentCache();
      } else if (collect === "orders" && id && !token) {
        serverCache.orders.set(id, { data, time: now });
      }
    }

    return result;
  };

  const listDocsSafe = async (collect: string, token?: string, forceFresh?: boolean) => {
    const docMap = new Map<string, any>();
    const now = Date.now();
    const CACHE_TTL = 24 * 60 * 60 * 1000;

    // 1. Check in-memory collection cache first
    if (!forceFresh) {
      if (collect === "deposits" && serverCache.deposits.size > 0) {
        serverCache.deposits.forEach((val, id) => docMap.set(id, { id, data: () => (val.data || val) }));
        return { docs: Array.from(docMap.values()) };
      }
      if (collect === "courses" && serverCache.courses.size > 0) {
        serverCache.courses.forEach((val, id) => docMap.set(id, { id, data: () => (val.data || val) }));
        return { docs: Array.from(docMap.values()) };
      }
      if (collect === "providers" && serverCache.providers.size > 0) {
        serverCache.providers.forEach((val, id) => docMap.set(id, { id, data: () => (val.data || val) }));
        return { docs: Array.from(docMap.values()) };
      }
    }

    // 1.5. Query Turso Database (Fast & Zero Firestore Reads)
    try {
      const limitCount = collect === "courses" ? 500 : 100;
      const tursoDocs = await listTursoDocs(collect, limitCount);
      if (tursoDocs && Array.isArray(tursoDocs) && tursoDocs.length > 0) {
        tursoDocs.forEach(d => {
          if (d && d.id) docMap.set(d.id, { id: d.id, data: () => d });
        });
        return { docs: Array.from(docMap.values()) };
      }
    } catch (tErr: any) {
      console.warn(`[TURSO-LIST-SAFE-WARN] ${collect}:`, tErr.message);
    }

    // 2. Firestore Admin SDK (Authoritative)
    if (!useRestFallback) {
      try {
        const limitCount = collect === "courses" ? 500 : 100;
        const snap = await fdb.collection(collect).limit(limitCount).get();
        console.log(`[LIST-SAFE-FIREBASE] Found ${snap.size} docs for ${collect}.`);
        if (!snap.empty) {
          snap.docs.forEach(doc => {
            docMap.set(doc.id, { id: doc.id, data: () => doc.data() });
          });
          return { docs: Array.from(docMap.values()) };
        }
        // If snap.empty is true, we should still return empty map unless it's a core collection that MIGHT be in REST fallback
        if (snap.empty && (collect === "courses" || collect === "providers")) {
           console.log(`[LIST-SAFE-FIREBASE] ${collect} is empty in Admin SDK. Trying REST fallback just in case.`);
           // Proceed to REST fallback below
        } else {
           return { docs: [] };
        }
      } catch (err: any) {
        console.warn(`[LIST-SAFE-FIREBASE] Failed for ${collect}: ${err.message}`);
        if (err.message?.includes("permissions") || err.message?.includes("PERMISSION_DENIED") || err.message?.includes("Quota") || err.code === 7 || err.code === 8 || err.code === 429) {
          useRestFallback = true;
          handleFirestoreQuotaError(err);
        }
      }
    }

    try {
      const results = await runQueryREST({
        structuredQuery: {
          from: [{ collectionId: collect }],
          limit: 50
        }
      }, token);
      if (results && results.length > 0) {
        results.forEach((item: any) => {
          docMap.set(item.id, item);
        });
      }
    } catch (restErr: any) {
      console.warn(`[LIST-SAFE-REST] Failed for ${collect}: ${restErr.message}`);
    }

    const docList = Array.from(docMap.values());
    if (docList.length > 0) {
      // Direct auto-sync back to Turso Database to populate lists
      docList.forEach((item: any) => {
        const d = typeof item.data === "function" ? item.data() : (item.data || item);
        if (d && item.id) {
          setTursoDoc(collect, item.id, d).catch(() => {});
        }
      });
    }

    return { docs: docList };
  };

  const syncProvidersToSettings = async (token?: string) => {
    try {
      console.log(`[SYNC-PROVIDERS] Syncing providers to settings/providers...`);
      const results: any[] = [];
      const targetProject = getTargetProject();
      const headers: any = {};
      const authToken = token || (await getValidSystemAccessToken());
      if (authToken) {
        headers["Authorization"] = authToken.startsWith("Bearer ") ? authToken : `Bearer ${authToken}`;
      }
      
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/providers?key=${apiKey}&pageSize=100`;
      const resRest = await axios.get(url, { headers, timeout: 10000 });
      if (resRest.data && resRest.data.documents) {
        resRest.data.documents.forEach((doc: any) => {
          results.push({ id: doc.name.split("/").pop(), ...unwrapRestFields(doc.fields || {}) });
        });
      }

      console.log(`[SYNC-PROVIDERS] Found ${results.length} providers from Firestore.`);
      
      // Build a map of provider ID to provider details
      const providersMap: any = {};
      results.forEach(p => {
        if (p.id) {
          providersMap[p.id] = {
            id: p.id,
            name: p.name || p.id,
            apiUrl: p.apiUrl || p.api_url || "",
            apiKey: p.apiKey || p.api_key || ""
          };
        }
      });

      // Save the map to settings/providers document
      const success = await setDocSafe("settings", "providers", providersMap, token);
      if (success) {
        console.log(`[SYNC-PROVIDERS] ✅ Successfully synced and wrote settings/providers document.`);
      } else {
        console.warn(`[SYNC-PROVIDERS] ⚠️ Failed to write settings/providers document.`);
      }
    } catch (syncErr: any) {
      console.error(`[SYNC-PROVIDERS-ERROR] Failed to sync providers to settings/providers:`, syncErr.response?.data || syncErr.message);
    }
  };

  const invalidateCachesForCollection = (col: string, id?: string) => {
    if (col === "courses" || col === "services") {
      serverCachedCourses = null;
      serverCachedCoursesTime = 0;
      if (id) {
        serverCache.courses.delete(id);
      } else {
        serverCache.courses.clear();
      }
      console.log(`[CACHE-INVALIDATE] Invalidated courses cache (id: ${id || 'all'})`);
      savePersistentCache();
    } else if (col === "settings") {
      serverCachedSettings = null;
      serverCachedSettingsTime = 0;
      serverCache.settings = null;
      console.log(`[CACHE-INVALIDATE] Invalidated settings cache`);
      savePersistentCache();
    } else if (col === "providers") {
      if (id) {
        serverCache.providers.delete(id);
      } else {
        serverCache.providers.clear();
      }
      console.log(`[CACHE-INVALIDATE] Invalidated providers cache (id: ${id || 'all'})`);
      savePersistentCache();
    }
  };

  const updateDocSafe = async (col: string, id: string, data: any, token?: string) => {
    updateLocalDoc(col, id, data);
    invalidateCachesForCollection(col, id);

    // Direct write to Turso Database
    try {
      const existing = (await getTursoDoc(col, id)) || {};
      const merged = { ...existing, ...data, id, updatedAt: new Date().toISOString() };
      setTursoDoc(col, id, merged).catch((err: any) => {
        console.warn(`[TURSO-UPDATE-WARN] Failed for ${col}/${id}:`, err.message);
      });
    } catch (tErr) {}

    if (col === "courses" || col === "services") {
      const cached = serverCache.courses.get(id);
      const existingData = cached ? (cached.data || cached) : {};
      const merged = { ...existingData, ...data, id, updatedAt: new Date().toISOString() };
      serverCache.courses.set(id, { data: merged, time: Date.now() });
      savePersistentCache();
    }
    if (col === "settings" && id === "payment") {
      const existing = serverCache.settings?.data || {};
      const merged = { ...existing, ...data };
      serverCache.settings = { data: merged, time: Date.now() };
      serverCachedSettings = merged;
      serverCachedSettingsTime = Date.now();
      savePersistentCache();

      if (merged.upiId || merged.merchantName) {
        try {
          saveTelegramConfig({
            ...(merged.upiId ? { upiId: String(merged.upiId).trim() } : {}),
            ...(merged.merchantName ? { payeeName: String(merged.merchantName).trim() } : {})
          });
        } catch (e) {}
      }
    }
    if (col === "orders") {
      console.log(`[MEMORY-UPDATE] Syncing memory cache for order ${id}.`);
      const cached = serverCache.orders.get(id);
      const existingData = cached ? cached.data : {};
      const newData = { ...existingData, ...data, updatedAt: new Date().toISOString() };
      serverCache.orders.set(id, { data: newData, time: Date.now() });
      const idx = serverCache.latestOrders.findIndex(o => o.id === id);
      if (idx !== -1) {
        serverCache.latestOrders[idx] = { ...serverCache.latestOrders[idx], ...data };
      }
    }
    if (col === "users") {
      const existing = serverCache.users.get(id);
      const existingData = existing ? (existing.data || existing) : {};
      const userEmail = String(data.email || existingData.email || "").toLowerCase();
      if (!isAdminIdentity(userEmail, id)) {
        data.role = "student";
      } else {
        data.role = "admin";
      }
      serverCache.users.set(id, { data: { ...existingData, ...data }, time: Date.now() });
      savePersistentCache();
    }
    if (col === "deposits") {
      const existing = serverCache.deposits.get(id) || {};
      serverCache.deposits.set(id, { ...existing, ...data, updatedAt: new Date().toISOString() });
    }
    return true;
  };

  function toFirestoreFields(obj: any): any {
    const fields: any = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (v === null || v === undefined) {
        fields[k] = { nullValue: null };
      } else if (typeof v === "boolean") {
        fields[k] = { booleanValue: v };
      } else if (typeof v === "number") {
        if (Number.isInteger(v)) {
          fields[k] = { integerValue: String(v) };
        } else {
          fields[k] = { doubleValue: v };
        }
      } else if (typeof v === "string") {
        fields[k] = { stringValue: v };
      } else if (Array.isArray(v)) {
        fields[k] = { arrayValue: { values: v.map((item: any) => typeof item === "object" ? { mapValue: { fields: toFirestoreFields(item) } } : { stringValue: String(item) }) } };
      } else if (typeof v === "object") {
        fields[k] = { mapValue: { fields: toFirestoreFields(v) } };
      }
    }
    return fields;
  }

  const setDocRESTAsync = (col: string, id: string, data: any) => {
    try {
      const targetProject = getTargetProject();
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/${col}/${id}?key=${apiKey}`;
      const fields = toFirestoreFields(data);
      axios.patch(url, { fields }, { timeout: 10000 }).catch(err => {
        console.warn(`[REST-SYNC-WARN] Failed background Firestore sync for ${col}/${id}:`, err.message);
      });
    } catch (e) {}
  };

  const deleteDocRESTAsync = (col: string, id: string) => {
    try {
      const targetProject = getTargetProject();
      const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/${col}/${id}?key=${apiKey}`;
      axios.delete(url, { timeout: 10000 }).catch(err => {
        console.warn(`[REST-DELETE-WARN] Failed background Firestore delete for ${col}/${id}:`, err.message);
      });
    } catch (e) {}
  };

  const setDocSafe = async (col: string, id: string, data: any, token?: string) => {
    setLocalDoc(col, id, data);

    // Sync merged doc (preserving existing fields in Turso so partial updates like settings/telegram_bot or settings/payment never wipe botToken/webhookSecret)
    let dataToPersist = getLocalDoc(col, id) || data;
    if (col === "settings" && data && typeof data === "object") {
      try {
        const existingTurso = await getTursoDoc(col, id).catch(() => null);
        if (existingTurso && typeof existingTurso === "object") {
          dataToPersist = { ...existingTurso, ...dataToPersist, id };
          setLocalDoc(col, id, dataToPersist);
        }
      } catch (e) {}
    }

    // Background write to Turso Database
    setTursoDoc(col, id, dataToPersist).catch((err: any) => {
      console.warn(`[TURSO-SET-WARN] Failed for ${col}/${id}:`, err.message);
    });

    invalidateCachesForCollection(col, id);
    if (col === "providers") {
      const merged = { id, ...data };
      serverCache.providers.set(id, { data: merged, time: Date.now() });
      savePersistentCache();
    }
    if (col === "courses" || col === "services") {
      const merged = { id, ...data };
      serverCache.courses.set(id, { data: merged, time: Date.now() });
      savePersistentCache();
    }
    if (col === "settings" && id === "payment") {
      const existing = serverCache.settings?.data || {};
      const merged = { ...existing, ...data };
      serverCache.settings = { data: merged, time: Date.now() };
      serverCachedSettings = merged;
      serverCachedSettingsTime = Date.now();
      savePersistentCache();

      if (merged.upiId || merged.merchantName) {
        try {
          saveTelegramConfig({
            ...(merged.upiId ? { upiId: String(merged.upiId).trim() } : {}),
            ...(merged.merchantName ? { payeeName: String(merged.merchantName).trim() } : {})
          });
        } catch (e) {}
      }
    }
    if (col === "orders") {
      console.log(`[MEMORY-SET] Syncing memory cache for order ${id}.`);
      addOrderToMemory(id, data);
    }
    if (col === "users") {
      let existingData: any = {};
      try {
        const local = getLocalDoc("users", id);
        if (local) existingData = local;
      } catch (e) {}
      if (!existingData.balance) {
        const existing = serverCache.users.get(id);
        if (existing) existingData = existing.data || existing;
      }

      const userEmail = String(data.email || existingData.email || "").toLowerCase();
      if (!isAdminIdentity(userEmail, id)) {
        data.role = "student";
      } else {
        data.role = "admin";
      }

      const existingBal = Number(existingData.balance ?? existingData.walletBalance ?? 0);
      const incomingBal = Number(data.balance);
      
      if (data.balance === undefined || isNaN(incomingBal)) {
        data.balance = existingBal;
      }
      serverCache.users.set(id, { data: { ...existingData, ...data }, time: Date.now() });
      savePersistentCache();
    }
    if (col === "deposits") {
      serverCache.deposits.set(id, { ...data, updatedAt: new Date().toISOString() });
    }
    return true;
  };

  const addDocSafe = async (col: string, data: any, token?: string) => {
    const generatedId = addLocalDoc(col, data);
    const now = new Date().toISOString();
    const docData = { id: generatedId, ...data, createdAt: data.createdAt || now, updatedAt: now };

    // Background write to Turso Database
    setTursoDoc(col, generatedId, docData).catch((err: any) => {
      console.warn(`[TURSO-ADD-WARN] Failed for ${col}/${generatedId}:`, err.message);
    });

    if (col === "orders") {
      addOrderToMemory(generatedId, docData);
    }
    if (col === "deposits") {
      serverCache.deposits.set(generatedId, { data: docData, time: Date.now() });
    }
    if (col === "providers") {
      serverCache.providers.set(generatedId, { data: docData, time: Date.now() });
      savePersistentCache();
    }
    if (col === "courses" || col === "services") {
      serverCache.courses.set(generatedId, { data: docData, time: Date.now() });
      savePersistentCache();
    }

    return generatedId;
  };

  const deleteDocSafe = async (col: string, id: string) => {
    deleteLocalDoc(col, id);
    
    // Background delete from Turso Database
    deleteTursoDoc(col, id).catch((err: any) => {
      console.warn(`[TURSO-DEL-WARN] Failed for ${col}/${id}:`, err.message);
    });

    if (col === "providers") {
      serverCache.providers.delete(id);
      savePersistentCache();
    }
    if (col === "courses" || col === "services") {
      serverCache.courses.delete(id);
      savePersistentCache();
    }
    invalidateCachesForCollection(col, id);
    return true;
  };

  const safeTimingEqual = (a: string, b: string): boolean => {
    const ba = Buffer.from(String(a || ""), "utf-8");
    const bb = Buffer.from(String(b || ""), "utf-8");
    if (ba.length === 0 || ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  };

  const normalizeChatId = (val: any): string => String(val || "").trim().replace(/^-100/, "-");

  const sanitizePublicSettings = (raw: any) => {
    if (!raw || typeof raw !== "object") return raw || {};
    const clone: any = { ...raw };
    for (const k of [
      "razorpayKeySecret", "phonepeSaltKey", "paytmMerchantKey",
      "providerApiKey", "apiKey", "telegramBotToken", "botToken",
      "smsForwarderSecret", "qrAutoApiKey", "qrAutoToken",
      "customGateway1Key", "customGateway1Secret", "providers",
      "webhookSecret", "adminSecret"
    ]) {
      delete clone[k];
    }
    return clone;
  };

  const getAuthUser = async (req: any): Promise<{ uid: string; email: string; emailVerified: boolean; isAdmin: boolean } | null> => {
    if (req.__verifiedAuthUser !== undefined) {
      return req.__verifiedAuthUser;
    }
    const adminSecretHdr = String(req.headers?.["x-admin-secret"] || "").trim();
    const expectedAdminSecret = String(process.env.ADMIN_API_SECRET || "").trim();
    if (expectedAdminSecret && adminSecretHdr && safeTimingEqual(adminSecretHdr, expectedAdminSecret)) {
      const u = { uid: "admin_secret", email: "mtasvir375@gmail.com", emailVerified: true, isAdmin: true };
      req.__verifiedAuthUser = u;
      return u;
    }

    const authHeader = String(req.headers?.authorization || "").trim();
    const fbKey = apiKey || String(process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || "").trim();
    if (!authHeader.startsWith("Bearer ") || !fbKey) {
      req.__verifiedAuthUser = null;
      return null;
    }
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length < 50) {
      req.__verifiedAuthUser = null;
      return null;
    }
    try {
      const resp = await axios.post(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${fbKey}`,
        { idToken },
        { timeout: 6000 }
      );
      const u = resp.data?.users?.[0];
      if (!u || !u.localId || u.disabled === true) {
        req.__verifiedAuthUser = null;
        return null;
      }
      const email = String(u.email || "").trim().toLowerCase();
      const emailVerified = u.emailVerified === true;
      const verified = {
        uid: String(u.localId),
        email,
        emailVerified,
        isAdmin: emailVerified && isAdminEmail(email)
      };
      req.__verifiedAuthUser = verified;
      return verified;
    } catch {
      req.__verifiedAuthUser = null;
      return null;
    }
  };

  const isAuthorizedAdmin = async (req: any): Promise<boolean> => {
    const u = await getAuthUser(req);
    return !!(u && u.isAdmin);
  };

  // Health check & Admin logs
  app.get("/api/health", (req, res) => res.json({ status: "ok", databaseId }));

  app.get("/api/admin/transmission-logs", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const logPath = path.join(process.cwd(), "backend_debug.log");
      if (!fs.existsSync(logPath)) return res.json({ logs: "No logs found yet." });
      const content = fs.readFileSync(logPath, "utf-8");
      return res.json({ logs: content });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

    // Non-blocking background detection
    axios.get(
      "http://metadata.google.internal/computeMetadata/v1/project/project-id",
      { headers: { "Metadata-Flavor": "Google" }, timeout: 2000 }
    ).then(r => {
      if (r.data) {
        realProjectId = String(r.data).trim();
      }
    }).catch(() => {});

  const BACKEND_CACHE_DURATION = 120 * 60 * 1000; // 2 hours in-memory cache TTL for maximal Firestore read savings

  // API endpoint to programmatically clear backend cache when an admin updates courses/settings
  app.post("/api/clear-cache", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    serverCachedCourses = null;
    serverCachedCoursesTime = 0;
    serverCachedSettings = null;
    serverCachedSettingsTime = 0;
    
    // Reload local lookup cache maps from disk / persistent cache rather than leaving them empty
    try {
      const localProvs = listLocalDocs("providers", 100);
      if (localProvs && Array.isArray(localProvs)) {
        localProvs.forEach(p => { if (p && p.id) serverCache.providers.set(p.id, { data: p, time: Date.now() }); });
      }
      const localCourses = listLocalDocs("courses", 500);
      if (localCourses && Array.isArray(localCourses)) {
        localCourses.forEach(c => { if (c && c.id) serverCache.courses.set(c.id, { data: c, time: Date.now() }); });
      }
    } catch (e) {}

    console.log("[SERVER-CACHE] Server-side cache refreshed on Admin update request!");
    res.json({ success: true, message: "Server-side cache refreshed successfully" });
  });

  // Express API for Providers list (Admin Only - contains upstream API keys)
  app.get("/api/providers", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const forceFresh = req.query.force === "true";
      if (!forceFresh && serverCache.providers.size > 0) {
        const providersList = Array.from(serverCache.providers.entries()).map(([id, p]) => ({ id, ...(p?.data ? p.data : p) }));
        return res.json(providersList);
      }

      const combinedMap = new Map<string, any>();
      
      // 1. Load from local disk (data/local_db.json)
      const local = listLocalDocs("providers", 100);
      if (local && Array.isArray(local)) {
        local.forEach(p => { if (p && p.id) combinedMap.set(p.id, p); });
      }

      // 2. Load from memory cache
      serverCache.providers.forEach((val, id) => {
        const d = val?.data || val;
        if (d && (d.id || id)) combinedMap.set(d.id || id, d);
      });

      // 3. Load from persistent cache
      try {
        if (fs.existsSync("persistent_cache.json")) {
          const raw = fs.readFileSync("persistent_cache.json", "utf-8");
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.providers)) {
            parsed.providers.forEach(([id, val]: [string, any]) => {
              const d = val?.data || val;
              if (d && (d.id || id)) combinedMap.set(d.id || id, d);
            });
          }
        }
      } catch (e) {}

      // 4. Merge from Firestore if available
      try {
        const snap = await listDocsSafe("providers", req.headers.authorization as string, forceFresh);
        if (snap && snap.docs && snap.docs.length > 0) {
          snap.docs.forEach(doc => {
            const d = typeof doc.data === "function" ? doc.data() : doc.data;
            if (d) combinedMap.set(doc.id, { id: doc.id, ...d });
          });
          console.log(`[SERVER-DB] Merged ${snap.docs.length} Firestore providers.`);
        }
      } catch (err: any) {
        console.warn("[SERVER-DB] Firestore fetch failed for providers:", err.message);
      }

      // Sync back to memory & disk so everything stays consistent
      combinedMap.forEach((data, id) => {
        serverCache.providers.set(id, { data, time: Date.now() });
        try { setLocalDoc("providers", id, data); } catch (e) {}
      });
      savePersistentCache();

      const providersList = Array.from(combinedMap.values());
      res.json(providersList);
    } catch (err: any) {
      console.error("[SERVER-DB] Error fetching providers:", err.message);
      const fallbackList = Array.from(serverCache.providers.entries()).map(([id, p]) => ({ id, ...(p?.data ? p.data : p) }));
      res.json(fallbackList);
    }
  });

  // Express API for Courses list with server-side in-memory caching & robust local/Firestore merge
  app.get("/api/courses", async (req, res) => {
    try {
      const forceFresh = req.query.force === "true";
      if (forceFresh) {
        serverCache.courses.clear();
        serverCachedCourses = null;
        serverCachedCoursesTime = 0;
      }
      const combinedMap = new Map<string, any>();

      // 1. Load from local disk (so newly added services in local_db are never lost)
      const localCourses = listLocalDocs("courses", 500);
      if (localCourses && Array.isArray(localCourses)) {
        localCourses.forEach(c => { if (c && c.id) combinedMap.set(c.id, c); });
      }

      // 2. Load from persistent cache
      try {
        if (fs.existsSync("persistent_cache.json")) {
          const raw = fs.readFileSync("persistent_cache.json", "utf-8");
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.courses)) {
            parsed.courses.forEach(([id, val]: [string, any]) => {
              const d = val?.data || val;
              if (d && (d.id || id)) combinedMap.set(d.id || id, d);
            });
          }
        }
      } catch (e) {}

      // 3. Load from serverCache (memory store)
      serverCache.courses.forEach((val, id) => {
        const d = val?.data || val;
        if (d && (d.id || id)) combinedMap.set(d.id || id, d);
      });

      // 4. Merge with Firestore items if available or force requested
      if (forceFresh || combinedMap.size === 0) {
        try {
          const snap = await listDocsSafe("courses", req.headers.authorization as string, forceFresh);
          if (snap && snap.docs && snap.docs.length > 0) {
            snap.docs.forEach(doc => {
              const d = typeof doc.data === "function" ? doc.data() : doc.data;
              if (d) combinedMap.set(doc.id, { id: doc.id, ...d });
            });
            console.log(`[SERVER-DB] Merged ${snap.docs.length} services from Firestore.`);
          }
        } catch (err: any) {
          console.warn("[SERVER-DB] Firestore fetch failed for courses:", err.message);
        }
      }

      // Save merged list to memory & disk
      combinedMap.forEach((data, id) => {
        serverCache.courses.set(id, { data, time: Date.now() });
        try { setLocalDoc("courses", id, data); } catch (e) {}
      });
      savePersistentCache();

      const coursesList = Array.from(combinedMap.values());
      const activeServices = coursesList.filter((s: any) => s.status !== "archived" && s.status !== "hidden");
      return res.json(activeServices.length > 0 ? activeServices : coursesList);
    } catch (err: any) {
      console.error("[SERVER-DB] Error fetching services from database:", err.message);
      const fallbackList = Array.from(serverCache.courses.entries()).map(([id, c]) => ({ id, ...(c?.data ? c.data : c) }));
      return res.json(fallbackList);
    }
  });


  // Express API for Settings with server-side in-memory and Turso persistence
  app.get("/api/settings", async (req, res) => {
    try {
      const adminViewer = await isAuthorizedAdmin(req);
      const forceFresh = req.query.fresh === "1" || req.query.fresh === "true";
      if (!forceFresh && serverCache.settings?.data && Object.keys(serverCache.settings.data).length > 0) {
        return res.json(adminViewer ? serverCache.settings.data : sanitizePublicSettings(serverCache.settings.data));
      }

      // Try reading directly from Turso Cloud Database
      try {
        const tursoDoc = await getTursoDoc("settings", "payment");
        if (tursoDoc && Object.keys(tursoDoc).length > 0) {
          serverCache.settings = { data: tursoDoc, time: Date.now() };
          serverCachedSettings = tursoDoc;
          return res.json(adminViewer ? tursoDoc : sanitizePublicSettings(tursoDoc));
        }
      } catch (e) {}

      // Fallback to local / Firestore
      const snap = await getDocSafe("settings", "payment", undefined, forceFresh);
      if (snap.exists) {
        const raw = snap.data();
        return res.json(adminViewer ? raw : sanitizePublicSettings(raw));
      }
      return res.json({});
    } catch (err: any) {
      console.error("[SERVER-DB] Error fetching settings:", err.message);
      return res.json({});
    }
  });

  app.post("/api/settings", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const data = { ...(req.body || {}) };
      delete data.adminSecret;
      const now = Date.now();
      const existing = (serverCache.settings?.data) || {};
      const mobileOnlyVal = data.mobileOnlyMode !== undefined 
        ? (data.mobileOnlyMode === true || data.mobileOnlyMode === "true" || data.mobileOnlyMode === 1)
        : (existing.mobileOnlyMode === true);

      const updated = { 
        ...existing,
        ...data, 
        mobileOnlyMode: mobileOnlyVal,
        updatedAt: new Date().toISOString() 
      };

      // 1. Write to Turso Cloud Database
      try {
        await setTursoDoc("settings", "payment", updated);
      } catch (tursoErr: any) {
        console.warn("[TURSO-SETTINGS-SAVE-WARN]:", tursoErr.message);
      }

      // 2. Write to local doc safe
      await setDocSafe("settings", "payment", updated);
      serverCachedSettings = updated;
      serverCachedSettingsTime = now;
      serverCache.settings = { data: updated, time: now };
      savePersistentCache();

      return res.json({ success: true, message: "Settings saved", settings: updated });
    } catch (err: any) {
      console.error("[SETTINGS-SAVE-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Turso Database Management Routes (Admin Only)
  app.get("/api/turso/status", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const status = await getTursoStatus();
      res.json(status);
    } catch (e: any) {
      res.status(500).json({ connected: false, error: e.message });
    }
  });

  app.post("/api/turso/test", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { url, authToken } = req.body || {};
      const result = await testTursoConnection(url, authToken);
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ success: false, message: e.message });
    }
  });

  app.post("/api/turso/config", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { url, authToken, autoSync } = req.body || {};
      const result = await saveTursoConfig(url, authToken, autoSync !== false);
      if (result.success && url && authToken) {
        // Automatically sync all data on config save
        const allData = getAllLocalCollections();
        syncAllLocalDataToTurso(allData).catch(err => {
          console.warn("[TURSO] Auto-sync on config save:", err);
        });
      }
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ success: false, message: e.message });
    }
  });

  app.post("/api/turso/sync", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const allData = getAllLocalCollections();
      const result = await syncAllLocalDataToTurso(allData);
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ success: false, message: e.message });
    }
  });

  app.post("/api/admin/add-balance", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        console.warn(`[SECURITY] Blocked unauthorized add-balance attempt from IP: ${req.ip}`);
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const { userId, amount, reason } = req.body || {};
      const numAmount = Number(amount || 0);
      if (!userId || !Number.isFinite(numAmount) || numAmount <= 0 || numAmount > 1000000) {
        return res.status(400).json({ success: false, error: "Missing or invalid userId/amount" });
      }

      const txId = `admin_add_${userId}_${Date.now()}`;
      const atomicLock = await tryClaimPaymentInTurso(
        [txId],
        { txId, userId, amount: numAmount, reason, method: "admin-add-balance" }
      );

      if (!atomicLock.claimed) return res.status(400).json({ success: false, error: "Transaction already processed" });

      const userSnap = await getDocSafe("users", userId, req.headers.authorization as string, true);
      if (!userSnap.exists) return res.status(404).json({ success: false, error: "User not found" });
      
      const adjRes: any = await adjustUserBalanceSafe(userId, numAmount, req.headers.authorization as string);
      const newBalance = adjRes?.newBalance !== undefined
        ? Number(adjRes.newBalance)
        : Number((Number(userSnap.data().balance || 0) + numAmount).toFixed(2));

      await addDocSafe("deposits", {
        userId,
        amount: numAmount,
        status: "approved",
        createdAt: new Date().toISOString(),
        verifiedAt: new Date().toISOString(),
        processedBy: "admin",
        paymentMethod: "Deposit by admin",
        reason: reason || "Manual correction"
      }, req.headers.authorization as string);

      await creditReferralCommissionInTurso(userId, numAmount, txId);

      return res.json({ success: true, balance: newBalance });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/admin/update-balance", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        console.warn(`[SECURITY] Blocked unauthorized balance update attempt from IP: ${req.ip}`);
        return res.status(403).json({ success: false, error: "Access Denied: Authenticated administrator access required." });
      }
      const { userId, id, balance } = req.body || {};
      const targetId = String(userId || id || "").trim();
      if (!targetId) return res.status(400).json({ success: false, error: "Missing userId" });
      const numBal = Number(balance);
      if (!Number.isFinite(numBal) || numBal < 0 || numBal > 10000000) {
        return res.status(400).json({ success: false, error: "Invalid balance value" });
      }
      const fixedBal = Number(numBal.toFixed(2));
      return await withUserWalletLockServer(targetId, async () => {
        const nowIso = new Date().toISOString();
        const tursoClient = getTursoClient();
        if (tursoClient) {
          await tursoClient.execute({
            sql: `UPDATE smm_users SET balance = ?, updated_at = ? WHERE id = ?;`,
            args: [fixedBal, nowIso, targetId]
          }).catch(() => {});
        }
        await updateDocSafe("users", targetId, { balance: fixedBal, updatedAt: nowIso });
        if (serverCache.users.has(targetId)) {
          const u = serverCache.users.get(targetId);
          if (u) {
            u.data = { ...(u.data || {}), balance: fixedBal };
            u.time = Date.now();
          }
        }
        return res.json({ success: true, balance: fixedBal });
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/user-orders/:userId", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    const reqUserId = String(req.params.userId || "").trim();
    if (!authUser.isAdmin && reqUserId && reqUserId !== "undefined" && reqUserId !== "null" && reqUserId !== "placeholder" && reqUserId !== authUser.uid) {
      return res.status(403).json({ success: false, error: "Forbidden: Cannot view another user's orders." });
    }
    const userId = authUser.isAdmin ? reqUserId : authUser.uid;
    const rawQEmail = String(req.query.email || req.query.userEmail || "").trim().toLowerCase();
    const qEmail = authUser.isAdmin ? rawQEmail : authUser.email;
    const limitCount = Math.min(Math.max(parseInt(req.query.limit as string) || 25, 1), 100);
    const offsetCount = Math.max(parseInt(req.query.offset as string) || 0, 0);
    
    // Add super strict validation for invalid or placeholder user IDs
    if ((!userId || userId === "undefined" || userId === "null" || userId === "placeholder" || userId.trim() === "") && !qEmail) {
      return res.json([]);
    }

    try {
      const ordersMap = new Map<string, any>();
      const client = getTursoClient();
      const fetchWindow = Math.min(Math.max(limitCount + offsetCount + 2, 27), 500);
      const hasUid = Boolean(userId && userId !== "undefined" && userId !== "null");
      const hasEmail = Boolean(qEmail);

      // 1. Fetch from Turso database smm_documents (collection = 'orders') & smm_orders using ordered indexed user filters
      if (client) {
        try {
          const docBranches: string[] = [];
          const docArgs: any[] = [];
          if (hasUid) {
            docBranches.push(`SELECT id, data FROM smm_documents WHERE collection = 'orders' AND json_extract(data, '$.userId') = ? ORDER BY COALESCE(json_extract(data, '$.createdAt'), updated_at) DESC LIMIT ?`);
            docArgs.push(userId, fetchWindow);
          }
          if (hasEmail) {
            docBranches.push(`SELECT id, data FROM smm_documents WHERE collection = 'orders' AND lower(json_extract(data, '$.userEmail')) = ? ORDER BY COALESCE(json_extract(data, '$.createdAt'), updated_at) DESC LIMIT ?`);
            docArgs.push(qEmail, fetchWindow);
          }
          if (docBranches.length > 0) {
            const docSql = docBranches.length === 1
              ? `${docBranches[0]};`
              : `${docBranches.map((b) => `SELECT id, data FROM (${b})`).join(" UNION ")};`;
            const result = await client.execute({ sql: docSql, args: docArgs });
            if (result?.rows) {
              for (const r of result.rows) {
                try {
                  const ord = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
                  if (!ord) continue;
                  const oId = String(ord.id || r.id);
                  ordersMap.set(oId, { id: oId, ...ord });
                } catch (e) {}
              }
            }
          }

          const ordBranches: string[] = [];
          const ordArgs: any[] = [];
          if (hasUid) {
            ordBranches.push(`SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`);
            ordArgs.push(userId, fetchWindow);
          }
          if (hasEmail) {
            ordBranches.push(`SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders WHERE lower(json_extract(data, '$.userEmail')) = ? ORDER BY created_at DESC LIMIT ?`);
            ordArgs.push(qEmail, fetchWindow);
          }
          if (ordBranches.length > 0) {
            const ordSql = ordBranches.length === 1
              ? `${ordBranches[0]};`
              : `${ordBranches.map((b) => `SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM (${b})`).join(" UNION ")};`;
            const ordRows = await client.execute({ sql: ordSql, args: ordArgs }).catch(() => null);
            if (ordRows?.rows) {
              for (const r of ordRows.rows) {
                try {
                  let parsed: any = {};
                  if (typeof r.data === "string") { try { parsed = JSON.parse(r.data); } catch (e) {} }
                  const oId = String(r.id || parsed.id);
                  if (!ordersMap.has(oId)) {
                    ordersMap.set(oId, {
                      id: oId,
                      userId: String(r.user_id || parsed.userId || ""),
                      serviceId: r.service_id || parsed.serviceId || "",
                      targetLink: r.link || parsed.targetLink || "",
                      quantity: Number(r.quantity || parsed.quantity || 0),
                      totalPrice: Number(r.charge || parsed.totalPrice || 0),
                      status: parsed.status || r.status || "Pending",
                      providerOrderId: parsed.providerOrderId || r.api_order_id || "",
                      createdAt: parsed.createdAt || r.created_at || new Date().toISOString(),
                      ...parsed
                    });
                  }
                } catch (e) {}
              }
            }
          }
        } catch (tursoErr: any) {
          console.warn("[USER-ORDERS-TURSO-WARN]:", tursoErr.message);
        }
      }

      // 2. Check User Profile latestOrders & in-memory recent cache only on first page (offset === 0)
      if (offsetCount === 0 && hasUid) {
        try {
          const uDoc = await getDocSafe("users", userId);
          const uData = uDoc?.data ? uDoc.data() : uDoc;
          if (uData && Array.isArray(uData.latestOrders)) {
            for (const ord of uData.latestOrders) {
              if (ord && (ord.id || ord.providerOrderId)) {
                const oId = String(ord.id || ord.providerOrderId);
                if (!ordersMap.has(oId)) {
                  ordersMap.set(oId, ord);
                }
              }
            }
          }
        } catch (uErr) {}
      }

      if (offsetCount === 0 && (serverCache.orders.size > 0 || serverCache.latestOrders.length > 0)) {
        const memoryOrders = [
          ...Array.from(serverCache.orders.values()).map((o: any) => o.data || o),
          ...serverCache.latestOrders
        ];
        memoryOrders.forEach((item: any) => {
          if (!item) return;
          const orderUserId = item.userId || item.user_id;
          const orderEmail = String(item.userEmail || item.user_email || "").trim().toLowerCase();
          const matchesId = hasUid && orderUserId === userId;
          const matchesEmail = hasEmail && orderEmail && orderEmail === qEmail;
          if (matchesId || matchesEmail) {
            const key = String(item.id || item.providerOrderId || "");
            if (key && !ordersMap.has(key)) {
              ordersMap.set(key, item);
            }
          }
        });
      }

      const allOrders = Array.from(ordersMap.values()).map(item => {
        let createdAtIso = new Date().toISOString();
        if (item.createdAt) {
          if (typeof item.createdAt === "string") createdAtIso = item.createdAt;
          else if (item.createdAt.toDate) createdAtIso = item.createdAt.toDate().toISOString();
          else if (typeof item.createdAt.seconds === "number") createdAtIso = new Date(item.createdAt.seconds * 1000).toISOString();
        }
        return {
          ...item,
          createdAt: createdAtIso,
          updatedAt: item.updatedAt || createdAtIso
        };
      });

      // Filter out aborted Failed orders with no providerOrderId
      const validOrders = allOrders.filter(item => {
        const pId = item.providerOrderId || item.provider_order_id;
        const isFailedAborted = item.status?.toLowerCase() === 'failed' && (!pId || pId === 'N/A');
        return !isFailedAborted;
      });

      validOrders.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      let pagedOrders = validOrders.slice(offsetCount, offsetCount + limitCount);

      // Sync ONLY active non-terminal (or <7d unchecked refund) orders on first page (offset === 0)
      if (offsetCount === 0 && pagedOrders.length > 0) {
        const sevenDaysAgoServer = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const pendingOrdersToSync = pagedOrders.filter((o: any) => {
          const st = String(o.status || "").toLowerCase();
          const pId = String(o.providerOrderId || o.provider_order_id || "").trim();
          const needsSync = !["completed", "complete", "canceled", "cancelled", "refunded", "partial", "failed"].includes(st) && pId && !["pending", "n/a", "success", "sent_no_id"].includes(pId.toLowerCase());
          const needsRefund = ["canceled", "cancelled", "refunded", "partial"].includes(st) && !o.balanceRefunded && !o.refundChecked && Number(o.totalPrice || o.total_price || o.charge || 0) > 0 && new Date(o.createdAt || o.created_at || 0).getTime() > sevenDaysAgoServer;
          return needsSync || needsRefund;
        }).slice(0, 25);

        if (pendingOrdersToSync.length > 0) {
          const updatedById = new Map<string, any>();
          for (let i = 0; i < pendingOrdersToSync.length; i += 5) {
            const chunk = pendingOrdersToSync.slice(i, i + 5);
            const syncResChunk = await Promise.allSettled(chunk.map((o: any) => syncOrderStatusServer(o, req.headers.authorization as string)));
            syncResChunk.forEach((r) => {
              if (r.status === "fulfilled" && r.value?.order?.id) {
                updatedById.set(String(r.value.order.id), r.value.order);
              }
            });
          }
          if (updatedById.size > 0) {
            pagedOrders = pagedOrders.map((o: any) => (o?.id && updatedById.has(String(o.id)) ? updatedById.get(String(o.id)) : o));
          }
        }
      }

      return res.json(pagedOrders);
    } catch (apiErr: any) {
      console.error("[API] Failed to get user orders:", userId, apiErr.message);
      return res.status(500).json({ error: "Failed to fetch orders" });
    }
  });

  app.get("/api/user-deposits/:userId", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    const reqUserId = String(req.params.userId || "").trim();
    if (!authUser.isAdmin && reqUserId && reqUserId !== "undefined" && reqUserId !== "null" && reqUserId !== authUser.uid) {
      return res.status(403).json({ success: false, error: "Forbidden: Cannot view another user's deposits." });
    }
    const userId = authUser.isAdmin ? reqUserId : authUser.uid;
    const rawQEmail = String(req.query.email || req.query.userEmail || "").trim().toLowerCase();
    const qEmail = authUser.isAdmin ? rawQEmail : authUser.email;
    const limitCount = Math.min(parseInt(req.query.limit as string) || 100, 200);

    if ((!userId || userId === "undefined" || userId === "null" || userId.trim() === "") && !qEmail) {
      return res.json([]);
    }

    try {
      const depositsMap = new Map<string, any>();
      const client = getTursoClient();

      // 1. Fetch from Turso database smm_deposits & smm_documents using indexed user filters
      if (client) {
        try {
          const depSubQ: string[] = [];
          const depArgs: any[] = [];
          if (userId && userId !== "undefined" && userId !== "null") {
            depSubQ.push(`SELECT id, user_id, amount, status, transaction_id, data, created_at FROM smm_deposits WHERE user_id = ?`);
            depArgs.push(userId);
          }
          if (qEmail) {
            depSubQ.push(`SELECT id, user_id, amount, status, transaction_id, data, created_at FROM smm_deposits WHERE lower(json_extract(data, '$.userEmail')) = ?`);
            depArgs.push(qEmail);
          }
          if (depSubQ.length > 0) {
            const depResult = await client.execute({ sql: `${depSubQ.join(" UNION ")} LIMIT 200;`, args: depArgs });
            if (depResult?.rows) {
              for (const r of depResult.rows) {
                try {
                  let dep = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
                  if (!dep) dep = {};
                  const dUid = String(r.user_id || dep.userId || dep.user_id || "").trim();
                  const dId = String(r.id || dep.id);
                  depositsMap.set(dId, {
                    id: dId,
                    userId: dUid,
                    amount: Number(r.amount ?? dep.amount ?? 0),
                    status: r.status || dep.status || "approved",
                    utr: r.transaction_id || dep.utr || dep.orderRef || dId,
                    createdAt: r.created_at || dep.createdAt || dep.verifiedAt || new Date().toISOString(),
                    ...dep
                  });
                } catch (e) {}
              }
            }
          }
        } catch (tursoErr: any) {
          console.warn("[USER-DEPOSITS-TURSO-WARN]:", tursoErr.message);
        }

        try {
          const docSubQ: string[] = [];
          const docArgs: any[] = [];
          if (userId && userId !== "undefined" && userId !== "null") {
            docSubQ.push(`SELECT id, data FROM smm_documents WHERE collection = 'deposits' AND json_extract(data, '$.userId') = ?`);
            docArgs.push(userId);
          }
          if (qEmail) {
            docSubQ.push(`SELECT id, data FROM smm_documents WHERE collection = 'deposits' AND lower(json_extract(data, '$.userEmail')) = ?`);
            docArgs.push(qEmail);
          }
          if (docSubQ.length > 0) {
            const docResult = await client.execute({ sql: `${docSubQ.join(" UNION ")} LIMIT 200;`, args: docArgs });
            if (docResult?.rows) {
              for (const r of docResult.rows) {
                try {
                  const dep = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
                  if (!dep) continue;
                  const dId = String(dep.id || r.id);
                  if (!depositsMap.has(dId)) {
                    depositsMap.set(dId, { id: dId, ...dep });
                  }
                } catch (e) {}
              }
            }
          }
        } catch (e) {}
      }

      // 2. Check User Profile latestDeposits in Turso
      if (userId && userId !== "undefined" && userId !== "null") {
        try {
          const uDoc = await getTursoDoc("users", userId) || await getDocSafe("users", userId);
          const uData = uDoc?.data ? uDoc.data() : uDoc;
          if (uData && Array.isArray(uData.latestDeposits)) {
            for (const dep of uData.latestDeposits) {
              if (dep && (dep.id || dep.utr || dep.orderRef)) {
                const dId = String(dep.id || `dep_${dep.utr || dep.orderRef}`);
                if (!depositsMap.has(dId)) {
                  depositsMap.set(dId, dep);
                }
              }
            }
          }
        } catch (uErr) {}
      }

      const parseTime = (val: any): number => {
        if (!val) return 0;
        if (typeof val === "number") return val;
        if (typeof val === "string") {
          const t = new Date(val).getTime();
          return isNaN(t) ? 0 : t;
        }
        if (val.seconds) return val.seconds * 1000;
        if (val._seconds) return val._seconds * 1000;
        return 0;
      };

      const allDeposits = Array.from(depositsMap.values()).map(item => {
        let createdAtIso = new Date().toISOString();
        const dateVal = item.createdAt || item.created_at || item.verifiedAt || item.timestamp;
        if (dateVal) {
          if (typeof dateVal === "string") createdAtIso = dateVal;
          else if (dateVal.toDate) createdAtIso = dateVal.toDate().toISOString();
          else if (typeof dateVal.seconds === "number") createdAtIso = new Date(dateVal.seconds * 1000).toISOString();
        }
        return {
          ...item,
          createdAt: createdAtIso,
          status: item.status || "approved"
        };
      });

      // SORT DESCENDING BY TIMESTAMP (NEWEST DEPOSIT AT THE VERY TOP STRICTLY)
      allDeposits.sort((a, b) => parseTime(b.createdAt) - parseTime(a.createdAt));
      return res.json(allDeposits.slice(0, limitCount));
    } catch (apiErr: any) {
      console.error("[API] Failed to get user deposits:", userId, apiErr.message);
      return res.status(500).json({ error: "Failed to fetch deposits" });
    }
  });

  // Securely place a new order on custom domain server
  app.post("/api/orders", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ error: "Authentication required to place orders." });
      }
      const { userId: reqUserId, serviceId, quantity, targetLink, link, notes, comments } = req.body || {};
      const reqUid = String(reqUserId || authUser.uid).trim();
      if (!authUser.isAdmin && reqUid !== authUser.uid) {
        return res.status(403).json({ error: "Forbidden: Cannot place order for another user." });
      }
      const userId = authUser.isAdmin ? reqUid : authUser.uid;
      const cleanQty = Math.floor(Number(quantity));
      if (!userId || !serviceId || !Number.isFinite(cleanQty) || cleanQty <= 0 || cleanQty > 10000000) {
        return res.status(400).json({ error: "Missing or invalid required fields (serviceId, quantity)" });
      }

      // 1. Get Service Details from authoritative DB
      let serviceSnap = await getDocSafe("courses", String(serviceId), undefined, true);
      if (!serviceSnap.exists) {
        serviceSnap = await getDocSafe("services", String(serviceId), undefined, true);
      }
      if (!serviceSnap.exists) {
        return res.status(404).json({ error: "Service not found: " + serviceId });
      }
      const service = serviceSnap.data() || {};
      if (service.isActive === false) {
        return res.status(400).json({ error: "Service is currently inactive." });
      }

      const isCombo = Boolean(service.isCombo) || (Array.isArray(service.comboItems) && service.comboItems.length > 0);
      const isFixedPackage = Boolean(service.isFixedPackage);
      const minQty = Math.max(1, Number(service.minQuantity ?? service.min ?? 1));
      const maxQty = Math.max(minQty, Number(service.maxQuantity ?? service.max ?? 10000000));
      if (!isCombo && !isFixedPackage && (cleanQty < minQty || cleanQty > maxQty)) {
        return res.status(400).json({ error: `Quantity must be between ${minQty} and ${maxQty}.` });
      }

      // 2. Compute authoritative charge strictly from database pricing
      let charge = 0;
      if (isCombo || isFixedPackage) {
        charge = Number(service.price ?? service.totalPrice ?? service.rate ?? 0);
      } else {
        const ratePerThousand = Number(service.pricePerThousand ?? service.rate ?? service.price ?? 0);
        charge = Number(((ratePerThousand / 1000) * cleanQty).toFixed(4));
      }
      if (!Number.isFinite(charge) || charge <= 0) {
        return res.status(400).json({ error: "Invalid server-side pricing configuration for service." });
      }

      return await withUserOrderLock(userId, async () => {
        return await withUserWalletLockServer(userId, async () => {
          const tursoClient = getTursoClient();
          let user = (await getTursoDoc("users", userId)) || (await getDocSafe("users", userId, undefined, true)).data();
          if (!user) {
            return res.status(404).json({ error: "User not found" });
          }
          if (user.isBlocked === true || user.blocked === true) {
            return res.status(403).json({ error: "Your account is suspended." });
          }

          const now = new Date().toISOString();
          let newBalance = 0;
          let deductedInSql = false;

          if (tursoClient) {
            const upd = await tursoClient.execute({
              sql: `UPDATE smm_users SET balance = ROUND(balance - ?, 2), updated_at = ? WHERE id = ? AND COALESCE(balance, 0) + 0.0001 >= ?;`,
              args: [charge, now, userId, charge]
            }).catch(() => null);
            if (upd && upd.rowsAffected > 0) {
              deductedInSql = true;
              const sel = await tursoClient.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] });
              newBalance = Number(sel.rows[0]?.balance ?? 0);
            } else {
              const curRow = await tursoClient.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
              if (curRow && curRow.rows.length > 0) {
                return res.status(400).json({ error: "Insufficient balance. Please add funds." });
              }
            }
          }

          if (!deductedInSql) {
            const balance = Number(user.balance ?? user.walletBalance ?? 0);
            if (balance + 0.0001 < charge) {
              return res.status(400).json({ error: "Insufficient balance. Please add funds." });
            }
            newBalance = Math.max(0, Number((balance - charge).toFixed(2)));
          }

          const orderId = "ord_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
          const cleanLink = String(targetLink || link || "").trim().slice(0, 1000);
          const newOrder = {
            id: orderId,
            userId,
            userEmail: authUser.email || user.email || user.userEmail || "",
            serviceId: String(serviceId),
            courseId: String(serviceId),
            serviceName: service.name || service.title || "N/A",
            title: service.title || service.name || "N/A",
            quantity: cleanQty,
            targetLink: cleanLink,
            notes: notes ? String(notes).slice(0, 500) : undefined,
            comments: comments ? String(comments).slice(0, 2000) : undefined,
            charge,
            totalPrice: charge,
            status: "Pending",
            balanceAlreadyDeducted: true,
            newBalance,
            createdAt: now,
            updatedAt: now
          };

          const updatedUser = { ...user, id: userId, uid: userId, balance: newBalance, updatedAt: now };
          if (tursoClient) {
            await tursoClient.execute({
              sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
              args: [JSON.stringify(updatedUser), now, userId]
            }).catch(() => {});
          }
          await Promise.all([
            setDocSafe("orders", orderId, newOrder),
            setTursoDoc("users", userId, updatedUser).catch(() => {}),
            setDocSafe("users", userId, { ...updatedUser })
          ]);
          addOrderToMemory(orderId, newOrder);

          return res.status(200).json({ success: true, orderId, charge, newBalance });
        });
      });
    } catch (err: any) {
      console.error("[API-ORDER] Failed to place order:", err.message);
      return res.status(500).json({ error: "Server error occurred while placing order." });
    }
  });

  // Securely delete an order belonging to the requesting user to clear fake/failed orders from their dashboard
  app.post("/api/orders/delete", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const { orderId, userId: reqUid } = req.body || {};
    if (!orderId) {
      return res.status(400).json({ error: "Missing orderId" });
    }
    const callerUid = String(reqUid || authUser.uid).trim();
    if (!authUser.isAdmin && callerUid !== authUser.uid) {
      return res.status(403).json({ error: "Unauthorized user mismatch" });
    }
    
    try {
      // 1. Fetch order to verify ownership
      const orderSnap = await getDocSafe("orders", String(orderId));
      if (!orderSnap.exists) {
        return res.status(404).json({ error: "Order not found" });
      }
      
      const orderData = orderSnap.data();
      const orderUserId = String(orderData?.userId || orderData?.user_id || "").trim();
      
      // Verify that this order belongs to the verified requesting user or admin
      if (!authUser.isAdmin && orderUserId !== authUser.uid) {
        return res.status(403).json({ error: "Unauthorized to delete this order" });
      }
      
      // 2. Delete the order from database
      await deleteDocSafe("orders", orderId);
      console.log(`[API-DELETE-ORDER] Successfully deleted order: ${orderId} from Firestore`);
      
      // 3. Remove from memory cache if present
      serverCache.orders.delete(orderId);
      const idx = serverCache.latestOrders.findIndex(o => o.id === orderId);
      if (idx !== -1) {
        serverCache.latestOrders.splice(idx, 1);
      }
      
      res.json({ success: true });
    } catch (err: any) {
      console.error(`[API-DELETE-ORDER] Failed to delete order ${orderId}:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/admin/all-orders", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const limitNum = Math.min(parseInt(String(req.query.limit || "50"), 10) || 50, 200);
      const isForce = req.query.force === "true";
      const client = getTursoClient();
      const ordersMap = new Map<string, any>();

      if (client) {
        const [docRes, ordRes] = await Promise.all([
          client.execute("SELECT id, data FROM smm_documents WHERE collection = 'orders' ORDER BY updated_at DESC LIMIT 200;").catch(() => null),
          client.execute("SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders ORDER BY created_at DESC LIMIT 200;").catch(() => null)
        ]);
        if (docRes?.rows) {
          for (const r of docRes.rows) {
            try {
              const ord = typeof r.data === "string" ? JSON.parse(r.data as string) : r.data;
              if (ord) {
                const id = String(ord.id || r.id);
                ordersMap.set(id, { id, ...ord });
              }
            } catch (e) {}
          }
        }
        if (ordRes?.rows) {
          for (const r of ordRes.rows) {
            try {
              let parsed: any = {};
              if (typeof r.data === "string") { try { parsed = JSON.parse(r.data); } catch (e) {} }
              const id = String(r.id || parsed.id);
              if (!ordersMap.has(id)) {
                ordersMap.set(id, {
                  id,
                  userId: r.user_id || parsed.userId || "",
                  serviceId: r.service_id || parsed.serviceId || "",
                  targetLink: r.link || parsed.targetLink || "",
                  quantity: Number(r.quantity || parsed.quantity || 0),
                  totalPrice: Number(r.charge || parsed.totalPrice || 0),
                  status: parsed.status || r.status || "Pending",
                  providerOrderId: parsed.providerOrderId || r.api_order_id || "",
                  createdAt: parsed.createdAt || r.created_at || new Date().toISOString(),
                  ...parsed
                });
              }
            } catch (e) {}
          }
        }
      }

      for (const ord of serverCache.latestOrders || []) {
        if (ord?.id && !ordersMap.has(String(ord.id))) {
          ordersMap.set(String(ord.id), ord);
        }
      }

      let allList = Array.from(ordersMap.values());
      allList.sort((a, b) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime());
      let sliced = allList.slice(0, limitNum);

      // Sync active/unrefunded orders in-place (batches of 5, 45s cooldown protected unless force=true)
      const thirtyDaysAgoSrv = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const toSync = sliced.filter((o: any) => {
        const st = String(o.status || "").toLowerCase();
        const pId = String(o.providerOrderId || o.provider_order_id || "").trim();
        const needsSync = (st === "pending" || st === "processing" || st === "in progress") && pId && !["pending", "n/a", "success", "sent_no_id"].includes(pId.toLowerCase());
        const needsRefund = ["canceled", "cancelled", "refunded", "partial"].includes(st) && !o.balanceRefunded && Number(o.totalPrice || o.total_price || o.charge || 0) > 0 && new Date(o.createdAt || o.created_at || 0).getTime() > thirtyDaysAgoSrv;
        return needsSync || needsRefund;
      }).slice(0, 25);

      if (toSync.length > 0) {
        const syncedMap = new Map<string, any>();
        for (let i = 0; i < toSync.length; i += 5) {
          const chunk = toSync.slice(i, i + 5);
          const syncResChunk = await Promise.allSettled(chunk.map((o: any) => syncOrderStatusServer(String(o.id), req.headers.authorization as string, isForce)));
          syncResChunk.forEach((r) => {
            if (r.status === "fulfilled" && r.value?.order?.id) {
              syncedMap.set(String(r.value.order.id), r.value.order);
            }
          });
        }
        if (syncedMap.size > 0) {
          sliced = sliced.map((o: any) => (o?.id && syncedMap.has(String(o.id)) ? syncedMap.get(String(o.id)) : o));
        }
      }

      res.json(sliced);
    } catch (e: any) {
      res.json(serverCache.latestOrders.slice(0, 50));
    }
  });

  app.all("/api/admin/user-orders", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    const targetUid = String(req.query?.userId || req.body?.userId || "").trim();
    const targetEmail = String(req.query?.email || req.body?.email || "").trim().toLowerCase();

    if (!targetUid && !targetEmail) {
      return res.status(400).json({ success: false, error: "Missing userId or email" });
    }

    try {
      const client = getTursoClient();
      const matchingOrders: any[] = [];
      const seenOrderIds = new Set<string>();

      // 1. Fetch from Turso smm_documents collection = 'orders' using indexed user filters
      if (client) {
        const docSubQ: string[] = [];
        const docArgs: any[] = [];
        if (targetUid) {
          docSubQ.push(`SELECT id, data FROM smm_documents WHERE collection = 'orders' AND json_extract(data, '$.userId') = ?`);
          docArgs.push(targetUid);
        }
        if (targetEmail) {
          docSubQ.push(`SELECT id, data FROM smm_documents WHERE collection = 'orders' AND lower(json_extract(data, '$.userEmail')) = ?`);
          docArgs.push(targetEmail);
        }
        const result = docSubQ.length > 0
          ? await client.execute({ sql: `${docSubQ.join(" UNION ")} LIMIT 250;`, args: docArgs }).catch(() => null)
          : null;
        if (result?.rows) {
          for (const r of result.rows) {
            try {
              const ord = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
              if (!ord) continue;
              const oId = String(ord.id || r.id);
              if (!seenOrderIds.has(oId)) {
                seenOrderIds.add(oId);
                matchingOrders.push({ id: oId, ...ord });
              }
            } catch (e) {}
          }
        }
      }

      // 2. Also check in-memory cache & user doc in Turso
      if (targetUid) {
        const uDoc = await getTursoDoc("users", targetUid);
        if (uDoc && Array.isArray(uDoc.latestOrders)) {
          for (const ord of uDoc.latestOrders) {
            if (ord && ord.id && !seenOrderIds.has(ord.id)) {
              seenOrderIds.add(ord.id);
              matchingOrders.push(ord);
            }
          }
        }
      }

      // 3. Check serverCache.latestOrders
      if (Array.isArray(serverCache.latestOrders)) {
        for (const ord of serverCache.latestOrders) {
          if (!ord) continue;
          const oUid = String(ord.userId || ord.user_id || "").trim();
          const oEmail = String(ord.userEmail || ord.user_email || "").trim().toLowerCase();
          const oId = String(ord.id || ord.orderId);
          if ((targetUid && oUid === targetUid) || (targetEmail && oEmail && oEmail === targetEmail)) {
            if (!seenOrderIds.has(oId)) {
              seenOrderIds.add(oId);
              matchingOrders.push(ord);
            }
          }
        }
      }

      // Auto-sync any pending/processing/in-progress or unrefunded orders with providerOrderId & merge in-place
      const thirtyDaysAgoUod = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const adminPendingOrdersToSync = matchingOrders.filter((o: any) => {
        const st = String(o.status || "").toLowerCase();
        const pId = String(o.providerOrderId || o.provider_order_id || "").trim();
        const needsSync = (st === "pending" || st === "processing" || st === "in progress") && pId && !["pending", "n/a", "success", "sent_no_id"].includes(pId.toLowerCase());
        const needsRefund = ["canceled", "cancelled", "refunded", "partial"].includes(st) && !o.balanceRefunded && Number(o.totalPrice || o.total_price || o.charge || 0) > 0 && new Date(o.createdAt || o.created_at || 0).getTime() > thirtyDaysAgoUod;
        return needsSync || needsRefund;
      }).slice(0, 25);
      if (adminPendingOrdersToSync.length > 0) {
        const syncedUodMap = new Map<string, any>();
        for (let i = 0; i < adminPendingOrdersToSync.length; i += 5) {
          const chunk = adminPendingOrdersToSync.slice(i, i + 5);
          const syncResChunk = await Promise.allSettled(chunk.map((o: any) => syncOrderStatusServer(String(o.id || o.orderId), req.headers.authorization as string)));
          syncResChunk.forEach((r) => {
            if (r.status === "fulfilled" && r.value?.order?.id) {
              syncedUodMap.set(String(r.value.order.id), r.value.order);
            }
          });
        }
        if (syncedUodMap.size > 0) {
          for (let i = 0; i < matchingOrders.length; i++) {
            const mId = String(matchingOrders[i]?.id || "");
            if (mId && syncedUodMap.has(mId)) {
              matchingOrders[i] = syncedUodMap.get(mId);
            }
          }
        }
      }

      // 4. Sort chronologically
      matchingOrders.sort((a, b) => {
        const timeA = new Date(a.createdAt || a.created_at || a.updatedAt || 0).getTime();
        const timeB = new Date(b.createdAt || b.created_at || b.updatedAt || 0).getTime();
        return timeA - timeB;
      });

      // 5. Ensure walletBalanceAfter is present
      let userCurrentBalance = 0;
      if (targetUid) {
        const uDoc = await getTursoDoc("users", targetUid);
        userCurrentBalance = Number(uDoc?.balance || 0);
      } else if (targetEmail) {
        try {
          if (client) {
            const [uSqlRes, uDocRes] = await Promise.all([
              client.execute({ sql: "SELECT balance, data FROM smm_users WHERE lower(email) = ? LIMIT 1;", args: [targetEmail] }).catch(() => null),
              client.execute({ sql: "SELECT data FROM smm_documents WHERE collection = 'users' AND lower(json_extract(data, '$.email')) = ? LIMIT 1;", args: [targetEmail] }).catch(() => null)
            ]);
            if (uSqlRes?.rows?.[0]) {
              const row = uSqlRes.rows[0];
              const u = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
              userCurrentBalance = Number(row.balance ?? u?.balance ?? 0);
            } else if (uDocRes?.rows?.[0]) {
              const u = typeof uDocRes.rows[0].data === "string" ? JSON.parse(uDocRes.rows[0].data) : uDocRes.rows[0].data;
              userCurrentBalance = Number(u?.balance ?? 0);
            }
          }
        } catch (e) {}
      }

      let runningBal = userCurrentBalance;
      for (let i = matchingOrders.length - 1; i >= 0; i--) {
        const ord = matchingOrders[i];
        const charge = Number(ord.totalPrice || ord.charge || ord.amount || 0);
        if (ord.walletBalanceAfter !== undefined && ord.walletBalanceAfter !== null) {
          ord.walletBalanceAfter = Number(ord.walletBalanceAfter);
          runningBal = ord.walletBalanceAfter;
        } else if (ord.newBalance !== undefined && ord.newBalance !== null) {
          ord.walletBalanceAfter = Number(ord.newBalance);
          runningBal = ord.walletBalanceAfter;
        } else {
          ord.walletBalanceAfter = Number(runningBal.toFixed(2));
          runningBal = Number((runningBal + charge).toFixed(2));
        }
      }

      matchingOrders.reverse();

      res.json({
        success: true,
        count: matchingOrders.length,
        orders: matchingOrders
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message, orders: [] });
    }
  });

  app.post("/api/admin/search-user", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    const query = String(req.body.query || req.body.email || "").trim();
    
    try {
      const userMap = new Map<string, any>();
      const emailToCanonicalUid = new Map<string, string>();

      const addOrMergeUser = (rawUser: any, fallbackId?: string) => {
        if (!rawUser) return;
        const d = typeof rawUser.data === "function" ? rawUser.data() : (rawUser.data || rawUser);
        let uid = String(d.uid || d.id || rawUser.id || fallbackId || "").trim();
        let email = String(d.email || d.userEmail || "").trim().toLowerCase();

        // Extract email from nested arrays if top-level was blank
        if (!email && Array.isArray(d.latestOrders)) {
          for (const o of d.latestOrders) {
            if (o?.userEmail) { email = String(o.userEmail).trim().toLowerCase(); break; }
          }
        }
        if (!email && Array.isArray(d.latestDeposits)) {
          for (const dep of d.latestDeposits) {
            if (dep?.userEmail) { email = String(dep.userEmail).trim().toLowerCase(); break; }
          }
        }

        // Determine canonical UID (prefer real non-email UID over email string)
        let canonicalId = uid;
        if (canonicalId && !canonicalId.includes("@") && email) {
          emailToCanonicalUid.set(email, canonicalId);
        } else if (canonicalId.includes("@") && email && emailToCanonicalUid.has(email)) {
          canonicalId = emailToCanonicalUid.get(email)!;
        } else if (email && emailToCanonicalUid.has(email)) {
          canonicalId = emailToCanonicalUid.get(email)!;
        }

        if (!canonicalId) canonicalId = email || fallbackId || `user_${Date.now()}`;

        const isAdminUser = isAdminIdentity(email, canonicalId);
        const forcedRole = isAdminUser ? "admin" : "student";

        const existing = userMap.get(canonicalId);
        if (existing) {
          const exBal = Number(existing.balance ?? existing.walletBalance ?? 0);
          const inBal = d.balance !== undefined ? Number(d.balance) : (d.walletBalance !== undefined ? Number(d.walletBalance) : exBal);
          const bestBal = !isNaN(inBal) ? inBal : exBal;
          userMap.set(canonicalId, {
            ...existing,
            ...d,
            id: canonicalId,
            uid: canonicalId,
            email: email || existing.email,
            balance: bestBal,
            role: forcedRole
          });
        } else {
          userMap.set(canonicalId, {
            ...d,
            id: canonicalId,
            uid: canonicalId,
            email: email || (uid.includes("@") ? uid : ""),
            role: forcedRole
          });
        }
      };

      // 1. Gather users from in-memory cache
      if (serverCache.users && serverCache.users.size > 0) {
        serverCache.users.forEach((u: any, id: string) => {
          addOrMergeUser(u, id);
        });
      }

      // 1.2 Gather all users directly from Turso SQL Database
      try {
        const client = getTursoClient();
        if (client) {
          const res = await client.execute("SELECT id, email, role, balance, data FROM smm_users;");
          if (res && res.rows) {
            for (const r of res.rows) {
              const uId = String(r.id || "");
              const uEmail = String(r.email || "");
              let parsed: any = {};
              if (typeof r.data === "string") {
                try { parsed = JSON.parse(r.data); } catch (e) {}
              }
              const isAdm = isAdminIdentity(uEmail, uId);
              const userData = {
                ...parsed,
                id: uId,
                uid: uId,
                email: uEmail || parsed.email || parsed.userEmail,
                userEmail: uEmail || parsed.email || parsed.userEmail,
                balance: Number(r.balance ?? parsed.balance ?? 0),
                role: isAdm ? "admin" : "student"
              };
              addOrMergeUser(userData, uId);
              serverCache.users.set(uId, { data: userData, time: Date.now() });
            }
          }
        }
      } catch (tursoUserErr: any) {
        console.warn("[SEARCH-USERS-TURSO] Error:", tursoUserErr.message);
      }

      // 1.3 Ensure known users are ALWAYS present and properly attributed
      const KNOWN_USERS_REGISTRY: Record<string, { email: string; name?: string }> = {
        "c4w6bjFk9leTy9SR2ijM0YyJVfx1": { email: "mtasvir375@gmail.com", name: "Tasvir (Admin)" },
        "5LRJPrkW5vVimfCFKGbzTKhXtji2": { email: "mdsarfarajalam727712@gmail.com", name: "Sarfaraj Alam" },
        "UlsK3PLAGHdiSZAhx58Cb23FXLq2": { email: "mdtasvir888@gmail.com", name: "Tasvir" },
        "w1VAF0MJoYducsSTQtMRW907OBX2": { email: "mdsaudalam621@gmail.com", name: "Md Saud Alam (Admin)" },
        "evVy5BL2BQXHZT2v7xcmTM1zRJe2": { email: "tachunique621@gmail.com", name: "tachunique621" }
      };
      for (const [kUid, kInfo] of Object.entries(KNOWN_USERS_REGISTRY)) {
        if (!userMap.has(kUid)) {
          addOrMergeUser({
            id: kUid,
            uid: kUid,
            email: kInfo.email,
            userEmail: kInfo.email,
            displayName: kInfo.name || kInfo.email.split("@")[0],
            role: isAdminIdentity(kInfo.email, kUid) ? "admin" : "user",
            balance: 0
          }, kUid);
        } else {
          const ex = userMap.get(kUid);
          ex.email = kInfo.email;
          ex.userEmail = kInfo.email;
          if (!ex.displayName || ex.displayName === "User") ex.displayName = kInfo.name;
        }
      }

      // 3. Fallback Auth lookup for direct email search if not found
      const searchLower = query.toLowerCase();
      if (searchLower && searchLower.includes("@")) {
        const found = Array.from(userMap.values()).some((u: any) => 
          String(u.email || "").toLowerCase() === searchLower
        );
        if (!found && admin && admin.auth) {
          try {
            const userRec = await admin.auth().getUserByEmail(searchLower);
            if (userRec) {
              const userData = {
                id: userRec.uid,
                uid: userRec.uid,
                email: userRec.email,
                displayName: userRec.displayName || userRec.email?.split("@")[0] || "User",
                photoURL: userRec.photoURL || "",
                balance: 0,
                role: "student"
              };
              addOrMergeUser(userData, userRec.uid);
              serverCache.users.set(userRec.uid, { data: userData, time: Date.now() });
              if (fdb) {
                fdb.collection("users").doc(userRec.uid).set(userData, { merge: true }).catch(() => {});
              }
            }
          } catch (authErr: any) {
            // Ignore not found
          }
        }
      }

      // 3.5 Enrich all users with missing emails from latestOrders or latestDeposits
      userMap.forEach((uData) => {
        let email = String(uData.email || uData.userEmail || "").trim();
        if (!email && Array.isArray(uData.latestOrders)) {
          for (const o of uData.latestOrders) {
            if (o?.userEmail) { email = String(o.userEmail).trim(); break; }
          }
        }
        if (!email && Array.isArray(uData.latestDeposits)) {
          for (const dep of uData.latestDeposits) {
            if (dep?.userEmail) { email = String(dep.userEmail).trim(); break; }
          }
        }
        if (email) {
          uData.email = email;
          if (!uData.displayName || uData.displayName === "User") {
            uData.displayName = email.split("@")[0];
          }
        }
      });

      // 4. Filter users based on query
      let allFoundUsers = Array.from(userMap.values());
      if (searchLower) {
        allFoundUsers = allFoundUsers.filter((u: any) => {
          const uEmail = String(u.email || u.userEmail || "").toLowerCase();
          const uName = String(u.displayName || "").toLowerCase();
          const uId = String(u.id || u.uid || "").toLowerCase();
          return uEmail.includes(searchLower) || uName.includes(searchLower) || uId.includes(searchLower);
        });
      }

      // 5. Compute balances and sort (highest balance and active users first)
      const results = allFoundUsers.map((uData: any) => {
        const uid = uData.id || uData.uid;
        let bal = Number(uData.balance ?? uData.walletBalance ?? 0);

        // Check if balance can be verified/restored from approved deposits
        let totalApproved = 0;
        serverCache.deposits.forEach((dep: any) => {
          const d = dep?.data || dep;
          if ((d.userId === uid || d.user_id === uid) && d.status === "approved") {
            totalApproved += Number(d.amount || 0);
          }
        });
        let totalOrders = 0;
        serverCache.orders.forEach((ord: any) => {
          const o = ord?.data || ord;
          if ((o.userId === uid || o.user_id === uid) && o.status !== "Failed" && o.status !== "Cancelled") {
            totalOrders += Number(o.totalPrice || o.total_price || 0);
          }
        });

        if (bal === 0 && totalApproved > 0) {
          bal = Math.max(0, Number((totalApproved - totalOrders).toFixed(2)));
        }

        return {
          ...uData,
          id: uid,
          uid: uid,
          balance: bal
        };
      });

      results.sort((a: any, b: any) => {
        const balA = Number(a.balance || 0);
        const balB = Number(b.balance || 0);
        if (balB !== balA) return balB - balA;
        const timeA = new Date(a.updatedAt || a.lastOrderedAt || a.lastDepositedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.lastOrderedAt || b.lastDepositedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });

      // Strict uniqueness filter to guarantee NO duplicate user entries ever
      const seenUids = new Set<string>();
      const seenEmails = new Set<string>();
      const uniqueResults: any[] = [];
      for (const u of results) {
        const uid = String(u.id || u.uid || "").trim();
        const email = String(u.email || u.userEmail || "").trim().toLowerCase();
        if (uid && seenUids.has(uid)) continue;
        if (email && seenEmails.has(email)) continue;
        if (uid) seenUids.add(uid);
        if (email) seenEmails.add(email);
        uniqueResults.push(u);
      }

      console.log(`[SEARCH-USERS] Query "${query}" returned ${uniqueResults.length} unique users`);
      return res.json({
        success: true,
        users: uniqueResults.slice(0, 50),
        user: uniqueResults.length > 0 ? uniqueResults[0] : null
      });
    } catch (e: any) {
      console.error("[SEARCH-USERS] Global error:", e);
      return res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/admin/block-user", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { userId, isBlocked } = req.body || {};
      if (!userId) return res.status(400).json({ success: false, error: "Missing userId" });

      const userDoc = await getDocSafe("users", userId);
      const currentData = userDoc?.exists ? (userDoc.data() || {}) : {};
      if (isBlocked && isAdminIdentity(currentData.email || currentData.userEmail, userId)) {
        return res.status(400).json({ success: false, error: "Cannot block an authorized admin account." });
      }
      const updatedData = {
        ...currentData,
        isBlocked: !!isBlocked,
        blocked: !!isBlocked,
        updatedAt: new Date().toISOString()
      };

      await setDocSafe("users", userId, updatedData);
      setLocalDoc("users", userId, updatedData);
      tursoSetDoc("users", userId, updatedData).catch(() => {});
      if (serverCache.users.has(userId)) {
        const cached = serverCache.users.get(userId);
        serverCache.users.set(userId, { data: updatedData, time: Date.now() });
      }
      savePersistentCache();

      return res.json({ success: true, isBlocked: !!isBlocked });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  app.get("/api/admin/seo-signups", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Access Denied" });
      }
      const client = getTursoClient();
      const matched: any[] = [];
      if (client) {
        try {
          const rs = await client.execute({
            sql: `SELECT id, email, balance, data, updated_at FROM smm_users WHERE json_extract(data, '$.signupSourceSlug') IS NOT NULL ORDER BY updated_at DESC LIMIT 50;`,
            args: []
          });
          for (const r of rs.rows || []) {
            let d: any = {};
            if (typeof r.data === "string") { try { d = JSON.parse(r.data); } catch {} }
            matched.push({
              id: r.id,
              uid: r.id,
              email: r.email || d.email || "",
              displayName: d.displayName || "",
              balance: Number(r.balance ?? d.balance ?? 0),
              signupSourceSlug: d.signupSourceSlug,
              signupSourceTitle: d.signupSourceTitle || d.signupSourceSlug,
              signupSourceCategory: d.signupSourceCategory || "",
              signupReferrer: d.signupReferrer || "direct",
              createdAt: d.createdAt || r.updated_at
            });
          }
        } catch (e: any) {
          console.warn("[SEO-SIGNUPS-ERR]", e?.message);
        }
      }
      return res.json({ success: true, users: matched });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  app.get("/api/admin/all-deposits", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const limitCount = Math.min(Number(req.query.limit) || 100, 100);
      const forceRefresh = req.query.force === "true";

      const depositMap = new Map<string, any>();

      // 1. Collect from memory cache
      if (serverCache.deposits.size > 0) {
        for (const [key, val] of serverCache.deposits.entries()) {
          const item = val?.data || val;
          if (item) {
            const id = item.id || key;
            depositMap.set(id, { ...item, id });
          }
        }
      }

      // 2. Fetch fresh from Turso database (smm_deposits)
      try {
        const client = getTursoClient();
        if (client) {
          const res = await client.execute({
            sql: `SELECT * FROM smm_deposits ORDER BY created_at DESC LIMIT ?;`,
            args: [limitCount]
          });
          for (const row of res.rows) {
            try {
              const parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
              const dId = String(row.id || "");
              const data = { id: dId, userId: String(row.user_id || ""), amount: Number(row.amount || 0), status: String(row.status || ""), utr: String(row.transaction_id || ""), ...parsed };
              depositMap.set(dId, data);
              serverCache.deposits.set(dId, { data, time: Date.now() });
            } catch (e) {}
          }
          savePersistentCache();
        }
      } catch (e: any) {
        console.warn("[ADMIN-ALL-DEPOSITS-TURSO-ERR]", e.message);
      }

      // 3. If still empty, use REST fallback
      if (depositMap.size === 0) {
        try {
          const targetProject = getTargetProject();
          const url = `https://firestore.googleapis.com/v1/projects/${targetProject}/databases/${dbId}/documents/deposits?key=${apiKey}&pageSize=${limitCount}`;
          const resRest = await axios.get(url, { timeout: 10000 });
          if (resRest.data && resRest.data.documents) {
            resRest.data.documents.forEach((doc: any) => {
              const id = doc.name.split("/").pop();
              const data = { id, ...unwrapRestFields(doc.fields || {}) };
              depositMap.set(id, data);
              serverCache.deposits.set(id, { data, time: Date.now() });
            });
            savePersistentCache();
          }
        } catch (rErr: any) {
          console.warn("[ADMIN-ALL-DEPOSITS-REST-ERR]", rErr.message);
        }
      }

      const allList = Array.from(depositMap.values());

      // Sort: Pending first, then newest createdAt first
      allList.sort((a: any, b: any) => {
        const aPending = (a.status || "").toLowerCase() === "pending" ? 1 : 0;
        const bPending = (b.status || "").toLowerCase() === "pending" ? 1 : 0;
        if (aPending !== bPending) return bPending - aPending;

        const aTime = new Date(a.createdAt || a.timestamp || 0).getTime();
        const bTime = new Date(b.createdAt || b.timestamp || 0).getTime();
        return bTime - aTime;
      });

      console.log(`[API-ALL-DEPOSITS] Returning ${allList.length} deposits (Pending: ${allList.filter(d => (d.status || '').toLowerCase() === 'pending').length})`);
      return res.json(allList.slice(0, limitCount));
    } catch (err: any) {
      console.error("[ALL-DEPOSITS-ERR]", err.message);
      const cached = Array.from(serverCache.deposits.entries()).map(([k, d]) => {
        const item = d?.data || d;
        return { id: item?.id || k, ...item };
      });
      return res.json(cached.slice(0, 50));
    }
  });

  // User Deposit History Endpoint
  app.get("/api/user/deposits", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const reqUid = String(req.query.userId || "").trim();
      if (!authUser.isAdmin && reqUid && reqUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot view another user's deposits." });
      }
      const targetUid = authUser.isAdmin ? (reqUid || authUser.uid) : authUser.uid;
      const targetEmail = authUser.isAdmin
        ? String(req.query.email || authUser.email || "").trim().toLowerCase()
        : authUser.email;

      if (!targetUid && !targetEmail) {
        return res.status(400).json({ success: false, error: "User ID or email is required" });
      }

      const depositMap = new Map<string, any>();

      // Check User Profile document latestDeposits first (0 extra queries if cached)
      if (targetUid) {
        try {
          const uDoc = await getDocSafe("users", targetUid);
          const uData = uDoc?.data ? uDoc.data() : uDoc;
          if (uData && Array.isArray(uData.latestDeposits)) {
            for (const d of uData.latestDeposits) {
              if (d && d.id) depositMap.set(d.id, d);
            }
          }
        } catch (uErr) {}
      }

      // 1. From server memory cache
      for (const [key, val] of serverCache.deposits.entries()) {
        const item = val?.data || val;
        if (!item) continue;
        const uUid = String(item.userId || item.user_id || "").trim();
        const uEmail = String(item.userEmail || item.user_email || "").trim().toLowerCase();
        if ((targetUid && uUid === targetUid) || (targetEmail && uEmail && uEmail === targetEmail)) {
          depositMap.set(item.id || key, { ...item, id: item.id || key });
        }
      }

      // 2. From payment intents (completed)
      for (const intent of getAllPaymentIntents()) {
        if (!intent || intent.status !== "completed") continue;
        const uUid = String(intent.userId || "").trim();
        const uEmail = String(intent.userEmail || "").trim().toLowerCase();
        if ((targetUid && uUid === targetUid) || (targetEmail && uEmail && uEmail === targetEmail)) {
          const depId = `intent_${intent.intentId}`;
          if (!depositMap.has(depId)) {
            depositMap.set(depId, {
              id: depId,
              userId: intent.userId,
              userEmail: intent.userEmail,
              amount: intent.amount,
              status: "approved",
              utr: intent.utr || intent.orderRef,
              orderRef: intent.orderRef,
              method: "Instant UPI QR",
              gateway: intent.senderBank || "Instant QR",
              createdAt: new Date(intent.completedAt || intent.createdAt).toISOString()
            });
          }
        }
      }

      // 3. From Turso database (smm_deposits)
      try {
        const client = getTursoClient();
        if (client) {
          const res = await client.execute({
            sql: `SELECT * FROM smm_deposits WHERE user_id = ? ORDER BY created_at DESC LIMIT 50;`,
            args: [targetUid]
          });
          for (const row of res.rows) {
            try {
              const parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
              const dId = String(row.id || "");
              const item = { id: dId, userId: String(row.user_id || ""), amount: Number(row.amount || 0), status: String(row.status || ""), utr: String(row.transaction_id || ""), ...parsed };
              depositMap.set(dId, item);
            } catch (e) {}
          }
        }
      } catch (e) {}

      const deposits = Array.from(depositMap.values()).sort((a, b) => {
        const timeA = new Date(a.createdAt || a.timestamp || 0).getTime();
        const timeB = new Date(b.createdAt || b.timestamp || 0).getTime();
        return timeB - timeA;
      });

      return res.status(200).json({ success: true, deposits: deposits.slice(0, 10) });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // ==========================================
  // TELEGRAM BOT & LOCAL BANK ALERTS ENDPOINTS
  // (0 Firestore Reads - Local Disk Persistence)
  // ==========================================

  // 1. Get Telegram Bot Config & Status
  app.get(["/api/admin/telegram-config", "/api/telegram-config"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const status = getTelegramStatus();
      return res.json({ success: true, ...status });
    } catch (err: any) {
      console.error("[GET-TELEGRAM-CONFIG-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. Save Telegram Bot Config & Start/Stop Polling
  app.post(["/api/admin/telegram-config", "/api/telegram-config"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { botToken, chatId, upiId, payeeName, action } = req.body || {};

      if (botToken !== undefined || chatId !== undefined || upiId !== undefined || payeeName !== undefined) {
        const cleanTok = botToken !== undefined ? String(botToken).replace(/\s+/g, "").trim() : "";
        const cleanChat = chatId !== undefined ? String(chatId).trim() : "";
        const updateObj: any = {};
        if (cleanTok && !cleanTok.includes("***") && cleanTok.length >= 35) {
          updateObj.botToken = cleanTok;
        }
        if (chatId !== undefined && cleanChat !== "" && !cleanChat.includes("***")) {
          updateObj.chatId = cleanChat;
        }
        if (upiId !== undefined && String(upiId).trim().length > 0) {
          updateObj.upiId = String(upiId).trim();
        }
        if (payeeName !== undefined && String(payeeName).trim().length > 0) {
          updateObj.payeeName = String(payeeName).trim();
        }
        if (Object.keys(updateObj).length > 0) {
          const fullCfg = saveTelegramConfig(updateObj);

          // Sync merged full config with Turso settings/payment & settings/telegram_bot for permanent persistence across restarts
          try {
            const paymentDocUpdate: any = {};
            if (updateObj.upiId) paymentDocUpdate.upiId = updateObj.upiId;
            if (updateObj.payeeName) paymentDocUpdate.merchantName = updateObj.payeeName;
            if (updateObj.botToken) paymentDocUpdate.telegramBotToken = updateObj.botToken;
            if (updateObj.chatId) paymentDocUpdate.telegramChatId = updateObj.chatId;

            if (Object.keys(paymentDocUpdate).length > 0) {
              await setDocSafe("settings", "payment", paymentDocUpdate);
              if (serverCache.settings?.data) {
                serverCache.settings.data = { ...serverCache.settings.data, ...paymentDocUpdate };
              }
            }
            await setDocSafe("settings", "telegram_bot", fullCfg);
            savePersistentCache();
          } catch (dbErr: any) {
            console.warn("[TELEGRAM-CONFIG-DB-WARN]", dbErr.message);
          }
        }
      }

      if (action === "start") {
        const startRes = await startTelegramPolling();
        if (!startRes.success) {
          return res.status(400).json({ success: false, error: startRes.message, status: getTelegramStatus() });
        }
        return res.json({ success: true, message: startRes.message, status: getTelegramStatus() });
      } else if (action === "stop") {
        const stopRes = stopTelegramPolling();
        return res.json({ success: true, message: stopRes.message, status: getTelegramStatus() });
      } else if (action === "set_webhook") {
        const host = req.get("host") || "localhost:3000";
        const proto = req.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
        const defaultWebhook = `https://${host}/api/telegram-webhook`;
        const webhookUrl = req.body?.webhookUrl || defaultWebhook;
        const setRes = await setTelegramWebhook(webhookUrl, req.body?.botToken);
        if (!setRes.success) {
          return res.status(400).json({ success: false, error: setRes.message, status: getTelegramStatus() });
        }
        return res.json({ success: true, message: setRes.message, status: getTelegramStatus() });
      } else if (action === "delete_webhook") {
        const clearRes = await clearTelegramWebhook(req.body?.botToken);
        if (!clearRes.success) {
          return res.status(400).json({ success: false, error: clearRes.message, status: getTelegramStatus() });
        }
        // Restart polling now that webhook is cleared
        await startTelegramPolling();
        return res.json({ success: true, message: clearRes.message, status: getTelegramStatus() });
      } else if (action === "get_webhook_info") {
        const infoRes = await getTelegramWebhookInfo(req.body?.botToken);
        return res.json(infoRes);
      }

      return res.json({
        success: true,
        message: "Telegram configuration saved.",
        status: getTelegramStatus()
      });
    } catch (err: any) {
      console.error("[POST-TELEGRAM-CONFIG-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2b. Explicit Clear Webhook Endpoint (Fixes 409 Conflict)
  app.post(["/api/admin/clear-webhook", "/api/telegram-clear-webhook"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { token } = req.body || {};
      const clearRes = await clearTelegramWebhook(token);
      if (clearRes.success) {
        const startRes = await startTelegramPolling();
        return res.json({
          success: true,
          message: "Webhook deleted successfully and Telegram Bot polling reconnected!",
          status: getTelegramStatus()
        });
      }
      return res.status(400).json({ success: false, error: clearRes.message, status: getTelegramStatus() });
    } catch (err: any) {
      console.error("[CLEAR-WEBHOOK-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2c. Telegram Webhook Receiver (Push updates straight to database)
  app.post(["/api/telegram-webhook", "/api/admin/telegram-webhook"], async (req, res) => {
    try {
      let cfg = getTelegramConfig();
      if (!cfg.webhookSecret && !cfg.botToken) {
        await initTelegramBotService().catch(() => {});
        cfg = getTelegramConfig();
      }
      const expectedWebhookSecret = String(process.env.TELEGRAM_WEBHOOK_SECRET || cfg.webhookSecret || "").trim();
      const gotWebhookSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
      if (!expectedWebhookSecret || !safeTimingEqual(gotWebhookSecret, expectedWebhookSecret)) {
        return res.status(403).json({ ok: false, error: "Forbidden: Invalid webhook secret token" });
      }
      const msgObj = req.body?.message || req.body?.channel_post || req.body?.edited_message || req.body?.business_message;
      const incomingChatId = normalizeChatId(msgObj?.chat?.id);
      const rawAllowedChat = String(process.env.TELEGRAM_AUTHORIZED_CHAT_ID || cfg.chatId || "").trim();
      const allowedChatId = rawAllowedChat && !rawAllowedChat.includes("***") ? normalizeChatId(rawAllowedChat) : "";
      if (allowedChatId && incomingChatId && incomingChatId !== allowedChatId) {
        return res.json({ ok: true, ignored: "unauthorized_chat" });
      }
      const token = cfg.botToken;
      const result = await processTelegramUpdate(req.body, token);

      // If an alert was captured, check if any user was waiting in pending_user_utrs
      if (result.success && result.alert) {
        const cleanUtr = result.alert.utr;
        const amount = result.alert.amount;

        // Sync with gateway payments cache
        serverCache.received_gateway_payments.set(cleanUtr, {
          amount,
          provider: result.alert.senderBank || "telegram_bot",
          sender: "Telegram Bot",
          time: Date.now(),
          rawSms: result.alert.rawText,
          status: "available"
        });

        // Check if user was waiting
        const pendingUser = serverCache.pending_user_utrs.get(cleanUtr);
        if (pendingUser && (amount >= pendingUser.amount || Math.abs(amount - pendingUser.amount) <= 1)) {
          console.log(`[TELEGRAM-AUTO-MATCH] Auto-crediting waiting user ${pendingUser.userId} for UTR ${cleanUtr}`);
          try {
            await verifyAndCreditPayment({
              userId: pendingUser.userId,
              userEmail: pendingUser.userEmail,
              amount: pendingUser.amount,
              utr: cleanUtr
            });
            serverCache.pending_user_utrs.delete(cleanUtr);
            try { await deleteDocSafe("pending_user_utrs", cleanUtr); } catch (e) {}
          } catch (e: any) {
            console.error("[TELEGRAM-AUTO-MATCH-ERR]", e.message);
          }
        }
      }

      return res.json({ ok: true });
    } catch (err: any) {
      console.error("[TELEGRAM-WEBHOOK-RECEIVE-ERR]", err.message);
      return res.json({ ok: true }); // Always return 200 OK to Telegram so it doesn't retry
    }
  });

  // 2b. Direct Android SMS Forwarder Webhook (Automated Phone-to-Website Ingest)
  app.all(["/api/sms-forwarder", "/api/sms-webhook", "/api/forwarder"], async (req, res) => {
    try {
      const b = req.body || {};
      const q = req.query || {};

      // Fail-closed secret or admin authentication check
      const settingsSnap = await getDocSafe("settings", "payment");
      const paymentSettings = settingsSnap?.exists ? (settingsSnap.data() || {}) : (serverCache.settings?.data || {});
      const expectedSmsSecret = String(process.env.SMS_WEBHOOK_SECRET || paymentSettings.smsForwarderSecret || "").trim();
      const expectedAdminSecret = String(process.env.ADMIN_API_SECRET || "").trim();
      const suppliedSecret = String(
        req.headers["x-sms-secret"] ||
        req.headers["x-webhook-secret"] ||
        req.headers["x-secret-key"] ||
        b?.secret ||
        q?.secret ||
        ""
      ).trim();
      const isSecretValid =
        (expectedSmsSecret && safeTimingEqual(suppliedSecret, expectedSmsSecret)) ||
        (expectedAdminSecret && safeTimingEqual(suppliedSecret, expectedAdminSecret));
      const isAdminCaller = await isAuthorizedAdmin(req);
      if (!isSecretValid && !isAdminCaller) {
        return res.status(401).json({ success: false, error: "Unauthorized: Invalid or missing SMS webhook secret" });
      }

      // Flexible extraction across various SMS Forwarder app schemas
      let rawText = "";
      if (typeof b === "string") {
        rawText = b;
      } else if (typeof b === "object") {
        rawText = b.text || b.message || b.body || b.content || b.sms || b.msg || b.data || b.sms_body || b.smsContent || "";
      }
      if (!rawText && typeof q === "object") {
        rawText = (q.text || q.message || q.body || q.content || q.sms || q.msg || q.sms_body || "") as string;
      }
      if (!rawText && (req as any).rawBody) {
        rawText = (req as any).rawBody;
      }

      const sender = (b.from || b.sender || b.number || b.phone || b.title || q.from || q.sender || "SMS Forwarder App") as string;

      console.log(`[SMS-FORWARDER-INCOMING] Received from: ${sender} | Text: ${rawText.slice(0, 80)}...`);

      if (!rawText || typeof rawText !== "string" || rawText.trim().length === 0) {
        return res.status(400).json({
          success: false,
          error: "Empty SMS text received. Please send SMS text in 'text', 'message', or 'body' field."
        });
      }

      const parsed = parseBankSmsFromService(rawText, sender);
      if (!parsed.isValid || !parsed.utr || parsed.amount <= 0) {
        console.warn(`[SMS-FORWARDER-PARSE-FAIL] Reason: ${parsed.reason || "Invalid UTR/Amount"} for: ${rawText.slice(0, 80)}`);
        recordIncomingMessage({
          sender: sender || "SMS Forwarder Webhook",
          chatId: "Direct Webhook",
          text: rawText,
          parsed: false,
          reason: parsed.reason || "No valid 12-digit UTR and amount found in SMS"
        });
        return res.json({
          success: true,
          captured: false,
          reason: parsed.reason || "No valid 12-digit UTR and amount found in SMS",
          receivedText: rawText.slice(0, 100)
        });
      }

      const cleanUtr = parsed.utr;
      const amount = parsed.amount;

      // Record in Live Ingestion Feed
      recordIncomingMessage({
        sender: sender || "SMS Forwarder Webhook",
        chatId: "Direct Webhook",
        text: rawText,
        parsed: true,
        utr: cleanUtr,
        amount,
        bank: parsed.bank,
        reason: `Direct Webhook: Captured ₹${amount} (UTR: ${cleanUtr})`
      });

      const result = await addBankAlert({
        utr: cleanUtr,
        amount: amount,
        senderBank: parsed.bank,
        rawText: rawText
      });

      // 1. Also register in received_gateway_payments for instant verification
      serverCache.received_gateway_payments.set(cleanUtr, {
        amount,
        provider: "sms_forwarder",
        sender,
        time: Date.now(),
        rawSms: rawText,
        status: "available"
      });

      // 2. Also record in sms_forwarder_logs
      const logEntry = {
        id: `sms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toISOString(),
        sender,
        rawText,
        isCredit: true,
        amount,
        utr: cleanUtr,
        valid: true,
        status: "available"
      };
      serverCache.sms_forwarder_logs.unshift(logEntry);
      if (serverCache.sms_forwarder_logs.length > 200) serverCache.sms_forwarder_logs.pop();
      savePersistentCache();

      // 3. Save to Firestore sms_forwarder_pool
      try {
        await setDocSafe("sms_forwarder_pool", cleanUtr, {
          utr: cleanUtr,
          amount,
          sender,
          rawSms: rawText,
          timestamp: new Date().toISOString(),
          status: "available"
        });
      } catch (e) {}

      // 4. Auto-reconcile with active 12-digit QR code payment intents instantly
      try {
        await reconcilePendingIntentsWithAlerts();
      } catch (e: any) {
        console.warn("[SMS-FORWARDER-RECONCILE-WARN]", e.message);
      }

      if (result.success && result.alert) {
        // Auto-match if user has pending UTR claim
        const pendingUser = serverCache.pending_user_utrs.get(cleanUtr);
        if (pendingUser && (amount >= pendingUser.amount || Math.abs(amount - pendingUser.amount) <= 1)) {
          console.log(`[SMS-FORWARDER-AUTO-MATCH] Auto-crediting waiting user ${pendingUser.userId} for UTR ${cleanUtr}`);
          try {
            await verifyAndCreditPayment({
              userId: pendingUser.userId,
              userEmail: pendingUser.userEmail,
              amount: pendingUser.amount,
              utr: cleanUtr
            });
            serverCache.pending_user_utrs.delete(cleanUtr);
            try { await deleteDocSafe("pending_user_utrs", cleanUtr); } catch (e) {}
          } catch (e: any) {
            console.error("[SMS-FORWARDER-AUTO-MATCH-ERR]", e.message);
          }
        }
      }

      return res.json({
        success: true,
        captured: result.success,
        duplicate: result.duplicate || false,
        message: result.success
          ? `Captured ₹${parsed.amount} with UTR ${parsed.utr} (${parsed.bank})`
          : "Alert already recorded previously",
        alert: result.alert
      });
    } catch (err: any) {
      console.error("[SMS-FORWARDER-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Get raw SMS Forwarder logs for Admin
  app.get(["/api/admin/sms-forwarder-logs", "/api/sms-forwarder-logs"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      return res.json({
        success: true,
        logs: serverCache.sms_forwarder_logs || []
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2c. Telegram sendMessage Interceptor Proxy
  app.post(["/bot:token/sendMessage", "/api/bot:token/sendMessage"], async (req, res) => {
    try {
      const token = String(req.params.token || "").trim();
      const cfg = getTelegramConfig();
      const configuredToken = String(cfg.botToken || "").trim();
      const tokenMatches = configuredToken && safeTimingEqual(token, configuredToken);
      const isAdminCaller = await isAuthorizedAdmin(req);
      if (!tokenMatches && !isAdminCaller) {
        return res.status(403).json({ ok: false, error: "Forbidden: Invalid bot token" });
      }
      const { text, chat_id } = req.body || {};
      const allowedChat = normalizeChatId(process.env.TELEGRAM_AUTHORIZED_CHAT_ID || cfg.chatId || "");
      if (allowedChat && chat_id !== undefined && normalizeChatId(chat_id) !== allowedChat) {
        return res.status(403).json({ ok: false, error: "Forbidden: Unauthorized chat_id" });
      }

      console.log(`[TELEGRAM-PROXY-SENDMESSAGE] Intercepted sendMessage for chat ${chat_id}: ${String(text || "").slice(0, 80)}...`);

      if (text && typeof text === "string") {
        const parsed = parseBankSmsFromService(text);
        if (parsed.isValid && parsed.utr && parsed.amount > 0) {
          console.log(`[TELEGRAM-PROXY-CAPTURE] Detected UTR ${parsed.utr}, Amount ₹${parsed.amount}`);
          await addBankAlert({
            utr: parsed.utr,
            amount: parsed.amount,
            senderBank: parsed.bank,
            rawText: text
          });

          // Check pending claim
          const cleanUtr = parsed.utr;
          const amount = parsed.amount;
          const pendingUser = serverCache.pending_user_utrs.get(cleanUtr);
          if (pendingUser && (amount >= pendingUser.amount || Math.abs(amount - pendingUser.amount) <= 1)) {
            try {
              await verifyAndCreditPayment({
                userId: pendingUser.userId,
                userEmail: pendingUser.userEmail,
                amount: pendingUser.amount,
                utr: cleanUtr
              });
              serverCache.pending_user_utrs.delete(cleanUtr);
              try { await deleteDocSafe("pending_user_utrs", cleanUtr); } catch (e) {}
            } catch (e: any) {
              console.error("[PROXY-AUTO-MATCH-ERR]", e.message);
            }
          }
        }
      }

      // Forward directly to Telegram API so Telegram also receives the message!
      try {
        const tgRes = await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, req.body, {
          headers: { "Content-Type": "application/json" },
          timeout: 10000
        });
        return res.json(tgRes.data);
      } catch (tgErr: any) {
        console.warn("[TELEGRAM-PROXY-UPSTREAM-WARN]", tgErr.response?.data || tgErr.message);
        return res.json({ ok: true, note: "Captured locally, upstream Telegram responded with error" });
      }
    } catch (err: any) {
      console.error("[TELEGRAM-PROXY-ERR]", err.message);
      return res.status(500).json({ ok: false, error: err.message });
    }
  });

  // ========================================================
  // ZERO-UTR AUTOMATIC PAYMENT GATEWAY & INTENT ENGINE
  // ========================================================

  // 1. Create Dynamic Payment Intent (Zero-Collision Amount & Unique Order Ref)
  app.post("/api/payments/create-intent", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { amount, userId: reqUserId, userEmail } = req.body || {};
      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || numAmount <= 0) {
        return res.status(400).json({ success: false, error: "Please enter a valid deposit amount." });
      }
      let paymentSettingsDoc: any = serverCache.settings?.data || null;
      if (!paymentSettingsDoc || (paymentSettingsDoc.minDepositAmount === undefined && paymentSettingsDoc.maxDepositAmount === undefined)) {
        paymentSettingsDoc = (await getTursoDoc("settings", "payment").catch(() => null)) || paymentSettingsDoc || {};
      }
      const minDeposit = Math.max(1, Number(paymentSettingsDoc?.minDepositAmount) || 1);
      const maxDeposit = Math.max(minDeposit, Number(paymentSettingsDoc?.maxDepositAmount) || 500000);
      if (numAmount < minDeposit) {
        return res.status(400).json({ success: false, error: `Minimum deposit amount is ₹${minDeposit}.` });
      }
      if (numAmount > maxDeposit) {
        return res.status(400).json({ success: false, error: `Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.` });
      }
      const requestedUid = String(reqUserId || authUser.uid).trim();
      if (!authUser.isAdmin && requestedUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot create payment intent for another user." });
      }
      const userId = authUser.isAdmin ? requestedUid : authUser.uid;
      const safeEmail = authUser.isAdmin ? String(userEmail || authUser.email || "") : authUser.email;

      const uDoc = (await getTursoDoc("users", userId)) || (await getDocSafe("users", userId).catch(() => null))?.data();
      if (uDoc?.isBlocked === true || uDoc?.blocked === true) {
        return res.status(403).json({ success: false, error: "Account is suspended." });
      }

      const cfg = getTelegramConfig();
      const upiId = (
        (cfg.upiId && cfg.upiId !== "paytmqr281005050101111956557626@paytm" ? cfg.upiId : "") ||
        (serverCache.settings?.data?.upiId && serverCache.settings.data.upiId !== "paytmqr281005050101111956557626@paytm" ? serverCache.settings.data.upiId : "") ||
        cfg.upiId ||
        serverCache.settings?.data?.upiId ||
        ""
      ).trim();
      const payeeName = (cfg.payeeName || serverCache.settings?.data?.merchantName || "Pyare SMM Panel").trim();

      const result = createPaymentIntent({
        baseAmount: numAmount,
        userId,
        userEmail: safeEmail,
        upiId,
        payeeName
      });

      if (!result.success || !result.intent) {
        return res.status(400).json({ success: false, error: result.error || "Failed to create payment intent." });
      }

      return res.json({
        success: true,
        intentId: result.intent.intentId,
        orderRef: result.intent.orderRef,
        baseAmount: result.intent.baseAmount,
        amount: result.intent.amount,
        upiId: result.intent.upiId,
        payeeName: result.intent.payeeName,
        upiLink: result.intent.upiLink,
        expiresAt: result.intent.expiresAt
      });
    } catch (err: any) {
      console.error("[CREATE-INTENT-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2. Check Intent Status (Polled by Frontend)
  app.get("/api/payments/check-intent/:intentId", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { intentId } = req.params;
      let intent = getPaymentIntent(intentId);
      if (!intent) {
        try {
          const doc = await getDocSafe("payment_intents", intentId);
          if (doc && (typeof (doc as any).exists === "function" ? (doc as any).exists() : Boolean((doc as any).exists))) {
            intent = doc.data() as any;
          }
        } catch {}
      }
      if (!intent) {
        return res.status(404).json({ success: false, error: "Payment intent not found or expired." });
      }
      if (!authUser.isAdmin && String(intent.userId || "").trim() !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot inspect another user's payment intent." });
      }

      if (intent.status !== "completed") {
        await reconcilePendingIntentsWithAlerts();
        intent = getPaymentIntent(intentId) || intent;
      }

      let userBalance: number | undefined;
      if (intent.status === "completed") {
        if ((intent as any).newBalance !== undefined) {
          userBalance = (intent as any).newBalance;
        } else {
          try {
            const uDoc = await getDocSafe("users", intent.userId);
            userBalance = uDoc?.data()?.balance;
          } catch (e) {}
        }
      }

      return res.json({
        success: true,
        status: intent.status,
        intentId: intent.intentId,
        orderRef: intent.orderRef,
        amount: intent.amount,
        baseAmount: intent.baseAmount,
        creditedAmount: intent.amount,
        utr: intent.utr,
        expiresAt: intent.expiresAt,
        completedAt: intent.completedAt,
        newBalance: userBalance
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2b. Admin Payment Intents Dashboard (List all 12-digit QR requests - 0 Firestore reads)
  app.get("/api/admin/payment-intents", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const allIntents = getAllPaymentIntents();
      const now = Date.now();

      // Sort newest first
      const sorted = [...allIntents].sort((a, b) => b.createdAt - a.createdAt);

      const stats = {
        total: sorted.length,
        pending: sorted.filter((i) => i.status === "pending" && i.expiresAt > now).length,
        completed: sorted.filter((i) => i.status === "completed").length,
        expired: sorted.filter((i) => i.status === "expired" || (i.status === "pending" && i.expiresAt <= now)).length,
        totalVolume: sorted
          .filter((i) => i.status === "completed")
          .reduce((sum, i) => sum + (i.amount || 0), 0)
      };

      return res.json({
        success: true,
        stats,
        intents: sorted.slice(0, 100) // return recent 100 intents
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2b-cleanup. Admin 1-Click Purge of Unverified/Unpaid Deposits & Unused QR Codes up to Current Time
  // Preserves 100% of verified/approved/completed/paid deposits and claimed_payments locks.
  app.post("/api/admin/cleanup-unverified-deposits", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const cutoffMs = Date.now();
      const SAFE_STATUSES = new Set(["approved", "completed", "success", "paid", "verified", "credited"]);

      const parseRecordTimeMs = (doc: any, fallbackIso?: any): number => {
        const candidates = [doc?.createdAt, doc?.created_at, doc?.timestamp, doc?.updatedAt, fallbackIso];
        for (const c of candidates) {
          if (c === undefined || c === null || c === "") continue;
          if (typeof c === "number" && Number.isFinite(c)) return c;
          const num = Number(c);
          if (Number.isFinite(num) && num > 1000000000000) return num;
          const parsed = new Date(String(c)).getTime();
          if (Number.isFinite(parsed) && parsed > 0) return parsed;
        }
        return 0;
      };

      const deleted = {
        paymentIntents: 0,
        deposits: 0,
        gatewayOrders: 0,
        pendingUtrs: 0,
        total: 0
      };
      const keptSafe = {
        deposits: 0,
        paymentIntents: 0
      };

      // 1. Clean in-memory + disk payment_intents.json (unpaid/expired/pending QR codes)
      const memIntentCleanup = cleanupUnverifiedPaymentIntents(cutoffMs);
      deleted.paymentIntents += memIntentCleanup.deletedCount;
      keptSafe.paymentIntents = memIntentCleanup.keptCount;
      for (const k of memIntentCleanup.deletedKeys) {
        deleteLocalDoc("payment_intents", k);
      }

      // 2. Clean in-memory serverCache.deposits & localDb deposits (strictly keep approved/completed/verified)
      for (const [depKey, depEntry] of Array.from(serverCache.deposits.entries())) {
        const item = depEntry?.data || depEntry;
        const st = String(item?.status || "").toLowerCase().trim();
        const isSafe = SAFE_STATUSES.has(st) || Boolean(item?.verifiedAt);
        const recMs = parseRecordTimeMs(item);
        if (!isSafe && (!recMs || recMs <= cutoffMs)) {
          serverCache.deposits.delete(depKey);
          deleteLocalDoc("deposits", depKey);
          deleted.deposits++;
        } else if (isSafe) {
          keptSafe.deposits++;
        }
      }
      for (const localDep of listLocalDocs("deposits", 5000)) {
        const id = String(localDep?.id || "");
        if (!id) continue;
        const st = String(localDep?.status || "").toLowerCase().trim();
        const isSafe = SAFE_STATUSES.has(st) || Boolean(localDep?.verifiedAt);
        const recMs = parseRecordTimeMs(localDep);
        if (!isSafe && (!recMs || recMs <= cutoffMs)) {
          deleteLocalDoc("deposits", id);
        }
      }

      // 3. Clean in-memory & localDb pending_user_utrs
      for (const [utrKey, utrVal] of Array.from(serverCache.pending_user_utrs.entries())) {
        const recMs = parseRecordTimeMs(utrVal);
        if (!recMs || recMs <= cutoffMs) {
          serverCache.pending_user_utrs.delete(utrKey);
          deleteLocalDoc("pending_user_utrs", utrKey);
          deleted.pendingUtrs++;
        }
      }
      for (const localPending of listLocalDocs("pending_user_utrs", 5000)) {
        const id = String(localPending?.id || localPending?.utr || "");
        if (id) deleteLocalDoc("pending_user_utrs", id);
      }

      // 4. Clean localDb gateway_orders (keep paid/completed/approved)
      for (const gw of listLocalDocs("gateway_orders", 5000)) {
        const id = String(gw?.id || "");
        if (!id) continue;
        const st = String(gw?.status || "").toLowerCase().trim();
        const isSafe = SAFE_STATUSES.has(st);
        const recMs = parseRecordTimeMs(gw);
        if (!isSafe && (!recMs || recMs <= cutoffMs)) {
          deleteLocalDoc("gateway_orders", id);
          deleted.gatewayOrders++;
        }
      }

      // 5. Clean Turso Cloud SQLite Database (smm_deposits + smm_documents)
      const client = getTursoClient();
      if (client) {
        const batchDeleteIds = async (sqlPrefix: string, ids: string[], extraArg?: string) => {
          for (let i = 0; i < ids.length; i += 80) {
            const chunk = ids.slice(i, i + 80);
            const placeholders = chunk.map(() => "?").join(",");
            await client.execute({
              sql: `${sqlPrefix} (${placeholders});`,
              args: extraArg ? [extraArg, ...chunk] : chunk
            });
          }
        };

        // 5a. Turso smm_deposits
        try {
          const depRows = await client.execute(`SELECT id, status, data, created_at FROM smm_deposits;`);
          const depIdsToDelete: string[] = [];
          let tursoKeptDeps = 0;
          for (const row of depRows.rows) {
            const rowId = String(row.id || "");
            if (!rowId) continue;
            let parsed: any = {};
            try {
              parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
            } catch {}
            const st = String(row.status || parsed?.status || "").toLowerCase().trim();
            const isSafe = SAFE_STATUSES.has(st) || Boolean(parsed?.verifiedAt);
            const recMs = parseRecordTimeMs(parsed, row.created_at);
            if (!isSafe && (!recMs || recMs <= cutoffMs)) {
              depIdsToDelete.push(rowId);
            } else if (isSafe) {
              tursoKeptDeps++;
            }
          }
          if (depIdsToDelete.length > 0) {
            await batchDeleteIds(`DELETE FROM smm_deposits WHERE id IN`, depIdsToDelete);
            for (const id of depIdsToDelete) {
              serverCache.deposits.delete(id);
              deleteLocalDoc("deposits", id);
            }
            deleted.deposits = Math.max(deleted.deposits, depIdsToDelete.length);
          }
          keptSafe.deposits = Math.max(keptSafe.deposits, tursoKeptDeps);
        } catch (e: any) {
          console.warn("[CLEANUP-TURSO-DEPOSITS-WARN]", e.message);
        }

        // 5b. Turso smm_documents for deposits, payment_intents, gateway_orders, pending_user_utrs
        for (const colName of ["payment_intents", "deposits", "gateway_orders", "pending_user_utrs"] as const) {
          try {
            const docRows = await client.execute({
              sql: `SELECT id, data, created_at FROM smm_documents WHERE collection = ?;`,
              args: [colName]
            });
            const docIdsToDelete: string[] = [];
            let tursoSafeIntents = 0;
            for (const row of docRows.rows) {
              const rowId = String(row.id || "");
              if (!rowId) continue;
              let parsed: any = {};
              try {
                parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
              } catch {}
              const st = String(parsed?.status || "").toLowerCase().trim();
              const recMs = parseRecordTimeMs(parsed, row.created_at);

              if (colName === "payment_intents") {
                const isSafe = st === "completed" || SAFE_STATUSES.has(st) || Boolean(parsed?.completedAt);
                if (!isSafe && (!recMs || recMs <= cutoffMs)) {
                  docIdsToDelete.push(rowId);
                } else if (isSafe) {
                  tursoSafeIntents++;
                }
              } else if (colName === "deposits" || colName === "gateway_orders") {
                const isSafe = SAFE_STATUSES.has(st) || Boolean(parsed?.verifiedAt);
                if (!isSafe && (!recMs || recMs <= cutoffMs)) {
                  docIdsToDelete.push(rowId);
                }
              } else if (colName === "pending_user_utrs") {
                if (!recMs || recMs <= cutoffMs) {
                  docIdsToDelete.push(rowId);
                }
              }
            }

            if (docIdsToDelete.length > 0) {
              await batchDeleteIds(`DELETE FROM smm_documents WHERE collection = ? AND id IN`, docIdsToDelete, colName);
              for (const id of docIdsToDelete) {
                deleteLocalDoc(colName, id);
              }
              if (colName === "payment_intents") {
                // payment_intents stores 2 docs (intentId + orderRef) per QR; keep count accurate cleanly
                deleted.paymentIntents = Math.max(deleted.paymentIntents, docIdsToDelete.length);
              } else if (colName === "deposits") {
                deleted.deposits = Math.max(deleted.deposits, docIdsToDelete.length);
              } else if (colName === "gateway_orders") {
                deleted.gatewayOrders = Math.max(deleted.gatewayOrders, docIdsToDelete.length);
              } else if (colName === "pending_user_utrs") {
                deleted.pendingUtrs = Math.max(deleted.pendingUtrs, docIdsToDelete.length);
              }
            }
            if (colName === "payment_intents") {
              keptSafe.paymentIntents = Math.max(keptSafe.paymentIntents, tursoSafeIntents);
            }
          } catch (colErr: any) {
            console.warn(`[CLEANUP-TURSO-${colName.toUpperCase()}-WARN]`, colErr.message);
          }
        }
      }

      savePersistentCache();
      deleted.total = deleted.paymentIntents + deleted.deposits + deleted.gatewayOrders + deleted.pendingUtrs;

      console.log(`[ADMIN-CLEANUP-DEPOSITS] Purged ${deleted.total} unverified/unused records up to ${new Date(cutoffMs).toISOString()}. Kept safe: ${keptSafe.deposits} deposits, ${keptSafe.paymentIntents} completed QRs.`);

      return res.json({
        success: true,
        cutoffAt: new Date(cutoffMs).toISOString(),
        deleted,
        keptSafe,
        message: deleted.total > 0
          ? `Cleaned ${deleted.total} unused/unverified records (${deleted.paymentIntents} QR entries, ${deleted.deposits} unverified deposits, ${deleted.gatewayOrders} unpaid gateway orders, ${deleted.pendingUtrs} pending UTRs). All ${keptSafe.deposits} successful deposits remain safe!`
          : `Database is already clean! No unverified deposits or unpaid QR codes found (${keptSafe.deposits} successful deposits are safe).`
      });
    } catch (err: any) {
      console.error("[ADMIN-CLEANUP-DEPOSITS-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 2c. Admin Manual 1-Click Approve Intent
  app.post("/api/admin/payment-intents/approve", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        console.warn(`[SECURITY] Blocked unauthorized payment intent approval from IP: ${req.ip}`);
        return res.status(403).json({ success: false, error: "Access Denied: Administrator authentication required." });
      }
      const { intentId, customUtr } = req.body || {};
      if (!intentId) {
        return res.status(400).json({ success: false, error: "Missing intentId" });
      }

      const intent = getPaymentIntent(intentId);
      if (!intent) {
        return res.status(404).json({ success: false, error: "Payment intent not found" });
      }

      if (intent.status === "completed") {
        return res.status(400).json({ success: false, error: "Intent already completed and credited." });
      }

      intent.status = "completed";
      intent.completedAt = Date.now();
      intent.utr = customUtr || intent.orderRef;
      intent.senderBank = "Admin Manual Approval";

      // 0. Turso SQL Permanent Atomic Lock:
      const atomicClaim = await tryClaimPaymentInTurso(
        [intentId, intent.orderRef, intent.utr],
        { intentId, orderRef: intent.orderRef, utr: intent.utr, userId: intent.userId, amount: intent.amount, method: "admin-manual-approve" }
      );

      if (!atomicClaim.claimed) {
        console.log(`[ADMIN-APPROVE-BLOCKED] Payment ${intentId} was already claimed/processed.`);
        return res.status(400).json({ success: false, error: "This payment has already been processed by another system." });
      }

      // 1. Credit User Balance
      const adjusted = await adjustUserBalanceSafe(intent.userId, intent.amount);
      if (!adjusted) {
        return res.status(500).json({ success: false, error: `Failed to credit ₹${intent.amount} to user balance.` });
      }

      // 2. Read new balance
      let newBalance = 0;
      try {
        const uDoc = await getDocSafe("users", intent.userId);
        newBalance = uDoc?.data()?.balance || 0;
      } catch (e) {}

      // 3. Save approved deposit record
      const cleanUtr = intent.utr;
      const depositId = `dep_manual_intent_${intent.orderRef}_${Date.now()}`;
      const depositData = {
        id: depositId,
        userId: intent.userId,
        userEmail: intent.userEmail || "customer",
        amount: intent.amount,
        baseAmount: intent.baseAmount,
        utr: cleanUtr,
        orderRef: intent.orderRef,
        status: "approved",
        type: "auto_zero_utr_upi",
        paymentMethod: "auto_zero_utr_upi",
        provider: "Admin Manual QR Approval",
        verifiedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      try {
        await addDocSafe("deposits", depositData);
        serverCache.deposits.set(depositId, { data: depositData, time: Date.now() });
        savePersistentCache();
      } catch (e) {}

      await creditReferralCommissionInTurso(intent.userId, intent.amount, cleanUtr || intent.orderRef || depositId);
      console.log(`[ADMIN-INTENT-APPROVED] Credited ₹${intent.amount} to user ${intent.userId} (Ref: ${intent.orderRef})`);

      return res.json({
        success: true,
        message: `Successfully credited ₹${intent.amount} to user account!`,
        intent,
        newBalance
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Admin UPI Gateway Configuration (Get Config)
  app.get("/api/admin/upi-gateway-config", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const cfg = getTelegramConfig();
      const status = getTelegramStatus();
      const upiId = (
        (cfg.upiId && cfg.upiId !== "paytmqr281005050101111956557626@paytm" ? cfg.upiId : "") ||
        (serverCache.settings?.data?.upiId && serverCache.settings.data.upiId !== "paytmqr281005050101111956557626@paytm" ? serverCache.settings.data.upiId : "") ||
        cfg.upiId ||
        serverCache.settings?.data?.upiId ||
        ""
      ).trim();
      const payeeName = (cfg.payeeName || serverCache.settings?.data?.merchantName || "Pyare SMM Panel").trim();

      const maskedToken = cfg.botToken ? `${cfg.botToken.slice(0, 6)}...${cfg.botToken.slice(-4)}` : "";
      const cleanChatId = cfg.chatId && !String(cfg.chatId).includes("***") ? String(cfg.chatId) : "";

      return res.json({
        success: true,
        upiId,
        payeeName,
        botToken: maskedToken,
        maskedToken,
        hasToken: !!cfg.botToken,
        chatId: cleanChatId,
        enabled: cfg.enabled,
        mode: status.mode,
        webhookUrl: status.webhookUrl,
        instantQrEnabled: serverCache.settings?.data?.instantQrEnabled !== false,
        manualQrEnabled: serverCache.settings?.data?.manualQrEnabled !== false,
        running: status.running,
        botUsername: cfg.botUsername || status.botUsername || "",
        lastPolledAt: status.lastPolledAt,
        lastError: status.lastError,
        totalAlertsCount: status.totalAlertsCount,
        unusedAlertsCount: status.unusedAlertsCount,
        recentMessages: status.recentMessages
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. Admin UPI Gateway Configuration (Save / Update / Start / Stop / Test Ping)
  app.post("/api/admin/upi-gateway-config", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { upiId, payeeName, botToken, chatId, instantQrEnabled, manualQrEnabled, qrGenerateMode, voiceGuideEnabled, voiceGuideId, minDepositAmount, maxDepositAmount, action } = req.body || {};
      const updates: any = {};

      if (upiId !== undefined && String(upiId).trim().length > 0) {
        updates.upiId = String(upiId).trim();
      }
      if (payeeName !== undefined && String(payeeName).trim().length > 0) {
        updates.payeeName = String(payeeName).trim();
      }
      const cleanIncomingChatId = chatId !== undefined ? String(chatId).trim() : "";
      if (cleanIncomingChatId.length > 0 && !cleanIncomingChatId.includes("***")) {
        updates.chatId = cleanIncomingChatId;
      }
      const cleanIncomingToken = botToken !== undefined ? String(botToken).replace(/\s+/g, "").trim() : "";
      if (cleanIncomingToken.length >= 35 && !cleanIncomingToken.includes("***")) {
        updates.botToken = cleanIncomingToken;
      }
      if (instantQrEnabled !== undefined) {
        updates.instantQrEnabled = !!instantQrEnabled;
      }
      if (manualQrEnabled !== undefined) {
        updates.manualQrEnabled = !!manualQrEnabled;
      }
      if (qrGenerateMode === "auto" || qrGenerateMode === "button") {
        updates.qrGenerateMode = qrGenerateMode;
      }
      if (voiceGuideEnabled !== undefined) {
        updates.voiceGuideEnabled = !!voiceGuideEnabled;
      }
      if (["voice-1", "voice-2", "voice-3", "voice-4"].includes(String(voiceGuideId || ""))) {
        updates.voiceGuideId = String(voiceGuideId);
      }
      const parsedMinDep = Number(minDepositAmount);
      if (minDepositAmount !== undefined && Number.isFinite(parsedMinDep) && parsedMinDep >= 1) {
        updates.minDepositAmount = Math.floor(parsedMinDep);
      }
      const parsedMaxDep = Number(maxDepositAmount);
      if (maxDepositAmount !== undefined && Number.isFinite(parsedMaxDep) && parsedMaxDep >= 1) {
        updates.maxDepositAmount = Math.floor(parsedMaxDep);
      }

      if (Object.keys(updates).length > 0) {
        const fullCfg = saveTelegramConfig(updates);

        // Sync merged config with Turso settings/payment & settings/telegram_bot for permanent persistence across restarts
        try {
          const paymentDocUpdate: any = {};
          if (updates.upiId) paymentDocUpdate.upiId = updates.upiId;
          if (updates.payeeName) paymentDocUpdate.merchantName = updates.payeeName;
          if (updates.botToken) paymentDocUpdate.telegramBotToken = updates.botToken;
          if (updates.chatId) paymentDocUpdate.telegramChatId = updates.chatId;
          if (updates.instantQrEnabled !== undefined) paymentDocUpdate.instantQrEnabled = updates.instantQrEnabled;
          if (updates.manualQrEnabled !== undefined) paymentDocUpdate.manualQrEnabled = updates.manualQrEnabled;
          if (updates.qrGenerateMode !== undefined) paymentDocUpdate.qrGenerateMode = updates.qrGenerateMode;
          if (updates.voiceGuideEnabled !== undefined) paymentDocUpdate.voiceGuideEnabled = updates.voiceGuideEnabled;
          if (updates.voiceGuideId !== undefined) paymentDocUpdate.voiceGuideId = updates.voiceGuideId;
          if (updates.minDepositAmount !== undefined) paymentDocUpdate.minDepositAmount = updates.minDepositAmount;
          if (updates.maxDepositAmount !== undefined) paymentDocUpdate.maxDepositAmount = updates.maxDepositAmount;

          if (Object.keys(paymentDocUpdate).length > 0) {
            await setDocSafe("settings", "payment", paymentDocUpdate);
            if (serverCache.settings?.data) {
              serverCache.settings.data = { ...serverCache.settings.data, ...paymentDocUpdate };
            }
          }
          await setDocSafe("settings", "telegram_bot", fullCfg);
          savePersistentCache();
        } catch (dbErr: any) {
          console.warn("[UPI-GATEWAY-CONFIG-DB-WARN]", dbErr.message);
        }
      }

      if (action === "start" || (action === "save" && getTelegramConfig().botToken && getTelegramConfig().enabled)) {
        const startRes = await startTelegramPolling();
        if (!startRes.success && action === "start") {
          return res.status(400).json({ success: false, error: startRes.message, status: getTelegramStatus() });
        }
        return res.json({
          success: true,
          message: action === "start" ? "UPI Gateway & Telegram Bot started!" : "UPI Gateway configuration saved permanently & webhook synced!",
          status: getTelegramStatus()
        });
      } else if (action === "stop") {
        const stopRes = stopTelegramPolling();
        return res.json({ success: true, message: "UPI Gateway & Telegram Bot stopped.", status: getTelegramStatus() });
      } else if (action === "test_ping") {
        const activeCfg = getTelegramConfig();
        if (!activeCfg.botToken || !activeCfg.chatId) {
          return res.status(400).json({
            success: false,
            error: "Bot Token and Group Chat ID are required before sending a test ping."
          });
        }
        await sendTelegramReply(
          activeCfg.botToken,
          activeCfg.chatId,
          `🔔 <b>UPI Gateway Connection Verified!</b>\n\n` +
          `✅ The Automatic Zero-UTR Telegram Bot is connected and active.\n` +
          `💳 <b>Configured UPI ID:</b> <code>${activeCfg.upiId || "Not set"}</code>\n` +
          `👤 <b>Payee Name:</b> ${activeCfg.payeeName || "SMM Panel"}\n` +
          `⏰ <b>Timestamp:</b> ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
        );
        return res.json({ success: true, message: `Test ping sent successfully to Chat ID: ${activeCfg.chatId}!` });
      }

      return res.json({
        success: true,
        message: "UPI Gateway configuration saved permanently.",
        status: getTelegramStatus()
      });
    } catch (err: any) {
      console.error("[UPI-GATEWAY-CONFIG-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 3. Get Received Bank Alerts (Filterable & Searchable)
  app.get(["/api/admin/bank-alerts", "/api/bank-alerts"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const alerts = getBankAlerts();
      const filter = String(req.query.filter || "all"); // all, unused, used
      const search = String(req.query.search || "").toLowerCase().trim();

      let filtered = alerts;
      if (filter === "unused") {
        filtered = filtered.filter((a) => !a.isUsed);
      } else if (filter === "used") {
        filtered = filtered.filter((a) => a.isUsed);
      }

      if (search) {
        filtered = filtered.filter((a) =>
          a.utr.includes(search) ||
          a.senderBank.toLowerCase().includes(search) ||
          a.amount.toString().includes(search) ||
          (a.usedByEmail && a.usedByEmail.toLowerCase().includes(search))
        );
      }

      return res.json({
        success: true,
        alerts: filtered.slice(0, 200),
        totalCount: alerts.length,
        unusedCount: alerts.filter((a) => !a.isUsed).length,
        usedCount: alerts.filter((a) => a.isUsed).length
      });
    } catch (err: any) {
      console.error("[GET-BANK-ALERTS-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. Simulate Test Bank SMS (For instant zero-cost testing)
  app.post(["/api/admin/simulate-sms", "/api/simulate-sms"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { amount, utr, bank, text } = req.body || {};
      const sim = await simulateBankSms({
        amount: amount ? Number(amount) : undefined,
        utr: utr ? String(utr).trim() : undefined,
        bank: bank ? String(bank).trim() : undefined,
        text: text ? String(text).trim() : undefined
      });
      return res.json({
        success: true,
        message: `Simulated bank alert created for ₹${sim.alert.amount} (UTR: ${sim.alert.utr})`,
        alert: sim.alert
      });
    } catch (err: any) {
      console.error("[SIMULATE-SMS-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4b. Parse & Ingest Real Bank SMS directly (Live Test & Ingest)
  app.post(["/api/admin/parse-and-add-sms", "/api/parse-and-add-sms"], async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { text, sender } = req.body || {};
      if (!text || typeof text !== "string") {
        return res.status(400).json({ success: false, error: "Please provide SMS text to parse." });
      }

      const parsed = parseBankSmsFromService(text, sender);
      if (!parsed.isValid || !parsed.utr || parsed.amount <= 0) {
        return res.status(400).json({
          success: false,
          error: parsed.reason || "Could not detect 12-digit UTR or amount in this SMS.",
          parsed
        });
      }

      const result = await addBankAlert({
        utr: parsed.utr,
        amount: parsed.amount,
        senderBank: parsed.bank,
        rawText: text
      });

      // Also check if this matches any active zero-UTR payment intent
      tryMatchAndCompleteIntent({
        text,
        utr: parsed.utr,
        amount: parsed.amount,
        bank: parsed.bank,
        senderName: sender || "Admin Direct Ingest"
      }).catch(() => {});

      if (!result.success) {
        return res.status(400).json({
          success: false,
          error: result.duplicate ? "Duplicate UTR already recorded in database." : "Failed to save bank alert.",
          duplicate: result.duplicate,
          parsed
        });
      }

      return res.json({
        success: true,
        message: `Successfully captured ₹${parsed.amount} with UTR ${parsed.utr} (${parsed.bank})`,
        alert: result.alert,
        parsed
      });
    } catch (err: any) {
      console.error("[PARSE-AND-ADD-SMS-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // Concurrency & Duplicate Protection Locks
  const globalUtrLocks = new Set<string>();
  const globalClaimedUtrs = new Set<string>();

  function isUtrAlreadyClaimed(cleanUtr: string): boolean {
    if (!cleanUtr) return false;
    if (globalClaimedUtrs.has(cleanUtr)) return true;
    if (serverCache.deposits.size > 0) {
      for (const d of serverCache.deposits.values()) {
        const item = d?.data || d;
        if (
          String(item?.utr || "").replace(/\D/g, "").trim() === cleanUtr &&
          (item?.status === "approved" || item?.status === "completed")
        ) {
          globalClaimedUtrs.add(cleanUtr);
          return true;
        }
      }
    }
    return false;
  }

  // 5. User-Facing UTR Verification & Instant Add Funds
  app.post(["/api/wallet/verify-utr", "/api/verify-utr"], async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    const { userId: reqUserId, utr, amount, userEmail: reqEmail } = req.body || {};
    const requestedUid = String(reqUserId || authUser.uid).trim();
    if (!authUser.isAdmin && requestedUid !== authUser.uid) {
      return res.status(403).json({ success: false, error: "Forbidden: Cannot verify deposit for another user." });
    }
    const userId = authUser.isAdmin ? requestedUid : authUser.uid;
    const userEmail = authUser.isAdmin ? String(reqEmail || authUser.email || "") : authUser.email;
    const cleanUtr = String(utr || "").replace(/\D/g, "").trim();
    const numAmount = Number(amount || 0);

    const uDocCheck = (await getTursoDoc("users", userId)) || (await getDocSafe("users", userId).catch(() => null))?.data();
    if (uDocCheck?.isBlocked === true || uDocCheck?.blocked === true) {
      return res.status(403).json({ success: false, error: "Account is suspended." });
    }
    if (cleanUtr.length !== 12) {
      return res.status(400).json({ success: false, error: "Please enter a valid 12-digit UTR / UPI reference number." });
    }
    if (amount !== undefined && (!Number.isFinite(numAmount) || numAmount < 0 || numAmount > 1000000)) {
      return res.status(400).json({ success: false, error: "Invalid deposit amount." });
    }

    // 0. Strict Anti-Duplicate Check
    if (isUtrAlreadyClaimed(cleanUtr) || (await isPaymentClaimedInTurso(cleanUtr))) {
      return res.status(400).json({ 
        success: false, 
        error: "This UTR number has already been verified and credited to balance. Duplicate submissions are not allowed." 
      });
    }

    if (!useRestFallback) {
      try {
        const snap = await fdb.collection("deposits").where("utr", "==", cleanUtr).limit(1).get();
        if (!snap.empty) {
          const docData: any = snap.docs[0].data();
          if (docData.status === "approved" || docData.status === "completed") {
            globalClaimedUtrs.add(cleanUtr);
            return res.status(400).json({ 
              success: false, 
              error: "This UTR number has already been verified and credited to balance. Duplicate submissions are not allowed." 
            });
          }
        }
      } catch (fErr) {}
    }

    if (globalUtrLocks.has(cleanUtr)) {
      return res.status(429).json({
        success: false,
        error: "This transaction is currently being processed. Please wait 5 seconds and refresh your balance."
      });
    }

    globalUtrLocks.add(cleanUtr);

    try {
      // 1. Check local disk bank_alerts.json FIRST BEFORE locking Turso permanently
      const claimRes = verifyAndClaimAlert(cleanUtr, numAmount > 0 ? numAmount : undefined, userId, userEmail);
      if (claimRes.success && claimRes.alert) {
        const creditedAmount = Number(claimRes.alert.amount || 0);
        if (!Number.isFinite(creditedAmount) || creditedAmount <= 0) {
          return res.status(400).json({ success: false, error: "Invalid verified alert amount." });
        }
        if (numAmount > 0 && creditedAmount + 1 < numAmount) {
          return res.status(400).json({ success: false, error: `Amount mismatch: Received ₹${creditedAmount}, requested ₹${numAmount}.` });
        }

        // Atomic Turso lock ONLY after alert confirms match
        const atomicClaim = await tryClaimPaymentInTurso(
          [cleanUtr],
          { utr: cleanUtr, userId, amount: creditedAmount, method: "verify-utr" }
        );
        if (!atomicClaim.claimed) {
          return res.status(400).json({ success: false, error: "This transaction has already been verified and credited." });
        }

        const adjusted = await adjustUserBalanceSafe(userId, creditedAmount);
        if (!adjusted) {
          return res.status(500).json({ success: false, error: "Payment verified, but failed to credit wallet balance. Please contact admin." });
        }

        // Mark permanently as claimed in memory
        globalClaimedUtrs.add(cleanUtr);

        // Read updated balance from user record
        let newBalance = 0;
        try {
          const uDoc = await getDocSafe("users", userId);
          newBalance = uDoc?.data()?.balance || 0;
        } catch (e) {}

        // Save ONE approved deposit record
        const depositId = `dep_bot_${cleanUtr}_${Date.now()}`;
        const depositData = {
          id: depositId,
          userId,
          userEmail: userEmail || "not-provided",
          amount: creditedAmount,
          utr: cleanUtr,
          status: "approved",
          type: "telegram_upi_bot",
          provider: claimRes.alert.senderBank,
          verifiedAt: new Date().toISOString(),
          createdAt: new Date().toISOString()
        };

        try {
          await addDocSafe("deposits", depositData);
          serverCache.deposits.set(depositId, { data: depositData, time: Date.now() });
          savePersistentCache();
        } catch (e) {}

        // Synchronize: mark in sms_forwarder_pool if exists so it can never be claimed anywhere else
        try {
          await updateDocSafe("sms_forwarder_pool", cleanUtr, {
            status: "claimed",
            claimedBy: userId,
            claimedEmail: userEmail || "",
            claimedAt: new Date().toISOString()
          });
        } catch (e) {}

        // Clear any pending user UTR
        serverCache.pending_user_utrs.delete(cleanUtr);
        try { await deleteDocSafe("pending_user_utrs", cleanUtr); } catch (e) {}

        // Mark SMS log as claimed
        const existingLog = (serverCache.sms_forwarder_logs || []).find((l: any) => l.utr === cleanUtr);
        if (existingLog) {
          existingLog.status = "claimed";
          existingLog.claimedBy = userId;
          existingLog.claimedEmail = userEmail || "";
          existingLog.claimedAt = new Date().toISOString();
        }

        await creditReferralCommissionInTurso(userId, creditedAmount, cleanUtr || depositId);
        console.log(`[BOT-WALLET-VERIFIED] Credited ₹${creditedAmount} to user ${userId} for UTR ${cleanUtr}`);

        return res.json({
          success: true,
          amount: creditedAmount,
          newBalance,
          message: `🎉 Payment verified! ₹${creditedAmount} has been credited to your wallet.`
        });
      }

      // If claim failed with 400 (already used or explicit amount mismatch), return that exact reason
      if (claimRes.status === 400) {
        return res.status(400).json({ success: false, error: claimRes.error });
      }

      // 2. Fallback check: Payment Gateways or Webhook memory cache
      const verifyResult = await verifyAndCreditPayment({
        userId,
        userEmail,
        amount: numAmount,
        utr: cleanUtr,
        authHeader: req.headers.authorization as string
      });

      if (verifyResult.success) {
        globalClaimedUtrs.add(cleanUtr);
      }

      return res.status(verifyResult.status || (verifyResult.success ? 200 : 400)).json(verifyResult);
    } catch (err: any) {
      console.error("[VERIFY-UTR-ERR]", err.message);
      return res.status(500).json({ success: false, error: err.message || "Failed to verify UTR" });
    } finally {
      // Always release lock
      globalUtrLocks.delete(cleanUtr);
    }
  });

  app.post("/api/admin/process-deposit", async (req, res) => {
    const { depositId, action, adminEmail } = req.body || {};
    if (!(await isAuthorizedAdmin(req))) {
      console.warn(`[SECURITY] Blocked unauthorized deposit process attempt from IP: ${req.ip}`);
      return res.status(403).json({ success: false, error: "Access Denied: Administrator authentication required." });
    }
    if (!depositId || !["approved", "cancelled"].includes(action)) {
      return res.status(400).json({ error: "Missing or invalid depositId or action" });
    }

    try {
      console.log(`[DEPOSIT-ACTION] Processing deposit ${depositId} with action ${action} by ${adminEmail}`);
      
      // Always fetch authoritative deposit record from database (never trust client-supplied deposit object)
      let depData = await getTursoDoc("deposits", String(depositId));
      if (!depData) {
        const depSnap = await getDocSafe("deposits", String(depositId), undefined, true);
        if (depSnap.exists) depData = depSnap.data();
      }
      if (!depData) {
        return res.status(404).json({ error: "Deposit not found" });
      }

      const currentStatus = String(depData.status || "").toLowerCase();
      if (currentStatus === "approved" && action === "approved") {
        return res.json({ success: true, message: "Deposit is already approved", deposit: depData });
      }
      if (currentStatus === "cancelled" && action === "cancelled") {
        return res.json({ success: true, message: "Deposit is already cancelled", deposit: depData });
      }

      const userId = depData.userId || depData.user_id;
      const amount = Number(depData.amount || 0);

      if (action === "approved") {
        if (!userId) {
          return res.status(400).json({ error: "Deposit is missing userId" });
        }
        if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
          return res.status(400).json({ error: "Invalid deposit amount" });
        }

        const claimKeys = [String(depositId), ...(depData.utr ? [String(depData.utr).replace(/\D/g, "").trim()] : [])].filter(Boolean);
        const atomicClaim = await tryClaimPaymentInTurso(claimKeys, {
          depositId,
          utr: depData.utr || depositId,
          userId,
          amount,
          method: "admin-process-deposit"
        });
        if (!atomicClaim.claimed) {
          return res.status(400).json({ error: "Deposit has already been processed/credited." });
        }

        const balanceAdjusted = await adjustUserBalanceSafe(userId, amount);
        if (!balanceAdjusted) {
          return res.status(500).json({ error: "Failed to update user wallet balance" });
        }

        // Update deposit status (0 reads, 1 write)
        const updateData = {
          status: "approved",
          verifiedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          processedBy: adminEmail || "admin"
        };
        await updateDocSafe("deposits", depositId, updateData, req.headers.authorization as string);

        // Update memory cache
        if (serverCache.deposits.has(depositId)) {
          const cached = serverCache.deposits.get(depositId) || {};
          serverCache.deposits.set(depositId, { ...cached, ...updateData });
        }

        await creditReferralCommissionInTurso(userId, amount, depData.utr || depositId);

        return res.json({ 
          success: true, 
          status: "approved",
          depositId,
          amount,
          userId,
          message: `Deposit ₹${amount} approved successfully!`
        });
      } else {
        // Cancel deposit (0 reads, 1 write)
        const updateData = {
          status: "cancelled",
          updatedAt: new Date().toISOString(),
          processedBy: adminEmail || "admin"
        };
        await updateDocSafe("deposits", depositId, updateData, req.headers.authorization as string);

        if (serverCache.deposits.has(depositId)) {
          const cached = serverCache.deposits.get(depositId) || {};
          serverCache.deposits.set(depositId, { ...cached, ...updateData });
        }

        return res.json({ 
          success: true, 
          status: "cancelled",
          depositId,
          message: "Deposit rejected/cancelled."
        });
      }
    } catch (err: any) {
      console.error(`[DEPOSIT-ACTION-ERR] Failed:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });

  // Referral & Withdrawal Endpoints
  app.post("/api/referral/register", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { userId: reqUserId, referrerId } = req.body || {};
      const requestedUid = String(reqUserId || authUser.uid).trim();
      if (!authUser.isAdmin && requestedUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot register referral for another user." });
      }
      const userId = authUser.isAdmin ? requestedUid : authUser.uid;
      if (!userId || !referrerId || userId === referrerId) {
        return res.status(400).json({ success: false, error: "Invalid referral parameters" });
      }
      const refExists = await getTursoDoc("users", String(referrerId)) || (await getDocSafe("users", String(referrerId)).catch(() => null))?.data();
      if (!refExists) {
        return res.status(404).json({ success: false, error: "Referrer not found" });
      }
      const tursoClient = getTursoClient();
      if (tursoClient) {
        const lockRes = await tursoClient.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('referral_regs', ?, ?, ?) ON CONFLICT(collection, id) DO NOTHING;`,
          args: [String(userId), JSON.stringify({ userId, referrerId, createdAt: new Date().toISOString() }), new Date().toISOString()]
        }).catch(() => null);
        if (!lockRes || lockRes.rowsAffected === 0) {
          return res.status(200).json({ success: true, alreadyCounted: true });
        }
      }
      const uDoc = await getTursoDoc("users", userId) || serverCache.users.get(userId)?.data || (await getDocSafe("users", userId).catch(() => null))?.data() || {};
      if (uDoc.referredBy && uDoc.referredByCounted) {
        return res.status(200).json({ success: true, alreadyCounted: true });
      }
      const updatedUser = { ...uDoc, id: userId, uid: userId, referredBy: uDoc.referredBy || referrerId, referredByCounted: true };
      await setTursoDoc("users", userId, updatedUser).catch(() => {});
      await setDocSafe("users", userId, updatedUser).catch(() => {});
      serverCache.users.set(userId, { data: updatedUser, time: Date.now() });

      const refDoc = refExists;
      if (refDoc) {
        const updatedRef = {
          ...refDoc,
          id: referrerId,
          uid: referrerId,
          totalReferrals: Number(refDoc.totalReferrals || 0) + 1,
          updatedAt: new Date().toISOString()
        };
        if (tursoClient) {
          await tursoClient.execute({
            sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                  ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP;`,
            args: [referrerId, updatedRef.email || "", updatedRef.role || "student", Number(updatedRef.balance || 0), JSON.stringify(updatedRef)]
          }).catch(() => {});
        }
        await setTursoDoc("users", referrerId, updatedRef).catch(() => {});
        await setDocSafe("users", referrerId, updatedRef).catch(() => {});
        serverCache.users.set(referrerId, { data: updatedRef, time: Date.now() });
      }
      savePersistentCache();
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/referral/transfer", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { userId: reqUserId } = req.body || {};
      const requestedUid = String(reqUserId || authUser.uid).trim();
      if (!authUser.isAdmin && requestedUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot transfer another user's referral balance." });
      }
      const userId = authUser.isAdmin ? requestedUid : authUser.uid;
      if (!userId) return res.status(400).json({ success: false, error: "Missing userId" });

      return await withUserWalletLockServer(userId, async () => {
        const uDoc = await getTursoDoc("users", userId) || serverCache.users.get(userId)?.data || (await getDocSafe("users", userId).catch(() => null))?.data();
        if (!uDoc) return res.status(404).json({ success: false, error: "User not found" });
        const refBal = Number(uDoc.referralBalance || 0);
        if (!Number.isFinite(refBal) || refBal <= 0) {
          return res.status(400).json({ success: false, error: "No referral balance available to transfer" });
        }
        const nowIso = new Date().toISOString();
        const tursoClient = getTursoClient();
        let newBal = Number((Number(uDoc.balance ?? uDoc.walletBalance ?? 0) + refBal).toFixed(2));
        if (tursoClient) {
          const sqlRes = await tursoClient.execute({
            sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
            args: [refBal, nowIso, userId]
          }).catch(() => null);
          if (sqlRes && sqlRes.rowsAffected > 0) {
            const sel = await tursoClient.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] });
            if (sel.rows.length > 0) newBal = Number(sel.rows[0].balance ?? newBal);
          }
        }
        const updatedUser = {
          ...uDoc,
          id: userId,
          uid: userId,
          balance: newBal,
          referralBalance: 0,
          updatedAt: nowIso
        };
        if (tursoClient) {
          await tursoClient.execute({
            sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                  ON CONFLICT(id) DO UPDATE SET balance = excluded.balance, data = excluded.data, updated_at = CURRENT_TIMESTAMP;`,
            args: [userId, updatedUser.email || "", updatedUser.role || "student", newBal, JSON.stringify(updatedUser)]
          }).catch(() => {});
        }
        await setTursoDoc("users", userId, updatedUser).catch(() => {});
        await setDocSafe("users", userId, updatedUser).catch(() => {});
        serverCache.users.set(userId, { data: updatedUser, time: Date.now() });
        savePersistentCache();
        return res.json({ success: true, balance: newBal, referralBalance: 0, transferredAmount: refBal });
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/referral/withdraw", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { userId: reqUserId, userEmail: reqEmail, amount, upiTarget } = req.body || {};
      const requestedUid = String(reqUserId || authUser.uid).trim();
      if (!authUser.isAdmin && requestedUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot withdraw from another user's balance." });
      }
      const userId = authUser.isAdmin ? requestedUid : authUser.uid;
      const userEmail = authUser.isAdmin ? String(reqEmail || authUser.email || "") : authUser.email;
      const amt = Number(amount || 0);
      const cleanUpi = String(upiTarget || "").trim().slice(0, 120);
      if (!userId || !Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
        return res.status(400).json({ success: false, error: "Please enter a valid withdrawal amount." });
      }
      if (cleanUpi.length < 3) {
        return res.status(400).json({ success: false, error: "Please enter a valid UPI ID or Phone Number." });
      }

      return await withUserWalletLockServer(userId, async () => {
        const uDoc = await getTursoDoc("users", userId) || serverCache.users.get(userId)?.data || (await getDocSafe("users", userId).catch(() => null))?.data();
        if (!uDoc) return res.status(404).json({ success: false, error: "User not found" });
        let minWithdrawal = 50;
        try {
          const sData = await getTursoDoc("settings", "payment") || serverCache.settings?.data || (await getDocSafe("settings", "payment").catch(() => null))?.data() || {};
          if (sData.referralMinWithdrawal !== undefined && !isNaN(Number(sData.referralMinWithdrawal))) {
            minWithdrawal = Math.max(0, Number(sData.referralMinWithdrawal));
          }
        } catch (e) {}
        if (minWithdrawal > 0 && amt < minWithdrawal) {
          return res.status(400).json({ success: false, error: `Minimum UPI withdrawal limit is ₹${minWithdrawal}.` });
        }
        const refBal = Number(uDoc.referralBalance || 0);
        if (amt > refBal) {
          return res.status(400).json({ success: false, error: "Withdrawal amount cannot exceed available referral balance." });
        }
        const newRefBal = Number((refBal - amt).toFixed(2));
        const nowIso = new Date().toISOString();
        const updatedUser = {
          ...uDoc,
          id: userId,
          uid: userId,
          referralBalance: newRefBal,
          updatedAt: nowIso
        };
        const tursoClient = getTursoClient();
        if (tursoClient) {
          await tursoClient.execute({
            sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                  ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP;`,
            args: [userId, updatedUser.email || "", updatedUser.role || "student", Number(updatedUser.balance || 0), JSON.stringify(updatedUser)]
          }).catch(() => {});
        }
        await setTursoDoc("users", userId, updatedUser).catch(() => {});
        await setDocSafe("users", userId, updatedUser).catch(() => {});
        serverCache.users.set(userId, { data: updatedUser, time: Date.now() });

        const wdId = `wd_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const wdData = {
          id: wdId,
          userId,
          userEmail: userEmail || uDoc.email || "",
          amount: amt,
          upiTarget: cleanUpi,
          status: "pending",
          createdAt: nowIso
        };
        await setTursoDoc("withdrawals", wdId, wdData);
        await setDocSafe("withdrawals", wdId, wdData).catch(() => {});
        savePersistentCache();
        return res.json({ success: true, withdrawal: wdData, referralBalance: newRefBal });
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/referral/withdrawals", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const reqUid = String(req.query.userId || "").trim();
      if (!authUser.isAdmin && reqUid && reqUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot view another user's withdrawals." });
      }
      const targetUserId = authUser.isAdmin ? (reqUid || authUser.uid) : authUser.uid;
      if (!targetUserId) return res.status(400).json({ success: false, error: "Missing userId" });

      // Idempotent catch-up sync: ensure any approved deposit made by a referred user after signup has its commission credited
      try {
        const tursoClient = getTursoClient();
        if (tursoClient) {
          const regRes = await tursoClient.execute({
            sql: `SELECT id, data FROM smm_documents WHERE collection = 'referral_regs' AND data LIKE ? LIMIT 100;`,
            args: [`%"${targetUserId}"%`]
          }).catch(() => null);
          const regMap = new Map<string, number>();
          if (regRes?.rows) {
            for (const r of regRes.rows) {
              try {
                const parsed = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
                if (parsed?.referrerId === targetUserId && parsed?.userId && parsed.userId !== targetUserId) {
                  regMap.set(String(parsed.userId), new Date(parsed.createdAt || 0).getTime() || 0);
                }
              } catch (e) {}
            }
          }
          if (regMap.size > 0) {
            const refUids = Array.from(regMap.keys());
            const placeholders = refUids.map(() => "?").join(",");
            const depRes = await tursoClient.execute({
              sql: `SELECT id, user_id, amount, status, transaction_id, data, created_at FROM smm_deposits WHERE user_id IN (${placeholders}) AND status = 'approved' AND amount > 0 ORDER BY created_at DESC LIMIT 50;`,
              args: refUids
            }).catch(() => null);
            if (depRes?.rows) {
              for (const dr of depRes.rows) {
                const depUid = String(dr.user_id || "");
                const regTime = regMap.get(depUid) || 0;
                const rawCreated = String(dr.created_at || "");
                const isoCreated = rawCreated.includes("T") ? rawCreated : rawCreated.replace(" ", "T") + "Z";
                const depTime = new Date(isoCreated).getTime() || 0;
                if (regTime > 0 && depTime > 0 && depTime < regTime - 120000) continue;
                let parsedDep: any = {};
                try { parsedDep = typeof dr.data === "string" ? JSON.parse(dr.data) : (dr.data || {}); } catch (e) {}
                if (parsedDep.method === "welcome_bonus" || parsedDep.paymentMethod === "welcome_bonus") continue;
                const txKey = String(dr.transaction_id || parsedDep.utr || parsedDep.orderRef || dr.id || "").trim();
                const depIdKey = String(dr.id || "").trim();
                if (!txKey) continue;
                const claimCheck = await tursoClient.execute({
                  sql: `SELECT id FROM smm_documents WHERE collection = 'referral_claims' AND id IN (?, ?) LIMIT 1;`,
                  args: [`ref_comm_${txKey}`, `ref_comm_${depIdKey}`]
                }).catch(() => null);
                if (!claimCheck || claimCheck.rows.length === 0) {
                  await creditReferralCommissionInTurso(depUid, Number(dr.amount || 0), txKey);
                }
              }
            }
          }
        }
      } catch (syncErr) {}

      const allWds = await listTursoDocs("withdrawals", 200);
      const userWds = allWds
        .filter((w: any) => w && w.userId === targetUserId)
        .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      const uDoc = await getTursoDoc("users", targetUserId) || serverCache.users.get(targetUserId)?.data || (await getDocSafe("users", targetUserId).catch(() => null))?.data();
      let commPercent = 10;
      let minWithdrawal = 50;
      try {
        const sData = await getTursoDoc("settings", "payment") || serverCache.settings?.data || (await getDocSafe("settings", "payment").catch(() => null))?.data() || {};
        if (sData.referralCommissionPercent !== undefined && !isNaN(Number(sData.referralCommissionPercent))) {
          commPercent = Number(sData.referralCommissionPercent);
        }
        if (sData.referralMinWithdrawal !== undefined && !isNaN(Number(sData.referralMinWithdrawal))) {
          minWithdrawal = Math.max(0, Number(sData.referralMinWithdrawal));
        }
      } catch (e) {}
      return res.json({
        success: true,
        withdrawals: userWds,
        referralBalance: Number(uDoc?.referralBalance || 0),
        totalReferrals: Number(uDoc?.totalReferrals || 0),
        referralEarningsTotal: Number(uDoc?.referralEarningsTotal || 0),
        referralCommissionPercent: commPercent,
        referralMinWithdrawal: minWithdrawal
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/admin/withdrawals", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      let allWds = await listTursoDocs("withdrawals", 200);
      if (allWds.length === 0) {
        const snap = await listDocsSafe("withdrawals", req.headers.authorization as string, true).catch(() => ({ docs: [] }));
        allWds = (snap?.docs || []).map((d: any) => (typeof d.data === "function" ? d.data() : d.data || d));
      }
      allWds.sort((a: any, b: any) => {
        const aPending = (a.status || "pending") === "pending" ? 1 : 0;
        const bPending = (b.status || "pending") === "pending" ? 1 : 0;
        if (aPending !== bPending) return bPending - aPending;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
      return res.json({ success: true, withdrawals: allWds });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/admin/process-withdrawal", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const { withdrawalId, action, adminEmail } = req.body || {};
      if (!withdrawalId || !["approved", "rejected"].includes(action)) {
        return res.status(400).json({ success: false, error: "Invalid withdrawalId or action" });
      }
      const wd = await getTursoDoc("withdrawals", withdrawalId) || (await getDocSafe("withdrawals", withdrawalId).catch(() => null))?.data();
      if (!wd) return res.status(404).json({ success: false, error: "Withdrawal request not found" });

      const curStatus = String(wd.status || "pending").toLowerCase();
      if (curStatus === action) {
        return res.json({ success: true, message: `Withdrawal already marked as ${action}`, withdrawal: wd });
      }
      if (curStatus === "approved" && action === "rejected") {
        return res.status(400).json({ success: false, error: "Already approved withdrawal cannot be rejected." });
      }
      if (curStatus === "rejected" && action === "approved") {
        return res.status(400).json({ success: false, error: "Already rejected & refunded withdrawal cannot be approved." });
      }

      const updatedWd = {
        ...wd,
        status: action,
        processedAt: new Date().toISOString(),
        processedBy: adminEmail || (await getAuthUser(req))?.email || "admin"
      };
      await setTursoDoc("withdrawals", withdrawalId, updatedWd);
      await setDocSafe("withdrawals", withdrawalId, updatedWd).catch(() => {});

      if (action === "rejected" && wd.userId && Number(wd.amount || 0) > 0) {
        await withUserWalletLockServer(String(wd.userId), async () => {
          const uDoc = await getTursoDoc("users", wd.userId) || serverCache.users.get(wd.userId)?.data || (await getDocSafe("users", wd.userId).catch(() => null))?.data();
          if (uDoc) {
            const refundedRefBal = Number((Number(uDoc.referralBalance || 0) + Number(wd.amount)).toFixed(2));
            const updatedUser = {
              ...uDoc,
              id: wd.userId,
              uid: wd.userId,
              referralBalance: refundedRefBal,
              updatedAt: new Date().toISOString()
            };
            const tursoClient = getTursoClient();
            if (tursoClient) {
              await tursoClient.execute({
                sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                      ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP;`,
                args: [wd.userId, updatedUser.email || "", updatedUser.role || "student", Number(updatedUser.balance || 0), JSON.stringify(updatedUser)]
              }).catch(() => {});
            }
            await setTursoDoc("users", wd.userId, updatedUser).catch(() => {});
            await setDocSafe("users", wd.userId, updatedUser).catch(() => {});
            serverCache.users.set(wd.userId, { data: updatedUser, time: Date.now() });
          }
        });
      }
      savePersistentCache();
      return res.json({ success: true, withdrawal: updatedWd });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  // User Initialization & Server-Authoritative Welcome Bonus
  app.post("/api/auth/init-user", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { uid: reqUid, displayName, photoURL, referredBy, seoSource } = req.body || {};
      const requestedUid = String(reqUid || authUser.uid).trim();
      if (!authUser.isAdmin && requestedUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot initialize another user." });
      }
      const cleanUid = authUser.uid;
      const cleanEmail = authUser.email;
      const isAdminUser = authUser.isAdmin === true;

      let welcomeBonus = 1;
      try {
        const sData = await getTursoDoc("settings", "payment") || serverCache.settings?.data || (await getDocSafe("settings", "payment").catch(() => null))?.data() || {};
        if (sData.welcomeBonusAmount !== undefined && !isNaN(Number(sData.welcomeBonusAmount))) {
          welcomeBonus = Math.max(0, Number(sData.welcomeBonusAmount));
        }
      } catch (e) {}

      return await withUserWalletLockServer(cleanUid, async () => {

      let existing = await getTursoDoc("users", cleanUid) || serverCache.users.get(cleanUid)?.data || (await getDocSafe("users", cleanUid).catch(() => null))?.data();
      if (!existing && cleanEmail) {
        try {
          const client = getTursoClient();
          if (client) {
            const emRes = await client.execute({
              sql: `SELECT id, email, role, balance, data FROM smm_users WHERE LOWER(email) = LOWER(?) LIMIT 1;`,
              args: [cleanEmail]
            });
            if (emRes.rows.length > 0) {
              const row: any = emRes.rows[0];
              let d: any = {};
              if (typeof row.data === "string") { try { d = JSON.parse(row.data); } catch (e) {} }
              existing = { ...d, id: row.id, uid: row.id, email: row.email || cleanEmail, balance: Number(row.balance ?? d.balance ?? 0) };
            }
          }
        } catch (e) {}
      }

      const tursoClient = getTursoClient();
      const claimKey = cleanEmail ? `email_${cleanEmail}` : cleanUid;
      let bonusJustCredited = false;
      let finalUser: any = null;

      if (!existing) {
        let startingBalance = 0;
        if (!isAdminUser && welcomeBonus > 0) {
          let claimed = true;
          if (tursoClient) {
            const lockRes = await tursoClient.execute({
              sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('welcome_bonus_claims', ?, ?, ?) ON CONFLICT(collection, id) DO NOTHING;`,
              args: [claimKey, JSON.stringify({ uid: cleanUid, email: cleanEmail, amount: welcomeBonus, claimedAt: new Date().toISOString() }), new Date().toISOString()]
            }).catch(() => null);
            claimed = !!lockRes && lockRes.rowsAffected > 0;
          }
          if (claimed) {
            startingBalance = welcomeBonus;
            bonusJustCredited = true;
          }
        }

        const safeRef = (referredBy && referredBy !== cleanUid) ? String(referredBy).trim() : null;
        const cleanSeoSlug = seoSource?.slug ? String(seoSource.slug).trim().slice(0, 140) : null;
        finalUser = {
          uid: cleanUid,
          id: cleanUid,
          email: cleanEmail || "",
          userEmail: cleanEmail || "",
          displayName: String(displayName || (cleanEmail ? cleanEmail.split("@")[0] : "User")).trim(),
          photoURL: photoURL || "",
          role: isAdminUser ? "admin" : "student",
          balance: startingBalance,
          bonusCredited: bonusJustCredited,
          welcomeBonusCredited: bonusJustCredited,
          welcomeBonusAmount: bonusJustCredited ? startingBalance : 0,
          referredBy: safeRef,
          ...(cleanSeoSlug ? {
            signupSourceSlug: cleanSeoSlug,
            signupSourceTitle: String(seoSource.title || cleanSeoSlug).trim().slice(0, 160),
            signupSourceCategory: String(seoSource.category || "").trim().slice(0, 60),
            signupReferrer: String(seoSource.referrer || "direct").trim().slice(0, 120),
            signupLandedAt: seoSource.landedAt || new Date().toISOString()
          } : {}),
          referralBalance: 0,
          totalReferrals: 0,
          referralEarningsTotal: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await setTursoDoc("users", cleanUid, finalUser).catch(() => {});
        await setDocSafe("users", cleanUid, finalUser).catch(() => {});
        serverCache.users.set(cleanUid, { data: finalUser, time: Date.now() });
        savePersistentCache();
      } else {
        const curBal = Number(existing.balance ?? existing.walletBalance ?? 0);
        const hasOrdersOrDeposits = Boolean(
          existing.lastOrderedAt ||
          existing.lastDepositedAt ||
          (Array.isArray(existing.latestOrders) && existing.latestOrders.length > 0) ||
          (Array.isArray(existing.latestDeposits) && existing.latestDeposits.length > 0)
        );
        let newBal = curBal;
        let markWelcomeCredited = Boolean(existing.welcomeBonusCredited);

        if (!isAdminUser && welcomeBonus > 0 && curBal === 0 && !markWelcomeCredited && !hasOrdersOrDeposits) {
          let hasPriorActivityInDb = false;
          if (tursoClient) {
            try {
              const [oCheck, dCheck, ordDocCheck, depDocCheck] = await Promise.all([
                tursoClient.execute({ sql: `SELECT id FROM smm_orders WHERE user_id = ? LIMIT 1;`, args: [cleanUid] }).catch(() => null),
                tursoClient.execute({ sql: `SELECT id FROM smm_deposits WHERE user_id = ? LIMIT 1;`, args: [cleanUid] }).catch(() => null),
                tursoClient.execute({ sql: `SELECT id FROM smm_documents WHERE collection = 'orders' AND json_extract(data, '$.userId') = ? LIMIT 1;`, args: [cleanUid] }).catch(() => null),
                tursoClient.execute({ sql: `SELECT id FROM smm_documents WHERE collection = 'deposits' AND json_extract(data, '$.userId') = ? LIMIT 1;`, args: [cleanUid] }).catch(() => null)
              ]);
              if (
                (oCheck?.rows?.length || 0) > 0 ||
                (dCheck?.rows?.length || 0) > 0 ||
                (ordDocCheck?.rows?.length || 0) > 0 ||
                (depDocCheck?.rows?.length || 0) > 0
              ) {
                hasPriorActivityInDb = true;
              }
            } catch (e) {}
          }
          if (!hasPriorActivityInDb) {
            let claimed = true;
            if (tursoClient) {
              const lockRes = await tursoClient.execute({
                sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('welcome_bonus_claims', ?, ?, ?) ON CONFLICT(collection, id) DO NOTHING;`,
                args: [claimKey, JSON.stringify({ uid: cleanUid, email: cleanEmail, amount: welcomeBonus, claimedAt: new Date().toISOString() }), new Date().toISOString()]
              }).catch(() => null);
              claimed = !!lockRes && lockRes.rowsAffected > 0;
            }
            if (claimed) {
              newBal = welcomeBonus;
              markWelcomeCredited = true;
              bonusJustCredited = true;
            }
          }
        }

        const resolvedEmail = existing.email || cleanEmail || "";
        const resolvedName = (existing.displayName && existing.displayName !== "User")
          ? existing.displayName
          : (displayName && displayName !== "User" ? displayName : (resolvedEmail ? resolvedEmail.split("@")[0] : "User"));

        finalUser = {
          ...existing,
          id: cleanUid,
          uid: cleanUid,
          email: resolvedEmail,
          userEmail: existing.userEmail || resolvedEmail,
          displayName: resolvedName,
          photoURL: existing.photoURL || photoURL || "",
          role: isAdminUser ? "admin" : "student",
          balance: newBal,
          bonusCredited: Boolean(existing.bonusCredited || markWelcomeCredited),
          welcomeBonusCredited: markWelcomeCredited,
          welcomeBonusAmount: existing.welcomeBonusAmount ?? (bonusJustCredited ? welcomeBonus : 0)
        };

        if (bonusJustCredited || !existing.email || existing.uid !== cleanUid) {
          finalUser.updatedAt = new Date().toISOString();
          await setTursoDoc("users", cleanUid, finalUser).catch(() => {});
          await setDocSafe("users", cleanUid, finalUser).catch(() => {});
          serverCache.users.set(cleanUid, { data: finalUser, time: Date.now() });
          savePersistentCache();
        }
      }

      return res.json({
        success: true,
        user: finalUser,
        bonusJustCredited,
        welcomeBonusAmount: welcomeBonus
      });
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get("/api/user/api-key", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    try {
      const uDoc = await getTursoDoc("users", authUser.uid) || (await getDocSafe("users", authUser.uid).catch(() => null))?.data() || {};
      return res.json({ success: true, apiKey: String(uDoc.apiKey || "") });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/user/api-key", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    try {
      return await withUserWalletLockServer(authUser.uid, async () => {
        const uDoc = await getTursoDoc("users", authUser.uid) || (await getDocSafe("users", authUser.uid).catch(() => null))?.data() || {};
        const newKey = "smm_" + crypto.randomBytes(24).toString("hex");
        const nowIso = new Date().toISOString();
        const updatedUser = { ...uDoc, id: authUser.uid, uid: authUser.uid, apiKey: newKey, updatedAt: nowIso };
        const tursoClient = getTursoClient();
        if (tursoClient) {
          await tursoClient.execute({
            sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
            args: [JSON.stringify(updatedUser), nowIso, authUser.uid]
          }).catch(() => {});
        }
        await setTursoDoc("users", authUser.uid, updatedUser).catch(() => {});
        await setDocSafe("users", authUser.uid, updatedUser).catch(() => {});
        serverCache.users.set(authUser.uid, { data: updatedUser, time: Date.now() });
        savePersistentCache();
        return res.json({ success: true, apiKey: newKey });
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message });
    }
  });

  app.post("/api/admin/restore-all-balances", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        console.warn(`[SECURITY] Blocked unauthorized restore balances attempt from IP: ${req.ip}`);
        return res.status(403).json({ success: false, error: "Access Denied: Administrator authentication required." });
      }
      console.log(`[RESTORE-BALANCES] Starting balance reconciliation...`);
      const userApprovedMap = new Map<string, number>();
      const userOrdersMap = new Map<string, number>();

      // 1. Calculate from in-memory and persistent deposits
      serverCache.deposits.forEach((dep: any) => {
        const d = dep?.data || dep;
        const uId = d.userId || d.user_id;
        if (uId && d.status === "approved") {
          const amt = Number(d.amount || 0);
          userApprovedMap.set(uId, (userApprovedMap.get(uId) || 0) + amt);
        }
      });

      // Also query Turso approved deposits
      try {
        const client = getTursoClient();
        if (client) {
          const res = await client.execute(`SELECT * FROM smm_deposits WHERE status = 'approved' OR status = 'completed';`);
          for (const row of res.rows) {
            const uId = String(row.user_id || "");
            const amt = Number(row.amount || 0);
            if (uId && amt > 0) {
              if (!userApprovedMap.has(uId)) {
                userApprovedMap.set(uId, amt);
              } else {
                userApprovedMap.set(uId, Math.max(userApprovedMap.get(uId)! , amt));
              }
            }
          }
        }
      } catch (e: any) {
        console.warn("[RESTORE-BALANCES] Error fetching deposits from Turso:", e.message);
      }

      // 2. Calculate orders
      serverCache.orders.forEach((ord: any) => {
        const o = ord?.data || ord;
        const uId = o.userId || o.user_id;
        if (uId && o.status !== "Failed" && o.status !== "Cancelled") {
          const price = Number(o.totalPrice || o.total_price || 0);
          userOrdersMap.set(uId, (userOrdersMap.get(uId) || 0) + price);
        }
      });

      const restoredList: any[] = [];
      for (const [uId, totalDep] of userApprovedMap.entries()) {
        const totalOrd = userOrdersMap.get(uId) || 0;
        const calculatedBalance = Math.max(0, Number((totalDep - totalOrd).toFixed(2)));
        
        const cachedUser = serverCache.users.get(uId);
        const existingData = cachedUser ? (cachedUser.data || cachedUser) : {};
        const currentBal = Number(existingData.balance ?? existingData.walletBalance ?? 0);

        if (calculatedBalance > currentBal) {
          console.log(`[RESTORE-BALANCES] Restoring User ${uId}: Old Bal ₹${currentBal} -> New Bal ₹${calculatedBalance}`);
          const updatedUser = { ...existingData, uid: uId, balance: calculatedBalance, updatedAt: new Date().toISOString() };
          serverCache.users.set(uId, { data: updatedUser, time: Date.now() });
          
          if (!useRestFallback && adminSdkSucceeded) {
            fdb.collection("users").doc(uId).set({ balance: calculatedBalance }, { merge: true }).catch(() => {});
          }
          
          restoredList.push({ userId: uId, oldBalance: currentBal, restoredBalance: calculatedBalance });
        }
      }

      savePersistentCache();
      return res.json({ success: true, count: restoredList.length, restored: restoredList });
    } catch (err: any) {
      console.error("[RESTORE-BALANCES-ERR] Failed:", err.message);
      return res.status(500).json({ error: err.message });
    }
  });

  const ALLOWED_DB_COLLECTIONS = new Set([
    "courses", "services", "settings", "providers", "users", "orders",
    "deposits", "transactions", "withdrawals", "payment_intents",
    "bank_alerts", "api_keys", "sms_forwarder_logs", "sms_forwarder_pool",
    "pending_user_utrs", "referral_regs", "referral_claims",
    "welcome_bonus_claims", "gateway_orders", "claimed_payments"
  ]);
  const ADMIN_ONLY_DB_COLLECTIONS = new Set([
    "providers", "bank_alerts", "api_keys", "sms_forwarder_logs",
    "sms_forwarder_pool", "pending_user_utrs", "payment_intents",
    "withdrawals", "referral_regs", "referral_claims",
    "welcome_bonus_claims", "gateway_orders", "claimed_payments"
  ]);

  app.post("/api/db/get", async (req, res) => {
    const { collection, id } = req.body || {};
    if (!collection || !id || !ALLOWED_DB_COLLECTIONS.has(String(collection))) {
      return res.status(400).json({ error: "Invalid or unsupported collection" });
    }
    const authUser = await getAuthUser(req);
    const isAdmin = !!(authUser && authUser.isAdmin);
    if (ADMIN_ONLY_DB_COLLECTIONS.has(collection) && !isAdmin) {
      return res.status(403).json({ error: "Access Denied: Admin authorization required." });
    }
    if (collection === "settings" && id !== "payment" && !isAdmin) {
      return res.status(403).json({ error: "Access Denied: Admin authorization required." });
    }
    if (collection === "users" && !isAdmin) {
      if (!authUser || String(id) !== authUser.uid) {
        return res.status(403).json({ error: "Access Denied: Cannot read another user profile." });
      }
    }
    const forceFresh = req.body.fresh === true;
    const snap = await getDocSafe(collection, id, req.headers.authorization as string, forceFresh);
    if (!snap.exists) {
      return res.json({ success: false, error: "Document not found" });
    }
    let data = snap.data();
    if (["orders", "deposits", "transactions"].includes(collection) && !isAdmin) {
      const ownerId = String(data?.userId || data?.user_id || "").trim();
      if (!authUser || ownerId !== authUser.uid) {
        return res.status(403).json({ error: "Access Denied: Document belongs to another user." });
      }
    }
    if (collection === "settings" && !isAdmin) {
      data = sanitizePublicSettings(data);
    }
    return res.json({ success: true, data });
  });

  app.post("/api/db/list", async (req, res) => {
    const { collection: collect, limit: pageSize = 100, fresh = false } = req.body || {};
    if (!collect || !ALLOWED_DB_COLLECTIONS.has(String(collect))) {
      return res.status(400).json({ error: "Invalid or unsupported collection" });
    }
    const authUser = await getAuthUser(req);
    const isAdmin = !!(authUser && authUser.isAdmin);
    if (ADMIN_ONLY_DB_COLLECTIONS.has(collect) && !isAdmin) {
      return res.status(403).json({ error: "Access Denied: Admin authorization required." });
    }
    if (["users", "deposits", "orders", "transactions"].includes(collect) && !isAdmin) {
      if (!authUser) {
        return res.status(401).json({ error: "Authentication required." });
      }
      return res.status(403).json({ error: "Access Denied: Use your account history endpoints." });
    }
    const safeLimit = Math.min(Math.max(Number(pageSize) || 100, 1), 200);
    const sanitizeDocsIfPublic = (items: any[]) =>
      collect === "settings" && !isAdmin ? items.map((item) => sanitizePublicSettings(item)) : items;

    if (!fresh) {
      if (collect === "courses" && serverCache.courses.size > 0) {
        const list = Array.from(serverCache.courses.values()).map((c: any) => c.data || c);
        return res.json({ success: true, data: list.slice(0, safeLimit) });
      }
      if (collect === "providers" && serverCache.providers.size > 0) {
        const list = Array.from(serverCache.providers.values()).map((p: any) => p.data || p);
        return res.json({ success: true, data: list.slice(0, safeLimit) });
      }
      if (collect === "deposits" && serverCache.deposits.size > 0) {
        const list = Array.from(serverCache.deposits.values())
          .map((d: any) => d.data || d)
          .sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        return res.json({ success: true, data: list.slice(0, safeLimit) });
      }
      if (collect === "orders" && serverCache.latestOrders.length > 0) {
        return res.json({ success: true, data: serverCache.latestOrders.slice(0, safeLimit) });
      }
    }

    if (collect === "courses" || collect === "providers") {
      const combinedMap = new Map<string, any>();
      const localDocs = listLocalDocs(collect, 500);
      if (localDocs && Array.isArray(localDocs)) {
        localDocs.forEach(item => { if (item && item.id) combinedMap.set(item.id, item); });
      }

      const cacheStore = collect === "courses" ? serverCache.courses : serverCache.providers;
      cacheStore.forEach((val, id) => {
        const d = val?.data || val;
        if (d && (d.id || id)) combinedMap.set(d.id || id, d);
      });

      try {
        const snap = await listDocsSafe(collect, req.headers.authorization as string, fresh);
        if (snap && snap.docs && snap.docs.length > 0) {
          snap.docs.forEach(doc => {
            const d = typeof doc.data === "function" ? doc.data() : doc.data;
            if (d) combinedMap.set(doc.id, { id: doc.id, ...d });
          });
        }
      } catch (e) {}

      combinedMap.forEach((data, id) => {
        cacheStore.set(id, { data, time: Date.now() });
        try { setLocalDoc(collect, id, data); } catch (err) {}
      });
      savePersistentCache();

      const mergedList = Array.from(combinedMap.values());
      return res.json({ success: true, data: mergedList.slice(0, safeLimit) });
    }

    if (collect === "settings" || collect === "users" || fresh) {
      try {
        const snap = await listDocsSafe(collect, req.headers.authorization as string, fresh);
        if (snap && snap.docs && snap.docs.length > 0) {
          const docs = snap.docs.map(doc => {
            const d = typeof doc.data === "function" ? doc.data() : doc.data;
            return { id: doc.id, ...d };
          });
          return res.json({ success: true, data: sanitizeDocsIfPublic(docs.slice(0, safeLimit)) });
        }
      } catch (e) {}
    }

    const localList = listLocalDocs(collect, safeLimit);
    if (localList.length > 0) {
      return res.json({ success: true, data: sanitizeDocsIfPublic(localList) });
    }
    
    return res.json({ success: true, data: [] });
  });

  app.post("/api/db/add", async (req, res) => {
    const { collection, data } = req.body || {};
    if (!collection || !ALLOWED_DB_COLLECTIONS.has(String(collection))) {
      return res.status(400).json({ error: "Invalid or unsupported collection" });
    }
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    if (!authUser.isAdmin) {
      if (["courses", "services", "settings", "users", ...ADMIN_ONLY_DB_COLLECTIONS].includes(collection)) {
        return res.status(403).json({ error: "Access Denied: Admin authorization required." });
      }
      if (collection === "deposits") {
        return res.status(403).json({ error: "Use the deposit verification endpoint." });
      }
      if (collection === "orders") {
        return res.status(403).json({ error: "Use the order placement endpoint." });
      }
      if (!data || typeof data !== "object") {
        return res.status(400).json({ error: "Invalid document payload." });
      }
      data.userId = authUser.uid;
      data.userEmail = authUser.email;
    }
    
    try {
      const result = await addDocSafe(collection, data, req.headers.authorization as string);
      res.json({ success: !!result, id: typeof result === 'string' ? result : (result as any)?.id });
    } catch (err: any) {
      console.error(`[DB-ADD-ERR] Failed to add to ${collection}:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/db/set", async (req, res) => {
    const { collection, id, data } = req.body || {};
    if (!collection || !id || !ALLOWED_DB_COLLECTIONS.has(String(collection))) {
      return res.status(400).json({ error: "Missing or invalid collection or id" });
    }
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const isAdmin = authUser.isAdmin === true;

    if (!isAdmin) {
      if (["courses", "services", "settings", ...ADMIN_ONLY_DB_COLLECTIONS].includes(collection)) {
        return res.status(403).json({ error: "Access Denied: Admin authorization required." });
      }
      if (collection === "users") {
        if (String(id) !== authUser.uid) {
          return res.status(403).json({ error: "Access Denied: Cannot modify another user." });
        }
        if (data && typeof data === "object") {
          for (const k of [
            "balance", "walletBalance", "wallet_balance", "referralBalance",
            "totalReferrals", "referralEarningsTotal", "role", "isAdmin",
            "bonusCredited", "welcomeBonusCredited", "welcomeBonusAmount",
            "referredBy", "referredByCounted", "isBlocked", "blocked"
          ]) {
            delete data[k];
          }
        }
      } else if (collection === "deposits" || collection === "orders" || collection === "transactions") {
        return res.status(403).json({ error: "Access Denied: Direct writes to financial collections are disabled." });
      }
    }

    try {
      const success = await setDocSafe(collection, id, data, req.headers.authorization as string);
      res.json({ success });
      if (collection === "providers" && req.headers.authorization) {
        syncProvidersToSettings(req.headers.authorization as string).catch(console.error);
      }
    } catch (err: any) {
      console.error(`[DB-SET-ERR] Failed to set ${collection}/${id}:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/db/update", async (req, res) => {
    const { collection, id, data } = req.body || {};
    if (!collection || !id || !ALLOWED_DB_COLLECTIONS.has(String(collection))) {
      return res.status(400).json({ error: "Missing or invalid collection or id" });
    }
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const isAdmin = authUser.isAdmin === true;

    if (!isAdmin) {
      if (["courses", "services", "settings", ...ADMIN_ONLY_DB_COLLECTIONS].includes(collection)) {
        return res.status(403).json({ error: "Access Denied: Admin authorization required." });
      }
      if (collection === "users") {
        if (String(id) !== authUser.uid) {
          return res.status(403).json({ error: "Access Denied: Cannot modify another user." });
        }
        if (data && typeof data === "object") {
          for (const k of [
            "balance", "walletBalance", "wallet_balance", "referralBalance",
            "totalReferrals", "referralEarningsTotal", "role", "isAdmin",
            "bonusCredited", "welcomeBonusCredited", "welcomeBonusAmount",
            "referredBy", "referredByCounted", "isBlocked", "blocked"
          ]) {
            delete data[k];
          }
        }
      } else if (collection === "deposits" || collection === "orders" || collection === "transactions") {
        return res.status(403).json({ error: "Access Denied: Direct updates to financial collections are disabled." });
      }
    }

    try {
      const success = await updateDocSafe(collection, id, data, req.headers.authorization as string);
      res.json({ success });
      if (collection === "providers" && req.headers.authorization) {
        syncProvidersToSettings(req.headers.authorization as string).catch(console.error);
      }
    } catch (err: any) {
      console.error(`[DB-UPDATE-ERR] Failed to update ${collection}/${id}:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/db/delete", async (req, res) => {
    const { collection, id } = req.body || {};
    if (!collection || !id || !ALLOWED_DB_COLLECTIONS.has(String(collection))) {
      return res.status(400).json({ error: "Missing or invalid collection or id" });
    }
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ error: "Access Denied: Admin authorization required." });
    }
    
    try {
      const success = await deleteDocSafe(collection, id);
      res.json({ success });
    } catch (err: any) {
      console.error(`[DB-DELETE-ERR] Failed to delete ${collection}/${id}:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });

  // Admin diagnostic endpoint to inspect recent orders
  app.get("/api/debug-orders", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      let ordersList: any[] = [];
      if (!useRestFallback) {
        try {
          const snap = await fdb.collection("orders").orderBy("createdAt", "desc").limit(15).get();
          ordersList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch (e: any) {
          if (e.message?.includes("permissions") || e.message?.includes("PERMISSION_DENIED") || e.code === 7) {
            console.warn("[DEBUG-ORDERS] Permission denied on orders fetch. Activating REST fallback.");
            useRestFallback = true;
          } else {
            throw e;
          }
        }
      }

      if (useRestFallback) {
        const queryRes = await runQueryREST({
          structuredQuery: {
            from: [{ collectionId: "orders" }],
            orderBy: [{
              field: { fieldPath: "createdAt" },
              direction: "DESCENDING"
            }],
            limit: 15
          }
        });
        ordersList = queryRes.map(item => ({ id: item.id, ...item.data() }));
      }
      res.json({ success: true, count: ordersList.length, orders: ordersList });
    } catch (e: any) {
      console.error("[DEBUG] Error fetching orders debug data:", e.message);
      res.status(500).json({ success: false, error: e.message });
    }
  });

  // Razorpay
  app.post("/api/razorpay/create-order", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ error: "Authentication required." });
      }
      const uDocCheck = (await getTursoDoc("users", authUser.uid)) || (await getDocSafe("users", authUser.uid).catch(() => null))?.data();
      if (uDocCheck?.isBlocked === true || uDocCheck?.blocked === true) {
        return res.status(403).json({ error: "Account is suspended." });
      }
      const amt = Number(req.body?.amount || 0);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
        return res.status(400).json({ error: "Invalid deposit amount." });
      }
      const sS = await getDocSafe("settings", "payment");
      const s = sS.data() || {};
      if (!s.razorpayKeyId || !s.razorpayKeySecret) {
        return res.status(400).json({ error: "Razorpay gateway is not configured." });
      }
      const rzp = new Razorpay({ key_id: s.razorpayKeyId, key_secret: s.razorpayKeySecret });
      const order = await rzp.orders.create({
        amount: Math.round(amt * 100),
        currency: "INR",
        receipt: `r_${Date.now()}`,
        notes: { userId: authUser.uid, userEmail: authUser.email || "" }
      });
      await setDocSafe("gateway_orders", String(order.id), {
        id: String(order.id),
        gateway: "razorpay",
        userId: authUser.uid,
        userEmail: authUser.email || "",
        amount: amt,
        currency: "INR",
        status: "created",
        createdAt: new Date().toISOString()
      });
      res.json({ success: true, order });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  app.post("/api/razorpay/verify", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ error: "Authentication required." });
      }
      const orderId = String(req.body?.razorpay_order_id || "").trim();
      const paymentId = String(req.body?.razorpay_payment_id || "").trim();
      const signature = String(req.body?.razorpay_signature || "").trim();
      if (!orderId || !paymentId || !signature) {
        return res.status(400).json({ error: "Missing Razorpay payment verification fields." });
      }
      const sS = await getDocSafe("settings", "payment");
      const keyId = String(sS.data()?.razorpayKeyId || "").trim();
      const secret = String(sS.data()?.razorpayKeySecret || "").trim();
      if (!keyId || !secret) {
        return res.status(400).json({ error: "Razorpay gateway is not configured." });
      }
      const hmac = crypto.createHmac("sha256", secret).update(orderId + "|" + paymentId).digest("hex");
      if (!safeTimingEqual(hmac, signature)) {
        return res.status(400).json({ error: "Invalid sig" });
      }

      // Verify payment state & authoritative amount directly with Razorpay API
      const rzp = new Razorpay({ key_id: keyId, key_secret: secret });
      const [rzpPayment, rzpOrder] = await Promise.all([
        rzp.payments.fetch(paymentId),
        rzp.orders.fetch(orderId).catch(() => null)
      ]);
      if (!rzpPayment || rzpPayment.order_id !== orderId) {
        return res.status(400).json({ error: "Payment order mismatch." });
      }
      if (!["captured", "authorized"].includes(String(rzpPayment.status || "").toLowerCase())) {
        return res.status(400).json({ error: `Payment not completed (status: ${rzpPayment.status}).` });
      }

      const gwOrder = (await getTursoDoc("gateway_orders", orderId)) || (await getDocSafe("gateway_orders", orderId).catch(() => null))?.data();
      const ownerUid = String(gwOrder?.userId || rzpOrder?.notes?.userId || "").trim();
      if (!ownerUid) {
        return res.status(400).json({ error: "Order ownership record not found." });
      }
      if (!authUser.isAdmin && ownerUid !== authUser.uid) {
        return res.status(403).json({ error: "Forbidden: Order belongs to another user." });
      }

      const rzpAmt = Number(Number(rzpPayment.amount || 0) / 100);
      if (!Number.isFinite(rzpAmt) || rzpAmt <= 0) {
        return res.status(400).json({ error: "Invalid verified Razorpay amount." });
      }

      // 0. Turso SQL Permanent Atomic Lock (only after cryptographic & server verification):
      const atomicLock = await tryClaimPaymentInTurso(
        [paymentId, orderId],
        { paymentId, orderId, userId: ownerUid, amount: rzpAmt, method: "razorpay" }
      );

      if (!atomicLock.claimed) {
        console.log(`[RAZORPAY-BLOCKED] Payment ${paymentId} already processed.`);
        return res.json({ success: true, message: "Already processed" });
      }

      await adjustUserBalanceSafe(ownerUid, rzpAmt, req.headers.authorization as string);
      await addDocSafe("deposits", {
        userId: ownerUid,
        userEmail: gwOrder?.userEmail || authUser.email || "",
        amount: rzpAmt,
        utr: paymentId,
        orderId,
        gateway: "Razorpay",
        status: "approved",
        createdAt: new Date().toISOString()
      });
      await setDocSafe("gateway_orders", orderId, { ...(gwOrder || {}), id: orderId, status: "paid", paymentId, paidAmount: rzpAmt, updatedAt: new Date().toISOString() }).catch(() => {});
      await creditReferralCommissionInTurso(ownerUid, rzpAmt, paymentId);
      res.json({ success: true, amount: rzpAmt });
    } catch (e: any) { res.status(500).json({ error: e.message }); }
  });

  // Paytm Signature and Encryption helpers (matching official Paytm merchant API AES-128-CBC)
  function encryptPaytm(toEncrypt: string, key: string) {
    const iv = "@@@@&&&&####$$$$";
    const cipher = crypto.createCipheriv("aes-128-cbc", Buffer.from(key), Buffer.from(iv));
    let encrypted = cipher.update(toEncrypt, "utf8", "base64");
    encrypted += cipher.final("base64");
    return encrypted;
  }

  function generatePaytmSignature(params: string, key: string) {
    const salt = crypto.randomBytes(4).toString("hex"); 
    const stringToSign = params + "|" + salt;
    const hash = crypto.createHash("sha256").update(stringToSign).digest("hex");
    return encryptPaytm(hash + salt, key);
  }

  // PhonePe Create Order
  app.post("/api/phonepe/create-order", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ error: "Authentication required." });
      }
      const amt = Number(req.body?.amount || 0);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
        return res.status(400).json({ error: "Invalid amount" });
      }
      const userId = authUser.uid;
      const userEmail = authUser.email || "";
      const uDocCheck = (await getTursoDoc("users", userId)) || (await getDocSafe("users", userId).catch(() => null))?.data();
      if (uDocCheck?.isBlocked === true || uDocCheck?.blocked === true) {
        return res.status(403).json({ error: "Account is suspended." });
      }

      const sS = await getDocSafe("settings", "payment");
      const s = sS.data();
      if (!s || !s.phonepeEnabled) {
        return res.status(400).json({ error: "PhonePe gateway is not enabled by admin" });
      }

      const merchantId = s.phonepeMerchantId;
      const saltKey = s.phonepeSaltKey;
      const saltIndex = s.phonepeSaltIndex || "1";
      const env = s.phonepeEnv || "sandbox";

      const merchantTransactionId = `TXN_${userId}_${Date.now()}_${crypto.randomInt(100000, 999999)}`;
      
      const baseOrigin = String(process.env.APP_URL || "https://www.pyaresmmpanel.com").replace(/\/+$/, "");

      await setDocSafe("gateway_orders", merchantTransactionId, {
        id: merchantTransactionId,
        gateway: "phonepe",
        userId,
        userEmail,
        amount: amt,
        status: "created",
        createdAt: new Date().toISOString()
      });

      const payload = {
        merchantId: merchantId,
        merchantTransactionId: merchantTransactionId,
        merchantUserId: userId,
        amount: Math.round(amt * 100), // in paise
        redirectUrl: `${baseOrigin}/api/phonepe/callback?transactionId=${encodeURIComponent(merchantTransactionId)}`,
        redirectMode: "REDIRECT",
        callbackUrl: `${baseOrigin}/api/phonepe/callback?transactionId=${encodeURIComponent(merchantTransactionId)}`,
        paymentInstrument: {
          type: "PAY_PAGE"
        }
      };

      const base64Payload = Buffer.from(JSON.stringify(payload)).toString("base64");
      const stringToSign = base64Payload + "/pg/v1/pay" + saltKey;
      const sha256 = crypto.createHash("sha256").update(stringToSign).digest("hex");
      const xVerify = sha256 + "###" + saltIndex;

      const apiEndpoint = env === "production"
        ? "https://api.phonepe.com/apis/hermes/pg/v1/pay"
        : "https://api-preprod.phonepe.com/apis/pg-sandbox/pg/v1/pay";

      console.log(`[PHONEPE-INIT] Initiating transaction ${merchantTransactionId} for amount ₹${amt}`);
      const response = await axios.post(apiEndpoint, {
        request: base64Payload
      }, {
        headers: {
          "Content-Type": "application/json",
          "X-VERIFY": xVerify,
          "accept": "application/json"
        }
      });

      if (response.data && response.data.success && response.data.data.instrumentResponse?.redirectInfo?.url) {
        res.json({
          success: true,
          redirectUrl: response.data.data.instrumentResponse.redirectInfo.url,
          transactionId: merchantTransactionId
        });
      } else {
        throw new Error(response.data.message || "Failed to get redirect URL from PhonePe");
      }
    } catch (e: any) {
      console.error("[PHONEPE-ERROR]", e.response?.data || e.message);
      res.status(500).json({ error: e.response?.data?.message || e.message });
    }
  });

  // PhonePe Callback/Webhook
  const handlePhonePeCallback = async (req: any, res: any) => {
    try {
      console.log("[PHONEPE-CALLBACK] Callback received:", req.method);
      
      const sS = await getDocSafe("settings", "payment");
      const s = sS.data();
      if (!s || !s.phonepeMerchantId || !s.phonepeSaltKey) {
        return res.status(400).send("<h2>Payment Settings Not Found</h2>");
      }

      const merchantId = s.phonepeMerchantId;
      const saltKey = s.phonepeSaltKey;
      const saltIndex = s.phonepeSaltIndex || "1";
      const env = s.phonepeEnv || "sandbox";

      let transactionId = String(req.query.transactionId || req.query.merchantTransactionId || req.body?.transactionId || req.body?.merchantTransactionId || "").trim();

      // If PhonePe posted a base64 response body, verify X-VERIFY header first
      if (req.body && req.body.response && typeof req.body.response === "string") {
        const hdrVerify = String(req.headers["x-verify"] || "").trim();
        const expectedSig = crypto.createHash("sha256").update(req.body.response + saltKey).digest("hex") + "###" + saltIndex;
        if (!hdrVerify || !safeTimingEqual(hdrVerify, expectedSig)) {
          return res.status(403).send("<h2>Invalid PhonePe callback signature</h2>");
        }
        try {
          const decoded = JSON.parse(Buffer.from(req.body.response, "base64").toString("utf-8"));
          if (decoded.data?.merchantTransactionId) {
            transactionId = String(decoded.data.merchantTransactionId).trim();
          }
        } catch (deErr) {
          console.error("[PHONEPE-CALLBACK] Error decoding body response:", deErr);
        }
      }

      if (!transactionId) {
        return res.status(400).send("<h2>Invalid PhonePe callback transaction. Missing Transaction ID.</h2>");
      }

      // Bind transaction to server-created gateway order record (never trust userId/amount from query string!)
      const gwOrder = (await getTursoDoc("gateway_orders", transactionId)) || (await getDocSafe("gateway_orders", transactionId).catch(() => null))?.data();
      if (!gwOrder || !gwOrder.userId) {
        return res.status(404).send("<h2>Unknown or expired transaction reference.</h2>");
      }
      const userId = String(gwOrder.userId);
      const userEmail = String(gwOrder.userEmail || "not-provided");

      // Secure Status Check Call (Server to Server API)
      const statusUrl = env === "production"
        ? `https://api.phonepe.com/apis/hermes/pg/v1/status/${merchantId}/${transactionId}`
        : `https://api-preprod.phonepe.com/apis/pg-sandbox/pg/v1/status/${merchantId}/${transactionId}`;

      const stringToSign = `/pg/v1/status/${merchantId}/${transactionId}` + saltKey;
      const sha256 = crypto.createHash("sha256").update(stringToSign).digest("hex");
      const xVerify = sha256 + "###" + saltIndex;

      console.log(`[PHONEPE-VERIFY] Querying PhonePe status for transaction ${transactionId}`);
      const response = await axios.get(statusUrl, {
        headers: {
          "Content-Type": "application/json",
          "X-VERIFY": xVerify,
          "X-MERCHANT-ID": merchantId,
          "accept": "application/json"
        }
      });

      console.log("[PHONEPE-VERIFY] Response code:", response.data?.code);

      if (response.data && response.data.code === "PAYMENT_SUCCESS") {
        const finalAmount = Number(Number(response.data.data?.amount || 0) / 100);
        if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
          return res.status(400).send("<h2>Invalid verified payment amount.</h2>");
        }

        const atomicClaim = await tryClaimPaymentInTurso(
          [transactionId],
          { transactionId, userId, amount: finalAmount, method: "phonepe" }
        );

        if (atomicClaim.claimed) {
          console.log(`[PHONEPE-VERIFY] Processing credit of ₹${finalAmount} for user ${userId}`);
          await adjustUserBalanceSafe(userId, finalAmount);
          await addDocSafe("deposits", {
            userId,
            userEmail,
            amount: finalAmount,
            utr: transactionId,
            screenshotUrl: "",
            status: "approved",
            type: "deposit",
            gateway: "PhonePe",
            createdAt: new Date().toISOString()
          });
          await setDocSafe("gateway_orders", transactionId, { ...gwOrder, status: "paid", paidAmount: finalAmount, updatedAt: new Date().toISOString() }).catch(() => {});
          await creditReferralCommissionInTurso(userId, finalAmount, transactionId);
        }

        return res.send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background-color: #f7f9fc;">
              <div style="background-color: white; padding: 40px; border-radius: 20px; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 400px; width: 100%;">
                <div style="color: #4caf50; font-size: 60px; margin-bottom: 20px;">✓</div>
                <h2 style="color: #333; margin-bottom: 10px;">Payment Successful!</h2>
                <p style="color: #666; font-size: 14px; margin-bottom: 25px;">₹${finalAmount.toFixed(2)} has been successfully added to your wallet.</p>
                <button onclick="window.location.href='/profile'" style="background-color: #6366f1; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: bold; cursor: pointer; font-size: 14px;">Go back to Profile</button>
              </div>
            </body>
          </html>
        `);
      } else {
        console.warn(`[PHONEPE-VERIFY] Payment status was not success:`, response.data?.code);
        return res.send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background-color: #f7f9fc;">
              <div style="background-color: white; padding: 40px; border-radius: 20px; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 400px; width: 100%;">
                <div style="color: #f44336; font-size: 60px; margin-bottom: 20px;">✗</div>
                <h2 style="color: #333; margin-bottom: 10px;">Payment Failed!</h2>
                <p style="color: #666; font-size: 14px; margin-bottom: 25px;">Payment was not completed. If funds were deducted, they will be refunded shortly.</p>
                <button onclick="window.location.href='/profile'" style="background-color: #6366f1; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: bold; cursor: pointer; font-size: 14px;">Try Again</button>
              </div>
            </body>
          </html>
        `);
      }
    } catch (e: any) {
      console.error("[PHONEPE-CALLBACK-ERROR]", e.message);
      return res.send(`
        <html>
          <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background-color: #f7f9fc;">
            <div style="background-color: white; padding: 40px; border-radius: 20px; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 400px; width: 100%;">
              <div style="color: #ff9800; font-size: 60px; margin-bottom: 20px;">⚠</div>
              <h2 style="color: #333; margin-bottom: 10px;">Payment Verification Pending</h2>
              <p style="color: #666; font-size: 14px; margin-bottom: 25px;">There was a temporary connection delay with the gateway. Your balance will update automatically in a few minutes.</p>
              <button onclick="window.location.href='/profile'" style="background-color: #6366f1; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: bold; cursor: pointer; font-size: 14px;">Go back to Profile</button>
            </div>
          </body>
        </html>
      `);
    }
  };

  app.get("/api/phonepe/callback", handlePhonePeCallback);
  app.post("/api/phonepe/callback", handlePhonePeCallback);

  // Paytm Create Order
  app.post("/api/paytm/create-order", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ error: "Authentication required." });
      }
      const amt = Number(req.body?.amount || 0);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
        return res.status(400).json({ error: "Invalid amount" });
      }
      const userId = authUser.uid;
      const userEmail = authUser.email || "";
      const uDocCheck = (await getTursoDoc("users", userId)) || (await getDocSafe("users", userId).catch(() => null))?.data();
      if (uDocCheck?.isBlocked === true || uDocCheck?.blocked === true) {
        return res.status(403).json({ error: "Account is suspended." });
      }

      const sS = await getDocSafe("settings", "payment");
      const s = sS.data();
      if (!s || !s.paytmEnabled) {
        return res.status(400).json({ error: "Paytm gateway is not enabled by admin" });
      }

      const mid = s.paytmMid;
      const mkey = s.paytmMerchantKey;
      const env = s.paytmEnv || "sandbox";

      const orderId = `PAYTM_${userId}_${Date.now()}_${crypto.randomInt(100000, 999999)}`;
      const baseOrigin = String(process.env.APP_URL || "https://www.pyaresmmpanel.com").replace(/\/+$/, "");

      await setDocSafe("gateway_orders", orderId, {
        id: orderId,
        gateway: "paytm",
        userId,
        userEmail,
        amount: amt,
        status: "created",
        createdAt: new Date().toISOString()
      });

      const callbackUrl = `${baseOrigin}/api/paytm/callback`;

      const paytmParamsBody = {
        requestType: "Payment",
        mid: mid,
        websiteName: env === "production" ? "DEFAULT" : "WEBSTAGING",
        orderId: orderId,
        callbackUrl: callbackUrl,
        txnAmount: {
          value: amt.toFixed(2),
          currency: "INR"
        },
        userInfo: {
          custId: userId
        }
      };

      const bodyString = JSON.stringify(paytmParamsBody);
      const signature = generatePaytmSignature(bodyString, mkey);

      const apiEndpoint = env === "production"
        ? `https://securegw.paytm.in/theia/api/v1/initiateTransaction?mid=${mid}&orderId=${orderId}`
        : `https://securegw-stage.paytm.in/theia/api/v1/initiateTransaction?mid=${mid}&orderId=${orderId}`;

      console.log(`[PAYTM-INIT] Initiating transaction ${orderId} for amount ₹${amt}`);
      const response = await axios.post(apiEndpoint, {
        body: paytmParamsBody,
        head: {
          signature: signature
        }
      }, {
        headers: {
          "Content-Type": "application/json"
        }
      });

      if (response.data && response.data.body && response.data.body.txnToken) {
        const txnToken = response.data.body.txnToken;
        const checkoutPageUrl = env === "production"
          ? `https://securegw.paytm.in/theia/api/v1/showPaymentPage?mid=${mid}&orderId=${orderId}`
          : `https://securegw-stage.paytm.in/theia/api/v1/showPaymentPage?mid=${mid}&orderId=${orderId}`;

        res.json({
          success: true,
          txnToken: txnToken,
          orderId: orderId,
          mid: mid,
          checkoutPageUrl: checkoutPageUrl
        });
      } else {
        throw new Error(response.data?.body?.resultInfo?.resultMsg || "Failed to initiate Paytm transaction");
      }
    } catch (e: any) {
      console.error("[PAYTM-ERROR]", e.message);
      res.status(500).json({ error: e.message });
    }
  });

  // Paytm Callback (POST from Paytm system)
  app.post("/api/paytm/callback", async (req, res) => {
    try {
      console.log("[PAYTM-CALLBACK] Callback received");
      const { ORDERID, TXNID } = req.body || {};
      const orderIdStr = String(ORDERID || "").trim();
      if (!orderIdStr) {
        return res.status(400).send("<h2>Invalid Paytm callback. Missing Order ID.</h2>");
      }

      const sS = await getDocSafe("settings", "payment");
      const s = sS.data();
      if (!s || !s.paytmMid || !s.paytmMerchantKey) {
        return res.status(400).send("<h2>Payment Settings Not Found</h2>");
      }

      const gwOrder = (await getTursoDoc("gateway_orders", orderIdStr)) || (await getDocSafe("gateway_orders", orderIdStr).catch(() => null))?.data();
      if (!gwOrder || !gwOrder.userId) {
        return res.status(404).send("<h2>Unknown or expired Paytm order reference.</h2>");
      }
      const userId = String(gwOrder.userId);
      const userEmail = String(gwOrder.userEmail || "not-provided");

      const mid = s.paytmMid;
      const mkey = s.paytmMerchantKey;
      const env = s.paytmEnv || "sandbox";

      // Secure Order Status Check Call (Server to Server API)
      const statusUrl = env === "production"
        ? "https://securegw.paytm.in/v3/order/status"
        : "https://securegw-stage.paytm.in/v3/order/status";

      const statusParamsBody = {
        mid: mid,
        orderId: orderIdStr
      };

      const bodyString = JSON.stringify(statusParamsBody);
      const signature = generatePaytmSignature(bodyString, mkey);

      console.log(`[PAYTM-VERIFY] Querying Paytm status for order ${orderIdStr}`);
      const response = await axios.post(statusUrl, {
        body: statusParamsBody,
        head: {
          signature: signature
        }
      }, {
        headers: {
          "Content-Type": "application/json"
        }
      });

      console.log("[PAYTM-VERIFY] Response status:", response.data?.body?.resultInfo?.resultStatus);

      if (response.data && response.data.body && response.data.body.resultInfo?.resultStatus === "TXN_SUCCESS") {
        const finalAmount = Number(response.data.body.txnAmount || 0);
        if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
          return res.status(400).send("<h2>Invalid verified Paytm amount.</h2>");
        }
        const transactionId = String(response.data.body.txnId || TXNID || orderIdStr).trim();

        const atomicClaim = await tryClaimPaymentInTurso(
          [transactionId, orderIdStr],
          { transactionId, orderId: orderIdStr, userId, amount: finalAmount, method: "paytm" }
        );

        if (atomicClaim.claimed) {
          console.log(`[PAYTM-VERIFY] Processing credit of ₹${finalAmount} for user ${userId}`);
          await adjustUserBalanceSafe(userId, finalAmount);
          await addDocSafe("deposits", {
            userId,
            userEmail,
            amount: finalAmount,
            utr: transactionId,
            orderId: orderIdStr,
            screenshotUrl: "",
            status: "approved",
            type: "deposit",
            gateway: "Paytm",
            createdAt: new Date().toISOString()
          });
          await setDocSafe("gateway_orders", orderIdStr, { ...gwOrder, status: "paid", paymentId: transactionId, paidAmount: finalAmount, updatedAt: new Date().toISOString() }).catch(() => {});
          await creditReferralCommissionInTurso(userId, finalAmount, transactionId);
        }

        return res.send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background-color: #f7f9fc;">
              <div style="background-color: white; padding: 40px; border-radius: 20px; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 400px; width: 100%;">
                <div style="color: #4caf50; font-size: 60px; margin-bottom: 20px;">✓</div>
                <h2 style="color: #333; margin-bottom: 10px;">Payment Successful!</h2>
                <p style="color: #666; font-size: 14px; margin-bottom: 25px;">₹${finalAmount.toFixed(2)} has been successfully added to your wallet.</p>
                <button onclick="window.location.href='/profile'" style="background-color: #6366f1; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: bold; cursor: pointer; font-size: 14px;">Go back to Profile</button>
              </div>
            </body>
          </html>
        `);
      } else {
        console.warn(`[PAYTM-VERIFY] Paytm status not successful`);
        return res.send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background-color: #f7f9fc;">
              <div style="background-color: white; padding: 40px; border-radius: 20px; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 400px; width: 100%;">
                <div style="color: #f44336; font-size: 60px; margin-bottom: 20px;">✗</div>
                <h2 style="color: #333; margin-bottom: 10px;">Payment Failed!</h2>
                <p style="color: #666; font-size: 14px; margin-bottom: 25px;">Paytm reported a failed transaction.</p>
                <button onclick="window.location.href='/profile'" style="background-color: #6366f1; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: bold; cursor: pointer; font-size: 14px;">Try Again</button>
              </div>
            </body>
          </html>
        `);
      }
    } catch (e: any) {
      console.error("[PAYTM-CALLBACK-ERROR]", e.message);
      return res.send(`
        <html>
          <body style="font-family: sans-serif; text-align: center; padding-top: 50px; background-color: #f7f9fc;">
            <div style="background-color: white; padding: 40px; border-radius: 20px; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 400px; width: 100%;">
              <div style="color: #ff9800; font-size: 60px; margin-bottom: 20px;">⚠</div>
              <h2 style="color: #333; margin-bottom: 10px;">Payment Verification Pending</h2>
              <p style="color: #666; font-size: 14px; margin-bottom: 25px;">There was a temporary verification delay with Paytm. Your balance will update in a few moments.</p>
              <button onclick="window.location.href='/profile'" style="background-color: #6366f1; color: white; border: none; padding: 12px 30px; border-radius: 10px; font-weight: bold; cursor: pointer; font-size: 14px;">Go back to Profile</button>
            </div>
          </body>
        </html>
      `);
    }
  });

  const userLastDepositTime = new Map<string, number>();

  // Helper: Verify payment and instantly credit user wallet (No pending auto-approvals, uses verified gateway amount only)
  async function verifyAndCreditPayment(params: {
    userId: string;
    userEmail?: string;
    amount: number;
    utr: string;
    clientTxnId?: string;
    authHeader?: string;
  }) {
    const { userId, userEmail, amount, utr, clientTxnId, authHeader } = params;
    const cleanUtr = String(utr || "").replace(/\D/g, "").trim();

    if (!userId || !Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
      return { success: false, status: 400, error: "Invalid user ID or deposit amount." };
    }

    if (cleanUtr.length < 10 || cleanUtr.length > 18) {
      return { success: false, status: 400, error: "Invalid UTR number. Please enter a valid 12-digit transaction ID." };
    }

    const uDocCheck = (await getTursoDoc("users", userId)) || (await getDocSafe("users", userId).catch(() => null))?.data();
    if (uDocCheck?.isBlocked === true || uDocCheck?.blocked === true) {
      return { success: false, status: 403, error: "Account is suspended." };
    }

    // 0. Strict Anti-Duplicate Check
    if (isUtrAlreadyClaimed(cleanUtr) || (await isPaymentClaimedInTurso(cleanUtr))) {
      return { success: false, status: 400, error: "This UTR number has already been verified and credited to balance. Duplicate submissions are not allowed." };
    }

    // Check concurrency lock: Is this exact UTR being verified right now?
    if (globalUtrLocks.has(cleanUtr)) {
      return { success: false, status: 429, error: "This transaction is currently being processed. Please wait a moment." };
    }

    globalUtrLocks.add(cleanUtr);

    try {
      // 1. Check in-memory deposits cache first (0 Firestore reads)
      let isAlreadyVerified = false;
      if (serverCache.deposits.size > 0) {
        const cachedDeps = Array.from(serverCache.deposits.values()).map((d: any) => d.data || d);
        isAlreadyVerified = cachedDeps.some((d: any) => 
          String(d.utr || "").replace(/\D/g, "").trim() === cleanUtr && 
          (d.status === "approved" || d.status === "completed")
        );
      }

      // Secondary check against Turso database if not found in cache
      if (!isAlreadyVerified) {
        try {
          const client = getTursoClient();
          if (client) {
            const res = await client.execute({
              sql: `SELECT * FROM smm_deposits WHERE transaction_id = ? LIMIT 1;`,
              args: [cleanUtr]
            });
            if (res.rows.length > 0) {
              const row = res.rows[0];
              if (row.status === "approved" || row.status === "completed") {
                isAlreadyVerified = true;
              }
            }
          }
        } catch (e) {}
      }

      if (isAlreadyVerified) {
        return { success: false, status: 400, error: "This UTR number has already been verified and credited to balance. Duplicate submissions are not allowed." };
      }

      // 2. Check Verified Bank Alerts & Verified Webhook Cache
      let isVerified = false;
      let verifiedProvider = "gateway_auto";
      let verifiedAmount = 0;

      // Check Local Bank Alerts from Telegram Bot / SMS (0 Firestore Reads!)
      const alertClaim = verifyAndClaimAlert(cleanUtr, amount, userId, userEmail);
      if (alertClaim.success && alertClaim.alert) {
        const alertAmt = Number(alertClaim.alert.amount || 0);
        if (alertAmt > 0 && alertAmt + 1 >= amount) {
          isVerified = true;
          verifiedAmount = alertAmt;
          verifiedProvider = alertClaim.alert.senderBank || "telegram_bot";
          console.log(`[AUTO-VERIFY] Matched disk bank alert for UTR ${cleanUtr}: ₹${alertAmt} (${verifiedProvider})`);
        } else {
          return { success: false, status: 400, error: `Amount mismatch: Received ₹${alertAmt}, requested ₹${amount}.` };
        }
      } else if (alertClaim.status === 400) {
        return { success: false, status: 400, error: alertClaim.error };
      }

      const matchedWebhookPayment = !isVerified ? serverCache.received_gateway_payments.get(cleanUtr) : null;
      if (matchedWebhookPayment && matchedWebhookPayment.verifiedServerSide === true) {
        const receivedAmt = Number(matchedWebhookPayment.amount || 0);
        if (receivedAmt > 0 && receivedAmt + 1 >= amount) {
          isVerified = true;
          verifiedAmount = receivedAmt;
          verifiedProvider = matchedWebhookPayment.provider || "webhook_auto";
          console.log(`[AUTO-VERIFY] Matched verified ${verifiedProvider} webhook payment for UTR ${cleanUtr}: ₹${receivedAmt}`);
        } else {
          return { 
            success: false, 
            status: 400, 
            error: `Amount mismatch: Received payment for this UTR was ₹${receivedAmt}, but requested deposit is ₹${amount}.` 
          };
        }
      }

      // 3. Verify against configured Gateway API
      const settingsSnap = await getDocSafe("settings", "payment");
      const settings = settingsSnap.data() || {};

      if (!isVerified) {
        const provider = settings.qrAutoProvider || "paytm_business";
        const apiKey = settings.qrAutoApiKey || settings.customGateway1Key;
        const secret = settings.qrAutoToken || settings.customGateway1Secret;
        const customUrl = settings.qrAutoUrl || settings.customGateway1Url;

        if ((provider === "paytm_business" || settings.paytmEnabled) && settings.paytmMid && settings.paytmMerchantKey) {
          const mid = settings.paytmMid;
          const mkey = settings.paytmMerchantKey;
          try {
            const isProd = settings.paytmEnv === "production";
            const statusUrl = isProd
              ? `https://securegw.paytm.in/v3/order/status`
              : `https://securegw-stage.paytm.in/v3/order/status`;
            const bodyParams = { mid, orderId: clientTxnId || `ORDER_${cleanUtr}` };
            const sig = generatePaytmSignature(JSON.stringify(bodyParams), mkey);
            const statusRes = await axios.post(statusUrl, {
              body: bodyParams,
              head: { signature: sig }
            }, { timeout: 12000 });

            if (statusRes.data?.body?.resultInfo?.resultStatus === "TXN_SUCCESS") {
              const paytmAmt = Number(statusRes.data?.body?.txnAmount || 0);
              if (paytmAmt > 0 && paytmAmt + 1 >= amount) {
                isVerified = true;
                verifiedAmount = paytmAmt;
                verifiedProvider = "paytm_business";
              }
            }
          } catch (pErr: any) {
            console.warn("[PAYTM-STATUS-API]", pErr.message);
          }
        }

        if (!isVerified && (provider === "phonepe_business" || settings.phonepeEnabled) && settings.phonepeMerchantId && settings.phonepeSaltKey) {
          const merchantId = settings.phonepeMerchantId;
          const saltKey = settings.phonepeSaltKey;
          const saltIndex = settings.phonepeSaltIndex || "1";
          const txnRef = clientTxnId || cleanUtr;
          try {
            const isProd = settings.phonepeEnv === "production";
            const phonepeUrl = isProd
              ? `https://api.phonepe.com/apis/hermes/pg/v1/status/${merchantId}/${txnRef}`
              : `https://api-preprod.phonepe.com/apis/pg-sandbox/pg/v1/status/${merchantId}/${txnRef}`;
            const sha256 = crypto.createHash("sha256").update(`/pg/v1/status/${merchantId}/${txnRef}` + saltKey).digest("hex");
            const ppRes = await axios.get(phonepeUrl, {
              headers: {
                "X-MERCHANT-ID": merchantId,
                "X-VERIFY": `${sha256}###${saltIndex}`,
                "Content-Type": "application/json"
              },
              timeout: 12000
            });
            if (ppRes.data?.code === "PAYMENT_SUCCESS") {
              const ppAmt = Number(Number(ppRes.data?.data?.amount || 0) / 100);
              if (ppAmt > 0 && ppAmt + 1 >= amount) {
                isVerified = true;
                verifiedAmount = ppAmt;
                verifiedProvider = "phonepe_business";
              }
            }
          } catch (ppErr: any) {
            console.warn("[PHONEPE-STATUS-API]", ppErr.message);
          }
        }

        if (!isVerified && provider === "upigateway" && apiKey && clientTxnId) {
          const verifyUrl = customUrl || "https://api.upigateway.com/api/v1/check_order_status";
          try {
            const apiRes = await axios.post(verifyUrl, {
              key: apiKey,
              utr: cleanUtr,
              client_txn_id: clientTxnId
            }, { timeout: 15000 });
            const gwStatus = String(apiRes.data?.data?.status || "").toLowerCase();
            const gwAmt = Number(apiRes.data?.data?.amount || 0);
            if ((apiRes.data?.status === true && gwStatus === "success") && gwAmt > 0 && gwAmt + 1 >= amount) {
              isVerified = true;
              verifiedAmount = gwAmt;
              verifiedProvider = "upigateway";
            }
          } catch (uErr: any) {
            console.warn("[UPIGATEWAY-VERIFY]", uErr.message);
          }
        }

        if (!isVerified && provider === "smmqr" && apiKey) {
          const verifyUrl = customUrl || "https://smmqr.com/api/v1/verify-payment";
          try {
            const apiRes = await axios.get(verifyUrl, {
              params: { api_key: apiKey, token: secret, utr: cleanUtr, amount },
              timeout: 15000
            });
            const gwAmt = Number(apiRes.data?.amount || apiRes.data?.data?.amount || 0);
            if ((apiRes.data?.status === "success" || apiRes.data?.success === true) && gwAmt > 0 && gwAmt + 1 >= amount) {
              isVerified = true;
              verifiedAmount = gwAmt;
              verifiedProvider = "smmqr";
            }
          } catch (sErr: any) {
            console.warn("[SMMQR-VERIFY]", sErr.message);
          }
        }

        if (!isVerified && provider === "vpaapi" && apiKey) {
          const verifyUrl = customUrl || "https://vpaapi.com/api/verify";
          try {
            const apiRes = await axios.post(verifyUrl, {
              api_key: apiKey, utr: cleanUtr, amount
            }, { timeout: 15000 });
            const gwAmt = Number(apiRes.data?.amount || apiRes.data?.data?.amount || 0);
            if ((apiRes.data?.status === "success" || apiRes.data?.success === true) && gwAmt > 0 && gwAmt + 1 >= amount) {
              isVerified = true;
              verifiedAmount = gwAmt;
              verifiedProvider = "vpaapi";
            }
          } catch (vErr: any) {
            console.warn("[VPAAPI-VERIFY]", vErr.message);
          }
        }
      }

      // 3.5 Check Firestore sms_forwarder_pool (persistent pool)
      if (!isVerified) {
        try {
          const poolSnap = await getDocSafe("sms_forwarder_pool", cleanUtr);
          if (poolSnap.exists) {
            const poolData = poolSnap.data() || {};
            if (poolData.status !== "claimed") {
              const poolAmt = Number(poolData.amount || 0);
              if (poolAmt > 0 && poolAmt + 1 >= amount) {
                isVerified = true;
                verifiedAmount = poolAmt;
                verifiedProvider = "sms_forwarder";
                console.log(`[AUTO-VERIFY] Matched Firestore sms_forwarder_pool for UTR ${cleanUtr}: ₹${poolAmt}`);
                try {
                  await updateDocSafe("sms_forwarder_pool", cleanUtr, {
                    status: "claimed",
                    claimedBy: userId,
                    claimedEmail: userEmail || "",
                    claimedAt: new Date().toISOString()
                  });
                } catch (uErr) {}
              }
            }
          }
        } catch (poolErr: any) {
          console.warn("[SMS-POOL-CHECK-FAIL]", poolErr.message);
        }
      }

      // 4. If NOT verified: queue pending manual verification and return 400
      if (!isVerified || !Number.isFinite(verifiedAmount) || verifiedAmount <= 0) {
        serverCache.pending_user_utrs.set(cleanUtr, {
          userId,
          userEmail: userEmail || "",
          amount: Number(amount),
          timestamp: Date.now()
        });

        const pendingDepId = `dep_pending_${cleanUtr}`;
        const pendingDepData = {
          id: pendingDepId,
          userId,
          userEmail: userEmail || "not-provided",
          amount: Number(amount),
          utr: cleanUtr,
          status: "pending",
          type: "manual_upi",
          provider: "upi_manual",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        await setDocSafe("deposits", pendingDepId, pendingDepData);
        serverCache.deposits.set(pendingDepId, { data: pendingDepData, time: Date.now() });
        savePersistentCache();

        try {
          await setDocSafe("pending_user_utrs", cleanUtr, {
            utr: cleanUtr,
            userId,
            userEmail: userEmail || "",
            amount: Number(amount),
            timestamp: new Date().toISOString()
          });
        } catch (pendErr: any) {}

        return { 
          success: false, 
          status: 400, 
          error: `Payment verification pending: No confirmed transaction received yet for UTR ${cleanUtr}. If you just completed the payment, please wait 15–30 seconds for the Bank/UPI SMS to arrive, then click Confirm again.` 
        };
      }

      // 5. Claim permanently in Turso atomic lock right before wallet credit
      const atomicClaim = await tryClaimPaymentInTurso(
        [cleanUtr],
        { utr: cleanUtr, userId, amount: verifiedAmount, method: verifiedProvider }
      );
      if (!atomicClaim.claimed) {
        return { success: false, status: 400, error: "This UTR number has already been verified and credited to balance. Duplicate submissions are not allowed." };
      }

      const adjusted = await adjustUserBalanceSafe(userId, verifiedAmount, authHeader);
      if (!adjusted) {
        return { success: false, status: 500, error: "Payment verified, but failed to credit wallet. Please contact support." };
      }

      const existingLog = (serverCache.sms_forwarder_logs || []).find((l: any) => l.utr === cleanUtr);
      if (existingLog) {
        existingLog.status = "claimed";
        existingLog.claimedBy = userId;
        existingLog.claimedEmail = userEmail || "";
        existingLog.claimedAt = new Date().toISOString();
      }
      serverCache.pending_user_utrs.delete(cleanUtr);
      try { await deleteDocSafe("pending_user_utrs", cleanUtr); } catch (e) {}

      const userDoc = await getDocSafe("users", userId);
      const newBalance = userDoc.data()?.balance || 0;

      const depositId = `dep_auto_${cleanUtr}_${Date.now()}`;
      const depositData = {
        id: depositId,
        userId,
        userEmail: userEmail || "not-provided",
        amount: verifiedAmount,
        utr: cleanUtr,
        status: "approved",
        type: "auto_gateway_verify",
        provider: verifiedProvider,
        verifiedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      await addDocSafe("deposits", depositData);
      try { await setTursoDoc("deposits", depositId, depositData); } catch (e) {}
      serverCache.deposits.set(depositId, { data: depositData, time: Date.now() });
      savePersistentCache();

      await addDocSafe("transactions", {
        userId,
        amount: verifiedAmount,
        type: "deposit",
        method: verifiedProvider,
        status: "success",
        utr: cleanUtr,
        timestamp: new Date().toISOString(),
        description: `Auto Verified Deposit (UTR: ${cleanUtr})`
      });

      serverCache.received_gateway_payments.delete(cleanUtr);

      await creditReferralCommissionInTurso(userId, verifiedAmount, cleanUtr || depositId);
      console.log(`[AUTO-DEPOSIT-SUCCESS] Verified and credited ₹${verifiedAmount} for user ${userId} (UTR: ${cleanUtr})`);

      globalClaimedUtrs.add(cleanUtr);

      return {
        success: true,
        status: 200,
        amount: verifiedAmount,
        newBalance,
        message: `Payment verified successfully! ₹${verifiedAmount} added to your wallet.`
      };
    } finally {
      globalUtrLocks.delete(cleanUtr);
    }
  }

  // Confirm Payment & Auto Verify endpoint
  app.post("/api/deposits/submit-manual", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const { amount, utr, userId: reqUserId, userEmail: reqEmail } = req.body || {};
    const requestedUid = String(reqUserId || authUser.uid).trim();
    if (!authUser.isAdmin && requestedUid !== authUser.uid) {
      return res.status(403).json({ error: "Forbidden: Cannot submit deposit for another user." });
    }
    const user_id = authUser.isAdmin ? requestedUid : authUser.uid;
    const userEmail = authUser.isAdmin ? String(reqEmail || authUser.email || "") : authUser.email;
    const depositAmount = Number(amount);
    
    if (!user_id || !Number.isFinite(depositAmount) || depositAmount <= 0 || depositAmount > 1000000) {
      return res.status(400).json({ error: "Invalid deposit amount or user ID." });
    }

    // Rate-limiting check
    const now = Date.now();
    const lastSub = userLastDepositTime.get(user_id) || 0;
    if (now - lastSub < 3000) {
      return res.status(429).json({ error: "Please wait a moment before trying again." });
    }
    userLastDepositTime.set(user_id, now);

    const result = await verifyAndCreditPayment({
      userId: user_id,
      userEmail,
      amount: depositAmount,
      utr,
      authHeader: req.headers.authorization as string
    });

    return res.status(result.status).json(result);
  });

  // Pre-register QR Auto Order if provider requires it
  app.post("/api/deposits/create-qr-auto-order", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const { userId: reqUserId, amount, userEmail: reqEmail } = req.body || {};
    const requestedUid = String(reqUserId || authUser.uid).trim();
    if (!authUser.isAdmin && requestedUid !== authUser.uid) {
      return res.status(403).json({ error: "Forbidden." });
    }
    const userId = authUser.isAdmin ? requestedUid : authUser.uid;
    const userEmail = authUser.isAdmin ? String(reqEmail || authUser.email || "") : authUser.email;
    const amt = Number(amount || 0);
    if (!userId || !Number.isFinite(amt) || amt <= 0 || amt > 1000000) {
      return res.status(400).json({ error: "Missing or invalid fields" });
    }

    try {
      const settingsSnap = await getDocSafe("settings", "payment");
      const settings = settingsSnap.data() || {};
      const { qrAutoProvider, qrAutoApiKey } = settings;
      
      if (qrAutoProvider === "upigateway" && qrAutoApiKey) {
        const createUrl = "https://api.upigateway.com/api/v1/create_order";
        const client_txn_id = `DEP_${userId}_${Date.now()}`.slice(0, 30);
        const baseOrigin = String(process.env.APP_URL || "https://www.pyaresmmpanel.com").replace(/\/+$/, "");

        await setDocSafe("gateway_orders", client_txn_id, {
          id: client_txn_id,
          gateway: "upigateway",
          userId,
          userEmail,
          amount: amt,
          status: "created",
          createdAt: new Date().toISOString()
        });
        
        try {
          const apiRes = await axios.post(createUrl, {
            key: qrAutoApiKey,
            client_txn_id: client_txn_id,
            amount: amt,
            p_info: "Wallet Deposit",
            customer_name: userEmail?.split("@")[0] || "User",
            customer_email: userEmail || "user@example.com",
            customer_mobile: "9999999999",
            redirect_url: `${baseOrigin}/profile`
          }, { timeout: 15000 });

          if (apiRes.data?.status === true || apiRes.data?.msg?.toLowerCase().includes("success")) {
            return res.json({ 
              success: true, 
              order_id: apiRes.data.data.order_id,
              client_txn_id: client_txn_id,
              payment_url: apiRes.data.data.payment_url 
            });
          } else {
            return res.status(400).json({ error: apiRes.data?.msg || "Failed to create order on UPIGateway." });
          }
        } catch (apiErr: any) {
          return res.status(500).json({ error: "Could not connect to gateway." });
        }
      }

      res.json({ success: true, message: "Ready for direct UPI payment." });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Verify QR Auto Payment (Paytm / PhonePe / UPIGateway / UPI)
  app.post("/api/deposits/verify-qr-auto", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const { userId: reqUserId, amount, utr, client_txn_id, userEmail: reqEmail } = req.body || {};
    const requestedUid = String(reqUserId || authUser.uid).trim();
    if (!authUser.isAdmin && requestedUid !== authUser.uid) {
      return res.status(403).json({ error: "Forbidden." });
    }
    const userId = authUser.isAdmin ? requestedUid : authUser.uid;
    const userEmail = authUser.isAdmin ? String(reqEmail || authUser.email || "") : authUser.email;
    const numAmt = Number(amount || 0);
    if (!userId || !Number.isFinite(numAmt) || numAmt <= 0 || numAmt > 1000000 || !utr) {
      return res.status(400).json({ error: "Missing or invalid fields" });
    }

    const now = Date.now();
    const lastSub = userLastDepositTime.get(userId) || 0;
    if (now - lastSub < 3000) {
      return res.status(429).json({ error: "Please wait a moment before trying again." });
    }
    userLastDepositTime.set(userId, now);

    const result = await verifyAndCreditPayment({
      userId,
      userEmail,
      amount: numAmt,
      utr,
      clientTxnId: client_txn_id,
      authHeader: req.headers.authorization as string
    });

    return res.status(result.status).json(result);
  });
  
  // Paytm Business Webhook Handler (Server-to-server status verified before crediting)
  app.post("/api/webhooks/paytm", async (req, res) => {
    try {
      const data = req.body || {};
      const orderId = String(data.ORDERID || data.orderId || "").trim();
      if (!orderId) return res.status(400).json({ error: "Missing orderId" });

      const sS = await getDocSafe("settings", "payment");
      const s = sS.data() || {};
      if (!s.paytmMid || !s.paytmMerchantKey) {
        return res.status(403).json({ error: "Paytm webhook not configured" });
      }

      const isProd = s.paytmEnv === "production";
      const statusUrl = isProd
        ? "https://securegw.paytm.in/v3/order/status"
        : "https://securegw-stage.paytm.in/v3/order/status";
      const bodyParams = { mid: s.paytmMid, orderId };
      const sig = generatePaytmSignature(JSON.stringify(bodyParams), s.paytmMerchantKey);
      const statusRes = await axios.post(statusUrl, { body: bodyParams, head: { signature: sig } }, { timeout: 12000 });

      if (statusRes.data?.body?.resultInfo?.resultStatus === "TXN_SUCCESS") {
        const verifiedAmt = Number(statusRes.data.body.txnAmount || 0);
        const utr = String(statusRes.data.body.bankTxnId || statusRes.data.body.txnId || "").replace(/\D/g, "");
        if (verifiedAmt > 0 && utr) {
          serverCache.received_gateway_payments.set(utr, {
            amount: verifiedAmt,
            provider: "paytm_business",
            verifiedServerSide: true,
            time: Date.now(),
            orderId
          });
          const gwOrder = (await getTursoDoc("gateway_orders", orderId)) || (await getDocSafe("gateway_orders", orderId).catch(() => null))?.data();
          if (gwOrder?.userId) {
            await verifyAndCreditPayment({ userId: String(gwOrder.userId), userEmail: gwOrder.userEmail, amount: verifiedAmt, utr, clientTxnId: orderId });
          }
        }
      }
      res.status(200).send("OK");
    } catch (err: any) {
      console.error("[WEBHOOK-PAYTM-ERR]", err.message);
      res.status(200).send("OK");
    }
  });

  // PhonePe Business Webhook Handler (X-VERIFY signature verified)
  app.post("/api/webhooks/phonepe", async (req, res) => {
    try {
      const sS = await getDocSafe("settings", "payment");
      const s = sS.data() || {};
      const saltKey = String(s.phonepeSaltKey || "").trim();
      const saltIndex = String(s.phonepeSaltIndex || "1").trim();
      const rawResp = req.body?.response;
      const hdrVerify = String(req.headers["x-verify"] || "").trim();

      if (!saltKey || !rawResp || typeof rawResp !== "string" || !hdrVerify) {
        return res.status(403).json({ error: "Unauthorized PhonePe webhook" });
      }
      const expectedSig = crypto.createHash("sha256").update(rawResp + saltKey).digest("hex") + "###" + saltIndex;
      if (!safeTimingEqual(hdrVerify, expectedSig)) {
        return res.status(403).json({ error: "Invalid PhonePe webhook signature" });
      }

      const data = JSON.parse(Buffer.from(rawResp, "base64").toString("utf-8"));
      const code = data.code || data.status;
      const paymentData = data.data || {};
      const utr = String(paymentData.paymentInstrument?.utr || paymentData.paymentInstrument?.bankTransactionId || paymentData.utr || "").replace(/\D/g, "");
      const amount = Number(Number(paymentData.amount || 0) / 100);
      const txnId = String(paymentData.merchantTransactionId || "");

      if ((code === "PAYMENT_SUCCESS" || code === "SUCCESS") && utr && amount > 0) {
        serverCache.received_gateway_payments.set(utr, {
          amount,
          provider: "phonepe_business",
          verifiedServerSide: true,
          time: Date.now(),
          orderId: txnId
        });
        const gwOrder = txnId ? ((await getTursoDoc("gateway_orders", txnId)) || (await getDocSafe("gateway_orders", txnId).catch(() => null))?.data()) : null;
        if (gwOrder?.userId) {
          await verifyAndCreditPayment({ userId: String(gwOrder.userId), userEmail: gwOrder.userEmail, amount, utr, clientTxnId: txnId });
        }
      }
      res.status(200).send("OK");
    } catch (err: any) {
      console.error("[WEBHOOK-PHONEPE-ERR]", err.message);
      res.status(200).send("OK");
    }
  });

  // UPIGateway.com Webhook Handler (Server-to-server status verified before trusting payload)
  app.post("/api/webhooks/upigateway", async (req, res) => {
    try {
      const data = req.body || {};
      const clientTxnId = String(data.client_txn_id || "").trim();
      const utr = String(data.utr || "").replace(/\D/g, "");
      if (!clientTxnId || !utr) return res.status(400).json({ error: "Missing fields" });

      const sS = await getDocSafe("settings", "payment");
      const settings = sS.data() || {};
      const apiKey = String(settings.qrAutoApiKey || settings.customGateway1Key || "").trim();
      if (!apiKey) return res.status(403).json({ error: "Gateway not configured" });

      const verifyUrl = settings.qrAutoUrl || "https://api.upigateway.com/api/v1/check_order_status";
      const apiRes = await axios.post(verifyUrl, { key: apiKey, utr, client_txn_id: clientTxnId }, { timeout: 12000 });
      const gwStatus = String(apiRes.data?.data?.status || "").toLowerCase();
      const verifiedAmt = Number(apiRes.data?.data?.amount || 0);

      if (apiRes.data?.status === true && gwStatus === "success" && verifiedAmt > 0) {
        serverCache.received_gateway_payments.set(utr, {
          amount: verifiedAmt,
          provider: "upigateway",
          verifiedServerSide: true,
          time: Date.now(),
          orderId: clientTxnId
        });
        const gwOrder = (await getTursoDoc("gateway_orders", clientTxnId)) || (await getDocSafe("gateway_orders", clientTxnId).catch(() => null))?.data();
        if (gwOrder?.userId) {
          await verifyAndCreditPayment({ userId: String(gwOrder.userId), userEmail: gwOrder.userEmail, amount: verifiedAmt, utr, clientTxnId });
        }
      }
      res.status(200).send("OK");
    } catch (err: any) {
      console.error("[WEBHOOK-UPIGATEWAY-ERR]", err.message);
      res.status(200).send("OK");
    }
  });

  // ==========================================
  // BANK SMS PARSING ENGINE FOR AUTOMATIC UPI
  // ==========================================
  function parseBankSms(smsText: string, sender: string = "") {
    if (!smsText || typeof smsText !== "string") return null;
    const res = parseBankSmsFromService(smsText, sender);
    return {
      isCredit: res.isValid,
      amount: res.amount,
      utr: res.utr,
      bank: res.bank,
      valid: res.isValid && res.amount > 0 && res.utr.length === 12,
      isValid: res.isValid && res.amount > 0 && res.utr.length === 12,
      reason: res.reason
    };
  }

  // Universal SMS Forwarder Webhook (Fail-closed secret verification required)
  app.all("/api/sms-webhook", async (req, res) => {
    try {
      let body = req.body || {};
      if (Buffer.isBuffer(body)) {
        body = body.toString("utf-8");
      }
      if (typeof body === "string") {
        try {
          body = JSON.parse(body);
        } catch (e) {
          body = { message: body };
        }
      }
      const query = req.query || {};

      let smsText = String(
        body.text || body.message || body.body || body.sms || body.content || body.msg || body.raw || body.textMessage ||
        body.msg_body || body.sms_body || body.data || body.notification ||
        query.text || query.message || query.body || query.sms || query.msg || ""
      ).trim();

      if (!smsText && typeof body === "object") {
        for (const val of Object.values(body)) {
          if (typeof val === "string" && val.trim().length > 10) {
            smsText = val.trim();
            break;
          }
        }
      }

      const sender = String(
        body.from || body.sender || body.address || body.phone || body.number || body.originatingAddress ||
        query.from || query.sender || "SMS_APP"
      ).trim();

      const receivedSecret = String(
        body.secret || body.key || body.token || body.api_key || body.apiKey ||
        query.secret || query.key || query.token ||
        req.headers["x-sms-secret"] || req.headers["x-secret-key"] || ""
      ).trim();

      const settingsSnap = await getDocSafe("settings", "payment");
      const settings = settingsSnap.data() || {};
      const expectedSecret = String(settings.smsForwarderSecret || process.env.SMS_FORWARDER_SECRET || "").trim();
      const isSmsEnabled = settings.smsForwarderEnabled !== false;

      if (!isSmsEnabled) {
        return res.status(403).json({ success: false, error: "SMS Forwarder is currently disabled in Admin settings." });
      }

      if (!expectedSecret || !safeTimingEqual(receivedSecret, expectedSecret)) {
        console.warn(`[SMS-FORWARDER-AUTH-FAIL] Invalid or unconfigured SMS secret from ${sender}`);
        return res.status(401).json({ success: false, error: "Unauthorized: Invalid SMS secret key" });
      }

      if (!smsText) {
        return res.status(200).json({ 
          success: true, 
          message: "SMS Forwarder webhook endpoint is live and ready." 
        });
      }

      console.log(`[SMS-FORWARDER-INCOMING] From: ${sender} | Text: "${smsText.substring(0, 120)}..."`);

      const parsed = parseBankSms(smsText);

      const logEntry: any = {
        id: `sms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toISOString(),
        sender,
        rawText: smsText,
        isCredit: !!parsed?.isCredit,
        amount: parsed?.amount || 0,
        utr: parsed?.utr || "",
        valid: !!parsed?.valid,
        status: "ignored"
      };

      if (!parsed || !parsed.isCredit) {
        logEntry.status = "ignored_not_credit";
        logEntry.reason = parsed?.reason || "Not a payment credit SMS";
        serverCache.sms_forwarder_logs.unshift(logEntry);
        if (serverCache.sms_forwarder_logs.length > 200) serverCache.sms_forwarder_logs.pop();
        savePersistentCache();
        try { await addDocSafe("sms_forwarder_logs", logEntry); } catch (e) {}
        return res.status(200).json({ success: true, message: "Ignored non-credit SMS", reason: logEntry.reason });
      }

      if (!parsed.valid || !parsed.utr || parsed.amount <= 0) {
        logEntry.status = "invalid_format";
        logEntry.reason = `Could not find 12-digit UTR (${parsed.utr || "none"}) or valid amount (₹${parsed.amount})`;
        serverCache.sms_forwarder_logs.unshift(logEntry);
        if (serverCache.sms_forwarder_logs.length > 200) serverCache.sms_forwarder_logs.pop();
        savePersistentCache();
        try { await addDocSafe("sms_forwarder_logs", logEntry); } catch (e) {}
        return res.status(200).json({ success: true, message: "Received SMS but UTR or amount not detected", details: parsed });
      }

      const cleanUtr = parsed.utr;
      const amount = parsed.amount;

      // Save to disk bank_alerts so verifyAndClaimAlert can claim with authoritative alert.amount
      await addBankAlert({
        utr: cleanUtr,
        amount,
        senderBank: parsed.bank || sender,
        rawText: smsText
      }).catch(() => {});

      serverCache.received_gateway_payments.set(cleanUtr, {
        amount,
        provider: "sms_forwarder",
        verifiedServerSide: true,
        sender,
        time: Date.now(),
        rawSms: smsText,
        status: "available"
      });
      logEntry.status = "available";

      console.log(`[SMS-FORWARDER-CACHED] Available payment for UTR ${cleanUtr}: ₹${amount}`);

      let pendingUser = serverCache.pending_user_utrs.get(cleanUtr);
      if (!pendingUser) {
        try {
          const pendSnap = await getDocSafe("pending_user_utrs", cleanUtr);
          if (pendSnap.exists) {
            pendingUser = pendSnap.data();
          }
        } catch (e) {}
      }

      let autoCredited = false;
      if (pendingUser && amount + 1 >= Number(pendingUser.amount || 0)) {
        console.log(`[SMS-FORWARDER-AUTO-MATCH] Auto-crediting waiting user ${pendingUser.userId} for UTR ${cleanUtr} (₹${amount})`);
        try {
          const credRes = await verifyAndCreditPayment({
            userId: pendingUser.userId,
            userEmail: pendingUser.userEmail,
            amount,
            utr: cleanUtr
          });
          if (credRes.success) {
            autoCredited = true;
            logEntry.status = "claimed_auto";
            logEntry.claimedBy = pendingUser.userId;
            logEntry.claimedEmail = pendingUser.userEmail;
            serverCache.pending_user_utrs.delete(cleanUtr);
            try { await deleteDocSafe("pending_user_utrs", cleanUtr); } catch (e) {}
          }
        } catch (autoErr: any) {
          console.error(`[SMS-FORWARDER-AUTO-ERR]`, autoErr.message);
        }
      }

      try {
        await setDocSafe("sms_forwarder_pool", cleanUtr, {
          utr: cleanUtr,
          amount,
          sender,
          rawSms: smsText,
          timestamp: new Date().toISOString(),
          status: autoCredited ? "claimed" : "available",
          claimedBy: autoCredited ? (pendingUser?.userId || "") : "",
          claimedEmail: autoCredited ? (pendingUser?.userEmail || "") : ""
        });
        await addDocSafe("sms_forwarder_logs", logEntry);
      } catch (poolErr: any) {
        console.warn("[FIRESTORE-POOL-SAVE-FAIL]", poolErr.message);
      }

      serverCache.sms_forwarder_logs.unshift(logEntry);
      if (serverCache.sms_forwarder_logs.length > 200) serverCache.sms_forwarder_logs.pop();
      savePersistentCache();

      return res.status(200).json({
        success: true,
        message: autoCredited 
          ? `₹${amount} (UTR: ${cleanUtr}) received and auto-credited to waiting user!` 
          : `₹${amount} (UTR: ${cleanUtr}) received and ready for instant user claim.`,
        utr: cleanUtr,
        amount,
        autoCredited
      });
    } catch (err: any) {
      console.error("[SMS-FORWARDER-ERR]", err.message);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Manual UTR and SMS Resolver (For Admin Instant Credit)
  app.post("/api/sms-forwarder/manual-resolve", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        console.warn(`[SECURITY] Blocked unauthorized manual-resolve attempt from IP: ${req.ip}`);
        return res.status(403).json({ error: "Access Denied: Admin authentication required." });
      }
      const { utr, amount: reqAmount, userEmail, userId: reqUserId } = req.body || {};
      const cleanUtr = String(utr || "").replace(/\D/g, "");
      if (cleanUtr.length !== 12) {
        return res.status(400).json({ error: "Please provide a valid 12-digit UTR" });
      }

      let targetUserId = reqUserId || "";
      let targetEmail = userEmail || "";
      let amountToCredit = Number(reqAmount || 0);

      let pending = serverCache.pending_user_utrs.get(cleanUtr);
      if (!pending) {
        try {
          const pendSnap = await getDocSafe("pending_user_utrs", cleanUtr);
          if (pendSnap.exists) pending = pendSnap.data();
        } catch (e) {}
      }

      if (pending) {
        if (!targetUserId) targetUserId = pending.userId;
        if (!targetEmail) targetEmail = pending.userEmail;
        if (!amountToCredit) amountToCredit = Number(pending.amount || 0);
      }

      if (!targetUserId && targetEmail) {
        const userDocs = Array.from(serverCache.users.values()).map((u: any) => u?.data || u);
        const found = userDocs.find((u: any) => (u?.email || "").toLowerCase() === targetEmail.toLowerCase());
        if (found) targetUserId = found.uid || found.id;
      }

      if (!targetUserId) {
        return res.status(400).json({
          error: `Could not determine user for UTR ${cleanUtr}. Please provide user email or user ID.`
        });
      }

      if (!Number.isFinite(amountToCredit) || amountToCredit <= 0 || amountToCredit > 1000000) {
        return res.status(400).json({ error: "Please specify a valid amount greater than ₹0" });
      }

      const atomicClaim = await tryClaimPaymentInTurso(
        [cleanUtr],
        { utr: cleanUtr, userId: targetUserId, amount: amountToCredit, method: "manual-resolve" }
      );
      if (!atomicClaim.claimed) {
        return res.status(400).json({ error: "This UTR has already been credited." });
      }

      await adjustUserBalanceSafe(targetUserId, amountToCredit, req.headers.authorization as string);
      await addDocSafe("deposits", {
        userId: targetUserId,
        userEmail: targetEmail || "not-provided",
        amount: amountToCredit,
        utr: cleanUtr,
        status: "approved",
        type: "admin_manual_resolve",
        createdAt: new Date().toISOString()
      });
      await creditReferralCommissionInTurso(targetUserId, amountToCredit, cleanUtr);

      try {
        await setDocSafe("sms_forwarder_pool", cleanUtr, {
          utr: cleanUtr,
          amount: amountToCredit,
          status: "claimed",
          claimedBy: targetUserId,
          claimedEmail: targetEmail,
          sender: "ADMIN_RESOLVE",
          timestamp: new Date().toISOString()
        });
        await deleteDocSafe("pending_user_utrs", cleanUtr);
      } catch (e) {}

      return res.json({
        success: true,
        message: `Successfully credited ₹${amountToCredit} to user (${targetEmail || targetUserId}) for UTR ${cleanUtr}!`
      });
    } catch (err: any) {
      console.error("[MANUAL-RESOLVE-ERR]", err.message);
      res.status(500).json({ error: err.message });
    }
  });

  // SMS Parser Test & Simulation Endpoint (For Admin testing ONLY)
  app.post("/api/sms-forwarder/test-parse", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { smsText, simulate } = req.body || {};
      if (!smsText) return res.status(400).json({ error: "Missing smsText" });

      const parsed = parseBankSms(smsText);
      let simulated = false;

      if (simulate && parsed && parsed.valid) {
        serverCache.received_gateway_payments.set(parsed.utr, {
          amount: parsed.amount,
          provider: "sms_forwarder_simulated",
          verifiedServerSide: true,
          sender: "ADMIN_SIMULATOR",
          time: Date.now(),
          rawSms: smsText,
          status: "available"
        });

        const pendingUser = serverCache.pending_user_utrs.get(parsed.utr);
        let autoCredited = false;
        if (pendingUser && parsed.amount + 1 >= Number(pendingUser.amount || 0)) {
          await verifyAndCreditPayment({
            userId: pendingUser.userId,
            userEmail: pendingUser.userEmail,
            amount: parsed.amount,
            utr: parsed.utr
          });
          autoCredited = true;
          serverCache.pending_user_utrs.delete(parsed.utr);
        }

        serverCache.sms_forwarder_logs.unshift({
          id: `sim_${Date.now()}`,
          timestamp: new Date().toISOString(),
          sender: "ADMIN_SIMULATOR",
          rawText: smsText,
          isCredit: true,
          amount: parsed.amount,
          utr: parsed.utr,
          valid: true,
          status: autoCredited ? "claimed_auto" : "available",
          claimedBy: autoCredited ? pendingUser?.userId : undefined
        });

        savePersistentCache();
        simulated = true;
      }

      res.json({
        success: true,
        parsed,
        simulated
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get SMS forwarder logs & real-time available payments (Admin ONLY)
  app.get("/api/sms-forwarder/logs", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const availableList = Array.from(serverCache.received_gateway_payments.entries())
        .map(([utr, item]) => ({ utr, ...item }))
        .filter(item => item.provider?.startsWith("sms_forwarder"));

      let mergedLogs = [...(serverCache.sms_forwarder_logs || [])];

      try {
        const queryRes = await runQueryREST({
          structuredQuery: {
            from: [{ collectionId: "sms_forwarder_logs" }],
            limit: 50
          }
        });
        if (queryRes && Array.isArray(queryRes)) {
          const logMap = new Map();
          mergedLogs.forEach((l: any) => logMap.set(l.id || l.timestamp, l));
          queryRes.forEach((doc: any) => {
            const data = doc.data();
            const key = doc.id || data.timestamp;
            if (!logMap.has(key)) {
              logMap.set(key, { id: doc.id, ...data });
            }
          });
          mergedLogs = Array.from(logMap.values());
          mergedLogs.sort((a: any, b: any) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
        }
      } catch (dbErr) {}

      res.json({
        success: true,
        logs: mergedLogs.slice(0, 50),
        available: availableList.slice(0, 50),
        pendingUsers: Array.from(serverCache.pending_user_utrs.entries()).map(([utr, u]) => ({ utr, ...u }))
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Clear SMS forwarder logs (Admin ONLY)
  app.post("/api/sms-forwarder/clear-logs", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      serverCache.sms_forwarder_logs = [];
      savePersistentCache();
      res.json({ success: true, message: "SMS Forwarder logs cleared successfully." });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // IN-MEMORY SET TO PREVENT MULTIPLE TRANSMISSIONS OF THE SAME ORDER ID
  const processingOrders = new Set<string>();

  // CONCURRENCY LOCK PER USER TO PREVENT DOUBLE-SPEND ATTACKS ACROSS MULTIPLE DEVICES (E.G. WEBSITE + MOBILE APP)
  const activeUserOrders = new Set<string>();
  async function withUserOrderLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    if (!userId) return await fn();
    if (activeUserOrders.has(userId)) {
      let waited = 0;
      while (activeUserOrders.has(userId) && waited < 4000) {
        await new Promise(r => setTimeout(r, 200));
        waited += 200;
      }
    }
    activeUserOrders.add(userId);
    try {
      return await fn();
    } finally {
      activeUserOrders.delete(userId);
    }
  }

  // Helper to transmit single order to SMM provider directly
  async function transmitOrderToProviderDirect(orderId: string, orderData: any, skipStoreCompleted = false, token?: string) {
    if (processingOrders.has(orderId)) {
      console.log(`[LOCK] Order ${orderId} is currently being processed by another worker path. Skipping.`);
      return { success: true, alreadyProcessing: true };
    }

    processingOrders.add(orderId);
    console.log(`[TRANSMIT] Locking & processing orderId: ${orderId} (skipStoreCompleted = ${skipStoreCompleted})`);

    let currentOrderData = orderData ? { ...orderData } : {};
    const refundIfDeducted = async (uid: string, oId: string, amt: number) => {
      try {
        if (currentOrderData?.balanceAlreadyDeducted && uid && amt > 0) {
          currentOrderData.balanceAlreadyDeducted = false;
          console.log(`[REFUND-PROCESS] Refunding ₹${amt} to user ${uid} for rejected order ${oId}`);
          const adjRes: any = await adjustUserBalanceSafe(uid, amt, token);
          const refundedBal = adjRes?.newBalance;
          currentOrderData.newBalance = refundedBal;
          console.log(`[REFUND-SUCCESS] Successfully refunded ₹${amt} to user ${uid}. Restored balance: ₹${refundedBal}`);
          await logToDb("BALANCE_REFUND", { userId: uid, amount: amt, orderId: oId, reason: "Provider transmission failure/rejection" });
        }
      } catch (refundErr: any) {
        console.error(`[REFUND-CRITICAL-ERROR] Failed to automatically refund ₹${amt} to user ${uid} for order ${oId}:`, refundErr.message);
      }
    };

    try {
      let userId = currentOrderData?.userId || currentOrderData?.user_id;
      let serviceId = currentOrderData?.serviceId || currentOrderData?.service_id;

      if (!currentOrderData || !userId || !serviceId) {
        const snapObj = await getDocSafe("orders", orderId, token);
        if (!snapObj.exists) throw new Error("Order not found");
        currentOrderData = snapObj.data() || {};
        userId = currentOrderData.userId || currentOrderData.user_id;
        serviceId = currentOrderData.serviceId || currentOrderData.service_id;
        
        if (currentOrderData.providerOrderId && currentOrderData.providerOrderId !== "PENDING") {
          return { success: true, providerOrderId: currentOrderData.providerOrderId, newBalance: currentOrderData?.newBalance };
        }
      }

      const targetLink = currentOrderData.targetLink || currentOrderData.target_link || "";
      if (!serviceId) {
        throw new Error("Missing required field: service_id");
      }

      // 1. Resolve authoritative service FIRST before touching user balance (NO dummy cS fallback!)
      let [sS, cS] = await Promise.all([
        getDocSafe("settings", "payment", token, true),
        getDocSafe("courses", String(serviceId), token, true)
      ]);

      if (!cS || !cS.exists) {
        const serviceAlt = await getDocSafe("services", String(serviceId), token, true);
        if (serviceAlt && serviceAlt.exists) cS = serviceAlt;
      }

      if (!cS || !cS.exists) {
        const notFoundErr: any = new Error(`Service not found: ${serviceId}`);
        notFoundErr.statusCode = 404;
        throw notFoundErr;
      }

      const c = cS.data() || {};
      if (c.isActive === false) {
        const inactErr: any = new Error("This service is currently inactive.");
        inactErr.statusCode = 400;
        throw inactErr;
      }

      const comboListFromCourse = Array.isArray(c.comboItems) ? c.comboItems : (Array.isArray(c.combo_items) ? c.combo_items : []);
      const isComboCourse = Boolean(c.isCombo) || comboListFromCourse.length > 0;
      const isFixedCourse = Boolean(c.isFixedPackage);

      const cleanQty = Math.floor(Number(currentOrderData.quantity || 1));
      const minLimit = Math.max(1, Number(c.minLimit ?? c.min_limit ?? c.minQuantity ?? c.min ?? 1));
      const maxLimit = Math.max(minLimit, Number(c.maxLimit ?? c.max_limit ?? c.maxQuantity ?? c.max ?? 10000000));
      if (!isComboCourse && !isFixedCourse && (!Number.isFinite(cleanQty) || cleanQty < minLimit || cleanQty > maxLimit)) {
        const qtyErr: any = new Error(`Quantity must be between ${minLimit} and ${maxLimit}.`);
        qtyErr.statusCode = 400;
        throw qtyErr;
      }

      // Live rate protection strictly for % Profit Margin services (Fixed Price services are 100% untouched)
      if (!isComboCourse && c.pricingMode === "margin" && Number(c.marginPercent) > 0 && c.providerId && c.providerServiceId) {
        try {
          const creds = await resolveProviderApiCreds(String(c.providerId).trim(), token);
          if (creds.apiUrl && creds.apiKey) {
            const liveList = await fetchProviderServicesCached(String(c.providerId).trim(), creds.apiUrl, creds.apiKey, false, 4500);
            const matchedLive = liveList.find((s: any) =>
              String(s?.service ?? s?.id ?? s?.service_id ?? "").trim() === String(c.providerServiceId).trim()
            );
            const liveRate = Number(matchedLive?.rate ?? matchedLive?.price ?? 0);
            if (Number.isFinite(liveRate) && liveRate > 0) {
              const isPkgMargin = Boolean(c.isPackage || c.is_package || isFixedCourse);
              const pkgQtyMargin = Number(c.packageQuantity || c.package_quantity || cleanQty || 1000);
              const marginPct = Number(c.marginPercent);
              if (isPkgMargin && pkgQtyMargin > 0) {
                const storedPkgPrice = Number(c.packagePrice ?? c.package_price ?? 0);
                const newPkgPrice = Math.max(1, Math.round(((liveRate * pkgQtyMargin) / 1000) * (marginPct / 100)));
                if (newPkgPrice > storedPkgPrice) {
                  const newRatePerK = Number(((newPkgPrice / pkgQtyMargin) * 1000).toFixed(4));
                  const updatedCourse = {
                    ...c,
                    id: serviceId,
                    providerRate: liveRate,
                    packagePrice: newPkgPrice,
                    price: newRatePerK,
                    pricePerThousand: newRatePerK,
                    updatedAt: new Date().toISOString()
                  };
                  await setTursoDoc("courses", serviceId, updatedCourse).catch(() => {});
                  try { setLocalDoc("courses", serviceId, updatedCourse); } catch {}
                  serverCache.courses.set(serviceId, { data: updatedCourse, time: Date.now() });
                  serverCachedCourses = null;
                  serverCachedCoursesTime = 0;
                  savePersistentCache();
                  const changedErr: any = new Error(`Service price updated to ₹${newPkgPrice} due to provider rate change. Please review and place order again.`);
                  changedErr.statusCode = 409;
                  throw changedErr;
                }
              } else {
                const storedRatePerK = Number(c.pricePerThousand ?? c.price ?? c.rate ?? 0);
                const newRatePerK = Math.max(1, Math.round(liveRate * (marginPct / 100)));
                if (newRatePerK > storedRatePerK) {
                  const updatedCourse = {
                    ...c,
                    id: serviceId,
                    providerRate: liveRate,
                    price: newRatePerK,
                    pricePerThousand: newRatePerK,
                    updatedAt: new Date().toISOString()
                  };
                  await setTursoDoc("courses", serviceId, updatedCourse).catch(() => {});
                  try { setLocalDoc("courses", serviceId, updatedCourse); } catch {}
                  serverCache.courses.set(serviceId, { data: updatedCourse, time: Date.now() });
                  serverCachedCourses = null;
                  serverCachedCoursesTime = 0;
                  savePersistentCache();
                  const changedErr: any = new Error(`Service price updated to ₹${newRatePerK}/1k due to provider rate change. Please review and place order again.`);
                  changedErr.statusCode = 409;
                  throw changedErr;
                }
              }
            }
          }
        } catch (marginGuardErr: any) {
          if (marginGuardErr?.statusCode === 409) throw marginGuardErr;
          // Fail-open cleanly if provider services endpoint is temporarily slow/unreachable
        }
      }

      // Compute authoritative server-side price strictly from DB service config
      let orderAmount = 0;
      if (isComboCourse || isFixedCourse) {
        orderAmount = Number(c.packagePrice ?? c.package_price ?? c.price ?? c.totalPrice ?? c.rate ?? 0);
      } else {
        const ratePerThousand = Number(c.pricePerThousand ?? c.price ?? c.rate ?? 0);
        orderAmount = Number(((ratePerThousand * cleanQty) / 1000).toFixed(2));
      }
      if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
        const priceErr: any = new Error("Invalid server-side service pricing.");
        priceErr.statusCode = 400;
        throw priceErr;
      }

      currentOrderData.quantity = cleanQty;
      currentOrderData.totalPrice = orderAmount;
      currentOrderData.total_price = orderAmount;
      if (isComboCourse) {
        currentOrderData.isCombo = true;
        currentOrderData.comboItems = comboListFromCourse;
      }

      // 2. Atomic Balance Check & Deduction inside per-user wallet lock
      const isAlreadyDeducted = Boolean(currentOrderData?.balanceAlreadyDeducted);
      if (!isAlreadyDeducted) {
        await withUserWalletLockServer(userId, async () => {
          const tursoClient = getTursoClient();
          let userDocData: any = null;
          let liveBalance = 0;

          if (tursoClient) {
            const tursoUser = await tursoGetDoc("users", userId).catch(() => null);
            if (tursoUser) {
              userDocData = tursoUser;
              liveBalance = Number(tursoUser.balance ?? tursoUser.walletBalance ?? 0);
            }
          }
          if (!userDocData) {
            const lUser = getLocalDoc("users", userId);
            if (lUser) {
              userDocData = lUser;
              liveBalance = Number(lUser.balance ?? lUser.walletBalance ?? 0);
            }
          }
          if (!userDocData) {
            const uSnap = await getDocSafe("users", userId, token, true).catch(() => null);
            if (uSnap?.exists) {
              userDocData = uSnap.data();
              liveBalance = Number(userDocData?.balance ?? userDocData?.walletBalance ?? 0);
            }
          }
          if (!userDocData && serverCache.users.has(userId)) {
            const cached = serverCache.users.get(userId);
            if (cached && (cached.data || cached.balance !== undefined)) {
              userDocData = cached.data || cached;
              liveBalance = Number(userDocData.balance ?? userDocData.walletBalance ?? 0);
            }
          }

          if (userDocData?.isBlocked === true || userDocData?.blocked === true) {
            const blkErr: any = new Error("Your account is suspended.");
            blkErr.statusCode = 403;
            throw blkErr;
          }

          const nowIso = new Date().toISOString();
          let newBalance = 0;
          let deductedSql = false;

          if (tursoClient) {
            const upd = await tursoClient.execute({
              sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) - ?, 2), updated_at = ? WHERE id = ? AND COALESCE(balance, 0) + 0.0001 >= ?;`,
              args: [orderAmount, nowIso, userId, orderAmount]
            }).catch(() => null);
            if (upd && upd.rowsAffected > 0) {
              deductedSql = true;
              const sel = await tursoClient.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] });
              newBalance = Math.max(0, Number(sel.rows[0]?.balance ?? 0));
            } else {
              const cur = await tursoClient.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
              if (cur && cur.rows.length > 0) {
                const curBal = Number(cur.rows[0]?.balance ?? 0);
                const lowBalErr: any = new Error(`Insufficient balance! Your wallet balance is ₹${curBal.toFixed(2)}, but this order requires ₹${orderAmount.toFixed(2)}. Please recharge your wallet.`);
                lowBalErr.currentBalance = curBal;
                lowBalErr.statusCode = 400;
                throw lowBalErr;
              }
            }
          }

          if (!deductedSql) {
            if (liveBalance + 0.0001 < orderAmount) {
              const lowBalErr: any = new Error(`Insufficient balance! Your wallet balance is ₹${liveBalance.toFixed(2)}, but this order requires ₹${orderAmount.toFixed(2)}. Please recharge your wallet.`);
              lowBalErr.currentBalance = liveBalance;
              lowBalErr.statusCode = 400;
              throw lowBalErr;
            }
            newBalance = Math.max(0, Number((liveBalance - orderAmount).toFixed(2)));
          }

          const updatedUserData = {
            ...(userDocData || { uid: userId }),
            balance: newBalance,
            updatedAt: nowIso
          };
          setLocalDoc("users", userId, updatedUserData);
          serverCache.users.set(userId, { data: updatedUserData, time: Date.now() });
          savePersistentCache();

          if (tursoClient) {
            const jsonStr = JSON.stringify(updatedUserData);
            await tursoClient.execute({ sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`, args: [jsonStr, nowIso, userId] }).catch(() => {});
            await tursoClient.execute({ sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('users', ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`, args: [userId, jsonStr, nowIso] }).catch(() => {});
          }
          setDocREST("users", userId, { balance: newBalance, updatedAt: nowIso }).catch(() => {});

          currentOrderData.balanceAlreadyDeducted = true;
          currentOrderData.deductedAmount = orderAmount;
          currentOrderData.newBalance = newBalance;
          currentOrderData.previousBalance = liveBalance;
        });
      }

      const s = sS && sS.exists ? (sS.data() || {}) : {};

      // 3. Resolve API credentials strictly from Admin DB configuration
      let pUrl = (s.providerApiUrl || s.apiUrl || s.api_url || s.provider_api_url || "").trim();
      let pKey = (s.providerApiKey || s.apiKey || s.api_key || s.provider_api_key || "").trim();
      let providerName = "Global Settings";

      if (c.providerId && c.providerId !== "global" && c.providerId !== "default") {
        const cachedProvider = serverCache.providers.get(c.providerId);
        let pData = cachedProvider ? (cachedProvider.data || cachedProvider) : null;
        
        if (!pData) {
          try {
            const pS = await getDocSafe("providers", c.providerId, undefined, true);
            if (pS && pS.exists) pData = pS.data();
          } catch (pErr) {}
        }

        if (!pData) {
          try {
            const client = getTursoClient();
            if (client) {
              const pRes = await client.execute({
                sql: `SELECT * FROM smm_providers WHERE id = ? LIMIT 1;`,
                args: [c.providerId]
              });
              if (pRes.rows.length > 0) {
                const r: any = pRes.rows[0];
                pData = {
                  id: r.id,
                  name: r.name,
                  apiUrl: r.api_url || r.apiUrl,
                  apiKey: r.api_key || r.apiKey
                };
              }
            }
          } catch (tErr) {}
        }

        if (pData) {
          providerName = pData.name || c.providerId;
          const resolvedUrl = (pData.api_url || pData.apiUrl || pData.providerApiUrl || pData.url || "").trim();
          const resolvedKey = (pData.api_key || pData.apiKey || pData.providerApiKey || pData.key || "").trim();
          if (resolvedUrl) pUrl = resolvedUrl;
          if (resolvedKey) pKey = resolvedKey;
        }
      }

      if (!pKey) {
        for (const [id, cacheObj] of serverCache.providers.entries()) {
          const d = cacheObj ? (cacheObj.data || cacheObj) : null;
          if (d) {
            const candidateKey = (d.api_key || d.apiKey || d.providerApiKey || d.key || "").trim();
            if (candidateKey) {
              pKey = candidateKey;
              pUrl = (d.api_url || d.apiUrl || d.providerApiUrl || d.url || pUrl).trim();
              providerName = d.name || id;
              break;
            }
          }
        }
      }

      if (!pUrl || !pKey) {
        await refundIfDeducted(userId, orderId, orderAmount);
        return { success: false, error: "Provider URL or API Key is not configured in Admin settings.", statusCode: 400 };
      }

      if (!pUrl.startsWith("http")) {
        pUrl = "https://" + pUrl;
      }

      const comboItemList = isComboCourse ? comboListFromCourse : [];
      const isComboService = comboItemList.length > 0;
      const quantity = cleanQty;

      const resolvedProviderServiceId = String(
        (c.providerServiceId && String(c.providerServiceId).trim() !== "0") ? c.providerServiceId :
        (c.provider_service_id && String(c.provider_service_id).trim() !== "0") ? c.provider_service_id :
        "0"
      ).trim();

      if (!isComboService && (!resolvedProviderServiceId || resolvedProviderServiceId === "0")) {
        await refundIfDeducted(userId, orderId, orderAmount);
        throw new Error(`Service ID for service "${c.title || 'Selected Service'}" is not configured.`);
      }

      // 4. Target Link (Preserve user's exact input without altering or converting)
      let finalLink = String(targetLink || "").trim();

      // --- MULTI-SERVICE COMBO PACKAGE PROCESSING ---
      if (isComboService && comboItemList.length > 0) {
        console.log(`[TRANSMIT-COMBO] Processing Combo Package for Order ${orderId} (${comboItemList.length} components)`);
        const comboResults: any[] = [];
        const comboErrors: string[] = [];

        for (let idx = 0; idx < comboItemList.length; idx++) {
          const item = comboItemList[idx];
          const itemProviderId = item.providerId || c.providerId || "global";
          const itemServiceId = String(item.providerServiceId || "0").trim();
          const itemQty = item.quantity || 1000;
          const itemName = item.name || `Combo Item #${idx + 1}`;

          console.log(`[TRANSMIT-COMBO] Sub-Order ${idx + 1}/${comboItemList.length}: "${itemName}" (Service ID: ${itemServiceId}, Qty: ${itemQty})`);

          let itemUrl = pUrl;
          let itemKey = pKey;

          if (itemProviderId && itemProviderId !== "global") {
            try {
              const pS = await getDocSafe("providers", itemProviderId, token, false);
              let pData = pS?.exists ? pS.data() : serverCache.providers.get(itemProviderId)?.data;
              if (pData) {
                if (pData.api_url || pData.apiUrl) itemUrl = (pData.api_url || pData.apiUrl).trim();
                if (pData.api_key || pData.apiKey) itemKey = (pData.api_key || pData.apiKey).trim();
              }
            } catch (errP: any) {
              console.warn(`[TRANSMIT-COMBO] Could not load provider ${itemProviderId}: ${errP.message}`);
            }
          }

          if (!itemUrl.startsWith("http")) itemUrl = "https://" + itemUrl;

          try {
            const params = new URLSearchParams();
            params.append("key", itemKey);
            params.append("action", "add");
            params.append("service", itemServiceId);
            params.append("link", finalLink);
            params.append("quantity", String(itemQty));

            const subRes = await axios.post(itemUrl, params, {
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              timeout: 15000
            });

            if (subRes.data && (subRes.data.order || subRes.data.id)) {
              const subOrderId = String(subRes.data.order || subRes.data.id);
              comboResults.push({ name: itemName, providerOrderId: subOrderId, serviceId: itemServiceId });
              console.log(`[TRANSMIT-COMBO] Sub-Order "${itemName}" Succeeded -> Provider Order ID #${subOrderId}`);
            } else {
              const errText = subRes.data?.error || subRes.data?.message || JSON.stringify(subRes.data);
              comboErrors.push(`${itemName}: ${errText}`);
              console.warn(`[TRANSMIT-COMBO] Sub-Order "${itemName}" warning: ${errText}`);
            }
          } catch (subErr: any) {
            const errText = subErr.response?.data?.error || subErr.response?.data?.message || subErr.message;
            comboErrors.push(`${itemName}: ${errText}`);
            console.error(`[TRANSMIT-COMBO] Sub-Order "${itemName}" failed: ${errText}`);
          }
        }

        if (comboResults.length > 0) {
          const combinedProviderOrderId = comboResults.map(r => `#${r.providerOrderId}`).join(" | ");
          console.log(`[TRANSMIT-COMBO] Combo order ${orderId} completed successfully: ${combinedProviderOrderId}`);
          
          await setDocSafe("orders", orderId, {
            ...currentOrderData,
            status: "Pending",
            providerId: c.providerId || currentOrderData?.providerId || "",
            providerOrderId: combinedProviderOrderId,
            comboResults,
            comboErrors,
            updatedAt: new Date().toISOString()
          }, token);

          return { success: true, providerOrderId: combinedProviderOrderId, newBalance: currentOrderData?.newBalance };
        } else {
          const failReason = comboErrors.join(" ; ") || "All combo items failed to transmit to providers.";
          await refundIfDeducted(userId, orderId, orderAmount);
          await setDocSafe("orders", orderId, {
            ...currentOrderData,
            status: "Failed",
            providerError: failReason,
            updatedAt: new Date().toISOString()
          }, token);
          throw new Error(`Combo Order Failed: ${failReason}`);
        }
      }

      console.log(`[TRANSMIT] Sending API request to: ${pUrl} (Provider: ${providerName}, Service ID: ${resolvedProviderServiceId})`);
      await logToDb("PROVIDER_REQUEST", { 
        orderId, 
        pUrl, 
        providerName,
        service: resolvedProviderServiceId,
        link: finalLink,
        quantity: quantity
      });

      // Configure primary provider cleanly without hardcoded external credentials
      const candidateProviders: Array<{ url: string; key: string; name: string }> = [];
      if (pUrl && pKey) {
        candidateProviders.push({ url: pUrl, key: pKey, name: providerName });
      }
      const uniqueProviders = Array.from(new Map(candidateProviders.map(p => [p.url, p])).values());

      let finalResData: any = null;
      let finalProviderName = providerName;
      let successfulProviderUrl = "";
      let primaryProviderError = "";

      for (let pIdx = 0; pIdx < uniqueProviders.length; pIdx++) {
        const prov = uniqueProviders[pIdx];
        console.log(`[TRANSMIT] Trying provider "${prov.name}" (${prov.url}) for order ${orderId} (Service: ${resolvedProviderServiceId})`);
        const params = new URLSearchParams();
        params.append("key", prov.key);
        params.append("action", "add");
        params.append("service", resolvedProviderServiceId);
        params.append("link", finalLink);
        params.append("quantity", String(quantity).trim());

        let attempts = 0;
        let provSuccess = false;
        let provData: any = null;

        while (attempts < 2 && !provSuccess) {
          try {
            attempts++;
            let targetUrl = prov.url;
            if (!targetUrl.includes("/api/") && !targetUrl.endsWith("/api/v2")) {
              const cleanedBase = targetUrl.endsWith("/") ? targetUrl.slice(0, -1) : targetUrl;
              if (attempts === 2) targetUrl = `${cleanedBase}/api/v2`;
            }

            const response = await axios.post(targetUrl, params.toString(), {
              headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json, text/plain, */*",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
              },
              timeout: 20000
            });

            let resD = response.data;
            if (typeof resD === "string") {
              try {
                resD = JSON.parse(resD);
              } catch (e) {
                if (resD.match(/^\d+$/)) resD = { order: resD };
              }
            }
            if (Array.isArray(resD) && resD.length > 0) resD = resD[0];

            const oId = resD?.order || resD?.order_id || resD?.orderid || resD?.orderId || resD?.id || resD?.data?.order;
            const isOk = resD?.status === "success" || resD?.success === true || oId;

            if (isOk) {
              provData = resD;
              provSuccess = true;
              finalProviderName = prov.name;
              successfulProviderUrl = prov.url;
              console.log(`[TRANSMIT-SUCCESS] Provider "${prov.name}" accepted order! Provider Order ID: ${oId}`);
              break;
            } else {
              const errTxt = resD?.error || resD?.message || JSON.stringify(resD);
              console.warn(`[TRANSMIT-REJECT] Provider "${prov.name}" returned error: ${errTxt}`);
              if (!primaryProviderError) {
                primaryProviderError = errTxt;
              }
              // If the provider gave a definitive validation error for this link or balance:
              const lower = String(errTxt || "").toLowerCase();
              if (lower.includes("already in work") || lower.includes("already in progress") || lower.includes("not enough balance") || lower.includes("link") || lower.includes("quantity") || lower.includes("min") || lower.includes("max")) {
                // The issue is with this link or provider balance; do not spam other providers
                break;
              }
            }
          } catch (axiosErr: any) {
            console.warn(`[TRANSMIT-FAIL] Provider "${prov.name}" attempt ${attempts} network error: ${axiosErr.message}`);
            if (!primaryProviderError) {
              primaryProviderError = axiosErr.response?.data?.error || axiosErr.response?.data?.message || axiosErr.message;
            }
          }
        }

        if (provSuccess && provData) {
          finalResData = provData;
          break;
        }

        // If the error was a link-in-work or insufficient balance error on primary, stop failover
        const lowerFirst = String(primaryProviderError || "").toLowerCase();
        if (lowerFirst.includes("already in work") || lowerFirst.includes("already in progress") || lowerFirst.includes("not enough balance")) {
          break;
        }
      }

      if (!finalResData) {
        let cleanReason = primaryProviderError || "Provider did not accept the order.";
        const lowerReason = cleanReason.toLowerCase();
        if (lowerReason.includes("current link already in work") || lowerReason.includes("already in work") || lowerReason.includes("already in progress")) {
          cleanReason = "Current link already in work! Please wait for the previous order on this link to finish, or use a different post link.";
        } else if (lowerReason.includes("not enough balance") || lowerReason.includes("low balance")) {
          cleanReason = "Provider panel has low balance. Please notify admin to recharge.";
        } else if (lowerReason.includes("incorrect api key") || lowerReason.includes("user disabled")) {
          cleanReason = "Provider API key configuration error. Please update provider settings in Admin.";
        }
        console.error(`[TRANSMIT] Order ${orderId} rejected: ${cleanReason}`);
        
        if (!skipStoreCompleted) {
          await updateDocSafe("orders", orderId, {
            status: "Failed",
            needsProviderTransmission: false,
            providerTransmissionStatus: "failed",
            error: cleanReason,
            updatedAt: new Date().toISOString()
          });
        }
        await refundIfDeducted(userId, orderId, orderAmount);
        return { success: false, error: cleanReason, statusCode: 400 };
      }

      let resData = finalResData;
      if (typeof resData === "string") {
        try {
          const trimmed = resData.trim();
          if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            resData = JSON.parse(trimmed);
          } else if (trimmed.match(/^\d+$/)) {
            resData = { order: trimmed };
          }
        } catch (e) {}
      }

      if (Array.isArray(resData) && resData.length > 0) {
        resData = resData[0];
      }

      let providerOrderId = resData?.order || resData?.order_id || resData?.orderid || resData?.orderId || resData?.id || resData?.ID || resData?.data?.order || resData?.data?.order_id || resData?.data?.id;
      const isStatusSuccess = resData?.status === "success" || 
                              resData?.status === "Success" || 
                              resData?.success === true || 
                              resData?.success === "true" ||
                              resData?.msg?.toLowerCase().includes("success") ||
                              resData?.message?.toLowerCase().includes("success") ||
                              resData?.data?.status === "success";

      if (!providerOrderId && typeof resData === "number") {
        providerOrderId = String(resData);
      }

      if (providerOrderId || isStatusSuccess) {
        const oId = providerOrderId ? String(providerOrderId) : "SENT_NO_ID";
        console.log(`[TRANSMIT] Successfully ordered from SMM panel. Provider Order ID: ${oId}`);

        const price = Number(currentOrderData.totalPrice || currentOrderData.total_price || 0);
        const oUserId = currentOrderData.userId || currentOrderData.user_id;
        const alreadyDeducted = currentOrderData?.balanceAlreadyDeducted || false;

        // Synchronously deduct balance in Firestore and memory cache (if not already deducted upfront)
        let updatedUserBal: number | undefined = currentOrderData.newBalance;
        if (oUserId && price > 0 && !alreadyDeducted) {
          console.log(`[DEDUCTION-START] Synchronously deducting ₹${price} from User ${oUserId} for order ${orderId}`);
          try {
            const deductRes: any = await adjustUserBalanceSafe(oUserId, -price, token);
            updatedUserBal = deductRes?.newBalance !== undefined ? deductRes.newBalance : (typeof deductRes === "number" ? deductRes : undefined);
            console.log(`[DEDUCTION-SUCCESS] Deducted ₹${price} from User ${oUserId} in database. New balance: ₹${updatedUserBal}`);
            await logToDb("BALANCE_DEDUCTION", { userId: oUserId, amount: price, orderId, success: true, newBalance: updatedUserBal });
          } catch (deductErr: any) {
            console.error(`[DEDUCTION-FAIL] Error during balance deduction for ${oUserId}:`, deductErr.message);
          }
        }

        // Save pending order document (live status synced from provider)
        const orderProvId = String(c?.providerId || currentOrderData?.providerId || "").trim();
        if (!skipStoreCompleted && orderId) {
          try {
            await setDocSafe("orders", orderId, {
              id: orderId,
              userId: oUserId || "",
              userEmail: currentOrderData.userEmail || currentOrderData.user_email || "",
              serviceId: currentOrderData.serviceId || currentOrderData.service_id || "",
              courseId: currentOrderData.courseId || currentOrderData.serviceId || "",
              providerId: orderProvId,
              providerServiceId: resolvedProviderServiceId,
              title: currentOrderData.title || currentOrderData.courseTitle || "",
              category: currentOrderData.category || "Other",
              quantity: Number(currentOrderData.quantity || 0),
              targetLink: String(currentOrderData.targetLink || currentOrderData.target_link || "").trim(),
              totalPrice: price,
              isCombo: !!currentOrderData.isCombo,
              comboItems: currentOrderData.comboItems || [],
              status: "Pending",
              providerOrderId: oId,
              needsProviderTransmission: false,
              providerTransmissionStatus: "sent",
              balanceAlreadyDeducted: true,
              updatedAt: new Date().toISOString(),
              createdAt: currentOrderData.createdAt || new Date().toISOString(),
              providerRawResponse: JSON.stringify(resData).substring(0, 800)
            }, token);
          } catch (saveErr: any) {
            console.warn(`[TRANSMIT] Order save warning: ${saveErr.message}`);
          }
        }

        // Maintain rotating latest 10 orders in user document (0 extra reads for Dashboard!)
        if (oUserId) {
          try {
            const uDoc = await getDocSafe("users", oUserId);
            const uData = uDoc?.data ? uDoc.data() : uDoc;
            const existingOrders = Array.isArray(uData?.latestOrders) ? uData.latestOrders : [];
            const newOrderSummary = {
              id: orderId,
              userId: oUserId,
              userEmail: currentOrderData.userEmail || currentOrderData.user_email || "",
              serviceId: currentOrderData.serviceId || currentOrderData.service_id || "",
              courseId: currentOrderData.courseId || currentOrderData.serviceId || "",
              providerId: orderProvId,
              providerServiceId: resolvedProviderServiceId,
              title: currentOrderData.title || currentOrderData.courseTitle || "",
              category: currentOrderData.category || "Other",
              quantity: Number(currentOrderData.quantity || 0),
              targetLink: String(currentOrderData.targetLink || currentOrderData.target_link || "").trim(),
              totalPrice: price,
              status: "Pending",
              providerOrderId: oId,
              createdAt: currentOrderData.createdAt || new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };
            const updatedLatestOrders = [
              newOrderSummary,
              ...existingOrders.filter((o: any) => o && o.id !== orderId && o.providerOrderId !== oId)
            ].slice(0, 10);

            await updateDocSafe("users", oUserId, {
              latestOrders: updatedLatestOrders,
              lastOrderedAt: new Date().toISOString()
            });
          } catch (ordSyncErr) {}
        }

        if (updatedUserBal === undefined && oUserId) {
          if (serverCache.users.has(oUserId)) {
            const cachedData = serverCache.users.get(oUserId)?.data || serverCache.users.get(oUserId);
            if (typeof cachedData?.balance === "number") {
              updatedUserBal = cachedData.balance;
            }
          }
        }

        return { success: true, providerOrderId: oId, newBalance: updatedUserBal };
      } else {
        // Collect rejection errors cleanly
        const rawError = resData?.error || resData?.message || resData?.msg || resData?.errors || resData?.ERR || resData?.status || resData?.reason || resData?.error_message || resData?.msg_error || resData?.data?.error;
        let errorMsg = "";

        if (rawError) {
          if (typeof rawError === "string") errorMsg = rawError;
          else if (Array.isArray(rawError)) errorMsg = rawError.join(", ");
          else if (typeof rawError === "object") {
            const firstInnerKey = Object.keys(rawError)[0];
            if (firstInnerKey && Array.isArray(rawError[firstInnerKey])) {
              errorMsg = `${firstInnerKey}: ${rawError[firstInnerKey][0]}`;
            } else if (rawError.message || rawError.error) {
              errorMsg = rawError.message || rawError.error;
            } else {
              errorMsg = JSON.stringify(rawError);
            }
          }
        } else if (typeof resData === "string" && resData.trim().length > 0) {
          errorMsg = resData.trim();
        } else if (typeof resData === "object" && resData !== null) {
          errorMsg = JSON.stringify(resData);
        }

        if (!errorMsg || errorMsg === "{}" || errorMsg === "null") {
          errorMsg = "Provider rejected the order without specific error reason. Please check provider API key and service ID.";
        }

        console.error(`[TRANSMIT] Provider rejected request: ${errorMsg}`);

        let finalErrorStr = typeof errorMsg === "string" ? errorMsg : JSON.stringify(errorMsg);
        const lowerErr = finalErrorStr.toLowerCase();
        
        if (lowerErr.includes("current link already in work") || lowerErr.includes("link already in work") || lowerErr.includes("link is already in work") || lowerErr.includes("link is already in progress")) {
          finalErrorStr = "Current link already in work";
        } else if (lowerErr.includes("server error has occurred") || lowerErr.includes("server error") || lowerErr.includes("a server error")) {
          finalErrorStr = `Provider Panel Error: SMM Provider panel ne server error diya (500). Kripya Admin -> Providers mein Provider API URL, Key aur Service ID (${resolvedProviderServiceId}) check karein.`;
        } else if (lowerErr.includes("not enough balance") || lowerErr.includes("insufficient balance") || lowerErr.includes("out of funds") || lowerErr.includes("low balance")) {
          finalErrorStr = "Provider Panel Out of Balance: Your SMM Provider panel account (e.g. SMMBin/SMMSpot) has ₹0 or insufficient funds. Please log into your provider panel account to add funds.";
        } else if (lowerErr.includes("incorrect api key") || lowerErr.includes("user disabled") || lowerErr.includes("invalid api key") || lowerErr.includes("key is missing")) {
          finalErrorStr = "Provider API Key Error: SMM Provider API Key is incorrect or disabled. Please update Provider API Key in Admin -> Settings.";
        } else if (lowerErr.includes("service inactive") || lowerErr.includes("service disabled") || lowerErr.includes("invalid service")) {
          finalErrorStr = `Provider Service Error: Service ID "${resolvedProviderServiceId}" is inactive or disabled on the provider panel. Please edit service in Admin.`;
        } else if (lowerErr.includes("link") && (lowerErr.includes("invalid") || lowerErr.includes("incorrect") || lowerErr.includes("bad"))) {
          finalErrorStr = "Provider Link Error: The provider panel rejected the link format. Please enter a full valid URL.";
        }

        if (skipStoreCompleted) {
          await setDocSafe("orders", orderId, {
            ...currentOrderData,
            status: "Failed",
            needsProviderTransmission: false,
            providerTransmissionStatus: "failed",
            error: `Provider Rejected Order (${finalErrorStr.substring(0, 400)})`,
            updatedAt: new Date().toISOString()
          });
        } else {
          await updateDocSafe("orders", orderId, {
            status: "Failed",
            needsProviderTransmission: false,
            providerTransmissionStatus: "failed",
            error: `Provider Rejected Order (${finalErrorStr.substring(0, 400)})`,
            updatedAt: new Date().toISOString()
          });
        }

        await refundIfDeducted(userId, orderId, orderAmount);
        return { 
          success: false, 
          error: finalErrorStr,
          currentBalance: currentOrderData?.newBalance,
          newBalance: currentOrderData?.newBalance,
          statusCode: 400
        };
      }
    } catch (e: any) {
      console.error(`[TRANSMIT] Severe Exception: ${e.message}`);
      if (e.statusCode === 400 && e.currentBalance !== undefined) {
        // Insufficient balance directly from Firebase, do not write a failed order doc (saves quota)
        return { success: false, error: e.message, currentBalance: e.currentBalance, statusCode: 400 };
      }

      if (skipStoreCompleted) {
        await setDocSafe("orders", orderId, {
          ...currentOrderData,
          status: "Failed",
          needsProviderTransmission: false,
          providerTransmissionStatus: "failed",
          error: e.message || "Internal transmission handler error",
          updatedAt: new Date().toISOString()
        }).catch(err => {
          console.error(`[TRANSMIT] Failed to set order status to Failed after severe exception: ${err.message}`);
        });
      } else {
        await updateDocSafe("orders", orderId, {
          status: "Failed",
          needsProviderTransmission: false,
          providerTransmissionStatus: "failed",
          error: e.message || "Internal transmission handler error",
          updatedAt: new Date().toISOString()
        }).catch(err => {
          console.error(`[TRANSMIT] Failed to set order status to Failed after severe exception: ${err.message}`);
        });
      }

      await refundIfDeducted(
        String(currentOrderData?.userId || currentOrderData?.user_id || ""),
        orderId,
        Number(currentOrderData?.totalPrice || currentOrderData?.total_price || 0)
      );
      return { 
        success: false, 
        error: e.message || "Unknown internal processing error",
        statusCode: e.statusCode || 400,
        currentBalance: e.currentBalance 
      };
    } finally {
      processingOrders.delete(orderId);
      console.log(`[TRANSMIT] Unlocked orderId: ${orderId}`);
    }
  };

  console.log("[SERVER] Order dispatcher initialized with zero-quota event-driven execution.");

  async function logToDb(event: string, data: any) {
    console.log(`[LOG-DB] ${event}:`, data);
    try {
      const logLine = `[${new Date().toISOString()}] ${event}: ${JSON.stringify(data)}\n`;
      fs.appendFileSync(path.join(process.cwd(), "backend_debug.log"), logLine);
    } catch (fsErr) {}
  }

  // Authenticated Order & Provider Transmission Endpoint
  app.post("/api/proxy-provider", async (req, res) => {
    try {
      const authUser = await getAuthUser(req);
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required to place or transmit orders." });
      }

      const b = req.body || {};
      const orderData = b.orderData || {};
      const payload = b.payload || {};
      const customFields = payload.customFields || b.customFields || {};

      const requestedUid = String(
        b.userId || b.user_id || 
        orderData.userId || orderData.user_id || 
        customFields.userId || 
        authUser.uid
      ).trim();

      if (!authUser.isAdmin && requestedUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Forbidden: Cannot place order for another user." });
      }

      const final_user_id = authUser.isAdmin ? requestedUid : authUser.uid;
      const final_user_email = authUser.isAdmin
        ? String(b.userEmail || b.user_email || orderData.userEmail || orderData.user_email || customFields.userEmail || authUser.email || "").trim()
        : authUser.email;

      const final_service_id = String(
        b.serviceId || b.service_id || b.courseId || 
        orderData.serviceId || orderData.courseId || 
        payload.service || b.service || ""
      ).trim();

      const final_target_link = String(
        b.targetLink || b.target_link || b.link || 
        orderData.targetLink || orderData.target_link || 
        payload.link || ""
      ).trim().slice(0, 1000);

      const rawQuantity = b.quantity || orderData.quantity || payload.quantity || 1;
      const final_quantity = Math.max(1, Math.floor(Number(rawQuantity) || 1));

      let orderId = String(b.orderId || b.id || orderData.orderId || orderData.id || "").trim();
      const skipStoreCompleted = Boolean(authUser.isAdmin && (b.skipStoreCompleted || orderData.skipStoreCompleted));

      if (!orderId) {
        orderId = `ord_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
      } else {
        const existingOrd = await getDocSafe("orders", orderId, undefined, true).catch(() => null);
        if (existingOrd?.exists) {
          const ex = existingOrd.data() || {};
          if (!authUser.isAdmin) {
            return res.status(409).json({ success: false, error: "Duplicate order reference.", orderId });
          }
          if (ex.providerOrderId && ex.providerOrderId !== "PENDING") {
            return res.json({ success: true, providerOrderId: ex.providerOrderId, orderId, newBalance: ex.newBalance });
          }
        }
      }

      const payloadData = {
        userId: final_user_id,
        user_id: final_user_id,
        userEmail: final_user_email,
        user_email: final_user_email,
        serviceId: final_service_id,
        courseId: final_service_id,
        category: String(b.category || orderData.category || "Other").trim(),
        quantity: final_quantity,
        targetLink: final_target_link,
        target_link: final_target_link,
        link: final_target_link,
        balanceAlreadyDeducted: false,
        status: "Pending"
      };

      const userToken = (req.headers.authorization as string) || "";

      const result = await withUserOrderLock(final_user_id, async () => {
        return await transmitOrderToProviderDirect(orderId, payloadData, skipStoreCompleted, userToken);
      });

      if (result.success) {
        return res.json({ 
          success: true, 
          isAsync: false, 
          providerOrderId: result.providerOrderId, 
          orderId,
          newBalance: result.newBalance
        });
      } else {
        const statusCode = result.statusCode || 400;
        return res.status(statusCode).json({ 
          success: false, 
          error: result.alreadyProcessing ? "Processing in-progress..." : result.error, 
          orderId,
          currentBalance: result.currentBalance,
          newBalance: result.newBalance
        });
      }
    } catch (e: any) {
      console.error(`[HTTP Proxy] Severe endpoint exception: ${e.message}`);
      const status = e.statusCode && e.statusCode < 500 ? e.statusCode : 400;
      return res.status(status).json({ 
        success: false, 
        error: e.message || "Failed to process order. Please check service and link.", 
        currentBalance: e.currentBalance,
        orderId: req.body?.orderId || "ord_" + Date.now() 
      });
    }
  });

  // Test Firebase Connection Diagnostic (Admin ONLY — strips payment secrets)
  app.get("/api/test-firebase", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    const results: any = {};
    try {
      results.useRestFallback = useRestFallback;
      results.firebaseConfig = { projectId, dbId };
      try {
        const adminSnap = await fdb.collection("settings").doc("payment").get();
        results.adminSdk = {
          success: adminSnap.exists,
          data: adminSnap.exists ? sanitizePublicSettings(adminSnap.data()) : null,
          exists: adminSnap.exists
        };
      } catch (adminErr: any) {
        results.adminSdk = { success: false, error: adminErr.message, code: adminErr.code };
      }

      try {
        const restResult = await getDocREST("settings", "payment", req.headers.authorization as string);
        results.restSdk = {
          success: restResult.exists,
          data: restResult.exists ? sanitizePublicSettings(restResult.data()) : null
        };
      } catch (restErr: any) {
        results.restSdk = { success: false, error: restErr.message };
      }

      return res.json(results);
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // Test Provider API (Admin ONLY)
  app.post("/api/test-provider", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { providerId, providerApiUrl, providerApiKey } = req.body || {};
      let pUrl = (providerApiUrl || "").trim();
      let pKey = (providerApiKey || "").trim();

      if (!pUrl || !pKey) {
        if (providerId) {
          try {
            const lDoc = getLocalDoc("providers", providerId);
            if (lDoc) {
              if (!pUrl) pUrl = (lDoc.apiUrl || lDoc.api_url || lDoc.providerApiUrl || lDoc.url || "").trim();
              if (!pKey) pKey = (lDoc.apiKey || lDoc.api_key || lDoc.providerApiKey || lDoc.key || "").trim();
            }
          } catch (e) {}
          if (!pKey && serverCache.providers.has(providerId)) {
            const d = serverCache.providers.get(providerId)?.data;
            if (d) {
              if (!pUrl) pUrl = (d.apiUrl || d.api_url || d.providerApiUrl || d.url || "").trim();
              if (!pKey) pKey = (d.apiKey || d.api_key || d.providerApiKey || d.key || "").trim();
            }
          }
          if (!pKey) {
            try {
              const pS = await getDocSafe("providers", providerId, req.headers.authorization as string, true);
              if (pS.exists) {
                const data = pS.data() || {};
                if (!pUrl) pUrl = (data.apiUrl || data.api_url || data.providerApiUrl || data.url || "").trim();
                if (!pKey) pKey = (data.apiKey || data.api_key || data.providerApiKey || data.key || "").trim();
              }
            } catch (e) {}
          }
        }
        if (!pUrl || !pKey) {
          const sS = await getDocSafe("settings", "payment", req.headers.authorization as string, true);
          const data = sS.data() || {};
          if (!pUrl) pUrl = (data.providerApiUrl || data.apiUrl || data.api_url || data.provider_api_url || "").trim();
          if (!pKey) pKey = (data.providerApiKey || data.apiKey || data.api_key || data.provider_api_key || "").trim();
        }
      }

      if (!pUrl || !pKey) {
        return res.status(400).json({ error: "Provider URL and API Key are required." });
      }
      if (!pUrl.startsWith("http")) pUrl = "https://" + pUrl;

      const params = new URLSearchParams();
      params.append("key", pKey);
      params.append("action", "balance");

      const headers = {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json, text/plain, */*",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
      };

      let response: any = null;
      let lastErrorStr = "";
      try {
        response = await axios.post(pUrl, params.toString(), { headers, timeout: 15000 });
      } catch (e: any) {
        lastErrorStr = e.response?.data?.error || e.message;
      }

      if (!response?.data?.balance) {
        try {
          const separator = pUrl.includes("?") ? "&" : "?";
          const getRes = await axios.get(`${pUrl}${separator}${params.toString()}`, { headers, timeout: 15000 });
          if (getRes?.data?.balance !== undefined) response = getRes;
        } catch (e: any) {
          if (!lastErrorStr) lastErrorStr = e.message;
        }
      }

      let resData = response?.data;
      if (typeof resData === "string") {
        try { resData = JSON.parse(resData); } catch (e) {}
      }

      if (resData && resData.balance !== undefined) {
        res.json({ success: true, balance: resData.balance, currency: resData.currency || "INR" });
      } else if (resData && resData.error) {
        res.status(400).json({ error: typeof resData.error === "string" ? resData.error : JSON.stringify(resData.error) });
      } else {
        res.status(400).json({ error: lastErrorStr || "Failed to fetch balance from provider API." });
      }
    } catch (e: any) {
      res.status(500).json({ error: e.response?.data?.error || e.message || "Connection failed to provider API" });
    }
  });

  // Shared zero-waste provider rate lookup & automatic % margin price sync helpers
  const providerServicesMemCache = new Map<string, { list: any[]; time: number }>();
  let isMarginSyncRunning = false;

  const resolveProviderApiCreds = async (cleanPid: string, authHeader?: string): Promise<{ apiUrl: string; apiKey: string }> => {
    let pUrl = "";
    let pKey = "";
    try {
      const lDoc = getLocalDoc("providers", cleanPid);
      if (lDoc) {
        pUrl = String(lDoc.apiUrl || lDoc.api_url || lDoc.providerApiUrl || lDoc.url || "").trim();
        pKey = String(lDoc.apiKey || lDoc.api_key || lDoc.providerApiKey || lDoc.key || "").trim();
      }
    } catch (e) {}
    if ((!pUrl || !pKey) && serverCache.providers.has(cleanPid)) {
      const d = serverCache.providers.get(cleanPid)?.data;
      if (d) {
        if (!pUrl) pUrl = String(d.apiUrl || d.api_url || d.providerApiUrl || d.url || "").trim();
        if (!pKey) pKey = String(d.apiKey || d.api_key || d.providerApiKey || d.key || "").trim();
      }
    }
    if (!pUrl || !pKey) {
      try {
        const tursoClient = getTursoClient();
        if (tursoClient) {
          const pRes = await tursoClient.execute({
            sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`,
            args: [cleanPid]
          });
          if (pRes.rows.length > 0) {
            if (!pUrl) pUrl = String(pRes.rows[0].api_url || "").trim();
            if (!pKey) pKey = String(pRes.rows[0].api_key || "").trim();
          }
        }
      } catch (e) {}
    }
    if (!pUrl || !pKey) {
      try {
        const pS = await getDocSafe("providers", cleanPid, authHeader, true);
        if (pS.exists) {
          const data = pS.data() || {};
          if (!pUrl) pUrl = String(data.apiUrl || data.api_url || data.providerApiUrl || data.url || "").trim();
          if (!pKey) pKey = String(data.apiKey || data.api_key || data.providerApiKey || data.key || "").trim();
        }
      } catch (e) {}
    }
    if (pUrl && !pUrl.startsWith("http")) pUrl = "https://" + pUrl;
    return { apiUrl: pUrl, apiKey: pKey };
  };

  const fetchProviderServicesCached = async (
    cleanPid: string,
    pUrl: string,
    pKey: string,
    forceFresh = false,
    timeoutMs = 20000
  ): Promise<any[]> => {
    const cacheKey = `${cleanPid}:${pUrl}`;
    const cached = providerServicesMemCache.get(cacheKey);
    if (!forceFresh && cached && (Date.now() - cached.time < 2 * 60 * 1000)) {
      return cached.list;
    }
    const params = new URLSearchParams();
    params.append("key", pKey);
    params.append("action", "services");
    const headers = {
      "Content-Type": "application/x-www-form-urlencoded",
      "Accept": "application/json, text/plain, */*",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
    };
    let response: any = null;
    try {
      response = await axios.post(pUrl, params.toString(), { headers, timeout: timeoutMs });
    } catch (e: any) {
      const sep = pUrl.includes("?") ? "&" : "?";
      response = await axios.get(`${pUrl}${sep}${params.toString()}`, { headers, timeout: timeoutMs });
    }
    let raw = response?.data;
    if (typeof raw === "string") {
      try { raw = JSON.parse(raw); } catch (e) {}
    }
    let servicesList: any[] | null = null;
    if (Array.isArray(raw)) servicesList = raw;
    else if (raw && Array.isArray(raw.services)) servicesList = raw.services;
    else if (raw && raw.error) {
      throw new Error(typeof raw.error === "string" ? raw.error : JSON.stringify(raw.error));
    } else {
      throw new Error("Provider did not return a services list.");
    }
    providerServicesMemCache.set(cacheKey, { list: servicesList, time: Date.now() });
    return servicesList;
  };

  const syncMarginServicesPrices = async (opts?: { force?: boolean; authHeader?: string }) => {
    if (isMarginSyncRunning) {
      return { success: true, skipped: true, checked: 0, updated: 0, message: "Sync already running." };
    }
    isMarginSyncRunning = true;
    try {
      // Zero Firestore reads: read from in-memory cache first, else single Turso query
      let allCourses: any[] = [];
      if (serverCache.courses.size > 0) {
        allCourses = Array.from(serverCache.courses.entries()).map(([id, entry]) => ({ id, ...(entry?.data || entry) }));
      } else {
        const tursoClient = getTursoClient();
        if (tursoClient) {
          const rs = await tursoClient.execute(`SELECT id, data FROM smm_courses WHERE status != 'deleted';`);
          for (const row of rs.rows || []) {
            if (typeof row.data === "string") {
              try {
                allCourses.push({ id: String(row.id), ...JSON.parse(row.data) });
              } catch {}
            }
          }
        }
      }

      // Strictly touch ONLY % Profit Margin services (Fixed Price services are 100% untouched)
      const marginServices = allCourses.filter((c) => {
        if (!c || !c.id) return false;
        const isCombo = Boolean(c.isCombo || c.is_combo || c.serviceType === "combo");
        return !isCombo
          && c.pricingMode === "margin"
          && Number(c.marginPercent) > 0
          && String(c.providerId || "").trim() !== ""
          && String(c.providerServiceId || "").trim() !== "";
      });

      if (marginServices.length === 0) {
        return { success: true, checked: 0, updated: 0, updates: [], message: "No % Margin services found." };
      }

      // Group by providerId so we make only ONE API call per provider
      const grouped = new Map<string, any[]>();
      for (const svc of marginServices) {
        const pid = String(svc.providerId).trim();
        if (!grouped.has(pid)) grouped.set(pid, []);
        grouped.get(pid)!.push(svc);
      }

      const updates: Array<{ id: string; title: string; oldPrice: number; newPrice: number; providerRate: number }> = [];
      let checked = 0;

      for (const [pid, svcs] of grouped.entries()) {
        const creds = await resolveProviderApiCreds(pid, opts?.authHeader);
        if (!creds.apiUrl || !creds.apiKey) continue;

        let liveList: any[] = [];
        try {
          liveList = await fetchProviderServicesCached(pid, creds.apiUrl, creds.apiKey, Boolean(opts?.force));
        } catch (err: any) {
          console.warn(`[MARGIN-SYNC] Provider ${pid} fetch failed:`, err?.message || err);
          continue;
        }

        const liveById = new Map<string, any>();
        for (const item of liveList) {
          const sid = String(item?.service ?? item?.id ?? item?.service_id ?? "").trim();
          if (sid) liveById.set(sid, item);
        }

        for (const svc of svcs) {
          checked++;
          const sid = String(svc.providerServiceId).trim();
          const matched = liveById.get(sid);
          if (!matched) continue;

          const liveRate = Number(matched.rate ?? matched.price ?? 0);
          if (!Number.isFinite(liveRate) || liveRate <= 0) continue;

          const marginPct = Number(svc.marginPercent);
          const isPkg = Boolean(svc.isPackage || svc.is_package);
          const pkgQty = Number(svc.packageQuantity || svc.package_quantity || 1000);

          let shouldWrite = false;
          let updatedDoc: any = null;

          if (isPkg && pkgQty > 0) {
            const oldPkgPrice = Number(svc.packagePrice ?? svc.package_price ?? 0);
            const newPkgPrice = Math.max(1, Math.round(((liveRate * pkgQty) / 1000) * (marginPct / 100)));
            // Write ONLY when the rounded selling price actually changed (zero wasted DB writes!)
            if (newPkgPrice !== oldPkgPrice) {
              const newRatePerK = Number(((newPkgPrice / pkgQty) * 1000).toFixed(4));
              updatedDoc = {
                ...svc,
                providerRate: liveRate,
                packagePrice: newPkgPrice,
                price: newRatePerK,
                pricePerThousand: newRatePerK,
                updatedAt: new Date().toISOString()
              };
              updates.push({ id: svc.id, title: svc.title || sid, oldPrice: oldPkgPrice, newPrice: newPkgPrice, providerRate: liveRate });
              shouldWrite = true;
            }
          } else {
            const oldPrice = Number(svc.pricePerThousand ?? svc.price ?? 0);
            const newPrice = Math.max(1, Math.round(liveRate * (marginPct / 100)));
            // Write ONLY when the rounded selling price actually changed (zero wasted DB writes!)
            if (newPrice !== oldPrice) {
              updatedDoc = {
                ...svc,
                providerRate: liveRate,
                price: newPrice,
                pricePerThousand: newPrice,
                updatedAt: new Date().toISOString()
              };
              updates.push({ id: svc.id, title: svc.title || sid, oldPrice, newPrice, providerRate: liveRate });
              shouldWrite = true;
            }
          }

          if (shouldWrite && updatedDoc) {
            await setTursoDoc("courses", svc.id, updatedDoc).catch(() => {});
            try { setLocalDoc("courses", svc.id, updatedDoc); } catch {}
            serverCache.courses.set(svc.id, { data: updatedDoc, time: Date.now() });
          }
        }
      }

      if (updates.length > 0) {
        serverCachedCourses = null;
        serverCachedCoursesTime = 0;
        savePersistentCache();
        console.log(`[MARGIN-SYNC] Updated ${updates.length}/${checked} margin service prices (0 Fixed services touched).`);
      }

      return {
        success: true,
        checked,
        updated: updates.length,
        updates,
        message: updates.length > 0
          ? `Updated ${updates.length} of ${checked} margin services (Fixed services untouched).`
          : `Checked ${checked} margin services — all prices are already up to date (0 DB writes).`
      };
    } finally {
      isMarginSyncRunning = false;
    }
  };

  // Fetch single service live rate from Provider API (Admin ONLY)
  app.post("/api/admin/provider-service-rate", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const { providerId, providerServiceId } = req.body || {};
      const cleanPid = String(providerId || "").trim();
      const cleanSid = String(providerServiceId || "").trim();
      if (!cleanPid || !cleanSid) {
        return res.status(400).json({ success: false, error: "Provider and Provider Service ID are required." });
      }
      const creds = await resolveProviderApiCreds(cleanPid, req.headers.authorization as string);
      if (!creds.apiUrl || !creds.apiKey) {
        return res.status(400).json({ success: false, error: "Selected provider URL or API Key not found." });
      }
      const servicesList = await fetchProviderServicesCached(cleanPid, creds.apiUrl, creds.apiKey, false);
      const matched = servicesList.find((s: any) =>
        String(s?.service ?? s?.id ?? s?.service_id ?? "").trim() === cleanSid
      );
      if (!matched) {
        return res.status(404).json({
          success: false,
          error: `Service ID "${cleanSid}" not found on this provider.`
        });
      }
      const parsedRate = Number(matched.rate ?? matched.price ?? 0);
      if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
        return res.status(400).json({ success: false, error: "Invalid rate returned for this service ID." });
      }
      return res.json({
        success: true,
        service: {
          id: cleanSid,
          name: String(matched.name || matched.title || "").trim(),
          rate: parsedRate,
          min: Number(matched.min || 0),
          max: Number(matched.max || 0),
          category: String(matched.category || "").trim(),
          type: String(matched.type || "").trim()
        }
      });
    } catch (e: any) {
      return res.status(500).json({
        success: false,
        error: e.response?.data?.error || e.message || "Failed to fetch live rate from provider."
      });
    }
  });

  // Manual 1-click sync of all % Profit Margin services (Admin ONLY, write-only-on-change)
  app.post("/api/admin/sync-margin-prices", async (req, res) => {
    if (!(await isAuthorizedAdmin(req))) {
      return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
    }
    try {
      const result = await syncMarginServicesPrices({ force: true, authHeader: req.headers.authorization as string });
      return res.json(result);
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Margin price sync failed." });
    }
  });

  // Check Order Status (Owner / Admin ONLY)
  app.post("/api/order-status", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: "Authentication required." });
    const { orderId } = req.body || {};
    if (!orderId) return res.status(400).json({ error: "orderId required" });
    try {
      const oS = await getDocSafe("orders", String(orderId));
      if (!oS.exists) return res.status(404).json({ error: "Order not found" });
      const ord = oS.data() || {};
      const ordUid = String(ord.userId || ord.user_id || "").trim();
      if (!authUser.isAdmin && ordUid !== authUser.uid) {
        return res.status(403).json({ error: "Forbidden." });
      }
      res.json({ success: true, status: ord.status });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  const normalizeProviderStatusServer = (raw: any): string => {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return "";
    if (s === "completed" || s === "complete" || s === "done") return "Completed";
    if (s === "processing" || s === "prosess" || s === "proccessing") return "Processing";
    if (s === "in progress" || s === "inprogress" || s === "in_progress" || s === "active") return "In Progress";
    if (s === "pending" || s === "awaiting" || s === "queued") return "Pending";
    if (s === "partial") return "Partial";
    if (s === "canceled" || s === "cancelled") return "Canceled";
    if (s === "refunded" || s === "refund") return "Refunded";
    if (s === "failed" || s === "fail" || s === "error" || s === "rejected") return "Failed";
    return String(raw).trim().replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const memServerOrderLastSyncCheck = (globalThis as any).__smmServerOrderLastSyncCheck || ((globalThis as any).__smmServerOrderLastSyncCheck = new Map<string, number>());

  const syncOrderStatusServer = async (orderOrId: string | any, authHeader?: string, forceSync = false) => {
    const orderId = typeof orderOrId === "string" ? orderOrId : String(orderOrId?.id || orderOrId?.orderId || "");
    if (!orderId) return { success: false, notFound: true, error: "Order not found" };

    const tursoClient = getTursoClient();
    let order = (typeof orderOrId === "object" && orderOrId?.id && (orderOrId?.providerOrderId || orderOrId?.provider_order_id))
      ? orderOrId
      : null;

    if (!order) {
      const oS = await getDocSafe("orders", orderId);
      order = oS?.exists ? oS.data() : null;
    }

    if (!order && tursoClient) {
      try {
        const res = await tursoClient.execute({
          sql: `SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders WHERE id = ? LIMIT 1;`,
          args: [orderId]
        });
        if (res.rows.length > 0) {
          const r: any = res.rows[0];
          const parsed = typeof r.data === "string" ? JSON.parse(r.data) : (r.data || {});
          order = { id: String(r.id), userId: r.user_id, serviceId: r.service_id, status: r.status || "Pending", providerOrderId: r.api_order_id, ...parsed };
        }
      } catch (e) {}
    }

    if (!order) return { success: false, notFound: true, error: "Order not found" };

    const currentStatus = String(order.status || "Pending");
    const terminalStatuses = ["completed", "canceled", "cancelled", "refunded", "partial", "failed"];
    const memServerRefundLocks = (globalThis as any).__smmServerRefundLocks || ((globalThis as any).__smmServerRefundLocks = new Set<string>());

    const refundOrderIfEligibleServer = async (
      orderObj: any,
      nextStatus: string,
      remainsVal?: any
    ): Promise<{ refunded: boolean; amount: number; newBalance?: number; order?: any }> => {
      if (!orderObj || !orderObj.id) return { refunded: false, amount: 0 };
      const oId = String(orderObj.id);
      const oUid = String(orderObj.userId || orderObj.user_id || "").trim();
      if (!oUid) return { refunded: false, amount: 0 };

      if (orderObj.balanceRefunded === true || orderObj.refundChecked === true || Number(orderObj.refundedAmount || 0) > 0 || memServerRefundLocks.has(oId)) {
        return { refunded: false, amount: 0 };
      }

      const normNext = normalizeProviderStatusServer(nextStatus).toLowerCase();
      const orderPrice = Number(orderObj.totalPrice || orderObj.total_price || orderObj.charge || 0);
      if (orderPrice <= 0) return { refunded: false, amount: 0 };

      let refundAmt = 0;
      if (normNext === "canceled" || normNext === "cancelled" || normNext === "refunded") {
        refundAmt = Number(orderPrice.toFixed(2));
      } else if (normNext === "partial") {
        const rem = Number(remainsVal ?? orderObj.remains ?? 0);
        const qty = Number(orderObj.quantity || 0);
        if (rem > 0 && qty > 0) {
          refundAmt = Math.min(orderPrice, Number(((rem / qty) * orderPrice).toFixed(2)));
        }
      }

      if (refundAmt <= 0) {
        if (!orderObj.refundChecked) {
          const checkedNow = new Date().toISOString();
          const checkedOrd = { ...orderObj, refundChecked: true, updatedAt: checkedNow, id: oId };
          await updateDocSafe("orders", oId, { refundChecked: true, updatedAt: checkedNow });
          if (tursoClient) {
            await tursoClient.execute({ sql: `UPDATE smm_orders SET data = ? WHERE id = ?;`, args: [JSON.stringify(checkedOrd), oId] }).catch(() => {});
          }
          return { refunded: false, amount: 0, order: checkedOrd };
        }
        return { refunded: false, amount: 0 };
      }

      const nowIso = new Date().toISOString();
      if (tursoClient) {
        try {
          const lockRes = await tursoClient.execute({
            sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                  VALUES ('order_refunds', ?, ?, ?)
                  ON CONFLICT(collection, id) DO NOTHING;`,
            args: [
              oId,
              JSON.stringify({ orderId: oId, userId: oUid, amount: refundAmt, reason: nextStatus, refundedAt: nowIso }),
              nowIso
            ]
          });
          if (!lockRes || lockRes.rowsAffected === 0) {
            memServerRefundLocks.add(oId);
            if (!orderObj.balanceRefunded || !orderObj.refundChecked) {
              const healedOrd = { ...orderObj, balanceRefunded: true, refundChecked: true, updatedAt: nowIso, id: oId };
              await updateDocSafe("orders", oId, { balanceRefunded: true, refundChecked: true, updatedAt: nowIso });
              await tursoClient.execute({ sql: `UPDATE smm_orders SET data = ? WHERE id = ?;`, args: [JSON.stringify(healedOrd), oId] }).catch(() => {});
              return { refunded: false, amount: 0, order: healedOrd };
            }
            return { refunded: false, amount: 0 };
          }
        } catch (e) {}
      }

      memServerRefundLocks.add(oId);

      const adjRes: any = await adjustUserBalanceSafe(oUid, refundAmt, authHeader);
      const newBal = adjRes?.newBalance;

      const refundFields = {
        status: normalizeProviderStatusServer(nextStatus) || nextStatus,
        balanceRefunded: true,
        refundChecked: true,
        refundedAmount: refundAmt,
        refundedAt: nowIso,
        updatedAt: nowIso
      };
      await updateDocSafe("orders", oId, refundFields);

      const mergedOrd = { ...orderObj, ...refundFields, id: oId };
      if (tursoClient) {
        await tursoClient.execute({
          sql: `UPDATE smm_orders SET status = ?, data = ? WHERE id = ?;`,
          args: [refundFields.status, JSON.stringify(mergedOrd), oId]
        }).catch(() => {});
      }

      if (serverCache.orders.has(oId)) {
        const cached = serverCache.orders.get(oId);
        if (cached) cached.data = { ...(cached.data || {}), ...refundFields };
      }
      serverCache.latestOrders = serverCache.latestOrders.map((o: any) =>
        o && String(o.id) === oId ? { ...o, ...refundFields } : o
      );

      try {
        await withUserWalletLockServer(oUid, async () => {
          const uDoc = await getDocSafe("users", oUid);
          const uData = uDoc?.data ? uDoc.data() : uDoc;
          if (uData && Array.isArray(uData.latestOrders)) {
            const nextLatest = uData.latestOrders.map((lo: any) =>
              lo && (String(lo.id) === oId || (orderObj.providerOrderId && String(lo.providerOrderId) === String(orderObj.providerOrderId)))
                ? { ...lo, ...refundFields }
                : lo
            );
            await updateDocSafe("users", oUid, { latestOrders: nextLatest, updatedAt: nowIso });
          }
        });
      } catch (e) {}

      console.log(`[REFUND-ON-CANCEL] ✅ Refunded ₹${refundAmt} to user ${oUid} for ${refundFields.status} order ${oId}`);
      return { refunded: true, amount: refundAmt, newBalance: newBal, order: mergedOrd };
    };

    if (terminalStatuses.includes(currentStatus.toLowerCase())) {
      const normalizedCur = normalizeProviderStatusServer(currentStatus) || currentStatus;
      const createdMs = new Date(order.createdAt || order.created_at || 0).getTime();
      const isRecent = !isNaN(createdMs) && Date.now() - createdMs < 7 * 24 * 60 * 60 * 1000;
      if (isRecent && !order.balanceRefunded && !order.refundChecked && ["canceled", "cancelled", "refunded", "partial"].includes(currentStatus.toLowerCase())) {
        const refRes = await refundOrderIfEligibleServer(order, normalizedCur, order.remains);
        if (refRes.refunded) {
          return { success: true, status: normalizedCur, upToDate: true, updated: true, refundedAmount: refRes.amount, newBalance: refRes.newBalance, order: refRes.order || order };
        }
        if (refRes.order) {
          return { success: true, status: normalizedCur, upToDate: true, updated: false, order: refRes.order };
        }
      }
      return { success: true, status: normalizedCur, upToDate: true, updated: false, order };
    }

    const rawProvOrderId = String(order.providerOrderId || order.provider_order_id || "").trim();
    if (!rawProvOrderId || rawProvOrderId === "PENDING" || rawProvOrderId === "SUCCESS" || rawProvOrderId === "SENT_NO_ID" || rawProvOrderId === "N/A") {
      return { success: true, status: currentStatus, updated: false, message: "No provider ID yet", order };
    }

    const lastSrvCheckMs = memServerOrderLastSyncCheck.get(orderId) || 0;
    if (!forceSync && Date.now() - lastSrvCheckMs < 45 * 1000) {
      return { success: true, status: currentStatus, updated: false, order };
    }
    memServerOrderLastSyncCheck.set(orderId, Date.now());

    // Resolve provider credentials
    let pUrl = "";
    let pKey = "";
    let provId = String(order.providerId || order.provider_id || "").trim();
    const sId = String(order.courseId || order.serviceId || order.service_id || "").trim();

    if (!provId && sId) {
      const cS = await getDocSafe("courses", sId);
      if (cS?.exists) {
        provId = String(cS.data()?.providerId || cS.data()?.provider_id || "").trim();
      }
    }

    if (provId && provId !== "global") {
      let pData = serverCache.providers.get(provId)?.data;
      if (!pData) {
        const pS = await getDocSafe("providers", provId, authHeader);
        pData = pS?.exists ? pS.data() : serverCache.providers.get(provId)?.data;
      }
      if (!pData && tursoClient) {
        try {
          const pRes = await tursoClient.execute({ sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`, args: [provId] });
          if (pRes.rows.length > 0) {
            pData = { apiUrl: pRes.rows[0].api_url, apiKey: pRes.rows[0].api_key };
          }
        } catch (e) {}
      }
      if (pData) {
        pUrl = String(pData.apiUrl || pData.api_url || "").trim();
        pKey = String(pData.apiKey || pData.api_key || "").trim();
      }
    }

    if (!pUrl || !pKey) {
      let sData = serverCache.settings?.data;
      if (!sData) {
        const sS = await getDocSafe("settings", "payment", authHeader);
        sData = sS?.data?.() || {};
      }
      if (!pUrl) pUrl = String(sData.providerApiUrl || "").trim();
      if (!pKey) pKey = String(sData.providerApiKey || "").trim();
    }

    if (!pUrl || !pKey) {
      return { success: false, status: currentStatus, updated: false, error: "Provider credentials not configured." };
    }
    const finalUrl = pUrl.startsWith("http") ? pUrl : `https://${pUrl}`;

    const subIds = rawProvOrderId
      .split(/[|,]/)
      .map((s) => s.replace(/^#/, "").trim())
      .filter((s) => s.length > 0 && s !== "PENDING" && s !== "N/A");

    if (subIds.length === 0) {
      return { success: true, status: currentStatus, updated: false, order };
    }

    const queryOne = async (id: string) => {
      const params = new URLSearchParams();
      params.append("key", pKey);
      params.append("action", "status");
      params.append("order", id);
      let resp: any = null;
      try {
        resp = await axios.post(finalUrl, params.toString(), {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 8000
        });
      } catch (e) {
        const sep = finalUrl.includes("?") ? "&" : "?";
        resp = await axios.get(`${finalUrl}${sep}${params.toString()}`, { timeout: 8000 });
      }
      let data = resp?.data;
      if (typeof data === "string") {
        try { data = JSON.parse(data); } catch (e) {}
      }
      return data;
    };

    let pStatus = "";
    let latestMeta: any = {};

    if (subIds.length === 1) {
      const rData = await queryOne(subIds[0]);
      const keyed = (rData && typeof rData === "object" && rData[subIds[0]] && typeof rData[subIds[0]] === "object") ? rData[subIds[0]] : null;
      pStatus = normalizeProviderStatusServer(rData?.status || rData?.data?.status || keyed?.status);
      if (rData?.remains !== undefined || keyed?.remains !== undefined) latestMeta.remains = rData?.remains ?? keyed?.remains;
      if (rData?.start_count !== undefined || keyed?.start_count !== undefined) latestMeta.startCount = rData?.start_count ?? keyed?.start_count;
      if (!pStatus) {
        return { success: false, status: currentStatus, updated: false, error: rData?.error || keyed?.error || "Failed to fetch status" };
      }
    } else {
      const results = await Promise.allSettled(subIds.map((id) => queryOne(id)));
      const statuses = results
        .map((r, idx) => {
          if (r.status !== "fulfilled") return "";
          const v = r.value;
          const keyed = (v && typeof v === "object" && v[subIds[idx]] && typeof v[subIds[idx]] === "object") ? v[subIds[idx]] : null;
          return normalizeProviderStatusServer(v?.status || v?.data?.status || keyed?.status);
        })
        .filter(Boolean);
      if (statuses.length === 0) {
        return { success: false, status: currentStatus, updated: false, error: "Failed to fetch status" };
      }
      const lower = statuses.map((s) => s.toLowerCase());
      if (lower.every((s) => s === "completed")) pStatus = "Completed";
      else if (lower.every((s) => s === "canceled" || s === "refunded")) pStatus = "Canceled";
      else if (lower.some((s) => s === "in progress")) pStatus = "In Progress";
      else if (lower.some((s) => s === "processing")) pStatus = "Processing";
      else if (lower.some((s) => s === "partial")) pStatus = "Partial";
      else pStatus = statuses[0];
    }

    const nowIso = new Date().toISOString();
    const normalizedCur = normalizeProviderStatusServer(currentStatus) || currentStatus;
    const statusChanged = pStatus.toLowerCase() !== normalizedCur.toLowerCase();
    const remainsChanged =
      pStatus.toLowerCase() === "partial" &&
      latestMeta.remains !== undefined &&
      String(latestMeta.remains) !== String(order.remains ?? "");
    const shouldUpdate = statusChanged || remainsChanged;

    let latestOrderObj = order;
    if (shouldUpdate) {
      const updatedFields = {
        status: pStatus,
        providerStatus: pStatus,
        ...latestMeta,
        updatedAt: nowIso
      };
      latestOrderObj = { ...order, ...updatedFields };
      await updateDocSafe("orders", orderId, updatedFields);

      if (tursoClient) {
        const mergedOrd = { ...latestOrderObj, id: orderId };
        await tursoClient.execute({
          sql: `UPDATE smm_orders SET status = ?, data = ? WHERE id = ?;`,
          args: [pStatus, JSON.stringify(mergedOrd), orderId]
        }).catch(() => {});
      }

      if (serverCache.orders.has(orderId)) {
        const cached = serverCache.orders.get(orderId);
        if (cached) cached.data = { ...(cached.data || {}), ...updatedFields };
      }
      serverCache.latestOrders = serverCache.latestOrders.map((o: any) =>
        o && String(o.id) === orderId ? { ...o, ...updatedFields } : o
      );

      const uid = String(order.userId || order.user_id || "").trim();
      if (uid) {
        try {
          await withUserWalletLockServer(uid, async () => {
            const uDoc = await getDocSafe("users", uid);
            const uData = uDoc?.data ? uDoc.data() : uDoc;
            if (uData && Array.isArray(uData.latestOrders)) {
              let changed = false;
              const nextLatest = uData.latestOrders.map((lo: any) => {
                if (lo && (String(lo.id) === orderId || (order.providerOrderId && String(lo.providerOrderId) === String(order.providerOrderId)))) {
                  changed = true;
                  return { ...lo, status: pStatus, providerStatus: pStatus, updatedAt: nowIso };
                }
                return lo;
              });
              if (changed) {
                await updateDocSafe("users", uid, { latestOrders: nextLatest, updatedAt: nowIso });
              }
            }
          });
        } catch (e) {}
      }

      console.log(`[SYNC] ✅ Updated order ${orderId} to ${pStatus}`);
    }

    let refundedAmount = 0;
    let newBalance: number | undefined = undefined;
    if (["canceled", "cancelled", "refunded", "partial"].includes(pStatus.toLowerCase())) {
      const refRes = await refundOrderIfEligibleServer(latestOrderObj, pStatus, latestMeta.remains);
      if (refRes.refunded) {
        refundedAmount = refRes.amount;
        newBalance = refRes.newBalance;
        if (refRes.order) latestOrderObj = refRes.order;
      } else if (refRes.order) {
        latestOrderObj = refRes.order;
      }
    }

    return {
      success: true,
      status: pStatus || currentStatus,
      updated: shouldUpdate || refundedAmount > 0,
      ...(refundedAmount > 0 ? { refundedAmount, newBalance } : {}),
      order: latestOrderObj
    };
  };

  // Sync Order Status (Authenticated & Ownership Verified)
  app.post("/api/sync-order-status", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) return res.status(401).json({ error: "Authentication required." });
    try {
      const { orderId } = req.body || {};
      if (!orderId) return res.status(400).json({ error: "orderId required" });
      const oS = await getDocSafe("orders", String(orderId));
      const ordData = oS?.exists ? oS.data() : await getTursoDoc("orders", String(orderId)).catch(() => null);
      if (ordData && !authUser.isAdmin && String(ordData.userId || ordData.user_id || "") !== authUser.uid) {
        return res.status(403).json({ error: "Forbidden." });
      }
      const result: any = await syncOrderStatusServer(String(orderId), req.headers.authorization as string, true);
      if (result.notFound) return res.status(404).json({ error: "Order not found" });
      if (!result.success) return res.status(400).json({ error: result.error || "Failed to fetch status" });
      return res.json(result);
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // Batch Sync Order Statuses (Resolves strictly from DB order IDs & checks ownership)
  app.post("/api/sync-orders", async (req, res) => {
    const authUser = await getAuthUser(req);
    if (!authUser) return res.status(401).json({ success: false, error: "Authentication required." });
    try {
      const { orderIds, orders: inlineOrders, force } = req.body || {};
      const candidateIds: string[] = Array.isArray(orderIds) && orderIds.length > 0
        ? orderIds.slice(0, 30).map((id: any) => String(id)).filter(Boolean)
        : (Array.isArray(inlineOrders) ? inlineOrders.slice(0, 30).map((o: any) => String(o?.id || "")).filter(Boolean) : []);

      if (candidateIds.length === 0) {
        return res.json({ success: true, updates: {}, updatedCount: 0, refundedTotal: 0, refundedOrders: {} });
      }

      const authHeader = req.headers.authorization as string;
      const verifiedIds: string[] = [];
      for (const id of candidateIds) {
        if (authUser.isAdmin) {
          verifiedIds.push(id);
        } else {
          const oS = await getDocSafe("orders", id).catch(() => null);
          const ordData = oS?.exists ? oS.data() : await getTursoDoc("orders", id).catch(() => null);
          if (ordData && String(ordData.userId || ordData.user_id || "") === authUser.uid) {
            verifiedIds.push(id);
          }
        }
      }

      if (verifiedIds.length === 0) {
        return res.json({ success: true, updates: {}, updatedCount: 0, refundedTotal: 0, refundedOrders: {} });
      }

      const results: PromiseSettledResult<any>[] = [];
      for (let i = 0; i < verifiedIds.length; i += 5) {
        const chunk = verifiedIds.slice(i, i + 5);
        const chunkRes = await Promise.allSettled(chunk.map((itemId) => syncOrderStatusServer(itemId, authHeader, !!force)));
        results.push(...chunkRes);
      }
      const updates: Record<string, string> = {};
      const refundedOrders: Record<string, number> = {};
      let updatedCount = 0;
      let refundedTotal = 0;
      let latestNewBalance: number | undefined = undefined;
      let syncedUid = "";

      results.forEach((r, idx) => {
        if (r.status === "fulfilled" && r.value?.status) {
          const val: any = r.value;
          const itemId = verifiedIds[idx];
          if (itemId) updates[itemId] = val.status;
          if (val.order?.userId) syncedUid = String(val.order.userId);
          if (itemId && val.refundedAmount && val.refundedAmount > 0) {
            refundedOrders[itemId] = val.refundedAmount;
            refundedTotal = Number((refundedTotal + val.refundedAmount).toFixed(2));
          }
          if (val.updated) updatedCount++;
        }
      });

      if (refundedTotal > 0 && syncedUid) {
        const freshUser = await getTursoDoc("users", syncedUid);
        if (freshUser && freshUser.balance !== undefined) {
          latestNewBalance = Number(freshUser.balance);
        }
      }

      return res.json({
        success: true,
        updates,
        updatedCount,
        refundedTotal,
        refundedOrders,
        ...(latestNewBalance !== undefined ? { newBalance: latestNewBalance } : {})
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  // Manual Admin Refund for Canceled/Refunded Orders
  app.post("/api/orders/refund", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Admin authorization required" });
      }
      const { orderId, status: targetStatus, remains } = req.body || {};
      if (!orderId) return res.status(400).json({ success: false, error: "Missing orderId" });

      const oS = await getDocSafe("orders", String(orderId));
      const order = oS?.exists ? oS.data() : null;
      if (!order) return res.status(404).json({ success: false, error: "Order not found" });

      const oUid = String(order.userId || order.user_id || "").trim();
      const orderPrice = Number(order.totalPrice || order.total_price || order.charge || 0);
      const st = String(targetStatus || order.status || "Canceled").toLowerCase();

      if (!oUid || orderPrice <= 0 || order.balanceRefunded) {
        return res.json({ success: true, refunded: false, refundedAmount: 0 });
      }

      let refundAmt = 0;
      if (st === "canceled" || st === "cancelled" || st === "refunded") {
        refundAmt = Number(orderPrice.toFixed(2));
      } else if (st === "partial" && Number(remains || 0) > 0 && Number(order.quantity || 0) > 0) {
        refundAmt = Math.min(orderPrice, Number(((Number(remains) / Number(order.quantity)) * orderPrice).toFixed(2)));
      }

      if (refundAmt <= 0) {
        return res.json({ success: true, refunded: false, refundedAmount: 0 });
      }

      const tursoClient = getTursoClient();
      const nowIso = new Date().toISOString();
      if (tursoClient) {
        const lockRes = await tursoClient.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('order_refunds', ?, ?, ?) ON CONFLICT(collection, id) DO NOTHING;`,
          args: [String(orderId), JSON.stringify({ orderId, userId: oUid, amount: refundAmt, reason: st, refundedAt: nowIso }), nowIso]
        }).catch(() => null);
        if (!lockRes || lockRes.rowsAffected === 0) {
          return res.json({ success: true, refunded: false, refundedAmount: 0 });
        }
      }

      const adjRes: any = await adjustUserBalanceSafe(oUid, refundAmt, req.headers.authorization as string);
      await updateDocSafe("orders", String(orderId), {
        status: targetStatus || order.status,
        balanceRefunded: true,
        refundedAmount: refundAmt,
        refundedAt: nowIso,
        updatedAt: nowIso
      });

      return res.json({ success: true, refunded: true, refundedAmount: refundAmt, newBalance: adjRes?.newBalance });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  // Admin Refill Center (Likes & Followers Only, Quota-Safe 24h Cooldown)
  app.all("/api/admin/refill-orders", async (req, res) => {
    try {
      if (!(await isAuthorizedAdmin(req))) {
        return res.status(403).json({ success: false, error: "Admin authorization required" });
      }

      const REFILL_COOLDOWN_MS = 24 * 60 * 60 * 1000;
      const tursoClient = getTursoClient();

      const detectRefillCategory = (order: any): "likes" | "followers" | null => {
        if (!order) return null;
        const explicitType = String(order.type || order.serviceType || "").trim().toLowerCase();
        const title = String(order.title || order.serviceTitle || "").toLowerCase();
        const cat = String(order.category || "").toLowerCase();
        const comboNames = Array.isArray(order.comboItems)
          ? order.comboItems.map((c: any) => String(c?.name || "")).join(" ").toLowerCase()
          : "";
        const combined = `${title} ${cat} ${comboNames}`;
        const isLike = explicitType === "likes" || explicitType === "like" || /likes?/i.test(combined);
        const isFollower = explicitType === "followers" || explicitType === "follower" || /followers?/i.test(combined);
        if (isFollower && !isLike) return "followers";
        if (isLike && !isFollower) return "likes";
        if (isFollower && isLike) return title.includes("follower") ? "followers" : "likes";
        return null;
      };

      const isOrderValidForRefill = (order: any): { ok: boolean; kind: "likes" | "followers" | null; subIds: string[] } => {
        const st = String(order?.status || "").trim().toLowerCase();
        if (st !== "completed") return { ok: false, kind: null, subIds: [] };
        const kind = detectRefillCategory(order);
        if (!kind) return { ok: false, kind: null, subIds: [] };
        const rawPId = String(order?.providerOrderId || order?.provider_order_id || "").trim();
        if (!rawPId || rawPId === "PENDING" || rawPId === "SUCCESS" || rawPId === "SENT_NO_ID" || rawPId === "N/A") {
          return { ok: false, kind, subIds: [] };
        }
        let subIds = rawPId
          .split(/[|,]/)
          .map((s) => s.replace(/^#/, "").trim())
          .filter((s) => s.length > 0 && s !== "PENDING" && s !== "N/A");
        if (Array.isArray(order.comboItems) && order.comboItems.length === subIds.length) {
          const filtered = subIds.filter((_, idx) => {
            const nm = String(order.comboItems[idx]?.name || "").toLowerCase();
            return /likes?|followers?/i.test(nm);
          });
          if (filtered.length > 0) subIds = filtered;
        }
        return { ok: subIds.length > 0, kind, subIds };
      };

      const loadAllOrdersSingleQuery = async (): Promise<any[]> => {
        const map = new Map<string, any>();
        if (tursoClient) {
          const [docRes, ordRes] = await Promise.all([
            tursoClient.execute("SELECT id, data FROM smm_documents WHERE collection = 'orders' ORDER BY updated_at DESC LIMIT 300;").catch(() => null),
            tursoClient.execute("SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders ORDER BY created_at DESC LIMIT 300;").catch(() => null)
          ]);
          if (docRes?.rows) {
            for (const r of docRes.rows) {
              try {
                const parsed = typeof r.data === "string" ? JSON.parse(r.data as string) : r.data;
                if (parsed) {
                  const id = String(parsed.id || r.id);
                  map.set(id, { id, ...parsed });
                }
              } catch (e) {}
            }
          }
          if (ordRes?.rows) {
            for (const r of ordRes.rows) {
              try {
                let parsed: any = {};
                if (typeof r.data === "string") { try { parsed = JSON.parse(r.data); } catch (e) {} }
                const id = String(r.id || parsed.id);
                if (!map.has(id)) {
                  map.set(id, {
                    id,
                    userId: r.user_id || parsed.userId || "",
                    serviceId: r.service_id || parsed.serviceId || "",
                    targetLink: r.link || parsed.targetLink || "",
                    quantity: Number(r.quantity || parsed.quantity || 0),
                    totalPrice: Number(r.charge || parsed.totalPrice || 0),
                    status: parsed.status || r.status || "Pending",
                    providerOrderId: parsed.providerOrderId || r.api_order_id || "",
                    createdAt: parsed.createdAt || r.created_at || new Date().toISOString(),
                    ...parsed
                  });
                }
              } catch (e) {}
            }
          }
        }
        serverCache.orders.forEach((v: any, k: string) => {
          const d = v?.data || v;
          if (d && !map.has(String(k))) map.set(String(k), { id: String(k), ...d });
        });
        for (const o of serverCache.latestOrders || []) {
          if (o?.id && !map.has(String(o.id))) map.set(String(o.id), o);
        }
        return Array.from(map.values());
      };

      const resolveCredsServer = async (order: any): Promise<{ apiUrl: string; apiKey: string }> => {
        let pUrl = "";
        let pKey = "";
        let provId = String(order.providerId || order.provider_id || "").trim();
        const sId = String(order.courseId || order.serviceId || order.service_id || "").trim();
        const authHeader = req.headers.authorization as string;

        if (!provId && sId) {
          const cS = await getDocSafe("courses", sId);
          if (cS?.exists) provId = String(cS.data()?.providerId || cS.data()?.provider_id || "").trim();
        }
        if (provId && provId !== "global") {
          const pS = await getDocSafe("providers", provId, authHeader, true);
          let pData = pS?.exists ? pS.data() : serverCache.providers.get(provId)?.data;
          if (!pData && tursoClient) {
            try {
              const pRes = await tursoClient.execute({ sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`, args: [provId] });
              if (pRes.rows.length > 0) pData = { apiUrl: pRes.rows[0].api_url, apiKey: pRes.rows[0].api_key };
            } catch (e) {}
          }
          if (pData) {
            pUrl = String(pData.apiUrl || pData.api_url || "").trim();
            pKey = String(pData.apiKey || pData.api_key || "").trim();
          }
        }
        if (!pUrl || !pKey) {
          const sS = await getDocSafe("settings", "payment", authHeader, true);
          const sData = sS?.data?.() || {};
          if (!pUrl) pUrl = String(sData.providerApiUrl || "").trim();
          if (!pKey) pKey = String(sData.providerApiKey || "").trim();
        }
        if (!pUrl || !pKey) {
          throw new Error("Provider credentials missing for order refill.");
        }
        return { apiUrl: pUrl.startsWith("http") ? pUrl : `https://${pUrl}`, apiKey: pKey };
      };

      if (req.method === "GET") {
        const catFilter = String(req.query?.category || "all").toLowerCase();
        const limitNum = Math.min(parseInt(String(req.query?.limit || "200"), 10) || 200, 500);
        const now = Date.now();
        const allOrders = await loadAllOrdersSingleQuery();
        const eligibleList: any[] = [];
        let likesCount = 0;
        let followersCount = 0;
        let eligibleNow = 0;
        let inCooldown = 0;

        for (const ord of allOrders) {
          const check = isOrderValidForRefill(ord);
          if (!check.ok || !check.kind) continue;

          if (check.kind === "likes") likesCount++;
          else if (check.kind === "followers") followersCount++;

          if (catFilter === "likes" && check.kind !== "likes") continue;
          if (catFilter === "followers" && check.kind !== "followers") continue;

          const lastMs = ord.lastRefillAt ? new Date(ord.lastRefillAt).getTime() : 0;
          const elapsed = lastMs > 0 && !isNaN(lastMs) ? now - lastMs : Infinity;
          const canRefillNow = elapsed >= REFILL_COOLDOWN_MS;
          const cooldownRemainingMs = canRefillNow ? 0 : Math.max(0, REFILL_COOLDOWN_MS - elapsed);

          if (canRefillNow) eligibleNow++;
          else inCooldown++;

          eligibleList.push({ ...ord, refillKind: check.kind, canRefillNow, cooldownRemainingMs });
        }

        eligibleList.sort((a, b) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime());

        return res.json({
          success: true,
          orders: eligibleList.slice(0, limitNum),
          summary: { total: eligibleList.length, eligibleNow, inCooldown, likesCount, followersCount }
        });
      }

      if (req.method === "POST") {
        const { orderIds, categoryFilter = "all" } = req.body || {};
        const reqIdsSet = Array.isArray(orderIds) && orderIds.length > 0 ? new Set(orderIds.map((id: any) => String(id))) : null;
        const allOrders = await loadAllOrdersSingleQuery();
        const targetOrders = allOrders.filter((ord) => {
          if (reqIdsSet && !reqIdsSet.has(String(ord.id))) return false;
          const check = isOrderValidForRefill(ord);
          if (!check.ok || !check.kind) return false;
          if (!reqIdsSet && categoryFilter === "likes" && check.kind !== "likes") return false;
          if (!reqIdsSet && categoryFilter === "followers" && check.kind !== "followers") return false;
          return true;
        }).slice(0, 60);

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const credCache = new Map<string, { apiUrl: string; apiKey: string }>();
        const results: any[] = [];
        let successCount = 0;
        let skippedCooldown = 0;
        let failedCount = 0;

        const processOneOrder = async (ord: any) => {
          const check = isOrderValidForRefill(ord);
          const oId = String(ord.id);
          const pIdStr = String(ord.providerOrderId || ord.provider_order_id || "");
          const kind = check.kind || "likes";

          const lastMs = ord.lastRefillAt ? new Date(ord.lastRefillAt).getTime() : 0;
          const elapsed = lastMs > 0 && !isNaN(lastMs) ? now - lastMs : Infinity;
          if (elapsed < REFILL_COOLDOWN_MS) {
            const remMs = REFILL_COOLDOWN_MS - elapsed;
            const hrs = Math.floor(remMs / (60 * 60 * 1000));
            const mins = Math.floor((remMs % (60 * 60 * 1000)) / (60 * 1000));
            skippedCooldown++;
            results.push({ orderId: oId, providerOrderId: pIdStr, title: ord.title || "Order", refillKind: kind, status: "cooldown", message: `24h cooldown (${hrs}h ${mins}m remaining)`, lastRefillAt: ord.lastRefillAt });
            return;
          }

          const cacheKey = String(ord.providerId || ord.courseId || ord.serviceId || "default");
          let creds = credCache.get(cacheKey);
          if (!creds) {
            creds = await resolveCredsServer(ord);
            credCache.set(cacheKey, creds);
          }

          let acceptedCount = 0;
          let lastRefId = "";
          let lastErrMsg = "";
          let hitProviderCooldown = false;

          for (const subId of check.subIds) {
            const params = new URLSearchParams();
            params.append("key", creds.apiKey);
            params.append("action", "refill");
            params.append("order", subId);

            let provRes: any = null;
            try {
              provRes = await axios.post(creds.apiUrl, params.toString(), {
                headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
                timeout: 8000
              });
            } catch (postErr: any) {
              try {
                const sep = creds.apiUrl.includes("?") ? "&" : "?";
                provRes = await axios.get(`${creds.apiUrl}${sep}${params.toString()}`, {
                  headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
                  timeout: 8000
                });
              } catch (getErr: any) {
                lastErrMsg = getErr?.response?.data?.error || getErr?.message || postErr?.message || "Provider connection error";
              }
            }

            let resData = provRes?.data;
            if (typeof resData === "string") {
              try { resData = JSON.parse(resData); } catch (e) {}
            }

            const errStr = resData?.error ? String(resData.error) : (resData?.message && resData?.success === false ? String(resData.message) : "");
            const refillVal = resData?.refill;
            const isAccepted = !errStr && (
              (refillVal !== undefined && refillVal !== null && refillVal !== false && String(refillVal) !== "false" && String(refillVal) !== "0") ||
              resData?.status !== undefined ||
              resData?.success === true
            );

            if (isAccepted) {
              acceptedCount++;
              if (refillVal !== undefined && refillVal !== null && refillVal !== true) lastRefId = String(refillVal);
            } else {
              const reason = errStr || resData?.message || "Provider did not accept refill";
              lastErrMsg = reason;
              if (/already|wait\s*24|24\s*hour|cooldown|too\s*(soon|early)|in\s*progress|pending/i.test(reason)) hitProviderCooldown = true;
            }
          }

          if (acceptedCount > 0) {
            successCount++;
            const refFields = {
              lastRefillAt: nowIso,
              ...(lastRefId ? { lastRefillId: lastRefId } : {}),
              refillCount: Number(ord.refillCount || 0) + 1,
              lastRefillStatus: "Refill Requested",
              updatedAt: nowIso
            };
            await updateDocSafe("orders", oId, refFields);
            const mergedOrd = { ...ord, ...refFields, id: oId };
            if (tursoClient) {
              await tursoClient.execute({ sql: `UPDATE smm_orders SET data = ? WHERE id = ?;`, args: [JSON.stringify(mergedOrd), oId] }).catch(() => {});
            }
            if (serverCache.orders.has(oId)) {
              const cached = serverCache.orders.get(oId);
              if (cached) cached.data = { ...(cached.data || {}), ...refFields };
            }
            serverCache.latestOrders = (serverCache.latestOrders || []).map((o: any) => o && String(o.id) === oId ? { ...o, ...refFields } : o);
            results.push({
              orderId: oId,
              providerOrderId: pIdStr,
              title: ord.title || "Order",
              refillKind: kind,
              status: "refilled",
              ...(lastRefId ? { refillId: lastRefId } : {}),
              message: lastRefId ? `Refill sent (Refill ID: #${lastRefId})` : "Refill requested successfully",
              lastRefillAt: nowIso
            });
          } else if (hitProviderCooldown) {
            skippedCooldown++;
            results.push({ orderId: oId, providerOrderId: pIdStr, title: ord.title || "Order", refillKind: kind, status: "cooldown", message: lastErrMsg || "Wait 24h (Provider cooldown)" });
          } else {
            failedCount++;
            results.push({ orderId: oId, providerOrderId: pIdStr, title: ord.title || "Order", refillKind: kind, status: "failed", message: lastErrMsg || "Provider: Refill not available for this order" });
          }
        };

        for (let i = 0; i < targetOrders.length; i += 5) {
          const chunk = targetOrders.slice(i, i + 5);
          await Promise.allSettled(chunk.map((o) => processOneOrder(o)));
        }

        return res.json({
          success: true,
          summary: { requested: targetOrders.length, successCount, skippedCooldown, failedCount },
          results
        });
      }

      return res.status(405).json({ success: false, error: "Method not allowed" });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e.message });
    }
  });

  const resolveRequestSeoOrigin = (req: any) => {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim().toLowerCase();
    const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim().toLowerCase() || "https";
    if (host.includes("pyaresmmpanel.com")) return "https://www.pyaresmmpanel.com";
    if (host.includes("pyaresmmpanel.online")) return "https://www.pyaresmmpanel.online";
    return host ? `${proto}://${host}` : "https://www.pyaresmmpanel.com";
  };

  // Explicit Dynamic Multi-Domain Sitemap Index & Split Chunk Handlers
  app.get("/sitemap.xml", (req, res) => {
    res.header("Content-Type", "application/xml; charset=utf-8");
    res.header("Cache-Control", "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400");
    return res.send(generateSitemapIndexXml(resolveRequestSeoOrigin(req)));
  });

  app.get("/sitemap-:part.xml", (req, res) => {
    const origin = resolveRequestSeoOrigin(req);
    const part = parseInt(String(req.params.part || ""), 10);
    if (!Number.isFinite(part) || part < 1 || part > getSitemapPartCount(origin)) {
      res.header("Cache-Control", "public, max-age=3600, s-maxage=86400");
      return res.status(404).send("Sitemap part not found");
    }
    res.header("Content-Type", "application/xml; charset=utf-8");
    res.header("Cache-Control", "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400");
    return res.send(generateSitemapChunkXml(part, origin));
  });

  // Explicit Dynamic Multi-Domain Robots.txt Handler
  app.get("/robots.txt", (req, res) => {
    const origin = resolveRequestSeoOrigin(req);
    const robotsTxt = [
      "User-agent: Bytespider",
      "User-agent: GPTBot",
      "User-agent: ChatGPT-User",
      "User-agent: ClaudeBot",
      "User-agent: anthropic-ai",
      "User-agent: CCBot",
      "User-agent: PerplexityBot",
      "User-agent: Amazonbot",
      "User-agent: AhrefsBot",
      "User-agent: SemrushBot",
      "User-agent: MJ12bot",
      "User-agent: DotBot",
      "User-agent: BLEXBot",
      "User-agent: DataForSeoBot",
      "User-agent: PetalBot",
      "User-agent: meta-externalagent",
      "User-agent: YandexBot",
      "User-agent: Scrapy",
      "Disallow: /",
      "",
      "User-agent: Googlebot",
      "User-agent: Googlebot-Image",
      "User-agent: Google-InspectionTool",
      "User-agent: GoogleOther",
      "User-agent: Bingbot",
      "User-agent: DuckDuckBot",
      "User-agent: Applebot",
      "User-agent: WhatsApp",
      "User-agent: TelegramBot",
      "User-agent: facebookexternalhit",
      "User-agent: Twitterbot",
      "Allow: /",
      "Disallow: /admin",
      "Disallow: /api",
      "",
      "User-agent: *",
      "Allow: /",
      "Disallow: /admin",
      "Disallow: /api",
      "Crawl-delay: 5",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      ""
    ].join("\n");
    res.header("Content-Type", "text/plain; charset=utf-8");
    res.header("Cache-Control", "public, max-age=3600, s-maxage=604800, stale-while-revalidate=86400");
    return res.send(robotsTxt);
  });

  // Vite middleware for development vs static serve for production
  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.get("/p/:slug", async (req, res, next) => {
      try {
        const indexPath = path.join(process.cwd(), "index.html");
        const rawHtml = fs.readFileSync(indexPath, "utf-8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const reqOrigin = resolveRequestSeoOrigin(req);
        if (isRemovedOnlineSlug(req.params.slug, reqOrigin)) {
          const removedHtml = renderRemovedOnlinePageHtml(transformed);
          return res.status(410).set({ "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" }).end(removedHtml);
        }
        const seoHtml = renderLandingPageHtml(transformed, req.params.slug, reqOrigin);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(seoHtml);
      } catch (e) {
        next(e);
      }
    });

    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distPath = path.join(process.cwd(), 'dist');
    const distIndexPath = path.join(distPath, 'index.html');

    app.get("/p/:slug", (req, res) => {
      try {
        const rawHtml = fs.readFileSync(distIndexPath, "utf-8");
        const reqOrigin = resolveRequestSeoOrigin(req);
        if (isRemovedOnlineSlug(req.params.slug, reqOrigin)) {
          const removedHtml = renderRemovedOnlinePageHtml(rawHtml);
          return res.status(410).set({ "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" }).end(removedHtml);
        }
        const seoHtml = renderLandingPageHtml(rawHtml, req.params.slug, reqOrigin);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(seoHtml);
      } catch (e) {
        res.sendFile(distIndexPath);
      }
    });

    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(distIndexPath));
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", async () => {
      console.log(`[READY] Server running on http://localhost:${PORT}`);
      try {
        await getLocalSqliteDb();
        console.log("[SQLITE] Local SQLite database successfully initialized and ready!");
        migrateAllFromFirebase().then((res) => {
          console.log("[MIGRATION-COMPLETE]", JSON.stringify(res.migrated));
        }).catch((err) => {
          console.warn("[MIGRATION-WARN]", err.message);
        });
      } catch (e: any) {
        console.error("[SQLITE-INIT-ERR]", e.message);
      }
      // Auto-start Telegram bot webhook for permanent custom domain (pyaresmmpanel.com) on startup after hydrating config from Turso
      try {
        await initTelegramBotService();
        if (getTelegramConfig().botToken) {
          const customDomainWebhook = "https://www.pyaresmmpanel.com/api/telegram-webhook";
          setTelegramWebhook(customDomainWebhook).then((res) => {
            console.log("[TELEGRAM-BOOT-WEBHOOK]", res.message);
          }).catch((e) => {
            console.warn("[TELEGRAM-BOOT-WARN]", e.message);
          });
        }
      } catch (err: any) {
        console.warn("[TELEGRAM-INIT-WARN]", err.message);
      }

      // Auto-sync % Profit Margin service prices every 30 minutes (zero DB writes unless price actually changed)
      setTimeout(() => {
        syncMarginServicesPrices({ force: true }).catch((e) => console.warn("[MARGIN-SYNC-BOOT-WARN]", e?.message));
      }, 60 * 1000);
      setInterval(() => {
        syncMarginServicesPrices({ force: true }).catch((e) => console.warn("[MARGIN-SYNC-WARN]", e?.message));
      }, 30 * 60 * 1000);
    });
  }
}

startServer().catch(console.error);
