# BRAHMO Compliance Engine Architecture

## Security Model

The database is the source of truth for matter isolation. `matter_permissions` is the only grant table; adding or removing one row immediately changes which matters and historical AI sessions a user can see.

RLS policies in `supabase/schema.sql` enforce:

- `matters`: visible only when a matching `matter_permissions` row exists.
- `ai_sessions`: visible only when the session matter is currently permitted.
- `blocked_access_log`: insert-only for normal authenticated users, read-only for partners.
- `blocked_access_log`: `UPDATE`, `DELETE`, and `TRUNCATE` are revoked for `anon` and `authenticated`.

The demo app uses server-side API routes with the Supabase service key so the browser never receives secrets. The SQL file contains the database-enforced policies to show in Supabase SQL editor and to test with:

```sql
set local app.current_user_id = 'user_priya';
select id, matter_name from matters;
```

Priya should see Matter 1 and Matter 2 only. For Rahul:

```sql
set local app.current_user_id = 'user_rahul';
select id, matter_name from matters;
```

Rahul should see Matter 3 only.

## Audit Trail

Every AI session stores metadata only:

- user and matter
- start/end timestamps
- query type
- token count
- SHA256 output hash
- review status and reviewer chain

Full AI output is intentionally never stored or exported. This keeps regulator exports privacy-safe and privilege-safe.

## Blocked Access Evidence

Denied access returns an empty matter result to the user and appends a row to `blocked_access_log`. The log includes:

- attempted user and matter id
- reason
- timestamp
- alert tier
- previous hash and record hash

The hash chain makes tampering detectable even if someone tries to reconstruct the evidence table later.

## Compliance Export

`GET /api/export` generates CSV with AI sessions and blocked events. Client names are anonymized as `Client A`, `Client B`, etc. Matter names are not used as the primary client identifier in the export, and output is represented by hash only.

## Innovation Additions

- Privilege tagging on `ai_sessions.privilege_class`.
- Alert tiers for repeated blocked access attempts in a one-hour window.
- Forensic hash chain on blocked access log entries.
- Review SLA metric for overdue draft/review sessions.

## Demo Flow

1. Select Priya and start a session for Matter 1. A session row appears with a SHA256 output hash.
2. Select Priya and attempt cross-wall access to Matter 3. The UI returns zero rows and appends a blocked event.
3. Select Rahul. He sees Matter 3 only.
4. Select Partner. Approve a pending session with edits.
5. Export CSV and verify anonymized clients, blocked event rows, review decision, and output hashes.
