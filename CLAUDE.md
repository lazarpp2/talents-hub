# Talents — Project Guide for Claude

Live at `talants-hub.com`. For now it is a "coming soon" page: a dependency-free Node server
(`server/index.js`, port 3002) serving `dist/`, built from `client/` by `npm run build`.
The product and final stack are not defined yet.

## Start here

- **Planning a feature?** Use the `dev-prompt` skill. Type `/dev-prompt` to run the planning on Opus.
- **Shipping?** Use the `deploy` skill. A push to `main` deploys to production.
- Once there is real code, add a `talents-platform` skill: a short index plus one reference file per
  area (schema, routes, env vars, storage, deploy), kept up to date in the same commit as changes.

## Scope guard

This project is `/Users/lazarpetrov/MUSK v2/talents`. The sibling folders (`Bit Employee`,
`iGs - Employee`, `iGs-School`, `iGs-Designs`) are separate projects. Never edit them from here;
they may be read as architectural reference.

## Conventions

- API responses are `{ data, error }` everywhere, errors included.
- Migrations are additive only. Never `DROP`.
- Secrets live in `.env` or the host, never in source. No debug endpoints.
- Follow the nearest existing sibling rather than inventing a pattern.
- Verify locally. Never verify against production.
- Commit or push only when the user asks, and ship through the `deploy` skill.

## Models

Sonnet for development (`.claude/settings.local.json`). `dev-prompt` declares `model: opus`.
