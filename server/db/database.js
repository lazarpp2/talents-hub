import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const DEFAULT_DB_PATH = fileURLToPath(new URL('../../data/talents.db', import.meta.url))

let db

// The functions below ALTER rather than edit CREATE TABLE: CREATE TABLE IF NOT EXISTS leaves an
// existing database unchanged, so a column added there would never reach it.
function addUserColumns(database) {
  const existing = new Set(database.pragma('table_info(users)').map(column => column.name))
  for (const column of ['name', 'invite_token_hash', 'invite_expires_at']) {
    if (!existing.has(column)) database.exec(`ALTER TABLE users ADD COLUMN ${column} TEXT`)
  }
}

function addDealColumns(database) {
  const existing = new Set(database.pragma('table_info(deals)').map(column => column.name))
  if (!existing.has('payment_recipient')) {
    database.exec('ALTER TABLE deals ADD COLUMN payment_recipient TEXT')
  }
  if (!existing.has('payment_method_id')) {
    database.exec(
      'ALTER TABLE deals ADD COLUMN payment_method_id INTEGER REFERENCES client_payment_methods(id)',
    )
  }
  if (!existing.has('revenue_recipient')) {
    database.exec("ALTER TABLE deals ADD COLUMN revenue_recipient TEXT NOT NULL DEFAULT 'client'")
  }
}

function addMonthClosureColumns(database) {
  const existing = new Set(database.pragma('table_info(month_closures)').map(column => column.name))
  if (!existing.has('revenue_recipient')) {
    database.exec(
      "ALTER TABLE month_closures ADD COLUMN revenue_recipient TEXT NOT NULL DEFAULT 'client'",
    )
  }
}

function addBrandColumns(database) {
  const existing = new Set(database.pragma('table_info(brands)').map(column => column.name))
  for (const column of ['currency', 'company_name', 'company_address', 'tax_id']) {
    if (!existing.has(column)) database.exec(`ALTER TABLE brands ADD COLUMN ${column} TEXT`)
  }
}

function addClientColumns(database) {
  const existing = new Set(database.pragma('table_info(clients)').map(column => column.name))
  if (!existing.has('status')) {
    database.exec("ALTER TABLE clients ADD COLUMN status TEXT NOT NULL DEFAULT 'client'")
  }
  if (!existing.has('status_reason')) {
    database.exec('ALTER TABLE clients ADD COLUMN status_reason TEXT')
  }
}

function addInvoiceColumns(database) {
  const existing = new Set(database.pragma('table_info(invoices)').map(column => column.name))
  if (!existing.has('month_closure_id')) {
    database.exec(
      'ALTER TABLE invoices ADD COLUMN month_closure_id INTEGER REFERENCES month_closures(id)',
    )
  }
  if (!existing.has('month')) database.exec('ALTER TABLE invoices ADD COLUMN month TEXT')
  if (!existing.has('section')) database.exec('ALTER TABLE invoices ADD COLUMN section TEXT')
  if (!existing.has('status')) {
    database.exec("ALTER TABLE invoices ADD COLUMN status TEXT NOT NULL DEFAULT 'generated'")
  }
  database.exec(
    'CREATE INDEX IF NOT EXISTS idx_invoices_month_closure ON invoices(month_closure_id)',
  )
}

function addOurInvoiceColumns(database) {
  const existing = new Set(database.pragma('table_info(our_invoices)').map(column => column.name))
  if (!existing.has('client_id')) {
    database.exec(
      'ALTER TABLE our_invoices ADD COLUMN client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL',
    )
  }
  if (!existing.has('status')) {
    database.exec("ALTER TABLE our_invoices ADD COLUMN status TEXT NOT NULL DEFAULT 'generated'")
  }
}

function addDealInvoiceColumns(database) {
  const existing = new Set(database.pragma('table_info(deal_invoices)').map(column => column.name))
  if (!existing.has('talents_invoice_id')) {
    database.exec(
      'ALTER TABLE deal_invoices ADD COLUMN talents_invoice_id INTEGER REFERENCES talents_invoices(id)',
    )
  }
  database.exec(
    'CREATE INDEX IF NOT EXISTS idx_deal_invoices_talents ON deal_invoices(talents_invoice_id)',
  )
}

