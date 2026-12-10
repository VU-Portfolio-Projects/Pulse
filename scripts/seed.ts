// Writes today's demo data to a SQLite file you can open in any SQLite tool:
//   npm run seed            -> data/pulse.db
// The app itself never reads this file; it builds the same data in memory.
import { rmSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { openDb } from "../src/lib/db";
import { seedDatabase } from "../src/lib/seed";

const path = process.argv[2] ?? join(process.cwd(), "data", "pulse.db");
mkdirSync(dirname(path), { recursive: true });
for (const s of ["", "-wal", "-shm"]) rmSync(path + s, { force: true });
const t = Date.now();
const db = openDb(path);
seedDatabase(db, new Date());
const n = (db.prepare("SELECT COUNT(*) AS n FROM orders").get() as { n: number }).n;
db.close();
console.log(`Wrote ${n.toLocaleString("en-IN")} demo orders in ${Date.now() - t} ms to ${path}`);
