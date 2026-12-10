import Link from "next/link";
import { Dashboard } from "@/components/Dashboard";
import { dataToday, getDb } from "@/lib/db";
import { listStores, orders, overview } from "@/lib/metrics";
import { parseFilters } from "@/lib/params";

// Rendered on the server for every request: the first paint already carries the
// briefing sentence and every number, with no loading skeleton.
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const raw = await searchParams;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string") q.set(k, v);

  const db = getDb();
  const today = dataToday(db);
  const f = parseFilters(q, today);
  const stores = listStores(db);
  const data = overview(db, f, today);

  if (!data) {
    return (
      <main id="main" className="shell missing">
        <h1>That store doesn&apos;t exist</h1>
        <p>The link may be out of date. The demo has {stores.map((s) => s.name).join(" and ")}.</p>
        <Link className="btn" href="/">
          Open {stores[0]?.name ?? "the dashboard"}
        </Link>
      </main>
    );
  }

  return <Dashboard stores={stores} overview={data} orders={orders(db, f)} />;
}
