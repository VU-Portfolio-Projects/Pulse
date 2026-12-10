import type { DatabaseSync } from "node:sqlite";
import { addDays, daysBetween, istDay, type Day } from "./dates";

/**
 * Generates demo stores with realistic shape: growth, weekly rhythm, a Diwali
 * rush that's mostly gift boxes, Instagram growing as a channel, repeat
 * customers, cancellations and returns.
 *
 * The result depends only on the IST calendar day, never on the hour, so every
 * server instance that builds the demo on the same day builds the same data.
 * Orders run to the end of yesterday: every view in Pulse ends yesterday
 * (today is still in progress), so today's orders would never be shown.
 */

interface ProductSeed {
  name: string;
  sku: string;
  category: string;
  rupees: number;
  stock: number;
  weight: number; // relative popularity
  giftBoost?: number; // extra demand during festive weeks
}

const KESAR: ProductSeed[] = [
  { name: "Kashmiri chilli powder, 200 g", sku: "SP-KCH-200", category: "Spices", rupees: 240, stock: 412, weight: 10 },
  { name: "Malabar black pepper, 100 g", sku: "SP-MBP-100", category: "Spices", rupees: 220, stock: 280, weight: 9 },
  { name: "Lakadong turmeric, 200 g", sku: "SP-LTU-200", category: "Spices", rupees: 260, stock: 355, weight: 9 },
  { name: "Green cardamom, 50 g", sku: "SP-GCA-050", category: "Spices", rupees: 390, stock: 64, weight: 7 },
  { name: "Kashmiri saffron, 1 g", sku: "SP-KSA-001", category: "Spices", rupees: 450, stock: 9, weight: 4, giftBoost: 1.5 },
  { name: "Garam masala, 100 g", sku: "SP-GMA-100", category: "Spice blends", rupees: 199, stock: 520, weight: 8 },
  { name: "Sambar powder, 200 g", sku: "SP-SAM-200", category: "Spice blends", rupees: 180, stock: 300, weight: 6 },
  { name: "Ceylon cinnamon, 50 g", sku: "SP-CCI-050", category: "Spices", rupees: 210, stock: 190, weight: 4 },
  { name: "Rasam powder, 200 g", sku: "SP-RAS-200", category: "Spice blends", rupees: 170, stock: 240, weight: 4 },
  { name: "Masala chai blend, 250 g", sku: "TE-MCH-250", category: "Tea", rupees: 340, stock: 230, weight: 9 },
  { name: "Nilgiri black tea, 250 g", sku: "TE-NIL-250", category: "Tea", rupees: 420, stock: 160, weight: 5 },
  { name: "Darjeeling first flush, 100 g", sku: "TE-DAR-100", category: "Tea", rupees: 690, stock: 21, weight: 3, giftBoost: 1.3 },
  { name: "Kashmiri kahwa, 100 g", sku: "TE-KAH-100", category: "Tea", rupees: 480, stock: 120, weight: 3 },
  { name: "Diwali gift box", sku: "GB-DIW-001", category: "Gift boxes", rupees: 1499, stock: 140, weight: 1, giftBoost: 14 },
  { name: "Spice starter kit", sku: "GB-SSK-001", category: "Gift boxes", rupees: 899, stock: 95, weight: 3, giftBoost: 4 },
  { name: "Chai lover's box", sku: "GB-CHA-001", category: "Gift boxes", rupees: 1199, stock: 70, weight: 2, giftBoost: 5 },
  { name: "Brass masala dabba", sku: "AC-BMD-001", category: "Kitchen", rupees: 1850, stock: 33, weight: 1.2, giftBoost: 3 },
];

