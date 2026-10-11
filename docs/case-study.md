# Pulse: a dashboard that starts with a sentence

**Role:** product designer and engineer. **Platform:** desktop web, responsive to phones. **Stack:** Next.js, SQLite, hand-built SVG charts.

## The problem

Small direct-to-consumer brands in India (a spice company in Kochi, a stationery studio in Jaipur) sell through their own website, Instagram, WhatsApp and marketplaces. Each channel has its own reports. The owner usually checks numbers first thing in the morning, often on a phone, and wants three answers:

1. **Are we doing better or worse than before?**
2. **Why?** More orders, or bigger ones?
3. **Is anything about to go wrong?** A bestseller running out, orders sitting unshipped.

Most analytics dashboards answer none of these directly. They show twelve charts and leave the comparison and the "so what" to the reader.

## Decisions

### Lead with a sentence, not a chart

The page opens with a briefing written from the data: "₹1.05Cr in net revenue over the last 52 weeks, up 90%. Compared with 10 Oct 2024 – 8 Oct 2025, mostly because orders were up 89%." The driver clause compares the change in orders with the change in average order value and names the bigger one. Everything below the sentence is evidence for it.

![52 weeks](images/dashboard-52w.png)

### One definition per number

"Revenue" means different things to different tools, so every metric is defined once, in `metrics.ts`, and explained in a tooltip on its tile. Net revenue excludes cancelled and returned orders. Average order value divides by orders that were kept. Return rate only counts orders whose fate is known (delivered or returned), and isn't shown until there are at least 20 of them. Tests check that the chart sums to the headline, the channels sum to the total, and a channel filter matches that channel's slice. If the numbers on a dashboard disagree, nobody trusts any of them.

### Comparisons that are fair

- **Presets end yesterday.** Comparing today's half-day with full days makes every metric look like it's falling.
- **The year view is 52 full weeks**, bucketed in 7-day blocks counted back from yesterday, so there are no stubby partial weeks at the edges pretending to be a slump.
- **No comparison when it wouldn't be fair.** If the store opened partway through the previous period, Pulse says so in place of showing a flattering "+400%". A brand-new store gets a range that starts on its opening day, not a week of zeros.
- **Days are IST days.** An order at 1 am on 8 October counts on 8 October.

![A new store](images/new-store.png)

### Change in words, not only colour

Every delta reads "up 12%", "down 1.2 pts" or "about the same", alongside an arrow and a green or red wash. Changes under half a percent read "about the same", so noise doesn't look like news. For return rate, down is good, and the colours follow the meaning rather than the direction.

### Needs attention, worded as actions

The attention panel only shows things the owner can act on: "Kashmiri saffron, 1 g: about 1 day of stock left. 9 in stock, selling about 5 a day." Stock warnings use the last 30 days' selling rate. Critical items use a diamond icon and warnings a triangle, so they read in greyscale. When nothing needs attention, the panel says so in plain words rather than showing an empty box.

### Charts built for reading, not decoration

- One blue line for this period and a dashed neutral line for the period before, aligned day by day. There's one axis, and a legend whenever there are two lines.
- A crosshair snaps to the nearest day, and one tooltip lists both periods with the value first. Arrow keys move it, for keyboard users.
- **View as table** shows every value without hovering.
- Channel bars show the previous period as a tick mark on the same bar, so you can compare without a second chart.
- Every chart and status colour has a dark-mode step chosen for the dark surface.

### Filters in the URL

The store, date range, channel, order status, search and page all live in the query string, so "last 90 days on Instagram, returned orders" is a link someone can send to a colleague. When a filter changes, the previous data stays on screen, dimmed, until the new data arrives. Nothing jumps.

## Visual direction

The dashboard should feel calm at 7 am: a pale stone background, near-black text, and one blue, which is used only for data. **Onest** has clear figures and a slightly geometric warmth. Tabular figures appear only where columns need to line up. Money uses lakh and crore (₹9.8L, ₹1.05Cr), the units Indian sellers think in, with exact Indian-grouped figures (₹1,05,46,611) on the tiles.

## What I'd do next

- Cohorts: of customers who first bought in a given month, how many came back?
- Margin per channel. Marketplace fees change which channel is actually best.
- A morning email or WhatsApp message carrying the same briefing sentence.
