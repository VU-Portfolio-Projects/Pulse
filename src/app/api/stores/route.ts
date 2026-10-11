import { NextResponse } from "next/server";
import { dataToday, getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export function GET() {
  const db = getDb();
  const stores = db.prepare("SELECT id, name, tagline, opened_on AS openedOn FROM stores ORDER BY opened_on").all();
  return NextResponse.json({ stores, today: dataToday(db) });
}
