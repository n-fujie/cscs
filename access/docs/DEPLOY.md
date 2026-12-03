# Deployment

Target: Vercel (or any Node 24 host) + PostgreSQL (Supabase or Neon). Planned host name: `access.cscs.platodesignlab.com`.

Nothing in this document has been carried out yet. Each step needs the owner's accounts and decisions.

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
   - `AI_PROVIDER=none` (or `anthropic` plus `ANTHROPIC_API_KEY`; server-side only)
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
