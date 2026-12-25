# Client

Source is in `client/src/`. `main.jsx` imports `index.css` and renders `App.jsx`.

## Routes (`App.jsx`)

| Path | Page (`pages/`) | Behaviour |
|---|---|---|
| `/` | `ComingSoonPage.jsx` | Public |
| `/login` | `LoginPage.jsx` | Admin sign-in. A signed-in user goes to `/app` |
| `/set-password` | `SetPasswordPage.jsx` | First-login password. A signed-in user goes to `/app` |
| `/app` | `HomePage.jsx` | Placeholder: email and sign out. Wrapped in `ProtectedRoute` |
| `*` | | Redirects to `/` |

`ProtectedRoute` (in `App.jsx`) renders nothing while loading and redirects to `/login` without a
user. It only guards the UI; the server must protect the data.

## Auth context (`hooks/useAuth.jsx`)

`AuthProvider` asks `GET /api/auth/me` once on mount. `useAuth()` returns:

| Value | Meaning |
|---|---|
| `user` | The public user, or `null` |
| `loading` | `true` until `/me` answers |
| `login(email, password)` | Returns `{ setup_required, user }`; sets `user` unless setup is required |
| `setPassword(password)` | Saves the first password and sets `user` |
| `logout()` | Signs out and clears `user` |

The file's `request()` helper (not exported) sends cookies, unwraps `{ data, error }` and throws an
`Error` with a message that can be shown to the user.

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
theme.

## Page pattern

- One component per file in `pages/`, default export, styled by a CSS Module. `LoginPage` and
  `SetPasswordPage` share `AuthPage.module.css`.
- Set `document.title` in a `useEffect`.
- Root element is `<main className={styles.page}>`.
- Forms keep `error` and `pending` state, disable the button while pending, and show errors with
  `role="alert"`. Auth pages render nothing while `loading`.
- Use the tokens for colors and radii, and give buttons and inputs a `:focus-visible` outline.
