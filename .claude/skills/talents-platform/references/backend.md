# Backend

## Files

- `server/index.js`: loads `.env`, seeds the admin, listens on `127.0.0.1`.
- `server/app.js`: the Express app (tests import it without listening).
- `server/db/database.js`: `getDb()` opens SQLite (WAL) on first use and creates the schema.
- `server/services/users.service.js`: user queries, seeding, setup code, password hashing.
- `server/routes/auth.routes.js`: the `/api/auth` routes, tokens and cookies.
- `server/test/auth.test.js`: run with `npm test`.

## Schema: `users`

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | |
| `email` | `TEXT COLLATE NOCASE NOT NULL UNIQUE` | Case does not make a new account |
| `password_hash` | `TEXT` | bcrypt, 12 rounds. `NULL` means first-login setup is not finished |
| `role` | `TEXT NOT NULL DEFAULT 'admin'` | Returned to the client; nothing checks it yet |
| `active` | `INTEGER NOT NULL DEFAULT 1` | `0` blocks login and invalidates existing tokens |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | Set when the first password is saved |

The table is created with `CREATE TABLE IF NOT EXISTS`, so editing that statement does not change an
existing database. A new column needs an additive migration.

Never return a raw row. Use `toPublicUser(row)`, which gives `{ id, email, role, created_at }` (the
"user" below) and `null` for no row.

## Routes

Every API response is `{ data, error }`.

| Method and path | Success | Failures (`data` is `null`) |
|---|---|---|
| `GET /api/health` | 200 `{ data: { ok: true }, error: null }`. Public; the deploy curls it | |
| `POST /api/auth/login` `{ email, password }` | 200 `data: { setup_required: false, user }` and the session cookie. First login: 200 `data: { setup_required: true, user: null }` and the setup cookie | 400 `Email and password required`; 401 `Invalid credentials`; 429 |
| `POST /api/auth/set-password` `{ password }` | 200 `data:` user, session cookie set, setup cookie cleared | 401 no valid setup cookie (checked before the body); 400 under 10 characters, over 72 bytes, or equal to the setup code; 409 password already set; 429 |
| `GET /api/auth/me` | 200 `data:` user, or `null` when there is no valid session (not an error) | |
| `POST /api/auth/logout` | 200 `{ data: null, error: null }`, both cookies cleared | |
| any other `/api/*` | | 404 `Not found` |

- `login` and `set-password` each allow 10 requests per 15 minutes per client, counted separately.
  The 429 body is `{ data: null, error }`. `app.set('trust proxy', 1)` assumes one proxy (nginx).
- Every login failure past input validation returns the same 401: unknown email, inactive account,
  wrong password or wrong setup code.
- Errors thrown in a request return `Bad request` (4xx) or `Internal server error` (500).
- Non-API requests get static files from `dist/`, then `index.html` (SPA fallback).

## Cookies

Both hold an HS256 JWT `{ userId, purpose }` signed with `JWT_SECRET`. Both are `httpOnly`,
`SameSite=Lax`, and `Secure` when `NODE_ENV=production`.

| Cookie | `purpose` | Path | Lifetime |
|---|---|---|---|
| `token` | `session` | `/` | 24 hours |
| `setup_token` | `setup` | `/api/auth` | 15 minutes |

A token is accepted only for its own purpose, and the user is re-read from the database each time.
Logout clears the cookies; there is no server-side revocation list.

## First login

1. On start, `seedAdmin()` inserts `ADMIN_EMAIL` (for example `admin@example.com`) with a `NULL`
   password hash, only if the `users` table is empty.
2. The admin signs in with that email and `ADMIN_SETUP_CODE` as the password. The code is accepted
   only if the account has no password, its email matches `ADMIN_EMAIL`, and the configured code is
   at least 16 characters.
3. The server sets `setup_token`, not a session.
4. The admin chooses a password at `/set-password`. The update applies only while the hash is
   `NULL`, so setup works once. The server then clears `setup_token` and sets the session.

**Why the setup code exists:** the site is public, so an email alone must not be able to claim the
admin account.

## Adding a protected route

There is no auth middleware yet. The first protected route should add one that accepts only purpose
`session` tokens, so a setup token never grants access, and that rejects missing or inactive users.
`userFromToken(req.cookies?.token, 'session')` in `auth.routes.js` already does this check; it is not
exported.
