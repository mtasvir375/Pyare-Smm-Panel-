# Security Summary

This security audit and hardening pass focused on protecting wallet balances, payment verification, referral payouts, order placement, provider credentials, and database access across **Pyare SMM Panel** so that no user can inflate wallet funds or place unpaid orders via browser DevTools, forged headers, direct HTTP calls, webhook spoofing, or direct database requests.

## Key Vulnerabilities Identified & Remediated

1. **Forged Header & Hardcoded Admin Secret Removal**
   - Removed reliance on spoofable `x-admin-email`, `x-user-email`, and hardcoded `x-admin-secret` headers across backend routes (`server.ts`, `api/*.ts`) and frontend clients (`src/lib/tursoClient.ts`, `src/lib/dbClient.ts`, `src/pages/Admin.tsx`, `src/components/admin/SeoTrackerTab.tsx`, `src/components/admin/TelegramBotTab.tsx`).
   - Enforced Firebase ID token (`Authorization: Bearer <token>`) verification with verified email checks (`email_verified === true`) and server-side admin verification on all privileged endpoints (`/api/admin/*`, `/api/orders/refund`, `/api/providers`, `/api/test-provider`, `/api/sms-forwarder/manual-resolve`, `/api/sms-forwarder/test-parse`).
   - Removed all hardcoded fallback secrets (`smm_master_admin...`, hardcoded SMM provider API keys, Telegram bot token in `src/components/payment/InstantZeroUtrPayment.tsx`, and `.env.example` secret defaults).

2. **Atomic Wallet Balance & Order Deduction Integrity**
   - Server-side order placement (`/api/orders`, `/api/proxy-provider`) requires authenticated user tokens, derives unit pricing strictly from authoritative server service records (`courses` / `services`), validates quantities (`>= 1` and within min/max limits), and performs atomic SQL wallet deduction inside per-user wallet locks (`withUserWalletLockServer`) before provider submission.
   - Fixed scoping on `refundIfDeducted` inside `transmitOrderToProviderDirect` (`server.ts`) so provider failures refund only when balance deduction actually occurred and is guarded against double refunds.

3. **Payment Verification, Anti-Replay & Webhook Authentication**
   - Removed insecure client-side QR intent fallback writes in `src/components/payment/InstantZeroUtrPayment.tsx`; intent creation and UTR verification now run strictly through authenticated server endpoints (`/api/payments/create-intent`, `/api/wallet/verify-utr`, `/api/deposits/submit-manual`).
   - Enforced cryptographic signature/checksum/secret verification and atomic claim locking (`isPaymentClaimedInTurso`, `tryClaimPaymentInTurso`) across payment gateways and webhooks (`/api/telegram-webhook`, `/api/sms-forwarder`, `/api/sms-webhook`, `/api/webhooks/phonepe`, `/api/razorpay/verify`). Fixed `isPaymentClaimedInTurso(cleanUtr)` string argument typing in `server.ts`.
   - Restricted `/api/settings` public output to non-sensitive display settings (`upiId`, `merchantName`, `instantQrEnabled`, `manualQrEnabled`), stripping gateway secrets, bot tokens, and provider API keys.

4. **Referral Transfer & Withdrawal Protection**
   - Enforced authenticated bearer identity, non-negative server-checked balances, and per-user locking on `/api/referral/transfer` and `/api/referral/withdraw`.

5. **Database Proxy & Firestore Rules Lockdown**
   - Hardened `/api/db/get`, `/api/db/list`, `/api/db/set`, and `/api/db/delete` to block unauthenticated writes, prevent privilege escalation (`role`, `balance`, `referralBalance` modifications by non-admins), and restrict cross-user reads.
   - Rewired user API key management in `src/pages/Profile.tsx` from direct collection reads/writes to authenticated `GET`/`POST /api/user/api-key`.
   - Hardened `firestore.rules` with top-level default deny (`allow read, write: if false;`), verified-email auth checks, strict owner-only reads on user/order/deposit/transaction/withdrawal collections, server/admin-only financial mutations, and full admin-only lockdown on `settings`, `providers`, `bank_alerts`, `sms_forwarder_*`, `pending_user_utrs`, `api_keys`, `logs`, `gateway_orders`, `claimed_payments`, and `used_utrs`. Updated `firebase-blueprint.json` and deployed live rules.

## PoC Verification

All checks below were executed after final edits, build/type-check completion, and server restart on `http://127.0.0.1:3000`:

1. **Build & Type Verification**
   - `compile_applet` (`vite build`): **Succeeded** (`Build succeeded - the applet is compiled`).
   - `lint_applet` (`tsc --noEmit`): **Exited 0** (`Linting completed successfully`).

