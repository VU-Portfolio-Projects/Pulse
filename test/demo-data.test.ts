import { describe, expect, it } from "vitest";
import { briefingText } from "@/lib/briefing";
import { secondsUntilIstMidnight } from "@/lib/cache";
import { presetRange } from "@/lib/dates";
import { dataToday, getDb, openDb } from "@/lib/db";
import { changeWords } from "@/lib/format";
import { listStores, orders, overview } from "@/lib/metrics";
import { seedDatabase } from "@/lib/seed";

const fingerprint = (when: Date) => {
  const db = openDb(":memory:");
  seedDatabase(db, when);
  return db.prepare("SELECT store_id, COUNT(*) AS n, SUM(total_paise) AS sum, MAX(placed_day) AS last FROM orders GROUP BY store_id ORDER BY store_id").all();
};

describe("demo data without a database server", () => {
  it("is the same all day, whichever hour a server instance builds it", () => {
    // 00:10 IST and 23:50 IST on 8 Oct 2026.
    expect(fingerprint(new Date("2026-10-07T18:40:00Z"))).toEqual(fingerprint(new Date("2026-10-08T18:20:00Z")));
  });

  it("runs to the end of yesterday, since every view ends yesterday", () => {
    const rows = fingerprint(new Date("2026-10-08T06:30:00Z")) as Array<{ last: string }>;
    expect(rows.every((r) => r.last === "2026-10-07")).toBe(true);
  });

  it("is rebuilt when the IST day changes, and only then", () => {
    const evening = getDb(new Date("2026-10-08T18:00:00Z")); // 23:30 IST, 8 Oct
    expect(dataToday(evening)).toBe("2026-10-08");
    expect(getDb(new Date("2026-10-08T18:20:00Z"))).toBe(evening); // 23:50 IST, same day
    const morning = getDb(new Date("2026-10-08T18:40:00Z")); // 00:10 IST, 9 Oct
    expect(morning).not.toBe(evening);
    expect(dataToday(morning)).toBe("2026-10-09");
  });

  it("lets a CDN keep a response until IST midnight and no longer", () => {
    expect(secondsUntilIstMidnight(new Date("2026-10-08T18:00:00Z"))).toBe(30 * 60); // 23:30 IST
    expect(secondsUntilIstMidnight(new Date("2026-10-08T18:30:00Z"))).toBe(24 * 3600); // 00:00 IST
  });
});

describe("briefing", () => {
  it("leads with the amount and names the bigger driver", () => {
    const db = openDb(":memory:");
    seedDatabase(db, "2026-10-08");
    const o = overview(db, { storeId: "kesar", ...presetRange("30d", "2026-10-08") }, "2026-10-08")!;
    const b = briefingText(o, null);
    expect(b.headline).toMatch(/^in net revenue over the last 30 days, ((up|down) [\d.]+%|about the same)\.$/);
    expect(b.detail).toMatch(/^Compared with 9 Aug – 7 Sept 2026/);
    expect(briefingText(o, "instagram").headline).toContain("on Instagram");
  });

  it("reads large rises as multiples", () => {
    expect(changeWords(10)).toBe("up 11×");
    expect(changeWords(9)).toBe("up 10×");
    expect(changeWords(8.5)).toBe("up 850%");
  });
});

describe("data handed to the page", () => {
  it("is made of plain objects, which React can pass to client components", () => {
    const db = openDb(":memory:");
    seedDatabase(db, "2026-10-08");
    const f = { storeId: "kesar", ...presetRange("30d", "2026-10-08") };
    const plain = (x: object) => Object.getPrototypeOf(x) === Object.prototype;
    expect(plain(overview(db, f, "2026-10-08")!.store)).toBe(true);
    expect(listStores(db).every(plain)).toBe(true);
    expect(orders(db, { ...f, page: 1 }).rows.every(plain)).toBe(true);
  });
});
