# Client

Source is in `client/src/`. `main.jsx` imports `index.css` and renders `App.jsx`.

## Routes (`App.jsx`)

| Path | Page (`pages/`) | Behaviour |
|---|---|---|
| `/` | `ComingSoonPage.jsx` | Public |
| `/login` | `LoginPage.jsx` | Admin sign-in. A signed-in user goes to `/app` |
| `/set-password` | `SetPasswordPage.jsx` | First-login password. A signed-in user goes to `/app` |
| `/app` | `DashboardPage.jsx` | Placeholder dashboard. Where sign-in lands |
| `/app/clients` | `ClientsPage.jsx` | Clients table with filters |
| `/app/brands` | `BrandsPage.jsx` | Brands table with filters |
| `*` | | Redirects to `/` |

`ProtectedRoute` (in `App.jsx`) renders nothing while loading and redirects to `/login` without a
user. It only guards the UI; the server must protect the data.

## Signed-in layout (`components/AppLayout.jsx`)

`/app` and the pages nested under it share `AppLayout`, wrapped once in `ProtectedRoute`. It has a
220px sticky sidebar (a top bar at 720px and narrower) with the `<nav aria-label="Main">` links,
the signed-in email and sign out. The page renders in its `<main>` through `<Outlet />`, with the
padding already applied. A new signed-in page needs a nested route and a `NavLink`.

## Clients page

`ClientsPage` loads `GET /api/clients` once on mount and owns `clients` (`null` until loaded),
`filters` and `error`. **Filtering is done in the browser:** filters combine with AND and are never
sent to the server. Its header row has the title and visible count on the left, and
"Add client" on the right once the clients have loaded. A created client is put first in `clients`
and the filters are reset so it shows; the list is not loaded again. An edited client is replaced in
place and a deleted one removed, keeping the order and filters. If no client then has the filtered
country as its main GEO, the Country filter is reset to "All", as its option is gone.

| File | What it does |
|---|---|
| `components/ClientsTable.jsx` | `{ clients, onEdit, onDelete }` as a `<table>` in its own horizontal scroll area. Each row has edit and delete icon buttons. "New Deal" is disabled (coming soon) |
| `components/ClientFilters.jsx` | `{ clients, filters, onChange }`: Type, Country (main GEOs in use), Deal Model, Crypto (`crypto_brands`). Exports `EMPTY_FILTERS` |
| `components/CountryFlag.jsx` | `{ code }`: the `flag-icons` flag and the code. No emoji flags, Windows does not draw them |
| `components/ClientFormDialog.jsx` | `{ client, onClose, onSaved }`: without `client` it adds (`POST /api/clients`), with one it edits it (`PUT /api/clients/:id`). Mounted only while open, keyed by id when editing |
| `components/ConfirmDeleteDialog.jsx` | `{ client, onClose, onDeleted }`: confirms `DELETE /api/clients/:id`, then `onDeleted(id)`. Cancel is focused first. Mounted only while open |
| `components/CountryMultiSelect.jsx` | `{ id, value, onChange, exclude }`: searchable checkbox list with chips. `value` is an array of codes, `exclude` one code to hide. Enter in the search does not submit |
| `lib/countries.js` | `countryName(code)` and `COUNTRIES` (`{ code, name }`, sorted by name) |

`main.jsx` imports the `flag-icons` CSS before `index.css`. Option labels come from `labelFor` in
`shared/clientOptions.js`.

### Dialogs

`ClientFormDialog`, `BrandFormDialog` and `ConfirmDeleteDialog` are native `<dialog>`s opened with `showModal()`, with
`onClose` on the element so Escape works. A click outside does not close them, which in the form
would lose what was typed.

- **StrictMode:** never call `close()` in the effect cleanup. The effect runs twice in development,
  and the close event would shut the dialog at once. Call `showModal()` only if it is not open.
- **Centering:** `index.css` resets every margin, so the dialog needs `margin: auto`.
- **Links:** use `type="text"` with `inputMode="url"`. `type="url"` rejects links without `https://`,
  which the server accepts.

## Brands page

`BrandsPage` follows `ClientsPage`, without delete. It loads `GET /api/brands` once on mount and
owns `brands` (`null` until loaded), `filters` and `error`. Filtering is done in the browser with
AND: the search is a trimmed, case-insensitive substring of the brand name, Main GEO matches any of
`main_geos`, and Payment Type matches exactly. A created brand is put first and the filters are
reset; a saved one is replaced in place. If no brand then has the filtered GEO, that filter is reset.

| File | What it does |
|---|---|
| `components/BrandsTable.jsx` | `{ brands, onView }`: brand, URL, main GEOs, payment type and Telegram. The eye button calls `onView(brand)` |
| `components/BrandFilters.jsx` | `{ brands, filters, onChange }`: Search, Main GEO (those in use), Payment Type, Clear filters. Exports `EMPTY_FILTERS` |
| `components/BrandFormDialog.jsx` | `{ brand, onClose, onSaved }`: without `brand` it adds (`POST /api/brands`), with one it shows and edits it (`PUT /api/brands/:id`). Mounted only while open, keyed by id when editing |

The details dialog first loads `GET /api/brands/:id`, because the list has no `api_token`. The form
is not shown until that succeeds: `PUT` replaces the whole brand, so saving a form built from the
list item would erase the token.

## Auth context (`hooks/useAuth.jsx`)

`AuthProvider` asks `GET /api/auth/me` once on mount. `useAuth()` returns:

| Value | Meaning |
|---|---|
| `user` | The public user, or `null` |
| `loading` | `true` until `/me` answers |
| `login(email, password)` | Returns `{ setup_required, user }`; sets `user` unless setup is required |
| `setPassword(password)` | Saves the first password and sets `user` |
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
| `--radius` | `10px` |
| `--radius-sm` | `6px` |

`index.css` also resets margins and padding and sets the body font and colors. There is one dark
theme, and `:root` sets `color-scheme: dark` so native controls such as dropdowns match it.

## Page pattern

- One component per file in `pages/`, default export, styled by a CSS Module. `LoginPage` and
  `SetPasswordPage` share `AuthPage.module.css`.
- Set `document.title` in a `useEffect`.
- A public page's root element is `<main className={styles.page}>`. Pages under `/app` must not
  render `<main>`, because `AppLayout` already does. Their titles are 24px, weight 600.
- Forms keep `error` and `pending` state, disable the button while pending, and show errors with
  `role="alert"`. Auth pages render nothing while `loading`.
- Use the tokens for colors and radii, and give buttons and inputs a `:focus-visible` outline.
