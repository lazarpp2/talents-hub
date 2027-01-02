# Backend

## Files

- `server/index.js`: loads `.env`, seeds the admin, listens on `127.0.0.1`.
- `server/app.js`: the Express app (tests import it without listening).
- `server/db/database.js`: `getDb()` opens SQLite (WAL) on first use, creates the schema and adds missing `users`, `clients`, `deals`, `brands`, `invoices`, `our_invoices` and `deal_invoices` columns.
- `server/services/users.service.js`: user queries, seeding, setup code, password hashing.
- `server/middleware/auth.js`: `requireAuth`, `requireAdmin` and `userFromToken`, which checks a token.
- `server/routes/auth.routes.js`: the `/api/auth` routes, token signing and cookies.
- `server/services/clients.service.js`: client queries, `toPublicClient`, `validateClient`, `validateClientStatus`, `updateClientStatus` and `findClientConflict`.
- `server/routes/clients.routes.js`: the `/api/clients` routes, all behind `requireAuth`.
- `server/services/clientPaymentMethods.service.js`: client payment method queries, `toPublicPaymentMethod` and `validatePaymentMethod`.
- `server/routes/clientPaymentMethods.routes.js`: the `/api/clients/:clientId/payment-methods` routes, all behind `requireAuth`.
- `server/services/links.js`: `isBlank` and `normalizeLink`, the link check for clients, brands, deals and Aff Platforms.
- `server/services/text.js`: `optionalText`, the check for optional text on brands and deals.
- `server/services/brands.service.js`: brand queries, `toPublicBrand`, `getBrandWithToken` and `validateBrand`.
- `server/routes/brands.routes.js`: the `/api/brands` routes, all behind `requireAuth`.
- `server/services/deals.service.js`: deal queries, `toPublicDeal`, `getDealWithToken`, `listDealsWithToken`, `clientHasDeals`, `paymentMethodHasDeals` and `validateDeal`.
- `server/routes/deals.routes.js`: the `/api/deals` routes, all behind `requireAuth`.
- `server/services/reports.service.js`: `validatePeriod` and `getReport`, each deal's iGsuite figures.
- `server/routes/reports.routes.js`: the `/api/reports` route, behind `requireAuth`.
- `server/services/dashboard.service.js`: `getHighlights`, the dashboard's counts and available revenue.
- `server/routes/dashboard.routes.js`: the `/api/dashboard` and `/api/dashboard/comparison` routes, behind `requireAuth`.
- `server/services/comparison.service.js`: `comparisonPeriods` and `getComparison`, this month's FTDs and deposits against last month's.
- `server/services/invoiceStatus.service.js`: `changeInvoiceStatus`, which moves a row of `invoices`, `our_invoices` or `deal_invoices` between statuses.
- `server/services/invoices.service.js`: `listFixFees`, `ownShare`, `fixFeeInvoiced`, `closureInvoiced`, `pickFields`, `missingBrandFields`, `dealHasInvoices`, `listTalentsPaymentMethods`, `toPublicInvoice`, `listInvoices`, `getInvoice`, `validateFixFeeInvoice`, `validateClosureInvoice`, `createInvoice`, `moveInvoice` and `deleteInvoice`.
- `server/routes/invoices.routes.js`: the `/api/invoices` routes, all behind `requireAuth`.
- `server/services/monthClosures.service.js`: `closableMonths`, `getClosableMonth`, `validateClosure`, `closeMonth`, `monthTotals`, `listClosures` and `dealHasClosures`. `getClosableMonth` and `closeMonth` take a table, `month_closures` (default) or `revenue_closures`, and throw on any other.
- `server/routes/monthClosures.routes.js`: the `/api/month-closures` routes, all behind `requireAuth`.
- `server/services/dealFlow.service.js`: the new flow's shared code: `spentCents`, `dealUsedInFlow`, `toPublicDealInvoice`, `getDealInvoice`, `toDealInvoiceValue`, `createDealInvoice`, `addAccumulation`, `listAccumulated`, `validateGroupInvoice` and `createGroupInvoice`. It imports from `invoices.service.js`, which must never import it back.
- `server/services/fixFees.service.js`: `listDealFixFees`, `accumulateFixFee` and `invoiceFixFee`.
- `server/routes/fixFees.routes.js`: the `/api/fix-fees` routes, all behind `requireAuth`.
- `server/routes/dealInvoices.routes.js`: the `/api/deal-invoices` routes (Payments), behind `requireAuth`.
- `server/services/talents.service.js`: Talents $$$: `listClientBalances`, `listBrandBalances`, `toPublicTalentsInvoice`, `listTalentsInvoices`, `getTalentsInvoice`, `validateTalentsInvoice`, `createTalentsInvoice` and `moveTalentsInvoice`.
- `server/routes/talents.routes.js`: the `/api/talents` routes, all behind `requireAuth`.
- `server/services/revenue.service.js`: `listRevenueClosures`, `accumulateRevenue` and `invoiceRevenue`.
- `server/routes/revenue.routes.js`: the `/api/revenue` routes, all behind `requireAuth`.
- `server/services/ourInvoices.service.js`: `listRevenue`, `toPublicOurInvoice`, `getOurInvoice`, `validateOurInvoice`, `createOurInvoice`, `validateAccumulation`, `createAccumulation`, `listAccumulated`, `validateAccumulatedInvoice`, `createAccumulatedInvoice`, `listOurInvoices`, `validateClientInvoice`, `moveOurInvoice` and `invoiceHasOurInvoice`. It imports from `invoices.service.js`, which must never import it back.
- `server/routes/ourInvoices.routes.js`: the `/api/our-invoices` routes, all behind `requireAuth`.
- `server/services/managers.service.js`: manager queries, `toPublicManager`, `hashInviteToken`, `findInvitedUser` and `validateManager`.
- `server/routes/managers.routes.js`: the `/api/managers` routes, all behind `requireAuth` and `requireAdmin`.
- `server/services/affPlatforms.service.js`: Aff Platform queries, `toPublicAffPlatform` and `validateAffPlatform`.
- `server/routes/affPlatforms.routes.js`: the `/api/aff-platforms` routes, all behind `requireAuth`, and `POST` also behind `requireAdmin`.
- `server/services/paymentDetails.service.js`: `getPaymentDetails`, `saveCrypto`, `saveBank`, `validateCrypto` and `validateBank`.
- `server/routes/paymentDetails.routes.js`: the `/api/payment-details` routes, all behind `requireAuth` and `requireAdmin`.
- `server/services/igsuite.service.js`: `fetchOverview` and `IgsuiteError`, the iGsuite overview report client.
- `shared/clientOptions.js`, `shared/countries.js`: the allowed option values and country codes.
- `server/test/auth.test.js`: the auth routes. Tests run with `npm test`.
- `server/test/middleware.test.js`: `requireAuth`.
- `server/test/clients.test.js`: the clients routes and their validation.
- `server/test/clientStatus.test.js`: the client status route, its validation and the `clients` column migration.
- `server/test/brands.test.js`: the brands routes, their validation and the `brands` column migration.
- `server/test/deals.test.js`: the deals routes, their validation, the `deals` column migration, the client and payment method delete guards and the 409s that protect invoiced deals.
- `server/test/reports.test.js`: the reports route, with a fake iGsuite in place of `fetch`.
- `server/test/dashboard.test.js`: the dashboard route, its client and brand counts and its revenue totals.
- `server/test/comparison.test.js`: the comparison route and its periods, with a fake iGsuite in place of `fetch`.
- `server/test/invoices.test.js`: the invoices routes, their validation, the fix fee and closed month balances, the snapshot and the `invoices` column migration.
- `server/test/monthClosures.test.js`: the month closures routes, their validation, the totals, the snapshot and the deal guards, with a fake iGsuite in place of `fetch`.
- `server/test/ourInvoices.test.js`: the Our Invoices routes, their validation, the 10% and full amounts, the snapshot, accumulating, client invoices, the list of all invoices, the `our_invoices` column migration and the AFF invoice delete guard.
- `server/test/fixFees.test.js`: the Fix Fees and deal invoice routes, their balances, accumulating, grouped invoices, the deal guards and the separation from the old flow.
- `server/test/revenue.test.js`: the Revenue routes, months open again beside the old flow, totals and 10%, balances, accumulating, grouped invoices and the deal guards, with a fake iGsuite.
- `server/test/talents.test.js`: the Talents $$$ routes, the balances and the grouped split, Talents invoices and their moves, the deal invoice delete guard and the `deal_invoices` column migration.
- `server/test/managers.test.js`: the managers routes, invite status and the `users` column migration.
- `server/test/affPlatforms.test.js`: the Aff Platforms routes and their validation.
- `server/test/paymentDetails.test.js`: the payment details routes and their validation.
- `server/test/clientPaymentMethods.test.js`: the client payment method routes, their validation and the client delete cascade.
- `server/test/invite.test.js`: redeeming an invite link, through to the manager's first password and sign-in.
- `server/test/igsuite.test.js`: the iGsuite client, with `fetch` stubbed.

