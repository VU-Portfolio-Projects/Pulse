"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { PRESETS, longDay, rangeLabel } from "@/lib/dates";
import { changeWords, count, inr, inrCompact, pct } from "@/lib/format";
import { CHANNELS, CHANNEL_LABEL, STATUSES, type Overview, type OrdersPage, type Store } from "@/lib/metrics";
import { briefingText } from "@/lib/briefing";
import { RevenueChart } from "./RevenueChart";
import { ThemeToggle } from "./ThemeToggle";

type Patch = Record<string, string | null>;

/**
 * The whole dashboard is rendered on the server from the URL. Changing a filter
 * replaces the URL inside a transition: the current numbers stay on screen,
 * dimmed, until the new ones arrive, and nothing jumps.
 */
export function Dashboard({ stores, overview: o, orders }: { stores: Store[]; overview: Overview; orders: OrdersPage }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const set = useCallback(
    (patch: Patch) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v == null || v === "") next.delete(k);
        else next.set(k, v);
      }
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [params, pathname, router],
  );
  const channel = params.get("channel");

  return (
    <>
      <header className="bar">
        <div className="bar-inner">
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
            <select id="store" value={o.store.id} onChange={(e) => set({ store: e.target.value })}>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <span className="tagline">{o.store.tagline}</span>
          </div>
          <div className="filters" role="group" aria-label="Filters">
            <RangePicker value={params.get("range") ?? "30d"} from={o.range.from} to={o.range.to} today={o.today} onChange={set} />
            <label className="vh" htmlFor="channel">
              Channel
            </label>
            <select id="channel" className="control" value={channel ?? ""} onChange={(e) => set({ channel: e.target.value || null })}>
              <option value="">All channels</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </option>
              ))}
            </select>
            <ThemeToggle />
          </div>
        </div>
        <div className={`progress${pending ? " on" : ""}`} aria-hidden />
      </header>

      <main id="main" className={`shell${pending ? " pending" : ""}`} aria-busy={pending}>
        <Briefing o={o} channel={channel} />
        <div className="grid">
          <Kpis o={o} />
          <section className="card span-8 c-revenue" aria-labelledby="rev-h">
            <div className="card-head">
              <div>
                <h2 id="rev-h">Net revenue by {o.series.bucket}</h2>
                <p className="sub">After discounts, cancellations and returns</p>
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
              <Empty title="No orders in this period">Try a longer date range{channel ? " or all channels" : ""}.</Empty>
            ) : (
              <RevenueChart bucket={o.series.bucket} current={o.series.current} previous={o.series.previous} showPrevious={o.comparable} />
            )}
          </section>
          <section className="card span-4 c-attention" aria-labelledby="att-h">
            <div className="card-head">
              <div>
                <h2 id="att-h">Needs attention</h2>
                <p className="sub">Based on the last 30 days, all channels</p>
              </div>
              {o.attention.length > 0 && <span className="count-badge">{o.attention.length}</span>}
            </div>
            <Attention items={o.attention} />
          </section>
          <section className="card span-4" aria-labelledby="ch-h">
            <div className="card-head">
              <div>
                <h2 id="ch-h">Where sales came from</h2>
                <p className="sub">Net revenue by channel{o.comparable ? ". The tick marks the period before." : ""}</p>
              </div>
            </div>
            <Channels o={o} />
          </section>
          <section className="card span-8" aria-labelledby="tp-h">
            <div className="card-head">
              <div>
                <h2 id="tp-h">Top products</h2>
                <p className="sub">By item sales, before order discounts and shipping</p>
              </div>
            </div>
            <TopProducts o={o} />
          </section>
          <Orders data={orders} params={params} set={set} />
        </div>
        <footer className="foot">
          <p>
            Pulse is a portfolio project. Kesar &amp; Co. and Neel Studio are made up: their orders are generated for today&apos;s date each morning,
            India time, so the numbers change from day to day.
          </p>
        </footer>
      </main>
    </>
  );
}

