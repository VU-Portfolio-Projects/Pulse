"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PRESETS, longDay, rangeLabel } from "@/lib/dates";
import { changeWords, count, inr, inrCompact, pct } from "@/lib/format";
import { CHANNELS, CHANNEL_LABEL, STATUSES, type Overview } from "@/lib/metrics";
import { RevenueChart } from "./RevenueChart";

interface Store {
  id: string;
  name: string;
  tagline: string;
  openedOn: string;
}

interface OrdersPage {
  total: number;
  page: number;
  pages: number;
  rows: Array<{ id: string; number: number; placedAt: string; channel: string; status: string; totalPaise: number; isRepeat: number; customer: string; city: string; items: number }>;
}

/** Fetches JSON and keeps the previous result on screen while the next one loads. */
function useJson<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    setLoading(true);
    fetch(url, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error?.message ?? `The server answered ${r.status}.`);
        setData(body as T);
        setError(null);
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message || "Couldn't reach Pulse.");
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [url, nonce]);
  return { data, error, loading, retry: useCallback(() => setNonce((n) => n + 1), []) };
}

export function Dashboard() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v == null || v === "") next.delete(k);
        else next.set(k, v);
      }
      if (!("page" in patch)) next.delete("page");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  const stores = useJson<{ stores: Store[]; today: string }>("/api/stores");
  const qs = params.toString();
  const overview = useJson<Overview>(`/api/overview?${qs}`);
  const o = overview.data;
  const storeId = params.get("store") ?? "kesar";

  return (
    <div className="shell">
      <header className="top">
        <span className="brand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 13h4l2.5-7 4 13 3-9 1.5 3H22" />
          </svg>
          Pulse
        </span>
        <div className="store-picker">
          <label className="vh" htmlFor="store">
            Store
          </label>
          <select id="store" value={storeId} onChange={(e) => set({ store: e.target.value })}>
            {(stores.data?.stores ?? [{ id: storeId, name: o?.store.name ?? "…", tagline: "", openedOn: "" }]).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <span>{o?.store.tagline ?? " "}</span>
        </div>
        <div className="filters" role="group" aria-label="Filters">
          <RangePicker value={params.get("range") ?? "30d"} from={o?.range.from} to={o?.range.to} today={o?.today} onChange={set} />
          <label className="vh" htmlFor="channel">
            Channel
          </label>
          <select id="channel" className="control" value={params.get("channel") ?? ""} onChange={(e) => set({ channel: e.target.value || null })}>
            <option value="">All channels</option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
      </header>

      {overview.error && (
        <div className="notice error" role="alert">
          <span>
            <b>Couldn't load the dashboard.</b> {overview.error}{" "}
          </span>
          <button className="btn btn-ghost" onClick={overview.retry}>
            Try again
          </button>
        </div>
      )}

      {!o && !overview.error && <Skeleton />}
      {o && (
        <main className={overview.loading ? "loading" : undefined} aria-busy={overview.loading}>
          <Briefing o={o} channel={params.get("channel")} />
          <div className="grid">
            <Kpis o={o} />
            <section className="card span-8" aria-labelledby="rev-h">
              <div className="card-head">
                <div>
                  <h2 id="rev-h">Net revenue</h2>
                  <p className="sub">By {o.series.bucket}, after discounts, cancellations and returns</p>
                </div>
                <div className="legend" aria-hidden>
                  <span>
                    <i />
                    {rangeLabel(o.range.from, o.range.to)}
                  </span>
                  {o.comparable && (
                    <span>
                      <i className="prev" />
                      Period before
                    </span>
                  )}
                </div>
              </div>
              {o.kpis.current.orders === 0 ? (
                <Empty title="No orders in this period">Try a longer date range{params.get("channel") ? " or all channels" : ""}.</Empty>
              ) : (
                <RevenueChart bucket={o.series.bucket} current={o.series.current} previous={o.series.previous} showPrevious={o.comparable} />
              )}
            </section>
            <section className="card span-4" aria-labelledby="att-h">
              <div className="card-head">
                <div>
                  <h2 id="att-h">Needs attention</h2>
                  <p className="sub">Based on the last 30 days</p>
                </div>
              </div>
              <Attention items={o.attention} />
            </section>
            <section className="card span-4" aria-labelledby="ch-h">
              <div className="card-head">
                <div>
                  <h2 id="ch-h">Where sales came from</h2>
                  <p className="sub">Net revenue by channel. The tick marks the period before.</p>
                </div>
              </div>
              <Channels o={o} />
            </section>
            <section className="card span-8" aria-labelledby="tp-h">
              <div className="card-head">
                <div>
                  <h2 id="tp-h">Top products</h2>
                  <p className="sub">By item sales in this period, before order discounts and shipping</p>
                </div>
              </div>
              <TopProducts o={o} />
            </section>
            <Orders params={params} set={set} />
          </div>
        </main>
      )}
      <footer style={{ marginTop: 32, color: "var(--muted)", fontSize: 13 }}>
        Pulse is a portfolio project. The stores and orders are generated demo data, refreshed daily.
      </footer>
    </div>
  );
}