## Schema: `users`

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | |
| `email` | `TEXT COLLATE NOCASE NOT NULL UNIQUE` | Case does not make a new account |
| `password_hash` | `TEXT` | bcrypt, 12 rounds. `NULL` means first-login setup is not finished |
| `role` | `TEXT NOT NULL DEFAULT 'admin'` | `'admin'` or `'manager'`. Returned to the client; `requireAdmin` checks it |
| `active` | `INTEGER NOT NULL DEFAULT 1` | `0` blocks login and invalidates existing tokens |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | Set when the first password is saved and when an invite is renewed |
| `name` | `TEXT` | A manager's name, 1 to 100 characters. `NULL` for the admin |
| `invite_token_hash` | `TEXT` | SHA-256 hex of the invite token. `NULL` when there is no open invite |
| `invite_expires_at` | `TEXT` | UTC, in `datetime('now')` format. `NULL` when there is no open invite |

The table is created with `CREATE TABLE IF NOT EXISTS`, so editing that statement does not change an
existing database. A new column needs an additive migration. `name`, `invite_token_hash` and
`invite_expires_at` are not in that statement: `getDb()` adds each one that is missing with
`ALTER TABLE users ADD COLUMN`.

Never return a raw row. Use `toPublicUser(row)`, which gives `{ id, email, role, created_at }` (the
"user" below) and `null` for no row.

### Managers and invites

A manager is a `users` row with `role = 'manager'`. `toPublicManager(row)` gives
`{ id, name, email, status, invite_expires_at, created_at }` (the "manager" below), never
`password_hash` or `invite_token_hash`. `status` is worked out in SQL, not stored: `active` when there
is a password hash, else `invited` when `invite_expires_at` is later than `datetime('now')`, else
`expired`.

An invite token is 32 random bytes in base64url and lasts 7 days. Only its SHA-256 hex digest
(`hashInviteToken`) is stored: the raw token is returned once and never stored or logged.
`setInitialPassword` clears both invite columns, so choosing a password uses up the invite.

## Schema: `clients`

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Lists are ordered by `id DESC` |
| `username` | `TEXT NOT NULL` | 1 to 100 characters, trimmed. Unique, ignoring case |
| `streamer` | `TEXT NOT NULL` | 1 to 100 characters, trimmed. Unique, ignoring case |
| `telegram_contact` | `TEXT` | Optional, up to 100 characters |
| `channel_url` | `TEXT NOT NULL` | Link (see the link rule) |
| `instagram_url` | `TEXT` | Optional link |
| `discord_url` | `TEXT` | Optional link |
| `telegram_url` | `TEXT` | Optional link |
| `deal_model` | `TEXT NOT NULL` | A `DEAL_MODELS` value |
| `type` | `TEXT NOT NULL` | A `CLIENT_TYPES` value |
| `crypto_brands` | `INTEGER NOT NULL` | `0` or `1`; a boolean in the API |
| `payment_type` | `TEXT NOT NULL` | A `PAYMENT_TYPES` value |
| `main_geo` | `TEXT NOT NULL` | A `COUNTRY_CODES` value |
| `other_geos` | `TEXT NOT NULL DEFAULT '[]'` | JSON array of codes; an array in the API. No duplicates, never `main_geo` |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | Set by both `PUT` routes |
| `status` | `TEXT NOT NULL DEFAULT 'client'` | A `CLIENT_STATUSES` value: `client`, `stopped` or `fraud` |
| `status_reason` | `TEXT` | Up to 500 characters, trimmed. Required for `stopped` and `fraud`; `NULL` for `client` |

`getDb()` adds `status` and `status_reason` with `ALTER TABLE`; they are not in the `CREATE TABLE`
statement, so existing rows became `client`. Only `PUT /api/clients/:id/status` changes them: a new
client gets the default, and `PUT /api/clients/:id` never changes the status or the reason.
`GET /api/clients` still returns clients of every status.

Uniqueness is checked by `findClientConflict` in the `POST` and `PUT` routes, not by an index, because
older rows may contain duplicates. An older duplicate must be renamed the next time it is edited.

There are no `CHECK` constraints: migrations are additive only, so one could not be widened when an
option is added. Options are enforced by `validateClient`.

The API returns every column (the "client" below), through `toPublicClient(row)`. Empty optional
fields are `null`.

### Link rule

Client links, a brand's `base_url`, a deal's `base_url` and an Aff Platform's `api_docs_url` become
clickable, so `validateClient`, `validateBrand`, `validateDeal` and `validateAffPlatform` must never let `javascript:` or similar through. The check is `normalizeLink` in `server/services/links.js`.
Each link is trimmed, at most 500 characters (both as typed and as stored), and gets `https://` in front unless it already starts
with `scheme://`. It must then parse with `new URL()`, use `http:` or `https:` and have a hostname
containing a dot, with no username or password (so email addresses are rejected). `url.href` is stored. Any new link field must go through the same check.

## Schema: `brands`

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Lists are ordered by `id DESC` |
| `brand` | `TEXT NOT NULL` | 1 to 100 characters, trimmed. Duplicates allowed |
| `base_url` | `TEXT NOT NULL` | Link (see the link rule) |
| `aff_platform` | `TEXT` | Optional, up to 100 characters |
| `api_token` | `TEXT` | Optional, up to 2000 characters. A third-party credential, stored as plain text |
| `main_geos` | `TEXT NOT NULL` | JSON array of `COUNTRY_CODES`; an array in the API. At least one, no duplicates |
| `telegram` | `TEXT` | Optional, up to 100 characters |
| `financial_email` | `TEXT` | Optional email address, up to 254 characters |
| `payment_type` | `TEXT NOT NULL` | A `PAYMENT_TYPES` value |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | Set by `updateBrand` |
| `currency` | `TEXT` | A `BRAND_CURRENCIES` value, `USD` or `EUR`. Required when a brand is created or edited; `NULL` on brands created before the column existed |
| `company_name` | `TEXT` | "Company Name". Optional, up to 100 characters |
| `company_address` | `TEXT` | "Company Address". Optional, up to 255 characters |
| `tax_id` | `TEXT` | "Tax ID". Optional, up to 100 characters |

`getDb()` adds `currency`, `company_name`, `company_address` and `tax_id` with `ALTER TABLE`; they
are not in the `CREATE TABLE` statement.

There are no `CHECK` or `UNIQUE` constraints. Options are enforced by `validateBrand`.

`toPublicBrand(row)` gives every column except `api_token`, and `null` for no row. Only
`getBrandWithToken(id)` returns `api_token` (a string or `null`). Never log the token or put it in an
error. Empty optional fields are `null`.

## Schema: `deals`

A deal links one client to one brand.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Lists are ordered by `id DESC` |
| `client_id` | `INTEGER NOT NULL REFERENCES clients(id)` | An existing client |
| `brand_id` | `INTEGER NOT NULL REFERENCES brands(id)` | An existing brand |
| `cpa` | `REAL` | Optional, 0 to 1000000000, at most 2 decimals |
| `rs_percent` | `INTEGER` | Optional, 0 to 100 |
| `fix_fee` | `REAL` | Optional, same limits as `cpa` |
| `streams_committed` | `INTEGER` | Optional, 0 to 1000000 |
| `description` | `TEXT` | "KPI / Description". Optional, up to 255 characters |
| `base_url` | `TEXT` | Optional link (see the link rule). The New Deal dialog fills it from the brand's, but it is stored separately, so editing the brand does not change its deals |
| `api_token` | `TEXT` | Optional, up to 2000 characters. A third-party credential, stored as plain text. Separate from the brand's |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | |
| `payment_recipient` | `TEXT` | A `PAYMENT_RECIPIENTS` value, `talents` or `streamer`. Required when a deal is created or edited; `NULL` on deals created before the column existed |
| `payment_method_id` | `INTEGER REFERENCES client_payment_methods(id)` | Required when `payment_recipient` is `streamer`, and must belong to the deal's client; `NULL` otherwise and on older deals |
| `revenue_recipient` | `TEXT NOT NULL DEFAULT 'client'` | A `REVENUE_RECIPIENTS` value, `talents` or `client`: who takes the revenue from the brand. Required when a deal is created or edited |

`getDb()` adds `payment_recipient`, `payment_method_id` and `revenue_recipient` with `ALTER TABLE`;
they are not in the `CREATE TABLE` statement.

There are no `CHECK` or `UNIQUE` constraints. The limits are enforced by `validateDeal`, which takes
only JSON numbers in the numeric fields. An empty field is `null`; `0` is kept.

`toPublicDeal(row)` never gives `api_token`, and gives `null` for no row. Only `getDealWithToken(id)`
and `listDealsWithToken()` return it (a string or `null`). Never log the token or put it in an error.
`listDealsWithToken()` is every deal in list order, for server-side calls to the aff platform only:
its `api_token` must never be sent in a response.

