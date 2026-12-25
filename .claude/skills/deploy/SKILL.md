---
name: deploy
description: Deploys Talents to production safely — pre-flight checks, local build and syntax gate, commit and push to main, confirming the run landed, and unauthenticated smoke tests. Use whenever the user says /deploy, "deploy", "push to main", "ship it", "push to production", "release this", or asks to get current changes live.
---

# Deploy Talents to production

## The pipeline

**The push is the deploy.** `.github/workflows/deploy.yml` runs on every push to `main`: it SSHes in
as `talents`, pulls, installs, builds, restarts the service and curls `/api/health`. `main` is
production and there is no staging. **Stop and report at the first failure.**

| Value | Talents |
|---|---|
| GitHub repo | `lazarpp2/talents-hub` |
| Domain | `talants-hub.com` (spelled with an "a"; `talents-hub.com` is not ours) |
| Host | Hostinger VPS `76.13.39.113`, shared with Bit Employee |
| Admin SSH | `ssh -i ~/.ssh/bit_employee_hostinger root@76.13.39.113` |
| User / service | `talents` |
| App directory | `/opt/talents/app` |
| Data directory | `/opt/talents/data` |
| Port | `3002` (Bit Employee owns `3001`) |

**Never borrow Bit Employee's paths, service or repo.**

## Step 1 — Pre-flight

1. Confirm the working directory is `/Users/lazarpetrov/MUSK v2/talents`. Other projects sit one
   directory up. If the changes belong to one of those, stop and confirm.
2. `git status` and `git diff --stat`. List what will ship. Flag anything secret, temporary or
   unrelated, and ask before including it.
3. `git fetch origin && git status -sb`. If behind, `git pull --ff-only` and re-run Step 2.
4. Never `git add -A`. Never stage `.env`.
5. For a diff of roughly 50+ lines, or anything touching auth, the DB or backups, recommend
   `/code-review` first.

## Step 2 — Local gate

1. `npm run build`, even for server-only changes. A failing build is a hard stop.
2. Syntax-check every changed server file (`node --check <file>`), using the Node version the
   project requires.
3. Migrations must be additive and safe against a populated database. Never `DROP`. Run a
   non-trivial one twice against a scratch copy of the old schema.

## Step 3 — Commit and push

1. `git add <paths>`, only this change's files.
2. One-line commit message describing the user-visible change.
3. `git push origin main`.

## Step 4 — Confirm the run landed

Check the Actions run, then the host: **HEAD, service restart time and build output mtime must all
move.** Run host git as the app user, not root. A red run can leave a pulled tree with a stale
build, so never assume it left production untouched. Manual host commands are a fallback only,
never while a CI run is in flight.

## Step 5 — Smoke test (unauthenticated only)

`https://talants-hub.com` returns 200 and `/api/health` returns `{"data":{"ok":true},"error":null}`.
An unauthenticated `POST` to `/api/auth/set-password` with no body must return 401.
Claude never logs in to production or reads or writes its data. Live feature checks are the
user's job.

## Step 6 — Report

Commit and files shipped, host evidence, smoke-test results, and what is left for the user. Never
report a partial deploy as done.

## Hard rules

- Never push with a failing build.
- Never stage `.env`.
- Never delete, move or repoint the production data directory or DB path.
- Never touch another project's service, directory or nginx config on a shared host.
