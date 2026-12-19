# Git Branching Rules

"Branch" here means a **Git/GitHub branch**. The hospital itself has no branches.

## Branch model

- `main`: always working and deployable. Protected: no direct pushes.
- `develop`: integration branch. Every feature PR merges here first.
- Feature branches: short-lived, cut from `develop`, one small feature each, merged by Pull Request.
- Release: when a panel is complete and tests pass, open a PR from `develop` to `main` and tag `v0.<panel>.0`.

## Branch naming: `<type>/<panel>-<feature>`

- **type** is one of: `feat`, `fix`, `test`, `docs`, `chore`, `refactor` (the same words as commit types).
- **panel** is one of: `setup`, `hospital`, `department`, `staff`, `auth`, `rbac`, `doctor`, `patient`, …
  For frontend work use `web-<panel>`.
- **feature** is a short kebab-case description of the change.
- Use lowercase letters, digits and hyphens only. No spaces, underscores or personal names.

Examples:

```text
chore/setup-backend-skeleton
feat/hospital-crud
feat/department-crud
feat/rbac-seed-roles
feat/auth-login
fix/department-reactivate-check
test/hospital-pagination
docs/commands-cheatsheet
feat/web-department-panel
```

## Panel → branch roadmap

- Panel 1, Hospital: `feat/hospital-crud` → release `v0.1.0`
- Panel 2, Department: `feat/department-crud`, `refactor/department-remove-branches` → `v0.2.0`
- Panel 3, Staff & Access: `feat/rbac-seed-roles`, `feat/role-crud`, `feat/staff-crud`, `feat/auth-login`,
  `feat/auth-rbac-middleware` → `v0.3.0`
- Panel 4, Doctor: `feat/doctor-crud` (profile + departments), `feat/audit-events` → `v0.4.0`
- Panel 5, Patient registration: `feat/patient-registration` for registration, search and audit attribution.
- Frontend: `chore/web-setup`, `feat/web-auth`, `feat/web-ui-shadcn`, then `feat/web-<panel>-panel`, following the same rules.

## Commits

- Use Conventional Commits with the subject at most 50 characters, e.g. `feat(department): add department CRUD`.
- The scope is the panel name, e.g. `feat(hospital)`, `fix(department)`, `docs(commands)`.
- Keep commits small, in this order: schema → service → controller/routes → tests → docs.
- Never commit `.env`, credentials, `dist/`, `node_modules/` or the generated Prisma client (`src/generated/`).

## Pull Requests

- One feature per PR.
- The PR description lists the endpoints, the tests that were run and their results, and known limitations
  (the same content as the completion report in CLAUDE.md).
- A PR must pass the typecheck and tests (lint and format once they are set up) before merging.
- Update HISTORY.md in the same PR as the feature.
- Squash-merge into `develop`, then delete the branch.

## Open decisions

- Keep `develop`, or use only `main` plus feature branches (simpler for solo learning)?
- GitHub repository: is it created yet, and is it public or private?
- Commit the existing work as one initial commit, or split it into retro commits per feature?
- Add GitHub Actions CI (typecheck + tests) now or later?