`getDealWithToken` also returns `payment_method`, the full public payment method, or `null` when the
deal has none. `toPublicDeal` never gives it. It is read live, not copied onto the deal, so editing a
payment method changes what its deals show.

A deal also has `username`, `streamer` and `main_geo` from its client and `brand`, the brand's name.
They are read through a `JOIN`, not stored, so a rename shows on the client's or brand's deals.

Foreign keys are enforced (better-sqlite3 turns `PRAGMA foreign_keys` on), and there is no
`ON DELETE` clause: a client or brand that has deals cannot be deleted.

## Schema: `aff_platforms`

An affiliate system, such as Affilka.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Lists are ordered by `id DESC` |
| `name` | `TEXT NOT NULL` | 1 to 100 characters, trimmed. Duplicates allowed |
| `api_docs_url` | `TEXT` | "API Documentation". Link (see the link rule) |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | |

`api_docs_url` is nullable although `validateAffPlatform` requires it: migrations are additive only, so
a `NOT NULL` could not be relaxed later.

`toPublicAffPlatform(row)` gives every column, and `null` for no row.

`brands.aff_platform` holds a platform's name, chosen in the brand form from this table. It is stored
as plain text, not as a foreign key, and `validateBrand` does not check it against this table, so
older brands can hold other names.

## Schema: `payment_details`

The business's own payment details, in two boxes: Crypto and Bank.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY` | Always `1` |
| `crypto_currency` | `TEXT` | Optional, up to 100 characters |
| `crypto_wallet` | `TEXT` | Optional, up to 255 characters, no spaces. Letter case is kept |
| `crypto_network` | `TEXT` | Optional, up to 100 characters |
| `bank_company` | `TEXT` | Optional, up to 100 characters |
| `bank_iban` | `TEXT` | Optional IBAN (see below) |
| `bank_address` | `TEXT` | Optional, up to 255 characters. May hold line breaks |
| `bank_tax_id` | `TEXT` | "TAX ID". Optional, up to 100 characters |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | Set by each later save |

There is a single row, `id` 1, created by the first save. Fields are trimmed, and a blank one is
`NULL`. `validateCrypto` and `validateBank` enforce the limits. An IBAN is at most 100 characters as
typed; spaces are removed and it is uppercased, and it must then be two letters, two digits and 11 to
30 letters or digits that pass the mod-97 check.

The API gives `{ crypto: { currency, wallet, network }, bank: { company, iban, address, tax_id } }`,
with `null` for every field not yet saved. Never log these values or put them in an error.

## Schema: `client_payment_methods`

How a client is paid. A client can have any number of these, of either type. Separate from
`payment_details`, which is the business's own, and from `clients.payment_type`.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Lists are ordered by `id DESC` |
| `client_id` | `INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE` | Indexed |
| `type` | `TEXT NOT NULL` | A `PAYMENT_TYPES` value. Never changes |
| `currency` | `TEXT` | Crypto |
| `wallet` | `TEXT` | Crypto |
| `network` | `TEXT` | Crypto |
| `company` | `TEXT` | Bank |
| `iban` | `TEXT` | Bank |
| `address` | `TEXT` | Bank |
| `tax_id` | `TEXT` | Bank |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | |
| `updated_at` | `TEXT DEFAULT (datetime('now'))` | Set by `updatePaymentMethod` |

Only the columns of the row's own type are filled in; the rest are `NULL`. `validatePaymentMethod`
applies the `validateCrypto` or `validateBank` limits, then requires `currency`, `wallet` and `network`
for crypto, and `iban` for bank. `company`, `address` and `tax_id` are optional.

`toPublicPaymentMethod(row)` gives `{ id, client_id, type, created_at, updated_at }` and the fields of
that type only, and `null` for no row. Never log these values or put them in an error.

Deleting a client deletes its payment methods (the cascade). A method used by a deal cannot be
deleted.

## Schema: `invoices`

A generated proforma, for a fix fee or a closed month.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Lists are ordered by `id DESC` |
| `source` | `TEXT NOT NULL` | `fix_fee` or `month_closure` |
| `deal_id` | `INTEGER REFERENCES deals(id)` | Indexed. Nullable for later sources |
| `streamer` | `TEXT NOT NULL` | Copied |
| `brand` | `TEXT` | Copied, the brand's name |
| `company_name` | `TEXT` | Copied from the brand |
| `company_address` | `TEXT` | Copied from the brand |
| `tax_id` | `TEXT` | Copied from the brand |
| `receiver` | `TEXT NOT NULL` | A `PAYMENT_RECIPIENTS` value |
| `payment_type` | `TEXT NOT NULL` | A `PAYMENT_TYPES` value |
| `payment_details` | `TEXT NOT NULL` | Copied. JSON with the fields of that type only: `{ currency, wallet, network }` or `{ company, iban, address, tax_id }` |
| `amount` | `REAL NOT NULL` | More than 0, at most 2 decimals |
| `currency` | `TEXT NOT NULL` | Copied from the brand, or from the closed month |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | UTC |
| `month_closure_id` | `INTEGER REFERENCES month_closures(id)` | Indexed. Set for `month_closure`, else `NULL` |
| `month` | `TEXT` | `YYYY-MM`, copied from the closed month. `NULL` for `fix_fee` |
| `section` | `TEXT` | `our` (listed under Our Invoices) or `NULL` (AFF Invoicing). See below |
| `status` | `TEXT NOT NULL DEFAULT 'generated'` | `generated`, `sent` or `received` |

`getDb()` adds `month_closure_id`, `month`, `section` and `status` with `ALTER TABLE`; they are not in the
`CREATE TABLE` statement.

`section` is `our` for a `fix_fee` invoice when the deal's `payment_recipient` and the invoice's
`receiver` are both `talents`, else `NULL`. A `month_closure` invoice is always `NULL`. It is set on
the server (a `section` in the body is ignored) and stored, so editing the deal later never moves an
issued invoice. Rows from before the column are `NULL` and are not backfilled.

A `month_closure` invoice copies `streamer`, `brand` and `currency` from the closed month, and the
company fields from the brand as they are now. A brand that has since lost its currency does not block
it.

**Snapshot rule:** everything an invoice shows is copied onto its row, so later edits to the brand,
the streamer or the payment details never change an issued document. Never read them live.

There is no `ON DELETE` clause on `deal_id`: the database refuses to delete a deal that has invoices.

`toPublicInvoice(row)` gives `{ id, number, source, section, status, deal_id, month_closure_id, month, streamer, brand, receiver, payment_type,
amount, currency, created_at }`, never the payment details, and `null` for no row. `number` is `PF-`
and the id padded to 5 digits (`PF-00001`); it is not stored. Only `getInvoice(id)` adds
`company_name`, `company_address`, `tax_id` and `payment_details`. Never log the payment details or
put them in an error.

A deal's fix fee balance is `fix_fee` minus its `fix_fee` invoices, worked out in whole cents.
A closed month's balance is its amount (`profit` plus `correction`) minus the invoices with its
`month_closure_id`, in whole cents. It is separate from the deal's fix fee balance.

`validateFixFeeInvoice` or `validateClosureInvoice` and `createInvoice` run synchronously in one request on one process, so two
requests cannot both spend the same balance: put no `await` between them.

The balance is never stored, so deleting an invoice returns its amount to the deal's fix
fee balance or to the closed month's balance. A deleted
invoice's number is not reused (`id` is `AUTOINCREMENT`).

`status` moves one step at a time: `generated` → `sent` → `received`, and back `received` → `sent` →
`generated`. `changeInvoiceStatus(table, id, body)` takes `{ from, to }`, where `from` is the status
the user saw, and refuses, in this order, a move not listed (400), an unknown id (404) and a `from`
that is no longer the row's status (409). It runs synchronously: put no `await` in it. Only a
`generated` invoice can be deleted. `status` changes no balance or other amount.

## Schema: `month_closures`

One deal's closed month: its iGsuite profit and a manual correction.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | `for_invoice` is ordered by `id DESC` |
| `deal_id` | `INTEGER NOT NULL REFERENCES deals(id)` | |
| `month` | `TEXT NOT NULL` | `YYYY-MM` |
| `streamer` | `TEXT NOT NULL` | Copied |
| `brand` | `TEXT NOT NULL` | Copied, the brand's name |
| `currency` | `TEXT NOT NULL` | Copied from the brand |
| `profit` | `REAL NOT NULL` | From iGsuite, rounded to 2 decimals. At least 10 for new closures; older ones may be lower or negative |
| `correction` | `REAL NOT NULL DEFAULT 0` | Added to the profit. Can be negative, at most 2 decimals |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | UTC |
| `revenue_recipient` | `TEXT NOT NULL DEFAULT 'client'` | Copied from the deal when the month is closed; `'client'` on months closed before the column existed |

