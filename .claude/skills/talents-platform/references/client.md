# Client

Source is in `client/src/`. `main.jsx` imports `index.css` and renders `App.jsx`.

## Routes (`App.jsx`)

| Path | Page (`pages/`) | Behaviour |
|---|---|---|
| `/` | `ComingSoonPage.jsx` | Public |
| `/login` | `LoginPage.jsx` | Sign-in for the admin and managers. A signed-in user goes to `/app` |
| `/set-password` | `SetPasswordPage.jsx` | First-login password. A signed-in user goes to `/app` |
| `/invite` | `InvitePage.jsx` | Public. A manager accepts an invite link and chooses a password |
| `/app` | `DashboardPage.jsx` | Dashboard with the Highlights cards and the Monthly Comparison tables. Where sign-in lands |
| `/app/clients` | `ClientsSectionPage.jsx` | Clients tabs |
| `/app/clients` (index) | `ClientsPage.jsx` | Clients table with filters |
| `/app/clients/fraud` | `ClientStatusPage.jsx` | Fraud clients with filters |
| `/app/clients/stopped` | `ClientStatusPage.jsx` | Stopped clients with filters |
| `/app/clients/:id` | `ClientProfilePage.jsx` | One client's profile with tabs. Redirects to `details` |
| `/app/clients/:id/details` | `ClientDetailsPage.jsx` | The client's details, read-only, with "Edit" |
| `/app/clients/:id/payment-details` | `ClientPaymentDetailsPage.jsx` | The client's crypto and bank options: add, edit and delete |
| `/app/brands` | `BrandsPage.jsx` | Brands table with filters |
| `/app/brands/deals` | `DealsPage.jsx` | Deals table with edit and delete |
| `/app/reports` | `ReportsPage.jsx` | Affiliate figures per deal for a chosen period |
| `/app/invoicing` | `InvoicingPage.jsx` | AFF Invoicing tabs, for admins and managers. Redirects to `fix-fees` |
| `/app/invoicing/fix-fees` | `FixFeesPage.jsx` | Deals with a fix fee not paid to Talents, and the balance not yet invoiced |
| `/app/invoicing/month-closure` | `MonthClosurePage.jsx` | Closed months and the "Month Closure" pop-up |
| `/app/invoicing/for-invoices` | `ForInvoicesPage.jsx` | Closed deal months and the balance of each not yet invoiced |
| `/app/invoicing/invoices` | `InvoicesPage.jsx` | Proforma invoices not yet sent, except those listed in Our Invoices |
| `/app/invoicing/sent` | `InvoiceStatusPage.jsx` | AFF invoices marked as sent |
| `/app/invoicing/received` | `InvoiceStatusPage.jsx` | AFF invoices marked as received |
| `/app/invoicing/invoices/:id` | `ProformaPage.jsx` | One printable proforma, without the sidebar |
| `/app/our-invoices` | `OurInvoicesPage.jsx` | Our Invoices tabs, for admins and managers. Redirects to `revenue` |
| `/app/our-invoices/revenue` | `RevenuePage.jsx` | Talents' 10% of each Fix Fee invoice and closed deal month, or the full amount of a month whose revenue Talents takes |
| `/app/our-invoices/fix-fees` | `FixFeesPage.jsx` (`ours`) | Deals with a fix fee paid to Talents, with the balance and Talents' 10% |
| `/app/our-invoices/accumulated` | `AccumulatedRevenuePage.jsx` | Accumulated rows, one total per brand and currency |
| `/app/our-invoices/invoices` | `OurInvoicesListPage.jsx` | Talents' own invoices not yet sent, and the unsent proformas for Fix Fees paid to Talents |
| `/app/our-invoices/sent` | `InvoiceStatusPage.jsx` (`ours`) | Our Invoices marked as sent |
| `/app/our-invoices/received` | `InvoiceStatusPage.jsx` (`ours`) | Our Invoices marked as received |
| `/app/our-invoices/invoices/:id` | `OurInvoicePage.jsx` | One of Talents' own invoices, printable, without the sidebar |
| `/app/our-invoices/fix-fee-invoices/:id` | `ProformaPage.jsx` | One printable Fix Fee proforma listed in Our Invoices, without the sidebar |
| `/app/revenue` | `RevenueSectionPage.jsx` | Revenue tabs of the new flow, for admins and managers. Redirects to `month-closure` |
| `/app/revenue/month-closure` | `RevenueMonthClosurePage.jsx` | Closed months with "Talents $", the closed deals to invoice or accumulate, and the "Month Closure" pop-up |
| `/app/revenue/accumulated` | `DealAccumulatedPage.jsx` | Accumulated revenue, grouped like Accumulated Fix Fees |
| `/app/fix-fees` | `FixFeeSectionPage.jsx` | Fix Fees tabs of the new flow, for admins and managers. Redirects to `new-deals` |
| `/app/fix-fees/new-deals` | `NewDealsPage.jsx` | Every deal with a Fix Fee: invoice it or accumulate its balance |
| `/app/fix-fees/accumulated` | `DealAccumulatedPage.jsx` | Accumulated Fix Fees per brand, currency and receiver (and client, when the client receives) |
| `/app/deal-invoices/:id` | `DealInvoicePage.jsx` | One printable proforma of the new flow, without the sidebar |
| `/app/payments` | `PaymentsSectionPage.jsx` | Payments tabs, for admins and managers. Redirects to `invoices` |
| `/app/payments/invoices`, `/sent`, `/received` | `PaymentsPage.jsx` | New-flow invoices by status |
| `/app/talents` | `TalentsSectionPage.jsx` | Talents $$$ tabs, for admins and managers. Redirects to `balance-clients` |
| `/app/talents/balance-clients` | `TalentsClientsPage.jsx` | Talents' available 10% per client, type and currency |
| `/app/talents/balance-brands` | `TalentsBrandsPage.jsx` | Talents' available 10% per brand and currency, with "Generate Invoice" |
| `/app/talents/requested`, `/paid` | `TalentsInvoicesPage.jsx` | Talents' 10% invoices by status |
| `/app/talents/invoices/:id` | `TalentsInvoicePage.jsx` | One printable Talents $$$ invoice, without the sidebar |
| `/app/configurations` | `ConfigurationsPage.jsx` | Admins only. Redirects to `managers` |
| `/app/configurations/managers` | `ManagersPage.jsx` | Managers table with invite links and delete |
| `/app/configurations/aff-systems` | `AffSystemsPage.jsx` | Aff Platforms table with an add pop-up |
| `/app/configurations/payment-details` | `PaymentDetailsPage.jsx` | The business's own crypto and bank details, edited in place |
| `*` | | Redirects to `/` |

`ProtectedRoute` (in `App.jsx`) renders nothing while loading and redirects to `/login` without a
user. It only guards the UI; the server must protect the data.

`AdminRoute`, used inside it, redirects to `/app` when `user.role` is not `admin`. It only guards
the UI too; the server checks the role itself.

## Signed-in layout (`components/AppLayout.jsx`)

