# Hospital Management System — Architecture

## Purpose

- Build a multi-speciality hospital management learning project.
- Learn Node.js, Express and TypeScript through incremental implementation, not generated boilerplate.
- Start with one hospital; retain hospital IDs for future tenant isolation.
- Use synthetic patient data only; this is not production clinical software.

## Technology stack

| Layer      | Technology                                              |
| ---------- | ------------------------------------------------------- |
| Frontend   | Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (Base UI, lucide icons), ESLint |
| Backend    | Node.js 24 LTS, Express 5, TypeScript 7, tsx (dev)      |
| Packages   | npm, package.json, package-lock.json                    |
| Validation | Zod (request bodies, params, query, environment config) |
| Database   | PostgreSQL 17 (local: Docker Compose), Prisma ORM 7     |
| Migrations | Prisma Migrate                                          |
| Auth       | bcrypt (password hashing), jsonwebtoken (JWT access tokens) |
| Testing    | Vitest, Supertest, ESLint, Prettier                     |
| Later      | Redis, BullMQ, private object storage                   |

### Not yet chosen — ask before adding

- API documentation (OpenAPI / Swagger UI).
- Additional production controls such as ingress rate limiting and CORS for direct browser access.
- Logging library.

## Architecture

Use a modular monolith and REST APIs. All database access is async via Prisma.

```mermaid
flowchart TD
  A[Browser] --> B[Next.js / BFF]
  B --> C[Express API]
  C --> D[Feature modules]
  D --> E[Prisma Client]
  E --> F[(PostgreSQL)]
  D -. later .-> G[Redis / BullMQ]
```

## Repository structure

```text
hospital-management/
  frontend/
    src/
      proxy.ts              # cookie-only redirects: no cookies → /login, expired access → /session/refresh
      app/
        layout.tsx          # root HTML shell
        login/page.tsx      # sign-in page (public)
        session/refresh/    # Route Handler: rotates tokens, sets cookies, redirects back
        (app)/              # signed-in area: user menu, shared page reload control, pages and error.tsx
      features/
        auth/               # login/logout Server Actions, getCurrentUser(), login form, user menu
        staff/              # staff forms, optional login and password visibility control
        patients/           # registration form, list and detail screens, Server Action
      components/
        ui/                 # shadcn/ui components (added with `npx shadcn add`; edit freely)
        app-sidebar.tsx     # signed-in navigation sidebar
      hooks/                # use-mobile.ts (sidebar switches to a sheet below 768px)
      lib/
        api.ts              # server-side fetch to the Express API (ApiError on failures)
        session.ts          # HttpOnly token cookies: save, clear, read
        session-cookies.ts  # cookie names shared with proxy.ts
        utils.ts            # cn() class merging used by shadcn components
    components.json         # shadcn/ui config (style base-nova, CSS variables)
    .env.example            # API_URL (server-only; copy to .env.local)
    AGENTS.md               # written by Next.js: read node_modules/next/dist/docs before coding
  backend/
    src/
      app.ts                # builds and exports the Express app (used by tests)
      server.ts             # starts the HTTP server (app.listen)
      config/               # Zod-validated environment config
      lib/                  # shared Prisma client, error classes
      middleware/           # error handler, requireAuth, requirePermission
      modules/
        hospitals/
          hospital.routes.ts      # URL + method → controller function
          hospital.controller.ts  # req/res, validation, status codes
          hospital.service.ts     # business rules + Prisma queries
          hospital.schema.ts      # Zod input schemas + inferred types
        departments/            # same 4 files, nested under /hospitals/:hospitalId
        roles/                  # permission catalogue, default role templates, role service
        staff/                  # employees, automatic employee codes and optional login
        auth/                   # login, refresh, logout, me; token signing + permission check
        doctors/                # doctor profile on a staff member + department links
        audit/                  # recordAudit(tx, …) helper + read-only audit-events endpoint
        patients/              # scoped registration, search, details and registrar lookup
    prisma/
      schema.prisma
      seed.ts               # npm run db:seed: permissions + default roles
      create-admin.ts       # npm run db:create-admin: first hospital admin login (and hospital)
      migrations/
    prisma.config.ts        # Prisma CLI config (schema path, DATABASE_URL)
    docker-compose.yml      # local PostgreSQL 17 on port 5433
    tests/                  # Vitest + Supertest, against hospital_test DB
      helpers/              # global setup (migrate test DB), resetDatabase()
    package.json
    package-lock.json
    tsconfig.json           # type-check src + tests (no output)
    tsconfig.build.json     # compile src → dist
    eslint.config.js
    .prettierrc
    vitest.config.ts
    .env.example
  ARCHITECTURE.md
  SYSTEM-DESIGN.md
  CLAUDE.md
  HISTORY.md                # panel-wise progress log
  COMMANDS.md               # run / status / database commands
  BRANCH.md                 # Git branch naming, commits, PR rules
```