`getDb()` adds `revenue_recipient` with `ALTER TABLE`; it is not in the `CREATE TABLE` statement.

**Snapshot rule:** the names, currency and figures are copied onto the row, so later renames, edits and
changes in iGsuite never change a closed month. Never read them live. `revenue_recipient` is part of
it: `closeMonth` reads it from the deal inside the `INSERT`.

**Who takes the revenue:** only a closure with `revenue_recipient` `client` is in `for_invoice` and can
be invoiced through `POST /api/invoices/month-closures`. The `months` totals count every closure.

A unique index on `(deal_id, month)` makes closing a deal twice impossible. The amount to invoice is
`profit` plus `correction`, worked out in whole cents and not stored; it can be negative. A closure
for the client with a positive amount can be invoiced, in parts, up to that amount (see `invoices`).
Totals are per month and currency, because currencies cannot be added together. There is no route that
edits or deletes a closure, and no `ON DELETE` clause: the database refuses to delete a deal that has closures.

`closableMonths()` is the 12 completed calendar months before today's (UTC), newest first. Only these
can be read or closed. `getClosableMonth(month)` reads the month with `getReport` and gives
`{ month, open, rows, ignored, unavailable, closed_count }`. A closed deal is in none of the lists. A
deal whose profit for the month, rounded to cents, is under `MIN_PROFIT` (10 in the brand's own
currency, with no conversion; 0 and negative included) is only in `ignored`, as
`{ deal_id, username, streamer, brand }`, even when it would otherwise be `counted`. The check is per
deal, never a sum over a streamer's deals, and is made before any correction. `rows` are
`{ deal_id, username, streamer, brand, currency, profit }`, with `currency` `null` for a brand without
one. `open` is true when there is any row. `unavailable` rows are
`{ deal_id, username, streamer, brand, status, reason }`, with `status` `not_connected`, `error` or
`counted`. A `counted` deal is a report row with `counted_in` set: its figures are those of another
deal with the same account and brand, so closing it would count that profit twice.

`closeMonth` reads the profits from iGsuite again, never from the browser, and refuses the whole
request if the profit sent for a deal differs, so nothing is closed on figures the user has not seen.
The checks and the insert have no `await` between them.

## Schema: `our_invoices`

Talents' own invoice, paid to Talents: to a brand, for 10% of a Fix Fee invoice or of a closed month,
for the full amount of a closed month whose revenue Talents takes, or for the brand's accumulated
total; or to a client, for a requested payment.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | |
| `source` | `TEXT NOT NULL` | `fix_fee`, `month_closure`, `accumulated` or `client_fee` |
| `invoice_id` | `INTEGER REFERENCES invoices(id)` | Unique. Set for `fix_fee`, else `NULL` |
| `month_closure_id` | `INTEGER REFERENCES month_closures(id)` | Unique. Set for `month_closure`, else `NULL` |
| `client_id` | `INTEGER REFERENCES clients(id) ON DELETE SET NULL` | Added by `addOurInvoiceColumns`. Set for `client_fee`, else `NULL`. Becomes `NULL` when the client is deleted, and the invoice stays |
| `month` | `TEXT NOT NULL` | `YYYY-MM`. For `fix_fee`, the month the invoice was created in (UTC). For `accumulated`, the latest month of its rows. For `client_fee`, the current UTC month |
| `streamer` | `TEXT NOT NULL` | Copied from the invoice or closed month. For `accumulated`, the distinct streamers of its rows, joined with `, ` in item order. For `client_fee`, the client's streamer |
| `brand` | `TEXT NOT NULL` | Copied from the invoice or closed month. For `accumulated`, the brand's name when generated. `''` for `client_fee` |
| `company_name` | `TEXT NOT NULL` | Copied from the brand. `''` for `client_fee` |
| `company_address` | `TEXT NOT NULL` | Copied from the brand. `''` for `client_fee` |
| `tax_id` | `TEXT NOT NULL` | Copied from the brand. `''` for `client_fee` |
| `payment_type` | `TEXT NOT NULL` | A `PAYMENT_TYPES` value, Talents' own method |
| `payment_details` | `TEXT NOT NULL` | Copied. JSON with the fields of that type only, as in `invoices` |
| `amount` | `REAL NOT NULL` | The revenue row's `amount`, or the accumulated total, more than 0. For `client_fee`, the requested amount |
| `currency` | `TEXT NOT NULL` | Copied from the invoice, closed month or accumulated rows. For `client_fee`, `CLIENT_FEE_CURRENCIES[payment_type]` |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | UTC |
| `status` | `TEXT NOT NULL DEFAULT 'generated'` | Added by `addOurInvoiceColumns`. `generated`, `sent` or `received` |

**Snapshot rule:** everything the invoice shows is copied onto its row, like `invoices`. Never read it
live. The company fields are the brand's when the invoice is generated. A `client_fee` invoice stores
`''` in `brand` and the company columns, because their `NOT NULL` cannot be relaxed.

The revenue rows are every `fix_fee` invoice whose `section` is `NULL` (one row per generated invoice, so a fix fee invoiced in
parts gives several) and every closed month. `month_closure` AFF invoices are not revenue rows. The
amount is 10% of the invoice's amount, or of a closed month's `profit` plus `correction`, taken in
whole cents and rounded to the cent. A closed month with `revenue_recipient` `talents` (see
`month_closures`) is its full `profit` plus `correction`. The two readers in `ourInvoices.service.js`
decide it, so listing, invoicing and accumulating use one value. It is always worked out on the
server. A row with 0 or less is listed but cannot be invoiced.

An invoice for one row has exactly one of `invoice_id` and `month_closure_id`, and the unique indexes
make a double invoice impossible. An `accumulated` invoice has neither: its rows are the
`accumulated_revenue` rows whose `our_invoice_id` names it. A `client_fee` invoice has neither. The
two source ids have no `ON DELETE` clause: the database refuses to delete an AFF invoice that
has one of these, and `invoiceHasOurInvoice` tells whether it does. It is also true for an invoice in
`accumulated_revenue`.

`toPublicOurInvoice(row)` gives `{ id, number, source, status, invoice_id, month_closure_id, month, streamer,
brand, payment_type, amount, currency, created_at }`, never the payment details, and `null` for no row.
`brand` is `null` for `client_fee`, and `client_id` is not part of the shape.
`number` is `TH-` and the id padded to 5 digits (`TH-00001`); it is not stored. Only `getOurInvoice(id)`
adds `company_name`, `company_address`, `tax_id`, `revenue_recipient` and `payment_details`, and for
`accumulated` also `items`: its rows as `{ source, month, streamer, amount, revenue_recipient }`, by
month, then id. Other sources have no `items` key. `revenue_recipient` is read from the closed month,
which no route changes: on the invoice for `month_closure`, on an item for a `month_closure` item,
else `null`. `company_name`, `company_address` and `tax_id` are `null` for `client_fee`.

`listOurInvoices()` gives every invoice, to brands and to clients, in that public shape, newest first.
`validateClientInvoice({ client_id, payment_type, amount })` checks a payment requested from a client
of any status, and gives the value for `createOurInvoice`. The currency comes from the payment type; a
`currency` in the body is ignored.

`listRevenue()` gives `{ source, source_id, streamer, brand, month, amount, currency,
missing_brand_fields, our_invoice, created_at }` rows, newest month first, with `our_invoice` as
`{ id, number }` or `null`. A row in `accumulated_revenue` is left out while its `our_invoice_id` is
`NULL`; once set, the row is listed again and `our_invoice` names that shared invoice.
`validateOurInvoice` and `createOurInvoice` run synchronously: put no `await` between them.

`moveOurInvoice(id, body)` moves `status` as described under `invoices`.

## Schema: `accumulated_revenue`

A revenue row moved out of Revenue into Accumulated Revenue, to be invoiced as part of its brand's
total.

| Column | Definition | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | |
| `source` | `TEXT NOT NULL` | `fix_fee` or `month_closure` |
| `invoice_id` | `INTEGER REFERENCES invoices(id)` | Unique. Set for `fix_fee`, else `NULL` |
| `month_closure_id` | `INTEGER REFERENCES month_closures(id)` | Unique. Set for `month_closure`, else `NULL` |
| `brand_id` | `INTEGER NOT NULL REFERENCES brands(id)` | The deal's brand |
| `month` | `TEXT NOT NULL` | Copied from the revenue row |
| `streamer` | `TEXT NOT NULL` | Copied from the revenue row |
| `amount` | `REAL NOT NULL` | The revenue row's `amount` (10%, or a closed month's full amount when Talents takes its revenue), more than 0 |
| `currency` | `TEXT NOT NULL` | Copied from the revenue row |
| `our_invoice_id` | `INTEGER REFERENCES our_invoices(id)` | `NULL` until the brand's total is invoiced |
| `created_at` | `TEXT DEFAULT (datetime('now'))` | UTC |

