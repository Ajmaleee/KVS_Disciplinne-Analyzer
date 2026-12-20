# KVS Discipline Analytics

Uniform-defaulter tracking and weekly Principal reporting. React + Vite + Tailwind frontend, Cloudflare Pages Functions API,
a scheduled Cloudflare Worker, Firestore (REST), Gemini (OCR), Resend (email).

**Photos are never stored.** They are resized in the browser, sent to Gemini in memory, and discarded. Only extracted JSON is saved.
Records are append-only: there is no edit or delete in the app.

## 1. Firebase
1. console.firebase.google.com > Add project (Analytics not needed).
2. Build > Firestore Database > Create database > **Production mode**, pick a region (asia-south1 Mumbai is a good choice).
3. Firestore > Rules: paste `firestore.rules` and publish. It denies all client access; the backend uses a service account.
4. Project settings > Service accounts > **Generate new private key**. From the JSON you need `client_email` and `private_key`.
5. Firestore needs no manual indexes for this app: every query uses a single field. `firestore.indexes.json` is intentionally empty.
6. Put the project id in `wrangler.toml` and `worker/wrangler.toml` (`FIRESTORE_PROJECT_ID`).

## 2. Gemini
aistudio.google.com/apikey > Create API key. Default model is `gemini-2.5-flash`; set `GEMINI_MODEL` to change it.
Check Google's current model list: older model names are retired over time.

## 3. Resend
1. resend.com > Domains > Add your domain (a school or personal domain you control; you cannot verify a gmail.com address).
2. Add the DNS records Resend shows (SPF, DKIM) at your DNS provider; click Verify.
3. API Keys > Create key (Sending access is enough).
4. `RESEND_FROM_EMAIL` must use the verified domain, e.g. `KVS Reports <reports@yourdomain.in>`.

## 4. Cloudflare Pages (frontend + API)
1. Push this repo to GitHub (never commit `.dev.vars`; it is in `.gitignore`).
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > select the repo.
3. Build command `npm run build`, output directory `dist`. Node 20+.
4. Settings > Variables and Secrets (Production): add as **Secrets**:
   `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (paste the key including the BEGIN/END lines; `\n` escapes also work),
   `SESSION_SECRET` (32+ random characters), `ACCESS_KEY` (initial shared key), `ADMIN_KEY` (different from ACCESS_KEY),
   `GEMINI_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `PRINCIPAL_EMAIL`. Add `FIRESTORE_PROJECT_ID` as a plain variable.
5. Redeploy. Each push to the main branch deploys automatically.

## 5. Scheduled Worker (weekly report)
The Worker lives in `worker/` and shares code with the Pages Functions.
```
cd worker
npx wrangler deploy
# then set the same secrets on the Worker:
npx wrangler secret put FIREBASE_CLIENT_EMAIL   # repeat for FIREBASE_PRIVATE_KEY, RESEND_API_KEY, RESEND_FROM_EMAIL, PRINCIPAL_EMAIL
```
The Worker has no GEMINI or session secrets. `FIRESTORE_PROJECT_ID` is in `worker/wrangler.toml`.
**Cron:** `0,30 * * * *` (every 30 minutes, UTC). Each tick checks the day/time configured in Settings in Asia/Kolkata
(default Monday 07:30), then sends the previous Monday to Sunday report once. The send is idempotent per week (log id `weekly-<Monday>`),
so repeated ticks never send twice, and a failed send is retried automatically on the next ticks that day. Delivery can be up to 30 minutes late.
To let GitHub deploy the Worker too, add a second Cloudflare Workers Builds project with root directory `worker`.

## 6. First run
1. Open the site and sign in with `ACCESS_KEY`.
2. Settings: set the Principal email, schedule, school name; check System status is green.
3. Reports > **Send test email**. Confirm it arrives before relying on the schedule.
4. Upload Records: upload a photo of a synthetic list first.

## Local development
`npm install`, copy `.env.example` to `.dev.vars` and fill it, `npm run build && npm run pages:dev`. `npm test` and `npm run typecheck`.

## Security notes
- Shared key checked server-side (PBKDF2 once rotated); HttpOnly + Secure + SameSite=Strict cookie, 12-hour expiry; 5 failed logins per IP per 15 minutes.
- Every `/api` route except login requires a valid session; cross-origin writes are rejected. Key rotation needs `ADMIN_KEY` and invalidates all sessions.
- Firestore rules deny all client access. No secret is in the frontend bundle (verified by scan).
- Audit log (`auditLogs`) records uploads, report sends and settings changes.
- Use synthetic data while testing. Student names appear only in the PDF attachment (if enabled) and the signed-in app, never in the email body.

## Known limits
- Dashboard figures are computed from range-bounded Firestore queries, not pre-aggregated documents. Fine for a school's volume (thousands of records a year); revisit if you exceed ~20,000 records in one selected range.
- The same student recorded once with a section and once without is treated as two students. Names read with different spellings by the AI can also split a student; the AI is told to copy names exactly.
- PDF uses standard Latin fonts: Hindi/Devanagari names show as "?" in the PDF (they display correctly in the app, CSV and Excel).
- Rate limiting is a Firestore counter, not atomic under heavy concurrency; adequate for a shared-key login.
