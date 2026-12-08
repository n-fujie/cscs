# Deployment

Target: Vercel (or any Node 24 host) + PostgreSQL (Supabase or Neon). Planned host name: `access.cscs.platodesignlab.com`.

Nothing in this document has been carried out yet. Each step needs the owner's accounts and decisions. §5–§8 describe what this build provides (Phase 10) and what remains for the operator.

## 1. Database

1. Create a PostgreSQL database (Supabase: Project → Database; Neon: new project).
2. Apply the schema from your machine:
   ```bash
   DATABASE_URL="postgres://…" DATABASE_SSL=require npx tsx scripts/migrate.mts
   ```
3. Seed demo data only into a demo environment, never into production:
   ```bash
   DATABASE_URL="postgres://…" DATABASE_SSL=require DEMO_PASSWORD="…" npx tsx scripts/seed.mts
   ```

## 2. Vercel project

1. New project from the `n-fujie/cscs` repository with **Root Directory = `access`** (the repository root stays the static CSCS website).
2. Environment variables (Production):
   - `DATABASE_URL` (pooled connection string), `DATABASE_SSL=require`, `DB_POOL_MAX=5`
   - `CRON_SECRET` (long random string)
   - `AI_PROVIDER=none` (or `anthropic` plus `ANTHROPIC_API_KEY`, a paid contract; or `local`, which only works where a model runs on the same machine, so not on Vercel)
   - `CSCS_MODE` (see §5), `APP_BASE_URL` (links in mail), the `OPERATOR_*` details (see §8)
3. Deploy. Check `https://<host>/api/v1/health` returns `{"status":"ok","db":"ok"}`.
4. Domain: add `access.cscs.platodesignlab.com` in Vercel → Domains, and the CNAME it shows at the DNS provider for `platodesignlab.com`.

## 3. Daily retention purge

Add a scheduled job that calls:

```bash
curl -X POST -H "x-cron-secret: $CRON_SECRET" https://access.cscs.platodesignlab.com/api/v1/maintenance/purge
```

(Vercel Cron sends GET only; use a POST-capable scheduler, or a small GitHub Actions workflow.)

## 4. Before opening to the public

- Legal review of the privacy policy and terms; add operator details and a contact address.
- Re-run `npm run check:links` and re-check every housing-support entry against the official page; update `LAST_CHECKED` in `src/lib/housing/sources.ts`.
- Confirm the institutional demo is clearly separated from any real organisation data (separate database).

## 5. Service modes (`CSCS_MODE`)

| Mode | Use | Signup | Data | Needs |
| --- | --- | --- | --- | --- |
| `local_research` | one machine, the owner's own records (default outside production) | invitation (or `RCS_SIGNUP=open` in development) | real allowed | in a production build, `CSCS_LOCAL_ONLY=yes` |
| `synthetic_demo` | public demonstration | open | every row forced to synthetic by the database; housing-screening intake refused | — |
| `invite_beta` | closed beta (default in production) | invitation code | real allowed, beta gates on | — |
| `public_service` | real public use | open, email confirmed | real | every required `OPERATOR_*` field and `CSCS_LEGAL_REVIEW_REF` |
| `regulated_services` | finance, payments, guarantees, brokerage, legal services | — | — | not available in this build |

A mode whose requirements are not met is not entered: the deployment runs as `invite_beta` and every page and `/api/v1/health` says so. No mode enables a Legally Disabled feature. Simulator API responses carry `X-CSCS-Use-Restriction: research-simulation; not-for-credit-tenancy-guarantee-or-employment-decisions`.

## 6. Mail

Every message (email confirmation, password reset, member invitation, security notice) is written to the outbox first; `npm run outbox -- --send` delivers waiting ones over SMTP and retries failures up to five times. Run it every few minutes from the same scheduler as the purge.

Local check (no account needed): `npm run mail:sink` (captures on 127.0.0.1:1025 into `.mail/`), then `SMTP_HOST=127.0.0.1 SMTP_PORT=1025 SMTP_SECURE=none MAIL_FROM=noreply@cscs.localhost npm run outbox -- --send`.