`/app` and the pages nested under it share `AppLayout`, wrapped once in `ProtectedRoute`. It has a
220px sticky sidebar (a top bar at 720px and narrower) with the `<nav aria-label="Main">` links,
the signed-in email and sign out. Admins also get `<nav aria-label="Settings">` with the
"Configurations" link, directly above the email, at the bottom of the sidebar. The page renders in its `<main>` through `<Outlet />`, with the
padding already applied. A new signed-in page needs a nested route and a `NavLink`.

"Deals" sits directly under "Brands", indented with `.subLink` (no indent at 720px and narrower).
The Brands link has `end`, because `/app/brands/deals` is nested under `/app/brands` and both links
would otherwise be highlighted.

## Dashboard page

`DashboardPage` loads `GET /api/dashboard` on mount, with "Try again", and shows four Highlights cards:

- "Clients": Active Clients and New Clients (this month).
- "Brands": Active Brands and New Brands (this month).
- "Available Revenue": Clients and Talents, one line per currency, never added together.
- "Pending Payments": not built yet; it only says "Coming soon".

Below them it renders `<MonthlyComparison />`, which loads on its own: the cards show while the tables
load, and a failure of one does not hide the other.

| File | What it does |
|---|---|
| `components/MonthlyComparison.jsx` | No props. The "Monthly Comparison" section: loads `GET /api/dashboard/comparison` (live from iGsuite, it can take about 25 seconds) on mount, with "Try again", and ignores an answer that is outdated or arrives after unmount. Shows "FTD Comparison" and "Deposits Comparison" side by side, stacked when narrow, and how many deals without an API connection are not included |
| `components/ComparisonTable.jsx` | `{ title, rows, thisMonth, lastMonth, formatValue }`: client, this month, last month and difference; `formatValue(value)` gives the text, and a row's `currency` shows once, under the client's name. A rise is green with `+`, a fall red, 0 muted and `null` a dash. `left_out` brands show under the client's name, with the reasons in the tooltip. One row per `client_id` and `currency` |
| `lib/periods.js` | `formatDayRange({ start, end })`: `1 – 29 Dec`, or `1 Dec` for one day. Both dates are in one month |

## Configurations section

`ConfigurationsPage` is for admins only. It has the title, a tab bar of `NavLink`s
(`<nav aria-label="Configurations">`: "Managers", "Aff Systems" and "Payment Details") and an `<Outlet />` for the
nested page, whose heading is an `<h2>`.

## Clients section

`ClientsSectionPage` has the title, a tab bar (`<nav aria-label="Clients">`) and an `<Outlet />` for the
nested page, whose heading is an `<h2>`. The tabs are "Clients" (`/app/clients`, with `end`),
"Prospects", which is not built yet (`SoonTab`), "Fraud" (`/app/clients/fraud`) and "Stopped"
(`/app/clients/stopped`). The client profile (`clients/:id`) is a sibling route outside this section
and has no section tab bar; React Router ranks the static paths above `:id`.

## Clients page

`ClientsPage` loads `GET /api/clients` once on mount and owns `clients` (`null` until loaded),
`filters` and `error`. It shows only clients with status `client`: `clients` holds every status, and
the list, count, filters and "No clients yet." use the active ones. A status change replaces the
client in `clients`, so one set to Stopped or Fraud leaves the list without a reload. **Filtering is done in the browser:** filters combine with AND and are never
sent to the server. Its header row has the title and visible count on the left, and
"Add client" on the right once the clients have loaded. A created client is put first in `clients`
and the filters are reset so it shows; the list is not loaded again. An edited client is replaced in
place and a deleted one removed, keeping the order and filters. If no client then has the filtered
country as its main GEO, the Country filter is reset to "All", as its option is gone. Creating a deal
goes to the Deals page (`/app/brands/deals`), where it is listed first.

| File | What it does |
|---|---|
| `components/ClientsTable.jsx` | `{ clients, onNewDeal, onStop, onEdit, onDelete }` as a `<table>` in its own horizontal scroll area. The username links to the client's profile. Each row has "New Deal" and "Stop" (with an icon) buttons, then the edit and delete icon buttons |
| `components/ClientFilters.jsx` | `{ clients, filters, onChange }`: Type, Country (main GEOs in use), Deal Model, Crypto (`crypto_brands`). Exports `EMPTY_FILTERS` |
| `components/CountryFlag.jsx` | `{ code }`: the `flag-icons` flag and the code. No emoji flags, Windows does not draw them |
| `components/ClientFormDialog.jsx` | `{ client, onClose, onSaved }`: without `client` it adds (`POST /api/clients`), with one it edits it (`PUT /api/clients/:id`). Mounted only while open, keyed by id when editing |
| `components/ClientStatusDialog.jsx` | `{ client, onClose, onSaved }`: a client with status `client` gets "Stop client", offering Stopped (preselected) and Fraud; a Stopped or Fraud client gets "Edit status" with all three (`CLIENT_STATUSES`). Saves with `PUT /api/clients/:id/status`, then `onSaved(saved)`. Stopped and Fraud need a reason (500 characters at most); choosing Client sends `null`, and says the saved reason will be deleted. Mounted only while open, keyed by client id |
| `components/ConfirmDeleteDialog.jsx` | `{ title, path, children, onClose, onDeleted }`: used for clients, deals, invoices, managers and client payment details. `title` is the heading, `children` the text. Sends `DELETE` to `path`, then calls `onDeleted()` with no arguments. Cancel is focused first. Mounted only while open |
| `components/NewDealDialog.jsx` | `{ client, onClose, onCreated }`: three steps, "Deal Terms" (ending with "Who takes the revenue from the brand?", a required choice of `REVENUE_RECIPIENTS` with nothing preselected, sent as `revenue_recipient`), "API Setup" and "Payments" (a required choice of `PAYMENT_RECIPIENTS`, with nothing preselected), in one form, then `POST /api/deals`. Choosing Streamer opens `PaymentMethodPickerDialog`; a method is then required ("Create deal" without one reopens the picker) and `payment_method_id` is sent, `null` for Talents. Loads `GET /api/brands` for the brand select; choosing a brand fills Base URL with the brand's, which stays editable, and choosing another brand replaces it; with no brands it links to the Brands page. `onCreated()` is not called if the dialog was cancelled meanwhile. Mounted only while open, keyed by client id |
| `components/PaymentMethodPickerDialog.jsx` | `{ client, selected, onClose, onChoose }`: chooses one of the client's payment methods (`selected` is the current one or `null`) and adds Crypto or Bank ones through `PaymentMethodFormDialog`; a saved one is put first and selected. `onChoose(method)` gets the whole object on "Use this method". Mounted only while open |
| `components/CountryMultiSelect.jsx` | `{ id, value, onChange, exclude }`: searchable checkbox list with chips. `value` is an array of codes, `exclude` one code to hide. Enter in the search does not submit |
| `lib/countries.js` | `countryName(code)` and `COUNTRIES` (`{ code, name }`, sorted by name) |