const NEEL: ProductSeed[] = [
  { name: "Block-print notebook, A5", sku: "NS-NB-A5", category: "Stationery", rupees: 450, stock: 60, weight: 3 },
  { name: "Indigo gift wrap, 3 sheets", sku: "NS-GW-3", category: "Stationery", rupees: 280, stock: 120, weight: 2 },
  { name: "Hand-printed postcards, set of 6", sku: "NS-PC-6", category: "Stationery", rupees: 320, stock: 80, weight: 2 },
];

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Kochi", "Chennai", "Hyderabad", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Thiruvananthapuram", "Lucknow", "Chandigarh", "Indore", "Coimbatore"];
const FIRST = ["Aarav", "Diya", "Kavya", "Rohan", "Ananya", "Vihaan", "Meera", "Arjun", "Isha", "Kabir", "Nisha", "Rahul", "Sneha", "Aditya", "Pooja", "Siddharth", "Lakshmi", "Farhan", "Tara", "Neel", "Riya", "Varun", "Gauri", "Imran", "Anjali", "Karthik", "Zoya", "Manish", "Priya", "Joseph"];
const LAST = ["Sharma", "Iyer", "Menon", "Nair", "Gupta", "Reddy", "Khan", "Patel", "Das", "Kulkarni", "Joshi", "Bose", "Pillai", "Singh", "Mehta", "Fernandes", "Rao", "Chatterjee", "Varghese", "Shah"];

/** Small seeded PRNG (mulberry32) so the demo is the same for the same day. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(r: () => number, lambda: number): number {
  if (lambda > 30) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gaussian(r)));
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L);
  return k - 1;
}
function gaussian(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
}

/** Festive demand: ramps up over the three weeks before Diwali, then drops sharply. */
const DIWALI = ["2024-11-01", "2025-10-20", "2026-11-08"];
function festiveFactor(day: string): number {
  let f = 1;
  for (const d of DIWALI) {
    const until = daysBetween(day, d) - 1; // days until Diwali
    if (until >= 0 && until <= 21) f = Math.max(f, 1 + 1.6 * (1 - until / 21));
    if (until < 0 && until >= -3) f = Math.max(f, 1.1);
  }
  // Onam (late Aug / early Sep) matters for a Kochi brand.
  const md = day.slice(5);
  if (md >= "08-25" && md <= "09-05") f = Math.max(f, 1.1);
  return f;
}

