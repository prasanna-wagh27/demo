# Office → Godown Dispatch (UI demo)

Interactive pre-sales demo for a building-material store: **only orders approved by the office are printed at the godown, and only that exact approved material leaves the gate.**

Bilingual (Marathi + English), mobile and desktop responsive, styled with the CrusherDesk design system (orange accent, Hanken Grotesk + Noto Sans Devanagari).

## Views
1. **Office** ("Owner's Control Center") – tabs: Dashboard, Orders, Dispatch Log, Parties. Orders: 3 KPIs (Approved · Pending · Dispatched), a compact new-order form (party, **optional** vehicle no., one row per material: material + qty + auto-matched unit) and Today's Orders with All / Pending / Printed / Dispatched filters, status pill, one latest timestamp and the loading-photo thumbnail (tap for a lightbox).
2. **Godown** ("Focused Loading Terminal") – always opens on the live queue: 2-stat bar, sound toggle, a small *New* badge on fresh orders + beep. Each card shows one primary action: **Print Slip**, then optional **Loading Photo** and **Material Out** (Reprint is a small secondary button). If the office left the vehicle blank, the card has a big *Enter Vehicle No.* box (the slip prints once it is filled; the pencil icon changes it if another truck arrives). *Dispatched Today* is a collapsible list below the queue.
3. **Dispatch slip** – 80mm thermal slip (`@media print`) in the language on screen (Marathi by default on the Godown, English when toggled): each material once, vehicle included; reprints are marked DUPLICATE.
4. **Dispatch Log** (Office only) – dispatched loads only (the tab badge counts the same rows): Slip & Party, Vehicle & Photo, Items, Time (cards on mobile) plus **Download CSV** for today.

5. **Dashboard** (Office, opens first) – today's sales, cash collected today, last 7 days (with change vs the 7 before) and the total still to collect. Below: a daily sales chart (blue = collected, orange = still due; hover or tap a day to read it), 7 / 30 day switch, money received by mode (UPI / Cash / Cheque / Bank), sales by material, the parties who owe the most, and a day-by-day table with **Download CSV**.
6. **Parties** (Office only) – one ledger per party: billed, received, balance, last payment, oldest due, and a credit-limit meter. Open a party for the full statement (running balance), **Record payment** (UPI / Cash / Cheque / Bank, optional reference, on account or against one bill), edit phone / earlier balance / credit limit, delete a wrong payment, **Download statement**. Filters: All, Has dues, Clear, Over limit.

**Money rules.** Every amount is whole paise. Each order line has a rate (price list default, editable) and the order gets a total. On approval the office picks Credit / UPI / Cash / Cheque / Bank and how much was received; anything not received stays due on the party's ledger. A payment taken for a bill settles that bill; payments "on account" clear the earlier balance first, then the oldest bills. Sales count when an order is approved; cancelled orders drop out. The Godown never shows an amount. Reset restores 30 days of sample history so the dashboard is full.

Photo proof: **Add Photo** opens the rear camera on a phone (`capture="environment"`); **Sample photo** attaches a clean sample image in one tap for laptop demos. Photos are shrunk to a max 400px JPEG (about 30 KB) so they sync over localStorage / BroadcastChannel / WebSocket; only the 12 newest orders keep theirs.

## How sync works
No database. State lives in `localStorage` and is pushed to other tabs with `BroadcastChannel` (open Office in one tab and Godown in another: `/#/office`, `/#/godown`).
For a **phone**, click **Connect phone** in the header (it opens *Connect Godown Phone*): it creates a room link/QR. Rooms are a tiny Cloudflare Durable Object (`worker/index.ts`) that relays the same actions over WebSocket; idle rooms delete themselves after 7 days.

## 5-minute walkthrough
1. Open Office on the laptop, Godown on the phone (Connect phone → scan QR) or in a second tab.
2. Toggle मराठी / EN. The Godown screen defaults to Marathi.
3. **Sample fill** (press it twice for an order with no vehicle) → **Approve & Send**. It appears on the Godown instantly with an alert.
4. Godown: type the vehicle no. if asked → **Print Slip** → **Print** (80mm slip preview).
5. Godown: **Sample photo** (or the camera) → **Material Out**. Office flips to *Dispatched* with the photo thumbnail; the Dispatch Log updates and **Download CSV** downloads it.

Footer **Reset** restores the 3 sample orders. Add `?store=Client Name` to the link to rebrand for a client.

## Develop
```
pnpm install
pnpm dev          # Vite (single-browser sync only)
pnpm test         # dispatch-rules unit tests
pnpm build && pnpm exec wrangler dev   # full stack incl. phone rooms
pnpm ship         # build + embed site + deploy to Cloudflare Workers
```