`main.jsx` imports the `flag-icons` CSS before `index.css`. Option labels come from `labelFor` in
`shared/clientOptions.js`.

### Dialogs

`ClientFormDialog`, `ClientStatusDialog`, `BrandFormDialog`, `NewDealDialog`, `DealDetailsDialog`,
`ManagerFormDialog`, `InviteLinkDialog`, `InvitePasswordDialog`, `AffPlatformFormDialog`,
`PaymentMethodFormDialog`, `PaymentMethodPickerDialog`, `GenerateInvoiceDialog`, `GenerateOurInvoiceDialog`, `RequestPaymentDialog`, `MonthClosureDialog`, `MoveInvoiceDialog` and `ConfirmDeleteDialog` are native `<dialog>`s
opened with `showModal()`, with `onClose` on the element so Escape works. A click outside does not
close them, which in the form
would lose what was typed.

- **StrictMode:** never call `close()` in the effect cleanup. The effect runs twice in development,
  and the close event would shut the dialog at once. Call `showModal()` only if it is not open.
- **Stacking:** a dialog opened from another one is rendered next to it in a Fragment, never inside
  it, because React passes the close event on to the parent component.
- **Centering:** `index.css` resets every margin, so the dialog needs `margin: auto`.
- **Links:** use `type="text"` with `inputMode="url"`. `type="url"` rejects links without `https://`,
  which the server accepts.

## Fraud and Stopped pages

`ClientStatusPage` (`{ status, title }`) is both pages, styled with `InvoicingTabPage.module.css`. Each
route gives it its own `key`, so filters are not carried from one tab to the other. It loads
`GET /api/clients` on mount and derives the clients of `status` from the list. The header has the title
and the visible count. Search (trimmed, any case, part of the username or streamer) and Main GEO filter
in the browser with AND. If no client of the status then has the filtered GEO, that filter is reset. An
empty section says "No fraud clients." or "No stopped clients." and shows no filters; when the filters
hide every row it says "No clients match these filters." "Edit" opens `ClientStatusDialog`; a saved
client is replaced in the list, so one given another status leaves the page at once. There is no
delete or "New Deal" here.

| Component | Props and behaviour |
|---|---|
| `components/ClientStatusTable.jsx` | `{ clients, onEdit }`: "username (streamer)" linking to the profile, Main GEO, Channel, the reason in full and "Edit". Uses `ClientsTable.module.css`; its own module is only for the reason |
| `components/ClientStatusFilters.jsx` | `{ clients, filters, onChange }`: Search, Main GEO (those in use), Clear filters. Uses `BrandFilters.module.css`. Exports `EMPTY_FILTERS` |

## Client profile

`ClientProfilePage` loads `GET /api/clients/:id` when the id changes and owns `client` (`null` until
loaded) and `error`, with "Try again". It has a "← Clients" link, the username and streamer, a tab bar
of `NavLink`s (`<nav aria-label="Client profile">`: "Details" and "Payment Details") and an `<Outlet />`, rendered only once
the client is loaded. Tab pages get `{ client, onClientSaved }` from `useOutletContext()`, and their
heading is an `<h2>`.

`ClientDetailsPage` shows every client field, with a dash for `null` or an empty list. "Edit" opens
`ClientFormDialog`; the saved client is passed to `onClientSaved`, so it is not loaded again.

`ClientPaymentDetailsPage` loads `GET /api/clients/:clientId/payment-methods` when the client id
changes, with "Try again". "Add Crypto" and "Add Bank" show once the list has loaded. Each option is a
card, newest first, in two columns (one at 900px and narrower). A client can have any number of either.
The open form is one `{ type, method }` object, so a late save closes only its own dialog. These values
are not put in `localStorage` or logged. Deleting a client deletes them too, and the confirmation on the
Clients page says so.

| File | What it does |
|---|---|
| `components/PaymentMethodFormDialog.jsx` | `{ clientId, type, method, business, onClose, onSaved }`: without `method` it adds (`POST`), with one it edits (`PUT /:id`, which replaces every field; the type cannot change). With `business` (default `false`, admin only on the server) it sends `PUT /api/payment-details/<type>` for the business's own box instead: no `clientId`, always titled "Add …", and `method` only prefills the fields. Required: Currency, Wallet and Network for crypto, IBAN for bank; the list is in the dialog, not in the field lists. `onSaved(item)` is called even if the dialog was cancelled meanwhile. Mounted only while open |
| `components/ConfirmDeleteDialog.jsx` | Confirms `DELETE /api/clients/:clientId/payment-methods/:id`. Keyed by item id |
| `lib/paymentFields.js` | `CRYPTO_FIELDS` and `BANK_FIELDS` (`{ name, label, maxLength, multiline }`), shared with the business's Payment Details page. `paymentMethodSummary(method)` is one line naming a saved method, with the whole wallet or IBAN |

## Brands page

`BrandsPage` follows `ClientsPage`, without delete. It loads `GET /api/brands` once on mount and
owns `brands` (`null` until loaded), `filters` and `error`. Filtering is done in the browser with
AND: the search is a trimmed, case-insensitive substring of the brand name, Main GEO matches any of
`main_geos`, and Payment Type matches exactly. A created brand is put first and the filters are
reset; a saved one is replaced in place. If no brand then has the filtered GEO, that filter is reset.

| File | What it does |
|---|---|
| `components/BrandsTable.jsx` | `{ brands, onView }`: brand, URL, main GEOs, payment type, currency (a dash when `null`) and Telegram. The eye button calls `onView(brand)` |
| `components/BrandFilters.jsx` | `{ brands, filters, onChange }`: Search, Main GEO (those in use), Payment Type, Clear filters. Exports `EMPTY_FILTERS` |
| `components/BrandFormDialog.jsx` | `{ brand, onClose, onSaved }`: without `brand` it adds (`POST /api/brands`), with one it shows and edits it (`PUT /api/brands/:id`). Mounted only while open, keyed by id when editing. Loads `GET /api/aff-platforms` for the Aff Platform select. Currency is required, with nothing preselected, so a brand saved without one needs a choice at its next edit. Company Name, Tax ID and Company Address are optional in the form, but all three are needed to generate invoices |

The details dialog first loads `GET /api/brands/:id`, because the list has no `api_token`. The form
is not shown until that succeeds: `PUT` replaces the whole brand, so saving a form built from the
list item would erase the token. When adding too, the form is not shown until the Aff Platforms have
loaded. The Aff Platform select lists their names, sorted and without duplicates, plus "None". A
saved name that is not in the list is added as an option, so that saving does not erase it.

## Deals page

`DealsPage` loads `GET /api/deals` once on mount and owns `deals` (`null` until loaded), `viewing`,
`deleting` and `error`. The list is shown newest first, as the server returns it, with no filters. When it is
empty, the page links to the Clients page. A saved deal is replaced in `deals` and a deleted one removed.