Production settings: `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_SECURE=starttls|tls`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (an address on a domain you control), `APP_BASE_URL`. At the DNS provider: SPF and DKIM records the provider gives, and a DMARC record. Plain SMTP is refused to any host but this machine.

Candidates with a free tier (checked 2026-12-08 from secondary sources; confirm on each provider's pricing page; choosing one is a contract and needs the owner's approval):
- Resend: about 3,000 messages a month (100 a day) free; SMTP relay available.
- Brevo: about 300 messages a day free; SMTP relay available.
- Amazon SES: free allowance now depends on the AWS account's free-tier credit; pricing changed in 2026. Sources disagree; check directly.
The provider processes recipients' addresses: name it in the privacy policy (OPERATOR_HOSTING) and, if it stores data outside Japan, see §8.

## 7. Backups

`npm run backup -- run` dumps the database, restores the dump into a scratch database and compares every table, the ledger head, the hash chain and every ledgered record; then encrypts (AES-256-GCM, `BACKUP_KEY` or `BACKUP_KEY_FILE`; it refuses to run without a key), checks the encrypted file decrypts to the same bytes, copies it to `BACKUP_EXTERNAL_DIR` if set (verified by hash), and deletes backups older than `BACKUP_RETENTION_DAYS` (default 30). `npm run backup -- status` shows local and external separately; with no external directory it says "external: not configured". `npm run backup -- schedule` writes a launchd job (daily 03:15) and prints a cron line: installing it is the operator's step. Keep the key somewhere other than the backups (a password manager); a lost key makes every backup unreadable.

`npm run backup -- restore <file> --into <empty-database-url>` restores, then re-applies the erasure log (hashes of deleted account and case ids, `.backups/encrypted/erasure-log.jsonl`), deletes rows past retention, old outbox messages and tokens, and ends every restored session. An erasure made after the last backup run is only in the live database's `erasure_log` until the next run.

External storage: an external directory on another disk is "external", not "off-site". Off-site storage (another building or a storage provider) is a contract and needs approval; until then nothing claims off-site protection.

## 8. Operator details and legal checks (Japan)

These are questions for the operator and a qualified lawyer, not legal advice. None is answered in this build; the values below are shown as "undecided" on the privacy and terms pages until set.

Operator details (environment variables, never invented): `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `OPERATOR_REPRESENTATIVE`, `OPERATOR_DATA_CONTROLLER` (the person responsible for personal data), `OPERATOR_CONTACT_EMAIL` (also for disclosure, correction and suspension requests), `OPERATOR_HOSTING` (where data is stored and which processors are used: hosting, mail, backups), `OPERATOR_JURISDICTION` (optional). After review: `CSCS_LEGAL_REVIEW_REF` (the review's reference and date).

To confirm before Public Service:
- **Personal information (個人情報保護法):** purposes of use published; security measures (安全管理措置) including the processors; supervision of processors (委託先の監督); transfer to a processor or host abroad (外国にある第三者への提供, Art. 28) if hosting or mail is outside Japan; a procedure for disclosure, correction and suspension requests; breach reporting to the 個人情報保護委員会 and notice to people affected; whether any field could hold 要配慮個人情報 (free-text notes and reports).
- **Terms (消費者契約法):** limitation-of-liability clauses that would be void against consumers; how the research build is described.
- **Messaging between members:** whether member-to-member features fall under 電気通信事業法 (notification).
- **Finance (Legally Disabled):** a pooled fund, contributions or payouts may touch 出資法 (預り金), 資金決済法, 貸金業法 or 保険業法 (a collective guarantee can resemble insurance); payments need a contracted processor and 特定商取引法 disclosures.
- **Guarantees (Legally Disabled):** rent-guarantee business and the 家賃債務保証業者登録制度 (MLIT); 民法 guarantee rules (極度額 for individual guarantors).
- **Real-estate brokerage (Legally Disabled):** 宅地建物取引業法 licence for any introduction of properties for a fee.
- **Legal services (Legally Disabled):** 弁護士法 Art. 72; the appeal-letter templates and AI polishing must stay general drafting help.
- **Credit information:** use of credit-bureau data is restricted by 貸金業法 / 割賦販売法; this build collects none.
- **Employment:** nothing in this build may be used for hiring, dismissal or worker exclusion; confirm the terms say so.