function RangePicker({ value, from, to, today, onChange }: { value: string; from: string; to: string; today: string; onChange: (p: Patch) => void }) {
  const [open, setOpen] = useState(false);
  const [cf, setCf] = useState(from);
  const [ct, setCt] = useState(to);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const label = value in PRESETS ? PRESETS[value as keyof typeof PRESETS].label : rangeLabel(from, to);
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const choose = (patch: Patch) => {
    onChange(patch);
    setOpen(false);
    button.current?.focus();
  };
  return (
    <div className="range" ref={ref}>
      <button ref={button} className="control" aria-expanded={open} aria-controls={panelId} onClick={() => {
          if (!open) {
            setCf(from);
            setCt(to);
          }
          setOpen(!open);
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
        <span className="vh">Date range: </span>
        {label}
      </button>
      {open && (
        <div className="range-menu" id={panelId}>
          <div role="group" aria-label="Preset ranges">
            {Object.entries(PRESETS).map(([k, p]) => (
              <button key={k} aria-pressed={value === k} className="range-row" onClick={() => choose({ range: k, from: null, to: null })}>
                {p.label}
                {value === k && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                )}
              </button>
            ))}
          </div>
          <form
            className="range-custom"
            aria-label="Custom range"
            onSubmit={(e) => {
              e.preventDefault();
              if (cf && ct) choose({ range: "custom", from: cf, to: ct });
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

function Briefing({ o, channel }: { o: Overview; channel: string | null }) {
  const b = briefingText(o, channel);
  const c = o.kpis.change.netRevenue;
  const tone = !o.comparable || c == null || Math.abs(c) < 0.005 ? "flat" : c > 0 ? "good" : "bad";
  return (
    <section className="brief" aria-labelledby="brief-h">
      <p className="eyebrow">
        {o.store.name} · up to the end of {longDay(o.range.to)}
      </p>
      <h1 id="brief-h" className={`tone-${tone}`}>
        <strong>{b.amount}</strong> {b.headline}
      </h1>
      <p className="brief-detail">{b.detail}</p>
      {/* Announces the new briefing after a filter change. */}
      <p className="vh" role="status">
        {b.amount} {b.headline}
      </p>
    </section>
  );
}

function Delta({ value, kind = "relative", goodWhenUp = true }: { value: number | null; kind?: "relative" | "points"; goodWhenUp?: boolean }) {
  if (value == null) return <span className="delta delta-none">No comparison</span>;
  const flat = Math.abs(value) < 0.005;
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
  const tiles: Array<{ id: string; label: string; hint: string; value: string; delta: ReactNode; prev: string }> = [
    { id: "revenue", label: "Net revenue", hint: "Order totals after discounts, including shipping, for orders that weren't cancelled or returned.", value: inr(c.netRevenuePaise), delta: <Delta value={cmp ? d.netRevenue : null} />, prev: inr(p.netRevenuePaise) },
    { id: "orders", label: "Orders", hint: "Orders that weren't cancelled. Returned orders still count here, but not in revenue.", value: count(c.orders), delta: <Delta value={cmp ? d.orders : null} />, prev: count(p.orders) },
    { id: "aov", label: "Average order", hint: "Net revenue divided by orders that were kept (not cancelled or returned).", value: c.aovPaise != null ? inr(c.aovPaise) : "–", delta: <Delta value={cmp ? d.aov : null} />, prev: p.aovPaise != null ? inr(p.aovPaise) : "–" },
    {
      id: "returning",
      label: "Returning customers",
      hint: "Share of orders placed by someone who had ordered before.",
      value: c.returningShare != null ? pct(c.returningShare) : "–",
      delta: <Delta value={cmp ? d.returningShare : null} kind="points" />,
      prev: p.returningShare != null ? pct(p.returningShare) : "–",
    },
    {
      id: "returns",
      label: "Return rate",
      hint: "Returned orders as a share of delivered and returned ones. Orders still in transit don't count yet. Shown once there are at least 20.",
      value: c.returnRate != null ? pct(c.returnRate, 1) : "Too few yet",
      delta: <Delta value={cmp ? d.returnRate : null} kind="points" goodWhenUp={false} />,
      prev: p.returnRate != null ? pct(p.returnRate, 1) : "–",
    },
  ];
  return (
    <section className="kpis" aria-label="Key numbers">
      {tiles.map((t) => (
        <Kpi key={t.id} {...t} showPrev={cmp} />
      ))}
    </section>
  );
}

function Kpi({ id, label, hint, value, delta, prev, showPrev }: { id: string; label: string; hint: string; value: string; delta: ReactNode; prev: string; showPrev: boolean }) {
  const [open, setOpen] = useState(false);
  const hintId = `hint-${id}`;
  return (
    <div className="kpi" data-kpi={id}>
      <div className="kpi-label">
        <span id={`kpi-${id}`}>{label}</span>
        <button className="info" aria-expanded={open} aria-controls={hintId} onClick={() => setOpen((v) => !v)}>
          <span className="vh">How {label.toLowerCase()} is counted</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v6M12 7.5v.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="kpi-value num" aria-describedby={`kpi-${id}`}>
        {value}
      </div>
      {delta}
      {showPrev && <div className="kpi-prev num">Before: {prev}</div>}
      <p id={hintId} className="kpi-hint" hidden={!open}>
        {hint}
      </p>
    </div>
  );
}

function Channels({ o }: { o: Overview }) {
  const max = Math.max(1, ...o.channels.flatMap((c) => [c.revenuePaise, o.comparable ? c.previousRevenuePaise : 0]));
  if (o.channels.every((c) => c.revenuePaise === 0)) return <Empty title="No sales yet">Channels appear once orders come in.</Empty>;
  return (
    <ul className="bars">
      {[...o.channels]
        .sort((a, b) => b.revenuePaise - a.revenuePaise)
        .map((c) => (
          <li className="bar-row" key={c.channel}>
            <div className="bar-top">
              <span>{c.label}</span>
              <b className="num">{inrCompact(c.revenuePaise)}</b>
            </div>
            <div className="bar-track" role="img" aria-label={`${c.label}: ${inr(c.revenuePaise)}, ${pct(c.share)} of sales${o.comparable ? `, period before ${inr(c.previousRevenuePaise)}` : ""}`}>
              <div className="bar-fill" style={{ width: `${(c.revenuePaise / max) * 100}%` }} />
              {o.comparable && <div className="bar-prev" style={{ left: `calc(${(c.previousRevenuePaise / max) * 100}% - 1px)` }} />}
            </div>
            <div className="bar-foot">
              {pct(c.share)} of sales{o.comparable && c.previousRevenuePaise ? `, ${changeWords((c.revenuePaise - c.previousRevenuePaise) / c.previousRevenuePaise)}` : ""}
            </div>
          </li>
        ))}
    </ul>
  );
}

function StockPill({ stock, days }: { stock: number; days: number | null }) {
  if (days == null || days >= 14) return <span className="pill">{stock} left</span>;
  const kind = days < 5 ? "critical" : "warning";
  return (
    <span className={`pill pill-${kind}`}>
      <Mark kind={kind} />
      {stock} left, about {days} day{days === 1 ? "" : "s"}
    </span>
  );
}

function TopProducts({ o }: { o: Overview }) {
  if (o.topProducts.length === 0) return <Empty title="Nothing sold in this period">Products will rank here once orders arrive.</Empty>;
  const max = Math.max(...o.topProducts.map((p) => p.share));
  return (
    <div className="table-wrap">
      <table className="data stack products">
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
              <td className="p-name">
                <div className="prod-name">{p.name}</div>
                <div className="prod-sku">
                  {p.sku}, {p.category}
                </div>
              </td>
              <td className="r p-units">
                {count(p.units)}
                <span className="sm-only"> sold</span>
              </td>
              <td className="r p-sales">{inr(p.revenuePaise)}</td>
              <td className="hide-sm num nowrap">
                <span className="share-bar" style={{ width: `${(p.share / max) * 70}px` }} />
                {pct(p.share)}
              </td>
              <td className="p-stock">
                <StockPill stock={p.stock} days={p.daysOfStock} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Critical is a diamond, warning a triangle, so they differ without colour. */
function Mark({ kind }: { kind: "critical" | "warning" }) {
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
  if (items.length === 0) return <Empty title="Nothing needs you right now">Stock levels, shipping times and returns all look normal.</Empty>;
  return (
    <ul className="attn">
      {items.map((a) => (
        <li key={a.title} className={a.severity}>
          <Mark kind={a.severity} />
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
const STATUS_PILL: Record<string, string> = { processing: "pill-warning", shipped: "", delivered: "pill-good", cancelled: "pill-critical", returned: "pill-critical" };
const dt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Orders({ data, params, set }: { data: OrdersPage; params: URLSearchParams; set: (p: Patch) => void }) {
  const urlQ = params.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  useEffect(() => {
    if (q === urlQ) return;
    const t = setTimeout(() => set({ q: q || null }), 300);
    return () => clearTimeout(t);
  }, [q, urlQ, set]);
  const status = params.get("status");
  const filtered = Boolean(urlQ || status);
  return (
    <section className="card span-12" aria-labelledby="ord-h">
      <div className="card-head wrap">
        <div>
          <h2 id="ord-h">Orders</h2>
          <p className="sub">
            {count(data.total)} {filtered ? "matching" : "in this period"}
          </p>
        </div>
        <div className="orders-tools">
          <label className="vh" htmlFor="oq">
            Search orders
          </label>
          <input id="oq" type="search" placeholder="Order #, customer or city" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="vh" htmlFor="os">
            Status
          </label>
          <select id="os" className="control" value={status ?? ""} onChange={(e) => set({ status: e.target.value || null })}>
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {data.total === 0 ? (
        <Empty title={filtered ? "No orders match" : "No orders in this period"}>
          {filtered ? "Try a different search or status." : "Orders will appear here as they come in."}
        </Empty>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data stack orders">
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
                    <td className="num o-num">#{r.number}</td>
                    <td className="num nowrap o-when">{dt.format(new Date(r.placedAt))}</td>
                    <td className="o-cust">
                      {r.customer}
                      <div className="prod-sku">
                        {r.city}
                        {r.isRepeat ? ", returning" : ""}
                        <span className="sm-only">, {CHANNEL_LABEL[r.channel]}</span>
                      </div>
                    </td>
                    <td className="hide-sm">{CHANNEL_LABEL[r.channel]}</td>
                    <td className="r hide-sm">{r.items}</td>
                    <td className="r o-total">{inr(r.totalPaise)}</td>
                    <td className="o-status">
                      <span className={`pill ${STATUS_PILL[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="pager" aria-label="Order pages">
            <span>
              Page {data.page} of {count(data.pages)}
            </span>
            <div>
              <button className="btn btn-ghost" disabled={data.page <= 1} onClick={() => set({ page: String(data.page - 1) })}>
                Newer
              </button>
              <button className="btn btn-ghost" disabled={data.page >= data.pages} onClick={() => set({ page: String(data.page + 1) })}>
                Older
              </button>
            </div>
          </nav>
        </>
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
