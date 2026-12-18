import axios from "axios";
import { createClient } from "@libsql/client/web";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const FIREBASE_PROJECT_ID = "gen-lang-client-0629912823";
const FIREBASE_DATABASE_ID = "ai-studio-f36429fa-50a3-4e58-b960-86b1e1d0141c";
const ADMIN_EMAILS = new Set(["mtasvir375@gmail.com", "mdsaudalam621@gmail.com"]);

function readLocalFirebaseApiKey(): string {
  const envKey = String(process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || "").trim();
  if (envKey) return envKey;
  try {
    const p = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
      return String(parsed?.apiKey || "").trim();
    }
  } catch {}
  return "";
}

function readTursoCreds(): { url: string; authToken: string } {
  let url = String(process.env.TURSO_DATABASE_URL || process.env.TURSO_URL || "").trim();
  let authToken = String(process.env.TURSO_AUTH_TOKEN || process.env.TURSO_TOKEN || "").trim();
  if (!url || !authToken) {
    try {
      const cfgPath = path.join(process.cwd(), "data", "turso_config.json");
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
        if (!url && parsed?.url) url = String(parsed.url).trim();
        if (!authToken && parsed?.authToken) authToken = String(parsed.authToken).trim();
      }
    } catch {}
  }
  return { url, authToken };
}

const FIREBASE_API_KEY = readLocalFirebaseApiKey();

function getTurso() {
  try {
    const { url, authToken } = readTursoCreds();
    if (!url || !authToken) return null;
    return createClient({ url, authToken });
  } catch (e) {
    return null;
  }
}

const tokenCache = new Map<string, { uid: string; email: string; emailVerified: boolean; expiresAt: number }>();
const userLockMap = new Map<string, Promise<any>>();

function withUserLock<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const key = String(uid || "").trim();
  if (!key) return fn();
  const prev = userLockMap.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  const tracked = next.finally(() => {
    if (userLockMap.get(key) === tracked) userLockMap.delete(key);
  });
  userLockMap.set(key, tracked);
  return next;
}

function safeTimingEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  try {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

async function verifyFirebaseIdToken(req: any): Promise<{ uid: string; email: string; emailVerified: boolean; isAdmin: boolean } | null> {
  const adminSecret = String(req.headers["x-admin-secret"] || "").trim();
  const expectedSecret = String(process.env.ADMIN_API_SECRET || "").trim();
  if (expectedSecret && adminSecret && safeTimingEqual(adminSecret, expectedSecret)) {
    return { uid: "admin_secret", email: "mtasvir375@gmail.com", emailVerified: true, isAdmin: true };
  }

  const fbKey = FIREBASE_API_KEY || readLocalFirebaseApiKey();
  const authHeader = String(req.headers["authorization"] || "").trim();
  if (!authHeader.startsWith("Bearer ") || !fbKey) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 50) return null;

  const hash = crypto.createHash("sha256").update(idToken).digest("hex");
  const cached = tokenCache.get(hash);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      uid: cached.uid,
      email: cached.email,
      emailVerified: cached.emailVerified,
      isAdmin: cached.emailVerified === true && ADMIN_EMAILS.has(cached.email)
    };
  }

  try {
    const resp = await axios.post(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${fbKey}`,
      { idToken },
      { timeout: 6000 }
    );
    const u = resp.data?.users?.[0];
    if (!u || !u.localId || u.disabled === true) return null;
    const email = String(u.email || "").trim().toLowerCase();
    const emailVerified = u.emailVerified === true;
    tokenCache.set(hash, { uid: String(u.localId), email, emailVerified, expiresAt: Date.now() + 60000 });
    return {
      uid: String(u.localId),
      email,
      emailVerified,
      isAdmin: emailVerified && ADMIN_EMAILS.has(email)
    };
  } catch {
    return null;
  }
}

function unwrapFirestoreFields(fields: any): any {
  if (!fields) return {};
  const res: any = {};
  for (const key of Object.keys(fields)) {
    const val = fields[key];
    if (val === undefined || val === null) continue;
    if (val.stringValue !== undefined) res[key] = val.stringValue;
    else if (val.integerValue !== undefined) res[key] = parseInt(val.integerValue, 10);
    else if (val.doubleValue !== undefined) res[key] = parseFloat(val.doubleValue);
    else if (val.booleanValue !== undefined) res[key] = val.booleanValue;
    else if (val.timestampValue !== undefined) res[key] = val.timestampValue;
    else if (val.arrayValue && val.arrayValue.values) {
      res[key] = val.arrayValue.values.map((v: any) => {
        if (v.stringValue !== undefined) return v.stringValue;
        if (v.integerValue !== undefined) return parseInt(v.integerValue, 10);
        if (v.doubleValue !== undefined) return parseFloat(v.doubleValue);
        if (v.booleanValue !== undefined) return v.booleanValue;
        if (v.mapValue) return unwrapFirestoreFields(v.mapValue.fields);
        return v;
      });
    } else if (val.mapValue && val.mapValue.fields) {
      res[key] = unwrapFirestoreFields(val.mapValue.fields);
    }
  }
  return res;
}

async function getFsDoc(collection: string, docId: string): Promise<any | null> {
  if (!FIREBASE_API_KEY || !docId) return null;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/${collection}/${encodeURIComponent(docId)}?key=${FIREBASE_API_KEY}`;
    const res = await axios.get(url, { timeout: 6000 });
    return res.data?.fields ? unwrapFirestoreFields(res.data.fields) : null;
  } catch {
    return null;
  }
}

