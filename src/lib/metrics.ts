import type { Db } from "./db";
import { addDays, daysBetween, eachDay, previousPeriod, type Day } from "./dates";

/**
 * Metric definitions, in one place, so every number on the dashboard agrees:
 *
 * - Net revenue: order totals (after discounts, including shipping) for orders
 *   that weren't cancelled or returned.
 * - Orders: orders that weren't cancelled. Returned orders count — they were
 *   real orders — but their revenue doesn't.
 * - Average order value: net revenue ÷ orders that weren't cancelled or returned.
 * - Returning customers: share of orders placed by someone who had ordered before.
 * - Return rate: returned ÷ (delivered + returned). Orders still in transit
 *   aren't counted either way yet.
 */

export const CHANNELS = ["website", "instagram", "marketplace", "whatsapp"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABEL: Record<Channel, string> = {
  website: "Own website",
  instagram: "Instagram",
  marketplace: "Marketplaces",
  whatsapp: "WhatsApp",
};

export interface Filter {
  storeId: string;
  from: Day;
  to: Day;
  channel?: Channel | null;
}

export interface Kpis {
  netRevenuePaise: number;
  orders: number;
  aovPaise: number | null;
  returningShare: number | null;
  returnRate: number | null;
}

function where(f: Filter, alias = "o") {
  const parts = [`${alias}.store_id = ?`, `${alias}.placed_day BETWEEN ? AND ?`];
  const args: (string | number)[] = [f.storeId, f.from, f.to];
  if (f.channel) {
    parts.push(`${alias}.channel = ?`);
    args.push(f.channel);
  }
  return { sql: parts.join(" AND "), args };
}

export function kpis(db: Db, f: Filter): Kpis {
  const w = where(f);
  const r = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','returned') THEN total_paise END), 0) AS revenue,
         COUNT(CASE WHEN status <> 'cancelled' THEN 1 END) AS orders,
         COUNT(CASE WHEN status NOT IN ('cancelled','returned') THEN 1 END) AS kept,
         COUNT(CASE WHEN status <> 'cancelled' AND is_repeat = 1 THEN 1 END) AS repeat_orders,
         COUNT(CASE WHEN status = 'returned' THEN 1 END) AS returned,
         COUNT(CASE WHEN status = 'delivered' THEN 1 END) AS delivered
       FROM orders o WHERE ${w.sql}`,
    )
    .get(...w.args) as Record<string, number>;
  return {
    netRevenuePaise: r.revenue!,
    orders: r.orders!,
    aovPaise: r.kept ? Math.round(r.revenue! / r.kept) : null,
    returningShare: r.orders ? r.repeat_orders! / r.orders : null,
    returnRate: r.delivered! + r.returned! >= 20 ? r.returned! / (r.delivered! + r.returned!) : null,
  };
}

/** Relative change, or null when there's no meaningful base to compare with. */
export function change(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return (current - previous) / previous;
}

export interface SeriesPoint {
  start: Day;
  end: Day;
  revenuePaise: number;
  orders: number;
  /** Set when a weekly bucket covers fewer than 7 days. */
  partialDays?: number;
}

/**
 * Revenue over time, bucketed by day for ranges up to 92 days and by 7-day
 * block beyond that, so a year is 52 readable points rather than 364 jagged ones.
 */
export function series(db: Db, f: Filter): { bucket: "day" | "week"; points: SeriesPoint[] } {
  const w = where(f);
  const rows = db
    .prepare(
      `SELECT placed_day AS d,
              COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','returned') THEN total_paise END), 0) AS revenue,
              COUNT(CASE WHEN status <> 'cancelled' THEN 1 END) AS orders
         FROM orders o WHERE ${w.sql} GROUP BY placed_day`,
    )
    .all(...w.args) as Array<{ d: string; revenue: number; orders: number }>;
  const byDay = new Map(rows.map((r) => [r.d, r]));
  const days = eachDay(f.from, f.to);
  if (days.length <= 92) {
    return { bucket: "day", points: days.map((d) => ({ start: d, end: d, revenuePaise: byDay.get(d)?.revenue ?? 0, orders: byDay.get(d)?.orders ?? 0 })) };
  }
  // 7-day blocks counted back from the last day, so every point is a full week
  // (only a custom range can leave a shorter block at the start, marked partial).
  const points: SeriesPoint[] = [];
  for (let end = days.length - 1; end >= 0; end -= 7) {
    const start = Math.max(0, end - 6);
    const slice = days.slice(start, end + 1);
    points.unshift({
      start: slice[0]!,
      end: slice[slice.length - 1]!,
      revenuePaise: slice.reduce((a, d) => a + (byDay.get(d)?.revenue ?? 0), 0),
      orders: slice.reduce((a, d) => a + (byDay.get(d)?.orders ?? 0), 0),
      ...(slice.length < 7 ? { partialDays: slice.length } : {}),
    });
  }
  return { bucket: "week", points };
}

export function byChannel(db: Db, f: Filter) {
  const run = (from: Day, to: Day) => {
    const w = where({ ...f, from, to, channel: null });
    const rows = db
      .prepare(
        `SELECT channel, COALESCE(SUM(CASE WHEN status NOT IN ('cancelled','returned') THEN total_paise END), 0) AS revenue,
                COUNT(CASE WHEN status <> 'cancelled' THEN 1 END) AS orders
           FROM orders o WHERE ${w.sql} GROUP BY channel`,
      )
      .all(...w.args) as Array<{ channel: Channel; revenue: number; orders: number }>;
    return new Map(rows.map((r) => [r.channel, r]));
  };
  const prev = previousPeriod(f.from, f.to);
  const now = run(f.from, f.to);
  const before = run(prev.from, prev.to);
  const total = [...now.values()].reduce((a, r) => a + r.revenue, 0);
  return CHANNELS.map((c) => ({
    channel: c,
    label: CHANNEL_LABEL[c],
    revenuePaise: now.get(c)?.revenue ?? 0,
    orders: now.get(c)?.orders ?? 0,
    share: total ? (now.get(c)?.revenue ?? 0) / total : 0,
    previousRevenuePaise: before.get(c)?.revenue ?? 0,
  }));
}

export function topProducts(db: Db, f: Filter, limit = 8) {
  const w = where(f);
  const days = daysBetween(f.from, f.to);
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.category, p.stock, p.price_paise AS price,
              SUM(i.qty) AS units, SUM(i.qty * i.unit_price_paise) AS revenue
         FROM order_items i JOIN orders o ON o.id = i.order_id JOIN products p ON p.id = i.product_id
        WHERE ${w.sql} AND o.status NOT IN ('cancelled','returned')
        GROUP BY p.id ORDER BY revenue DESC LIMIT ?`,
    )
    .all(...w.args, limit) as Array<{ id: string; name: string; sku: string; category: string; stock: number; price: number; units: number; revenue: number }>;
  const total = rows.reduce((a, r) => a + r.revenue, 0);
  return rows.map((r) => {
    const perDay = r.units / days;
    return {
      id: r.id,
      name: r.name,
      sku: r.sku,
      category: r.category,
      units: r.units,
      revenuePaise: r.revenue,
      share: total ? r.revenue / total : 0,
      stock: r.stock,
      // At this range's selling rate, how long the current stock lasts.
      daysOfStock: perDay > 0 ? Math.floor(r.stock / perDay) : null,
    };
  });
}

