import { createRequire } from "node:module";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { istDay } from "./dates";
import { seedDatabase } from "./seed";

// required (not imported) so bundlers keep the "node:" prefix.
const sqlite = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

export type Db = DatabaseSync;

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  opened_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  category TEXT NOT NULL,
  price_paise INTEGER NOT NULL,
  stock INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  first_order_day TEXT
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL REFERENCES stores(id),
  number INTEGER NOT NULL,
  placed_at TEXT NOT NULL,          -- UTC ISO timestamp
  placed_day TEXT NOT NULL,         -- IST calendar day, YYYY-MM-DD
  customer_id TEXT NOT NULL REFERENCES customers(id),
  channel TEXT NOT NULL CHECK (channel IN ('website','instagram','whatsapp','marketplace')),
  status TEXT NOT NULL CHECK (status IN ('processing','shipped','delivered','cancelled','returned')),
  subtotal_paise INTEGER NOT NULL,
  discount_paise INTEGER NOT NULL,
  shipping_paise INTEGER NOT NULL,
  total_paise INTEGER NOT NULL,
  is_repeat INTEGER NOT NULL        -- 1 if the customer had ordered before
);
CREATE INDEX IF NOT EXISTS orders_store_day ON orders (store_id, placed_day);
CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL,
  unit_price_paise INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS items_order ON order_items (order_id);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openDb(path: string): Db {
  const db = new sqlite.DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

let shared: Db | null = null;

/**
 * The app's database. Created and seeded with demo stores on first use, so
 * `npm run dev` works with no setup.
 */
export function getDb(): Db {
  if (shared) return shared;
  const path = process.env.PULSE_DB ?? join(process.cwd(), "data", "pulse.db");
  const fresh = !existsSync(path);
  if (fresh && path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  shared = openDb(path);
  // Demo data is generated relative to today. If it's from an earlier day, regenerate it
  // so "last 7 days" always has data.
  const stale = dataToday(shared) !== istDay(new Date());
  if (!shared.prepare("SELECT 1 FROM stores LIMIT 1").get() || (stale && process.env.PULSE_KEEP_DATA !== "true")) {
    shared.exec("DELETE FROM order_items; DELETE FROM orders; DELETE FROM customers; DELETE FROM products; DELETE FROM stores; DELETE FROM meta;");
    seedDatabase(shared, new Date());
  }
  return shared;
}

/** "Today" for the dashboard: the day the demo data was generated up to. */
export function dataToday(db: Db): string {
  const r = db.prepare("SELECT value FROM meta WHERE key = 'today'").get() as { value: string } | undefined;
  return r?.value ?? "";
}