async function resolveProviderCreds(client: any, providerId: string): Promise<{ apiUrl: string; apiKey: string }> {
  let apiUrl = "";
  let apiKey = "";
  const pid = String(providerId || "").trim();

  if (pid && pid !== "global" && pid !== "default") {
    if (client) {
      try {
        const pRes = await client.execute({ sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`, args: [pid] });
        if (pRes.rows.length > 0) {
          if (!apiUrl) apiUrl = String(pRes.rows[0].api_url || "").trim();
          if (!apiKey) apiKey = String(pRes.rows[0].api_key || "").trim();
        }
      } catch {}
      if (!apiUrl || !apiKey) {
        try {
          const dRes = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = 'providers' AND id = ? LIMIT 1;`, args: [pid] });
          if (dRes.rows.length > 0 && typeof dRes.rows[0].data === "string") {
            const p = JSON.parse(dRes.rows[0].data);
            if (!apiUrl) apiUrl = String(p.apiUrl || p.url || p.api_url || p.providerApiUrl || "").trim();
            if (!apiKey) apiKey = String(p.apiKey || p.key || p.api_key || p.providerApiKey || "").trim();
          }
        } catch {}
      }
    }
    if (!apiUrl || !apiKey) {
      const pFs = await getFsDoc("providers", pid);
      if (pFs) {
        if (!apiUrl) apiUrl = String(pFs.apiUrl || pFs.url || pFs.api_url || pFs.providerApiUrl || "").trim();
        if (!apiKey) apiKey = String(pFs.apiKey || pFs.key || pFs.api_key || pFs.providerApiKey || "").trim();
      }
    }
  }

  if (!apiUrl || !apiKey) {
    if (client) {
      try {
        const sRes = await client.execute({ sql: `SELECT value FROM smm_settings WHERE key = 'payment' LIMIT 1;` });
        if (sRes.rows.length > 0 && typeof sRes.rows[0].value === "string") {
          const s = JSON.parse(sRes.rows[0].value);
          if (!apiUrl) apiUrl = String(s.providerApiUrl || "").trim();
          if (!apiKey) apiKey = String(s.providerApiKey || "").trim();
        }
      } catch {}
    }
  }

  if (!apiUrl || !apiKey) {
    return { apiUrl: "", apiKey: "" };
  }

  if (!apiUrl.startsWith("http")) apiUrl = "https://" + apiUrl;
  return { apiUrl, apiKey };
}

