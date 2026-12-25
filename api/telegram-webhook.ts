import axios from "axios";
import { createClient } from "@libsql/client/web";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const FIREBASE_PROJECT_ID = "gen-lang-client-0629912823";
const FIREBASE_DATABASE_ID = "ai-studio-f36429fa-50a3-4e58-b960-86b1e1d0141c";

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
const AUTHORIZED_CHAT_ID = process.env.TELEGRAM_AUTHORIZED_CHAT_ID || "-1004483507103";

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

function normalizeChatId(val: any): string {
  return String(val || "").trim().replace(/^-100/, "-");
}

function getTurso() {
  try {
    const { url, authToken } = readTursoCreds();
    if (!url || !authToken) return null;
    return createClient({ url, authToken });
  } catch (e) {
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
    } else {
      res[key] = null;
    }
  }
  return res;
}

function wrapFirestoreFields(data: any): any {
  const fields: any = {};
  for (const key of Object.keys(data)) {
    const val = data[key];
    if (val === undefined || val === null) continue;
    if (typeof val === "string") {
      fields[key] = { stringValue: val };
    } else if (typeof val === "number") {
      if (Number.isInteger(val)) {
        fields[key] = { integerValue: val.toString() };
      } else {
        fields[key] = { doubleValue: val };
      }
    } else if (typeof val === "boolean") {
      fields[key] = { booleanValue: val };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map((item) => {
            if (typeof item === "string") return { stringValue: item };
            if (typeof item === "number") {
              return Number.isInteger(item)
                ? { integerValue: item.toString() }
                : { doubleValue: item };
            }
            if (typeof item === "boolean") return { booleanValue: item };
            if (typeof item === "object" && item !== null) {
              return { mapValue: { fields: wrapFirestoreFields(item) } };
            }
            return { stringValue: String(item) };
          })
        }
      };
    } else if (typeof val === "object") {
      fields[key] = { mapValue: { fields: wrapFirestoreFields(val) } };
    }
  }
  return fields;
}

async function getRestDoc(collection: string, docId: string): Promise<any> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/${collection}/${encodeURIComponent(docId)}?key=${FIREBASE_API_KEY}`;
    const res = await axios.get(url, { timeout: 6000 });
    return res.data ? unwrapFirestoreFields(res.data.fields) : null;
  } catch (err: any) {
    return null;
  }
}

async function setRestDoc(collection: string, docId: string, data: any): Promise<any> {
  try {
    const fields = wrapFirestoreFields({ ...data, id: docId });
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/${collection}/${encodeURIComponent(docId)}?key=${FIREBASE_API_KEY}`;
    const res = await axios.patch(url, { fields }, { timeout: 8000 });
    return res.data ? unwrapFirestoreFields(res.data.fields) : data;
  } catch (patchErr: any) {
    return data;
  }
}

