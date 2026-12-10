# Pulse: design proposal and hosting plan

Written 11 December 2026 for the owner, before the Vercel deploy. Everything under "Proposed design" and "Hosting on
Vercel" has been built in this pass; the last section lists the deploy steps.

## Where it stands (before this pass)

Pulse is a one-page analytics dashboard for small Indian online sellers, with two made-up stores (Kesar & Co., two
years of orders; Neel Studio, open four days). It was Next.js 15 with `node:sqlite`, a client-rendered page calling
three JSON route handlers, and hand-built SVG charts.

**What works, and is worth keeping**

- The idea: the page opens with one sentence ("₹10.6L in net revenue over the last 30 days, down 55%. Compared with
  12 Oct – 10 Nov 2026, mostly because orders were down 33%.") and everything below is evidence for it.
- Metric definitions live in one file (`src/lib/metrics.ts`), and 14 unit tests check that the numbers agree with each
  other (chart sums to the headline, channels sum to the total, a channel filter matches its slice, weekly buckets
  lose nothing).
- Fair comparisons: presets end yesterday, the year view is 52 full weeks, a new store isn't compared with a period it
  wasn't open for, days are IST days.
- Change is written in words as well as colour; critical and warning marks differ in shape.
- Filters live in the URL.

**What was weak** (from the code and from screenshots at 360px and 1440px, light and dark)

| Area | Problem | Evidence |
|---|---|---|
| Architecture | The page was an empty shell that fetched `/api/stores` and `/api/overview` after hydration, so every visit showed a skeleton first, and the page had no content without JavaScript. | `src/app/page.tsx` rendered only `<Dashboard />`; `useJson` in `Dashboard.tsx`. |
| Architecture | The demo database was a file, regenerated only when the process started on a new day. A server left running past midnight kept showing yesterday's "today". | `getDb()` returned the cached handle before checking the date. |
| Architecture | Today's partial orders depended on the hour of generation, and both stores shared one random stream, so two server instances on the same day could show different Neel Studio data. | `partial` in `seed.ts`. |
| Performance | First request after a restart took 17 s locally (writing 24,000 orders to a WAL file); the 52-week view took 660 ms to compute because `order_items` had no index on `product_id`. | Timed with Playwright and a script. |
| Mobile | The chart was a 760px drawing scaled down to the phone, so axis labels shrank to about 5px. Top products and orders were squeezed tables that scrolled sideways and cut off the customer column. | `old-root-360-*.png` screenshots. |
| Mobile | On a phone, "Needs attention" sat below the chart, though "is anything about to go wrong?" is the morning question the case study is built on. | Layout order. |
| Accessibility | Metric definitions were only in `title` attributes: invisible on touch and to keyboard users. | `.info` spans in the KPI tiles. |
| Accessibility | The range picker used `role="menu"` with a form inside it, which screen readers cannot navigate as a menu. The whole briefing was an `aria-live` region holding the `h1`. Muted text (#7d817e on #fcfcfb) was 3.9:1, below AA for 12–13px text. No skip link. | `RangePicker`, `.brief`, `--muted`. |
| Visual | Dark mode only followed the system; no way to choose. The header scrolled away, so changing a filter at the orders table meant scrolling back up. | `globals.css`. |
| Small bugs | "up 10×" for a +1000% change (it is 11 times as much). Orders placed in the same minute could list out of order. | `changeWords`, orders `ORDER BY`. |
| Tooling | No lint step, no browser tests. | `package.json`. |
| Docs | Accurate about features, but described the local SQLite file as the way it runs; nothing about hosting. | README. |

## Proposed design

### Direction

Keep the calm "7 am" feel: pale stone page, near-black text, one blue used only for data, Onest throughout. The
redesign is about putting the same honest numbers in front of the owner faster and on a phone, not a new look.

- **Type.** Onest Variable, self-hosted. Briefing sentence 27–44px (fluid), weight 560 with the amount at 760; it
  balances across lines. Tile values 28px (30px for net revenue on phones), tabular figures wherever numbers line up.
- **Colour.** Every token is written once with CSS `light-dark()`, so light and dark can never drift apart; the theme
  toggle only changes `color-scheme`. Muted text darkened to #626664 (5.6:1) and #9a988f in dark (5.9:1). The amount
  in the sentence gets a thin underline wash in the good or bad colour, so the direction is visible before reading
  the end of the sentence (the words still say it).
- **Layout.** A sticky, translucent top bar holds the store, date range, channel and theme toggle, so filters are in
  reach anywhere on the page, with a 2px progress line while new numbers load. Below: briefing, five KPI tiles,
  revenue chart (8 columns) with "Needs attention" (4), channels (4) with top products (8), orders (12).
- **Motion.** Only what explains state: the content dims to 60% while a filter change is loading (previous numbers
  stay on screen), the progress line grows, the chart crosshair follows the pointer. All of it is off under
  `prefers-reduced-motion`.

### Key screens and flows

1. **Morning check (desktop).** Open the link: the server sends the finished page, sentence and numbers included, with
   no skeleton. Hover or arrow-key along the chart for day values; "View as table" shows them all.
2. **Morning check (phone, 360px).** Top bar wraps to two rows (brand and store, then range, channel, theme). Order of
   content changes for the phone: sentence, then the KPI tiles (net revenue full width, the other four 2 by 2), then
   **Needs attention**, then the chart. The chart is drawn at its real width with three date labels and a 210px
   height, so its labels stay 11px. Top products and orders become two-line lists instead of sideways-scrolling
   tables (product, sales and stock; order number, total, customer, status, time).
3. **Change the view.** Pick a range or channel: the URL changes, the page re-renders on the server inside a React
   transition, the old numbers stay dimmed until the new ones arrive, and a screen reader hears the new sentence once.
   Every view is a link someone can send.
4. **Look up an order.** Search by number, customer or city (debounced), filter by status, page through. All in the URL.
5. **New store.** Neel Studio's range starts on its opening day; the sentence says it is too new to compare, tiles say
   "No comparison" and return rate says "Too few yet".
6. **Bad link.** `?store=nope` shows "That store doesn't exist" with a link back, rather than an error box.

### Accessibility

Skip link; metric definitions open with a real button (`aria-expanded`), on tap or keyboard; the range picker is a
disclosure with pressed-state buttons and a labelled custom-range form, Escape closes it and returns focus; one
visually hidden `role="status"` line announces the new briefing; 40px minimum control height; focus rings on
everything; status always carries a word and a shape, never colour alone.

## Hosting on Vercel

**Decision: no database.** The `pulse-db` Neon database that was attached to the project is not used and can be
removed.

Pulse never writes: no sign-in, no forms, no visitor data. Its data is a deterministic function of the IST date. So
each server process builds the demo in an in-memory `node:sqlite` database on its first request of the day (about
1.2 s for 24,000 orders, then 20–200 ms per page) and rebuilds it when the IST date changes. Two Vercel function
instances on the same day build byte-identical data, because the generator now depends only on the date (one random
stream per store, orders up to the end of yesterday, which is where every view ends anyway).

Compared with Postgres plus a nightly regeneration job, this keeps every feature honest with less: no connection
pool, no migrations, no schedule to fail at 00:00, no window where half the data is regenerated, and nothing for the
owner to pay for or rotate. All metric SQL in `metrics.ts` and all the "numbers agree" tests stay exactly as they
were. The cost is a cold start of about a second, once per instance per day.

Other changes:

- **Next.js 16.5** (from 15.5), React 19.3, Turbopack build. `node:sqlite` is imported directly; Turbopack keeps
  Node built-ins external. Node `24.x` is pinned in `engines`, which Vercel uses for the functions.
- **Server rendering.** The page reads the URL on the server and passes plain data to the client component. The JSON
  API (`/api/overview`, `/api/orders`, `/api/stores`) stays, now with `Cache-Control: s-maxage` set to the seconds
  left until IST midnight, so Vercel's CDN can answer repeat calls until the data rolls over, and never after.
- **`vercel.json`**: framework Next.js, region `sin1` (Singapore, nearest the sellers). No schedules or crons needed.
- **Env vars: none.** `.env.example` says so. `npm run db:migrate` exists for consistency with the other apps and
  prints that there is nothing to migrate.
- **Local database:** the brief's `pulse-pg` container (port 5446) was not created, since nothing would use it.

Nothing in Pulse is beyond Vercel Hobby.

## Out of scope

- Real store connections (Shopify, WooCommerce, marketplaces) and sign-in. Pulse stays a demo with generated data.
- Cohorts, margin per channel, and the morning WhatsApp/email briefing (listed as "next" in the case study).
- Showing today's orders so far. Every view ends yesterday by design; a "today so far" strip would be a new feature.
- A design system beyond the tokens in `globals.css`.

## Decisions for the owner

| Decision | Assumption used |
|---|---|
| Remove the `pulse-db` Neon database? | Yes, it can go: Pulse does not read `DATABASE_URL`. Left in place until you remove it. |
| Keep the generated demo changing daily (numbers differ each day)? | Yes; it is what makes "last 7 days" always have data. The footer says so. |
| Theme: follow system with a manual toggle stored in the browser? | Yes. |
| Upgrade to Next.js 16? | Done, for consistency with the other live apps. |
| Repo visibility and the GitHub link in the README | Repo left as it is; README links nothing private. |

## Deploy steps

1. `npm ci`, then `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (starts
   `next start` on port 3106 against the production build).
2. `npx vercel deploy --prod` from the `pulse` folder (linked to the `pulse` project; Git stays disconnected).
3. `npx vercel domains add pulse-sellers.vercel.app pulse`.
4. `E2E_BASE_URL=https://pulse-sellers.vercel.app npx playwright test`.
5. Check the project's domains: there must be no `-git-main-` domain (that would mean GitHub got connected).

Status on 11 December 2026: steps 1, 2, 4 and 5 are done. Production is live at the project's default address
(`pulse-wheat-seven.vercel.app`) and all 11 browser tests pass against it; there is no `-git-main-` domain. Step 3,
attaching `pulse-sellers.vercel.app`, is still to do.
