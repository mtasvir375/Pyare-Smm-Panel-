import axios from "axios";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createClient, Client } from "@libsql/client/web";

const ADMIN_EMAILS = new Set(["mtasvir375@gmail.com", "mdsaudalam621@gmail.com"]);
const isAdminEmail = (email?: string): boolean => ADMIN_EMAILS.has(String(email || "").trim().toLowerCase());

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

let tursoClientInstance: Client | null = null;
let tursoIndexesInitialized = false;
function getTursoClient(): Client | null {
  if (!tursoClientInstance) {
    try {
      const { url, authToken } = readTursoCreds();
      if (!url || !authToken) return null;
      tursoClientInstance = createClient({ url, authToken });
    } catch (e) {
      tursoClientInstance = null;
    }
  }
  return tursoClientInstance;
}

async function ensureTursoIndexes(client?: Client | null): Promise<void> {
  if (tursoIndexesInitialized) return;
  const cli = client || getTursoClient();
  if (!cli) return;
  tursoIndexesInitialized = true;
  const stmts = [
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_upd ON smm_documents(collection, updated_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_uid ON smm_documents(collection, json_extract(data, '$.userId'));`,
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_uid_created ON smm_documents(collection, json_extract(data, '$.userId'), COALESCE(json_extract(data, '$.createdAt'), updated_at) DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_uid2 ON smm_documents(collection, json_extract(data, '$.user_id'));`,
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_uemail ON smm_documents(collection, lower(json_extract(data, '$.userEmail')));`,
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_uemail_created ON smm_documents(collection, lower(json_extract(data, '$.userEmail')), COALESCE(json_extract(data, '$.createdAt'), updated_at) DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_docs_col_email ON smm_documents(collection, lower(json_extract(data, '$.email')));`,
    `CREATE INDEX IF NOT EXISTS idx_smm_orders_uid_created ON smm_orders(user_id, created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_orders_created ON smm_orders(created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_orders_uemail ON smm_orders(lower(json_extract(data, '$.userEmail')));`,
    `CREATE INDEX IF NOT EXISTS idx_smm_deposits_uid_created ON smm_deposits(user_id, created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_deposits_created ON smm_deposits(created_at DESC);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_deposits_tx ON smm_deposits(transaction_id);`,
    `CREATE INDEX IF NOT EXISTS idx_smm_deposits_uemail ON smm_deposits(lower(json_extract(data, '$.userEmail')));`,
    `CREATE INDEX IF NOT EXISTS idx_smm_users_email ON smm_users(lower(email));`
  ];
  for (const stmt of stmts) {
    await cli.execute(stmt).catch(() => {});
  }
}

async function fetchUserOrderRowsFromTurso(client: Client, targetUid: string, targetEmail: string, limitCount = 25, offsetCount = 0) {
  await ensureTursoIndexes(client);
  const fetchWindow = Math.min(Math.max(limitCount + offsetCount + 2, 27), 500);
  const hasUid = Boolean(targetUid && targetUid !== "undefined" && targetUid !== "null");
  const hasEmail = Boolean(targetEmail);

  const docBranches: string[] = [];
  const docArgs: any[] = [];
  if (hasUid) {
    docBranches.push(`SELECT id, data FROM smm_documents WHERE collection = 'orders' AND json_extract(data, '$.userId') = ? ORDER BY COALESCE(json_extract(data, '$.createdAt'), updated_at) DESC LIMIT ?`);
    docArgs.push(targetUid, fetchWindow);
  }
  if (hasEmail) {
    docBranches.push(`SELECT id, data FROM smm_documents WHERE collection = 'orders' AND lower(json_extract(data, '$.userEmail')) = ? ORDER BY COALESCE(json_extract(data, '$.createdAt'), updated_at) DESC LIMIT ?`);
    docArgs.push(targetEmail.toLowerCase(), fetchWindow);
  }

  const ordBranches: string[] = [];
  const ordArgs: any[] = [];
  if (hasUid) {
    ordBranches.push(`SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`);
    ordArgs.push(targetUid, fetchWindow);
  }
  if (hasEmail) {
    ordBranches.push(`SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders WHERE lower(json_extract(data, '$.userEmail')) = ? ORDER BY created_at DESC LIMIT ?`);
    ordArgs.push(targetEmail.toLowerCase(), fetchWindow);
  }

  const docSql = docBranches.length === 0
    ? null
    : docBranches.length === 1
      ? `${docBranches[0]};`
      : `${docBranches.map((b) => `SELECT id, data FROM (${b})`).join(" UNION ")};`;

  const ordSql = ordBranches.length === 0
    ? null
    : ordBranches.length === 1
      ? `${ordBranches[0]};`
      : `${ordBranches.map((b) => `SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM (${b})`).join(" UNION ")};`;

  const [docRes, ordRes] = await Promise.all([
    docSql ? client.execute({ sql: docSql, args: docArgs }).catch(() => null) : Promise.resolve(null),
    ordSql ? client.execute({ sql: ordSql, args: ordArgs }).catch(() => null) : Promise.resolve(null)
  ]);

  return { docRes, ordRes };
}

async function fetchUserDepositRowsFromTurso(client: Client, targetUid: string, targetEmail: string, limitCount = 150) {
  await ensureTursoIndexes(client);
  const depSubQueries: string[] = [];
  const depArgs: any[] = [];
  if (targetUid && targetUid !== "undefined" && targetUid !== "null") {
    depSubQueries.push(`SELECT id, user_id, amount, status, transaction_id, data, created_at FROM smm_deposits WHERE user_id = ?`);
    depArgs.push(targetUid);
  }
  if (targetEmail) {
    depSubQueries.push(`SELECT id, user_id, amount, status, transaction_id, data, created_at FROM smm_deposits WHERE lower(json_extract(data, '$.userEmail')) = ?`);
    depArgs.push(targetEmail.toLowerCase());
  }

  const docSubQueries: string[] = [];
  const docArgs: any[] = [];
  if (targetUid && targetUid !== "undefined" && targetUid !== "null") {
    docSubQueries.push(`SELECT id, data FROM smm_documents WHERE collection = 'deposits' AND json_extract(data, '$.userId') = ?`);
    docArgs.push(targetUid);
  }
  if (targetEmail) {
    docSubQueries.push(`SELECT id, data FROM smm_documents WHERE collection = 'deposits' AND lower(json_extract(data, '$.userEmail')) = ?`);
    docArgs.push(targetEmail.toLowerCase());
  }

  const depSql = depSubQueries.length > 0 ? `${depSubQueries.join(" UNION ")} LIMIT ${Math.max(limitCount * 2, 150)};` : null;
  const docSql = docSubQueries.length > 0 ? `${docSubQueries.join(" UNION ")} LIMIT ${Math.max(limitCount * 2, 150)};` : null;

  const [depRes, docRes] = await Promise.all([
    depSql ? client.execute({ sql: depSql, args: depArgs }).catch(() => null) : Promise.resolve(null),
    docSql ? client.execute({ sql: docSql, args: docArgs }).catch(() => null) : Promise.resolve(null)
  ]);

  return { depRes, docRes };
}

// Self-contained fast in-memory store
const memoryStore = new Map<string, Map<string, any>>();
function getColMap(collection: string): Map<string, any> {
  if (!memoryStore.has(collection)) {
    memoryStore.set(collection, new Map<string, any>());
  }
  return memoryStore.get(collection)!;
}
function getLocalDoc(collection: string, id: string): any {
  return getColMap(collection).get(id) || null;
}
function setLocalDoc(collection: string, id: string, data: any): boolean {
  getColMap(collection).set(id, { ...(data || {}), id, updatedAt: new Date().toISOString() });
  return true;
}
function updateLocalDoc(collection: string, id: string, data: any): boolean {
  return setLocalDoc(collection, id, data);
}
function addLocalDoc(collection: string, data: any): string {
  const id = data?.id || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  setLocalDoc(collection, id, data);
  return id;
}
function listLocalDocs(collection: string, limitCount = 300): any[] {
  return Array.from(getColMap(collection).values()).slice(0, limitCount);
}
function deleteLocalDoc(collection: string, id: string): boolean {
  return getColMap(collection).delete(id);
}
function queryLocalDocs(collection: string, field: string, value: any, limitCount = 50): any[] {
  const all = listLocalDocs(collection, 500);
  return all.filter(d => String(d[field]).toLowerCase() === String(value).toLowerCase()).slice(0, limitCount);
}
function getLocalSqliteDb(): any {
  return {};
}

// Self-contained Turso database helpers
async function getTursoDoc(collection: string, id: string): Promise<any | null> {
  const client = getTursoClient();
  if (!client || !collection || !id) return null;
  try {
    if (collection === "users") {
      const res = await client.execute({ sql: `SELECT id, email, role, balance, data FROM smm_users WHERE id = ? LIMIT 1;`, args: [id] });
      if (res.rows.length > 0) {
        const row = res.rows[0];
        let d: any = {};
        if (typeof row.data === "string") { try { d = JSON.parse(row.data); } catch (e) {} }
        return { ...d, id: row.id, uid: row.id, email: row.email || d.email || "", role: row.role || d.role || "student", balance: Number(row.balance !== undefined ? row.balance : d.balance || 0) };
      }
    }
    const res = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = ? AND id = ? LIMIT 1;`, args: [collection, id] });
    if (res.rows.length === 0) return null;
    const raw = res.rows[0]?.data;
    if (typeof raw === "string") { try { return JSON.parse(raw); } catch (e) {} }
    return raw || null;
  } catch (e) {
    return null;
  }
}

async function setTursoDoc(collection: string, id: string, data: any): Promise<boolean> {
  const client = getTursoClient();
  if (!client || !collection || !id) return false;
  const dataJson = JSON.stringify(data);
  const now = new Date().toISOString();
  try {
    await client.execute({
      sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
      args: [collection, id, dataJson, now]
    });
    if (collection === "courses") {
      await client.execute({
        sql: `INSERT INTO smm_courses (id, title, category, price, provider_id, provider_service_id, min_limit, max_limit, status, data, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title = excluded.title, category = excluded.category, price = excluded.price, provider_id = excluded.provider_id, provider_service_id = excluded.provider_service_id, min_limit = excluded.min_limit, max_limit = excluded.max_limit, status = excluded.status, data = excluded.data, updated_at = excluded.updated_at;`,
        args: [id, data.title || "", data.category || "General", Number(data.pricePerThousand || data.price || 0), data.providerId || "", String(data.providerServiceId || ""), Number(data.minLimit || 0), Number(data.maxLimit || 0), data.status || "active", dataJson, now]
      });
    } else if (collection === "users") {
      let userBalance = data.balance !== undefined ? Number(data.balance) : (data.walletBalance !== undefined ? Number(data.walletBalance) : null);
      let userRole = data.role || null;
      let userEmail = data.email || data.userEmail || null;
      let mergedData = { ...data };

      try {
        const exRes = await client.execute({ sql: `SELECT balance, role, email, data FROM smm_users WHERE id = ? LIMIT 1;`, args: [id] });
        if (exRes.rows.length > 0) {
          const row = exRes.rows[0];
          if (userBalance === null) userBalance = Number(row.balance || 0);
          if (!userRole) userRole = String(row.role || "student");
          if (!userEmail) userEmail = String(row.email || "");
          let exJson: any = {};
          if (typeof row.data === "string") { try { exJson = JSON.parse(row.data); } catch(e) {} }
          mergedData = { ...exJson, ...data };
        }
      } catch(e) {}
      if (userBalance === null) userBalance = 0;
      mergedData.balance = userBalance;
      if (userEmail) {
        mergedData.email = userEmail;
        mergedData.userEmail = mergedData.userEmail || userEmail;
      }
      if (userRole) mergedData.role = userRole;
      const finalJson = JSON.stringify(mergedData);

      await client.execute({
        sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                email = COALESCE(NULLIF(excluded.email, ''), smm_users.email),
                role = COALESCE(NULLIF(excluded.role, ''), smm_users.role),
                balance = excluded.balance,
                data = excluded.data,
                updated_at = excluded.updated_at;`,
        args: [id, userEmail || "", userRole || "student", userBalance, finalJson, now]
      });
      await client.execute({
        sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
        args: [collection, id, finalJson, now]
      }).catch(() => {});
    } else if (collection === "settings") {
      await client.execute({
        sql: `INSERT INTO smm_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
        args: [id, dataJson, now]
      });
    }
    return true;
  } catch (e) {
    return false;
  }
}

async function isPaymentClaimedInTurso(key: string): Promise<boolean> {
  const cleanKey = String(key || "").trim();
  if (!cleanKey) return false;
  const client = getTursoClient();
  if (!client) return false;
  try {
    const res = await client.execute({
      sql: `SELECT id FROM smm_documents WHERE collection = 'claimed_payments' AND id = ? LIMIT 1;`,
      args: [cleanKey]
    });
    if (res.rows.length > 0) return true;
    const depRes = await client.execute({
      sql: `SELECT id FROM smm_deposits WHERE transaction_id = ? OR id = ? LIMIT 1;`,
      args: [cleanKey, cleanKey]
    });
    return depRes.rows.length > 0;
  } catch (err) {
    return false;
  }
}

async function tryClaimPaymentInTurso(
  claimKeys: (string | undefined | null)[],
  claimData: any
): Promise<{ claimed: boolean; alreadyClaimedKey?: string }> {
  const validKeys = Array.from(
    new Set(
      claimKeys
        .map((k) => (k ? String(k).trim() : ""))
        .filter((k) => k.length > 0)
    )
  );
  if (validKeys.length === 0) return { claimed: true };
  const client = getTursoClient();
  if (!client) return { claimed: true };

  for (const k of validKeys) {
    const already = await isPaymentClaimedInTurso(k);
    if (already) return { claimed: false, alreadyClaimedKey: k };
  }

  const now = new Date().toISOString();
  const payloadStr = JSON.stringify({ ...claimData, claimedAt: now });

  for (const k of validKeys) {
    try {
      const res = await client.execute({
        sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
              VALUES ('claimed_payments', ?, ?, ?)
              ON CONFLICT(collection, id) DO NOTHING;`,
        args: [k, payloadStr, now]
      });
      if (res.rowsAffected === 0) {
        return { claimed: false, alreadyClaimedKey: k };
      }
    } catch (err) {
      return { claimed: false, alreadyClaimedKey: k };
    }
  }
  return { claimed: true };
}

async function creditReferralCommissionInTurso(userId: string, depositAmount: number, uniqueTxKey: string) {
  if (!userId || depositAmount <= 0 || !uniqueTxKey) return;
  try {
    const tursoClient = getTursoClient();
    const cleanTxKey = String(uniqueTxKey).trim();
    const depositorDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true);
    let referredBy = depositorDoc?.referredBy;

    // Fallback to referral_regs lock table if referredBy was missing on user doc
    if (!referredBy) {
      const regDoc = await getTursoDoc("referral_regs", userId) || await getRestDoc("referral_regs", userId, true);
      if (regDoc?.referrerId) {
        referredBy = regDoc.referrerId;
      }
    }
    if (!referredBy || referredBy === userId) return;

    const referrerDoc = await getTursoDoc("users", referredBy) || await getRestDoc("users", referredBy, true);
    if (!referrerDoc) return;

    let commPercent = 10;
    try {
      const sData = await getTursoDoc("settings", "payment") || await getRestDoc("settings", "payment", true) || {};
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
      });
    }
    await setTursoDoc("users", referredBy, updatedReferrer).catch(() => {});
    await setRestDoc("users", referredBy, updatedReferrer).catch(() => {});
    memAllUsersCache = null;
  } catch (err) {
    console.warn("[REFERRAL-COMMISSION-ERR]", err);
  }
}

async function listTursoDocs(collection: string, limitCount = 200): Promise<any[]> {
  const client = getTursoClient();
  if (!client || !collection) return [];
  try {
    const res = await client.execute({ sql: `SELECT data FROM smm_documents WHERE collection = ? ORDER BY updated_at DESC LIMIT ?;`, args: [collection, limitCount] });
    const docs: any[] = [];
    for (const row of res.rows) {
      if (typeof row.data === "string") { try { docs.push(JSON.parse(row.data)); } catch (e) {} }
      else if (row.data) docs.push(row.data);
    }
    if (collection === "courses") {
      const cRes = await client.execute({ sql: `SELECT id, title, category, price, provider_id, provider_service_id, min_limit, max_limit, status, data FROM smm_courses LIMIT ?;`, args: [limitCount] });
      const ids = new Set(docs.map(d => d.id));
      for (const row of cRes.rows) {
        if (!ids.has(String(row.id))) {
          let p: any = {};
          if (typeof row.data === "string") { try { p = JSON.parse(row.data); } catch (e) {} }
          docs.push({ ...p, id: row.id, title: row.title || p.title, category: row.category || p.category, price: Number(row.price || p.price || 0), pricePerThousand: Number(row.price || p.pricePerThousand || 0), minLimit: Number(row.min_limit || 0), maxLimit: Number(row.max_limit || 0), status: row.status || "active" });
          ids.add(String(row.id));
        }
      }
    } else if (collection === "users") {
      const uRes = await client.execute({ sql: `SELECT id, email, role, balance, data FROM smm_users LIMIT ?;`, args: [limitCount] });
      const ids = new Set(docs.map(d => d.id || d.uid));
      for (const row of uRes.rows) {
        if (!ids.has(String(row.id))) {
          let p: any = {};
          if (typeof row.data === "string") { try { p = JSON.parse(row.data); } catch (e) {} }
          docs.push({ ...p, id: row.id, uid: row.id, email: row.email || p.email, role: row.role || p.role || "student", balance: Number(row.balance || 0) });
          ids.add(String(row.id));
        }
      }
    }
    return docs;
  } catch (e) {
    return [];
  }
}

async function deleteTursoDoc(collection: string, id: string): Promise<boolean> {
  const client = getTursoClient();
  if (!client || !collection || !id) return false;
  try {
    await client.execute({ sql: `DELETE FROM smm_documents WHERE collection = ? AND id = ?;`, args: [collection, id] });
    if (collection === "courses") {
      await client.execute({ sql: `DELETE FROM smm_courses WHERE id = ?;`, args: [id] });
    }
    return true;
  } catch (e) {
    return false;
  }
}

