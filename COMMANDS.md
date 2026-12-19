# Commands Cheat Sheet

Run every command from `backend/` unless noted; frontend commands run from `frontend/`.

```bash
cd backend
```

## Requirements

| Tool             | Check                      |
| ---------------- | -------------------------- |
| Node.js 24       | `node -v`                |
| npm 11           | `npm -v`                 |
| Docker + Compose | `docker compose version` |

## First-time setup

```bash
cp .env.example .env        # then set POSTGRES_PASSWORD and the same password in DATABASE_URL
npm ci                      # install exact versions from package-lock.json
npm run db:up               # start PostgreSQL
npm run db:deploy           # create all tables from migrations
npm run db:generate         # generate the typed Prisma Client into src/generated/
npm run db:seed             # permissions + default roles for every hospital (safe to re-run)
# first admin login (also creates the hospital if the code is new); env vars keep the password out of history
ADMIN_EMAIL=admin@example.test ADMIN_PASSWORD='change-me-please' ADMIN_NAME='First Admin' \
  HOSPITAL_CODE=CCH HOSPITAL_NAME='City Care Hospital' npm run db:create-admin
```

## Database (PostgreSQL 17 in Docker, port 5433)

| What                                                                      | Command                                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Start DB (waits until healthy)                                            | `npm run db:up`                                                                           |
| Stop DB (data is kept)                                                    | `npm run db:down`                                                                         |
| Is the container running?                                                 | `docker compose ps`                                                                       |
| DB container logs                                                         | `docker compose logs -f db`                                                               |
| Migration status                                                          | `npm run db:status`                                                                       |
| Create + apply migration after editing `schema.prisma`                  | `npm run db:migrate -- --name <what_changed>`                                             |
| Create migration without applying (to hand-edit SQL)                      | `npm run db:migrate -- --create-only --name <what_changed>`                               |
| Apply pending migrations (no new ones; deploy-style)                      | `npm run db:deploy`                                                                       |
| Seed permissions + default roles (idempotent)                             | `npm run db:seed`                                                                         |
| Create first admin login (+ hospital)                                     | `ADMIN_EMAIL=… ADMIN_PASSWORD=… ADMIN_NAME=… HOSPITAL_CODE=… npm run db:create-admin` |
| Regenerate Prisma Client (after `schema.prisma` changes or fresh clone) | `npm run db:generate`                                                                     |
| Validate `schema.prisma`                                                | `npx prisma validate`                                                                     |
| Format `schema.prisma`                                                  | `npx prisma format`                                                                       |
| Browse tables in a web UI                                                 | `npx prisma studio`                                                                       |

### SQL shell (psql inside the container)

```bash
docker exec -it hospital-db-1 psql -U hospital -d hospital_dev
```

Useful psql commands:

| What             | Command            |
| ---------------- | ------------------ |
| List tables      | `\dt`            |
| Describe a table | `\d departments` |
| Quit             | `\q`             |

One-off query without opening the shell:

```bash
docker exec hospital-db-1 psql -U hospital -d hospital_dev -c 'select * from hospitals;'
```

### ⚠️ Destructive: wipe everything and start fresh

```bash
docker compose down -v      # -v deletes the data volume: ALL rows are lost
npm run db:up
npm run db:deploy
```

## Backend API (Express, port 4100)

| What                                           | Command                                      |
| ---------------------------------------------- | -------------------------------------------- |
| Dev server (auto-restart on save)              | `npm run dev`                              |
| Type check                                     | `npm run typecheck`                        |
| Production build → `dist/`                  | `npm run build`                            |
| Run all tests once (uses `hospital_test` DB) | `npm test`                                 |
| Tests in watch mode                            | `npm run test:watch`                       |
| Run one test file                              | `npx vitest run tests/departments.test.ts` |
| Run production build                           | `npm start`                                |
| Stop dev server                                | `Ctrl + C`                                 |

## Frontend (Next.js, port 3100)

Port 3000 is used by another local app, so the frontend runs on 3100. The API must be running too.

```bash
cd frontend
cp .env.example .env.local      # API_URL=http://localhost:4100
npm ci
npm run dev -- -p 3100          # http://localhost:3100 → /login
```

| What                                     | Command                                         |
| ---------------------------------------- | ----------------------------------------------- |
| Dev server                               | `npm run dev -- -p 3100`                      |
| Type check (generates route types first) | `npm run typecheck`                           |
| Lint                                     | `npm run lint`                                |
| Production build / start                 | `npm run build` then `npm start -- -p 3100` |

### Try patient registration

1. From `backend/`, run `npm run db:deploy` and `npm run db:generate`. Restart the API if it
   is already running.
2. Sign in as a hospital admin and open **Patients**. For a receptionist in an existing
   hospital, add both patient permissions in **Roles** first.
3. Register a synthetic patient. The app opens the profile and shows the patient number,
   registrar and registration time. Edit the phone and check that the original registrar
   stays the same.
4. Return to **Patients** and search by number, name or phone. Try **Registered by** and the
   date filters. Use the separate `hospital_test` database for automated tests.

The same flow can be checked against the versioned API. Set `AUTH` from the login example
below and replace the sample hospital ID with the one you can access.

```bash
P=http://localhost:4100/api/v1/hospitals/1/patients
curl -sS "$P" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"fullName":"Mira Example","dateOfBirth":"1999-05-20","phone":"+91 555 123 4567"}'
curl -sS --get "$P" -H "$AUTH" --data-urlencode 'search=Mira'
curl -sS "$P/registrars" -H "$AUTH"
```

## Status checks

