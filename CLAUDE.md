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
- Forward errors to the central Express error handler. Keep stack traces out of API responses.
- Use Prisma Migrate. Review how the migration handles existing rows, and leave already-applied
  migrations intact. Avoid `prisma db push` on shared databases.
- Avoid global mutable state except clearly labeled local mock exercises
  (the shared Prisma client instance is the one allowed singleton).

### Requests and responses

- Validate route parameters, query strings and request bodies with Zod before calling services.
  For updates, allow only documented fields. Build responses from explicitly selected fields.
- Keep the existing `{ error: { code, message, details? } }` response shape and use the status codes
  in `SYSTEM-DESIGN.md`. Keep error codes and validation field paths stable for form clients.
- Paginate collection queries using the existing defaults of 20 rows and a maximum of 100. Use
  the same filters for rows and counts, and include a stable tie-breaker such as the record ID.

### Permissions and data integrity

- Get the actor from the authenticated request. Check the required permission for every
  hospital-scoped operation. Scope collection queries by hospital ID and use both hospital ID
  and record ID when accessing a single record. Validate that linked records also belong to
  that hospital.
- Use database constraints for uniqueness and valid relationships. For rules that concurrent
  requests could violate, protect the check and the write together at the database level.
- Use `prisma.$transaction` for changes that must succeed together. Include required audit
  events in the same transaction. Follow each resource's deactivation rules so records and
  their history stay available.

## Frontend rules
- Use Next.js App Router and TypeScript. Keep business rules in the Express API.
- Use Server Components for API reads and Server Actions for writes through the Next.js BFF.
  Use Client Components for UI that needs event handlers, local state or browser APIs.
- Use feature-based UI modules and reuse the existing shared tables, dialogs, form fields and
  authenticated API client. Pass client components only the fields they display or edit.
- Never expose database credentials, service secrets or tokens to browser JavaScript.
- Display the exact name **Super Admin** for the platform Super Admin wherever the app shows
  the account's name. Use the shared server-provided display name and preserve the full label
  in greetings, menus, profiles and audit views. See `SYSTEM-DESIGN.md` for the role scope.

### Button clicks and pending actions

- Give every click visible feedback on the next render. Aim for feedback within 100 ms under
  normal conditions. Synchronous controls such as toggles and tabs update immediately.
- When a button starts an async action, immediately disable it and show an inline spinner with
  a label such as **Saving…** or **Signing in…**. Keep the button width stable and leave the
  indicator visible throughout the request. Use `useActionState` for form actions and
  `useTransition` or explicit pending state for other async controls.
- Allow only one user-initiated write or session action at a time. While it runs, lock the app
  controls that could interrupt it, including other submits, record actions, route links,
  hospital switching and dialog dismissal. Cover mouse and keyboard, including Enter and Escape.
  Guard handlers against repeated calls as well as disabling the controls.
- End the pending state on success or failure. On success, show the result and refresh affected
  data. On validation or API failure, keep the user's form input, show an actionable error and
  restore the controls. If a write times out and its outcome is unknown, check the record before
  offering a retry.

### Navigation and loading data

- On a page or section switch, show the selected destination and its shell as soon as the user
  acts. Keep the shared header and sidebar visible. If the route shell is still arriving, show
  an immediate pending indicator on the selected link or section until the destination appears.
- Use Next.js `Link` for internal routes and prefetch safe route shells where appropriate.
  Put request-dependent reads behind route-level `loading.tsx` or local `Suspense` boundaries
  in the destination. Keep the loading fallback independent of the data it represents.
- Use a skeleton close in size and shape to the table, form or cards it replaces. Load
  independent sections in parallel when possible. Keep the loader local for read-only actions
  such as filtering or pagination. Only apply results for the current hospital, route and filters.
- Store list search, filters and pagination in the URL so refresh and Back restore the same
  view. Reset to page one when the search or filters change.
- Provide a **Reload page** control on every page. Use the App Router's `router.refresh()`
  to fetch the current route again. Keep the URL, selected hospital, filters, pagination and
  shared layout state. Avoid browser reloads and site-wide cache revalidation for this control.
  Show a pending indicator and prevent duplicate refreshes or interruptions to a pending write.
- Render separate loading, empty, error and success states. Show empty only after a successful
  response with no records. Show a retry control for recoverable read failures.

### Accessibility and verification

- Expose the loading state with `aria-busy` on the affected region and announce progress and
  results with status text where appropriate. Respect reduced-motion preferences and preserve
  a useful focus position when an action fails or a dialog closes.
- Use labeled fields, links for navigation and buttons for actions. Give icon-only controls an
  accessible name and keep keyboard focus visible. Show field errors beside the affected input.
- Check changed actions and routes at desktop and mobile widths. Simulate a slow API and verify
  that feedback appears before data returns, repeated clicks submit once, mouse and keyboard
  cannot interrupt a write, and both success and failure clear the pending state. Check
  navigation from inside the app as well as direct page loads.

## Shared API contract

- When an endpoint changes, update its callers and types together. Check status codes,
  nullable fields, validation details and pagination against actual API responses.
- Keep calendar dates such as `joinedOn` as `YYYY-MM-DD`. Store timestamps in UTC and use the
  hospital time zone for display where available. Keep money as decimal strings in API
  requests and responses and use Prisma `Decimal` in the backend.

## Security rules
- Use synthetic data only; never seed real patient information.
- Enforce backend RBAC and record-level access; UI hiding is not authorization.
- Scope queries to authorized hospital and patient context.
- Keep new protected endpoints below the shared API authentication middleware. Derive patient
  registration and edit attribution from the verified session. Check role delegation against
  the caller's current hospital permissions.
- Never commit .env, credentials, private keys or medical records.
- Keep passwords, tokens and clinical content out of logs, audit details and public error messages.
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
Run from frontend/: `npm ci`, `npm run dev -- -p 3100`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
Next.js 16 differs from older versions: read `frontend/node_modules/next/dist/docs/` before frontend code.
Dev tools (once approved): `npm install -D typescript vitest supertest eslint prettier`
plus their `@types/*` packages where needed.
Test success, invalid input, unauthorized access and relevant conflict cases. For
hospital-scoped endpoints, test both insufficient permission and access to another hospital's
record. Verify rollback when changing an operation that writes multiple records. Use the
dedicated `TEST_DATABASE_URL` for integration tests because the suite resets its data.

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
