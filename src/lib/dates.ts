/**
 * All reporting happens in India Standard Time. A "day" is an IST calendar
 * day written as YYYY-MM-DD: an order at 1:00 am IST on 8 October counts on
 * 8 October, even though it's still 7 October in UTC.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export type Day = string; // YYYY-MM-DD

export function istDay(d: Date): Day {
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(day: Day, n: number): Day {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Inclusive number of days from `from` to `to`. */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

export function eachDay(from: Day, to: Day): Day[] {
  const out: Day[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The period of the same length immediately before [from, to]. */
export function previousPeriod(from: Day, to: Day): { from: Day; to: Day } {
  const n = daysBetween(from, to);
  return { from: addDays(from, -n), to: addDays(from, -1) };
}

export const PRESETS = {
  "7d": { label: "Last 7 days", days: 7 },
  "30d": { label: "Last 30 days", days: 30 },
  "90d": { label: "Last 90 days", days: 90 },
  "12m": { label: "Last 52 weeks", days: 364 },
} as const;
export type Preset = keyof typeof PRESETS;

/**
 * Presets end yesterday: today is still in progress, and comparing half a day
 * with a whole one makes every metric look like it's falling.
 */
export function presetRange(preset: Preset, today: Day): { from: Day; to: Day } {
  const to = addDays(today, -1);
  return { from: addDays(to, -(PRESETS[preset].days - 1)), to };
}

const fmtShort = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const fmtLong = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const shortDay = (d: Day) => fmtShort.format(new Date(`${d}T00:00:00Z`));
export const longDay = (d: Day) => fmtLong.format(new Date(`${d}T00:00:00Z`));
export function rangeLabel(from: Day, to: Day): string {
  return from.slice(0, 4) === to.slice(0, 4) ? `${shortDay(from)} – ${longDay(to)}` : `${longDay(from)} – ${longDay(to)}`;
}