A row must pass the same checks to be accumulated as to be invoiced, up to the amount; missing brand
details and Talents' details do not block it. An accumulated row cannot be invoiced by itself or
accumulated again. `validateAccumulation` and `createAccumulation` run synchronously: put no `await`
between them.

`validateAccumulatedInvoice({ brand_id, currency, amount, payment_type })` checks one brand and
currency total for invoicing. `amount` only confirms what the user saw and must equal the current
total in cents; the stored amount is the server's. The brand, payment type and Talents checks are
those of a single row. `createAccumulatedInvoice(value, brandId)` inserts the invoice and sets
`our_invoice_id` on the total's rows in one transaction. Put no `await` between the two.

`listAccumulated()` gives `{ brand_id, brand, currency, amount, missing_brand_fields }`, one per brand
and currency, from the rows with `our_invoice_id` `NULL`. `brand` and the company fields are the
brand's current ones, `amount` is summed in whole cents, and the order is by brand name ignoring case,
then currency.

## New flow: `revenue_closures`, `deal_invoices`, `deal_accumulations`

The Revenue and Fix Fees flow that replaces AFF Invoicing and Our Invoices. It is built beside them:
the old flow never reads these tables, and the new one ignores the old invoices, so every Fix Fee and
month starts open. Talents' 10% is shown in lists (`talents_share`) and never in an invoice. There
are no `CHECK` constraints.

`revenue_closures` has the columns of `month_closures`, `revenue_recipient` included, with a unique
index on `(deal_id, month)`. The Revenue section writes it; month rules are those of `month_closures`.

| `deal_invoices` column | Notes |
|---|---|
| `id` | `AUTOINCREMENT`. The number is `IN-` and the id padded to 5 digits |
| `kind` | `fix_fee` or `revenue` |
| `grouped` | `1` for an invoice of an accumulated total |
| `deal_id` | `NULL` when grouped. Indexed |
| `closure_id` | A `revenue_closures` id. Indexed |
| `brand_id`, `client_id` | `client_id` is `NULL` only on a grouped Talents invoice |
| `receiver` | `talents` or `streamer` |
| `currency`, `streamer`, `brand`, `company_name`, `company_address`, `tax_id`, `month`, `payment_type`, `payment_details`, `amount` | Copied, as in `invoices` |
| `status` | `generated`, `sent` or `received`, moved in Payments |
| `settled_by` | On a grouped invoice, the id of the invoice that brought its group to 0 |
| `talents_invoice_id` | The `talents_invoices` id that covers this invoice's 10%, else `NULL`. Indexed |
| `created_at` | UTC |

| `talents_invoices` column | Notes |
|---|---|
| `id` | `AUTOINCREMENT`. The number is `TR-` and the id padded to 5 digits |
| `brand_id` | A `brands` id |
| `streamer`, `brand`, `company_name`, `company_address`, `tax_id`, `payment_type`, `payment_details`, `currency` | Copied |
| `client_revenue`, `amount` | `amount` is Talents' 10% |
| `status` | `requested`, then `paid` |
| `created_at` | UTC |

| `deal_accumulations` column | Notes |
|---|---|
| `id` | |
| `kind` | `fix_fee` or `revenue` |
| `deal_id`, `closure_id` | `closure_id` is `NULL` for `fix_fee`. Both indexed |
| `brand_id`, `client_id` | Always the deal's |
| `receiver`, `currency`, `streamer`, `amount` | Copied |
| `source_created_at` | For `fix_fee`, the deal's `created_at`; for `revenue`, the closure's |
| `settled_by` | The `deal_invoices` id that brought the group to 0, else `NULL` |
| `created_at` | UTC |

There is no unique index on accumulations: a raised Fix Fee may be accumulated again.

**Balances:** a Fix Fee's balance is `fix_fee` minus its non-grouped `deal_invoices` and all its
`deal_accumulations` (`spentCents`), in whole cents. A closed month's balance is `profit` plus
`correction` minus the same two, by `closure_id`. Validation and insert have no `await` between
them.

**Groups:** accumulated amounts are totalled per `brand_id`, `currency` and `receiver`, and also per
client when the streamer receives, so all of a brand's Talents amounts are one group. A group's
`balance` is its open accumulations minus its open grouped invoices. At 0 both get `settled_by`, and
a later accumulation starts a new total. A grouped invoice names the streamers of the accumulation
rows and the brand's current name and company fields.

**Deals:** a deal with a row in any of the three tables (`dealUsedInFlow`) cannot be deleted, or
moved to another client or brand. Its Fix Fee cannot go below the larger of what each flow has spent.

### Revenue routes

All need a session; a manager may use them. `POST` answers 201. A closure's `receiver` is `talents`
when its `revenue_recipient` is `talents`, else `streamer`.

| Route | Body | Gives |
|---|---|---|
| `GET /api/revenue/month-closures` | | `{ months, deals }`. `months` is as in `/api/month-closures`, from `revenue_closures`, plus `talents_share` of `remaining`. `deals` is every closure, newest first: `{ id, deal_id, client_id, username, streamer, brand_id, brand, currency, month, amount, talents_share, receiver, payment_method_id, invoiced, accumulated, balance, missing_brand_fields, created_at }` |
| `GET /api/revenue/month-closures/months`, `/months/:month` | | As under `/api/month-closures`, against `revenue_closures` |
| `POST /api/revenue/month-closures` | As `POST /api/month-closures` | Same answers and errors |
| `POST /api/revenue/month-closures/accumulate` | `{ closure_id }` | Moves the whole balance: `{ closure_id }` |
| `POST /api/revenue/month-closures/invoices` | `{ closure_id, receiver, payment_method_id, payment_type, amount }` | The public deal invoice, for the gross amount |
| `GET /api/revenue/accumulated` | | As `/api/fix-fees/accumulated`, for `revenue` |
| `POST /api/revenue/accumulated/invoices` | As for Fix Fees | The public deal invoice |

Errors, in order. Accumulate: 400 `Choose a closed month`, 404 `Closed month not found`, 400 `This
closed month has no balance to accumulate`. Invoice: the first two, then 400 `The receiver does not
match the deal`, `This closed month has no amount to invoice`, then the `buildInvoice` checks.
Grouped invoice: as for Fix Fees.

### Fix Fees and deal invoice routes

All need a session; a manager may use them. `POST` answers 201.

| Route | Body | Gives |
|---|---|---|
| `GET /api/fix-fees/deals` | | Every deal with `fix_fee` over 0, newest first: `{ deal_id, client_id, username, streamer, brand_id, brand, currency, fix_fee, talents_share, receiver, payment_method_id, invoiced, accumulated, balance, missing_brand_fields, created_at }` |
| `POST /api/fix-fees/deals/accumulate` | `{ deal_id }` | Moves the whole balance: `{ deal_id }` |
| `POST /api/fix-fees/deals/invoices` | `{ deal_id, receiver, payment_method_id, payment_type, amount }` | The public deal invoice |
| `GET /api/fix-fees/accumulated` | | One row per group, by brand, receiver, streamer and currency: `{ brand_id, client_id, receiver, currency, brand, username, streamer, amount, talents_share, balance, payment_method_id, missing_brand_fields, created_at }`. `client_id`, `username` and `streamer` are `null` for Talents |
| `POST /api/fix-fees/accumulated/invoices` | `{ brand_id, client_id, currency, receiver, payment_method_id, payment_type, amount }` | The public deal invoice |
| `GET /api/deal-invoices` | | Every invoice of the new flow, newest first: the public deal invoice plus `username` (`null` without a client) |
| `GET /api/deal-invoices/:id` | | `getDealInvoice`, with `Cache-Control: no-store`; else 404 `Invoice not found` |
| `PUT /api/deal-invoices/:id/status` | `{ from, to }` | `changeInvoiceStatus`: `{ id }` |
| `DELETE /api/deal-invoices/:id` | | `deleteDealInvoice`: `{ id }`; 404, or 409 `A received invoice cannot be deleted. Return it to Sent first.` |

**Deleting** (`generated` or `sent` only) removes the row, so its amount returns to the deal, closed
month or group balance. If the invoice belongs to a settled group (`settled_by` set), every
accumulation and invoice with that `settled_by` is reopened first; they then total together with
anything accumulated since. Invoice numbers are not reused.
An invoice with a `talents_invoice_id` is not deleted; 409, by that Talents invoice's status:
`This invoice is part of Talents invoice TR-00001. Return that one to Balance first.` (`requested`) or
`This invoice is part of Talents invoice TR-00001, which is paid, so it cannot be deleted.` (`paid`).

The public deal invoice is `{ id, number, kind, grouped, status, receiver, payment_type, streamer,
brand, month, amount, currency, created_at }`. `getDealInvoice` adds `company_name`,
`company_address`, `tax_id` and `payment_details`.

