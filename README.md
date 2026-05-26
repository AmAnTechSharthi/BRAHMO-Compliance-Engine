# BRAHMO Compliance Engine

Production-style Next.js + Supabase implementation for ethical walls, audit trail, blocked-access evidence, and regulator-ready CSV export.

## Run Locally

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

`.env.local` must contain:

```env
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

## Database

Run these in Supabase SQL editor:

1. `supabase/schema.sql`
2. `supabase/seed.sql`

The schema includes RLS policies, append-only revoke statements, privilege tagging, blocked-access alert tiers, and forensic hash fields.

## API Routes

- `GET /api/dashboard?userId=user_priya`
- `POST /api/access-check`
- `POST /api/sessions`
- `POST /api/review`
- `GET /api/export`

The browser calls API routes only. Supabase service credentials stay server-side.

## Demo Users

- `user_partner`: Advocate Sharma, partner, all matters
- `user_priya`: Matter 1 and Matter 2
- `user_rahul`: Matter 3
- `user_sonia`: Matter 1 only

## Verification

```powershell
npm.cmd run lint
npm.cmd run build
```

For SQL-level RLS proof:

```sql
set local app.current_user_id = 'user_priya';
select id, matter_name from matters;

set local app.current_user_id = 'user_rahul';
select id, matter_name from matters;
```

For append-only proof:

```sql
update blocked_access_log set reason = 'changed' where event_id = 'block_001';
delete from blocked_access_log where event_id = 'block_001';
```

Both should fail for non-admin `authenticated` or `anon` roles after the revoke statements.
