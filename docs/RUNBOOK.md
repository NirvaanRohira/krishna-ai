# Kanha operations runbook

Plain steps for the things that keep the product safe: database changes, a staging copy, backups, scheduled jobs, deploys, rollbacks, and what to do in an incident.

---

## 1. Running database migrations

Migrations live in `supabase/migrations/`, one SQL file per change, applied in filename order. **Every migration is tested on a real Postgres in CI** (`__tests__/db/`): it applies the whole chain, then proves the security rules hold (users can't see each other's chats, can't raise their own quota, and so on). If that test is green, the SQL is known to apply.

Two migrations are waiting to be applied, **in this order**:

1. `20261031000000_security_privacy_hardening.sql` — indexes, stricter RLS, consent ledger, atomic memory
2. `20261101000000_quotas_usage_retention.sql` — plans and quotas, usage metering, atomic chat save, memory clearing, retention

**Apply them before deploying the new code.** The new code calls functions these migrations create. Both are additive: old code keeps working once they're applied.

### Option A: Supabase dashboard (no tools needed)

1. **Back up first:** Dashboard → Database → Backups → confirm last night's backup exists. On the free plan there are no backups, so run `pg_dump` (Option B, step 2) first.
2. Dashboard → SQL Editor → New query.
3. Paste the full contents of the first file → **Run**. It should say "Success. No rows returned".
4. Repeat with the second file.
5. Check: Database → Functions should list `consume_quota`, `save_exchange`, `append_previous_guidance`, `clear_my_memory`.
6. Record it: run `select * from supabase_migrations.schema_migrations order by version desc limit 5;`. If the two new versions aren't listed, insert them so the CLI stays in sync:
   ```sql
   insert into supabase_migrations.schema_migrations (version, name) values
     ('20261031000000', 'security_privacy_hardening'),
     ('20261101000000', 'quotas_usage_retention')
   on conflict do nothing;
   ```

### Option B: Supabase CLI (repeatable, recommended)

```bash
npm i -g supabase
```

```bash
supabase login
```

```bash
supabase link --project-ref <your-project-ref>
```

```bash
supabase db dump --linked -f backup-$(date +%F).sql
```

```bash
supabase db push --dry-run
```

```bash
supabase db push
```

The dry run lists exactly which files will apply; `db push` applies only those not applied yet.

### If something goes wrong

Each migration ends with rollback notes. Both new migrations only *add* tables, columns, functions and policies, so rolling back means dropping what they added (listed at the bottom of each file). Never edit a migration that has already been applied; write a new one.

---

## 2. A staging database (you don't have one yet; here's the cheap way)

You need somewhere to try migrations and risky changes before they touch real users' data.

1. Supabase dashboard → **New project** → name it `kanha-staging`, region **Mumbai (ap-south-1)**, free plan. It costs $0; free projects pause after a week idle, which is fine for staging.
2. Point the CLI at it and replay every migration:
   ```bash
   supabase link --project-ref <staging-ref>
   ```
   ```bash
   supabase db push
   ```
3. Load the scripture corpus into staging (the `ingest:*` scripts with staging keys in a `.env.staging.local`).
4. Deploy a staging copy of the app: on Vercel, add the staging Supabase keys as **Preview** environment variables. Every pull request then gets a preview URL backed by staging. On Cloud Run, deploy a second service `kanha-staging`.
5. Rule from now on: **migration → staging → check → production.**

Later, Supabase **Branching** (paid) can create a throwaway DB per pull request automatically.

---

## 3. Backups and restore drills

- **Pro plan:** daily backups, kept 7 days. Add PITR (point-in-time recovery, ~$100/mo) once there is revenue and real users; it lets you rewind to any minute.
- **Your own copy (free, do it weekly):** `supabase db dump --linked -f kanha-$(date +%F).sql`, stored somewhere outside Supabase (an encrypted Google Drive folder or a GCS bucket in asia-south1).
- **Restore drill, every quarter.** A backup you've never restored is a hope, not a backup.
  1. Create a scratch Supabase project.
  2. `psql "<scratch connection string>" -f kanha-YYYY-MM-DD.sql`
  3. Point a local copy of the app at it, sign in as a test user, check that chat history and the profile load.
  4. Write the date and the time it took in §8 below, then delete the scratch project.
- **Targets:** lose at most 24 hours of data (RPO), back online within 4 hours (RTO). Tighten with PITR later.

---

## 4. Scheduled jobs

| Job | When | What it does |
|---|---|---|
| `POST /api/cron?task=daily` | 06:30 IST (01:00 UTC) | Retention purge, writes today's verse (`daily_verses`), sends the morning push |
| `POST /api/cron?task=spend` | daily 21:00 IST | Estimates today's AI spend from usage counters; posts to `ALERT_WEBHOOK_URL` (Slack, Google Chat or Discord) when over `SPEND_ALERT_USD_PER_DAY`. Also looks at the OpenRouter credit |
| `POST /api/cron?task=purge` | daily 03:13 IST | Deletes conversations older than `RETENTION_MONTHS` (default 12), as the privacy notice promises |

Both need `Authorization: Bearer $CRON_SECRET` (at least 16 characters). Ways to run them; pick one:

- **Vercel Cron (set up; best while you're on Vercel):** `vercel.json` schedules both daily. Vercel sends the bearer header itself when `CRON_SECRET` is set. On Pro, change the spend check to hourly (`17 * * * *`).
- **GitHub Actions (free, off until you add the secrets):** `.github/workflows/scheduled-jobs.yml`. Add repo secrets `APP_URL` and `CRON_SECRET`; until then every run says "skipping" and passes. GitHub runs "hourly" jobs only every few hours.
- **Google Cloud Scheduler** (if on Cloud Run): create two HTTP jobs with that header.
- **Supabase pg_cron** for the purge only (Database → Extensions → enable `pg_cron`):
  ```sql
  select cron.schedule('kanha-purge', '43 21 * * *', $$ select public.purge_old_data(12) $$);
  ```

**OpenRouter credit** (`lib/credit.ts`) needs no schedule. After a chat, at most every half hour, the server reads what is left (the key's limit or the account balance, whichever ends first) and posts to `ALERT_WEBHOOK_URL` below `OPENROUTER_LOW_USD` (default 2). If OpenRouter refuses a request for want of credit, it posts at once. Each server repeats a warning after six hours at the earliest, so two servers can send the same one twice. Without `ALERT_WEBHOOK_URL` the warning is only a line in the logs (`area: credit`).

Also set **Google Cloud billing budget alerts** at 50%, 80% and 100% of your monthly budget (Billing → Budgets & alerts). That's the backstop if the app-level alert ever fails.

---

## 5. Deploys and rollbacks

- **Every push** runs CI: lint, type-check, unit, API and database tests, dependency audit, production build, end-to-end and accessibility tests. **Deploys to production only happen if CI passes** (`deploy.yml` needs `ci.yml`).
- **Rollback, Vercel:** Deployments → previous good deployment → **Promote to Production**. Takes seconds.
- **Rollback, Cloud Run:** `gcloud run services update-traffic kanha --to-revisions <previous-revision>=100`.
- **Feature kill switch:** set `KILL_SWITCH=true` to show the maintenance page and block the API instantly.
- **Database:** never roll back by restoring a backup over live data unless data was corrupted. Ship a forward migration instead.

---

## 6. Incident and data-breach response

Take this seriously: Indian law has short deadlines. **Confirm current obligations with counsel.**

1. **Contain** (minutes): rotate the leaked or suspect key (Supabase service role, Groq, Gemini, OpenRouter, TTS). Turn on `KILL_SWITCH` if user data is at risk.
2. **Assess** (first hours): what data, how many users, since when. Supabase logs, Sentry and Cloud Logging have this. Write down a timeline as you go.
3. **Report:**
   - **CERT-In**: cyber-security incidents must be reported **within 6 hours** of noticing (CERT-In Directions, 2022). Email incident@cert-in.org.in using their form.
   - **Data Protection Board of India + affected users**: notify for personal data breaches under the DPDP Act and Rules, in the manner and timelines the Rules set.
4. **Fix and learn:** patch the cause, add a test that would have caught it, update the `ship-it-right` skill.
5. **Logs:** keep security logs for at least **180 days** (CERT-In). Set Cloud Logging and Supabase log retention accordingly.

---

## 7. Secrets and environment variables

Keep secrets in the hosting platform's secret store (Vercel env or GCP Secret Manager), never in the repo. Rotate any key that has ever been pasted into chat, email or a screenshot.

| Variable | Secret? | Used for |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no (public by design) | client and server DB access under RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | **yes — highest** | account deletion and cron jobs only |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `NVIDIA_API_KEY` | yes | LLMs. The DeepSeek key is for the private trial only |
| `OPENROUTER_API_KEY` | yes | **switches on DeepSeek V4.1 Flash as Kanha's writer** (US hosts only, nothing kept). In the OpenRouter account: privacy settings on "ZDR only", input/output logging off, and a credit limit on the key. Redeploy after adding it; the log then says `[llm] ... deepseek-us=on`. Delete it and redeploy to go back to Groq |
| `LLM_PROVIDER`, `LLM_GENERATION_MODEL`, `LLM_FALLBACK`, `OPENROUTER_PROVIDERS` | no | model choice and routing |
| `GEMINI_USER_DATA` | no | `on` lets people's own words go to the Gemini API: backup replies and safety check, backup transcription. **Unset (paused) since 23 Dec 2026** because the Google project is on the unpaid tier, where Google may use and read what it receives. Set it to `on` in production, then redeploy, only after billing is on for that project. While paused, a busy Groq means "try again in a minute" |
| `EMBED_KEY` | yes | lets our server call the `embed` function for scripture search (see 7a). Without it, search is by keyword only |
| `TRIAL_KEY`, `TRIAL_ENDS` | `TRIAL_KEY` yes | the private model comparison at `/trial#<key>` (`docs/REPLY_STYLE.md`). Closed unless the key has 32+ characters and the end date is in the future. Delete both to switch it off |
| `GOOGLE_TTS_API_KEY` (and optionally `SARVAM_API_KEY`) | yes | voice (AWS Polly was removed; delete any `AWS_*` variables) |
| `TTS_PROVIDER`, `TTS_FALLBACK`, `GOOGLE_TTS_VOICE` | no | voice choice |
| `CRON_SECRET` | yes | scheduled jobs |
| `ALERT_WEBHOOK_URL` | yes | spend and low-credit alerts |
| `OPENROUTER_LOW_USD` | no | warn when less than this is left at OpenRouter (default 2) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | for payments | Dashboard → Account & Settings → API Keys. `rzp_test_…` in test mode, `rzp_live_…` when live |
| `RAZORPAY_WEBHOOK_SECRET` | for payments | Same value as the secret on the webhook (Dashboard → Webhooks → `https://<domain>/api/payments/webhook`; events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`) |
| `TTS_HD_PLANS` | no | Plans that get the Chirp 3 HD voice (default `premium`) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | for the morning verse | Web-push key pair (`node -e "console.log(require('web-push').generateVAPIDKeys())"`). Never rotate casually: a new pair silently drops every existing subscriber |
| `RESEND_API_KEY` | for email | resend.com → API Keys (sending access only). Without it, receipts and reminders are skipped and logged |
| `EMAIL_FROM` | for email | e.g. `Kanha <hello@yourdomain.in>`; the domain must be verified in Resend (SPF + DKIM DNS records) |
| `EMAIL_REPLY_TO` | no | where replies to receipts go (e.g. your support inbox) |
| `SPEND_ALERT_USD_PER_DAY`, `LLM_PRICE_IN_PER_M`, `LLM_PRICE_OUT_PER_M`, `TTS_PRICE_PER_M_CHARS`, `RETENTION_MONTHS` | no | alert thresholds and unit prices for the estimate |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | low | error monitoring (leave unset to disable) |
| `SHOW_VERSE_TEXT` | no | `true` shows verse text under answers; keep unset until `docs/CORPUS_LICENSES.md` is settled |
| `NEXT_PUBLIC_GRIEVANCE_OFFICER_NAME`, `NEXT_PUBLIC_GRIEVANCE_EMAIL` | no | required on the privacy notice |
| `APP_REVIEW_EMAIL` | no | the address Google Play's reviewers sign in with; its code is that user's password in Supabase (`docs/PLAY_STORE.md`). Unset: no such sign-in |
| `KILL_SWITCH` | no | maintenance mode |

---

## 7a. Scripture search

Tables `scripture_sections` and `scripture_passages`, filled from `data/scripture/*.txt`; search is
`match_scripture()`; the `embed` edge function turns English text into a vector (free, inside our Supabase project).

**Reload after editing the meanings** (or to fill a staging database). Takes a few minutes; one transaction, so nobody sees half a library:

```bash
EMBED_URL=https://<project>.supabase.co/functions/v1/embed EMBED_KEY=<key> npx tsx scripts/build-scripture.ts > load.sql
```

```bash
psql "$DATABASE_URL" -f load.sql
```

**Changing the library:** edit `data/scripture/*.txt`, run the tests and release. The `library` job runs after every
release and each night: it compares the files with the tables and loads what changed (`lib/scripture/sync.ts`, up
to 150 lines a run). They add and correct, and never delete: remove a withdrawn line from the tables by hand. Its log line,
`[library]`, says what was saved.

**Change `EMBED_KEY`:** make a random one (`openssl rand -hex 32`), put its SHA-256 in
`supabase/functions/embed/index.ts` and deploy that function with JWT checking off (it checks the key
itself), then set `EMBED_KEY` in Vercel and redeploy. Between the two steps search falls back to keywords.

**Is it working?** Server logs show `passages found` with `byMeaning: true`. Only counts are logged, never words.

---

## 7b. Static analysis (Semgrep)

CI runs Semgrep on every push and before every deploy, and fails on any finding. To run it locally
(Python 3; nothing is uploaded with `--metrics=off`):

```bash
pipx run semgrep==1.185.0 scan --metrics=off --config .semgrep/ --config p/typescript --config p/javascript --config p/react --config p/nextjs --config p/secrets --config p/owasp-top-ten --config p/github-actions
```

- Project rules live in `.semgrep/kanha.yml`; they encode the "Always" list in `CLAUDE.md`. When you add
  a rule, check it fires on a deliberately bad example before trusting a clean run.
- A finding that is reviewed and intended gets `// nosemgrep: <rule-id>` on the line above, with a
  comment saying why (see the theme script in `app/layout.tsx`).
- Skipped paths are in `.semgrepignore`.
- Licences: the Semgrep CLI is LGPL-2.1 and the registry rule packs are under the Semgrep Rules
  License; both allow running them on our own code in CI. We don't ship either.

## 8. Drill log

| Date | Drill | Result | Time taken |
|---|---|---|---|
| — | First restore drill | not yet run | — |


## Answer review (the spiritual reviewer)

Every morning the daily job (`/api/cron?task=daily`) reviews up to `REVIEW_DAILY_LIMIT` (default 60)
of the last day's replies, with or without a verse (`lib/review/spiritual.ts`; until 24 Dec 2026 only those with one, which
missed the worst mistakes). For each it checks: stories and claims about the books are right, the verse says what the reply
says, nothing about the person they didn't say, no invented quotes, no claim of divine power, promise or command (the first person is fine), respectful, safe advice, a practice that fits.
Verdicts (`ok` / `concern` / `serious`) go to `answer_reviews` (service role only; deleted with the
message). Serious ones are also logged as `review: serious concern in a reply`.

Read them in the Supabase SQL editor:

```sql
select r.reviewed_at, r.verdict, r.notes, r.flags, left(m.content, 300) as reply
from answer_reviews r join messages m on m.id = r.message_id
where r.verdict <> 'ok'
order by r.reviewed_at desc limit 50;
```

Share of replies with a problem, by day:

```sql
select date(reviewed_at) as day, count(*) as reviewed,
       count(*) filter (where verdict <> 'ok') as flagged,
       count(*) filter (where verdict = 'serious') as serious
from answer_reviews group by 1 order by 1 desc limit 30;
```

It costs one generation call per reviewed reply (a few rupees a day at the default limit).
