# Build History — Panel-wise Progress

Status legend: ✅ done · 🟡 in progress · ⬜ not started

## Project setup

| Item                                                       | Status | Notes                                                       |
| ---------------------------------------------------------- | ------ | ----------------------------------------------------------- |
| Stack docs (Node 24, Express 5, TS, Prisma 7, Zod, Vitest) | ✅     | CLAUDE.md, ARCHITECTURE.md                                  |
| Data model for panels 1–4                                  | ✅     | SYSTEM-DESIGN.md → Core data model                          |
| Local PostgreSQL 17 (Docker, port 5433)                    | ✅     | backend/docker-compose.yml                                  |
| Prisma CLI + config + schema                               | ✅     | backend/prisma.config.ts, backend/prisma/schema.prisma      |
| Initial migration (14 tables)                              | ✅     | backend/prisma/migrations/20261217123959_init               |
| Remove branches (now 13 tables) | ✅ | backend/prisma/migrations/20261219054800_remove_branches |
| Seed: default permissions + roles | ✅ | `npm run db:seed` (idempotent); new hospitals get default roles automatically |
| Express app skeleton + `/health`                           | ✅     | `npm run dev` → http://localhost:4100/health                |
| Prisma Client + PostgreSQL driver adapter                  | ✅     | `src/lib/prisma.ts`; regenerate with `npm run db:generate`  |
| Error classes + JSON error handler                         | ✅     | 400 bad JSON, 404, 409, 422, 500; unknown routes → JSON 404 |
| Test tooling (Vitest + Supertest, separate `hospital_test` DB) | ✅ | `npm test`; tables truncated before each test |
| Lint / format (ESLint, Prettier) | ⬜ | ask first |
| Frontend: Next.js 16 + Tailwind 4 in `frontend/` | ✅ | `chore/web-setup`; API_URL server-only; port 3100 |
| Frontend: login, logout, token refresh (BFF cookies) | ✅ | `feat/web-auth`; tested in the browser |
| Frontend: shadcn/ui with green theme, sidebar layout | ✅ | `feat/web-ui-shadcn`; tested in the browser |

---

## Panel 1 — Hospital

| Layer                                             | Status | Notes                                                             |
| ------------------------------------------------- | ------ | ----------------------------------------------------------------- |
| Table: `hospitals`                                | ✅     | one hospital; no branches                                         |
| Hospital: Zod schemas                             | ✅     | code uppercased, IANA timezone check, email lowercased            |
| Hospital: service                                 | ✅     | unique code → 409, missing → 404, delete = deactivate             |
| Hospital: controller + routes `/api/v1/hospitals` | ✅     | list (page, pageSize, search, active), get, create, patch, delete |
| Hospital: tests | ✅ | 21 Vitest tests |
| Frontend | ✅ | Hospital directory, overview, switching, create, edit and status changes |

## Panel 2 — Department

| Layer                                | Status | Notes                                                            |
| ------------------------------------ | ------ | ---------------------------------------------------------------- |
| Table: `departments` (per hospital)  | ✅     | unique (hospital_id, name/code)                                  |
| Zod schemas                          | ✅     | code uppercased; strict update schema rejects unknown fields     |
| Service                              | ✅     | name (case-insensitive) + code unique per hospital; hospital must be active to create or reactivate |
| Controller + routes: `/api/v1/hospitals/:hospitalId/departments` | ✅ | list (search, active, pages), get, create, patch, delete = deactivate |
| Tests                                | ✅     | 23 Vitest tests incl. cross-hospital isolation                   |
| Frontend | ✅ | Search, filters, details, create, edit and status changes |

## Panel 3 — Staff & Access

| Layer                                                                                                                           | Status | Notes                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------ |
| Tables: `users`, `memberships`, `roles`, `permissions`, `role_permissions`, `membership_roles`, `refresh_sessions`, `employees` | ✅     | custom roles per hospital; employee department FK scoped by hospital |
| Seed default permissions + roles | ✅ | 13 permissions in code; 5 default roles copied per hospital in a transaction; 8 tests |
| Auth (login, refresh, logout, me)                                                                                               | ✅     | JWT access 15 min + rotated refresh 7 days; `db:create-admin`; 15 tests |
| RBAC middleware | ✅ | `requireAuth` + `requirePermission` on every route; creator of a hospital becomes its admin; 8 tests |
| Controller + routes: `/roles`, `/permissions` | ✅ | role CRUD + PUT permissions; system role protected; 28 tests |
| Controller + routes: `/staff` | ✅ | staff CRUD + PUT roles; automatic codes and optional login in one transaction; last admin protected |
| Tests | ✅ | every existing test now sends a token (`tests/helpers/auth.ts`) |
| Frontend | ✅ | Staff, automatic codes, optional login with password visibility, assigned roles and permissions |

