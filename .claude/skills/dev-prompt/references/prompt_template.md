# Prompt Template

Use this structure for every task prompt. Fill every section — omitting one
degrades the next session's ability to execute.

**Presentation rule:** wrap every prompt body in a fenced code block, preceded
by the separator header from SKILL.md Phase 4. That way the user can triple-click
the code block and paste it directly into a new session.

**No nested fences — ever.** The prompt body is itself inside triple backticks.
Any code sample you include inside the prompt must use 4-space indentation, not
its own triple-backtick fence. Nested fences force the user to do a two-step copy
instead of one, which is the exact failure mode this format is designed to prevent.

**First line = `TASK N — [Layer]: [Title]`.** Claude Code names a session after the
first line of the message that opens it, so this line is what shows up in the user's
sidebar. It must be the first line inside the code block, followed by a blank line.

**No production verification — ever.** No prompt may instruct a session to open the
live site, log in to production, click through production UI, or run commands against
production data. Verification is local: builds, syntax checks, tests, and a local dev
server. Checking the live site is the user's job.

---

## Standard task prompt

```
TASK N — [Layer]: [Title]

You are working on [project name / description] at:
[absolute path to project root]

Stack: [framework, DB, auth mechanism, API pattern — 2-3 lines max]

Load first: [project skill(s) + the one reference file this task needs, e.g.
"invoke bit-employee-platform, then read references/crm.md". Omit if none.]

─── CONTEXT ───
[2–4 sentences describing the broader feature this task belongs to.]

─── WHAT ALREADY EXISTS ───
Read these files before starting:
  [file path 1] — [what it does relevant to this task]
  [file path 2] — [what it does relevant to this task]

Key things already in place:
- [Specific thing that exists — name tables/functions/routes]
- [Pattern to follow: "Follow the same pattern as [file path]"]

─── WHAT IS MISSING ───
[The specific gap this task fills. Name the exact table/route/component
that doesn't exist yet.]

─── TASK ───
1. [First action — name the exact file to edit/create]
   [Sub-detail — field names, types, route path, response shape]

2. [Second action]

─── DO NOT TOUCH ───
- [file or system to leave alone] — [one-line reason]

─── VERIFY ───
After completing all steps, run:
  [shell command — usually npm run build, a syntax check, or a curl against
   the LOCAL dev server]
Fix any errors before considering the task done.

Verify locally only. Do not open the production site, do not log in to
production, and do not run anything against production data.
```

---

## Deploy task (always the final task)

Every sequence ends with a deploy task. This task should only run after all
previous tasks are merged/complete on the branch.

```
TASK N — Deploy: Ship [feature summary]

You are working on [project name / description] at:
[absolute path to project root]

Stack: [THIS project's real deploy pipeline, from its CLAUDE.md or deploy
skill — e.g. "push to main triggers .github/workflows/deploy.yml, which
builds and restarts on the VPS". Never copy another project's pipeline.]

─── CONTEXT ───
All feature tasks are complete. This final task verifies the build, commits
everything, and pushes to main to trigger production deployment.

─── WHAT ALREADY EXISTS ───
[If the project has a `deploy` skill, replace the TASK steps below with:
  "Invoke the `deploy` skill and follow it end to end. Files to ship: …"
 and keep only DO NOT TOUCH and VERIFY. Otherwise:]
Read this file before starting:
  CLAUDE.md — full deployment pipeline, pre-deploy checklist, and error lookup

─── TASK ───
1. Run the frontend build to verify it succeeds before pushing:
     cd "[absolute path to client/]" && npm run build
   Confirm that dist/ is created at the repo root (not inside client/).
   Fix any build errors before proceeding.

2. Review all changed files — do NOT stage .env files or any file containing
   secrets or credentials.

3. Stage the specific files changed across all tasks (list them explicitly —
   do not use git add -A):
     git add [file1] [file2] ...

4. Commit with a descriptive message covering the full feature:
     git commit -m "[feature summary — what changed and why]"

5. Push to main:
     git push origin main

─── DO NOT TOUCH ───
- [The project's persistent data — its volume / data directory, DB path and
  storage env vars. Name them from the project's docs.]

─── VERIFY ───
After pushing, confirm the pipeline(s) report success, the way the project's
deploy skill or CLAUDE.md says to. Name the workflow file or dashboard.

Stop there. Do NOT open the production site, do NOT log in to production, and
do NOT run any check against production data or UI. Report the pipeline status
and tell the user the live smoke test is theirs to run.
```

---

## Layer labels
Use one of: `Backend`, `Frontend`, `DB`, `Config`, `Integration`, `Cleanup`, `Deploy`

## VERIFY commands (local only)
- Frontend build: `cd "[path/to/client]" && npm run build`
- Backend syntax: `node --input-type=module <<< "import './index.js'"`
- Local endpoint: `curl -s http://localhost:PORT/api/route`

Never point a VERIFY command at a production host.
