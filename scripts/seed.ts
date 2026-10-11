// Regenerates the demo database: npm run seed
import { rmSync } from "node:fs";
import { join } from "node:path";
import { openDb } from "../src/lib/db";
import { seedDatabase } from "../src/lib/seed";

const path = process.env.PULSE_DB ?? join(process.cwd(), "data", "pulse.db");
for (const s of ["", "-wal", "-shm"]) rmSync(path + s, { force: true });
const t = Date.now();
const db = openDb(path);
seedDatabase(db, new Date());
const n = (db.prepare("SELECT COUNT(*) AS n FROM orders").get() as { n: number }).n;
console.log(`Seeded ${n.toLocaleString("en-IN")} orders in ${Date.now() - t} ms → ${path}`);
