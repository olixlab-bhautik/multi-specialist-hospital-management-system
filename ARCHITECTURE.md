# Hospital Management System — Architecture

## Purpose

- Build a multi-speciality hospital management learning project.
- Learn Node.js, Express and TypeScript through incremental implementation, not generated boilerplate.
- Start with one hospital; retain hospital IDs for future tenant isolation.
- Use synthetic patient data only; this is not production clinical software.

## Technology stack

| Layer      | Technology                                              |
| ---------- | ------------------------------------------------------- |
| Frontend   | Next.js, TypeScript, Tailwind CSS                       |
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
- CORS, security headers and rate-limiting middleware.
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
    src/app/
    src/components/
    src/features/
    src/lib/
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
        staff/                  # employees + optional login (users, memberships, membership_roles)
        auth/                   # login, refresh, logout, me; token signing + permission check
        doctors/                # doctor profile on a staff member + department links
        audit/                  # recordAudit(tx, …) helper + read-only audit-events endpoint
        patients/
        appointments/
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
