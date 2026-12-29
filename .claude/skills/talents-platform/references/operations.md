# Operations

## Environment variables

`.env.example` lists them. Local values go in `.env` at the project root (gitignored), read by
`server/index.js` through `dotenv`; production values live on the host.

| Variable | Meaning |
|---|---|
| `NODE_ENV` | `development` locally, `production` on the host. `production` makes cookies `Secure` |
| `PORT` | Server port on `127.0.0.1`; default `3002` |
| `DB_PATH` | SQLite file path; empty uses `data/talents.db` |
| `JWT_SECRET` | Signs login tokens; `openssl rand -hex 32`. The server only warns if it is missing, but signing in then fails |
| `ADMIN_EMAIL` | First admin, seeded when the `users` table is empty, for example `admin@example.com` |
| `ADMIN_SETUP_CODE` | Password for the first login only; `openssl rand -hex 32`. Under 16 characters is rejected |

## Database

| Where | Path |
|---|---|
| Default (local) | `data/talents.db` in the project root |
| Production | `/opt/talents/data/talents.db` |

The production path is outside the app directory and is set through `DB_PATH` on the host. Without
it the app would use `/opt/talents/app/data/talents.db`.

## Node 22

Use `/Users/lazarpetrov/.nvm/versions/node/v22.23.2/bin`. Put it first on `PATH` before running npm
or node, so that `better-sqlite3`, a native module, is installed and run with the same version:

```bash
export PATH="/Users/lazarpetrov/.nvm/versions/node/v22.23.2/bin:$PATH"
```

`package.json` `engines` allows `>=20.9.0`; local work uses 22.

## Local commands (from the project root)

| Command | What it does |
|---|---|
| `npm install` | Server dependencies |
| `npm --prefix client install` | Client dependencies |
| `npm run dev` | API on port 3002, restarting on changes |
| `npm --prefix client run dev` | Vite on port 5174, proxying `/api` to `127.0.0.1:3002` |
| `npm test` | Server tests, against a temporary database |
| `npm run build` | Reinstalls client dependencies and builds into `dist/` |
| `npm start` | Serves `dist/` and the API, as production does |

`.claude/launch.json` defines the `api` and `client` preview servers. `api` runs without `--watch`,
so restart it after server changes.

## Shared code

`shared/` at the project root holds values that both `server/` (validation) and `client/` (forms,
labels, filters) import, so they are defined once.

| File | Exports |
|---|---|
| `shared/countries.js` | `COUNTRY_CODES`: the 249 ISO 3166-1 alpha-2 codes |
| `shared/clientOptions.js` | `DEAL_MODELS`, `CLIENT_TYPES`, `PAYMENT_TYPES`, `BRAND_CURRENCIES`, `PAYMENT_RECIPIENTS`, `REVENUE_RECIPIENTS`, `CLIENT_STATUSES` (`{ value, label }` lists), `CLIENT_FEE_CURRENCIES` (currency by payment type) and `labelFor(options, value)` |

Two settings in `client/vite.config.js` go with this:

- `server.fs.allow: ['.', '../shared']` lets the dev server read `shared/` without exposing `.env`
  or `data/`.
- `build.assetsInlineLimit` keeps the `flag-icons` flags as separate files. Inlined, they add about
  360 kB to the CSS.

`flag-icons` and `react-icons` are client dependencies.

## Shipping

Use the [deploy skill](../../deploy/SKILL.md).
