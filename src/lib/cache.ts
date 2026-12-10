import { addDays, istDay } from "./dates";

/**
 * Seconds until the next IST midnight, when the demo data rolls over to a new
 * day. Responses are identical for everyone until then, so a CDN may keep them
 * that long (and no longer).
 */
export function secondsUntilIstMidnight(now: Date = new Date()): number {
  const tomorrow = addDays(istDay(now), 1);
  const midnightUtc = Date.parse(`${tomorrow}T00:00:00Z`) - 5.5 * 3_600_000;
  return Math.max(1, Math.floor((midnightUtc - now.getTime()) / 1000));
}

export function dailyCacheHeaders(now: Date = new Date()): Record<string, string> {
  return { "Cache-Control": `public, max-age=0, s-maxage=${secondsUntilIstMidnight(now)}` };
}
