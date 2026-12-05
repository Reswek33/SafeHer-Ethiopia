# SafeHer Ethiopia

GBV support platform for women in Ethiopia.

```
client/   React + TypeScript + TanStack Start + Tailwind + shadcn/ui (the website)
server/   Node + Express + TypeScript + Prisma + PostgreSQL (the API)
```

Each folder is independent, with its own `package.json` and dependencies. There is no root `package.json`.

## Run locally (two terminals)

Frontend (dev server on http://localhost:8081):

```bash
cd client
npm install        # or: bun install
npm run dev
```

Backend (API on http://localhost:4000):

```bash
cd server
npm install
cp .env.example .env     # then set DATABASE_URL and DIRECT_URL (Neon) in .env
npm run prisma:deploy    # apply migrations
npm run db:seed          # fictional demo organizations and accounts (prints passwords once)
npm run dev
```

Open the website at `http://localhost:8081` (use `localhost`, not `127.0.0.1`, so sign-in cookies work). The website talks to the API at `http://localhost:4000`; to change that, copy `client/.env.example` to `client/.env` and set `VITE_API_URL`.

The API allows browser requests from `http://localhost:8081` by default (`CORS_ORIGINS` in `server/.env`). See `server/README.md` for health checks and tests.