## Layer responsibilities

Request flow: routes → controller → service → Prisma → PostgreSQL (MVC with a service layer).

- Routes: map URL and HTTP method to a controller function; attach middleware.
- Controller: read `req`, validate with Zod schemas, call the service, send status code and JSON (the "view").
- Service: business rules, Prisma queries (scoped by hospital) and transactions (`prisma.$transaction`).
  No `req`/`res` here; throw error classes instead of sending status codes.
- Schema: Zod request contracts and inferred TypeScript types.
- Model: Prisma models, relations and constraints in `prisma/schema.prisma`.
- No repository layer; Prisma is only called from services, so one can be added later if needed.
- Config/lib/middleware: shared configuration, database client, error handling and security.
- Add folders only when required; avoid premature abstractions.

## Frontend (BFF) auth flow

- The browser only talks to Next.js. Server Actions, Server Components and Route Handlers call the
  Express API with `API_URL`; no API URL, token or secret is sent to browser JavaScript.
- Login Server Action → `POST /auth/login` → tokens saved as HttpOnly, SameSite=Lax cookies
  (`hms_access` expires 30 s before the 15-minute token, `hms_refresh` after 7 days; Secure in production).
- `proxy.ts` only checks which cookies exist. Expired access cookie + refresh cookie → `/session/refresh`,
  which calls `POST /auth/refresh`, saves the rotated pair and redirects to the original same-site path.
  Link prefetches skip the proxy so two of them never spend one refresh token.
- `getCurrentUser()` (React `cache`) calls `GET /auth/me` once per render; a 401 goes to `/session/refresh`.
- Logout Server Action → `POST /auth/logout`, then deletes both cookies. The API still checks every permission.
- With Cache Components on, components that read cookies sit inside `<Suspense>`; the rest is prerendered.
- The API checks the access token's audience, issuer, expiry and live session before entering
  protected routes. Rotated and logged-out session tokens stop working immediately. Legacy
  access tokens without a session ID can be refreshed through the existing cookie flow.
- Refresh navigation accepts same-origin browser requests and direct navigation. It rejects
  cross-site and prefetch requests, and keeps redirects inside the app.
- API responses use `no-store`. Frontend headers prevent framing and suppress referrers from
  URLs that may contain patient search terms.

### Security review and deployment follow-up

- Reviewed public and protected routes, hospital and role checks, login, session cookies,
  token refresh and logout, patient attribution, audit responses and error logging.
- Configure authentication rate limiting at the public ingress and use TLS for the web and
  API in a deployment. A production release still needs a dependency review and a plan
  for patient-read auditing. Search terms in URLs also need handling in browser history
  and deployment access logs.
- The backend pins Prisma at 7.10.1 and overrides its transitive `effect` dependency to
  3.22.6 for the reported security advisory. Recheck the override when upgrading Prisma.

## Deployment

- GitHub monorepo; deploy frontend root on Vercel and backend root on Render.
- Supabase PostgreSQL: select region near backend; use TLS and session pooler if needed.
- Render build: `npm ci && npx prisma generate && npm run build`.
- Render start: `npm start` (runs `node dist/server.js`, listening on `$PORT`).
- Health endpoint: `/health`; readiness endpoint may check database connectivity.
- Run `npx prisma migrate deploy` once per release in a controlled job.
- Backend secrets: DATABASE_URL, JWT_SECRET, NODE_ENV, FRONTEND_URL.
- Next.js server-only variable: API_URL; never expose database credentials.
- Separate local and demo databases; restrict demo access and API documentation.
- Free tiers are a learning target, not a guaranteed budget or uptime SLA.
- Add paid workers, Redis and private storage only when needed.
