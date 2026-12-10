import { longDay, rangeLabel } from "./dates";
import { changeWords, inrCompact } from "./format";
import { CHANNEL_LABEL, type Overview } from "./metrics";

/** One sentence that answers "how did we do?", followed by why. */
export function briefingText(o: Overview, channel: string | null) {
  const c = o.kpis.change.netRevenue;
  const scope = channel && channel in CHANNEL_LABEL ? ` on ${CHANNEL_LABEL[channel as keyof typeof CHANNEL_LABEL]}` : "";
  const span = o.range.clippedToOpening
    ? `since opening on ${longDay(o.range.from)}`
    : `over ${o.range.days === 364 ? "the last 52 weeks" : o.range.days === 1 ? "one day" : `the last ${o.range.days} days`}`;
  const headline = `in net revenue${scope} ${span}${o.comparable && c != null ? `, ${changeWords(c)}.` : "."}`;
  let detail: string;
  if (!o.comparable) {
    detail =
      o.store.openedOn > o.previousRange.to
        ? `${o.store.name} is new, so there's no earlier period to compare with yet. Comparisons appear once it has been open as long as the range you pick.`
        : `${o.store.name} opened on ${longDay(o.store.openedOn)}, partway through the period before, so comparing would flatter this one. Pick a shorter range to compare.`;
  } else if (c == null) {
    detail = "There were no sales in the period before to compare with.";
  } else {
    const ord = o.kpis.change.orders;
    const aov = o.kpis.change.aov;
    const driver =
      ord != null && aov != null && Math.abs(c) >= 0.02
        ? Math.abs(ord) >= Math.abs(aov)
          ? `mostly because orders were ${changeWords(ord)}`
          : `mostly because the average order was ${changeWords(aov)}`
        : null;
    detail = `Compared with ${rangeLabel(o.previousRange.from, o.previousRange.to)}${driver ? `, ${driver}` : ""}.`;
  }
  return { amount: inrCompact(o.kpis.current.netRevenuePaise), headline, detail };
}
