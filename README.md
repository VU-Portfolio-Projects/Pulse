# Pulse

An analytics dashboard for small online sellers. It answers the morning question, "how did we do, compared with
before, and does anything need me?", in one sentence, then shows the detail.

**Live demo:** [pulse-sellers.vercel.app](https://pulse-sellers.vercel.app) (deploying soon)

![Pulse dashboard](docs/images/dashboard-30d.png)

## What it does

- **A one-sentence briefing**: "₹10.6L in net revenue over the last 30 days, down 55%. Compared with 12 Oct – 10 Nov
  2026, mostly because orders were down 33%." The comparison period here held last year's Diwali rush.
- **Five numbers that matter**: net revenue, orders, average order value, returning customers and return rate, each
  compared with the period before in words as well as arrows and colour. Tap the (i) on any tile to see exactly how it
  is counted.
- **Revenue over time** with the previous period overlaid, a crosshair tooltip, arrow-key support and a table view.
- **Needs attention**: products about to run out at the current selling rate, orders not shipped after two days, and
  returns above the store's normal level. On a phone this comes straight after the numbers.
- **Channels and top products**, with days of stock left on each product.
- **Orders** with search, status filter and pagination.
- Filters for **date range** (7, 30 and 90 days, 52 weeks or a custom range) and **channel** live in the URL, so any
  view can be bookmarked or shared.
- Works on a 360px phone, in light and dark (follows the system, or pick one).

Two demo stores are included. **Kesar & Co.** (spices and teas from Kochi) has more than two years of orders, with a
Diwali rush and Instagram growing as a channel. **Neel Studio** opened four days ago, which shows how Pulse handles a
store with almost no data.

| Phone | Dark, 52 weeks | A new store |
|---|---|---|
| ![Phone](docs/images/mobile.png) | ![52 weeks](docs/images/dashboard-52w.png) | ![New store](docs/images/new-store.png) |

## Run it

Needs Node 24 (Pulse uses the built-in `node:sqlite`).

```bash
npm install
npm run dev          # http://localhost:3100
```

There is nothing to set up: no database server, no environment variables. The demo stores are generated in memory on
the first request of each day (India time), so "last 7 days" always has data.

`npm run seed` writes the same data to `data/pulse.db` if you want to explore it with a SQLite tool. The app never
reads that file.

## Tests

```bash
npm run lint && npm run typecheck
npm test                       # 22 unit tests (Vitest)
npm run build && npm run test:e2e   # 11 browser tests (Playwright) against the production build
```

The unit tests check that the numbers agree with each other: the chart adds up to the headline figure, the channels
add up to the total, filtering by a channel matches that channel's slice, weekly buckets lose nothing, and the orders
list counts what the Orders tile counts. They also check that the demo data is identical whatever hour a server
builds it, that it rolls over at IST midnight, IST dates, safe parsing of URL filters, and lakh/crore formatting.

The browser tests run the main flows (filters, search, paging, the new store, metric definitions, theme), check that
the chart's table adds up to the revenue tile, that the page fits a 360px screen, and that the production build is
actually styled.

## How it's built

- **Next.js 16** (App Router). The page is rendered on the server from the URL, so the first paint already has the
  sentence and every number. Filter changes re-render inside a React transition: the old numbers stay on screen,
  dimmed, until the new ones arrive.
- **SQLite in memory via `node:sqlite`**, with every metric defined once in `src/lib/metrics.ts`.
- **JSON API**: `/api/overview`, `/api/orders`, `/api/stores`, cached at the CDN until IST midnight.
- Hand-built SVG charts with no chart library, drawn at their real width so labels stay readable on a phone.
- Onest, self-hosted. Colours written once with CSS `light-dark()`.

### Hosting

Vercel (Hobby), functions in Singapore (`sin1`). Pulse has **no database**: visitors never write anything, and the
demo is a deterministic function of the date, so each function instance builds it in memory (about a second, once a
day per instance) and every instance builds the same data. No connection strings, no migrations, no nightly job.

### Honest limits

- The stores and orders are made up, and the numbers change every day.
- Every view ends yesterday; there is no "today so far".
- The first request to a cold server instance each day takes about a second longer while the data is built.

Read the [case study](docs/case-study.md) for the decisions behind it, and the
[design proposal](docs/design-proposal.md) for this redesign and the hosting plan.
