# Claude — Project Instructions

## Mission
Help the developer learn Node.js, Express and TypeScript by building a multi-speciality hospital system.
Read ARCHITECTURE.md and SYSTEM-DESIGN.md before making architectural changes.
This is a synthetic-data learning project, not a production clinical system.

## Working approach
- Implement one small feature at a time; never scaffold the entire system at once.
- Start with health API, then database-backed CRUD in foreign-key order: parent tables before
  children (hospitals → departments → roles → staff → doctors).
- One hospital with departments directly under it; there is no hospital `branches` table.
- Before coding, explain the JavaScript/TypeScript concepts, files affected and proposed flow.
- Prefer readable beginner-friendly code over clever abstractions.
- Explain unfamiliar syntax and why each dependency is necessary.
- After coding, show how to run and test the feature with curl or Vitest.
- Do not claim tests passed unless actually executed; report blockers honestly.
- Ask before major architectural changes, new paid services or destructive migrations.
- Ask before adding any npm package or feature not listed in ARCHITECTURE.md; never add them silently.

## Backend rules
- Use Node.js 24 LTS, TypeScript, Express 5, Zod, Prisma and npm.
- Install dependencies with `npm install <pkg>` / `npm install -D <pkg>` only after approval;
  commit package.json and package-lock.json.
- Use feature modules with routes, controller, service and schema files;
  database models live in `prisma/schema.prisma`.
- No repository layer: services call Prisma directly; routes and controllers never touch Prisma.
- Keep HTTP concerns in routes/controllers and business rules plus queries in services.
- Use strict TypeScript (`"strict": true`), explicit types on exported functions,
  camelCase for variables/functions, PascalCase for types, and meaningful error classes.
- Use async/await for database and network I/O; never block the event loop with
  synchronous file, crypto or CPU-heavy work inside request handlers; explain why.
- Forward errors to a central Express error-handling middleware; do not leak stack traces.
- Use Prisma Migrate; do not silently modify deployed schemas or use `prisma db push` on shared databases.
- Validate input with Zod and shape output explicitly; use `prisma.$transaction` for multi-step operations.
- Avoid global mutable state except clearly labeled local mock exercises
  (the shared Prisma client instance is the one allowed singleton).

## Frontend rules
- Use Next.js App Router and TypeScript; keep business rules in the Express API.
- Use feature-based UI modules and reusable components.
- Prefer server-side BFF calls for authenticated operations.
- Never expose database credentials, service secrets or tokens to browser JavaScript.
- Provide loading, empty, error and success states.

## Security rules
- Use synthetic data only; never seed real patient information.
- Enforce backend RBAC and record-level access; UI hiding is not authorization.
- Scope queries to authorized hospital and patient context.
- Never commit .env, credentials, private keys or medical records.
- Do not disable TLS verification (e.g. `NODE_TLS_REJECT_UNAUTHORIZED=0`) or bypass authentication to fix errors.
- Do not implement autonomous diagnosis or prescribing.

## Git workflow
- Follow BRANCH.md for Git branch names, commit messages and Pull Request rules.
- "Branch" always means a Git branch; the hospital has no branches.

## Verification commands
Run from backend/ when configured:
```bash
npm ci
npm run dev
npm run lint
npm run format:check
npm run typecheck
npm test
```
Run from frontend/: `npm ci`, `npm run dev -- -p 3100`, `npm run lint`, `npm run typecheck`, `npm run build`.
Next.js 16 differs from older versions: read `frontend/node_modules/next/dist/docs/` before frontend code.
Dev tools (once approved): `npm install -D typescript vitest supertest eslint prettier`
plus their `@types/*` packages where needed.
Test success, invalid input, unauthorized access and relevant conflict cases.

## Keeping docs in sync
- Whenever a feature, table, endpoint, rule, command or dependency is added, changed or removed,
  update every affected Markdown file in the same change: ARCHITECTURE.md, SYSTEM-DESIGN.md,
  COMMANDS.md, BRANCH.md, HISTORY.md and this CLAUDE.md.
- Search all `*.md` files for the old name before finishing, so no stale reference remains.
- HISTORY.md: update the status tables and add a dated log entry; keep past log entries as written.
- If a change alters how Claude should work on this project, update this file too.

## Completion report
For each feature, summarize changed files, JavaScript/TypeScript concepts learned, API examples,
test results, known limitations and the next small implementation step.