| File | What it does |
|---|---|
| `components/DealsTable.jsx` | `{ deals, onView, onDelete }`: username, streamer, main GEO, brand, CPA, RS%, fix fee and committed streams. `null` shows as a dash, `0` as `0`; amounts have no currency symbol. The eye button calls `onView(deal)`, the trash button `onDelete(deal)` |
| `components/DealDetailsDialog.jsx` | `{ deal, onClose, onSaved }`: edits the whole deal in one form, "Deal Terms", "API Setup" and "Payments", then `PUT /api/deals/:id` with every field and `onSaved(saved)`. "Deal Terms" ends with the required choice of `REVENUE_RECIPIENTS` (`revenue_recipient`) and the hint that a change applies to months closed from now on. Loads `GET /api/deals/:id`, `GET /api/clients` and `GET /api/brands`; the form is never built from the list item, which has no `api_token`, so saving would erase it. Streamer and main GEO are read-only and follow the Client select. Changing the client clears the payment method. Changing the brand fills in its Base URL and clears the API Token, with a hint; choosing the saved brand again restores both saved values. For Streamer it shows the method's type and fields, unmasked, with "Change" (`PaymentMethodPickerDialog`) and "Edit" (`PaymentMethodFormDialog`, which saves to the client's method at once, for every deal that uses it); a method is required. Keyed by deal id |
| `lib/deals.js` | `formatNumber(value)` and `formatPercent(value)`, used by the deals table; `formatNumber` by the reports table too. Each returns `null` for `null` |
| `components/ConfirmDeleteDialog.jsx` | Confirms `DELETE /api/deals/:id`. Keyed by deal id |

## Reports page

`ReportsPage` shows each deal's affiliate figures, which the server reads live from iGsuite
(`GET /api/reports?start&end`, both inclusive; it can take about 25 seconds). It owns `period`
(`this_month` at first), `range`, `filters`, `split`, `report` (`null` until loaded), `error` and
`loading`.
It loads when the range changes, only while both dates are set and `start <= end`, and ignores the
answer of an outdated request. The table shows only a report whose dates match the range, so one
period's figures never appear under another; the filter options stay from the previous report
meanwhile. Streamer and Brand filter in the browser with AND and cause no request. When there are no
deals, the page links to the Clients page.

`split` is the "Split per casino" switch: off at first, kept by Clear filters (it is not part of
`filters`), not persisted, and it causes no request. When on, each filtered deal shows one row per
casino (iGsuite brand) from the row's `casinos`, with its name in a "Casino" column; a deal without
casinos keeps its single row. A deal whose row is an error without the split can show figures with it.
A deal with `counted_in` keeps one row, which says whose row holds its figures. After the deal rows
come the report's `unassigned` casinos (a shared account's casinos that match no deal's brand), once
each. The Streamer filter keeps one if any of its `clients` matches, and the Brand filter hides them
all. "No deals match these filters." shows only when nothing is left to list.

| File | What it does |
|---|---|
| `components/ReportFilters.jsx` | `{ rows, period, range, filters, split, onPeriodChange, onRangeChange, onFiltersChange, onSplitChange }`: the period buttons, From and To (Custom only, native date inputs), Streamer, Brand, the "Split per casino" switch (never disabled), Clear filters (which keeps the period and the switch). Exports `EMPTY_FILTERS` |
| `components/ReportsTable.jsx` | `{ rows, split }`, already filtered and split: streamer, brand (a dash when `null`), a Casino column when `split` (a dash when the name is `null`) and the eight figures, rounded to 2 decimals, without a currency symbol. `null` shows as a dash, negatives in red. A `not_connected` or `error` row has one cell saying why, and a `counted` row one saying "Counted in the row of …". A row with its own `key` shows `streamer` as it is. A "Total" row adds up the `ok` rows when there are at least two |
| `lib/reports.js` | `splitPerCasino(rows)`: one row per casino, with `status` `ok` and the casino's `metrics`; a row with `counted_in` gets `status` `counted` and `casino: null`; any other row whose `casinos` is `null` or empty stays as it is, with `casino: null`. `unassignedRows(items)`: one `ok` table row per unassigned item, with `key` `unassigned-<item key>`, the clients as "Streamer (username)" joined with ", " in `streamer`, and `brand: null` |
| `lib/periods.js` | `PERIODS`, `periodRange(value, today)` and `toDateString(date)`, all in local time |

## AFF Invoicing section

`InvoicingPage` has the title, a tab bar (`<nav aria-label="AFF Invoicing">`) and an `<Outlet />` for the
nested page, whose heading is an `<h2>`. The tabs are "Fix Fees", "Month Closure",
"For Invoices", "Invoices", "Sent" and "Received".

`FixFeesPage` loads `GET /api/invoices/fix-fees` and `InvoicesPage` calls
`loadInvoices(false, 'generated')`, each on
mount, with a count and "Try again". The lists are shown newest first, as the server returns them.
`InvoicesPage` lists only status `generated`, and leaves out the invoices with `section` `'our'`,
which Our Invoices lists.
`FixFeesPage` (`{ ours = false }`) is also the Fix Fees tab of Our Invoices. It keeps only the rows
where `(payment_recipient === 'talents') === ours`, so deals with no recipient stay in AFF Invoicing;
the count is of the kept rows.
They share `InvoicingTabPage.module.css`; their tables share `InvoicingTable.module.css`.

`InvoicesPage` owns `deleting`, confirms with `ConfirmDeleteDialog` (`DELETE /api/invoices/:id`,
keyed by invoice id) and removes the row. The confirmation says which balance the amount goes back
to: the deal's in Fix Fees, or the month's in For Invoices. That balance comes back from the server
the next time the tab is opened. When there are no invoices, the page says "No invoices to send."
and links to Fix Fees and For Invoices.

It also owns `sending`, confirms with `MoveInvoiceDialog` (to `sent`, keyed by number) and removes
the row.

