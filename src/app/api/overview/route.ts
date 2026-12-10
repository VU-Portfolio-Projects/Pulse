import { NextResponse, type NextRequest } from "next/server";
import { dailyCacheHeaders } from "@/lib/cache";
import { dataToday, getDb } from "@/lib/db";
import { overview } from "@/lib/metrics";
import { parseFilters } from "@/lib/params";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const db = getDb();
  const today = dataToday(db);
  const f = parseFilters(req.nextUrl.searchParams, today);
  const data = overview(db, f, today);
  if (!data) return NextResponse.json({ error: { code: "store_not_found", message: "That store doesn't exist." } }, { status: 404 });
  return NextResponse.json(data, { headers: dailyCacheHeaders() });
}
