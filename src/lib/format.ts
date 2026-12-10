const full = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-IN");

/** ₹9,79,858 — exact, for tables and tooltips. */
export const inr = (paise: number) => `₹${full.format(Math.round(paise / 100))}`;

/**
 * ₹9.8L, ₹1.2Cr — compact, in the lakh/crore units Indian sellers think in.
 * Below ₹1 lakh it stays exact.
 */
export function inrCompact(paise: number): string {
  const r = paise / 100;
  if (Math.abs(r) >= 1e7) return `₹${trim(r / 1e7)}Cr`;
  if (Math.abs(r) >= 1e5) return `₹${trim(r / 1e5)}L`;
  return `₹${full.format(Math.round(r))}`;
}
const trim = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)).replace(/\.?0+$/, "");

/** Short axis label: ₹40k, ₹1.2L. */
export function inrAxis(paise: number): string {
  const r = paise / 100;
  if (r >= 1e5) return `₹${trim(r / 1e5)}L`;
  if (r >= 1e3) return `₹${trim(r / 1e3)}k`;
  return `₹${Math.round(r)}`;
}

export const count = (n: number) => int.format(n);
export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

/** "up 12%" / "down 3%" / "about the same" — words carry the direction, not just colour. */
export function changeWords(c: number | null): string {
  if (c == null) return "no comparison";
  if (Math.abs(c) < 0.005) return "about the same";
  // From +900% on, a multiple reads better: +1000% is 11 times the period before.
  if (c >= 9) return `up ${Math.round(1 + c)}×`;
  return `${c > 0 ? "up" : "down"} ${pct(Math.abs(c), Math.abs(c) < 0.1 ? 1 : 0)}`;
}

/** Picks round axis ticks covering [0, max]. */
export function niceTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0];
  const raw = max / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(Math.round(v));
  if (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step);
  return ticks;
}