2. **Public Route Sanitization (`GET /api/settings`)**
   - `GET /api/health` -> `HTTP 200` (`{"status":"ok","databaseId":"ai-studio-f36429fa-50a3-4e58-b960-86b1e1d0141c"}`)
   - `GET /api/courses` -> `HTTP 200` (sanitized service catalog)
   - `GET /api/settings` -> `HTTP 200` (`{"upiId":"mdsaudalam621@okicici","merchantName":"Pyare SMM Panel","instantQrEnabled":true,"manualQrEnabled":false}` — verified zero secret keys/tokens present in response).

3. **Forged Admin Header & DB Proxy Rejection (`curl` with spoofed `x-admin-email`, `x-user-email`, `x-admin-secret`)**
   - `POST /api/admin/add-balance` -> `HTTP 403` (`{"success":false,"error":"Access Denied."}`)
   - `POST /api/admin/update-balance` -> `HTTP 403` (`{"success":false,"error":"Access Denied: Authenticated administrator access required."}`)
   - `POST /api/admin/process-deposit` -> `HTTP 403` (`{"success":false,"error":"Access Denied: Administrator authentication required."}`)
   - `POST /api/sms-forwarder/manual-resolve` -> `HTTP 403` (`{"error":"Access Denied: Admin authentication required."}`)
   - `POST /api/sms-forwarder/test-parse` -> `HTTP 403` (`{"success":false,"error":"Access Denied: Admin authorization required."}`)
   - `POST /api/orders/refund` -> `HTTP 403` (`{"success":false,"error":"Admin authorization required"}`)
   - `GET /api/admin/refill-orders` -> `HTTP 403` (`{"success":false,"error":"Admin authorization required"}`)
   - `POST /api/test-provider` -> `HTTP 403` (`{"success":false,"error":"Access Denied: Admin authorization required."}`)
   - `POST /api/db/set` (forged balance/role escalation payload) -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `POST /api/db/delete` (forged admin header) -> `HTTP 403` (`{"error":"Access Denied: Admin authorization required."}`)

4. **Unauthenticated Order, Payment, Referral & Sensitive Read Rejections**
   - `POST /api/orders` -> `HTTP 401` (`{"error":"Authentication required to place orders."}`)
   - `POST /api/proxy-provider` -> `HTTP 401` (`{"success":false,"error":"Authentication required to place or transmit orders."}`)
   - `POST /api/wallet/verify-utr` -> `HTTP 401` (`{"success":false,"error":"Authentication required."}`)
   - `POST /api/payments/create-intent` -> `HTTP 401` (`{"success":false,"error":"Authentication required."}`)
   - `POST /api/razorpay/create-order` -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `POST /api/razorpay/verify` -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `POST /api/phonepe/create-order` -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `POST /api/paytm/create-order` -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `POST /api/deposits/submit-manual` -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `POST /api/referral/transfer` -> `HTTP 401` (`{"success":false,"error":"Authentication required."}`)
   - `POST /api/referral/withdraw` -> `HTTP 401` (`{"success":false,"error":"Authentication required."}`)
   - `GET /api/user/api-key` -> `HTTP 401` (`{"success":false,"error":"Authentication required."}`)
   - `POST /api/db/get` -> `HTTP 403` (`{"error":"Access Denied: Cannot read another user profile."}`)
   - `POST /api/db/list` -> `HTTP 401` (`{"error":"Authentication required."}`)
   - `GET /api/providers` -> `HTTP 403` (`{"success":false,"error":"Access Denied: Admin authorization required."}`)

5. **Unauthenticated Webhook Spoofing Rejections**
   - `POST /api/telegram-webhook` -> `HTTP 403` (`{"ok":false,"error":"Forbidden: Invalid webhook secret token"}`)
   - `POST /api/sms-forwarder` -> `HTTP 401` (`{"success":false,"error":"Unauthorized: Invalid or missing SMS webhook secret"}`)
   - `POST /api/sms-webhook` -> `HTTP 401` (`{"success":false,"error":"Unauthorized: Invalid or missing SMS webhook secret"}`)
   - `POST /api/webhooks/phonepe` -> `HTTP 403` (`{"error":"Unauthorized PhonePe webhook"}`)

6. **Dependency Audit (`npm audit --audit-level=moderate`)**
   - Observed **53 vulnerabilities** (3 low, 19 moderate, 25 high, 6 critical) across upstream dependency trees (`tar`, `uuid`/`firebase-admin` transitive chain, `vite`, `websocket-driver`, `ws`, `zod`). Recommend scheduling non-breaking dependency updates via `npm audit fix` where compatible.
