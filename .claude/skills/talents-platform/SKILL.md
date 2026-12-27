---
name: talents-platform
description: Maps the Talents schema, routes, env vars, storage and client. Load it before changing code in this project.
---

# Talents platform

Express 5, better-sqlite3 and JWT cookies in `server/`. React 18, Vite 6 and CSS Modules in
`client/`, built into `dist/`, which the server serves along with the API on port 3002.

| Area | Reference |
|---|---|
| Users (with managers and invites), clients, brands, deals, Aff Platforms, payment details, client payment methods and invoices tables, API routes, roles, cookies, first login | [backend.md](references/backend.md) |
| Client routes, auth context, CSS tokens, page pattern | [client.md](references/client.md) |
| Env vars, database paths, local dev, Node version | [operations.md](references/operations.md) |

Shipping: the [deploy skill](../deploy/SKILL.md).

Update the matching reference in the same commit as the code it describes.