Errors, in order. Accumulate: 400 `Choose a deal`, 404 `Deal not found`, 400 `This deal has no Fix
Fee`, `Set who receives the payment on the deal first`, `Add a currency to <brand> first.`, `This
deal has no balance to accumulate`. Invoice: the first three, then 400 `The receiver does not match
the deal`, then the `buildInvoice` checks of `invoices`. Grouped invoice: 400 `Choose a brand`, 404
`Nothing is accumulated for this brand`, then the `buildInvoice` checks.

### Talents $$$ routes

The 10% Talents earns on the new flow's invoices. The old flow is ignored.

- An amount counts once it is invoiced: every `deal_invoices` row, whatever its `status`, `kind` or
  `receiver`. Uninvoiced Fix Fees and closed months do not count.
- Talents' share is always 10% of the invoiced amount, also when Talents takes the whole revenue.
- The available balance (lifetime minus requested minus paid) is the `deal_invoices` rows with a
  `NULL` `talents_invoice_id`.
- One Talents invoice covers a brand's whole available balance in one currency. No partial amounts.
- A Talents invoice is `requested`, then `paid`, which is final. Return to Balance deletes a
  requested one and frees the rows it covered; `balance` is never stored as a status.

**Splitting a grouped invoice by client:** a grouped Talents invoice has no `client_id`. Its group is
its `settled_by`, or while that is `NULL` its `kind`, `brand_id` and `currency`; the accumulations
with `receiver` `talents` are grouped the same way. The group's invoices, by `id` and covered ones
included, use up the group's accumulations, by `id`, each continuing where the one before stopped.
Cents left without an accumulation go to the last accumulation's client. Rows covered by a Talents
invoice are dropped only after the split.

Client rows are each rounded to the cent, so their sum can differ from the brand rows by a cent or
so.

All need a session; a manager may use them. `POST` answers 201.

| Route | Body | Gives |
|---|---|---|
| `GET /api/talents/balance/clients` | | The available balance per client, kind and currency, by streamer, kind and currency: `{ client_id, username, streamer, kind, currency, client_revenue, talents_share }`. Names are the current ones |
| `GET /api/talents/balance/brands` | | Per brand and currency, by brand and currency: `{ brand_id, brand, currency, client_revenue, amount, missing_brand_fields }`. `amount` is the 10% |
| `GET /api/talents/invoices` | | Newest first: `{ id, number, brand_id, brand, streamer, status, payment_type, client_revenue, amount, currency, created_at }` |
| `GET /api/talents/invoices/:id` | | The same plus `company_name`, `company_address`, `tax_id` and `payment_details`, with `Cache-Control: no-store`; else 404 `Invoice not found` |
| `POST /api/talents/invoices` | `{ brand_id, currency, amount, payment_type }` | The public Talents invoice. `amount` only confirms what the user saw |
| `PUT /api/talents/invoices/:id/status` | `{ from, to }` | `requested` to `paid` or `balance`: `{ id }` |

Errors, in order. `POST`: 400 `Choose a brand`, 404 `This brand has no available balance`, 409 `The
available balance has changed. Refresh the page.`, 400 `This brand has no amount to invoice`, then
400 `Add these to the brand first: ...`, `Choose Crypto or Bank`, `The Talents payment details are
not filled in`. `PUT`: 400 `Choose where to move this invoice`, 404 `Invoice not found`, 409 `This
invoice has already been moved. Refresh the page.`.

## iGsuite

`fetchOverview({ baseUrl, token, start, end })` reads a deal's affiliate figures live; nothing is
stored. It sends `GET /workspaces/api/reports/overview` to the origin of `baseUrl` (any path saved
with it is ignored) with `Authorization: Bearer <token>` and the query `start` and `end`
(`YYYY-MM-DD`, both inclusive) and `perPage=100`. A leading `Bearer ` on the saved token is dropped.
Redirects are not followed, and the request times out after 25 seconds. iGsuite's stream mode is not
used, because it allows one request at a time per account.

It returns one `{ brandName, metrics }` per brand the account promotes. Each metric is a number, or
`null` when the value is missing, empty or non-numeric, never `0`.

| Metric | iGsuite field |
|---|---|
| `clicks` | `clicks` |
| `nrc` | `nrc` |
| `ftd` | `ftd` |
| `ftd_deposits` | `ftdDeposits` (not `ftdAmount`) |
| `deposits` | `deposits` |
| `withdrawals` | `withdrawals` |
| `ngr` | `totalNgr` |
| `profit` | `ttlCost` (the commission earned: CPA plus revenue share) |

A `baseUrl` that is not `https:` is refused before anything is sent, so the token never travels
unencrypted. Every such failure is an `IgsuiteError` with a fixed message that is safe to show a
user. The original error is never logged, rethrown or attached as `cause`, because it can contain the
token. The caller must pass a `baseUrl` and a `token` that are both set: a deal's can be `null`.

`getReport({ start, end })` in `reports.service.js` gives `{ start, end, rows, unassigned }`. `rows` has one row per deal,
newest first: `{ deal_id, client_id, brand_id, username, streamer, brand, status, error, metrics, casinos, counted_in }`.
Nothing in the response holds a `base_url` or `api_token`. Deals are fetched in parallel, and those with the same account (the
`baseUrl` origin and the token, ignoring a leading `Bearer ` and surrounding spaces) share one call within a request. Nothing is kept between requests.

| `status` | When | `error` | `metrics` |
|---|---|---|---|
| `not_connected` | The deal has no `base_url` or no `api_token`. Nothing is sent | `null` | `null` |
| `ok` | The figures were read | `null` | Every metric above |
| `error` | The call failed or no iGsuite row could be chosen. Other deals are unaffected | The message | `null` |

An account can promote several brands, so its rows are never all added up blindly. The first rule
that applies is used:

1. No rows: `ok` with every metric `0` (no activity in the period).
2. Rows whose `brandName` is the deal's brand (trimmed, any case): added up. A metric is `null` only
   if it is `null` in all of them.
3. Exactly one row, and no other deal uses the account: that row, as the brand is probably only
   spelled differently in Talents.
4. Otherwise `error`: `No iGsuite brand is called "<brand>". This account has: <names>.`