## Panel 4 — Doctor

| Layer                                   | Status | Notes                                                 |
| --------------------------------------- | ------ | ----------------------------------------------------- |
| Tables: `doctors`, `doctor_departments` | ✅     | doctor = employee + profile; can work in several departments |
| Zod schemas                             | ✅     | registration number uppercased; fee as decimal string |
| Service                                 | ✅     | staff must be active; one profile per staff; registration unique per hospital |
| Controller + routes: `/doctors`         | ✅     | CRUD + PUT `/doctors/:id/departments` (one primary)   |
| Tests                                   | ✅     | 24 Vitest tests                                       |
| Frontend | ✅ | Doctor profiles, decimal fees and primary department assignment |

## Panel 5 — Patient registration

| Layer | Status | Notes |
|---|---|---|
| Database and API | ✅ | Per-hospital patient numbers, registration and edit attribution, search, date and registrar filters |
| Frontend | ✅ | Patient list, registration form, detail page, and edit form |
| Audit | ✅ | Registration and edit events contain identifiers and changed field names |

## Shared

| Item                           | Status | Notes |
| ------------------------------ | ------ | ----- |
| Table: `audit_events`          | ✅     |       |
| Audit write helper in services | ✅     | `recordAudit(tx, …)` on staff, role and doctor writes; GET `/audit-events`; 6 tests |
| Frontend audit log | ✅ | Read-only history, four filters and event details |
| Shared panel UI | ✅ | Permission-aware navigation, filters, pagination, dialogs and API health |
| Frontend tests | ✅ | Node test runner for API requests and URL filters |

---

## Log

### 2026-12-17

- Switched project docs from Python/FastAPI to Node.js/Express/TypeScript.
- Designed 14 starting tables for panels 1–4; departments belong to branches; roles are per hospital.
- Created `backend/` with Docker PostgreSQL 17, Prisma 7.10.1 and the `init` migration.
- Verified constraints by hand: cross-hospital branch FK, duplicate department name, and the
  department-requires-branch CHECK all reject bad rows.
- Installed express 5.3, zod 4.6, pg, @prisma/client + @prisma/adapter-pg 7.10.1,
  typescript 7.0, tsx, @types/node 24, @types/express.
- Added tsconfig (strict, nodenext), Zod-validated env config, `createApp()` and `/health`.
- Port 4100 used because 4000 is taken by another local app.
- Verified: typecheck clean, `npm run build` emits dist/, `GET /health` → 200 `{"status":"ok"}`.
- Architecture: dropped repository layer → routes / controller / service / schema; CRUD in FK order.
- Hospital CRUD done (`/api/v1/hospitals`), plus shared Prisma client, error classes, error handler.
- Verified with curl: create, duplicate 409, invalid 422, bad JSON 400, list/search/filter, get,
  missing 404, update, code conflict 409, empty update 422, deactivate, reactivate, unknown route 404.
- Two synthetic hospitals (CCH, GVH) left in the dev DB for branch work.

### 2026-12-18

- Installed vitest 5.1, supertest 7.3, @types/supertest (vite 8 pulled in as vitest peer).
- Test DB `hospital_test` (TEST_DATABASE_URL); vitest refuses to run if it equals DATABASE_URL.
- Split tsconfig: `tsconfig.json` type-checks src + tests, `tsconfig.build.json` compiles src → dist.
- Hospital-scoped resources nest under `/hospitals/:hospitalId/...` (SYSTEM-DESIGN.md updated).
- Branch CRUD done. `npm test`: 43/43 passing (21 hospital, 22 branch).
- Pushed to GitHub per BRANCH.md: PR #1 (hospital), PR #2 (branch, stacked on #1).
- Department CRUD done on `feat/department-crud`. `npm test`: 70/70 passing (+27 department).
- RBAC seed on `feat/rbac-seed-roles`: permission catalogue + default roles; POST /hospitals creates
  roles in the same transaction; dev DB backfilled (CCH, GVH). `npm test`: 78/78 passing.
- Role CRUD on `feat/role-crud`: GET /permissions, roles CRUD, PUT /roles/:id/permissions;
  hospital_admin cannot be deactivated or change permissions. `npm test`: 106/106 passing.

### 2026-12-19

- Removed hospital branches on `refactor/department-remove-branches`: one hospital, departments directly under it.
- Migration `remove_branches`: drops `branches`, `departments.branch_id`, `employees.branch_id`;
  department name/code now unique per hospital; deletes `branches:read/write` permissions from all roles.
