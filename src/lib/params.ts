import { z } from "zod";
import { PRESETS, presetRange, type Preset } from "./dates";
import { CHANNELS, STATUSES } from "./metrics";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Reads the dashboard's filters from a URL query, filling in safe defaults. */
export function parseFilters(q: URLSearchParams, today: string) {
  const preset = (q.get("range") ?? "30d") as Preset | "custom";
  let from: string;
  let to: string;
  if (preset === "custom" && day.safeParse(q.get("from")).success && day.safeParse(q.get("to")).success) {
    from = q.get("from")!;
    to = q.get("to")!;
    if (from > to) [from, to] = [to, from];
    if (to >= today) to = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  } else {
    ({ from, to } = presetRange(preset in PRESETS ? (preset as Preset) : "30d", today));
  }
  const channel = z.enum(CHANNELS).safeParse(q.get("channel"));
  const status = z.enum(STATUSES).safeParse(q.get("status"));
  const page = Math.max(1, Math.min(10_000, Number(q.get("page")) || 1));
  return {
    storeId: q.get("store") ?? "kesar",
    from,
    to,
    channel: channel.success ? channel.data : null,
    status: status.success ? status.data : null,
    q: (q.get("q") ?? "").slice(0, 60) || null,
    page,
  };
}
