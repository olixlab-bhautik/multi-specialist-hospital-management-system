# Hospital Management System — System Design

## Scope and implementation order
| Phase | Deliverable | Learning focus |
|---|---|---|
| 1 | Health API and mock department CRUD | Functions, arrays, objects, ES modules, Express routing |
| 2 | PostgreSQL and department persistence | Promises, async/await, Prisma ORM, migrations |
| 3 | Authentication, hospital, RBAC | Hashing, JWT, middleware, union types / enums |
| 4 | Doctors, schedules, patients | Relations, Zod validation, Date and time zones |
| 5 | Appointments and OPD | Transactions, state machines, concurrency |
| 6 | IPD, wards, beds, discharge | Constraints, atomic updates |
| 7 | Billing, pharmacy, lab, radiology | Prisma Decimal, inventory, streams and file handling |
| 8 | HR, reports, notifications | Aggregation, event loop, BullMQ queues, caching |
| 9 | Hardening and future multi-tenancy | Testing, isolation, observability |

## Roles and access
- Hospital admin: staff, departments, settings and operational reports.
- Department head: assigned department administration.
- Receptionist: patient demographics, bookings and check-in.
- Doctor: authorized encounters, clinical notes and orders.
- Nurse: assigned patient care, vitals and ward records.
- Pharmacist / lab technician / radiologist: relevant orders and results only.
- Accountant: invoices and payments, not unrestricted clinical records.
- HR / inventory staff: their operational modules only.
- Patient portal and platform super admin: later phases.
- Enforce permissions and hospital/record scope on the backend, deny by default.

### Platform Super Admin display name

- The platform Super Admin is a system-wide role. The existing `hospital_admin` role applies
  to the hospital where it is assigned.
- Display the exact name **Super Admin** wherever the platform Super Admin is identified in
  the app, including dashboard greetings, account menus, profile headers and audit views.
  Keep the full label in greetings and compact layouts.
- Resolve the display name centrally using the server-confirmed platform role. Use the
  account ID to attribute actions in audit records and keep permission checks server-side.

## Core data model

### Implemented tables (panels 1–5)
Names below are database names (snake_case); Prisma models use PascalCase/camelCase mapped to them.
`?` = nullable. All tables use integer auto-increment ids and UTC `timestamptz` timestamps.

Panel 1 — Hospital
- hospitals(id, name, code unique, timezone, phone?, email?, address?, active, created_at, updated_at).
- One hospital, no branches: departments sit directly under the hospital.

Panel 2 — Department (belongs to the hospital)
- departments(id, hospital_id, name, code, description?, active, created_at, updated_at);
  unique (hospital_id, name), unique (hospital_id, code).

Panel 3 — Staff & Access
- users(id, email unique, password_hash, full_name, phone?, active, last_login_at?, created_at, updated_at).
- memberships(id, user_id, hospital_id, active, created_at); unique (user_id, hospital_id).
- roles(id, hospital_id, key, name, description?, is_system, active, created_at, updated_at);
  unique (hospital_id, key). Each hospital creates its own roles.
- permissions(id, key unique, description?). Fixed global list defined by code, e.g. `departments:write`.
- role_permissions(role_id, permission_id); primary key (role_id, permission_id).
- membership_roles(membership_id, role_id, hospital_id); primary key (membership_id, role_id);
  membership and role must belong to the same hospital.
- refresh_sessions(id, user_id, token_hash unique, family_id, expires_at, revoked_at?, rotated_at?, created_at).
- employees(id, hospital_id, user_id?, employee_code, full_name, department_id?, designation,
  joined_on, active, created_at, updated_at); unique (hospital_id, employee_code), unique (hospital_id, user_id);
  department must belong to the employee's hospital. Staff without a login have user_id = null.
- Each hospital has an employee code sequence. Staff creation assigns the next available
  `EMP-001` style code in the same transaction as the employee and optional login. The sequence
  starts after existing standard numeric codes and skips codes already assigned in that hospital.

Panel 4 — Doctor (an employee with a doctor profile)
- doctors(id, hospital_id, employee_id unique, registration_number, specialization, qualification?,
  consultation_fee decimal(10,2), active, created_at, updated_at); unique (hospital_id, registration_number).
- doctor_departments(doctor_id, department_id, hospital_id, is_primary); primary key (doctor_id, department_id).
  A doctor may work in several departments of the same hospital.