| File | What it does |
|---|---|
| `components/FixFeesTable.jsx` | `{ rows, showShare, onGenerate }`: streamer, creation date, brand, fix fee, with `showShare` "Talents %" (`talents_share`, 10% of the full fix fee), balance and "Generate Invoice +", which calls `onGenerate(row)` and is disabled ("Fully invoiced") when the balance is 0 |
| `components/GenerateInvoiceDialog.jsx` | `{ item, path, reference, subtitle, receivers, onClose, onSaved, onCreated }`: see below. Mounted only while open, keyed by `deal_id` on Fix Fees and by the row's `id` on For Invoices |
| `components/ClosedMonthsTable.jsx` | `{ months, showShare }`: month, total profit, corrections and remaining profit, with `showShare` (default `false`) "Talents $" (`talents_share`), one row per month and currency, negatives in red |
| `components/ForInvoiceTable.jsx` | `{ rows, onGenerate }`: streamer, brand, closed month, amount and balance (negatives in red) and "Generate Invoice +", which calls `onGenerate(row)` and is disabled when the balance is 0 or less ("Nothing to invoice" when the amount is 0 or less, otherwise "Fully invoiced"). Fully invoiced rows stay listed |
| `components/MonthClosureDialog.jsx` | `{ onClose, onSaved, basePath }`: see below. `basePath` (default `/api/month-closures`) is the prefix of its three requests. Mounted only while open |
| `components/InvoicesTable.jsx` | `{ invoices, onDelete, onSend }`: streamer, brand (a dash when `null`), receiver, invoice date, payment type, an eye link to the proforma (same tab), a "Sent" button that calls `onSend(invoice)`, and a "Delete" button that calls `onDelete(invoice)` |
| `lib/invoices.js` | `formatMoney(value, currency)`: 2 decimals, then the currency unless it is `null`. `formatDate(value)`: the local day of a UTC `YYYY-MM-DD HH:MM:SS`, as `27 Dec 2026`. `REVENUE_TYPES`: the label for each invoice `source` in Our Invoices. `loadInvoices(ours, status)`: the invoices of one section with that status; `ours` false is `GET /api/invoices` without `section` `'our'`, true is `GET /api/our-invoices` plus the `'our'` ones, newest first. `statusPath(invoice)`: its status route, chosen by the `PF-`, `TH-`, `IN-` or `TR-` prefix of `number` |
| `components/MoveInvoiceDialog.jsx` | `{ invoice, to, title, confirmLabel, children, onClose, onMoved }`: confirms a status change. Sends `PUT statusPath(invoice)` with `{ from: invoice.status, to }`, then calls `onMoved()` with no arguments; an error, such as a 409 when already moved, shows in the dialog. Cancel is focused first. Uses `ConfirmDeleteDialog.module.css`. Mounted only while open |
| `components/InvoiceStatusTable.jsx` | `{ invoices, ours, backTo, backLabel, onReceive, onEdit }`: the Sent and Received table of both sections: Brand / Client, Type ("Talents" for `client_fee`, otherwise "Brand"), Payment Option, For Month, Revenue Type, the invoice number with an eye link (passing `{ backTo, backLabel }` as link state), "Received" (only with `onReceive`) and "Edit". Rows are keyed by `number` |
| `pages/InvoiceStatusPage.jsx` | `{ ours, status }`, `status` `sent` or `received`: both sections' Sent and Received tabs, see below |
| `lib/periods.js` | `formatMonth(month)`: `2026-11` as `November 2026` |

`InvoiceStatusPage` is the "Sent" and "Received" tabs here and in Our Invoices (`ours`); each route
gives it its own `key`. It calls `loadInvoices(ours, status)` on mount, with a count and "Try again".
It owns `moving` (`null` or `{ invoice, to }`), confirms with `MoveInvoiceDialog` and removes the row.
On Sent, "Received" moves to `received` and "Edit" back to `generated`; on Received, "Edit" moves back
to `sent`. An empty Sent tab links to this section's Invoices tab, an empty Received tab to its Sent
tab. An invoice opened from here has a back link to the same tab.

`GenerateInvoiceDialog` generates a proforma invoice for one fix fee row or one closed month row.
`item` is the row, of which it reads only `client_id`, `brand`, `currency`, `balance`,
`payment_recipient`, `payment_method_id` and `missing_brand_fields`; `path` is the URL it posts to,
`reference` the body fields saying what is invoiced, `subtitle` the text under the title, and the
optional `receivers` the `PAYMENT_RECIPIENTS` values that may be chosen (both without it).
`FixFeesPage` passes `POST /api/invoices/fix-fees`, `{ deal_id }` and "streamer · brand";
`ForInvoicesPage` passes `POST /api/invoices/month-closures`, `{ month_closure_id }` and
"streamer · brand · month". If the row's
`missing_brand_fields` is not empty it only says what to add to the brand, with a link to Brands.
Otherwise it has three steps in one form:

1. "Receiver": Streamer or Talents (only those in `receivers`; Our Invoices passes `['talents']`),
   with the deal's `payment_recipient` preselected.
2. "Payment Details": the receiver's methods, loaded each time the step opens. For Streamer, all the
   client's methods (the deal's `payment_method_id` preselected) with "Add Crypto" and "Add Bank".
   For Talents, the complete ones from `GET /api/invoices/talents-payment-methods`; only an admin can
   add a type that is not complete (`PaymentMethodFormDialog` with `business`). An added method is
   selected. Changing the receiver clears the selection.
3. "Generate Invoice": the receiver, method, available amount and "Invoice Amount" (at most the
   balance), then `POST` to `path` with `{ ...reference, receiver, payment_method_id, payment_type,
   amount }`.

`onSaved()` is called after every successful `POST`, even if the dialog was cancelled meanwhile;
`onCreated(invoice)`, with the created invoice, only while it is still open. `FixFeesPage` and `ForInvoicesPage` reload on the first and
go to `/app/invoicing/invoices` on the second; with `ours`, `FixFeesPage` goes to
`/app/our-invoices/invoices`.

### Month Closure

`MonthClosurePage` loads `GET /api/month-closures` (`{ months, for_invoice }`) on mount and uses only
`months`, with "Try again". Its header has the "Month Closure" button, also when nothing is closed
yet; the dialog's `onSaved` is the page's load.

`ForInvoicesPage` loads the same endpoint on mount and shows `for_invoice`, with a count and "Try
again", using `InvoicingTabPage.module.css`. When there are no rows, it links to Month Closure and,
for the months whose revenue Talents takes, to Our Invoices' Revenue tab. It owns `generating`, the row `GenerateInvoiceDialog` is
open for.

`MonthClosureDialog` has two steps:

1. "Choose period": loads `GET /api/month-closures/months`, then each month's figures (live from
   iGsuite) two at a time. A month with `open` shows as a button as soon as it answers, and choosing
   it goes to step 2. When all have answered it lists failed months and deals with an `error`, with
   "Check again".
2. "Close streamers": profit, an optional correction (empty means 0) and a "Close" checkbox per deal,
   with totals per currency of the ticked rows. A deal without a currency cannot be ticked. "Close
   month" sends only the ticked rows to `POST /api/month-closures`, with the profit as shown.
   Closing cannot be undone. Deals in `ignored` are not listed; only their number is shown.

`onSaved()` is called after every successful `POST`, even if the dialog was cancelled meanwhile;
`onClose()` only while it is still open.

### Proforma

`ProformaPage` is a top-level route in `App.jsx`, wrapped in its own `ProtectedRoute`, **outside
`AppLayout`**, so that the sidebar is neither on screen nor in the printout. React Router ranks it
above the nested invoicing routes, so the tabs still work. Its root is `<main>`.

Its props, with their defaults for AFF invoices: `apiPath` (`/api/invoices`), `backTo`
(`/app/invoicing/invoices`), `backLabel` (`Invoices`) and `describe(item)`, which returns a line
item's text without the streamer (`describeAffInvoice`). `backTo` and `backLabel` in the link state
(`useLocation().state`), when present, override the props for the back link; the Sent and Received
tabs pass them.

`/app/our-invoices/fix-fee-invoices/:id` renders it for a Fix Fee proforma listed in Our Invoices,
changing only `backTo` to `/app/our-invoices/invoices`.