```bash
curl http://localhost:4100/health          # API → {"status":"ok"}
npm run db:status                          # DB migrations up to date?
docker compose ps                          # DB container healthy?
ss -ltn | grep -E ':4100|:5433'            # are the ports listening?
```

## Troubleshooting

| Problem                                           | Fix                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `EADDRINUSE ... 4100`                           | Port busy: find it with `ss -ltnp \| grep :4100`, or change `PORT` in `.env` |
| `Can't reach database server at localhost:5433` | DB not running: `npm run db:up`                                                 |
| `Environment variable not found: DATABASE_URL`  | Missing `backend/.env`: copy from `.env.example`                              |
| Prisma says "update available" (8.0 RC)           | Ignore; project is pinned to Prisma 7.10.1                                        |

## API quick test (auth, hospitals, departments, roles, staff, doctors, audit)

Every `/api/v1` request except login, refresh and logout needs `-H "$AUTH"` (401 without it, 403 without the permission).

```bash
A=http://localhost:4100/api/v1/auth
curl -s -X POST $A/login -H 'content-type: application/json' \
  -d '{"email":"admin@example.test","password":"change-me-please"}'
TOKEN=<accessToken from the login response>
AUTH="Authorization: Bearer $TOKEN"   # used by every request below
curl -s $A/me -H "$AUTH"
curl -s -X POST $A/refresh -H 'content-type: application/json' -d '{"refreshToken":"<refreshToken>"}'
curl -s -X POST $A/logout -H 'content-type: application/json' -d '{"refreshToken":"<refreshToken>"}'
```

```bash
B=http://localhost:4100/api/v1/hospitals
curl -s -H "$AUTH" -X POST $B -H 'content-type: application/json' \
  -d '{"name":"City Care Hospital","code":"CCH","timezone":"Asia/Kolkata"}'
curl -s -H "$AUTH" "$B?page=1&pageSize=10&search=city&active=true"
curl -s -H "$AUTH" $B/1
curl -s -H "$AUTH" -X PATCH $B/1 -H 'content-type: application/json' -d '{"phone":"+91-20-5550100"}'
curl -s -H "$AUTH" -X DELETE $B/1                                                          # deactivates
curl -s -H "$AUTH" -X PATCH $B/1 -H 'content-type: application/json' -d '{"active":true}'  # reactivates
```

```bash
D=http://localhost:4100/api/v1/hospitals/1/departments
curl -s -H "$AUTH" -X POST $D -H 'content-type: application/json' -d '{"name":"Cardiology","code":"CARD"}'
curl -s -H "$AUTH" "$D?search=card&active=true"
curl -s -H "$AUTH" $D/1
curl -s -H "$AUTH" -X PATCH $D/1 -H 'content-type: application/json' -d '{"description":"Heart care"}'
curl -s -H "$AUTH" -X DELETE $D/1        # deactivates
```

```bash
curl -s -H "$AUTH" http://localhost:4100/api/v1/permissions
R=http://localhost:4100/api/v1/hospitals/1/roles
curl -s -H "$AUTH" "$R?search=nurse"
curl -s -H "$AUTH" -X POST $R -H 'content-type: application/json' \
  -d '{"key":"senior_nurse","name":"Senior Nurse","permissions":["staff:read","departments:read"]}'
curl -s -H "$AUTH" -X PUT $R/6/permissions -H 'content-type: application/json' -d '{"permissions":["staff:read"]}'
curl -s -H "$AUTH" -X DELETE $R/6        # deactivates (409 for hospital_admin)
```

```bash
# Ids below are examples: take real ones from GET /departments and GET /roles (hospital_admin).
# Staff codes are generated when employeeCode is omitted.
S=http://localhost:4100/api/v1/hospitals/1/staff
curl -s -H "$AUTH" -X POST $S -H 'content-type: application/json' \
  -d '{"fullName":"Asha Patel","designation":"Staff Nurse","joinedOn":"2026-01-15","departmentId":1}'
curl -s -H "$AUTH" -X POST $S -H 'content-type: application/json' \
  -d '{"fullName":"Ravi Shah","designation":"Admin","joinedOn":"2026-01-15",
       "login":{"email":"ravi@example.test","password":"synthetic-pass-1"},"roleIds":[1]}'
curl -s -H "$AUTH" "$S?search=asha&active=true"
curl -s -H "$AUTH" -X PATCH $S/1 -H 'content-type: application/json' -d '{"designation":"Senior Nurse"}'
curl -s -H "$AUTH" -X PUT $S/2/roles -H 'content-type: application/json' -d '{"roleIds":[1,2]}'
curl -s -H "$AUTH" -X DELETE $S/2        # 409 while Ravi is the last active hospital admin
```

```bash
DR=http://localhost:4100/api/v1/hospitals/1/doctors
curl -s -H "$AUTH" -X POST $DR -H 'content-type: application/json' \
  -d '{"employeeId":1,"registrationNumber":"MMC-2019-123","specialization":"Cardiology","consultationFee":"500"}'
curl -s -H "$AUTH" "$DR?search=cardio&active=true"
curl -s -H "$AUTH" -X PUT $DR/1/departments -H 'content-type: application/json' \
  -d '{"departmentIds":[1,2],"primaryDepartmentId":1}'
curl -s -H "$AUTH" -X PATCH $DR/1 -H 'content-type: application/json' -d '{"consultationFee":"650.50"}'
curl -s -H "$AUTH" -X DELETE $DR/1       # deactivates
```

```bash
curl -s -H "$AUTH" "http://localhost:4100/api/v1/hospitals/1/audit-events?resourceType=staff&page=1"
```
