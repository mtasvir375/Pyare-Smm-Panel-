import axios from "axios";
import { createClient } from "@libsql/client/web";
import fs from "fs";
import path from "path";
import crypto from "crypto";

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

async function isAuthorizedAdminReq(req: any): Promise<boolean> {
  const adminSecret = String(req.headers["x-admin-secret"] || "").trim();
  const expectedSecret = String(process.env.ADMIN_API_SECRET || "").trim();
  if (expectedSecret && adminSecret && safeTimingEqual(adminSecret, expectedSecret)) {
    return true;
  }
  const authHeader = String(req.headers["authorization"] || "").trim();
  const fbApiKey = readLocalFirebaseApiKey();
  if (!authHeader.startsWith("Bearer ") || !fbApiKey) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 50) return false;
  try {
    const resp = await axios.post(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${fbApiKey}`,
      { idToken },
      { timeout: 5000 }
    );
    const u = resp.data?.users?.[0];
    return !!(
      u &&
      u.disabled !== true &&
      u.emailVerified === true &&
      ADMIN_EMAILS.has(String(u.email || "").trim().toLowerCase())
    );
  } catch {
    return false;
  }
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

  if (!(await isAuthorizedAdminReq(req))) {
    return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
  }

  try {
    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch (e) {}
    }
    body = body || {};

    const { providerId, providerApiUrl, providerApiKey } = body;
    let pUrl = String(providerApiUrl || body?.apiUrl || "").trim();
    let pKey = String(providerApiKey || body?.apiKey || "").trim();
    const pId = String(providerId || "").trim();

    const { url: tursoUrl, authToken: tursoToken } = readTursoCreds();
    const client = tursoUrl && tursoToken ? createClient({ url: tursoUrl, authToken: tursoToken }) : null;

    if ((!pUrl || !pKey) && pId && client) {
      try {
        const pRes = await client.execute({
          sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`,
          args: [pId]
        });
        if (pRes.rows.length > 0) {
          if (!pUrl) pUrl = String(pRes.rows[0].api_url || "").trim();
          if (!pKey) pKey = String(pRes.rows[0].api_key || "").trim();
        }
      } catch {}
      if (!pUrl || !pKey) {
        try {
          const dRes = await client.execute({
            sql: `SELECT data FROM smm_documents WHERE collection = 'providers' AND id = ? LIMIT 1;`,
            args: [pId]
          });
          if (dRes.rows.length > 0 && typeof dRes.rows[0].data === "string") {
            const p = JSON.parse(dRes.rows[0].data);
            if (!pUrl) pUrl = String(p.apiUrl || p.url || p.api_url || p.providerApiUrl || "").trim();
            if (!pKey) pKey = String(p.apiKey || p.key || p.api_key || p.providerApiKey || "").trim();
          }
        } catch {}
      }
    }

    if ((!pUrl || !pKey) && client) {
      try {
        const sRes = await client.execute({ sql: `SELECT value FROM smm_settings WHERE key = 'payment' LIMIT 1;` });
        if (sRes.rows.length > 0 && typeof sRes.rows[0].value === "string") {
          const s = JSON.parse(sRes.rows[0].value);
          if (!pUrl) pUrl = String(s.providerApiUrl || "").trim();
          if (!pKey) pKey = String(s.providerApiKey || "").trim();
        }
      } catch {}
    }

    if (!pUrl || !pKey) {
      return res.status(400).json({ success: false, error: "Provider URL or API Key is missing." });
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

    let provRes: any = null;
    try {
      provRes = await axios.post(pUrl, params.toString(), { headers, timeout: 15000 });
    } catch (postErr: any) {
      const sep = pUrl.includes("?") ? "&" : "?";
      provRes = await axios.get(`${pUrl}${sep}${params.toString()}`, { headers, timeout: 15000 });
    }

    let resData = provRes?.data;
    if (typeof resData === "string") {
      try { resData = JSON.parse(resData); } catch (e) {}
    }

    if (resData && resData.balance !== undefined) {
      const numBal = Number(resData.balance);
      if (pId && client) {
        try {
          await client.execute({
            sql: `UPDATE smm_providers SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;`,
            args: [numBal, pId]
          });
        } catch {}
      }
      return res.status(200).json({ success: true, balance: resData.balance, currency: resData.currency || "INR" });
    } else if (resData && resData.error) {
      const errMsg = typeof resData.error === "string" ? resData.error : JSON.stringify(resData.error);
      return res.status(400).json({ success: false, error: errMsg });
    } else {
      return res.status(200).json({ success: true, balance: "0.00", currency: "INR", data: resData });
    }
  } catch (err: any) {
    const errorDetail = err.response?.data?.error || err.response?.data?.message || err.response?.data || err.message || "Failed to reach provider";
    const cleanErr = typeof errorDetail === "string" ? errorDetail : JSON.stringify(errorDetail);
    return res.status(200).json({ success: false, error: cleanErr });
  }
}
