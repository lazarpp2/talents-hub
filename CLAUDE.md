# Talents — Project Guide for Claude

Live at `talants-hub.com`. Express 5, better-sqlite3 and JWT cookies in `server/`; React 18, Vite 6
and CSS Modules in `client/`, built into `dist/` by `npm run build` and served on port 3002.
`/` is a "coming soon" page, `/login` is sign-in for the admin and managers (first login continues to `/set-password`),
`/invite` is where an invited manager accepts their link and chooses a password, and `/app` is the
signed-in area, with a dashboard of highlight cards (client and brand counts, available revenue), a Clients page with Fraud and Stopped tabs and client
profiles (details and payment details), a Brands page, a Deals page, a Reports page (affiliate figures per deal, read live from
iGsuite), an AFF Invoicing section (Fix Fees balances, month closure, the closed amounts for invoice
and the proforma invoices generated, with Sent and Received tabs for those marked so), an Our Invoices section (Talents' own 10% from Fix Fee invoices
and closed months, plus the full amount of months whose revenue Talents takes, with an invoice per row, payments requested from clients, a Fix Fees tab for deals
paid to Talents, an Accumulated Revenue
tab that totals chosen rows per brand, an Invoices tab listing the Talents
invoices not yet sent, and Sent and Received tabs) and an admin-only Configurations section (Managers, Aff
Systems, where Aff Platforms are added, and Payment Details, the business's own crypto and bank
details). The Revenue (month closure and accumulated deals) and Fix Fees (new and accumulated deals)
sections are a new flow built beside AFF Invoicing and Our Invoices, which will be retired later.
A Payments section tracks the new flow's invoices as generated, sent or received.
A Talents $$$ section reports Talents' 10% of the new flow's invoices: the available balance per
client and per brand, an invoice per brand, and Requested and Paid tabs.
The wider product is not defined yet.

## Start here

- **Planning a feature?** Use the `dev-prompt` skill. Type `/dev-prompt` to run the planning on Opus.
- **Shipping?** Use the `deploy` skill. A push to `main` deploys to production.
- **Changing code?** Load the `talents-platform` skill first, and update it in the same commit.
- **Running code?** Use Node 22 (`/Users/lazarpetrov/.nvm/versions/node/v22.23.2/bin`). `npm test`
  runs the server tests.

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
