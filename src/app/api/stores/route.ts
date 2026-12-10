import { NextResponse } from "next/server";
import { dailyCacheHeaders } from "@/lib/cache";
import { dataToday, getDb } from "@/lib/db";
import { listStores } from "@/lib/metrics";

export const dynamic = "force-dynamic";

export function GET() {
  const db = getDb();
  return NextResponse.json({ stores: listStores(db), today: dataToday(db) }, { headers: dailyCacheHeaders() });
}