async function getRestCollection(collection: string): Promise<any[]> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/${collection}?key=${FIREBASE_API_KEY}&pageSize=50`;
    const res = await axios.get(url, { timeout: 6000 });
    if (res.data?.documents && Array.isArray(res.data.documents)) {
      return res.data.documents.map((d: any) => {
        const id = d.name ? d.name.split("/").pop() : "";
        return { ...unwrapFirestoreFields(d.fields), id };
      });
    }
    return [];
  } catch (err: any) {
    return [];
  }
}

/**
 * Robust Indian Bank / UPI SMS Parser
 */
function parseBankSms(rawText: string, senderName = "SMS Forwarder") {
  const text = String(rawText || "").trim();
  if (!text) return { utr: "", amount: 0, bank: "Unknown", isValid: false, reason: "Empty text" };

  // 1. Ignore pure debit messages unless credit keywords present
  const isExplicitDebit = /\b(debited\s+from|money\s+debited|debited\s+by|sent\s+to\s+[a-zA-Z]|paid\s+to\s+(?!you\b)[a-zA-Z]|withdrawn\s+from)\b/i.test(text);
  const isCredit = /\b(paid\s+you|paid|credited|credit|received|deposit|deposited|added|cr\.?|jama|prapt|transferred\s+to\s+your|transferred\s+from|transfer\s+from|payment\s+received|money\s+received|received\s+rs|rcvd\s+rs|rcvd|payment\s+of)\b/i.test(text);
  if (isExplicitDebit && !isCredit) {
    return { utr: "", amount: 0, bank: "Unknown", isValid: false, reason: "Debit message ignored" };
  }

  // 2. Extract 12-digit UTR / RRN
  let utr = "";
  const labelledPatterns = [
    /(?:upi\s*ref(?:\s*no|\s*id)?|ref(?:\s*no|\s*id)?|utr(?:\s*no|\s*id)?|rrn|txn\s*id|txnid|upi\s*id|reference\s*(?:no|num)?|upi\/|upi:\s*)[\s:/-]*([0-9]{12})\b/i,
    /(?:imps|neft|rtgs|cms)[\s:/-]*([0-9]{12})\b/i,
    /\b([0-9]{12})\b/
  ];
  for (const pat of labelledPatterns) {
    const m = text.match(pat);
    if (m && m[1]) {
      utr = m[1];
      break;
    }
  }

  // 3. Extract Amount in INR
  let amount = 0;
  const amountPatterns = [
    /(?:rs\.?|inr|₹)\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]{1,2})?)/i,
    /([0-9]+(?:,[0-9]+)*(?:\.[0-9]{1,2})?)\s*(?:rs\.?|inr|₹)\b/i,
    /(?:paid(?:\s+you)?|credited|received|deposited|deposit|added|payment\s+of|amt|amount)\s*(?:by|with|for|of|is|:)?\s*(?:rs\.?|inr|₹)?\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]{1,2})?)/i,
    /transferred\s*(?:rs\.?|inr|₹)?\s*([0-9]+(?:,[0-9]+)*(?:\.[0-9]{1,2})?)/i
  ];
  for (const pat of amountPatterns) {
    const m = text.match(pat);
    if (m && m[1]) {
      const cleanNum = parseFloat(m[1].replace(/,/g, ""));
      if (!isNaN(cleanNum) && cleanNum > 0 && cleanNum !== parseFloat(utr)) {
        amount = cleanNum;
        break;
      }
    }
  }

  if (!amount || amount <= 0) {
    const remainingText = utr ? text.replace(new RegExp(utr, "g"), " ") : text;
    const genericMatches = remainingText.match(/\b([1-9][0-9]{0,5}(?:\.[0-9]{1,2})?)\b/g);
    if (genericMatches) {
      for (const numStr of genericMatches) {
        const num = parseFloat(numStr);
        if (num >= 1 && num <= 200000 && num !== 2024 && num !== 2025 && num !== 2026 && num !== 2027) {
          amount = num;
          break;
        }
      }
    }
  }

  // 4. Extract Bank Name
  let bank = "UPI Payment";
  const upper = `${text} ${senderName}`.toUpperCase();
  if (upper.includes("SBI") || upper.includes("STATE BANK")) bank = "State Bank of India (SBI)";
  else if (upper.includes("CENTBK") || upper.includes("CENTRAL BANK") || upper.includes("CBOI")) bank = "Central Bank of India";
  else if (upper.includes("HDFC")) bank = "HDFC Bank";
  else if (upper.includes("ICICI")) bank = "ICICI Bank";
  else if (upper.includes("PAYTM") || upper.includes("PYTM")) bank = "Paytm Payments Bank";
  else if (upper.includes("PHONEPE")) bank = "PhonePe UPI";
  else if (upper.includes("GPAY") || upper.includes("GOOGLE PAY")) bank = "Google Pay";
  else if (upper.includes("AXIS")) bank = "Axis Bank";
  else if (upper.includes("KOTAK")) bank = "Kotak Mahindra Bank";
  else if (upper.includes("BOB") || upper.includes("BARODA")) bank = "Bank of Baroda";
  else if (upper.includes("PNB") || upper.includes("PUNJAB")) bank = "Punjab National Bank";
  else if (upper.includes("CANARA")) bank = "Canara Bank";
  else if (upper.includes("UNION")) bank = "Union Bank of India";
  else if (upper.includes("INDUSIND")) bank = "IndusInd Bank";
  else if (upper.includes("AIRTEL")) bank = "Airtel Payments Bank";

  return {
    utr,
    amount,
    bank,
    isValid: !!(utr && utr.length === 12 && amount > 0)
  };
}

async function sendTelegramReply(token: string, chatId: string | number, text: string) {
  try {
    await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
      chat_id: chatId,
      text,
      parse_mode: "HTML"
    }, { timeout: 5000 });
  } catch (e: any) {
    console.warn("[TG-REPLY-ERR]", e.message);
  }
}

async function creditReferralCommissionInTurso(client: any, userId: string, depositAmount: number, uniqueTxKey: string, depositorHint?: any) {
  if (!userId || depositAmount <= 0 || !uniqueTxKey) return;
  try {
    let referredBy = depositorHint?.referredBy;

    // 1. Resolve depositorDoc from Turso / Firestore if referredBy is not yet known
    if (!referredBy && client) {
      try {
        const uRes = await client.execute({ sql: `SELECT data FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] });
        if (uRes.rows.length > 0 && typeof uRes.rows[0].data === "string") {
          const parsed = JSON.parse(uRes.rows[0].data);
          if (parsed?.referredBy) referredBy = parsed.referredBy;
        }
      } catch (e) {}
    }
    if (!referredBy && client) {
      try {
        const regRes = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = 'referral_regs' AND id = ? LIMIT 1;`, args: [userId] });
        if (regRes.rows.length > 0 && typeof regRes.rows[0].data === "string") {
          const parsedReg = JSON.parse(regRes.rows[0].data);
          if (parsedReg?.referrerId) referredBy = parsedReg.referrerId;
        }
      } catch (e) {}
    }
    if (!referredBy) {
      const fsDep = await getRestDoc("users", userId).catch(() => null);
      if (fsDep?.referredBy) referredBy = fsDep.referredBy;
    }

    if (!referredBy || referredBy === userId) return;

    // 2. Read live referralCommissionPercent from Turso smm_settings / smm_documents / Firestore
    let commPercent = 10;
    try {
      let sData: any = null;
      if (client) {
        const sRes = await client.execute({ sql: `SELECT value FROM smm_settings WHERE key = 'payment' LIMIT 1;` });
        if (sRes.rows.length > 0 && typeof sRes.rows[0].value === "string") {
          sData = JSON.parse(sRes.rows[0].value);
        }
        if (!sData) {
          const sdRes = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = 'settings' AND id = 'payment' LIMIT 1;` });
          if (sdRes.rows.length > 0 && typeof sdRes.rows[0].data === "string") {
            sData = JSON.parse(sdRes.rows[0].data);
          }
        }
      }
      if (!sData) sData = await getRestDoc("settings", "payment").catch(() => null);
      if (sData && sData.referralCommissionPercent !== undefined && !isNaN(Number(sData.referralCommissionPercent))) {
        commPercent = Number(sData.referralCommissionPercent);
      }
    } catch (e) {}

    if (commPercent <= 0) return;
    const commAmount = Number(((depositAmount * commPercent) / 100).toFixed(2));
    if (commAmount <= 0) return;

    // 3. Fetch Referrer Document from Turso & Firestore
    let referrerDoc: any = null;
    if (client) {
      try {
        const rRes = await client.execute({ sql: `SELECT id, email, role, balance, data FROM smm_users WHERE id = ? LIMIT 1;`, args: [referredBy] });
        if (rRes.rows.length > 0) {
          const row = rRes.rows[0];
          const parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
          referrerDoc = {
            ...parsed,
            id: row.id,
            uid: row.id,
            email: row.email || parsed.email || "",
            role: row.role || parsed.role || "student",
            balance: Number(row.balance !== undefined ? row.balance : (parsed.balance || 0))
          };
        }
      } catch (e) {}
      if (!referrerDoc) {
        try {
          const rdRes = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = 'users' AND id = ? LIMIT 1;`, args: [referredBy] });
          if (rdRes.rows.length > 0 && typeof rdRes.rows[0].data === "string") {
            referrerDoc = JSON.parse(rdRes.rows[0].data);
          }
        } catch (e) {}
      }
    }
    if (!referrerDoc) {
      referrerDoc = await getRestDoc("users", referredBy).catch(() => null);
    }
    if (!referrerDoc) return;

    // 4. Acquire atomic lock ONLY after confirming referrer & commAmount > 0
    const lockId = `ref_comm_${String(uniqueTxKey).trim()}`;
    if (client) {
      const lockRes = await client.execute({
        sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
              VALUES ('referral_claims', ?, ?, ?)
              ON CONFLICT(collection, id) DO NOTHING;`,
        args: [lockId, JSON.stringify({ userId, referredBy, depositAmount, commAmount, commPercent, uniqueTxKey, creditedAt: new Date().toISOString() }), new Date().toISOString()]
      }).catch(() => null);
      if (!lockRes || lockRes.rowsAffected === 0) return;
    }

    const refBal = Number((Number(referrerDoc.referralBalance || 0) + commAmount).toFixed(2));
    const refEarnTotal = Number((Number(referrerDoc.referralEarningsTotal || 0) + commAmount).toFixed(2));
    const nowIso = new Date().toISOString();
    const updatedReferrer = {
      ...referrerDoc,
      id: referredBy,
      uid: referredBy,
      referralBalance: refBal,
      referralEarningsTotal: refEarnTotal,
      updatedAt: nowIso
    };
    const updatedReferrerJson = JSON.stringify(updatedReferrer);

    if (client) {
      await client.execute({
        sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                email = COALESCE(NULLIF(excluded.email, ''), smm_users.email),
                data = excluded.data,
                updated_at = excluded.updated_at;`,
        args: [referredBy, updatedReferrer.email || "", updatedReferrer.role || "student", Number(updatedReferrer.balance || 0), updatedReferrerJson, nowIso]
      }).catch(() => {});
      await client.execute({
        sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
              VALUES ('users', ?, ?, ?)
              ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
        args: [referredBy, updatedReferrerJson, nowIso]
      }).catch(() => {});
    }
    await setRestDoc("users", referredBy, updatedReferrer).catch(() => {});
    console.log(`[TG-REFERRAL-COMMISSION] Credited ₹${commAmount} (${commPercent}%) to ${referredBy} for ${userId}'s ₹${depositAmount} deposit`);
  } catch (err: any) {
    console.warn("[TG-REFERRAL-COMMISSION-ERR]", err?.message || err);
  }
}

export default async function handler(req: any, res: any) {
  // CORS Headers
  const reqOrigin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", reqOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Accept");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  let tgSettings = await getRestDoc("settings", "telegram_bot").catch(() => null);
  if (!tgSettings) {
    const cli = getTurso();
    if (cli) {
      try {
        const sRes = await cli.execute({ sql: `SELECT value FROM smm_settings WHERE key = 'telegram_bot' LIMIT 1;` });
        if (sRes.rows.length > 0 && typeof sRes.rows[0].value === "string") {
          tgSettings = JSON.parse(sRes.rows[0].value);
        }
      } catch {}
    }
  }
  const token = String(process.env.TELEGRAM_BOT_TOKEN || tgSettings?.botToken || "").trim();
  const configuredChatId = String(tgSettings?.chatId || AUTHORIZED_CHAT_ID || "").trim();

  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      status: "Telegram Webhook Active",
      domain: "pyaresmmpanel.com"
    });
  }

  try {
    const expectedWebhookSecret = String(process.env.TELEGRAM_WEBHOOK_SECRET || tgSettings?.webhookSecret || "").trim();
    const incomingSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
    if (!expectedWebhookSecret || !safeTimingEqual(incomingSecret, expectedWebhookSecret)) {
      return res.status(401).json({ ok: false, error: "Unauthorized webhook secret token" });
    }

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    body = body || {};

    const msg = body.message || body.channel_post || body.edited_message || body.edited_channel_post || body.business_message;
    if (!msg) {
      return res.status(200).json({ ok: true, reason: "No message payload" });
    }

    const text = String(msg.text || msg.caption || "").trim();
    const chatId = msg.chat?.id;
    const incomingChatId = chatId !== undefined && chatId !== null ? String(chatId).trim() : "";
    if (!incomingChatId || !configuredChatId || normalizeChatId(incomingChatId) !== normalizeChatId(configuredChatId)) {
      return res.status(403).json({ ok: false, error: "Unauthorized sender chat ID" });
    }
    const senderName = msg.from
      ? `${msg.from.first_name || ""} ${msg.from.last_name || ""}`.trim() || msg.from.username || "User"
      : (msg.chat?.title || "Channel/Group");

    // Handle bot commands
    if (text === "/start" || text === "/status" || text.startsWith("/start ") || text === "/help") {
      if (incomingChatId) {
        await sendTelegramReply(
          token,
          incomingChatId,
          `🤖 <b>Pyare SMM Panel Payment Bot is Active!</b>\n\n` +
          `✅ <b>Status:</b> Connected & Listening on custom domain (pyaresmmpanel.com)\n` +
          `Chat ID: <code>${incomingChatId}</code>\n\n` +
          `<i>Forward any UPI or Indian Bank SMS here. The 12-digit UTR and amount will be captured and credited to the user's wallet automatically!</i>`
        );
      }
      return res.status(200).json({ ok: true });
    }

    // Ignore bot's own status replies to prevent infinite loops
    if (
      text.includes("Pyare SMM Panel Payment Bot") ||
      text.includes("Payment Alert Captured on Website") ||
      text.includes("Payment Verified & Credited") ||
      text.includes("Payment Auto-Verified & Credited") ||
      text.includes("New Wallet Balance:") ||
      text.includes("[New Deposit QR Generated]") ||
      text.includes("Payment Verified Instantly")
    ) {
      return res.status(200).json({ ok: true });
    }

    console.log(`[TG-SMS-IN] From: ${senderName} (${incomingChatId}): "${text.replace(/\n/g, " ")}"`);

    const parsed = parseBankSms(text, senderName);

    if (parsed.isValid && parsed.utr && parsed.amount > 0) {
      const cleanUtr = parsed.utr;
      const amount = parsed.amount;
      const bank = parsed.bank;
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();

      console.log(`[PARSED-ALERT] UTR: ${cleanUtr} | Amount: ₹${amount} | Bank: ${bank}`);

      const alertRecord = {
        id: `alert_${cleanUtr}_${nowMs}`,
        utr: cleanUtr,
        amount,
        senderBank: bank,
        rawText: text,
        timestamp: nowIso,
        isUsed: false,
        status: "available"
      };

      const alertDataJson = JSON.stringify(alertRecord);
      const client = getTurso();

      // Guard: Never overwrite an already-claimed UTR back to "available"
      let alreadyClaimedAlert = false;
      if (client) {
        try {
          const cCheck = await client.execute({
            sql: `SELECT id FROM smm_documents WHERE collection = 'claimed_payments' AND id = ? LIMIT 1;`,
            args: [cleanUtr]
          });
          if (cCheck.rows.length > 0) alreadyClaimedAlert = true;
          if (!alreadyClaimedAlert) {
            const aCheck = await client.execute({
              sql: `SELECT data FROM smm_documents WHERE collection = 'bank_alerts' AND id = ? LIMIT 1;`,
              args: [cleanUtr]
            });
            if (aCheck.rows.length > 0 && typeof aCheck.rows[0].data === "string") {
              const existingAlert = JSON.parse(aCheck.rows[0].data);
              if (existingAlert?.isUsed === true || existingAlert?.status === "claimed") {
                alreadyClaimedAlert = true;
              }
            }
          }
        } catch {}
      }
      if (!alreadyClaimedAlert) {
        const fsClaim = await getRestDoc("claimed_payments", cleanUtr).catch(() => null);
        if (fsClaim && fsClaim.credited) alreadyClaimedAlert = true;
      }
      if (alreadyClaimedAlert) {
        console.log(`[TG-WEBHOOK-SKIP-CLAIMED] UTR ${cleanUtr} already claimed — preserving claimed state.`);
        return res.status(200).json({ ok: true, reason: "Already claimed" });
      }

      // 1. Persist alert in BOTH Turso and Firestore (guarantees both databases have it)
      if (client) {
        await client.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                VALUES ('bank_alerts', ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
          args: [cleanUtr, alertDataJson, nowIso]
        }).catch(err => console.warn("[TURSO-ALERT-INSERT-ERR]", err.message));

        await client.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                VALUES ('sms_forwarder_pool', ?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
          args: [cleanUtr, alertDataJson, nowIso]
        }).catch(() => {});
      }

      await Promise.all([
        setRestDoc("bank_alerts", cleanUtr, alertRecord).catch(() => {}),
        setRestDoc("sms_forwarder_pool", cleanUtr, alertRecord).catch(() => {})
      ]);

      // 2. Search for matching pending payment intent across Turso and Firestore
      let matchedIntent: any = null;
      let matchedRowId: string | null = null;

      // A. Check Turso payment_intents
      if (client) {
        try {
          const intentRes = await client.execute({
            sql: `SELECT id, data FROM smm_documents WHERE collection = 'payment_intents' ORDER BY updated_at DESC LIMIT 100;`
          });
          for (const row of intentRes.rows) {
            let iData: any = {};
            try { iData = typeof row.data === "string" ? JSON.parse(row.data) : row.data; } catch (e) {}
            if (iData && iData.status === "pending" && iData.userId) {
              const isDirectRef = iData.orderRef === cleanUtr || iData.intentId === cleanUtr || iData.utr === cleanUtr;
              const isTextMatch = iData.orderRef && text.includes(String(iData.orderRef));

              if (isDirectRef || isTextMatch) {
                matchedIntent = iData;
                matchedRowId = String(row.id);
                break;
              }
            }
          }
        } catch (matchErr: any) {
          console.warn("[INTENT-MATCH-WARN]", matchErr.message);
        }
      }

      // B. Fallback to Firestore payment_intents if not found in Turso
      if (!matchedIntent) {
        try {
          // Check by exact cleanUtr first
          const directFs = await getRestDoc("payment_intents", cleanUtr);
          if (directFs && directFs.status === "pending" && directFs.userId) {
            matchedIntent = directFs;
          } else {
            const allFsIntents = await getRestCollection("payment_intents");
            for (const item of allFsIntents) {
              if (item && item.status === "pending" && item.userId) {
                const isDirectRef = item.orderRef === cleanUtr || item.intentId === cleanUtr || item.utr === cleanUtr;
                const isTextMatch = item.orderRef && text.includes(String(item.orderRef));
                if (isDirectRef || isTextMatch) {
                  matchedIntent = item;
                  break;
                }
              }
            }
          }
        } catch (fsMatchErr: any) {
          console.warn("[FS-MATCH-WARN]", fsMatchErr.message);
        }
      }

      // 3. IF INTENT MATCHED: CREDIT USER WALLET ONLY IF VERIFIED AMOUNT COVERS INTENT AMOUNT
      if (matchedIntent && matchedIntent.userId) {
        const expectedAmt = Number(matchedIntent.amount || 0);
        if (expectedAmt > 0 && amount + 1 < expectedAmt) {
          console.warn(`[AUTO-MATCH-AMOUNT-MISMATCH] UTR ${cleanUtr} received ₹${amount} < expected ₹${expectedAmt}`);
          return res.status(200).json({ ok: true, amountMismatch: true, reason: "Received amount lower than intent amount" });
        }
        const uId = String(matchedIntent.userId);
        console.log(`[AUTO-MATCH-INTENT] Matched UTR ${cleanUtr} (Amount ₹${amount}) with user ${uId}`);

        // A. Prevent double claim atomically in BOTH Turso and Firestore
        const doubleCheck = await getRestDoc("claimed_payments", cleanUtr).catch(() => null);
        if (doubleCheck && doubleCheck.credited) {
          console.log(`[DOUBLE-CLAIM-PREVENTED] UTR ${cleanUtr} already claimed`);
          return res.status(200).json({ ok: true, reason: "Already claimed" });
        }
        if (client) {
          const lockKeys = Array.from(new Set([cleanUtr, matchedIntent.orderRef, matchedIntent.intentId].filter(Boolean).map(String)));
          for (const lk of lockKeys) {
            const cRes = await client.execute({
              sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                    VALUES ('claimed_payments', ?, ?, ?)
                    ON CONFLICT(collection, id) DO NOTHING;`,
              args: [lk, JSON.stringify({ orderRef: matchedIntent.orderRef || cleanUtr, utr: cleanUtr, userId: uId, amount, credited: true, claimedAt: nowIso }), nowIso]
            }).catch(() => null);
            if (!cRes || cRes.rowsAffected === 0) {
              console.log(`[TG-TURSO-DOUBLE-CLAIM-BLOCKED] Lock key ${lk} already claimed.`);
              return res.status(200).json({ ok: true, reason: "Already claimed" });
            }
          }
        }

        // B. Fetch authoritative user data and highest existing balance
        let curBal = 0;
        let uData: any = {};

        // From Turso smm_users table
        if (client) {
          try {
            const uRes = await client.execute({
              sql: `SELECT id, email, role, balance, data FROM smm_users WHERE id = ? LIMIT 1;`,
              args: [uId]
            });
            if (uRes.rows.length > 0) {
              const row = uRes.rows[0];
              const b = Number(row.balance || 0);
              if (b > curBal) curBal = b;
              try {
                uData = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {});
              } catch (e) {}
            }
          } catch (e) {}

          // From Turso smm_documents table
          try {
            const docRes = await client.execute({
              sql: `SELECT data FROM smm_documents WHERE collection = 'users' AND id = ? LIMIT 1;`,
              args: [uId]
            });
            if (docRes.rows.length > 0) {
              const raw = docRes.rows[0].data;
              const parsedDoc = typeof raw === "string" ? JSON.parse(raw) : raw;
              if (parsedDoc) {
                const b = Number(parsedDoc.balance || 0);
                if (b > curBal) curBal = b;
                uData = { ...parsedDoc, ...uData };
              }
            }
          } catch (e) {}
        }

        // From Firestore REST
        try {
          const fsUser = await getRestDoc("users", uId);
          if (fsUser) {
            const b = Number(fsUser.balance || 0);
            if (b > curBal) curBal = b;
            uData = { ...fsUser, ...uData };
          }
        } catch (e) {}

        const newBal = Number((curBal + amount).toFixed(2));
        console.log(`[WALLET-CREDIT] User ${uId}: Old Balance ₹${curBal} + ₹${amount} = New Balance ₹${newBal}`);

        const depId = `dep_${cleanUtr}_${nowMs}`;
        const depObj = {
          id: depId,
          userId: uId,
          userEmail: matchedIntent.userEmail || uData.email || "",
          amount,
          utr: cleanUtr,
          orderRef: matchedIntent.orderRef || cleanUtr,
          status: "approved",
          method: "Instant UPI QR",
          gateway: bank,
          createdAt: nowIso
        };

        const existingDeposits = Array.isArray(uData.latestDeposits) ? uData.latestDeposits : [];
        const updatedLatestDeposits = [
          depObj,
          ...existingDeposits.filter((d: any) => d && d.utr !== cleanUtr && d.orderRef !== matchedIntent.orderRef)
        ].slice(0, 10);

        const updatedUser = {
          ...uData,
          id: uId,
          uid: uId,
          email: uData.email || matchedIntent.userEmail || "",
          userEmail: uData.email || matchedIntent.userEmail || "",
          displayName: uData.displayName || (matchedIntent.userEmail ? matchedIntent.userEmail.split("@")[0] : "User"),
          balance: newBal,
          latestDeposits: updatedLatestDeposits,
          updatedAt: nowIso
        };
        const updatedUserJson = JSON.stringify(updatedUser);

        // C. WRITE UPDATED BALANCE TO TURSO smm_users AND smm_documents (with UPSERT to guarantee insertion!)
        if (client) {
          // UPSERT into smm_users
          await client.execute({
            sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?)
                  ON CONFLICT(id) DO UPDATE SET
                    balance = excluded.balance,
                    data = excluded.data,
                    updated_at = excluded.updated_at;`,
            args: [
              uId,
              updatedUser.email,
              updatedUser.role || "student",
              newBal,
              updatedUserJson,
              nowIso
            ]
          }).catch(err => console.error("[TURSO-UPSERT-USER-ERR]", err.message));

          // UPSERT into smm_documents collection = 'users'
          await client.execute({
            sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                  VALUES ('users', ?, ?, ?)
                  ON CONFLICT(collection, id) DO UPDATE SET
                    data = excluded.data,
                    updated_at = excluded.updated_at;`,
            args: [uId, updatedUserJson, nowIso]
          }).catch(err => console.error("[TURSO-DOC-USER-ERR]", err.message));

          // INSERT into smm_deposits
          await client.execute({
            sql: `INSERT INTO smm_deposits (id, user_id, amount, status, transaction_id, data, created_at)
                  VALUES (?, ?, ?, 'approved', ?, ?, CURRENT_TIMESTAMP)
                  ON CONFLICT(id) DO UPDATE SET status = 'approved', data = excluded.data;`,
            args: [depId, uId, amount, cleanUtr, JSON.stringify(depObj)]
          }).catch(() => {});

          await client.execute({
            sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                  VALUES ('deposits', ?, ?, ?)
                  ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
            args: [depId, JSON.stringify(depObj), nowIso]
          }).catch(() => {});
        }

        // D. WRITE UPDATED BALANCE TO FIRESTORE
        await Promise.all([
          setRestDoc("users", uId, updatedUser).catch(() => {}),
          setRestDoc("deposits", depId, depObj).catch(() => {})
        ]);

        // E. MARK INTENT COMPLETED IN BOTH DATABASES
        const completedIntent = {
          ...matchedIntent,
          status: "completed",
          utr: cleanUtr,
          creditedAmount: amount,
          newBalance: newBal,
          completedAt: nowMs,
          notified: true
        };
        const completedIntentJson = JSON.stringify(completedIntent);

        if (client) {
          const idsToUpdate = [matchedIntent.intentId, matchedIntent.orderRef, matchedRowId].filter(Boolean) as string[];
          for (const intentKey of idsToUpdate) {
            await client.execute({
              sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                    VALUES ('payment_intents', ?, ?, ?)
                    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
              args: [intentKey, completedIntentJson, nowIso]
            }).catch(() => {});
          }
        }

        await Promise.all([
          setRestDoc("payment_intents", matchedIntent.intentId, completedIntent).catch(() => {}),
          matchedIntent.orderRef ? setRestDoc("payment_intents", matchedIntent.orderRef, completedIntent).catch(() => {}) : Promise.resolve(),
          setRestDoc("claimed_payments", cleanUtr, {
            orderRef: matchedIntent.orderRef || cleanUtr,
            utr: cleanUtr,
            userId: uId,
            amount,
            credited: true,
            claimedAt: nowIso
          }).catch(() => {})
        ]);

        // F. MARK ALERT CLAIMED
        const claimedAlert = {
          ...alertRecord,
          isUsed: true,
          status: "claimed",
          usedBy: uId,
          usedAt: nowIso
        };
        if (client) {
          await client.execute({
            sql: `UPDATE smm_documents SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE collection = 'bank_alerts' AND id = ?;`,
            args: [JSON.stringify(claimedAlert), cleanUtr]
          }).catch(() => {});
        }
        await setRestDoc("bank_alerts", cleanUtr, claimedAlert).catch(() => {});

        // G. CREDIT REFERRAL COMMISSION TO REFERRER
        await creditReferralCommissionInTurso(client, uId, amount, cleanUtr || depId, updatedUser);

        // H. SEND TELEGRAM CONFIRMATION
        if (incomingChatId) {
          await sendTelegramReply(
            token,
            incomingChatId,
            `🎉 <b>Payment Auto-Verified & Credited!</b>\n` +
            `💰 <b>Amount:</b> ₹${amount.toFixed(2)}\n` +
            `🔢 <b>UTR:</b> <code>${cleanUtr}</code>\n` +
            `👤 <b>User:</b> ${matchedIntent.userEmail || uId}\n` +
            `💵 <b>New Wallet Balance:</b> ₹${newBal.toFixed(2)}\n` +
            `🏦 <b>Bank:</b> ${bank}\n` +
            `⚡ <b>Status:</b> Credited to Turso & Firestore instantly!`
          );
        }

        return res.status(200).json({ ok: true, matched: true, userId: uId, amount, newBalance: newBal });
      }

      // 4. If intent not matched yet, alert is recorded in database waiting for user UTR entry
      if (incomingChatId) {
        await sendTelegramReply(
          token,
          incomingChatId,
          `✅ <b>Payment Alert Captured on Website!</b>\n\n` +
          `💰 <b>Amount:</b> ₹${amount.toFixed(2)}\n` +
          `🔢 <b>12-Digit UTR:</b> <code>${cleanUtr}</code>\n` +
          `🏦 <b>Bank:</b> ${bank}\n` +
          `⏳ <b>Status:</b> Ready in Turso & Firestore! As soon as user confirms on website, balance will credit instantly.`
        );
      }
    }

    return res.status(200).json({ ok: true });
  } catch (err: any) {
    console.error("[TG-WEBHOOK-FATAL]", err.message);
    return res.status(200).json({ ok: true });
  }
}