- Deleted `src/modules/branches/` and `tests/branches.test.ts`; departments no longer take `branchId`.
- Department create/reactivate now requires an active hospital (409).
- Added a "Keeping docs in sync" rule to CLAUDE.md.
- `npm run typecheck` clean. `npm test`: 80/80 passing (21 hospital, 23 department, 28 roles, 8 seed).
- Staff CRUD on `feat/staff-crud` (stacked on the branch removal): GET/POST /staff, GET/PATCH/DELETE /staff/:id,
  PUT /staff/:id/roles. Optional login creates user + membership + roles in one transaction.
- Migration `add_employee_full_name`: staff without a login still need a name.
- Installed bcrypt 6 + @types/bcrypt; jsonwebtoken comes with `feat/auth-login`.
- `npm run typecheck` clean. `npm test`: 115/115 passing (+35 staff).
- Auth on `feat/auth-login`: POST /auth/login, /auth/refresh, /auth/logout, GET /auth/me. Installed
  jsonwebtoken 9 + @types/jsonwebtoken; `JWT_SECRET` added to `.env` / `.env.example`.
- `npm run db:create-admin` creates the first admin login (and the hospital if missing).
- `npm test`: 130/130 passing (+15 auth).
- RBAC on `feat/auth-rbac-middleware`: all `/api/v1` routes except login/refresh/logout need a token and a
  permission; GET /hospitals lists only the caller's hospitals; POST /hospitals makes the creator admin.
- Tests sign tokens through `authHeaderFor()`; "missing hospital" cases are now 403. `npm test`: 138/138 passing.
- Doctors on `feat/doctor-crud`: CRUD + PUT /doctors/:id/departments; deactivating staff also deactivates
  their doctor profile. `npm test`: 162/162 passing (+24 doctor).
- Audit on `feat/audit-events`: staff, role and doctor writes record an `audit_events` row in the same
  transaction; GET /hospitals/:id/audit-events (audit:read). `npm test`: 168/168 passing (+6 audit).
- Frontend setup on `chore/web-setup`: create-next-app 16.5.3 (TypeScript, App Router, Tailwind 4, ESLint,
  Cache Components). Scaffold pages and images removed; `src/lib/api.ts` server-side API client.
- Login on `feat/web-auth`: Server Actions for login/logout, HttpOnly cookies, `proxy.ts` redirects,
  `/session/refresh` Route Handler, signed-in home page listing hospitals, roles and permissions.
  Checked in the browser: wrong password error, sign-in, dashboard, logout; refresh rotation and reuse with curl.
  `npm run lint`, `npm run typecheck` and `npm run build` pass. No automated frontend tests yet.
- UI on `feat/web-ui-shadcn`: shadcn/ui 4 (base-nova style, Base UI primitives, lucide icons, `cn`,
  `class-variance-authority`, `tw-animate-css`). Green theme in `globals.css` CSS variables (light and dark),
  split-screen login, collapsible dark-green sidebar with user menu, dashboard stat cards and permission groups.
  `use-mobile.ts` rewritten with `useSyncExternalStore` to pass the React hooks lint rule.
  Checked in the browser: login, dashboard, user menu, sidebar collapse, logout, wrong-password error.
- Connected the existing Express endpoints to the signed-in web panels on
  `feat/web-hospital-panels`. Added the hospital directory and overview, departments, staff,
  roles, doctors and read-only audit log. Server Actions handle writes and refresh the UI.
- Added seven frontend tests for filter parsing and API requests. Frontend lint, typecheck,
  tests and production build passed. Backend typecheck and all 168 integration tests passed.
- Checked the panels in Chromium against a separate Express instance using synthetic data in
  `hospital_test`. Covered create, view, edit, deactivate, reactivate, role and department
  assignments, validation, conflicts, pagination, audit filters, session refresh, restricted
  access, switching hospitals and mobile navigation.
- Added patient registration, search, filters, and server-recorded creator and editor details.
  Added scoped patient permissions and applied the additive migration to the local development
  database. New default receptionists can register patients and existing roles can be updated
  through the Roles panel.
- Reviewed authentication and authorization. Bound access tokens to live sessions, hardened
  refresh and logout, limited delegated permissions, and added audit and request checks.
- Patched Prisma's transitive `effect` dependency within the existing major version.
  npm audit reported zero known vulnerabilities for both lockfiles after the patch.
- Verified the patient workflow in Chromium against synthetic data, including validation,
  pending submission, editing, search, registrar filtering, session refresh and access denial.
- Made staff codes automatic in the create dialog and added the show/hide password button
  for optional staff logins. Existing employee records retain their codes.
- Added a shared Reload page control for signed-in routes and sign-in. It refreshes the active
  route and preserves the browser document, filters and sidebar state.