/**
 * Things worth a look, worded as actions. Stock runs out within two weeks at
 * the last 30 days' pace; returns well above the store's usual rate.
 */
export function attention(db: Db, storeId: string, today: Day) {
  const items: Array<{ kind: "stock" | "returns" | "processing"; severity: "warning" | "critical"; title: string; detail: string }> = [];
  const to = addDays(today, -1);
  const from = addDays(to, -29);
  const stock = db
    .prepare(
      `SELECT p.name, p.stock, COALESCE(SUM(CASE WHEN o.status NOT IN ('cancelled','returned') THEN i.qty END), 0) AS units
         FROM products p
         LEFT JOIN order_items i ON i.product_id = p.id
         LEFT JOIN orders o ON o.id = i.order_id AND o.placed_day BETWEEN ? AND ?
        WHERE p.store_id = ? GROUP BY p.id`,
    )
    .all(from, to, storeId) as Array<{ name: string; stock: number; units: number }>;
  for (const p of stock) {
    const perDay = p.units / 30;
    if (perDay <= 0) continue;
    const left = p.stock / perDay;
    if (left < 14) {
      items.push({
        kind: "stock",
        severity: left < 5 ? "critical" : "warning",
        title: `${p.name}: about ${Math.max(0, Math.floor(left))} day${Math.floor(left) === 1 ? "" : "s"} of stock left`,
        detail: `${p.stock} in stock, selling about ${perDay < 1 ? perDay.toFixed(1) : Math.round(perDay)} a day.`,
      });
    }
  }
  const waiting = db
    .prepare("SELECT COUNT(*) AS n FROM orders WHERE store_id = ? AND status = 'processing' AND placed_day <= ?")
    .get(storeId, addDays(today, -2)) as { n: number };
  if (waiting.n > 0) {
    items.push({ kind: "processing", severity: "warning", title: `${waiting.n} order${waiting.n > 1 ? "s" : ""} not shipped after 2 days`, detail: "Customers usually expect dispatch within 48 hours." });
  }
  const ret = (a: Day, b: Day) =>
    db
      .prepare("SELECT COUNT(CASE WHEN status='returned' THEN 1 END) AS r, COUNT(CASE WHEN status IN ('returned','delivered') THEN 1 END) AS n FROM orders WHERE store_id = ? AND placed_day BETWEEN ? AND ?")
      .get(storeId, a, b) as { r: number; n: number };
  const recent = ret(from, to);
  const usual = ret(addDays(from, -180), addDays(from, -1));
  if (recent.n >= 50 && usual.n >= 100) {
    const now = recent.r / recent.n;
    const base = usual.r / usual.n;
    if (now > base * 1.5 && now - base > 0.02) {
      items.push({ kind: "returns", severity: "warning", title: `Returns are up: ${(now * 100).toFixed(1)}% in the last 30 days`, detail: `Usually about ${(base * 100).toFixed(1)}%.` });
    }
  }
  return items.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1));
}