export function seedDatabase(db: DatabaseSync, when: Date | Day) {
  const today = typeof when === "string" ? when : istDay(when);
  let id = 0;
  const nextId = (p: string) => `${p}_${(++id).toString(36)}`;

  const insStore = db.prepare("INSERT INTO stores (id, name, tagline, opened_on) VALUES (?,?,?,?)");
  const insProduct = db.prepare("INSERT INTO products (id, store_id, name, sku, category, price_paise, stock) VALUES (?,?,?,?,?,?,?)");
  const insCustomer = db.prepare("INSERT INTO customers (id, store_id, name, city, first_order_day) VALUES (?,?,?,?,?)");
  const insOrder = db.prepare(
    "INSERT INTO orders (id, store_id, number, placed_at, placed_day, customer_id, channel, status, subtotal_paise, discount_paise, shipping_paise, total_paise, is_repeat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
  );
  const insItem = db.prepare("INSERT INTO order_items (order_id, product_id, qty, unit_price_paise) VALUES (?,?,?,?)");

  db.exec("BEGIN");
  try {
    const stores = [
      { id: "kesar", name: "Kesar & Co.", tagline: "Single-origin spices and teas from Kochi", openedDaysAgo: 800, products: KESAR, start: 9, end: 48 },
      { id: "neel", name: "Neel Studio", tagline: "Hand block-printed stationery, Jaipur", openedDaysAgo: 4, products: NEEL, start: 0.8, end: 0.8 },
    ];
    for (const [storeIndex, s] of stores.entries()) {
      // One random stream per store, so one store's history never shifts another's.
      const r = rng(Number(today.replaceAll("-", "")) * 7 + storeIndex);
      const opened = addDays(today, -s.openedDaysAgo);
      insStore.run(s.id, s.name, s.tagline, opened);
      const products = s.products.map((p) => {
        const pid = nextId("p");
        insProduct.run(pid, s.id, p.name, p.sku, p.category, p.rupees * 100, p.stock);
        return { ...p, id: pid };
      });
      const customers: Array<{ id: string }> = [];
      let number = 1000;
      const days = s.openedDaysAgo;
      // Up to yesterday: i = days would be today.
      for (let i = 0; i < days; i++) {
        const day = addDays(opened, i);
        const progress = days ? i / days : 1;
        const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
        const weekly = [1.25, 0.9, 0.92, 0.95, 1.0, 1.05, 1.2][dow]!;
        const festive = festiveFactor(day);
        const lambda = (s.start + (s.end - s.start) * Math.pow(progress, 1.15)) * weekly * festive;
        const count = poisson(r, lambda);
        // Times are drawn first and sorted, so order numbers increase through the day.
        const minutes = Array.from({ length: count }, () => Math.floor((0.3 + r() * 0.68) * 24 * 60)).sort((a, b) => a - b);
        for (let k = 0; k < count; k++) {
          // Repeat customers become more common as the store matures.
          const repeat = customers.length > 20 && r() < 0.18 + 0.2 * progress;
          let customerId: string;
          if (repeat) {
            customerId = customers[Math.floor(Math.pow(r(), 0.7) * customers.length)]!.id;
          } else {
            customerId = nextId("c");
            insCustomer.run(customerId, s.id, `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`, CITIES[Math.floor(r() * CITIES.length)]!, day);
            customers.push({ id: customerId });
          }
          // Channel mix shifts towards Instagram over time.
          const cr = r();
          const ig = 0.12 + 0.22 * progress;
          const channel = cr < 0.46 - ig / 2 ? "website" : cr < 0.46 + ig / 2 ? "instagram" : cr < 0.78 ? "marketplace" : "whatsapp";

          const nLines = 1 + (r() < 0.45 ? 1 : 0) + (r() < 0.15 ? 1 : 0);
          const chosen = new Map<string, { p: (typeof products)[number]; qty: number }>();
          for (let l = 0; l < nLines; l++) {
            const weights = products.map((p) => p.weight * (festive > 1.2 && p.giftBoost ? p.giftBoost * (festive - 1) + 1 : 1));
            let x = r() * weights.reduce((a, b) => a + b, 0);
            let p = products[0]!;
            for (let j = 0; j < products.length; j++) {
              x -= weights[j]!;
              if (x <= 0) {
                p = products[j]!;
                break;
              }
            }
            const prev = chosen.get(p.id);
            chosen.set(p.id, { p, qty: (prev?.qty ?? 0) + (r() < 0.2 ? 2 : 1) });
          }
          const subtotal = [...chosen.values()].reduce((a, c) => a + c.p.rupees * 100 * c.qty, 0);
          const discount = r() < 0.2 ? Math.round(subtotal * 0.1) : 0;
          const shipping = subtotal - discount < 49_900 ? 6_000 : 0;
          const total = subtotal - discount + shipping;

          const age = daysBetween(day, today) - 1;
          const sr = r();
          const status =
            sr < 0.045 ? "cancelled" : age <= 1 ? "processing" : age <= 5 ? (sr < 0.5 ? "shipped" : "delivered") : sr < 0.075 ? "returned" : "delivered";

          const minute = minutes[k]!;
          const placedAt = new Date(Date.parse(`${day}T00:00:00Z`) - 5.5 * 3_600_000 + minute * 60_000).toISOString();
          const oid = nextId("o");
          insOrder.run(oid, s.id, ++number, placedAt, day, customerId, channel, status, subtotal, discount, shipping, total, repeat ? 1 : 0);
          for (const c of chosen.values()) insItem.run(oid, c.p.id, c.qty, c.p.rupees * 100);
        }
      }
    }
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('today', ?)").run(today);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