Panel 5 — Patient registration
- patients(id, hospital_id, patient_number, full_name, date_of_birth, phone?, created_by_user_id,
  updated_by_user_id, created_at, updated_at). Patient numbers are unique within a hospital.
  Registration increments the hospital's sequence and creates the record and audit event in one
  transaction. Composite foreign keys link both actors to memberships in the same hospital.
- Staff with access can search by patient number, name or phone and filter by registrar or
  registration dates in the hospital's time zone. The profile shows the original registrar,
  latest editor, staff codes where available, and the timestamps of both actions.

Shared
- audit_events(id, hospital_id, actor_user_id?, action, resource_type, resource_id, occurred_at, details json?).

### Role rules
- Permissions are a fixed list checked by code; hospitals cannot invent permissions.
- Permission catalogue (`src/modules/roles/role.defaults.ts`): hospital:read/write,
  departments:read/write, roles:read/write, staff:read/write, doctors:read/write,
  patients:read/write and audit:read.
- A new hospital receives a copy of default roles in the same transaction as the hospital insert;
  it may then edit, add or deactivate roles. `npm run db:seed` backfills missing roles.
  - hospital_admin (system): every permission.
  - doctor, nurse: departments, doctors (read).
  - receptionist: departments, doctors and staff (read), patients (read and write in new hospitals).
  - accountant: hospital, departments (read).
- `is_system` roles (hospital_admin) cannot be deleted or lose permissions.
- The last active hospital admin cannot be deactivated or lose the hospital_admin role (409).
- Roles are given to staff through their membership, so only staff with a login can hold roles.
- Grant only permissions the caller already holds in the hospital. The same rule applies to
  role permission replacement, staff role assignment, and changes that activate or deactivate
  those grants. Updating the name of login-enabled staff also checks the staff member's grants.
- The patient migration grants patient access to the existing system hospital-admin roles.
  Existing receptionists and custom roles receive access through the Roles panel.

### Integrity rules
- Same-hospital links are enforced by composite foreign keys, e.g. (department_id, hospital_id) → departments(id, hospital_id).
- Every query is scoped by hospital_id.
- Deactivate (active = false) instead of deleting; foreign keys use RESTRICT.
- Departments cannot be created or reactivated in an inactive hospital (409).
- Store timestamps in UTC; display hospital timezone; use Prisma `Decimal` for money, never JS `number`.

### Later tables
- Patient extensions: patient_contacts, patient_allergies.
- Scheduling: schedules, schedule_exceptions.
- Appointments / OPD: appointments, queue_entries, encounters, clinical_notes, vitals.
- Prescriptions: prescriptions, prescription_items.
- Lab / Radiology: diagnostic_tests, diagnostic_orders, diagnostic_order_items, results, result_files.
- Wards / IPD: wards, beds, admissions, bed_assignments, nursing_records, discharge_summaries.
- Pharmacy / Inventory: medicines, medicine_batches, stock_movements, suppliers, purchase_orders, purchase_order_items.
- Billing: invoices, invoice_items, payments, refunds, service_charges.
- Insurance: insurance_providers, patient_policies, claims.
- Emergency / OT: emergency_cases, operation_theatres, surgeries, surgery_team_members.
- HR / Payroll: shifts, attendance, leave_requests, payroll_runs, payslips.
- Notifications: notifications, notification_templates.

## API conventions
- Prefix `/api/v1`; JSON; pagination, filtering and stable sorting for lists.
- Hospital endpoints: GET/POST `/hospitals`; GET/PATCH/DELETE `/hospitals/{id}`. GET lists only the caller's
  hospitals; POST needs only a login and makes the creator the new hospital's hospital_admin.
- Hospital-scoped resources nest under `/hospitals/{hospitalId}` (below written relative to it).
- Every `/api/v1` route except login/refresh/logout needs a Bearer access token (401). Each route then needs one
  permission in that hospital (403), checked on every request through an active membership, an active role and
  an active user, so changes apply at once: `hospital:*` on `/hospitals/{id}`, `departments:*`, `roles:*`,
  `staff:*`, `doctors:*` (`:read` for GET, `:write` for everything else), `audit:read`.
- Department endpoints: GET `/departments?active=&search=`; POST `/departments`;
  GET/PATCH/DELETE `/departments/{id}`. Unknown fields in PATCH are rejected (422).
- Staff endpoints: GET `/staff?departmentId=&active=&search=`; POST `/staff` (optional `login: {email, password}`
  and `roleIds`); GET/PATCH/DELETE `/staff/{id}`; PUT `/staff/{id}/roles` (replaces the set).
  Omit `employeeCode` on POST to generate it. Existing clients can supply a specific code,
  and PATCH can update it subject to the same per-hospital uniqueness rule.
  Deactivating staff also deactivates their membership; `joinedOn` is a `YYYY-MM-DD` date.