function RangePicker({ value, from, to, today, onChange }: { value: string; from?: string; to?: string; today?: string; onChange: (p: Record<string, string | null>) => void }) {
  const [open, setOpen] = useState(false);
  const [cf, setCf] = useState(from ?? "");
  const [ct, setCt] = useState(to ?? "");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setCf(from ?? "");
    setCt(to ?? "");
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open, from, to]);
  const label = value in PRESETS ? PRESETS[value as keyof typeof PRESETS].label : from && to ? rangeLabel(from, to) : "Custom range";
  const yesterday = today ? new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) : undefined;
  return (
    <div className="range" ref={ref}>
      <button className="control" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
        {label}
      </button>
      {open && (
        <div className="range-menu" role="menu">
          {Object.entries(PRESETS).map(([k, p]) => (
            <button
              key={k}
              role="menuitemradio"
              aria-checked={value === k}
              className="range-row"
              onClick={() => {
                onChange({ range: k, from: null, to: null });
                setOpen(false);
              }}
            >
              {p.label}
              {value === k && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
                  <path d="M5 12l5 5 9-10" />
                </svg>
              )}
            </button>
          ))}
          <form
            className="range-custom"
            onSubmit={(e) => {
              e.preventDefault();
              if (cf && ct) {
                onChange({ range: "custom", from: cf, to: ct });
                setOpen(false);
              }
            }}
          >
            <label>
              From
              <input type="date" value={cf} max={yesterday} onChange={(e) => setCf(e.target.value)} required />
            </label>
            <label>
              To
              <input type="date" value={ct} max={yesterday} onChange={(e) => setCt(e.target.value)} required />
            </label>
            <button className="btn" type="submit">
              Apply custom range
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

/** One sentence that answers "how did we do?", followed by why. */
function Briefing({ o, channel }: { o: Overview; channel: string | null }) {
  const c = o.kpis.change.netRevenue;
  const scope = channel ? ` on ${CHANNEL_LABEL[channel as keyof typeof CHANNEL_LABEL]}` : "";
  let detail: ReactNode;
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
  return (
    <section className="brief" aria-live="polite">
      <div>
        <h1>
          <strong>{inrCompact(o.kpis.current.netRevenuePaise)}</strong> in net revenue{scope} {o.range.clippedToOpening ? `since opening on ${longDay(o.range.from)}` : `over ${o.range.days === 364 ? "the last 52 weeks" : o.range.days === 1 ? "one day" : `the last ${o.range.days} days`}`}
          {o.comparable && c != null ? `, ${changeWords(c)}.` : "."}
        </h1>
        <p>{detail}</p>
      </div>
      <div className="when">Up to the end of {longDay(o.range.to)}</div>
    </section>
  );
}

function Delta({ value, kind = "relative", goodWhenUp = true }: { value: number | null; kind?: "relative" | "points"; goodWhenUp?: boolean }) {
  if (value == null) return <span className="delta delta-none">No comparison</span>;
  const flat = kind === "relative" ? Math.abs(value) < 0.005 : Math.abs(value) < 0.005;
  const good = value > 0 === goodWhenUp;
  const text = kind === "relative" ? changeWords(value) : `${value > 0 ? "up" : "down"} ${(Math.abs(value) * 100).toFixed(1)} pts`;
  return (
    <span className={`delta ${flat ? "delta-flat" : good ? "delta-good" : "delta-bad"}`}>
      {!flat && (
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d={value > 0 ? "M5 1l4 6H1z" : "M5 9L1 3h8z"} fill="currentColor" />
        </svg>
      )}
      {flat ? "about the same" : text}
    </span>
  );
}

function Kpis({ o }: { o: Overview }) {
  const { current: c, previous: p, change: d } = o.kpis;
  const cmp = o.comparable;
  const tiles: Array<{ label: string; hint: string; value: string; delta: ReactNode; prev: string }> = [
    { label: "Net revenue", hint: "Order totals after discounts, excluding cancelled and returned orders.", value: inr(c.netRevenuePaise), delta: <Delta value={cmp ? d.netRevenue : null} />, prev: inr(p.netRevenuePaise) },
    { label: "Orders", hint: "Orders that weren't cancelled.", value: count(c.orders), delta: <Delta value={cmp ? d.orders : null} />, prev: count(p.orders) },
    { label: "Average order", hint: "Net revenue divided by orders that were kept.", value: c.aovPaise != null ? inr(c.aovPaise) : "–", delta: <Delta value={cmp ? d.aov : null} />, prev: p.aovPaise != null ? inr(p.aovPaise) : "–" },
    {
      label: "Returning customers",
      hint: "Share of orders from people who had ordered before.",
      value: c.returningShare != null ? pct(c.returningShare) : "–",
      delta: <Delta value={cmp ? d.returningShare : null} kind="points" />,
      prev: p.returningShare != null ? pct(p.returningShare) : "–",
    },
    {
      label: "Return rate",
      hint: "Returned orders as a share of delivered and returned orders. Shown once there are at least 20.",
      value: c.returnRate != null ? pct(c.returnRate, 1) : "Too few yet",
      delta: <Delta value={cmp ? d.returnRate : null} kind="points" goodWhenUp={false} />,
      prev: p.returnRate != null ? pct(p.returnRate, 1) : "–",
    },
  ];
  return (
    <section className="kpis" aria-label="Key numbers">
      {tiles.map((t) => (
        <div className="kpi" key={t.label}>
          <div className="kpi-label">
            {t.label}
            <span className="info" title={t.hint} aria-label={t.hint} role="img">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v6M12 7.5v.5" strokeLinecap="round" />
              </svg>
            </span>
          </div>
          <div className="kpi-value">{t.value}</div>
          {t.delta}
          {cmp && <div className="kpi-prev">Before: {t.prev}</div>}
        </div>
      ))}
    </section>
  );
}

function Channels({ o }: { o: Overview }) {
  const max = Math.max(1, ...o.channels.flatMap((c) => [c.revenuePaise, o.comparable ? c.previousRevenuePaise : 0]));
  if (o.channels.every((c) => c.revenuePaise === 0)) return <Empty title="No sales yet">Channels appear once orders come in.</Empty>;
  return (
    <div className="bars">
      {[...o.channels]
        .sort((a, b) => b.revenuePaise - a.revenuePaise)
        .map((c) => (
          <div className="bar-row" key={c.channel}>
            <div className="bar-top">
              <span>{c.label}</span>
              <b>{inrCompact(c.revenuePaise)}</b>
            </div>
            <div className="bar-track" role="img" aria-label={`${c.label}: ${inr(c.revenuePaise)}, ${pct(c.share)} of sales${o.comparable ? `, period before ${inr(c.previousRevenuePaise)}` : ""}`}>
              <div className="bar-fill" style={{ width: `${(c.revenuePaise / max) * 100}%` }} />
              {o.comparable && <div className="bar-prev" style={{ left: `calc(${(c.previousRevenuePaise / max) * 100}% - 1px)` }} />}
            </div>
            <div className="bar-foot">
              {pct(c.share)} of sales{o.comparable && c.previousRevenuePaise ? `, ${changeWords((c.revenuePaise - c.previousRevenuePaise) / c.previousRevenuePaise)}` : ""}
            </div>
          </div>
        ))}
    </div>
  );
}

function TopProducts({ o }: { o: Overview }) {
  if (o.topProducts.length === 0) return <Empty title="Nothing sold in this period">Products will rank here once orders arrive.</Empty>;
  const max = Math.max(...o.topProducts.map((p) => p.share));
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="data">
        <thead>
          <tr>
            <th>Product</th>
            <th className="r">Units</th>
            <th className="r">Item sales</th>
            <th className="hide-sm">Share</th>
            <th>Stock</th>
          </tr>
        </thead>
        <tbody>
          {o.topProducts.map((p) => (
            <tr key={p.id}>
              <td>
                <div className="prod-name">{p.name}</div>
                <div className="prod-sku">
                  {p.sku}, {p.category}
                </div>
              </td>
              <td className="r">{count(p.units)}</td>
              <td className="r">{inr(p.revenuePaise)}</td>
              <td className="hide-sm num" style={{ whiteSpace: "nowrap" }}>
                <span className="share-bar" style={{ width: `${(p.share / max) * 70}px` }} />
                {pct(p.share)}
              </td>
              <td>
                {p.daysOfStock == null ? (
                  <span className="pill">{p.stock} left</span>
                ) : p.daysOfStock < 5 ? (
                  <span className="pill pill-critical">
                    <Dot kind="critical" />
                    {p.stock} left, about {p.daysOfStock} day{p.daysOfStock === 1 ? "" : "s"}
                  </span>
                ) : p.daysOfStock < 14 ? (
                  <span className="pill pill-warning">
                    <Dot kind="warning" />
                    {p.stock} left, about {p.daysOfStock} day{p.daysOfStock === 1 ? "" : "s"}
                  </span>
                ) : (
                  <span className="pill">{p.stock} left</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Dot({ kind }: { kind: "critical" | "warning" }) {
  return kind === "critical" ? (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
      <path d="M5 0.5l4.5 4.5L5 9.5 0.5 5z" fill="var(--critical)" />
    </svg>
  ) : (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
      <path d="M5 1l4.5 8h-9z" fill="var(--warning-mark)" />
    </svg>
  );
}

function Attention({ items }: { items: Overview["attention"] }) {
  if (items.length === 0)
    return (
      <Empty title="Nothing needs you right now">Stock levels, shipping times and returns all look normal.</Empty>
    );
  return (
    <ul className="attn">
      {items.map((a) => (
        <li key={a.title} className={a.severity}>
          <Dot kind={a.severity} />
          <div>
            <b>
              <span className="vh">{a.severity === "critical" ? "Urgent: " : "Worth a look: "}</span>
              {a.title}
            </b>
            <span>{a.detail}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

const STATUS_LABEL: Record<string, string> = { processing: "Processing", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
const dt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Orders({ params, set }: { params: URLSearchParams; set: (p: Record<string, string | null>) => void }) {
  const [q, setQ] = useState(params.get("q") ?? "");
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) set({ q: q || null });
    }, 300);
    return () => clearTimeout(t);
  }, [q, params, set]);
  const { data, error, loading, retry } = useJson<OrdersPage>(`/api/orders?${params.toString()}`);
  const page = Number(params.get("page") ?? 1);
  return (
    <section className="card span-12" aria-labelledby="ord-h">
      <div className="card-head" style={{ flexWrap: "wrap" }}>
        <div>
          <h2 id="ord-h">Orders</h2>
          <p className="sub">{data ? `${count(data.total)} in this period` : " "}</p>
        </div>
        <div className="orders-tools">
          <label className="vh" htmlFor="oq">
            Search orders
          </label>
          <input id="oq" type="search" placeholder="Order #, customer or city" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="vh" htmlFor="os">
            Status
          </label>
          <select id="os" className="control" value={params.get("status") ?? ""} onChange={(e) => set({ status: e.target.value || null })}>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error && (
        <div className="notice error" role="alert">
          <span>Couldn't load orders. {error}</span>
          <button className="btn btn-ghost" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {data && data.total === 0 && (
        <Empty title={q || params.get("status") ? "No orders match" : "No orders in this period"}>
          {q || params.get("status") ? "Try a different search or status." : "Orders will appear here as they come in."}
        </Empty>
      )}
      {data && data.total > 0 && (
        <div style={{ overflowX: "auto", opacity: loading ? 0.55 : 1 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Order</th>
                <th>Placed</th>
                <th>Customer</th>
                <th className="hide-sm">Channel</th>
                <th className="r hide-sm">Items</th>
                <th className="r">Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id}>
                  <td className="num" style={{ fontWeight: 600 }}>
                    #{r.number}
                  </td>
                  <td className="num" style={{ whiteSpace: "nowrap" }}>
                    {dt.format(new Date(r.placedAt))}
                  </td>
                  <td>
                    {r.customer}
                    <div className="prod-sku">
                      {r.city}
                      {r.isRepeat ? ", returning" : ""}
                    </div>
                  </td>
                  <td className="hide-sm">{CHANNEL_LABEL[r.channel as keyof typeof CHANNEL_LABEL]}</td>
                  <td className="r hide-sm">{r.items}</td>
                  <td className="r">{inr(r.totalPaise)}</td>
                  <td>
                    <span className={`pill ${r.status === "returned" || r.status === "cancelled" ? "pill-critical" : r.status === "processing" ? "pill-warning" : r.status === "delivered" ? "pill-good" : ""}`}>
                      {STATUS_LABEL[r.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="pager" aria-label="Order pages">
            <span>
              Page {data.page} of {count(data.pages)}
            </span>
            <div>
              <button className="btn btn-ghost" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
                Newer
              </button>
              <button className="btn btn-ghost" disabled={page >= data.pages} onClick={() => set({ page: String(page + 1) })}>
                Older
              </button>
            </div>
          </nav>
        </div>
      )}
    </section>
  );
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {children}
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ height: 44, width: "60%", margin: "8px 0 28px" }} />
      <div className="skel" style={{ height: 112, marginBottom: 16 }} />
      <div className="grid">
        <div className="skel span-8" style={{ height: 320 }} />
        <div className="skel span-4" style={{ height: 320 }} />
      </div>
    </div>
  );
}

