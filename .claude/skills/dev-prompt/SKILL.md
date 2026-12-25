---
name: dev-prompt
description: >
  Breaks a feature or goal into a sequenced set of self-contained implementation
  prompts — one per subtask — each rich enough that a fresh Claude Code session
  can execute it cold with no prior context. Use this skill when the user types
  /dev-prompt, or whenever they want to plan work before starting it, divide a
  large feature into chunks, create a handoff-ready task list, write prompts for
  parallel agents, or asks "how should we break this down?", "write me the prompts",
  "create implementation tasks", "plan this feature", or similar. Trigger
  proactively when the user has just described a multi-file, multi-layer feature
  and hasn't started coding yet — that's the ideal moment to produce the task
  prompt set before anything breaks.
model: opus
---

# Dev Prompt

You turn a feature description + a codebase into a numbered set of
**self-contained implementation prompts**. Each prompt is a complete brief that a
fresh Claude Code session — one that has never seen this conversation — can pick up
and execute without guessing.

**Model split.** Typed as `/dev-prompt`, this skill runs on **Opus** (`model: opus`
above). The sessions that execute the prompts start on the project's default model,
usually **Sonnet**. So the planning happens here, and the prompts must be explicit
enough for a fast executor: exact paths, exact names, exact response shapes, exact
verify commands. Leave no design decisions open for the executor to make.

## Phase 1 — Read before you write

The biggest failure mode is writing prompts that reference files, patterns, or APIs
that don't actually exist, or miss things that do. Prevent this by reading first:

0. **The project's own map, first.** Read the root `CLAUDE.md` and invoke any
   start-of-session skill it names, such as a platform-map skill and its per-area
   reference files. It usually answers items 1–5 faster and more reliably than the
   code. Note which skills a task session should load, so you can name them in the
   prompts.
1. **Entry points** — server entry, router, app root (e.g. `index.js`, `App.jsx`)
2. **Schema / data layer** — DB migrations, models, or schema files
3. **One existing route or API file** most similar to what the feature needs
4. **One existing frontend page** most similar to what the feature needs
5. **Config files** that affect the feature (env vars, vite.config, package.json)

Read these files with the Read tool before writing a single prompt. You're looking
for: exact file paths, naming conventions, import patterns, how the team handles
auth/error/loading, what already exists vs. what's missing.

## Phase 2 — Map the dependency chain

Every feature has a natural build order. Work back from the user-facing output:

```
UI needs → API needs → DB/service needs → config/env needs
```

Identify the layers the feature touches and sort them. Tasks that depend on each
other must be sequenced. Tasks that don't share dependencies can run in parallel —
flag this explicitly so the user knows.

Aim for **4–8 tasks**. Too few means tasks are too large to execute cleanly in one
session. Too many means unnecessary overhead. If a task would touch more than 3–4
files, consider splitting it.

## Phase 3 — Write the prompts

Write one prompt per task. Use the template in `references/prompt_template.md`.
**Always include a final Deploy task** — see the deploy template in that file.
**Describe the project's real pipeline, never a generic one.** Take it from its
`CLAUDE.md` or its `deploy` skill. If a `deploy` skill exists, the deploy task
invokes it rather than restating the steps.

The non-negotiable parts of every prompt:

**First line — the task title.** The very first line *inside* the prompt body must be:

    TASK N — [Layer]: [Title]

followed by a blank line, then `You are working on ...`. Claude Code names a session
after the first line of the message that starts it, so this is what makes the task
appear in the sidebar as `TASK 3 — Backend: Render presets API`. Number the tasks in
execution order and never skip or reuse a number — the sidebar is the user's only
map of which task is which.

**Working directory** — the absolute path to the project root. A fresh session
needs this to use file tools.

**Stack/tech context** — 2–3 lines: framework, DB, auth approach, how the API is
called from the frontend. Don't make the next session rediscover this.

**Load first** — the project skills and reference files the session should open
before anything else. For example: "Invoke `bit-employee-platform`, then read its
`references/crm.md`". Name the one or two that matter, not every skill. This is the
cheapest context a fresh session can get.

**Pattern reference** — name a real file the session should imitate. This is the
single most effective shortcut: "follow the same pattern as `server/routes/contingent.routes.js`"
eliminates pages of explanation.

**Current state** — what the relevant files do *right now*, in 2–5 bullet points.
This prevents the session from re-implementing things that exist or fighting with
things it doesn't expect.

**What's missing** — the specific gap this task fills. Be concrete: "there is no
`clients` table" beats "the database needs updating".

**Numbered task steps** — imperative, specific, in the order they should happen.
Include field names, method names, route paths, response shapes where known.

**Do NOT touch** — explicit list of files/systems to leave alone. This is how you
keep tasks isolated and prevent accidental regressions.

**Verify** — a shell command (usually a build or test) the session can run to
confirm success before finishing. **Local only** — see the rule below.

## Testing and verification are local only

Never write a prompt that asks a session to validate the feature against production.
This applies to every task, including the deploy task.

Forbidden in any prompt you write:

- Opening the production site in a browser (or any browser/UI automation against it)
- Logging in to production, or using production credentials at all
- Clicking through production UI to "confirm the feature works"
- Running scripts, curl calls, or database queries against production data

Allowed instead: local builds, local syntax checks, local test suites, and requests
against a locally running dev server. For the deploy task, verification stops at the
pipeline — confirm the deploy job/service reports success, then hand off to the user.
State plainly in the prompt that checking the live site is the user's job.

## Phase 4 — Present the output

Output each task in its own clearly delimited block so the user can copy it
directly into a new Claude Code session without selecting around surrounding text.
The format for each task must be:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 TASK N — [Layer]: [Title]
 ↓ Copy everything below into a new Claude Code session ↓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

Then immediately follow it with the prompt body as a fenced code block (triple
backticks). The first line inside that code block repeats the same
`TASK N — [Layer]: [Title]` line, so the pasted session is named correctly in the
sidebar. One separator header + one code block per task, nothing in between.
Keep any explanatory notes *outside* the code block so what's inside is purely
the paste-ready prompt.

**CRITICAL — no nested fences:** Never use triple-backtick code blocks inside the
prompt body. The outer fence is what the user copies; a nested fence breaks the
selection and forces a two-step copy. For code samples inside the prompt, use
4-space indentation only. This is the single most common failure mode of this
skill — enforce it without exception.

After all tasks, add a short **execution guide**:

```
## Execution order
Task 1 → Task 2 (needs Task 1's DB table)
Task 3 → Task 4 (needs Task 2's API)
Tasks 3 and 5 can run in parallel (no shared files)
Task N — Deploy (always last, after all others are done)
```

This tells the user which tasks block others and which can be handed to separate
sessions simultaneously.

Finally, ask: "Does the scope look right, or should I split/merge any tasks?"
Give the user a chance to adjust before they start spinning up sessions.

---

See `references/prompt_template.md` for the exact prompt structure to fill in for
each task.