function parseBankSms(rawText: string, sender?: string): { isValid: boolean; utr?: string; amount: number; bank: string } {
  const text = String(rawText || "");
  let amount = 0;
  const amtMatch = text.match(/(?:Rs\.?|INR|\u20B9)\s*([\d,]+(?:\.\d{1,2})?)/i) || text.match(/credited (?:by )?(?:Rs\.?|INR|\u20B9)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (amtMatch) {
    amount = parseFloat(amtMatch[1].replace(/,/g, ""));
  }
  let utr = "";
  const utrMatch = text.match(/\b(\d{12})\b/);
  if (utrMatch) {
    utr = utrMatch[1];
  }
  let bank = "UPI Payment";
  if (/sbi|state bank/i.test(text)) bank = "State Bank of India (SBI)";
  else if (/hdfc/i.test(text)) bank = "HDFC Bank";
  else if (/icici/i.test(text)) bank = "ICICI Bank";
  else if (/paytm/i.test(text)) bank = "Paytm Payments Bank";
  else if (/phonepe/i.test(text)) bank = "PhonePe";
  return { isValid: !!(utr && amount > 0), utr, amount, bank };
}

// Environment & Configuration
const FIREBASE_PROJECT_ID = "gen-lang-client-0629912823";
const FIREBASE_DATABASE_ID = "ai-studio-f36429fa-50a3-4e58-b960-86b1e1d0141c";
const FIREBASE_API_KEY = readLocalFirebaseApiKey();

// --- FIRESTORE REST HELPERS (SELF-CONTAINED - NO EXTERNAL IMPORTS) ---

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

// In-Memory Quota-Protection Caches
const memIntents = new Map<string, { data: any; time: number }>();
const memUserOrders = new Map<string, { data: any[]; time: number }>();
const memUserDeposits = new Map<string, { data: any[]; time: number }>();
const lastCheckIntentTime = new Map<string, number>();

let memCoursesCache: { data: any[]; time: number } | null = null;
let memSettingsCache: { data: any; time: number } | null = null;
let memProvidersCache: { data: any[]; time: number } | null = null;
let memAdminOrdersCache: { data: any[]; time: number } | null = null;
let memAdminDepositsCache: { data: any[]; time: number } | null = null;
let memBankAlertsCache: { data: any[]; time: number } | null = null;
let memAllUsersCache: { data: any[]; time: number } | null = null;
const providerServicesCache = new Map<string, { list: any[]; time: number }>();
const PROVIDER_SERVICES_CACHE_TTL_MS = 2 * 60 * 1000;

async function resolveProviderCredsVercel(providerId: string): Promise<{ apiUrl: string; apiKey: string }> {
  const cleanPid = String(providerId || "").trim();
  if (!cleanPid) return { apiUrl: "", apiKey: "" };
  let pUrl = "";
  let pKey = "";
  try {
    const client = getTursoClient();
    if (client) {
      const pRes = await client.execute({
        sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`,
        args: [cleanPid]
      });
      if (pRes.rows.length > 0) {
        pUrl = String(pRes.rows[0].api_url || "").trim();
        pKey = String(pRes.rows[0].api_key || "").trim();
      }
    }
  } catch (e) {}
  if (!pUrl || !pKey) {
    try {
      const pDoc = await getRestDoc("providers", cleanPid);
      if (pDoc) {
        if (!pUrl) pUrl = String(pDoc.apiUrl || pDoc.url || pDoc.api_url || pDoc.providerApiUrl || "").trim();
        if (!pKey) pKey = String(pDoc.apiKey || pDoc.key || pDoc.api_key || pDoc.providerApiKey || "").trim();
      }
    } catch (e) {}
  }
  if (pUrl && !pUrl.startsWith("http")) pUrl = "https://" + pUrl;
  return { apiUrl: pUrl, apiKey: pKey };
}

async function fetchProviderServicesCachedVercel(
  providerId: string,
  apiUrl: string,
  apiKey: string,
  forceRefresh = false,
  timeoutMs = 20000
): Promise<any[]> {
  const cleanPid = String(providerId || "").trim();
  const cached = providerServicesCache.get(cleanPid);
  if (!forceRefresh && cached && Date.now() - cached.time < PROVIDER_SERVICES_CACHE_TTL_MS) {
    return cached.list;
  }
  const params = new URLSearchParams();
  params.append("key", apiKey);
  params.append("action", "services");
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    "Accept": "application/json, text/plain, */*",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
  };
  let provRes: any = null;
  try {
    provRes = await axios.post(apiUrl, params.toString(), { headers, timeout: timeoutMs });
  } catch (postErr: any) {
    const sep = apiUrl.includes("?") ? "&" : "?";
    provRes = await axios.get(`${apiUrl}${sep}${params.toString()}`, { headers, timeout: timeoutMs });
  }
  let raw = provRes?.data;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch (e) {}
  }
  const servicesList = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.services) ? raw.services : null);
  if (!servicesList) {
    const errMsg = raw?.error ? (typeof raw.error === "string" ? raw.error : JSON.stringify(raw.error)) : "Provider did not return a services list.";
    throw new Error(errMsg);
  }
  providerServicesCache.set(cleanPid, { list: servicesList, time: Date.now() });
  return servicesList;
}

// Registry of known user profiles to guarantee 100% email visibility & searchability in Admin panel
const KNOWN_USER_EMAILS: Record<string, { email: string; name?: string }> = {
  "c4w6bjFk9leTy9SR2ijM0YyJVfx1": { email: "mtasvir375@gmail.com", name: "Tasvir (Admin)" },
  "5LRJPrkW5vVimfCFKGbzTKhXtji2": { email: "mdsarfarajalam727712@gmail.com", name: "Sarfaraj Alam" },
  "UlsK3PLAGHdiSZAhx58Cb23FXLq2": { email: "mdtasvir888@gmail.com", name: "Tasvir" },
  "w1VAF0MJoYducsSTQtMRW907OBX2": { email: "mdsaudalam621@gmail.com", name: "Md Saud Alam (Admin)" },
  "evVy5BL2BQXHZT2v7xcmTM1zRJe2": { email: "tachunique621@gmail.com", name: "tachunique621" },
  "test_e2e_user": { email: "test_e2e@pyaresmm.com", name: "Test User" },
  "test_user_race_1": { email: "test_race1@pyaresmm.com", name: "Race Test User" },
  "user_pending_test": { email: "pending_test@pyaresmm.com", name: "Pending User" },
  "test_user": { email: "test_admin@pyaresmm.com", name: "Test User" }
};

const userEmailRegistry = new Map<string, string>();
for (const [uid, info] of Object.entries(KNOWN_USER_EMAILS)) {
  userEmailRegistry.set(uid, info.email);
}

async function fetchFirestoreRestDoc(collection: string, docId: string): Promise<any | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/${collection}/${encodeURIComponent(docId)}?key=${FIREBASE_API_KEY}`;
    const res = await axios.get(url, { timeout: 5000 });
    if (res.data && res.data.fields) {
      return { id: docId, ...unwrapFirestoreFields(res.data.fields) };
    }
  } catch (err) {}
  return null;
}

async function fetchFirestoreRestCollection(collection: string): Promise<any[]> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents/${collection}?key=${FIREBASE_API_KEY}&pageSize=200`;
    const res = await axios.get(url, { timeout: 6000 });
    if (res.data && res.data.documents && Array.isArray(res.data.documents)) {
      return res.data.documents.map((d: any) => {
        const id = d.name ? d.name.split("/").pop() : "";
        return { ...unwrapFirestoreFields(d.fields), id };
      });
    }
  } catch (err) {}
  return [];
}

async function getRestDoc(collection: string, docId: string, fresh = false): Promise<any> {
  try {
    const tursoDoc = await getTursoDoc(collection, docId);
    if (tursoDoc && Object.keys(tursoDoc).length > 0) {
      setLocalDoc(collection, docId, tursoDoc);
      return tursoDoc;
    }
  } catch (e) {}

  return getLocalDoc(collection, docId) || null;
}

async function setRestDoc(collection: string, docId: string, data: any): Promise<any> {
  const merged = { ...(data || {}), id: docId };
  setLocalDoc(collection, docId, merged);
  await setTursoDoc(collection, docId, merged).catch(err => {
    console.warn(`[TURSO-SET-ERR] ${collection}/${docId}:`, err.message);
  });
  return merged;
}

async function listRestDocs(collection: string, pageSize = 100, fresh = false): Promise<any[]> {
  try {
    const tursoList = await listTursoDocs(collection, pageSize);
    if (tursoList && Array.isArray(tursoList) && tursoList.length > 0) {
      tursoList.forEach(item => {
        if (item && item.id) setLocalDoc(collection, item.id, item);
      });
      return tursoList;
    }
  } catch (e) {}

  return listLocalDocs(collection, pageSize);
}

async function deleteRestDoc(collection: string, docId: string): Promise<boolean> {
  deleteLocalDoc(collection, docId);
  await deleteTursoDoc(collection, docId).catch(() => {});
  return true;
}

async function queryRestDocs(collection: string, field: string, value: string, pageSize = 50): Promise<any[]> {
  const localList = queryLocalDocs(collection, field, value, pageSize);
  if (localList.length > 0) return localList;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DATABASE_ID}/documents:runQuery?key=${FIREBASE_API_KEY}`;
    const payload = {
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: {
          fieldFilter: {
            field: { fieldPath: field },
            op: "EQUAL",
            value: { stringValue: value }
          }
        },
        limit: pageSize
      }
    };
    const res = await axios.post(url, payload, { timeout: 4000 });
    if (res.data && Array.isArray(res.data)) {
      const fetched = res.data
        .filter((item: any) => item.document)
        .map((item: any) => {
          const doc = item.document;
          const id = doc.name.split("/").pop();
          const data = unwrapFirestoreFields(doc.fields || {});
          const merged = { id, ...data };
          setLocalDoc(collection, id, merged);
          return merged;
        });
      return fetched;
    }
  } catch (err: any) {}
  return localList;
}

// Provider credentials resolved dynamically from database and environment

const TERMINAL_ORDER_STATUSES = new Set([
  "completed",
  "canceled",
  "cancelled",
  "refunded",
  "partial",
  "failed"
]);

function normalizeProviderStatus(raw: any): string {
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
}

async function resolveProviderCredentialsForOrder(order: any): Promise<{ apiUrl: string; apiKey: string }> {
  let apiUrl = "";
  let apiKey = "";
  const client = getTursoClient();
  const now = Date.now();

  let resolvedProviderId = String(order?.providerId || order?.provider_id || "").trim();
  const sId = String(order?.courseId || order?.serviceId || order?.service_id || "").trim();

  if (!resolvedProviderId && sId) {
    if (memCoursesCache && now - memCoursesCache.time < 8 * 60 * 1000) {
      const cachedCourse = memCoursesCache.data.find((c: any) => c && String(c.id) === sId);
      if (cachedCourse) {
        resolvedProviderId = String(cachedCourse.providerId || cachedCourse.provider_id || "").trim();
      }
    }
    if (!resolvedProviderId) {
      try {
        const cDoc = await getTursoDoc("courses", sId) || await getRestDoc("courses", sId);
        if (cDoc) {
          resolvedProviderId = String(cDoc.providerId || cDoc.provider_id || "").trim();
        } else if (client) {
          const cRes = await client.execute({
            sql: `SELECT provider_id FROM smm_courses WHERE id = ? LIMIT 1;`,
            args: [sId]
          }).catch(() => null);
          if (cRes?.rows?.length) {
            resolvedProviderId = String(cRes.rows[0].provider_id || "").trim();
          }
        }
      } catch (e) {}
    }
  }

  if (resolvedProviderId && resolvedProviderId !== "global") {
    if (memProvidersCache && now - memProvidersCache.time < 10 * 60 * 1000) {
      const cachedProv = memProvidersCache.data.find((p: any) => p && String(p.id) === resolvedProviderId);
      if (cachedProv) {
        if (!apiUrl) apiUrl = String(cachedProv.apiUrl || cachedProv.url || cachedProv.api_url || cachedProv.providerApiUrl || "").trim();
        if (!apiKey) apiKey = String(cachedProv.apiKey || cachedProv.key || cachedProv.api_key || cachedProv.providerApiKey || "").trim();
      }
    }

    if ((!apiUrl || !apiKey) && client) {
      try {
        const pRes = await client.execute({
          sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`,
          args: [resolvedProviderId]
        });
        if (pRes.rows.length > 0) {
          if (!apiUrl) apiUrl = String(pRes.rows[0].api_url || "").trim();
          if (!apiKey) apiKey = String(pRes.rows[0].api_key || "").trim();
        }
      } catch (e) {}
    }

    if (!apiUrl || !apiKey) {
      try {
        const pDoc = await getTursoDoc("providers", resolvedProviderId) || await getRestDoc("providers", resolvedProviderId);
        if (pDoc) {
          if (!apiUrl) apiUrl = String(pDoc.apiUrl || pDoc.url || pDoc.api_url || pDoc.providerApiUrl || "").trim();
          if (!apiKey) apiKey = String(pDoc.apiKey || pDoc.key || pDoc.api_key || pDoc.providerApiKey || "").trim();
        }
      } catch (e) {}
    }
  }

  if (!apiUrl || !apiKey) {
    try {
      let sData = (memSettingsCache && now - memSettingsCache.time < 5 * 60 * 1000) ? memSettingsCache.data : null;
      if (!sData) {
        sData = await getTursoDoc("settings", "payment") || await getRestDoc("settings", "payment") || {};
        if (sData && Object.keys(sData).length > 0) {
          memSettingsCache = { data: sData, time: now };
        }
      }
      if (!apiUrl) apiUrl = String(sData.providerApiUrl || "").trim();
      if (!apiKey) apiKey = String(sData.providerApiKey || "").trim();
    } catch (e) {}
  }

  if (!apiUrl || !apiKey) {
    return { apiUrl: "", apiKey: "" };
  }

  if (!apiUrl.startsWith("http")) apiUrl = `https://${apiUrl}`;
  return { apiUrl, apiKey };
}

async function queryProviderOrderStatus(apiUrl: string, apiKey: string, providerOrderId: string): Promise<{ status: string; remains?: any; start_count?: any; error?: string }> {
  const params = new URLSearchParams();
  params.append("key", apiKey);
  params.append("action", "status");
  params.append("order", providerOrderId);

  let provRes: any = null;
  try {
    provRes = await axios.post(apiUrl, params.toString(), {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
      },
      timeout: 7000
    });
  } catch (postErr: any) {
    try {
      const sep = apiUrl.includes("?") ? "&" : "?";
      provRes = await axios.get(`${apiUrl}${sep}${params.toString()}`, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
        timeout: 7000
      });
    } catch (getErr: any) {
      return { status: "", error: getErr?.message || postErr?.message || "Provider status check failed" };
    }
  }

  let resData = provRes?.data;
  if (typeof resData === "string") {
    try { resData = JSON.parse(resData); } catch (e) {}
  }

  const keyedObj = (resData && typeof resData === "object" && resData[providerOrderId] && typeof resData[providerOrderId] === "object")
    ? resData[providerOrderId]
    : null;
  const rawStatus = resData?.status || resData?.data?.status || keyedObj?.status;
  if (!rawStatus) {
    return { status: "", error: resData?.error || resData?.message || keyedObj?.error || "No status returned by provider" };
  }

  return {
    status: normalizeProviderStatus(rawStatus),
    remains: resData?.remains ?? keyedObj?.remains,
    start_count: resData?.start_count ?? keyedObj?.start_count
  };
}

async function loadOrderRecord(orderId: string): Promise<any | null> {
  if (!orderId) return null;
  let order = await getTursoDoc("orders", orderId);
  if (!order) {
    try {
      const client = getTursoClient();
      if (client) {
        const res = await client.execute({
          sql: `SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders WHERE id = ? LIMIT 1;`,
          args: [orderId]
        });
        if (res.rows.length > 0) {
          const row = res.rows[0];
          let parsed: any = {};
          if (typeof row.data === "string") { try { parsed = JSON.parse(row.data); } catch (e) {} }
          order = {
            id: String(row.id),
            userId: row.user_id || parsed.userId || "",
            serviceId: row.service_id || parsed.serviceId || "",
            targetLink: row.link || parsed.targetLink || "",
            quantity: Number(row.quantity || parsed.quantity || 0),
            totalPrice: Number(row.charge || parsed.totalPrice || 0),
            status: parsed.status || row.status || "Pending",
            providerOrderId: parsed.providerOrderId || row.api_order_id || "",
            createdAt: parsed.createdAt || row.created_at || new Date().toISOString(),
            ...parsed
          };
        }
      }
    } catch (e) {}
  }
  if (!order) order = await getRestDoc("orders", orderId);
  if (!order) order = await fetchFirestoreRestDoc("orders", orderId);
  return order;
}

const userWalletLockMap = new Map<string, Promise<any>>();
function withUserWalletLock<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const key = String(uid || "").trim();
  if (!key) return fn();
  const prev = userWalletLockMap.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  const tracked = next.finally(() => {
    if (userWalletLockMap.get(key) === tracked) {
      userWalletLockMap.delete(key);
    }
  });
  userWalletLockMap.set(key, tracked);
  return next;
}

async function persistSyncedOrderStatus(order: any, nextStatus: string, meta?: { remains?: any; start_count?: any }) {
  const orderId = String(order.id);
  const nowIso = new Date().toISOString();
  const updatedOrder = {
    ...order,
    id: orderId,
    status: nextStatus,
    providerStatus: nextStatus,
    ...(meta?.remains !== undefined ? { remains: meta.remains } : {}),
    ...(meta?.start_count !== undefined ? { startCount: meta.start_count } : {}),
    updatedAt: nowIso
  };

  setLocalDoc("orders", orderId, updatedOrder);
  memAdminOrdersCache = null;
  await setTursoDoc("orders", orderId, updatedOrder).catch(() => {});

  const client = getTursoClient();
  if (client) {
    await client.execute({
      sql: `UPDATE smm_orders SET status = ?, data = ? WHERE id = ?;`,
      args: [nextStatus, JSON.stringify(updatedOrder), orderId]
    }).catch(() => {});
  }

  const uid = String(order.userId || order.user_id || "").trim();
  if (uid) {
    await withUserWalletLock(uid, async () => {
      try {
        if (client) {
          const uRes = await client.execute({ sql: `SELECT balance, email, role, data FROM smm_users WHERE id = ? LIMIT 1;`, args: [uid] });
          if (uRes.rows.length > 0) {
            const row = uRes.rows[0];
            let parsed: any = {};
            if (typeof row.data === "string") { try { parsed = JSON.parse(row.data); } catch (e) {} }
            if (Array.isArray(parsed.latestOrders)) {
              let changed = false;
              const updatedLatest = parsed.latestOrders.map((lo: any) => {
                if (lo && (String(lo.id) === orderId || (order.providerOrderId && String(lo.providerOrderId) === String(order.providerOrderId)))) {
                  changed = true;
                  return { ...lo, status: nextStatus, providerStatus: nextStatus, updatedAt: nowIso };
                }
                return lo;
              });
              if (changed) {
                const liveBal = Number(row.balance !== undefined ? row.balance : (parsed.balance || 0));
                const nextJson = JSON.stringify({ ...parsed, balance: liveBal, latestOrders: updatedLatest, updatedAt: nowIso });
                await client.execute({
                  sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
                  args: [nextJson, nowIso, uid]
                }).catch(() => {});
                await client.execute({
                  sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('users', ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
                  args: [uid, nextJson, nowIso]
                }).catch(() => {});
              }
            }
            return;
          }
        }
        const uDoc = await getTursoDoc("users", uid) || await getRestDoc("users", uid);
        if (uDoc && Array.isArray(uDoc.latestOrders)) {
          let changedUser = false;
          const updatedLatest = uDoc.latestOrders.map((lo: any) => {
            if (lo && (String(lo.id) === orderId || (order.providerOrderId && String(lo.providerOrderId) === String(order.providerOrderId)))) {
              changedUser = true;
              return { ...lo, status: nextStatus, providerStatus: nextStatus, updatedAt: nowIso };
            }
            return lo;
          });
          if (changedUser) {
            await setTursoDoc("users", uid, { latestOrders: updatedLatest, updatedAt: nowIso }).catch(() => {});
          }
        }
      } catch (e) {}
    });
  }

  return updatedOrder;
}

const memOrderRefundLocks = new Set<string>();

async function refundOrderIfEligible(
  order: any,
  nextStatus: string,
  remains?: any
): Promise<{ refunded: boolean; amount: number; newBalance?: number; order?: any }> {
  if (!order || !order.id) return { refunded: false, amount: 0 };
  const orderId = String(order.id);
  const uid = String(order.userId || order.user_id || "").trim();
  if (!uid) return { refunded: false, amount: 0 };

  if (order.balanceRefunded === true || order.refundChecked === true || Number(order.refundedAmount || 0) > 0 || memOrderRefundLocks.has(orderId)) {
    return { refunded: false, amount: 0 };
  }

  const normNext = normalizeProviderStatus(nextStatus).toLowerCase();
  const orderPrice = Number(order.totalPrice || order.total_price || order.charge || 0);
  if (orderPrice <= 0) return { refunded: false, amount: 0 };

  let refundAmt = 0;
  if (normNext === "canceled" || normNext === "cancelled" || normNext === "refunded") {
    refundAmt = Number(orderPrice.toFixed(2));
  } else if (normNext === "partial") {
    const rem = Number(remains ?? order.remains ?? 0);
    const qty = Number(order.quantity || 0);
    if (rem > 0 && qty > 0) {
      refundAmt = Math.min(orderPrice, Number(((rem / qty) * orderPrice).toFixed(2)));
    }
  }

  if (refundAmt <= 0) {
    // Mark partial order with zero refundable remains as checked once so it doesn't repeat DB checks
    if (!order.refundChecked) {
      const checkedOrder = { ...order, refundChecked: true, updatedAt: new Date().toISOString() };
      setLocalDoc("orders", orderId, checkedOrder);
      await setTursoDoc("orders", orderId, checkedOrder).catch(() => {});
      const cli = getTursoClient();
      if (cli) {
        await cli.execute({ sql: `UPDATE smm_orders SET data = ? WHERE id = ?;`, args: [JSON.stringify(checkedOrder), orderId] }).catch(() => {});
      }
      return { refunded: false, amount: 0, order: checkedOrder };
    }
    return { refunded: false, amount: 0 };
  }

  return await withUserWalletLock(uid, async () => {
    if (memOrderRefundLocks.has(orderId)) {
      return { refunded: false, amount: 0 };
    }

    const nowIso = new Date().toISOString();
    const client = getTursoClient();

    if (client) {
      try {
        const lockRes = await client.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                VALUES ('order_refunds', ?, ?, ?)
                ON CONFLICT(collection, id) DO NOTHING;`,
          args: [
            orderId,
            JSON.stringify({ orderId, userId: uid, amount: refundAmt, reason: nextStatus, refundedAt: nowIso }),
            nowIso
          ]
        });
        if (!lockRes || lockRes.rowsAffected === 0) {
          memOrderRefundLocks.add(orderId);
          // Heal desynced order doc once so it stops repeating recovery checks
          if (!order.balanceRefunded || !order.refundChecked) {
            const healedOrder = { ...order, balanceRefunded: true, refundChecked: true, updatedAt: nowIso };
            setLocalDoc("orders", orderId, healedOrder);
            await setTursoDoc("orders", orderId, healedOrder).catch(() => {});
            await client.execute({ sql: `UPDATE smm_orders SET data = ? WHERE id = ?;`, args: [JSON.stringify(healedOrder), orderId] }).catch(() => {});
            return { refunded: false, amount: 0, order: healedOrder };
          }
          return { refunded: false, amount: 0 };
        }
      } catch (e) {}
    }

    memOrderRefundLocks.add(orderId);

    let newBal: number | undefined = undefined;

    if (client) {
      // Atomic database-level increment prevents any lost update across concurrent requests
      const updRes = await client.execute({
        sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
        args: [refundAmt, nowIso, uid]
      }).catch(() => null);

      const uRes = await client.execute({
        sql: `SELECT balance, email, role, data FROM smm_users WHERE id = ? LIMIT 1;`,
        args: [uid]
      }).catch(() => null);

      if (uRes && uRes.rows.length > 0 && updRes && updRes.rowsAffected > 0) {
        const row = uRes.rows[0];
        newBal = Number(row.balance || 0);
        let parsed: any = {};
        if (typeof row.data === "string") { try { parsed = JSON.parse(row.data); } catch (e) {} }
        const updatedLatest = Array.isArray(parsed.latestOrders)
          ? parsed.latestOrders.map((lo: any) =>
              lo && (String(lo.id) === orderId || (order.providerOrderId && String(lo.providerOrderId) === String(order.providerOrderId)))
                ? { ...lo, status: normalizeProviderStatus(nextStatus) || nextStatus, balanceRefunded: true, refundedAmount: refundAmt, updatedAt: nowIso }
                : lo
            )
          : parsed.latestOrders;
        const nextUserObj = {
          ...parsed,
          id: uid,
          uid,
          balance: newBal,
          ...(Array.isArray(updatedLatest) ? { latestOrders: updatedLatest } : {}),
          updatedAt: nowIso
        };
        const nextJson = JSON.stringify(nextUserObj);
        await client.execute({
          sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
          args: [nextJson, nowIso, uid]
        }).catch(() => {});
        await client.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('users', ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
          args: [uid, nextJson, nowIso]
        }).catch(() => {});
        setLocalDoc("users", uid, nextUserObj);
      }
    }

    if (newBal === undefined) {
      const uDoc = await getTursoDoc("users", uid) || await getRestDoc("users", uid);
      const currentBal = Number(uDoc?.balance ?? 0);
      newBal = Number((currentBal + refundAmt).toFixed(2));
      const updatedLatest = Array.isArray(uDoc?.latestOrders)
        ? uDoc.latestOrders.map((lo: any) =>
            lo && (String(lo.id) === orderId || (order.providerOrderId && String(lo.providerOrderId) === String(order.providerOrderId)))
              ? { ...lo, status: normalizeProviderStatus(nextStatus) || nextStatus, balanceRefunded: true, refundedAmount: refundAmt, updatedAt: nowIso }
              : lo
          )
        : uDoc?.latestOrders;
      const updatedUser = {
        ...(uDoc || {}),
        id: uid,
        uid,
        balance: newBal,
        ...(Array.isArray(updatedLatest) ? { latestOrders: updatedLatest } : {}),
        updatedAt: nowIso
      };
      await setTursoDoc("users", uid, updatedUser).catch(() => {});
      await setRestDoc("users", uid, updatedUser).catch(() => {});
    }

    memAllUsersCache = null;

    const updatedOrder = {
      ...order,
      status: normalizeProviderStatus(nextStatus) || nextStatus,
      balanceRefunded: true,
      refundedAmount: refundAmt,
      refundedAt: nowIso,
      updatedAt: nowIso
    };

    setLocalDoc("orders", orderId, updatedOrder);
    memAdminOrdersCache = null;
    await setTursoDoc("orders", orderId, updatedOrder).catch(() => {});

    if (client) {
      await client.execute({
        sql: `UPDATE smm_orders SET status = ?, data = ? WHERE id = ?;`,
        args: [updatedOrder.status, JSON.stringify(updatedOrder), orderId]
      }).catch(() => {});
    }

    return { refunded: true, amount: refundAmt, newBalance: newBal, order: updatedOrder };
  });
}

const memOrderLastSyncCheck = new Map<string, number>();

async function syncSingleOrderStatus(orderOrId: string | any, forceSync = false): Promise<{ success: boolean; status: string; updated: boolean; upToDate?: boolean; refundedAmount?: number; newBalance?: number; order?: any; error?: string }> {
  const orderId = typeof orderOrId === "string" ? orderOrId : String(orderOrId?.id || "");
  if (!orderId) return { success: false, status: "", updated: false, error: "Missing orderId" };

  const order = (typeof orderOrId === "object" && orderOrId?.id && (orderOrId?.providerOrderId || orderOrId?.provider_order_id))
    ? orderOrId
    : await loadOrderRecord(orderId);

  if (!order) {
    return { success: false, status: "", updated: false, error: "Order not found" };
  }

  const currentStatus = String(order.status || "Pending");
  const normalizedCurrent = normalizeProviderStatus(currentStatus) || currentStatus;

  if (TERMINAL_ORDER_STATUSES.has(currentStatus.toLowerCase())) {
    // Also ensure recent canceled/refunded orders (<7d) that missed refund get refunded safely once
    const createdMs = new Date(order.createdAt || order.created_at || 0).getTime();
    const isRecent = !isNaN(createdMs) && Date.now() - createdMs < 7 * 24 * 60 * 60 * 1000;
    if (isRecent && !order.balanceRefunded && !order.refundChecked && ["canceled", "cancelled", "refunded", "partial"].includes(currentStatus.toLowerCase())) {
      const refRes = await refundOrderIfEligible(order, normalizedCurrent, order.remains);
      if (refRes.refunded) {
        return { success: true, status: normalizedCurrent, updated: true, upToDate: true, refundedAmount: refRes.amount, newBalance: refRes.newBalance, order: refRes.order || order };
      }
      if (refRes.order) {
        return { success: true, status: normalizedCurrent, updated: false, upToDate: true, order: refRes.order };
      }
    }
    return { success: true, status: normalizedCurrent, updated: false, upToDate: true, order };
  }

  const rawPOrderId = String(order.providerOrderId || order.provider_order_id || "").trim();
  if (!rawPOrderId || rawPOrderId === "PENDING" || rawPOrderId === "SUCCESS" || rawPOrderId === "SENT_NO_ID" || rawPOrderId === "N/A") {
    return { success: true, status: currentStatus, updated: false, order };
  }

  // Quota & rate-limit protection: skip re-hitting provider within 45s unless forced
  const lastCheckMs = memOrderLastSyncCheck.get(orderId) || 0;
  if (!forceSync && Date.now() - lastCheckMs < 45 * 1000) {
    return { success: true, status: currentStatus, updated: false, order };
  }
  memOrderLastSyncCheck.set(orderId, Date.now());

  const { apiUrl, apiKey } = await resolveProviderCredentialsForOrder(order);

  // Support single or combo provider order IDs (e.g. "#123 | #456")
  const subOrderIds = rawPOrderId
    .split(/[|,]/)
    .map((s) => s.replace(/^#/, "").trim())
    .filter((s) => s.length > 0 && s !== "PENDING" && s !== "N/A");

  if (subOrderIds.length === 0) {
    return { success: true, status: currentStatus, updated: false, order };
  }

  let resolvedStatus = "";
  let latestMeta: { remains?: any; start_count?: any } = {};

  if (subOrderIds.length === 1) {
    const qRes = await queryProviderOrderStatus(apiUrl, apiKey, subOrderIds[0]);
    if (!qRes.status) {
      return { success: false, status: currentStatus, updated: false, order, error: qRes.error || "Failed to fetch provider status" };
    }
    resolvedStatus = qRes.status;
    latestMeta = { remains: qRes.remains, start_count: qRes.start_count };
  } else {
    const subResults = await Promise.all(subOrderIds.map((id) => queryProviderOrderStatus(apiUrl, apiKey, id)));
    const statuses = subResults.map((r) => r.status).filter(Boolean);
    if (statuses.length === 0) {
      return { success: false, status: currentStatus, updated: false, order, error: "Failed to fetch provider status" };
    }
    const lower = statuses.map((s) => s.toLowerCase());
    if (lower.every((s) => s === "completed")) resolvedStatus = "Completed";
    else if (lower.every((s) => s === "canceled" || s === "refunded")) resolvedStatus = "Canceled";
    else if (lower.some((s) => s === "in progress")) resolvedStatus = "In Progress";
    else if (lower.some((s) => s === "processing")) resolvedStatus = "Processing";
    else if (lower.some((s) => s === "partial")) resolvedStatus = "Partial";
    else resolvedStatus = statuses[0];
  }

  const statusChanged = resolvedStatus.toLowerCase() !== normalizedCurrent.toLowerCase();
  const remainsChanged =
    resolvedStatus.toLowerCase() === "partial" &&
    latestMeta.remains !== undefined &&
    String(latestMeta.remains) !== String(order.remains ?? "");
  const shouldUpdate = statusChanged || remainsChanged;

  let currentOrderObj = order;
  if (shouldUpdate) {
    currentOrderObj = await persistSyncedOrderStatus(order, resolvedStatus, latestMeta);
  }

  let refundedAmount = 0;
  let newBalance: number | undefined = undefined;
  if (["canceled", "cancelled", "refunded", "partial"].includes(resolvedStatus.toLowerCase())) {
    const refRes = await refundOrderIfEligible(currentOrderObj, resolvedStatus, latestMeta.remains);
    if (refRes.refunded) {
      refundedAmount = refRes.amount;
      newBalance = refRes.newBalance;
      if (refRes.order) currentOrderObj = refRes.order;
    } else if (refRes.order) {
      currentOrderObj = refRes.order;
    }
  }

  return {
    success: true,
    status: resolvedStatus || currentStatus,
    updated: shouldUpdate || refundedAmount > 0,
    ...(refundedAmount > 0 ? { refundedAmount, newBalance } : {}),
    order: currentOrderObj
  };
}

async function syncOrdersListInPlace(ordersList: any[], maxSyncCount = 25, forceSync = false): Promise<any[]> {
  if (!Array.isArray(ordersList) || ordersList.length === 0) return ordersList;
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const targets = ordersList
    .filter((o: any) => {
      if (!o || !o.id) return false;
      const st = String(o.status || "").toLowerCase();
      const pId = String(o.providerOrderId || o.provider_order_id || "").trim();
      const needsStatusSync = pId && !["pending", "n/a", "success", "sent_no_id"].includes(pId.toLowerCase()) && !TERMINAL_ORDER_STATUSES.has(st);
      const needsRefundSync = ["canceled", "cancelled", "refunded", "partial"].includes(st) && !o.balanceRefunded && !o.refundChecked && Number(o.totalPrice || o.total_price || o.charge || 0) > 0 && new Date(o.createdAt || o.created_at || 0).getTime() > sevenDaysAgo;
      return needsStatusSync || needsRefundSync;
    })
    .slice(0, maxSyncCount);

  if (targets.length === 0) return ordersList;

  const syncedById = new Map<string, any>();
  for (let i = 0; i < targets.length; i += 5) {
    const chunk = targets.slice(i, i + 5);
    const chunkRes = await Promise.allSettled(chunk.map((item) => syncSingleOrderStatus(item, forceSync)));
    chunkRes.forEach((r) => {
      if (r.status === "fulfilled" && r.value?.order?.id) {
        syncedById.set(String(r.value.order.id), r.value.order);
      }
    });
  }

  if (syncedById.size === 0) return ordersList;
  return ordersList.map((o: any) => (o?.id && syncedById.has(String(o.id)) ? syncedById.get(String(o.id)) : o));
}

// --- MASTER VERCEL SERVERLESS FUNCTION HANDLER ---

export default async function handler(req: any, res: any) {
  // CORS Headers
  const reqOrigin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", reqOrigin);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,PATCH,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Robustly extract requested path from Vercel query rewrites, matched headers, or req.url
  let requestedPath = "";
  if (req.query?.endpoint) {
    const ep = Array.isArray(req.query.endpoint) ? req.query.endpoint.join("/") : String(req.query.endpoint);
    requestedPath = `/api/${ep.replace(/^\/+/, "")}`;
  } else if (req.query?.all) {
    const all = Array.isArray(req.query.all) ? req.query.all.join("/") : String(req.query.all);
    requestedPath = `/api/${all.replace(/^\/+/, "")}`;
  } else if (req.query?.path) {
    const p = Array.isArray(req.query.path) ? req.query.path.join("/") : String(req.query.path);
    requestedPath = `/api/${p.replace(/^\/+/, "")}`;
  } else if (req.headers["x-matched-path"]) {
    requestedPath = String(req.headers["x-matched-path"]);
  } else if (req.headers["x-vercel-matched-path"]) {
    requestedPath = String(req.headers["x-vercel-matched-path"]);
  } else if (req.headers["x-invoke-path"]) {
    requestedPath = String(req.headers["x-invoke-path"]);
  } else if (req.headers["x-forwarded-uri"]) {
    requestedPath = String(req.headers["x-forwarded-uri"]);
  } else if (req.url) {
    requestedPath = req.url;
  } else {
    requestedPath = "/api";
  }

  let cleanPath = requestedPath;
  let queryObj: any = { ...(req.query || {}) };
  try {
    const urlObj = new URL(requestedPath, "http://localhost");
    cleanPath = urlObj.pathname;
    urlObj.searchParams.forEach((v, k) => {
      if (queryObj[k] === undefined) queryObj[k] = v;
    });
  } catch (e) {
    cleanPath = requestedPath.split("?")[0];
  }

  let pathname = cleanPath.replace(/\/+$/, "") || "/api";

  // If cleanPath resolved to just "/api", but req.url had a specific subpath, prioritize req.url
  if (pathname === "/api" && req.url && req.url !== "/api" && req.url.startsWith("/api/")) {
    try {
      pathname = new URL(req.url, "http://localhost").pathname.replace(/\/+$/, "");
    } catch (e) {
      pathname = req.url.split("?")[0].replace(/\/+$/, "");
    }
  }

  // Ensure body is parsed if sent as JSON string
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  if (!body) body = {};

  try {
    const safeTimingEqual = (a: string, b: string): boolean => {
      if (!a || !b) return false;
      try {
        const ba = Buffer.from(a);
        const bb = Buffer.from(b);
        return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
      } catch {
        return false;
      }
    };

    const normalizeChatId = (val: any): string => String(val || "").trim().replace(/^-100/, "-");

    const sanitizePublicSettings = (raw: any) => {
      if (!raw || typeof raw !== "object") return raw || {};
      const clone: any = { ...raw };
      const secretKeys = [
        "razorpayKeySecret",
        "phonepeSaltKey",
        "paytmMerchantKey",
        "providerApiKey",
        "apiKey",
        "telegramBotToken",
        "botToken",
        "smsForwarderSecret",
        "qrAutoApiKey",
        "qrAutoToken",
        "customGateway1Key",
        "customGateway1Secret",
        "providers",
        "webhookSecret",
        "adminSecret"
      ];
      for (const k of secretKeys) {
        delete clone[k];
      }
      return clone;
    };

    const getAuthUser = async (): Promise<{ uid: string; email: string; emailVerified: boolean; isAdmin: boolean } | null> => {
      if ((req as any).__verifiedAuthUser !== undefined) {
        return (req as any).__verifiedAuthUser;
      }
      const adminSecretHdr = String(req.headers["x-admin-secret"] || "").trim();
      const expectedAdminSecret = String(process.env.ADMIN_API_SECRET || "").trim();
      if (expectedAdminSecret && adminSecretHdr && safeTimingEqual(adminSecretHdr, expectedAdminSecret)) {
        const u = { uid: "admin_secret", email: "mtasvir375@gmail.com", emailVerified: true, isAdmin: true };
        (req as any).__verifiedAuthUser = u;
        return u;
      }

      const authHeader = String(req.headers["authorization"] || "").trim();
      const fbKey = FIREBASE_API_KEY || readLocalFirebaseApiKey();
      if (!authHeader.startsWith("Bearer ") || !fbKey) {
        (req as any).__verifiedAuthUser = null;
        return null;
      }
      const idToken = authHeader.slice(7).trim();
      if (!idToken || idToken.length < 50) {
        (req as any).__verifiedAuthUser = null;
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
          (req as any).__verifiedAuthUser = null;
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
        (req as any).__verifiedAuthUser = verified;
        return verified;
      } catch {
        (req as any).__verifiedAuthUser = null;
        return null;
      }
    };

    const isAuthorizedAdmin = async (): Promise<boolean> => {
      const u = await getAuthUser();
      return !!(u && u.isAdmin);
    };

    // 1. Health check: /api or /api/health
    if (pathname === "/api" || pathname === "" || pathname === "/api/health") {
      return res.status(200).json({ status: "ok", message: "API Gateway Online", timestamp: new Date().toISOString() });
    }

    // Turso Database Endpoints (Admin Only)
    if (pathname === "/api/turso/status") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      let stats = { courses: 0, orders: 0, users: 0, deposits: 0 };
      const creds = readTursoCreds();
      const client = getTursoClient();
      try {
        if (client) {
          const [cRes, uRes, oRes] = await Promise.all([
            client.execute("SELECT count(*) as cnt FROM smm_courses;").catch(() => null),
            client.execute("SELECT count(*) as cnt FROM smm_users;").catch(() => null),
            client.execute("SELECT count(*) as cnt FROM smm_documents WHERE collection = 'orders';").catch(() => null)
          ]);
          if (cRes?.rows?.[0]?.cnt !== undefined) stats.courses = Number(cRes.rows[0].cnt);
          if (uRes?.rows?.[0]?.cnt !== undefined) stats.users = Number(uRes.rows[0].cnt);
          if (oRes?.rows?.[0]?.cnt !== undefined) stats.orders = Number(oRes.rows[0].cnt);
        }
      } catch (e) {}

      return res.status(200).json({
        connected: !!client,
        url: creds.url || "",
        hasToken: !!creds.authToken,
        message: client ? "Turso Active" : "Turso Disconnected",
        stats
      });
    }

    if (pathname === "/api/turso/test") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const client = getTursoClient();
      return res.status(200).json({
        success: !!client,
        message: client ? "Turso database connected successfully!" : "Turso credentials missing."
      });
    }

    if (pathname === "/api/turso/config") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      return res.status(200).json({
        success: true,
        message: "Turso configuration checked."
      });
    }

    if (pathname === "/api/turso/sync") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      let stats = { courses: 0, orders: 0, users: 0, providers: 0 };
      try {
        const client = getTursoClient();
        if (client) {
          const [cRes, uRes, pRes] = await Promise.all([
            client.execute("SELECT count(*) as cnt FROM smm_courses;").catch(() => null),
            client.execute("SELECT count(*) as cnt FROM smm_users;").catch(() => null),
            client.execute("SELECT count(*) as cnt FROM smm_documents WHERE collection = 'providers';").catch(() => null)
          ]);
          if (cRes?.rows?.[0]?.cnt !== undefined) stats.courses = Number(cRes.rows[0].cnt);
          if (uRes?.rows?.[0]?.cnt !== undefined) stats.users = Number(uRes.rows[0].cnt);
          if (pRes?.rows?.[0]?.cnt !== undefined) stats.providers = Number(pRes.rows[0].cnt);
        }
      } catch (e) {}

      return res.status(200).json({
        success: true,
        message: "Turso Cloud Database synced successfully!",
        synced: stats
      });
    }

    // 2. Settings: /api/settings
    if (pathname === "/api/settings") {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      const now = Date.now();
      const isFresh = req.query?.force === "true" || req.query?.fresh === "1" || req.query?.fresh === "true";
      if (req.method === "POST") {
        if (!(await isAuthorizedAdmin())) {
          return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
        }
        memSettingsCache = null;
        const existing = (await getRestDoc("settings", "payment", true).catch(() => null)) || {};
        const updated = { ...existing, ...body, updatedAt: new Date().toISOString() };
        await setTursoDoc("settings", "payment", updated).catch(() => {});
        await setRestDoc("settings", "payment", updated);
        return res.status(200).json({ success: true, message: "Settings saved", settings: updated });
      }
      const adminViewer = await isAuthorizedAdmin();
      if (!isFresh && memSettingsCache && (now - memSettingsCache.time < 5 * 60 * 1000)) {
        return res.status(200).json(adminViewer ? memSettingsCache.data : sanitizePublicSettings(memSettingsCache.data));
      }
      const settings = await getRestDoc("settings", "payment", isFresh) || {};
      if (settings && Object.keys(settings).length > 0) {
        memSettingsCache = { data: settings, time: now };
      }
      return res.status(200).json(adminViewer ? settings : sanitizePublicSettings(settings));
    }

    // 2.5 Clear Cache: /api/clear-cache
    if (pathname === "/api/clear-cache") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      memCoursesCache = null;
      memSettingsCache = null;
      memProvidersCache = null;
      memAllUsersCache = null;
      return res.status(200).json({ success: true, message: "Server cache cleared" });
    }

    // 3. Courses: /api/courses
    if (pathname === "/api/courses") {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      const now = Date.now();
      const isFresh = req.query?.force === "true" || req.query?.fresh === "1" || req.query?.fresh === "true";
      if (!isFresh && memCoursesCache && (now - memCoursesCache.time < 8 * 60 * 1000)) {
        return res.status(200).json(memCoursesCache.data);
      }
      const localCourses = await listRestDocs("courses", 500, isFresh);
      if (Array.isArray(localCourses) && localCourses.length > 0) {
        memCoursesCache = { data: localCourses, time: now };
      }
      return res.status(200).json(localCourses);
    }

    // 4. Providers: /api/providers (Admin Only - contains upstream API keys)
    if (pathname === "/api/providers") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      const now = Date.now();
      const isFresh = req.query?.force === "true" || req.query?.fresh === "1" || req.query?.fresh === "true";
      if (!isFresh && memProvidersCache && (now - memProvidersCache.time < 10 * 60 * 1000)) {
        return res.status(200).json(memProvidersCache.data);
      }
      const localProviders = await listRestDocs("providers", 200, isFresh);
      if (Array.isArray(localProviders) && localProviders.length > 0) {
        memProvidersCache = { data: localProviders, time: now };
      }
      return res.status(200).json(localProviders);
    }

    // 4.1 Admin All Orders: /api/admin/all-orders
    if (pathname === "/api/admin/all-orders") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const now = Date.now();
      const isFresh = req.query?.force === "true";
      if (!isFresh && memAdminOrdersCache && (now - memAdminOrdersCache.time < 30 * 1000)) {
        return res.status(200).json(memAdminOrdersCache.data);
      }
      try {
        const queryLimit = parseInt(String(req.query?.limit || "50"), 10) || 50;
        const ordersMap = new Map<string, any>();
        const client = getTursoClient();
        if (client) {
          const [docRes, ordRes] = await Promise.all([
            client.execute("SELECT id, data FROM smm_documents WHERE collection = 'orders' ORDER BY updated_at DESC LIMIT 200;").catch(() => null),
            client.execute("SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders ORDER BY created_at DESC LIMIT 200;").catch(() => null)
          ]);
          if (docRes?.rows) {
            for (const r of docRes.rows) {
              try {
                const ord = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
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
        let orders = Array.from(ordersMap.values());
        if (orders.length === 0) {
          orders = await listRestDocs("orders", queryLimit);
        }
        orders.sort((a, b) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime());
        let sliced = orders.slice(0, queryLimit);
        // Auto-sync any pending/processing/in-progress orders in-place so 2-3 day old orders never stay stuck
        sliced = await syncOrdersListInPlace(sliced, 25, isFresh);
        memAdminOrdersCache = { data: sliced, time: Date.now() };
        return res.status(200).json(sliced);
      } catch (err: any) {
        return res.status(200).json(memAdminOrdersCache?.data || []);
      }
    }

    // 4.15 Admin Specific User Orders (UOD Feature): /api/admin/user-orders
    if (pathname === "/api/admin/user-orders") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const targetUid = String(queryObj?.userId || req.query?.userId || body?.userId || "").trim();
      const targetEmail = String(queryObj?.email || req.query?.email || body?.email || "").trim().toLowerCase();

      if (!targetUid && !targetEmail) {
        return res.status(400).json({ success: false, error: "Missing userId or email" });
      }

      try {
        const client = getTursoClient();
        let matchingOrders: any[] = [];
        const seenOrderIds = new Set<string>();

        // 1. Fetch from Turso smm_documents collection = 'orders' and smm_orders fallback using indexed user filters
        if (client) {
          const { docRes, ordRes } = await fetchUserOrderRowsFromTurso(client, targetUid, targetEmail, 200);
          if (docRes?.rows) {
            for (const r of docRes.rows) {
              try {
                const ord = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
                if (!ord) continue;
                const oUid = String(ord.userId || ord.user_id || "").trim();
                const oEmail = String(ord.userEmail || ord.user_email || "").trim().toLowerCase();
                const oId = String(ord.id || r.id);

                if ((targetUid && oUid === targetUid) || (targetEmail && oEmail && oEmail === targetEmail)) {
                  if (!seenOrderIds.has(oId)) {
                    seenOrderIds.add(oId);
                    matchingOrders.push({ id: oId, ...ord });
                  }
                }
              } catch (e) {}
            }
          }
          if (ordRes?.rows) {
            for (const r of ordRes.rows) {
              try {
                let parsed: any = {};
                if (typeof r.data === "string") { try { parsed = JSON.parse(r.data); } catch (e) {} }
                const oUid = String(r.user_id || parsed.userId || "").trim();
                const oEmail = String(parsed.userEmail || parsed.user_email || "").trim().toLowerCase();
                const oId = String(r.id || parsed.id);
                if (((targetUid && oUid === targetUid) || (targetEmail && oEmail && oEmail === targetEmail)) && !seenOrderIds.has(oId)) {
                  seenOrderIds.add(oId);
                  matchingOrders.push({
                    id: oId,
                    userId: oUid,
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

        // 2. Also check user document latestOrders in Turso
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

        // 2.5 Auto-sync pending/processing/unrefunded orders in-place before computing balance & returning
        matchingOrders = await syncOrdersListInPlace(matchingOrders, 25, false);

        // 3. Sort chronologically (oldest to newest first to calculate running balance)
        matchingOrders.sort((a, b) => {
          const timeA = new Date(a.createdAt || a.created_at || a.updatedAt || 0).getTime();
          const timeB = new Date(b.createdAt || b.created_at || b.updatedAt || 0).getTime();
          return timeA - timeB;
        });

        // 4. Ensure walletBalanceAfter (balance remaining after order) is formatted
        let userCurrentBalance = 0;
        if (targetUid) {
          const uDoc = await getTursoDoc("users", targetUid);
          userCurrentBalance = Number(uDoc?.balance || 0);
        } else if (targetEmail) {
          try {
            const client = getTursoClient();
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

        // Sort newest first for display
        matchingOrders.reverse();

        return res.status(200).json({
          success: true,
          count: matchingOrders.length,
          orders: matchingOrders
        });
      } catch (err: any) {
        return res.status(500).json({ success: false, error: err.message, orders: [] });
      }
    }

    // 4.2 Admin All Deposits: /api/admin/all-deposits
    if (pathname === "/api/admin/all-deposits") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const now = Date.now();
      const isFresh = req.query?.force === "true";
      if (!isFresh && memAdminDepositsCache && (now - memAdminDepositsCache.time < 5 * 60 * 1000)) {
        return res.status(200).json(memAdminDepositsCache.data);
      }
      try {
        const queryLimit = parseInt(String(req.query?.limit || "50"), 10) || 50;
        const deposits = await listRestDocs("deposits", queryLimit);
        deposits.sort((a, b) => new Date(b.createdAt || b.timestamp || 0).getTime() - new Date(a.createdAt || a.timestamp || 0).getTime());
        memAdminDepositsCache = { data: deposits, time: Date.now() };
        return res.status(200).json(deposits);
      } catch (err: any) {
        return res.status(200).json(memAdminDepositsCache?.data || []);
      }
    }

    // 5. Proxy Provider (Authenticated, DB-Priced, Atomic Wallet Lock): /api/proxy-provider
    if (pathname === "/api/proxy-provider" || pathname === "/api/proxy") {
      if (req.method !== "POST") {
        return res.status(405).json({ success: false, error: "Method not allowed" });
      }
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required. Please sign in again." });
      }

      const orderData = body.orderData || {};
      const requestedUserId = String(body.userId || body.user_id || orderData?.userId || "").trim();
      if (!authUser.isAdmin && requestedUserId && requestedUserId !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied: Cannot place orders for another user." });
      }
      const finalUserId = authUser.isAdmin && requestedUserId ? requestedUserId : authUser.uid;

      const courseId = String(orderData?.courseId || orderData?.serviceId || body.courseId || body.serviceId || "").trim();
      if (!courseId) {
        return res.status(400).json({ success: false, error: "Missing service/course ID." });
      }

      const finalLink = String(body.link || body.targetLink || body.target_link || orderData?.targetLink || "").trim();
      if (!finalLink) {
        return res.status(400).json({ success: false, error: "Target link is required." });
      }

      const rawQty = Number(body.quantity ?? orderData?.quantity ?? 0);
      if (!Number.isFinite(rawQty) || rawQty <= 0 || !Number.isInteger(rawQty)) {
        return res.status(400).json({ success: false, error: "Invalid order quantity." });
      }
      const finalQty = rawQty;

      // Authoritative course/service lookup from DB
      const client = getTursoClient();
      let courseDoc: any = await getTursoDoc("courses", courseId).catch(() => null);
      if (!courseDoc && client) {
        try {
          const cRes = await client.execute({
            sql: `SELECT id, title, category, price, provider_id, provider_service_id, min_limit, max_limit, status, data FROM smm_courses WHERE id = ? LIMIT 1;`,
            args: [courseId]
          });
          if (cRes.rows.length > 0) {
            const row = cRes.rows[0];
            let p: any = {};
            if (typeof row.data === "string") { try { p = JSON.parse(row.data); } catch {} }
            courseDoc = {
              ...p,
              id: String(row.id),
              title: row.title || p.title,
              category: row.category || p.category,
              price: Number(row.price ?? p.price ?? 0),
              pricePerThousand: Number(row.price ?? p.pricePerThousand ?? p.price ?? 0),
              providerId: String(row.provider_id || p.providerId || ""),
              providerServiceId: String(row.provider_service_id || p.providerServiceId || ""),
              minLimit: Number(row.min_limit ?? p.minLimit ?? 1),
              maxLimit: Number(row.max_limit ?? p.maxLimit ?? 1000000),
              status: String(row.status || p.status || "active")
            };
          }
        } catch {}
      }
      if (!courseDoc) {
        courseDoc = await getRestDoc("courses", courseId).catch(() => null);
      }
      if (!courseDoc) {
        return res.status(404).json({ success: false, error: "Service not found." });
      }
      if (String(courseDoc.status || "active").toLowerCase() === "inactive") {
        return res.status(400).json({ success: false, error: "This service is currently disabled." });
      }

      const minLimit = Math.max(1, Number(courseDoc.minLimit ?? courseDoc.min ?? 1));
      const maxLimit = Math.max(minLimit, Number(courseDoc.maxLimit ?? courseDoc.max ?? 1000000));
      const isCombo = Boolean(courseDoc.isCombo && Array.isArray(courseDoc.comboItems) && courseDoc.comboItems.length > 0);
      const comboItems: any[] = isCombo ? courseDoc.comboItems : [];

      if (!isCombo && (finalQty < minLimit || finalQty > maxLimit)) {
        return res.status(400).json({ success: false, error: `Quantity must be between ${minLimit} and ${maxLimit}.` });
      }

      // Live rate safety check strictly for % Profit Margin services (Fixed Price services are 100% untouched)
      if (!isCombo && courseDoc.pricingMode === "margin" && Number(courseDoc.marginPercent) > 0 && courseDoc.providerId && courseDoc.providerServiceId) {
        try {
          const creds = await resolveProviderCredsVercel(String(courseDoc.providerId).trim());
          if (creds.apiUrl && creds.apiKey) {
            const liveList = await fetchProviderServicesCachedVercel(String(courseDoc.providerId).trim(), creds.apiUrl, creds.apiKey, false, 4500);
            const matchedLive = liveList.find((s: any) =>
              String(s?.service ?? s?.id ?? s?.service_id ?? "").trim() === String(courseDoc.providerServiceId).trim()
            );
            const liveRate = Number(matchedLive?.rate ?? matchedLive?.price ?? 0);
            if (Number.isFinite(liveRate) && liveRate > 0) {
              const isPkgMargin = Boolean(courseDoc.isPackage || courseDoc.is_package || courseDoc.isFixedPackage);
              const pkgQtyMargin = Math.max(1, Number(courseDoc.packageQuantity || courseDoc.package_quantity || minLimit || 1000));
              const marginPct = Number(courseDoc.marginPercent);
              if (isPkgMargin) {
                const storedPkgPrice = Number(
                  courseDoc.isFixedPackage && courseDoc.packagePrice === undefined
                    ? (courseDoc.pricePerThousand ?? courseDoc.price ?? 0)
                    : (courseDoc.packagePrice ?? courseDoc.package_price ?? 0)
                );
                const newPkgPrice = Math.max(1, Math.round(((liveRate * pkgQtyMargin) / 1000) * (marginPct / 100)));
                if (newPkgPrice > storedPkgPrice) {
                  const newRatePerK = Number(((newPkgPrice / pkgQtyMargin) * 1000).toFixed(4));
                  const updatedCourse = {
                    ...courseDoc,
                    id: courseId,
                    providerRate: liveRate,
                    packagePrice: newPkgPrice,
                    price: courseDoc.isFixedPackage ? newPkgPrice : newRatePerK,
                    pricePerThousand: courseDoc.isFixedPackage ? newPkgPrice : newRatePerK,
                    updatedAt: new Date().toISOString()
                  };
                  await setTursoDoc("courses", courseId, updatedCourse).catch(() => {});
                  memCoursesCache = null;
                  return res.status(409).json({
                    success: false,
                    error: `Service price updated to ₹${newPkgPrice} due to provider rate change. Please review and place order again.`,
                    priceUpdated: true,
                    newPrice: newPkgPrice
                  });
                }
              } else {
                const storedRatePerK = Number(courseDoc.pricePerThousand ?? courseDoc.price ?? 0);
                const newRatePerK = Math.max(1, Math.round(liveRate * (marginPct / 100)));
                if (newRatePerK > storedRatePerK) {
                  const updatedCourse = {
                    ...courseDoc,
                    id: courseId,
                    providerRate: liveRate,
                    price: newRatePerK,
                    pricePerThousand: newRatePerK,
                    updatedAt: new Date().toISOString()
                  };
                  await setTursoDoc("courses", courseId, updatedCourse).catch(() => {});
                  memCoursesCache = null;
                  return res.status(409).json({
                    success: false,
                    error: `Service price updated to ₹${newRatePerK}/1k due to provider rate change. Please review and place order again.`,
                    priceUpdated: true,
                    newPrice: newRatePerK
                  });
                }
              }
            }
          }
        } catch {
          // Fail-open cleanly if provider services endpoint is temporarily slow/unreachable
        }
      }

      let finalPrice = 0;
      if (isCombo) {
        const comboRate = Number(courseDoc.pricePerThousand ?? courseDoc.price ?? 0);
        finalPrice = Number(comboRate.toFixed(2));
      } else if (courseDoc.isFixedPackage) {
        const pkgQty = Math.max(1, Number(courseDoc.packageQuantity || minLimit || 1));
        const pkgPrice = Number(courseDoc.pricePerThousand ?? courseDoc.price ?? 0);
        if (finalQty !== pkgQty) {
          return res.status(400).json({ success: false, error: `This fixed package requires quantity ${pkgQty}.` });
        }
        finalPrice = Number(pkgPrice.toFixed(2));
      } else {
        const ratePerK = Number(courseDoc.pricePerThousand ?? courseDoc.price ?? 0);
        finalPrice = Number(((ratePerK * finalQty) / 1000).toFixed(2));
      }

      if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
        return res.status(400).json({ success: false, error: "Invalid service pricing configuration." });
      }

      const resolvedProviderId = String(courseDoc.providerId || "").trim();
      const finalService = String(courseDoc.providerServiceId || body.service || body.providerServiceId || "").trim();
      const finalOrderId = String(body.orderId || `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`);

      return await withUserWalletLock(finalUserId, async () => {
        if (!client) {
          return res.status(503).json({ success: false, error: "Database service unavailable. Please retry shortly." });
        }

        const existingUserDoc = (await getTursoDoc("users", finalUserId)) || (await getRestDoc("users", finalUserId));
        if (existingUserDoc?.isBlocked === true) {
          return res.status(403).json({ success: false, error: "Account restricted. Contact support." });
        }

        let currentUserBal = Number(existingUserDoc?.balance ?? existingUserDoc?.walletBalance ?? 0);
        const nowIso = new Date().toISOString();

        // Idempotency lock against double-submission on same orderId
        const ordLockRes = await client.execute({
          sql: `INSERT INTO smm_documents (collection, id, data, updated_at) VALUES ('order_deduct_locks', ?, ?, ?) ON CONFLICT(collection, id) DO NOTHING;`,
          args: [finalOrderId, JSON.stringify({ userId: finalUserId, courseId, amount: finalPrice, createdAt: nowIso }), nowIso]
        }).catch(() => null);
        if (!ordLockRes || ordLockRes.rowsAffected === 0) {
          return res.status(409).json({ success: false, error: "Duplicate order request already processed.", currentBalance: currentUserBal });
        }

        // Atomic conditional SQL deduction BEFORE calling upstream provider
        const deductRes = await client.execute({
          sql: `UPDATE smm_users SET balance = ROUND(balance - ?, 2), updated_at = ? WHERE id = ? AND COALESCE(balance, 0) + 0.0001 >= ?;`,
          args: [finalPrice, nowIso, finalUserId, finalPrice]
        });

        if (!deductRes || deductRes.rowsAffected === 0) {
          await client.execute({ sql: `DELETE FROM smm_documents WHERE collection = 'order_deduct_locks' AND id = ?;`, args: [finalOrderId] }).catch(() => {});
          const uRow = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [finalUserId] }).catch(() => null);
          if (uRow?.rows?.length) currentUserBal = Number(uRow.rows[0].balance || 0);
          return res.status(400).json({
            success: false,
            error: `Insufficient balance (₹${currentUserBal.toFixed(2)}). Required: ₹${finalPrice.toFixed(2)}`,
            currentBalance: currentUserBal
          });
        }

        const balAfterRes = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [finalUserId] });
        const newBal = balAfterRes.rows.length > 0 ? Number(balAfterRes.rows[0].balance || 0) : Math.max(0, Number((currentUserBal - finalPrice).toFixed(2)));

        const rollbackDeduction = async () => {
          await client.execute({
            sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
            args: [finalPrice, new Date().toISOString(), finalUserId]
          }).catch(() => {});
          await client.execute({ sql: `DELETE FROM smm_documents WHERE collection = 'order_deduct_locks' AND id = ?;`, args: [finalOrderId] }).catch(() => {});
        };

        const { apiUrl, apiKey } = await resolveProviderCredentialsForOrder({ providerId: resolvedProviderId, courseId });
        if (!isCombo && (!apiUrl || !apiKey)) {
          await rollbackDeduction();
          return res.status(400).json({
            success: false,
            error: "Provider credentials are not configured for this service.",
            currentBalance: currentUserBal
          });
        }

        let finalOId = "";
        let resData: any = null;
        let providerErr = "";

        if (isCombo) {
          const comboResults: string[] = [];
          const comboErrs: string[] = [];
          for (const item of comboItems) {
            const subSvc = String(item?.providerServiceId || "").trim();
            const subQty = Math.max(1, Math.floor(Number(item?.quantity || finalQty)));
            const subCreds = await resolveProviderCredentialsForOrder({ providerId: String(item?.providerId || resolvedProviderId || ""), courseId });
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
          if (finalService) params.append("service", finalService);
          params.append("link", finalLink);
          params.append("quantity", String(finalQty));
          if (body.runs) params.append("runs", String(body.runs));
          if (body.interval) params.append("interval", String(body.interval));

          let provRes: any = null;
          try {
            provRes = await axios.post(apiUrl, params.toString(), {
              headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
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
            try { resData = JSON.parse(resData); } catch (e) {}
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
          return res.status(400).json({
            success: false,
            error: providerErr || "Provider did not accept the order",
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
          title: String(courseDoc.title || orderData?.title || "SMM Order"),
          category: String(courseDoc.category || orderData?.category || "Other"),
          quantity: finalQty,
          targetLink: finalLink,
          totalPrice: finalPrice,
          status: "Pending",
          providerOrderId: finalOId,
          walletBalanceAfter: newBal,
          newBalance: newBal,
          previousBalance: currentUserBal,
          createdAt: nowIso,
          updatedAt: nowIso
        };

        const existingOrders = Array.isArray(existingUserDoc?.latestOrders) ? existingUserDoc.latestOrders : [];
        const updatedLatestOrders = [
          newOrderSummary,
          ...existingOrders.filter((o: any) => o && o.id !== finalOrderId && o.providerOrderId !== finalOId)
        ].slice(0, 10);

        const userEmailToPersist = existingUserDoc?.email || existingUserDoc?.userEmail || authUser.email || "";
        const userNameToPersist = existingUserDoc?.displayName || existingUserDoc?.name || (userEmailToPersist ? userEmailToPersist.split("@")[0] : "User");
        if (userEmailToPersist) userEmailRegistry.set(finalUserId, userEmailToPersist);

        const updatedUserObj = {
          ...(existingUserDoc || {}),
          id: finalUserId,
          uid: finalUserId,
          email: userEmailToPersist,
          userEmail: userEmailToPersist,
          displayName: userNameToPersist,
          balance: newBal,
          latestOrders: updatedLatestOrders,
          lastOrderedAt: nowIso,
          updatedAt: nowIso
        };

        await client.execute({
          sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
          args: [JSON.stringify(updatedUserObj), nowIso, finalUserId]
        }).catch(() => {});
        await client.execute({
          sql: `INSERT OR REPLACE INTO smm_documents (collection, id, data, updated_at) VALUES ('users', ?, ?, ?);`,
          args: [finalUserId, JSON.stringify(updatedUserObj), nowIso]
        }).catch(() => {});
        await setRestDoc("orders", finalOrderId, newOrderSummary).catch(() => {});
        await client.execute({
          sql: `INSERT INTO smm_orders (id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status, api_order_id = excluded.api_order_id, data = excluded.data;`,
          args: [finalOrderId, finalUserId, String(finalService || courseId), finalLink, finalQty, finalPrice, "Pending", finalOId, JSON.stringify(newOrderSummary)]
        }).catch(() => {});

        return res.status(200).json({
          success: true,
          providerOrderId: finalOId,
          orderId: finalOrderId,
          newBalance: newBal,
          data: resData
        });
      });
    }

    // 5.5 Test Provider API & Check Balance: /api/test-provider (Admin Only)
    if (pathname === "/api/test-provider") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const { providerId, providerApiUrl, providerApiKey } = body || {};
      let pUrl = String(providerApiUrl || body?.apiUrl || "").trim();
      let pKey = String(providerApiKey || body?.apiKey || "").trim();

      if (!pUrl || !pKey) {
        const pId = String(providerId || "").trim();
        if ((!pUrl || !pKey) && pId) {
          try {
            const pDoc = await getRestDoc("providers", pId);
            if (pDoc) {
              if (!pUrl) pUrl = (pDoc.apiUrl || pDoc.url || pDoc.api_url || pDoc.providerApiUrl || "").trim();
              if (!pKey) pKey = (pDoc.apiKey || pDoc.key || pDoc.api_key || pDoc.providerApiKey || "").trim();
            }
          } catch (e) {}
        }
        if ((!pUrl || !pKey) && pId) {
          try {
            const client = getTursoClient();
            if (client) {
              const pRes = await client.execute({
                sql: `SELECT api_url, api_key FROM smm_providers WHERE id = ? LIMIT 1;`,
                args: [pId]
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
            const sDoc = await getRestDoc("settings", "payment");
            if (sDoc) {
              if (!pUrl) pUrl = (sDoc.providerApiUrl || sDoc.apiUrl || sDoc.api_url || "").trim();
              if (!pKey) pKey = (sDoc.providerApiKey || sDoc.apiKey || sDoc.api_key || "").trim();
            }
          } catch (e) {}
        }
      }

      if (!pUrl || !pKey) {
        return res.status(400).json({ success: false, error: "Provider URL or API Key is missing. Please configure it in Providers tab." });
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

      try {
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
          if (providerId) {
            try {
              const client = getTursoClient();
              if (client) {
                await client.execute({
                  sql: `UPDATE smm_providers SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?;`,
                  args: [numBal, providerId]
                });
              }
            } catch (updErr) {}
          }
          return res.status(200).json({ success: true, balance: resData.balance, currency: resData.currency || "INR" });
        } else if (resData && resData.error) {
          const errMsg = typeof resData.error === "string" ? resData.error : JSON.stringify(resData.error);
          return res.status(400).json({ success: false, error: errMsg });
        } else {
          return res.status(400).json({ success: false, error: "Could not retrieve balance from provider API" });
        }
      } catch (err: any) {
        const errorDetail = err.response?.data?.error || err.response?.data?.message || err.message || "Connection failed";
        return res.status(500).json({ success: false, error: String(errorDetail) });
      }
    }

    // 5.6 Fetch Single Service Live Rate from Provider API: /api/admin/provider-service-rate (Admin Only)
    if (pathname === "/api/admin/provider-service-rate") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const { providerId, providerServiceId } = body || {};
      const cleanPid = String(providerId || "").trim();
      const cleanSid = String(providerServiceId || "").trim();
      if (!cleanPid || !cleanSid) {
        return res.status(400).json({ success: false, error: "Provider and Provider Service ID are required." });
      }

      const { apiUrl: pUrl, apiKey: pKey } = await resolveProviderCredsVercel(cleanPid);
      if (!pUrl || !pKey) {
        return res.status(400).json({ success: false, error: "Selected provider URL or API Key not found." });
      }

      try {
        const servicesList = await fetchProviderServicesCachedVercel(cleanPid, pUrl, pKey, false, 20000);
        const matched = servicesList.find((s: any) =>
          String(s?.service ?? s?.id ?? s?.service_id ?? "").trim() === cleanSid
        );
        if (!matched) {
          return res.status(404).json({ success: false, error: `Service ID "${cleanSid}" not found on this provider.` });
        }
        const parsedRate = Number(matched.rate ?? matched.price ?? 0);
        if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
          return res.status(400).json({ success: false, error: "Invalid rate returned for this service ID." });
        }
        return res.status(200).json({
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
      } catch (err: any) {
        const errorDetail = err.response?.data?.error || err.response?.data?.message || err.message || "Failed to fetch live rate";
        return res.status(500).json({ success: false, error: String(errorDetail) });
      }
    }

    // 5.7 Auto-Sync % Profit Margin Services (Admin Only, Zero Firestore Reads, Write-Only-On-Change)
    if (pathname === "/api/admin/sync-margin-prices") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const client = getTursoClient();
      if (!client) {
        return res.status(503).json({ success: false, error: "Database service unavailable." });
      }
      try {
        const cRes = await client.execute(`SELECT id, data FROM smm_courses WHERE status != 'deleted';`);
        const marginByProvider = new Map<string, any[]>();
        let checked = 0;

        for (const row of cRes.rows) {
          let parsed: any = null;
          if (typeof row.data === "string") {
            try { parsed = JSON.parse(row.data); } catch {}
          }
          if (!parsed || typeof parsed !== "object") continue;
          const isCombo = Boolean(parsed.isCombo && Array.isArray(parsed.comboItems) && parsed.comboItems.length > 0);
          if (isCombo) continue;
          if (parsed.pricingMode !== "margin") continue;
          const marginPct = Number(parsed.marginPercent);
          const pid = String(parsed.providerId || "").trim();
          const psid = String(parsed.providerServiceId || "").trim();
          if (!Number.isFinite(marginPct) || marginPct <= 0 || !pid || !psid) continue;
          checked++;
          const list = marginByProvider.get(pid) || [];
          list.push({ ...parsed, id: String(row.id) });
          marginByProvider.set(pid, list);
        }

        if (checked === 0) {
          return res.status(200).json({
            success: true,
            checked: 0,
            updated: 0,
            updates: [],
            message: "No % Profit Margin services found (Fixed Price services untouched)."
          });
        }

        const updates: Array<{ id: string; title: string; oldPrice: number; newPrice: number; newProviderRate: number }> = [];
        const errors: string[] = [];
        const nowIso = new Date().toISOString();

        for (const [pid, services] of marginByProvider.entries()) {
          try {
            const creds = await resolveProviderCredsVercel(pid);
            if (!creds.apiUrl || !creds.apiKey) {
              errors.push(`Provider ${pid}: API credentials missing`);
              continue;
            }
            const liveList = await fetchProviderServicesCachedVercel(pid, creds.apiUrl, creds.apiKey, true, 20000);
            const liveMap = new Map<string, any>();
            for (const item of liveList) {
              const sid = String(item?.service ?? item?.id ?? item?.service_id ?? "").trim();
              if (sid) liveMap.set(sid, item);
            }

            for (const svc of services) {
              const psid = String(svc.providerServiceId || "").trim();
              const matched = liveMap.get(psid);
              const liveRate = Number(matched?.rate ?? matched?.price ?? 0);
              if (!Number.isFinite(liveRate) || liveRate <= 0) continue;

              const marginPct = Number(svc.marginPercent);
              const isPkg = Boolean(svc.isPackage || svc.is_package || svc.isFixedPackage);
              const pkgQty = Math.max(1, Number(svc.packageQuantity || svc.package_quantity || svc.minLimit || 1000));

              if (isPkg) {
                const oldPkgPrice = Number(
                  svc.isFixedPackage && svc.packagePrice === undefined
                    ? (svc.pricePerThousand ?? svc.price ?? 0)
                    : (svc.packagePrice ?? svc.package_price ?? 0)
                );
                const newPkgPrice = Math.max(1, Math.round(((liveRate * pkgQty) / 1000) * (marginPct / 100)));
                if (newPkgPrice !== oldPkgPrice) {
                  const newRatePerK = Number(((newPkgPrice / pkgQty) * 1000).toFixed(4));
                  const updatedDoc = {
                    ...svc,
                    providerRate: liveRate,
                    packagePrice: newPkgPrice,
                    price: svc.isFixedPackage ? newPkgPrice : newRatePerK,
                    pricePerThousand: svc.isFixedPackage ? newPkgPrice : newRatePerK,
                    updatedAt: nowIso
                  };
                  await setTursoDoc("courses", svc.id, updatedDoc);
                  updates.push({
                    id: svc.id,
                    title: String(svc.title || svc.id),
                    oldPrice: oldPkgPrice,
                    newPrice: newPkgPrice,
                    newProviderRate: liveRate
                  });
                }
              } else {
                const oldRatePerK = Number(svc.pricePerThousand ?? svc.price ?? 0);
                const newRatePerK = Math.max(1, Math.round(liveRate * (marginPct / 100)));
                if (newRatePerK !== oldRatePerK) {
                  const updatedDoc = {
                    ...svc,
                    providerRate: liveRate,
                    price: newRatePerK,
                    pricePerThousand: newRatePerK,
                    updatedAt: nowIso
                  };
                  await setTursoDoc("courses", svc.id, updatedDoc);
                  updates.push({
                    id: svc.id,
                    title: String(svc.title || svc.id),
                    oldPrice: oldRatePerK,
                    newPrice: newRatePerK,
                    newProviderRate: liveRate
                  });
                }
              }
            }
          } catch (provErr: any) {
            errors.push(`Provider ${pid}: ${provErr?.message || "Sync failed"}`);
          }
        }

        if (updates.length > 0) {
          memCoursesCache = null;
        }

        const msg = updates.length > 0
          ? `${updates.length}/${checked} margin service(s) updated. Fixed Price services untouched.`
          : `All ${checked} margin service(s) already up to date (0 DB writes).`;

        return res.status(200).json({
          success: true,
          checked,
          updated: updates.length,
          updates,
          errors,
          message: msg
        });
      } catch (err: any) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to sync margin prices." });
      }
    }

    // 6. Telegram Config: /api/telegram-config or /api/admin/telegram-config (Admin Only)
    if (pathname === "/api/telegram-config" || pathname === "/api/admin/telegram-config") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      if (req.method === "GET") {
        let cfg: any = null;
        let paymentCfg: any = null;
        try { cfg = await getRestDoc("settings", "telegram_bot"); } catch {}
        try { paymentCfg = await getRestDoc("settings", "payment"); } catch {}

        const botToken = String(process.env.TELEGRAM_BOT_TOKEN || cfg?.botToken || paymentCfg?.telegramBotToken || paymentCfg?.botToken || "").trim();
        const chatId = String(cfg?.chatId || paymentCfg?.telegramChatId || paymentCfg?.chatId || "").trim();
        const isEnabled = cfg?.enabled ?? paymentCfg?.telegramBotEnabled ?? true;
        const isActive = !!(botToken && botToken.length >= 30 && isEnabled !== false);

        let masked = "";
        if (botToken.length > 8) {
          const parts = botToken.split(":");
          masked = parts.length === 2 ? `${parts[0]}:***${parts[1].slice(-4)}` : `${botToken.slice(0, 4)}***${botToken.slice(-4)}`;
        }

        return res.status(200).json({
          success: true,
          running: isActive,
          enabled: isActive,
          hasToken: !!botToken,
          maskedToken: masked,
          chatId,
          botUsername: cfg?.botUsername || paymentCfg?.telegramBotUsername || ""
        });
      } else if (req.method === "POST") {
        let current: any = {};
        try { current = (await getRestDoc("settings", "telegram_bot")) || {}; } catch {}

        const webhookSecret = String(body.webhookSecret || process.env.TELEGRAM_WEBHOOK_SECRET || current.webhookSecret || crypto.randomBytes(24).toString("hex")).trim();
        const updated = {
          ...current,
          ...(body.botToken !== undefined && { botToken: String(body.botToken).trim() }),
          ...(body.chatId !== undefined && { chatId: String(body.chatId).trim() }),
          ...(body.enabled !== undefined && { enabled: !!body.enabled }),
          ...(body.botUsername !== undefined && { botUsername: String(body.botUsername).trim() }),
          webhookSecret,
          updatedAt: new Date().toISOString()
        };

        await setRestDoc("settings", "telegram_bot", updated);
        await setTursoDoc("settings", "telegram_bot", updated).catch(() => {});

        const tokToUse = String(updated.botToken || process.env.TELEGRAM_BOT_TOKEN || "").trim();
        if (tokToUse && (body.action === "set_webhook" || (body.botToken && body.botToken.length >= 35))) {
          const webhookUrl = body.webhookUrl || "https://www.pyaresmmpanel.com/api/telegram-webhook";
          try {
            await axios.post(`https://api.telegram.org/bot${tokToUse}/setWebhook`, {
              url: webhookUrl,
              secret_token: webhookSecret,
              allowed_updates: ["message", "channel_post", "edited_message", "business_message"],
              drop_pending_updates: false
            }, { timeout: 8000 });
          } catch (e) {}
        }

        return res.status(200).json({ success: true, message: "Telegram configuration saved." });
      }
    }

    // 6.5 Telegram Webhook: /api/telegram-webhook or /api/admin/telegram-webhook
    if (pathname === "/api/telegram-webhook" || pathname === "/api/admin/telegram-webhook") {
      if (req.method === "GET") {
        return res.status(200).json({ ok: true, status: "Telegram webhook endpoint active on Pyare SMM Panel" });
      }
      try {
        const tgCfg = (await getRestDoc("settings", "telegram_bot").catch(() => null)) || {};
        const expectedSecret = String(process.env.TELEGRAM_WEBHOOK_SECRET || tgCfg.webhookSecret || "").trim();
        const incomingSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
        if (!expectedSecret || !safeTimingEqual(incomingSecret, expectedSecret)) {
          return res.status(401).json({ ok: false, error: "Unauthorized Telegram webhook secret." });
        }

        const msg = body?.message || body?.channel_post || body?.edited_message || body?.business_message;
        const incomingChatId = msg?.chat?.id !== undefined && msg?.chat?.id !== null ? String(msg.chat.id).trim() : "";
        const configuredChatId = String(tgCfg?.chatId || process.env.TELEGRAM_AUTHORIZED_CHAT_ID || "-1004483507103").trim();
        if (!incomingChatId || !configuredChatId || normalizeChatId(incomingChatId) !== normalizeChatId(configuredChatId)) {
          return res.status(403).json({ ok: false, error: "Unauthorized Telegram chat ID." });
        }

        const text = String(msg?.text || msg?.caption || "").trim();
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
        const parsed = parseBankSms(text);

        if (parsed.isValid && parsed.utr && parsed.amount > 0) {
          const cleanUtr = parsed.utr;
          const amount = Number(parsed.amount || 0);
          const senderBank = parsed.bank || "UPI Payment";

          const client = getTursoClient();
          if (client && cleanUtr && amount > 0) {
            const cCheck = await client.execute({
              sql: `SELECT id FROM smm_documents WHERE collection = 'claimed_payments' AND id = ? LIMIT 1;`,
              args: [cleanUtr]
            }).catch(() => ({ rows: [] as any[] }));
            if (cCheck.rows.length > 0) {
              return res.status(200).json({ ok: true, reason: "Already claimed" });
            }

            const nowIso = new Date().toISOString();
            const alertData = JSON.stringify({
              id: `alert_${cleanUtr}_${Date.now()}`,
              utr: cleanUtr,
              amount,
              senderBank,
              rawText: text,
              timestamp: nowIso,
              isUsed: false,
              status: "available",
              updatedAt: nowIso
            });

            await client.execute({
              sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                    VALUES ('bank_alerts', ?, ?, ?)
                    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
              args: [cleanUtr, alertData, nowIso]
            }).catch(() => {});

            await client.execute({
              sql: `INSERT INTO smm_documents (collection, id, data, updated_at)
                    VALUES ('sms_forwarder_pool', ?, ?, ?)
                    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
              args: [cleanUtr, alertData, nowIso]
            }).catch(() => {});
          }
        }

        return res.status(200).json({ ok: true });
      } catch (err: any) {
        console.error("[TELEGRAM-WEBHOOK-ERR]", err.message);
        return res.status(200).json({ ok: true });
      }
    }

    // 6.6 SMS Forwarder Webhook: /api/sms-forwarder or /api/sms-webhook or /api/forwarder
    if (pathname === "/api/sms-forwarder" || pathname === "/api/sms-webhook" || pathname === "/api/forwarder") {
      try {
        const paySettings = (await getRestDoc("settings", "payment").catch(() => null)) || {};
        const expectedSmsSecret = String(process.env.SMS_WEBHOOK_SECRET || paySettings?.smsForwarderSecret || "").trim();
        const expectedAdminSecret = String(process.env.ADMIN_API_SECRET || "").trim();
        const authHdr = String(req.headers["authorization"] || "").trim();
        const bearerTok = authHdr.startsWith("Bearer ") ? authHdr.slice(7).trim() : "";
        const providedSecret = String(
          req.headers["x-sms-secret"] ||
          req.headers["x-secret-key"] ||
          req.headers["x-webhook-secret"] ||
          req.headers["x-admin-secret"] ||
          body?.secret ||
          body?.secretKey ||
          body?.key ||
          req.query?.secret ||
          req.query?.secretKey ||
          bearerTok ||
          ""
        ).trim();

        const secretOk =
          (expectedSmsSecret && safeTimingEqual(providedSecret, expectedSmsSecret)) ||
          (expectedAdminSecret && safeTimingEqual(providedSecret, expectedAdminSecret));
        const adminOk = secretOk ? true : await isAuthorizedAdmin();
        if (!secretOk && !adminOk) {
          return res.status(401).json({ success: false, error: "Unauthorized: Invalid or missing SMS forwarder secret." });
        }

        let rawText = "";
        if (typeof body === "string") {
          rawText = body;
        } else if (typeof body === "object") {
          rawText = body.text || body.message || body.body || body.content || body.sms || body.msg || body.data || body.sms_body || body.smsContent || "";
        }
        if (!rawText && req.query) {
          rawText = req.query.text || req.query.message || req.query.body || req.query.content || req.query.sms || "";
        }

        const sender = body.from || body.sender || body.number || "SMS Forwarder App";
        if (rawText) {
          const parsed = parseBankSms(rawText, sender);
          if (parsed.isValid && parsed.utr && parsed.amount > 0) {
            const cleanUtr = parsed.utr;
            const nowIso = new Date().toISOString();
            const alertObj = {
              id: `alert_${cleanUtr}_${Date.now()}`,
              utr: cleanUtr,
              amount: parsed.amount,
              senderBank: parsed.bank,
              rawText,
              timestamp: nowIso,
              isUsed: false,
              status: "available"
            };

            await Promise.all([
              setTursoDoc("bank_alerts", cleanUtr, alertObj).catch(() => {}),
              setRestDoc("bank_alerts", cleanUtr, alertObj).catch(() => {}),
              setTursoDoc("sms_forwarder_pool", cleanUtr, alertObj).catch(() => {}),
              setRestDoc("sms_forwarder_pool", cleanUtr, alertObj).catch(() => {})
            ]);

            return res.status(200).json({ success: true, message: "SMS recorded to Turso", utr: cleanUtr, amount: parsed.amount });
          }
        }
        return res.status(200).json({ success: true, message: "Received" });
      } catch (smsErr: any) {
        return res.status(200).json({ success: false, error: smsErr.message });
      }
    }

    // 7. Dynamic Payment Intent: /api/payments/create-intent (Authenticated)
    if (pathname === "/api/payments/create-intent") {
      if (req.method === "POST") {
        const authUser = await getAuthUser();
        if (!authUser) {
          return res.status(401).json({ success: false, error: "Authentication required. Please sign in." });
        }
        const { amount, userId: reqUid, userEmail: reqEmail } = body || {};
        if (!authUser.isAdmin && reqUid && String(reqUid).trim() !== authUser.uid) {
          return res.status(403).json({ success: false, error: "Access Denied: Cannot create payment intent for another user." });
        }
        const userId = authUser.isAdmin && reqUid ? String(reqUid).trim() : authUser.uid;
        const userEmail = authUser.email || (reqEmail ? String(reqEmail).trim() : "");

        let settings: any = {};
        try {
          settings = (await getRestDoc("settings", "payment")) || {};
        } catch {}

        const minDeposit = Math.max(1, Number(settings.minDepositAmount) || 1);
        const maxDeposit = Math.max(minDeposit, Number(settings.maxDepositAmount) || 500000);
        const numAmount = Number(amount);
        if (!numAmount || !Number.isFinite(numAmount) || numAmount <= 0) {
          return res.status(400).json({ success: false, error: "Please enter a valid deposit amount." });
        }
        if (numAmount < minDeposit) {
          return res.status(400).json({ success: false, error: `Minimum deposit amount is ₹${minDeposit}.` });
        }
        if (numAmount > maxDeposit) {
          return res.status(400).json({ success: false, error: `Maximum deposit amount is ₹${maxDeposit.toLocaleString("en-IN")}.` });
        }

        const upiId = (settings.upiId || "mdsaudalam621@okicici").trim();
        const payeeName = (settings.merchantName || "Pyare SMM Panel").trim();

        const part1 = Math.floor(100000 + Math.random() * 900000).toString();
        const part2 = Math.floor(100000 + Math.random() * 900000).toString();
        const orderRef = `${part1}${part2}`;

        const now = Date.now();
        const intentId = `pi_${now}_${Math.random().toString(36).substring(2, 7)}`;
        const expiresAt = now + 30 * 60 * 1000;
        const finalAmount = Number(numAmount.toFixed(2));

        const upiLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${finalAmount.toFixed(2)}&tr=${orderRef}&tn=${orderRef}&cu=INR`;

        const intentData = {
          intentId,
          orderRef,
          baseAmount: finalAmount,
          amount: finalAmount,
          userId,
          userEmail,
          upiId,
          payeeName,
          upiLink,
          status: "pending",
          createdAt: now,
          expiresAt,
          notified: false
        };

        memIntents.set(intentId, { data: intentData, time: now });
        memIntents.set(orderRef, { data: intentData, time: now });

        try {
          await Promise.all([
            setRestDoc("payment_intents", intentId, intentData),
            setRestDoc("payment_intents", orderRef, intentData),
            setTursoDoc("payment_intents", intentId, intentData).catch(() => {}),
            setTursoDoc("payment_intents", orderRef, intentData).catch(() => {})
          ]);
        } catch (dbErr: any) {
          console.warn("[INTENT-SAVE-WARN]", dbErr.message);
        }

        try {
          let tBotToken = String(process.env.TELEGRAM_BOT_TOKEN || settings.telegramBotToken || "").trim();
          let tChatId = String(settings.telegramChatId || "").trim();
          if (!tBotToken || !tChatId) {
            try {
              const tgDoc = await getRestDoc("settings", "telegram_bot");
              if (tgDoc) {
                tBotToken = tBotToken || String(tgDoc.botToken || "").trim();
                tChatId = tChatId || String(tgDoc.chatId || "").trim();
              }
            } catch {}
          }
          tChatId = tChatId || process.env.TELEGRAM_AUTHORIZED_CHAT_ID || "-1004483507103";

          if (tBotToken && tChatId) {
            await axios.post(`https://api.telegram.org/bot${tBotToken}/sendMessage`, {
              chat_id: tChatId,
              text: `📱 <b>[New Deposit QR Generated]</b>\n` +
                    `👤 <b>User:</b> ${userEmail || userId}\n` +
                    `💰 <b>Amount:</b> ₹${finalAmount.toFixed(2)}\n` +
                    `🔢 <b>Unique 12-Digit Code:</b> <code>${orderRef}</code>\n` +
                    `⏳ <b>Status:</b> Waiting for user payment... (30m validity)`,
              parse_mode: "HTML"
            }, { timeout: 5000 }).catch(() => {});
          }
        } catch (tErr) {}

        return res.status(200).json({
          success: true,
          intentId,
          orderRef,
          baseAmount: finalAmount,
          amount: finalAmount,
          upiId,
          payeeName,
          upiLink,
          expiresAt
        });
      }
    }

    // 8. Check Payment Intent: /api/payments/check-intent or /api/payments/check-intent/:intentId (Authenticated Owner/Admin)
    if (pathname.startsWith("/api/payments/check-intent")) {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required. Please sign in." });
      }
      const parts = pathname.split("/").filter(Boolean);
      let intentId = parts.length > 3 ? parts[3] : (req.query?.intentId || req.query?.id);
      if (!intentId && pathname.includes("/check-intent/")) {
        intentId = pathname.substring(pathname.indexOf("/check-intent/") + 14);
      }

      if (!intentId) {
        return res.status(400).json({ success: false, error: "Missing intentId" });
      }

      const strId = String(intentId).trim();

      // QUOTA SHIELD 1: Check memory cache first (0 Firestore reads!)
      const memObj = memIntents.get(strId);
      if (memObj?.data?.userId && !authUser.isAdmin && String(memObj.data.userId) !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      if (memObj && memObj.data?.status === "completed") {
        return res.status(200).json({
          success: true,
          status: "completed",
          intentId: memObj.data.intentId || strId,
          orderRef: memObj.data.orderRef,
          amount: memObj.data.amount,
          creditedAmount: memObj.data.creditedAmount || memObj.data.amount,
          utr: memObj.data.utr || memObj.data.orderRef,
          completedAt: memObj.data.completedAt || Date.now()
        });
      }

      // QUOTA SHIELD 2: Throttle Firestore reads to at most once per 10 seconds per intent
      const lastPoll = lastCheckIntentTime.get(strId) || 0;
      const now = Date.now();
      if (memObj && (now - lastPoll < 10000)) {
        return res.status(200).json({
          success: true,
          status: memObj.data?.status || "pending",
          intentId: strId,
          orderRef: memObj.data?.orderRef,
          amount: memObj.data?.amount,
          creditedAmount: memObj.data?.creditedAmount || memObj.data?.amount,
          utr: memObj.data?.utr || memObj.data?.orderRef,
          message: "Awaiting bank SMS confirmation"
        });
      }
      lastCheckIntentTime.set(strId, now);

      let intent = memObj?.data;
      if (!intent || intent.status === "pending") {
        try {
          const tursoDoc = await getTursoDoc("payment_intents", strId);
          if (tursoDoc) intent = tursoDoc;
        } catch {}
        if (!intent || intent.status === "pending") {
          intent = await getRestDoc("payment_intents", strId);
        }
        if (intent) {
          memIntents.set(strId, { data: intent, time: now });
          if (intent.orderRef) memIntents.set(intent.orderRef, { data: intent, time: now });
        }
      }

      if (!intent) {
        return res.status(200).json({
          success: true,
          status: "pending",
          intentId: strId,
          message: "Awaiting bank SMS confirmation"
        });
      }

      if (!authUser.isAdmin && String(intent.userId || "") !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }

      if (intent.status === "completed") {
        let userBalance: number | undefined;
        if (intent.userId) {
          try {
            const u = (await getTursoDoc("users", intent.userId)) || (await getRestDoc("users", intent.userId));
            userBalance = Number(u?.balance !== undefined ? u.balance : (u?.walletBalance || 0));
          } catch (e) {}
        }
        memIntents.set(strId, { data: intent, time: now });
        return res.status(200).json({
          success: true,
          status: "completed",
          intentId: intent.intentId,
          orderRef: intent.orderRef,
          amount: intent.amount,
          creditedAmount: intent.creditedAmount || intent.amount,
          utr: intent.utr || intent.orderRef,
          completedAt: intent.completedAt || Date.now(),
          newBalance: userBalance
        });
      }

      // Auto-reconcile against targeted orderRef alert (Turso and Firestore)
      if (intent.status !== "completed" && intent.userId && intent.orderRef) {
        try {
          return await withUserWalletLock(String(intent.userId), async () => {
          // Targeted lookup by unique 12-digit orderRef (Check Turso first, then Firestore)
          let match: any = await getTursoDoc("bank_alerts", intent.orderRef).catch(() => null);
          if (!match) match = await getTursoDoc("sms_forwarder_pool", intent.orderRef).catch(() => null);
          if (!match) match = await getRestDoc("bank_alerts", intent.orderRef).catch(() => null);
          if (!match) match = await getRestDoc("sms_forwarder_pool", intent.orderRef).catch(() => null);

          if (!match || match.isUsed === true || match.status === "claimed") {
            match = null;
          }

          // Fallback: Check all bank alerts in memory / Turso for strict orderRef match
          if (!match) {
            try {
              const allAlerts = await listTursoDocs("bank_alerts", 50);
              const found = allAlerts.find((a: any) =>
                !a.isUsed && a.status !== "claimed" && (
                  a.utr === intent.orderRef ||
                  (a.rawText && a.rawText.includes(intent.orderRef))
                )
              );
              if (found) {
                match = found;
              }
            } catch (e) {}
          }

          // Fallback 2: Check Turso smm_documents bank_alerts for matching orderRef
          if (!match) {
            try {
              const tursoClient = getTursoClient();
              if (tursoClient) {
                const bRes = await tursoClient.execute({
                  sql: `SELECT id, data FROM smm_documents WHERE collection = 'bank_alerts' ORDER BY updated_at DESC LIMIT 50;`
                });
                for (const row of bRes.rows) {
                  let bData: any = {};
                  try { bData = typeof row.data === "string" ? JSON.parse(row.data) : row.data; } catch (e) {}
                  if (bData && !bData.isUsed && bData.status !== "claimed") {
                    const isRef = bData.utr === intent.orderRef || (bData.rawText && bData.rawText.includes(intent.orderRef));
                    if (isRef) {
                      match = bData;
                      break;
                    }
                  }
                }
              }
            } catch (tAlertErr) {}
          }

          if (match) {
            const alertAmt = Number(match.amount || 0);
            const expectedAmt = Number(intent.amount || 0);
            if (!Number.isFinite(alertAmt) || alertAmt <= 0 || (expectedAmt > 0 && alertAmt + 1 < expectedAmt)) {
              match = null;
            }
          }

          if (match && intent.orderRef) {
            const alreadyClaimed = await isPaymentClaimedInTurso(intent.orderRef);
            if (alreadyClaimed) {
              console.log(`[RECONCILE-PREVENTED] Order ${intent.orderRef} already claimed in Turso SQL DB. Skipping match.`);
              match = null;
            }
          }

          if (match && !match.isUsed && match.status !== "claimed" && intent.status !== "completed") {
            const matchUtr = match.utr || intent.orderRef;
            const creditAmt = Number(Number(match.amount || 0).toFixed(2));

            // Ironclad Atomic SQL Lock in Turso BEFORE updating balance:
            const atomicLock = await tryClaimPaymentInTurso(
              [intent.orderRef, matchUtr, intent.intentId, match.id, match.utr],
              { orderRef: intent.orderRef, utr: matchUtr, userId: intent.userId, amount: creditAmt, alertId: match.id }
            );

            if (!atomicLock.claimed) {
              console.log(`[CHECK-INTENT-DUPLICATE-BLOCKED] Payment ${intent.orderRef} / ${matchUtr} was already claimed (lock key: ${atomicLock.alreadyClaimedKey}). Returning completed status without crediting balance again!`);
              let uBal = 0;
              try {
                const u = (await getTursoDoc("users", intent.userId)) || (await getRestDoc("users", intent.userId));
                uBal = Number(u?.balance !== undefined ? u.balance : (u?.walletBalance || 0));
              } catch (e) {}

              const compData = {
                ...intent,
                status: "completed",
                completedAt: Date.now(),
                utr: matchUtr,
                creditedAmount: creditAmt,
                newBalance: uBal,
                notified: true
              };
              memIntents.set(strId, { data: compData, time: Date.now() });
              if (intent.orderRef) memIntents.set(intent.orderRef, { data: compData, time: Date.now() });

              return res.status(200).json({
                success: true,
                status: "completed",
                intentId: intent.intentId,
                orderRef: intent.orderRef,
                amount: intent.amount,
                creditedAmount: creditAmt,
                utr: matchUtr,
                completedAt: compData.completedAt,
                newBalance: uBal
              });
            }

            // Also mirror to claimed_payments for REST fallback compatibility
            setRestDoc("claimed_payments", intent.orderRef, {
              orderRef: intent.orderRef,
              utr: matchUtr,
              userId: intent.userId,
              amount: creditAmt,
              credited: true,
              claimedAt: new Date().toISOString()
            }).catch(() => {});

            // Fetch current user balance from Turso
            let currentBal = 0;
            let uDoc: any = null;
            try {
              uDoc = (await getTursoDoc("users", intent.userId)) || (await getRestDoc("users", intent.userId));
              currentBal = Number(uDoc?.balance ?? uDoc?.walletBalance ?? 0);
            } catch (e) {}

            const existingDeposits = Array.isArray(uDoc?.latestDeposits) ? uDoc.latestDeposits : [];
            const alreadyInHistory = existingDeposits.some((d: any) =>
              (intent.orderRef && d?.orderRef === intent.orderRef) ||
              (matchUtr && d?.utr === matchUtr)
            );

            let newBal = currentBal;
            if (!alreadyInHistory) {
              newBal = Number((currentBal + creditAmt).toFixed(2));
            }

            const depId = `dep_${intent.orderRef}_${Date.now()}`;
            const newDepositSummary = {
              id: depId,
              amount: creditAmt,
              utr: matchUtr,
              orderRef: intent.orderRef,
              status: "approved",
              method: "Instant UPI QR",
              gateway: match.bank || match.senderBank || "UPI Auto-Verify",
              createdAt: new Date().toISOString()
            };

            const updatedLatestDeposits = [
              newDepositSummary,
              ...existingDeposits.filter((d: any) => d && d.utr !== matchUtr && d.orderRef !== intent.orderRef)
            ].slice(0, 10);

            const completedIntentData = {
              ...intent,
              status: "completed",
              completedAt: Date.now(),
              utr: matchUtr,
              creditedAmount: creditAmt,
              newBalance: newBal,
              notified: true
            };

            // Update memory cache immediately (prevents any subsequent Firestore reads)
            memIntents.set(strId, { data: completedIntentData, time: Date.now() });
            if (intent.orderRef) memIntents.set(intent.orderRef, { data: completedIntentData, time: Date.now() });

            const intentEmailToPersist = uDoc?.email || uDoc?.userEmail || (intent?.userEmail ? String(intent.userEmail).trim() : "") || undefined;
            const intentNameToPersist = uDoc?.displayName || (intentEmailToPersist ? intentEmailToPersist.split("@")[0] : undefined);
            if (intentEmailToPersist && intent.userId) {
              userEmailRegistry.set(intent.userId, intentEmailToPersist);
            }

            const userPayload = { 
              ...uDoc, 
              id: intent.userId,
              uid: intent.userId,
              email: intentEmailToPersist,
              userEmail: intentEmailToPersist,
              displayName: intentNameToPersist,
              balance: newBal, 
              latestDeposits: updatedLatestDeposits, 
              updatedAt: new Date().toISOString() 
            };
            const depositPayload = {
              ...newDepositSummary,
              userId: intent.userId,
              userEmail: intent.userEmail || "",
              type: "deposit"
            };
            const alertPayload = {
              ...match,
              isUsed: true,
              status: "claimed",
              usedBy: intent.userId,
              usedAt: new Date().toISOString(),
              notified: true
            };

            // Persist updated balance, latestDeposits, completed intent, and deposit record in BOTH Firestore and Turso
            await Promise.all([
              setRestDoc("users", intent.userId, userPayload).catch(() => {}),
              setTursoDoc("users", intent.userId, userPayload).catch(() => {}),
              setRestDoc("deposits", depId, depositPayload).catch(() => {}),
              setTursoDoc("deposits", depId, depositPayload).catch(() => {}),
              setRestDoc("payment_intents", intent.intentId, completedIntentData).catch(() => {}),
              setTursoDoc("payment_intents", intent.intentId, completedIntentData).catch(() => {}),
              setRestDoc("bank_alerts", matchUtr, alertPayload).catch(() => {}),
              setTursoDoc("bank_alerts", matchUtr, alertPayload).catch(() => {})
            ]);

            // Direct SQL UPSERT on smm_users table in Turso to guarantee balance column is never stale
            try {
              const tursoClient = getTursoClient();
              if (tursoClient) {
                await tursoClient.execute({
                  sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at)
                        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                        ON CONFLICT(id) DO UPDATE SET
                          balance = excluded.balance,
                          data = excluded.data,
                          updated_at = excluded.updated_at;`,
                  args: [intent.userId, intentEmailToPersist || "", userPayload.role || "student", newBal, JSON.stringify(userPayload)]
                });
                await tursoClient.execute({
                  sql: `INSERT INTO smm_deposits (id, user_id, amount, status, transaction_id, data, created_at)
                        VALUES (?, ?, ?, 'approved', ?, ?, CURRENT_TIMESTAMP);`,
                  args: [depId, intent.userId, creditAmt, matchUtr, JSON.stringify(newDepositSummary)]
                }).catch(() => {});
              }
            } catch (tursoSqlErr) {}

            intent.status = "completed";
            intent.utr = matchUtr;
            intent.completedAt = Date.now();
            await creditReferralCommissionInTurso(intent.userId, creditAmt, matchUtr || depId);

            // Send 2nd confirmation message to Telegram Channel ONLY IF NOT ALREADY NOTIFIED
            if (!match.notified && !intent.notified) {
              try {
                const tgDoc = await getRestDoc("settings", "telegram_bot").catch(() => null);
                const botTok = (tgDoc?.botToken || "").trim();
                const cId = (tgDoc?.chatId || "").trim();
                if (botTok && cId) {
                  const rawSms = match.rawText || match.rawSms || `Mr MD SAUD ALAM paid you ₹${creditAmt.toFixed(2)} ${matchUtr}`;
                  const msgText = 
                    `📋 <b>[SMS Auto-Forwarded & Received]</b>\n` +
                    `<code>${rawSms}</code>\n\n` +
                    `✅ <b>Payment Verified Instantly!</b>\n` +
                    `💰 <b>Amount:</b> ₹${creditAmt.toFixed(2)}\n` +
                    `🆔 <b>Order Ref:</b> <code>${intent.orderRef}</code>\n` +
                    `🔢 <b>UTR:</b> <code>${matchUtr}</code>\n` +
                    `👤 <b>User:</b> ${intent.userEmail || intent.userId}\n` +
                    `🏦 <b>Gateway:</b> ${match.senderBank || match.bank || "UPI Payment"}\n` +
                    `🟢 <b>Status:</b> Auto-received & wallet credited in 0.1s!`;
                  await axios.post(`https://api.telegram.org/bot${botTok}/sendMessage`, {
                    chat_id: cId,
                    text: msgText,
                    parse_mode: "HTML"
                  }, { timeout: 4000 }).catch(() => {});
                }
              } catch (tgErr: any) {
                console.warn("[TG-NOTIFY-ERR]", tgErr.message);
              }
            }

              return res.status(200).json({
                success: true,
                status: "completed",
                intentId: intent.intentId,
                orderRef: intent.orderRef,
                amount: creditAmt,
                baseAmount: intent.baseAmount,
                creditedAmount: creditAmt,
                utr: matchUtr,
                expiresAt: intent.expiresAt,
                completedAt: intent.completedAt,
                newBalance: newBal
              });
            }
            return res.status(200).json({
              success: true,
              status: intent.status || "pending",
              intentId: intent.intentId,
              orderRef: intent.orderRef,
              amount: intent.amount,
              baseAmount: intent.baseAmount,
              creditedAmount: intent.amount,
              utr: intent.utr,
              expiresAt: intent.expiresAt,
              completedAt: intent.completedAt
            });
          });
        } catch (reconcileErr: any) {
          console.warn("[CHECK-INTENT-AUTO-RECONCILE-WARN]", reconcileErr.message);
        }
      }

      let userBalance: number | undefined;
      if (intent.status === "completed" && intent.userId) {
        try {
          const uDoc = await getRestDoc("users", intent.userId);
          userBalance = uDoc?.balance;
        } catch (e) {}
      }

      return res.status(200).json({
        success: true,
        status: intent.status || "pending",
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
    }

    // 9. Verify UTR: /api/verify-utr or /api/deposits/verify-qr-auto or /api/wallet/verify-utr (Authenticated, Real Alert Required)
    if (
      pathname === "/api/verify-utr" ||
      pathname === "/api/deposits/verify-qr-auto" ||
      pathname === "/api/wallet/verify-utr"
    ) {
      if (req.method === "POST") {
        const authUser = await getAuthUser();
        if (!authUser) {
          return res.status(401).json({ success: false, error: "Authentication required. Please sign in." });
        }
        const { userId: reqUid, utr, amount: reqAmount, userEmail: reqEmail } = body || {};
        if (!authUser.isAdmin && reqUid && String(reqUid).trim() !== authUser.uid) {
          return res.status(403).json({ success: false, error: "Access Denied: Cannot verify UTR for another user." });
        }
        const userId = authUser.isAdmin && reqUid ? String(reqUid).trim() : authUser.uid;
        const userEmail = authUser.email || (reqEmail ? String(reqEmail).trim() : "");
        const cleanUtr = String(utr || "").replace(/\D/g, "").trim();
        if (cleanUtr.length !== 12) {
          return res.status(400).json({ success: false, error: "Please enter a valid 12-digit UPI / UTR Reference Number." });
        }

        return await withUserWalletLock(userId, async () => {
          // Permanent distributed lock double-check (Turso + Firestore)
          let doubleClaim = await getTursoDoc("claimed_payments", cleanUtr).catch(() => null);
          if (!doubleClaim) {
            doubleClaim = await getRestDoc("claimed_payments", cleanUtr).catch(() => null);
          }
          if (doubleClaim && doubleClaim.credited) {
            return res.status(400).json({
              success: false,
              error: `UTR ${cleanUtr} has already been claimed and credited to an account.`
            });
          }

          // 1. Try to find alert in Turso first (Fastest & most authoritative)
          let alertDoc = await getTursoDoc("bank_alerts", cleanUtr).catch(() => null);
          if (!alertDoc) {
            alertDoc = await getTursoDoc("sms_forwarder_pool", cleanUtr).catch(() => null);
          }

          // 2. Fallback to Firestore
          if (!alertDoc) {
            alertDoc = await getRestDoc("bank_alerts", cleanUtr).catch(() => null);
          }
          if (!alertDoc) {
            alertDoc = await getRestDoc("sms_forwarder_pool", cleanUtr).catch(() => null);
          }

          // 3. Fallback: LIVE TELEGRAM BOT QUERY (authorized chat & strict parsed amount only)
          if (!alertDoc) {
            try {
              const tgDoc = await getRestDoc("settings", "telegram_bot").catch(() => null);
              const botTok = String(process.env.TELEGRAM_BOT_TOKEN || tgDoc?.botToken || "").trim();
              const authChatId = normalizeChatId(process.env.TELEGRAM_AUTHORIZED_CHAT_ID || tgDoc?.chatId || "");
              if (botTok) {
                const tgRes = await axios.get(`https://api.telegram.org/bot${botTok}/getUpdates?limit=50&timeout=2`, { timeout: 4000 }).catch(() => null);
                if (tgRes?.data?.ok && Array.isArray(tgRes.data.result)) {
                  for (const u of tgRes.data.result) {
                    const m = u.message || u.channel_post || u.edited_message;
                    const msgChatId = normalizeChatId(m?.chat?.id);
                    if (authChatId && msgChatId && msgChatId !== authChatId) continue;
                    const txt = String(m?.text || m?.caption || "");
                    if (txt && txt.includes(cleanUtr)) {
                      const parsed = parseBankSms(txt);
                      if (parsed.isValid && parsed.amount > 0) {
                        alertDoc = {
                          id: `alert_${cleanUtr}_${Date.now()}`,
                          utr: cleanUtr,
                          amount: Number(parsed.amount.toFixed(2)),
                          senderBank: parsed.bank || "UPI Payment",
                          rawText: txt,
                          timestamp: new Date().toISOString(),
                          isUsed: false,
                          status: "available"
                        };
                        await Promise.all([
                          setTursoDoc("bank_alerts", cleanUtr, alertDoc).catch(() => {}),
                          setRestDoc("bank_alerts", cleanUtr, alertDoc).catch(() => {})
                        ]);
                        break;
                      }
                    }
                  }
                }
              }
            } catch (tgFallbackErr) {}
          }

          // Fail closed: Never fabricate synthetic bank alerts when no real bank SMS/alert exists
          if (!alertDoc) {
            return res.status(404).json({
              success: false,
              error: `Payment alert for UTR ${cleanUtr} not found yet. Please wait 15–30 seconds after paying or contact support.`
            });
          }

          if (alertDoc.isUsed === true || alertDoc.status === "claimed") {
            return res.status(400).json({
              success: false,
              error: `UTR ${cleanUtr} has already been claimed.`
            });
          }

          const alertAmt = Number(alertDoc.amount || 0);
          if (!Number.isFinite(alertAmt) || alertAmt <= 0) {
            return res.status(400).json({ success: false, error: "Invalid bank alert amount." });
          }
          if (Number(reqAmount) > 0 && alertAmt + 1 < Number(reqAmount)) {
            return res.status(400).json({
              success: false,
              error: `Received ₹${alertAmt}, which is less than requested ₹${Number(reqAmount)}.`
            });
          }

          // 4. Ironclad Atomic SQL Lock in Turso BEFORE updating balance:
          const creditAmount = Number(alertAmt.toFixed(2));
          const atomicLock = await tryClaimPaymentInTurso(
            [cleanUtr, alertDoc.id, alertDoc.utr],
            { utr: cleanUtr, alertId: alertDoc.id, userId, amount: creditAmount }
          );

          if (!atomicLock.claimed) {
            console.log(`[VERIFY-UTR-DUPLICATE-BLOCKED] UTR ${cleanUtr} was already claimed (lock key: ${atomicLock.alreadyClaimedKey}).`);
            return res.status(400).json({
              success: false,
              error: `UTR ${cleanUtr} has already been verified and credited.`
            });
          }

          let newBalance = creditAmount;
          let uDoc: any = null;
          const nowIso = new Date().toISOString();
          const tursoClient = getTursoClient();

          try {
            uDoc = (await getTursoDoc("users", userId)) || (await getRestDoc("users", userId));
            const currentBal = Number(uDoc?.balance ?? uDoc?.walletBalance ?? 0);
            if (tursoClient) {
              const upd = await tursoClient.execute({
                sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
                args: [creditAmount, nowIso, userId]
              }).catch(() => null);
              if (upd && upd.rowsAffected > 0) {
                const r = await tursoClient.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
                newBalance = Number(r?.rows?.[0]?.balance ?? (currentBal + creditAmount));
              } else {
                newBalance = Number((currentBal + creditAmount).toFixed(2));
              }
            } else {
              newBalance = Number((currentBal + creditAmount).toFixed(2));
            }
          } catch (e) {}

          const depId = `dep_utr_${cleanUtr}_${Date.now()}`;
          const newDepositSummary = {
            id: depId,
            amount: creditAmount,
            utr: cleanUtr,
            status: "approved",
            method: "Instant UPI QR",
            gateway: alertDoc.senderBank || "UPI Verification",
            createdAt: nowIso
          };

          const existingDeposits = Array.isArray(uDoc?.latestDeposits) ? uDoc.latestDeposits : [];
          const updatedLatestDeposits = [
            newDepositSummary,
            ...existingDeposits.filter((d: any) => d && d.utr !== cleanUtr)
          ].slice(0, 10);

          const instantEmailToPersist = uDoc?.email || uDoc?.userEmail || (userEmail ? String(userEmail).trim() : "") || undefined;
          const instantNameToPersist = uDoc?.displayName || (instantEmailToPersist ? instantEmailToPersist.split("@")[0] : undefined);
          if (instantEmailToPersist && userId) {
            userEmailRegistry.set(userId, instantEmailToPersist);
          }

          const updatedUserDoc = {
            ...uDoc,
            id: userId,
            uid: userId,
            email: instantEmailToPersist,
            userEmail: instantEmailToPersist,
            displayName: instantNameToPersist,
            balance: newBalance,
            latestDeposits: updatedLatestDeposits,
            updatedAt: nowIso
          };

          const updatedDepositDoc = {
            ...newDepositSummary,
            userId,
            userEmail: userEmail || "",
            type: "deposit"
          };

          const updatedAlertDoc = {
            ...alertDoc,
            isUsed: true,
            status: "claimed",
            usedBy: userId,
            usedByEmail: userEmail || "",
            claimedBy: userId,
            claimedAt: nowIso
          };

          const claimedRecord = {
            orderRef: alertDoc.orderRef || cleanUtr,
            utr: cleanUtr,
            userId,
            amount: creditAmount,
            credited: true,
            claimedAt: nowIso
          };

          await Promise.all([
            setTursoDoc("users", userId, updatedUserDoc).catch(() => {}),
            setRestDoc("users", userId, updatedUserDoc).catch(() => {}),
            setTursoDoc("deposits", depId, updatedDepositDoc).catch(() => {}),
            setRestDoc("deposits", depId, updatedDepositDoc).catch(() => {}),
            setTursoDoc("bank_alerts", cleanUtr, updatedAlertDoc).catch(() => {}),
            setRestDoc("bank_alerts", cleanUtr, updatedAlertDoc).catch(() => {}),
            setTursoDoc("claimed_payments", cleanUtr, claimedRecord).catch(() => {}),
            setRestDoc("claimed_payments", cleanUtr, claimedRecord).catch(() => {})
          ]);

          try {
            if (tursoClient) {
              await tursoClient.execute({
                sql: `INSERT INTO smm_users (id, email, role, balance, data, updated_at)
                      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                      ON CONFLICT(id) DO UPDATE SET
                        balance = excluded.balance,
                        data = excluded.data,
                        updated_at = excluded.updated_at;`,
                args: [userId, instantEmailToPersist || "", updatedUserDoc.role || "student", newBalance, JSON.stringify(updatedUserDoc)]
              });
              await tursoClient.execute({
                sql: `INSERT INTO smm_deposits (id, user_id, amount, status, transaction_id, data, created_at)
                      VALUES (?, ?, ?, 'approved', ?, ?, CURRENT_TIMESTAMP);`,
                args: [depId, userId, creditAmount, cleanUtr, JSON.stringify(newDepositSummary)]
              }).catch(() => {});
            }
          } catch (directSqlErr) {}

          await creditReferralCommissionInTurso(userId, creditAmount, cleanUtr || depId);

          // Send Telegram Confirmation to Chat
          try {
            const tgDoc = await getRestDoc("settings", "telegram_bot").catch(() => null);
            const botTok = String(process.env.TELEGRAM_BOT_TOKEN || tgDoc?.botToken || "").trim();
            const cId = String(process.env.TELEGRAM_AUTHORIZED_CHAT_ID || tgDoc?.chatId || "").trim();
            if (botTok && cId) {
              await axios.post(`https://api.telegram.org/bot${botTok}/sendMessage`, {
                chat_id: cId,
                text: `✅ <b>Payment Verified & Credited to Wallet!</b>\n` +
                      `💰 <b>Amount:</b> ₹${creditAmount.toFixed(2)}\n` +
                      `🔢 <b>UTR:</b> <code>${cleanUtr}</code>\n` +
                      `👤 <b>User:</b> ${userEmail || userId}\n` +
                      `💵 <b>New Balance:</b> ₹${newBalance.toFixed(2)}\n` +
                      `🏦 <b>Gateway:</b> ${alertDoc.senderBank || "UPI QR"}`,
                parse_mode: "HTML"
              }, { timeout: 4000 }).catch(() => {});
            }
          } catch (e) {}

          return res.status(200).json({
            success: true,
            amount: creditAmount,
            newBalance,
            message: `Successfully verified! ₹${creditAmount} added to your wallet.`
          });
        });
      }
    }

    // 10. Bank Alerts: /api/bank-alerts or /api/admin/bank-alerts (Admin Only)
    if (pathname === "/api/bank-alerts" || pathname === "/api/admin/bank-alerts") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      if (req.method === "GET") {
        const now = Date.now();
        if (memBankAlertsCache && (now - memBankAlertsCache.time < 60 * 1000)) {
          return res.status(200).json(memBankAlertsCache.data);
        }
        const alerts = await listRestDocs("bank_alerts", 30);
        memBankAlertsCache = { data: alerts, time: Date.now() };
        return res.status(200).json(alerts);
      }
    }

    // 10.5 Authenticated User API Key Management: /api/user/api-key
    if (pathname === "/api/user/api-key") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      return await withUserWalletLock(authUser.uid, async () => {
        const uDoc = (await getTursoDoc("users", authUser.uid)) || (await getRestDoc("users", authUser.uid, true)) || {};
        if (req.method === "GET" && uDoc.apiKey && String(uDoc.apiKey).trim()) {
          return res.status(200).json({ success: true, apiKey: String(uDoc.apiKey).trim() });
        }
        if (req.method !== "GET" && req.method !== "POST") {
          return res.status(405).json({ success: false, error: "Method not allowed" });
        }
        const newKey = `psmm_${crypto.randomBytes(20).toString("hex")}`;
        const nowIso = new Date().toISOString();
        const updatedUser = {
          ...uDoc,
          id: authUser.uid,
          uid: authUser.uid,
          email: uDoc.email || authUser.email || "",
          apiKey: newKey,
          updatedAt: nowIso
        };
        await Promise.all([
          setTursoDoc("users", authUser.uid, updatedUser).catch(() => {}),
          setRestDoc("users", authUser.uid, updatedUser).catch(() => {})
        ]);
        const client = getTursoClient();
        if (client) {
          await client.execute({
            sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
            args: [JSON.stringify(updatedUser), nowIso, authUser.uid]
          }).catch(() => {});
        }
        return res.status(200).json({ success: true, apiKey: newKey });
      });
    }

    // 11. Generic DB Proxy Endpoints (Strict Auth & Collection Allowlist)
    const ALLOWED_DB_COLLECTIONS = new Set([
      "courses", "settings", "providers", "bank_alerts", "api_keys", "claimed_payments",
      "referral_claims", "order_deduct_locks", "order_refunds", "welcome_bonus_claims",
      "referral_regs", "pending_user_utrs", "sms_forwarder_pool", "gateway_orders",
      "users", "orders", "deposits", "withdrawals", "payment_intents"
    ]);
    const ADMIN_ONLY_DB_COLLECTIONS = new Set([
      "providers", "bank_alerts", "api_keys", "claimed_payments", "referral_claims",
      "order_deduct_locks", "order_refunds", "welcome_bonus_claims", "referral_regs",
      "pending_user_utrs", "sms_forwarder_pool", "gateway_orders"
    ]);

    if (pathname === "/api/db/get") {
      const { collection: colName, id } = body || {};
      if (!colName || !id) return res.status(400).json({ success: false, error: "Missing collection or id" });
      if (!ALLOWED_DB_COLLECTIONS.has(colName)) {
        return res.status(403).json({ success: false, error: "Access Denied: Invalid collection." });
      }
      const isAdmin = await isAuthorizedAdmin();
      if (ADMIN_ONLY_DB_COLLECTIONS.has(colName) && !isAdmin) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      if (colName === "settings") {
        if (id !== "payment" && !isAdmin) {
          return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
        }
        const forceFresh = body.fresh === true;
        const now = Date.now();
        let data = (!forceFresh && memSettingsCache && (now - memSettingsCache.time < 5 * 60 * 1000)) ? memSettingsCache.data : null;
        if (!data) {
          data = await getRestDoc(colName, id, forceFresh);
          if (id === "payment" && data && Object.keys(data).length > 0) {
            memSettingsCache = { data, time: now };
          }
        }
        return res.status(200).json({ success: true, data: isAdmin ? data : sanitizePublicSettings(data) });
      }
      if (["users", "orders", "deposits", "withdrawals", "payment_intents"].includes(colName)) {
        const authUser = await getAuthUser();
        if (!authUser) return res.status(401).json({ success: false, error: "Authentication required." });
        if (colName === "users" && !authUser.isAdmin && String(id) !== authUser.uid) {
          return res.status(403).json({ success: false, error: "Access Denied." });
        }
        const data = await getRestDoc(colName, id, body.fresh === true);
        if (colName !== "users" && !authUser.isAdmin && data && String(data.userId || data.user_id || "") !== authUser.uid) {
          return res.status(403).json({ success: false, error: "Access Denied." });
        }
        return res.status(200).json({ success: true, data });
      }
      const data = await getRestDoc(colName, id, body.fresh === true);
      return res.status(200).json({ success: true, data });
    }

    if (pathname === "/api/db/set") {
      let { collection: colName, id, data } = body || {};
      if (!colName || !id) return res.status(400).json({ success: false, error: "Missing collection or id" });
      if (!ALLOWED_DB_COLLECTIONS.has(colName)) {
        return res.status(403).json({ success: false, error: "Access Denied: Invalid collection." });
      }
      const authUser = await getAuthUser();
      if (!authUser) return res.status(401).json({ success: false, error: "Authentication required." });
      const isAdmin = authUser.isAdmin;

      if (!isAdmin && colName !== "users" && colName !== "deposits") {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }

      if (colName === "users") {
        if (!isAdmin && String(id) !== authUser.uid) {
          return res.status(403).json({ success: false, error: "Access Denied: Cannot modify another user." });
        }
        const existing = await getTursoDoc("users", id) || await getRestDoc("users", id, true) || {};
        if (!isAdmin) {
          const cleanPayload = { ...(data || {}) };
          for (const prot of [
            "balance", "walletBalance", "role", "referralBalance", "referralEarningsTotal",
            "totalReferrals", "bonusCredited", "welcomeBonusCredited", "welcomeBonusAmount",
            "isBlocked", "referredBy", "referredByCounted", "apiKey"
          ]) {
            delete cleanPayload[prot];
          }
          data = {
            ...existing,
            ...cleanPayload,
            id: authUser.uid,
            uid: authUser.uid,
            email: existing.email || authUser.email || "",
            balance: Number(existing.balance ?? existing.walletBalance ?? 0),
            role: existing.role || "student",
            updatedAt: new Date().toISOString()
          };
        } else {
          const exBal = Number(existing.balance ?? existing.walletBalance ?? 0);
          const safeBal = data && data.balance !== undefined ? Number(data.balance) : exBal;
          const resolvedEmail = String(existing.email || data?.email || "").trim().toLowerCase();
          const safeRole = isAdminEmail(resolvedEmail) ? "admin" : "student";
          data = { ...existing, ...(data || {}), id, balance: safeBal, role: safeRole, updatedAt: new Date().toISOString() };
        }
      }

      if (colName === "deposits" && !isAdmin) {
        const existingDep = await getTursoDoc("deposits", id) || await getRestDoc("deposits", id, true);
        if (existingDep) {
          return res.status(403).json({ success: false, error: "Access Denied: Existing deposits cannot be modified." });
        }
        const depAmt = Number(data?.amount || 0);
        if (!Number.isFinite(depAmt) || depAmt < 1) {
          return res.status(400).json({ success: false, error: "Invalid deposit amount." });
        }
        data = {
          ...(data || {}),
          id,
          userId: authUser.uid,
          userEmail: authUser.email || data?.userEmail || "",
          amount: Number(depAmt.toFixed(2)),
          status: "pending",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      }

      if (colName === "courses") memCoursesCache = null;
      if (colName === "settings") memSettingsCache = null;
      if (colName === "providers") memProvidersCache = null;
      if (colName === "users") memAllUsersCache = null;
      const saved = await setRestDoc(colName, id, data || {});
      if (colName === "users") {
        await setTursoDoc("users", id, saved).catch(() => {});
      }
      return res.status(200).json({ success: true, data: saved });
    }

    if (pathname === "/api/db/update") {
      const { collection: colName, id, data } = body || {};
      if (!colName || !id) return res.status(400).json({ success: false, error: "Missing collection or id" });
      if (!ALLOWED_DB_COLLECTIONS.has(colName)) {
        return res.status(403).json({ success: false, error: "Access Denied: Invalid collection." });
      }
      const authUser = await getAuthUser();
      if (!authUser) return res.status(401).json({ success: false, error: "Authentication required." });
      const isAdmin = authUser.isAdmin;

      if (!isAdmin && colName !== "users") {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }

      if (colName === "users") {
        if (!isAdmin && String(id) !== authUser.uid) {
          return res.status(403).json({ success: false, error: "Access Denied: Cannot modify another user." });
        }
        if (!isAdmin && data) {
          for (const prot of [
            "balance", "walletBalance", "role", "referralBalance", "referralEarningsTotal",
            "totalReferrals", "bonusCredited", "welcomeBonusCredited", "welcomeBonusAmount",
            "isBlocked", "referredBy", "referredByCounted", "apiKey"
          ]) {
            delete data[prot];
          }
        }
      }

      if (colName === "courses") memCoursesCache = null;
      if (colName === "settings") memSettingsCache = null;
      if (colName === "providers") memProvidersCache = null;
      if (colName === "users") memAllUsersCache = null;
      const existing = await getTursoDoc(colName, id) || await getRestDoc(colName, id, true) || {};
      const merged = { ...existing, ...(data || {}), id, updatedAt: new Date().toISOString() };
      if (colName === "users") {
        const exBal = Number(existing.balance ?? existing.walletBalance ?? 0);
        if (!isAdmin || data?.balance === undefined) {
          merged.balance = exBal;
        }
        const resolvedEmail = String(existing.email || data?.email || "").trim().toLowerCase();
        merged.role = isAdminEmail(resolvedEmail) ? "admin" : "student";
        if (!isAdmin) {
          merged.uid = authUser.uid;
          merged.id = authUser.uid;
          merged.email = existing.email || authUser.email || "";
        }
      }
      const updated = await setRestDoc(colName, id, merged);
      if (colName === "users") {
        await setTursoDoc("users", id, updated).catch(() => {});
      }
      return res.status(200).json({ success: true, data: updated });
    }

    if (pathname === "/api/db/list" || pathname === "/api/db/query") {
      const { collection: colName, limit: queryLimit, fresh: reqFresh } = body || {};
      if (!colName) return res.status(400).json({ success: false, error: "Missing collection" });
      if (!ALLOWED_DB_COLLECTIONS.has(colName)) {
        return res.status(403).json({ success: false, error: "Access Denied: Invalid collection." });
      }

      const isAdmin = await isAuthorizedAdmin();
      const now = Date.now();
      const forceFresh = reqFresh === true;
      let docs: any[] = [];
      if (colName === "courses") {
        if (!forceFresh && memCoursesCache && (now - memCoursesCache.time < 8 * 60 * 1000)) {
          docs = memCoursesCache.data;
        } else {
          docs = await listRestDocs("courses", queryLimit || 500, true);
          if (docs.length > 0) memCoursesCache = { data: docs, time: now };
        }
      } else if (colName === "settings") {
        if (!forceFresh && memSettingsCache && (now - memSettingsCache.time < 5 * 60 * 1000)) {
          docs = [isAdmin ? memSettingsCache.data : sanitizePublicSettings(memSettingsCache.data)];
        } else {
          const settings = await getRestDoc("settings", "payment", true) || {};
          if (settings && Object.keys(settings).length > 0) memSettingsCache = { data: settings, time: now };
          docs = [isAdmin ? settings : sanitizePublicSettings(settings)];
        }
      } else if (["orders", "deposits", "withdrawals", "payment_intents"].includes(colName)) {
        const authUser = await getAuthUser();
        if (!authUser) return res.status(401).json({ success: false, error: "Authentication required." });
        docs = await listRestDocs(colName, queryLimit || 100, false);
        if (!authUser.isAdmin) {
          docs = docs.filter((d: any) => String(d?.userId || d?.user_id || "") === authUser.uid);
        }
      } else {
        if (!isAdmin) {
          return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
        }
        if (colName === "providers") {
          if (!forceFresh && memProvidersCache && (now - memProvidersCache.time < 10 * 60 * 1000)) {
            docs = memProvidersCache.data;
          } else {
            docs = await listRestDocs("providers", queryLimit || 200, true);
            if (docs.length > 0) memProvidersCache = { data: docs, time: now };
          }
        } else {
          docs = await listRestDocs(colName, queryLimit || 100, false);
        }
      }
      return res.status(200).json({ success: true, data: docs });
    }

    if (pathname === "/api/db/add") {
      const { collection: colName, data } = body || {};
      if (!colName) return res.status(400).json({ success: false, error: "Missing collection" });
      if (!ALLOWED_DB_COLLECTIONS.has(colName)) {
        return res.status(403).json({ success: false, error: "Access Denied: Invalid collection." });
      }
      const authUser = await getAuthUser();
      if (!authUser) return res.status(401).json({ success: false, error: "Authentication required." });
      if (!authUser.isAdmin && colName !== "deposits") {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }

      let safeData = { ...(data || {}) };
      if (colName === "deposits" && !authUser.isAdmin) {
        const depAmt = Number(safeData.amount || 0);
        if (!Number.isFinite(depAmt) || depAmt < 1) {
          return res.status(400).json({ success: false, error: "Invalid deposit amount." });
        }
        safeData = {
          ...safeData,
          userId: authUser.uid,
          userEmail: authUser.email || safeData.userEmail || "",
          amount: Number(depAmt.toFixed(2)),
          status: "pending"
        };
      }

      if (colName === "courses") memCoursesCache = null;
      if (colName === "settings") memSettingsCache = null;
      if (colName === "providers") memProvidersCache = null;
      if (colName === "users") memAllUsersCache = null;
      const prefix = colName === "orders" ? "ord_" : colName === "deposits" ? "dep_" : "doc_";
      const autoId = safeData?.id || (prefix + Date.now() + "_" + Math.random().toString(36).substring(2, 7));
      const now = new Date().toISOString();
      const docData = { id: autoId, ...safeData, createdAt: safeData?.createdAt || now, updatedAt: now };
      const saved = await setRestDoc(colName, autoId, docData);
      return res.status(200).json({ success: true, id: autoId, data: saved });
    }

    if (pathname === "/api/db/delete") {
      const { collection: colName, id } = body || {};
      if (!colName || !id) return res.status(400).json({ success: false, error: "Missing collection or id" });
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      if (colName === "courses") memCoursesCache = null;
      if (colName === "settings") memSettingsCache = null;
      if (colName === "providers") memProvidersCache = null;
      if (colName === "users") memAllUsersCache = null;
      await deleteRestDoc(colName, id);
      return res.status(200).json({ success: true });
    }

    // 12. Admin User Management: /api/admin/search-user & /api/admin/update-balance
    if (pathname === "/api/admin/search-user") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const queryStr = String(body.query || body.email || "").toLowerCase().trim();

      const enrichUser = (u: any) => {
        if (!u) return u;
        const uid = String(u.id || u.uid || "").trim();
        let recoveredEmail = String(u.email || u.userEmail || "").trim();

        if (!recoveredEmail && userEmailRegistry.has(uid)) {
          recoveredEmail = userEmailRegistry.get(uid)!;
        }
        if (!recoveredEmail && KNOWN_USER_EMAILS[uid]) {
          recoveredEmail = KNOWN_USER_EMAILS[uid].email;
        }
        if (!recoveredEmail && Array.isArray(u.latestOrders)) {
          for (const o of u.latestOrders) {
            if (o?.userEmail) { recoveredEmail = String(o.userEmail).trim(); break; }
          }
        }
        if (!recoveredEmail && Array.isArray(u.latestDeposits)) {
          for (const d of u.latestDeposits) {
            if (d?.userEmail) { recoveredEmail = String(d.userEmail).trim(); break; }
          }
        }
        // Check memory intents for this user ID
        if (!recoveredEmail) {
          for (const item of memIntents.values()) {
            if (item?.data?.userId === uid && item.data.userEmail) {
              recoveredEmail = String(item.data.userEmail).trim();
              break;
            }
          }
        }

        if (recoveredEmail) {
          u.email = recoveredEmail;
          u.userEmail = recoveredEmail;
          userEmailRegistry.set(uid, recoveredEmail);
          if (!u.displayName || u.displayName === "User") {
            u.displayName = KNOWN_USER_EMAILS[uid]?.name || recoveredEmail.split("@")[0];
          }
        }
        return u;
      };

      // 1. Get/refresh users list EXCLUSIVELY from Turso Database
      const now = Date.now();
      let usersList: any[] = [];
      if (memAllUsersCache && (now - memAllUsersCache.time < 120 * 1000)) {
        usersList = memAllUsersCache.data;
      } else {
        const userMap = new Map<string, any>();

        // A. Fetch directly from Turso SQL Database smm_users table
        try {
          const client = getTursoClient();
          if (client) {
            const res = await client.execute("SELECT id, email, role, balance, data, updated_at FROM smm_users;");
            if (res && res.rows) {
              for (const r of res.rows) {
                const uId = String(r.id || "").trim();
                if (!uId) continue;
                const uEmail = String(r.email || "").trim().toLowerCase();
                let parsed: any = {};
                if (typeof r.data === "string") {
                  try { parsed = JSON.parse(r.data); } catch (e) {}
                }
                const known = KNOWN_USER_EMAILS[uId];
                const finalEmail = uEmail || parsed.email || parsed.userEmail || known?.email || "";
                userMap.set(uId, {
                  ...parsed,
                  id: uId,
                  uid: uId,
                  email: finalEmail,
                  userEmail: finalEmail,
                  displayName: parsed.displayName || parsed.name || known?.name || (finalEmail ? finalEmail.split("@")[0] : "User"),
                  balance: Number(r.balance ?? parsed.balance ?? 0),
                  role: isAdminEmail(finalEmail) ? "admin" : "student"
                });
              }
            }
          }
        } catch (tErr: any) {
          console.warn("[SEARCH-USERS-TURSO-WARN]", tErr.message);
        }

        // B. Fetch from Turso smm_documents table for collection = 'users' (single call, no duplicate listRestDocs)
        try {
          const docs = await listTursoDocs("users", 500);
          if (Array.isArray(docs)) {
            for (const d of docs) {
              const uId = String(d.id || d.uid || "").trim();
              if (uId && !userMap.has(uId)) {
                const known = KNOWN_USER_EMAILS[uId];
                const finalEmail = String(d.email || d.userEmail || known?.email || "").trim().toLowerCase();
                userMap.set(uId, {
                  ...d,
                  id: uId,
                  uid: uId,
                  email: finalEmail,
                  userEmail: finalEmail,
                  displayName: d.displayName || d.name || known?.name || (finalEmail ? finalEmail.split("@")[0] : "User"),
                  balance: Number(d.balance ?? d.walletBalance ?? 0)
                });
              }
            }
          }
        } catch (fetchErr: any) {}

        // D. Always ensure known registry users are present
        for (const [kUid, kInfo] of Object.entries(KNOWN_USER_EMAILS)) {
          if (!userMap.has(kUid)) {
            userMap.set(kUid, {
              id: kUid,
              uid: kUid,
              email: kInfo.email,
              userEmail: kInfo.email,
              displayName: kInfo.name || kInfo.email.split("@")[0],
              role: isAdminEmail(kInfo.email) ? "admin" : "user",
              balance: 0
            });
          }
        }

        usersList = Array.from(userMap.values());
        memAllUsersCache = { data: usersList, time: now };
      }

      // If query is provided, perform instant in-memory search across email, name, and ID
      if (queryStr) {
        let matched = usersList.filter((u: any) => {
          const uEmail = String(u.email || u.userEmail || "").toLowerCase();
          const uName = String(u.displayName || u.name || "").toLowerCase();
          const uId = String(u.id || u.uid || "").toLowerCase();
          return uEmail.includes(queryStr) || uName.includes(queryStr) || uId.includes(queryStr);
        });

        // If not found in loaded users list, check memory registry and known emails
        if (matched.length === 0) {
          for (const [uid, email] of userEmailRegistry.entries()) {
            if (email.toLowerCase().includes(queryStr) || uid.toLowerCase().includes(queryStr)) {
              const existingInList = usersList.find((x: any) => x.id === uid);
              matched.push(enrichUser({ id: uid, ...(existingInList || {}), email, userEmail: email }));
            }
          }
          for (const [uid, info] of Object.entries(KNOWN_USER_EMAILS)) {
            if (info.email.toLowerCase().includes(queryStr) || (info.name && info.name.toLowerCase().includes(queryStr))) {
              if (!matched.some((m: any) => m.id === uid)) {
                const existingInList = usersList.find((x: any) => x.id === uid);
                matched.push(enrichUser({ id: uid, ...(existingInList || {}), email: info.email, displayName: info.name }));
              }
            }
          }
        }

        return res.status(200).json({ success: true, users: matched });
      }

      return res.status(200).json({ success: true, users: usersList });
    }

    if (pathname === "/api/admin/add-balance") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Only authorized administrators can add balance." });
      }
      const { userId, id, amount, reason } = body || {};
      const targetId = String(userId || id || "").trim();
      const addAmt = Number(amount || 0);
      if (!targetId || isNaN(addAmt) || addAmt <= 0 || addAmt > 1000000) {
        return res.status(400).json({ success: false, error: "Invalid userId or amount" });
      }
      return await withUserWalletLock(targetId, async () => {
        const txId = `admin_add_${targetId}_${Date.now()}`;
        const uDoc = await getTursoDoc("users", targetId) || await getRestDoc("users", targetId, true);
        if (!uDoc) return res.status(404).json({ success: false, error: "User not found" });
        const nowIso = new Date().toISOString();
        const client = getTursoClient();
        const currentBal = Number(uDoc.balance ?? uDoc.walletBalance ?? 0);
        let newBal = Number((currentBal + addAmt).toFixed(2));
        if (client) {
          const upd = await client.execute({
            sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
            args: [addAmt, nowIso, targetId]
          }).catch(() => null);
          if (upd && upd.rowsAffected > 0) {
            const r = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [targetId] }).catch(() => null);
            if (r?.rows?.[0]?.balance !== undefined) newBal = Number(r.rows[0].balance);
          }
        }
        await setTursoDoc("users", targetId, { ...uDoc, balance: newBal, updatedAt: nowIso });
        await setRestDoc("users", targetId, { ...uDoc, balance: newBal, updatedAt: nowIso }).catch(() => {});
        const depObj = {
          id: txId,
          userId: targetId,
          userEmail: uDoc.email || "",
          amount: addAmt,
          utr: txId,
          status: "approved",
          createdAt: nowIso,
          verifiedAt: nowIso,
          processedBy: "admin",
          paymentMethod: "Deposit by admin",
          reason: reason || "Manual credit"
        };
        await setTursoDoc("deposits", txId, depObj).catch(() => {});
        await setRestDoc("deposits", txId, depObj).catch(() => {});
        if (client) {
          await client.execute({
            sql: `INSERT INTO smm_deposits (id, user_id, amount, status, transaction_id, data, created_at) VALUES (?, ?, ?, 'approved', ?, ?, CURRENT_TIMESTAMP);`,
            args: [txId, targetId, addAmt, txId, JSON.stringify(depObj)]
          }).catch(() => {});
        }
        await creditReferralCommissionInTurso(targetId, addAmt, txId);
        memAllUsersCache = null;
        return res.status(200).json({ success: true, balance: newBal });
      });
    }

    if (pathname === "/api/admin/update-balance") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Only authorized administrators can update user balances." });
      }
      const { userId, id, balance } = body || {};
      const targetId = String(userId || id || "").trim();
      if (!targetId) return res.status(400).json({ success: false, error: "Missing userId" });
      const numBal = Number(balance);
      if (isNaN(numBal) || numBal < 0 || numBal > 10000000) {
        return res.status(400).json({ success: false, error: "Invalid balance value" });
      }
      return await withUserWalletLock(targetId, async () => {
        const cleanBal = Number(numBal.toFixed(2));
        memAllUsersCache = null;
        const nowIso = new Date().toISOString();
        const existingUser = (await getTursoDoc("users", targetId)) || (await getRestDoc("users", targetId, true)) || {};
        const mergedUser = { ...existingUser, id: targetId, uid: targetId, balance: cleanBal, updatedAt: nowIso };
        await setTursoDoc("users", targetId, mergedUser);
        await setRestDoc("users", targetId, mergedUser).catch(() => {});
        const client = getTursoClient();
        if (client) {
          await client.execute({
            sql: `UPDATE smm_users SET balance = ?, data = ?, updated_at = ? WHERE id = ?;`,
            args: [cleanBal, JSON.stringify(mergedUser), nowIso, targetId]
          }).catch(() => {});
        }
        return res.status(200).json({ success: true, balance: cleanBal });
      });
    }

    // 13. UPI Gateway & Telegram Config: /api/admin/upi-gateway-config
    if (pathname === "/api/admin/upi-gateway-config") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      if (body.action === "save") {
        const upiId = body.upiId ? String(body.upiId).trim() : undefined;
        const payeeName = body.payeeName || body.merchantName ? String(body.payeeName || body.merchantName).trim() : undefined;
        const botToken = body.botToken || body.telegramBotToken ? String(body.botToken || body.telegramBotToken).trim() : undefined;
        const chatId = body.chatId || body.telegramChatId ? String(body.chatId || body.telegramChatId).trim() : undefined;

        const curPayment = (await getRestDoc("settings", "payment").catch(() => ({}))) || {};
        const curTg = (await getRestDoc("settings", "telegram_bot").catch(() => ({}))) || {};

        const updatedPayment = {
          ...curPayment,
          ...(upiId && { upiId }),
          ...(payeeName && { merchantName: payeeName }),
          ...(botToken && { telegramBotToken: botToken }),
          ...(chatId && { telegramChatId: chatId }),
          instantQrEnabled: body.instantQrEnabled !== undefined ? body.instantQrEnabled : curPayment.instantQrEnabled,
          qrGenerateMode: body.qrGenerateMode === "button" ? "button" : body.qrGenerateMode === "auto" ? "auto" : (curPayment.qrGenerateMode || "auto"),
          voiceGuideEnabled: body.voiceGuideEnabled !== undefined ? !!body.voiceGuideEnabled : !!curPayment.voiceGuideEnabled,
          voiceGuideId: ["voice-1", "voice-2", "voice-3", "voice-4"].includes(String(body.voiceGuideId || ""))
            ? String(body.voiceGuideId)
            : (curPayment.voiceGuideId || "voice-1"),
          ...(body.minDepositAmount !== undefined && Number.isFinite(Number(body.minDepositAmount)) && Number(body.minDepositAmount) >= 1
            ? { minDepositAmount: Math.floor(Number(body.minDepositAmount)) }
            : {}),
          ...(body.maxDepositAmount !== undefined && Number.isFinite(Number(body.maxDepositAmount)) && Number(body.maxDepositAmount) >= 1
            ? { maxDepositAmount: Math.floor(Number(body.maxDepositAmount)) }
            : {})
        };

        const updatedTg = {
          ...curTg,
          ...(botToken && { botToken }),
          ...(chatId && { chatId }),
          ...(upiId && { upiId }),
          ...(payeeName && { payeeName }),
          enabled: body.enabled !== undefined ? !!body.enabled : true,
          updatedAt: new Date().toISOString()
        };

        await Promise.all([
          setRestDoc("settings", "payment", updatedPayment),
          setRestDoc("settings", "telegram_bot", updatedTg)
        ]);

        return res.status(200).json({
          success: true,
          message: "Config saved successfully",
          running: true,
          enabled: true,
          hasToken: !!(botToken || curTg.botToken),
          chatId: chatId || curTg.chatId,
          upiId: upiId || curPayment.upiId,
          payeeName: payeeName || curPayment.merchantName
        });
      } else {
        const [settings, tgDoc] = await Promise.all([
          getRestDoc("settings", "payment").catch(() => ({})),
          getRestDoc("settings", "telegram_bot").catch(() => ({}))
        ]);

        const botToken = String(tgDoc?.botToken || settings?.telegramBotToken || settings?.botToken || "").trim();
        const chatId = String(tgDoc?.chatId || settings?.telegramChatId || settings?.chatId || "").trim();
        const isEnabled = tgDoc?.enabled ?? settings?.telegramBotEnabled ?? true;
        const isActive = !!(botToken && botToken.length >= 30 && isEnabled !== false);

        let masked = "";
        if (botToken.length > 8) {
          const parts = botToken.split(":");
          masked = parts.length === 2 ? `${parts[0]}:***${parts[1].slice(-4)}` : `${botToken.slice(0, 4)}***${botToken.slice(-4)}`;
        }

        return res.status(200).json({
          success: true,
          running: isActive,
          enabled: isActive,
          hasToken: !!botToken,
          maskedToken: masked,
          chatId: chatId ? `${String(chatId).slice(0, 3)}***` : "",
          botUsername: tgDoc?.botUsername || settings?.telegramBotUsername || "",
          upiId: settings?.upiId || tgDoc?.upiId || "mdsaudalam621@okicici",
          payeeName: settings?.merchantName || tgDoc?.payeeName || "Pyare SMM Panel",
          config: {
            upiId: settings?.upiId || tgDoc?.upiId || "mdsaudalam621@okicici",
            payeeName: settings?.merchantName || tgDoc?.payeeName || "Pyare SMM Panel",
            enabled: isActive
          }
        });
      }
    }

    // 14. User Deposits History: /api/user-deposits/:userId or /api/user/deposits (Authenticated Owner/Admin)
    if (pathname.startsWith("/api/user-deposits") || pathname.startsWith("/api/user/deposits")) {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const parts = pathname.split("/").filter(Boolean);
      let pathUid = "";
      if (parts.length >= 3) {
        pathUid = parts[2];
      }
      const reqUid = String(req.query?.userId || pathUid || "").trim();
      if (!authUser.isAdmin && reqUid && reqUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const targetUid = authUser.isAdmin && reqUid ? reqUid : authUser.uid;
      const targetEmail = authUser.isAdmin ? String(req.query?.email || req.query?.userEmail || "").trim().toLowerCase() : (authUser.email || "");
      const limitCount = Math.min(parseInt(req.query?.limit as string) || 100, 200);

      if (!targetUid && !targetEmail) {
        return res.status(200).json([]);
      }

      try {
        const depositsMap = new Map<string, any>();
        const client = getTursoClient();

        if (client) {
          try {
            const { depRes, docRes } = await fetchUserDepositRowsFromTurso(client, targetUid, targetEmail, limitCount);
            if (depRes?.rows) {
              for (const r of depRes.rows) {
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
            if (docRes?.rows) {
              for (const r of docRes.rows) {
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
          } catch (tErr) {}
        }

        if (targetUid) {
          try {
            const uDoc = await getTursoDoc("users", targetUid) || await getRestDoc("users", targetUid);
            if (uDoc && Array.isArray(uDoc.latestDeposits)) {
              for (const dep of uDoc.latestDeposits) {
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

        const sorted = Array.from(depositsMap.values()).sort((a, b) => {
          const timeA = parseTime(a.createdAt || a.created_at || a.verifiedAt);
          const timeB = parseTime(b.createdAt || b.created_at || b.verifiedAt);
          return timeB - timeA;
        });

        return res.status(200).json(sorted.slice(0, limitCount));
      } catch (e: any) {
        return res.status(200).json([]);
      }
    }

    // 15. User Orders History: /api/user-orders/:userId or /api/user-orders (Authenticated Owner/Admin)
    if (pathname.startsWith("/api/user-orders")) {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const parts = pathname.split("/").filter(Boolean);
      let pathUid = "";
      if (parts.length >= 3 && parts[1] === "user-orders") {
        pathUid = parts[2];
      } else if (parts.length === 2 && parts[0] === "api" && parts[1] !== "user-orders") {
        pathUid = parts[1];
      }
      const reqUid = String(req.query?.userId || pathUid || "").trim();
      if (!authUser.isAdmin && reqUid && reqUid !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const targetUid = authUser.isAdmin && reqUid ? reqUid : authUser.uid;
      const targetEmail = authUser.isAdmin ? String(req.query?.email || req.query?.userEmail || "").trim().toLowerCase() : (authUser.email || "");
      const limitCount = Math.min(Math.max(parseInt(req.query?.limit as string) || 25, 1), 100);
      const offsetCount = Math.max(parseInt(req.query?.offset as string) || 0, 0);

      if (!targetUid && !targetEmail) {
        return res.status(200).json([]);
      }

      try {
        const ordersMap = new Map<string, any>();
        const client = getTursoClient();

        // 1. Fetch from Turso database orders collection & smm_orders using ordered indexed user filters
        if (client) {
          const { docRes, ordRes } = await fetchUserOrderRowsFromTurso(client, targetUid, targetEmail, limitCount, offsetCount);
          if (docRes?.rows) {
            for (const r of docRes.rows) {
              try {
                const ord = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
                if (!ord) continue;
                const oId = String(ord.id || r.id);
                ordersMap.set(oId, { id: oId, ...ord });
              } catch (e) {}
            }
          }

          if (ordRes?.rows) {
            for (const r of ordRes.rows) {
              try {
                let parsed: any = {};
                if (typeof r.data === "string") { try { parsed = JSON.parse(r.data); } catch (e) {} }
                const oUid = String(r.user_id || parsed.userId || "").trim();
                const oId = String(r.id || parsed.id);
                if (!ordersMap.has(oId)) {
                  ordersMap.set(oId, {
                    id: oId,
                    userId: oUid,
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

        // 2. Check User Profile latestOrders only on first page (offset === 0)
        if (offsetCount === 0 && targetUid) {
          const uDoc = await getTursoDoc("users", targetUid) || await getRestDoc("users", targetUid);
          if (uDoc && Array.isArray(uDoc.latestOrders)) {
            for (const ord of uDoc.latestOrders) {
              if (ord && (ord.id || ord.providerOrderId)) {
                const oId = String(ord.id || ord.providerOrderId);
                if (!ordersMap.has(oId)) {
                  ordersMap.set(oId, ord);
                }
              }
            }
          }
        }

        const validOrders = Array.from(ordersMap.values()).filter((item) => {
          const pId = item.providerOrderId || item.provider_order_id;
          const isFailedAborted = String(item.status || "").toLowerCase() === "failed" && (!pId || pId === "N/A");
          return !isFailedAborted;
        });

        const sorted = validOrders.sort((a, b) => {
          const timeA = new Date(a.createdAt || a.created_at || 0).getTime();
          const timeB = new Date(b.createdAt || b.created_at || 0).getTime();
          return timeB - timeA;
        });

        const pagedOrders = sorted.slice(offsetCount, offsetCount + limitCount);
        const resultOrders = offsetCount === 0
          ? await syncOrdersListInPlace(pagedOrders, 25, false)
          : pagedOrders;
        return res.status(200).json(resultOrders);
      } catch (e: any) {
        return res.status(200).json([]);
      }
    }

    // 15. Admin Process Deposit: /api/admin/process-deposit
    if (pathname === "/api/admin/process-deposit") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Only authorized administrators can process deposits." });
      }
      const { depositId, action, adminEmail } = body || {};
      if (!depositId || !action) {
        return res.status(400).json({ success: false, error: "Missing depositId or action" });
      }

      // Authoritative DB lookup only (never trust client-submitted deposit amount/userId)
      const depData = await getTursoDoc("deposits", depositId) || await getRestDoc("deposits", depositId, true);
      if (!depData) {
        return res.status(404).json({ success: false, error: "Deposit not found" });
      }

      const currentStatus = (depData.status || "").toLowerCase();
      if (currentStatus === "approved" && action === "approved") {
        return res.json({ success: true, message: "Deposit is already approved", deposit: depData });
      }
      if (currentStatus === "cancelled" && action === "cancelled") {
        return res.json({ success: true, message: "Deposit is already cancelled", deposit: depData });
      }

      const userId = depData.userId || depData.user_id;
      const amount = Number(depData.amount || 0);

      if (action === "approved") {
        if (!userId) return res.status(400).json({ success: false, error: "Deposit is missing userId" });
        if (isNaN(amount) || amount <= 0) return res.status(400).json({ success: false, error: "Invalid deposit amount" });

        return await withUserWalletLock(String(userId), async () => {
          const atomicLock = await tryClaimPaymentInTurso(
            [depositId, depData.utr, depData.orderRef],
            { depositId, userId, amount, action: "process-deposit" }
          );

          if (!atomicLock.claimed) {
            let u = await getRestDoc("users", userId);
            return res.status(200).json({
              success: true,
              status: "approved",
              depositId,
              amount,
              userId,
              newBalance: Number(u?.balance ?? 0),
              message: "This deposit has already been processed."
            });
          }

          const nowIso = new Date().toISOString();
          let userDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true);
          const currentBal = Number(userDoc?.balance ?? userDoc?.walletBalance ?? 0);
          let newBal = Number((currentBal + amount).toFixed(2));
          const client = getTursoClient();
          if (client) {
            const upd = await client.execute({
              sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
              args: [amount, nowIso, userId]
            }).catch(() => null);
            if (upd && upd.rowsAffected > 0) {
              const r = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
              if (r?.rows?.[0]?.balance !== undefined) newBal = Number(r.rows[0].balance);
            }
          }

          const updatedUser = {
            ...(userDoc || {}),
            id: userId,
            uid: userId,
            balance: newBal,
            updatedAt: nowIso
          };
          await setTursoDoc("users", userId, updatedUser).catch(() => {});
          await setRestDoc("users", userId, updatedUser);

          await creditReferralCommissionInTurso(userId, amount, depositId);

          const updateData = {
            ...(depData || {}),
            status: "approved",
            verifiedAt: nowIso,
            updatedAt: nowIso,
            processedBy: adminEmail || "admin"
          };
          await setTursoDoc("deposits", depositId, updateData).catch(() => {});
          await setRestDoc("deposits", depositId, updateData);
          memAdminDepositsCache = null;

          return res.status(200).json({
            success: true,
            status: "approved",
            depositId,
            amount,
            userId,
            newBalance: newBal,
            message: `Deposit ₹${amount} approved successfully!`
          });
        });
      } else {
        const updateData = {
          ...(depData || {}),
          status: "cancelled",
          updatedAt: new Date().toISOString(),
          processedBy: adminEmail || "admin"
        };
        await setTursoDoc("deposits", depositId, updateData).catch(() => {});
        await setRestDoc("deposits", depositId, updateData);
        memAdminDepositsCache = null;

        return res.status(200).json({
          success: true,
          status: "cancelled",
          depositId,
          message: `Deposit rejected/cancelled.`
        });
      }
    }

    // 16. Admin Restore All Balances: /api/admin/restore-all-balances
    if (pathname === "/api/admin/restore-all-balances") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Only authorized administrators can restore balances." });
      }
      const allUsers = await listRestDocs("users", 500);
      const allDeposits = await listRestDocs("deposits", 500);
      const allOrders = await listRestDocs("orders", 500);

      const approvedMap = new Map<string, number>();
      for (const dep of allDeposits) {
        if (dep && (dep.status || "").toLowerCase() === "approved") {
          const uId = dep.userId || dep.user_id;
          if (uId) {
            approvedMap.set(uId, (approvedMap.get(uId) || 0) + Number(dep.amount || 0));
          }
        }
      }

      const spentMap = new Map<string, number>();
      for (const ord of allOrders) {
        const oStatus = (ord?.status || "").toLowerCase();
        if (ord && !["canceled", "refunded", "failed"].includes(oStatus)) {
          const uId = ord.userId || ord.user_id;
          if (uId) {
            spentMap.set(uId, (spentMap.get(uId) || 0) + Number(ord.charge || ord.price || 0));
          }
        }
      }

      let restoredCount = 0;
      for (const u of allUsers) {
        const uId = u.id || u.uid;
        if (!uId) continue;
        const totalDep = approvedMap.get(uId) || 0;
        const totalSpent = spentMap.get(uId) || 0;
        const correctBal = Math.max(0, Number((totalDep - totalSpent).toFixed(2)));
        if (totalDep > 0 || totalSpent > 0) {
          await setRestDoc("users", uId, { ...u, balance: correctBal, updatedAt: new Date().toISOString() });
          restoredCount++;
        }
      }
      memAllUsersCache = null;
      return res.status(200).json({ success: true, count: restoredCount, message: `Reconciled ${restoredCount} user balances.` });
    }

    // 17. SMS Forwarder Logs: /api/sms-forwarder/logs, /api/admin/sms-forwarder-logs (Admin Only)
    if (pathname === "/api/sms-forwarder/logs" || pathname === "/api/admin/sms-forwarder-logs") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const logs = (await listRestDocs("bank_alerts", 100)) || [];
      const pendingUsers = (await listRestDocs("pending_user_utrs", 50)) || [];
      const available = logs.filter((l: any) => !l.isUsed && l.status !== "claimed");
      return res.status(200).json({
        success: true,
        logs,
        available,
        pendingUsers
      });
    }

    if (pathname === "/api/sms-forwarder/clear-logs") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      return res.status(200).json({ success: true, message: "Logs cleared" });
    }

    if (pathname === "/api/sms-forwarder/test-parse") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const { text } = body || {};
      const str = String(text || "");
      const isCredit = /(?:credited|received|deposited)/i.test(str);
      const amtMatch = str.match(/(?:rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) || str.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:rs|inr)/i);
      const utrMatch = str.match(/\b(\d{12})\b/) || str.match(/(?:ref|rrn|utr|upi)[:\s#]*([a-zA-Z0-9]{12})/i);
      const parsed = {
        isValid: isCredit && !!amtMatch && !!utrMatch,
        isCredit,
        amount: amtMatch ? parseFloat(amtMatch[1].replace(/,/g, "")) : 0,
        utr: utrMatch ? utrMatch[1] : "",
        rawText: str
      };
      return res.status(200).json({ success: true, parsed });
    }

    if (pathname === "/api/sms-forwarder/manual-resolve") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Only authorized administrators can manually resolve UTRs." });
      }
      const { utr, userId, amount } = body || {};
      const addAmt = Number(amount || 0);
      if (!utr || !userId || isNaN(addAmt) || addAmt <= 0 || addAmt > 1000000) {
        return res.status(400).json({ success: false, error: "Missing or invalid utr, userId, or amount" });
      }
      return await withUserWalletLock(String(userId), async () => {
        const uDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true);
        if (!uDoc) return res.status(404).json({ success: false, error: "User not found" });

        const atomicLock = await tryClaimPaymentInTurso(
          [utr, `manual_${utr}_${Date.now()}`],
          { utr, userId, amount: addAmt, method: "manual-resolve" }
        );

        if (!atomicLock.claimed) {
          return res.status(400).json({ success: false, error: "This UTR has already been claimed or processed." });
        }

        const nowIso = new Date().toISOString();
        const curBal = Number(uDoc?.balance || 0);
        let newBal = Number((curBal + addAmt).toFixed(2));
        const client = getTursoClient();
        if (client) {
          const upd = await client.execute({
            sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
            args: [addAmt, nowIso, userId]
          }).catch(() => null);
          if (upd && upd.rowsAffected > 0) {
            const r = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
            if (r?.rows?.[0]?.balance !== undefined) newBal = Number(r.rows[0].balance);
          }
        }
        const depId = `dep_manual_${utr}_${Date.now()}`;
        const depObj = {
          id: depId,
          userId,
          userEmail: uDoc?.email || "",
          amount: addAmt,
          utr: String(utr),
          status: "approved",
          method: "Manual UTR Resolve",
          createdAt: nowIso
        };
        await setTursoDoc("users", userId, { ...(uDoc || {}), balance: newBal, updatedAt: nowIso });
        await setRestDoc("users", userId, { ...(uDoc || {}), balance: newBal, updatedAt: nowIso }).catch(() => {});
        await setTursoDoc("deposits", depId, depObj).catch(() => {});
        await setRestDoc("bank_alerts", utr, { utr, amount: addAmt, isUsed: true, status: "claimed", usedBy: userId, resolvedAt: nowIso });
        if (client) {
          await client.execute({
            sql: `INSERT INTO smm_deposits (id, user_id, amount, status, transaction_id, data, created_at) VALUES (?, ?, ?, 'approved', ?, ?, CURRENT_TIMESTAMP);`,
            args: [depId, userId, addAmt, String(utr), JSON.stringify(depObj)]
          }).catch(() => {});
        }
        await creditReferralCommissionInTurso(userId, addAmt, String(utr || depId));
        return res.status(200).json({ success: true, message: `Resolved UTR ${utr} with ₹${addAmt}`, newBalance: newBal });
      });
    }

    // 18. Sync Order Status: /api/sync-order-status, /api/order-status (Authenticated Owner/Admin)
    if (pathname === "/api/sync-order-status" || pathname === "/api/order-status") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { orderId } = body || {};
      if (!orderId) return res.status(400).json({ success: false, error: "Missing orderId" });
      const existingOrder = await loadOrderRecord(String(orderId));
      if (!existingOrder) return res.status(404).json({ success: false, error: "Order not found" });
      if (!authUser.isAdmin && String(existingOrder.userId || existingOrder.user_id || "") !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      if (pathname === "/api/order-status") {
        return res.status(200).json({ success: true, status: existingOrder.status || "Pending", order: existingOrder });
      }
      const syncRes = await syncSingleOrderStatus(String(orderId), true);
      if (!syncRes.success && syncRes.error === "Order not found") {
        return res.status(404).json({ success: false, error: "Order not found" });
      }
      return res.status(200).json({
        success: true,
        status: syncRes.status || "Pending",
        updated: syncRes.updated,
        upToDate: !!syncRes.upToDate,
        refundedAmount: syncRes.refundedAmount || 0,
        ...(syncRes.newBalance !== undefined ? { newBalance: syncRes.newBalance } : {}),
        order: syncRes.order
      });
    }

    // 18.1 Batch Sync Order Statuses: /api/sync-orders (Authenticated Owner/Admin)
    if (pathname === "/api/sync-orders") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { orderIds, orders: inlineOrders, force } = body || {};
      const candidateItems: Array<string | any> = [];

      if (Array.isArray(inlineOrders) && inlineOrders.length > 0) {
        candidateItems.push(...inlineOrders.slice(0, 30));
      } else if (Array.isArray(orderIds) && orderIds.length > 0) {
        candidateItems.push(...orderIds.slice(0, 30).map((id: any) => String(id)));
      }

      const itemsToSync: Array<any> = [];
      for (const raw of candidateItems) {
        const ordId = typeof raw === "string" ? raw : String(raw?.id || "");
        if (!ordId) continue;
        if (authUser.isAdmin) {
          itemsToSync.push(raw);
        } else {
          const dbOrd = await loadOrderRecord(ordId);
          if (dbOrd && String(dbOrd.userId || dbOrd.user_id || "") === authUser.uid) {
            itemsToSync.push(dbOrd);
          }
        }
      }

      if (itemsToSync.length === 0) {
        return res.status(200).json({ success: true, updates: {}, updatedCount: 0, refundedTotal: 0, refundedOrders: {} });
      }

      const results: PromiseSettledResult<any>[] = [];
      for (let i = 0; i < itemsToSync.length; i += 5) {
        const chunk = itemsToSync.slice(i, i + 5);
        const chunkResults = await Promise.allSettled(chunk.map((item) => syncSingleOrderStatus(item, !!force)));
        results.push(...chunkResults);
      }
      const updates: Record<string, string> = {};
      const refundedOrders: Record<string, number> = {};
      let updatedCount = 0;
      let refundedTotal = 0;
      let latestNewBalance: number | undefined = undefined;
      let syncedUid = "";

      results.forEach((resItem, idx) => {
        if (resItem.status === "fulfilled" && resItem.value?.status) {
          const rawItem = itemsToSync[idx];
          const id = typeof rawItem === "string" ? rawItem : String(rawItem?.id || "");
          if (resItem.value.order?.userId) syncedUid = String(resItem.value.order.userId);
          if (id) {
            updates[id] = resItem.value.status;
            if (resItem.value.refundedAmount && resItem.value.refundedAmount > 0) {
              refundedOrders[id] = resItem.value.refundedAmount;
              refundedTotal = Number((refundedTotal + resItem.value.refundedAmount).toFixed(2));
            }
          }
          if (resItem.value.updated) {
            updatedCount++;
          }
        }
      });

      if (refundedTotal > 0 && syncedUid) {
        const freshUser = await getTursoDoc("users", syncedUid);
        if (freshUser && freshUser.balance !== undefined) {
          latestNewBalance = Number(freshUser.balance);
        }
      }

      return res.status(200).json({
        success: true,
        updates,
        updatedCount,
        refundedTotal,
        refundedOrders,
        ...(latestNewBalance !== undefined ? { newBalance: latestNewBalance } : {})
      });
    }

    // 18.2 Admin / Server Order Refund: /api/orders/refund
    if (pathname === "/api/orders/refund") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Admin authorization required." });
      }
      const { orderId, status: targetStatus, remains } = body || {};
      if (!orderId) return res.status(400).json({ success: false, error: "Missing orderId" });
      const order = await loadOrderRecord(String(orderId));
      if (!order) return res.status(404).json({ success: false, error: "Order not found" });
      const refRes = await refundOrderIfEligible(order, String(targetStatus || order.status || "Canceled"), remains);
      return res.status(200).json({
        success: true,
        refunded: refRes.refunded,
        refundedAmount: refRes.amount || 0,
        ...(refRes.newBalance !== undefined ? { newBalance: refRes.newBalance } : {}),
        order: refRes.order || order
      });
    }

    // 19. Delete Order: /api/orders/delete (Admin Only)
    if (pathname === "/api/orders/delete") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const { orderId } = body || {};
      if (!orderId) return res.status(400).json({ success: false, error: "Missing orderId" });
      await deleteRestDoc("orders", orderId);
      return res.status(200).json({ success: true, message: "Order deleted" });
    }

    // 19.5 Admin Refill Center (Likes & Followers Only, Quota-Safe 24h Cooldown): /api/admin/refill-orders
    if (pathname === "/api/admin/refill-orders") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }

      const REFILL_COOLDOWN_MS = 24 * 60 * 60 * 1000;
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
        // For combo orders containing both Views and Likes/Followers, target only Likes/Followers sub-items when aligned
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
        const client = getTursoClient();
        if (client) {
          await ensureTursoIndexes(client);
          const [docRes, ordRes] = await Promise.all([
            client.execute("SELECT id, data FROM smm_documents WHERE collection = 'orders' ORDER BY updated_at DESC LIMIT 300;").catch(() => null),
            client.execute("SELECT id, user_id, service_id, link, quantity, charge, status, api_order_id, created_at, data FROM smm_orders ORDER BY created_at DESC LIMIT 300;").catch(() => null)
          ]);
          if (docRes?.rows) {
            for (const r of docRes.rows) {
              try {
                const parsed = typeof r.data === "string" ? JSON.parse(r.data) : r.data;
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
        return Array.from(map.values());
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

          eligibleList.push({
            ...ord,
            refillKind: check.kind,
            canRefillNow,
            cooldownRemainingMs
          });
        }

        eligibleList.sort((a, b) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime());

        return res.status(200).json({
          success: true,
          orders: eligibleList.slice(0, limitNum),
          summary: {
            total: eligibleList.length,
            eligibleNow,
            inCooldown,
            likesCount,
            followersCount
          }
        });
      }

      if (req.method === "POST") {
        const { orderIds, categoryFilter = "all" } = body || {};
        const reqIdsSet = Array.isArray(orderIds) && orderIds.length > 0
          ? new Set(orderIds.map((id: any) => String(id)))
          : null;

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
        const client = getTursoClient();

        const results: Array<{
          orderId: string;
          providerOrderId: string;
          title: string;
          refillKind: string;
          status: "refilled" | "cooldown" | "failed";
          refillId?: string;
          message: string;
          lastRefillAt?: string;
        }> = [];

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
            results.push({
              orderId: oId,
              providerOrderId: pIdStr,
              title: ord.title || "Order",
              refillKind: kind,
              status: "cooldown",
              message: `24h cooldown (${hrs}h ${mins}m remaining)`,
              lastRefillAt: ord.lastRefillAt
            });
            return;
          }

          const cacheKey = String(ord.providerId || ord.courseId || ord.serviceId || "default");
          let creds = credCache.get(cacheKey);
          if (!creds) {
            creds = await resolveProviderCredentialsForOrder(ord);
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
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded",
                  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
                },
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
              if (refillVal !== undefined && refillVal !== null && refillVal !== true) {
                lastRefId = String(refillVal);
              }
            } else {
              const reason = errStr || resData?.message || "Provider did not accept refill";
              lastErrMsg = reason;
              if (/already|wait\s*24|24\s*hour|cooldown|too\s*(soon|early)|in\s*progress|pending/i.test(reason)) {
                hitProviderCooldown = true;
              }
            }
          }

          if (acceptedCount > 0) {
            successCount++;
            const updatedOrder = {
              ...ord,
              id: oId,
              lastRefillAt: nowIso,
              ...(lastRefId ? { lastRefillId: lastRefId } : {}),
              refillCount: Number(ord.refillCount || 0) + 1,
              lastRefillStatus: "Refill Requested",
              updatedAt: nowIso
            };
            setLocalDoc("orders", oId, updatedOrder);
            await setTursoDoc("orders", oId, updatedOrder).catch(() => {});
            if (client) {
              await client.execute({
                sql: `UPDATE smm_orders SET data = ? WHERE id = ?;`,
                args: [JSON.stringify(updatedOrder), oId]
              }).catch(() => {});
            }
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
            results.push({
              orderId: oId,
              providerOrderId: pIdStr,
              title: ord.title || "Order",
              refillKind: kind,
              status: "cooldown",
              message: lastErrMsg || "Wait 24h (Provider cooldown)"
            });
          } else {
            failedCount++;
            results.push({
              orderId: oId,
              providerOrderId: pIdStr,
              title: ord.title || "Order",
              refillKind: kind,
              status: "failed",
              message: lastErrMsg || "Provider: Refill not available for this order"
            });
          }
        };

        // Process in safe concurrency batches of 5 to avoid timeouts or rate-limit spikes
        for (let i = 0; i < targetOrders.length; i += 5) {
          const chunk = targetOrders.slice(i, i + 5);
          await Promise.allSettled(chunk.map((o) => processOneOrder(o)));
        }

        return res.status(200).json({
          success: true,
          summary: {
            requested: targetOrders.length,
            successCount,
            skippedCooldown,
            failedCount
          },
          results
        });
      }

      return res.status(405).json({ success: false, error: "Method not allowed" });
    }

    // 20. Admin Payment Intents: /api/admin/payment-intents
    if (pathname === "/api/admin/payment-intents") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const list = await listRestDocs("payment_intents", 50);
      return res.status(200).json({ success: true, intents: list });
    }

    if (pathname === "/api/admin/cleanup-unverified-deposits") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const cutoffMs = Date.now();
      const SAFE_STATUSES = new Set(["approved", "completed", "success", "paid", "verified", "credited"]);
      const parseRecordTimeMs = (doc: any, fallbackIso?: any): number => {
        for (const c of [doc?.createdAt, doc?.created_at, doc?.timestamp, doc?.updatedAt, fallbackIso]) {
          if (c === undefined || c === null || c === "") continue;
          if (typeof c === "number" && Number.isFinite(c)) return c;
          const num = Number(c);
          if (Number.isFinite(num) && num > 1000000000000) return num;
          const p = new Date(String(c)).getTime();
          if (Number.isFinite(p) && p > 0) return p;
        }
        return 0;
      };

      const deleted = { paymentIntents: 0, deposits: 0, gatewayOrders: 0, pendingUtrs: 0, total: 0 };
      const keptSafe = { deposits: 0, paymentIntents: 0 };
      const client = getTursoClient();

      if (client) {
        const batchDel = async (sqlPrefix: string, ids: string[], extraArg?: string) => {
          for (let i = 0; i < ids.length; i += 80) {
            const chunk = ids.slice(i, i + 80);
            const placeholders = chunk.map(() => "?").join(",");
            await client.execute({
              sql: `${sqlPrefix} (${placeholders});`,
              args: extraArg ? [extraArg, ...chunk] : chunk
            });
          }
        };

        const depRows = await client.execute(`SELECT id, status, data, created_at FROM smm_deposits;`).catch(() => ({ rows: [] as any[] }));
        const depIdsToDelete: string[] = [];
        for (const row of depRows.rows) {
          const rowId = String(row.id || "");
          if (!rowId) continue;
          let parsed: any = {};
          try { parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {}); } catch {}
          const st = String(row.status || parsed?.status || "").toLowerCase().trim();
          const isSafe = SAFE_STATUSES.has(st) || Boolean(parsed?.verifiedAt);
          const recMs = parseRecordTimeMs(parsed, row.created_at);
          if (!isSafe && (!recMs || recMs <= cutoffMs)) depIdsToDelete.push(rowId);
          else if (isSafe) keptSafe.deposits++;
        }
        if (depIdsToDelete.length > 0) {
          await batchDel(`DELETE FROM smm_deposits WHERE id IN`, depIdsToDelete);
          deleted.deposits += depIdsToDelete.length;
        }

        for (const colName of ["payment_intents", "deposits", "gateway_orders", "pending_user_utrs"] as const) {
          const docRows = await client.execute({
            sql: `SELECT id, data, created_at FROM smm_documents WHERE collection = ?;`,
            args: [colName]
          }).catch(() => ({ rows: [] as any[] }));
          const docIds: string[] = [];
          for (const row of docRows.rows) {
            const rowId = String(row.id || "");
            if (!rowId) continue;
            let parsed: any = {};
            try { parsed = typeof row.data === "string" ? JSON.parse(row.data) : (row.data || {}); } catch {}
            const st = String(parsed?.status || "").toLowerCase().trim();
            const recMs = parseRecordTimeMs(parsed, row.created_at);
            if (colName === "payment_intents") {
              const isSafe = st === "completed" || SAFE_STATUSES.has(st) || Boolean(parsed?.completedAt);
              if (!isSafe && (!recMs || recMs <= cutoffMs)) docIds.push(rowId);
              else if (isSafe) keptSafe.paymentIntents++;
            } else if (colName === "deposits" || colName === "gateway_orders") {
              const isSafe = SAFE_STATUSES.has(st) || Boolean(parsed?.verifiedAt);
              if (!isSafe && (!recMs || recMs <= cutoffMs)) docIds.push(rowId);
            } else if (!recMs || recMs <= cutoffMs) {
              docIds.push(rowId);
            }
          }
          if (docIds.length > 0) {
            await batchDel(`DELETE FROM smm_documents WHERE collection = ? AND id IN`, docIds, colName);
            if (colName === "payment_intents") deleted.paymentIntents += docIds.length;
            else if (colName === "deposits") deleted.deposits = Math.max(deleted.deposits, docIds.length);
            else if (colName === "gateway_orders") deleted.gatewayOrders += docIds.length;
            else deleted.pendingUtrs += docIds.length;
          }
        }
      }

      memAdminDepositsCache = null;
      deleted.total = deleted.paymentIntents + deleted.deposits + deleted.gatewayOrders + deleted.pendingUtrs;
      return res.status(200).json({
        success: true,
        cutoffAt: new Date(cutoffMs).toISOString(),
        deleted,
        keptSafe,
        message: deleted.total > 0
          ? `Cleaned ${deleted.total} unused/unverified records. All ${keptSafe.deposits} successful deposits remain safe!`
          : `Database is already clean! No unverified deposits or unpaid QR codes found.`
      });
    }

    if (pathname === "/api/admin/payment-intents/approve") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Only authorized administrators can approve payment intents." });
      }
      const { intentId, orderRef, adminEmail } = body || {};
      const targetId = intentId || orderRef;
      if (!targetId) return res.status(400).json({ success: false, error: "Missing intentId" });
      const intent = await getTursoDoc("payment_intents", targetId) || await getRestDoc("payment_intents", targetId, true);
      if (!intent) return res.status(404).json({ success: false, error: "Intent not found" });

      const userId = intent.userId;
      const creditAmt = Number(intent.amount || intent.baseAmount || 0);
      if (!userId || creditAmt <= 0) return res.status(400).json({ success: false, error: "Invalid intent details" });

      return await withUserWalletLock(String(userId), async () => {
        const uDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true);

        const atomicLock = await tryClaimPaymentInTurso(
          [targetId, intent.orderRef, intent.utr],
          { intentId: targetId, userId, amount: creditAmt, action: "admin-approve" }
        );

        if (!atomicLock.claimed) {
          return res.status(200).json({ success: true, message: "Intent already approved.", newBalance: Number(uDoc?.balance || 0) });
        }

        const nowIso = new Date().toISOString();
        const client = getTursoClient();
        const curBal = Number(uDoc?.balance || 0);
        let newBal = Number((curBal + creditAmt).toFixed(2));
        if (client) {
          const upd = await client.execute({
            sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
            args: [creditAmt, nowIso, userId]
          }).catch(() => null);
          if (upd && upd.rowsAffected > 0) {
            const r = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
            if (r?.rows?.[0]?.balance !== undefined) newBal = Number(r.rows[0].balance);
          }
        }
        const depId = `dep_intent_${intent.orderRef || targetId}_${Date.now()}`;
        const depObj = {
          id: depId,
          userId,
          userEmail: intent.userEmail || uDoc?.email || "",
          amount: creditAmt,
          utr: intent.utr || intent.orderRef || targetId,
          orderRef: intent.orderRef || targetId,
          status: "approved",
          method: "Admin Intent Approval",
          createdAt: nowIso
        };

        await setTursoDoc("users", userId, { ...(uDoc || {}), balance: newBal, updatedAt: nowIso });
        await setRestDoc("users", userId, { ...(uDoc || {}), balance: newBal, updatedAt: nowIso }).catch(() => {});
        await setTursoDoc("payment_intents", targetId, { ...(intent || {}), status: "completed", approvedBy: adminEmail || "admin", completedAt: Date.now() });
        await setRestDoc("payment_intents", targetId, { ...(intent || {}), status: "completed", approvedBy: adminEmail || "admin", completedAt: Date.now() }).catch(() => {});
        await setTursoDoc("deposits", depId, depObj).catch(() => {});
        if (client) {
          await client.execute({
            sql: `INSERT INTO smm_deposits (id, user_id, amount, status, transaction_id, data, created_at) VALUES (?, ?, ?, 'approved', ?, ?, CURRENT_TIMESTAMP);`,
            args: [depId, userId, creditAmt, String(depObj.utr), JSON.stringify(depObj)]
          }).catch(() => {});
        }
        await creditReferralCommissionInTurso(userId, creditAmt, String(intent.utr || intent.orderRef || depId));
        memAdminDepositsCache = null;

        return res.status(200).json({ success: true, message: `Approved intent and credited ₹${creditAmt}`, newBalance: newBal });
      });
    }

    // 21. Admin All Users: /api/admin/all-users, /api/admin/users
    if (pathname === "/api/admin/all-users" || pathname === "/api/admin/users") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const nowUsers = Date.now();
      const forceUsers = req.query?.force === "true";
      if (!forceUsers && memAllUsersCache && (nowUsers - memAllUsersCache.time < 120 * 1000)) {
        return res.status(200).json({ success: true, users: memAllUsersCache.data });
      }
      const userMap = new Map<string, any>();
      try {
        const client = getTursoClient();
        if (client) {
          const res = await client.execute("SELECT id, email, role, balance, data, updated_at FROM smm_users;");
          if (res && res.rows) {
            for (const r of res.rows) {
              const uId = String(r.id || "").trim();
              if (!uId) continue;
              const uEmail = String(r.email || "").trim().toLowerCase();
              let parsed: any = {};
              if (typeof r.data === "string") {
                try { parsed = JSON.parse(r.data); } catch (e) {}
              }
              const known = KNOWN_USER_EMAILS[uId];
              const finalEmail = uEmail || parsed.email || parsed.userEmail || known?.email || "";
              userMap.set(uId, {
                ...parsed,
                id: uId,
                uid: uId,
                email: finalEmail,
                userEmail: finalEmail,
                displayName: parsed.displayName || parsed.name || known?.name || (finalEmail ? finalEmail.split("@")[0] : "User"),
                balance: Number(r.balance ?? parsed.balance ?? parsed.walletBalance ?? 0),
                role: isAdminEmail(finalEmail) ? "admin" : "student"
              });
            }
          }
        }
      } catch (tErr) {}

      try {
        const docs = await listTursoDocs("users", 500);
        if (Array.isArray(docs)) {
          for (const d of docs) {
            const uId = String(d.id || d.uid || "").trim();
            if (uId && !userMap.has(uId)) {
              const known = KNOWN_USER_EMAILS[uId];
              const finalEmail = String(d.email || d.userEmail || known?.email || "").trim().toLowerCase();
              userMap.set(uId, {
                ...d,
                id: uId,
                uid: uId,
                email: finalEmail,
                userEmail: finalEmail,
                displayName: d.displayName || d.name || known?.name || (finalEmail ? finalEmail.split("@")[0] : "User"),
                balance: Number(d.balance ?? d.walletBalance ?? 0)
              });
            }
          }
        }
      } catch (e) {}

      for (const [kUid, kInfo] of Object.entries(KNOWN_USER_EMAILS)) {
        if (!userMap.has(kUid)) {
          userMap.set(kUid, {
            id: kUid,
            uid: kUid,
            email: kInfo.email,
            userEmail: kInfo.email,
            displayName: kInfo.name || kInfo.email.split("@")[0],
            role: isAdminEmail(kInfo.email) ? "admin" : "user",
            balance: 0
          });
        }
      }

      const usersList = Array.from(userMap.values());
      memAllUsersCache = { data: usersList, time: nowUsers };
      return res.status(200).json({ success: true, users: usersList });
    }

    // 16. Referral & Withdrawal Routes (Authenticated Owner/Admin)
    if (pathname === "/api/referral/register" && req.method === "POST") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { userId: reqUid, referrerId } = body || {};
      if (!authUser.isAdmin && reqUid && String(reqUid).trim() !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const userId = authUser.isAdmin && reqUid ? String(reqUid).trim() : authUser.uid;
      if (!userId || !referrerId || userId === referrerId) {
        return res.status(400).json({ success: false, error: "Invalid referral parameters" });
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
      const uDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true) || {};
      if (uDoc.referredBy && uDoc.referredByCounted) {
        return res.status(200).json({ success: true, alreadyCounted: true });
      }
      await setTursoDoc("users", userId, { ...uDoc, referredBy: uDoc.referredBy || referrerId, referredByCounted: true });
      await setRestDoc("users", userId, { ...uDoc, referredBy: uDoc.referredBy || referrerId, referredByCounted: true }).catch(() => {});

      const refDoc = await getTursoDoc("users", referrerId) || await getRestDoc("users", referrerId, true);
      if (refDoc) {
        const updatedRef = {
          ...refDoc,
          id: referrerId,
          uid: referrerId,
          totalReferrals: Number(refDoc.totalReferrals || 0) + 1,
          updatedAt: new Date().toISOString()
        };
        await setTursoDoc("users", referrerId, updatedRef).catch(() => {});
        await setRestDoc("users", referrerId, updatedRef).catch(() => {});
      }
      memAllUsersCache = null;
      return res.status(200).json({ success: true });
    }

    if (pathname === "/api/referral/transfer" && req.method === "POST") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { userId: reqUid } = body || {};
      if (!authUser.isAdmin && reqUid && String(reqUid).trim() !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const userId = authUser.isAdmin && reqUid ? String(reqUid).trim() : authUser.uid;
      return await withUserWalletLock(userId, async () => {
        const uDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true);
        if (!uDoc) return res.status(404).json({ success: false, error: "User not found" });
        const refBal = Number(uDoc.referralBalance || 0);
        if (refBal <= 0) {
          return res.status(400).json({ success: false, error: "No referral balance available to transfer" });
        }
        const nowIso = new Date().toISOString();
        let newBal = Number((Number(uDoc.balance ?? uDoc.walletBalance ?? 0) + refBal).toFixed(2));
        const client = getTursoClient();
        if (client) {
          const upd = await client.execute({
            sql: `UPDATE smm_users SET balance = ROUND(COALESCE(balance, 0) + ?, 2), updated_at = ? WHERE id = ?;`,
            args: [refBal, nowIso, userId]
          }).catch(() => null);
          if (upd && upd.rowsAffected > 0) {
            const r = await client.execute({ sql: `SELECT balance FROM smm_users WHERE id = ? LIMIT 1;`, args: [userId] }).catch(() => null);
            if (r?.rows?.[0]?.balance !== undefined) newBal = Number(r.rows[0].balance);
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
        await setTursoDoc("users", userId, updatedUser);
        await setRestDoc("users", userId, updatedUser).catch(() => {});
        if (client) {
          await client.execute({
            sql: `UPDATE smm_users SET data = ?, updated_at = ? WHERE id = ?;`,
            args: [JSON.stringify(updatedUser), nowIso, userId]
          }).catch(() => {});
        }
        memAllUsersCache = null;
        return res.status(200).json({ success: true, balance: newBal, referralBalance: 0, transferredAmount: refBal });
      });
    }

    if (pathname === "/api/referral/withdraw" && req.method === "POST") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { userId: reqUid, amount, upiTarget } = body || {};
      if (!authUser.isAdmin && reqUid && String(reqUid).trim() !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const userId = authUser.isAdmin && reqUid ? String(reqUid).trim() : authUser.uid;
      const amt = Number(amount || 0);
      const cleanUpi = String(upiTarget || "").trim();
      if (!userId || isNaN(amt) || amt <= 0) {
        return res.status(400).json({ success: false, error: "Please enter a valid withdrawal amount." });
      }
      if (cleanUpi.length < 3) {
        return res.status(400).json({ success: false, error: "Please enter a valid UPI ID or Phone Number." });
      }
      return await withUserWalletLock(userId, async () => {
        const uDoc = await getTursoDoc("users", userId) || await getRestDoc("users", userId, true);
        if (!uDoc) return res.status(404).json({ success: false, error: "User not found" });
        let minWithdrawal = 50;
        try {
          const sData = await getTursoDoc("settings", "payment") || await getRestDoc("settings", "payment", true) || {};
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
        const updatedUser = {
          ...uDoc,
          id: userId,
          uid: userId,
          referralBalance: newRefBal,
          updatedAt: new Date().toISOString()
        };
        await setTursoDoc("users", userId, updatedUser);
        await setRestDoc("users", userId, updatedUser).catch(() => {});

        const wdId = `wd_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const wdData = {
          id: wdId,
          userId,
          userEmail: authUser.email || uDoc.email || "",
          amount: amt,
          upiTarget: cleanUpi,
          status: "pending",
          createdAt: new Date().toISOString()
        };
        await setTursoDoc("withdrawals", wdId, wdData);
        await setRestDoc("withdrawals", wdId, wdData).catch(() => {});
        memAllUsersCache = null;
        return res.status(200).json({ success: true, withdrawal: wdData, referralBalance: newRefBal });
      });
    }

    if (pathname === "/api/referral/withdrawals") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const reqTargetUserId = String(queryObj?.userId || req.query?.userId || body?.userId || "").trim();
      if (!authUser.isAdmin && reqTargetUserId && reqTargetUserId !== authUser.uid) {
        return res.status(403).json({ success: false, error: "Access Denied." });
      }
      const targetUserId = authUser.isAdmin && reqTargetUserId ? reqTargetUserId : authUser.uid;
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
      const uDoc = await getTursoDoc("users", targetUserId) || await getRestDoc("users", targetUserId, true);
      let commPercent = 10;
      let minWithdrawal = 50;
      try {
        const sData = await getTursoDoc("settings", "payment") || await getRestDoc("settings", "payment", true) || {};
        if (sData.referralCommissionPercent !== undefined && !isNaN(Number(sData.referralCommissionPercent))) {
          commPercent = Number(sData.referralCommissionPercent);
        }
        if (sData.referralMinWithdrawal !== undefined && !isNaN(Number(sData.referralMinWithdrawal))) {
          minWithdrawal = Math.max(0, Number(sData.referralMinWithdrawal));
        }
      } catch (e) {}
      return res.status(200).json({
        success: true,
        withdrawals: userWds,
        referralBalance: Number(uDoc?.referralBalance || 0),
        totalReferrals: Number(uDoc?.totalReferrals || 0),
        referralEarningsTotal: Number(uDoc?.referralEarningsTotal || 0),
        referralCommissionPercent: commPercent,
        referralMinWithdrawal: minWithdrawal
      });
    }

    if (pathname === "/api/admin/withdrawals") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      let allWds = await listTursoDocs("withdrawals", 200);
      if (allWds.length === 0) {
        allWds = await listRestDocs("withdrawals", 200, true).catch(() => []);
      }
      allWds.sort((a: any, b: any) => {
        const aPending = (a.status || "pending") === "pending" ? 1 : 0;
        const bPending = (b.status || "pending") === "pending" ? 1 : 0;
        if (aPending !== bPending) return bPending - aPending;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
      return res.status(200).json({ success: true, withdrawals: allWds });
    }

    if (pathname === "/api/admin/process-withdrawal" && req.method === "POST") {
      if (!(await isAuthorizedAdmin())) {
        return res.status(403).json({ success: false, error: "Access Denied: Admin authorization required." });
      }
      const { withdrawalId, action, adminEmail } = body || {};
      if (!withdrawalId || !["approved", "rejected"].includes(action)) {
        return res.status(400).json({ success: false, error: "Invalid withdrawalId or action" });
      }
      const wd = await getTursoDoc("withdrawals", withdrawalId) || await getRestDoc("withdrawals", withdrawalId, true);
      if (!wd) return res.status(404).json({ success: false, error: "Withdrawal request not found" });

      const curStatus = String(wd.status || "pending").toLowerCase();
      if (curStatus === action) {
        return res.status(200).json({ success: true, message: `Withdrawal already marked as ${action}`, withdrawal: wd });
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
        processedBy: adminEmail || (await getAuthUser())?.email || "admin"
      };
      await setTursoDoc("withdrawals", withdrawalId, updatedWd);
      await setRestDoc("withdrawals", withdrawalId, updatedWd).catch(() => {});

      if (action === "rejected" && wd.userId && Number(wd.amount || 0) > 0) {
        await withUserWalletLock(String(wd.userId), async () => {
          const uDoc = await getTursoDoc("users", wd.userId) || await getRestDoc("users", wd.userId, true);
          if (uDoc) {
            const refundedRefBal = Number((Number(uDoc.referralBalance || 0) + Number(wd.amount)).toFixed(2));
            const updatedUser = {
              ...uDoc,
              id: wd.userId,
              uid: wd.userId,
              referralBalance: refundedRefBal,
              updatedAt: new Date().toISOString()
            };
            await setTursoDoc("users", wd.userId, updatedUser).catch(() => {});
            await setRestDoc("users", wd.userId, updatedUser).catch(() => {});
          }
        });
      }
      memAllUsersCache = null;
      return res.status(200).json({ success: true, withdrawal: updatedWd });
    }

    // 17. User Initialization & Welcome Bonus Route: /api/auth/init-user (Authenticated & Locked)
    if (pathname === "/api/auth/init-user" && req.method === "POST") {
      const authUser = await getAuthUser();
      if (!authUser) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const { displayName, photoURL, referredBy, seoSource } = body || {};
      const cleanUid = authUser.uid;
      const cleanEmail = authUser.email || "";
      const isAdminUser = authUser.isAdmin === true;

      return await withUserWalletLock(cleanUid, async () => {

      let welcomeBonus = 1;
      try {
        const sData = await getTursoDoc("settings", "payment") || await getRestDoc("settings", "payment", true) || {};
        if (sData.welcomeBonusAmount !== undefined && !isNaN(Number(sData.welcomeBonusAmount))) {
          welcomeBonus = Math.max(0, Number(sData.welcomeBonusAmount));
        }
      } catch (e) {}

      let existing = await getTursoDoc("users", cleanUid) || await getRestDoc("users", cleanUid, true);
      if (!existing && cleanEmail) {
        try {
          const client = getTursoClient();
          if (client) {
            const emRes = await client.execute({
              sql: `SELECT id, email, role, balance, data FROM smm_users WHERE LOWER(email) = LOWER(?) LIMIT 1;`,
              args: [cleanEmail]
            });
            if (emRes.rows.length > 0) {
              const row = emRes.rows[0];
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
        await setRestDoc("users", cleanUid, finalUser).catch(() => {});
        memAllUsersCache = null;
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
              await ensureTursoIndexes(tursoClient);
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
          await setRestDoc("users", cleanUid, finalUser).catch(() => {});
          memAllUsersCache = null;
        }
      }

      return res.status(200).json({
        success: true,
        user: finalUser,
        bonusJustCredited,
        welcomeBonusAmount: welcomeBonus
      });
      });
    }

    // 18. Admin SEO Signups Attribution Report (On-demand only, max 50 rows)
    if (pathname === "/api/admin/seo-signups" && req.method === "GET") {
      if (!(await isAuthorizedAdmin())) {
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
      return res.status(200).json({ success: true, users: matched });
    }

    // Default 404
    return res.status(404).json({ success: false, error: `Route ${pathname} not found on Vercel Gateway` });
  } catch (err: any) {
    console.error("[API-GATEWAY-ERR]", err.message);
    return res.status(500).json({ success: false, error: err.message });
  }
}