export function getDb() {
  if (!db) {
    // Read here, not at module load, so tests can set DB_PATH first.
    const dbPath = process.env.DB_PATH || DEFAULT_DB_PATH
    mkdirSync(path.dirname(dbPath), { recursive: true })
    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    // A NULL password_hash means the account has not finished first-login setup.
    // NOCASE: addresses differing only in case are the same account.
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        email         TEXT COLLATE NOCASE NOT NULL UNIQUE,
        password_hash TEXT,
        role          TEXT NOT NULL DEFAULT 'admin',
        active        INTEGER NOT NULL DEFAULT 1,
        created_at    TEXT DEFAULT (datetime('now')),
        updated_at    TEXT DEFAULT (datetime('now'))
      );

      -- No CHECK constraints: migrations are additive only, so one could not be
      -- widened when an option is added. username and streamer are kept unique by the clients
      -- routes, not by a UNIQUE index: rows created before the rule may contain duplicates, and
      -- creating the index would then fail at startup.
      CREATE TABLE IF NOT EXISTS clients (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        username         TEXT NOT NULL,
        streamer         TEXT NOT NULL,
        telegram_contact TEXT,
        channel_url      TEXT NOT NULL,
        instagram_url    TEXT,
        discord_url      TEXT,
        telegram_url     TEXT,
        deal_model       TEXT NOT NULL,
        type             TEXT NOT NULL,
        crypto_brands    INTEGER NOT NULL,
        payment_type     TEXT NOT NULL,
        main_geo         TEXT NOT NULL,
        other_geos       TEXT NOT NULL DEFAULT '[]',
        created_at       TEXT DEFAULT (datetime('now')),
        updated_at       TEXT DEFAULT (datetime('now'))
      );

      -- api_token is a third-party credential: only GET /api/brands/:id returns it.
      CREATE TABLE IF NOT EXISTS brands (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        brand           TEXT NOT NULL,
        base_url        TEXT NOT NULL,
        aff_platform    TEXT,
        api_token       TEXT,
        main_geos       TEXT NOT NULL,
        telegram        TEXT,
        financial_email TEXT,
        payment_type    TEXT NOT NULL,
        created_at      TEXT DEFAULT (datetime('now')),
        updated_at      TEXT DEFAULT (datetime('now'))
      );

      -- api_token is a third-party credential: only GET /api/deals/:id returns it.
      CREATE TABLE IF NOT EXISTS deals (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id         INTEGER NOT NULL REFERENCES clients(id),
        brand_id          INTEGER NOT NULL REFERENCES brands(id),
        cpa               REAL,
        rs_percent        INTEGER,
        fix_fee           REAL,
        streams_committed INTEGER,
        description       TEXT,
        base_url          TEXT,
        api_token         TEXT,
        created_at        TEXT DEFAULT (datetime('now')),
        updated_at        TEXT DEFAULT (datetime('now'))
      );

      -- api_docs_url is nullable though validateAffPlatform requires it: migrations are
      -- additive only, so a NOT NULL could not be relaxed later.
      CREATE TABLE IF NOT EXISTS aff_platforms (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        name         TEXT NOT NULL,
        api_docs_url TEXT,
        created_at   TEXT DEFAULT (datetime('now')),
        updated_at   TEXT DEFAULT (datetime('now'))
      );

      -- The business's own details: a single row, id 1, written by payment-details saves.
      CREATE TABLE IF NOT EXISTS payment_details (
        id              INTEGER PRIMARY KEY,
        crypto_currency TEXT,
        crypto_wallet   TEXT,
        crypto_network  TEXT,
        bank_company    TEXT,
        bank_iban       TEXT,
        bank_address    TEXT,
        bank_tax_id     TEXT,
        created_at      TEXT DEFAULT (datetime('now')),
        updated_at      TEXT DEFAULT (datetime('now'))
      );

      -- How a client is paid. Only the columns of the row's own type are filled in.
      -- CASCADE: deleting a client deletes these too.
      CREATE TABLE IF NOT EXISTS client_payment_methods (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        client_id  INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        type       TEXT NOT NULL,
        currency   TEXT,
        wallet     TEXT,
        network    TEXT,
        company    TEXT,
        iban       TEXT,
        address    TEXT,
        tax_id     TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_client_payment_methods_client ON client_payment_methods(client_id);

      -- A generated proforma. Everything it shows is copied here, so later edits to the brand, the
      -- streamer or the payment details never change an issued document. The deal and brand
      -- columns are nullable because Month Closure and Streamer Fees invoices may have neither,
      -- and a NOT NULL could not be relaxed later.
      CREATE TABLE IF NOT EXISTS invoices (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        source          TEXT NOT NULL,
        deal_id         INTEGER REFERENCES deals(id),
        streamer        TEXT NOT NULL,
        brand           TEXT,
        company_name    TEXT,
        company_address TEXT,
        tax_id          TEXT,
        receiver        TEXT NOT NULL,
        payment_type    TEXT NOT NULL,
        payment_details TEXT NOT NULL,
        amount          REAL NOT NULL,
        currency        TEXT NOT NULL,
        created_at      TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_invoices_deal ON invoices(deal_id);

      -- A deal's closed month. Names and figures are copied here, so later edits never change a
      -- closed month. The unique index is what makes a double close impossible.
      CREATE TABLE IF NOT EXISTS month_closures (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        deal_id    INTEGER NOT NULL REFERENCES deals(id),
        month      TEXT NOT NULL,
        streamer   TEXT NOT NULL,
        brand      TEXT NOT NULL,
        currency   TEXT NOT NULL,
        profit     REAL NOT NULL,
        correction REAL NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_month_closures_deal_month
        ON month_closures(deal_id, month);

      -- Talents' own invoice to a brand, for 10% of a Fix Fee invoice or of a closed month, for the
      -- full amount of a closed month whose revenue Talents takes, or for a brand's accumulated
      -- total. Everything it shows is copied here, like invoices. An invoice for
      -- one row has exactly one of invoice_id and month_closure_id, and the unique indexes make a
      -- double invoice impossible. An accumulated invoice has neither: its rows are in
      -- accumulated_revenue. A client_fee invoice is billed to a client, has neither source id, and
      -- stores '' in brand and the company columns, because their NOT NULL cannot be relaxed.
      CREATE TABLE IF NOT EXISTS our_invoices (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        source           TEXT NOT NULL,
        invoice_id       INTEGER REFERENCES invoices(id),
        month_closure_id INTEGER REFERENCES month_closures(id),
        month            TEXT NOT NULL,
        streamer         TEXT NOT NULL,
        brand            TEXT NOT NULL,
        company_name     TEXT NOT NULL,
        company_address  TEXT NOT NULL,
        tax_id           TEXT NOT NULL,
        payment_type     TEXT NOT NULL,
        payment_details  TEXT NOT NULL,
        amount           REAL NOT NULL,
        currency         TEXT NOT NULL,
        created_at       TEXT DEFAULT (datetime('now'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_our_invoices_invoice ON our_invoices(invoice_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_our_invoices_closure ON our_invoices(month_closure_id);

      -- A revenue row moved to Accumulated Revenue. The figures are copied here. our_invoice_id is
      -- NULL until the brand's total is invoiced. Exactly one of invoice_id and month_closure_id is
      -- set, and the unique indexes make it impossible to accumulate a row twice.
      CREATE TABLE IF NOT EXISTS accumulated_revenue (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        source           TEXT NOT NULL,
        invoice_id       INTEGER REFERENCES invoices(id),
        month_closure_id INTEGER REFERENCES month_closures(id),
        brand_id         INTEGER NOT NULL REFERENCES brands(id),
        month            TEXT NOT NULL,
        streamer         TEXT NOT NULL,
        amount           REAL NOT NULL,
        currency         TEXT NOT NULL,
        our_invoice_id   INTEGER REFERENCES our_invoices(id),
        created_at       TEXT DEFAULT (datetime('now'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_accumulated_revenue_invoice ON accumulated_revenue(invoice_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_accumulated_revenue_closure ON accumulated_revenue(month_closure_id);
      CREATE INDEX IF NOT EXISTS idx_accumulated_revenue_our_invoice ON accumulated_revenue(our_invoice_id);

      -- The tables below belong to the new Revenue and Fix Fees flow. The old flow never reads them.

      -- month_closures for the new Revenue section, so every month starts open there.
      CREATE TABLE IF NOT EXISTS revenue_closures (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        deal_id           INTEGER NOT NULL REFERENCES deals(id),
        month             TEXT NOT NULL,
        streamer          TEXT NOT NULL,
        brand             TEXT NOT NULL,
        currency          TEXT NOT NULL,
        profit            REAL NOT NULL,
        correction        REAL NOT NULL DEFAULT 0,
        revenue_recipient TEXT NOT NULL DEFAULT 'client',
        created_at        TEXT DEFAULT (datetime('now'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_revenue_closures_deal_month
        ON revenue_closures(deal_id, month);

      -- An invoice of the new flow, everything it shows copied here. kind is 'fix_fee' or
      -- 'revenue'. A grouped invoice is for an accumulated total: it has no deal_id, and no
      -- client_id either when Talents receives it. settled_by is set on a grouped invoice once its
      -- group's balance reaches 0. status is tracked in Payments.
      CREATE TABLE IF NOT EXISTS deal_invoices (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        kind            TEXT NOT NULL,
        grouped         INTEGER NOT NULL DEFAULT 0,
        deal_id         INTEGER REFERENCES deals(id),
        closure_id      INTEGER REFERENCES revenue_closures(id),
        brand_id        INTEGER NOT NULL REFERENCES brands(id),
        client_id       INTEGER REFERENCES clients(id),
        receiver        TEXT NOT NULL,
        currency        TEXT NOT NULL,
        streamer        TEXT NOT NULL,
        brand           TEXT NOT NULL,
        company_name    TEXT,
        company_address TEXT,
        tax_id          TEXT,
        month           TEXT,
        payment_type    TEXT NOT NULL,
        payment_details TEXT NOT NULL,
        amount          REAL NOT NULL,
        status          TEXT NOT NULL DEFAULT 'generated',
        settled_by      INTEGER,
        created_at      TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_deal_invoices_deal ON deal_invoices(deal_id);
      CREATE INDEX IF NOT EXISTS idx_deal_invoices_closure ON deal_invoices(closure_id);

      -- An amount moved to Accumulated Deals. client_id is always the deal's client. settled_by is
      -- the grouped invoice that brought the group's balance to 0. Not unique per deal: a raised
      -- Fix Fee may be accumulated again, and balances prevent double spending.
      CREATE TABLE IF NOT EXISTS deal_accumulations (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        kind              TEXT NOT NULL,
        deal_id           INTEGER NOT NULL REFERENCES deals(id),
        closure_id        INTEGER REFERENCES revenue_closures(id),
        brand_id          INTEGER NOT NULL,
        client_id         INTEGER NOT NULL,
        receiver          TEXT NOT NULL,
        currency          TEXT NOT NULL,
        streamer          TEXT NOT NULL,
        amount            REAL NOT NULL,
        source_created_at TEXT NOT NULL,
        settled_by        INTEGER REFERENCES deal_invoices(id),
        created_at        TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_deal_accumulations_deal ON deal_accumulations(deal_id);
      CREATE INDEX IF NOT EXISTS idx_deal_accumulations_closure ON deal_accumulations(closure_id);

      -- An invoice of Talents' 10% to a brand, everything it shows copied here. The deal invoices it
      -- covers point at it with talents_invoice_id.
      CREATE TABLE IF NOT EXISTS talents_invoices (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        brand_id        INTEGER NOT NULL REFERENCES brands(id),
        streamer        TEXT NOT NULL,
        brand           TEXT NOT NULL,
        company_name    TEXT NOT NULL,
        company_address TEXT NOT NULL,
        tax_id          TEXT NOT NULL,
        payment_type    TEXT NOT NULL,
        payment_details TEXT NOT NULL,
        client_revenue  REAL NOT NULL,
        amount          REAL NOT NULL,
        currency        TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'requested',
        created_at      TEXT DEFAULT (datetime('now'))
      );
    `)
    addUserColumns(db)
    addDealColumns(db)
    addBrandColumns(db)
    addInvoiceColumns(db)
    addOurInvoiceColumns(db)
    addClientColumns(db)
    addMonthClosureColumns(db)
    addDealInvoiceColumns(db)
  }
  return db
}