export interface Store {
  id: string;
  name: string;
  tagline: string;
  openedOn: string;
}

export function listStores(db: Db): Store[] {
  return db.prepare("SELECT id, name, tagline, opened_on AS openedOn FROM stores ORDER BY opened_on").all().map((r) => ({ ...r }) as unknown as Store);
}

export function overview(db: Db, filter: Filter, today: Day) {
  const opened = (db.prepare("SELECT opened_on AS o FROM stores WHERE id = ?").get(filter.storeId) as { o: string } | undefined)?.o;
  // Days before the store existed aren't "no sales", they're nothing; start the range at opening.
  const f = opened && opened > filter.from && opened <= filter.to ? { ...filter, from: opened } : filter;
  const prev = previousPeriod(f.from, f.to);
  const current = kpis(db, f);
  const previous = kpis(db, { ...f, ...prev });
  const store = db.prepare("SELECT id, name, tagline, opened_on AS openedOn FROM stores WHERE id = ?").get(f.storeId) as
    | { id: string; name: string; tagline: string; openedOn: string }
    | undefined;
  if (!store) return null;
  // node:sqlite rows have a null prototype, and React passes only plain objects to client components.
  const storePlain: Store = { ...store };
  const s = series(db, f);
  const ps = series(db, { ...f, ...prev });
  return {
    store: storePlain,
    range: { ...f, days: daysBetween(f.from, f.to), clippedToOpening: f !== filter },
    previousRange: prev,
    // Comparison is only fair if the store was open for the whole previous period.
    comparable: store.openedOn <= prev.from,
    kpis: {
      current,
      previous,
      change: {
        netRevenue: change(current.netRevenuePaise, previous.netRevenuePaise),
        orders: change(current.orders, previous.orders),
        aov: change(current.aovPaise, previous.aovPaise),
        returningShare: current.returningShare != null && previous.returningShare != null ? current.returningShare - previous.returningShare : null,
        returnRate: current.returnRate != null && previous.returnRate != null ? current.returnRate - previous.returnRate : null,
      },
    },
    series: { bucket: s.bucket, current: s.points, previous: ps.points },
    channels: byChannel(db, f),
    topProducts: topProducts(db, f),
    attention: attention(db, f.storeId, today),
    today,
  };
}

export type Overview = NonNullable<ReturnType<typeof overview>>;

export const STATUSES = ["processing", "shipped", "delivered", "cancelled", "returned"] as const;
export type Status = (typeof STATUSES)[number];

export interface OrderRow {
  id: string;
  number: number;
  placedAt: string;
  channel: Channel;
  status: Status;
  totalPaise: number;
  isRepeat: number;
  customer: string;
  city: string;
  items: number;
}
export type OrdersPage = ReturnType<typeof orders>;

export function orders(db: Db, f: Filter & { status?: Status | null; q?: string | null; page: number; pageSize?: number }) {
  const pageSize = f.pageSize ?? 15;
  const w = where(f);
  const parts = [w.sql];
  const args = [...w.args];
  if (f.status) {
    parts.push("o.status = ?");
    args.push(f.status);
  }
  if (f.q?.trim()) {
    const q = f.q.trim().replace(/^#/, "");
    parts.push("(CAST(o.number AS TEXT) LIKE ? OR c.name LIKE ? OR c.city LIKE ?)");
    args.push(`${q}%`, `%${q}%`, `${q}%`);
  }
  const sql = parts.join(" AND ");
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM orders o JOIN customers c ON c.id = o.customer_id WHERE ${sql}`).get(...args) as { n: number }).n;
  const rows = db
    .prepare(
      `SELECT o.id, o.number, o.placed_at AS placedAt, o.channel, o.status, o.total_paise AS totalPaise, o.is_repeat AS isRepeat,
              c.name AS customer, c.city,
              (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS items
         FROM orders o JOIN customers c ON c.id = o.customer_id
        WHERE ${sql} ORDER BY o.placed_at DESC, o.number DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, pageSize, (f.page - 1) * pageSize);
  return { total, page: f.page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)), rows: rows.map((r) => ({ ...r }) as unknown as OrderRow) };
}