- Role endpoints: GET/POST `/roles`; GET/PATCH/DELETE `/roles/{id}`; PUT `/roles/{id}/permissions` (replaces the set).
  Role `key` is immutable; responses list permission keys and `memberCount`.
- Permission catalogue: GET `/api/v1/permissions` (global, not hospital-scoped).
- Doctor endpoints: GET `/doctors?departmentId=&active=&search=`; POST `/doctors` (body has employeeId);
  GET/PATCH/DELETE `/doctors/{id}`; PUT `/doctors/{id}/departments` with `{departmentIds, primaryDepartmentId}`
  (replaces the set; exactly one primary). `employeeId` is immutable; `consultationFee` is a decimal string
  such as "500.00". Staff must be active to get or regain a doctor profile; deactivating staff also
  deactivates their doctor profile.
- Patient endpoints use GET/POST `/patients`, GET/PATCH `/patients/{id}` and GET
  `/patients/registrars`. Lists accept `page`, `pageSize`, `search`, `createdByUserId`,
  `registeredFrom` and `registeredTo`. The create and update bodies accept the person's name,
  date of birth and phone. The server sets both actor IDs and the patient number.
- Audit events: GET `/audit-events?action=&resourceType=&resourceId=&actorUserId=` (read-only, newest first).
  Written in the same transaction as the change: `staff.create|update|deactivate|set_roles`,
  `role.create|update|deactivate|set_permissions`, `doctor.create|update|deactivate|set_departments`,
  and `patient.create|update`.
  Details hold ids and changed field names only, never passwords, tokens or clinical content.
- DELETE on master records deactivates (active = false); it never removes rows.
- Auth endpoints: POST `/auth/login`, `/auth/refresh`, `/auth/logout`; GET `/auth/me`.
  Access tokens are valid for up to 15 minutes and require the referenced session and account
  to remain active. Logout revokes the current session family. Refresh replaces its session,
  keeps the same family and ends the old access token. Reuse of a rotated token in a live
  family revokes the user's sessions.
- Login needs an active user and an active membership. Wrong email and wrong password give
  the same 401. Deactivating a member's last login-enabled staff membership revokes their sessions.
- Future resources include `/appointments`, `/encounters` and `/admissions`.
- Explicit transition endpoints: `/appointments/{id}/check-in`, `/cancel`, `/complete`.
- Use 201 for creation, 401/403 for auth failures, 404 for missing, 409 for conflicts, 422 for validation.
- Return response schemas; never expose hashes or internal secrets.

## First end-to-end workflow: OPD
1. Admin creates department, doctor and schedule.
2. Receptionist registers synthetic patient and books appointment.
3. Check-in creates queue entry; doctor starts encounter.
4. Doctor records notes and optional prescription or diagnostic order.
5. Authorized staff fulfill orders; billing records charges and payments.
6. Complete encounter and retain visit history; schedule follow-up if needed.
- Appointment states: booked -> checked_in -> in_progress -> completed.
- Cancellation/no-show are explicit alternate transitions; validate each transition.
- Walk-ins may create an appointment at check-in; urgent care never waits for payment.

## Critical business rules
- Prevent overlapping active doctor bookings using database exclusion constraints (raw SQL in a Prisma migration) or row locking.
- Allocate beds atomically; prevent overlapping active assignments.
- Use one transaction per business operation; rollback on failure.
- Prevent negative stock; dispense by valid batch and record stock movement.
- Preserve signed clinical records; corrections are versioned and attributable.
- Use idempotency keys for payment operations and retryable side effects.
- Deactivate referenced master records rather than destructively deleting history.

## Security and reliability
- Hash passwords with bcrypt (async, cost 10, max 72 bytes); short-lived access tokens and rotated refresh tokens.
- Next.js BFF keeps tokens server-side or in secure HttpOnly cookies; protect against CSRF.
- Validate issuer, audience, expiry and permissions; revoke refresh sessions on logout.
- Restrict CORS if direct browser access is used; rate-limit authentication.
- Audit sensitive reads and writes; never log clinical content or credentials.
- Private file storage, authorized downloads, encryption, backups and restore tests.
- Test cross-hospital access, invalid transitions, concurrent bookings and rollback.
- Real deployment requires privacy/legal review, clinical validation and operational safeguards.