export default async function handler(req: any, res: any) {
  const reqOrigin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", reqOrigin);
  res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Accept");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  try {
    const authUser = await verifyFirebaseIdToken(req);
    if (!authUser) {
      return res.status(401).json({ success: false, error: "Authentication required. Please sign in again." });
    }

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch (e) {}
    }
    body = body || {};

    const orderData = body.orderData || {};
    const requestedUserId = String(body.userId || body.user_id || orderData.userId || authUser.uid || "").trim();
    if (!authUser.isAdmin && requestedUserId !== authUser.uid) {
      return res.status(403).json({ success: false, error: "Access Denied: You can only place orders for your own account." });
    }
    const finalUserId = authUser.isAdmin ? requestedUserId : authUser.uid;
    if (!finalUserId) {
      return res.status(400).json({ success: false, error: "Missing userId" });
    }

    const courseId = String(body.courseId || orderData.courseId || body.serviceId || orderData.serviceId || "").trim();
    if (!courseId) {
      return res.status(400).json({ success: false, error: "Service ID is required." });
    }

    const finalLink = String(body.link || body.targetLink || body.target_link || orderData.targetLink || "").trim();
    if (!finalLink) {
      return res.status(400).json({ success: false, error: "Target link is required." });
    }

    const client = getTurso();
    if (!client) {
      return res.status(503).json({ success: false, error: "Database service unavailable. Please try again." });
    }

    // Load authoritative course/service definition from database (NEVER trust client price/provider credentials)
    let courseDoc: any = null;
    try {
      const cDocRes = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = 'courses' AND id = ? LIMIT 1;`, args: [courseId] });
      if (cDocRes.rows.length > 0 && typeof cDocRes.rows[0].data === "string") {
        courseDoc = JSON.parse(cDocRes.rows[0].data);
      }
      if (!courseDoc) {
        const cSqlRes = await client.execute({ sql: `SELECT id, title, category, price, provider_id, provider_service_id, min_limit, max_limit, status, data FROM smm_courses WHERE id = ? LIMIT 1;`, args: [courseId] });
        if (cSqlRes.rows.length > 0) {
          const r: any = cSqlRes.rows[0];
          const p = typeof r.data === "string" ? JSON.parse(r.data) : {};
          courseDoc = {
            ...p,
            id: String(r.id),
            title: r.title || p.title,
            category: r.category || p.category,
            pricePerThousand: Number(r.price ?? p.pricePerThousand ?? p.price ?? 0),
            providerId: r.provider_id || p.providerId,
            providerServiceId: r.provider_service_id || p.providerServiceId,
            minLimit: Number(r.min_limit ?? p.minLimit ?? 1),
            maxLimit: Number(r.max_limit ?? p.maxLimit ?? 10000000),
            status: r.status || p.status || "active"
          };
        }
      }
    } catch {}
    if (!courseDoc) {
      courseDoc = await getFsDoc("courses", courseId);
    }
    if (!courseDoc) {
      return res.status(404).json({ success: false, error: "Selected service not found or no longer available." });
    }

    const isPackage = Boolean(courseDoc.isPackage || courseDoc.is_package);
    const comboItems = Array.isArray(courseDoc.comboItems)
      ? courseDoc.comboItems
      : Array.isArray(courseDoc.combo_items)
        ? courseDoc.combo_items
        : [];
    const isCombo = comboItems.length > 0;

    const requestedQty = Math.floor(Number(body.quantity ?? orderData.quantity ?? 0));
    let finalQty = requestedQty;
    let finalPrice = 0;

    if (isPackage) {
      finalQty = Math.max(1, Math.floor(Number(courseDoc.packageQuantity || courseDoc.package_quantity || requestedQty || 1000)));
      finalPrice = Number(Number(courseDoc.packagePrice || courseDoc.package_price || 0).toFixed(2));
    } else {
      const minLimit = Math.max(1, Number(courseDoc.minLimit ?? courseDoc.min_limit ?? 1));
      const maxLimit = Number(courseDoc.maxLimit ?? courseDoc.max_limit ?? 10000000);
      if (!Number.isFinite(requestedQty) || requestedQty < minLimit || (maxLimit > 0 && requestedQty > maxLimit)) {
        return res.status(400).json({
          success: false,
          error: `Quantity must be between ${minLimit} and ${maxLimit || "unlimited"}.`
        });
      }
      finalQty = requestedQty;
      const ratePerThousand = Number(courseDoc.pricePerThousand ?? courseDoc.price ?? 0);
      finalPrice = Number(((finalQty * ratePerThousand) / 1000).toFixed(2));
    }

    if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
      return res.status(400).json({ success: false, error: "Invalid service pricing configuration. Contact admin." });
    }

    const resolvedProviderId = String(courseDoc.providerId || courseDoc.provider_id || "").trim();
    const finalService = String(courseDoc.providerServiceId || courseDoc.provider_service_id || "").trim();
    if (!isCombo && (!finalService || finalService === "0")) {
      return res.status(400).json({ success: false, error: "Provider Service ID is missing. Please configure it in Admin." });
    }

    const finalOrderId = String(body.orderId || `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`).trim();
    const nowIso = new Date().toISOString();

    return await withUserLock(finalUserId, async () => {
      // Load user doc from Turso/Firestore
      let existingUserDoc: any = null;
      let currentUserBal = 0;

      const uRes = await client.execute({ sql: `SELECT balance, email, role, data FROM smm_users WHERE id = ? LIMIT 1;`, args: [finalUserId] });
      if (uRes.rows.length > 0) {
        currentUserBal = Number(uRes.rows[0].balance || 0);
        try { existingUserDoc = typeof uRes.rows[0].data === "string" ? JSON.parse(uRes.rows[0].data) : uRes.rows[0].data; } catch {}
      } else {
        const dRes = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = 'users' AND id = ? LIMIT 1;`, args: [finalUserId] });
        if (dRes.rows.length > 0 && typeof dRes.rows[0].data === "string") {
          existingUserDoc = JSON.parse(dRes.rows[0].data);
          currentUserBal = Number(existingUserDoc?.balance || 0);
        } else {
          existingUserDoc = await getFsDoc("users", finalUserId);
          currentUserBal = Number(existingUserDoc?.balance || 0);
        }
        if (existingUserDoc) {
          await client.execute({
            sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING;`,
            args: [finalUserId, existingUserDoc.email || authUser.email || "", existingUserDoc.role || "student", currentUserBal, JSON.stringify(existingUserDoc), nowIso]
          }).catch(() => {});
        }
      }

      if (existingUserDoc && (existingUserDoc.isBlocked || existingUserDoc.blocked)) {
        return res.status(403).json({ success: false, error: "Your account is suspended. Please contact support." });
      }

      // Duplicate order submission lock (idempotency guard)
      const orderLockRes = await client.execute({
        sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('order_deduct_locks', ?, ?, ?) ON CONFLICT(collection, id) DO NOTHING;`,
        args: [finalOrderId, JSON.stringify({ orderId: finalOrderId, userId: finalUserId, amount: finalPrice, createdAt: nowIso }), nowIso]
      }).catch(() => null);
      if (!orderLockRes || orderLockRes.rowsAffected === 0) {
        return res.status(409).json({ success: false, error: "Order already submitted or in progress." });
      }

      // Atomic conditional balance deduction BEFORE calling upstream provider
      const deductRes = await client.execute({
        sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) - ?, 2), updated_at = ? WHERE id = ? AND COALESCE(balance, 0) + 0.0001 >= ?;`,
        args: [finalPrice, nowIso, finalUserId, finalPrice]
      });

      if (!deductRes || deductRes.rowsAffected === 0) {
        await client.execute({ sql: `DELETE FROM smm_documents WHERE collection = 'order_deduct_locks' AND id = ?;`, args: [finalOrderId] }).catch(() => {});
        return res.status(400).json({
          success: false,
          error: `Insufficient balance (₹${currentUserBal.toFixed(2)}). Required: ₹${finalPrice.toFixed(2)}. Please add funds.`,
          currentBalance: currentUserBal
        });
      }

      const balAfterRes = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [finalUserId] });
      const deductedBal = balAfterRes.rows.length > 0 ? Number(balAfterRes.rows[0].balance || 0) : Math.max(0, Number((currentUserBal - finalPrice).toFixed(2)));

      const rollbackDeduction = async () => {
        await client.execute({
          sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
          args: [finalPrice, new Date().toISOString(), finalUserId]
        }).catch(() => {});
        await client.execute({ sql: `DELETE FROM smm_documents WHERE collection = 'order_deduct_locks' AND id = ?;`, args: [finalOrderId] }).catch(() => {});
      };

      const { apiUrl, apiKey } = await resolveProviderCreds(client, resolvedProviderId);
      if (!isCombo && (!apiUrl || !apiKey)) {
        await rollbackDeduction();
        return res.status(400).json({
          success: false,
          error: "Provider credentials are not configured for this service.",
          currentBalance: currentUserBal
        });
      }

      // Submit to upstream provider (single or combo)
      let finalOId = "";
      let resData: any = null;
      let providerErr = "";

      if (isCombo) {
        const comboResults: string[] = [];
        const comboErrs: string[] = [];
        for (const item of comboItems) {
          const subSvc = String(item?.providerServiceId || "").trim();
          const subQty = Math.max(1, Math.floor(Number(item?.quantity || finalQty)));
          const subCreds = await resolveProviderCreds(client, String(item?.providerId || resolvedProviderId || ""));
          if (!subCreds.apiUrl || !subCreds.apiKey) {
            comboErrs.push("Sub-order provider credentials missing");
            continue;
          }
          const p = new URLSearchParams();
          p.append("key", subCreds.apiKey);
          p.append("action", "add");
          p.append("service", subSvc);
          p.append("link", finalLink);
          p.append("quantity", String(subQty));
          try {
            const subRes = await axios.post(subCreds.apiUrl, p.toString(), {
              headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0" },
              timeout: 20000
            });
            const sd = typeof subRes.data === "string" ? JSON.parse(subRes.data) : subRes.data;
            const sid = sd?.order || sd?.order_id || sd?.id;
            if (sid) comboResults.push(`#${sid}`);
            else comboErrs.push(String(sd?.error || sd?.message || "Sub-order failed"));
          } catch (subE: any) {
            comboErrs.push(subE?.response?.data?.error || subE?.message || "Sub-order error");
          }
        }
        if (comboResults.length > 0) {
          finalOId = comboResults.join(" | ");
          resData = { comboResults };
        } else {
          providerErr = comboErrs.join("; ") || "Combo order rejected by provider";
        }
      } else {
        const params = new URLSearchParams();
        params.append("key", apiKey);
        params.append("action", "add");
        params.append("service", finalService);
        params.append("link", finalLink);
        params.append("quantity", String(finalQty));
        if (body.runs) params.append("runs", String(body.runs));
        if (body.interval) params.append("interval", String(body.interval));

        let provRes: any = null;
        try {
          provRes = await axios.post(apiUrl, params.toString(), {
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
            },
            timeout: 35000
          });
        } catch (postErr: any) {
          try {
            const sep = apiUrl.includes("?") ? "&" : "?";
            provRes = await axios.get(`${apiUrl}${sep}${params.toString()}`, {
              headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
              timeout: 35000
            });
          } catch (getErr: any) {
            provRes = postErr.response || getErr.response;
          }
        }

        resData = provRes?.data;
        if (typeof resData === "string") {
          try { resData = JSON.parse(resData); } catch {}
        }

        const providerOrderId =
          resData?.order ||
          resData?.order_id ||
          resData?.orderid ||
          resData?.orderId ||
          resData?.id ||
          resData?.ID ||
          (typeof resData === "number" ? String(resData) : null);

        const isSuccess =
          !!providerOrderId ||
          resData?.status === "success" ||
          resData?.success === true ||
          String(resData?.message || "").toLowerCase().includes("success");

        if (isSuccess) {
          finalOId = providerOrderId ? String(providerOrderId) : "SUCCESS";
        } else {
          const errReason = resData?.error || resData?.message || resData?.msg || resData?.reason || "Provider did not accept the order";
          providerErr = typeof errReason === "string" ? errReason : JSON.stringify(errReason);
        }
      }

      if (!finalOId) {
        await rollbackDeduction();
        const lower = providerErr.toLowerCase();
        let cleanErr = providerErr;
        if (lower.includes("already in work") || lower.includes("already in progress")) {
          cleanErr = "Current link already in work! Please wait for the previous order on this link to finish, or use a different post link.";
        } else if (lower.includes("not enough balance") || lower.includes("low balance")) {
          cleanErr = "Provider panel has low balance. Please notify admin to recharge.";
        } else if (lower.includes("incorrect api key") || lower.includes("user disabled")) {
          cleanErr = "Provider API key configuration error. Please update provider settings in Admin.";
        }
        return res.status(400).json({
          success: false,
          error: cleanErr,
          currentBalance: currentUserBal,
          data: resData
        });
      }

      const newOrderSummary = {
        id: finalOrderId,
        userId: finalUserId,
        userEmail: authUser.email || existingUserDoc?.email || String(body.userEmail || ""),
        serviceId: courseId,
        courseId,
        providerId: resolvedProviderId,
        providerServiceId: finalService,
        title: String(courseDoc.title || orderData.title || "SMM Order"),
        category: String(courseDoc.category || orderData.category || "Other"),
        quantity: finalQty,
        targetLink: finalLink,
        totalPrice: finalPrice,
        status: "Pending",
        providerOrderId: finalOId,
        createdAt: nowIso,
        updatedAt: nowIso
      };

      const existingLatest = Array.isArray(existingUserDoc?.latestOrders) ? existingUserDoc.latestOrders : [];
      const updatedLatestOrders = [
        newOrderSummary,
        ...existingLatest.filter((o: any) => o && o.id !== finalOrderId && o.providerOrderId !== finalOId)
      ].slice(0, 10);

      const updatedUser = {
        ...(existingUserDoc || {}),
        id: finalUserId,
        uid: finalUserId,
        balance: deductedBal,
        latestOrders: updatedLatestOrders,
        lastOrderedAt: nowIso,
        updatedAt: nowIso
      };

      await client.execute({
        sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
        args: [JSON.stringify(updatedUser), nowIso, finalUserId]
      }).catch(() => {});
      await client.execute({
        sql: `INSERT OR REPLACE INTO smm_documents (collection, id, data, updated_at) VALUES ('users', ?, ?, ?);`,
        args: [finalUserId, JSON.stringify(updatedUser), nowIso]
      }).catch(() => {});
      await client.execute({
        sql: `INSERT OR REPLACE INTO smm_documents (collection, id, data, updated_at) VALUES ('orders', ?, ?, ?);`,
        args: [finalOrderId, JSON.stringify(newOrderSummary), nowIso]
      }).catch(() => {});
      await client.execute({
        sql: `INSERT INTO smm_orders (id, user_id, course_id, service_id, link, quantity, charge, status, api_order_id, created_at, data)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, CURRENT_TIMESTAMP, ?)
              ON CONFLICT(id) DO UPDATE SET status = excluded.status, api_order_id = excluded.api_order_id, data = excluded.data;`,
        args: [finalOrderId, finalUserId, courseId, finalService || courseId, finalLink, finalQty, finalPrice, finalOId, JSON.stringify(newOrderSummary)]
      }).catch(() => {});

      if (FIREBASE_API_KEY) {
        const fsOrderUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/orders/${encodeURIComponent(finalOrderId)}?key=${FIREBASE_API_KEY}`;
        axios.patch(fsOrderUrl, {
          fields: {
            id: { stringValue: finalOrderId },
            userId: { stringValue: finalUserId },
            userEmail: { stringValue: newOrderSummary.userEmail },
            serviceId: { stringValue: courseId },
            courseId: { stringValue: courseId },
            providerId: { stringValue: resolvedProviderId },
            providerServiceId: { stringValue: finalService },
            title: { stringValue: newOrderSummary.title },
            quantity: { integerValue: String(finalQty) },
            targetLink: { stringValue: finalLink },
            totalPrice: { doubleValue: finalPrice },
            status: { stringValue: "Pending" },
            providerOrderId: { stringValue: finalOId },
            createdAt: { stringValue: nowIso }
          }
        }).catch(() => {});

        const fsUserUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/users/${encodeURIComponent(finalUserId)}?key=${FIREBASE_API_KEY}&updateMask.fieldPaths=balance&updateMask.fieldPaths=lastOrderedAt`;
        axios.patch(fsUserUrl, {
          fields: {
            balance: { doubleValue: deductedBal },
            lastOrderedAt: { stringValue: nowIso }
          }
        }).catch(() => {});
      }

      return res.status(200).json({
        success: true,
        providerOrderId: finalOId,
        orderId: finalOrderId,
        newBalance: deductedBal,
        data: resData
      });
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || "Failed to transmit order to provider"
    });
  }
}
