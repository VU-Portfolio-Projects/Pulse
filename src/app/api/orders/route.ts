import { NextResponse, type NextRequest } from "next/server";
import { dailyCacheHeaders } from "@/lib/cache";
import { dataToday, getDb } from "@/lib/db";
import { orders } from "@/lib/metrics";
import { parseFilters } from "@/lib/params";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const db = getDb();
  const f = parseFilters(req.nextUrl.searchParams, dataToday(db));
  return NextResponse.json(orders(db, f), { headers: dailyCacheHeaders() });
}