`casinos` is the per-casino breakdown: one `{ name, metrics }` per iGsuite brand (grouped trimmed, any
case, in iGsuite's order), with `name` `null` when iGsuite gives none. It is `null` for a
`not_connected` row, a failed call, and a deal on a shared account with no row of its own brand, and
`[]` when iGsuite sends no rows. An `error` row can still have `casinos` (rule 4 on an unshared
account). Their sum can exceed the row's `metrics`, because the split lists all of an unshared
account's brands.

On an account used by more than one deal, each casino is listed at most once, so no figure is
credited twice (`metrics` is unchanged, so two deals with one brand still both show it there):

- A casino goes to the deal with the lowest id whose brand matches it (trimmed, any case).
- Any other deal of that brand has `casinos: []` and `counted_in: { deal_id, username, streamer }`,
  naming that deal. `counted_in` is `null` on every other row.
- A casino matching no deal's brand is in `unassigned`, as
  `{ key, clients: [{ client_id, username, streamer }], casino, metrics }`. `key` is the account's
  lowest deal id, a dash and the casino's index in that account's `unassigned` items. `clients` holds
  each client with a deal on the account once. `casino` is the trimmed name or `null`, and casinos
  are grouped and added up as in `casinos`.

`unassigned` is `[]` when there is nothing to list, including for failed calls and unshared accounts.

An `IgsuiteError` gives its own message. Any other error gives `Could not load the figures.`, and
only the deal id and the error's name are logged.

## Monthly comparison

`getComparison(now)` in `comparison.service.js` compares each client's FTDs and total deposits
(`metrics.deposits`, not `ftd_deposits`) this month so far with the same days of last month. It calls
`getReport` for both periods; nothing is stored.

`comparisonPeriods(now)` gives `{ this_month: { start, end }, last_month: { start, end } }`, in UTC,
both ends inclusive. This month is the 1st to today; last month is the 1st to the same day number, or
to its last day if it is shorter.

Deals are read again after the await: one that is gone, is missing from either report, or changed
client or brand meanwhile is skipped. Each other deal is settled by the first rule that applies:

1. `not_connected` in either period: counted in `not_connected`, in no row.
2. `counted_in` set in either period: never added up. It is ignored if the owning deal belongs to the
   same client, else left out with `Counted in the row of <streamer> (<username>).`
3. `ok` in both periods: both `metrics` are used.
4. `isBrandMissing` in one period and, in the other, `ok` with `hasOwnBrand`: every metric is `0` in
   the period where it is missing.
5. Otherwise left out, with this month's `error`, or last month's if this month's has none.

A deal is therefore in both periods or in neither, so a failed call never looks like a drop.

`ftd` has one row per client, with `currency` `null`. `deposits` has one row per client and brand
currency, because currencies are never added together. A row is `{ client_id, username, streamer,
currency, this_month, last_month, difference, left_out: [{ brand, reason }] }`, added up in whole
cents. A deal whose figure is `null` in either period is left out of that list only, with `iGsuite
sent no figure.` A row whose deals are all left out has `null` figures, never `0`. Clients of every
status are listed. Rows are ordered by `this_month` highest first (`null` last), then `last_month`
highest first, then `streamer`, then `currency` (`null` last).

## Routes

Every API response is `{ data, error }`.

| Method and path | Success | Failures (`data` is `null`) |
|---|---|---|
| `GET /api/health` | 200 `{ data: { ok: true }, error: null }`. Public; the deploy curls it | |
| `POST /api/auth/login` `{ email, password }` | 200 `data: { setup_required: false, user }` and the session cookie. First login: 200 `data: { setup_required: true, user: null }` and the setup cookie | 400 `Email and password required`; 401 `Invalid credentials`; 429 |
| `POST /api/auth/invite` `{ token, email }` | 200 `data: { name }` and the setup cookie. No session, and the invite stays open | 400 `Enter your email` (either field missing, blank or not a string); 401 `This link does not match that email, or it has expired. Ask your admin for a new link.`; 429 |
| `POST /api/auth/set-password` `{ password, invite_token }` (`invite_token` for managers) | 200 `data:` user, session cookie set, setup cookie cleared | 401 `Your setup session has expired. Start again.` when there is no valid setup cookie (checked before the body), or when a manager's `invite_token` is not their open invite; 400 under 10 characters, over 72 bytes, or equal to the setup code; 409 password already set; 429 |
| `GET /api/auth/me` | 200 `data:` user, or `null` when there is no valid session (not an error) | |
| `POST /api/auth/logout` | 200 `{ data: null, error: null }`, both cookies cleared | |
| `GET /api/clients` | 200 `data:` every client, newest first. No query parameters; the browser filters | 401 |
| `GET /api/clients/:id` | 200 `data:` the client | 401; 404 `Client not found` |
| `POST /api/clients` client fields | 201 `data:` the new client | 401; 400 with the message for the first invalid field; 409 `This username is already used by another client` or `This streamer is already used by another client` |
| `PUT /api/clients/:id` client fields | 200 `data:` the updated client. Replaces every field: an optional one left out is cleared. `id` and `created_at` never change, and neither do `status` and `status_reason` | In this order: 401; 400 as for `POST`; 404 `Client not found`; 409 `This username is already used by another client` or `This streamer is already used by another client` |
| `PUT /api/clients/:id/status` `{ status, reason }` | 200 `data:` the updated client. `client` stores a `null` reason, whatever was sent. Admins and managers | In this order: 401; 400 `Choose Client, Stopped or Fraud`, `Reason must be 500 characters or fewer` (also a reason that is not a string) or `Reason is required`; 404 `Client not found` |
| `DELETE /api/clients/:id` | 200 `data: { id }`, with `id` a number. Permanent: there is no soft delete or undo. Also deletes the client's payment methods | 401; 404 `Client not found`; 409 `This client has deals. Delete them first.` |
| `GET /api/clients/:clientId/payment-methods` | 200 `data:` the client's payment methods, newest first, sent with `Cache-Control: no-store` | 401; 404 `Client not found` |
| `POST /api/clients/:clientId/payment-methods` `{ type, ...fields }` | 201 `data:` the new method | 401; 404 `Client not found`; 400 `Choose Crypto or Bank`, or the message for the first invalid or missing field |
| `PUT /api/clients/:clientId/payment-methods/:id` fields of the stored type | 200 `data:` the updated method. Replaces every field of its type; a `type` in the body is ignored | 401; 404 `Client not found` or `Payment method not found`; 400 as for `POST`, checked after the id is looked up |
| `DELETE /api/clients/:clientId/payment-methods/:id` | 200 `data: { id }`, with `id` a number. Permanent | 401; 404 `Client not found` or `Payment method not found`; 409 `A deal uses this payment method. Delete the deal first.` |
| `GET /api/brands` | 200 `data:` every brand, newest first, without `api_token`. No query parameters | 401 |
| `GET /api/brands/:id` | 200 `data:` the brand with `api_token` (string or `null`), sent with `Cache-Control: no-store` | 401; 404 `Brand not found` |
| `POST /api/brands` brand fields | 201 `data:` the new brand, without `api_token` | 401; 400 with the message for the first invalid field |
| `PUT /api/brands/:id` brand fields | 200 `data:` the updated brand, without `api_token`. Replaces every field: an optional one left out is cleared, `api_token` included | 401; 400 as for `POST`, checked before the id is looked up; 404 `Brand not found` |
| `GET /api/deals` | 200 `data:` every deal, newest first, without `api_token`. No query parameters | 401 |
| `GET /api/deals/:id` | 200 `data:` the deal with `api_token` (string or `null`) and `payment_method` (the method or `null`), sent with `Cache-Control: no-store` | 401; 404 `Deal not found` |
| `POST /api/deals` deal fields | 201 `data:` the new deal, without `api_token` | 401; 400 with the message for the first invalid field |
| `PUT /api/deals/:id` deal fields | 200 `data:` the updated deal, without `api_token`. Replaces every field: an optional one left out is cleared, `api_token` included | 401; 400 as for `POST`, checked before the id is looked up; 404 `Deal not found`; 409 `This deal has invoices, so its client and brand cannot be changed.`, `This deal has closed months, so its client and brand cannot be changed.` or `Fix Fee cannot be lower than the amount already invoiced (<amount>).` (a `null` `fix_fee` counts as 0; lowering it to exactly the invoiced total is allowed) |
| `DELETE /api/deals/:id` | 200 `data: { id }`, with `id` a number. Permanent | 401; 404 `Deal not found`; 409 `This deal has invoices and cannot be deleted.` or `This deal has closed months and cannot be deleted.` |
| `GET /api/reports?start&end` (`YYYY-MM-DD`, both inclusive) | 200 `data: { start, end, rows, unassigned }`, sent with `Cache-Control: no-store`. An iGsuite failure is a row's `error`, so still 200, never 401 | 401; 400 `Choose a start and end date` or `The start date must not be after the end date` |
| `GET /api/dashboard` | 200 `data: { clients: { active, new }, brands: { active, new }, available_revenue: { clients, talents } }`, with `clients` and `talents` lists of `{ currency, amount }`. `clients.active` counts status `client`; `clients.new` is clients of any status created this month. `brands.active` is brands with at least one deal; `brands.new` is brands created this month, with or without a deal. `available_revenue.clients` adds `fix_fee` from the Fix Fees rows (every fix fee, whoever receives it) and `amount` from the closed months whose revenue the client takes (`for_invoice`); `available_revenue.talents` adds `amount` from the Revenue rows and the Accumulated totals. One total per currency (never added together), sorted by name with `null` last, `[]` with no rows. Months are UTC | 401 |
| `GET /api/dashboard/comparison` | 200 `data: { this_month, last_month, ftd, deposits, not_connected }` (see Monthly comparison), with the two periods as `{ start, end }` and `not_connected` a number of deals, sent with `Cache-Control: no-store`. No parameters. An iGsuite failure is in a row's `left_out`, so still 200 | 401 |
| `GET /api/invoices/fix-fees` | 200 `data:` every deal with `fix_fee` over 0, newest deal first: `{ deal_id, client_id, username, streamer, brand_id, brand, currency, fix_fee, talents_share, invoiced, balance, payment_recipient, payment_method_id, missing_brand_fields, created_at }`. `talents_share` is 10% of `fix_fee`, rounded to the cent. `missing_brand_fields` names the empty ones of Company Name, Company Address, Tax ID and Currency | 401 |
| `GET /api/invoices/talents-payment-methods` | 200 `data:` Talents' bank then crypto details, each `{ type, complete, ...fields }`, sent with `Cache-Control: no-store` | 401 |
| `POST /api/invoices/fix-fees` `{ deal_id, receiver, payment_method_id, payment_type, amount }` | 201 `data:` the new invoice, without payment details. `payment_method_id` is for `streamer`, `payment_type` for `talents` | 401; 400 with the message for the first problem |
| `POST /api/invoices/month-closures` `{ month_closure_id, receiver, payment_method_id, payment_type, amount }` | 201 `data:` the new invoice, as for `fix-fees` | 401; 400 `Choose a closed month`, `Closed month not found`, `Talents takes the revenue of this closed month. Invoice it in Our Invoices.`, `This closed month has no amount to invoice`, or the message for the first problem as for `fix-fees` |
| `GET /api/invoices` | 200 `data:` every invoice, newest first, without payment details | 401 |
| `GET /api/invoices/:id` | 200 `data:` the invoice with `company_name`, `company_address`, `tax_id` and `payment_details`, sent with `Cache-Control: no-store` | 401; 404 `Invoice not found` |
| `PUT /api/invoices/:id/status` `{ from, to }` | 200 `data:` the invoice with its new `status`, without payment details | 401; 400 `Choose where to move this invoice`; 404 `Invoice not found`; 409 `This invoice has already been moved. Refresh the page.` |
| `DELETE /api/invoices/:id` | 200 `data: { id }`, with `id` a number. Permanent. The amount returns to the deal's fix fee balance or to the closed month's balance | 401; 404 `Invoice not found`; 409 `This invoice is part of Our Invoices and cannot be deleted.`; 409 `This invoice has been sent and cannot be deleted. Move it back to Invoices first.` |
| `GET /api/our-invoices` | 200 `data:` every invoice of ours, to brands and to clients, newest first, without payment details | 401 |
| `POST /api/our-invoices/clients` `{ client_id, payment_type, amount }` | 201 `data:` the new invoice, without payment details. A `currency` in the body is ignored | 401; 400 `Choose a client`, `Choose Crypto or Bank`, `The Talents payment details are not filled in` or `Amount must be more than 0, with up to 2 decimals`; 404 `Client not found` |
| `GET /api/our-invoices/revenue` | 200 `data:` the revenue rows (see `our_invoices`): every `fix_fee` invoice with a `NULL` `section` and every closed month not waiting in Accumulated Revenue, newest month first: `{ source, source_id, streamer, brand, month, amount, currency, missing_brand_fields, our_invoice, created_at }` | 401 |
| `POST /api/our-invoices` `{ source, source_id, payment_type }` | 201 `data:` the new invoice, without payment details. An `amount` in the body is ignored | 401; 400 `Choose a revenue row`, `This row has no amount to invoice`, `Add these to the brand first: <fields>`, `Choose Crypto or Bank` or `The Talents payment details are not filled in`; 404 `Revenue row not found`; 409 `An invoice has already been generated for this row.` or `This row is already in Accumulated Revenue.` |
| `GET /api/our-invoices/accumulated` | 200 `data:` the totals not yet invoiced (see `accumulated_revenue`): `{ brand_id, brand, currency, amount, missing_brand_fields }` | 401 |
| `POST /api/our-invoices/accumulated` `{ brand_id, currency, amount, payment_type }` | 201 `data:` the new invoice, without payment details | 401; 400 `Choose a brand`, `Add these to the brand first: <fields>`, `Choose Crypto or Bank` or `The Talents payment details are not filled in`; 404 `Nothing is accumulated for this brand`; 409 `The accumulated amount has changed. Refresh the page.` |
| `POST /api/our-invoices/accumulate` `{ source, source_id }` | 201 `data: { source, source_id }` | 401; 400 `Choose a revenue row` or `This row has no amount to invoice`; 404 `Revenue row not found`; 409 `An invoice has already been generated for this row.` or `This row is already in Accumulated Revenue.` |
| `GET /api/our-invoices/:id` | 200 `data:` the invoice with `company_name`, `company_address`, `tax_id`, `revenue_recipient` and `payment_details` (and `items` for `accumulated`), sent with `Cache-Control: no-store` | 401; 404 `Invoice not found` |
| `PUT /api/our-invoices/:id/status` `{ from, to }` | 200 `data:` the invoice with its new `status`, without payment details | 401; 400 `Choose where to move this invoice`; 404 `Invoice not found`; 409 `This invoice has already been moved. Refresh the page.` |
| `GET /api/month-closures` | 200 `data: { months, for_invoice }`. `months` is `{ month, currency, profit, corrections, remaining }`, newest month first, then by currency. `months` counts every closure; `for_invoice` is the closures whose `revenue_recipient` is `client`, newest first: `{ id, deal_id, client_id, streamer, brand, month, amount, invoiced, balance, currency, payment_recipient, payment_method_id, missing_brand_fields, created_at }`. `balance` is negative for a negative amount. `streamer`, `brand` and `currency` are the closure's; `client_id` and the payment fields are the deal's | 401 |
| `GET /api/month-closures/months` | 200 `data:` the closable months (`YYYY-MM`), newest first | 401 |
| `GET /api/month-closures/months/:month` | 200 `data: { month, open, rows, ignored, unavailable, closed_count }`, sent with `Cache-Control: no-store`. An iGsuite failure is an `unavailable` row, so still 200, never 401 | 401; 400 `Choose a month` |
| `POST /api/month-closures` `{ month, rows: [{ deal_id, profit, correction }] }` (`correction` optional) | 201 `data: { month, closed }`, with `closed` the number of deals. All or nothing | 401; 400 `Choose a month`, `Choose at least one streamer`, `Choose valid deals` or `Correction must be a number with up to 2 decimals`; 409 `<streamer> · <brand> is already closed for this month.`, `<streamer> · <brand>: <reason>` (unavailable), `The profit of <streamer> · <brand> is under 10, so it cannot be closed.`, `Deal not found`, `Add a currency to <brand> first.` or `The profit of <streamer> · <brand> has changed. Check the months again.` |
| `GET /api/managers` | 200 `data:` every manager, newest first. The admin is not listed | 401; 403 |
| `POST /api/managers` `{ name, email }` | 201 `data: { manager, invite_token }` | 401; 403; 400 with the message for the first invalid field; 409 `This email already has an account` (any user, ignoring case) |
| `POST /api/managers/:id/invite` | 200 `data: { manager, invite_token }`. The previous token stops working | 401; 403; 404 `Manager not found`; 409 `This manager has already set a password` |
| `DELETE /api/managers/:id` | 200 `data: { id }`, with `id` a number. Permanent. Managers only | 401; 403; 404 `Manager not found` |
| `GET /api/aff-platforms` | 200 `data:` every Aff Platform, newest first | 401 |
| `POST /api/aff-platforms` `{ name, api_docs_url }` | 201 `data:` the new Aff Platform | 401; 403; 400 with the message for the first invalid field |
| `GET /api/payment-details` | 200 `data: { crypto, bank }`, sent with `Cache-Control: no-store` | 401; 403 |
| `PUT /api/payment-details/crypto` `{ currency, wallet, network }` | 200 `data: { currency, wallet, network }`. Replaces every crypto field: one left out is cleared. The bank box is unchanged | 401; 403; 400 with the message for the first invalid field |
| `PUT /api/payment-details/bank` `{ company, iban, address, tax_id }` | 200 `data: { company, iban, address, tax_id }`. Replaces every bank field: one left out is cleared. The crypto box is unchanged | 401; 403; 400 with the message for the first invalid field |
| any other `/api/*` | | 404 `Not found` |

- `login`, `invite` and `set-password` each allow 10 requests per 15 minutes per client, counted separately.
  The 429 body is `{ data: null, error }`. `app.set('trust proxy', 1)` assumes one proxy (nginx).
- Every login failure past input validation returns the same 401: unknown email, inactive account,
  wrong password or wrong setup code.
- An `:id` that is not all digits gets the same 404 `Client not found`, `Brand not found`,
  `Deal not found`, `Invoice not found` or `Manager not found`.
- 403 is `Only an admin can do this.`. Only `/api/managers`, `/api/payment-details` and
  `POST /api/aff-platforms` are limited to the admin: managers may use the dashboard, clients, brands, deals, reports,
  invoices, month closures and Our Invoices, and may list the Aff Platforms. Through `/api/invoices` and `/api/our-invoices`
  they can read Talents' own payment details, which every proforma for Talents and every Our Invoices
  invoice shows; writing them stays admin only.
- Only `GET /api/brands/:id` and `GET /api/deals/:id` return `api_token`. There is no `DELETE` route
  for brands.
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

## Manager invite

1. The admin adds a manager with `POST /api/managers` and gets the raw `invite_token` once.
2. The manager opens the link and types their email. `POST /api/auth/invite` calls
   `findInvitedUser`, which looks the row up by the token's hash and requires an active manager with
   no password, an invite that has not expired and a matching email (trimmed, any case).
3. The server sets `setup_token`, not a session. The invite is not used up, so the link still works
   if the manager stops halfway.
4. The manager chooses a password through the same `POST /api/auth/set-password` as the admin, and
   sends `invite_token` again. It must still be that user's open invite, because the cookie names only
   a user and every tab shares it. Saving clears both invite columns, so the link stops working.

Every failed check gets the same 401, so it does not reveal which part was wrong.

## Adding a protected route

Put `requireAuth` from `server/middleware/auth.js` in front of the handler:

```js
import { requireAuth } from '../middleware/auth.js'

router.get('/', requireAuth, (req, res) => res.json({ data: req.user, error: null }))
```

To protect a whole router, use `router.use(requireAuth)` before its routes.

- It accepts only a `session` token in the `token` cookie, so a setup token never grants access.
- A missing, expired or wrong-purpose token, or a missing or inactive user, gets 401
  `{ data: null, error: 'Your session has expired. Sign in again.' }`.
- On success it sets `req.user` to the public user (`toPublicUser`), so the password hash never
  reaches a route.
- It needs `cookie-parser` mounted before it.
- It does not check `role`. For an admin-only route, put `requireAdmin` after it
  (`router.use(requireAuth, requireAdmin)`): any other role gets 403
  `{ data: null, error: 'Only an admin can do this.' }`.
