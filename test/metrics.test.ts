import { beforeAll, describe, expect, it } from "vitest";
import { addDays, daysBetween, istDay, presetRange, previousPeriod } from "@/lib/dates";
import { openDb, type Db } from "@/lib/db";
import { changeWords, inrCompact, niceTicks } from "@/lib/format";
import { CHANNELS, kpis, orders, overview, series } from "@/lib/metrics";
import { parseFilters } from "@/lib/params";
import { seedDatabase } from "@/lib/seed";

const NOW = new Date("2026-10-08T06:30:00Z"); // 12:00 IST
const TODAY = istDay(NOW);
let db: Db;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, NOW);
});

describe("dates", () => {
  it("counts days in India Standard Time", () => {
    expect(istDay(new Date("2026-10-07T19:00:00Z"))).toBe("2026-10-08"); // 00:30 IST
    expect(istDay(new Date("2026-10-07T18:00:00Z"))).toBe("2026-10-07"); // 23:30 IST
  });
  it("presets end yesterday and compare with an equal period before", () => {
    const r = presetRange("30d", TODAY);
    expect(r).toEqual({ from: "2026-09-08", to: "2026-10-07" });
    const p = previousPeriod(r.from, r.to);
    expect(daysBetween(p.from, p.to)).toBe(30);
    expect(addDays(p.to, 1)).toBe(r.from);
  });
  it("never lets a custom range include today", () => {
    const f = parseFilters(new URLSearchParams("range=custom&from=2026-10-10&to=2026-09-01"), TODAY);
    expect(f.from).toBe("2026-09-01");
    expect(f.to).toBe("2026-10-07");
  });
  it("falls back to safe defaults for junk input", () => {
    const f = parseFilters(new URLSearchParams("range=forever&channel=telegram&status=lost&page=-4"), TODAY);
    expect(f).toMatchObject({ channel: null, status: null, page: 1, ...presetRange("30d", TODAY) });
  });
});

describe("metrics agree with each other", () => {
  const f = () => ({ storeId: "kesar", ...presetRange("90d", TODAY) });

  it("the revenue chart adds up to the headline number", () => {
    const k = kpis(db, f());
    const s = series(db, f());
    expect(s.points.reduce((a, p) => a + p.revenuePaise, 0)).toBe(k.netRevenuePaise);
    expect(s.points.reduce((a, p) => a + p.orders, 0)).toBe(k.orders);
    expect(s.points).toHaveLength(90);
  });

  it("channels add up to the total, and filtering by channel matches its slice", () => {
    const o = overview(db, f(), TODAY)!;
    expect(o.channels.reduce((a, c) => a + c.revenuePaise, 0)).toBe(o.kpis.current.netRevenuePaise);
    for (const c of CHANNELS) {
      expect(kpis(db, { ...f(), channel: c }).netRevenuePaise).toBe(o.channels.find((x) => x.channel === c)!.revenuePaise);
    }
  });

  it("the orders list counts what the Orders tile counts", () => {
    const all = orders(db, { ...f(), page: 1 }).total;
    const cancelled = orders(db, { ...f(), status: "cancelled", page: 1 }).total;
    expect(all - cancelled).toBe(kpis(db, f()).orders);
  });

  it("long ranges are grouped by week without losing anything", () => {
    const year = { storeId: "kesar", ...presetRange("12m", TODAY) };
    const s = series(db, year);
    expect(s.bucket).toBe("week");
    expect(s.points).toHaveLength(52);
    expect(s.points.every((p) => !p.partialDays)).toBe(true);
    expect(s.points.reduce((a, p) => a + p.revenuePaise, 0)).toBe(kpis(db, year).netRevenuePaise);
    expect(s.points[0]!.start).toBe(year.from);
    expect(s.points.at(-1)!.end).toBe(year.to);
  });

  it("the Diwali rush shows up in last year's data", () => {
    const festive = kpis(db, { storeId: "kesar", from: "2025-10-06", to: "2025-10-19" });
    const before = kpis(db, { storeId: "kesar", from: "2025-09-08", to: "2025-09-21" });
    expect(festive.netRevenuePaise).toBeGreaterThan(before.netRevenuePaise * 1.3);
  });

  it("a brand-new store isn't compared with a period it wasn't open for", () => {
    const o = overview(db, { storeId: "neel", ...presetRange("7d", TODAY) }, TODAY)!;
    expect(o.comparable).toBe(false);
    expect(o.kpis.current.returnRate).toBeNull(); // too few deliveries to say
  });

  it("flags products about to run out", () => {
    const o = overview(db, f(), TODAY)!;
    expect(o.attention.some((a) => a.kind === "stock" && a.title.startsWith("Kashmiri saffron"))).toBe(true);
  });
});

describe("orders list", () => {
  it("paginates, filters and searches", () => {
    const f = { storeId: "kesar", ...presetRange("30d", TODAY) };
    const all = orders(db, { ...f, page: 1 });
    expect(all.rows).toHaveLength(15);
    const returned = orders(db, { ...f, status: "returned", page: 1 });
    expect(returned.total).toBeLessThan(all.total);
    expect(returned.rows.every((r) => (r as { status: string }).status === "returned")).toBe(true);
    const first = all.rows[0] as { number: number };
    expect(orders(db, { ...f, q: `#${first.number}`, page: 1 }).rows[0]).toMatchObject({ number: first.number });
  });
});

describe("formatting", () => {
  it("uses lakh and crore", () => {
    expect(inrCompact(97_985_800)).toBe("₹9.8L");
    expect(inrCompact(1_23_45_67_800)).toBe("₹1.23Cr");
    expect(inrCompact(54_000_00)).toBe("₹54,000");
  });
  it("says direction in words", () => {
    expect(changeWords(0.123)).toBe("up 12%");
    expect(changeWords(-0.034)).toBe("down 3.4%");
    expect(changeWords(0.001)).toBe("about the same");
    expect(changeWords(null)).toBe("no comparison");
  });
  it("picks round axis ticks", () => {
    expect(niceTicks(57_000_00)).toEqual([0, 2_000_000, 4_000_000, 6_000_000]);
  });
});