It loads `GET <apiPath>/:id` when the id changes, with "Try again", and ignores the answer of an
outdated request. An id that is not a number shows "Invoice not found" without a request.
`document.title` is `Proforma <number>`, which browsers suggest as the PDF file name. The toolbar has
"← <backLabel>" and "Print / Save as PDF" (`window.print()`, disabled until loaded); there is no PDF
library.

The document shows the number and date of issue, "Bill to" (the brand's company; for an Our Invoices
invoice with source `client_fee`, the client in `streamer`, with no address or Tax ID, as
`company_name`, `company_address` and `tax_id` are `null` and a `null` address or Tax ID is not
rendered), "Pay to" (the
streamer or "Talents", with the non-null payment fields in full; "Talents" whenever `receiver` is not
`streamer`), one line per item of `invoice.items`, or one line from the invoice itself when it has
no `items` (for AFF invoices "Fix Fee — …" for
`fix_fee`, "Services, November 2026 — …" with the closed month for `month_closure`, otherwise
"Services — …") and "Total due", which is always `invoice.amount`. Only an Our Invoices invoice with
source `accumulated` has `items` (`{ source, month, streamer, amount }`). These values are never logged, stored or put in
the URL.

Its colors are fixed light values in `ProformaPage.module.css`, not the dark tokens. The print rules
there hide the toolbar and whiten the page. All CSS modules are bundled together, so the `body` and
`:root` rules are limited with `:has(.page)`; `@page` (16mm margin) cannot be, and applies to
printing any page.

## Our Invoices section

`OurInvoicesPage` has the title, a tab bar (`<nav aria-label="Our Invoices">`) and an `<Outlet />`,
styled like AFF Invoicing. The tabs are "Revenue", "Fix Fees" (`FixFeesPage` with `ours`, see AFF
Invoicing), "Accumulated Revenue", "Invoices", "Sent" and "Received".

`RevenuePage` loads `GET /api/our-invoices/revenue` on mount, with a count and "Try again". The rows
are shown in the server's order. It owns `generating`, the row `GenerateOurInvoiceDialog` is open for
(keyed by `source` and `source_id`), and reloads on `onSaved`, so the user stays on the page and the
row shows its invoice number. When there are no rows, the page links to Fix Fees, Month Closure and
Accumulated Revenue.

The header's "Request Payment from Client" button is always shown, also while the revenue is loading,
empty or failed. It opens `RequestPaymentDialog`; once the invoice is created the page goes to the
Invoices tab.

"Accumulate" posts `{ source, source_id }` to `/api/our-invoices/accumulate`, without a confirmation,
and reloads; the row leaves Revenue and comes back with its invoice number once the brand's total is
invoiced. While it runs (`accumulating`), every Accumulate and "Generate Invoice +" button is
disabled. A failure shows above the table, which stays.

`AccumulatedRevenuePage` loads `GET /api/our-invoices/accumulated` on mount, with a count and "Try
again". It opens the same dialog for a brand's total (type "Accumulated Revenue", keyed by `brand_id`
and `currency`), posting `{ brand_id, currency, amount }`, the amount shown, to
`/api/our-invoices/accumulated`, and reloads on `onSaved`. The brand then leaves the list, so a status
line says to open the invoice in Invoices (a link), until another dialog is opened.

`OurInvoicesListPage` calls `loadInvoices(true, 'generated')` on mount, which loads
`GET /api/our-invoices` and `GET /api/invoices` together, with a count and "Try again", shown when
either fails. From the second it keeps only `section` `'our'` (the `PF-` proformas for Fix Fees paid
to Talents), merges the two, newest `created_at` first, then `number` descending, and keeps status
`generated`. Rows are told apart by `number`, as a `PF-` and a `TH-` row can share an id.

Only `PF-` rows can be deleted. The page owns `deleting`, confirms with `ConfirmDeleteDialog`
(`DELETE /api/invoices/:id`, keyed by number), says the amount goes back to the deal's balance in Fix
Fees, and removes the row. When there are no invoices, it says "No invoices to send." and links to
Revenue, Fix Fees and Accumulated Revenue.

Every row has "Sent". The page owns `sending`, confirms with `MoveInvoiceDialog` (to `sent`, keyed by
number) and removes the row.

