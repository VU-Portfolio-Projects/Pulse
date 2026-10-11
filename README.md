# Pulse

An analytics dashboard for small online sellers. It answers the morning question, "how did we do, compared with before, and does anything need me?", in one sentence, then shows the detail.

![Pulse dashboard](docs/images/dashboard-30d.png)

## What it does

- **A one-sentence briefing**: "₹9.8L in net revenue over the last 30 days, down 1.2%. Compared with 9 Aug – 7 Sept 2026, mostly because the average order was down 1.9%."
- **Five numbers that matter**: net revenue, orders, average order value, returning customers and return rate, each compared with the period before, in words as well as arrows and colour.
- **Revenue over time** with the previous period overlaid, a crosshair tooltip, keyboard support and a table view.
- **Needs attention**: products about to run out at the current selling rate, orders not shipped after two days, and returns above the store's normal level.
- **Channels and top products**, with days of stock left on each product.
- **Orders** with search, status filter and pagination.
- Filters for **date range** (7, 30 and 90 days, 52 weeks or a custom range) and **channel** live in the URL, so any view can be bookmarked or shared.
- Works on a phone, and in light and dark mode.

Two demo stores are included. **Kesar & Co.** (spices and teas from Kochi) has more than two years of orders, with a Diwali rush and Instagram growing as a channel. **Neel Studio** opened a few days ago, which shows how Pulse handles a store with almost no data.

## Run it

Needs Node 22.13 or later (Pulse uses the built-in `node:sqlite`).

```bash
npm install
npm run dev          # http://localhost:3100
```

The demo database is generated on first request and regenerated each day, so "last 7 days" always has data. `npm run seed` regenerates it on demand.

## Tests

```bash
npm test
```

There are 14 tests. They check that the numbers agree with each other: the chart adds up to the headline figure, the channels add up to the total, filtering by a channel matches that channel's slice, and weekly buckets lose nothing. They also cover dates in IST, safe parsing of URL filters, and lakh/crore formatting.

## How it's built

- Next.js 15 (App Router) with route handlers for `/api/overview`, `/api/orders` and `/api/stores`.
- SQLite via `node:sqlite`, with all metric definitions in `src/lib/metrics.ts`.
- Hand-built SVG charts with no chart library.
- Onest, self-hosted.

Read the [case study](docs/case-study.md) for the decisions behind it.
