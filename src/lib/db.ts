import { DatabaseSync } from "node:sqlite";
import { istDay } from "./dates";
import { seedDatabase } from "./seed";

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
CREATE INDEX IF NOT EXISTS items_product ON order_items (product_id);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  if (path !== ":memory:") db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

let shared: Db | null = null;

/**
 * The app's database: an in-memory SQLite database holding the demo stores,
 * built on first use and rebuilt when the IST day changes, so "last 7 days"
 * always ends yesterday. Nothing is ever written by a visitor, so nothing needs
 * to persist: each server process (or Vercel function instance) builds the same
 * data for the same day. Building it takes about a second.
 */
export function getDb(now: Date = new Date()): Db {
  const today = istDay(now);
  if (shared && dataToday(shared) === today) return shared;
  const db = openDb(":memory:");
  seedDatabase(db, today);
  // The previous day's database is left to the garbage collector rather than
  // closed, in case a request that started before midnight is still reading it.
  shared = db;
  return shared;
}

/** "Today" for the dashboard: the day the demo data was generated for. */
export function dataToday(db: Db): string {
  const r = db.prepare("SELECT value FROM meta WHERE key = 'today'").get() as { value: string } | undefined;
  return r?.value ?? "";
}