| File | What it does |
|---|---|
| `components/RevenueTable.jsx` | `{ rows, onGenerate, onAccumulate, accumulating }`: streamer, brand, month, type ("Fix Fee" or "Revenue"), amount (negative in red) and either "Generate Invoice +", which calls `onGenerate(row)` and is disabled ("Nothing to invoice") when the amount is 0 or less, preceded by "Accumulate", which calls `onAccumulate(row)` and is disabled ("Nothing to accumulate") then too (both are also disabled while `accumulating`), or the invoice number with an eye link to it. Rows are keyed by `source` and `source_id`, as `source_id` is unique only within a source |
| `components/OurInvoicesTable.jsx` | `{ invoices, onDelete, onSend }`: Brand / Client (`brand`, or `streamer` when it is `null`), Type ("Client" for `client_fee`, otherwise "Brand"), Payment Option, For Month (`month`, or the month of `created_at` when it is `null`), Revenue Type ("Fix Fee", "Client Fee", or "Revenue" for `month_closure` and `accumulated`) and the invoice number with an eye link to it and "Sent", which calls `onSend(invoice)`. A row with `section` `'our'` links to `/app/our-invoices/fix-fee-invoices/:id` and also has "Delete", which calls `onDelete(invoice)`; the others link to `/app/our-invoices/invoices/:id`. Rows are keyed by `number` |
| `components/AccumulatedRevenueTable.jsx` | `{ rows, onGenerate }`: brand, amount and "Generate Invoice +", which calls `onGenerate(row)`. Rows are keyed by `brand_id` and `currency` |
| `components/RequestPaymentDialog.jsx` | `{ onClose, onCreated }`: "Request Payment from Client". Loads `GET /api/clients` (sorted by username) and `GET /api/invoices/talents-payment-methods` together, with "Try again"; with no clients it links to the Clients page. The form has `ClientSelect`, a required type (Bank or Crypto, Talents' own details, nothing preselected; an incomplete one is disabled, with a link to Payment Details for an admin) and an amount, labelled EUR for Bank and USD for Crypto (`CLIENT_FEE_CURRENCIES`) and never converted. Posts `{ client_id, payment_type, amount }` to `/api/our-invoices/clients`. `onCreated()` is not called if the dialog was cancelled meanwhile. Mounted only while open |
| `components/ClientSelect.jsx` | `{ id, clients, value, onChange }`: choosing one client (`value` is the id or `null`) from a searchable list of radios, "username (streamer)", with the status after a stopped or fraud client. The choice shows above the search, even when the search hides it. The radios are not `required`, so the parent disables its submit button instead |

### Our Invoices: document and dialog

`OurInvoicePage` renders `ProformaPage` with `apiPath` `/api/our-invoices`, `backTo`
`/app/our-invoices/invoices`, `backLabel` "Invoices" and its own `describe`: "Agency fee, 10% of Fix
Fee, November 2026" for `fix_fee`, "Client fee, November 2026" for `client_fee`, "Revenue,
November 2026" for `month_closure` with `revenue_recipient` `'talents'`, otherwise "Agency fee, 10% of
Revenue, November 2026".
Like the AFF proforma it is a top-level route in its own `ProtectedRoute`.

`components/GenerateOurInvoiceDialog.jsx` (`{ item, subtitle, type, path, body, onClose, onSaved }`,
mounted only while open) generates Talents' own invoice. `item` needs only `brand`, `amount`,
`currency` and `missing_brand_fields`; `subtitle` is the text under the title and `type` the text of
the "Type" field. It uses `GenerateInvoiceDialog.module.css`. If
`item.missing_brand_fields` is not empty it only says what to add to the brand. Otherwise it is one
form: Type and Amount, read-only, and a required "Payment method" among the complete ones from
`GET /api/invoices/talents-payment-methods`, with nothing preselected. An admin can add an incomplete
type (`PaymentMethodFormDialog` with `business`), which is then selected. It posts
`{ ...body, payment_type }` to `path`, then calls `onSaved()`, even if it was
cancelled meanwhile, and `onClose()` only while it is still open.

## Fix Fees section (new flow)

Built beside AFF Invoicing and Our Invoices, which it does not read or change. Its sidebar link
"Fix Fees" follows "Revenue". `FixFeeSectionPage` has the title, a tab bar
(`<nav aria-label="Fix Fees">`: "New Deals" and "Accumulated Deals") and an `<Outlet />`, styled with
`InvoicingPage.module.css`. The tab pages use `InvoicingTabPage.module.css` and their tables
`InvoicingTable.module.css`. Generating an invoice opens its document; the list of them is in
Payments.

`NewDealsPage` loads `GET /api/fix-fees/deals` on mount, with a count and "Try again". It opens
`GenerateInvoiceDialog` with `/api/fix-fees/deals/invoices`, `{ deal_id }`, the row's `receiver` as
`payment_recipient` and as the only one of `receivers` (both receivers when the deal has none), and
reloads on `onSaved`. "Accumulate +" posts `{ deal_id }` to `/api/fix-fees/deals/accumulate`, without
a confirmation, and reloads; all action buttons are disabled meanwhile, and a failure shows above the
table.

`DealAccumulatedPage` (`{ apiPath, amountLabel, backTo, emptyText }`) is an "Accumulated Deals" tab,
written to be shared by sections; give each route its own `key`. It loads `GET <apiPath>` and posts
`{ brand_id, client_id, currency, receiver, ... }` to `<apiPath>/invoices` through
`GenerateInvoiceDialog`, limited to the row's receiver.

| File | What it does |
|---|---|
| `components/NewDealsTable.jsx` | `{ rows, onGenerate, onAccumulate, accumulating }`: streamer with username, creation date, brand, fix fee, "Talents $" (`talents_share`), receiver ("Talents", "Client" for `streamer`, or a dash), balance, "Generate Invoice" and "Accumulate +". With a balance of 0 or less one label replaces both buttons: "Accumulated" (when `accumulated` > 0) or "Fully invoiced". Accumulate is disabled, with a title, without a receiver or brand currency |
| `components/DealAccumulatedTable.jsx` | `{ rows, rowKey, amountLabel, onGenerate }`: brand, creation date, amount, "Talents $", receiver ("Talents", or "Client" with "streamer (username)"), balance and "Generate Invoice" |
| `pages/DealInvoicePage.jsx` | `ProformaPage` with `apiPath` `/api/deal-invoices`. Lines read "Fix Fee" for kind `fix_fee`, "Services, November 2026" for `revenue` with a month, otherwise "Services". The link state sets the back link; without it, New Deals |

"Talents $" is only for these tables: it is never shown in the dialog or on an invoice.

`NewDealsTable`, `RevenueDealsTable` and `DealAccumulatedTable` add `components/DealTable.module.css`
to `InvoicingTable.module.css`: tighter cells, stacked buttons and an actions column that stays in view
(sticky) when the table scrolls sideways. The older tables do not use it.

## Revenue section (new flow)

Built like Fix Fees, beside the old flow. Its sidebar link "Revenue" sits directly above "Fix Fees".
`RevenueSectionPage` has the title and a tab bar (`<nav aria-label="Revenue">`: "Month Closure" and
"Accumulated Deals"). "Accumulated Deals" is `DealAccumulatedPage` with `/api/revenue/accumulated`.

`RevenueMonthClosurePage` loads `GET /api/revenue/month-closures` (`{ months, deals }`) on mount, with
"Try again". Its header's "Month Closure" button opens `MonthClosureDialog` with `basePath`
`/api/revenue/month-closures`. It shows `ClosedMonthsTable` with `showShare`, then "Closed deals". It
opens `GenerateInvoiceDialog` with `/api/revenue/month-closures/invoices`, `{ closure_id }` and the
row's `receiver` as the only receiver; "Accumulate +" posts `{ closure_id }` to
`/api/revenue/month-closures/accumulate` and behaves as in New Deals.

| File | What it does |
|---|---|
| `components/RevenueDealsTable.jsx` | `{ rows, onGenerate, onAccumulate, accumulating }`: streamer with username, month, brand, amount, "Talents $", receiver, balance (negatives in red), "Generate Invoice" and "Accumulate +". One label replaces both buttons: "Nothing to invoice" when the amount is 0 or less, otherwise with no balance "Accumulated" (when `accumulated` > 0) or "Fully invoiced" |

## Payments section

Tracks payment of the Revenue and Fix Fees invoices (`deal_invoices`). Its sidebar link follows
"Fix Fees". `PaymentsPage` (`{ status }`, each route with its own `key`) loads
`GET /api/deal-invoices` and keeps its status. It moves rows with `MoveInvoiceDialog` and deletes
with `ConfirmDeleteDialog`, whose text says where the amount returns. `components/PaymentsTable.jsx`
shows invoice number with an eye link, date, brand, client, type (with "Accumulated" when grouped),
for month, receiver, payment option and amount, and no "Talents $". A button shows only when its
handler is passed: Invoices has "Sent" and "Delete"; Sent has "Received", "Edit" (back to Invoices)
and "Delete"; Received has "Edit" (back to Sent).

## Talents $$$ section

Reports the 10% Talents earns on the new flow's invoices. Its sidebar link "Talents $$$" follows
"Payments". `TalentsSectionPage` has the title and a tab bar (`<nav aria-label="Talents $$$">`:
"Balance (Clients)", "Balance (Brand)", "Requested" and "Paid"). An amount counts once it is invoiced. The balances are
what is still available, lifetime minus requested minus paid, as the server works it out. Currencies
are never added together: each has its own row.

`TalentsClientsPage` loads `GET /api/talents/balance/clients` on mount and `TalentsBrandsPage` loads
`GET /api/talents/balance/brands`, each with a count and "Try again". `TalentsBrandsPage` opens
`GenerateOurInvoiceDialog` (type "Talents 10%") with `/api/talents/invoices` and
`{ brand_id, currency, amount }`, reloads on `onSaved` and says the invoice is now in Requested, with a link.

`TalentsInvoicesPage` (`{ status }`, `requested` or `paid`, each route with its own `key`) loads
`GET /api/talents/invoices` and keeps its status, with a count and "Try again". On Requested, "Paid"
and "Return to Balance" confirm with `MoveInvoiceDialog` (to `paid` or `balance`) and remove the row;
returning deletes the invoice. Paid is final, so that tab has no actions.

| File | What it does |
|---|---|
| `components/TalentsClientsTable.jsx` | `{ rows }`: streamer with username, type ("Fix Fee" or "Revenue") and "Talents $" |
| `components/TalentsBrandsTable.jsx` | `{ rows, onGenerate }`: brand, "Client TTL Revenue", "Talents $" and "Generate Invoice", disabled when the amount is 0 |
| `components/TalentsInvoicesTable.jsx` | `{ invoices, backTo, backLabel, onPaid, onReturn }`: brand with an eye link to the invoice (passing `{ backTo, backLabel }` as link state), "Date of Request", "Talents $", "Paid" and "Return to Balance". A button shows only when its handler is passed, and without handlers there is no actions column |
| `pages/TalentsInvoicePage.jsx` | `ProformaPage` with `apiPath` `/api/talents/invoices`. The line reads "Agency fee, 10% of Fix Fees and Revenue". The link state sets the back link; without it, Requested |

## Managers page

`ManagersPage` (under Configurations) loads `GET /api/managers` once on mount and owns `managers`
(`null` until loaded), `invite`, `renewingId` and the errors. The list is shown newest first. A new
manager is put first, even if the form was cancelled while the request ran, and a deleted one is
removed. "New link" replaces the manager in place; one such request runs at a time, and its error
shows above the table.

The app sends no email: the admin copies the link. `invite_token` comes only from `POST
/api/managers` and `POST /api/managers/:id/invite`, and is kept only in component state, never in
`localStorage`. The link is `<origin>/invite#<token>`: after `#`, the token is never sent to the
server in a URL or written to access logs.

| File | What it does |
|---|---|
| `components/ManagersTable.jsx` | `{ managers, renewingId, onRenew, onDelete }`: name, email and status ("Active", "Invited", "Invite expired"). "New link" shows only when not active |
| `components/ManagerFormDialog.jsx` | `{ onClose, onCreated }`: name and email, then `POST /api/managers`. `onCreated({ manager, invite_token })` is called even if the dialog was cancelled meanwhile. Mounted only while open |
| `components/InviteLinkDialog.jsx` | `{ manager, token, onClose }`: the link with "Copy link"; if copying fails, the field's text is selected. Keyed by token |
| `components/ConfirmDeleteDialog.jsx` | Confirms `DELETE /api/managers/:id`. Keyed by manager id |

## Aff Systems page

`AffSystemsPage` (under Configurations) loads `GET /api/aff-platforms` once on mount and owns
`platforms` (`null` until loaded), `adding` and `error`. The list is shown newest first. A new
platform is put first, even if the form was cancelled while the request ran. Platforms cannot be
edited or deleted.

| File | What it does |
|---|---|
| `components/AffPlatformsTable.jsx` | `{ platforms }`: name and API documentation link. A `null` link shows as a dash |
| `components/AffPlatformFormDialog.jsx` | `{ onClose, onCreated }`: name and API documentation link, then `POST /api/aff-platforms`. `onCreated(platform)` is called even if the dialog was cancelled meanwhile. Mounted only while open |

## Payment Details page

`PaymentDetailsPage` (under Configurations) loads `GET /api/payment-details` once on mount and owns
`details` (`null` until loaded) and `error`. It holds the business's own payment details, in two
boxes: Crypto and Bank. No form is shown until the load succeeds: a save replaces the whole box, so
a form that starts empty could erase saved details.

| File | What it does |
|---|---|
| `components/PaymentDetailsForm.jsx` | `{ title, path, fields, values }`: one box, with its own form, "Save", "Saved" and error. `fields` is `CRYPTO_FIELDS` or `BANK_FIELDS` from `lib/paymentFields.js`. Sends the whole box with `PUT` to `path` and shows the returned object, so what was stored. The fields are disabled during a save |

## Invite page

`InvitePage` (`/invite#<token>`) asks for the invited email and posts `{ token, email }` to
`/api/auth/invite`. On a match it opens `components/InvitePasswordDialog.jsx`
(`{ name, token, onClose }`), which calls `setPassword(password, token)`; once `user` is set the page goes to `/app`.
Closing the dialog returns to the email form.

- The token is read from `window.location.hash` on submit, not on mount: opening another invite in
  the same tab changes only the hash. Never put it in page text, the title, storage or the console.
- Someone already signed in gets "Sign out" and "Go to the app" instead of the form, because setting
  a password would replace their session.

## Auth context (`hooks/useAuth.jsx`)

`AuthProvider` asks `GET /api/auth/me` once on mount. `useAuth()` returns:

| Value | Meaning |
|---|---|
| `user` | The public user, or `null` |
| `loading` | `true` until `/me` answers |
| `login(email, password)` | Returns `{ setup_required, user }`; sets `user` unless setup is required |
| `setPassword(password, inviteToken)` | Saves the first password and sets `user`. `inviteToken` is only for a manager's invite |
| `logout()` | Signs out and clears `user` |

## API helper (`lib/api.js`)

`request(path, { method, body })` sends cookies, unwraps `{ data, error }` and throws an `Error`
with a message that can be shown to the user. Use it for every API call. A 401 from any path outside
`/api/auth/` fires the `session-expired` window event; `AuthProvider` then clears `user`, and the
route guard redirects to `/login`.

## CSS tokens (`index.css`)

| Token | Value |
|---|---|
| `--bg` | `#0d0f14` |
| `--bg-card` | `#151922` |
| `--border` | `#262c38` |
| `--text` | `#f2f3f5` |
| `--text-muted` | `#9aa0ab` |
| `--accent` | `#6d8bff` |
| `--red` | `#ff8080` |
| `--red-soft` | `rgba(255, 128, 128, 0.12)` |
| `--green` | `#6fd39a` |
| `--radius` | `10px` |
| `--radius-sm` | `6px` |

`index.css` also resets margins and padding and sets the body font and colors. There is one dark
theme, and `:root` sets `color-scheme: dark` so native controls such as dropdowns match it.

## Page pattern

- One component per file in `pages/`, default export, styled by a CSS Module. `LoginPage`,
  `SetPasswordPage` and `InvitePage` share `AuthPage.module.css`.
- Set `document.title` in a `useEffect`.
- A public page's root element is `<main className={styles.page}>`. Pages under `/app` must not
  render `<main>`, because `AppLayout` already does. Their titles are 24px, weight 600.
- Forms keep `error` and `pending` state, disable the button while pending, and show errors with
  `role="alert"`. Auth pages render nothing while `loading`.
- Use the tokens for colors and radii, and give buttons and inputs a `:focus-visible` outline.
