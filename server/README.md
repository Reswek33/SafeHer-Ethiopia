# SafeHer Ethiopia API (server)

Express 5 + TypeScript + PostgreSQL (Neon or local) + Prisma + Zod. Lives in `server/`, separate from the website in `client/` (own `package.json`, npm). Nothing here touches `client/`.

| Module | Status |
|---|---|
| 1. Foundation: Express, config, Prisma models, validation, CORS, security headers, rate limiting, health checks | done |
| 2. Authentication and role-based authorization (ADMIN, ORGANIZATION) | done |
| 3+. Find Support, Referrals, Confidential Reporting, Emergency Reporting | not started |

## Setup

Requirements: Node 20+, npm, and a PostgreSQL database (Neon, or Docker for a local one).

```bash
cd server
npm install
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
```

Edit `server/.env`:
- `DATABASE_URL` is your Neon pooled connection string (host contains `-pooler`).
- `DIRECT_URL` is the same string without `-pooler` (used only by migrations). With a non-pooled database such as local Docker, set both to the same URL.
- `CORS_ORIGINS` is your frontend origin (default `http://localhost:8081`).

Local database instead of Neon: `npm run db:up` (Docker), then use the local URL shown in `.env.example`.

### Migrations

```bash
npm run prisma:deploy     # applies every migration in prisma/migrations
npm run prisma:status     # should report: Database schema is up to date
```

Check the database matches `schema.prisma` exactly (should print "No difference detected" and exit 0):

```bash
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
```

### Fictional demonstration accounts

```bash
npm run db:seed
```

Creates the six fictional organizations (ids `p1`..`p6`, matching the website's demo directory), their services, one admin and one account per organization (`@safeher.example` addresses). Passwords come from `SEED_ADMIN_PASSWORD` / `SEED_ORG_PASSWORD` in `.env`, or random ones are printed once. Existing accounts are never changed, and the script refuses to run when `NODE_ENV=production`.

### Run

```bash
npm run dev               # http://127.0.0.1:4000
npm run typecheck
npm test                  # no database needed
```

## API (all JSON, base path `/api`; `/api/v1/...` also works)

| Method and path | Who | Purpose |
|---|---|---|
| `GET /api/health`, `GET /api/health/ready` | public | Liveness, and database + migrations check |
| `POST /api/auth/login` | public (rate limited) | `{email, password}` returns `{user, csrfToken}` and sets the session cookie |
| `POST /api/auth/logout` | signed in | Ends the session (needs `X-CSRF-Token`) |
| `GET /api/auth/me` | signed in | Current account and CSRF token |
| `POST /api/auth/change-password` | signed in | `{currentPassword, newPassword}` (min 12 chars); signs out other devices |
| `GET /api/org/profile` | ORGANIZATION | The organization linked to the signed-in account, with its services |
| `GET /api/admin/organizations` | ADMIN | Organization accounts and listings |

Errors always look like `{"error": {"code": "...", "message": "..."}}`. Validation errors add `issues` (field paths and rules only, never submitted values).

## How authentication works

- **Passwords:** Argon2id hashes only. Never stored or logged in plain text.
- **Sessions:** random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production). Only the SHA-256 hash of the token is stored. Sessions expire after `SESSION_MAX_HOURS` and after `SESSION_IDLE_MINUTES` of inactivity, and end immediately if the account is disabled.
- **CSRF:** two layers. Requests from origins outside `CORS_ORIGINS` are rejected, and every state-changing signed-in request needs the per-session `X-CSRF-Token` returned by login and `/auth/me`.
- **Brute force:** failed logins are rate limited per IP (`LOGIN_RATE_LIMIT_*`) and the account locks after `MAX_FAILED_LOGINS` wrong passwords for `LOCKOUT_MINUTES`. Wrong password, unknown email and locked account all give the same response, and password checking takes similar time for all three.
- **Authorization:** `requireAuth`, then `requireRole(...)`. An organization is always taken from the signed-in account, never from the URL or body, so it can only reach its own data.
- **Audit log:** sign-in, failed sign-in, sign-out and password changes are recorded without passwords, emails or survivor information.

## Privacy rules built into the design

- No endpoint exists yet that returns reports or emergency request contents. Admin and organization roles cannot reach them, and tests assert this.
- When reporting is built, an organization can read a report only if a granted, unrevoked `ConsentRecord` (purpose `REPORT_SHARE`) links that report to its organization. Administrators never read report or emergency content.
- `Report`, `EmergencyRequest` and `Referral` are separate tables, and `Report` has no relation to `Referral`, so a report can never automatically create a referral.
- Survivor records store only a secret access code's hash, and free text, location and contact fields as encrypted columns.
- Logs never contain request bodies, query strings, IP addresses, cookies or authorization headers. Responses are `Cache-Control: no-store`.

## Deploying separately later

`npm run build` outputs `dist/`; `npm start` runs it. Set `NODE_ENV=production`, `HOST=0.0.0.0`, `TRUST_PROXY=true` (only behind a trusted proxy), `CORS_ORIGINS` to the real site, and run `npm run prisma:deploy`. For session cookies to work in production, serve the site and the API from the same site (for example `app.example.org` and `api.example.org`) over HTTPS.
